"use client"

import { useCallback, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import type { AppointmentNoteCategory } from "@/lib/types/appointment-note.types"
import { toSessionDateKey } from "@/lib/modules/appointment-notes/utils/treatment-gate"
import {
  applySavedChanges,
  diffUnlockedDataCollection,
  getUnlockedSaveError,
  pendingUnlockedItemIds,
  saveUnlockedDataCollection,
  type SavedDataCollectionChange,
} from "../save-unlocked-data-collection"

interface UnlockedNote {
  id: string
  categories: AppointmentNoteCategory[]
  serviceDetails?: { date?: string | null } | null
  dataCollectionAccessUntil: string | null
}

/**
 * Item by item save of a closed or locked note (SCRUM-309). After a failure the entries that did
 * not reach backend stay on screen and pending; the ones that did are not sent again.
 */
export function useUnlockedDataCollectionSave(params: {
  note: UnlockedNote | null
  appointmentId: string | null
  categoryItems: Record<string, { value: number | null; environmentalChange: string } | undefined>
  lockedItemIds: Set<string>
  refetch: (options?: { silent?: boolean }) => Promise<void>
  /** A save was rejected because this access date expired */
  onAccessExpired: (accessUntil: string | null) => void
}) {
  const { note, appointmentId, categoryItems, lockedItemIds, refetch, onAccessExpired } = params
  const [isSaving, setIsSaving] = useState(false)
  const [failedNoteId, setFailedNoteId] = useState<string | null>(null)
  // What backend confirmed on top of the loaded note; a reloaded note replaces it
  const [confirmed, setConfirmed] = useState<{ source: UnlockedNote; categories: AppointmentNoteCategory[] } | null>(null)
  // Saved values to compare against when the note reloads after a failed save
  const baselineRef = useRef<{ noteId: string; categories: AppointmentNoteCategory[] } | null>(null)

  const savedCategories = useMemo(
    () => (note && confirmed?.source === note ? confirmed.categories : (note?.categories ?? [])),
    [note, confirmed],
  )

  const unsavedItemIds = useMemo(
    () =>
      note && failedNoteId === note.id
        ? pendingUnlockedItemIds(savedCategories, categoryItems, lockedItemIds)
        : new Set<string>(),
    [note, failedNoteId, savedCategories, categoryItems, lockedItemIds],
  )

  /** The saved values a reloaded note has to be merged against; null when nothing failed */
  const takeReloadBaseline = useCallback((next: { id: string; categories: AppointmentNoteCategory[] }) => {
    const baseline = baselineRef.current
    if (!baseline || baseline.noteId !== next.id) return null
    baselineRef.current = { noteId: next.id, categories: next.categories }
    return baseline.categories
  }, [])

  const save = useCallback(async (): Promise<string | null> => {
    if (!note || !appointmentId) return null
    const date = toSessionDateKey(note.serviceDetails?.date)
    if (!date) return null
    const changes = diffUnlockedDataCollection(savedCategories, categoryItems, lockedItemIds)
    if (changes.upserts.length + changes.deletes.length === 0) {
      setFailedNoteId(null)
      toast.info("There are no data collection changes to save")
      return null
    }
    setIsSaving(true)
    const saved: SavedDataCollectionChange[] = []
    try {
      await saveUnlockedDataCollection({ appointmentId, date, changes, onSaved: (change) => saved.push(change) })
      baselineRef.current = null
      setFailedNoteId(null)
      void refetch()
      return note.id
    } catch (error) {
      const { message, accessExpired } = getUnlockedSaveError(error, note.dataCollectionAccessUntil)
      toast.error(message)
      const categories = applySavedChanges(savedCategories, saved)
      baselineRef.current = { noteId: note.id, categories }
      setConfirmed({ source: note, categories })
      setFailedNoteId(note.id)
      if (accessExpired) onAccessExpired(note.dataCollectionAccessUntil)
      // Silent: a loading or error screen would hide the entries that are still unsaved
      else void refetch({ silent: true })
      return null
    } finally {
      setIsSaving(false)
    }
  }, [note, appointmentId, savedCategories, categoryItems, lockedItemIds, refetch, onAccessExpired])

  return { save, isSaving, unsavedItemIds, takeReloadBaseline }
}
