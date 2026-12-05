import { ChartInterval } from "@/lib/modules/service-plans/constants/chart.constants"
import { ServicePlanValueType } from "@/lib/modules/service-plans/constants/service-plan-data-collection.enums"
import { getDateKey, parseLocalDate } from "@/lib/utils/date-key"
import type { ChartObjectiveLike } from "./objectives"
import { periodBounds, resolveChartPeriod } from "./periods"

/**
 * An objective such as "≤ 40 occurrences per week" is judged on whole weeks, whatever view the
 * chart is showing: daily values are combined per period and the latest finished period is
 * compared with the criteria.
 */

export type ObjectivePeriod = "day" | "week" | "month"

export const OBJECTIVE_PERIOD_INTERVAL: Record<ObjectivePeriod, ChartInterval> = {
  day: ChartInterval.DAILY,
  week: ChartInterval.WEEKLY,
  month: ChartInterval.MONTHLY,
}

/** Period catalog name ("Week", "Daily"…) → period. Null for anything it can't group by. */
export function parseObjectivePeriod(name: string | null | undefined): ObjectivePeriod | null {
  const n = (name ?? "").trim().toLowerCase()
  if (n.startsWith("day") || n.startsWith("dai")) return "day"
  if (n.startsWith("week")) return "week"
  if (n.startsWith("month")) return "month"
  return null
}

export type ObjectiveEvaluation =
  | { status: "evaluated"; period: ObjectivePeriod; value: number; met: boolean; periodLabel: string }
  /**
   * The latest finished period in view has no records. Backend's mastery engine counts it as not
   * met and it breaks the streak (answer 2026-12-04), so the last period with data is not shown
   * as if it were the current result.
   */
  | {
      status: "no-data"
      period: ObjectivePeriod
      periodLabel: string
      lastWithData: { value: number; met: boolean; periodLabel: string } | null
    }
  /** No finished period inside both the objective and the selected range */
  | { status: "pending"; period: ObjectivePeriod }

export function combineValues(values: number[], method: ServicePlanValueType): number | null {
  if (values.length === 0) return null
  const sum = values.reduce((a, b) => a + b, 0)
  return method === ServicePlanValueType.AVERAGE ? sum / values.length : sum
}

function meetsCriteria(value: number, operator: string, target: number): boolean | null {
  switch (operator) {
    case "LT": return value < target
    case "LTE": return value <= target
    case "GT": return value > target
    case "GTE": return value >= target
    case "EQ": return value === target
    default: return null
  }
}

export function evaluateObjective(params: {
  /** Collected values per day */
  days: { dateKey: string; value: number | null }[]
  objective: ChartObjectiveLike | null
  period: ObjectivePeriod | null | undefined
  aggregation: ServicePlanValueType
  rangeDays: Date[]
  today: Date
}): ObjectiveEvaluation | null {
  const { days, objective, period, aggregation, rangeDays, today } = params
  const target = objective?.valueSmartCriteria
  const operator = (objective?.operatorSmartCriteria ?? "").trim().toUpperCase()
  if (!period || target == null || meetsCriteria(0, operator, Number(target)) === null) return null
  if (rangeDays.length === 0) return null

  const rangeStart = getDateKey(rangeDays[0])
  const rangeEnd = getDateKey(rangeDays[rangeDays.length - 1])
  const todayKey = getDateKey(today)
  const start = objective?.startDate?.slice(0, 10)
  const end = objective?.endDate?.slice(0, 10)

  // A period only counts when it is finished and fully visible: partial totals would mislead
  const isWhole = (dateKey: string) => {
    const [from, to] = periodBounds(parseLocalDate(dateKey), OBJECTIVE_PERIOD_INTERVAL[period]).map(getDateKey)
    const finished = period === "day" ? to <= todayKey : to < todayKey
    return finished && from >= rangeStart && to <= rangeEnd && (!start || from >= start) && (!end || to <= end)
  }

  const interval = OBJECTIVE_PERIOD_INTERVAL[period]

  const eligible = days.filter((d) => d.value != null && isWhole(d.dateKey))

  // The latest finished week/month in view, whether or not it has data. A day without a session
  // is normal (weekends), so a daily objective is still judged on its latest day with data.
  let latestWhole: { key: string; label: string } | null = null
  if (period === "day" && eligible.length > 0) {
    latestWhole = resolveChartPeriod(parseLocalDate(eligible[eligible.length - 1].dateKey), interval)
  }
  let cursor = parseLocalDate(rangeEnd < todayKey ? rangeEnd : todayKey)
  for (let guard = 0; period !== "day" && guard < 1000 && getDateKey(cursor) >= rangeStart; guard++) {
    if (isWhole(getDateKey(cursor))) {
      latestWhole = resolveChartPeriod(cursor, interval)
      break
    }
    const [from] = periodBounds(cursor, interval)
    cursor = new Date(from.getFullYear(), from.getMonth(), from.getDate() - 1)
  }
  if (!latestWhole) return { status: "pending", period }

  const resultOf = (periodKey: string) => {
    const values = eligible
      .filter((d) => resolveChartPeriod(parseLocalDate(d.dateKey), interval).key === periodKey)
      .map((d) => d.value!)
    const combined = combineValues(values, aggregation)
    if (combined == null) return null
    const value = Math.round(combined * 100) / 100
    return { value, met: meetsCriteria(value, operator, Number(target))! }
  }

  const latest = resultOf(latestWhole.key)
  if (latest) return { status: "evaluated", period, ...latest, periodLabel: latestWhole.label }

  const lastDay = eligible[eligible.length - 1]
  const lastPeriod = lastDay ? resolveChartPeriod(parseLocalDate(lastDay.dateKey), interval) : null
  const last = lastPeriod ? resultOf(lastPeriod.key) : null
  return {
    status: "no-data",
    period,
    periodLabel: latestWhole.label,
    lastWithData: last && lastPeriod ? { ...last, periodLabel: lastPeriod.label } : null,
  }
}
