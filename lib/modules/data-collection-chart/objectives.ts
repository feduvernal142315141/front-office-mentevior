import { parseLocalDate } from "@/lib/utils/date-key"

export interface ChartObjectiveLike {
  name?: string
  status?: string
  startDate?: string
  endDate?: string | null
  operatorSmartCriteria?: string
  valueSmartCriteria?: number
  periodSmartCriteriaCatalogId?: string
}

export type ObjectiveStatus = "in_progress" | "not_started" | "mastered"

export function normalizeObjectiveStatus(status?: string): ObjectiveStatus | null {
  if (!status) return null
  const n = status.replace(/[\s_-]/g, "").toLowerCase()
  if (n === "inprogress") return "in_progress"
  if (n === "mastered") return "mastered"
  if (n === "notstarted") return "not_started"
  return null
}

/** Objectives with a start date, oldest first. Their position is the STO number. */
export function sortObjectivesByStart<T extends ChartObjectiveLike>(objectives?: T[] | null): T[] {
  return (objectives ?? [])
    .filter((o) => o.startDate)
    .sort((a, b) => parseLocalDate(a.startDate!).getTime() - parseLocalDate(b.startDate!).getTime())
}

/**
 * The objective the banner, trend and target line refer to: the one In Progress, otherwise
 * the latest started one that is still open, otherwise the latest one.
 */
export function resolveActiveObjective<T extends ChartObjectiveLike>(objectives?: T[] | null): T | null {
  const list = objectives ?? []
  const inProgress = list.find((o) => normalizeObjectiveStatus(o.status) === "in_progress")
  if (inProgress) return inProgress

  const started = sortObjectivesByStart(list)
  if (started.length === 0) return null
  return [...started].reverse().find((o) => !o.endDate) ?? started[started.length - 1]
}

export const OPERATOR_SYMBOLS: Record<string, string> = {
  GT: ">",
  GTE: "≥",
  EQ: "=",
  LT: "<",
  LTE: "≤",
}

/** "≤ 43", or null when the objective has no usable criteria */
export function objectiveCriteriaLabel(objective: ChartObjectiveLike | null): string | null {
  const symbol = OPERATOR_SYMBOLS[(objective?.operatorSmartCriteria ?? "").trim().toUpperCase()]
  if (!symbol || objective?.valueSmartCriteria == null) return null
  return `${symbol} ${objective.valueSmartCriteria}`
}

export function objectiveStoLabel(objective: ChartObjectiveLike | null): string | null {
  const match = objective?.name?.match(/STO#?(\d+)/i)
  return match ? `STO#${match[1]}` : null
}
