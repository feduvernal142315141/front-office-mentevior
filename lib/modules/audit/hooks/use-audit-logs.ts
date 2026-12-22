"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import {
  getAuditLogsByEntityId,
  getAuditLogsByEntityName,
} from "@/lib/modules/audit/services/audit-logs.service"
import type { AuditLogListItem } from "@/lib/types/audit-log.types"

interface UseAuditLogsOptions {
  entityId?: string | null
  entityName?: string | null
  enabled?: boolean
  pageSize?: number
  filters?: string[]
  orders?: string[]
}

interface AuditLogsCursorState {
  hasNext: boolean
  nextCursorCreatedAt: string | null
  nextCursorId: string | null
}

export function useAuditLogs({
  entityId,
  entityName,
  enabled = true,
  pageSize = 25,
  filters,
  orders,
}: UseAuditLogsOptions) {
  const [logs, setLogs] = useState<AuditLogListItem[]>([])
  const [cursor, setCursor] = useState<AuditLogsCursorState>({
    hasNext: false,
    nextCursorCreatedAt: null,
    nextCursorId: null,
  })
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const requestVersion = useRef(0)
  const loadingFirstPage = useRef(false)
  const loadingMore = useRef(false)

  const loadFirstPage = useCallback(async () => {
    const version = ++requestVersion.current
    loadingMore.current = false
    setIsLoadingMore(false)
    const hasTarget = Boolean(entityId || entityName)

    if (!hasTarget || !enabled) {
      loadingFirstPage.current = false
      setLogs([])
      setCursor({ hasNext: false, nextCursorCreatedAt: null, nextCursorId: null })
      setIsLoading(false)
      setError(null)
      return
    }

    loadingFirstPage.current = true
    setIsLoading(true)
    setError(null)

    try {
      const query = { pageSize, filters, orders }
      const result = entityName
        ? await getAuditLogsByEntityName(entityName, query)
        : await getAuditLogsByEntityId(entityId as string, query)

      if (version !== requestVersion.current) return
      setLogs(result.entities)
      setCursor({
        hasNext: result.hasNext,
        nextCursorCreatedAt: result.nextCursorCreatedAt,
        nextCursorId: result.nextCursorId,
      })
    } catch (err) {
      if (version !== requestVersion.current) return
      setError(err instanceof Error ? err : new Error("Failed to fetch audit logs"))
      setLogs([])
      setCursor({ hasNext: false, nextCursorCreatedAt: null, nextCursorId: null })
    } finally {
      if (version === requestVersion.current) {
        loadingFirstPage.current = false
        setIsLoading(false)
      }
    }
  }, [enabled, entityId, entityName, filters, orders, pageSize])

  const loadMore = useCallback(async () => {
    if (
      (!entityId && !entityName) ||
      !enabled ||
      !cursor.hasNext ||
      !cursor.nextCursorCreatedAt ||
      !cursor.nextCursorId ||
      loadingFirstPage.current ||
      loadingMore.current
    ) {
      return
    }

    const version = requestVersion.current
    loadingMore.current = true
    setIsLoadingMore(true)
    setError(null)

    try {
      const query = {
        pageSize,
        filters,
        orders,
        cursorCreatedAt: cursor.nextCursorCreatedAt,
        cursorId: cursor.nextCursorId,
      }
      const result = entityName
        ? await getAuditLogsByEntityName(entityName, query)
        : await getAuditLogsByEntityId(entityId as string, query)

      if (version !== requestVersion.current) return
      setLogs((prev) => [...prev, ...result.entities])
      setCursor({
        hasNext: result.hasNext,
        nextCursorCreatedAt: result.nextCursorCreatedAt,
        nextCursorId: result.nextCursorId,
      })
    } catch (err) {
      if (version !== requestVersion.current) return
      setError(err instanceof Error ? err : new Error("Failed to fetch audit logs"))
    } finally {
      if (version === requestVersion.current) {
        loadingMore.current = false
        setIsLoadingMore(false)
      }
    }
  }, [
    cursor.hasNext,
    cursor.nextCursorCreatedAt,
    cursor.nextCursorId,
    enabled,
    entityId,
    entityName,
    filters,
    orders,
    pageSize,
  ])

  useEffect(() => {
    void loadFirstPage()
    return () => {
      requestVersion.current += 1
      loadingFirstPage.current = false
      loadingMore.current = false
    }
  }, [loadFirstPage])

  return {
    logs,
    hasNext: cursor.hasNext,
    isLoading,
    isLoadingMore,
    error,
    refresh: loadFirstPage,
    loadMore,
  }
}
