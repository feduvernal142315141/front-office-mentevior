"use client"

import { useState } from "react"
import { parseISO } from "date-fns"
import type { DateRange } from "react-day-picker"
import { CalendarDays, ChevronDown } from "lucide-react"
import type { DashboardPeriod } from "@/lib/types/dashboard.types"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { PERIOD_PRESETS, formatPeriod, isSamePeriod, toPeriod } from "./period"
import { cn } from "@/lib/utils"

interface DateRangeSelectProps {
  value: DashboardPeriod
  onChange: (period: DashboardPeriod) => void
  disabled?: boolean
}

/**
 * Rango de los KPIs de sesiones. Atajos a la izquierda (lo que se usa casi
 * siempre) y un calendario para cualquier otro rango.
 */
export function DateRangeSelect({ value, onChange, disabled }: DateRangeSelectProps) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<DateRange | undefined>()

  const today = new Date()
  const activePreset = PERIOD_PRESETS.find((preset) => isSamePeriod(preset.build(today), value))

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (next) setDraft({ from: parseISO(value.startDate), to: parseISO(value.endDate) })
  }

  const apply = (period: DashboardPeriod) => {
    onChange(period)
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className={cn(
            "inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-sm",
            "transition-colors hover:border-[#037ECC]/40 hover:text-slate-900",
            "focus:outline-none focus-visible:ring-2 focus-visible:ring-[#037ECC]/30",
            "disabled:pointer-events-none disabled:opacity-60",
          )}
          aria-label={`Date range: ${formatPeriod(value)}`}
        >
          <CalendarDays className="h-4 w-4 text-[#037ECC]" aria-hidden />
          <span className="tabular-nums">{formatPeriod(value)}</span>
          <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden />
        </button>
      </PopoverTrigger>

      {/* Fondo explícito: `bg-popover` del componente base no resuelve a un color aquí */}
      <PopoverContent align="end" className="w-auto border-slate-200 bg-white p-0 shadow-lg">
        <div className="flex flex-col sm:flex-row">
          <div className="flex gap-1 overflow-x-auto border-b border-slate-100 p-2 sm:w-36 sm:flex-col sm:border-b-0 sm:border-r">
            {PERIOD_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => apply(preset.build(today))}
                className={cn(
                  "shrink-0 rounded-lg px-3 py-2 text-left text-sm transition-colors",
                  activePreset?.id === preset.id
                    ? "bg-[#037ECC]/10 font-semibold text-[#037ECC]"
                    : "text-slate-600 hover:bg-slate-50",
                )}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="p-2">
            <Calendar
              mode="range"
              numberOfMonths={1}
              selected={draft}
              onSelect={setDraft}
              defaultMonth={draft?.from}
              // Los tokens `primary`/`accent` del calendario base no resuelven a un
              // color en este proyecto: el rango se pinta con la marca
              className={cn(
                "[&_[data-range-middle=true]]:bg-[#037ECC]/10 [&_[data-range-middle=true]]:text-[#025fa0]",
                "[&_[data-range-start=true]]:bg-[#037ECC] [&_[data-range-start=true]]:text-white",
                "[&_[data-range-end=true]]:bg-[#037ECC] [&_[data-range-end=true]]:text-white",
                "[&_[data-selected-single=true]]:bg-[#037ECC] [&_[data-selected-single=true]]:text-white",
              )}
            />
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-2 pt-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-1.5 text-sm text-slate-500 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!draft?.from}
                onClick={() => draft?.from && apply(toPeriod(draft.from, draft.to ?? draft.from))}
                className="rounded-lg bg-[#037ECC] px-3 py-1.5 text-sm font-semibold text-white hover:bg-[#026bb0] disabled:opacity-50"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
