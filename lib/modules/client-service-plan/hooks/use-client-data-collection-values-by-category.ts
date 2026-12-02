"use client"

import { useCallback, useEffect, useMemo, useState } from "react"

import { getClientDataCollectionValuesByCategory } from "@/lib/modules/client-service-plan/services/client-data-collection-values.service"
import type { ClientDataCollectionRecord } from "@/lib/types/client-data-collection.types"

interface UseClientDataCollectionValuesByCategoryResult {
  /** Registros por `clientServicePlanCategoryItemId` */
  recordsByItemId: Map<string, ClientDataCollectionRecord[]>
  isLoading: boolean
  error: string | null
  refetch: () => Promise<void>
}

/**
 * Data collections de todos los items de una categoría en un rango de fechas
 * (`GET …/by-category-id/{categoryId}`). Una sola llamada reemplaza el N×GET
 * por item que usaban las gráficas agregadas. Con `assessmentId` trae las
 * collections del PDF de esa evaluación y no usa las fechas.
 */
export function useClientDataCollectionValuesByCategory(
  categoryId: string | null | undefined,
  startDate: string,
  endDate: string,
  assessmentId?: string | null,
): UseClientDataCollectionValuesByCategoryResult {
  const hasQuery = !!categoryId && (!!assessmentId || (!!startDate && !!endDate))
  const [recordsByItemId, setRecordsByItemId] = useState<Map<string, ClientDataCollectionRecord[]>>(
    () => new Map(),
  )
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetch = useCallback(async () => {
    if (!categoryId || !hasQuery) {
      setRecordsByItemId(new Map())
      setIsLoading(false)
      setError(null)
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      const groups = await getClientDataCollectionValuesByCategory(categoryId, startDate, endDate, assessmentId ?? undefined)
      const next = new Map<string, ClientDataCollectionRecord[]>()
      for (const group of groups) {
        next.set(group.clientServicePlanCategoryItemId, group.dataCollection)
      }
      setRecordsByItemId(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load data collection values")
      setRecordsByItemId(new Map())
    } finally {
      setIsLoading(false)
    }
  }, [categoryId, startDate, endDate, assessmentId, hasQuery])

  useEffect(() => {
    let active = true

    void (async () => {
      if (!categoryId || !hasQuery) {
        if (active) {
          setRecordsByItemId(new Map())
          setIsLoading(false)
          setError(null)
        }
        return
      }

      setIsLoading(true)
      setError(null)

      try {
        const groups = await getClientDataCollectionValuesByCategory(categoryId, startDate, endDate, assessmentId ?? undefined)
        if (!active) return
        const next = new Map<string, ClientDataCollectionRecord[]>()
        for (const group of groups) {
          next.set(group.clientServicePlanCategoryItemId, group.dataCollection)
        }
        setRecordsByItemId(next)
      } catch (err) {
        if (!active) return
        setError(err instanceof Error ? err.message : "Failed to load data collection values")
        setRecordsByItemId(new Map())
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
    }
  }, [categoryId, startDate, endDate, assessmentId, hasQuery])

  return useMemo(
    () => ({
      recordsByItemId,
      isLoading,
      error,
      refetch: fetch,
    }),
    [recordsByItemId, isLoading, error, fetch],
  )
}
