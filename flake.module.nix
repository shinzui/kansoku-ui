# Project customizations that survive Seihou upgrades.
{ ... }:
{
  perSystem = { pkgs, ... }: {
    # vitest and Playwright execute on Node 22; bun is the package manager and script runner.
    bunProject.extraDevPackages = [ pkgs.nodejs_22 ];
  };
}
