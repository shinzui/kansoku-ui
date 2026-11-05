# Only what the build reads: nothing from docs/, nix/, or .seihou/, so editing those does not
# rebuild the application. That includes .gitignore: without it, Tailwind's scan in the server pass
# reads the client pass's output, and the server links a stylesheet nothing publishes.
{ lib }:
root:
builtins.path {
  path = root;
  name = "kansoku-ui-source";
  filter = path: type:
    let
      rel = lib.removePrefix (toString root + "/") (toString path);
      parts = lib.splitString "/" rel;
      excluded = builtins.any (part: builtins.elem part [
        "node_modules" ".output" ".nitro" ".tanstack" ".vite" "test-results" "playwright-report"
      ] || lib.hasPrefix ".env" part) parts;
      needed = builtins.elem rel [ ".gitignore" "package.json" "bun.lock" "bunfig.toml" "tsconfig.base.json" ]
        || rel == "apps" || rel == "apps/web" || lib.hasPrefix "apps/web/" rel
        || rel == "packages" || lib.hasPrefix "packages/" rel;
    in !excluded && needed;
}
