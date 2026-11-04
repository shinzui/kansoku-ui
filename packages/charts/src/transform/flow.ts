import type { MetricPoint, MetricResult } from "@kansoku-ui/api"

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
  /** The folded remainder of its step: combined origins, not a real edge. */
  folded: boolean
  point: MetricPoint
}

export interface Flow {
  nodes: FlowNode[]
  links: FlowLink[]
}

const TERMINALS: ReadonlySet<string> = new Set(["(other)", "(end)"])

/**
 * A step-layered graph, acyclic by construction. `(other)` folds combined origins and `(end)` means
 * no further observed event: both are terminal nodes of their step, not real edges onward. A
 * backward answer (`end` anchor) reverses each link, so the anchor sits at the right and time still
 * reads left to right.
 */
export function toFlow(result: MetricResult, options: { backward?: boolean } = {}): Flow {
  const nodes = new Map<string, FlowNode>()
  const links: FlowLink[] = []
  const nodeOf = (step: number, name: string) => {
    const id = `${step}:${name}`
    if (!nodes.has(id)) nodes.set(id, { id, name, step, terminal: TERMINALS.has(name) })
    return id
  }
  for (const point of result.points) {
    const { group, value } = point
    const step = Number(group.step)
    const from = nodeOf(step - 1, group.from ?? "")
    const to = nodeOf(step, group.to ?? "")
    const [source, target] = options.backward ? [to, from] : [from, to]
    links.push({
      id: `${source}->${target}`,
      source,
      target,
      value,
      folded: group.from === "(other)",
      point,
    })
  }
  return { nodes: [...nodes.values()], links }
}
