"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type { Appointment } from "@/lib/types/appointment.types"
import type { DashboardPeriod, DashboardScope } from "@/lib/types/dashboard.types"
import { getAppointments } from "@/lib/modules/schedules/services/appointments.service"

interface UseDashboardScheduleReturn {
  appointments: Appointment[]
  isLoading: boolean
  error: string | null
  refetch: () => Promise<void>
}

/**
 * Citas del "Schedule" del dashboard para el rango pedido (SCRUM-311 punto 3).
 *
 * Usa el mismo `GET /appointment` del calendario (el backend ya lo recorta por
 * rol). Con alcance "Just me" se filtra por el proveedor logueado, igual que el
 * formulario de citas usa `user.id` como `providerId`.
 */
export function useDashboardSchedule({
  scope,
  userId,
  range,
  enabled,
}: {
  scope: DashboardScope | null
  userId?: string
  range: DashboardPeriod
  enabled: boolean
}): UseDashboardScheduleReturn {
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const requestIdRef = useRef(0)

  const providerId = scope === "me" ? userId : undefined
  const ready = enabled && scope !== null && (scope !== "me" || !!userId)
  const { startDate, endDate } = range

  const load = useCallback(async () => {
    if (!ready) return
    const requestId = ++requestIdRef.current
    setIsLoading(true)
    setError(null)

    try {
      const data = await getAppointments({ dateFrom: startDate, dateTo: endDate, providerId })
      if (requestId !== requestIdRef.current) return
      setAppointments([...data].sort((a, b) => a.startsAt.localeCompare(b.startsAt)))
    } catch (err) {
      if (requestId !== requestIdRef.current) return
      setAppointments([])
      setError(err instanceof Error ? err.message : "Failed to load the schedule")
    } finally {
      if (requestId === requestIdRef.current) setIsLoading(false)
    }
  }, [ready, providerId, startDate, endDate])

  useEffect(() => {
    if (!enabled) setIsLoading(false)
    void load()
  }, [load, enabled])

  return { appointments, isLoading, error, refetch: load }
}
