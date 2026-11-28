"use client"

import { useCallback, useState } from "react"
import { endOfYear, format } from "date-fns"
import { ChevronLeft, ChevronRight, ChevronDown, CalendarDays } from "lucide-react"
import { cn } from "@/lib/utils"
import { ChartInterval } from "@/lib/modules/service-plans/constants/chart.constants"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  CHART_RANGE_PRESETS,
  type ChartRangePreset,
} from "./useChartDateRange"

const INTERVAL_OPTIONS: { value: ChartInterval; label: string }[] = [
  { value: ChartInterval.DAILY, label: "Daily" },
  { value: ChartInterval.WEEKLY, label: "Weekly" },
  { value: ChartInterval.MONTHLY, label: "Monthly" },
]

interface ChartDateRangeToolbarProps {
  preset: ChartRangePreset
  rangeLabel: string
  isAtToday: boolean
  interval?: ChartInterval
  presetsDisabled?: boolean
  onPresetChange: (preset: ChartRangePreset) => void
  onIntervalChange?: (interval: ChartInterval) => void
  onPrev: () => void
  onNext: () => void
  onToday: () => void
  /** Choosing a date jumps straight to its window, without stepping with the arrows */
  rangeStart: Date
  rangeEnd: Date
  maxDate: Date
  onDateSelect: (date: Date) => void
  /** Narrow layouts (e.g. session note side panel): wraps and shrinks controls. */
  compact?: boolean
  /** Custom range support */
  customStart?: Date | null
  customEnd?: Date | null
  onCustomRangeChange?: (start: Date, end: Date) => void
}

export function ChartDateRangeToolbar({
  preset,
  rangeLabel,
  isAtToday,
  interval,
  presetsDisabled,
  onPresetChange,
  onIntervalChange,
  onPrev,
  onNext,
  onToday,
  rangeStart,
  rangeEnd,
  maxDate,
  onDateSelect,
  compact = false,
  customStart,
  customEnd,
  onCustomRangeChange,
}: ChartDateRangeToolbarProps) {
  const btn = compact ? "px-2 py-1 text-[11px]" : "px-3 py-1.5 text-xs"
  const isCustom = preset === "Custom"

  return (
    // data-html2canvas-ignore: la barra de rango del gráfico no sale en el PDF exportado
    <div data-html2canvas-ignore className={cn("flex items-center justify-between", compact ? "flex-wrap gap-2" : "flex-wrap gap-3")}>
      {/* Left: Range presets + Interval toggle */}
      <div className={cn("flex flex-wrap items-center", compact ? "gap-1.5" : "gap-2.5")}>
        {/* Range presets */}
        <div className="flex items-center gap-1 rounded-xl bg-slate-100/80 p-1">
          {CHART_RANGE_PRESETS.map((p) => {
            // Monthly shows the whole year, so the range presets don't apply
            const disabled = !!presetsDisabled && p !== "Custom"
            const selected = p === preset && !disabled
            return (
              <button
                key={p}
                type="button"
                disabled={disabled}
                aria-pressed={selected}
                title={disabled ? "Monthly view shows the whole year" : undefined}
                onClick={() => onPresetChange(p)}
                className={cn(
                  btn,
                  "font-semibold rounded-lg transition-all duration-200",
                  selected
                    ? "bg-gradient-to-br from-[#037ECC] to-[#079CFB] text-white shadow-sm"
                    : "text-slate-500 hover:text-slate-700 hover:bg-white/60",
                  disabled && "cursor-not-allowed opacity-40 hover:bg-transparent hover:text-slate-500",
                )}
              >
                {p}
              </button>
            )
          })}
        </div>

        {interval !== undefined && onIntervalChange && (
          <>
            <div className="h-6 w-px bg-slate-200" />
            <div className="flex items-center gap-1 rounded-xl bg-slate-100/80 p-1">
              {INTERVAL_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={opt.value === interval}
                  onClick={() => onIntervalChange(opt.value)}
                  className={cn(
                    btn,
                    "font-semibold rounded-lg transition-all duration-200",
                    opt.value === interval
                      ? "bg-white text-[#037ECC] shadow-sm"
                      : "text-slate-500 hover:text-slate-700 hover:bg-white/60"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Right: Date range display + navigation */}
      <div className="flex flex-wrap items-center gap-2">
        {isCustom && onCustomRangeChange ? (
          <CustomDateRangePicker
            start={customStart ?? null}
            end={customEnd ?? null}
            onChange={onCustomRangeChange}
            compact={compact}
          />
        ) : (
          <>
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous period"
              className={cn(
                "flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-all hover:border-[#037ECC]/30 hover:text-[#037ECC] hover:shadow-sm",
                compact ? "h-7 w-7" : "h-8 w-8",
              )}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <JumpToDatePicker
              label={rangeLabel}
              rangeStart={rangeStart}
              rangeEnd={rangeEnd}
              maxDate={maxDate}
              onSelect={onDateSelect}
              compact={compact}
            />

            <button
              type="button"
              onClick={onNext}
              aria-label="Next period"
              disabled={isAtToday}
              className={cn(
                "flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-all hover:border-[#037ECC]/30 hover:text-[#037ECC] hover:shadow-sm",
                compact ? "h-7 w-7" : "h-8 w-8",
                isAtToday && "opacity-40 cursor-not-allowed hover:border-slate-200 hover:text-slate-500 hover:shadow-none"
              )}
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            {!isAtToday && (
              <button
                type="button"
                onClick={onToday}
                className={cn(
                  btn,
                  "rounded-lg border border-slate-200 bg-white font-semibold text-slate-600 transition-all hover:border-[#037ECC]/30 hover:text-[#037ECC] hover:shadow-sm",
                )}
              >
                Today
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Range label that opens a calendar
// ---------------------------------------------------------------------------

/** Oldest year offered by the month and year dropdowns */
const FIRST_SELECTABLE_MONTH = new Date(2020, 0)

/** The app is in English whatever the browser locale is */
const CALENDAR_FORMATTERS = { formatMonthDropdown: (month: Date) => format(month, "MMM") }

function JumpToDatePicker({
  label,
  rangeStart,
  rangeEnd,
  maxDate,
  onSelect,
  compact,
}: {
  label: string
  rangeStart: Date
  rangeEnd: Date
  maxDate: Date
  onSelect: (date: Date) => void
  compact: boolean
}) {
  const [open, setOpen] = useState(false)
  // The calendar opens on the end of the visible range, never on a month that can't be chosen
  const initialMonth = rangeEnd > maxDate ? maxDate : rangeEnd

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Choose a date. Showing ${label}`}
          className={cn(
            "flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white transition-all hover:border-[#037ECC]/40 hover:shadow-sm",
            open && "border-[#037ECC]/50 ring-2 ring-[#037ECC]/15",
            compact ? "px-2 py-1" : "min-w-0 px-3 py-1.5 sm:min-w-[200px]",
          )}
        >
          <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#037ECC]" />
          <span className={cn("whitespace-nowrap font-medium text-slate-700", compact ? "text-[11px]" : "text-sm")}>
            {label}
          </span>
          <ChevronDown
            className={cn("h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform", open && "rotate-180")}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent className="z-[70] w-auto bg-white p-0" align="end">
        <p className="border-b border-slate-100 px-3 py-2 text-xs text-slate-500">
          Pick a date to jump to its period
        </p>
        <Calendar
          mode="single"
          captionLayout="dropdown"
          startMonth={FIRST_SELECTABLE_MONTH}
          // The whole year stays navigable so weeks keep their seven cells; later days are disabled
          endMonth={endOfYear(maxDate)}
          formatters={CALENDAR_FORMATTERS}
          defaultMonth={initialMonth}
          disabled={{ after: maxDate }}
          // `onDayClick` also fires on an already highlighted day, which `onSelect` would unselect
          onDayClick={(day, modifiers) => {
            if (modifiers.disabled) return
            onSelect(day)
            setOpen(false)
          }}
          modifiers={{ visibleRange: { from: rangeStart, to: rangeEnd } }}
          modifiersClassNames={{ visibleRange: "!bg-[#037ECC]/10 !text-[#037ECC] !font-semibold" }}
          autoFocus
        />
      </PopoverContent>
    </Popover>
  )
}

// ---------------------------------------------------------------------------
// Custom date range picker (two popover calendars)
// ---------------------------------------------------------------------------

function CustomDateRangePicker({
  start,
  end,
  onChange,
  compact,
}: {
  start: Date | null
  end: Date | null
  onChange: (start: Date, end: Date) => void
  compact: boolean
}) {
  const [startOpen, setStartOpen] = useState(false)
  const [endOpen, setEndOpen] = useState(false)

  const handleStartSelect = useCallback((day: Date | undefined) => {
    if (!day) return
    const newEnd = end && day.getTime() <= end.getTime() ? end : day
    onChange(day, newEnd)
    setStartOpen(false)
    if (!end || day.getTime() > end.getTime()) {
      setTimeout(() => setEndOpen(true), 150)
    }
  }, [end, onChange])

  const handleEndSelect = useCallback((day: Date | undefined) => {
    if (!day) return
    const newStart = start && day.getTime() >= start.getTime() ? start : day
    onChange(newStart, day)
    setEndOpen(false)
  }, [start, onChange])

  const sz = compact ? "text-[11px]" : "text-xs"

  const btnCls = cn(
    "flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-sm transition-all hover:border-[#037ECC]/30 hover:shadow-sm",
    compact && "px-2 py-1 text-[11px]",
  )

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Popover open={startOpen} onOpenChange={setStartOpen}>
        <PopoverTrigger asChild>
          <button type="button" className={cn(btnCls, !start && "text-slate-400")}>
            <CalendarDays className="h-3.5 w-3.5 text-[#037ECC] shrink-0" />
            {start ? format(start, "MMM dd, yyyy") : "Start date"}
          </button>
        </PopoverTrigger>
        <PopoverContent className="z-[70] w-auto p-0 bg-white" align="end">
          <Calendar mode="single" captionLayout="dropdown" formatters={CALENDAR_FORMATTERS} startMonth={FIRST_SELECTABLE_MONTH} defaultMonth={start ?? undefined} selected={start ?? undefined} onSelect={handleStartSelect} autoFocus />
        </PopoverContent>
      </Popover>

      <span className="text-slate-400 font-medium text-sm">–</span>

      <Popover open={endOpen} onOpenChange={setEndOpen}>
        <PopoverTrigger asChild>
          <button type="button" className={cn(btnCls, !end && "text-slate-400")}>
            <CalendarDays className="h-3.5 w-3.5 text-[#037ECC] shrink-0" />
            {end ? format(end, "MMM dd, yyyy") : "End date"}
          </button>
        </PopoverTrigger>
        <PopoverContent className="z-[70] w-auto p-0 bg-white" align="end">
          <Calendar mode="single" captionLayout="dropdown" formatters={CALENDAR_FORMATTERS} startMonth={FIRST_SELECTABLE_MONTH} defaultMonth={end ?? undefined} selected={end ?? undefined} onSelect={handleEndSelect} disabled={start ? { before: start } : undefined} autoFocus />
        </PopoverContent>
      </Popover>
    </div>
  )
}
