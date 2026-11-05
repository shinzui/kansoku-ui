import { CHART_OPTION_SECTIONS, type ChartOptionArgs } from "."
import type { MetricTabState } from "../search"

/** The applicable sections, under the query panel; nothing at all when none applies. */
export function ChartOptionsPanel({
  onChange,
  ...args
}: ChartOptionArgs & { onChange: (state: MetricTabState) => void }) {
  const sections = CHART_OPTION_SECTIONS.filter((section) => section.applies(args))
  if (sections.length === 0) return null
  return (
    <section
      className="mt-4 flex flex-col gap-3 border-t pt-4"
      aria-labelledby="chart-options-heading"
      data-testid="chart-options"
    >
      <h2 id="chart-options-heading" className="text-xs font-semibold">
        Chart
      </h2>
      {sections.map(({ id, title, Component }) => (
        <div key={id} className="flex flex-col gap-2" data-testid={`chart-options:${id}`}>
          <h3 className="text-xs font-medium">{title}</h3>
          <Component {...args} onChange={onChange} />
        </div>
      ))}
    </section>
  )
}
