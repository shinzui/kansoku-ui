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
            # The runtime changes rarely; a separate layer skips it on most pushes.
            runtimeLayer = nix2container.buildLayer { deps = [ pkgs.nodejs_22 ]; };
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
              Env = [ "PORT=3000" "NODE_ENV=production" ];
            };
          };
      };

      apps.kansoku-ui = {
        type = "app";
        program = lib.getExe app;
        meta.description = "Run the kansoku analytics UI server";
      };

      # bun-deps.nix is generated from bun.lock: this fails when the two disagree.
      checks.bun-deps = pkgs.runCommand "bun-deps-check" {
        nativeBuildInputs = [ bun2nix ];
        lock = ./bun.lock;
        committed = ./bun-deps.nix;
      } ''
        bun2nix --lock-file "$lock" --output-file regenerated.nix
        diff -u "$committed" regenerated.nix
        touch "$out"
      '';
    };
}
