"use client"

import type { AssessmentAdditionalFields, AssessmentAdditionalSection, AssessmentAdditionalField } from "@/lib/types/assessment.types"
import { ADDITIONAL_SECTIONS, normalizeAdditionalFields, additionalFieldsPayload } from "@/lib/modules/assessments/utils/additional-fields"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { isRichTextEmpty } from "@/components/rich-text/core/serialize"
import { toast } from "sonner"
import { findAssessmentValidationTarget } from "./assessment-validation-target"
import { hasServicePlanChanges, SERVICE_PLAN_CHANGE_WARNING } from "./assessment-service-plan-changes"
import {
  ASSESSMENT_PDF_FLAG_KEYS,
  ASSESSMENT_PDF_TEXT_KEYS,
  type AssessmentPdfFlagKey,
  type AssessmentPdfFlags,
  type AssessmentPdfTextKey,
  type AssessmentPdfTexts,
  type AssessmentPdfTextsPayload,
  type AssessmentType,
} from "@/lib/types/assessment.types"
import type {
  AssessmentAbcInput,
  AssessmentBackgroundFields,
  AssessmentBillingCodeInput,
  AssessmentCategoryItemInput,
  AssessmentDetail,
  AssessmentDraft,
  AssessmentMedicationInput,
  AssessmentReviewedDocument,
  AssessmentProposedScheduleInput,
  AssessmentProviderFileInput,
  AssessmentPreferenceRow,
  ClientCategoryWithItems,
  HousingType,
  HypothesizedFunction,
  MedicalHistoryTypeOfBirth,
  SaveAssessmentDto,
} from "@/lib/types/assessment.types"
import {
  ASSESSMENT_PDF_GENERAL_NARRATIVES,
  ASSESSMENT_PDF_MANDATORY_FLAGS,
  ASSESSMENT_PDF_STRATEGY_GROUPS,
  CURRENT_MEDICATIONS_DENIED_DEFAULT_NOTE,
} from "@/lib/constants/assessment.constants"
import { ASSESSMENT_PDF_DEFAULT_TEXTS } from "@/lib/constants/assessment-pdf-default-texts"
import { useAssessmentById } from "@/lib/modules/assessments/hooks/use-assessment-by-id"
import { useAssessmentCatalogs } from "@/lib/modules/assessments/hooks/use-assessment-catalogs"
import { useAssessmentDataByClient } from "@/lib/modules/assessments/hooks/use-client-category-items"
import { useClientItemCollectionMethods } from "@/lib/modules/assessments/hooks/use-client-item-collection-methods"
import { useSaveAssessment } from "@/lib/modules/assessments/hooks/use-save-assessment"
import { getLatestAssessmentForReplacement } from "@/lib/modules/assessments/services/assessments.service"
import {
  EMPTY_SCHEDULE_HOURS,
  parseProposedSchedule,
  SCHEDULE_DAY_KEYS,
  serializeProposedSchedule,
  type ScheduleHours,
} from "@/lib/modules/assessments/utils/assessment-json-fields"
import { useBillingCodes } from "@/lib/modules/billing-codes/hooks/use-billing-codes"
import { useClientsByLoggedUser } from "@/lib/modules/clients/hooks/use-clients-by-logged-user"
import { useCredentials } from "@/lib/modules/credentials/hooks/use-credentials"
import { useRelationshipCatalog } from "@/lib/modules/relationships/hooks/use-relationship-catalog"

/** Evaluación por item del SP; "" = sin capturar */
export interface CategoryItemFormValue {
  intensityKey: string
  intensityDescription: string
  /** `undefined` permite la precarga inicial; `""` conserva un valor borrado y guardado. */
  description?: string
  procedures?: string
  /** Vacía = el usuario no la tocó; se muestra la precarga del Service Plan */
  hypothesizedFunction: HypothesizedFunction[]
  /** UUIDs del catálogo de Place of Service */
  placesOfServiceIds: string[]
  preventiveStrategies: string
  otherPreventiveStrategies: string
  managementStrategies: string
  otherManagementStrategies: string
}

/** Fila de billing code; unidades como texto de input */
export interface BillingCodeRow {
  billingCodeId: string
  unitsPeriod: string
  unitsWeek: string
  placesOfServiceIds: string[]
}

export interface ScheduleRow {
  credentialId: string
  hours: ScheduleHours
}

export interface AssessmentFormData extends AssessmentBackgroundFields {
  clientId: string
  providerSignatureImage: string | null
  clientCaregiverId: string
  caregiverSignatureImage: string | null
  caregiverSignatureChecked: boolean
  // School
  schoolName: string
  /** HH:mm (el payload agrega los segundos) */
  timeInit: string
  timeEnd: string
  gradeCatalogId: string
  schoolAddress: string
  // Housing & family
  housingType: HousingType | ""
  housingNumberRooms: number
  housingNumberBathrooms: number
  housingMemberRelationshipCatalogIds: string[]
  housingInformation: string
  // Medical history (el dx primario es snapshot del backend, no viaja)
  medicalHistoryReasonForReferral: string
  medicalHistoryOtherDiagnosis: string
  medicalHistoryMorbidities: string
  medicalHistoryAllergies: string
  medicalHistoryTypeOfBirth: MedicalHistoryTypeOfBirth | ""
  // Other services (sección del PDF tras Providers on File)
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
  // Collections
  /** Contrato 2026-09-07: el caregiver declaró que no hay medicación */
  currentMedicationsDenied: boolean
  currentMedicationsNote: string
  documentsReviewed: AssessmentReviewedDocument[]
  currentMedications: AssessmentMedicationInput[]
  assessmentConductedCatalogIds: string[]
  /** Por id de item del SP; solo los items "tocados" van al payload */
  categoryItems: Record<string, CategoryItemFormValue>
  billingCodes: BillingCodeRow[]
  proposedSchedule: ScheduleRow[]
  abcData: AssessmentAbcInput[]
  providerFiles: AssessmentProviderFileInput[]
  additionalFields: AssessmentAdditionalFields
  preferenceAssessment: AssessmentPreferenceRow[]
  // PDF
  pdfTexts: AssessmentPdfTexts
  pdfFlags: AssessmentPdfFlags
}

/**
 * En create las narrativas parten con el texto estándar visible y editable
 * (el mismo que el backend guardaría ante un `null`), no vacías.
 */
function buildDefaultPdfTexts(): AssessmentPdfTexts {
  return { ...ASSESSMENT_PDF_DEFAULT_TEXTS }
}

/**
 * Antes de elegir cliente: sólo las obligatorias encendidas. Al cargar
 * `assessment-data` se aplican los flags del borrador (backend: casi todos
 * `true`, alineado al auto-create 97151). En edit mandan los del registro.
 */
function buildDefaultPdfFlags(): AssessmentPdfFlags {
  const flags = {} as AssessmentPdfFlags
  for (const key of ASSESSMENT_PDF_FLAG_KEYS) {
    flags[key] = ASSESSMENT_PDF_MANDATORY_FLAGS.has(key)
  }
  return flags
}

function categoryItemsFromDraft(
  categories: ClientCategoryWithItems[],
): Record<string, CategoryItemFormValue> {
  const out: Record<string, CategoryItemFormValue> = {}
  for (const category of categories) {
    for (const item of category.items) {
      const value: CategoryItemFormValue = {
        intensityKey: item.intensityKey ?? "",
        intensityDescription: item.intensityDescription,
        // La precarga de hypothesizedFunction vive en hypothesizedFunctionByItemId
        hypothesizedFunction: [],
        placesOfServiceIds: item.placesOfService ?? [],
        preventiveStrategies: item.preventiveStrategies,
        otherPreventiveStrategies: item.otherPreventiveStrategies,
        managementStrategies: item.managementStrategies,
        otherManagementStrategies: item.otherManagementStrategies,
      }
      if (
        !!value.intensityKey ||
        !!value.intensityDescription.trim() ||
        value.placesOfServiceIds.length > 0 ||
        !!value.preventiveStrategies.trim() ||
        !!value.managementStrategies.trim()
      ) {
        out[item.id] = value
      }
    }
  }
  return out
}

function billingRowsFromDraft(draft: AssessmentDraft): BillingCodeRow[] {
  return draft.billingCodes.map((row) => ({
    billingCodeId: row.billingCodeId,
    unitsPeriod: row.unitsPeriod ? String(row.unitsPeriod) : "",
    unitsWeek: row.unitsWeek ? String(row.unitsWeek) : "",
    placesOfServiceIds: row.placesOfService ?? [],
  }))
}

function scheduleRowsFromDraft(draft: AssessmentDraft): ScheduleRow[] {
  return draft.proposedSchedule
    .filter((row) => row.credentialId)
    .map((row) => ({
      credentialId: row.credentialId,
      hours: parseProposedSchedule(row.schedule),
    }))
}

/** Aplica el borrador de `assessment-data` al formulario de create. */
function applyAssessmentDraft(prev: AssessmentFormData, draft: AssessmentDraft): AssessmentFormData {
  return {
    ...prev,
    clientId: draft.clientId || prev.clientId,
    schoolName: draft.schoolName,
    timeInit: draft.timeInit,
    timeEnd: draft.timeEnd,
    gradeCatalogId: draft.gradeCatalogId,
    schoolAddress: draft.schoolAddress,
    housingType: draft.housingType,
    housingNumberRooms: draft.housingNumberRooms,
    housingNumberBathrooms: draft.housingNumberBathrooms,
    housingMemberRelationshipCatalogIds: draft.housingMemberRelationshipCatalogIds,
    housingInformation: draft.housingInformation,
    medicalHistoryReasonForReferral: draft.medicalHistoryReasonForReferral,
    medicalHistoryOtherDiagnosis: draft.medicalHistoryOtherDiagnosis,
    medicalHistoryMorbidities: draft.medicalHistoryMorbidities,
    medicalHistoryAllergies: draft.medicalHistoryAllergies,
    medicalHistoryTypeOfBirth: draft.medicalHistoryTypeOfBirth,
    previousAbaTherapy: draft.previousAbaTherapy,
    previousAgencyName: draft.previousAgencyName,
    otherServicesSpeechTherapy: draft.otherServicesSpeechTherapy,
    otherServicesSpeechTherapyFacilityName: draft.otherServicesSpeechTherapyFacilityName,
    otherServicesOccupationalTherapy: draft.otherServicesOccupationalTherapy,
    otherServicesOccupationalTherapyFacilityName: draft.otherServicesOccupationalTherapyFacilityName,
    otherServicesPhysicalTherapy: draft.otherServicesPhysicalTherapy,
    otherServicesPhysicalTherapyFacilityName: draft.otherServicesPhysicalTherapyFacilityName,
    otherServicesFeedingTherapy: draft.otherServicesFeedingTherapy,
    otherServicesFeedingTherapyFacilityName: draft.otherServicesFeedingTherapyFacilityName,
    otherServicesOther: draft.otherServicesOther,
    otherServicesFacilityName: draft.otherServicesFacilityName,
    backgroundSummary: draft.backgroundSummary,
    backgroundStrengths: draft.backgroundStrengths,
    backgroundWeaknesses: draft.backgroundWeaknesses,
    backgroundInterest: draft.backgroundInterest,
    backgroundCommunicationSkills: draft.backgroundCommunicationSkills,
    backgroundAcademicSkills: draft.backgroundAcademicSkills,
    backgroundSelfCareSkills: draft.backgroundSelfCareSkills,
    backgroundSocialSkills: draft.backgroundSocialSkills,
    backgroundSafetySkills: draft.backgroundSafetySkills,
    backgroundSelfAdvocacy: draft.backgroundSelfAdvocacy,
    backgroundSelfPreservationSkills: draft.backgroundSelfPreservationSkills,
    backgroundMotorSkills: draft.backgroundMotorSkills,
    currentMedicationsDenied: draft.currentMedicationsDenied,
    currentMedicationsNote:
      draft.currentMedicationsNote ||
      (draft.currentMedicationsDenied ? CURRENT_MEDICATIONS_DENIED_DEFAULT_NOTE : ""),
    documentsReviewed: draft.documentsReviewed,
    currentMedications: draft.currentMedications,
    assessmentConductedCatalogIds: draft.assessmentConductedCatalogIds,
    categoryItems: categoryItemsFromDraft(draft.categories),
    billingCodes: billingRowsFromDraft(draft),
    proposedSchedule: scheduleRowsFromDraft(draft),
    abcData: draft.abcData,
    providerFiles: draft.providerFiles,
    preferenceAssessment: [],
    additionalFields: normalizeAdditionalFields(draft.additionalFields, true),
    pdfTexts: draft.pdfTexts,
    pdfFlags: draft.pdfFlags,
  }
}

const EMPTY_MEDICATION: AssessmentMedicationInput = { name: "", dosage: "", frequency: "", prescriber: "" }
const EMPTY_BILLING_CODE: BillingCodeRow = { billingCodeId: "", unitsPeriod: "", unitsWeek: "", placesOfServiceIds: [] }
const EMPTY_ABC: AssessmentAbcInput = { date: "", placesOfService: [], antecedent: "", behavior: "", consequence: "" }
const EMPTY_PROVIDER_FILE: AssessmentProviderFileInput = { type: "", name: "", contactIformation: "" }
const EMPTY_PREFERENCE_ASSESSMENT: AssessmentPreferenceRow = { people: "", tangibles: "", activities: "", social: "", other: "" }
export const EMPTY_CATEGORY_ITEM: CategoryItemFormValue = {
  intensityKey: "",
  intensityDescription: "",
  hypothesizedFunction: [],
  placesOfServiceIds: [],
  preventiveStrategies: "",
  otherPreventiveStrategies: "",
  managementStrategies: "",
  otherManagementStrategies: "",
}

/** Los textos clínicos parten en "N/A" (convención del ejemplo del contrato; nada es requerido) */
const EMPTY_FORM: AssessmentFormData = {
  clientId: "",
  providerSignatureImage: null,
  clientCaregiverId: "",
  caregiverSignatureImage: null,
  caregiverSignatureChecked: false,
  schoolName: "",
  timeInit: "",
  timeEnd: "",
  gradeCatalogId: "",
  schoolAddress: "",
  housingType: "",
  housingNumberRooms: 0,
  housingNumberBathrooms: 0,
  housingMemberRelationshipCatalogIds: [],
  housingInformation: "",
  medicalHistoryReasonForReferral: "",
  medicalHistoryOtherDiagnosis: "N/A",
  medicalHistoryMorbidities: "N/A",
  medicalHistoryAllergies: "N/A",
  medicalHistoryTypeOfBirth: "",
  previousAbaTherapy: "",
  previousAgencyName: "",
  otherServicesSpeechTherapy: false,
  otherServicesSpeechTherapyFacilityName: "",
  otherServicesOccupationalTherapy: false,
  otherServicesOccupationalTherapyFacilityName: "",
  otherServicesPhysicalTherapy: false,
  otherServicesPhysicalTherapyFacilityName: "",
  otherServicesFeedingTherapy: false,
  otherServicesFeedingTherapyFacilityName: "",
  otherServicesOther: "",
  otherServicesFacilityName: "",
  backgroundSummary: "",
  backgroundStrengths: "",
  backgroundWeaknesses: "",
  backgroundInterest: "",
  backgroundCommunicationSkills: "",
  backgroundAcademicSkills: "",
  backgroundSelfCareSkills: "",
  backgroundSocialSkills: "",
  backgroundSafetySkills: "",
  backgroundSelfAdvocacy: "",
  backgroundSelfPreservationSkills: "",
  backgroundMotorSkills: "",
  currentMedicationsDenied: false,
  currentMedicationsNote: "",
  documentsReviewed: [],
  currentMedications: [],
  assessmentConductedCatalogIds: [],
  categoryItems: {},
  billingCodes: [],
  proposedSchedule: [],
  abcData: [],
  providerFiles: [],
  preferenceAssessment: [],
  additionalFields: normalizeAdditionalFields(undefined),
  pdfTexts: buildDefaultPdfTexts(),
  pdfFlags: buildDefaultPdfFlags(),
}

/** Las secciones obligatorias y las opcionales incluidas deben estar completas. */
function sectionBlocksSave(flags: AssessmentPdfFlags, key: AssessmentPdfFlagKey): boolean {
  return ASSESSMENT_PDF_MANDATORY_FLAGS.has(key) || flags[key]
}

function isMedicationEmpty(m: AssessmentMedicationInput): boolean {
  return !m.name.trim() && !m.dosage.trim() && !m.frequency.trim() && !m.prescriber.trim()
}

export function parseManagementStrategies(value: string): string[] {
  return value.split(",").map((option) => option.trim()).filter(Boolean)
    .map((option) => option.toLowerCase() === "other" ? "Other" : option)
}


/**
 * Sólo hay entrada en `categoryItems` cuando el usuario tocó el item (o cuando
 * se precargó un assessment existente): la precarga del Service Plan vive fuera
 * del form, así que no marca items como tocados por sí sola.
 */
function isCategoryItemTouched(v: CategoryItemFormValue): boolean {
  return (
    v.description !== undefined ||
    v.procedures !== undefined ||
    !!v.intensityKey ||
    !!v.intensityDescription.trim() ||
    v.hypothesizedFunction.length > 0 ||
    v.placesOfServiceIds.length > 0 ||
    !!v.preventiveStrategies.trim() ||
    !!v.managementStrategies.trim()
  )
}

function isBillingCodeEmpty(row: BillingCodeRow): boolean {
  return !row.billingCodeId && !row.unitsPeriod.trim() && !row.unitsWeek.trim() && row.placesOfServiceIds.length === 0
}

function isScheduleEmpty(row: ScheduleRow): boolean {
  return !row.credentialId && SCHEDULE_DAY_KEYS.every((day) => !row.hours[day].trim())
}

function isAbcEmpty(row: AssessmentAbcInput): boolean {
  return !row.date && row.placesOfService.length === 0 && !row.antecedent.trim() && !row.behavior.trim() && !row.consequence.trim()
}

function isProviderFileEmpty(row: AssessmentProviderFileInput): boolean {
  return !row.type.trim() && !row.name.trim() && !row.contactIformation.trim()
}

/** "" es válido (el payload lo vuelve 0); con contenido debe ser un número ≥ 0 */
function isInvalidNonNegative(value: string): boolean {
  if (!value.trim()) return false
  const parsed = Number.parseFloat(value)
  return !Number.isFinite(parsed) || parsed < 0
}

export function mergeAssessmentCategories(
  configured: ClientCategoryWithItems[],
  snapshot: ClientCategoryWithItems[],
): ClientCategoryWithItems[] {
  if (snapshot.length === 0) return configured

  const snapshotById = new Map(snapshot.map((category) => [category.id, category]))
  const snapshotItemIds = new Set(snapshot.flatMap((category) => category.items.map((item) => item.id)))
  const configuredById = new Map(configured.map((category) => [category.id, category]))
  return [
    ...snapshot.map((category) => ({
      ...category,
      items: [
        ...category.items,
        ...(configuredById.get(category.id)?.items ?? []).filter((item) => !snapshotItemIds.has(item.id)),
      ],
    })),
    ...configured.filter((category) => !snapshotById.has(category.id)).map((category) => ({
      ...category,
      items: category.items.filter((item) => !snapshotItemIds.has(item.id)),
    })),
  ]
}

export function formDataFromAssessment(assessment: AssessmentDetail): AssessmentFormData {
  const categoryItems: Record<string, CategoryItemFormValue> = {}
  for (const entry of assessment.categoriesItems ?? []) {
    if (!entry.clientServicePlanCategoryItemId) continue
    categoryItems[entry.clientServicePlanCategoryItemId] = {
      intensityKey: entry.intensityKey ?? "",
      intensityDescription: entry.intensityDescription ?? "",
      // Un Assessment guardado es la fuente de verdad, incluso cuando el
      // usuario decidió dejar estos campos vacíos. Sólo `undefined` activa la
      // precarga del Service Plan durante la creación inicial.
      description: entry.description ?? "",
      procedures: entry.procedures ?? "",
      hypothesizedFunction: entry.hypothesizedFunction,
      placesOfServiceIds: entry.placesOfService ?? [],
      preventiveStrategies: entry.preventiveStrategies ?? "",
      otherPreventiveStrategies: entry.otherPreventiveStrategies ?? "",
      managementStrategies: entry.managementStrategies ?? "",
      otherManagementStrategies: entry.otherManagementStrategies ?? "",
    }
  }

  return {
    clientId: assessment.clientId ?? "",
    providerSignatureImage: assessment.providerSignatureImage,
    clientCaregiverId: assessment.clientCaregiverId ?? "",
    caregiverSignatureImage: assessment.caregiverSignatureImage,
    // A signature captured for another assessment must never be reused here.
    caregiverSignatureChecked: false,
    schoolName: assessment.schoolName ?? "",
    timeInit: assessment.timeInit ?? "",
    timeEnd: assessment.timeEnd ?? "",
    gradeCatalogId: assessment.gradeCatalogId ?? "",
    schoolAddress: assessment.schoolAddress ?? "",
    housingType: assessment.housingType ?? "",
    housingNumberRooms: assessment.housingNumberRooms ?? 0,
    housingNumberBathrooms: assessment.housingNumberBathrooms ?? 0,
    housingMemberRelationshipCatalogIds: (assessment.housingMembers ?? [])
      .map((m) => m.relationshipCatalogId)
      .filter(Boolean),
    housingInformation: assessment.housingInformation ?? "",
    medicalHistoryReasonForReferral: assessment.medicalHistoryReasonForReferral ?? "",
    medicalHistoryOtherDiagnosis: assessment.medicalHistoryOtherDiagnosis ?? "N/A",
    medicalHistoryMorbidities: assessment.medicalHistoryMorbidities ?? "N/A",
    medicalHistoryAllergies: assessment.medicalHistoryAllergies ?? "N/A",
    medicalHistoryTypeOfBirth: assessment.medicalHistoryTypeOfBirth ?? "",
    previousAbaTherapy: assessment.previousAbaTherapy ?? "",
    previousAgencyName: assessment.previousAgencyName ?? "",
    otherServicesSpeechTherapy: assessment.otherServicesSpeechTherapy,
    otherServicesSpeechTherapyFacilityName: assessment.otherServicesSpeechTherapyFacilityName ?? "",
    otherServicesOccupationalTherapy: assessment.otherServicesOccupationalTherapy,
    otherServicesOccupationalTherapyFacilityName: assessment.otherServicesOccupationalTherapyFacilityName ?? "",
    otherServicesPhysicalTherapy: assessment.otherServicesPhysicalTherapy,
    otherServicesPhysicalTherapyFacilityName: assessment.otherServicesPhysicalTherapyFacilityName ?? "",
    otherServicesFeedingTherapy: assessment.otherServicesFeedingTherapy,
    otherServicesFeedingTherapyFacilityName: assessment.otherServicesFeedingTherapyFacilityName ?? "",
    otherServicesOther: assessment.otherServicesOther ?? "",
    otherServicesFacilityName: assessment.otherServicesFacilityName ?? "",
    backgroundSummary: assessment.backgroundSummary ?? "",
    backgroundStrengths: assessment.backgroundStrengths ?? "",
    backgroundWeaknesses: assessment.backgroundWeaknesses ?? "",
    backgroundInterest: assessment.backgroundInterest ?? "",
    backgroundCommunicationSkills: assessment.backgroundCommunicationSkills ?? "",
    backgroundAcademicSkills: assessment.backgroundAcademicSkills ?? "",
    backgroundSelfCareSkills: assessment.backgroundSelfCareSkills ?? "",
    backgroundSocialSkills: assessment.backgroundSocialSkills ?? "",
    backgroundSafetySkills: assessment.backgroundSafetySkills ?? "",
    backgroundSelfAdvocacy: assessment.backgroundSelfAdvocacy ?? "",
    backgroundSelfPreservationSkills: assessment.backgroundSelfPreservationSkills ?? "",
    backgroundMotorSkills: assessment.backgroundMotorSkills ?? "",
    currentMedicationsDenied: assessment.currentMedicationsDenied,
    currentMedicationsNote: assessment.currentMedicationsNote,
    currentMedications: assessment.currentMedications ?? [],
    assessmentConductedCatalogIds: (assessment.assessmentConductedList ?? [])
      .map((c) => c.assessmentConductedCatalogId)
      .filter(Boolean),
    categoryItems,
    billingCodes: (assessment.billingCodes ?? []).map((b) => ({
      billingCodeId: b.billingCodeId,
      unitsPeriod: b.unitsPeriod ? String(b.unitsPeriod) : "",
      unitsWeek: b.unitsWeek ? String(b.unitsWeek) : "",
      placesOfServiceIds: b.placesOfService ?? [],
    })),
    proposedSchedule: (assessment.proposedSchedule ?? []).map((s) => ({
      credentialId: s.credentialId,
      hours: parseProposedSchedule(s.schedule),
    })),
    abcData: assessment.abcData ?? [],
    providerFiles: assessment.providerFiles ?? [],
    documentsReviewed: assessment.documentsReviewed ?? [],
    preferenceAssessment: assessment.preferenceAssessment ?? [],
    additionalFields: normalizeAdditionalFields(assessment.additionalFields),
    // Una narrativa persistida vacía (registros previos a los defaults del
    // backend) se rellena con su texto estándar: nunca se muestra vacía
    pdfTexts: Object.fromEntries(
      ASSESSMENT_PDF_TEXT_KEYS.map((key) => [key, assessment[key] || ASSESSMENT_PDF_DEFAULT_TEXTS[key]]),
    ) as AssessmentPdfTexts,
    // Las obligatorias se normalizan a `true` aunque el registro viejo las
    // tenga apagadas: ya no hay switch para volver a encenderlas.
    pdfFlags: Object.fromEntries(
      ASSESSMENT_PDF_FLAG_KEYS.map((key) => [
        key,
        ASSESSMENT_PDF_MANDATORY_FLAGS.has(key) || (assessment[key] ?? false),
      ]),
    ) as AssessmentPdfFlags,
  }
}

interface UseAssessmentFormProps {
  /** Presente al editar un assessment existente */
  assessmentId?: string
  assessmentType?: AssessmentType
}

export function validateAssessmentForm(
  formData: AssessmentFormData,
  hasCategoryItems: boolean,
  hypothesizedFunctionByItemId: Record<string, HypothesizedFunction[]>,
): Record<string, string> {
  const newErrors: Record<string, string> = {}
  const flags = formData.pdfFlags
  const required = "This field is required"

  if (!formData.clientId) newErrors.clientId = "Select a client"

  if (formData.timeInit && formData.timeEnd && formData.timeEnd <= formData.timeInit) {
    newErrors.timeEnd = "End time must be after start time"
  }

  // School fields are optional — only validate time order if both provided

  if (sectionBlocksSave(flags, "showHousingFamily")) {
    if (!formData.housingType) newErrors.housingType = "Select a housing type"
    if (formData.housingMemberRelationshipCatalogIds.length === 0) {
      newErrors.housingMemberRelationshipCatalogIds = "Select at least one household member relationship"
    }
    if (isRichTextEmpty(formData.housingInformation)) newErrors.housingInformation = required
  }

  if (sectionBlocksSave(flags, "showMedicalHistory")) {
    if (isRichTextEmpty(formData.medicalHistoryReasonForReferral)) newErrors.medicalHistoryReasonForReferral = required
    if (!formData.medicalHistoryTypeOfBirth) newErrors.medicalHistoryTypeOfBirth = "Select the type of birth"
  }

  if (sectionBlocksSave(flags, "showOtherServices")) {
    if (!formData.previousAbaTherapy.trim()) newErrors.previousAbaTherapy = required
    if (/^(Yes|true)$/i.test(formData.previousAbaTherapy) && !formData.previousAgencyName.trim()) newErrors.previousAgencyName = required
  }

  if (
    sectionBlocksSave(flags, "showCurrentMedications") &&
    !formData.currentMedicationsDenied &&
    !formData.currentMedications.some((m) => !isMedicationEmpty(m))
  ) {
    newErrors.currentMedications =
      "Add at least one medication, or check that the caregiver denied any"
  }

  if (sectionBlocksSave(flags, "showAssessmentConducted") && formData.assessmentConductedCatalogIds.length === 0) {
    newErrors.assessmentConductedCatalogIds = "Select at least one assessment"
  }

  if (
    sectionBlocksSave(flags, "showAssessmentCategories") &&
    hasCategoryItems &&
    !Object.values(formData.categoryItems).some((v) => isCategoryItemTouched(v))
  ) {
    newErrors.categoriesItems = "Evaluate at least one item"
  }

  if (sectionBlocksSave(flags, "showAssessmentCategories")) {
    for (const [itemId, value] of Object.entries(formData.categoryItems)) {
      if (!isCategoryItemTouched(value)) continue
      const hypothesizedFunction = value.hypothesizedFunction.length > 0
        ? value.hypothesizedFunction
        : (hypothesizedFunctionByItemId[itemId] ?? [])
      if (hypothesizedFunction.length === 0) {
        newErrors[`hypothesized-function-${itemId}`] = "Select at least one hypothesized function"
      }
      if (value.placesOfServiceIds.length === 0) {
        newErrors[`places-of-service-${itemId}`] = "Select at least one place of service"
      }
    }
  }

  if (sectionBlocksSave(flags, "showRecommendedServices") && !formData.billingCodes.some((row) => !isBillingCodeEmpty(row))) {
    newErrors.billingCodesSection = "Add at least one billing code"
  }

  if (sectionBlocksSave(flags, "showProposedSchedule") && !formData.proposedSchedule.some((row) => !isScheduleEmpty(row))) {
    newErrors.proposedScheduleSection = "Add at least one schedule"
  }

  if (sectionBlocksSave(flags, "showAbcDataRecording") && !formData.abcData.some((row) => !isAbcEmpty(row))) {
    newErrors.abcData = "Add at least one ABC row"
  }

  if (sectionBlocksSave(flags, "showProvidersOnFile") && !formData.providerFiles.some((row) => !isProviderFileEmpty(row))) {
    newErrors.providerFiles = "Add at least one provider"
  }

  // Narrativas: parten con el texto estándar precargado, así que encendidas
  // no pueden quedar vacías (create y edit por igual)
  for (const { key, flagKey, label } of ASSESSMENT_PDF_GENERAL_NARRATIVES) {
    if (sectionBlocksSave(flags, flagKey) && isRichTextEmpty(formData.pdfTexts[key])) {
      newErrors[key] = `${label} cannot be empty while included in the PDF`
    }
  }
  for (const group of ASSESSMENT_PDF_STRATEGY_GROUPS) {
    if (sectionBlocksSave(flags, group.flagKey) && group.fields.every(({ key }) => isRichTextEmpty(formData.pdfTexts[key]))) {
      newErrors[group.flagKey] = "Fill at least one strategy"
    }
  }

  if (sectionBlocksSave(flags, "showMedicalNecessityStatement") && isRichTextEmpty(formData.pdfTexts.medicalNecessity)) {
    newErrors.medicalNecessity = required
  }

  formData.abcData.forEach((row, index) => {
    if (!isAbcEmpty(row) && !row.date) {
      newErrors[`abc-date-${index}`] = "Select a date"
    }
  })

  formData.billingCodes.forEach((row, index) => {
    if (isBillingCodeEmpty(row)) return
    if (sectionBlocksSave(flags, "showRecommendedServices") && row.placesOfServiceIds.length === 0) {
      newErrors[`billing-code-pos-${index}`] = "Select at least one place of service"
    }
    if (!row.billingCodeId) {
      newErrors[`billing-code-${index}`] = "Select a billing code"
    } else if (isInvalidNonNegative(row.unitsPeriod) || isInvalidNonNegative(row.unitsWeek)) {
      newErrors[`billing-code-${index}`] = "Units must be zero or a positive number"
    }
  })

  formData.proposedSchedule.forEach((row, index) => {
    if (isScheduleEmpty(row)) return
    if (!row.credentialId) {
      newErrors[`schedule-${index}`] = "Select a credential"
    }
  })

  for (const section of ADDITIONAL_SECTIONS) {
    for (const [index, field] of normalizeAdditionalFields(formData.additionalFields)[section].entries()) {
      if (!field.title.trim() || field.title.length > 255) {
        newErrors[`additional-${section}-${index}`] = "Enter a title of up to 255 characters"
      } else if (isRichTextEmpty(field.content)) {
        newErrors[`additional-${section}-${index}`] = "Enter content for this field"
      }
    }
  }
  return newErrors
}

export function useAssessmentForm({ assessmentId, assessmentType = "INITIAL_ASSESSMENT" }: UseAssessmentFormProps) {
  const isEditing = !!assessmentId
  const formRef = useRef<HTMLFormElement>(null)
  const saveErrorDismissHandlerRef = useRef<(message: string) => void>(() => {})
  const [validationAttempted, setValidationAttempted] = useState(false)

  const { assessment, isLoading: detailLoading, error: detailError, refetch: refetchAssessment } =
    useAssessmentById(assessmentId)
  const { save, isSaving } = useSaveAssessment({
    assessmentId,
    onErrorDismiss: (message) => saveErrorDismissHandlerRef.current(message),
  })

  const { clients, isLoading: clientsLoading } = useClientsByLoggedUser({ page: 0, pageSize: 200 })
  const { grades, conductedOptions, intensities, isLoading: catalogsLoading } = useAssessmentCatalogs()
  const { relationships, isLoading: relationshipsLoading } = useRelationshipCatalog()
  // pageSize 0 = todos los billing codes configurados de la compañía
  const { billingCodes: companyBillingCodes, isLoading: billingCodesLoading } = useBillingCodes({ page: 0, pageSize: 0 })
  const { credentials: companyCredentials, isLoading: credentialsLoading } = useCredentials({ page: 0, pageSize: 200 })

  const [formData, setFormData] = useState<AssessmentFormData>(EMPTY_FORM)
  const [editedAssessmentType, setEditedAssessmentType] = useState<AssessmentType | null>(null)
  const [replacementSource, setReplacementSource] = useState<AssessmentDetail | null>(null)
  const pendingReplacementId = useRef<string | null>(null)
  const selectedAssessmentType = isEditing
    ? editedAssessmentType ?? assessment?.assessmentType ?? "INITIAL_ASSESSMENT"
    : assessmentType
  const displayedAssessment = replacementSource ?? assessment
  const [errors, setErrors] = useState<Record<string, string>>({})
  /** Evita re-aplicar el borrador si el usuario ya lo recibió para ese cliente. */
  const hydratedDraftClientIdRef = useRef<string | null>(null)
  const servicePlanBaselineRef = useRef<Record<string, CategoryItemFormValue>>({})

  const {
    draft: clientDraft,
    loadedAssessmentType,
    categories: configuredCategories,
    isLoading: categoriesLoading,
  } = useAssessmentDataByClient(formData.clientId || null, assessmentType)
  const categories = useMemo(() => {
    if (replacementSource) return replacementSource.categories
    return mergeAssessmentCategories(configuredCategories, assessment?.categories ?? [])
  }, [configuredCategories, assessment?.categories, replacementSource])

  // Método de colección por item: decide si se muestran los campos de intensidad
  const { methodByItemId: configuredMethods, isLoading: collectionMethodsLoading } =
    useClientItemCollectionMethods(formData.clientId || null, configuredCategories)
  const collectionMethodByItemId = useMemo(() => {
    const methods = { ...configuredMethods }
    for (const category of categories) {
      for (const item of category.items) {
        if (item.collectionMethod) methods[item.id] = item.collectionMethod
      }
    }
    return methods
  }, [categories, configuredMethods])

  /**
   * Valor inicial de la función hipotetizada por item, tal como lo configura el
   * Client Service Plan (contrato 2026-09-03). Es sólo la precarga: en cuanto el
   * usuario elige algo, manda `formData.categoryItems[itemId]`.
   */
  const hypothesizedFunctionByItemId = useMemo(() => {
    const byItemId: Record<string, HypothesizedFunction[]> = {}
    for (const category of categories) {
      for (const item of category.items) {
        if (item.hypothesizedFunctions.length > 0) byItemId[item.id] = item.hypothesizedFunctions
      }
    }
    return byItemId
  }, [categories])

  const clientOptions = useMemo(
    () => (clients ?? []).filter((c) => c.fullName).map((c) => ({ value: c.id, label: c.fullName })),
    [clients],
  )

  // `active !== false`: algunos listados no incluyen el campo y un filtro
  // estricto dejaría el select vacío
  const billingCodeOptions = useMemo(() => {
    const options = (companyBillingCodes ?? [])
      .filter((b) => b.active)
      .map((b) => ({ value: b.id, label: b.description ? `${b.code} — ${b.description}` : b.code }))

    const byId = new Map(options.map((o) => [o.value, o]))
    for (const [id, code] of Object.entries(clientDraft?.billingCodeLabels ?? {})) {
      if (!byId.has(id)) byId.set(id, { value: id, label: code })
    }
    for (const { billingCodeId, billingCode } of displayedAssessment?.billingCodes ?? []) {
      if (!byId.has(billingCodeId)) byId.set(billingCodeId, { value: billingCodeId, label: billingCode || billingCodeId })
    }
    return Array.from(byId.values())
  }, [companyBillingCodes, clientDraft?.billingCodeLabels, displayedAssessment?.billingCodes])

  const credentialOptions = useMemo(() => {
    const options = (companyCredentials ?? [])
      .filter((c) => c.active)
      .map((c) => ({ value: c.id, label: c.name }))
    const byId = new Map(options.map((option) => [option.value, option]))
    for (const { credentialId, credential } of displayedAssessment?.proposedSchedule ?? []) {
      if (!byId.has(credentialId)) byId.set(credentialId, { value: credentialId, label: credential || credentialId })
    }
    return Array.from(byId.values())
  }, [companyCredentials, displayedAssessment?.proposedSchedule])

  // Con un solo cliente no tiene sentido hacer elegir (mismo criterio que Clinical Monthly)
  useEffect(() => {
    if (isEditing || clients.length !== 1) return
    setFormData((prev) => (prev.clientId ? prev : { ...prev, clientId: clients[0].id }))
  }, [clients, isEditing])

  useEffect(() => {
    if (isEditing) return
    hydratedDraftClientIdRef.current = null
    servicePlanBaselineRef.current = {}
    setFormData((prev) => ({ ...EMPTY_FORM, clientId: prev.clientId }))
  }, [assessmentType, isEditing])

  // Create: hidratar desde assessment-data al elegir cliente (alineado al auto-create 97151)
  useEffect(() => {
    if (isEditing || !clientDraft || !formData.clientId) return
    if (loadedAssessmentType !== assessmentType) return
    if (clientDraft.clientId && clientDraft.clientId !== formData.clientId) return
    const draftKey = `${assessmentType}:${formData.clientId}`
    if (hydratedDraftClientIdRef.current === draftKey) return
    hydratedDraftClientIdRef.current = draftKey
    servicePlanBaselineRef.current = categoryItemsFromDraft(clientDraft.categories)
    setFormData((prev) => applyAssessmentDraft(prev, clientDraft))
  }, [assessmentType, clientDraft, formData.clientId, isEditing, loadedAssessmentType])

  useEffect(() => {
    if (!assessment) return
    pendingReplacementId.current = null
    setEditedAssessmentType(null)
    setReplacementSource(null)
    const initialForm = formDataFromAssessment(assessment)
    servicePlanBaselineRef.current = initialForm.categoryItems
    setFormData(initialForm)
  }, [assessment])

  const replaceWithLatestAssessment = useCallback(async () => {
    if (!assessmentId || !formData.clientId) return false
    const source = await getLatestAssessmentForReplacement(formData.clientId, assessmentId)
    if (!source) return false

    pendingReplacementId.current = source.id
    setReplacementSource(source)
    setFormData({
      ...formDataFromAssessment(source),
      additionalFields: normalizeAdditionalFields(source.additionalFields, true),
      providerSignatureImage: null,
      clientCaregiverId: "",
      caregiverSignatureImage: null,
      caregiverSignatureChecked: false,
    })
    setEditedAssessmentType("RE_ASSESSMENT")
    setErrors({})
    return true
  }, [assessmentId, formData.clientId])

  const updateField = useCallback(
    <K extends keyof AssessmentFormData>(field: K, value: AssessmentFormData[K]) => {
      setFormData((prev) => {
        // Cambiar de cliente invalida la evaluación y el borrador del SP anterior
        if (field === "clientId" && value !== prev.clientId) {
          hydratedDraftClientIdRef.current = null
          servicePlanBaselineRef.current = {}
          return {
            ...prev,
            clientId: value as string,
            categoryItems: {},
            providerFiles: [],
            billingCodes: [],
            proposedSchedule: [],
            abcData: [],
            assessmentConductedCatalogIds: [],
            documentsReviewed: [],
            currentMedications: [],
          }
        }
        return { ...prev, [field]: value }
      })
      setErrors((prev) => {
        if (!prev[field as string]) return prev
        const next = { ...prev }
        delete next[field as string]
        return next
      })
    },
    [],
  )

  const clearRowError = useCallback((key: string) => {
    setErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }, [])

  // ── Medications ──
  const addMedication = useCallback(() => {
    setFormData((prev) => ({ ...prev, currentMedications: [...prev.currentMedications, { ...EMPTY_MEDICATION }] }))
  }, [])

  const removeMedication = useCallback((index: number) => {
    setFormData((prev) => ({
      ...prev,
      currentMedications: prev.currentMedications.filter((_, i) => i !== index),
    }))
  }, [])

  const updateMedication = useCallback(
    (index: number, field: keyof AssessmentMedicationInput, value: string) => {
      setFormData((prev) => ({
        ...prev,
        currentMedications: prev.currentMedications.map((m, i) => (i === index ? { ...m, [field]: value } : m)),
      }))
      clearRowError(`medication-${index}`)
    },
    [clearRowError],
  )

  // ── Category items ──
  const updateCategoryItem = useCallback(
    (itemId: string, field: keyof CategoryItemFormValue, value: string | string[]) => {
      setFormData((prev) => ({
        ...prev,
        categoryItems: {
          ...prev.categoryItems,
          [itemId]: { ...(prev.categoryItems[itemId] ?? EMPTY_CATEGORY_ITEM), [field]: value },
        },
      }))
      clearRowError(`category-item-${itemId}`)
    },
    [clearRowError],
  )

  const clearCategoryItem = useCallback((itemId: string) => {
    setFormData((prev) => {
      const next = { ...prev.categoryItems }
      delete next[itemId]
      return { ...prev, categoryItems: next }
    })
    clearRowError(`category-item-${itemId}`)
  }, [clearRowError])

  // ── Billing codes ──
  const addBillingCode = useCallback(() => {
    setFormData((prev) => ({ ...prev, billingCodes: [...prev.billingCodes, { ...EMPTY_BILLING_CODE }] }))
  }, [])

  const removeBillingCode = useCallback((index: number) => {
    setFormData((prev) => ({ ...prev, billingCodes: prev.billingCodes.filter((_, i) => i !== index) }))
  }, [])

  const updateBillingCode = useCallback(
    (index: number, field: keyof BillingCodeRow, value: string | string[]) => {
      setFormData((prev) => ({
        ...prev,
        billingCodes: prev.billingCodes.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
      }))
      clearRowError(`billing-code-${index}`)
      if (field === "placesOfServiceIds") clearRowError(`billing-code-pos-${index}`)
    },
    [clearRowError],
  )

  // ── Proposed schedule ──
  const addScheduleRow = useCallback(() => {
    setFormData((prev) => ({
      ...prev,
      proposedSchedule: [...prev.proposedSchedule, { credentialId: "", hours: { ...EMPTY_SCHEDULE_HOURS } }],
    }))
  }, [])

  const removeScheduleRow = useCallback((index: number) => {
    setFormData((prev) => ({ ...prev, proposedSchedule: prev.proposedSchedule.filter((_, i) => i !== index) }))
  }, [])

  const updateScheduleCredential = useCallback(
    (index: number, credentialId: string) => {
      setFormData((prev) => ({
        ...prev,
        proposedSchedule: prev.proposedSchedule.map((row, i) => (i === index ? { ...row, credentialId } : row)),
      }))
      clearRowError(`schedule-${index}`)
    },
    [clearRowError],
  )

  const updateScheduleHours = useCallback(
    (index: number, day: keyof ScheduleHours, value: string) => {
      setFormData((prev) => ({
        ...prev,
        proposedSchedule: prev.proposedSchedule.map((row, i) =>
          i === index ? { ...row, hours: { ...row.hours, [day]: value } } : row,
        ),
      }))
      clearRowError(`schedule-${index}`)
    },
    [clearRowError],
  )

  // ── ABC data ──
  const addAbcRow = useCallback(() => {
    setFormData((prev) => ({ ...prev, abcData: [...prev.abcData, { ...EMPTY_ABC }] }))
  }, [])

  const removeAbcRow = useCallback((index: number) => {
    setFormData((prev) => ({ ...prev, abcData: prev.abcData.filter((_, i) => i !== index) }))
  }, [])

  const updateAbcRow = useCallback(
    (index: number, field: keyof AssessmentAbcInput, value: string | string[]) => {
      setFormData((prev) => ({
        ...prev,
        abcData: prev.abcData.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
      }))
    },
    [],
  )

  // ── PDF texts & section flags ──
  const updateAdditionalFields = useCallback((section: AssessmentAdditionalSection, fields: AssessmentAdditionalField[]) => {
    setFormData(prev => ({ ...prev, additionalFields: {
      ...normalizeAdditionalFields(prev.additionalFields), [section]: fields.map((field, sortOrder) => ({ ...field, sortOrder })),
    } }))
  }, [])

  const updatePdfText = useCallback((key: AssessmentPdfTextKey, value: string) => {
    setFormData((prev) => ({ ...prev, pdfTexts: { ...prev.pdfTexts, [key]: value } }))
  }, [])

  const updatePdfFlag = useCallback((key: AssessmentPdfFlagKey, value: boolean) => {
    setFormData((prev) => ({ ...prev, pdfFlags: { ...prev.pdfFlags, [key]: value } }))
    // Encender/apagar una sección cambia qué es requerido: los errores visibles
    // quedan obsoletos y se recalculan completos en el próximo submit
    setErrors({})
  }, [])

  // ── Provider files ──
  const addProviderFile = useCallback(() => {
    setFormData((prev) => ({ ...prev, providerFiles: [...prev.providerFiles, { ...EMPTY_PROVIDER_FILE }] }))
  }, [])

  const removeProviderFile = useCallback((index: number) => {
    setFormData((prev) => ({ ...prev, providerFiles: prev.providerFiles.filter((_, i) => i !== index) }))
  }, [])

  const updateProviderFile = useCallback(
    (index: number, field: keyof AssessmentProviderFileInput, value: string) => {
      setFormData((prev) => ({
        ...prev,
        providerFiles: prev.providerFiles.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
      }))
    },
    [],
  )

  const addPreferenceAssessmentRow = useCallback(() => {
    setFormData((prev) => ({ ...prev, preferenceAssessment: [...prev.preferenceAssessment, { ...EMPTY_PREFERENCE_ASSESSMENT }] }))
  }, [])

  const removePreferenceAssessmentRow = useCallback((index: number) => {
    setFormData((prev) => ({ ...prev, preferenceAssessment: prev.preferenceAssessment.filter((_, i) => i !== index) }))
  }, [])

  const updatePreferenceAssessmentRow = useCallback(
    (index: number, field: keyof AssessmentPreferenceRow, value: string) => {
      setFormData((prev) => ({
        ...prev,
        preferenceAssessment: prev.preferenceAssessment.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
      }))
    },
    [],
  )

  const hasCategoryItems = categories.some((category) => category.items.length > 0)

  /**
   * Reglas de backend (2026-08-17): sólo `clientId` es requerido a nivel
   * registro; por fila, los ids/fechas y los no-negativos. Encima, regla de
   * producto (2026-08-19): una sección marcada "Include in PDF" no puede ir
   * vacía — sus campos son requeridos y sus colecciones exigen al menos una
   * fila. Las secciones obligatorias se validan siempre.
   */
  const validate = useCallback(
    () => validateAssessmentForm(formData, hasCategoryItems, hypothesizedFunctionByItemId),
    [formData, hasCategoryItems, hypothesizedFunctionByItemId],
  )

  // Después del primer intento, retirar el rojo sólo cuando el dato sea válido.
  useEffect(() => {
    if (validationAttempted) setErrors(validate())
  }, [validationAttempted, validate])

  const buildPayload = useCallback((): SaveAssessmentDto => {
    const itemsById = new Map(categories.flatMap((category) => category.items.map((item) => [item.id, item] as const)))
    const categoriesItems: AssessmentCategoryItemInput[] = Object.entries(formData.categoryItems)
      .filter(([, value]) => isCategoryItemTouched(value))
      .map(([itemId, value]) => ({
        clientServicePlanCategoryItemId: itemId,
        intensityKey: value.intensityKey || null,
        intensityDescription: value.intensityDescription.trim(),
        description: (value.description ?? itemsById.get(itemId)?.description ?? "").trim(),
        procedures: (value.procedures ?? itemsById.get(itemId)?.procedures ?? "").trim(),
        // Viaja lo que el usuario ve: su elección o, si no tocó el selector, la
        // precarga del Service Plan.
        hypothesizedFunction:
          value.hypothesizedFunction.length > 0
            ? value.hypothesizedFunction
            : (hypothesizedFunctionByItemId[itemId] ?? []),
        placesOfService: value.placesOfServiceIds,
        preventiveStrategies: value.preventiveStrategies.trim(),
        otherPreventiveStrategies: value.preventiveStrategies.includes("Other")
          ? value.otherPreventiveStrategies.trim()
          : "",
        managementStrategies: value.managementStrategies.trim(),
        otherManagementStrategies: parseManagementStrategies(value.managementStrategies).includes("Other")
          ? value.otherManagementStrategies.trim()
          : "",
      }))

    const billingCodes: AssessmentBillingCodeInput[] = formData.billingCodes
      .filter((row) => !isBillingCodeEmpty(row))
      .map((row) => ({
        billingCodeId: row.billingCodeId,
        unitsPeriod: Number.parseFloat(row.unitsPeriod) || 0,
        unitsWeek: Number.parseFloat(row.unitsWeek) || 0,
        placesOfService: row.placesOfServiceIds,
      }))

    const proposedSchedule: AssessmentProposedScheduleInput[] = formData.proposedSchedule
      .filter((row) => !isScheduleEmpty(row))
      .map((row) => ({
        credentialId: row.credentialId,
        schedule: serializeProposedSchedule(row.hours),
      }))

    return {
      clientId: formData.clientId,
      assessmentType: selectedAssessmentType,
      providerSignatureImage: formData.providerSignatureImage,
      clientCaregiverId: formData.caregiverSignatureImage
        ? formData.clientCaregiverId || null
        : null,
      caregiverSignatureImage: formData.caregiverSignatureImage,
      caregiverSignatureChecked: false,
      ...(pendingReplacementId.current ? {
        replacementAssessmentId: pendingReplacementId.current,
        replacementAssessmentUpdatedAt: replacementSource?.updateAt,
      } : {}),
      schoolName: formData.schoolName.trim(),
      timeInit: formData.timeInit ? `${formData.timeInit}:00` : null,
      timeEnd: formData.timeEnd ? `${formData.timeEnd}:00` : null,
      gradeCatalogId: formData.gradeCatalogId || null,
      schoolAddress: formData.schoolAddress.trim(),
      housingType: formData.housingType || null,
      housingNumberRooms: formData.housingNumberRooms,
      housingNumberBathrooms: formData.housingNumberBathrooms,
      housingMemberRelationshipCatalogIds: formData.housingMemberRelationshipCatalogIds,
      housingInformation: formData.housingInformation.trim(),
      medicalHistoryReasonForReferral: formData.medicalHistoryReasonForReferral.trim(),
      medicalHistoryOtherDiagnosis: formData.medicalHistoryOtherDiagnosis.trim(),
      medicalHistoryMorbidities: formData.medicalHistoryMorbidities.trim(),
      medicalHistoryAllergies: formData.medicalHistoryAllergies.trim(),
      medicalHistoryTypeOfBirth: formData.medicalHistoryTypeOfBirth || null,
      previousAbaTherapy: formData.previousAbaTherapy.trim(),
      previousAgencyName: formData.previousAgencyName.trim(),
      otherServicesSpeechTherapy: formData.otherServicesSpeechTherapy,
      otherServicesSpeechTherapyFacilityName: formData.otherServicesSpeechTherapyFacilityName.trim() || null,
      otherServicesOccupationalTherapy: formData.otherServicesOccupationalTherapy,
      otherServicesOccupationalTherapyFacilityName: formData.otherServicesOccupationalTherapyFacilityName.trim() || null,
      otherServicesPhysicalTherapy: formData.otherServicesPhysicalTherapy,
      otherServicesPhysicalTherapyFacilityName: formData.otherServicesPhysicalTherapyFacilityName.trim() || null,
      otherServicesFeedingTherapy: formData.otherServicesFeedingTherapy,
      otherServicesFeedingTherapyFacilityName: formData.otherServicesFeedingTherapyFacilityName.trim() || null,
      otherServicesOther: formData.otherServicesOther.trim() || null,
      otherServicesFacilityName: formData.otherServicesFacilityName.trim() || null,
      backgroundSummary: formData.backgroundSummary.trim(),
      backgroundStrengths: formData.backgroundStrengths.trim(),
      backgroundWeaknesses: formData.backgroundWeaknesses.trim(),
      backgroundInterest: formData.backgroundInterest.trim(),
      backgroundCommunicationSkills: formData.backgroundCommunicationSkills.trim(),
      backgroundAcademicSkills: formData.backgroundAcademicSkills.trim(),
      backgroundSelfCareSkills: formData.backgroundSelfCareSkills.trim(),
      backgroundSocialSkills: formData.backgroundSocialSkills.trim(),
      backgroundSafetySkills: formData.backgroundSafetySkills.trim(),
      backgroundSelfAdvocacy: formData.backgroundSelfAdvocacy.trim(),
      backgroundSelfPreservationSkills: formData.backgroundSelfPreservationSkills.trim(),
      backgroundMotorSkills: formData.backgroundMotorSkills.trim(),
      currentMedicationsDenied: formData.currentMedicationsDenied,
      /*
       * Vacía = el backend imprime el texto estándar, así que no la mandamos
       * rellenada por nosotros. Con la casilla apagada la nota no aplica: se manda
       * `null` para que no quede un texto viejo colgado en el registro.
       */
      currentMedicationsNote: formData.currentMedicationsDenied
        ? formData.currentMedicationsNote.trim() || null
        : null,
      /*
       * Las filas viajan aunque la casilla esté marcada: el contrato dice que el
       * PDF las ignora en ese caso, y borrarlas acá haría perder lo tipeado a quien
       * marque la casilla por error.
       */
      currentMedications: formData.currentMedications
        .filter((m) => !isMedicationEmpty(m))
        .map((m) => ({
          name: m.name.trim(),
          dosage: m.dosage.trim(),
          frequency: m.frequency.trim(),
          prescriber: m.prescriber.trim(),
        })),
      documentsReviewed: formData.documentsReviewed.map((document) => ({
        ...document,
        date: document.date || null,
      })),
      assessmentConductedCatalogIds: formData.assessmentConductedCatalogIds,
      categoriesItems,
      billingCodes,
      proposedSchedule,
      abcData: formData.abcData
        .filter((row) => !isAbcEmpty(row))
        .map((row) => ({
          date: row.date,
          placesOfService: row.placesOfService,
          antecedent: row.antecedent.trim(),
          behavior: row.behavior.trim(),
          consequence: row.consequence.trim(),
        })),
      providerFiles: formData.providerFiles
        .filter((row) => !isProviderFileEmpty(row))
        .map((row) => ({
          type: row.type.trim(),
          name: row.name.trim(),
          contactIformation: row.contactIformation.trim(),
          ...(row.providerOnFileId ? { providerOnFileId: row.providerOnFileId } : {}),
          ...(isEditing && row.providerSource ? { providerSource: row.providerSource } : {}),
        })),
      additionalFields: additionalFieldsPayload(normalizeAdditionalFields(formData.additionalFields)),
      preferenceAssessment: formData.preferenceAssessment
        .map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value.trim()]))) as AssessmentPreferenceRow[],
      // Un texto vacío viaja null: en create el backend aplica su texto
      // estándar; en update significa "no pintar esa subsección del PDF".
      ...(Object.fromEntries(
        ASSESSMENT_PDF_TEXT_KEYS.map((key) => [key, formData.pdfTexts[key].trim() || null]),
      ) as AssessmentPdfTextsPayload),
      ...formData.pdfFlags,
    }
  }, [formData, categories, hypothesizedFunctionByItemId, isEditing, replacementSource?.updateAt, selectedAssessmentType])

  const scrollToFirstError = useCallback((newErrors: Record<string, string>) => {
    setTimeout(() => {
      // El orden visual puede diferir del orden de las reglas de validación.
      const el = Array.from(formRef.current?.querySelectorAll<HTMLElement>("[data-field]") ?? [])
        .find((field) => !!newErrors[field.dataset.field ?? ""])
      if (!el) return
      const enabledControl = ':not(:disabled):not([type="hidden"]):not([tabindex="-1"])'
      const focusable = el.querySelector<HTMLElement>(
        `.premium-input-error${enabledControl}, [aria-invalid="true"]${enabledControl}`,
      ) ?? el.querySelector<HTMLElement>(
        `input${enabledControl}, textarea${enabledControl}, select${enabledControl}, button${enabledControl}`,
      )
      if (!focusable) el.tabIndex = -1
      const focusTarget = focusable ?? el
      // Respaldo para errores del backend cuyos controles todavía no tengan
      // una prop `hasError`: el mismo helper garantiza el borde rojo.
      focusTarget.classList.add("premium-input-error")
      focusTarget.dataset.assessmentServerError = "true"
      focusTarget.setAttribute("aria-invalid", "true")
      focusTarget.focus({ preventScroll: true })
      const scrollContainer = document.getElementById("main-scroll")
      if (scrollContainer) {
        const elRect = el.getBoundingClientRect()
        const containerRect = scrollContainer.getBoundingClientRect()
        const scrollOffset = elRect.top - containerRect.top + scrollContainer.scrollTop - 100
        scrollContainer.scrollTo({ top: scrollOffset, behavior: "smooth" })
      } else {
        el.scrollIntoView({ behavior: "smooth", block: "center" })
      }
    }, 50)
  }, [])

  const focusBackendError = useCallback((message: string) => {
    const fields = Array.from(formRef.current?.querySelectorAll<HTMLElement>("[data-field]") ?? [])
    const target = findAssessmentValidationTarget(message, fields.map(element => ({
      field: element.dataset.field ?? "",
      label: element.dataset.validationLabel,
      filled: element.dataset.validationFilled === "true",
    })))
    if (!target) return
    const serverError = { [target]: message }
    setErrors((current) => ({ ...current, ...serverError }))
    scrollToFirstError(serverError)
  }, [scrollToFirstError])

  saveErrorDismissHandlerRef.current = focusBackendError

  // Retira el estilo de respaldo en cuanto el campo deja de estar inválido.
  useEffect(() => {
    const markedControls = formRef.current?.querySelectorAll<HTMLElement>("[data-assessment-server-error='true']") ?? []
    for (const control of markedControls) {
      const field = control.closest<HTMLElement>("[data-field]")?.dataset.field
      if (field && errors[field]) continue
      control.classList.remove("premium-input-error")
      delete control.dataset.assessmentServerError
      control.removeAttribute("aria-invalid")
    }
  }, [errors])

  const hasServicePlanFieldChanges = useCallback(
    () => hasServicePlanChanges(categories, formData.categoryItems, servicePlanBaselineRef.current),
    [categories, formData.categoryItems],
  )

  /** Devuelve el id guardado, o null si la validación o el request fallaron */
  const handleSubmit = useCallback(async ({ notifySuccess = false } = {}): Promise<string | null> => {
    if (isEditing && assessment?.notCanEdit) return null

    setValidationAttempted(true)
    const newErrors = validate()
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors)
      scrollToFirstError(newErrors)
      return null
    }
    setErrors({})

    const servicePlanChanged = hasServicePlanFieldChanges()
    if (servicePlanChanged) toast.warning("Service Plan", { description: SERVICE_PLAN_CHANGE_WARNING })

    const id = await save(buildPayload())
    if (id) {
      pendingReplacementId.current = null
      servicePlanBaselineRef.current = formData.categoryItems
      if (notifySuccess && !servicePlanChanged) {
        toast.success(isEditing ? "Assessment updated" : "Assessment created")
      }
    }
    return id
  }, [validate, buildPayload, save, scrollToFirstError, isEditing, assessment?.notCanEdit, hasServicePlanFieldChanges, formData.categoryItems])

  return {
    formRef,
    formData,
    assessmentType: selectedAssessmentType,
    setEditedAssessmentType,
    replaceWithLatestAssessment,
    replacementSource,
    updateField,
    errors,
    isEditing,
    // Detail (edit)
    assessment,
    detailLoading,
    detailError,
    refetchAssessment,
    // Catalogs & options
    clientOptions,
    clientsLoading,
    grades,
    conductedOptions,
    intensities,
    relationships,
    categories,
    categoriesLoading: categoriesLoading || collectionMethodsLoading,
    collectionMethodByItemId,
    hypothesizedFunctionByItemId,
    /** Borrador de create (`assessment-data`); null en edit o sin cliente. */
    clientDraft,
    billingCodeOptions,
    credentialOptions,
    isLoadingCatalogs: catalogsLoading || relationshipsLoading,
    billingCodesLoading,
    credentialsLoading,
    // Collections
    addMedication,
    removeMedication,
    updateMedication,
    updateCategoryItem,
    clearCategoryItem,
    addBillingCode,
    removeBillingCode,
    updateBillingCode,
    addScheduleRow,
    removeScheduleRow,
    updateScheduleCredential,
    updateScheduleHours,
    addAbcRow,
    removeAbcRow,
    updateAbcRow,
    addProviderFile,
    removeProviderFile,
    updateProviderFile,
    addPreferenceAssessmentRow,
    removePreferenceAssessmentRow,
    updatePreferenceAssessmentRow,
    updateAdditionalFields,
    updatePdfText,
    updatePdfFlag,
    // Submit
    handleSubmit,
    hasServicePlanFieldChanges,
    isSaving,
  }
}
