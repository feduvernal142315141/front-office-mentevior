import { format } from "date-fns"
import { MapPin } from "lucide-react"
import { cn } from "@/lib/utils"
import { parseLocalDate } from "@/lib/utils/date-key"
import type { ChartEnvironmentalChange } from "@/lib/modules/data-collection-chart/types"
import type { EnvironmentalChangesDisplay } from "@/lib/types/data-collection.types"

/** Explains the environmental changes marked on the chart, with the same numbering */
export function EnvironmentalChangesList({
  changes,
  display,
  compact = false,
}: {
  changes: ChartEnvironmentalChange[]
  display: EnvironmentalChangesDisplay
  compact?: boolean
}) {
  // LIST_ONLY draws nothing on the chart, so hiding the list too would hide the changes
  const visible = display.showLegendBelow || display.displayMode === "LIST_ONLY"
  if (!visible || changes.length === 0) return null

  return (
    <div className={cn("rounded-2xl border border-slate-200 bg-white shadow-sm", compact ? "px-4 py-3" : "px-5 py-4")}>
      <div className={cn("flex items-center gap-2", compact ? "mb-2" : "mb-3")}>
        <MapPin className="h-4 w-4 text-teal-500" />
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Environmental Changes</h4>
        <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full border border-teal-200/60 bg-teal-50 px-1.5 text-[10px] font-bold tabular-nums text-teal-600">
          {changes.length}
        </span>
      </div>
      <div className={cn("grid gap-x-6 gap-y-2", compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3")}>
        {changes.map((change) => (
          <div key={change.tag} className="flex min-w-0 items-start gap-2">
            {display.displayMode === "LABEL" ? (
              <span className="mt-0.5 shrink-0 rounded-full bg-teal-500 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                {change.tag}
              </span>
            ) : (
              <div className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-400" />
            )}
            <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-700">
              {format(parseLocalDate(change.dateKey), "MM/dd/yyyy")}
            </span>
            <span className="min-w-0 break-words text-sm text-slate-500">{change.note}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
