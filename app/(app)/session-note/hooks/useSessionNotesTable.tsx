"use client"

import { useCallback, useMemo, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { format } from "date-fns"
import { Edit2, FileDown, Calendar, Clock } from "lucide-react"
import type { CustomTableColumn } from "@/components/custom/CustomTable"
import type { AppointmentNoteSummary } from "@/lib/types/appointment-note.types"
import { useAppointmentNotes } from "@/lib/modules/appointment-notes/hooks/use-appointment-notes"
import { useAppointmentNoteProviders } from "@/lib/modules/appointment-notes/hooks/use-appointment-note-providers"
import { useClientsByLoggedUser } from "@/lib/modules/clients/hooks/use-clients-by-logged-user"
import { buildFilters, type FilterRule } from "@/lib/utils/query-filters"
import { FilterOperator } from "@/lib/models/filterOperator"
import { parseLocalDate } from "@/lib/date"
import { cn } from "@/lib/utils"
import { useModulePermissions } from "@/lib/hooks/use-module-permissions"
import { useDebouncedState } from "@/lib/hooks/use-debounced-state"
import { PermissionModule } from "@/lib/utils/permissions-new"
import { AuditActionButton } from "@/components/custom/AuditActionButton"
import { useAuditModalState } from "@/lib/modules/audit/hooks/use-audit-modal-state"

function formatTime(time?: string): string {
  if (!time) return ""
  const [h, m] = time.split(":").map(Number)
  const suffix = h >= 12 ? "PM" : "AM"
  const hour12 = h % 12 || 12
  return `${hour12}:${String(m).padStart(2, "0")} ${suffix}`
}

/** Opciones del filtro de firma; `pending` llega desde el dashboard con `?signature=pending` */
export type SignatureFilter = "all" | "pending"

export const SIGNATURE_FILTER_OPTIONS: { value: SignatureFilter; label: string }[] = [
  { value: "all", label: "All notes" },
  { value: "pending", label: "Pending signature" },
]

export function useSessionNotesTable() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { canEdit } = useModulePermissions(PermissionModule.SESSION_NOTE)
  const auditModal = useAuditModalState<AppointmentNoteSummary>()
  const openAuditModal = auditModal.openFor
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  // Filters
  const [filterDateFrom, setFilterDateFrom] = useState("")
  const [filterDateTo, setFilterDateTo] = useState("")
  const [filterClient, setFilterClient] = useState("all")
  const [filterProvider, setFilterProvider] = useState("all")
  const [billingCodeInput, setBillingCodeInput] = useState("")
  const [filterBillingCode, setFilterBillingCode] = useDebouncedState("", 500)
  // SCRUM-311 punto 2: la tarjeta "Notes Pending Signature" abre la lista ya filtrada
  const [filterSignature, setFilterSignature] = useState<SignatureFilter>(() =>
    searchParams.get("signature") === "pending" ? "pending" : "all",
  )
  // Alcance con el que se abrió desde el dashboard: el total coincide con su KPI
  const scopeParam = searchParams.get("scope")
  const signatureScope = scopeParam === "me" || scopeParam === "company" ? scopeParam : undefined

  // Options for selects
  const { clients } = useClientsByLoggedUser({ page: 0, pageSize: 200 })
  const { providers: authorizedProviders, isLoading: providersLoading } = useAppointmentNoteProviders()

  const clientOptions = useMemo(() => {
    const opts = clients.filter((c) => c.fullName).map((c) => ({ value: c.id, label: c.fullName }))
    return [{ value: "all", label: "All Clients" }, ...opts]
  }, [clients])

  const providerOptions = useMemo(() => {
    const opts = authorizedProviders.map((provider) => ({ value: provider.id, label: provider.fullName }))
    return [{ value: "all", label: "All Providers" }, ...opts]
  }, [authorizedProviders])

  const showProviderFilter = !providersLoading && authorizedProviders.length > 0

  // PDF Preview
  const [previewAppointmentId, setPreviewAppointmentId] = useState<string | null>(null)

  const filters = useMemo(() => {
    const rules: FilterRule[] = []

    if (filterDateFrom) {
      rules.push({
        field: "appointment.date",
        operator: FilterOperator.greaterEqual,
        value: filterDateFrom,
        type: "date",
        logic: "AND",
      })
    }

    if (filterDateTo) {
      rules.push({
        field: "appointment.date",
        operator: FilterOperator.lessEqual,
        value: filterDateTo,
        type: "date",
        logic: "AND",
      })
    }

    if (filterClient !== "all") {
      rules.push({
        field: "appointment.clientId",
        operator: FilterOperator.relatedEqual,
        value: filterClient,
        type: "uuid",
        logic: "AND",
      })
    }

    if (filterProvider !== "all") {
      rules.push({
        field: "appointment.providerId",
        operator: FilterOperator.relatedEqual,
        value: filterProvider,
        type: "uuid",
        logic: "AND",
      })
    }

    if (filterBillingCode.trim()) {
      rules.push({
        field: "appointment.billingCode.code",
        operator: FilterOperator.relatedContains,
        value: filterBillingCode.trim(),
        logic: "AND",
      })
    }

    const built = buildFilters(rules)
    return built.length > 0 ? built : undefined
  }, [filterDateFrom, filterDateTo, filterClient, filterProvider, filterBillingCode])

  const { notes, pagination, isLoading, error } = useAppointmentNotes({
    filters,
    page: page - 1,
    pageSize,
    pendingSignature: filterSignature === "pending",
    scope: signatureScope,
  })

  const hasActiveFilters = !!(
    filterDateFrom ||
    filterDateTo ||
    filterClient !== "all" ||
    filterProvider !== "all" ||
    billingCodeInput.trim() ||
    filterSignature !== "all"
  )

  /** La URL refleja el filtro de firma: recargar o compartir el enlace muestra lo mismo */
  const syncSignatureParam = useCallback(
    (value: SignatureFilter) => {
      const params = new URLSearchParams(searchParams.toString())
      if (value === "pending") params.set("signature", "pending")
      else {
        params.delete("signature")
        // El alcance solo aplica al listado pendiente
        params.delete("scope")
      }
      const query = params.toString()
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
    },
    [pathname, router, searchParams],
  )

  const handleDateChange = (from: string, to: string) => {
    setFilterDateFrom(from)
    setFilterDateTo(to)
    setPage(1)
  }
  const handleClientChange = (v: string) => { setFilterClient(v); setPage(1) }
  const handleProviderChange = (v: string) => { setFilterProvider(v); setPage(1) }
  const handleSignatureChange = (v: string) => {
    const value: SignatureFilter = v === "pending" ? "pending" : "all"
    setFilterSignature(value)
    syncSignatureParam(value)
    setPage(1)
  }
  const handleBillingCodeChange = (v: string) => {
    setBillingCodeInput(v)
    setFilterBillingCode(v)
    setPage(1)
  }


  const handlePageSizeChange = (newSize: number) => {
    setPageSize(newSize)
    setPage(1)
  }

  const clearFilters = useCallback(() => {
    setFilterDateFrom("")
    setFilterDateTo("")
    setFilterClient("all")
    setFilterProvider("all")
    setBillingCodeInput("")
    setFilterBillingCode("")
    setFilterSignature("all")
    syncSignatureParam("all")
    setPage(1)
  }, [setFilterBillingCode, syncSignatureParam])

  const handleOpenNote = useCallback((appointmentId: string, billingCode: string) => {
    router.push(`/session-note?appointmentId=${appointmentId}&billingCode=${encodeURIComponent(billingCode)}`)
  }, [router])

  const columns: CustomTableColumn<AppointmentNoteSummary>[] = useMemo(() => [
    {
      key: "date",
      header: "Session",
      render: (note) => {
        const timeRange = note.timeInit && note.timeEnd
          ? `${formatTime(note.timeInit)} – ${formatTime(note.timeEnd)}`
          : null
        return (
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-[#037ECC] shrink-0" />
              <span className="text-sm font-semibold text-slate-900 tabular-nums">
                {note.date ? format(parseLocalDate(note.date), "MM/dd/yyyy") : "—"}
              </span>
            </div>
            {timeRange && (
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="text-xs text-slate-500 tabular-nums">{timeRange}</span>
              </div>
            )}
          </div>
        )
      },
    },
    {
      key: "clientName",
      header: "Client",
      render: (note) => (
        <span className="text-sm font-semibold text-slate-900">{note.clientName}</span>
      ),
    },
    {
      key: "providerName",
      header: "Provider",
      render: (note) => (
        <span className="text-sm text-slate-700">{note.providerName}</span>
      ),
    },
    {
      key: "billingCode",
      header: "Billing Code",
      render: (note) => (
        <span className="inline-flex items-center rounded-full bg-blue-50 border border-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-700">
          {note.billingCode || "—"}
        </span>
      ),
    },
    {
      key: "type",
      header: "Type",
      render: (note) => (
        <span className="text-sm text-slate-600">{note.type || "—"}</span>
      ),
    },
    {
      key: "noteStatus",
      header: "Status",
      render: (note) => {
        const config: Record<string, { label: string; className: string }> = {
          read: { label: "Read Only", className: "bg-blue-50 border-blue-100 text-blue-700" },
          active: { label: "Active", className: "bg-emerald-50 border-emerald-100 text-emerald-700" },
          close: { label: "Closed", className: "bg-amber-50 border-amber-100 text-amber-700" },
          lock: { label: "Locked", className: "bg-red-50 border-red-100 text-red-700" },
        }
        const s = config[note.noteStatus ?? "read"] ?? config.read
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${s.className}`}>
              {s.label}
            </span>
            {note.pendingSignature && (
              <span className="inline-flex items-center whitespace-nowrap rounded-full border border-rose-100 bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700">
                Pending signature
              </span>
            )}
          </div>
        )
      },
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (note) => (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setPreviewAppointmentId(note.appointmentId)}
            className={cn(
              "group/pdf relative h-9 w-9",
              "flex items-center justify-center rounded-xl",
              "bg-gradient-to-b from-slate-50 to-slate-100/80",
              "border border-slate-200/60 shadow-sm shadow-slate-900/5",
              "hover:from-slate-100 hover:to-slate-200/90",
              "hover:border-slate-300/80 hover:shadow-md hover:shadow-slate-900/10",
              "hover:-translate-y-0.5 active:translate-y-0 active:shadow-sm",
              "transition-all duration-200 ease-out",
              "focus:outline-none focus:ring-2 focus:ring-slate-500/30 focus:ring-offset-2",
            )}
            title="Preview PDF"
            aria-label="Preview PDF"
          >
            <FileDown className="w-4 h-4 text-slate-600 group-hover/pdf:text-slate-800 transition-colors duration-200" />
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => handleOpenNote(note.appointmentId, note.billingCode)}
              className={cn(
                "group/edit relative h-9 w-9",
                "flex items-center justify-center rounded-xl",
                "bg-gradient-to-b from-blue-50 to-blue-100/80",
                "border border-blue-200/60 shadow-sm shadow-blue-900/5",
                "hover:from-blue-100 hover:to-blue-200/90",
                "hover:border-blue-300/80 hover:shadow-md hover:shadow-blue-900/10",
                "hover:-translate-y-0.5 active:translate-y-0 active:shadow-sm",
                "transition-all duration-200 ease-out",
                "focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:ring-offset-2",
              )}
              title="Edit session note"
              aria-label="Edit session note"
            >
              <Edit2 className="w-4 h-4 text-blue-600 group-hover/edit:text-blue-700 transition-colors duration-200" />
            </button>
          )}
          <AuditActionButton
            label={`View audit for ${note.clientName} session note`}
            onClick={(event) => {
              event.stopPropagation()
              openAuditModal(note)
            }}
          />
        </div>
      ),
    },
  ], [canEdit, handleOpenNote, openAuditModal])

  return {
    data: notes,
    columns,
    isLoading,
    error,
    filters: {
      filterDateFrom,
      filterDateTo,
      filterClient,
      filterProvider,
      filterBillingCode: billingCodeInput,
      filterSignature,
      onSignatureChange: handleSignatureChange,
      onDateChange: handleDateChange,
      onClientChange: handleClientChange,
      onProviderChange: handleProviderChange,
      onBillingCodeChange: handleBillingCodeChange,
    },
    clientOptions,
    providerOptions,
    showProviderFilter,
    hasActiveFilters,
    pagination: {
      page,
      pageSize,
      total: pagination.total,
      onPageChange: setPage,
      onPageSizeChange: handlePageSizeChange,
      pageSizeOptions: [10, 20, 50],
    },
    clearFilters,
    previewAppointmentId,
    setPreviewAppointmentId,
    handleOpenNote,
    auditModal,
  }
}
