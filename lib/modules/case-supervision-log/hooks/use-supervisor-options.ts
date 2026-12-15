"use client"

import { useEffect, useState } from "react"
import { getSupervisorOptions, type SupervisorOption } from "../services/supervisor-options"

export function useSupervisorOptions(clientId: string) {
  const [result, setResult] = useState<{
    clientId: string
    options: SupervisorOption[]
    error: Error | null
  } | null>(null)
  const hasClient = !!clientId && clientId !== "all"

  useEffect(() => {
    if (!clientId || clientId === "all") return
    let cancelled = false
    setResult(null)
    getSupervisorOptions(clientId).then(
      (options) => {
        if (!cancelled) setResult({ clientId, options, error: null })
      },
      (err) => {
        if (!cancelled) setResult({
          clientId,
          options: [],
          error: err instanceof Error ? err : new Error("Failed to load supervisors"),
        })
      },
    )
    return () => { cancelled = true }
  }, [clientId])

  const current = hasClient && result?.clientId === clientId ? result : null
  return {
    options: current?.options ?? [],
    isLoading: hasClient && !current,
    error: current?.error ?? null,
  }
}
