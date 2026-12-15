/**
 * Shared utilities for all datasheet types.
 */

import { getDateKey, parseLocalDate } from "@/lib/utils/date-key"

export { getDateKey, parseLocalDate }

/**
 * Days the grid hides because nothing can be collected on them: the non-baseline days among
 * the baselines and the days between the last baseline and the first objective's Start date.
 * A day in `keep` (data saved there anyway, SCRUM-312) stays visible so it can be reviewed or
 * cleared.
 */
export function computeGapDateKeys(
  baselines: { date?: string | null }[] | null | undefined,
  objectives: { startDate?: string | null }[] | null | undefined,
  keep: ReadonlySet<string> = new Set(),
): Set<string> {
  const blDates = (baselines ?? []).filter((b) => b.date).map((b) => parseLocalDate(b.date!))
  if (blDates.length === 0) return new Set<string>()
  const blDateKeys = new Set(blDates.map((d) => getDateKey(d)))
  const firstBlTime = Math.min(...blDates.map((d) => d.getTime()))
  const lastBlTime = Math.max(...blDates.map((d) => d.getTime()))
  const stoTimes = (objectives ?? []).filter((o) => o.startDate).map((o) => parseLocalDate(o.startDate!).getTime())
  const endBoundary = stoTimes.length > 0 ? Math.min(...stoTimes) : lastBlTime + 1
  if (endBoundary <= firstBlTime) return new Set<string>()

  const keys = new Set<string>()
  const add = (key: string) => {
    if (!keep.has(key)) keys.add(key)
  }
  const cursor = new Date(firstBlTime)
  cursor.setDate(cursor.getDate() + 1)
  while (cursor.getTime() <= lastBlTime) {
    const key = getDateKey(cursor)
    if (!blDateKeys.has(key)) add(key)
    cursor.setDate(cursor.getDate() + 1)
  }
  const gapCursor = new Date(lastBlTime)
  gapCursor.setDate(gapCursor.getDate() + 1)
  while (gapCursor.getTime() < endBoundary) {
    add(getDateKey(gapCursor))
    gapCursor.setDate(gapCursor.getDate() + 1)
  }
  return keys
}

/** First navigable day of the grid: the earliest baseline or saved day, whichever comes first */
export function earliestDate(...dates: (Date | null | undefined)[]): Date | undefined {
  const times = dates.filter((d): d is Date => d instanceof Date).map((d) => d.getTime())
  return times.length > 0 ? new Date(Math.min(...times)) : undefined
}
