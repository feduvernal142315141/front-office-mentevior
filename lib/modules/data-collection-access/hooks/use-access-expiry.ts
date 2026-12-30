"use client"

import { useEffect, useMemo, useState } from "react"
import {
  getNextAccessCheckDelayMsForAny,
  isDataCollectionAccessActive,
} from "@/lib/modules/data-collection-access/access-window"

interface AccessClock {
  now: Date
  /** The access dates that were active when this view started watching them */
  watchedKey: string | null
}

/**
 * Keeps Data Collection Access dates (SCRUM-309) current while a view stays open: checks again when
 * the next one ends (at most every ACCESS_CHECK_MAX_DELAY_MS, so long accesses never overflow
 * setTimeout) and whenever the tab comes back (visibilitychange, focus, pageshow). Does nothing
 * without an active access. Returns the clock to judge them with.
 */
export function useDataCollectionAccessClock(untils: readonly (string | null | undefined)[]) {
  const [clock, setClock] = useState<AccessClock>(() => ({ now: new Date(), watchedKey: null }))
  const key = untils.filter((u): u is string => !!u).sort().join("|")

  useEffect(() => {
    if (!key) return
    const dates = key.split("|")
    if (getNextAccessCheckDelayMsForAny(dates) === null) {
      // Already ended when they arrived: refresh the clock so a stale `now` cannot show them as active
      setClock((prev) => ({ ...prev, now: new Date() }))
      return
    }

    let timer: ReturnType<typeof setTimeout> | undefined
    let disposed = false

    const check = () => {
      if (disposed) return
      if (timer) clearTimeout(timer)
      timer = undefined
      const current = new Date()
      setClock({ now: current, watchedKey: key })
      const delay = getNextAccessCheckDelayMsForAny(dates, current)
      if (delay !== null) timer = setTimeout(check, delay)
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") check()
    }

    check()
    document.addEventListener("visibilitychange", onVisibilityChange)
    window.addEventListener("focus", check)
    window.addEventListener("pageshow", check)
    return () => {
      disposed = true
      if (timer) clearTimeout(timer)
      document.removeEventListener("visibilitychange", onVisibilityChange)
      window.removeEventListener("focus", check)
      window.removeEventListener("pageshow", check)
    }
  }, [key])

  return { now: clock.now, watched: !!key && clock.watchedKey === key }
}

/**
 * One access on an open note. `expired` is true only for an access that was active here and ended
 * without reloading; an access that had already ended on load counts as no access, as before.
 */
export function useDataCollectionAccessExpiry(dataCollectionAccessUntil: string | null | undefined) {
  const untils = useMemo(() => [dataCollectionAccessUntil], [dataCollectionAccessUntil])
  const { now, watched } = useDataCollectionAccessClock(untils)
  return {
    now,
    expired: watched && !isDataCollectionAccessActive(dataCollectionAccessUntil, now),
  }
}
