---
type: Architecture Decision Record
title: Health and MCP Analytics can include today's unfinished UTC day
description: Health and MCP Analytics support partial UTC reporting by explicit selection. They preserve concrete dates and label the unfinished day.
docId: ADR-12
status: Accepted
date: 2026-11-08
timestamp: 2026-11-08T18:30:00Z
generated:
  by: codex-cli/gpt-6.1-sol
  at: 2026-11-08T18:30:00Z
---

# Health and MCP Analytics can include today's unfinished UTC day

## Context

Operators need already-ingested browser errors and web vitals today. Health's custom and session
queries accept unclosed date ranges, while activity metrics require complete UTC days
(`mori://shinzui/kansoku/okf/adrs/concepts/ADR-14`). The shared segment page displays Web and
Marketing figures even when its return link points to Health. A date-only query cannot make
an elapsed-time comparison between today's partial data and a completed period.

## Decision

Report periods are half-open UTC dates, `[from, to)`. `resolvePeriod` defaults to `closed-days`;
the exact `/reports/health` route opts into `include-today` through `reportPeriodPolicy` within the Reports family.
Health allows tomorrow as the exclusive end, never a future calendar day, and retains the
1–366-day bound. The default and existing presets remain complete-day ranges.

A period whose effective end is after today is partial. The whole selection is labeled
**In progress**, with today's two UTC midnight boundaries and an explanation that data is
incomplete. Its `canCompare` is false: prefetch and rendering omit comparison-only requests,
previous headlines, deltas and previous series, including cached previous answers. Empty
partial periods say **so far** and do not establish that capture is disabled. Errors remain
errors. Sample thresholds and exact whole-range people and percentiles retain ADR-9 and ADR-11's
meaning for the selected period.

One UTC date from the Reports parent route governs child prefetch, rendering and controls.
The parent recomputes it on actual route loads and always reloads its cheap date loader in
blocking mode, so a retained parent cannot commit the previous date alongside a child's new
prefetch after midnight. There is no telemetry polling loop. Today writes concrete dates;
a bookmark becomes a complete custom period after the next midnight.

Navigation preserves the original requested `from`, exclusive `to`, filters and measure.
Web, Marketing and every segment resolve complete days even with `tab=health`. A spanning
partial range ends at today's midnight; a Today-only request falls back to the last 30
complete days. The destination explains the adjustment and displays its actual effective
dates while retaining the original dates for the return to Health. No hidden second date
range or relative Today token is stored.

MCP Analytics starts with complete UTC days. Its **Today so far** action writes today's
UTC start and tomorrow's exclusive end to the URL and labels that day partial. A bookmark
keeps its dates and becomes a complete report when that UTC day closes. MCP Analytics
shows the backend's whole-range counts, failure fraction and percentiles for the selected
facts. The session directory and its activity sheet carry the same dates and the active
connection. [MCP read contract](mori://shinzui/kansoku/plans/79-serve-mcp-tool-quality-and-session-analytics)

## Consequences

A Health row and its complete-day segment can intentionally cover different effective periods;
the explicit notice makes that difference visible. New figures must declare whether their API
route accepts partial days before joining Health, and any future comparison design needs an
API that can express equivalent elapsed intervals. API route capabilities and closed-day bounds
remain unchanged. Fixed-clock tests prove midnight behavior in the actual router, and an
event-aware fixture tests the prefetch/cache/render path independently of the normal fake's
historical diagnostics. Read-only real-service validation remains the separate release gate
in ADR-5.
