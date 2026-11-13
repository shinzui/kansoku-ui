import {
  ANALYSIS_LIMITS,
  ANALYSIS_PROBLEMS,
  type AnalysisInput,
  analysisKind,
  type JsonObject,
  type SavedAnalysis,
} from "@kansoku-ui/api"

import { badRequest, Problem } from "./problems"
import { type Page, paginate } from "./store"

/**
 * Saved analyses as kansoku's IR-19 proposes them
 * (mori://shinzui/kansoku/okf/improvement-requests/concepts/IR-19): an envelope kansoku validates
 * around a document it stores without interpreting, a revision for optimistic concurrency, pages
 * ordered by the most recent update, a kind filter and a per-account limit.
 */

const invalid = (detail: string) => badRequest(ANALYSIS_PROBLEMS.invalid, detail)

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

/** The envelope's rules; every rejection names its field. */
export function validateAnalysisInput(body: unknown): AnalysisInput {
  if (!isRecord(body)) throw invalid("the body is a JSON object")
  const { name, description, kind, documentVersion, document } = body
  if (typeof name !== "string") throw invalid("name is a string")
  const trimmed = name.trim()
  if (trimmed.length === 0 || trimmed.length > ANALYSIS_LIMITS.name) {
    throw invalid(`name has 1..${ANALYSIS_LIMITS.name} characters after trimming`)
  }
  if (description != null) {
    if (typeof description !== "string") throw invalid("description is a string")
    if (description.length > ANALYSIS_LIMITS.description) {
      throw invalid(`description has at most ${ANALYSIS_LIMITS.description} characters`)
    }
  }
  const parsedKind = analysisKind.safeParse(kind)
  if (!parsedKind.success) throw invalid(`kind is one of ${analysisKind.options.join(", ")}`)
  if (typeof documentVersion !== "number" || !Number.isInteger(documentVersion)) {
    throw invalid("documentVersion is a positive integer")
  }
  if (documentVersion < 1) throw invalid("documentVersion is a positive integer")
  if (!isRecord(document)) throw invalid("document is a JSON object")
  const bytes = new TextEncoder().encode(JSON.stringify(document)).length
  if (bytes > ANALYSIS_LIMITS.document) {
    throw invalid(`document is at most ${ANALYSIS_LIMITS.document} bytes serialized`)
  }
  return {
    name: trimmed,
    description: description == null || description === "" ? null : description,
    kind: parsedKind.data,
    documentVersion,
    // It arrived as JSON, so it is JSON.
    document: document as JsonObject,
  }
}

/** kansoku's revisions are positive integers; the query parameter arrives as text. */
function revisionOf(value: unknown): number {
  const revision = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value
  if (typeof revision !== "number" || !Number.isInteger(revision) || revision < 1) {
    throw invalid("revision is the positive integer last read")
  }
  return revision
}

/** The ordering key: newest write first, then ID; it never changes while a row is untouched. */
const SEQUENCE_CEILING = 1e12
const orderKey = (sequence: number, id: string) =>
  `${String(SEQUENCE_CEILING - sequence).padStart(13, "0")}:${id}`

interface Row {
  analysis: SavedAnalysis
  /** Counts every write, so two writes in the same second still order newest first. */
  sequence: number
  version: number
}

const stamp = (date: Date) => date.toISOString().replace(/\.\d+Z$/, "Z")

/** In-memory saved analyses; `POST /__fake/reset` clears them. */
export class AnalysisLibrary {
  private readonly rows = new Map<string, Row>()
  private readonly now: () => string
  private sequence = 0
  private records = 0
  /** At most this many analyses; a test lowers it to reach `analysis_limit_reached` quickly. */
  readonly limit: number

  constructor(options: { now?: (() => Date) | undefined; limit?: number | undefined } = {}) {
    this.now = () => stamp((options.now ?? (() => new Date()))())
    this.limit = options.limit ?? ANALYSIS_LIMITS.count
  }

  clear(): void {
    this.rows.clear()
    this.sequence = 0
    this.records = 0
  }

  /** IDs count up from a reset, like the store's, in their own range. */
  private newId(): string {
    this.records += 1
    return `00000000-0000-4000-a000-${String(this.records).padStart(12, "0")}`
  }

  list(params: URLSearchParams): Page<SavedAnalysis> {
    const kind = params.get("kind")
    if (kind !== null && !analysisKind.safeParse(kind).success) {
      throw badRequest(
        "invalid_query_parameter",
        `kind is one of ${analysisKind.options.join(", ")}`,
      )
    }
    const rows = [...this.rows.values()]
      .filter((row) => kind === null || row.analysis.kind === kind)
      .map((row) => ({ row, key: orderKey(row.sequence, row.analysis.id) }))
      .toSorted((left, right) => left.key.localeCompare(right.key))
    const keys = new Map(rows.map(({ row, key }) => [row.analysis, key]))
    return paginate(
      rows.map(({ row }) => row.analysis),
      params,
      "a",
      (analysis) => keys.get(analysis) ?? "",
    )
  }

  get(id: string): SavedAnalysis {
    return this.row(id).analysis
  }

  create(body: unknown): SavedAnalysis {
    const input = validateAnalysisInput(body)
    if (this.rows.size >= this.limit) {
      throw new Problem(
        409,
        ANALYSIS_PROBLEMS.limit,
        `an account holds at most ${this.limit} analyses`,
      )
    }
    const at = this.now()
    const analysis: SavedAnalysis = {
      ...input,
      id: this.newId(),
      revision: "1",
      createdAt: at,
      updatedAt: at,
    }
    this.sequence += 1
    this.rows.set(analysis.id, { analysis, sequence: this.sequence, version: 1 })
    return analysis
  }

  replace(id: string, body: unknown): SavedAnalysis {
    const row = this.row(id)
    if (!isRecord(body)) throw invalid("the body is a JSON object")
    const { revision: sent, ...rest } = body
    const revision = revisionOf(sent)
    const input = validateAnalysisInput(rest)
    this.assertCurrent(row, revision)
    const version = row.version + 1
    const analysis: SavedAnalysis = {
      ...input,
      id,
      revision: String(version),
      createdAt: row.analysis.createdAt,
      updatedAt: this.now(),
    }
    this.sequence += 1
    this.rows.set(id, { analysis, sequence: this.sequence, version })
    return analysis
  }

  delete(id: string, params: URLSearchParams): void {
    const row = this.row(id)
    this.assertCurrent(row, revisionOf(params.get("revision")))
    this.rows.delete(id)
  }

  private row(id: string): Row {
    const row = this.rows.get(id)
    if (!row) throw new Problem(404, ANALYSIS_PROBLEMS.notFound, `no analysis ${id}`)
    return row
  }

  private assertCurrent(row: Row, revision: number): void {
    if (row.version !== revision) {
      throw new Problem(
        409,
        ANALYSIS_PROBLEMS.conflict,
        `revision ${revision} is stale; the analysis is at revision ${row.version}`,
      )
    }
  }
}
