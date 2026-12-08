"use client"

import { useEffect, useRef, useState } from "react"
import type { PayerCatalogSearchItem } from "@/lib/types/payer.types"
import { getPayersService } from "../services/payers.service"

const DEBOUNCE_MS = 500

/**
 * Si el catálogo fijo de Claim.MD responde que no tiene proveedor, evitamos reintentar
 * en cada montaje durante la sesión.
 *
 * Sin esto, cada tecla del nombre lanzaba otra petición condenada a 422 — nueve letras,
 * nueve peticiones fallidas — porque el error dejaba la lista vacía y el campo volvía a
 * pedirse a sí mismo una sugerencia.
 */
let claimMdCatalogUnsupported = false

interface UsePayerCatalogSearchArgs {
  searchText: string
  payerState?: string
  enabled: boolean
}

export function usePayerCatalogSearch({
  searchText,
  payerState,
  enabled,
}: UsePayerCatalogSearchArgs) {
  const [items, setItems] = useState<PayerCatalogSearchItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [isUnsupported, setIsUnsupported] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hasSearched, setHasSearched] = useState(false)
  const requestIdRef = useRef(0)

  const knownUnsupported = claimMdCatalogUnsupported

  useEffect(() => {
    setIsUnsupported(knownUnsupported)
  }, [knownUnsupported])

  useEffect(() => {
    const requestId = ++requestIdRef.current
    setHasSearched(false)
    setError(null)
    setItems([])
    setTotalCount(0)

    if (!enabled || !searchText.trim() || knownUnsupported) {
      setIsLoading(false)
      return
    }

    const timeoutId = window.setTimeout(async () => {
      setIsLoading(true)
      try {
        const result = await getPayersService().searchPayerCatalog({
          searchText,
          payerState,
          page: 0,
          pageSize: 20,
        })

        if (result.unsupported) {
          claimMdCatalogUnsupported = true
          if (requestIdRef.current !== requestId) return
          setIsUnsupported(true)
          setItems([])
          setTotalCount(0)
          setHasSearched(true)
          return
        }

        if (requestIdRef.current !== requestId) return
        setIsUnsupported(false)
        setItems(result.items)
        setTotalCount(result.totalCount)
        setHasSearched(true)
      } catch (searchError) {
        if (requestIdRef.current !== requestId) return
        setItems([])
        setTotalCount(0)
        setError(searchError instanceof Error ? searchError.message : "Failed to search the payer catalog")
        setHasSearched(true)
      } finally {
        if (requestIdRef.current === requestId) {
          setIsLoading(false)
        }
      }
    }, DEBOUNCE_MS)

    return () => window.clearTimeout(timeoutId)
  }, [searchText, payerState, enabled, knownUnsupported])

  return { items, totalCount, isLoading, isUnsupported, error, hasSearched }
}
