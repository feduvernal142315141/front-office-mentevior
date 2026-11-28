import { differenceInCalendarDays } from "date-fns"
import { parseLocalDate } from "@/lib/utils/date-key"
import type { ChartObjectiveLike } from "./objectives"

/**
 * Trend analysis is always evaluated against the objective (STO) currently in progress:
 * - only datapoints inside the active objective's window are considered
 * - the colour says whether the data moves toward the objective's smart criteria; whether the
 *   criteria is met is decided separately, per objective period (see evaluation.ts)
 *
 * The regression runs over calendar days, so the slope is "change per day" and a long gap
 * between two sessions weighs as a long gap.
 */

export type TrendTone = "good" | "bad" | "neutral"

export interface TrendInfo {
  /** Change per day */
  slope: number
  intercept: number
  direction: "Increasing" | "Decreasing" | "Stable"
  arrow: string
  count: number
  tone: TrendTone
}

export interface TrendPoint {
  /** First and last collected day behind the datapoint (equal in daily views) */
  firstDateKey: string
  lastDateKey: string
  value: number
}

const STABLE_SLOPE = 0.01

export function linearRegression(points: { x: number; y: number }[]): { slope: number; intercept: number } | null {
  const n = points.length
  if (n < 2) return null

  let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0
  for (const p of points) {
    sumX += p.x
    sumY += p.y
    sumXY += p.x * p.y
    sumX2 += p.x * p.x
  }

  const denom = n * sumX2 - sumX * sumX
  if (denom === 0) return null

  const slope = (n * sumXY - sumX * sumY) / denom
  return { slope, intercept: (sumY - slope * sumX) / n }
}

export function computeTrendInfo(
  points: TrendPoint[],
  objective: ChartObjectiveLike | null,
  /** Result of the objective evaluation; null when it couldn't be judged */
  met: boolean | null = null,
): TrendInfo | null {
  const start = objective?.startDate?.slice(0, 10)
  const end = objective?.endDate?.slice(0, 10)

  // Day keys compare chronologically as strings. A period counts if any of its days is inside.
  const inWindow = points.filter((p) => (!start || p.lastDateKey >= start) && (!end || p.firstDateKey <= end))
  if (inWindow.length < 2) return null

  const origin = parseLocalDate(inWindow[0].firstDateKey)
  const reg = linearRegression(
    inWindow.map((p) => ({ x: differenceInCalendarDays(parseLocalDate(p.firstDateKey), origin), y: p.value })),
  )
  if (!reg) return null

  const slope = Math.round(reg.slope * 100) / 100
  const rising = reg.slope >= STABLE_SLOPE
  const falling = reg.slope <= -STABLE_SLOPE

  const operator = (objective?.operatorSmartCriteria ?? "").trim().toUpperCase()
  const favorable = operator === "LT" || operator === "LTE" ? "down"
    : operator === "GT" || operator === "GTE" ? "up"
    : null

  const movingToward = favorable == null ? null : favorable === "down" ? falling : rising

  const movingAway = favorable === "down" ? rising : favorable === "up" ? falling : false

  // Green only when the criteria is met. Moving toward it but not there yet stays neutral,
  // so a "Decreasing" trend never reads as success while the value is still off target.
  const tone: TrendTone =
    met === true ? "good"
    : movingAway || (met === false && !movingToward) ? "bad"
    : "neutral"

  return {
    slope,
    intercept: Math.round(reg.intercept * 100) / 100,
    direction: rising ? "Increasing" : falling ? "Decreasing" : "Stable",
    arrow: rising ? "↑" : falling ? "↓" : "→",
    count: inWindow.length,
    tone,
  }
}
