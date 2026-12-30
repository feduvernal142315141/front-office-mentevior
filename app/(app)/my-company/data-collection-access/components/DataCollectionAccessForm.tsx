"use client"

import { format } from "date-fns"
import { AlertTriangle, CalendarClock, CalendarRange, Info, UserRound } from "lucide-react"
import { FloatingSelect } from "@/components/custom/FloatingSelect"
import { FormBottomBar } from "@/components/custom/FormBottomBar"
import { PremiumDatePicker } from "@/components/custom/PremiumDatePicker"
import { PremiumDateRangePicker } from "@/components/custom/PremiumDateRangePicker"
import { ConfirmationModal } from "@/components/custom/ConfirmationModal"
import { QUICK_DURATION_OPTIONS, formatAccessDateTime } from "@/lib/modules/data-collection-access/access-window"
import { useCompanyTimeZone } from "@/lib/modules/data-collection-access/hooks/use-company-time-zone"
import { parseLocalDate } from "@/lib/date"
import { cn } from "@/lib/utils"
import { useDataCollectionAccessForm } from "../hooks/useDataCollectionAccessForm"
import { NotesPreviewList } from "./NotesPreviewList"

interface DataCollectionAccessFormProps {
  form: ReturnType<typeof useDataCollectionAccessForm>
  onSaved: () => void
  onCancel: () => void
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return <p className="mt-1.5 text-xs text-red-500">{message}</p>
}

function Section({ icon, title, subtitle, children }: {
  icon: React.ReactNode
  title: string
  subtitle?: string
  children: React.ReactNode
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#037ECC]/10 text-[#037ECC]">{icon}</div>
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          {subtitle && <span className="text-xs text-slate-400">{subtitle}</span>}
        </div>
      </div>
      <div className="px-5 py-4">{children}</div>
    </div>
  )
}

function formatDay(value: string): string {
  if (!value) return ""
  try {
    return format(parseLocalDate(value), "MM/dd/yyyy")
  } catch {
    return value
  }
}

/** Same segmented control the chart toolbar uses for its range presets */
function SegmentButton({ selected, onClick, children }: {
  selected: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "px-3 py-1.5 text-xs font-semibold rounded-lg transition-all duration-200",
        selected
          ? "bg-gradient-to-br from-[#037ECC] to-[#079CFB] text-white shadow-sm"
          : "text-slate-500 hover:text-slate-700 hover:bg-white/60",
      )}
    >
      {children}
    </button>
  )
}

export function DataCollectionAccessForm({ form, onSaved, onCancel }: DataCollectionAccessFormProps) {
  const {
    values,
    errors,
    today,
    providerOptions,
    isLoadingProviders,
    providersError,
    clientOptions,
    isLoadingClients,
    providerName,
    clientName,
    handleProviderChange,
    handleClientChange,
    handleRangeChange,
    handleExpirationModeChange,
    handleDurationChange,
    handleExpirationDateChange,
    preview,
    isLoadingPreview,
    previewError,
    hasNoNotes,
    openSummary,
    isConfirmOpen,
    setIsConfirmOpen,
    confirm,
    isSaving,
  } = form

  const companyTimeZone = useCompanyTimeZone()
  const rangeLabel =
    values.notesStartDate === values.notesEndDate
      ? formatDay(values.notesStartDate)
      : `${formatDay(values.notesStartDate)} – ${formatDay(values.notesEndDate)}`
  const notesCount = preview?.notesCount ?? 0

  const summary = [
    `Provider: ${providerName}`,
    `Client: ${clientName}`,
    `Notes: ${rangeLabel} (${notesCount} note${notesCount !== 1 ? "s" : ""})`,
    `Expires: ${formatAccessDateTime(preview?.expiresAt, companyTimeZone)}`,
    "",
    "Only data collection is unlocked. The rest of each note stays locked and its billing or payment status does not change.",
  ].join("\n")

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        openSummary()
      }}
      noValidate
    >
      <div className="space-y-5 pb-32">
        {/* ─── Provider and client ─── */}
        <Section icon={<UserRound className="h-4 w-4" />} title="Provider and Client">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div data-form-field="providerId">
              <FloatingSelect
                label={isLoadingProviders ? "Loading providers..." : providersError ? "Failed to load providers" : "Provider"}
                value={values.providerId}
                onChange={handleProviderChange}
                options={providerOptions}
                searchable
                disabled={isLoadingProviders}
                hasError={!!errors.providerId || !!providersError}
                required
              />
              <FieldError message={errors.providerId} />
            </div>
            <div data-form-field="clientId">
              <FloatingSelect
                label={!values.providerId ? "Select a provider first" : isLoadingClients ? "Loading clients..." : "Client"}
                value={values.clientId}
                onChange={handleClientChange}
                options={clientOptions}
                searchable
                disabled={!values.providerId || isLoadingClients}
                hasError={!!errors.clientId}
                required
              />
              <FieldError message={errors.clientId} />
              {values.providerId && !isLoadingClients && clientOptions.length === 0 && (
                <div className="mt-2 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <p className="text-sm text-amber-800">This provider has no assigned clients.</p>
                </div>
              )}
            </div>
          </div>
        </Section>

        {/* ─── Notes ─── */}
        <Section
          icon={<CalendarRange className="h-4 w-4" />}
          title="Notes"
          subtitle="By appointment date; both dates are included"
        >
          <div className="space-y-4">
            <div className="max-w-none sm:max-w-[320px]" data-form-field="dateRange">
              <PremiumDateRangePicker
                label="Notes date range"
                startValue={values.notesStartDate}
                endValue={values.notesEndDate}
                onChange={handleRangeChange}
                hasError={!!errors.dateRange}
                required
              />
              <FieldError message={errors.dateRange} />
            </div>
            <NotesPreviewList
              canPreview={Boolean(values.providerId && values.clientId && values.notesStartDate && values.notesEndDate)}
              isLoading={isLoadingPreview}
              error={previewError}
              notes={preview?.notes ?? []}
              hasNoNotes={hasNoNotes}
            />
          </div>
        </Section>

        {/* ─── Expiration ─── */}
        <Section icon={<CalendarClock className="h-4 w-4" />} title="Expiration">
          <div className="space-y-4" data-form-field="expiration">
            <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100/80 p-1">
              <SegmentButton
                selected={values.expirationMode === "duration"}
                onClick={() => handleExpirationModeChange("duration")}
              >
                Quick duration
              </SegmentButton>
              <SegmentButton
                selected={values.expirationMode === "date"}
                onClick={() => handleExpirationModeChange("date")}
              >
                Exact date
              </SegmentButton>
            </div>

            {values.expirationMode === "duration" ? (
              <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100/80 p-1 w-fit">
                {QUICK_DURATION_OPTIONS.map((option) => (
                  <SegmentButton
                    key={option.key}
                    selected={values.durationKey === option.key}
                    onClick={() => handleDurationChange(option.key)}
                  >
                    {option.label}
                  </SegmentButton>
                ))}
              </div>
            ) : (
              <div className="max-w-none sm:max-w-[320px]">
                <PremiumDatePicker
                  label="Expiration date"
                  value={values.expirationDate}
                  onChange={handleExpirationDateChange}
                  minDate={today}
                  hasError={!!errors.expiration}
                  description="The access ends at the end of this day"
                  required
                />
              </div>
            )}
            <FieldError message={errors.expiration} />

            {preview?.expiresAt && (
              <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#037ECC]" />
                <p className="text-sm text-slate-700">
                  The access expires on <span className="font-semibold">{formatAccessDateTime(preview.expiresAt, companyTimeZone)}</span>.
                  {values.expirationMode === "duration" && " The time counts from when you confirm."}
                </p>
              </div>
            )}
          </div>
        </Section>

        <FormBottomBar
          isSubmitting={isSaving}
          onCancel={onCancel}
          submitText="Review and Unlock"
          disabled={isLoadingPreview || hasNoNotes}
        />
      </div>

      <ConfirmationModal
        open={isConfirmOpen}
        onOpenChange={(open) => {
          if (!isSaving) setIsConfirmOpen(open)
        }}
        title="Unlock data collection?"
        description={summary}
        confirmText="Yes, unlock"
        variant="warning"
        isLoading={isSaving}
        onConfirm={async () => {
          const id = await confirm()
          if (id) onSaved()
        }}
      />
    </form>
  )
}
