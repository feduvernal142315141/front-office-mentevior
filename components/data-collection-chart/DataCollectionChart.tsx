"use client"

import { LineChart } from "lucide-react"
import { cn } from "@/lib/utils"
import { DEFAULT_ENVIRONMENTAL_CHANGES } from "@/lib/constants/environmental-changes"
import { ChartInterval } from "@/lib/modules/service-plans/constants/chart.constants"
import { ServicePlanValueType } from "@/lib/modules/service-plans/constants/service-plan-data-collection.enums"
import type { ChartAppearance } from "@/lib/modules/data-collection-chart/appearance"
import { OBJECTIVE_PERIOD_INTERVAL } from "@/lib/modules/data-collection-chart/evaluation"
import type { ChartMetric, ChartModel } from "@/lib/modules/data-collection-chart/types"
import type { EnvironmentalChangesDisplay } from "@/lib/types/data-collection.types"
import { TREATMENT_NOT_STARTED_MESSAGE } from "@/lib/modules/data-collection-chart/treatment"
import { ChartPlot } from "./ChartPlot"
import { EnvironmentalChangesList } from "./EnvironmentalChangesList"
import { PHASE_COLOR } from "./markers"
import { TrendFooter } from "./TrendFooter"

const INTERVAL_LABELS: Partial<Record<ChartInterval, string>> = {
  [ChartInterval.WEEKLY]: "Weekly",
  [ChartInterval.MONTHLY]: "Monthly",
  [ChartInterval.QUARTERLY]: "Quarterly",
  [ChartInterval.YEARLY]: "Yearly",
}

interface DataCollectionChartProps {
  model: ChartModel
  metric: ChartMetric
  appearance: ChartAppearance
  interval: ChartInterval
  /** How this item shows its environmental changes */
  environmentalChanges?: EnvironmentalChangesDisplay
  /** Narrow layouts (session note side panel, chart list) */
  compact?: boolean
}

/** The data collection chart used everywhere: datasheets, session notes and the client charts */
export function DataCollectionChart({
  model,
  metric,
  appearance,
  interval,
  environmentalChanges = DEFAULT_ENVIRONMENTAL_CHANGES,
  compact = false,
}: DataCollectionChartProps) {
  const intervalLabel = INTERVAL_LABELS[interval]
  const aggregationLabel = metric.aggregation === ServicePlanValueType.AVERAGE ? "average" : "total"
  const hasBaseline = model.columns.some((c) => c.baselineValue != null)
  const showEnvChip = model.environmentalChanges.length > 0 && environmentalChanges.displayMode !== "LIST_ONLY"
  const unplotted = model.unplottedDateKeys.length
  const hasValues = model.columns.some((c) => c.value != null)
  const hasContent = hasValues || hasBaseline || model.environmentalChanges.length > 0
  const hasPartial = model.columns.some((c) => c.partial)

  return (
    <div className="space-y-3">
      <div className={cn("rounded-2xl border border-slate-200 bg-white shadow-sm", compact ? "p-4" : "p-5")}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-y-1.5">
          <div>
            <h4 className="text-sm font-semibold text-slate-700">
              Chart
              {intervalLabel && (
                <span className="ml-1.5 text-xs font-medium text-slate-400">
                  ({intervalLabel} {aggregationLabel})
                </span>
              )}
            </h4>
            <p className="mt-0.5 text-[11px] text-slate-400">{appearance.yAxis.title}</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {hasBaseline && (
              <LegendItem label="Baseline">
                <div className="h-0 w-5 border-t-2 border-dashed" style={{ borderColor: appearance.baseline.color }} />
              </LegendItem>
            )}
            <LegendItem label={metric.seriesLabel}>
              <div className="h-0.5 w-5 rounded-full" style={{ backgroundColor: appearance.series.color }} />
            </LegendItem>
            {model.target && appearance.target.showLine && (
              <LegendItem label="Target">
                <div
                  className={cn("h-0 w-5 border-t-2", appearance.target.dashed && "border-dashed")}
                  style={{ borderColor: appearance.target.color }}
                />
              </LegendItem>
            )}
            {model.targetView && appearance.target.showLine && (
              <span className="text-xs text-slate-400">
                Target line in {INTERVAL_LABELS[OBJECTIVE_PERIOD_INTERVAL[model.targetView]] ?? "Daily"} view
              </span>
            )}
            {model.phaseLineXs.length > 0 && (
              <LegendItem label="STO phase">
                <div className="h-4 w-0 border-l-2 border-dashed" style={{ borderColor: PHASE_COLOR }} />
              </LegendItem>
            )}
            {showEnvChip && (
              <LegendItem label="Env. Change">
                <div className="h-4 w-0 border-l-2 border-dotted border-teal-500" />
              </LegendItem>
            )}
          </div>
        </div>

        {hasContent ? (
          <ChartPlot
            model={model}
            metric={metric}
            appearance={appearance}
            environmentalChanges={environmentalChanges}
            compact={compact}
          />
        ) : (
          <div
            className={cn(
              "flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 text-center",
              compact ? "h-[200px]" : "h-[260px]",
            )}
          >
            <LineChart className="h-6 w-6 text-slate-300" />
            <p className="text-sm font-medium text-slate-600">No data in the selected range</p>
            <p className="text-xs text-slate-400">Choose a wider range or an earlier period to see recorded values.</p>
          </div>
        )}

        {hasContent && !hasValues && (
          <p className="mt-2 text-xs text-slate-500">
            {model.treatmentStartKey === null
              ? TREATMENT_NOT_STARTED_MESSAGE
              : "No treatment data in the selected range. Choose a wider range or another period to see recorded values."}
          </p>
        )}
        {model.ignoredBeforeTreatment > 0 && (
          <p className="mt-2 text-xs text-slate-400">
            {model.ignoredBeforeTreatment} collection{model.ignoredBeforeTreatment !== 1 ? "s" : ""} in this range{" "}
            {model.ignoredBeforeTreatment !== 1 ? "are" : "is"} dated before treatment start and not shown: data is only
            collected from the first objective&apos;s Start date on.
          </p>
        )}
        {hasPartial && (
          <p className="mt-2 text-xs text-slate-400">
            * Incomplete period: it hasn&apos;t finished or the range cuts it, so its value may still change.
          </p>
        )}

        {unplotted > 0 && (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
            {unplotted} session{unplotted !== 1 ? "s" : ""} not plotted: no session duration was found to calculate
            the rate.
          </p>
        )}

        <TrendFooter
          trend={model.trend}
          evaluation={model.evaluation}
          objectiveLabel={model.objectiveLabel}
          compact={compact}
        />
      </div>

      <EnvironmentalChangesList changes={model.environmentalChanges} display={environmentalChanges} compact={compact} />
    </div>
  )
}

function LegendItem({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5">
      {children}
      <span className="text-xs text-slate-500">{label}</span>
    </div>
  )
}
