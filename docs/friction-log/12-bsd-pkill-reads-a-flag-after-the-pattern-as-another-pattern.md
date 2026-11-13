---
type: Friction Entry
title: "BSD pkill reads a flag after the pattern as another pattern"
description: "Stopping the fake with pkill -f \"fake\" -n on macOS signalled every process matching -n as well, taking down Rex shells, Chrome and local services."
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-11-13T15:29:57Z"
frictionId: FRIC-12
status: "accepted"
impact: detour
kind: environment
origin: "mori://shinzui/kansoku-ui"
affects: "https://man.freebsd.org/cgi/man.cgi?query=pkill"
plan: "docs/plans/37-filter-a-user-s-event-history-by-site.md"
workaround: "stop a server by the PID recorded at start or by kill $(lsof -ti tcp:8090); preview any pkill with pgrep -lf"
resolution: "BSD pkill's option parsing is platform behaviour; the project memory macos-pkill-option-order now says to stop servers by recorded PID or listening port, as Milestone 3 did."
amended:
  - by: "claude-code/claude-opus-5-5"
    at: "2026-11-13T15:36:46Z"
    change: "Accepted: pkill semantics will not change; the safe procedure is recorded and was followed for the real session's teardown."
---
# BSD pkill reads a flag after the pattern as another pattern

## Attempted

stopping the background bun run fake after Milestone 1's curl transcript

## Encountered

pkill matched -n as a second regex and SIGTERMed every Rex pane shell, Chrome, Apple container network helpers and the reiko/mina web services

```text
pkill: signalling pid 1790: Operation not permitted
```

## Workaround

stop a server by the PID recorded at start or by kill $(lsof -ti tcp:8090); preview any pkill with pgrep -lf
