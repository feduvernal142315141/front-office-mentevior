"use client"

import { useEffect, useState } from "react"
import { getCompanyTimeZone } from "../company-time-zone"

/** Company time zone for Data Collection Access times: undefined while loading, null if unavailable */
export function useCompanyTimeZone(): string | null | undefined {
  const [timeZone, setTimeZone] = useState<string | null | undefined>(undefined)

  useEffect(() => {
    let active = true
    void getCompanyTimeZone()
      .catch(() => null)
      .then((value) => {
        if (active) setTimeZone(value)
      })
    return () => {
      active = false
    }
  }, [])

  return timeZone
}
