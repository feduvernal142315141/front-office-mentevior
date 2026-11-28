"use client"

import { useEffect, useState } from "react"
import {
  getPeriodCatalog,
  type PeriodCatalogItem,
} from "@/lib/modules/client-service-plan/services/period-catalog.service"
import { parseObjectivePeriod, type ObjectivePeriod } from "./evaluation"

/** One request shared by every chart on screen (the charts tab mounts one per item) */
let catalogRequest: Promise<PeriodCatalogItem[]> | null = null

function loadPeriodCatalog(): Promise<PeriodCatalogItem[]> {
  catalogRequest ??= getPeriodCatalog()
    .catch(() => [])
    .then((items) => {
      // A failed load must not stick for the rest of the session
      if (items.length === 0) catalogRequest = null
      return items
    })
  return catalogRequest
}

export function useObjectivePeriod(periodCatalogId: string | undefined): ObjectivePeriod | null {
  const [catalog, setCatalog] = useState<PeriodCatalogItem[]>([])

  useEffect(() => {
    if (!periodCatalogId) return
    let active = true
    void loadPeriodCatalog().then((items) => {
      if (active) setCatalog(items)
    })
    return () => {
      active = false
    }
  }, [periodCatalogId])

  return parseObjectivePeriod(catalog.find((item) => item.id === periodCatalogId)?.name)
}
