import { roundChartValue } from "@/lib/modules/data-collection-chart/metric"
import type { ChartColumn, ChartMetric } from "@/lib/modules/data-collection-chart/types"

export function ChartTooltip({
  column,
  metric,
  isAggregated,
}: {
  column: ChartColumn
  metric: ChartMetric
  isAggregated: boolean
}) {
  const format = (value: number) => `${roundChartValue(value)}${metric.valueSuffix}`

  return (
    <div className="max-w-[260px] space-y-1 rounded-xl bg-slate-900 px-4 py-3 text-xs text-white shadow-[0_8px_24px_rgba(0,0,0,0.25)]">
      <p className="font-semibold">{column.title}</p>
      {column.partial && <p className="text-amber-300">Incomplete period</p>}
      {column.baselineValue != null && (
        <p>
          Baseline: <span className="font-bold text-red-300">{format(column.baselineValue)}</span>
        </p>
      )}
      {column.value != null && (
        <p>
          {metric.seriesLabel}: <span className="font-bold">{format(column.value)}</span>
          {isAggregated && (
            <span className="ml-1 text-slate-400">
              ({column.sessions} session{column.sessions !== 1 ? "s" : ""})
            </span>
          )}
        </p>
      )}
      {column.detail && <p className="text-slate-400">{column.detail}</p>}
      {column.notes.map((note) => (
        <div key={note} className="flex items-start gap-1.5 border-t border-slate-700 pt-1">
          <div className="mt-0.5 h-3 w-0 shrink-0 border-l border-dashed border-teal-400" />
          <p className="italic text-teal-300">{note}</p>
        </div>
      ))}
    </div>
  )
}
