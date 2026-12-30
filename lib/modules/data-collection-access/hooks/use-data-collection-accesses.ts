"use client"

import { useCallback, useEffect, useState } from "react"
import type { DataCollectionAccess, DataCollectionAccessListFilters } from "@/lib/types/data-collection-access.types"
import { getDataCollectionAccesses } from "../services/data-collection-access.service"

interface UseDataCollectionAccessesReturn {
  accesses: DataCollectionAccess[]
  totalCount: number
  isLoading: boolean
  error: string | null
  refetch: () => Promise<void>
}

/** Paginated list of the company's data collection accesses (page is 0-based). */
export function useDataCollectionAccesses(
  page: number,
  pageSize: number,
  filters: DataCollectionAccessListFilters,
): UseDataCollectionAccessesReturn {
  const { providerId, clientId, status } = filters
  const [accesses, setAccesses] = useState<DataCollectionAccess[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshIndex, setRefreshIndex] = useState(0)

  useEffect(() => {
    let isActive = true

    void (async () => {
      setIsLoading(true)
      setError(null)
      try {
        const { entities, pagination } = await getDataCollectionAccesses({
          filters: { providerId, clientId, status },
          page,
          pageSize,
        })
        if (isActive) {
          setAccesses(entities)
          setTotalCount(pagination.total)
        }
      } catch (err) {
        if (isActive) {
          setError(err instanceof Error ? err.message : "Failed to fetch data collection access")
          setAccesses([])
          setTotalCount(0)
        }
      } finally {
        if (isActive) setIsLoading(false)
      }
    })()

    return () => {
      isActive = false
    }
  }, [page, pageSize, providerId, clientId, status, refreshIndex])

  const refetch = useCallback(async () => {
    setRefreshIndex((i) => i + 1)
  }, [])

  return { accesses, totalCount, isLoading, error, refetch }
}
