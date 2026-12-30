// ============================================
// APPOINTMENT NOTE TYPES
// Types for the Session Note module
// ============================================

/** Possible status values for a session note */
export type NoteStatus = "read" | "active" | "close" | "lock"

/** Possible type values for a session note */
export type NoteType = "Session Note" | "Session Note/Supervision" | "Service Plan"

/** Teaching method item in the appointment note response */
export interface AppointmentNoteTeachingMethod {
  id: string
  name: string
}

/** Participant catalog type */
export type AppointmentNoteParticipantCatalogType = "Relationship" | "Member User Type"

/** Participant in the appointment note GET response */
export interface AppointmentNoteParticipant {
  id: string
  catalogId: string
  catalogType: AppointmentNoteParticipantCatalogType
  catalogName: string
}

/** Intervention item (antecedent or consequence) */
export interface AppointmentNoteIntervention {
  id: string
  name: string
}

/** A single item within a category (goal/program) */
export interface AppointmentNoteCategoryItem {
  id: string
  name: string
  dataCollectionId: string | null
  value: number | null
  environmentalChange: string | null
  type: string | null
  typeEventCatalogId: string | null
  typeEventCatalogName: string | null
  baseline: import("./client-service-plan.types").ClientServicePlanItemBaseline[]
  objetive: import("./client-service-plan.types").ClientServicePlanItemObjective[]
}

/** Summary item from GET /appointment/note (paginated list) */
export interface AppointmentNoteSummary {
  id: string
  appointmentId: string
  clientName: string
  providerName: string
  date: string
  timeInit?: string
  timeEnd?: string
  billingCodeId: string
  billingCode: string
  noteStatus?: NoteStatus
  type?: NoteType
  /** La cita ya terminó y falta la firma del caregiver (mismo criterio que el dashboard) */
  pendingSignature?: boolean
}

export interface AppointmentNoteProviderFilterOption {
  id: string
  fullName: string
  email?: string
}

/** A category grouping items from the service plan */
export interface AppointmentNoteCategory {
  id: string
  name: string
  items: AppointmentNoteCategoryItem[]
}

/** Recipient details (client info) from GET note response */
export interface AppointmentNoteRecipient {
  name: string
  dateOfBirth: string
  insuranceNumber: string
  diagnosis: string
}

/** Provider details from GET note response */
export interface AppointmentNoteProvider {
  name: string
  credential: string
  npi: string
  mpi: string
  sign: string
}

/** Service details resolved from the appointment */
export interface AppointmentNoteServiceDetails {
  date: string | null
  placeOfService: string | null
  timeInOut: string | null
  hours: string | null
}

/** Modality from GET note response */
export interface AppointmentNoteModality {
  id: string
  name: string
}

/** Client caregiver who signed the note, from GET note responses */
export interface AppointmentNoteClientCaregiver {
  id: string
  fullName: string
  relationshipId: string
  relationshipName: string
}

/** Full appointment note response from GET /appointment/{id}/note */
export interface AppointmentNote {
  id: string
  appointmentId: string
  type: NoteType
  recipient: AppointmentNoteRecipient | null
  provider: AppointmentNoteProvider | null
  serviceDetails: AppointmentNoteServiceDetails | null
  billingCodes: string | null
  modality: AppointmentNoteModality | null
  teachingMethods: AppointmentNoteTeachingMethod[]
  /**
   * "Other" teaching method (contrato 2026-10-08): opción local del front, no existe en el
   * catálogo ni viaja en `teachingMethodIds`. Notas históricas llegan con `false` / `null`.
   */
  hasOther: boolean
  otherTeachingMethodValue: string | null
  reasonCaregiverNotPresent: string
  medicalConcerns: string
  crisisInvolved: boolean
  sessionSummary: string
  participants: AppointmentNoteParticipant[]
  antecedentInterventionList: AppointmentNoteIntervention[]
  consequenceInterventionList: AppointmentNoteIntervention[]
  categories: AppointmentNoteCategory[]
  useCheckmarkSignature: boolean
  caregiverSignatureImage: string | null
  caregiverSignatureChecked: boolean | null
  clientCaregiver: AppointmentNoteClientCaregiver | null
  noteStatus: NoteStatus
  /**
   * Until when the current user may change this note's Data Collection although the note is
   * closed or locked (an active Data Collection Access, SCRUM-309). Null without one.
   */
  dataCollectionAccessUntil: string | null
  /** @deprecated Use noteStatus instead */
  blocked?: boolean
  /** @deprecated Use noteStatus instead */
  notCanEdit?: boolean
}

/** Participant payload for PUT /appointment/note */
export interface AppointmentNoteParticipantPayload {
  catalogId: string
  catalogType: AppointmentNoteParticipantCatalogType
}

/** Data collection item payload for PUT /appointment/note */
export interface UpdateAppointmentNoteDataCollectionItem {
  dataCollectionId: string | null
  clientServicePlanCategoryItemId: string
  value: number | null
  environmentalChange: string | null
}

/** Request body for PUT /appointment/note */
export interface UpdateAppointmentNotePayload {
  id: string
  teachingMethodIds?: string[]
  /** El PUT los reemplaza: hay que enviarlos en cada guardado para conservarlos. */
  hasOther?: boolean
  otherTeachingMethodValue?: string | null
  modalityId?: string | null
  reasonCaregiverNotPresent?: string
  medicalConcerns?: string
  crisisInvolved?: boolean
  sessionSummary?: string
  participants?: AppointmentNoteParticipantPayload[]
  antecedentInterventionIds?: string[]
  consequenceInterventionIds?: string[]
  dataCollectionItems?: UpdateAppointmentNoteDataCollectionItem[]
  caregiverSignatureImage?: string | null
  caregiverSignatureChecked?: boolean | null
  clientCaregiverId?: string | null
  providerSignatureImage?: string | null
}

/** Catalog item for antecedent/consequence interventions */
export interface InterventionCatalogItem {
  id: string
  name: string
}

/** Participant catalog item from GET /appointment-note-participant/catalogs */
export interface ParticipantCatalogItem {
  id: string
  name: string
  type: AppointmentNoteParticipantCatalogType
}

/** Modality catalog item from GET /modality/catalog */
export interface ModalityCatalogItem {
  id: string
  name: string
}
