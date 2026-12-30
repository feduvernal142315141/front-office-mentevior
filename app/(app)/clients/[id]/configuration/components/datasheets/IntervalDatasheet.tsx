"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { BarChart3, FileText, CalendarCheck2, ChevronLeft, ChevronRight } from "lucide-react"
import { addDays, format } from "date-fns"
import { cn } from "@/lib/utils"
import type { ClientServicePlanCategoryMappedItem } from "@/lib/types/client-service-plan.types"
import type { DataCollectionConfig } from "@/lib/types/data-collection.types"
import { updateBaselineValues } from "@/lib/modules/client-service-plan/services/client-data-collection.service"
import { useClientDataCollectionValues } from "@/lib/modules/client-service-plan/hooks/use-client-data-collection-values"
import { useClientAppointments } from "@/lib/modules/schedules/hooks/use-client-appointments"
import { upsertClientDataCollectionValue } from "@/lib/modules/client-service-plan/services/client-data-collection-values.service"
import { useIntervalDatasheet } from "./useIntervalDatasheet"
import { getDateKey, parseLocalDate, calculateIntervalPercentage, countPositive, countAnswered } from "./interval-datasheet.types"
import {
  DatasheetGridFrame, DatasheetHeader, RowLabel, NoteButton, SaveBar, AnimatePresence, NotSavedBadge,
  TreatmentNotStartedNotice, PreTreatmentDataNotice,
  BaselineSetupNeededNotice,
  ProviderInitialsRow,
} from "./shared-datasheet-components"
import { providerInitialsByDate, staffInitials } from "./provider-initials"
import { isTreatmentDay, treatmentStartKey } from "@/lib/modules/data-collection-chart/treatment"
import { DatasheetChart } from "./DatasheetChart"
import { computeGapDateKeys } from "./datasheet-utils"
import { usePreTreatmentData } from "./usePreTreatmentData"
import {
  appointmentIdForDate,
  appointmentsForDates,
  missingAppointmentMessage,
  resolveSaveAppointments,
  saveErrorMessage,
  savedAppointmentsByDate,
} from "./appointments-for-dates"
import { toast } from "sonner"
import { saveDays } from "./save-days"
import { AccessExpiryNotice } from "./AccessExpiryNotice"
import { useUnsavedDays } from "./use-unsaved-days"
import { unsavedDaysNotice } from "./unsaved-days-notice"
import { UnsavedDataNotice } from "@/components/custom/UnsavedDataNotice"
import { useClearDay } from "./clear-day"
import { editedBaselineValues, liveFromEntries } from "@/lib/modules/data-collection-chart/inputs"
import { useModulePermissions } from "@/lib/hooks/use-module-permissions"
import { PermissionModule } from "@/lib/utils/permissions-new"
import { DEFAULT_INTERVAL_LENGTH, DEFAULT_NUMBER_OF_INTERVALS } from "@/lib/modules/data-collection-chart/time-sampling"
import { timeSamplingFieldLabels } from "@/lib/modules/data-collection-chart/time-sampling"
import { canChangeDataCollection } from "@/lib/modules/data-collection-access/access-window"

interface IntervalDatasheetProps {
  clientId: string
  activeItem: ClientServicePlanCategoryMappedItem
  categoryTypeName: string
  dcConfig: DataCollectionConfig | null
  appointmentId?: string
  appointmentDate?: string
  onItemsReload?: () => Promise<void>
}

export function IntervalDatasheet({ clientId, activeItem, categoryTypeName, dcConfig, appointmentId, appointmentDate, onItemsReload }: IntervalDatasheetProps) {
  const { canEdit } = useModulePermissions(PermissionModule.CLIENT_SERVICE_PLAN)
  // Same fallbacks as the chart and the config forms, so the three screens compute the same %
  const numberOfIntervals =
    dcConfig?.suggestedNumberOfRecordings && dcConfig.suggestedNumberOfRecordings > 0
      ? dcConfig.suggestedNumberOfRecordings
      : DEFAULT_NUMBER_OF_INTERVALS
  const intervalLength = dcConfig?.intervalLength && dcConfig.intervalLength > 0 ? dcConfig.intervalLength : DEFAULT_INTERVAL_LENGTH
  const unitOfTime = dcConfig?.unitOfTime ?? "SECONDS"
  const unitLabel = unitOfTime === "SECONDS" ? "Seconds" : unitOfTime === "MINUTES" ? "Minutes" : unitOfTime === "HOURS" ? "Hours" : "Days"

  // Data is only collected from the first objective's Start date on (treatment start)
  const treatmentStart = treatmentStartKey(activeItem.objetive)
  // Data saved before treatment anyway: the chart skips it, the grid keeps those days reachable
  const preTreatment = usePreTreatmentData(activeItem.id, treatmentStart)
  const canCollect = (dateKey: string) => isTreatmentDay(dateKey, treatmentStart)
  const ds = useIntervalDatasheet(numberOfIntervals, activeItem.baseline, treatmentStart, preTreatment.earliest)

  // Cada día de baseline tiene su propia configuración (por defecto la del Type); se muestra en su columna
  const baselineConfigByDate = useMemo(() => {
    const short: Record<string, string> = { SECONDS: "sec", MINUTES: "min", HOURS: "h", DAYS: "d" }
    const map = new Map<string, string>()
    for (const b of activeItem.baseline ?? []) {
      if (!b.date) continue
      const count = b.suggestedNumberOfRecordings && b.suggestedNumberOfRecordings > 0 ? b.suggestedNumberOfRecordings : numberOfIntervals
      const length = b.intervalLength && b.intervalLength > 0 ? b.intervalLength : intervalLength
      const unit = short[b.unitOfTime || unitOfTime] ?? ""
      map.set(getDateKey(parseLocalDate(b.date)), `${count} × ${length} ${unit}`)
    }
    return map
  }, [activeItem.baseline, numberOfIntervals, intervalLength, unitOfTime])

  // Older baselines without their own setup: backend needs it before taking new + / − (422 otherwise)
  const baselinesNeedingSetup = useMemo(() => {
    const keys = new Set<string>()
    for (const b of activeItem.baseline ?? []) {
      if (!b.date) continue
      const hasSetup =
        (b.suggestedNumberOfRecordings ?? 0) > 0 && (b.intervalLength ?? 0) > 0 && Boolean(b.unitOfTime)
      if (!hasSetup) keys.add(getDateKey(parseLocalDate(b.date)))
    }
    return keys
  }, [activeItem.baseline])

  // --- Gap detection ---
  const gapDateKeys = useMemo(
    () => computeGapDateKeys(activeItem.baseline, activeItem.objetive, preTreatment.dateKeys),
    [activeItem.baseline, activeItem.objetive, preTreatment.dateKeys],
  )

  const visibleDays = useMemo(() => {
    const filtered = ds.rangeDays.filter((day) => !gapDateKeys.has(getDateKey(day)))
    if (ds.rangeMode !== "week") return filtered
    const needed = 7 - filtered.length
    if (needed <= 0) return filtered
    const lastRangeDay = ds.rangeDays[ds.rangeDays.length - 1]
    const extended = [...filtered]
    let cursor = lastRangeDay
    while (extended.length < 7) {
      cursor = addDays(cursor, 1)
      if (!gapDateKeys.has(getDateKey(cursor))) extended.push(cursor)
    }
    return extended
  }, [ds.rangeDays, ds.rangeMode, gapDateKeys])

  // Baseline days before the visible range stay pinned as collapsible columns
  const baselineDays = useMemo(() => {
    const bls = activeItem.baseline
    if (!bls || bls.length === 0) return []
    const rangeStart = ds.dateRange.start
    return bls
      .filter((b) => b.date)
      .map((b) => parseLocalDate(b.date))
      .filter((d) => d < rangeStart)
      .sort((a, b) => a.getTime() - b.getTime())
  }, [activeItem.baseline, ds.dateRange.start])

  const [baselineCollapsed, setBaselineCollapsed] = useState(false)
  const displayDays = useMemo(
    () => (baselineCollapsed ? visibleDays : [...baselineDays, ...visibleDays]),
    [baselineCollapsed, baselineDays, visibleDays],
  )
  const hasBaselineDays = baselineDays.length > 0
  const hasAnyBaseline = baselineConfigByDate.size > 0

  const fetchStart = useMemo(() => {
    const rangeStart = ds.dateRange.start
    const firstBaseline = baselineDays[0]
    const firstVisible = visibleDays[0]
    const candidates = [rangeStart, firstBaseline, firstVisible].filter(Boolean) as Date[]
    const earliest = new Date(Math.min(...candidates.map((d) => d.getTime())))
    return format(earliest, "yyyy-MM-dd")
  }, [ds.dateRange.start, baselineDays, visibleDays])

  const fetchEnd = useMemo(() => {
    const rangeEnd = ds.dateRange.end
    const lastVisible = visibleDays[visibleDays.length - 1]
    const latest = lastVisible && lastVisible > rangeEnd ? lastVisible : rangeEnd
    return format(latest, "yyyy-MM-dd")
  }, [ds.dateRange.end, visibleDays])

  const dcValues = useClientDataCollectionValues({
    clientServicePlanCategoryItemId: activeItem.id,
    startDate: fetchStart,
    endDate: fetchEnd,
  })

  const clientAppointments = useClientAppointments({
    clientId,
    dateFrom: fetchStart,
    dateTo: fetchEnd,
  })

  // Seed DC values
  const seededDcRef = useRef<string | null>(null)
  useEffect(() => {
    // Seeded per loaded window: a date of that window without a record is empty in backend too
    // (cleared or moved), so it must not keep showing its old value
    const records = dcValues.records
    const range = dcValues.loadedRange
    if (!range) return
    const fingerprint = `${range.startDate}..${range.endDate}|` +
      records.map((r) => `${r.id}:${r.value}:${r.environmentalChange ?? ""}`).sort().join(",")
    if (seededDcRef.current === fingerprint) return
    seededDcRef.current = fingerprint
    ds.seedDcRecords(records.map((rec) => ({ dateKey: rec.date.slice(0, 10), value: rec.value, environmentalChange: rec.environmentalChange })), range)
  }, [dcValues.records, dcValues.loadedRange, ds])

  // "Clear day": removes a saved session day (an empty cell would save 0, a real measurement)
  const { canClearDay, clearDay } = useClearDay({
    records: dcValues.records,
    canEdit,
    isBaselineDate: ds.isBaselineDate,
    canCollect: (key) => canCollect(key) || preTreatment.dateKeys.has(key),
    appointmentsByDate: clientAppointments.appointmentsByDate,
    pendingDateKeys: ds.getChangedDcDateKeys,
    onCleared: () => { seededDcRef.current = null },
    refetch: async () => {
      await Promise.all([dcValues.refetch(), preTreatment.refetch()])
    },
    onItemsReload,
  })

  // Baseline save
  const [baselineSaveState, setBaselineSaveState] = useState<"idle" | "saving" | "success">("idle")
  const handleSaveBaseline = useCallback(async () => {
    const changed = ds.getChangedBaselines()
    if (changed.length === 0) return
    setBaselineSaveState("saving")
    try {
      await updateBaselineValues(changed)
      ds.commitBaseline()
      setBaselineSaveState("success")
      setTimeout(() => setBaselineSaveState("idle"), 1500)
    } catch (err) {
      toast.error(saveErrorMessage(err, "Failed to save the baseline"))
      setBaselineSaveState("idle")
    }
  }, [ds])

  // DC values save — stores count of positive intervals
  const [dcSaveState, setDcSaveState] = useState<"idle" | "saving" | "success">("idle")
  const { unsavedDays, markUnsaved } = useUnsavedDays(activeItem.id, ds.getChangedDcDateKeys)
  const handleSaveDcValues = useCallback(async () => {
    const changedKeys = ds.getChangedDcDateKeys()
    if (changedKeys.length === 0) return
    setDcSaveState("saving")
    try {
      const savedByDate = savedAppointmentsByDate(dcValues.records)
      const appointmentsByDate = await appointmentsForDates(
        clientId,
        changedKeys,
        clientAppointments.appointmentsByDate,
      )
      const { linked, withoutAppointment } = resolveSaveAppointments(changedKeys, (dateKey) =>
        appointmentIdForDate(dateKey, appointmentsByDate, { id: appointmentId, date: appointmentDate }, savedByDate),
      )
      const { saved, failed, error } = await saveDays(linked, ({ dateKey, appointmentId: resolvedAppointmentId }) => {
        const entry = ds.getEntry(dateKey)
        return upsertClientDataCollectionValue({
          clientServicePlanCategoryItemId: activeItem.id,
          appointmentId: resolvedAppointmentId,
          date: dateKey,
          value: countPositive(entry),
          environmentalChange: entry.environmentalNote.trim() || null,
        })
      })
      if (failed.length > 0 || withoutAppointment.length > 0) {
        // What was saved is committed; failed days and days without a session stay pending
        ds.commitDcValues(saved)
        markUnsaved(failed)
        if (failed.length > 0) toast.error(saveErrorMessage(error, "Failed to save the data collection"))
        if (withoutAppointment.length > 0) toast.warning(missingAppointmentMessage(withoutAppointment))
        // A failed reload must not drop the records already on screen
        await Promise.all([
          dcValues.refetch({ keepOnError: true }),
          clientAppointments.refetch({ keepOnError: true }),
        ])
        if (saved.length > 0) await onItemsReload?.()
        setDcSaveState("idle")
        return
      }
      ds.commitDcValues()
      seededDcRef.current = null
      await dcValues.refetch()
      await onItemsReload?.()
      setDcSaveState("success")
      setTimeout(() => setDcSaveState("idle"), 1500)
    } catch (err) {
      toast.error(saveErrorMessage(err, "Failed to save the data collection"))
      setDcSaveState("idle")
    }
  }, [clientId, ds, clientAppointments.appointmentsByDate, clientAppointments.refetch, activeItem.id, dcValues, onItemsReload, appointmentId, appointmentDate, markUnsaved])

  const unsavedNotice = unsavedDaysNotice({
    unsavedDays,
    isBaselineDate: ds.isBaselineDate,
    appointments: clientAppointments.appointments,
    appointmentsByDate: clientAppointments.appointmentsByDate,
    records: dcValues.records,
    opened: { id: appointmentId, date: appointmentDate },
  })

  // Chart: what the grid shows right now, including unsaved edits
  const chartLive = useMemo(
    () => liveFromEntries(
      ds.entries,
      (entry) => (countAnswered(entry) > 0 ? countPositive(entry) : null),
      activeItem.baseline,
    ),
    [ds.entries, activeItem.baseline],
  )
  const chartBaselineEdits = editedBaselineValues(ds.getChangedBaselines(), activeItem.baseline)

  const dcStatusByDate = useMemo(() => {
    const map = new Map<string, string>()
    for (const rec of dcValues.records) {
      if (rec.appointmentStatusName) map.set(rec.date.slice(0, 10), rec.appointmentStatusName)
    }
    return map
  }, [dcValues.records])

  // Initials of who collected each day: the session's provider, not typed by hand
  const initialsByDate = useMemo(
    () =>
      providerInitialsByDate({
        records: dcValues.records,
        appointments: clientAppointments.appointments,
        appointmentsByDate: clientAppointments.appointmentsByDate,
        baselines: activeItem.baseline,
      }),
    [dcValues.records, clientAppointments.appointments, clientAppointments.appointmentsByDate, activeItem.baseline],
  )
  const staffOnScreen = useMemo(() => staffInitials(displayDays, initialsByDate), [displayDays, initialsByDate])

  const toggleColWidth = hasBaselineDays ? "36px " : ""
  const gridCols = `200px ${toggleColWidth}repeat(${displayDays.length}, minmax(${ds.rangeMode === "month" ? "80" : "120"}px, 1fr))`

  return (
    <div className="space-y-4">
      <DatasheetHeader
        rangeMode={ds.rangeMode} periodLabel={ds.periodLabel} monthYearLabel={ds.monthYearLabel}
        dateRange={ds.dateRange} staffAvatars={staffOnScreen} staffCount={staffOnScreen.length}
        minDate={ds.minDate} canGoPrev={ds.canGoPrev}
        onPrev={ds.goToPrev} onNext={ds.goToNext} onToday={ds.goToToday}
        onChangeMode={ds.changeMode} onGoToDate={ds.goToDate} onSetRange={ds.setRange}
      />

      {displayDays.some((day) => {
        const key = getDateKey(day)
        return !ds.isBaselineDate(key) && !canCollect(key) && clientAppointments.appointmentsByDate.has(key)
      }) && <TreatmentNotStartedNotice />}
      {displayDays.some((day) => preTreatment.dateKeys.has(getDateKey(day))) && <PreTreatmentDataNotice />}

      {canEdit && displayDays.some((day) => baselinesNeedingSetup.has(getDateKey(day))) && <BaselineSetupNeededNotice />}

      {unsavedDays.size > 0 && (
        <UnsavedDataNotice
          message={unsavedNotice.message}
          onRetry={handleSaveDcValues}
          retryDisabled={dcSaveState === "saving" || unsavedNotice.accessLost}
        />
      )}
      <AccessExpiryNotice appointments={clientAppointments.appointments} />
      <DatasheetGridFrame maxHeightClass="max-h-[min(35vh,340px)]">
          <div className={ds.rangeMode === "month" ? "min-w-350" : "min-w-270"}>
            {/* Column Headers */}
            <div className="grid border-b border-slate-100 sticky top-0 z-10 bg-white" style={{ gridTemplateColumns: gridCols }}>
              <div className="px-4 py-3 bg-slate-50/60 border-r border-slate-100">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Interval</span>
              </div>
              {hasBaselineDays && (
                <button
                  type="button"
                  onClick={() => setBaselineCollapsed((v) => !v)}
                  className="flex items-center justify-center border-r border-slate-100 bg-red-50/40 hover:bg-red-50 transition-colors"
                  title={baselineCollapsed ? `Show ${baselineDays.length} baseline days` : "Hide baselines"}
                >
                  <div className="flex flex-col items-center gap-0.5">
                    {baselineCollapsed ? <ChevronRight className="h-3.5 w-3.5 text-red-400" /> : <ChevronLeft className="h-3.5 w-3.5 text-red-400" />}
                    <span className="text-[9px] font-bold text-red-400 uppercase">BL</span>
                    {baselineCollapsed && <span className="text-[9px] font-semibold text-red-300">{baselineDays.length}</span>}
                  </div>
                </button>
              )}
              {displayDays.map((day) => {
                const key = getDateKey(day)
                const today = ds.isToday(day)
                const isBaseline = ds.isBaselineDate(key)
                return (
                  <div key={key} className={cn(
                    "flex flex-col items-center justify-center py-3 gap-1",
                    isBaseline && "bg-red-50/60",
                    today && !isBaseline && "bg-[#037ECC]/3",
                  )}>
                    <div className={cn(
                      "flex flex-col items-center justify-center rounded-full",
                      ds.rangeMode === "month" ? "w-10 h-10" : "w-14 h-14",
                      today ? "bg-linear-to-br from-[#037ECC] to-[#079CFB] text-white shadow-md ring-2 ring-[#037ECC]/20 ring-offset-2" : "bg-slate-100 text-slate-700"
                    )}>
                      <span className={cn("font-bold leading-none", ds.rangeMode === "month" ? "text-sm" : "text-lg")}>{format(day, "dd")}</span>
                      <span className={cn("font-semibold uppercase leading-none mt-0.5", ds.rangeMode === "month" ? "text-[8px]" : "text-[10px]", today ? "text-white/80" : "text-slate-400")}>{format(day, "MMM")}</span>
                    </div>
                    {isBaseline && baselinesNeedingSetup.has(key) ? (
                      <span
                        className="text-[10px] font-semibold text-amber-600 whitespace-nowrap"
                        title="Save this baseline's intervals, interval length and unit in the Baselines tab"
                      >
                        Setup needed
                      </span>
                    ) : isBaseline && baselineConfigByDate.has(key) && (
                      <span
                        className="text-[10px] font-semibold text-red-400 tabular-nums whitespace-nowrap"
                        title="Intervals × interval length configured for this baseline day"
                      >
                        {baselineConfigByDate.get(key)}
                      </span>
                    )}
                    {unsavedDays.has(key) && <NotSavedBadge />}
                    {!isBaseline && canCollect(key) && canChangeDataCollection(clientAppointments.appointmentsByDate.get(key)) && (
                      <div className="flex items-center gap-0.5" title="Editable">
                        <CalendarCheck2 className="h-3 w-3 text-emerald-700" />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Interval Rows */}
            {Array.from({ length: ds.maxIntervals }, (_, idx) => (
              <div key={idx} className="grid border-b border-slate-100" style={{ gridTemplateColumns: gridCols }}>
                <RowLabel icon={<BarChart3 className="h-4 w-4 text-[#037ECC]" />} title={`Interval ${idx + 1}`} />
                {hasBaselineDays && <div className="border-r border-slate-100 bg-red-50/20" />}
                {displayDays.map((day) => {
                  const key = getDateKey(day)
                  const entry = ds.getEntry(key)
                  const today = ds.isToday(day)
                  const isBaseline = ds.isBaselineDate(key)
                  const appointment = clientAppointments.appointmentsByDate.get(key)
                  const isEditable =
                    canEdit &&
                    (isBaseline
                      ? !baselinesNeedingSetup.has(key)
                      : canChangeDataCollection(appointment) && canCollect(key))
                  const value = entry.intervals[idx] ?? null
                  // Un día con menos intervalos que el máximo no usa las filas sobrantes
                  const outOfRange = idx >= entry.numberOfIntervals
                  return (
                    <div key={key} className={cn(
                      "flex items-center justify-center px-2 py-2",
                      isBaseline && "bg-red-50/60",
                      today && !isBaseline && "bg-[#037ECC]/3",
                      (!isEditable || outOfRange) && "opacity-30",
                      isEditable && !isBaseline && "bg-emerald-100/60",
                    )}>
                      <button
                        type="button"
                        disabled={!isEditable || outOfRange}
                        onClick={() => ds.toggleInterval(key, idx)}
                        className={cn(
                          "flex h-8 w-10 items-center justify-center rounded-lg border text-sm font-bold transition-all",
                          value === "+" && "border-emerald-300 bg-emerald-50 text-emerald-600",
                          value === "-" && "border-red-300 bg-red-50 text-red-500",
                          value === null && "border-slate-200 bg-slate-50/60 text-slate-300",
                          isEditable && "hover:shadow-sm cursor-pointer",
                          !isEditable && "cursor-not-allowed",
                        )}
                      >
                        {value ?? "·"}
                      </button>
                    </div>
                  )
                })}
              </div>
            ))}

            {/* Row: Daily Average (%) */}
            <div className="grid border-b border-slate-100 bg-slate-50/40" style={{ gridTemplateColumns: gridCols }}>
              <RowLabel icon={<BarChart3 className="h-4 w-4 text-indigo-500" />} title="Daily average" badge="%" badgeColor="blue" />
              {hasBaselineDays && <div className="border-r border-slate-100 bg-red-50/20" />}
              {displayDays.map((day) => {
                const key = getDateKey(day)
                const entry = ds.getEntry(key)
                const today = ds.isToday(day)
                const isBaseline = ds.isBaselineDate(key)
                const calcPct = calculateIntervalPercentage(entry)
                // Día de baseline: el porcentaje escrito por el analista; si no hay, el calculado con los intervalos
                const stored = isBaseline ? ds.storedPercentFor(key, entry ? entry.intervals.filter((v) => v === "+").length : null) : null
                const pct = stored ?? calcPct
                return (
                  <div key={key} className={cn("flex items-center justify-center px-2 py-3", isBaseline && "bg-red-50/60", today && !isBaseline && "bg-[#037ECC]/3")}>
                    {pct !== null ? (
                      <span className="text-sm font-bold text-indigo-600 tabular-nums">{pct}</span>
                    ) : (
                      <span className="text-xs text-slate-300">—</span>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Row: Initials (provider of the session, read-only) */}
            <ProviderInitialsRow
              gridCols={gridCols}
              days={displayDays}
              withBaselineToggle={hasBaselineDays}
              isBaselineDate={ds.isBaselineDate}
              isToday={ds.isToday}
              initialsFor={(key) => initialsByDate.get(key)}
              canClearDay={canClearDay}
              onClearDay={clearDay}
            />

            {/* Row: Environmental Changes */}
            <div className="grid" style={{ gridTemplateColumns: gridCols }}>
              <RowLabel icon={<FileText className="h-4 w-4 text-teal-500" />} title="Environmental changes" badge="Affects Chart Phase Lines" badgeColor="teal" />
              {hasBaselineDays && <div className="border-r border-slate-100 bg-red-50/20" />}
              {displayDays.map((day) => {
                const key = getDateKey(day)
                const entry = ds.getEntry(key)
                const today = ds.isToday(day)
                const isBaseline = ds.isBaselineDate(key)
                const noteAppt = clientAppointments.appointmentsByDate.get(key)
                const isNoteEditable = canEdit && (isBaseline || (canChangeDataCollection(noteAppt) && canCollect(key)))
                return (
                  <div key={key} className={cn("flex items-center justify-center px-2 py-3", isBaseline && "bg-red-50/60", today && !isBaseline && "bg-[#037ECC]/3")}>
                    <NoteButton value={entry.environmentalNote} onChange={(v) => ds.setNote(key, v)} dateLabel={format(day, "MMM dd")} disabled={!isNoteEditable} />
                  </div>
                )
              })}
            </div>
          </div>
      </DatasheetGridFrame>

      {/* Save Bars */}
      <AnimatePresence>
        {ds.hasBaselineChanges && (
          <SaveBar label="Unsaved baseline changes" sublabel="You have modified baseline values" saveLabel="Save Baseline" saveState={baselineSaveState} onSave={handleSaveBaseline} onDiscard={ds.resetBaseline} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {ds.hasDcChanges && (
          <SaveBar label="Unsaved data collection changes" sublabel="You have modified interval values" saveLabel="Save Data Collection" saveState={dcSaveState} onSave={handleSaveDcValues} onDiscard={ds.resetDcValues} accentColor="emerald" />
        )}
      </AnimatePresence>

      {/* Chart */}
      <DatasheetChart
        clientId={clientId}
        activeItem={activeItem}
        typeName={categoryTypeName ?? ""}
        dcConfig={dcConfig}
        savedRecords={dcValues.records}
        live={chartLive}
        baselineEdits={chartBaselineEdits}
      />

      {/* Footer */}
      <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white shadow-sm px-5 py-3.5">
        <div className="flex items-center gap-6">
          <div className="flex flex-col">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Weekly Average</span>
            <span className="text-xl font-bold tabular-nums leading-tight bg-linear-to-r from-[#037ECC] to-[#079CFB] bg-clip-text text-transparent">
              {ds.weeklyAveragePercentage === 0 ? "—" : `${ds.weeklyAveragePercentage}%`}
            </span>
          </div>
          <div className="h-9 w-px bg-slate-200" />
          <div className="flex flex-col">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Monthly Average</span>
            <span className="text-xl font-bold tabular-nums leading-tight text-slate-800">
              {ds.monthlyAveragePercentage === 0 ? "—" : `${ds.monthlyAveragePercentage}%`}
            </span>
          </div>
        </div>
        {ds.eventsLoggedCount > 0 && (
          <div className="flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1.5 border border-teal-200/60">
            <FileText className="h-3.5 w-3.5 text-teal-500" />
            <span className="text-xs font-semibold uppercase tracking-wide text-teal-600">{ds.eventsLoggedCount} event{ds.eventsLoggedCount !== 1 ? "s" : ""} logged</span>
          </div>
        )}
      </div>

      {/* Interval Info Footer */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm px-5 py-3.5 space-y-2">
        <p className="text-sm font-semibold text-slate-700">
          {timeSamplingFieldLabels(categoryTypeName).intervalLength}: {intervalLength} {unitLabel}
        </p>
        {hasAnyBaseline && (
          <p className="text-xs text-slate-500">
            Baseline days use their own number of intervals and interval length (shown under each baseline date).
          </p>
        )}
        <p className="text-xs text-slate-500">
          Legend: (−) Non occurrence of event, (+) Occurrence of event
        </p>
      </div>

    </div>
  )
}
