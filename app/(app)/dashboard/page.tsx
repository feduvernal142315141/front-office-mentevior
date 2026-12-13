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
import { AttentionPanel } from "./components/AttentionPanel"
import { AuthorizationUtilization } from "./components/AuthorizationUtilization"
import { DashboardErrorState } from "./components/DashboardErrorState"
import { DateRangeSelect } from "./components/DateRangeSelect"
import { KpiRow } from "./components/KpiRow"
import { LastUpdated } from "./components/LastUpdated"
import { ScopeToggle } from "./components/ScopeToggle"
import { ScheduleCard } from "./components/ScheduleCard"
import { type AttentionFilter, ALL_FILTER } from "./components/attention-filter"
import { defaultPeriod, formatPeriod, isSamePeriod, todayPeriod } from "./components/period"
import { buildQuickLinks } from "./components/quick-links"
import { useDashboardLayout } from "./hooks/useDashboardLayout"
import { useDashboardScope } from "./hooks/useDashboardScope"
import { useDashboardSchedule } from "./hooks/useDashboardSchedule"
import { staffManagerHref, toOwnProfileHref } from "@/lib/modules/dashboard/utils/safe-href"
import { cn } from "@/lib/utils"

function greeting(date = new Date()): string {
  const hour = date.getHours()
  if (hour < 12) return "Good morning"
  if (hour < 18) return "Good afternoon"
  return "Good evening"
}

export default function DashboardPage() {
  const { user } = useAuth()
  const { scope, setScope, canSwitch } = useDashboardScope()
  const layout = useDashboardLayout(scope)
  const [period, setPeriodState] = useState<DashboardPeriod>(() => defaultPeriod())
  // El Schedule abre con hoy y sigue al rango en cuanto el usuario lo cambia (SCRUM-311 punto 3)
  const [rangeChosen, setRangeChosen] = useState(false)
  const setPeriod = useCallback((next: DashboardPeriod) => {
    setPeriodState(next)
    setRangeChosen(true)
  }, [])
  const scheduleRange = useMemo(() => (rangeChosen ? period : todayPeriod()), [rangeChosen, period])
  const { summary, isLoading, isRefreshing, error, refetch } = useDashboardSummary(scope, period)
  const schedule = useDashboardSchedule({ scope, userId: user?.id, range: scheduleRange, enabled: layout.showSchedule })

  const [detailOpen, setDetailOpen] = useState(false)
  const [filter, setFilter] = useState<AttentionFilter>(ALL_FILTER)

  /**
   * Lo que el rol puede ver: base del Action Center y del panel de detalle. Lo
   * propio se abre en "My profile", que no pide el permiso de staff.
   */
  const scopedItems = useMemo(
    () =>
      (summary?.expiring?.items ?? [])
        .filter((item) => layout.allowedExpiringKinds.includes(item.kind))
        .map((item) => ({ ...item, href: toOwnProfileHref(item.href, user?.id) })),
    [summary?.expiring?.items, layout.allowedExpiringKinds, user?.id],
  )

  const quickLinks = useMemo(() => buildQuickLinks(summary, layout, scope), [summary, layout, scope])

  const hrDocumentGroups = useMemo(
    () =>
      summary?.hrDocumentsPendingItems?.map((group) => ({ ...group, href: toOwnProfileHref(group.href, user?.id) })),
    [summary?.hrDocumentsPendingItems, user?.id],
  )

  /** El backend manda el top 20 con el total real aparte: la cola que no llegó */
  const truncatedCount = useMemo(() => {
    const received = summary?.expiring?.items?.length ?? 0
    const backendTotal = summary?.expiring?.total
    if (backendTotal === undefined || received !== scopedItems.length) return 0
    return Math.max(0, backendTotal - received)
  }, [summary?.expiring?.items?.length, summary?.expiring?.total, scopedItems.length])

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

            {layout.showSchedule && (
              <ScheduleCard
                appointments={schedule.appointments}
                isToday={isSamePeriod(scheduleRange, todayPeriod())}
                rangeLabel={formatPeriod(scheduleRange)}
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
                quickLinks={quickLinks}
                monthlySupervisionsPending={summary?.monthlySupervisionsPendingSignature?.length}
                clinicalMonthliesPending={summary?.clinicalMonthliesPendingSignature?.length}
                showMonthlySupervisions={layout.showMonthlySupervisions}
                showClinicalMonthlies={layout.showClinicalMonthlies}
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
            <AttentionPanel
              items={scopedItems}
              hasExpiringData={!!summary?.expiring}
              truncatedCount={truncatedCount}
              quickLinks={quickLinks}
              clientDocuments={{
                visible: layout.allowedExpiringKinds.includes("CLIENT_DOCUMENT"),
                count: summary?.actionCenter?.clientDocumentsPending,
                groups: summary?.clientDocumentsPendingItems,
                fallbackHref: "/clients",
              }}
              hrDocuments={{
                visible: layout.allowedExpiringKinds.includes("HR_DOCUMENT"),
                count: summary?.actionCenter?.hrDocumentsPending,
                groups: hrDocumentGroups,
                fallbackHref: scope === "me" && user?.id ? staffManagerHref(user.id, "documents", user.id) : "/users",
              }}
              monthlySupervisionItems={summary?.monthlySupervisionsPendingSignature}
              clinicalMonthlyItems={summary?.clinicalMonthliesPendingSignature}
              isLoading={isLoading}
              filter={filter}
              onShowAll={() => setFilter(ALL_FILTER)}
            />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
