import type { NoteStatus } from "@/lib/types/appointment-note.types"
import {
  formatAccessDateTime,
  isDataCollectionAccessActive,
} from "@/lib/modules/data-collection-access/access-window"

export interface NoteStatusInfo {
  status: NoteStatus
  label: string
  isDataCollectionEditable: boolean
  isFormEditable: boolean
  canSave: boolean
  canLock: boolean
  canActivate: boolean
  bannerVariant: "info" | "success" | "warning" | "danger"
  bannerMessage: string
  bannerDescription: string
  /** A closed or locked note whose Data Collection is open through a Data Collection Access */
  isDataCollectionUnlocked: boolean
  /** The Data Collection Access ended while the note was open: entries stay visible, read only */
  isDataCollectionAccessExpired: boolean
}

/**
 * `dataCollectionAccessUntil` (SCRUM-309): on a closed or locked note, an active Data Collection
 * Access opens only the Data Collection, saved item by item; the rest of the note stays as it is.
 * `accessExpired` (from useDataCollectionAccessExpiry): the access ended without reloading.
 */
export function deriveNoteStatusInfo(
  noteStatus: NoteStatus,
  isAdmin: boolean,
  dataCollectionAccessUntil?: string | null,
  now: Date = new Date(),
  accessExpired = false,
  // No default: it would turn "still loading" (undefined) into "unavailable" (null)
  companyTimeZone?: string | null,
): NoteStatusInfo {
  const base = baseNoteStatusInfo(noteStatus, isAdmin)
  const isClosedOrLocked = noteStatus === "close" || noteStatus === "lock"
  if (!isClosedOrLocked) return base
  if (accessExpired) {
    return {
      ...base,
      isDataCollectionAccessExpired: true,
      bannerVariant: "danger",
      bannerMessage: `Data collection access expired on ${formatAccessDateTime(dataCollectionAccessUntil, companyTimeZone)}`,
      bannerDescription:
        "Data collection is read only now. Unsaved entries stay visible but can no longer be saved. Ask an administrator to grant access again.",
    }
  }
  if (!isDataCollectionAccessActive(dataCollectionAccessUntil, now)) return base
  return {
    ...base,
    isDataCollectionEditable: true,
    canSave: true,
    isDataCollectionUnlocked: true,
    bannerVariant: "info",
    bannerMessage: `Data collection unlocked until ${formatAccessDateTime(dataCollectionAccessUntil, companyTimeZone)}`,
    bannerDescription: `Only data collection can be changed. The rest of this ${base.label.toLowerCase()} note stays as it is and its billing status does not change.`,
  }
}

function baseNoteStatusInfo(noteStatus: NoteStatus, isAdmin: boolean): NoteStatusInfo {
  return { ...baseNoteStatusFields(noteStatus, isAdmin), isDataCollectionAccessExpired: false }
}

function baseNoteStatusFields(noteStatus: NoteStatus, isAdmin: boolean): Omit<NoteStatusInfo, "isDataCollectionAccessExpired"> {
  switch (noteStatus) {
    case "read":
      return {
        status: "read",
        label: "Read Only",
        isDataCollectionEditable: true,
        isFormEditable: false,
        canSave: true,
        canLock: false,
        canActivate: false,
        bannerVariant: "info",
        bannerMessage: "Session in progress — limited editing",
        bannerDescription: "Only data collection fields are editable until the appointment is completed",
        isDataCollectionUnlocked: false,
      }
    case "active":
      return {
        status: "active",
        label: "Active",
        isDataCollectionEditable: true,
        isFormEditable: true,
        canSave: true,
        canLock: false,
        canActivate: false,
        bannerVariant: "success",
        bannerMessage: "Editing is enabled",
        bannerDescription: "Complete and save the session note before the editing window closes",
        isDataCollectionUnlocked: false,
      }
    case "close":
      return {
        status: "close",
        label: "Closed",
        isDataCollectionEditable: false,
        isFormEditable: false,
        canSave: false,
        canLock: isAdmin,
        canActivate: isAdmin,
        bannerVariant: "warning",
        bannerMessage: "This session note is closed",
        bannerDescription: isAdmin
          ? "You can lock it for billing or re-activate it for editing"
          : "The editing window has expired. Contact an administrator to re-open",
        isDataCollectionUnlocked: false,
      }
    case "lock":
      return {
        status: "lock",
        label: "Locked",
        isDataCollectionEditable: false,
        isFormEditable: false,
        canSave: false,
        canLock: false,
        canActivate: false,
        bannerVariant: "danger",
        bannerMessage: "This session note is permanently locked",
        bannerDescription: "It has been sent to billing and cannot be modified",
        isDataCollectionUnlocked: false,
      }
  }
}
