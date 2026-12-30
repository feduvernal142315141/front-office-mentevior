"use client"

import { useState, useMemo, useEffect, useCallback } from "react"
import { BarChart3, Loader2, Maximize2, Minimize2, Save, FileText } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { orderItemsByType } from "@/lib/modules/appointment-notes/utils/group-items-by-type"
import { toSessionDateKey } from "@/lib/modules/appointment-notes/utils/treatment-gate"
import type { AppointmentNoteCategory, AppointmentNoteCategoryItem } from "@/lib/types/appointment-note.types"
import type { CategoryItemFormData } from "../hooks/useSessionNoteForm"
import { ServicePlanValueType } from "@/lib/modules/service-plans/constants/service-plan-data-collection.enums"
import { useClientDataCollectionValues } from "@/lib/modules/client-service-plan/hooks/use-client-data-collection-values"
import { upsertClientDataCollectionValue } from "@/lib/modules/client-service-plan/services/client-data-collection-values.service"
import { getAppointmentById } from "@/lib/modules/schedules/services/appointments.service"
import { DataCollectionChart } from "@/components/data-collection-chart/DataCollectionChart"
import { resolveEffectiveSettings, toChartDataSettings } from "@/lib/modules/data-collection-chart/effective-config"
import { resolveChartMetricKind, roundChartValue } from "@/lib/modules/data-collection-chart/metric"
import { useDataCollectionChart } from "@/lib/modules/data-collection-chart/use-data-collection-chart"
import { useCategoryLevelConfig, useItemLevelConfig } from "@/lib/modules/data-collection-chart/use-level-config"
import type { ChartMetric, ChartSummary } from "@/lib/modules/data-collection-chart/types"
import type { DataCollectionConfig } from "@/lib/types/data-collection.types"
import { parseLocalDate } from "@/lib/utils/date-key"
import { useChartDateRange, type ChartRangePreset } from "@/app/(app)/clients/[id]/configuration/components/datasheets/useChartDateRange"
import { ChartDateRangeToolbar } from "@/app/(app)/clients/[id]/configuration/components/datasheets/ChartDateRangeToolbar"
import { ActiveObjectiveBanner } from "@/app/(app)/clients/[id]/configuration/components/datasheets/ActiveObjectiveBanner"

// ─── Public component ────────────────────────────────────────────────────────

interface SessionItemChartPanelProps {
  category: AppointmentNoteCategory
  categoryItems: Record<string, CategoryItemFormData>
  appointmentDate: string | null
  appointmentId: string | null
  activeItemId?: string
  onActiveItemChange?: (itemId: string) => void
  /** Data Collection can't change (e.g. its access expired): "Save to Chart" is off */
  saveDisabled?: boolean
}

export function SessionItemChartPanel({
  category,
  categoryItems,
  appointmentDate,
  appointmentId,
  activeItemId,
  onActiveItemChange,
  saveDisabled = false,
}: SessionItemChartPanelProps) {
  const items = useMemo(() => orderItemsByType(category.items), [category.items])
  // Use external activeItemId if provided, otherwise internal
  const effectiveItemId = activeItemId && items.some((i) => i.id === activeItemId) ? activeItemId : items[0]?.id ?? ""
  const [isFullscreen, setIsFullscreen] = useState(false)
  const selectedItem = items.find((i) => i.id === effectiveItemId) ?? items[0]
  const { config: categoryConfig } = useCategoryLevelConfig(category.id)

  useEffect(() => {
    if (!isFullscreen) return
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") setIsFullscreen(false) }
    document.addEventListener("keydown", handler)
    return () => document.removeEventListener("keydown", handler)
  }, [isFullscreen])

  useEffect(() => {
    document.body.style.overflow = isFullscreen ? "hidden" : ""
    return () => { document.body.style.overflow = "" }
  }, [isFullscreen])

  if (!selectedItem) return null

  const edited = categoryItems[selectedItem.id]
  const currentValue = edited?.value ?? selectedItem.value
  const currentEnvChange = edited?.environmentalChange ?? selectedItem.environmentalChange ?? ""

  const itemTabs = items.length > 1 ? (
    <div className="flex items-center gap-1 overflow-x-auto scrollbar-none rounded-xl bg-slate-100/80 p-1">
      {items.map((item) => {
        const hasVal = (categoryItems[item.id]?.value ?? item.value) != null
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onActiveItemChange?.(item.id)}
            className={cn(
              "px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap flex items-center gap-1.5",
              item.id === effectiveItemId
                ? "bg-gradient-to-br from-[#037ECC] to-[#079CFB] text-white shadow-sm"
                : "text-slate-500 hover:text-slate-700 hover:bg-white/60",
            )}
          >
            {item.name}
            {hasVal && item.id !== effectiveItemId && (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            )}
          </button>
        )
      })}
    </div>
  ) : null

  const renderChart = (compact: boolean) => (
    <ItemChartView
      key={selectedItem.id}
      item={selectedItem}
      categoryConfig={categoryConfig}
      currentValue={currentValue}
      currentEnvChange={currentEnvChange}
      appointmentDate={appointmentDate}
      appointmentId={appointmentId}
      compact={compact}
      saveDisabled={saveDisabled}
    />
  )

  // ─── Fullscreen ───
  if (isFullscreen) {
    return (
      <div className="fixed inset-0 z-[60] bg-white overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 sm:px-6 pt-4 sm:pt-8 pb-4">
          <div className="flex items-center justify-between max-w-[1400px] mx-auto">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#037ECC]/10">
                <BarChart3 className="h-4 w-4 text-[#037ECC]" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 truncate">{category.name}</h2>
                <p className="text-xs text-slate-400 truncate">{selectedItem.name}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors"
            >
              <Minimize2 className="h-4 w-4" />
              Exit Fullscreen
            </button>
          </div>
        </div>

        <div className="px-4 sm:px-6 pt-6 sm:pt-10 pb-12 max-w-[1400px] mx-auto space-y-4">
          {itemTabs}
          {renderChart(false)}
        </div>
      </div>
    )
  }

  // ─── Inline (full chart, adapted to the column beside the category card) ───
  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden self-start min-w-0">
      <div className="flex items-center gap-2 px-5 py-3 border-b border-slate-100">
        <BarChart3 className="h-4 w-4 text-[#037ECC]" />
        <span className="text-sm font-semibold text-slate-800 flex-1 truncate">
          {selectedItem.name}
        </span>
        {currentValue != null && (
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-500">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Live
          </span>
        )}
        <button
          type="button"
          onClick={() => setIsFullscreen(true)}
          className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-slate-200 bg-white text-slate-400 hover:bg-slate-50 hover:text-[#037ECC] hover:border-[#037ECC]/30 transition-colors"
          title="Expand chart"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
      </div>

      <div className="px-4 py-3 space-y-3">
        {itemTabs}
        {renderChart(true)}
      </div>
    </div>
  )
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Rate needs the client's appointments, and the note only knows the appointment */
function useAppointmentClientId(appointmentId: string | null, enabled: boolean): string | null {
  const [clientId, setClientId] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled || !appointmentId) return
    let active = true
    getAppointmentById(appointmentId)
      .then((appointment) => {
        if (active) setClientId(appointment?.clientId ?? null)
      })
      // Without it the chart reports the sessions it couldn't plot
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [appointmentId, enabled])

  return clientId
}

// ─── Range stats ─────────────────────────────────────────────────────────────

function RangeStats({
  summary,
  metric,
  preset,
  eventsLogged,
  compact,
}: {
  summary: ChartSummary
  metric: ChartMetric
  preset: ChartRangePreset
  eventsLogged: number
  compact: boolean
}) {
  const period = preset === "1W" || preset === "2W" ? "Weekly" : preset === "1M" ? "Monthly" : "Range"
  // Percentages and rates can't be added up
  const canTotal = metric.kind === "count" || metric.kind === "duration"
  const average = summary.average == null ? "—" : `${roundChartValue(summary.average)}${metric.valueSuffix}`
  const isTotalFirst = canTotal && metric.aggregation === ServicePlanValueType.TOTAL

  return (
    <div className={cn(
      "flex items-center justify-between rounded-2xl border border-slate-200 bg-white shadow-sm",
      compact ? "flex-wrap gap-y-2 px-4 py-3" : "px-5 py-3.5",
    )}>
      <div className={cn("flex items-center", compact ? "gap-4" : "gap-6")}>
        {isTotalFirst && (
          <>
            <Stat label={`${period} Total`} value={String(roundChartValue(summary.total))} />
            <div className="h-9 w-px bg-slate-200" />
          </>
        )}
        <Stat label="Average per session" value={average} highlight />
        <div className="h-9 w-px bg-slate-200" />
        <Stat label="Sessions" value={String(summary.sessions)} />
      </div>
      {eventsLogged > 0 && (
        <div className="flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1.5 border border-teal-200/60">
          <FileText className="h-3.5 w-3.5 text-teal-500" />
          <span className="text-xs font-semibold uppercase tracking-wide text-teal-600">
            {eventsLogged} event{eventsLogged !== 1 ? "s" : ""} logged
          </span>
        </div>
      )}
    </div>
  )
}

function Stat({ label, value, highlight = false }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex flex-col">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{label}</span>
      <span className={cn(
        "text-xl font-bold tabular-nums leading-tight",
        highlight ? "bg-gradient-to-r from-[#037ECC] to-[#079CFB] bg-clip-text text-transparent" : "text-slate-800",
      )}>
        {value}
      </span>
    </div>
  )
}

// ─── Chart view (full — toolbar + objective banner + chart + stats + env changes) ─

function ItemChartView({
  item,
  categoryConfig,
  currentValue,
  currentEnvChange,
  appointmentDate,
  appointmentId,
  compact,
  saveDisabled,
}: {
  item: AppointmentNoteCategoryItem
  categoryConfig: DataCollectionConfig | null
  currentValue: number | null
  currentEnvChange: string
  appointmentDate: string | null
  appointmentId: string | null
  compact: boolean
  saveDisabled: boolean
}) {
  const itemId = item.id
  const parsedDateKey = useMemo(() => toSessionDateKey(appointmentDate), [appointmentDate])
  // The session day anchors the calendar window, so the value being collected now always
  // falls inside the chart instead of outside the window.
  const sessionDate = useMemo(() => (parsedDateKey ? parseLocalDate(parsedDateKey) : undefined), [parsedDateKey])
  const chartRange = useChartDateRange("2W", sessionDate)

  // The saved value of this session, independent of the range being browsed
  const sessionValues = useClientDataCollectionValues({
    clientServicePlanCategoryItemId: itemId,
    startDate: parsedDateKey ?? "",
    endDate: parsedDateKey ?? "",
  })

  const { config: itemConfig } = useItemLevelConfig(itemId)
  const itemSettings = toChartDataSettings(itemConfig)
  const settings = resolveEffectiveSettings(
    itemSettings && { ...itemSettings, type: item.typeEventCatalogId ?? itemSettings.type },
    toChartDataSettings(categoryConfig),
  )

  const typeName = item.typeEventCatalogName
  const clientId = useAppointmentClientId(appointmentId, resolveChartMetricKind(typeName) === "rate")

  // The value being typed, on top of what is saved
  const live = useMemo(
    () =>
      parsedDateKey && (currentValue != null || currentEnvChange)
        ? { [parsedDateKey]: { value: currentValue, note: currentEnvChange } }
        : undefined,
    [parsedDateKey, currentValue, currentEnvChange],
  )
  const appointmentIdByDate = useMemo(
    () => (parsedDateKey && appointmentId ? { [parsedDateKey]: appointmentId } : undefined),
    [parsedDateKey, appointmentId],
  )

  const chart = useDataCollectionChart({
    itemId,
    clientId,
    typeName,
    settings,
    chartConfig: itemConfig?.chart ?? categoryConfig?.chart,
    baselines: item.baseline,
    objectives: item.objetive,
    chartDays: chartRange.chartDays,
    interval: chartRange.interval,
    freshRecords: sessionValues.records,
    live,
    appointmentIdByDate,
    compact,
  })

  // Check if current form value differs from the saved API value for this date
  const hasPendingChanges = useMemo(() => {
    if (parsedDateKey == null || currentValue == null || sessionValues.isLoading) return false
    const savedRec = sessionValues.records.find((r) => r.date.slice(0, 10) === parsedDateKey)
    if (!savedRec) return true
    if (savedRec.value !== currentValue) return true
    return (savedRec.environmentalChange ?? "").trim() !== currentEnvChange.trim()
  }, [sessionValues.records, sessionValues.isLoading, parsedDateKey, currentValue, currentEnvChange])

  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle")

  // Reset save state when pending changes reappear (user edits again after save)
  useEffect(() => {
    if (hasPendingChanges && saveState === "saved") setSaveState("idle")
  }, [hasPendingChanges, saveState])

  const handleSave = useCallback(async () => {
    if (!parsedDateKey || currentValue == null || saveDisabled) return
    setSaveState("saving")
    try {
      await upsertClientDataCollectionValue({
        clientServicePlanCategoryItemId: itemId,
        appointmentId: appointmentId ?? null,
        date: parsedDateKey,
        value: currentValue,
        environmentalChange: currentEnvChange.trim() || null,
      })
      await Promise.all([sessionValues.refetch(), chart.refetch()])
      setSaveState("saved")
      toast.success("Data collection value saved")
      setTimeout(() => setSaveState("idle"), 2000)
    } catch {
      setSaveState("idle")
      toast.error("Failed to save value")
    }
  }, [itemId, appointmentId, parsedDateKey, currentValue, currentEnvChange, sessionValues, chart, saveDisabled])

  return (
    <div className="space-y-3">
      <ChartDateRangeToolbar
        preset={chartRange.preset}
        rangeLabel={chartRange.rangeLabel}
        isAtToday={chartRange.isAtToday}
        interval={chartRange.interval}
        presetsDisabled={chartRange.presetsDisabled}
        onPresetChange={chartRange.setPreset}
        onIntervalChange={chartRange.setInterval}
        onPrev={chartRange.goToPrev}
        onNext={chartRange.goToNext}
        onToday={chartRange.goToToday}
        rangeStart={chartRange.rangeStart}
        rangeEnd={chartRange.rangeEnd}
        maxDate={chartRange.maxDate}
        onDateSelect={chartRange.goToDate}
        compact={compact}
        customStart={chartRange.customStart}
        customEnd={chartRange.customEnd}
        onCustomRangeChange={chartRange.setCustomRange}
      />

      <ActiveObjectiveBanner objectives={item.objetive} />

      {chart.isLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm flex items-center justify-center py-20">
          <Loader2 className="h-5 w-5 text-[#037ECC] animate-spin" />
        </div>
      ) : (
        <DataCollectionChart
          model={chart.model}
          metric={chart.metric}
          appearance={chart.appearance}
          interval={chartRange.interval}
          environmentalChanges={itemConfig?.environmentalChanges}
          compact={compact}
        />
      )}

      <RangeStats
        summary={chart.model.summary}
        metric={chart.metric}
        preset={chartRange.preset}
        eventsLogged={chart.model.environmentalChanges.length}
        compact={compact}
      />

      {/* Save bar */}
      {hasPendingChanges && (
        <div className="rounded-2xl border border-[#037ECC]/20 bg-gradient-to-r from-[#037ECC]/[0.04] to-[#079CFB]/[0.04] shadow-[0_2px_12px_rgba(3,126,204,0.06)] relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#037ECC] to-[#079CFB]" />
          <div className={cn(
            "flex items-center justify-between",
            compact ? "flex-wrap gap-2 px-4 py-2.5" : "px-5 py-3",
          )}>
            <div className="flex items-center gap-3">
              <div className="relative flex h-8 w-8 items-center justify-center">
                <div className="absolute inset-0 rounded-full bg-[#037ECC]/10 animate-ping" />
                <div className="relative flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#037ECC]/20 to-[#079CFB]/20 border border-[#037ECC]/30">
                  <Save className="h-3.5 w-3.5 text-[#037ECC]" />
                </div>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-800">Unsaved chart data</p>
                <p className="text-xs text-slate-500">
                  Value: <span className="font-semibold text-[#037ECC]">{currentValue}</span> on {parsedDateKey}
                  {currentEnvChange && <span className="ml-1.5 text-teal-500">+ env. change</span>}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSave}
              disabled={saveState === "saving" || saveDisabled}
              title={saveDisabled ? "Data collection can no longer be changed on this note" : undefined}
              className="flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-semibold text-white transition-all active:scale-[0.97] disabled:opacity-80 disabled:cursor-not-allowed bg-gradient-to-r from-[#037ECC] to-[#079CFB] shadow-[0_4px_14px_rgba(3,126,204,0.4)] hover:shadow-[0_6px_20px_rgba(3,126,204,0.5)] hover:brightness-110"
            >
              {saveState === "saving" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {saveState === "saving" ? "Saving..." : "Save to Chart"}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
