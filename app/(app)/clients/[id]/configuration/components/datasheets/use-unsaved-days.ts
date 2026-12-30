"use client"

import { useCallback, useState } from "react"

/**
 * Days whose last save failed, while they still differ from what is saved: discarding or saving
 * them clears the mark by itself.
 */
export function useUnsavedDays(itemId: string, getChangedDateKeys: () => string[]) {
  const [failure, setFailure] = useState<{ itemId: string; dateKeys: string[] } | null>(null)

  const markUnsaved = useCallback((dateKeys: string[]) => setFailure({ itemId, dateKeys }), [itemId])

  const changed = failure?.itemId === itemId ? new Set(getChangedDateKeys()) : null
  const unsavedDays = new Set(changed ? failure!.dateKeys.filter((key) => changed.has(key)) : [])

  return { unsavedDays, markUnsaved }
}
