---
okf_version: "0.2"
---

# Files

- [profile.dhall](profile.dhall)

# Architecture Decision Record

- [The Start server is the only kansoku caller](0001-the-start-server-is-the-only-kansoku-caller.md) - Browsers never call kansoku; the TanStack Start server holds every service token as configuration and reaches kansoku on the browser's behalf through typed server functions, so the deployable is a Node server rather than a static bundle.
- [The shell owns layout, sheets, and the tab workspace](0002-the-shell-owns-layout-sheets-and-the-tab-workspace.md) - Every screen drops into one frame whose layout preferences live in server-read cookies, whose detail inspector is a URL-mirrored right sheet scoped to a section, and whose analyses are tabs of registered kinds persisted in the browser with the URL as a mirror.
- [MetricChart is the single chart boundary](0003-metricchart-is-the-single-chart-boundary.md) - Screens render a kansoku result by passing it and a chart kind to MetricChart, never by authoring a chart definition; the package owns the kind registry, the rule that absent data stays absent, and a palette that follows the theme.
- [A Node server package and nix2container image built from the frozen Bun lockfile](0004-a-node-server-package-and-nix2container-image-built-from-the-frozen-bun-lockfile.md) - The deployable is Nitro's self-contained node-server output, packaged by Nix from bun.lock and imaged by nix2container, holding no configuration; connections are read from the environment at request time and authentication belongs to the operator's gateway.
- [A fake kansoku is the default backend and a real one gates releases](0005-a-fake-kansoku-is-the-default-backend-and-a-real-one-gates-releases.md) - Development and every automated test run against a deterministic fake kansoku whose output is validated by the production wire schemas, and a rerunnable session against a real kansoku is the release gate; browser tests alone do not prove a screen looks right.
- [One component package on React Aria, with Paper Mono as the only typeface](0006-one-component-package-on-react-aria-with-paper-mono.md) - Screens import primitives only from @kansoku-ui/ui, generated from shadcn's React Aria base in the aria-nova style; Paper Mono is vendored as the single typeface, and the theme is held in a cookie so the server renders it correctly.
- [What the UI deliberately does not do](0007-what-the-ui-deliberately-does-not-do.md) - The UI excludes authentication, persisted dashboards, administrative operations, experiment significance, SQL or ClickHouse access, chart kinds the aggregate API cannot feed, a command palette, and any change to kansoku's endpoints; gaps become requests to the owning repository.
- [A chart may combine several aggregate answers](0008-a-chart-may-combine-several-aggregate-answers.md) - One chart may be drawn from up to eight independent bounded kansoku answers joined in the browser on group values or buckets, provided each axis or series says which answer and which reduction it shows; histograms, box plots, and significance stay excluded.
- [Report filters apply only where kansoku honours them](0009-report-filters-apply-only-where-kansoku-honours-them.md) - A report filter is an equality on one report dimension; each figure declares the population its queries count, applies only the filters that population honours, and says it is not available instead of showing an unfiltered number, and rates over a period are weighted by sessions.
- [Key events are kansoku saved ratio metrics](0010-key-events-are-kansoku-saved-ratio-metrics.md) - A key event (a conversion goal or an important event) is recorded as a kansoku saved ratio metric named key:<role>:<event> whose numerator is the unique users of the event and whose denominator is the unique users of page_view; kansoku-ui parses the name and shape strictly, shows at most eight, and stores nothing of its own.
