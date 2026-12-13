import {
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameYear,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from "date-fns"
import type { DashboardPeriod } from "@/lib/types/dashboard.types"

/** La semana arranca el domingo, como el calendario de citas (práctica en EE. UU.) */
const WEEK_OPTIONS = { weekStartsOn: 0 as const }

const toKey = (date: Date) => format(date, "yyyy-MM-dd")

export function toPeriod(from: Date, to: Date): DashboardPeriod {
  return { startDate: toKey(from), endDate: toKey(to) }
}

export interface PeriodPreset {
  id: "today" | "this-week" | "last-week" | "this-month" | "last-month"
  label: string
  build: (today: Date) => DashboardPeriod
}

export const PERIOD_PRESETS: PeriodPreset[] = [
  {
    id: "today",
    label: "Today",
    build: (today) => toPeriod(today, today),
  },
  {
    id: "this-week",
    label: "This week",
    build: (today) => toPeriod(startOfWeek(today, WEEK_OPTIONS), endOfWeek(today, WEEK_OPTIONS)),
  },
  {
    id: "last-week",
    label: "Last week",
    build: (today) => {
      const last = subWeeks(today, 1)
      return toPeriod(startOfWeek(last, WEEK_OPTIONS), endOfWeek(last, WEEK_OPTIONS))
    },
  },
  {
    id: "this-month",
    label: "This month",
    build: (today) => toPeriod(startOfMonth(today), endOfMonth(today)),
  },
  {
    id: "last-month",
    label: "Last month",
    build: (today) => {
      const last = subMonths(today, 1)
      return toPeriod(startOfMonth(last), endOfMonth(last))
    },
  },
]

function presetById(id: PeriodPreset["id"]): PeriodPreset {
  return PERIOD_PRESETS.find((preset) => preset.id === id)!
}

/** Rango de las tarjetas al abrir el dashboard */
export function defaultPeriod(today = new Date()): DashboardPeriod {
  return presetById("this-week").build(today)
}

/** Solo el día de hoy: el Schedule arranca así (SCRUM-311 punto 3) */
export function todayPeriod(today = new Date()): DashboardPeriod {
  return presetById("today").build(today)
}

export function isSamePeriod(a: DashboardPeriod, b: DashboardPeriod): boolean {
  return a.startDate === b.startDate && a.endDate === b.endDate
}

/** "Dec 7 – Dec 13, 2026" · "Dec 28, 2026 – Jan 3, 2027" · "Dec 8, 2026" */
export function formatPeriod(period: DashboardPeriod): string {
  const from = parseISO(period.startDate)
  const to = parseISO(period.endDate)
  if (isSameDay(from, to)) return format(from, "MMM d, yyyy")
  if (isSameYear(from, to)) return `${format(from, "MMM d")} – ${format(to, "MMM d, yyyy")}`
  return `${format(from, "MMM d, yyyy")} – ${format(to, "MMM d, yyyy")}`
}
