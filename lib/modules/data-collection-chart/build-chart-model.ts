import { differenceInCalendarDays } from "date-fns"
import { environmentalChangeLabel } from "@/lib/constants/environmental-changes"
import { getDateKey, parseLocalDate } from "@/lib/utils/date-key"
import {
  combineValues,
  evaluateObjective,
  OBJECTIVE_PERIOD_INTERVAL,
  type ObjectivePeriod,
} from "./evaluation"
import {
  objectiveCriteriaLabel,
  objectiveStoLabel,
  resolveActiveObjective,
  sortObjectivesByStart,
} from "./objectives"
import { isAggregatedInterval, periodBounds, resolveChartPeriod, type ChartPeriod } from "./periods"
import { resolveTreatmentLineX } from "./phases"
import { computeTrendInfo } from "./trend"
import { treatmentStartKey } from "./treatment"
import type {
  ChartColumn,
  ChartEnvironmentalChange,
  ChartModel,
  ChartRecord,
  ChartSeriesInput,
  ChartStoRange,
  ChartSummary,
  ChartTarget,
} from "./types"

/** Everything the chart knows about one calendar day */
interface DayPoint {
  dateKey: string
  value: number | null
  baselineValue: number | null
  detail?: string
  notes: string[]
  /** Data was collected but can't be plotted */
  unplotted: boolean
}

/**
 * Single source of truth for every data collection chart.
 *
 * Two series, split by where each value comes from (same rule as the backend PDFs):
 * - baseline: only the configured baselines (hidden ones excluded). They are always drawn,
 *   whatever the selected range: the range only moves the treatment.
 * - data collection: collected values — saved records, overlaid with what is typed on screen —
 *   on their own date, even before the first STO's Start date or on a baseline day. Capture is
 *   blocked before treatment starts, so earlier values can only be older data, and hiding them
 *   would hide real records. A saved zero is data and is plotted.
 * The Treatment line marks the first STO's Start date; it isn't drawn while no STO has one.
 */
export function buildChartModel(input: ChartSeriesInput): ChartModel {
  const { rangeDays, interval, objectives, compact = false } = input
  const isAggregated = isAggregatedInterval(interval)
  const stos = sortObjectivesByStart(objectives)
  const treatmentKey = treatmentStartKey(objectives)
  const treatmentStart = treatmentKey ? parseLocalDate(treatmentKey) : null

  const days = buildDayPoints(input)
  const columns = isAggregated
    ? aggregateColumns(days, input, treatmentStart)
    : dailyColumns(days, input)

  // Position of the column that holds a date (`undefined` when that date isn't drawn)
  const xByKey = new Map(columns.map((c) => [c.key, c.x]))
  const xForDate = (iso: string) => xByKey.get(resolveChartPeriod(parseLocalDate(iso), interval, compact).key)

  const treatmentX = stos.length > 0 ? xForDate(stos[0].startDate) : undefined
  // Without an STO Start date treatment hasn't started: collected values alone don't make a phase
  const treatmentLineX = treatmentStart
    ? resolveTreatmentLineX({
        points: columns,
        treatmentX,
        treatmentStart,
        lastDrawnDay: rangeDays.length > 0 ? rangeDays[rangeDays.length - 1] : null,
        xMin: columns[0]?.x ?? 0,
        hasTreatmentData: columns.some((c) => c.value != null),
      })
    : null

  // One dashed line per mastered STO, right after its End date: the next STO starts there, so
  // its Start date doesn't get a second line
  const lastX = columns.length > 0 ? columns[columns.length - 1].x : null
  const phaseLines = new Set<number>()
  const stoRanges: ChartStoRange[] = []
  stos.forEach((sto, index) => {
    if (!sto.endDate) return
    const endX = xForDate(sto.endDate)
    const nextStart = stos[index + 1]?.startDate
    const nextX = nextStart ? xForDate(nextStart) : undefined
    if (endX !== undefined) phaseLines.add(lastX !== null && endX < lastX ? endX + 0.5 : endX)
    else if (nextX !== undefined && nextX > (columns[0]?.x ?? 0)) phaseLines.add(nextX - 0.5)
    // The label spans the visible part of the phase, even if it started before the first column
    const from = columns.find((c) => c.span.to >= sto.startDate.slice(0, 10))
    const to = [...columns].reverse().find((c) => c.span.from <= sto.endDate!.slice(0, 10))
    if (from && to && from.x <= to.x) stoRanges.push({ number: index + 1, fromX: from.x, toX: to.x })
  })

  const activeObjective = resolveActiveObjective(objectives)
  const { metric, objectivePeriod = null } = input
  // A rate chart plots occurrences per unit of time, while objectives are written in
  // occurrences per period: the two numbers can't be compared
  const isComparable = metric.kind !== "rate"
  const evaluation = isComparable
    ? evaluateObjective({
        days,
        objective: activeObjective,
        period: objectivePeriod,
        aggregation: metric.aggregation,
        rangeDays,
        today: input.today ?? new Date(),
      })
    : null
  const trend = computeTrendInfo(
    columns.flatMap((c) => (c.collected && c.value != null ? [{ ...c.collected, value: c.value }] : [])),
    activeObjective,
    evaluation?.status === "evaluated" ? evaluation.met : null,
  )

  // Percentages read the same in every view. Counts and durations are written "per day/week/
  // month", so their target only belongs to that view — even when the weekly value is an average
  const isPercentScale = metric.kind === "percentage" || metric.kind === "interval"
  const sameScale =
    isPercentScale || (!!objectivePeriod && OBJECTIVE_PERIOD_INTERVAL[objectivePeriod] === interval)
  // Percent scales carry the unit in the label: "Target ≤ 10% / week", never a bare "≤ 10"
  const valueUnit = isPercentScale ? "%" : ""
  const target = isComparable
    ? buildTarget(activeObjective, objectivePeriod, columns, xForDate, rangeDays, valueUnit)
    : null
  const criteria = objectiveCriteriaLabel(activeObjective, valueUnit)

  const rangeKeys = new Set(rangeDays.map(getDateKey))

  return {
    columns,
    isAggregated,
    treatmentLineX,
    phaseLineXs: [...phaseLines].sort((a, b) => a - b),
    stoRanges,
    axisBreakX: findAxisBreakX(columns, rangeDays),
    target: sameScale ? target : null,
    targetView: !sameScale && target ? objectivePeriod : null,
    objectiveLabel:
      [
        objectiveStoLabel(activeObjective),
        criteria && objectivePeriod ? `${criteria} per ${objectivePeriod}` : criteria,
      ]
        .filter(Boolean)
        .join(" · ") || null,
    evaluation,
    environmentalChanges: buildEnvironmentalChanges(days, (day) => {
      const key = resolveChartPeriod(parseLocalDate(day.dateKey), interval, compact).key
      const baselineX = day.baselineValue != null ? xByKey.get(baselineColumnKey(key)) : undefined
      return baselineX ?? xByKey.get(key)
    }),
    trend,
    unplottedDateKeys: days.filter((d) => d.unplotted && rangeKeys.has(d.dateKey)).map((d) => d.dateKey),
    summary: summarize(days.filter((d) => rangeKeys.has(d.dateKey))),
    treatmentStartKey: treatmentKey,
  }
}

/** One entry per day that may appear: the selected range plus every configured baseline */
function buildDayPoints(input: ChartSeriesInput): DayPoint[] {
  const { metric, rangeDays, baselines, records, live, baselineEdits } = input
  const rangeKeys = new Set(rangeDays.map(getDateKey))

  const baselineByKey = new Map<string, { value: number; note: string }>()
  for (const baseline of baselines ?? []) {
    if (!baseline.date || baseline.show === false) continue
    const value = metric.plotBaseline(baseline, baselineEdits?.get(baseline.id))
    if (value == null) continue
    const key = baseline.date.slice(0, 10)
    baselineByKey.set(key, { value, note: baseline.environmentalChanges?.trim() ?? "" })
  }

  const recordByKey = new Map<string, ChartRecord>(records.map((r) => [r.date.slice(0, 10), r]))

  const keys = new Set([...rangeKeys, ...baselineByKey.keys()])

  return [...keys].sort().map((dateKey) => {
    const baseline = baselineByKey.get(dateKey)
    const record = recordByKey.get(dateKey)
    const typed = live?.[dateKey]
    const raw = typed?.value ?? record?.value ?? null
    const plotted = raw == null ? null : metric.plotRecord(raw, dateKey, record?.appointmentId)

    const typedNote = typed?.note?.trim() ?? ""
    const savedNote = record?.environmentalChange?.trim() ?? ""
    // A note typed on a baseline day without a collected value edits the baseline's note;
    // otherwise it belongs to the collected data and replaces the saved one
    const dayNotes =
      baseline && typed?.value == null
        ? [typedNote || baseline.note, savedNote]
        : [typed ? typedNote : savedNote, baseline?.note ?? ""]
    const notes = [...new Set(dayNotes.filter(Boolean))]

    const collected = plotted?.value ?? null

    // A baseline and a collection on the same day are two points, one in each series
    return {
      dateKey,
      value: collected,
      baselineValue: baseline?.value ?? null,
      detail: plotted?.detail,
      notes,
      unplotted: raw != null && collected == null,
    }
  })
}

/**
 * Empty days before the last datapoint are skipped, so two sessions sit next to each other
 * and the line connects them. The empty tail stays: it shows what is left of the range.
 * Objective start/end days always keep their column, otherwise their lines would vanish.
 */
function dailyColumns(days: DayPoint[], input: ChartSeriesInput): ChartColumn[] {
  const markerKeys = new Set(
    (input.objectives ?? []).flatMap((o) => [o.startDate, o.endDate]).filter(Boolean).map((d) => d!.slice(0, 10)),
  )
  const hasContent = (d: DayPoint) => d.value != null || d.baselineValue != null || d.notes.length > 0
  const lastContent = days.reduce((last, day, index) => (hasContent(day) ? index : last), -1)

  return days
    .filter((day, index) => index >= lastContent || hasContent(day) || markerKeys.has(day.dateKey))
    .map((day, x) => {
      const period = resolveChartPeriod(parseLocalDate(day.dateKey), input.interval, input.compact)
      return {
        x,
        ...period,
        value: day.value,
        baselineValue: day.baselineValue,
        span: { from: day.dateKey, to: day.dateKey },
        partial: false,
        detail: day.detail,
        sessions: day.value == null ? 0 : 1,
        collected: day.value == null ? null : { firstDateKey: day.dateKey, lastDateKey: day.dateKey },
        notes: day.notes,
      }
    })
}

function aggregateColumns(days: DayPoint[], input: ChartSeriesInput, treatmentStart: Date | null): ChartColumn[] {
  const periodOf = (date: Date) => resolveChartPeriod(date, input.interval, input.compact)
  const groups = new Map<string, DayPoint[]>()
  for (const day of days) {
    const { key } = periodOf(parseLocalDate(day.dateKey))
    const group = groups.get(key)
    if (group) group.push(day)
    else groups.set(key, [day])
  }
  const treatmentKey = treatmentStart ? periodOf(treatmentStart).key : null

  // Days arrive sorted, so the groups are already chronological
  const columns = [...groups].flatMap(([key, group]) => {
    const period = periodOf(parseLocalDate(group[0].dateKey))
    const baselineDays = group.filter((d) => d.baselineValue != null)
    const startsTreatment = key === treatmentKey || group.some((d) => d.value != null)

    if (baselineDays.length === 0 || !startsTreatment) return [aggregateColumn(period, group, input)]

    // The period holds both phases: the baseline gets its own column, so the phase line can
    // sit between them instead of after data that already belongs to treatment
    const treatmentDays = group.map((d) => ({ ...d, baselineValue: null }))
    return [
      aggregateColumn(
        { key: baselineColumnKey(key), label: `BL ${period.label}`, title: `Baseline · ${period.title}` },
        baselineDays.map((d) => ({ ...d, value: null })),
        input,
      ),
      aggregateColumn(
        period,
        treatmentDays.map((d) => (baselineDays.some((b) => b.dateKey === d.dateKey) ? { ...d, notes: [] } : d)),
        input,
      ),
    ]
  })

  return columns.map((column, x) => ({ ...column, x }))
}

function baselineColumnKey(periodKey: string): string {
  return `${periodKey}#baseline`
}

function aggregateColumn(period: ChartPeriod, group: DayPoint[], input: ChartSeriesInput): Omit<ChartColumn, "x"> {
  const collected = group.filter((d) => d.value != null)
  const baselineValues = group.flatMap((d) => (d.baselineValue == null ? [] : [d.baselineValue]))
  const from = group[0].dateKey
  const to = group[group.length - 1].dateKey
  return {
    ...period,
    span: { from, to },
    partial: collected.length > 0 && isPartialPeriod(from, input),
    value: combineValues(collected.map((d) => d.value!), input.metric.aggregation),
    baselineValue: combineValues(baselineValues, input.metric.aggregation),
    sessions: collected.length,
    collected:
      collected.length > 0
        ? { firstDateKey: collected[0].dateKey, lastDateKey: collected[collected.length - 1].dateKey }
        : null,
    notes: [...new Set(group.flatMap((d) => d.notes))],
  }
}

function isPartialPeriod(dateKey: string, input: ChartSeriesInput): boolean {
  const { rangeDays } = input
  if (rangeDays.length === 0) return false
  const [from, to] = periodBounds(parseLocalDate(dateKey), input.interval).map(getDateKey)
  return (
    from < getDateKey(rangeDays[0]) ||
    to > getDateKey(rangeDays[rangeDays.length - 1]) ||
    to >= getDateKey(input.today ?? new Date())
  )
}

/** Baselines sit next to the range even when weeks apart; the jump has to be visible */
function findAxisBreakX(columns: ChartColumn[], rangeDays: Date[]): number | null {
  if (rangeDays.length === 0) return null
  const rangeStart = getDateKey(rangeDays[0])
  const first = columns.findIndex((c) => c.span.to >= rangeStart)
  if (first <= 0) return null
  const gap = differenceInCalendarDays(parseLocalDate(rangeStart), parseLocalDate(columns[first - 1].span.to))
  return gap > 1 ? columns[first].x - 0.5 : null
}

/** Target line of the objective in progress, from its start to the end of the chart */
function buildTarget(
  objective: ReturnType<typeof resolveActiveObjective>,
  period: ObjectivePeriod | null,
  columns: ChartColumn[],
  xForDate: (iso: string) => number | undefined,
  rangeDays: Date[],
  valueUnit: string,
): ChartTarget | null {
  const value = Number(objective?.valueSmartCriteria)
  const label = objectiveCriteriaLabel(objective, valueUnit)
  if (!objective?.startDate || objective.endDate || !label || !Number.isFinite(value) || columns.length === 0) {
    return null
  }
  const rangeEnd = rangeDays[rangeDays.length - 1]
  if (rangeEnd && parseLocalDate(objective.startDate).getTime() > rangeEnd.getTime()) return null

  return {
    value,
    fromX: xForDate(objective.startDate) ?? columns[0].x,
    toX: columns[columns.length - 1].x,
    label: period ? `Target ${label} / ${period}` : `Target ${label}`,
    shortLabel: label,
  }
}

/** Numbered in date order; the number ties each marker on the chart to the list below */
function buildEnvironmentalChanges(
  days: DayPoint[],
  xForDay: (day: DayPoint) => number | undefined,
): ChartEnvironmentalChange[] {
  const changes: ChartEnvironmentalChange[] = []
  for (const day of days) {
    const x = xForDay(day)
    if (x === undefined) continue
    for (const note of day.notes) {
      changes.push({ x, dateKey: day.dateKey, tag: environmentalChangeLabel(changes.length), note })
    }
  }
  return changes
}

function summarize(days: DayPoint[]): ChartSummary {
  const values = days.flatMap((d) => (d.value == null ? [] : [d.value]))
  const total = values.reduce((a, b) => a + b, 0)
  return { total, average: values.length > 0 ? total / values.length : null, sessions: values.length }
}
