"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { AlertTriangle, CheckCircle2, PenLine, PenTool } from "lucide-react"
import { SignatureEditorModal } from "@/app/(app)/my-profile/manager/credentials-signature/components/SignatureEditorModal"
import { Button } from "@/components/custom/Button"
import { CustomModal } from "@/components/custom/CustomModal"
import { FloatingSelect } from "@/components/custom/FloatingSelect"
import { getCaregiverSignatureConfig } from "@/lib/services/caregiver-signature-config.service"
import { useCaregiversByClient } from "@/lib/modules/caregivers/hooks/use-caregivers-by-client"
import { useSignature } from "@/lib/modules/signature/hooks/use-signature"
import { useAuth } from "@/lib/hooks/use-auth"
import { SignatureType } from "@/lib/types/caregiver-signature-config.types"
import { cn } from "@/lib/utils"

interface AssessmentSignaturesSectionProps {
  clientId: string
  providerId: string
  providerName: string
  providerSignatureImage: string | null
  clientCaregiverId: string
  caregiverSignatureImage: string | null
  caregiverSignatureChecked: boolean
  documentDate?: string | null
  disabled?: boolean
  showRequiredErrors?: boolean
  onProviderSignatureChange: (value: string | null) => void
  onClientCaregiverChange: (value: string) => void
  onCaregiverSignatureChange: (value: string | null) => void
  onCaregiverSignatureCheckedChange: (value: boolean) => void
}

export function AssessmentSignaturesSection({
  clientId,
  providerId,
  providerName,
  providerSignatureImage,
  clientCaregiverId,
  caregiverSignatureImage,
  caregiverSignatureChecked,
  documentDate,
  disabled,
  showRequiredErrors,
  onProviderSignatureChange,
  onClientCaregiverChange,
  onCaregiverSignatureChange,
  onCaregiverSignatureCheckedChange,
}: AssessmentSignaturesSectionProps) {
  const [providerEditorOpen, setProviderEditorOpen] = useState(false)
  const [caregiverEditorOpen, setCaregiverEditorOpen] = useState(false)
  const [chooseRegisteredSignature, setChooseRegisteredSignature] = useState(false)
  const [configuredSignatureType, setConfiguredSignatureType] = useState(SignatureType.SIGNATURE)
  const { user } = useAuth()
  const { caregivers, isLoading: caregiversLoading } = useCaregiversByClient(clientId || null)
  const { signature: registeredProviderSignature, isLoading: providerSignatureLoading } = useSignature(
    providerId || null,
    Boolean(providerId),
    { selfService: providerId === user?.id },
  )

  useEffect(() => {
    let active = true
    void getCaregiverSignatureConfig()
      .then((config) => {
        if (active && config?.active) setConfiguredSignatureType(config.signatureType)
      })
      .catch(() => {
        if (active) setConfiguredSignatureType(SignatureType.SIGNATURE)
      })
    return () => { active = false }
  }, [])

  const caregiverOptions = useMemo(
    () => caregivers
      .filter((caregiver) => caregiver.status || caregiver.id === clientCaregiverId)
      .map((caregiver) => {
        const name = caregiver.fullName || `${caregiver.firstName} ${caregiver.lastName}`.trim()
        return {
          value: caregiver.id,
          label: caregiver.relationship ? `${name} (${caregiver.relationship})` : name,
        }
      }),
    [caregivers, clientCaregiverId],
  )

  useEffect(() => {
    if (!clientCaregiverId && caregiverOptions.length === 1) {
      onClientCaregiverChange(caregiverOptions[0].value)
    }
  }, [caregiverOptions, clientCaregiverId, onClientCaregiverChange])

  const useCheckmarkSignature = caregiverSignatureImage
    ? false
    : caregiverSignatureChecked || configuredSignatureType === SignatureType.CHECKMARK
  const hasCaregiverSignature = Boolean(caregiverSignatureImage) || caregiverSignatureChecked
  const providerError = showRequiredErrors && !providerSignatureImage
  const caregiverError = showRequiredErrors && (!clientCaregiverId || !hasCaregiverSignature)
  const formattedDate = formatDate(documentDate)
  const canDrawProviderSignature = Boolean(providerId && providerId === user?.id)
  const canSelectProviderSignature = Boolean(registeredProviderSignature?.url)

  const editProviderSignature = () => {
    if (disabled || providerSignatureLoading) return
    if (canSelectProviderSignature) {
      setChooseRegisteredSignature(true)
      return
    }
    if (canDrawProviderSignature) setProviderEditorOpen(true)
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#037ECC]/10 text-[#037ECC]">
          <PenTool className="h-4 w-4" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Signatures</h3>
          <p className="text-xs text-slate-500">Provider and parent/guardian signatures appear at the end of the PDF.</p>
        </div>
      </div>

      <div className="space-y-4 px-5 py-4">
        <p className="text-sm italic text-slate-600">
          By signing below, the provider and parent/guardian certify that this Assessment or Re-assessment was reviewed and accepted.
        </p>

        <div className={cn(
          "overflow-hidden rounded-2xl border bg-white",
          providerError || caregiverError ? "border-red-300" : "border-[#037ECC]/20",
        )}>
          <div className="grid grid-cols-1 border-b border-[#037ECC]/10 sm:grid-cols-2">
            <SignatureIdentity label="Provider Name" name={providerName} />
            <SignatureValue
              label="Provider Signature"
              signature={providerSignatureImage}
              emptyText={canDrawProviderSignature ? "Click to sign" : "Provider signature unavailable"}
              disabled={disabled || providerSignatureLoading || (!canDrawProviderSignature && !canSelectProviderSignature)}
              onEdit={editProviderSignature}
            />
          </div>

          <div className="grid grid-cols-1 border-b border-[#037ECC]/10 sm:grid-cols-2">
            <div className="border-b border-[#037ECC]/10 px-4 py-5 sm:border-b-0 sm:border-r sm:px-6">
              <span className="mb-2 block text-[10px] font-semibold uppercase tracking-wider text-[#037ECC]/70">
                Parent / Guardian
              </span>
              {caregivers.length === 0 && !caregiversLoading ? (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <p className="text-sm text-amber-800">
                    This client has no caregivers configured.{" "}
                    {clientId && (
                      <Link href={`/clients/${clientId}/profile`} className="font-semibold underline">
                        Add one in the client profile.
                      </Link>
                    )}
                  </p>
                </div>
              ) : (
                <FloatingSelect
                  label="Parent / Guardian Name"
                  value={clientCaregiverId}
                  onChange={onClientCaregiverChange}
                  options={caregiverOptions}
                  searchable
                  disabled={disabled || caregiversLoading}
                  hasError={caregiverError && !clientCaregiverId}
                  required
                />
              )}
              {useCheckmarkSignature && (
                <label className="mt-3 flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={caregiverSignatureChecked}
                    onChange={(event) => {
                      onCaregiverSignatureChange(null)
                      onCaregiverSignatureCheckedChange(event.target.checked)
                    }}
                    disabled={disabled}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#037ECC] focus:ring-[#037ECC]/20"
                  />
                  <span className="text-sm text-slate-700">Parent/guardian confirms review and acceptance</span>
                </label>
              )}
            </div>

            {useCheckmarkSignature ? (
              <div className="px-4 py-5 sm:px-6">
                <span className="mb-2 block text-[10px] font-semibold uppercase tracking-wider text-[#037ECC]/70">
                  Confirmation
                </span>
                <div className="flex min-h-16 items-center">
                  {caregiverSignatureChecked ? (
                    <div className="flex items-center gap-2 text-emerald-700">
                      <CheckCircle2 className="h-5 w-5" />
                      <span className="text-sm font-medium">Electronically acknowledged</span>
                    </div>
                  ) : (
                    <span className="text-xs italic text-slate-300">Pending confirmation</span>
                  )}
                </div>
              </div>
            ) : (
              <SignatureValue
                label="Parent / Guardian Signature"
                signature={caregiverSignatureImage}
                emptyText="Click to sign"
                disabled={disabled}
                onEdit={() => setCaregiverEditorOpen(true)}
              />
            )}
          </div>

          <div className="px-6 py-4">
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#037ECC]/70">Date</span>
            <p className="text-sm font-semibold text-slate-800">{formattedDate}</p>
          </div>
        </div>

        {providerError && <p className="text-xs font-medium text-red-500">Provider signature is required before locking.</p>}
        {caregiverError && <p className="text-xs font-medium text-red-500">Parent/guardian name and signature are required before locking.</p>}
      </div>

      <SignatureEditorModal
        open={providerEditorOpen}
        onOpenChange={setProviderEditorOpen}
        onSave={(base64) => {
          onProviderSignatureChange(`data:image/png;base64,${base64}`)
          setProviderEditorOpen(false)
        }}
      />
      <SignatureEditorModal
        open={caregiverEditorOpen}
        onOpenChange={setCaregiverEditorOpen}
        onSave={(base64) => {
          onCaregiverSignatureCheckedChange(false)
          onCaregiverSignatureChange(`data:image/png;base64,${base64}`)
          setCaregiverEditorOpen(false)
        }}
      />

      <CustomModal
        open={chooseRegisteredSignature}
        onOpenChange={setChooseRegisteredSignature}
        title="Provider signature"
        description="Choose the registered signature or draw a new signature for this document."
        maxWidthClassName="sm:max-w-[520px]"
      >
        <div className="space-y-4 p-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={registeredProviderSignature?.url}
              alt="Registered provider signature"
              className="max-h-24 max-w-full object-contain brightness-50 contrast-150"
            />
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            {canDrawProviderSignature && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setChooseRegisteredSignature(false)
                  setProviderEditorOpen(true)
                }}
              >
                Use a new signature
              </Button>
            )}
            <Button
              type="button"
              onClick={() => {
                onProviderSignatureChange(registeredProviderSignature?.url ?? null)
                setChooseRegisteredSignature(false)
              }}
            >
              Use registered signature
            </Button>
          </div>
        </div>
      </CustomModal>
    </section>
  )
}

function SignatureIdentity({ label, name }: { label: string; name: string }) {
  return (
    <div className="border-b border-[#037ECC]/10 px-4 py-5 sm:border-b-0 sm:border-r sm:px-6">
      <span className="mb-2 block text-[10px] font-semibold uppercase tracking-wider text-[#037ECC]/70">{label}</span>
      <p className="text-sm font-semibold text-slate-800">{name || "—"}</p>
    </div>
  )
}

function SignatureValue({
  label,
  signature,
  emptyText,
  disabled,
  onEdit,
}: {
  label: string
  signature: string | null
  emptyText: string
  disabled?: boolean
  onEdit: () => void
}) {
  return (
    <div className="px-4 py-5 sm:px-6">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#037ECC]/70">{label}</span>
        {!disabled && (
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-[#037ECC]/40 hover:text-[#037ECC]"
            aria-label={`Edit ${label.toLowerCase()}`}
          >
            <PenLine className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <div className="relative flex min-h-16 items-end pb-3">
        {signature ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={signature} alt={label} className="max-h-13 max-w-full object-contain brightness-50 contrast-150" />
        ) : (
          <button
            type="button"
            onClick={onEdit}
            disabled={disabled}
            className="text-xs italic text-slate-300 transition-colors hover:text-[#037ECC] disabled:hover:text-slate-300"
          >
            {emptyText}
          </button>
        )}
        <div className="absolute bottom-0 left-0 right-0 border-b border-[#037ECC]/20" />
      </div>
    </div>
  )
}

function formatDate(value?: string | null): string {
  if (!value) return new Intl.DateTimeFormat("en-US").format(new Date())
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en-US").format(date)
}
