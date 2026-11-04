# The production server: Nitro's self-contained output run by Node 22. Dependencies come only from
# bun.lock through bun-deps.nix, so the build runs offline in the sandbox.
{ lib, stdenvNoCC, bun, nodejs_22, bun2nix, gitCommit ? "unknown", sourceRoot ? ../. }:
let
  manifest = builtins.fromJSON (builtins.readFile (sourceRoot + "/apps/web/package.json"));
  deps = import ./app-deps.nix { inherit lib bun2nix sourceRoot; };
in
stdenvNoCC.mkDerivation {
  pname = "kansoku-ui";
  version = manifest.version;
  src = import ./app-source.nix { inherit lib; } sourceRoot;
  strictDeps = true;
  nativeBuildInputs = [ bun nodejs_22 bun2nix.hook ];
  inherit (deps) bunDeps;
  bunInstallFlags = [ "--frozen-lockfile" "--linker=isolated" ]
    ++ lib.optional stdenvNoCC.hostPlatform.isDarwin "--backend=symlink";
  dontRunLifecycleScripts = true;
  dontUseBunPatch = true;
  dontUseBunCheck = true;
  dontFixup = true;
  KANSOKU_UI_GIT_COMMIT = gitCommit;
  buildPhase = ''
    runHook preBuild
    bun run build
    runHook postBuild
  '';
  installPhase = ''
    runHook preInstall
    mkdir -p "$out/share/kansoku-ui" "$out/bin"
    cp -R apps/web/.output/. "$out/share/kansoku-ui/"
    cat > "$out/bin/kansoku-ui" <<WRAPPER
    #!${stdenvNoCC.shell}
    exec ${nodejs_22}/bin/node $out/share/kansoku-ui/server/index.mjs "\$@"
    WRAPPER
    chmod +x "$out/bin/kansoku-ui"
    runHook postInstall
  '';
  passthru = { inherit gitCommit; };
  meta = {
    description = "The kansoku analytics UI server";
    mainProgram = "kansoku-ui";
  };
}
