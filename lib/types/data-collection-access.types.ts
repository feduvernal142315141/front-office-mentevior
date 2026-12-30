/**
 * Data Collection Access (SCRUM-309): an Admin or Super Admin temporarily unlocks Data Collection
 * editing on one provider's notes for one client, even when the notes are closed or locked.
 * Backend contract: backend-mentevior docs/api-changes/DATA_COLLECTION_ACCESS_2026-12-15.md
 */

/** Computed by backend: Revoked when revoked, else Active until `expiresAt`, then Expired */
export type DataCollectionAccessStatus = "Active" | "Expired" | "Revoked"

export type DataCollectionAccessDurationUnit = "Days" | "Months"

/** GET /data-collection-access — list item */
export interface DataCollectionAccess {
  id: string
  providerId: string
  providerName: string
  clientId: string
  clientName: string
  /** Appointment dates covered, `yyyy-MM-dd`, both inclusive */
  notesStartDate: string
  notesEndDate: string
  notesCount: number
  grantedById: string
  grantedByName: string
  /** ISO date-time */
  grantedAt: string
  /** ISO date-time */
  expiresAt: string
  revokedAt: string | null
  revokedByName: string | null
  status: DataCollectionAccessStatus
}

export interface DataCollectionAccessListFilters {
  providerId?: string
  clientId?: string
  status?: DataCollectionAccessStatus | ""
}

/** GET /data-collection-access/providers/{providerId}/clients */
export interface DataCollectionAccessClientOption {
  id: string
  fullName: string
}

/** How the expiration is chosen: one quick duration or an exact date */
export type DataCollectionAccessExpiration =
  | { kind: "duration"; unit: DataCollectionAccessDurationUnit; value: number }
  | { kind: "date"; expirationDate: string }

/** Shared by GET /preview (expiration optional) and POST */
export interface DataCollectionAccessRequest {
  providerId: string
  clientId: string
  notesStartDate: string
  notesEndDate: string
  expiration: DataCollectionAccessExpiration | null
}

/** One note the access would cover */
export interface DataCollectionAccessPreviewNote {
  appointmentId: string
  appointmentNoteId: string
  date: string
  timeInit: string
  timeEnd: string
  billingCode: string
  noteType: string
  noteStatus: string
}

/** GET /data-collection-access/preview */
export interface DataCollectionAccessPreview {
  notesCount: number
  /** ISO date-time; null when no expiration was sent */
  expiresAt: string | null
  notes: DataCollectionAccessPreviewNote[]
}
