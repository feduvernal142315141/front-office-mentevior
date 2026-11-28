/**
 * A datasheet loads one date window at a time but keeps what it already showed. Seeding a new
 * window must only touch its own dates: the saved reference of other dates has to survive
 * (otherwise they look like unsaved edits) and so does anything typed but not saved yet.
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
}): Record<string, T> {
  const { current, saved, loaded, isSame } = params
  const next = { ...current }
  for (const [dateKey, entry] of Object.entries(loaded)) {
    const hasUnsavedEdit = current[dateKey] !== undefined && !isSame(current[dateKey], saved[dateKey])
    if (!hasUnsavedEdit) next[dateKey] = entry
  }
  return next
}
