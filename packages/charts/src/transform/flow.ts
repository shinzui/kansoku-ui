import type { MetricResult } from "@kansoku-ui/api"

export interface FlowNode {
  /** `${step}:${name}`, so a repeated name at another step is a distinct node. */
  id: string
  name: string
  step: number
  terminal: boolean
}

export interface FlowLink {
  id: string
  source: string
  target: string
  value: number
}

export interface Flow {
  nodes: FlowNode[]
  links: FlowLink[]
}

const TERMINALS: ReadonlySet<string> = new Set(["(other)", "(end)"])

/**
 * A step-layered graph, acyclic by construction. `(other)` folds combined origins and `(end)` means
 * no further observed event: both are terminal nodes of their step, not real edges onward.
 */
export function toFlow(result: MetricResult): Flow {
  const nodes = new Map<string, FlowNode>()
  const links: FlowLink[] = []
  const nodeOf = (step: number, name: string) => {
    // The source of a folded row is not a real node of the previous layer.
    const id = `${step}:${name}`
    if (!nodes.has(id)) nodes.set(id, { id, name, step, terminal: TERMINALS.has(name) })
    return id
  }
  for (const { group, value } of result.points) {
    const step = Number(group.step)
    const from = group.from ?? ""
    const to = group.to ?? ""
    if (from === "(other)") {
      // Combined origins: drawn as the fold's own terminal pair at this step.
      const source = nodeOf(step - 1, "(other)")
      const target = nodeOf(step, "(other)")
      links.push({ id: `${source}->${target}`, source, target, value })
      continue
    }
    const source = nodeOf(step - 1, from)
    const target = nodeOf(step, to)
    links.push({ id: `${source}->${target}`, source, target, value })
  }
  return { nodes: [...nodes.values()], links }
}
