# Bundle Update Log

## 2026-11-13

* **Update**: FRIC-12 accepted: Accepted: pkill semantics will not change; the safe procedure is recorded and was followed for the real session's teardown.


* **Addition**: FRIC-12 records detour environment friction with https://man.freebsd.org/cgi/man.cgi?query=pkill: BSD pkill reads a flag after the pattern as another pattern


* **Addition**: FRIC-11 records detour tooling friction with mori://shinzui/kansoku-ui: The real session's seed is not committed, so a fresh account cannot pass the full spec


* **Update**: FRIC-10 accepted: Accepted at EP-33's completion: no recurrence once drafts were kept lint-clean


* **Update**: FRIC-9 accepted: Accepted at EP-33's completion: no recurrence under EP-34, EP-35 or EP-36


* **Update**: FRIC-8 accepted: Accepted at EP-33's completion: the JSON value type is the lasting answer


* **Addition**: FRIC-10 records nuisance tooling friction with mori://shinzui/kansoku-ui: The pre-commit lint hook reads untracked files


* **Addition**: FRIC-9 records nuisance tooling friction with mori://shinzui/kansoku-ui: The route tree regenerates only while the dev server or a build runs

* **Addition**: FRIC-8 records detour interface friction with mori://shinzui/kansoku-ui: TanStack Start server functions reject unknown in their return types

## 2026-11-08
* **Update**: FRIC-7 accepted: Document independent dependencies as the baseline verification workaround.
* **Update**: FRIC-6 resolved: Remove the date-dependent fixed page rank assumption after baseline reproduction.
* **Addition**: FRIC-7 records detour tooling friction with mori://shinzui/kansoku-ui: Baseline browser verification needs independent dependency directories
* **Addition**: FRIC-6 records detour tooling friction with mori://shinzui/kansoku-ui: Date-dependent segment browser test assumes a ranked page is visible

## 2026-11-07
* **Update**: FRIC-5 accepted: Accept the narrow installed-package runtime alias, documented in ADR-4 and covered by production artifact tests.
* **Addition**: FRIC-5 records detour interface friction with https://github.com/nitrojs/nitro: Custom Nitro entry cannot resolve package-private runtime imports

## 2026-11-06
* **Addition**: FRIC-4 records detour tooling friction with mori://TanStack/router: The Start dev server replays a closed page's aborted request as an error on the next page
* **Update**: FRIC-3 resolved: Resolved in EP-18: the chart package is scanned, and the rule is recorded in ADR-6
* **Addition**: FRIC-3 records detour tooling friction with mori://shinzui/kansoku-ui: Tailwind does not scan the chart package, so its own classes are silently dropped

## 2026-11-05
* **Update**: FRIC-2 accepted: The factory form behaves as designed, so this is accepted rather than promoted.
* **Addition**: FRIC-2 records detour interface friction with mori://TanStack/charts: A band scale factory silently overwrites a domain set inside it

## 2026-11-04
* **Addition**: FRIC-1 records detour tooling friction with mori://shinzui/seihou-modules: nix-bun-flake's unanchored result-\* gitignore rule silently ignores source files named result-\*
* **Adoption**: Adopt the `friction-log` profile (`coordination.frictionLog`) from https://raw.githubusercontent.com/shinzui/okf-profiles/v0.23.0/package.dhall.
