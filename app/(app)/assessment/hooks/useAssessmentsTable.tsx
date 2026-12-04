"use client"

import { useCallback, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import { Edit2, FileDown, Lock, Loader2, Trash2 } from "lucide-react"
import { toast } from "sonner"
import type { CustomTableColumn } from "@/components/custom/CustomTable"
import { usePermission } from "@/lib/hooks/use-permission"
import { PermissionModule } from "@/lib/utils/permissions-new"
import type { AssessmentListItem } from "@/lib/types/assessment.types"
import { useAssessments } from "@/lib/modules/assessments/hooks/use-assessments"
import { deleteAssessment, getAssessmentById, lockAssessment } from "@/lib/modules/assessments/services/assessments.service"
import { useClientsByLoggedUser } from "@/lib/modules/clients/hooks/use-clients-by-logged-user"
import { buildFilters, type FilterRule } from "@/lib/utils/query-filters"
import { FilterOperator } from "@/lib/models/filterOperator"
import { cn } from "@/lib/utils"
import { ASSESSMENT_STATUS_BADGE, deriveAssessmentStatusInfo } from "./useAssessmentStatus"
import { AuditActionButton } from "@/components/custom/AuditActionButton"
import { useAuditModalState } from "@/lib/modules/audit/hooks/use-audit-modal-state"

import { useAlert } from "@/lib/contexts/alert-context"
import { ASSESSMENT_LOCK_CONFIRMATION, ASSESSMENT_LOCK_SIGNATURE_ERROR, hasAssessmentLockSignatures } from "@/lib/modules/assessments/utils/assessment-lock"
import { formDataFromAssessment, mergeAssessmentCategories, validateAssessmentForm } from "./useAssessmentForm"
import { getAssessmentDataByClient } from "@/lib/modules/assessments/services/client-category-items.service"

function assessmentLabel(item: AssessmentListItem) {
  return item.assessmentType === "RE_ASSESSMENT" ? "Reassessment" : "Assessment"
}

export function useAssessmentsTable() {
  const router = useRouter()
  const alert = useAlert()
  const lockInProgress = useRef(false)
  const [lockingId, setLockingId] = useState<string | null>(null)
  const permission = usePermission()
  const auditModal = useAuditModalState<AssessmentListItem>()
  const openAuditModal = auditModal.openFor

  const canBlock = permission.block(PermissionModule.ASSESSMENT)
  const canCreate = permission.create(PermissionModule.ASSESSMENT)
  const canEdit = permission.edit(PermissionModule.ASSESSMENT)
  const canDelete = permission.remove(PermissionModule.ASSESSMENT)

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  // Filtros vía el mecanismo dinámico estándar del backend: rango sobre
  // `createAt` (campo del response del listado) + cliente. Mismo trío
  // From/To/Client que Service Log y Clinical Monthly.
  const [filterDateFrom, setFilterDateFrom] = useState("")
  const [filterDateTo, setFilterDateTo] = useState("")
  const [filterClient, setFilterClient] = useState("all")

  const [previewId, setPreviewId] = useState<string | null>(null)
  const [itemToDelete, setItemToDelete] = useState<AssessmentListItem | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  const { clients } = useClientsByLoggedUser({ page: 0, pageSize: 200 })

  const clientOptions = useMemo(() => {
    const opts = clients.filter((c) => c.fullName).map((c) => ({ value: c.id, label: c.fullName }))
    return [{ value: "all", label: "All Clients" }, ...opts]
  }, [clients])

  const filters = useMemo(() => {
    const rules: FilterRule[] = []

    if (filterDateFrom) {
      rules.push({
        field: "createAt",
        operator: FilterOperator.greaterEqual,
        value: filterDateFrom,
        type: "date",
        logic: "AND",
      })
    }

    if (filterDateTo) {
      rules.push({
        field: "createAt",
        operator: FilterOperator.lessEqual,
        value: filterDateTo,
        type: "date",
        logic: "AND",
      })
    }

    if (filterClient !== "all") {
      rules.push({
        field: "clientId",
        operator: FilterOperator.eq,
        value: filterClient,
        type: "uuid",
        logic: "AND",
      })
    }

    const built = buildFilters(rules)
    return built.length > 0 ? built : undefined
  }, [filterDateFrom, filterDateTo, filterClient])

  const { assessments, totalCount, isLoading, error, refetch } = useAssessments({
    filters,
    page: page - 1,
    pageSize,
  })

  const hasActiveFilters = !!(filterDateFrom || filterDateTo || filterClient !== "all")

  const handleDateFromChange = (v: string) => { setFilterDateFrom(v); setPage(1) }
  const handleDateToChange = (v: string) => { setFilterDateTo(v); setPage(1) }
  const handleClientChange = (v: string) => { setFilterClient(v); setPage(1) }

  const handlePageSizeChange = (newSize: number) => {
    setPageSize(newSize)
    setPage(1)
  }

  const clearFilters = useCallback(() => {
    setFilterDateFrom("")
    setFilterDateTo("")
    setFilterClient("all")
    setPage(1)
  }, [])

  const handleDelete = async () => {
    if (!itemToDelete || !canDelete || isDeleting) return

    setIsDeleting(true)
    try {
      await deleteAssessment(itemToDelete.id)
      setItemToDelete(null)
      toast.success(`${assessmentLabel(itemToDelete)} deleted successfully`)

      const lastPage = Math.max(1, Math.ceil((totalCount - 1) / pageSize))
      if (page > lastPage) {
        setPage(lastPage)
      } else {
        await refetch()
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete assessment")
    } finally {
      setIsDeleting(false)
    }
  }

  const handleLock = useCallback(async (item: AssessmentListItem) => {
    if (!canBlock || item.status === "lock" || lockInProgress.current) return
    lockInProgress.current = true
    setLockingId(item.id)
    const finish = () => {
      lockInProgress.current = false
      setLockingId(null)
    }
    const validateForLock = async () => {
      const detail = await getAssessmentById(item.id)
      if (!detail) throw new Error("Assessment not found")
      if (!deriveAssessmentStatusInfo(detail.status, canBlock, detail.notCanEdit).canLock) {
        throw new Error("This assessment cannot be locked")
      }
      if (!hasAssessmentLockSignatures(detail)) throw new Error(ASSESSMENT_LOCK_SIGNATURE_ERROR)
      const draft = await getAssessmentDataByClient(detail.clientId, detail.assessmentType)
      const categories = mergeAssessmentCategories(draft.categories, detail.categories)
      const functions = Object.fromEntries(categories.flatMap(category =>
        category.items.map(entry => [entry.id, entry.hypothesizedFunctions]),
      ))
      const errors = validateAssessmentForm(
        formDataFromAssessment(detail),
        categories.some(category => category.items.length > 0),
        functions,
      )
      if (Object.keys(errors).length) {
        throw new Error(`Complete the required information in the assessment form before locking. ${Object.values(errors)[0]}`)
      }
    }
    try {
      await validateForLock()
      alert.confirm({
        ...ASSESSMENT_LOCK_CONFIRMATION,
        onCancel: finish,
        onConfirm: async () => {
          try {
            // Recheck the saved record in case it changed while confirmation was open.
            await validateForLock()
            const result = await lockAssessment(item.id)
            if (!result) throw new Error("Failed to lock assessment")
            toast.success("Assessment locked")
            await refetch()
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Failed to lock assessment")
          } finally {
            finish()
          }
        },
      })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to lock assessment")
      finish()
    }
  }, [canBlock, alert, refetch])

  const columns: CustomTableColumn<AssessmentListItem>[] = useMemo(() => [
    {
      key: "clientName",
      header: "Client",
      render: (item) => (
        <span className="text-sm font-semibold text-slate-900">{item.clientName || "—"}</span>
      ),
    },
    {
      key: "providerName",
      header: "Provider",
      render: (item) => (
        <span className="block max-w-[220px] truncate text-sm text-slate-700" title={item.providerName}>
          {item.providerName || "—"}
        </span>
      ),
    },
    {
      key: "assessmentType",
      header: "Document Type",
      className: "whitespace-nowrap",
      render: (item) => (
        <span className="text-sm text-slate-700">
          {item.assessmentType === "RE_ASSESSMENT" ? "Re-Assessment" : "Assessment"}
        </span>
      ),
    },
    {
      key: "createAt",
      header: "Created",
      className: "whitespace-nowrap",
      render: (item) => (
        <span className="text-sm text-slate-600 tabular-nums">
          {item.createAt ? format(new Date(item.createAt), "MM/dd/yyyy") : "—"}
        </span>
      ),
    },
    {
      key: "medicalHistoryPrimaryDiagnosisName",
      header: "Primary Diagnosis",
      render: (item) => (
        <span className="block max-w-[240px] truncate text-sm text-slate-700" title={item.medicalHistoryPrimaryDiagnosisName ?? undefined}>
          {item.medicalHistoryPrimaryDiagnosisName || "—"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      align: "center",
      className: "whitespace-nowrap",
      render: (item) => {
        const badge = ASSESSMENT_STATUS_BADGE[item.status] ?? ASSESSMENT_STATUS_BADGE.active
        return (
          <span
            className={cn(
              "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold border",
              badge.className,
            )}
          >
            {badge.label}
          </span>
        )
      },
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (item) => (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              setPreviewId(item.id)
            }}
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
          {canEdit && item.status !== "lock" && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                router.push(`/assessment/${item.id}/edit`)
              }}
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
              title="Edit"
              aria-label="Edit"
            >
              <Edit2 className="w-4 h-4 text-blue-600 group-hover/edit:text-blue-700 transition-colors duration-200" />
            </button>
          )}
          {canBlock && item.status !== "lock" && (
            <button
              type="button"
              disabled={lockingId !== null}
              onClick={(event) => {
                event.stopPropagation()
                void handleLock(item)
              }}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-200/60 bg-amber-50 text-amber-700 shadow-sm transition-colors hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              title="Lock Assessment"
              aria-label="Lock Assessment"
            >
              {lockingId === item.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
            </button>
          )}
          {canDelete && item.status !== "lock" && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation()
                setItemToDelete(item)
              }}
              className={cn(
                "group/delete relative h-9 w-9",
                "flex items-center justify-center rounded-xl",
                "bg-gradient-to-b from-red-50 to-red-100/80",
                "border border-red-200/60 shadow-sm shadow-red-900/5",
                "hover:from-red-100 hover:to-red-200/90",
                "hover:border-red-300/80 hover:shadow-md hover:shadow-red-900/10",
                "hover:-translate-y-0.5 active:translate-y-0 active:shadow-sm",
                "transition-all duration-200 ease-out",
                "focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:ring-offset-2",
              )}
              title={`Delete ${assessmentLabel(item)}`}
              aria-label={`Delete ${assessmentLabel(item)}`}
            >
              <Trash2 className="w-4 h-4 text-red-600 group-hover/delete:text-red-700 transition-colors duration-200" />
            </button>
          )}
          <AuditActionButton
            label={`View audit for ${item.clientName || "assessment"}`}
            onClick={(event) => {
              event.stopPropagation()
              openAuditModal(item)
            }}
          />
        </div>
      ),
    },
  ], [canEdit, canDelete, canBlock, lockingId, handleLock, router, openAuditModal])

  return {
    data: assessments,
    columns,
    isLoading,
    error,
    refetch,
    filters: {
      filterDateFrom,
      filterDateTo,
      filterClient,
      onDateFromChange: handleDateFromChange,
      onDateToChange: handleDateToChange,
      onClientChange: handleClientChange,
    },
    clientOptions,
    hasActiveFilters,
    clearFilters,
    previewId,
    setPreviewId,
    pagination: {
      page,
      pageSize,
      total: totalCount,
      onPageChange: setPage,
      onPageSizeChange: handlePageSizeChange,
      pageSizeOptions: [10, 20, 50],
    },
    canCreate,
    canEdit,
    goToCreate: () => router.push("/assessment/create"),
    auditModal,
    deleteModal: {
      open: itemToDelete !== null,
      label: itemToDelete ? assessmentLabel(itemToDelete) : "Assessment",
      clientName: itemToDelete?.clientName,
      isDeleting,
      onConfirm: handleDelete,
      onClose: () => {
        if (!isDeleting) setItemToDelete(null)
      },
    },
  }
}
