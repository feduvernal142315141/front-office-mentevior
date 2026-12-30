"use client"

import { useMemo, useState } from "react"
import { format } from "date-fns"
import { ChevronLeft, ChevronRight, Lock, LockOpen } from "lucide-react"
import { toast } from "@/lib/compat/sonner"
import { Card } from "@/components/custom/Card"
import { ConfirmationModal } from "@/components/custom/ConfirmationModal"
import { FloatingSelect } from "@/components/custom/FloatingSelect"
import { Button } from "@/components/custom/Button"
import { useAllMemberUsers } from "@/lib/modules/data-collection-access/hooks/use-all-member-users"
import { useClientsByLoggedUser } from "@/lib/modules/clients/hooks/use-clients-by-logged-user"
import { useDataCollectionAccesses } from "@/lib/modules/data-collection-access/hooks/use-data-collection-accesses"
import { revokeDataCollectionAccess } from "@/lib/modules/data-collection-access/services/data-collection-access.service"
import { formatAccessDateTime } from "@/lib/modules/data-collection-access/access-window"
import { useCompanyTimeZone } from "@/lib/modules/data-collection-access/hooks/use-company-time-zone"
import { parseLocalDate } from "@/lib/date"
import { cn } from "@/lib/utils"
import type { StatusTone } from "@/lib/modules/batch-claims/claim-md-status"
import { ClaimMdStatusBadge } from "@/app/(app)/my-company/billing/billed-claims/components/ClaimMdStatusBadge"
import type { DataCollectionAccess, DataCollectionAccessStatus } from "@/lib/types/data-collection-access.types"

const GRID_COLS =
  "grid-cols-[minmax(150px,1.2fr)_minmax(150px,1.2fr)_minmax(170px,1.2fr)_minmax(170px,1.3fr)_minmax(150px,1.1fr)_96px_48px]"

const STATUS_TONES: Record<DataCollectionAccessStatus, StatusTone> = {
  Active: "success",
  Expired: "neutral",
  Revoked: "danger",
}

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "Active", label: "Active" },
  { value: "Expired", label: "Expired" },
  { value: "Revoked", label: "Revoked" },
]

function formatDay(value: string): string {
  if (!value) return "—"
  try {
    return format(parseLocalDate(value), "MM/dd/yyyy")
  } catch {
    return value
  }
}

interface DataCollectionAccessTableProps {
  canRevoke: boolean
}

export function DataCollectionAccessTable({ canRevoke }: DataCollectionAccessTableProps) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [providerId, setProviderId] = useState("")
  const [clientId, setClientId] = useState("")
  const [status, setStatus] = useState<DataCollectionAccessStatus | "">("")
  const [accessToRevoke, setAccessToRevoke] = useState<DataCollectionAccess | null>(null)
  const [isRevoking, setIsRevoking] = useState(false)
  const companyTimeZone = useCompanyTimeZone()

  const { users, isLoading: isLoadingProviders, error: providersError } = useAllMemberUsers()
  const { clients, isLoading: isLoadingClients } = useClientsByLoggedUser({ page: 0, pageSize: 200 })

  const providerOptions = useMemo(
    () => users.filter((u) => u.fullName).map((u) => ({ value: u.id, label: u.fullName })),
    [users],
  )
  const clientOptions = useMemo(
    () => clients.filter((c) => c.fullName).map((c) => ({ value: c.id, label: c.fullName })),
    [clients],
  )

  const { accesses, totalCount, isLoading, error, refetch } = useDataCollectionAccesses(page - 1, pageSize, {
    providerId,
    clientId,
    status,
  })

  const hasFilters = Boolean(providerId || clientId || status)
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  const clearFilters = () => {
    setProviderId("")
    setClientId("")
    setStatus("")
    setPage(1)
  }

  const handleRevoke = async () => {
    if (!accessToRevoke) return
    setIsRevoking(true)
    try {
      await revokeDataCollectionAccess(accessToRevoke.id)
      toast.success("Data collection access revoked")
      setAccessToRevoke(null)
      await refetch()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to revoke data collection access")
    } finally {
      setIsRevoking(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card variant="elevated" padding="md">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FloatingSelect
            label={isLoadingProviders ? "Loading providers..." : providersError ? "Failed to load providers" : "Provider"}
            hasError={!!providersError}
            value={providerId}
            onChange={(value) => {
              setProviderId(value)
              setPage(1)
            }}
            options={providerOptions}
            disabled={isLoadingProviders}
            searchable
            clearable
          />
          <FloatingSelect
            label={isLoadingClients ? "Loading clients..." : "Client"}
            value={clientId}
            onChange={(value) => {
              setClientId(value)
              setPage(1)
            }}
            options={clientOptions}
            disabled={isLoadingClients}
            searchable
            clearable
          />
          <FloatingSelect
            label="Status"
            value={status}
            onChange={(value) => {
              setStatus(value as DataCollectionAccessStatus | "")
              setPage(1)
            }}
            options={STATUS_OPTIONS}
            clearable
          />
        </div>
        {hasFilters && (
          <div className="mt-3 flex justify-end">
            <Button type="button" variant="ghost" onClick={clearFilters}>Clear filters</Button>
          </div>
        )}
      </Card>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6">
          <p className="font-medium text-red-600">Error loading data collection access</p>
          <p className="mt-1 text-sm text-red-500">{error}</p>
        </div>
      )}

      {isLoading && (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-[68px] animate-pulse rounded-2xl border border-slate-200 bg-slate-100" />
          ))}
        </div>
      )}

      {!isLoading && !error && accesses.length === 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col items-center justify-center gap-3 py-16">
            <div className="relative mb-1">
              <div className="absolute inset-0 rounded-full bg-[#037ECC]/10 blur-2xl" />
              <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl border border-[#037ECC]/20 bg-gradient-to-br from-[#037ECC]/10 to-[#079CFB]/10">
                <LockOpen className="h-10 w-10 text-[#037ECC]/60" />
              </div>
            </div>
            {hasFilters ? (
              <>
                <p className="text-base font-semibold text-gray-800">No data collection access matches your filters</p>
                <p className="mt-1 text-sm text-gray-500">Try adjusting or clearing the filters</p>
              </>
            ) : (
              <>
                <p className="text-sm font-medium text-slate-700">No data collection access yet</p>
                <p className="max-w-md text-center text-sm text-slate-500">
                  Unlock data collection for a provider and a client to let them correct data on closed or locked session notes for a limited time.
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {!isLoading && accesses.length > 0 && (
        <div className="space-y-3">
          <div className={cn("hidden xl:grid items-center gap-3 px-5 pb-1", GRID_COLS)}>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#037ECC]/60">Provider</span>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#037ECC]/60">Client</span>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#037ECC]/60">Notes</span>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#037ECC]/60">Granted</span>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#037ECC]/60">Expires</span>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#037ECC]/60">Status</span>
            <span className="text-center text-xs font-semibold uppercase tracking-wider text-[#037ECC]/60">Actions</span>
          </div>

          {accesses.map((access) => (
            <div
              key={access.id}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md"
            >
              <div className={cn("grid items-center gap-3 px-5 py-4", GRID_COLS)}>
                <span className="truncate font-semibold text-slate-900">{access.providerName || "—"}</span>
                <span className="truncate text-sm font-medium text-slate-700">{access.clientName || "—"}</span>
                <div className="min-w-0">
                  <span className="block text-sm text-slate-700">
                    {access.notesStartDate === access.notesEndDate
                      ? formatDay(access.notesStartDate)
                      : `${formatDay(access.notesStartDate)} – ${formatDay(access.notesEndDate)}`}
                  </span>
                  <span className="block text-xs text-slate-400">
                    {access.notesCount} note{access.notesCount !== 1 ? "s" : ""}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block truncate text-sm text-slate-700">{access.grantedByName || "—"}</span>
                  <span className="block text-xs text-slate-400">{formatAccessDateTime(access.grantedAt, companyTimeZone)}</span>
                </div>
                <div className="min-w-0">
                  <span className="block text-sm text-slate-600">{formatAccessDateTime(access.expiresAt, companyTimeZone)}</span>
                  {access.status === "Revoked" && access.revokedAt && (
                    <span className="block truncate text-xs text-slate-400">
                      Revoked {formatAccessDateTime(access.revokedAt, companyTimeZone)}
                      {access.revokedByName ? ` by ${access.revokedByName}` : ""}
                    </span>
                  )}
                </div>
                <span className="min-w-0">
                  <ClaimMdStatusBadge badge={{ label: access.status, tone: STATUS_TONES[access.status] }} />
                </span>
                <div className="flex w-[48px] items-center justify-end gap-2">
                  {canRevoke && access.status === "Active" && (
                    <button
                      type="button"
                      onClick={() => setAccessToRevoke(access)}
                      disabled={isRevoking}
                      className={cn(
                        "group/revoke flex h-8 w-8 items-center justify-center rounded-xl",
                        "border border-red-200/70 bg-gradient-to-b from-red-50 to-red-100/80 shadow-sm",
                        "hover:-translate-y-0.5 hover:border-red-300 active:translate-y-0",
                        "transition-all duration-200 ease-out disabled:cursor-not-allowed disabled:opacity-50",
                        "focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:ring-offset-2",
                      )}
                      title="Revoke access"
                      aria-label="Revoke access"
                    >
                      <Lock className="h-3.5 w-3.5 text-red-600" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {!isLoading && accesses.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500">
          <span>
            Showing {accesses.length} of {totalCount} access{totalCount !== 1 ? "es" : ""}
          </span>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-slate-400">Rows:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value))
                  setPage(1)
                }}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600 focus:border-[#037ECC] focus:outline-none focus:ring-1 focus:ring-[#037ECC]/30"
              >
                {[10, 25, 50, 100].map((size) => (
                  <option key={size} value={size}>{size}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-lg border transition-colors",
                  page <= 1
                    ? "cursor-not-allowed border-slate-100 text-slate-300"
                    : "border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50",
                )}
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-2 text-xs tabular-nums text-slate-600">{page} / {totalPages}</span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage(page + 1)}
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-lg border transition-colors",
                  page >= totalPages
                    ? "cursor-not-allowed border-slate-100 text-slate-300"
                    : "border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50",
                )}
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmationModal
        open={accessToRevoke !== null}
        onOpenChange={(open) => {
          if (!open && !isRevoking) setAccessToRevoke(null)
        }}
        title="Revoke data collection access?"
        description={
          accessToRevoke
            ? `${accessToRevoke.providerName} will no longer be able to change data collection on ${accessToRevoke.clientName}'s locked notes. Data already saved is kept.`
            : ""
        }
        confirmText="Revoke access"
        variant="danger"
        isLoading={isRevoking}
        onConfirm={handleRevoke}
      />
    </div>
  )
}
