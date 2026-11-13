---
type: Friction Entry
title: "TanStack Start server functions reject unknown in their return types"
description: "A server function returning a zod record of z.unknown() fails typecheck as possibly unserializable, so a JSON payload needs a recursive JSON value type first."
generated:
  by: "claude-code/claude-opus-5-5"
  at: "2026-11-13T05:19:48Z"
frictionId: FRIC-8
status: "accepted"
impact: detour
kind: interface
origin: "mori://shinzui/kansoku-ui"
affects: "mori://shinzui/kansoku-ui"
plan: "docs/plans/33-store-saved-analyses-through-the-server-boundary-and-open-them-as-tabs.md"
workaround: "Typed the document as JsonObject with a recursive jsonValue schema in packages/api/src/wire/analysis.ts"
resolution: "TanStack Start's serializability check is by design; documents are typed as JSON, and ADR-14 records the rule for later resources."
amended:
  - by: "claude-code/claude-opus-5-5"
    at: "2026-11-13T06:20:36Z"
    change: "Accepted at EP-33's completion: the JSON value type is the lasting answer"
---
# TanStack Start server functions reject unknown in their return types

## Attempted

Return SavedAnalysis, whose document was z.record(z.string(), z.unknown()), from createServerFn handlers

## Encountered

tsc: Type 'unknown' is not assignable to type 'SerializationError<"Type may not be serializable">'

```text
src/server/kansoku.ts(207,12): error TS2345 ... ValidateSerializableMapped<Record<string, unknown>, ...>
```

## Workaround

Typed the document as JsonObject with a recursive jsonValue schema in packages/api/src/wire/analysis.ts
