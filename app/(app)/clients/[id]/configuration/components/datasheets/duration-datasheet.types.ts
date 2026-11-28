import { ServicePlanValueType } from "@/lib/modules/service-plans/constants/service-plan-data-collection.enums"

export { getDateKey, parseLocalDate } from "./datasheet-utils"

export interface DurationDayEntry {
  recordings: (number | null)[]
  numberOfRecordings: number
  initials: string
  environmentalNote: string
}

export type DurationWeekEntries = Record<string, DurationDayEntry>

export function createEmptyDurationDayEntry(numberOfRecordings: number): DurationDayEntry {
  return {
    recordings: Array.from({ length: numberOfRecordings }, () => null),
    numberOfRecordings,
    initials: "",
    environmentalNote: "",
  }
}

/** Get filled (non-null) recording values */
export function getFilledRecordings(entry: DurationDayEntry): number[] {
  return entry.recordings.filter((v): v is number => v !== null)
}

/** Calculate daily aggregate based on method (TOTAL = sum, AVERAGE = mean) */
export function calculateDailyAggregate(
  entry: DurationDayEntry,
  method: ServicePlanValueType,
): number | null {
  const filled = getFilledRecordings(entry)
  if (filled.length === 0) return null

  if (method === ServicePlanValueType.TOTAL) {
    return filled.reduce((a, b) => a + b, 0)
  }
  // AVERAGE
  return filled.reduce((a, b) => a + b, 0) / filled.length
}
