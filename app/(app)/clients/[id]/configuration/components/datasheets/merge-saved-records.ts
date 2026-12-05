/**
 * A datasheet loads one date window at a time but keeps what it already showed. Seeding a new
 * window must only touch its own dates: the saved reference of other dates has to survive
 * (otherwise they look like unsaved edits) and so does anything typed but not saved yet.
 *
 * A date inside the loaded window that no longer comes back has no record in backend anymore
 * (cleared, or moved to another date): the grid stops showing its old value, unless the user is
 * editing that day.
 */
export function mergeSavedEntries<T>(params: {
  /** What the grid shows now */
  current: Record<string, T>
  /** Saved reference the grid is compared against */
  saved: Record<string, T>
  /** Entries built from the records just loaded */
  loaded: Record<string, T>
  /** Whether both cells hold the same data; either may be missing (an empty cell) */
  isSame: (a: T | undefined, b: T | undefined) => boolean
  /** Dates the load covered (without baseline days); omit it when the window is unknown */
  isLoadedDate?: (dateKey: string) => boolean
}): Record<string, T> {
  const { current, saved, loaded, isSame, isLoadedDate } = params
  const next = { ...current }
  for (const [dateKey, entry] of Object.entries(loaded)) {
    const hasUnsavedEdit = current[dateKey] !== undefined && !isSame(current[dateKey], saved[dateKey])
    if (!hasUnsavedEdit) next[dateKey] = entry
  }
  if (isLoadedDate) {
    for (const dateKey of Object.keys(current)) {
      if (dateKey in loaded || !isLoadedDate(dateKey)) continue
      const hasUnsavedEdit = !isSame(current[dateKey], saved[dateKey])
      if (!hasUnsavedEdit) delete next[dateKey]
    }
  }
  return next
}

/** The saved reference after a load: the loaded dates replace theirs, missing ones are dropped */
export function mergeSavedSnapshot<T>(params: {
  saved: Record<string, T>
  loaded: Record<string, T>
  isLoadedDate?: (dateKey: string) => boolean
}): Record<string, T> {
  const { saved, loaded, isLoadedDate } = params
  const next: Record<string, T> = {}
  for (const [dateKey, entry] of Object.entries(saved)) {
    if (isLoadedDate?.(dateKey) && !(dateKey in loaded)) continue
    next[dateKey] = entry
  }
  return { ...next, ...loaded }
}

/** Dates between two YYYY-MM-DD keys (inclusive), as a predicate */
export function dateKeyWithin(range: { startDate: string; endDate: string } | null | undefined) {
  if (!range) return undefined
  return (dateKey: string) => dateKey >= range.startDate && dateKey <= range.endDate
}
