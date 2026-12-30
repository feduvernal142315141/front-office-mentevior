"use client"

import { ASSESSMENT_LOCK_CONFIRMATION, ASSESSMENT_LOCK_SIGNATURE_ERROR, hasAssessmentLockSignatures } from "@/lib/modules/assessments/utils/assessment-lock"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowUpRight,
  BookOpenText,
  CalendarClock,
  FileText,
  History,
  ClipboardList,
  Contact,
  FileDown,
  GraduationCap,
  Home,
  Info,
  ListTree,
  Loader2,
  Lock,
  PenLine,
  Pill,
  Receipt,
  Stethoscope,
  Target,
  User,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/custom/Button"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Checkbox } from "@/components/custom/Checkbox"
import { DocumentViewer } from "@/components/custom/DocumentViewer"
import { PremiumDatePicker } from "@/components/custom/PremiumDatePicker"
import { FloatingInput } from "@/components/custom/FloatingInput"
import { FloatingNumberStepper } from "@/components/custom/FloatingNumberStepper"
import { FloatingSelect } from "@/components/custom/FloatingSelect"
import { FloatingRichText } from "@/components/custom/FloatingRichText"
import { FloatingTimePicker } from "@/components/custom/FloatingTimePicker"
import { CollapsableSection } from "@/components/custom/CollapsableSection"
import { FormBottomBar } from "@/components/custom/FormBottomBar"
import { MultiSelectWithSearch } from "@/components/custom/MultiSelectWithSearch"
import { PremiumSwitch } from "@/components/custom/PremiumSwitch"
import {
  ASSESSMENT_BACKGROUND_FIELDS,
  ASSESSMENT_PDF_BACKGROUND_CLIENT_RECORD_FLAGS,
  HOUSING_TYPE_OPTIONS,
  TYPE_OF_BIRTH_OPTIONS,
} from "@/lib/constants/assessment.constants"
import {
  ASSESSMENT_BACKGROUND_GUIDANCE,
  ASSESSMENT_BACKGROUND_SUMMARY_GUIDANCE,
} from "@/lib/constants/assessment-guidance"
import {
  getAssessmentPdfUrl,
  lockAssessment,
} from "@/lib/modules/assessments/services/assessments.service"
import { usePermission } from "@/lib/hooks/use-permission"
import { useAuth } from "@/lib/hooks/use-auth"
import { useAlert } from "@/lib/contexts/alert-context"
import { useUnsavedChangesRegistration } from "@/lib/contexts/unsaved-changes-context"
import { useDirtyBaseline } from "@/lib/hooks/use-dirty-baseline"
import { PermissionModule } from "@/lib/utils/permissions-new"
import { cn } from "@/lib/utils"
import { useAssessmentForm } from "../hooks/useAssessmentForm"
import { SERVICE_PLAN_CHANGE_WARNING } from "../hooks/assessment-service-plan-changes"
import {
  deriveAssessmentStatusInfo,
  type AssessmentStatusInfo,
} from "../hooks/useAssessmentStatus"
import { AbcDataSection } from "./sections/AbcDataSection"
import { BillingCodesSection } from "./sections/BillingCodesSection"
import { CategoryItemsSection } from "./sections/CategoryItemsSection"
import { MedicationsSection } from "./sections/MedicationsSection"
import { PdfConsentSection, PdfNarrativesSections } from "./sections/PdfNarrativesSections"
import { PdfSectionsVisibility } from "./sections/PdfSectionsVisibility"
import { ProposedScheduleSection } from "./sections/ProposedScheduleSection"
import { ProviderFilesSection } from "./sections/ProviderFilesSection"
import { PreferenceAssessmentSection } from "./sections/PreferenceAssessmentSection"
import { SectionPdfToggle } from "./sections/SectionPdfToggle"
import { AssessmentSignaturesSection } from "./sections/AssessmentSignaturesSection"
import type { AssessmentType } from "@/lib/types/assessment.types"

/** El contrato persiste el valor como String; el PDF muestra Yes/No */
const PREVIOUS_ABA_THERAPY_OPTIONS = [
  { value: "Yes", label: "Yes" },
  { value: "No", label: "No" },
]

/** B8: terapias activas viajan como boolean; el PDF las pinta Yes/No */
const YES_NO_BOOL_OPTIONS = [
  { value: "true", label: "Yes" },
  { value: "false", label: "No" },
]

function boolToYesNo(value: boolean): string {
  return value ? "true" : "false"
}

interface AssessmentFormProps {
  /** Presente al editar un assessment existente */
  assessmentId?: string
  assessmentType?: AssessmentType
  onAssessmentTypeChange?: (value: AssessmentType) => void
  onEditedAssessmentTypeChange?: (value: AssessmentType) => void
}

/** Valida los campos y secciones obligatorios antes de crear o actualizar. */
export function AssessmentForm({
  assessmentId,
  assessmentType = "INITIAL_ASSESSMENT",
  onAssessmentTypeChange,
  onEditedAssessmentTypeChange,
}: AssessmentFormProps) {
  const router = useRouter()
  const alert = useAlert()
  const { user } = useAuth()
  const { block: canBlock, create, edit } = usePermission()
  const canLockAssessment = canBlock(PermissionModule.ASSESSMENT)

  const [previewId, setPreviewId] = useState<string | null>(null)
  const [previewWarning, setPreviewWarning] = useState(false)
  const [isChangingStatus, setIsChangingStatus] = useState(false)
  const [showTypeConfirmation, setShowTypeConfirmation] = useState(false)
  const [isReplacing, setIsReplacing] = useState(false)
  const [replacementError, setReplacementError] = useState<string | null>(null)
  const [showSignatureErrors, setShowSignatureErrors] = useState(false)

  const {
    formRef,
    formData,
    assessmentType: selectedAssessmentType,
    setEditedAssessmentType,
    replaceWithLatestAssessment,
    replacementSource,
    updateField,
    errors,
    isEditing,
    assessment,
    detailLoading,
    detailError,
    refetchAssessment,
    clientOptions,
    clientsLoading,
    grades,
    conductedOptions,
    relationships,
    categories,
    categoriesLoading,
    collectionMethodByItemId,
    hypothesizedFunctionByItemId,
    intensities,
    billingCodeOptions,
    credentialOptions,
    isLoadingCatalogs,
    billingCodesLoading,
    credentialsLoading,
    clientDraft,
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
    updateAdditionalFields,
    updatePdfText,
    updatePdfFlag,
    addPreferenceAssessmentRow,
    removePreferenceAssessmentRow,
    updatePreferenceAssessmentRow,
    handleSubmit,
    hasServicePlanFieldChanges,
    isSaving,
  } = useAssessmentForm({ assessmentId, assessmentType })

  useEffect(() => {
    if (isEditing && assessment) {
      onEditedAssessmentTypeChange?.(selectedAssessmentType)
    }
  }, [assessment, isEditing, onEditedAssessmentTypeChange, selectedAssessmentType])

  useEffect(() => {
    const hasCaregiverSignature = Boolean(formData.caregiverSignatureImage)
    if (formData.providerSignatureImage && formData.clientCaregiverId && hasCaregiverSignature) {
      setShowSignatureErrors(false)
    }
  }, [
    formData.providerSignatureImage,
    formData.clientCaregiverId,
    formData.caregiverSignatureImage,
    formData.caregiverSignatureChecked,
  ])

  const formSnapshot = useMemo(
    () => JSON.stringify([formData, isEditing ? selectedAssessmentType : null, replacementSource?.id]),
    [formData, isEditing, selectedAssessmentType, replacementSource?.id],
  )
  const { isBaselineReady, hasChanges, rebaseline } = useDirtyBaseline({
    ready:
      !isSaving &&
      !clientsLoading &&
      !isLoadingCatalogs &&
      !categoriesLoading &&
      (isEditing ? !!assessment && !detailLoading : !!formData.clientId),
    snapshot: formSnapshot,
  })

  const saveBeforeNavigation = useCallback(async () => {
    const id = await handleSubmit()
    if (id) rebaseline()
  }, [handleSubmit, rebaseline])

  const { guard } = useUnsavedChangesRegistration({
    isDirty: isBaselineReady && hasChanges,
    onSave: saveBeforeNavigation,
  })

  const canPersist = isEditing ? edit(PermissionModule.ASSESSMENT) : create(PermissionModule.ASSESSMENT)

  const draftReady =
    !isEditing &&
    !!clientDraft &&
    !!formData.clientId &&
    (!clientDraft.clientId || clientDraft.clientId === formData.clientId)

  const statusInfo = deriveAssessmentStatusInfo(
    assessment?.status ?? "active",
    canLockAssessment,
    assessment?.notCanEdit ?? false,
  )
  const formDisabled = isEditing && !statusInfo.isFormEditable
  const showStatusBanner = isEditing
  const fieldsDisabled = isSaving || formDisabled || isReplacing

  const handleAssessmentTypeChange = (type: AssessmentType) => {
    if (type === selectedAssessmentType) return
    if (!isEditing) {
      onAssessmentTypeChange?.(type)
      return
    }
    if (type === "RE_ASSESSMENT") {
      setReplacementError(null)
      setShowTypeConfirmation(true)
      return
    }
    setEditedAssessmentType(type)
  }

  const handleReplace = async () => {
    if (isReplacing) return
    setIsReplacing(true)
    setReplacementError(null)
    try {
      if (await replaceWithLatestAssessment()) {
        setShowTypeConfirmation(false)
      } else {
        setReplacementError("No previous assessment is available for this client. You can keep the current information.")
      }
    } catch {
      setReplacementError("We couldn't load the latest assessment. Try again or keep the current information.")
    } finally {
      setIsReplacing(false)
    }
  }

  const onSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault()
      if (formDisabled || showTypeConfirmation) return
      const id = await handleSubmit({ notifySuccess: true })
      if (!id) return
      rebaseline()
      router.push("/assessment")
    },
    [handleSubmit, rebaseline, router, formDisabled, showTypeConfirmation],
  )

  const handlePreview = useCallback(async () => {
    if (formDisabled && assessmentId) {
      setPreviewWarning(false)
      setPreviewId(assessmentId)
      return
    }
    const servicePlanChanged = hasServicePlanFieldChanges()
    const id = await handleSubmit()
    if (id) {
      rebaseline()
      setPreviewWarning(servicePlanChanged)
      setPreviewId(id)
    }
  }, [handleSubmit, hasServicePlanFieldChanges, formDisabled, assessmentId, rebaseline])

  const handleStatusChange = useCallback(
    async () => {
      if (!assessmentId || isChangingStatus) return
      if (!hasAssessmentLockSignatures(formData)) {
        setShowSignatureErrors(true)
        toast.error(ASSESSMENT_LOCK_SIGNATURE_ERROR, {
          onDismiss: () => {
            window.setTimeout(() => {
              const signatures = document.getElementById("assessment-signatures")
              if (!signatures) return
              const scrollContainer = document.getElementById("main-scroll")
              if (scrollContainer) {
                const elementRect = signatures.getBoundingClientRect()
                const containerRect = scrollContainer.getBoundingClientRect()
                scrollContainer.scrollTo({
                  top: elementRect.top - containerRect.top + scrollContainer.scrollTop - 100,
                  behavior: "smooth",
                })
              } else {
                signatures.scrollIntoView({ behavior: "smooth", block: "center" })
              }
            }, 50)
          },
        })
        return
      }
      alert.confirm({
        ...ASSESSMENT_LOCK_CONFIRMATION,
        onConfirm: async () => {
          setIsChangingStatus(true)
          try {
            const savedId = await handleSubmit()
            if (!savedId) return
            rebaseline()
            const result = await lockAssessment(savedId)
            if (result) {
              await refetchAssessment()
              toast.success("Assessment locked")
            }
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Failed to lock assessment")
          } finally {
            setIsChangingStatus(false)
          }
        },
      })
    },
    [assessmentId, isChangingStatus, formData, alert, handleSubmit, rebaseline, refetchAssessment],
  )

  if (isEditing && detailLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 text-[#037ECC] animate-spin" />
      </div>
    )
  }

  if (isEditing && (detailError || !assessment)) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6">
        <p className="text-red-600 font-medium">Failed to load the assessment</p>
        <p className="text-red-500 text-sm mt-1">{detailError?.message || "Assessment not found"}</p>
      </div>
    )
  }

  const displayedAssessment = replacementSource ?? assessment
  const gradeOptions = grades.map((grade) => ({ value: grade.id, label: grade.name }))
  if (displayedAssessment?.gradeCatalogId && !gradeOptions.some(({ value }) => value === displayedAssessment.gradeCatalogId)) {
    gradeOptions.push({ value: displayedAssessment.gradeCatalogId, label: displayedAssessment.gradeName || displayedAssessment.gradeCatalogId })
  }
  const relationshipChoices = [
    ...relationships,
    ...(displayedAssessment?.housingMembers ?? [])
      .filter(({ relationshipCatalogId }) => relationshipCatalogId && !relationships.some(({ id }) => id === relationshipCatalogId))
      .map(({ relationshipCatalogId, relationshipName }) => ({ id: relationshipCatalogId, name: relationshipName || relationshipCatalogId })),
  ]
  const conductedChoices = [
    ...conductedOptions,
    ...(displayedAssessment?.assessmentConductedList ?? [])
      .filter(({ assessmentConductedCatalogId }) => assessmentConductedCatalogId && !conductedOptions.some(({ id }) => id === assessmentConductedCatalogId))
      .map(({ assessmentConductedCatalogId, name }) => ({ id: assessmentConductedCatalogId, name: name || assessmentConductedCatalogId })),
  ]

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="space-y-5 pb-32 [&_.premium-input-error:focus]:border-red-500">
      {/* ─── Preview ─── */}
      <div className="flex justify-end">
        <Button
          type="button"
          variant="secondary"
          onClick={handlePreview}
          disabled={isSaving || showTypeConfirmation}
          className="gap-2 flex items-center"
        >
          <FileDown className="h-4 w-4" />
          {formDisabled ? "Preview PDF" : "Save & Preview PDF"}
        </Button>
      </div>

      {showStatusBanner && (
        <AssessmentStatusBanner
          statusInfo={statusInfo}
          isChangingStatus={isChangingStatus}
          onStatusChange={handleStatusChange}
        />
      )}

      <div className={cn("space-y-5", formDisabled && "pointer-events-none opacity-60")}>
      {/* ─── Client ─── */}
      <Section icon={<User className="h-4 w-4" />} title="Client" subtitle="Who this assessment is for">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <FloatingSelect
              label="Evaluation type"
              value={selectedAssessmentType}
              onChange={(value) => handleAssessmentTypeChange(value as AssessmentType)}
              options={[
                { value: "INITIAL_ASSESSMENT", label: "Assessment" },
                { value: "RE_ASSESSMENT", label: "Re-Assessment" },
              ]}
              disabled={fieldsDisabled || !canPersist}
            />
          </div>
          <div data-field="clientId">
            <FloatingSelect
              label="Client"
              value={formData.clientId}
              onChange={(v) => updateField("clientId", v)}
              options={clientOptions}
              disabled={clientsLoading || isEditing || fieldsDisabled}
              hasError={!!errors.clientId}
              searchable
              required
            />
            <FieldError message={errors.clientId} />
            {formData.clientId && (
              <Link
                href={`/clients/${encodeURIComponent(formData.clientId)}/profile`}
                onNavigate={(event) => {
                  event.preventDefault()
                  if (isSaving || isReplacing) return
                  guard(() => router.push(`/clients/${encodeURIComponent(formData.clientId)}/profile`))
                }}
                aria-disabled={isSaving || isReplacing || undefined}
                tabIndex={isSaving || isReplacing ? -1 : undefined}
                className={cn(
                  "pointer-events-auto mt-2 inline-flex items-center gap-1 text-sm font-medium text-[#037ECC] underline underline-offset-4 hover:text-[#0266a6] focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#037ECC]/40",
                  (isSaving || isReplacing) && "pointer-events-none opacity-50",
                )}
              >
                View client data
                <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            )}
            {isEditing && (
              <p className="mt-2 text-xs text-slate-400">
                The client cannot be changed on an existing assessment.
              </p>
            )}
            {!isEditing && formData.clientId && categoriesLoading && (
              <p className="mt-2 text-xs text-slate-400">Loading service plan draft…</p>
            )}
            {draftReady && clientDraft?.assessmentType && (
              <p className="mt-2 text-xs text-slate-500">
                Draft type: <span className="font-medium text-slate-700">{clientDraft.assessmentType}</span>
                {" · "}prefilled from active service plan, providers and prior authorization.
              </p>
            )}
          </div>
        </div>
      </Section>

      {/* ─── Background (Housing & Family + School + Current Functioning) ─── */}
      <Section
        icon={<BookOpenText className="h-4 w-4" />}
        title="Background"
        subtitle="Home, family and current functioning"
      >
        <SubHeading icon={<Home className="h-3.5 w-3.5" />} title="Housing & family" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div data-field="housingType">
            <FloatingSelect
              label="Housing type"
              value={formData.housingType}
              onChange={(v) => updateField("housingType", v as typeof formData.housingType)}
              options={HOUSING_TYPE_OPTIONS}
              hasError={!!errors.housingType}
              required
            />
            <FieldError message={errors.housingType} />
          </div>
          <FloatingNumberStepper
            label="Number of rooms"
            value={formData.housingNumberRooms}
            onChange={(v) => updateField("housingNumberRooms", v)}
            min={0}
          />
          <FloatingNumberStepper
            label="Number of bathrooms"
            value={formData.housingNumberBathrooms}
            onChange={(v) => updateField("housingNumberBathrooms", v)}
            min={0}
          />
        </div>
        <div className="mt-4" data-field="housingMemberRelationshipCatalogIds">
          <MultiSelectWithSearch
            label="Household members"
            items={relationshipChoices}
            selectedIds={formData.housingMemberRelationshipCatalogIds}
            onChange={(ids) => updateField("housingMemberRelationshipCatalogIds", ids)}
            isLoading={isLoadingCatalogs}
            hasError={!!errors.housingMemberRelationshipCatalogIds}
            required
          />
          <FieldError message={errors.housingMemberRelationshipCatalogIds} />
        </div>
        <div className="mt-4" data-field="housingInformation">
          <FloatingRichText
            label="Housing and family information"
            value={formData.housingInformation}
            onChange={(v) => updateField("housingInformation", v)}
            onBlur={() => {}}
            guidance={ASSESSMENT_BACKGROUND_SUMMARY_GUIDANCE}
            rows={8}
            hasError={!!errors.housingInformation}
            required
          />
          <FieldError message={errors.housingInformation} />
        </div>

        <SubHeading
          icon={<Contact className="h-3.5 w-3.5" />}
          title="Emergency contact & family care"
          className="mt-6"
        />
        <p className="mb-3 text-xs text-slate-500">
          Printed from the client&apos;s record; choose which sections to include in the PDF.
        </p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {ASSESSMENT_PDF_BACKGROUND_CLIENT_RECORD_FLAGS.map(({ key, label }) => (
            <div key={key} className="rounded-xl border border-slate-200 bg-slate-50/40 px-4 py-2.5">
              <PremiumSwitch
                checked={formData.pdfFlags[key]}
                onCheckedChange={(value) => updatePdfFlag(key, value)}
                label={label}
                disabled={fieldsDisabled}
                className="flex-row-reverse justify-end gap-3"
              />
            </div>
          ))}
        </div>

        {/* School fields (opcionales, dentro de Background) */}
        <SubHeading icon={<GraduationCap className="h-3.5 w-3.5" />} title="School information" className="mt-6" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div className="lg:col-span-2" data-field="schoolName">
            <FloatingInput
              label="School name"
              value={formData.schoolName}
              onChange={(v) => updateField("schoolName", v)}
              onBlur={() => {}}
            />
          </div>
          <div data-field="gradeCatalogId">
            <FloatingSelect
              label="Grade"
              value={formData.gradeCatalogId}
              onChange={(v) => updateField("gradeCatalogId", v)}
              options={gradeOptions}
              disabled={isLoadingCatalogs}
            />
          </div>
          <div data-field="timeInit">
            <FloatingTimePicker
              label="School start time"
              value={formData.timeInit}
              onChange={(v) => updateField("timeInit", v)}
              allowManualInput
            />
          </div>
          <div data-field="timeEnd">
            <FloatingTimePicker
              label="School end time"
              value={formData.timeEnd}
              onChange={(v) => updateField("timeEnd", v)}
              allowManualInput
              defaultPeriod="PM"
              hasError={!!errors.timeEnd}
            />
            <FieldError message={errors.timeEnd} />
          </div>
          <div className="lg:col-span-3" data-field="schoolAddress">
            <FloatingInput
              label="School address"
              value={formData.schoolAddress}
              onChange={(v) => updateField("schoolAddress", v)}
              onBlur={() => {}}
            />
          </div>
        </div>

        <SubHeading
          icon={<BookOpenText className="h-3.5 w-3.5" />}
          title="Current functioning, strengths and skills"
          className="mt-6"
        />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {ASSESSMENT_BACKGROUND_FIELDS.map(({ key, label }) => (
            <div key={key} data-field={key}>
              <FloatingRichText
                label={label}
                value={formData[key]}
                onChange={(v) => updateField(key, v)}
                onBlur={() => {}}
                guidance={ASSESSMENT_BACKGROUND_GUIDANCE[key]}
                rows={4}
                hasError={!!errors[key]}
              />
              <FieldError message={errors[key]} />
            </div>
          ))}
        </div>
      </Section>

      {/* ─── Medical History ─── */}
      <Section icon={<Stethoscope className="h-4 w-4" />} title="Medical History">
        {/* Snapshot del dx primario que guardó el backend. En create todavía no
            existe, así que no se anuncia nada: pedido F9.2a, 2026-09-05. Cuando
            backend entregue B4 esto pasa a ser un campo editable. */}
        {isEditing && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#037ECC]/20 bg-[#037ECC]/4 px-4 py-3">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#037ECC]" />
            <p className="text-sm text-slate-600">
              Primary diagnosis (snapshot):{" "}
              <span className="font-medium text-slate-800">
                {displayedAssessment?.medicalHistoryPrimaryDiagnosisName || "—"}
              </span>
            </p>
          </div>
        )}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div data-field="medicalHistoryOtherDiagnosis">
            <FloatingInput
              label="Other diagnosis"
              value={formData.medicalHistoryOtherDiagnosis}
              onChange={(v) => updateField("medicalHistoryOtherDiagnosis", v)}
              onBlur={() => {}}
              hasError={!!errors.medicalHistoryOtherDiagnosis}
            />
            <FieldError message={errors.medicalHistoryOtherDiagnosis} />
          </div>
          <div data-field="medicalHistoryMorbidities">
            <FloatingInput
              label="Co-morbidities"
              value={formData.medicalHistoryMorbidities}
              onChange={(v) => updateField("medicalHistoryMorbidities", v)}
              onBlur={() => {}}
              hasError={!!errors.medicalHistoryMorbidities}
            />
            <FieldError message={errors.medicalHistoryMorbidities} />
          </div>
          <div data-field="medicalHistoryAllergies">
            <FloatingInput
              label="Allergies"
              value={formData.medicalHistoryAllergies}
              onChange={(v) => updateField("medicalHistoryAllergies", v)}
              onBlur={() => {}}
              hasError={!!errors.medicalHistoryAllergies}
            />
            <FieldError message={errors.medicalHistoryAllergies} />
          </div>
          <div data-field="medicalHistoryTypeOfBirth">
            <FloatingSelect
              label="Type of birth"
              value={formData.medicalHistoryTypeOfBirth}
              onChange={(v) => updateField("medicalHistoryTypeOfBirth", v as typeof formData.medicalHistoryTypeOfBirth)}
              options={TYPE_OF_BIRTH_OPTIONS}
              hasError={!!errors.medicalHistoryTypeOfBirth}
              required
            />
            <FieldError message={errors.medicalHistoryTypeOfBirth} />
          </div>
          <div className="md:col-span-2" data-field="medicalHistoryReasonForReferral">
            <FloatingRichText
              label="Reason for referral"
              value={formData.medicalHistoryReasonForReferral}
              onChange={(v) => updateField("medicalHistoryReasonForReferral", v)}
              onBlur={() => {}}
              rows={4}
              required
              hasError={!!errors.medicalHistoryReasonForReferral}
            />
            <FieldError message={errors.medicalHistoryReasonForReferral} />
          </div>
        </div>
      </Section>

      {/* ─── Current Medications ─── */}
      <Section icon={<Pill className="h-4 w-4" />} title="Current Medications" required>
        <div data-field="currentMedications" className={cn(errors.currentMedications && "rounded-xl border border-red-300 bg-red-50/40 p-3")}>
        <MedicationsSection
          medications={formData.currentMedications}
          hasError={!!errors.currentMedications}
          disabled={isSaving}
          denied={formData.currentMedicationsDenied}
          note={formData.currentMedicationsNote}
          onDeniedChange={(denied) => updateField("currentMedicationsDenied", denied)}
          onNoteChange={(note) => updateField("currentMedicationsNote", note)}
          onAdd={addMedication}
          onRemove={removeMedication}
          onUpdate={updateMedication}
        />
          <FieldError message={errors.currentMedications} />
        </div>
      </Section>

      <Section
        icon={<FileText className="h-4 w-4" />}
        title="Document reviewed"
        subtitle="Review dates for the client's clinical documents"
        contentHidden={!formData.pdfFlags.showDocumentsReviewed}
        headerAction={<SectionPdfToggle checked={formData.pdfFlags.showDocumentsReviewed} onChange={(value) => updatePdfFlag("showDocumentsReviewed", value)} disabled={fieldsDisabled} />}
      >
        {formData.documentsReviewed.length === 0 ? (
          <p className="text-sm text-slate-500">No clinical documents available.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Name</th>
                  <th scope="col" className="min-w-64 px-4 py-3 font-semibold">Date</th>
                </tr>
              </thead>
              <tbody>
                {formData.documentsReviewed.map((document, index) => (
                  <tr key={document.documentConfigId} className="border-t border-slate-100">
                    <td className="px-4 py-3 text-slate-700">{document.name}</td>
                    <td className="px-4 py-3">
                      <PremiumDatePicker
                        label="Review date"
                        value={document.date ?? ""}
                        onClear={() => updateField("documentsReviewed", formData.documentsReviewed.map((row, rowIndex) => rowIndex === index ? { ...row, date: null } : row))}
                        onChange={(date) => updateField("documentsReviewed", formData.documentsReviewed.map((row, rowIndex) => rowIndex === index ? { ...row, date: date || null } : row))}
                        disabled={fieldsDisabled}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {/* ─── Assessment Conducted ─── */}
      <Section
        icon={<ClipboardList className="h-4 w-4" />}
        title="Assessment Conducted"
        subtitle="Instruments and procedures used during this assessment"
        required={formData.pdfFlags.showAssessmentConducted}
        contentHidden={!formData.pdfFlags.showAssessmentConducted} headerAction={<SectionPdfToggle checked={formData.pdfFlags.showAssessmentConducted} onChange={(v) => updatePdfFlag("showAssessmentConducted", v)} disabled={isSaving} />}
      >
        <div className={cn("grid grid-cols-1 gap-2 md:grid-cols-2", errors.assessmentConductedCatalogIds && "rounded-xl border border-red-300 bg-red-50/40 p-3")} data-field="assessmentConductedCatalogIds">
          {conductedChoices.map((option) => {
            const checked = formData.assessmentConductedCatalogIds.includes(option.id)
            return (
              <label
                key={option.id}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-all ${
                  checked
                    ? "border-[#037ECC] bg-[#037ECC]/6"
                    : "border-slate-200 bg-white hover:border-[#037ECC]/30 hover:bg-[#037ECC]/2"
                }`}
              >
                <Checkbox
                  checked={checked}
                  aria-invalid={!!errors.assessmentConductedCatalogIds || undefined}
                  onCheckedChange={(isChecked) =>
                    updateField(
                      "assessmentConductedCatalogIds",
                      isChecked
                        ? [...formData.assessmentConductedCatalogIds, option.id]
                        : formData.assessmentConductedCatalogIds.filter((id) => id !== option.id),
                    )
                  }
                />
                <span className={`text-sm leading-snug ${checked ? "font-medium text-slate-900" : "text-slate-600"}`}>
                  {option.name}
                </span>
              </label>
            )
          })}
          {conductedChoices.length === 0 && !isLoadingCatalogs && (
            <p className="text-sm text-slate-500 md:col-span-2">No assessment options available</p>
          )}
        </div>
        <FieldError message={errors.assessmentConductedCatalogIds} />
      </Section>

      {/* ─── ABC Data ─── */}
      <Section
        icon={<ListTree className="h-4 w-4" />}
        title="ABC Data"
        subtitle="Antecedent, behavior and consequence observations"
        required={formData.pdfFlags.showAbcDataRecording}
        contentHidden={!formData.pdfFlags.showAbcDataRecording && !Object.keys(errors).some((key) => key === "abcData" || key.startsWith("abc-date-"))} headerAction={<SectionPdfToggle checked={formData.pdfFlags.showAbcDataRecording} onChange={(v) => updatePdfFlag("showAbcDataRecording", v)} disabled={isSaving} />}
      >
        <div data-field="abcData" className={cn(errors.abcData && "rounded-xl border border-red-300 bg-red-50/40 p-3")}>
        <AbcDataSection
          rows={formData.abcData}
          errors={errors}
          hasError={!!errors.abcData}
          disabled={isSaving}
          onAdd={addAbcRow}
          onRemove={removeAbcRow}
          onUpdate={updateAbcRow}
        />
          <FieldError message={errors.abcData} />
        </div>
      </Section>

      {/* ─── Medical Necessity Statement ─── */}
      <CollapsableSection
        icon={<FileText className="h-4 w-4" />}
        title="Medical Necessity Statement"
        defaultOpen={true}
        forceOpen={errors.medicalNecessity ? true : undefined}
      >
        <div data-field="medicalNecessity">
          <FloatingRichText
            label="Medical Necessity Statement"
            value={formData.pdfTexts.medicalNecessity}
            onChange={(v) => updatePdfText("medicalNecessity", v)}
            onBlur={() => {}}
            rows={10}
            disabled={fieldsDisabled}
            hasError={!!errors.medicalNecessity}
            required
          />
          {errors.medicalNecessity && <p className="mt-1.5 text-xs font-medium text-red-500">{errors.medicalNecessity}</p>}
        </div>
      </CollapsableSection>

      <Section icon={<ClipboardList className="h-4 w-4" />} title="Preference Assessment" subtitle="Optional records included in the PDF before the assessment categories">
        <PreferenceAssessmentSection
          rows={formData.preferenceAssessment}
          disabled={fieldsDisabled}
          onAdd={addPreferenceAssessmentRow}
          onRemove={removePreferenceAssessmentRow}
          onUpdate={updatePreferenceAssessmentRow}
        />
      </Section>

      {/* ─── Categories & Items ─── */}
      <Section
        icon={<Target className="h-4 w-4" />}
        title="Categories & Items"
        subtitle={replacementSource ? "Review the category items from the latest assessment" : "Evaluate each item of the client's service plan"}
        required
      >
        <div data-field="categoriesItems" className={cn(errors.categoriesItems && "rounded-xl border border-red-300 bg-red-50/40 p-3")}>
        <CategoryItemsSection
          clientSelected={!!formData.clientId}
          hasError={!!errors.categoriesItems}
          categories={categories}
          collectionMethodByItemId={collectionMethodByItemId}
          hypothesizedFunctionByItemId={hypothesizedFunctionByItemId}
          intensities={intensities}
          isLoading={categoriesLoading}
          values={formData.categoryItems}
          errors={errors}
          disabled={fieldsDisabled}
          onUpdate={updateCategoryItem}
          onClear={clearCategoryItem}
        />
          <FieldError message={errors.categoriesItems} />
        </div>
      </Section>

      {/* ─── Proposed Schedule ─── */}
      <Section
        icon={<CalendarClock className="h-4 w-4" />}
        title="Proposed Schedule"
        subtitle="Weekly hours proposed per credential"
        required={formData.pdfFlags.showProposedSchedule}
        contentHidden={!formData.pdfFlags.showProposedSchedule && !Object.keys(errors).some((key) => key === "proposedScheduleSection" || key.startsWith("schedule-"))} headerAction={<SectionPdfToggle checked={formData.pdfFlags.showProposedSchedule} onChange={(v) => updatePdfFlag("showProposedSchedule", v)} disabled={isSaving} />}
      >
        <div data-field="proposedScheduleSection" className={cn(errors.proposedScheduleSection && "rounded-xl border border-red-300 bg-red-50/40 p-3")}>
        <ProposedScheduleSection
          rows={formData.proposedSchedule}
          hasError={!!errors.proposedScheduleSection}
          options={credentialOptions}
          optionsLoading={credentialsLoading}
          errors={errors}
          disabled={isSaving}
          onAdd={addScheduleRow}
          onRemove={removeScheduleRow}
          onUpdateCredential={updateScheduleCredential}
          onUpdateHours={updateScheduleHours}
        />
          <FieldError message={errors.proposedScheduleSection} />
        </div>
      </Section>

      {/* ─── Providers ─── */}
      <Section
        icon={<Contact className="h-4 w-4" />}
        title="Other Specialist Providers"
        subtitle="Specialists from the diagnosis or added directly to this assessment"
        required
      >
        <div data-field="providerFiles" className={cn(errors.providerFiles && "rounded-xl border border-red-300 bg-red-50/40 p-3")}>
        <ProviderFilesSection
          rows={formData.providerFiles}
          hasError={!!errors.providerFiles}
          disabled={isSaving}
          onAdd={addProviderFile}
          onRemove={removeProviderFile}
          onUpdate={updateProviderFile}
        />
          <FieldError message={errors.providerFiles} />
        </div>
      </Section>

      {/* ─── Other Services ─── */}
      <Section
        icon={<History className="h-4 w-4" />}
        title="Other Services"
        subtitle="Previous ABA therapy and other active therapies"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Row 1: Previous ABA therapy + Agency name */}
          <div data-field="previousAbaTherapy">
            <FloatingSelect
              label="Previous ABA therapy"
              value={formData.previousAbaTherapy}
              onChange={(v) => {
                updateField("previousAbaTherapy", v)
                if (v === "No" || v === "false") updateField("previousAgencyName", "")
              }}
              options={
                formData.previousAbaTherapy && !PREVIOUS_ABA_THERAPY_OPTIONS.some((o) => o.value === formData.previousAbaTherapy)
                  ? [...PREVIOUS_ABA_THERAPY_OPTIONS, { value: formData.previousAbaTherapy, label: formData.previousAbaTherapy }]
                  : PREVIOUS_ABA_THERAPY_OPTIONS
              }
              hasError={!!errors.previousAbaTherapy}
              required
            />
            <FieldError message={errors.previousAbaTherapy} />
          </div>
          <div data-field="previousAgencyName">
            <FloatingInput
              label="Previous agency name"
              value={formData.previousAgencyName}
              onChange={(v) => updateField("previousAgencyName", v)}
              onBlur={() => {}}
              hasError={!!errors.previousAgencyName}
              required={/^(Yes|true)$/i.test(formData.previousAbaTherapy)}
              disabled={isSaving || !/^(Yes|true)$/i.test(formData.previousAbaTherapy)}
            />
            <FieldError message={errors.previousAgencyName} />
          </div>

          {/* Row 2: Speech therapy + Facility name */}
          <div data-field="otherServicesSpeechTherapy">
            <FloatingSelect
              label="Speech therapy"
              value={boolToYesNo(formData.otherServicesSpeechTherapy)}
              onChange={(v) => {
                updateField("otherServicesSpeechTherapy", v === "true")
                if (v === "false") updateField("otherServicesSpeechTherapyFacilityName", "")
              }}
              options={YES_NO_BOOL_OPTIONS}
            />
          </div>
          <FloatingInput label="Facility name" value={formData.otherServicesSpeechTherapyFacilityName} onChange={(v) => updateField("otherServicesSpeechTherapyFacilityName", v)} onBlur={() => {}} disabled={isSaving || !formData.otherServicesSpeechTherapy} />

          {/* Row 3: Occupational therapy + Facility name */}
          <div data-field="otherServicesOccupationalTherapy">
            <FloatingSelect
              label="Occupational therapy"
              value={boolToYesNo(formData.otherServicesOccupationalTherapy)}
              onChange={(v) => {
                updateField("otherServicesOccupationalTherapy", v === "true")
                if (v === "false") updateField("otherServicesOccupationalTherapyFacilityName", "")
              }}
              options={YES_NO_BOOL_OPTIONS}
            />
          </div>
          <FloatingInput label="Facility name" value={formData.otherServicesOccupationalTherapyFacilityName} onChange={(v) => updateField("otherServicesOccupationalTherapyFacilityName", v)} onBlur={() => {}} disabled={isSaving || !formData.otherServicesOccupationalTherapy} />

          {/* Row 4: Physical therapy + Facility name */}
          <div data-field="otherServicesPhysicalTherapy">
            <FloatingSelect
              label="Physical therapy"
              value={boolToYesNo(formData.otherServicesPhysicalTherapy)}
              onChange={(v) => {
                updateField("otherServicesPhysicalTherapy", v === "true")
                if (v === "false") updateField("otherServicesPhysicalTherapyFacilityName", "")
              }}
              options={YES_NO_BOOL_OPTIONS}
            />
          </div>
          <FloatingInput label="Facility name" value={formData.otherServicesPhysicalTherapyFacilityName} onChange={(v) => updateField("otherServicesPhysicalTherapyFacilityName", v)} onBlur={() => {}} disabled={isSaving || !formData.otherServicesPhysicalTherapy} />

          {/* Row 5: Feeding therapy + Facility name */}
          <div data-field="otherServicesFeedingTherapy">
            <FloatingSelect
              label="Feeding therapy"
              value={boolToYesNo(formData.otherServicesFeedingTherapy)}
              onChange={(v) => {
                updateField("otherServicesFeedingTherapy", v === "true")
                if (v === "false") updateField("otherServicesFeedingTherapyFacilityName", "")
              }}
              options={YES_NO_BOOL_OPTIONS}
            />
          </div>
          <FloatingInput label="Facility name" value={formData.otherServicesFeedingTherapyFacilityName} onChange={(v) => updateField("otherServicesFeedingTherapyFacilityName", v)} onBlur={() => {}} disabled={isSaving || !formData.otherServicesFeedingTherapy} />

          {/* Row 6: Other + Facility name */}
          <div data-field="otherServicesOther">
            <FloatingInput
              label="Other"
              value={formData.otherServicesOther}
              onChange={(v) => updateField("otherServicesOther", v)}
              onBlur={() => {}}
            />
          </div>
          <div data-field="otherServicesFacilityName">
            <FloatingInput
              label="Facility name"
              value={formData.otherServicesFacilityName}
              onChange={(v) => updateField("otherServicesFacilityName", v)}
              onBlur={() => {}}
            />
          </div>
        </div>
      </Section>

      {/* ─── PDF: narrativas editables (cada una con su switch en el header) ─── */}
      <PdfNarrativesSections
        additionalFields={formData.additionalFields}
        onUpdateAdditionalFields={updateAdditionalFields}
        values={formData.pdfTexts}
        errors={errors}
        disabled={fieldsDisabled}
        onUpdate={updatePdfText}
      />

      {/* ─── Billing Codes ─── */}
      <Section
        icon={<Receipt className="h-4 w-4" />}
        title="Billing Codes"
        required
        subtitle={
          draftReady && (clientDraft?.billingCodes.length ?? 0) > 0
            ? "Prefilled from the client's active prior authorization — edit units and settings as needed"
            : "Proposed billing codes and units for this assessment"
        }
      >
        <div data-field="billingCodesSection" className={cn(errors.billingCodesSection && "rounded-xl border border-red-300 bg-red-50/40 p-3")}>
        <BillingCodesSection
          rows={formData.billingCodes}
          hasError={!!errors.billingCodesSection}
          options={billingCodeOptions}
          optionsLoading={billingCodesLoading}
          errors={errors}
          disabled={isSaving}
          onAdd={addBillingCode}
          onRemove={removeBillingCode}
          onUpdate={updateBillingCode}
        />
          <FieldError message={errors.billingCodesSection} />
        </div>
      </Section>

      {/* Secciones del PDF que salen del expediente del cliente (sin sección propia acá) */}
      <PdfSectionsVisibility flags={formData.pdfFlags} disabled={fieldsDisabled} onUpdate={updatePdfFlag} />

      {/* Consent queda al final, inmediatamente antes de las firmas del documento. */}
      <PdfConsentSection
        values={formData.pdfTexts}
        errors={errors}
        disabled={fieldsDisabled}
        onUpdate={updatePdfText}
      />

      <AssessmentSignaturesSection
        clientId={formData.clientId}
        providerId={assessment?.providerId || user?.id || ""}
        providerName={assessment?.providerName || user?.name || ""}
        providerSignatureImage={formData.providerSignatureImage}
        clientCaregiverId={formData.clientCaregiverId}
        caregiverSignatureImage={formData.caregiverSignatureImage}
        documentDate={assessment?.createAt}
        disabled={fieldsDisabled}
        showRequiredErrors={showSignatureErrors}
        onProviderSignatureChange={(value) => updateField("providerSignatureImage", value)}
        onClientCaregiverChange={(value) => updateField("clientCaregiverId", value)}
        onCaregiverSignatureChange={(value) => updateField("caregiverSignatureImage", value)}
      />
      </div>

      <AlertDialog
        open={showTypeConfirmation}
        onOpenChange={(open) => {
          if (!isReplacing) setShowTypeConfirmation(open)
        }}
      >
        <AlertDialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto border-slate-200 bg-white p-4 text-slate-900 sm:p-6 md:max-w-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Change evaluation type to Re-Assessment?</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-600">
              Do you want to keep the information in this assessment or replace it with the data from the latest assessment for this client?
            </AlertDialogDescription>
          </AlertDialogHeader>
          {assessment?.hasCaregiverSignature && (
            <p className="text-sm text-slate-600">Replacing the information will clear the current caregiver signature when you save.</p>
          )}
          {replacementError && <p role="alert" className="text-sm text-red-600">{replacementError}</p>}
          <AlertDialogFooter className="flex-col sm:flex-col md:flex-row">
            <AlertDialogCancel asChild>
              <Button type="button" variant="ghost" disabled={isReplacing}>Cancel</Button>
            </AlertDialogCancel>
            <Button
              type="button"
              variant="secondary"
              className="h-auto min-h-11 py-2"
              disabled={isReplacing}
              onClick={() => {
                setEditedAssessmentType("RE_ASSESSMENT")
                setShowTypeConfirmation(false)
              }}
            >
              Keep Current Information
            </Button>
            <Button type="button" className="h-auto min-h-11 py-2" onClick={handleReplace} disabled={isReplacing}>
              {isReplacing ? "Loading Assessment..." : "Replace with Latest Assessment"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <FormBottomBar
        isSubmitting={isSaving}
        onCancel={() => guard(() => router.push("/assessment"))}
        submitText={isEditing ? "Update Assessment" : "Create Assessment"}
        disabled={fieldsDisabled || showTypeConfirmation || !statusInfo.canSave || !canPersist}
      />

      {previewId && (
        <DocumentViewer
          open
          onClose={() => setPreviewId(null)}
          documentUrl={getAssessmentPdfUrl(previewId)}
          fileName="Behavior Analysis Assessment and Support Plan.pdf"
          warning={previewWarning ? SERVICE_PLAN_CHANGE_WARNING : undefined}
        />
      )}
    </form>
  )
}

const BANNER_CONFIG = {
  info:    { border: "border-[#037ECC]/20", bg: "from-[#037ECC]/[0.04] to-[#079CFB]/[0.04]", shadow: "shadow-[0_2px_12px_rgba(3,126,204,0.06)]", iconBg: "bg-[#037ECC]/10 border-[#037ECC]/20", title: "text-[#037ECC]", desc: "text-[#037ECC]/60" },
  success: { border: "border-emerald-200/80", bg: "from-emerald-50/90 to-emerald-100/50", shadow: "shadow-[0_2px_12px_rgba(16,185,129,0.08)]", iconBg: "bg-emerald-100 border-emerald-200/60", title: "text-emerald-800", desc: "text-emerald-600/80" },
  warning: { border: "border-amber-200/80", bg: "from-amber-50/90 to-amber-100/50", shadow: "shadow-[0_2px_12px_rgba(245,158,11,0.08)]", iconBg: "bg-amber-100 border-amber-200/60", title: "text-amber-800", desc: "text-amber-600/80" },
  danger:  { border: "border-red-200/80", bg: "from-red-50/90 to-red-100/50", shadow: "shadow-[0_2px_12px_rgba(239,68,68,0.08)]", iconBg: "bg-red-100 border-red-200/60", title: "text-red-800", desc: "text-red-600/80" },
} as const

const BANNER_ICONS = { active: PenLine, lock: Lock } as const

function AssessmentStatusBanner({
  statusInfo,
  isChangingStatus,
  onStatusChange,
}: {
  statusInfo: AssessmentStatusInfo
  isChangingStatus: boolean
  onStatusChange: () => void
}) {
  const colors = BANNER_CONFIG[statusInfo.bannerVariant]
  const Icon = BANNER_ICONS[statusInfo.status]

  return (
    <div className={`flex items-center gap-4 px-5 py-3.5 rounded-2xl border transition-all duration-300 ease-out bg-linear-to-r ${colors.border} ${colors.bg} ${colors.shadow}`}>
      <div className={`flex items-center justify-center h-10 w-10 rounded-xl shrink-0 border ${colors.iconBg}`}>
        <Icon className={`h-4 w-4 ${colors.title}`} />
      </div>
      <div className="flex-1 min-w-0">
        <p className={`text-sm font-semibold ${colors.title}`}>{statusInfo.bannerMessage}</p>
        <p className={`text-xs mt-0.5 ${colors.desc}`}>{statusInfo.bannerDescription}</p>
      </div>
      {statusInfo.canLock && (
        <Button
          type="button"
          variant="secondary"
          className="shrink-0 h-9 px-4 text-xs font-semibold gap-2 rounded-xl border-red-300 text-red-700 hover:bg-red-100 hover:border-red-400"
          onClick={onStatusChange}
          disabled={isChangingStatus}
        >
          {isChangingStatus ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Lock className="h-3.5 w-3.5" />}
          Lock Assessment
        </Button>
      )}
    </div>
  )
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return <p className="mt-1.5 text-xs font-medium text-red-500">{message}</p>
}

/** Separador de sub-bloque dentro de una Section (p.ej. Housing dentro de Background) */
function SubHeading({ icon, title, className }: {
  icon: React.ReactNode
  title: string
  className?: string
}) {
  return (
    <div className={`mb-3 flex items-center gap-2 ${className ?? ""}`}>
      <span className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-slate-500">
        {icon}
      </span>
      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">{title}</h4>
    </div>
  )
}

function Section({ icon, title, subtitle, headerAction, required = false, contentHidden = false, children }: {
  icon: React.ReactNode
  title: string
  subtitle?: string
  /** Indica que la sección exige contenido, sin marcar cada control interno. */
  required?: boolean
  /** Control extra a la derecha del header (p.ej. el switch de PDF) */
  headerAction?: React.ReactNode
  /**
   * Con el switch de PDF apagado la sección se pliega a solo su header: los
   * datos capturados se conservan y se siguen enviando, solo se libera espacio.
   */
  contentHidden?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className={`flex items-center gap-2.5 px-5 py-3 ${contentHidden ? "" : "border-b border-slate-100"}`}>
        <div className={`flex h-8 w-8 items-center justify-center rounded-lg bg-[#037ECC]/10 text-[#037ECC] ${contentHidden ? "opacity-50" : ""}`}>{icon}</div>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <h3 className={`text-sm font-semibold ${contentHidden ? "text-slate-400" : "text-slate-900"}`}>
            {title}
            {required && (
              <>
                <span aria-hidden="true" className="ml-1 text-[#037ECC]">*</span>
                <span className="sr-only"> (required)</span>
              </>
            )}
          </h3>
          {subtitle && <span className="text-xs text-slate-400">{subtitle}</span>}
        </div>
        {headerAction && <div className="shrink-0">{headerAction}</div>}
      </div>
      {!contentHidden && <div className="px-5 py-4">{children}</div>}
    </div>
  )
}
