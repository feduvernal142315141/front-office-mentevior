"use client"

import { useCallback } from "react"
import { format } from "date-fns"
import { toast } from "sonner"
import { useAlert } from "@/lib/contexts/alert-context"
import { deleteClientDataCollectionValue } from "@/lib/modules/client-service-plan/services/client-data-collection-values.service"
import type { Appointment } from "@/lib/types/appointment.types"
import { canChangeDataCollection } from "@/lib/modules/data-collection-access/access-window"
import { saveErrorMessage, savedRecordForDate } from "./appointments-for-dates"
import { parseLocalDate } from "./datasheet-utils"

/**
 * "Clear day": removes a recorded session day with DELETE /client-data-collection/{id}.
 * Emptying a cell can't do it, because that saves 0, a real measurement (in a reduction goal it
 * even counts as success). Only a saved, editable day without unsaved edits can be cleared.
 */
export function useClearDay(params: {
  records: { id: string; date: string }[]
  canEdit: boolean
  isBaselineDate: (dateKey: string) => boolean
  canCollect: (dateKey: string) => boolean
  appointmentsByDate: Map<string, Appointment>
  /** Dates with unsaved edits: they are saved or discarded first */
  pendingDateKeys: () => string[]
  /** Forces the grid to take the reloaded records */
  onCleared: () => void
  refetch: () => Promise<void>
  onItemsReload?: () => Promise<void>
}) {
  const { records, canEdit, isBaselineDate, canCollect, appointmentsByDate, pendingDateKeys, onCleared, refetch, onItemsReload } = params
  const alert = useAlert()

  const canClearDay = useCallback(
    (dateKey: string) => {
      if (!canEdit || isBaselineDate(dateKey) || !canCollect(dateKey)) return false
      if (!savedRecordForDate(records, dateKey)) return false
      const appointment = appointmentsByDate.get(dateKey)
      // A blocked appointment is only editable through an active Data Collection Access (SCRUM-309)
      if (!canChangeDataCollection(appointment)) return false
      return !pendingDateKeys().includes(dateKey)
    },
    [canEdit, isBaselineDate, canCollect, records, appointmentsByDate, pendingDateKeys],
  )

  const clearDay = useCallback(
    (dateKey: string) => {
      const record = savedRecordForDate(records, dateKey)
      if (!record) return
      const label = format(parseLocalDate(dateKey), "MMM d")
      alert.confirm({
        title: `Clear data for ${label}?`,
        description:
          `Only the data collected for this item on ${label} is deleted; the appointment and its session note are kept. The objectives are re-evaluated. To record that the behavior did not occur, enter 0 instead.`,
        confirmText: "Clear data",
        onConfirm: async () => {
          try {
            await deleteClientDataCollectionValue(record.id)
          } catch (error) {
            toast.error(saveErrorMessage(error, "Failed to clear the data"))
            return
          }
          onCleared()
          await refetch()
          await onItemsReload?.()
          toast.success(`Data for ${label} cleared`)
        },
      })
    },
    [records, alert, onCleared, refetch, onItemsReload],
  )

  return { canClearDay, clearDay }
}
