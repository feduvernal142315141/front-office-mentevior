import type { AppointmentNoteCategory } from "@/lib/types/appointment-note.types"
import {
  deleteClientDataCollectionValue,
  upsertClientDataCollectionValue,
} from "@/lib/modules/client-service-plan/services/client-data-collection-values.service"
import { formatAccessExpiredError, isAccessExpiryRejection } from "./access-window"

type EditedItems = Record<string, { value: number | null; environmentalChange: string } | undefined>

export interface UnlockedDataCollectionChanges {
  upserts: { itemId: string; value: number; environmentalChange: string | null }[]
  /** Saved records whose value was emptied */
  deletes: string[]
}

function sameText(a: string | null | undefined, b: string | null | undefined): boolean {
  return (a ?? "").trim() === (b ?? "").trim()
}

/**
 * On a closed or locked note opened by a Data Collection Access (SCRUM-309) the note PUT is still
 * rejected, so only the items that changed are sent, one by one. An emptied value deletes the
 * saved record; an item without a value that was never saved is left alone, and so are the items
 * whose treatment had not started on that day (capture is not allowed there).
 */
export function diffUnlockedDataCollection(
  categories: AppointmentNoteCategory[],
  edited: EditedItems,
  lockedItemIds: Set<string> = new Set(),
): UnlockedDataCollectionChanges {
  const changes: UnlockedDataCollectionChanges = { upserts: [], deletes: [] }
  for (const category of categories) {
    for (const item of category.items) {
      const edit = edited[item.id]
      if (!edit || lockedItemIds.has(item.id)) continue
      const valueChanged = edit.value !== item.value
      const envChanged = !sameText(edit.environmentalChange, item.environmentalChange)
      if (!valueChanged && !envChanged) continue
      if (edit.value == null) {
        if (item.dataCollectionId) changes.deletes.push(item.dataCollectionId)
        continue
      }
      changes.upserts.push({
        itemId: item.id,
        value: edit.value,
        environmentalChange: edit.environmentalChange.trim() || null,
      })
    }
  }
  return changes
}

/**
 * Message for a failed unlocked save. A 422 reads as an expired access only when the access already
 * ended or ends within ACCESS_EXPIRY_MARGIN_MS (the server's message is kept); anything else keeps
 * its own message.
 */
export function getUnlockedSaveError(
  error: unknown,
  dataCollectionAccessUntil: string | null | undefined,
  now: Date = new Date(),
): { message: string; accessExpired: boolean } {
  const message = error instanceof Error && error.message ? error.message : "Failed to save data collection"
  const status = error && typeof error === "object" && "status" in error ? (error as { status: unknown }).status : null
  if (isAccessExpiryRejection(typeof status === "number" ? status : null, dataCollectionAccessUntil, now)) {
    return { message: formatAccessExpiredError(error instanceof Error ? error.message : null), accessExpired: true }
  }
  return { message, accessExpired: false }
}

/** A change backend confirmed, needed to know what is still pending after a partial failure */
export type SavedDataCollectionChange =
  | { type: "upsert"; itemId: string; value: number; environmentalChange: string | null; recordId: string }
  | { type: "delete"; recordId: string }

/** The saved values of the note once the confirmed changes are applied */
export function applySavedChanges(
  categories: AppointmentNoteCategory[],
  saved: SavedDataCollectionChange[],
): AppointmentNoteCategory[] {
  if (saved.length === 0) return categories
  return categories.map((category) => ({
    ...category,
    items: category.items.map((item) => {
      for (const change of saved) {
        if (change.type === "upsert" && change.itemId === item.id) {
          return {
            ...item,
            value: change.value,
            environmentalChange: change.environmentalChange,
            dataCollectionId: change.recordId || item.dataCollectionId,
          }
        }
        if (change.type === "delete" && change.recordId === item.dataCollectionId) {
          return { ...item, value: null, environmentalChange: null, dataCollectionId: null }
        }
      }
      return item
    }),
  }))
}

/** Items a new save would still send */
export function pendingUnlockedItemIds(
  categories: AppointmentNoteCategory[],
  edited: EditedItems,
  lockedItemIds: Set<string> = new Set(),
): Set<string> {
  const { upserts, deletes } = diffUnlockedDataCollection(categories, edited, lockedItemIds)
  const pending = new Set(upserts.map((change) => change.itemId))
  for (const category of categories) {
    for (const item of category.items) {
      if (item.dataCollectionId && deletes.includes(item.dataCollectionId)) pending.add(item.id)
    }
  }
  return pending
}

/**
 * Form items after reloading the same note following a failed save: what the user changed against
 * the previously saved values stays on screen, emptied values included; the rest takes what came.
 */
export function mergeUnsavedItems(
  previous: AppointmentNoteCategory[],
  next: AppointmentNoteCategory[],
  current: Record<string, { value: number | null; environmentalChange: string } | undefined>,
): Record<string, { value: number | null; environmentalChange: string }> {
  const before = new Map(previous.flatMap((category) => category.items).map((item) => [item.id, item]))
  const merged: Record<string, { value: number | null; environmentalChange: string }> = {}
  for (const category of next) {
    for (const item of category.items) {
      const edit = current[item.id]
      const old = before.get(item.id)
      const unsaved =
        !!edit && !!old && (edit.value !== old.value || !sameText(edit.environmentalChange, old.environmentalChange))
      merged[item.id] = unsaved ? edit : { value: item.value, environmentalChange: item.environmentalChange ?? "" }
    }
  }
  return merged
}

/**
 * Saves the changes with PUT and DELETE /client-data-collection; returns how many were sent.
 * It stops at the first failure; `onSaved` reports each change backend accepted before it.
 */
export async function saveUnlockedDataCollection(params: {
  appointmentId: string
  /** Session date, `yyyy-MM-dd` */
  date: string
  changes: UnlockedDataCollectionChanges
  onSaved?: (change: SavedDataCollectionChange) => void
}): Promise<number> {
  const { appointmentId, date, changes, onSaved } = params
  for (const change of changes.upserts) {
    const recordId = await upsertClientDataCollectionValue({
      clientServicePlanCategoryItemId: change.itemId,
      appointmentId,
      date,
      value: change.value,
      environmentalChange: change.environmentalChange,
    })
    onSaved?.({ type: "upsert", ...change, recordId })
  }
  for (const recordId of changes.deletes) {
    await deleteClientDataCollectionValue(recordId)
    onSaved?.({ type: "delete", recordId })
  }
  return changes.upserts.length + changes.deletes.length
}
