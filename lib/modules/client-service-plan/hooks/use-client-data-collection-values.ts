"use client"

import { useCallback, useEffect, useState } from "react"

import {
  getClientDataCollectionValues,
  upsertClientDataCollectionValue,
} from "@/lib/modules/client-service-plan/services/client-data-collection-values.service"
import type {
  ClientDataCollectionRecord,
  UpsertClientDataCollectionDto,
} from "@/lib/types/client-data-collection.types"

interface UseClientDataCollectionValuesParams {
  clientServicePlanCategoryItemId: string
  startDate: string // YYYY-MM-DD
  endDate: string   // YYYY-MM-DD
  /** The collections of an Assessment / Reassessment PDF; the dates are then not needed */
  assessmentId?: string | null
}

interface UseClientDataCollectionValuesResult {
  records: ClientDataCollectionRecord[]
  /** Map of date (YYYY-MM-DD) → record for quick lookup */
  recordsByDate: Map<string, ClientDataCollectionRecord>
  isLoading: boolean
  error: string | null
  /**
   * Date window the current `records` were loaded for (null while nothing was loaded, after an
   * error, or for an assessment). A date inside it without a record has no data in backend.
   */
  loadedRange: { startDate: string; endDate: string } | null
  /** Save a single value (upsert). Refreshes records on success. */
  saveValue: (dto: UpsertClientDataCollectionDto) => Promise<void>
  isSaving: boolean
  /** `keepOnError` leaves the loaded records as they are when the reload fails */
  refetch: (options?: { keepOnError?: boolean }) => Promise<void>
}

export function useClientDataCollectionValues(
  params: UseClientDataCollectionValuesParams,
): UseClientDataCollectionValuesResult {
  const { clientServicePlanCategoryItemId, startDate, endDate } = params
  const assessmentId = params.assessmentId ?? undefined
  const hasQuery = !!clientServicePlanCategoryItemId && (!!assessmentId || (!!startDate && !!endDate))
  const [records, setRecords] = useState<ClientDataCollectionRecord[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loadedRange, setLoadedRange] = useState<{ startDate: string; endDate: string } | null>(null)

  const fetch = useCallback(async (options?: { keepOnError?: boolean }) => {
    if (!hasQuery) {
      setRecords([])
      setLoadedRange(null)
      setIsLoading(false)
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      const data = await getClientDataCollectionValues({
        clientServicePlanCategoryItemId,
        startDate,
        endDate,
        assessmentId,
      })
      setRecords(data)
      setLoadedRange(assessmentId ? null : { startDate, endDate })
    } catch (err) {
      if (options?.keepOnError) return
      setError(err instanceof Error ? err.message : "Failed to load data collection values")
      setRecords([])
      setLoadedRange(null)
    } finally {
      setIsLoading(false)
    }
  }, [clientServicePlanCategoryItemId, startDate, endDate, assessmentId, hasQuery])

  useEffect(() => {
    let active = true

    void (async () => {
      if (!hasQuery) {
        setRecords([])
        setLoadedRange(null)
        return
      }

      setIsLoading(true)
      setError(null)

      try {
        const data = await getClientDataCollectionValues({
          clientServicePlanCategoryItemId,
          startDate,
          endDate,
          assessmentId,
        })
        if (!active) return
        setRecords(data)
        setLoadedRange(assessmentId ? null : { startDate, endDate })
      } catch (err) {
        if (!active) return
        setError(err instanceof Error ? err.message : "Failed to load data collection values")
        setRecords([])
        setLoadedRange(null)
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
    }
  }, [clientServicePlanCategoryItemId, startDate, endDate, assessmentId, hasQuery])

  const recordsByDate = useCallback(() => {
    const map = new Map<string, ClientDataCollectionRecord>()
    for (const rec of records) {
      // Normalize to YYYY-MM-DD (API returns date-only)
      const dateKey = rec.date.slice(0, 10)
      map.set(dateKey, rec)
    }
    return map
  }, [records])

  const saveValue = useCallback(
    async (dto: UpsertClientDataCollectionDto) => {
      setIsSaving(true)
      try {
        await upsertClientDataCollectionValue(dto)
        // Refetch to get updated records
        await fetch()
      } finally {
        setIsSaving(false)
      }
    },
    [fetch],
  )

  return {
    records,
    recordsByDate: recordsByDate(),
    isLoading,
    error,
    loadedRange,
    saveValue,
    isSaving,
    refetch: fetch,
  }
}
