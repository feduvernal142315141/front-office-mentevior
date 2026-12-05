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

/** "≤ 43" (or "≤ 43%" with a unit), or null when the objective has no usable criteria */
export function objectiveCriteriaLabel(objective: ChartObjectiveLike | null, unit = ""): string | null {
  const symbol = OPERATOR_SYMBOLS[(objective?.operatorSmartCriteria ?? "").trim().toUpperCase()]
  if (!symbol || objective?.valueSmartCriteria == null) return null
  return `${symbol} ${objective.valueSmartCriteria}${unit}`
}

export function objectiveStoLabel(objective: ChartObjectiveLike | null): string | null {
  const match = objective?.name?.match(/STO#?(\d+)/i)
  return match ? `STO#${match[1]}` : null
}

/** Who closed the objective, as backend reports it. null means unknown, never "manual". */
export type ObjectiveClosedBy = "AUTO" | "MANUAL"

export function parseObjectiveClosedBy(raw: unknown): ObjectiveClosedBy | null {
  return raw === "AUTO" || raw === "MANUAL" ? raw : null
}

/** Tooltip of a closed objective's status, or undefined when backend doesn't know who closed it */
export function objectiveClosedByHint(closedBy?: ObjectiveClosedBy | null): string | undefined {
  if (closedBy === "AUTO") return "Closed automatically when the mastery criteria were met"
  if (closedBy === "MANUAL") return "Closed manually"
  return undefined
}

/**
 * Backend flags a closed objective with needsReview when data edited or deleted after closing
 * no longer meets the criteria (or can't be checked). The objective is not reopened: a clinician
 * has to review it, so the flag never changes its status.
 */
export function objectivesNeedingReview<T extends ChartObjectiveLike & { needsReview?: boolean }>(
  objectives?: T[] | null,
): T[] {
  return (objectives ?? []).filter((o) => o.needsReview === true)
}

export function needsReviewMessage(objectives: ChartObjectiveLike[]): string | null {
  if (objectives.length === 0) return null
  const labels = objectives.map((o, i) => objectiveStoLabel(o) ?? `Objective ${i + 1}`)
  const plural = objectives.length > 1
  return `${labels.join(", ")} ${plural ? "need" : "needs"} review: the data changed after ${plural ? "they were" : "it was"} closed and may no longer meet the criteria. ${plural ? "They stay" : "It stays"} closed until a clinician reviews ${plural ? "them" : "it"}.`
}
