import { resolveChartValueKind } from "@/lib/modules/service-plans/constants/chart-y-axis-title"
import { ServicePlanValueType } from "@/lib/modules/service-plans/constants/service-plan-data-collection.enums"
import { hasNormalizedBaselineValue, plottedBaselineValue } from "@/lib/utils/baseline-plot-value"
import { parseDailyAveragePercent } from "@/lib/utils/daily-average-percent"
import type { ClientServicePlanItemBaseline } from "@/lib/types/client-service-plan.types"
import type { ChartMetric, ChartMetricKind } from "./types"
import { DEFAULT_NUMBER_OF_INTERVALS } from "./time-sampling"

export interface ChartMetricOptions {
  typeName?: string | null
  /** Item "weekly value": only counts and durations can be added up */
  weeklyValue?: string | null
  unitOfTime?: string | null
  /** Time-sampling: intervals per session configured in the item */
  numberOfIntervals?: number | null
  /** Rate: session duration, already expressed in the item's unit of time */
  resolveDuration?: (dateKey: string, appointmentId?: string | null) => number | null
}

export function resolveChartMetricKind(typeName: string | null | undefined): ChartMetricKind {
  const kind = resolveChartValueKind(typeName)
  if (kind === "percentage") {
    return (typeName ?? "").trim().toLowerCase() === "percentage of opportunities" ? "percentage" : "interval"
  }
  if (kind === "rate" || kind === "duration") return kind
  return "count"
}

export function durationUnitLabel(unitOfTime: string | null | undefined): string {
  switch (unitOfTime) {
    case "MINUTES": return "Minutes"
    case "HOURS": return "Hours"
    case "DAYS": return "Days"
    default: return "Seconds"
  }
}

export function rateUnitLabel(unitOfTime: string | null | undefined): string {
  switch (unitOfTime) {
    case "SECONDS": return "sec"
    case "HOURS": return "hr"
    case "DAYS": return "day"
    default: return "min"
  }
}

export function roundChartValue(value: number): number {
  return Math.round(value * 100) / 100
}

function toPercentage(count: number, total: number): number {
  return roundChartValue(Math.min(100, Math.max(0, (count / total) * 100)))
}

function storedBaseline(baseline: ClientServicePlanItemBaseline, editedRaw?: number): number | null {
  return editedRaw ?? plottedBaselineValue(baseline)
}

export function createChartMetric({
  typeName,
  weeklyValue,
  unitOfTime,
  numberOfIntervals,
  resolveDuration,
}: ChartMetricOptions): ChartMetric {
  const kind = resolveChartMetricKind(typeName)
  const configured =
    weeklyValue === ServicePlanValueType.AVERAGE ? ServicePlanValueType.AVERAGE : ServicePlanValueType.TOTAL
  const asRecorded = (raw: number) => ({ value: raw })

  switch (kind) {
    case "percentage":
      return {
        kind,
        // Adding percentages up has no meaning, whatever the item says
        aggregation: ServicePlanValueType.AVERAGE,
        seriesLabel: "Percentage",
        valueSuffix: "%",
        fixedDomain: [0, 100],
        plotRecord: asRecorded,
        plotBaseline: storedBaseline,
      }

    case "interval": {
      const intervals = numberOfIntervals && numberOfIntervals > 0 ? numberOfIntervals : DEFAULT_NUMBER_OF_INTERVALS
      return {
        kind,
        aggregation: ServicePlanValueType.AVERAGE,
        seriesLabel: "Percentage",
        valueSuffix: "%",
        fixedDomain: [0, 100],
        plotRecord: (raw) => ({
          value: toPercentage(raw, intervals),
          detail: `${Math.min(raw, intervals)}/${intervals} intervals`,
        }),
        plotBaseline: (baseline, editedRaw) => {
          // Each baseline day is measured against its own number of intervals
          const own = baseline.suggestedNumberOfRecordings
          const dayCount = own && own > 0 ? own : intervals
          if (editedRaw !== undefined) return toPercentage(editedRaw, dayCount)
          // The Daily Average % is what gets plotted; older baselines only have the count
          const dailyAverage = parseDailyAveragePercent(baseline.dailyAveragePercent)
          if (dailyAverage !== null) return roundChartValue(Math.min(100, dailyAverage))
          return baseline.value == null ? null : toPercentage(baseline.value, dayCount)
        },
      }
    }

    case "rate": {
      const unit = rateUnitLabel(unitOfTime)
      return {
        kind,
        aggregation: ServicePlanValueType.AVERAGE,
        seriesLabel: "Rate",
        valueSuffix: ` occ/${unit}`,
        fixedDomain: null,
        plotRecord: (raw, dateKey, appointmentId) => {
          if (raw === 0) return { value: 0, detail: "0 occurrences" }
          const duration = resolveDuration?.(dateKey, appointmentId) ?? null
          if (!duration || duration <= 0) return { value: null }
          return {
            value: raw / duration,
            detail: `${raw} occurrences / ${roundChartValue(duration)} ${unit}`,
          }
        },
        plotBaseline: (baseline, editedRaw) => {
          // With normalizedValue the backend already delivers the rate in the item's unit
          if (editedRaw === undefined && hasNormalizedBaselineValue(baseline)) {
            return baseline.normalizedValue ?? null
          }
          const raw = editedRaw ?? baseline.value
          if (raw == null) return null
          const duration = baseline.sessionDuration
          return duration && duration > 0 ? raw / duration : raw
        },
      }
    }

    case "duration":
      return {
        kind,
        aggregation: configured,
        seriesLabel: "Duration",
        valueSuffix: ` ${durationUnitLabel(unitOfTime).toLowerCase()}`,
        fixedDomain: null,
        plotRecord: asRecorded,
        plotBaseline: storedBaseline,
      }

    default:
      return {
        kind,
        aggregation: configured,
        seriesLabel: "Treatment",
        valueSuffix: "",
        fixedDomain: null,
        plotRecord: asRecorded,
        plotBaseline: storedBaseline,
      }
  }
}
