import type { ChartInterval } from "@/lib/modules/service-plans/constants/chart.constants"
import type { ServicePlanValueType } from "@/lib/modules/service-plans/constants/service-plan-data-collection.enums"
import type {
  ClientServicePlanItemBaseline,
  ClientServicePlanItemObjective,
} from "@/lib/types/client-service-plan.types"
import type { ObjectiveEvaluation, ObjectivePeriod } from "./evaluation"
import type { TrendInfo } from "./trend"

/**
 * What an item's chart measures.
 * - `count`: plain recorded number (Frequency and any type without its own rule)
 * - `percentage`: the record already is a percentage (Percentage of Opportunities)
 * - `interval`: Time-sampling; the record is the number of positive intervals, plotted as %
 * - `rate`: occurrences divided by the session duration
 * - `duration`: time values in the item's unit (Duration, Latency, Interresponse time)
 */
export type ChartMetricKind = "count" | "percentage" | "interval" | "rate" | "duration"

export interface PlottedValue {
  value: number | null
  /** Extra tooltip line explaining how the value was obtained */
  detail?: string
}

export interface ChartMetric {
  kind: ChartMetricKind
  /** How daily values are combined in weekly / monthly views */
  aggregation: ServicePlanValueType
  /** Legend and tooltip name of the collected series */
  seriesLabel: string
  /** Text appended to values ("%", " min", " occ/hr") */
  valueSuffix: string
  /** Percentages always use a 0–100 axis */
  fixedDomain: [number, number] | null
  /** Collected value → plotted value. `null` = it can't be plotted */
  plotRecord: (raw: number, dateKey: string, appointmentId?: string | null) => PlottedValue
  /**
   * Baseline → plotted value. `editedRaw` is a value typed in the datasheet and not yet
   * reloaded from the backend; it takes precedence over the stored one.
   */
  plotBaseline: (baseline: ClientServicePlanItemBaseline, editedRaw?: number) => number | null
}

/** A saved data collection value */
export interface ChartRecord {
  date: string
  value: number
  appointmentId?: string | null
  environmentalChange?: string | null
}

/** What is currently typed on screen for a day (saved or not) */
export interface ChartLiveEntry {
  /** `null` = nothing typed; the saved record (if any) is plotted */
  value: number | null
  note?: string
}

export interface ChartSeriesInput {
  metric: ChartMetric
  /** Every calendar day of the selected range, in order */
  rangeDays: Date[]
  interval: ChartInterval
  baselines?: ClientServicePlanItemBaseline[]
  objectives?: ClientServicePlanItemObjective[]
  /** Period the active objective is written in ("per week"); unknown while the catalog loads */
  objectivePeriod?: ObjectivePeriod | null
  /** Defaults to now; periods that haven't finished are not evaluated */
  today?: Date
  records: ChartRecord[]
  live?: Record<string, ChartLiveEntry>
  /** Baseline values edited on screen, by baseline id */
  baselineEdits?: Map<string, number>
  /** Shorter date labels for narrow layouts */
  compact?: boolean
}

export interface ChartColumn {
  /** Horizontal position: columns are evenly spaced whatever the calendar gap between them */
  x: number
  /** Day key, or period key in aggregated views */
  key: string
  label: string
  title: string
  value: number | null
  baselineValue: number | null
  detail?: string
  /** First and last day (keys) this column draws */
  span: { from: string; to: string }
  /** Weekly/monthly value built from an unfinished period or one cut by the range */
  partial: boolean
  /** Collected days combined in this column */
  sessions: number
  /** First and last collected day behind `value` */
  collected: { firstDateKey: string; lastDateKey: string } | null
  notes: string[]
}

export interface ChartEnvironmentalChange {
  x: number
  dateKey: string
  /** Short tag ("EC1") shared by the chart marker and the list below */
  tag: string
  note: string
}

export interface ChartStoRange {
  number: number
  fromX: number
  toX: number
}

export interface ChartTarget {
  value: number
  fromX: number
  toX: number
  label: string
  /** Just the criteria ("≤ 40"), for narrow charts */
  shortLabel: string
}

export interface ChartSummary {
  /** Sum of the collected daily values in the selected range */
  total: number
  /** Mean of the collected daily values in the selected range; `null` without data */
  average: number | null
  sessions: number
}

export interface ChartModel {
  columns: ChartColumn[]
  isAggregated: boolean
  treatmentLineX: number | null
  phaseLineXs: number[]
  /** Where the axis jumps from the pinned days to the selected range */
  axisBreakX: number | null
  stoRanges: ChartStoRange[]
  target: ChartTarget | null
  /** View in which the target line can be drawn, when the current one has a different scale */
  targetView: ObjectivePeriod | null
  /** "STO#2 · ≤ 40 per week" of the objective in progress */
  objectiveLabel: string | null
  evaluation: ObjectiveEvaluation | null
  environmentalChanges: ChartEnvironmentalChange[]
  trend: TrendInfo | null
  /** Saved records of the range dated before treatment starts (or while it hasn't): kept, never drawn */
  ignoredBeforeTreatment: number
  /** "YYYY-MM-DD" Start date of the first objective; null while treatment hasn't started */
  treatmentStartKey: string | null
  /** Collected days that exist but can't be plotted (e.g. Rate without session duration) */
  unplottedDateKeys: string[]
  summary: ChartSummary
}
