import { sortObjectivesByStart, type ChartObjectiveLike } from "./objectives"

/**
 * Treatment starts on the Start date of the item's first objective (STO1). Data is only
 * collected from that day on: before it there are only the configured baselines.
 */
export const TREATMENT_NOT_STARTED_MESSAGE =
  "Start treatment to collect data and update the appointment date if necessary."

/** "YYYY-MM-DD" of the first objective's Start date, or null while no objective has one */
export function treatmentStartKey(objectives?: ChartObjectiveLike[] | null): string | null {
  const first = sortObjectivesByStart(objectives)[0]
  return first?.startDate ? first.startDate.slice(0, 10) : null
}

/** Whether data can be collected on a day: treatment has a Start date and the day is on or after it */
export function isTreatmentDay(dateKey: string, startKey: string | null): boolean {
  return startKey !== null && dateKey >= startKey
}
