# Project customizations that survive Seihou upgrades.
{ inputs, ... }:
{
  perSystem = { config, lib, pkgs, system, ... }:
    let
      bun2nix = config.packages.bun2nix;
      gitCommit = inputs.self.rev or inputs.self.dirtyRev or "unknown";
      app = pkgs.callPackage ./nix/app.nix { inherit bun2nix gitCommit; };
    in
    {
      # vitest and Playwright execute on Node 22; bun is the package manager and script runner.
      bunProject.extraDevPackages = [ pkgs.nodejs_22 ];

      packages = {
        kansoku-ui = app;
        default = app;
      } // lib.optionalAttrs pkgs.stdenv.hostPlatform.isLinux {
        dockerImage =
          let
            nix2container = inputs.nix2container.packages.${system}.nix2container;
            # The runtime changes rarely; a separate layer skips it on most pushes. nixpkgs' Node
            # verifies TLS through OpenSSL's CA file, which the image does not have by default, so
            # the image carries a CA bundle and names it in SSL_CERT_FILE. Without it, every
            # outbound HTTPS request fails with UNABLE_TO_GET_ISSUER_CERT_LOCALLY.
            runtimeLayer = nix2container.buildLayer { deps = [ pkgs.nodejs_22 pkgs.cacert ]; };
            appLayer = nix2container.buildLayer { deps = [ app ]; layers = [ runtimeLayer ]; };
          in
          nix2container.buildImage {
            name = "kansoku-ui";
            tag = "dev";
            layers = [ runtimeLayer appLayer ];
            config = {
              User = "65532:65532";
              Entrypoint = [ "${pkgs.nodejs_22}/bin/node" "${app}/share/kansoku-ui/server/index.mjs" ];
              ExposedPorts."3000/tcp" = { };
              Env = [
                "PORT=3000"
                "NODE_ENV=production"
                "SSL_CERT_FILE=${pkgs.cacert}/etc/ssl/certs/ca-bundle.crt"
              ];
            };
          };
      };

      apps.kansoku-ui = {
        type = "app";
        program = lib.getExe app;
        meta.description = "Run the kansoku analytics UI server";
      };

      # The image can verify outbound TLS: its config names a CA bundle that ships in a layer and
      # holds the public roots, and its Node trusts what that setting names. A local
      # CA and server stand in for a real host, since the sandbox has no network.
      checks = lib.optionalAttrs pkgs.stdenv.hostPlatform.isLinux {
        image-ca = pkgs.runCommand "kansoku-ui-image-ca" {
          nativeBuildInputs = [ pkgs.jq pkgs.openssl ];
          image = config.packages.dockerImage;
        } ''
          node=$(jq -r '.["image-config"].Entrypoint[0]' "$image")
          bundle=$(jq -r '.["image-config"].Env[] | select(startswith("SSL_CERT_FILE=")) | sub("^SSL_CERT_FILE="; "")' "$image")
          test -n "$bundle" || { echo "the image sets no SSL_CERT_FILE"; exit 1; }
          jq -e --arg b "$bundle" '[.layers[].paths[]?.path] | any(. as $p | $b | startswith($p))' "$image" >/dev/null \
            || { echo "$bundle is in no image layer"; exit 1; }
          grep -q "ISRG Root X1" "$bundle" || { echo "$bundle lacks ISRG Root X1 (Let's Encrypt)"; exit 1; }

          openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=test-ca -keyout ca.key -out ca.crt \
            -addext basicConstraints=critical,CA:TRUE -addext keyUsage=critical,keyCertSign,cRLSign 2>/dev/null
          openssl req -newkey rsa:2048 -nodes -subj /CN=localhost -keyout server.key -out server.csr 2>/dev/null
          printf 'subjectAltName=DNS:localhost\n' > san.ext
          openssl x509 -req -in server.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 1 -extfile san.ext -out server.crt 2>/dev/null
          cat "$bundle" ca.crt > trusted.crt
          cat > probe.mjs <<'JS'
          import https from "node:https"
          import fs from "node:fs"
          const server = https.createServer({ key: fs.readFileSync("server.key"), cert: fs.readFileSync("server.crt") }, (_, res) => res.end("ok"))
          server.listen(0, "127.0.0.1", () => {
            https.get({ host: "127.0.0.1", servername: "localhost", port: server.address().port }, (res) => {
              console.log(res.statusCode === 200 ? "verified" : "status " + res.statusCode); server.close()
            }).on("error", (e) => { console.log(e.code); server.close() })
          })
          JS
          # Node runs in a cleared environment, as in the container: a Nix build sets
          # NIX_SSL_CERT_FILE, which nixpkgs' OpenSSL prefers to SSL_CERT_FILE. Without the
          # setting nothing is trusted; with it naming a bundle that holds the local CA, the
          # server is.
          without=$(env -i "$node" probe.mjs 2>&1)
          test "$without" != verified \
            || { echo "Node trusted the local CA with no SSL_CERT_FILE, so this check proves nothing"; exit 1; }
          with=$(env -i SSL_CERT_FILE=$PWD/trusted.crt "$node" probe.mjs 2>&1)
          test "$with" = verified || { echo "with SSL_CERT_FILE, expected verified, got: $with"; exit 1; }
          touch "$out"
        '';
      } // {
        # bun-deps.nix is generated from bun.lock: this fails when the two disagree.
        bun-deps = pkgs.runCommand "bun-deps-check" {
          nativeBuildInputs = [ bun2nix ];
          lock = ./bun.lock;
          committed = ./bun-deps.nix;
        } ''
          bun2nix --lock-file "$lock" --output-file regenerated.nix
          diff -u "$committed" regenerated.nix
          touch "$out"
        '';
      };
    };
}
