"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { getAppointmentsByClient } from "@/lib/modules/schedules/services/appointments.service"
import { useDataCollectionAccessClock } from "@/lib/modules/data-collection-access/hooks/use-access-expiry"
import { isDataCollectionAccessActive } from "@/lib/modules/data-collection-access/access-window"
import type { Appointment } from "@/lib/types/appointment.types"

interface UseClientAppointmentsParams {
  clientId: string
  dateFrom: string // YYYY-MM-DD
  dateTo: string   // YYYY-MM-DD
}

interface UseClientAppointmentsResult {
  appointments: Appointment[]
  /** Map of date (YYYY-MM-DD) → Appointment for quick lookup */
  appointmentsByDate: Map<string, Appointment>
  isLoading: boolean
  /** keepOnError: a failed reload keeps the appointments already on screen */
  refetch: (options?: { keepOnError?: boolean }) => Promise<void>
}

export function useClientAppointments(
  params: UseClientAppointmentsParams,
): UseClientAppointmentsResult {
  const { clientId, dateFrom, dateTo } = params
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const requestIdRef = useRef(0)

  const fetchData = useCallback(async (options?: { keepOnError?: boolean }) => {
    if (!clientId || !dateFrom || !dateTo) {
      return
    }

    const id = ++requestIdRef.current
    setIsLoading(true)
    try {
      const data = await getAppointmentsByClient(clientId, dateFrom, dateTo)
      // Only apply if this is still the latest request (prevents stale responses)
      if (id === requestIdRef.current) {
        setAppointments(data)
      }
    } catch {
      if (id === requestIdRef.current && !options?.keepOnError) {
        setAppointments([])
      }
    } finally {
      if (id === requestIdRef.current) {
        setIsLoading(false)
      }
    }
  }, [clientId, dateFrom, dateTo])

  useEffect(() => {
    void fetchData()
  }, [fetchData])

  // When a Data Collection Access (SCRUM-309) ends, the map is rebuilt so the datasheets judge
  // canChangeDataCollection again without reloading anything
  const accessUntils = useMemo(() => appointments.map((apt) => apt.dataCollectionAccessUntil), [appointments])
  const { now: accessNow } = useDataCollectionAccessClock(accessUntils)
  // Changes only when an access actually ends, not on every check
  const activeAccessKey = appointments
    .filter((apt) => isDataCollectionAccessActive(apt.dataCollectionAccessUntil, accessNow))
    .map((apt) => apt.id)
    .join("|")

  const appointmentsByDate = useMemo((): Map<string, Appointment> => {
    void activeAccessKey
    const map = new Map<string, Appointment>()
    for (const apt of appointments) {
      const date = apt.date ?? apt.startsAt?.slice(0, 10)
      if (!date) continue
      map.set(date, apt)
    }
    return map
  }, [appointments, activeAccessKey])

  return {
    appointments,
    appointmentsByDate,
    isLoading,
    refetch: fetchData,
  }
}
