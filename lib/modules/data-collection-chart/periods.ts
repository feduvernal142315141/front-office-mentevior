import {
  endOfDay,
  endOfMonth,
  endOfQuarter,
  endOfWeek,
  endOfYear,
  format,
  startOfMonth,
  startOfQuarter,
  startOfWeek,
  startOfYear,
} from "date-fns"
import { ChartInterval } from "@/lib/modules/service-plans/constants/chart.constants"

export interface ChartPeriod {
  key: string
  label: string
  title: string
}

export function isAggregatedInterval(interval: ChartInterval): boolean {
  return interval !== ChartInterval.DAILY && interval !== ChartInterval.SESSION
}

/** First and last calendar day of the period that holds a date (weeks run Sunday to Saturday) */
export function periodBounds(date: Date, interval: ChartInterval): [Date, Date] {
  switch (interval) {
    case ChartInterval.WEEKLY:
      return [startOfWeek(date, { weekStartsOn: 0 }), endOfWeek(date, { weekStartsOn: 0 })]
    case ChartInterval.MONTHLY:
      return [startOfMonth(date), endOfMonth(date)]
    case ChartInterval.QUARTERLY:
      return [startOfQuarter(date), endOfQuarter(date)]
    case ChartInterval.YEARLY:
      return [startOfYear(date), endOfYear(date)]
    default:
      return [date, endOfDay(date)]
  }
}

/** The column a day belongs to in the given view */
export function resolveChartPeriod(date: Date, interval: ChartInterval, compact = false): ChartPeriod {
  switch (interval) {
    case ChartInterval.WEEKLY: {
      const start = startOfWeek(date, { weekStartsOn: 0 })
      return {
        key: format(start, "yyyy-MM-dd"),
        label: `Wk ${format(start, "MM/dd/yyyy")}`,
        title: `Week of ${format(start, "MMM dd yyyy")}`,
      }
    }
    case ChartInterval.MONTHLY: {
      const label = format(date, "MMM yyyy")
      return { key: format(date, "yyyy-MM"), label, title: label }
    }
    case ChartInterval.QUARTERLY: {
      const quarter = Math.floor(date.getMonth() / 3) + 1
      const label = `Q${quarter} ${date.getFullYear()}`
      return { key: `${date.getFullYear()}-Q${quarter}`, label, title: label }
    }
    case ChartInterval.YEARLY: {
      const label = format(date, "yyyy")
      return { key: label, label, title: label }
    }
    default:
      return {
        key: format(date, "yyyy-MM-dd"),
        label: format(date, compact ? "MM/dd" : "MM/dd/yyyy"),
        title: format(date, "EEEE, MMM dd yyyy"),
      }
  }
}
