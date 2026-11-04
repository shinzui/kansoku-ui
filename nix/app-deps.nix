# Registry dependencies for the frozen install. Workspace entries are lazy local paths, so they are
# dropped before fetchBunDeps examines them. Recipe: mori://shinzui/keiro-ui (nix/console-deps.nix;
# source-file artifact URI pending).
{ lib, bun2nix, sourceRoot ? ../. }:
let
  workspacePaths = lib.concatMap (dir:
    map (name: "${dir}/${name}")
      (builtins.attrNames (lib.filterAttrs (_: type: type == "directory") (builtins.readDir (sourceRoot + "/${dir}"))))
  ) [ "apps" "packages" ];
  workspaceNames = map (path: (builtins.fromJSON (builtins.readFile (sourceRoot + "/${path}/package.json"))).name) workspacePaths;
  registryOnly = { copyPathToStore, fetchFromGitHub, fetchgit, fetchurl, ... }@args:
    builtins.removeAttrs (import (sourceRoot + "/bun-deps.nix") args) workspaceNames;
in {
  bunDeps = bun2nix.fetchBunDeps { bunNix = registryOnly; };
}
