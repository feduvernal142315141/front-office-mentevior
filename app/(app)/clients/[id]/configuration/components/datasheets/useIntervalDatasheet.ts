import { useCallback, useMemo, useRef, useState } from "react"
import {
  dailyAveragePercentFromIntervals,
  isValidDailyAveragePercent,
  parseDailyAveragePercent,
} from "@/lib/utils/daily-average-percent"
import { addDays, startOfWeek, endOfWeek, startOfMonth, endOfMonth, format, isToday as isTodayFn } from "date-fns"
import type { ClientServicePlanItemBaseline } from "@/lib/types/client-service-plan.types"
import type { UpdateBaselineValueEntry } from "@/lib/modules/client-service-plan/services/client-data-collection.service"
import {
  type IntervalDayEntry,
  type IntervalWeekEntries,
  type IntervalValue,
  createEmptyIntervalDayEntry,
  calculateIntervalPercentage,
  countPositive,
  cycleIntervalValue,
  intervalDayResult,
} from "./interval-datasheet.types"
import { dateKeyWithin, mergeSavedEntries, mergeSavedSnapshot } from "./merge-saved-records"
import { isTreatmentDay } from "@/lib/modules/data-collection-chart/treatment"
import { getDateKey, parseLocalDate, earliestDate } from "./datasheet-utils"
import { commitSavedDates } from "./save-days"

export type RangeMode = "week" | "month" | "custom"

export function useIntervalDatasheet(
  numberOfIntervals: number,
  baselines?: ClientServicePlanItemBaseline[],
  /** First objective's Start date: footer stats only count treatment days */
  treatmentStart: string | null = null,
  /** Oldest day with data saved before treatment: the grid must still reach it */
  earliestDataDate?: Date,
) {
  const [anchorDate, setAnchorDate] = useState(() => new Date())
  const [rangeMode, setRangeMode] = useState<RangeMode>("week")
  const [entries, setEntries] = useState<IntervalWeekEntries>({})

  // Snapshot tracking for dirty detection
  const [originalDcEntries, setOriginalDcEntries] = useState<IntervalWeekEntries>({})

  // Baseline date set
  const baselineDateKeys = useMemo(() => {
    if (!baselines || baselines.length === 0) return new Set<string>()
    return new Set(
      baselines.filter((b) => b.date).map((b) => getDateKey(parseLocalDate(b.date)))
    )
  }, [baselines])

  // Cada día de baseline calcula con su propia cantidad de intervalos; el resto usa la del Type
  const baselineCountByDate = useMemo(() => {
    const map = new Map<string, number>()
    for (const b of baselines ?? []) {
      if (!b.date) continue
      const own = b.suggestedNumberOfRecordings
      if (own != null && own > 0) map.set(getDateKey(parseLocalDate(b.date)), own)
    }
    return map
  }, [baselines])
  const baselineByDateKey = useMemo(() => {
    const map = new Map<string, ClientServicePlanItemBaseline>()
    for (const bl of baselines ?? []) {
      if (bl.date) map.set(getDateKey(parseLocalDate(bl.date)), bl)
    }
    return map
  }, [baselines])

  // Cantidad de "+" de un día de baseline. Si hay conteo registrado, ese conteo manda. Si el día
  // solo tiene Daily Average % manual (sin conteo), se dibuja su equivalente visual (40% de 10 = 4 "+")
  // sin guardarlo como conteo. Un día sin nada no tiene "+".
  const positiveFor = useCallback((bl: ClientServicePlanItemBaseline, dayCount: number) => {
    if (bl.value != null) return Math.min(bl.value, dayCount)
    const pct = parseDailyAveragePercent(bl.dailyAveragePercent)
    if (pct === null) return 0
    return Math.min(dayCount, Math.max(0, Math.round((pct / 100) * dayCount)))
  }, [])
  // Día de baseline con algo que mostrar: conteo registrado o porcentaje manual válido
  const hasBaselineResult = useCallback(
    (bl: ClientServicePlanItemBaseline) => bl.value != null || isValidDailyAveragePercent(bl.dailyAveragePercent),
    [],
  )
  const countFor = useCallback(
    (dateKey: string) => baselineCountByDate.get(dateKey) ?? numberOfIntervals,
    [baselineCountByDate, numberOfIntervals],
  )
  // Solo define cuántas filas se dibujan; no toca el cálculo de cada día
  const maxIntervals = useMemo(
    () => Math.max(numberOfIntervals, ...baselineCountByDate.values()),
    [numberOfIntervals, baselineCountByDate],
  )

  // Original baseline entries for dirty detection
  const [originalBaselineEntries, setOriginalBaselineEntries] = useState<IntervalWeekEntries>({})

  // Seed baselines
  const seededBaselineRef = useRef<string | null>(null)
  useMemo(() => {
    if (!baselines || baselines.length === 0) return
    const fp = baselines.map((b) => `${b.id}:${b.value}:${b.suggestedNumberOfRecordings ?? ""}:${b.dailyAveragePercent ?? ""}`).join(",")
    if (seededBaselineRef.current === fp) return
    seededBaselineRef.current = fp

    setEntries((prev) => {
      const next = { ...prev }
      for (const bl of baselines) {
        // Día sin registrar (sin conteo ni porcentaje): no tiene intervalos marcados
        if (!bl.date || !hasBaselineResult(bl)) continue
        const key = getDateKey(parseLocalDate(bl.date))
        const dayCount = countFor(key)
        const existing = next[key] ?? createEmptyIntervalDayEntry(dayCount)
        // Baseline value = count of positive intervals
        const positiveCount = positiveFor(bl, dayCount)
        const intervals: IntervalValue[] = Array.from({ length: dayCount }, (_, i) =>
          i < positiveCount ? "+" : "-"
        )
        next[key] = { ...existing, intervals, numberOfIntervals: dayCount }
      }
      return next
    })

    const baselineSnapshot: IntervalWeekEntries = {}
    for (const bl of baselines) {
      if (!bl.date || !hasBaselineResult(bl)) continue
      const key = getDateKey(parseLocalDate(bl.date))
      const dayCount = countFor(key)
      const positiveCount = positiveFor(bl, dayCount)
      const intervals: IntervalValue[] = Array.from({ length: dayCount }, (_, i) =>
        i < positiveCount ? "+" : "-"
      )
      baselineSnapshot[key] = createEmptyIntervalDayEntry(dayCount)
      baselineSnapshot[key].intervals = intervals
    }
    setOriginalBaselineEntries(baselineSnapshot)
  }, [baselines, numberOfIntervals, countFor, positiveFor, hasBaselineResult])

  // Min date (first baseline)
  // First navigable day: the earliest baseline, or older data saved before treatment (SCRUM-312)
  const minDate = useMemo(
    () => earliestDate(...(baselines ?? []).filter((b) => b.date).map((b) => parseLocalDate(b.date)), earliestDataDate),
    [baselines, earliestDataDate],
  )

  // Date range
  const dateRange = useMemo(() => {
    if (rangeMode === "week") {
      const start = startOfWeek(anchorDate, { weekStartsOn: 0 })
      const end = endOfWeek(anchorDate, { weekStartsOn: 0 })
      return { start, end }
    }
    return { start: startOfMonth(anchorDate), end: endOfMonth(anchorDate) }
  }, [anchorDate, rangeMode])

  const rangeDays = useMemo(() => {
    const days: Date[] = []
    let cursor = new Date(dateRange.start)
    while (cursor <= dateRange.end) {
      days.push(new Date(cursor))
      cursor = addDays(cursor, 1)
    }
    return days
  }, [dateRange])

  const weekDays = useMemo(() => {
    const start = startOfWeek(anchorDate, { weekStartsOn: 0 })
    return Array.from({ length: 7 }, (_, i) => addDays(start, i))
  }, [anchorDate])

  // Labels
  const periodLabel = useMemo(() => {
    return `${format(dateRange.start, "MMM dd")} – ${format(dateRange.end, "MMM dd, yyyy")}`
  }, [dateRange])

  const monthYearLabel = useMemo(() => format(anchorDate, "MMMM yyyy"), [anchorDate])

  // Navigation
  const canGoPrev = useMemo(() => {
    if (!minDate) return true
    return dateRange.start > minDate
  }, [dateRange.start, minDate])

  const goToPrev = useCallback(() => {
    setAnchorDate((d) => rangeMode === "month" ? new Date(d.getFullYear(), d.getMonth() - 1, 1) : addDays(d, -7))
  }, [rangeMode])

  const goToNext = useCallback(() => {
    setAnchorDate((d) => rangeMode === "month" ? new Date(d.getFullYear(), d.getMonth() + 1, 1) : addDays(d, 7))
  }, [rangeMode])

  const goToToday = useCallback(() => setAnchorDate(new Date()), [])
  const goToDate = useCallback((date: Date) => setAnchorDate(date), [])

  const changeMode = useCallback((mode: RangeMode) => setRangeMode(mode), [])

  const setRange = useCallback((start: Date, end: Date) => {
    setAnchorDate(start)
    setRangeMode("custom")
  }, [])

  // Entry access
  const getEntry = useCallback((dateKey: string): IntervalDayEntry => {
    return entries[dateKey] ?? createEmptyIntervalDayEntry(countFor(dateKey))
  }, [entries, countFor])

  const isToday = useCallback((day: Date) => isTodayFn(day), [])
  // Porcentaje escrito por el analista de un día de baseline, tal cual (coma o punto). Se muestra
  // mientras los "+" no difieran del conteo que representa; si el analista los cambia, se muestra el calculado.
  // `positives` es null cuando el día no tiene celdas cargadas.
  const storedPercentFor = useCallback((dateKey: string, positives: number | null): string | null => {
    const bl = baselineByDateKey.get(dateKey)
    if (!bl) return null
    const stored = (bl.dailyAveragePercent ?? "").trim()
    if (!isValidDailyAveragePercent(stored)) return null
    if (positives === null) return stored
    return positives === positiveFor(bl, countFor(dateKey)) ? stored : null
  }, [baselineByDateKey, countFor, positiveFor])
  const isBaselineDate = useCallback((dateKey: string) => baselineDateKeys.has(dateKey), [baselineDateKeys])

  // Entry mutations
  const toggleInterval = useCallback((dateKey: string, index: number) => {
    setEntries((prev) => {
      const entry = prev[dateKey] ?? createEmptyIntervalDayEntry(countFor(dateKey))
      if (index >= entry.numberOfIntervals) return prev
      const intervals = [...entry.intervals]
      intervals[index] = cycleIntervalValue(intervals[index])
      return { ...prev, [dateKey]: { ...entry, intervals } }
    })
  }, [countFor])

  const setInitials = useCallback((dateKey: string, value: string) => {
    setEntries((prev) => {
      const entry = prev[dateKey] ?? createEmptyIntervalDayEntry(countFor(dateKey))
      return { ...prev, [dateKey]: { ...entry, initials: value.toUpperCase().slice(0, 3) } }
    })
  }, [countFor])

  const setNote = useCallback((dateKey: string, value: string) => {
    setEntries((prev) => {
      const entry = prev[dateKey] ?? createEmptyIntervalDayEntry(countFor(dateKey))
      return { ...prev, [dateKey]: { ...entry, environmentalNote: value } }
    })
  }, [countFor])

  // Read through a ref so seeding doesn't depend on (and re-run after) every saved snapshot
  const originalDcRef = useRef(originalDcEntries)
  originalDcRef.current = originalDcEntries

  // Seed DC records from API; dates outside this load and unsaved edits are left as they are
  const seedDcRecords = useCallback((records: { dateKey: string; value: number; environmentalChange?: string | null }[], loadedRange?: { startDate: string; endDate: string } | null) => {
    const inRange = dateKeyWithin(loadedRange)
    const isLoadedDate = inRange ? (key: string) => inRange(key) && !baselineDateKeys.has(key) : undefined
    const loaded: IntervalWeekEntries = {}
    for (const rec of records) {
      if (baselineDateKeys.has(rec.dateKey)) continue
      const positiveCount = Math.min(rec.value, numberOfIntervals)
      const entry = createEmptyIntervalDayEntry(numberOfIntervals)
      entry.intervals = Array.from({ length: numberOfIntervals }, (_, i): IntervalValue =>
        i < positiveCount ? "+" : "-"
      )
      entry.environmentalNote = rec.environmentalChange ?? ""
      loaded[rec.dateKey] = entry
    }
    const saved = originalDcRef.current
    setEntries((current) =>
      mergeSavedEntries({
        current,
        saved,
        loaded,
        isLoadedDate,
        isSame: (a, b) =>
          intervalDayResult(a) === intervalDayResult(b) &&
          (a?.environmentalNote ?? "") === (b?.environmentalNote ?? ""),
      }),
    )
    setOriginalDcEntries((previous) => mergeSavedSnapshot({ saved: previous, loaded, isLoadedDate }))
  }, [numberOfIntervals, baselineDateKeys])

  // Dirty detection
  const hasBaselineChanges = useMemo(() => {
    for (const key of baselineDateKeys) {
      const current = entries[key]
      const original = originalBaselineEntries[key]
      if (!current && !original) continue
      // By result, not by "+": a new baseline day scored all "−" (0 %) is a change too
      if (intervalDayResult(current) !== intervalDayResult(original)) return true
    }
    return false
  }, [entries, originalBaselineEntries, baselineDateKeys])

  const hasDcChanges = useMemo(() => {
    const allKeys = new Set([...Object.keys(entries), ...Object.keys(originalDcEntries)])
    for (const key of allKeys) {
      if (baselineDateKeys.has(key)) continue
      const current = entries[key]
      const original = originalDcEntries[key]
      // A day scored all "−" is a 0 % session and must be savable, not "no data"
      if (intervalDayResult(current) !== intervalDayResult(original)) return true
      if ((current?.environmentalNote ?? "") !== (original?.environmentalNote ?? "")) return true
    }
    return false
  }, [entries, originalDcEntries, baselineDateKeys])

  const getChangedBaselines = useCallback(() => {
    const changed: UpdateBaselineValueEntry[] = []
    if (!baselines) return changed
    for (const bl of baselines) {
      if (!bl.date) continue
      const key = getDateKey(parseLocalDate(bl.date))
      const current = entries[key]
      if (!current) continue
      const currentCount = countPositive(current)
      const dayCount = countFor(key)
      // A day without a result that now has scored intervals is new data even at 0 "+"
      const countChanged = hasBaselineResult(bl)
        ? currentCount !== positiveFor(bl, dayCount)
        : intervalDayResult(current) !== null
      // A note edited in the grid is a baseline change too, even when the value stays the same
      const note = current.environmentalNote ?? ""
      const noteChanged = note !== (bl.environmentalChanges ?? "")
      if (!countChanged && !noteChanged) continue
      // Día con Daily Average % manual y sin conteo: /values exige `value` y un null limpiaría el
      // porcentaje, así que la nota no se envía por aquí. Pendiente de contrato con backend.
      if (!countChanged && bl.value == null && isValidDailyAveragePercent(bl.dailyAveragePercent)) continue
      // Al cambiar los "+" se envía también el % que representan (respuesta backend 1.7). Backend lo
      // valida contra el `suggestedNumberOfRecordings` del baseline y rechaza con 422 si no coincide:
      // sin ese número propio no se envía y backend lo recalcula al cambiar `value`.
      const ownIntervals = baselineCountByDate.get(key)
      const recalculatedPercent =
        countChanged && ownIntervals !== undefined ? dailyAveragePercentFromIntervals(currentCount, ownIntervals) : null
      changed.push({
        id: bl.id,
        // Día sin registrar que sólo cambió de nota: null no registra un cero
        value: !countChanged && bl.value == null ? null : currentCount,
        ...(recalculatedPercent !== null ? { dailyAveragePercent: recalculatedPercent } : {}),
        environmentalChanges: note.trim() || null,
      })
    }
    return changed
  }, [entries, baselines, countFor, positiveFor, hasBaselineResult, baselineCountByDate])

  const getChangedDcDateKeys = useCallback(() => {
    const changed: string[] = []
    const allKeys = new Set([...Object.keys(entries), ...Object.keys(originalDcEntries)])
    for (const key of allKeys) {
      if (baselineDateKeys.has(key)) continue
      const current = entries[key]
      const original = originalDcEntries[key]
      const noteChanged = (current?.environmentalNote ?? "") !== (original?.environmentalNote ?? "")
      if (intervalDayResult(current) !== intervalDayResult(original) || noteChanged) changed.push(key)
    }
    return changed
  }, [entries, originalDcEntries, baselineDateKeys])

  const commitBaseline = useCallback(() => {
    const snapshot: IntervalWeekEntries = {}
    for (const key of baselineDateKeys) {
      if (entries[key]) snapshot[key] = { ...entries[key], intervals: [...entries[key].intervals] }
    }
    setOriginalBaselineEntries(snapshot)
  }, [entries, baselineDateKeys])

  const commitDcValues = useCallback((dateKeys?: string[]) => {
    const snapshot: IntervalWeekEntries = {}
    for (const [key, entry] of Object.entries(entries)) {
      if (!baselineDateKeys.has(key)) {
        snapshot[key] = { ...entry, intervals: [...entry.intervals] }
      }
    }
    // With dates, only those were saved; the rest keeps looking unsaved
    if (dateKeys) setOriginalDcEntries((previous) => commitSavedDates(previous, snapshot, dateKeys))
    else setOriginalDcEntries(snapshot)
  }, [entries, baselineDateKeys])

  const resetBaseline = useCallback(() => {
    setEntries((prev) => {
      const next = { ...prev }
      for (const key of baselineDateKeys) {
        if (originalBaselineEntries[key]) {
          next[key] = { ...originalBaselineEntries[key], intervals: [...originalBaselineEntries[key].intervals] }
        }
      }
      return next
    })
  }, [originalBaselineEntries, baselineDateKeys])

  const resetDcValues = useCallback(() => {
    setEntries((prev) => {
      const next = { ...prev }
      for (const key of Object.keys(next)) {
        if (baselineDateKeys.has(key)) continue
        if (originalDcEntries[key]) {
          next[key] = { ...originalDcEntries[key], intervals: [...originalDcEntries[key].intervals] }
        } else {
          delete next[key]
        }
      }
      return next
    })
  }, [originalDcEntries, baselineDateKeys])

  // Stats
  const weeklyAveragePercentage = useMemo(() => {
    const percentages: number[] = []
    for (const day of rangeDays) {
      const key = getDateKey(day)
      const entry = entries[key]
      if (!entry || !isTreatmentDay(key, treatmentStart)) continue
      const pct = calculateIntervalPercentage(entry)
      if (pct !== null) percentages.push(pct)
    }
    return percentages.length > 0 ? Math.round(percentages.reduce((a, b) => a + b, 0) / percentages.length) : 0
  }, [entries, rangeDays, treatmentStart])

  const monthlyAveragePercentage = useMemo(() => {
    const monthStart = startOfMonth(anchorDate)
    const monthEnd = endOfMonth(anchorDate)
    const percentages: number[] = []
    let cursor = new Date(monthStart)
    while (cursor <= monthEnd) {
      const key = getDateKey(cursor)
      const entry = entries[key]
      if (entry && isTreatmentDay(key, treatmentStart)) {
        const pct = calculateIntervalPercentage(entry)
        if (pct !== null) percentages.push(pct)
      }
      cursor = addDays(cursor, 1)
    }
    return percentages.length > 0 ? Math.round(percentages.reduce((a, b) => a + b, 0) / percentages.length) : 0
  }, [entries, anchorDate, treatmentStart])

  const staffAvatars = useMemo(() => {
    const set = new Set<string>()
    for (const day of rangeDays) {
      const key = getDateKey(day)
      const entry = entries[key]
      if (entry?.initials) set.add(entry.initials)
    }
    return Array.from(set)
  }, [entries, rangeDays])

  const eventsLoggedCount = useMemo(() => {
    let count = 0
    for (const day of rangeDays) {
      const key = getDateKey(day)
      const entry = entries[key]
      if (entry?.environmentalNote?.trim()) count++
    }
    return count
  }, [entries, rangeDays])

  return {
    // Range
    rangeMode, dateRange, rangeDays, weekDays, anchorDate,
    periodLabel, monthYearLabel,
    minDate, canGoPrev,
    // Navigation
    goToPrev, goToNext, goToToday, goToDate, changeMode, setRange,
    // Entries
    entries, getEntry, toggleInterval, setInitials, setNote,
    // Checks
    isToday, isBaselineDate, storedPercentFor, hasBaselineResult,
    // DC seeding
    seedDcRecords,
    // Dirty tracking
    hasBaselineChanges, hasDcChanges,
    getChangedBaselines, getChangedDcDateKeys,
    maxIntervals, baselineCountByDate,
    commitBaseline, commitDcValues,
    resetBaseline, resetDcValues,
    // Stats
    weeklyAveragePercentage, monthlyAveragePercentage,
    staffAvatars, staffCount: staffAvatars.length,
    eventsLoggedCount,
  }
}
