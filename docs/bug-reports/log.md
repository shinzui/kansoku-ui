# Bundle Update Log

## 2026-11-07
* **Update**: BUG-1: record plan 21 local socket and isolated-artifact verification while preserving observed intranet evidence and rollout limits
* **Adoption**: Adopt the `bug-reports` profile (`coordination.bugReports`) from https://raw.githubusercontent.com/shinzui/okf-profiles/v0.23.0/package.dhall.
* **Addition**: Record BUG-1 and BUG-2 from `mori://tan/tan-ng-labs/plans/15-deploy-kansoku-ui-to-the-intranet-as-a-login-protected-app`. BUG-1: the production server keeps Node's 5-second keep-alive timeout, so a gateway with a longer idle timeout can reuse a closing connection and answer 502. BUG-2: the Overview's Bounce rate tile averages the daily rates with equal weight, counting days without sessions as 0%, and reads 29.8% where the Reports page and kansoku's `timeGrain=none` answer give 65.4%.
