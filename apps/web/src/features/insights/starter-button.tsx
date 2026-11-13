import { KansokuError, todayUtc } from "@kansoku-ui/api"
import { Button } from "@kansoku-ui/ui/components/button"
import { toast } from "@kansoku-ui/ui/components/sonner"
import { useQuery } from "@tanstack/react-query"
import { SparklesIcon } from "lucide-react"
import { useState } from "react"

import { parseKeyEvent } from "@/features/reports/key-events/convention"
import { useConnection } from "@/lib/connection"
import { allDefinitionsQuery, useCreateAnalysis } from "@/lib/queries"

import { starterAnalyses } from "./starters"

/**
 * "Add starter analyses", offered only on an empty library, so a second press cannot duplicate
 * them. They are created one after another; a failure stops and says which were added.
 */
export function StarterButton() {
  const { active } = useConnection()
  const create = useCreateAnalysis(active.id)
  // Conversion goals seed one funnel each; without the definitions there are simply none.
  const definitions = useQuery(allDefinitionsQuery(active.id))
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)

  async function add() {
    const goals = (definitions.data ?? []).flatMap((saved) => parseKeyEvent(saved) ?? [])
    const starters = starterAnalyses(goals, todayUtc())
    const added: string[] = []
    setProgress({ done: 0, total: starters.length })
    for (const starter of starters) {
      try {
        // oxlint-disable-next-line eslint/no-await-in-loop -- one after another, stopping at a failure
        await create.mutateAsync(starter)
        added.push(starter.name)
        setProgress({ done: added.length, total: starters.length })
      } catch (error) {
        const reason = error instanceof KansokuError ? error.detail : String(error)
        toast.error(
          added.length === 0
            ? `No starter analyses were added: ${reason}`
            : `Added ${added.join(", ")}; stopped at ${starter.name}: ${reason}`,
        )
        break
      }
    }
    setProgress(null)
  }

  return (
    <Button
      size="sm"
      onPress={() => void add()}
      isDisabled={progress !== null || definitions.isPending}
      data-testid="insights-starters"
    >
      <SparklesIcon />
      {progress
        ? `Adding ${Math.min(progress.done + 1, progress.total)} of ${progress.total}`
        : "Add starter analyses"}
    </Button>
  )
}
