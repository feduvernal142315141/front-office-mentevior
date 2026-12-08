/**
 * Time sampling (Partial Interval, Whole Interval, Momentary Time Sampling).
 *
 * The three procedures share the same capture today, but their result means different things:
 * PIR/WIR give the percentage of observed intervals, MTS the percentage of sampled moments.
 * None of them is a percentage of duration. See docs/time-sampling/.
 *
 * Pure functions only: no React, no services.
 */

export type TimeSamplingProcedure = "PARTIAL_INTERVAL" | "WHOLE_INTERVAL" | "MOMENTARY_TIME_SAMPLING"

/** Fallbacks used everywhere when the item has no interval settings (same as the config forms) */
export const DEFAULT_NUMBER_OF_INTERVALS = 10
export const DEFAULT_INTERVAL_LENGTH = 30

const PROCEDURE_BY_TYPE_NAME: Record<string, TimeSamplingProcedure> = {
  "partial interval": "PARTIAL_INTERVAL",
  "partial interval recording": "PARTIAL_INTERVAL",
  "whole interval": "WHOLE_INTERVAL",
  "whole interval recording": "WHOLE_INTERVAL",
  "momentary time sampling": "MOMENTARY_TIME_SAMPLING",
}

/**
 * Procedure of a data collection type, by its catalog name. The catalog has no stable code yet
 * (requested to backend), so the name is the only thing to go by.
 */
export function resolveTimeSamplingProcedure(typeName: string | null | undefined): TimeSamplingProcedure | null {
  return PROCEDURE_BY_TYPE_NAME[(typeName ?? "").trim().toLowerCase()] ?? null
}

export function isTimeSamplingType(typeName: string | null | undefined): boolean {
  return resolveTimeSamplingProcedure(typeName) !== null
}

/** What the percentage is made of: "observed intervals" or "sampled moments" */
export function timeSamplingObservationNoun(procedure: TimeSamplingProcedure): string {
  return procedure === "MOMENTARY_TIME_SAMPLING" ? "sampled moments" : "observed intervals"
}

/** Y axis title of the chart */
export function timeSamplingAxisTitle(procedure: TimeSamplingProcedure): string {
  return procedure === "MOMENTARY_TIME_SAMPLING" ? "% of sampled moments" : "% of intervals"
}

const PROCEDURE_NAMES: Record<TimeSamplingProcedure, string> = {
  PARTIAL_INTERVAL: "partial interval recording",
  WHOLE_INTERVAL: "whole interval recording",
  MOMENTARY_TIME_SAMPLING: "momentary time sampling",
}

/**
 * Momentary time sampling looks at single moments, not at whole intervals: its fields read
 * "Sample every" and "Moments per session". Interval recording keeps the interval names.
 */
export function timeSamplingFieldLabels(typeName: string | null | undefined): {
  intervalLength: string
  recordings: string
} {
  return resolveTimeSamplingProcedure(typeName) === "MOMENTARY_TIME_SAMPLING"
    ? { intervalLength: "Sample every", recordings: "Moments per session" }
    : { intervalLength: "Interval length", recordings: "Suggested number of recordings" }
}

/** Title-cased procedure name for labels: "Partial Interval Recording" */
export function timeSamplingProcedureLabel(procedure: TimeSamplingProcedure): string {
  return PROCEDURE_NAMES[procedure].replace(/\b\w/g, (c) => c.toUpperCase())
}

const UNIT_NOUNS: Record<string, string> = {
  SECONDS: "second",
  MINUTES: "minute",
  HOURS: "hour",
  DAYS: "day",
}

/**
 * How the data is measured, as clinicians write it:
 * "30-second partial interval recording", "momentary time sampling every 2 minutes".
 * Without a usable interval length only the procedure name is returned.
 */
export function timeSamplingMethodPhrase(
  procedure: TimeSamplingProcedure,
  intervalLength?: number | null,
  unitOfTime?: string | null,
): string {
  const name = PROCEDURE_NAMES[procedure]
  const noun = UNIT_NOUNS[(unitOfTime ?? "").trim().toUpperCase()]
  if (!intervalLength || intervalLength <= 0 || !noun) return name
  const length = Math.round(intervalLength * 100) / 100
  if (procedure === "MOMENTARY_TIME_SAMPLING") {
    return `${name} every ${length === 1 ? noun : `${length} ${noun}s`}`
  }
  return `${length}-${noun} ${name}`
}

/** One decimal, the precision shown for time sampling results */
export function formatTimeSamplingPercent(value: number): string {
  return `${(Math.round(value * 10) / 10).toFixed(1)}%`
}

/**
 * Baseline value to start an objective series from, in percent. The Daily Average % the analyst
 * wrote wins; older baselines only have the count of "+" over that day's intervals.
 */
export function baselinePercent(params: {
  dailyAveragePercent?: number | null
  positives?: number | null
  intervals?: number | null
}): number | null {
  const { dailyAveragePercent, positives, intervals } = params
  if (dailyAveragePercent != null && Number.isFinite(dailyAveragePercent)) return dailyAveragePercent
  if (positives == null || !intervals || intervals <= 0) return null
  return Math.min(100, (Math.min(positives, intervals) / intervals) * 100)
}
