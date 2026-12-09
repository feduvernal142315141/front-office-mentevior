"use client"

import { useCallback, useMemo, useState } from "react"
import { RefreshCw } from "lucide-react"
import type { DashboardPeriod } from "@/lib/types/dashboard.types"
import { useAuth } from "@/lib/hooks/use-auth"
import { useDashboardSummary } from "@/lib/modules/dashboard/hooks/use-dashboard-summary"
import { IS_DASHBOARD_MOCKED } from "@/lib/modules/dashboard/services/dashboard.source"
import { Button } from "@/components/custom/Button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { ActionCenter } from "./components/ActionCenter"
import { AuthorizationUtilization } from "./components/AuthorizationUtilization"
import { DashboardErrorState } from "./components/DashboardErrorState"
import { DateRangeSelect } from "./components/DateRangeSelect"
import { ExpiringList } from "./components/ExpiringList"
import { KpiRow } from "./components/KpiRow"
import { LastUpdated } from "./components/LastUpdated"
import { ScopeToggle } from "./components/ScopeToggle"
import { TodaySchedule } from "./components/TodaySchedule"
import { type AttentionFilter, ALL_FILTER, matchesFilter } from "./components/attention-filter"
import { defaultPeriod } from "./components/period"
import { useDashboardLayout } from "./hooks/useDashboardLayout"
import { useDashboardScope } from "./hooks/useDashboardScope"
import { useTodaySchedule } from "./hooks/useTodaySchedule"
import { cn } from "@/lib/utils"

function greeting(date = new Date()): string {
  const hour = date.getHours()
  if (hour < 12) return "Good morning"
  if (hour < 18) return "Good afternoon"
  return "Good evening"
}

export default function DashboardPage() {
  const { user } = useAuth()
  const layout = useDashboardLayout()
  const { scope, setScope, canSwitch } = useDashboardScope()
  const [period, setPeriod] = useState<DashboardPeriod>(() => defaultPeriod())
  const { summary, isLoading, isRefreshing, error, refetch } = useDashboardSummary(scope, period)
  const schedule = useTodaySchedule({ scope, userId: user?.id, enabled: layout.showTodaySchedule })

  const [detailOpen, setDetailOpen] = useState(false)
  const [filter, setFilter] = useState<AttentionFilter>(ALL_FILTER)

  /** Lo que el rol puede ver: base del Action Center y del panel de detalle */
  const scopedItems = useMemo(
    () => (summary?.expiring?.items ?? []).filter((item) => layout.allowedExpiringKinds.includes(item.kind)),
    [summary?.expiring?.items, layout.allowedExpiringKinds],
  )

  /** El backend manda el top 20 con el total real aparte: la cola que no llegó */
  const truncatedCount = useMemo(() => {
    const received = summary?.expiring?.items?.length ?? 0
    const backendTotal = summary?.expiring?.total
    if (backendTotal === undefined || received !== scopedItems.length) return 0
    return Math.max(0, backendTotal - received)
  }, [summary?.expiring?.items?.length, summary?.expiring?.total, scopedItems.length])

  const filteredItems = useMemo(
    () => scopedItems.filter((item) => matchesFilter(item, filter)),
    [scopedItems, filter],
  )

  const openDetail = useCallback((next: AttentionFilter) => {
    setFilter(next)
    setDetailOpen(true)
  }, [])

  const handleScopeChange = useCallback(
    (next: NonNullable<typeof scope>) => {
      setFilter(ALL_FILTER)
      setScope(next)
    },
    [setScope],
  )

  const refetchSchedule = schedule.refetch
  const handleRefresh = useCallback(() => {
    void refetch()
    void refetchSchedule()
  }, [refetch, refetchSchedule])

  const isBusy = isLoading || isRefreshing
  const firstName = user?.name?.trim().split(" ")[0]

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-[1400px]">
        <div className="mb-6 flex flex-wrap items-end gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {greeting()}
              {firstName ? `, ${firstName}` : ""}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <p className="font-medium text-[#037ECC]">
                {scope === "me" ? "Your overview" : "Practice overview"}
              </p>
              <LastUpdated generatedAt={summary?.generatedAt} isRefreshing={isRefreshing} />
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center gap-3 sm:ml-auto sm:w-auto">
            {IS_DASHBOARD_MOCKED && (
              <span
                className="hidden items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 sm:inline-flex"
                title="Remove NEXT_PUBLIC_DASHBOARD_MOCK=true to use the real endpoint"
              >
                Mock data
              </span>
            )}

            {canSwitch && (
              <ScopeToggle
                scope={scope ?? "company"}
                onChange={handleScopeChange}
                disabled={isBusy || scope === null}
              />
            )}

            <DateRangeSelect value={period} onChange={setPeriod} disabled={isBusy} />

            <Button
              variant="secondary"
              onClick={handleRefresh}
              disabled={isBusy}
              className="flex items-center gap-2"
              aria-label="Refresh"
            >
              <RefreshCw className={isBusy ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
          </div>
        </div>

        {error ? (
          <DashboardErrorState error={error} onRetry={() => refetch()} />
        ) : (
          <div
            className={cn("space-y-5 transition-opacity duration-200", isRefreshing && "pointer-events-none opacity-60")}
            aria-busy={isBusy}
          >
            <KpiRow kpis={summary?.kpis} isLoading={isLoading} compact={layout.compactKpis} hrefs={layout.kpiHrefs} />

            {layout.showTodaySchedule && (
              <TodaySchedule
                appointments={schedule.appointments}
                isLoading={schedule.isLoading}
                error={schedule.error}
                onRetry={() => void schedule.refetch()}
                showProvider={scope === "company"}
              />
            )}

            <div
              className={cn(
                "grid grid-cols-1 gap-5",
                layout.showAuthorizationUtilization && "xl:grid-cols-2",
              )}
            >
              <ActionCenter
                summary={summary?.actionCenter}
                items={scopedItems}
                hasExpiringSection={!!summary?.expiring}
                allowedKinds={layout.allowedExpiringKinds}
                notesPendingSignature={summary?.kpis?.notesPendingSignature}
                notesHref={layout.kpiHrefs.notesPendingSignature}
                monthlySupervisionsPending={summary?.monthlySupervisionsPendingSignature?.length}
                clinicalMonthliesPending={summary?.clinicalMonthliesPendingSignature?.length}
                isLoading={isLoading}
                onOpenDetail={openDetail}
              />
              {layout.showAuthorizationUtilization && (
                <AuthorizationUtilization data={summary?.authorizationUtilization} isLoading={isLoading} />
              )}
            </div>
          </div>
        )}
      </div>

      <Sheet open={detailOpen} onOpenChange={setDetailOpen}>
        <SheetContent className="w-full gap-0 overflow-y-auto bg-slate-50 p-0 sm:max-w-2xl">
          <SheetHeader className="border-b border-slate-200 bg-white px-5 py-4">
            <SheetTitle>Action Center</SheetTitle>
            <SheetDescription>Everything that needs follow-up, most urgent first.</SheetDescription>
          </SheetHeader>
          <div className="p-4 sm:p-5">
            <ExpiringList
              items={filteredItems}
              monthlySupervisionItems={summary?.monthlySupervisionsPendingSignature}
              clinicalMonthlyItems={summary?.clinicalMonthliesPendingSignature}
              hasData={!!summary?.expiring}
              truncatedCount={truncatedCount}
              isLoading={isLoading}
              filter={filter}
              onClearFilter={() => setFilter(ALL_FILTER)}
            />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
