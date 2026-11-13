import type { AnalysisKind, SavedAnalysis } from "@kansoku-ui/api"

/**
 * The library's filters, applied in the browser over the whole list (at most kansoku's 1,000):
 * `q` matches name or description case-insensitively, and `kind` keeps one kind. Order is kept.
 */
export function filterAnalyses<
  Analysis extends Pick<SavedAnalysis, "name" | "description" | "kind">,
>(
  list: readonly Analysis[],
  { q, kind }: { q?: string | undefined; kind?: AnalysisKind | undefined },
): Analysis[] {
  const needle = q?.trim().toLocaleLowerCase() ?? ""
  return list.filter(
    (analysis) =>
      (kind === undefined || analysis.kind === kind) &&
      (needle === "" ||
        analysis.name.toLocaleLowerCase().includes(needle) ||
        (analysis.description ?? "").toLocaleLowerCase().includes(needle)),
  )
}
