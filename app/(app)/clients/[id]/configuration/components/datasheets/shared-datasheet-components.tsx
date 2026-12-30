"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  CalendarDays, ChevronLeft, ChevronRight, FileText,
  Plus, Save, RotateCcw, Loader2, Check,
  CalendarRange, ChevronDown, ChevronUp, Eraser, Info, User,
} from "lucide-react"
import { addDays, format, startOfWeek } from "date-fns"
import { AnimatePresence, motion } from "framer-motion"
import { cn } from "@/lib/utils"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { TREATMENT_NOT_STARTED_MESSAGE } from "@/lib/modules/data-collection-chart/treatment"
import type { RangeMode } from "./useFrequencyDatasheet"
import { getDateKey } from "./datasheet-utils"

// ─── Premium Header ──────────────────────────────────────────────────────────

const MODE_OPTIONS: { value: RangeMode; label: string }[] = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "custom", label: "Custom" },
]

export function DatasheetHeader({
  rangeMode,
  periodLabel,
  monthYearLabel,
  dateRange,
  staffAvatars,
  staffCount,
  minDate,
  canGoPrev,
  onPrev,
  onNext,
  onToday,
  onChangeMode,
  onGoToDate,
  onSetRange,
}: {
  rangeMode: RangeMode
  periodLabel: string
  monthYearLabel: string
  dateRange: { start: Date; end: Date }
  staffAvatars: string[]
  staffCount: number
  minDate?: Date
  canGoPrev: boolean
  onPrev: () => void
  onNext: () => void
  onToday: () => void
  onChangeMode: (mode: RangeMode) => void
  onGoToDate: (date: Date) => void
  onSetRange: (start: Date, end: Date) => void
}) {
  const [calendarOpen, setCalendarOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const handleOpenChange = useCallback((open: boolean) => {
    setCalendarOpen(open)
    if (open) {
      requestAnimationFrame(() => {
        triggerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
      })
    }
  }, [])
  const [selectedDay, setSelectedDay] = useState<Date | undefined>(undefined)

  const selectedWeekRange = useMemo(() => {
    if (!selectedDay) return null
    const weekStart = startOfWeek(selectedDay, { weekStartsOn: 0 })
    const weekEnd = addDays(weekStart, 6)
    return { start: weekStart, end: weekEnd }
  }, [selectedDay])

  const handleCalendarSelect = useCallback(
    (day: Date | undefined) => {
      if (!day) return
      setSelectedDay(day)
    },
    [],
  )

  const handleApplyRange = useCallback(() => {
    if (!selectedDay) return
    onGoToDate(selectedDay)
    onChangeMode("week")
    setCalendarOpen(false)
    setSelectedDay(undefined)
  }, [selectedDay, onGoToDate, onChangeMode])

  const handleQuickMonth = useCallback(
    (date: Date) => {
      onGoToDate(date)
      onChangeMode("month")
      setCalendarOpen(false)
    },
    [onGoToDate, onChangeMode],
  )

  const handleQuickWeek = useCallback(
    (date: Date) => {
      onGoToDate(date)
      onChangeMode("week")
      setCalendarOpen(false)
    },
    [onGoToDate, onChangeMode],
  )

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="flex items-center justify-between px-5 py-3.5">
        <div className="flex items-center gap-2">
          {/* data-html2canvas-ignore: los controles de navegación no salen en el PDF exportado */}
          <div data-html2canvas-ignore className="flex items-center gap-0.5 rounded-xl bg-slate-100/80 p-1">
            {MODE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeMode(opt.value === "custom" ? rangeMode : opt.value)}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200",
                  rangeMode === opt.value
                    ? "bg-white text-[#037ECC] shadow-sm"
                    : "text-slate-500 hover:text-slate-700",
                  opt.value === "custom" && "hidden",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div data-html2canvas-ignore className="h-6 w-px bg-slate-200" />
          <CalendarDays className="h-4.5 w-4.5 text-[#037ECC]" />
          <span className="text-base font-bold text-slate-800">{monthYearLabel}</span>
        </div>

        <div data-html2canvas-ignore className="flex items-center gap-2">
          <button type="button" onClick={onPrev} disabled={!canGoPrev}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-all hover:border-[#037ECC]/30 hover:text-[#037ECC] hover:shadow-sm disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:border-slate-200 disabled:hover:text-slate-500 disabled:hover:shadow-none">
            <ChevronLeft className="h-4 w-4" />
          </button>

          <Popover open={calendarOpen} onOpenChange={handleOpenChange}>
            <PopoverTrigger asChild>
              <button
                ref={triggerRef}
                type="button"
                className={cn(
                  "flex items-center gap-2 rounded-xl border px-4 py-1.5 text-sm font-medium transition-all",
                  calendarOpen
                    ? "border-[#037ECC]/40 bg-[#037ECC]/5 text-[#037ECC] shadow-sm ring-2 ring-[#037ECC]/10"
                    : "border-slate-200 bg-white text-slate-600 hover:border-[#037ECC]/30 hover:text-[#037ECC] hover:shadow-sm"
                )}
              >
                <CalendarRange className="h-3.5 w-3.5" />
                <span>Period: {periodLabel}</span>
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0 bg-white border border-slate-200 shadow-2xl rounded-2xl z-[100]" align="center" sideOffset={8}>
              <div className="p-5 space-y-4">
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Quick select</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { label: "This week", getDate: () => new Date(), handler: handleQuickWeek },
                      { label: "This month", getDate: () => new Date(), handler: handleQuickMonth },
                      { label: "Last month", getDate: () => { const d = new Date(); d.setMonth(d.getMonth() - 1); return d }, handler: handleQuickMonth },
                      { label: "First week of year", getDate: () => new Date(new Date().getFullYear(), 0, 1), handler: handleQuickWeek },
                    ].map(({ label, getDate, handler }) => {
                      const target = getDate()
                      const isBlocked = !!minDate && target < minDate
                      return (
                        <button key={label} type="button" onClick={() => handler(target)} disabled={isBlocked}
                          className="px-3 py-2 text-xs font-medium text-slate-600 rounded-lg border border-slate-200 bg-white hover:bg-[#037ECC]/5 hover:border-[#037ECC]/30 hover:text-[#037ECC] transition-all disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:border-slate-200 disabled:hover:text-slate-600">
                          {label}
                        </button>
                      )
                    })}
                  </div>
                </div>
                <div className="h-px bg-slate-200" />
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Select a week</p>
                  <p className="text-[11px] text-slate-400">Click any day to select its full week (Mon – Sun)</p>
                  <Calendar
                    mode="single"
                    captionLayout="dropdown"
                    selected={selectedDay}
                    onSelect={handleCalendarSelect}
                    numberOfMonths={1}
                    fromYear={2020}
                    toYear={2030}
                    disabled={minDate ? { before: minDate } : undefined}
                    fromDate={minDate}
                    modifiers={selectedWeekRange ? { weekHighlight: { from: selectedWeekRange.start, to: selectedWeekRange.end } } : undefined}
                    modifiersClassNames={{ weekHighlight: "!bg-[#037ECC]/10 !text-[#037ECC] !font-semibold" }}
                  />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <div className="text-xs text-slate-500">
                    {selectedWeekRange
                      ? `${format(selectedWeekRange.start, "MMM dd")} – ${format(selectedWeekRange.end, "MMM dd, yyyy")}`
                      : "No week selected"}
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyRange}
                    disabled={!selectedDay}
                    className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#037ECC] to-[#079CFB] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Check className="h-3 w-3" />
                    Apply
                  </button>
                </div>
              </div>
            </PopoverContent>
          </Popover>

          <button type="button" onClick={onNext}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-all hover:border-[#037ECC]/30 hover:text-[#037ECC] hover:shadow-sm">
            <ChevronRight className="h-4 w-4" />
          </button>

          <button type="button" onClick={onToday}
            className="ml-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition-all hover:border-[#037ECC]/30 hover:text-[#037ECC] hover:shadow-sm">
            Today
          </button>
        </div>

        <div className="flex items-center gap-2">
          {staffAvatars.length > 0 && (
            <div className="flex -space-x-1.5">
              {staffAvatars.map((initials) => (
                <div key={initials} className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#037ECC] to-[#079CFB] text-[10px] font-bold text-white ring-2 ring-white" title={initials}>
                  {initials}
                </div>
              ))}
            </div>
          )}
          {staffCount > 0 && <span className="text-xs font-medium text-slate-500">{staffCount} Staff Recording</span>}
        </div>
      </div>
    </div>
  )
}

// ─── Shared sub-components ───────────────────────────────────────────────────

export function NoteButton({ value, onChange, dateLabel, disabled }: { value: string; onChange: (v: string) => void; dateLabel: string; disabled?: boolean }) {
  const hasNote = value.trim().length > 0
  return (
    <Popover>
      <PopoverTrigger asChild disabled={disabled}>
        <button
          type="button"
          disabled={disabled}
          className={cn(
            "relative flex items-center justify-center rounded-xl border transition-all",
            disabled
              ? "h-9 w-full border-slate-200 bg-slate-50/60 text-slate-300 cursor-not-allowed opacity-30"
              : hasNote
                ? "h-9 w-full border-teal-200 bg-teal-50/80 text-teal-600 hover:border-teal-300 hover:bg-teal-50"
                : "h-9 w-full border-slate-200 bg-slate-50/60 text-slate-400 hover:border-slate-300 hover:bg-white hover:text-slate-500",
          )}
        >
          {hasNote ? (
            <>
              <FileText className="h-3.5 w-3.5 shrink-0" />
              <div className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-teal-500 ring-2 ring-white" />
            </>
          ) : (
            <Plus className="h-3.5 w-3.5" />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0 bg-white border border-slate-200 shadow-xl rounded-xl z-[100]" align="center" sideOffset={6}>
        <div className="p-3 space-y-2">
          <div className="flex items-center gap-2">
            <FileText className="h-3.5 w-3.5 text-teal-500" />
            <span className="text-xs font-semibold text-slate-700">{dateLabel}</span>
          </div>
          <textarea
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Add environmental note..."
            rows={3}
            className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-700 placeholder:text-slate-400 outline-none focus:border-[#037ECC] focus:ring-2 focus:ring-[#037ECC]/15 transition-all resize-none"
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}

// ─── Grid frame ─────────────────────────────────────────────────────────────

/**
 * Marco de la grilla del datasheet: por defecto tiene un alto máximo con scroll interno y,
 * cuando el contenido no cabe, un botón abajo para expandirla completa con un click.
 */
export function DatasheetGridFrame({ maxHeightClass, children }: { maxHeightClass: string; children: React.ReactNode }) {
  const [expanded, setExpanded] = useState(false)
  const [overflows, setOverflows] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = scrollRef.current
    if (!el || expanded) return
    const check = () => setOverflows(el.scrollHeight > el.clientHeight + 1)
    check()
    const observer = new ResizeObserver(check)
    observer.observe(el)
    if (el.firstElementChild) observer.observe(el.firstElementChild)
    return () => observer.disconnect()
  }, [expanded])

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div ref={scrollRef} className={cn("overflow-x-auto overflow-y-auto", !expanded && maxHeightClass)}>
        {children}
      </div>
      {(overflows || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          data-html2canvas-ignore
          className="flex w-full items-center justify-center gap-1.5 border-t border-slate-100 bg-slate-50/60 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-[#037ECC] transition-colors"
        >
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          {expanded ? "Collapse table" : "Expand table"}
        </button>
      )}
    </div>
  )
}

/**
 * Initials of the provider who collected each day. Read-only: they come from the session's
 * provider (see provider-initials.ts), so every data collection method shows them the same way.
 */
export function ProviderInitialsRow({
  gridCols,
  days,
  withBaselineToggle,
  isBaselineDate,
  isToday,
  initialsFor,
  canClearDay,
  onClearDay,
}: {
  gridCols: string
  days: Date[]
  /** The grid has the collapsible baseline column after the label */
  withBaselineToggle: boolean
  isBaselineDate: (dateKey: string) => boolean
  isToday: (day: Date) => boolean
  initialsFor: (dateKey: string) => { initials: string; name: string } | undefined
  /** A saved session day that can be removed (see clear-day.ts) */
  canClearDay?: (dateKey: string) => boolean
  onClearDay?: (dateKey: string) => void
}) {
  return (
    <div className="grid border-b border-slate-100" style={{ gridTemplateColumns: gridCols }}>
      <RowLabel icon={<User className="h-4 w-4 text-slate-400" />} title="Initials" />
      {withBaselineToggle && <div className="border-r border-slate-100 bg-red-50/20" />}
      {days.map((day) => {
        const key = getDateKey(day)
        const isBaseline = isBaselineDate(key)
        const found = initialsFor(key)
        const clearable = !!onClearDay && !!canClearDay?.(key)
        return (
          <div
            key={key}
            className={cn(
              "flex items-center justify-center gap-1 px-2 py-3",
              isBaseline && "bg-red-50/60",
              isToday(day) && !isBaseline && "bg-[#037ECC]/3",
            )}
          >
            {found ? (
              <span
                className="inline-flex h-7 min-w-9 items-center justify-center rounded-full bg-slate-100 px-2 text-[11px] font-bold text-slate-600"
                title={found.name}
              >
                {found.initials}
              </span>
            ) : (
              <span className="text-xs text-slate-300">—</span>
            )}
            {clearable && (
              <button
                type="button"
                onClick={() => onClearDay?.(key)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
                title="Clear this day's data"
                aria-label={`Clear data for ${format(day, "MMM d")}`}
              >
                <Eraser className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}

export function RowLabel({ icon, title, badge, badgeColor }: { icon: React.ReactNode; title: string; badge?: string; badgeColor?: "blue" | "teal" }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 bg-white border-r border-slate-100 sticky left-0 z-10 shadow-[2px_0_8px_rgba(0,0,0,0.04)]">
      <div className="shrink-0">{icon}</div>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-700 leading-tight">{title}</p>
        {badge && <span className={cn("text-[10px] font-semibold leading-none mt-0.5 inline-block", badgeColor === "blue" && "text-[#037ECC]", badgeColor === "teal" && "text-teal-500")}>{badge}</span>}
      </div>
    </div>
  )
}

/** Marks a day whose last save failed: what it shows is only on screen */
export function NotSavedBadge() {
  return (
    <span className="rounded-full border border-red-200 bg-red-50 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-red-700">
      Not saved
    </span>
  )
}

export function SaveBar({ label, sublabel, saveLabel, saveState, onSave, onDiscard, accentColor }: {
  label: string; sublabel: string; saveLabel: string; saveState: "idle" | "saving" | "success"; onSave: () => void; onDiscard: () => void; accentColor?: "amber" | "emerald"
}) {
  const color = accentColor ?? "amber"
  const borderColor = color === "emerald" ? "border-emerald-300/70" : "border-amber-300/70"
  const shimmerColor = color === "emerald" ? "via-emerald-400" : "via-amber-400"
  const indicatorBg = color === "emerald" ? "bg-emerald-400/20" : "bg-amber-400/20"
  const indicatorInner = color === "emerald" ? "from-emerald-100 to-emerald-50 border-emerald-200/60" : "from-amber-100 to-amber-50 border-amber-200/60"
  const iconColor = color === "emerald" ? "text-emerald-600" : "text-amber-600"

  return (
    <motion.div initial={{ opacity: 0, y: 20, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 20, scale: 0.97 }} transition={{ type: "spring", stiffness: 400, damping: 25 }} className="sticky bottom-4 z-30">
      <div className={cn("relative rounded-2xl border bg-white shadow-[0_8px_32px_rgba(0,0,0,0.12)] overflow-hidden", borderColor)}>
        <div className={cn("absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent to-transparent animate-[shimmer_2s_ease-in-out_infinite]", shimmerColor)} />
        <div className="flex items-center justify-between px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="relative flex h-9 w-9 items-center justify-center">
              <div className={cn("absolute inset-0 rounded-full animate-ping", indicatorBg)} />
              <div className={cn("relative flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br border", indicatorInner)}>
                <Save className={cn("h-4 w-4", iconColor)} />
              </div>
            </div>
            <div><p className="text-sm font-semibold text-slate-800">{label}</p><p className="text-xs text-slate-500">{sublabel}</p></div>
          </div>
          <div className="flex items-center gap-2.5">
            <button type="button" onClick={onDiscard} className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 transition-all hover:border-red-200 hover:bg-red-50 hover:text-red-600 active:scale-[0.97]">
              <RotateCcw className="h-3.5 w-3.5" />Discard
            </button>
            <motion.button type="button" onClick={onSave} disabled={saveState === "saving"}
              animate={saveState === "success" ? { scale: 1 } : { scale: [1, 1.03, 1] }}
              transition={saveState === "success" ? {} : { duration: 2, repeat: Infinity, ease: "easeInOut" }}
              className={cn("flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-semibold text-white transition-all active:scale-[0.97] disabled:opacity-80",
                saveState === "success" ? "bg-gradient-to-r from-emerald-500 to-emerald-400 shadow-[0_4px_14px_rgba(16,185,129,0.4)]" : "bg-gradient-to-r from-[#037ECC] to-[#079CFB] shadow-[0_4px_14px_rgba(3,126,204,0.4)] hover:shadow-[0_6px_20px_rgba(3,126,204,0.5)] hover:brightness-110")}>
              {saveState === "saving" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : saveState === "success" ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
              {saveState === "saving" ? "Saving..." : saveState === "success" ? "Saved!" : saveLabel}
            </motion.button>
          </div>
        </div>
      </div>
    </motion.div>
  )
}

export { AnimatePresence }

// ─── Time-sampling baseline without its own setup ────────────────────────────

/**
 * Older time-sampling baselines have no interval setup of their own. Backend rejects new results
 * for them with a 422 until the setup is saved, so their + / − cells stay locked.
 */
export function BaselineSetupNeededNotice() {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
      <Info className="mt-px h-3.5 w-3.5 shrink-0" />
      <span>
        Some baseline days have no interval setup of their own. Save their number of intervals, interval length
        and unit in the Baselines tab to record + / − on those days.
      </span>
    </div>
  )
}

// ─── Treatment not started ───────────────────────────────────────────────────

/** Shown when the grid has appointments dated before treatment starts: those cells stay locked */
export function TreatmentNotStartedNotice() {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
      <Info className="mt-px h-3.5 w-3.5 shrink-0" />
      <span>{TREATMENT_NOT_STARTED_MESSAGE}</span>
    </div>
  )
}

/** Shown when the grid holds data saved before treatment started: the chart doesn't plot it */
export function PreTreatmentDataNotice() {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
      <Info className="mt-px h-3.5 w-3.5 shrink-0" />
      <span>
        Some data was saved before treatment started (the first STO&apos;s Start date). It is not shown in the
        chart. Review it here and clear it if it doesn&apos;t belong.
      </span>
    </div>
  )
}
