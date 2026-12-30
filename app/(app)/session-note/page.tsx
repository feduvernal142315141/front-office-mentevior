"use client"

import { useState, useCallback } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import { ArrowLeft, NotebookPen, FileDown, Loader2, Lock, LockOpen, BookOpen, PenLine, Clock } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/custom/Button"
import { DocumentViewer } from "@/components/custom/DocumentViewer"
import { getAppointmentNotePdfPreviewUrl, lockAppointmentNote } from "@/lib/modules/appointment-notes/services/appointment-note.service"
import { toggleAppointmentEditLocks } from "@/lib/modules/schedules/services/appointments.service"
import { useAuth } from "@/lib/hooks/use-auth"
import { useUserById } from "@/lib/modules/users/hooks/use-user-by-id"
import { usePermission } from "@/lib/hooks/use-permission"
import { PermissionModule } from "@/lib/utils/permissions-new"
import { useAlert } from "@/lib/contexts/alert-context"
import type { AppointmentNote } from "@/lib/types/appointment-note.types"
import { useCompanyTimeZone } from "@/lib/modules/data-collection-access/hooks/use-company-time-zone"
import { deriveNoteStatusInfo } from "./hooks/useNoteStatus"
import { SessionNoteForm } from "./components/SessionNoteForm"
import { SessionNote97155Form } from "./components/SessionNote97155Form"
import { SessionNote97156Form } from "./components/SessionNote97156Form"
import { SessionNotesTable } from "./components/SessionNotesTable"
import { useSessionNoteForm } from "./hooks/useSessionNoteForm"
import { useSessionNote97155Form } from "./hooks/useSessionNote97155Form"
import { useSessionNote97156Form } from "./hooks/useSessionNote97156Form"

export default function SessionNotePage() {
  const searchParams = useSearchParams()

  const appointmentId = searchParams.get("appointmentId")
  const clientId = searchParams.get("clientId")
  const billingCode = searchParams.get("billingCode")

  // ─── List view (no appointmentId) ───
  if (!appointmentId) {
    return (
      <div className="px-4 sm:px-6 py-6">
        <div className="max-w-350 mx-auto">
          <div className="flex flex-wrap items-center gap-4 mb-8">
            <div className="p-3 rounded-xl bg-linear-to-br from-[#037ECC]/10 to-[#079CFB]/10 border border-[#037ECC]/20">
              <NotebookPen className="h-8 w-8 text-[#037ECC]" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold bg-linear-to-r from-[#037ECC] to-[#079CFB] bg-clip-text text-transparent">
                Session Notes
              </h1>
              <p className="text-slate-600 mt-1">View and manage all session notes</p>
            </div>
          </div>
          <SessionNotesTable />
        </div>
      </div>
    )
  }

  // ─── Form view (with appointmentId) ───
  return <SessionNoteFormView key={appointmentId} appointmentId={appointmentId} clientId={clientId} billingCode={billingCode} />
}

// Route to the correct form based on billing code
function SessionNoteFormView({ appointmentId, clientId, billingCode }: { appointmentId: string; clientId: string | null; billingCode: string | null }) {
  const is97155 = billingCode?.includes("97155")
  const is97156 = billingCode?.includes("97156")

  if (is97156) {
    return <SessionNote97156FormView appointmentId={appointmentId} clientId={clientId} billingCode={billingCode} />
  }
  if (is97155) {
    return <SessionNote97155FormView appointmentId={appointmentId} clientId={clientId} billingCode={billingCode} />
  }
  return <SessionNote97153FormView appointmentId={appointmentId} clientId={clientId} billingCode={billingCode} />
}

// ─── 97153 Form View (existing behavior) ───
function SessionNote97153FormView({ appointmentId, clientId, billingCode }: { appointmentId: string; clientId: string | null; billingCode: string | null }) {
  const router = useRouter()
  const { user } = useAuth()
  const { user: fullUser } = useUserById(user?.id || null)
  const { block: canBlock } = usePermission()
  const isAdmin = /admin|superadmin/i.test(fullUser?.role?.name ?? "")
  const hasBlockPermission = canBlock(PermissionModule.SESSION_CONFIG)
  const canAdminAction = isAdmin && hasBlockPermission

  const {
    formData,
    updateField,
    updateItemValue,
    updateItemEnvironmentalChange,
    handleSubmit,
    errors,
    isLoadingNote,
    noteError,
    isSaving,
    isLoadingCatalogs,
    teachingMethodOptions,
    modalityOptions,
    participantCatalog,
    antecedentItems,
    consequenceItems,
    categories,
    recipient,
    provider,
    serviceDetails,
    billingCodes: noteBillingCodes,
    noteModality,
    itemErrors,
    providerSignatureUrl,
    setProviderSignatureImage,
    useCheckmarkSignature,
    caregiverSignatureChecked,
    setCaregiverChecked,
    caregiverSignatureImage,
    setCaregiverSignatureImage,
    signatureCaregiverOptions,
    clientCaregiverId,
    setClientCaregiverId,
    resolvedClientId,
    caregiversLoading,
    note,
    noteStatus,
    noteId,
    refetchNote,
    accessNow,
    isDataCollectionAccessExpired,
    unsavedItemIds,
  } = useSessionNoteForm({ appointmentId, clientId })

  const companyTimeZone = useCompanyTimeZone()
  const statusInfo = deriveNoteStatusInfo(noteStatus, canAdminAction, note?.dataCollectionAccessUntil, accessNow, isDataCollectionAccessExpired, companyTimeZone)
  const { isChangingStatus, onStatusChange } = useNoteStatusHandler(appointmentId, note, refetchNote)

  const handleSaveAndRedirect = useCallback(async () => {
    const result = await handleSubmit()
    if (result) {
      toast.success(statusInfo.isDataCollectionUnlocked ? "Data collection saved" : "Session note saved")
      router.push("/session-note")
    }
  }, [handleSubmit, router, statusInfo.isDataCollectionUnlocked])

  return (
    <FormViewShell
      billingCode={billingCode}
      isLoadingNote={isLoadingNote}
      noteError={noteError}
      statusInfo={statusInfo}
      isChangingStatus={isChangingStatus}
      onStatusChange={onStatusChange}
      appointmentId={appointmentId}
    >
      <form onSubmit={(e) => { e.preventDefault(); handleSaveAndRedirect() }} noValidate>
        <SessionNoteForm
          formData={formData}
          updateField={updateField}
          updateItemValue={updateItemValue}
          updateItemEnvironmentalChange={updateItemEnvironmentalChange}
          isSaving={isSaving}
          isLoadingCatalogs={isLoadingCatalogs}
          teachingMethodOptions={teachingMethodOptions}
          modalityOptions={modalityOptions}
          participantCatalog={participantCatalog}
          antecedentItems={antecedentItems}
          consequenceItems={consequenceItems}
          categories={categories}
          recipient={recipient}
          provider={provider}
          serviceDetails={serviceDetails}
          billingCodes={noteBillingCodes}
          modality={noteModality}
          errors={errors}
          itemErrors={itemErrors}
          providerSignatureUrl={providerSignatureUrl}
          onProviderSignatureChange={setProviderSignatureImage}
          useCheckmarkSignature={useCheckmarkSignature}
          caregiverSignatureChecked={caregiverSignatureChecked}
          onCaregiverCheckedChange={setCaregiverChecked}
          onCaregiverSignatureChange={setCaregiverSignatureImage}
          caregiverSignatureImage={caregiverSignatureImage}
          caregiverSignatureOptions={signatureCaregiverOptions}
          clientCaregiverId={clientCaregiverId}
          onClientCaregiverChange={setClientCaregiverId}
          caregiversClientId={resolvedClientId}
          caregiversLoading={caregiversLoading}
          noteStatus={noteStatus}
          dataCollectionAccessUntil={note?.dataCollectionAccessUntil ?? null}
          accessNow={accessNow}
          dataCollectionAccessExpired={isDataCollectionAccessExpired}
          unsavedItemIds={unsavedItemIds}
          appointmentId={appointmentId}
        />
      </form>
    </FormViewShell>
  )
}

// ─── 97155 Form View ───
function SessionNote97155FormView({ appointmentId, clientId, billingCode }: { appointmentId: string; clientId: string | null; billingCode: string | null }) {
  const router = useRouter()
  const { user } = useAuth()
  const { user: fullUser } = useUserById(user?.id || null)
  const { block: canBlock } = usePermission()
  const isAdmin = /admin|superadmin/i.test(fullUser?.role?.name ?? "")
  const hasBlockPermission = canBlock(PermissionModule.SESSION_CONFIG)
  const canAdminAction = isAdmin && hasBlockPermission

  const {
    formData,
    updateField,
    handleSubmit,
    errors,
    isLoadingNote,
    noteError,
    isSaving,
    isLoadingCatalogs,
    modalityOptions,
    participantCatalog,
    protocolObservationItems,
    protocolAdjustmentItems,
    qhpImplementationItems,
    activeDirectionItems,
    recipient,
    provider,
    serviceDetails,
    billingCodes: noteBillingCodes,
    providerSignatureUrl,
    setProviderSignatureImage,
    useCheckmarkSignature,
    caregiverSignatureChecked,
    setCaregiverChecked,
    caregiverSignatureImage,
    setCaregiverSignatureImage,
    signatureCaregiverOptions,
    clientCaregiverId,
    setClientCaregiverId,
    resolvedClientId,
    caregiversLoading,
    note,
    noteStatus,
    refetchNote,
  } = useSessionNote97155Form({ appointmentId, clientId })

  const statusInfo = deriveNoteStatusInfo(noteStatus, canAdminAction)
  const { isChangingStatus, onStatusChange } = useNoteStatusHandler(appointmentId, note, refetchNote)

  const handleSaveAndRedirect = useCallback(async () => {
    const result = await handleSubmit()
    if (result) {
      toast.success("Session note saved")
      router.push("/session-note")
    }
  }, [handleSubmit, router])

  return (
    <FormViewShell
      billingCode={billingCode}
      isLoadingNote={isLoadingNote}
      noteError={noteError}
      statusInfo={statusInfo}
      isChangingStatus={isChangingStatus}
      onStatusChange={onStatusChange}
      appointmentId={appointmentId}
    >
      <form onSubmit={(e) => { e.preventDefault(); handleSaveAndRedirect() }} noValidate>
        <SessionNote97155Form
          formData={formData}
          updateField={updateField}
          isSaving={isSaving}
          isLoadingCatalogs={isLoadingCatalogs}
          modalityOptions={modalityOptions}
          participantCatalog={participantCatalog}
          protocolObservationItems={protocolObservationItems}
          protocolAdjustmentItems={protocolAdjustmentItems}
          qhpImplementationItems={qhpImplementationItems}
          activeDirectionItems={activeDirectionItems}
          recipient={recipient}
          provider={provider}
          serviceDetails={serviceDetails}
          billingCodes={noteBillingCodes}
          errors={errors}
          providerSignatureUrl={providerSignatureUrl}
          onProviderSignatureChange={setProviderSignatureImage}
          useCheckmarkSignature={useCheckmarkSignature}
          caregiverSignatureChecked={caregiverSignatureChecked}
          onCaregiverCheckedChange={setCaregiverChecked}
          onCaregiverSignatureChange={setCaregiverSignatureImage}
          caregiverSignatureImage={caregiverSignatureImage}
          caregiverSignatureOptions={signatureCaregiverOptions}
          clientCaregiverId={clientCaregiverId}
          onClientCaregiverChange={setClientCaregiverId}
          caregiversClientId={resolvedClientId}
          caregiversLoading={caregiversLoading}
          noteStatus={noteStatus}
        />
      </form>
    </FormViewShell>
  )
}

// ─── 97156 Form View ───
function SessionNote97156FormView({ appointmentId, clientId, billingCode }: { appointmentId: string; clientId: string | null; billingCode: string | null }) {
  const router = useRouter()
  const { user } = useAuth()
  const { user: fullUser } = useUserById(user?.id || null)
  const { block: canBlock } = usePermission()
  const isAdmin = /admin|superadmin/i.test(fullUser?.role?.name ?? "")
  const hasBlockPermission = canBlock(PermissionModule.SESSION_CONFIG)
  const canAdminAction = isAdmin && hasBlockPermission

  const {
    formData,
    updateField,
    updateItemValue,
    updateItemEnvironmentalChange,
    handleSubmit,
    errors,
    itemErrors,
    isLoadingNote,
    noteError,
    isSaving,
    isLoadingCatalogs,
    teachingMethodOptions,
    modalityOptions,
    participantCatalog,
    interventionCatalog,
    caregiverOptions,
    categories,
    recipient,
    provider,
    serviceDetails,
    billingCodes: noteBillingCodes,
    providerSignatureUrl,
    setProviderSignatureImage,
    useCheckmarkSignature,
    caregiverSignatureChecked,
    setCaregiverChecked,
    caregiverSignatureImage,
    setCaregiverSignatureImage,
    signatureCaregiverOptions,
    clientCaregiverId,
    setClientCaregiverId,
    resolvedClientId,
    caregiversLoading,
    note,
    noteStatus,
    refetchNote,
    accessNow,
    isDataCollectionAccessExpired,
    unsavedItemIds,
  } = useSessionNote97156Form({ appointmentId, clientId })

  const companyTimeZone = useCompanyTimeZone()
  const statusInfo = deriveNoteStatusInfo(noteStatus, canAdminAction, note?.dataCollectionAccessUntil, accessNow, isDataCollectionAccessExpired, companyTimeZone)
  const { isChangingStatus, onStatusChange } = useNoteStatusHandler(appointmentId, note, refetchNote)

  const handleSaveAndRedirect = useCallback(async () => {
    const result = await handleSubmit()
    if (result) {
      toast.success(statusInfo.isDataCollectionUnlocked ? "Data collection saved" : "Session note saved")
      router.push("/session-note")
    }
  }, [handleSubmit, router, statusInfo.isDataCollectionUnlocked])

  return (
    <FormViewShell
      billingCode={billingCode}
      isLoadingNote={isLoadingNote}
      noteError={noteError}
      statusInfo={statusInfo}
      isChangingStatus={isChangingStatus}
      onStatusChange={onStatusChange}
      appointmentId={appointmentId}
    >
      <form onSubmit={(e) => { e.preventDefault(); handleSaveAndRedirect() }} noValidate>
        <SessionNote97156Form
          formData={formData}
          updateField={updateField}
          updateItemValue={updateItemValue}
          updateItemEnvironmentalChange={updateItemEnvironmentalChange}
          isSaving={isSaving}
          isLoadingCatalogs={isLoadingCatalogs}
          teachingMethodOptions={teachingMethodOptions}
          modalityOptions={modalityOptions}
          participantCatalog={participantCatalog}
          interventionCatalog={interventionCatalog}
          caregiverOptions={caregiverOptions}
          categories={categories}
          recipient={recipient}
          provider={provider}
          serviceDetails={serviceDetails}
          billingCodes={noteBillingCodes}
          errors={errors}
          itemErrors={itemErrors}
          providerSignatureUrl={providerSignatureUrl}
          onProviderSignatureChange={setProviderSignatureImage}
          useCheckmarkSignature={useCheckmarkSignature}
          caregiverSignatureChecked={caregiverSignatureChecked}
          onCaregiverCheckedChange={setCaregiverChecked}
          onCaregiverSignatureChange={setCaregiverSignatureImage}
          caregiverSignatureImage={caregiverSignatureImage}
          caregiverSignatureOptions={signatureCaregiverOptions}
          clientCaregiverId={clientCaregiverId}
          onClientCaregiverChange={setClientCaregiverId}
          caregiversClientId={resolvedClientId}
          caregiversLoading={caregiversLoading}
          noteStatus={noteStatus}
          dataCollectionAccessUntil={note?.dataCollectionAccessUntil ?? null}
          accessNow={accessNow}
          dataCollectionAccessExpired={isDataCollectionAccessExpired}
          unsavedItemIds={unsavedItemIds}
          appointmentId={appointmentId}
        />
      </form>
    </FormViewShell>
  )
}

// ─── Shared status change handler ───
function useNoteStatusHandler(
  appointmentId: string,
  note: Pick<AppointmentNote, "caregiverSignatureImage" | "caregiverSignatureChecked"> | null,
  refetchNote: () => Promise<void>,
) {
  const alert = useAlert()
  const [isChangingStatus, setIsChangingStatus] = useState(false)

  const onStatusChange = useCallback(async (newStatus: "lock" | "active") => {
    if (!appointmentId || isChangingStatus) return
    if (newStatus === "lock") {
      if (!note?.caregiverSignatureImage?.trim() && note?.caregiverSignatureChecked !== true) {
        alert.error(
          "Caregiver signature required",
          "Add and save the caregiver signature before locking this note for billing.",
        )
        return
      }
      alert.confirm({
        title: "Lock Note for Billing",
        description: "This action is permanent. The note will be sent to billing and cannot be unlocked.",
        confirmText: "Lock",
        cancelText: "Cancel",
        onConfirm: async () => {
          setIsChangingStatus(true)
          try {
            const result = await lockAppointmentNote(appointmentId)
            if (result) { await refetchNote(); toast.success("Note locked and sent to billing") }
            else toast.error("Failed to lock note")
          } catch { toast.error("Failed to lock note") }
          finally { setIsChangingStatus(false) }
        },
      })
      return
    }
    setIsChangingStatus(true)
    try {
      const result = await toggleAppointmentEditLocks(appointmentId)
      if (result) { await refetchNote(); toast.success("Note re-activated for editing") }
      else toast.error("Failed to re-activate note")
    } catch { toast.error("Failed to re-activate note") }
    finally { setIsChangingStatus(false) }
  }, [appointmentId, note, isChangingStatus, refetchNote, alert])

  return { isChangingStatus, onStatusChange }
}

// ─── Shared layout shell for both form views ───
function FormViewShell({ billingCode, isLoadingNote, noteError, statusInfo, isChangingStatus, onStatusChange, appointmentId, children }: {
  billingCode: string | null
  isLoadingNote: boolean
  noteError: Error | null
  statusInfo: import("./hooks/useNoteStatus").NoteStatusInfo
  isChangingStatus: boolean
  onStatusChange: (status: "lock" | "active") => void
  appointmentId: string
  children: React.ReactNode
}) {
  const router = useRouter()
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)

  return (
    <div className="px-4 sm:px-6 py-6">
      <div className="max-w-350 mx-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center gap-4 mb-8">
          <Button
            variant="secondary"
            className="h-10 w-10 p-0"
            onClick={() => router.push("/session-note")}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="p-3 rounded-xl bg-linear-to-br from-[#037ECC]/10 to-[#079CFB]/10 border border-[#037ECC]/20">
            <NotebookPen className="h-8 w-8 text-[#037ECC]" />
          </div>
          <div className="flex items-center gap-3">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold bg-linear-to-r from-[#037ECC] to-[#079CFB] bg-clip-text text-transparent">
                Session Note
              </h1>
              <p className="text-slate-600 mt-1">Document the session details and interventions</p>
            </div>
            {billingCode && (
              <span className="inline-flex items-center rounded-full bg-[#037ECC]/10 px-3 py-1 text-xs font-semibold text-[#037ECC] border border-[#037ECC]/20">
                {billingCode}
              </span>
            )}
          </div>
          <div className="ml-auto">
            <Button
              type="button"
              variant="secondary"
              className="gap-2"
              onClick={() => setPdfUrl(getAppointmentNotePdfPreviewUrl(appointmentId))}
              disabled={isLoadingNote}
            >
              <FileDown className="h-4 w-4" />
              Preview PDF
            </Button>
          </div>
        </div>

        {/* Note Status Banner */}
        {!isLoadingNote && !noteError && (
          <NoteStatusBanner
            statusInfo={statusInfo}
            isChangingStatus={isChangingStatus}
            onStatusChange={onStatusChange}
          />
        )}

        {/* Loading state */}
        {isLoadingNote && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-12 text-center">
            <div className="animate-pulse space-y-4">
              <div className="h-4 bg-slate-200 rounded w-1/3 mx-auto" />
              <div className="h-4 bg-slate-200 rounded w-1/2 mx-auto" />
            </div>
          </div>
        )}

        {/* Error state */}
        {noteError && !isLoadingNote && (
          <div className="bg-white rounded-2xl border border-red-200 shadow-sm p-12 text-center">
            <p className="text-red-600">{noteError.message}</p>
          </div>
        )}

        {/* Form content */}
        {!isLoadingNote && !noteError && children}
      </div>

      {/* PDF Viewer */}
      {pdfUrl && (
        <DocumentViewer
          open
          onClose={() => setPdfUrl(null)}
          documentUrl={pdfUrl}
          fileName="Session Note.pdf"
        />
      )}
    </div>
  )
}

// ============================================
// Note Status Banner
// ============================================

const BANNER_CONFIG = {
  info:    { border: "border-[#037ECC]/20", bg: "from-[#037ECC]/[0.04] to-[#079CFB]/[0.04]", shadow: "shadow-[0_2px_12px_rgba(3,126,204,0.06)]", iconBg: "bg-[#037ECC]/10 border-[#037ECC]/20", title: "text-[#037ECC]", desc: "text-[#037ECC]/60" },
  success: { border: "border-emerald-200/80", bg: "from-emerald-50/90 to-emerald-100/50", shadow: "shadow-[0_2px_12px_rgba(16,185,129,0.08)]", iconBg: "bg-emerald-100 border-emerald-200/60", title: "text-emerald-800", desc: "text-emerald-600/80" },
  warning: { border: "border-amber-200/80", bg: "from-amber-50/90 to-amber-100/50", shadow: "shadow-[0_2px_12px_rgba(245,158,11,0.08)]", iconBg: "bg-amber-100 border-amber-200/60", title: "text-amber-800", desc: "text-amber-600/80" },
  danger:  { border: "border-red-200/80", bg: "from-red-50/90 to-red-100/50", shadow: "shadow-[0_2px_12px_rgba(239,68,68,0.08)]", iconBg: "bg-red-100 border-red-200/60", title: "text-red-800", desc: "text-red-600/80" },
} as const

const BANNER_ICONS = { read: BookOpen, active: PenLine, close: Clock, lock: Lock } as const

function NoteStatusBanner({ statusInfo, isChangingStatus, onStatusChange }: {
  statusInfo: import("./hooks/useNoteStatus").NoteStatusInfo
  isChangingStatus: boolean
  onStatusChange: (status: "lock" | "active") => void
}) {
  const colors = BANNER_CONFIG[statusInfo.bannerVariant]
  const Icon = BANNER_ICONS[statusInfo.status]

  return (
    <div className={`flex items-center gap-4 px-5 py-3.5 rounded-2xl border mb-6 transition-all duration-300 ease-out bg-linear-to-r ${colors.border} ${colors.bg} ${colors.shadow}`}>
      <div className={`flex items-center justify-center h-10 w-10 rounded-xl shrink-0 border ${colors.iconBg}`}>
        <Icon className={`h-4 w-4 ${colors.title}`} />
      </div>
      <div className="flex-1 min-w-0">
        <p className={`text-sm font-semibold ${colors.title}`}>{statusInfo.bannerMessage}</p>
        <p className={`text-xs mt-0.5 ${colors.desc}`}>{statusInfo.bannerDescription}</p>
      </div>
      {statusInfo.canActivate && (
        <Button
          type="button"
          variant="secondary"
          className="shrink-0 h-9 px-4 text-xs font-semibold gap-2 rounded-xl border-amber-300 text-amber-700 hover:bg-amber-100 hover:border-amber-400"
          onClick={() => onStatusChange("active")}
          disabled={isChangingStatus}
        >
          {isChangingStatus ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LockOpen className="h-3.5 w-3.5" />}
          Re-Activate
        </Button>
      )}
      {statusInfo.canLock && (
        <Button
          type="button"
          variant="secondary"
          className="shrink-0 h-9 px-4 text-xs font-semibold gap-2 rounded-xl border-red-300 text-red-700 hover:bg-red-100 hover:border-red-400"
          onClick={() => onStatusChange("lock")}
          disabled={isChangingStatus}
        >
          {isChangingStatus ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Lock className="h-3.5 w-3.5" />}
          Lock for Billing
        </Button>
      )}
    </div>
  )
}
