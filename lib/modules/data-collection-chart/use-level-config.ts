"use client"

import { useEffect, useState } from "react"
import {
  getClientCategoryDataCollection,
  getClientItemDataCollection,
} from "@/lib/modules/client-service-plan/services/client-data-collection.service"
import type { DataCollectionConfig, ItemDataCollectionConfig } from "@/lib/types/data-collection.types"

/**
 * Loads a data collection level. A failure is not fatal for a chart: it falls back to the
 * default appearance, so errors resolve to `null`.
 */
function useLevelConfig<T>(id: string | undefined, load: (id: string) => Promise<T | null>) {
  const [state, setState] = useState<{ id: string; config: T | null } | null>(null)

  useEffect(() => {
    if (!id) return
    let active = true
    load(id)
      .catch(() => null)
      .then((config) => {
        if (active) setState({ id, config })
      })
    return () => {
      active = false
    }
  }, [id, load])

  const isCurrent = !!id && state?.id === id
  return { config: isCurrent ? state.config : null, isLoading: !!id && !isCurrent }
}

export function useItemLevelConfig(clientServicePlanCategoryItemId: string | undefined) {
  return useLevelConfig<ItemDataCollectionConfig>(clientServicePlanCategoryItemId, getClientItemDataCollection)
}

export function useCategoryLevelConfig(clientServicePlanCategoryId: string | undefined) {
  return useLevelConfig<DataCollectionConfig>(clientServicePlanCategoryId, getClientCategoryDataCollection)
}
