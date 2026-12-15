/**
 * Assessment — contrato de commands/queries 2026-08-17 (`plans/assessment.md`).
 * Los enums viajan con el nombre exacto del valor Java.
 *
 * La validación de backend está temporalmente desactivada (ningún campo es
 * requerido a nivel validator), pero el front conserva las reglas que quedaron
 * comentadas para reactivación: clientId, timeInit < timeEnd, fecha por
 * observación, ids por fila en billingCodes/proposedSchedule y no-negativos.
 *
 * Status lifecycle (2026-08-24): Read | Active | Close | Lock.
 */

/**
 * El valor se configura en el item del Client Service Plan y desde ahí precarga
 * el Assessment (contrato 2026-09-03). Se re-exporta para no romper imports.
 */
import type { HypothesizedFunction } from "@/lib/types/data-collection.types"

export type { HypothesizedFunction }

/** Effective assessment lifecycle status from GET list/detail */
export type AssessmentStatus = "active" | "lock"
export type AssessmentType = "INITIAL_ASSESSMENT" | "RE_ASSESSMENT"

export type HousingType = "HOME" | "FOSTER_HOME" | "PPEC"
/**
 * Nivel de intensidad del item. Viaja como **string** en el Assessment
 * (`intensityKey` + `intensityDescription`). El catálogo
 * `GET /intensity/catalog` alimenta el select y precarga la description;
 * registros viejos pueden traer `MILD` / `MODERATE` / `HIGH`.
 */
export type AssessmentIntensityKey = string
/** Ojo: PascalCase, no SCREAMING_SNAKE como los demás enums */
export type MedicalHistoryTypeOfBirth = "CaesareanSection" | "NaturalChildbirth"

/** `GET /grade/catalog` y `GET /assessment-conducted/catalog` comparten la forma */
export interface AssessmentCatalogItem {
  id: string
  code: string
  name: string
  sortOrder: number
}

/** `GET /intensity/catalog` — name + description (contrato 2026-09-10) */
export interface IntensityCatalogItem {
  id: string
  name: string
  description: string
}

/**
 * Categoría del SP activo en `GET …/assessment-data`.
 * `id` es siempre `clientServicePlanCategoryId` (el `id` del snapshot Assessment
 * llega `null` en el borrador y no se usa en create).
 */
export interface ClientCategoryWithItems {
  id: string
  name: string
  items: ClientCategoryItemSummary[]
}

/**
 * Item del SP en el borrador. `id` = `clientServicePlanCategoryItemId` (fuente
 * para `categoriesItems[]` al guardar).
 */
export interface ClientCategoryItemSummary {
  id: string
  name: string
  /**
   * Configuradas en el item del Client Service Plan; precarga del Assessment.
   * Lista desde el contrato 2026-09-07.
   */
  hypothesizedFunctions: HypothesizedFunction[]
  intensityKey: AssessmentIntensityKey | null
  intensityDescription: string
  /** Descripción del item (topography/description del SP) */
  description: string
  collectionMethod?: string
  /** Procedures del item (null para Maladaptive) */
  procedures: string | null
  /** UUIDs del catálogo de Place of Service */
  placesOfService: string[]
  preventiveStrategies: string
  otherPreventiveStrategies: string
  managementStrategies: string
  otherManagementStrategies: string
}

/**
 * Borrador de Assessment por cliente (`GET …/assessment-data`, contrato B9 2026-09).
 * Misma forma pública que el detalle, con IDs de snapshot en null y IDs fuente
 * listos para el create. No incluye `categoriesItems`: los items viven en
 * `categories[].items[]`.
 */
export interface AssessmentDraft {
  additionalFields?: AssessmentAdditionalFields
  clientId: string
  clientName: string
  assessmentType: AssessmentType | string
  schoolName: string
  timeInit: string
  timeEnd: string
  gradeCatalogId: string
  schoolAddress: string
  housingType: HousingType | ""
  housingNumberRooms: number
  housingNumberBathrooms: number
  housingMemberRelationshipCatalogIds: string[]
  housingInformation: string
  medicalHistoryReasonForReferral: string
  medicalHistoryOtherDiagnosis: string
  medicalHistoryMorbidities: string
  medicalHistoryAllergies: string
  medicalHistoryTypeOfBirth: MedicalHistoryTypeOfBirth | ""
  previousAbaTherapy: string
  previousAgencyName: string
  otherServicesSpeechTherapy: boolean
  otherServicesSpeechTherapyFacilityName: string
  otherServicesOccupationalTherapy: boolean
  otherServicesOccupationalTherapyFacilityName: string
  otherServicesPhysicalTherapy: boolean
  otherServicesPhysicalTherapyFacilityName: string
  otherServicesFeedingTherapy: boolean
  otherServicesFeedingTherapyFacilityName: string
  otherServicesOther: string
  otherServicesFacilityName: string
  backgroundSummary: string
  backgroundStrengths: string
  backgroundWeaknesses: string
  backgroundInterest: string
  backgroundCommunicationSkills: string
  backgroundAcademicSkills: string
  backgroundSelfCareSkills: string
  backgroundSocialSkills: string
  backgroundSafetySkills: string
  backgroundSelfAdvocacy: string
  backgroundSelfPreservationSkills: string
  backgroundMotorSkills: string
  currentMedicationsDenied: boolean
  currentMedicationsNote: string
  documentsReviewed: AssessmentReviewedDocument[]
  currentMedications: AssessmentMedicationInput[]
  assessmentConductedCatalogIds: string[]
  categories: ClientCategoryWithItems[]
  billingCodes: AssessmentBillingCodeInput[]
  /** Código resuelto para UI (label); el create manda `billingCodeId`. */
  billingCodeLabels: Record<string, string>
  proposedSchedule: AssessmentProposedScheduleInput[]
  abcData: AssessmentAbcInput[]
  providerFiles: AssessmentProviderFileInput[]
  pdfTexts: AssessmentPdfTexts
  pdfFlags: AssessmentPdfFlags
}


export interface AssessmentReviewedDocument {
  documentConfigId: string
  name: string
  /** Calendar date (yyyy-MM-dd); null means no review date. */
  date: string | null
}

export interface AssessmentMedicationInput {
  name: string
  dosage: string
  frequency: string
  prescriber: string
}

export interface AssessmentObservationAbcEntry {
  antecedent: string
  behavior: string
  consequence: string
}

export interface AssessmentObservationInput {
  /** yyyy-MM-dd; requerido cuando la observación se envía */
  date: string
  placesOfService: string[]
  abcEntries: AssessmentObservationAbcEntry[]
}

/**
 * `hypothesizedFunction` se precarga desde el item del Client Service Plan
 * (`GET /client-service-plan/client/{clientId}/assessment-data`) y viaja en el
 * request: el valor enviado sobrescribe el del snapshot del Assessment, sin
 * tocar el del Service Plan (contrato 2026-09-03).
 *
 * Desde el contrato 2026-09-07 es una **lista**; la clave de la API sigue siendo
 * singular, así que el nombre se conserva tal cual acá para no mentirle al wire.
 */
export interface AssessmentCategoryItemInput {
  clientServicePlanCategoryItemId: string
  description: string
  procedures: string
  intensityKey: AssessmentIntensityKey | null
  intensityDescription: string
  hypothesizedFunction: HypothesizedFunction[]
  placesOfService: string[]
  /** Antecedent interventions del item */
  preventiveStrategies: string
  /** Free-text detail when preventiveStrategies includes "Other" */
  otherPreventiveStrategies: string
  /** Consequence interventions del item */
  managementStrategies: string
  otherManagementStrategies: string
}

export interface AssessmentBillingCodeInput {
  billingCodeId: string
  /** No negativos */
  unitsPeriod: number
  unitsWeek: number
  placesOfService: string[]
}

export interface AssessmentProposedScheduleInput {
  credentialId: string
  /**
   * JSON string con exactamente las 7 keys Monday…Sunday y valores numéricos
   * (horas). Se arma con `serializeProposedSchedule`.
   */
  schedule: string
}

export interface AssessmentAbcInput {
  date: string
  placesOfService: string[]
  antecedent: string
  behavior: string
  consequence: string
}

export interface AssessmentProviderFileInput {
  providerOnFileId?: string
  providerSource?: string
  type: string
  name: string
  /** [sic] El backend define la propiedad con este typo; no corregir */
  contactIformation: string
}

export interface AssessmentPreferenceRow {
  people: string
  tangibles: string
  activities: string
  social: string
  other: string
}

/**
 * Textos editables del PDF (contrato 2026-08-18). Multilinea (`\n`).
 * En `POST`, un campo en `null` hace que el backend guarde su texto histórico
 * por defecto; en `PUT` se guarda lo enviado tal cual. En el PDF, un texto
 * vacío/null no pinta su subsección.
 */
export const ASSESSMENT_PDF_TEXT_KEYS = [
  // Generales
  "coordinationCare",
  "medicalNecessity",
  "caregiverTraining",
  "generalizationTraining",
  "fadingTransitionPlan",
  "crisisProcedures",
  "dischargeCriteria",
  "assessmentTreatmentConsent",
  // Preventive & antecedent strategies
  "noncontingentAttention",
  "thinNoncontingentAttention",
  "independentBreaks",
  "visualSupports",
  "communicationTraining",
  "verbalBehaviorInstruction",
  "delayDenialTolerance",
  "premackPrinciple",
  "promptFading",
  "shaping",
  "highProbabilityRequests",
  "behavioralMomentum",
  "pairing",
  // Consequence-based strategies
  "dra",
  "thinDra",
  "dri",
  "dro",
  "plannedIgnoring",
  "alternativeRedirection",
  "stopRedirectReinforce",
  "matchingLawTreatment",
] as const

export type AssessmentPdfTextKey = (typeof ASSESSMENT_PDF_TEXT_KEYS)[number]

/**
 * Flags de visibilidad de secciones del PDF. `null` en backend equivale a
 * `true`; el front siempre manda booleans explícitos.
 */
export const ASSESSMENT_PDF_FLAG_KEYS = [
  "showEmergencyContactInformation",
  "showSchoolInformation",
  "showHousingFamily",
  "showReferringPhysicians",
  "showFamilyCaregiversGuardians",
  "showMedicalHistory",
  "showCurrentMedications",
  "showCoordinationOfCare",
  "showProvidersOnFile",
  "showOtherServices",
  "showDocumentsReviewed",
  "showServiceLocations",
  "showBackgroundInformation",
  "showMedicalNecessityStatement",
  "showObservations",
  "showAbcDataRecording",
  "showAssessmentConducted",
  "showAssessmentCategories",
  "showPreventiveAndAntecedentStrategies",
  "showConsequenceBasedStrategies",
  "showFamilyCaregiverTraining",
  "showGeneralizationTraining",
  "showServiceFadingTransitionPlan",
  "showCrisisProcedures",
  "showDischargePlanCriteria",
  "showRecommendedServices",
  "showProposedSchedule",
  "showConsentAssessmentTreatment",
] as const

export type AssessmentPdfFlagKey = (typeof ASSESSMENT_PDF_FLAG_KEYS)[number]

export type AssessmentPdfTexts = Record<AssessmentPdfTextKey, string>
export type AssessmentPdfFlags = Record<AssessmentPdfFlagKey, boolean>
/** En el DTO los textos van en null cuando el usuario los dejó vacíos */
export type AssessmentPdfTextsPayload = Record<AssessmentPdfTextKey, string | null>

/** Los 12 campos de background del cliente; todos String libres */
export interface AssessmentBackgroundFields {
  backgroundSummary: string
  backgroundStrengths: string
  backgroundWeaknesses: string
  backgroundInterest: string
  backgroundCommunicationSkills: string
  backgroundAcademicSkills: string
  backgroundSelfCareSkills: string
  backgroundSocialSkills: string
  backgroundSafetySkills: string
  backgroundSelfAdvocacy: string
  backgroundSelfPreservationSkills: string
  backgroundMotorSkills: string
}

/**
 * Request de `POST /assessments` (`CreateAssessmentCommand`). `PUT /assessments`
 * usa el mismo body más `id` (el service lo agrega). Las colecciones se mandan
 * completas: el update reemplaza las hijas.
 */
export interface SaveAssessmentDto extends AssessmentBackgroundFields, AssessmentPdfTextsPayload, AssessmentPdfFlags {
  additionalFields?: AssessmentAdditionalFields
  clientId: string
  assessmentType: AssessmentType
  providerSignatureImage: string | null
  clientCaregiverId: string | null
  caregiverSignatureImage: string | null
  caregiverSignatureChecked: boolean | null
  replacementAssessmentId?: string
  replacementAssessmentUpdatedAt?: string | number | null
  schoolName: string
  /** HH:mm:ss, o null si no se capturó */
  timeInit: string | null
  timeEnd: string | null
  gradeCatalogId: string | null
  schoolAddress: string
  housingType: HousingType | null
  housingNumberRooms: number
  housingNumberBathrooms: number
  housingMemberRelationshipCatalogIds: string[]
  housingInformation: string
  medicalHistoryReasonForReferral: string
  medicalHistoryOtherDiagnosis: string
  medicalHistoryMorbidities: string
  medicalHistoryAllergies: string
  medicalHistoryTypeOfBirth: MedicalHistoryTypeOfBirth | null
  /** Sección Other Services del PDF; requeridos cuando `showOtherServices` es true */
  previousAbaTherapy: string
  previousAgencyName: string
  /**
   * B8 (2026-09): terapias activas además del historial ABA. Los booleanos default
   * `false` en backend si llegan omitidos/null. El PDF los pinta como Yes/No.
   */
  otherServicesSpeechTherapy: boolean
  otherServicesSpeechTherapyFacilityName: string | null
  otherServicesOccupationalTherapy: boolean
  otherServicesOccupationalTherapyFacilityName: string | null
  otherServicesPhysicalTherapy: boolean
  otherServicesPhysicalTherapyFacilityName: string | null
  otherServicesFeedingTherapy: boolean
  otherServicesFeedingTherapyFacilityName: string | null
  /** Texto libre de otra terapia activa (nullable en wire). */
  otherServicesOther: string | null
  /** Nombre del lugar / facility de la fila "Other" (nullable en wire). */
  otherServicesFacilityName: string | null
  /**
   * Contrato 2026-09-07: el caregiver declaró que no hay medicación. Con `true` el
   * PDF imprime la nota en vez de la tabla, aunque queden filas persistidas, y
   * `currentMedications` deja de ser requerido.
   */
  currentMedicationsDenied: boolean
  /** Vacía = el backend imprime el texto estándar. */
  currentMedicationsNote: string | null
  documentsReviewed: AssessmentReviewedDocument[]
  currentMedications: AssessmentMedicationInput[]
  assessmentConductedCatalogIds: string[]
  categoriesItems: AssessmentCategoryItemInput[]
  billingCodes: AssessmentBillingCodeInput[]
  proposedSchedule: AssessmentProposedScheduleInput[]
  abcData: AssessmentAbcInput[]
  providerFiles: AssessmentProviderFileInput[]
  preferenceAssessment: AssessmentPreferenceRow[]
}

/** Item de `GET /assessments` (`GetAssessmentResponseModel`) */
export interface AssessmentListItem {
  id: string
  clientId: string
  clientName: string
  /** Available when the list endpoint includes the assessment provider. */
  providerName?: string
  assessmentType: AssessmentType
  linkedToAppointment: boolean
  schoolName: string
  gradeCatalogId: string
  gradeName: string
  housingType: HousingType | null
  medicalHistoryPrimaryDiagnosisName: string | null
  createAt: string
  /** Effective status: Read | Active | Close | Lock */
  status: AssessmentStatus
  /** Legacy boolean; prefer `status` for UI */
  active: boolean
}

/** Fila de `housingMembers` en el detalle, con la relación resuelta */
export interface AssessmentHousingMember {
  relationshipCatalogId: string
  relationshipName: string
}

/** Fila de `assessmentConductedList` en el detalle (`assessmentConductedName` resuelto) */
export interface AssessmentConductedEntry {
  assessmentConductedCatalogId: string
  name: string
}

/** Fila de `categoriesItems` en el detalle, con el nombre del item resuelto */
export interface AssessmentCategoryItemEntry {
  clientServicePlanCategoryItemId: string
  description?: string
  procedures?: string
  itemName: string
  intensityKey: AssessmentIntensityKey | null
  intensityDescription: string
  /** Lista desde el contrato 2026-09-07; los registros viejos llegan con un solo valor. */
  hypothesizedFunction: HypothesizedFunction[]
  placesOfService: string[]
  preventiveStrategies: string
  otherPreventiveStrategies: string | null
  managementStrategies: string
  otherManagementStrategies: string | null
}

/** Fila de `billingCodes` en el detalle, con el código resuelto */
export interface AssessmentBillingCodeEntry extends AssessmentBillingCodeInput {
  billingCode: string
}

/** Fila de `proposedSchedule` en el detalle, con la credencial resuelta */
export interface AssessmentProposedScheduleEntry extends AssessmentProposedScheduleInput {
  credential: string
}

/** `GET /assessments/{id}`, normalizado en `normalizeAssessmentDetail` */
export interface AssessmentDetail extends AssessmentBackgroundFields, AssessmentPdfTexts, AssessmentPdfFlags {
  additionalFields?: AssessmentAdditionalFields
  id: string
  assessmentType: AssessmentType
  clientId: string
  clientName: string
  providerId: string
  providerName: string
  providerSignatureImage: string | null
  clientCaregiverId: string
  caregiverSignatureImage: string | null
  caregiverSignatureChecked: boolean
  caregiverSignatureRegisteredAt: string | null
  schoolName: string
  /** HH:mm (normalizado desde HH:mm:ss para los pickers) */
  timeInit: string
  timeEnd: string
  gradeCatalogId: string
  gradeName: string
  schoolAddress: string
  housingType: HousingType | ""
  housingNumberRooms: number
  housingNumberBathrooms: number
  housingMembers: AssessmentHousingMember[]
  housingInformation: string
  medicalHistoryReasonForReferral: string
  medicalHistoryPrimaryDiagnosisId: string | null
  medicalHistoryPrimaryDiagnosisName: string | null
  medicalHistoryOtherDiagnosis: string
  medicalHistoryMorbidities: string
  medicalHistoryAllergies: string
  medicalHistoryTypeOfBirth: MedicalHistoryTypeOfBirth | ""
  previousAbaTherapy: string
  previousAgencyName: string
  otherServicesSpeechTherapy: boolean
  otherServicesSpeechTherapyFacilityName: string
  otherServicesOccupationalTherapy: boolean
  otherServicesOccupationalTherapyFacilityName: string
  otherServicesPhysicalTherapy: boolean
  otherServicesPhysicalTherapyFacilityName: string
  otherServicesFeedingTherapy: boolean
  otherServicesFeedingTherapyFacilityName: string
  otherServicesOther: string
  otherServicesFacilityName: string
  currentMedicationsDenied: boolean
  currentMedicationsNote: string
  documentsReviewed: AssessmentReviewedDocument[]
  currentMedications: AssessmentMedicationInput[]
  assessmentConductedList: AssessmentConductedEntry[]
  categoriesItems: AssessmentCategoryItemEntry[]
  categories: ClientCategoryWithItems[]
  updateAt: string | number | null
  hasCaregiverSignature: boolean
  billingCodes: AssessmentBillingCodeEntry[]
  proposedSchedule: AssessmentProposedScheduleEntry[]
  abcData: AssessmentAbcInput[]
  providerFiles: AssessmentProviderFileInput[]
  preferenceAssessment: AssessmentPreferenceRow[]
  createAt: string
  /** Effective status: Read | Active | Close | Lock */
  status: AssessmentStatus
  /**
   * Detail-only. `true` when status is Close/Lock, or when the linked
   * appointment marks notCanEdit for Read/Active. Never null from API.
   */
  notCanEdit: boolean
  linkedToAppointment?: boolean
  /** Legacy boolean; prefer `status` / `notCanEdit` for UI */
  active: boolean
}


export type AssessmentAdditionalSection = "preventiveAndAntecedentStrategies" | "consequenceBasedStrategies" | "coordinationOfCare" | "familyCaregiverTraining" | "generalizationTraining" | "serviceFadingTransitionPlan" | "crisisProcedures" | "dischargePlanCriteria"

export interface AssessmentAdditionalField {
  id: string | null
  clientKey?: string
  title: string
  content: string
  sortOrder: number
}

export type AssessmentAdditionalFields = Record<AssessmentAdditionalSection, AssessmentAdditionalField[]>
