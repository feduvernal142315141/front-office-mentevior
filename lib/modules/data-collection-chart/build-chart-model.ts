import { format } from "date-fns"
import { environmentalChangeLabel } from "@/lib/constants/environmental-changes"
import { getDateKey, parseLocalDate } from "@/lib/utils/date-key"
import { ServicePlanValueType } from "@/lib/modules/service-plans/constants/service-plan-data-collection.enums"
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
 *   on their own date, also on a baseline day, but only from the first STO's Start date on
 *   (SCRUM-312, QA 2026-12-15). Capture is blocked before treatment starts, so an earlier value
 *   is old data that shouldn't exist: it isn't plotted, otherwise it would sit before the
 *   Treatment line and move it whenever the range reaches it. The datasheet grid still shows
 *   those days so they can be reviewed or cleared. A saved zero is data and is plotted.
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
    ? aggregateColumns(days, input)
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
  // A weekly/monthly Average is the mean of the sessions, not the count of the period the
  // objective is written in ("≤ 54 per week"): the line would compare different things
  const periodViewShowsTarget =
    !!objectivePeriod && (objectivePeriod === "day" || metric.aggregation !== ServicePlanValueType.AVERAGE)
  const sameScale =
    isPercentScale ||
    (periodViewShowsTarget && OBJECTIVE_PERIOD_INTERVAL[objectivePeriod!] === interval)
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
    target: sameScale ? target : null,
    // Legend hint "Target line in Weekly view", only when that view really draws it
    targetView: !sameScale && target && periodViewShowsTarget ? objectivePeriod : null,
    objectiveLabel:
      [
        objectiveStoLabel(activeObjective),
        criteria && objectivePeriod ? `${criteria} per ${objectivePeriod}` : criteria,
      ]
        .filter(Boolean)
        .join(" · ") || null,
    evaluation,
    environmentalChanges: buildEnvironmentalChanges(days, (day) => {
      // A baseline day's notes sit on its own column, unless that day also has a collected value
      const baselineX =
        isAggregated && day.baselineValue != null && day.value == null
          ? xByKey.get(baselineColumnKey(day.dateKey))
          : undefined
      return baselineX ?? xByKey.get(resolveChartPeriod(parseLocalDate(day.dateKey), interval, compact).key)
    }),
    trend,
    unplottedDateKeys: days.filter((d) => d.unplotted && rangeKeys.has(d.dateKey)).map((d) => d.dateKey),
    summary: summarize(days.filter((d) => rangeKeys.has(d.dateKey))),
    treatmentStartKey: treatmentKey,
  }
}

/**
 * The range filters the treatment only: its days before the first STO's Start date can't hold
 * data (capture is blocked) and would leave an empty gap between the baselines and Treatment
 */
function treatmentRangeKeys(input: ChartSeriesInput): Set<string> {
  const startKey = treatmentStartKey(input.objectives)
  return new Set(input.rangeDays.map(getDateKey).filter((key) => startKey === null || key >= startKey))
}

function buildDayPoints(input: ChartSeriesInput): DayPoint[] {
  const { metric, baselines, records, live, baselineEdits } = input

  const baselineByKey = new Map<string, { value: number; note: string }>()
  for (const baseline of baselines ?? []) {
    if (!baseline.date || baseline.show === false) continue
    const value = metric.plotBaseline(baseline, baselineEdits?.get(baseline.id))
    if (value == null) continue
    const key = baseline.date.slice(0, 10)
    baselineByKey.set(key, { value, note: baseline.environmentalChanges?.trim() ?? "" })
  }

  const recordByKey = new Map<string, ChartRecord>(records.map((r) => [r.date.slice(0, 10), r]))

  // One entry per day that may appear: the range from the treatment start, plus every
  // configured baseline
  const startKey = treatmentStartKey(input.objectives)
  const keys = treatmentRangeKeys(input)
  for (const key of baselineByKey.keys()) keys.add(key)

  return [...keys].sort().map((dateKey) => {
    const baseline = baselineByKey.get(dateKey)
    // Collected data only counts from the treatment start: a baseline day before it only
    // carries the baseline
    const isTreatment = startKey === null || dateKey >= startKey
    const record = isTreatment ? recordByKey.get(dateKey) : undefined
    const typed = isTreatment ? live?.[dateKey] : undefined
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
 * The axis only holds the days with data (SCRUM-313, Miriam): empty days are skipped, so two
 * sessions sit next to each other and the line connects them, and the chart ends on the last
 * datapoint; it grows as new data is collected. Objective start/end days keep their column,
 * otherwise their lines would vanish. A range without any data keeps its days, so the chart
 * shows the empty range.
 */
function dailyColumns(days: DayPoint[], input: ChartSeriesInput): ChartColumn[] {
  const keep = keepDrawnPeriods(
    days.map((day) => ({ from: day.dateKey, to: day.dateKey, hasContent: dayHasContent(day) })),
    input,
  )

  return days
    .filter((_, index) => keep[index])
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

/**
 * Weekly/monthly views combine the collected days of each period. Baselines are not combined:
 * each configured baseline keeps its own column, date and value, exactly as in the daily view,
 * so changing the view or the range never moves or recalculates the baseline.
 */
function aggregateColumns(days: DayPoint[], input: ChartSeriesInput): ChartColumn[] {
  const periodOf = (date: Date) => resolveChartPeriod(date, input.interval, input.compact)
  const rangeKeys = new Set(input.rangeDays.map(getDateKey))
  const shownRange = treatmentRangeKeys(input)
  const groups = new Map<string, DayPoint[]>()
  for (const day of days) {
    const { key } = periodOf(parseLocalDate(day.dateKey))
    const group = groups.get(key)
    if (group) group.push(day)
    else groups.set(key, [day])
  }

  // Days arrive sorted, so the groups are already chronological
  const built = [...groups].flatMap(([, group]) => {
    const period = periodOf(parseLocalDate(group[0].dateKey))
    const baselineColumns = group
      .filter((d) => d.baselineValue != null)
      .map((d) => baselineDayColumn(d, input, rangeKeys))
    // A period only made of baselines outside the range has nothing else to draw
    const treatmentDays = group
      .filter((d) => shownRange.has(d.dateKey) || d.value != null)
      .map((d) => (d.baselineValue != null ? { ...d, baselineValue: null, notes: d.value == null ? [] : d.notes } : d))
    if (treatmentDays.length === 0) return baselineColumns
    // The baselines go first, so the phase line can sit between them and the treatment
    return [...baselineColumns, aggregateColumn(period, treatmentDays, input)]
  })

  // Same axis as the daily view: only the periods with data, ending on the last one
  const keep = keepDrawnPeriods(
    built.map((c) => ({
      from: c.span.from,
      to: c.span.to,
      hasContent: c.value != null || c.baselineValue != null || c.notes.length > 0,
    })),
    input,
  )
  return built.filter((_, index) => keep[index]).map((column, x) => ({ ...column, x }))
}

function dayHasContent(day: DayPoint): boolean {
  return day.value != null || day.baselineValue != null || day.notes.length > 0
}

/**
 * Which columns the axis keeps: the ones with data, plus those holding an objective's start
 * or end date up to the last datapoint (their phase lines need them). The first STO's start
 * keeps its column even after the last datapoint, so the Treatment line shows that treatment
 * began. Columns come in date order; without any data every column stays.
 */
function keepDrawnPeriods(
  periods: { from: string; to: string; hasContent: boolean }[],
  input: ChartSeriesInput,
): boolean[] {
  const lastContent = periods.reduce((last, p, index) => (p.hasContent ? index : last), -1)
  if (lastContent < 0) return periods.map(() => true)

  const lastContentKey = periods[lastContent].to
  const treatmentKey = treatmentStartKey(input.objectives)
  const markerKeys = (input.objectives ?? [])
    .flatMap((o) => [o.startDate, o.endDate])
    .filter((d): d is string => !!d)
    .map((d) => d.slice(0, 10))
    .filter((key) => key <= lastContentKey || key === treatmentKey)
  return periods.map(
    (p) => p.hasContent || markerKeys.some((key) => key >= p.from && key <= p.to),
  )
}

/** A configured baseline drawn on its own day, with its own value */
function baselineDayColumn(day: DayPoint, input: ChartSeriesInput, rangeKeys: Set<string>): Omit<ChartColumn, "x"> {
  const date = parseLocalDate(day.dateKey)
  const label = format(date, input.compact ? "MM/dd" : "MM/dd/yyyy")
  return {
    key: baselineColumnKey(day.dateKey),
    label: `BL ${label}`,
    title: `Baseline · ${format(date, "EEEE, MMM dd yyyy")}`,
    span: { from: day.dateKey, to: day.dateKey },
    partial: false,
    value: null,
    baselineValue: day.baselineValue,
    sessions: 0,
    collected: null,
    // The day's collected note goes with the treatment column when there is a value that day
    notes: day.value != null && rangeKeys.has(day.dateKey) ? [] : day.notes,
  }
}

function baselineColumnKey(dateKey: string): string {
  return `${dateKey}#baseline`
}

function aggregateColumn(period: ChartPeriod, group: DayPoint[], input: ChartSeriesInput): Omit<ChartColumn, "x"> {
  const collected = group.filter((d) => d.value != null)
  const from = group[0].dateKey
  const to = group[group.length - 1].dateKey
  return {
    ...period,
    span: { from, to },
    partial: collected.length > 0 && isPartialPeriod(from, input),
    value: combineValues(collected.map((d) => d.value!), input.metric.aggregation),
    // Baselines have their own columns (baselineDayColumn)
    baselineValue: null,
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

  // The line starts with the objective; when its start isn't drawn, at the first treatment
  // column after it. Never over the baseline
  const start = objective.startDate.slice(0, 10)
  const fromX =
    xForDate(objective.startDate) ??
    columns.find((c) => c.span.to >= start && !(c.baselineValue != null && c.value == null))?.x
  if (fromX === undefined) return null

  return {
    value,
    fromX,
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
