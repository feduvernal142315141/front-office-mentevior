"use client"

import { useMemo } from "react"
import { addDays, format } from "date-fns"
import { useClientDataCollectionValues } from "@/lib/modules/client-service-plan/hooks/use-client-data-collection-values"
import { parseLocalDate } from "./datasheet-utils"

/** Lower bound of the request: anything saved before treatment starts, however old */
const PRE_TREATMENT_FROM = "2000-01-01"

/**
 * Data saved before the first objective's Start date (SCRUM-312). Capture is blocked there, so
 * it shouldn't exist and the chart doesn't plot it; the grid still has to reach those days so
 * they can be reviewed and cleared. Normally the request returns nothing.
 */
export function usePreTreatmentData(itemId: string, treatmentStart: string | null) {
  const endDate = treatmentStart ? format(addDays(parseLocalDate(treatmentStart), -1), "yyyy-MM-dd") : ""
  const { records, refetch } = useClientDataCollectionValues({
    clientServicePlanCategoryItemId: treatmentStart ? itemId : "",
    startDate: endDate ? PRE_TREATMENT_FROM : "",
    endDate,
  })

  const dateKeys = useMemo(() => new Set(records.map((r) => r.date.slice(0, 10))), [records])
  const earliest = useMemo(() => {
    const keys = [...dateKeys].sort()
    return keys.length > 0 ? parseLocalDate(keys[0]) : undefined
  }, [dateKeys])

  return { dateKeys, earliest, refetch }
}
