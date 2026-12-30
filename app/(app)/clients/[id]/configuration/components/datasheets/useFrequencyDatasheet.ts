"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  addWeeks,
  addMonths,
  addDays,
  format,
  isToday as isTodayFn,
} from "date-fns"
import {
  type DayEntry,
  type WeekEntries,
  createEmptyDayEntry,
  getDateKey,
  parseLocalDate,
} from "./frequency-datasheet.types"
import { dateKeyWithin, mergeSavedEntries, mergeSavedSnapshot } from "./merge-saved-records"
import type { ClientServicePlanItemBaseline } from "@/lib/types/client-service-plan.types"
import { isTreatmentDay } from "@/lib/modules/data-collection-chart/treatment"
import type { UpdateBaselineValueEntry } from "@/lib/modules/client-service-plan/services/client-data-collection.service"
import { earliestDate } from "./datasheet-utils"
import { commitSavedDates } from "./save-days"

// ─── Range mode types ────────────────────────────────────────────────────────

export type RangeMode = "week" | "month" | "custom"

export interface DateRange {
  start: Date
  end: Date
}

export function useFrequencyDatasheet(
  baselines?: ClientServicePlanItemBaseline[],
  /** First objective's Start date: footer stats only count treatment days */
  treatmentStart: string | null = null,
  /** Oldest day with data saved before treatment: the grid must still reach it */
  earliestDataDate?: Date,
) {
  const [rangeMode, setRangeMode] = useState<RangeMode>("week")
  const [anchor, setAnchor] = useState<Date>(() => new Date())
  const [customRange, setCustomRange] = useState<DateRange | null>(null)
  const [entries, setEntries] = useState<WeekEntries>({})

  // Track which item's baselines we've already seeded to avoid re-seeding on every render
  const seededBaselineRef = useRef<string | null>(null)

  // Seed entries from baseline data when baselines change (new item selected)
  useEffect(() => {
    if (!baselines || baselines.length === 0) {
      seededBaselineRef.current = null
      return
    }

    const fingerprint = baselines.map((b) => b.id).sort().join(",")
    if (seededBaselineRef.current === fingerprint) return
    seededBaselineRef.current = fingerprint

    const seeded: WeekEntries = {}
    for (const bl of baselines) {
      if (!bl.date || bl.value == null) continue
      const d = parseLocalDate(bl.date)
      const key = getDateKey(d)
      seeded[key] = {
        occurrences: bl.value,
        initials: "",
        environmentalNote: bl.environmentalChanges ?? "",
      }
    }
    setEntries(seeded)
  }, [baselines])

  // ─── Earliest baseline date (min navigable date) ─────────────────────────

  // First navigable day: the earliest baseline, or older data saved before treatment (SCRUM-312)
  const minDate = useMemo(
    () => earliestDate(...(baselines ?? []).filter((b) => b.date).map((b) => parseLocalDate(b.date)), earliestDataDate),
    [baselines, earliestDataDate],
  )

  // ─── Computed range based on mode ────────────────────────────────────────

  const dateRange = useMemo<DateRange>(() => {
    if (rangeMode === "custom" && customRange) return customRange
    if (rangeMode === "month") {
      return {
        start: startOfMonth(anchor),
        end: endOfMonth(anchor),
      }
    }
    // week (default)
    return {
      start: startOfWeek(anchor, { weekStartsOn: 0 }),
      end: endOfWeek(anchor, { weekStartsOn: 0 }),
    }
  }, [rangeMode, anchor, customRange])

  const rangeDays = useMemo<Date[]>(() => {
    const all = eachDayOfInterval({ start: dateRange.start, end: dateRange.end })
    // Hide days before the first baseline date
    if (!minDate) return all
    return all.filter((day) => day.getTime() >= minDate.getTime())
  }, [dateRange, minDate])

  // Legacy compat: weekStart = dateRange.start
  const weekStart = dateRange.start

  // Legacy compat: weekDays = rangeDays (some consumers use this)
  const weekDays = rangeDays

  // ─── Labels ──────────────────────────────────────────────────────────────

  const monthYearLabel = useMemo(() => format(anchor, "MMMM yyyy"), [anchor])

  const periodLabel = useMemo(() => {
    const s = dateRange.start
    const e = dateRange.end
    if (rangeMode === "month") {
      return format(s, "MMMM yyyy")
    }
    const sameMonth = s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()
    if (sameMonth) {
      return `${format(s, "MMM dd")} - ${format(e, "dd")}`
    }
    return `${format(s, "MMM dd")} - ${format(e, "MMM dd")}`
  }, [dateRange, rangeMode])

  // ─── Fetch range as YYYY-MM-DD strings ───────────────────────────────────

  const fetchStartDate = useMemo(() => format(dateRange.start, "yyyy-MM-dd"), [dateRange.start])
  const fetchEndDate = useMemo(() => format(dateRange.end, "yyyy-MM-dd"), [dateRange.end])

  // ─── Navigation ──────────────────────────────────────────────────────────

  const goToPrev = useCallback(() => {
    if (rangeMode === "month") {
      const prev = addMonths(anchor, -1)
      if (minDate && startOfMonth(prev) < startOfMonth(minDate)) return
      setAnchor(prev)
    } else if (rangeMode === "custom" && customRange) {
      const diff = customRange.end.getTime() - customRange.start.getTime()
      const prevStart = new Date(customRange.start.getTime() - diff - 86400000)
      if (minDate && prevStart < minDate) return
      setCustomRange({
        start: prevStart,
        end: new Date(customRange.end.getTime() - diff - 86400000),
      })
    } else {
      const prev = addWeeks(anchor, -1)
      if (minDate && startOfWeek(prev, { weekStartsOn: 0 }) < startOfWeek(minDate, { weekStartsOn: 0 })) return
      setAnchor(prev)
    }
  }, [rangeMode, customRange, anchor, minDate])

  const goToNext = useCallback(() => {
    if (rangeMode === "month") {
      setAnchor((a) => addMonths(a, 1))
    } else if (rangeMode === "custom" && customRange) {
      const diff = customRange.end.getTime() - customRange.start.getTime()
      setCustomRange({
        start: new Date(customRange.start.getTime() + diff + 86400000),
        end: new Date(customRange.end.getTime() + diff + 86400000),
      })
    } else {
      setAnchor((a) => addWeeks(a, 1))
    }
  }, [rangeMode, customRange])

  const goToToday = useCallback(() => {
    setAnchor(new Date())
    if (rangeMode === "custom") {
      setRangeMode("week")
      setCustomRange(null)
    }
  }, [rangeMode])

  const canGoPrev = useMemo(() => {
    if (!minDate) return true
    if (rangeMode === "month") {
      return startOfMonth(anchor) > startOfMonth(minDate)
    }
    if (rangeMode === "custom" && customRange) {
      return customRange.start > minDate
    }
    return startOfWeek(anchor, { weekStartsOn: 0 }) > startOfWeek(minDate, { weekStartsOn: 0 })
  }, [minDate, rangeMode, anchor, customRange])

  // Jump to a specific date (sets anchor)
  const goToDate = useCallback((date: Date) => {
    setAnchor(date)
  }, [])

  // Set custom range directly
  const setRange = useCallback((start: Date, end: Date) => {
    setRangeMode("custom")
    setCustomRange({ start, end })
    setAnchor(start)
  }, [])

  // Change mode (week/month/custom)
  const changeMode = useCallback((mode: RangeMode) => {
    setRangeMode(mode)
    if (mode !== "custom") setCustomRange(null)
  }, [])

  // ─── Legacy compat: goToPrevWeek / goToNextWeek / goToCurrentWeek ─────

  const goToPrevWeek = goToPrev
  const goToNextWeek = goToNext
  const goToCurrentWeek = goToToday

  // ─── Entry CRUD ──────────────────────────────────────────────────────────

  const getEntry = useCallback(
    (dateKey: string): DayEntry => entries[dateKey] ?? createEmptyDayEntry(),
    [entries]
  )

  const updateEntry = useCallback(
    (dateKey: string, updater: (prev: DayEntry) => DayEntry) => {
      setEntries((prev) => ({
        ...prev,
        [dateKey]: updater(prev[dateKey] ?? createEmptyDayEntry()),
      }))
    },
    []
  )

  const incrementOccurrences = useCallback(
    (dateKey: string) => updateEntry(dateKey, (e) => ({ ...e, occurrences: e.occurrences + 1 })),
    [updateEntry]
  )

  const decrementOccurrences = useCallback(
    (dateKey: string) =>
      updateEntry(dateKey, (e) => ({
        ...e,
        occurrences: Math.max(0, e.occurrences - 1),
      })),
    [updateEntry]
  )

  const setOccurrences = useCallback(
    (dateKey: string, value: number) =>
      updateEntry(dateKey, (e) => ({
        ...e,
        occurrences: Math.max(0, Math.floor(value)),
      })),
    [updateEntry]
  )

  const setInitials = useCallback(
    (dateKey: string, value: string) =>
      updateEntry(dateKey, (e) => ({
        ...e,
        initials: value.toUpperCase().slice(0, 3),
      })),
    [updateEntry]
  )

  const setNote = useCallback(
    (dateKey: string, value: string) =>
      updateEntry(dateKey, (e) => ({ ...e, environmentalNote: value })),
    [updateEntry]
  )

  // ─── Stats ───────────────────────────────────────────────────────────────

  const weeklyTotal = useMemo(() => {
    return rangeDays.reduce((sum, day) => {
      const key = getDateKey(day)
      if (!isTreatmentDay(key, treatmentStart)) return sum
      return sum + (entries[key]?.occurrences ?? 0)
    }, 0)
  }, [rangeDays, entries, treatmentStart])

  const monthlyAverage = useMemo(() => {
    const monthStart = startOfMonth(anchor)
    const monthEnd = endOfMonth(anchor)
    const allDays = eachDayOfInterval({ start: monthStart, end: monthEnd })

    let total = 0
    let daysWithData = 0
    for (const day of allDays) {
      const key = getDateKey(day)
      if (!isTreatmentDay(key, treatmentStart)) continue
      const entry = entries[key]
      if (entry && entry.occurrences > 0) {
        total += entry.occurrences
        daysWithData++
      }
    }

    return daysWithData > 0 ? total / daysWithData : 0
  }, [anchor, entries, treatmentStart])

  const eventsLoggedCount = useMemo(() => {
    return rangeDays.filter((day) => {
      const key = getDateKey(day)
      return (entries[key]?.environmentalNote ?? "").trim().length > 0
    }).length
  }, [rangeDays, entries])

  const staffAvatars = useMemo(() => {
    const set = new Set<string>()
    for (const day of rangeDays) {
      const initials = entries[getDateKey(day)]?.initials?.trim()
      if (initials) set.add(initials)
    }
    return Array.from(set)
  }, [rangeDays, entries])

  const isToday = useCallback((date: Date) => isTodayFn(date), [])

  // ─── Baseline tracking ───────────────────────────────────────────────────

  const baselineDateKeys = useMemo(() => {
    if (!baselines || baselines.length === 0) return new Set<string>()
    const keys = new Set<string>()
    for (const bl of baselines) {
      if (!bl.date) continue
      keys.add(getDateKey(parseLocalDate(bl.date)))
    }
    return keys
  }, [baselines])

  const isBaselineDate = useCallback(
    (dateKey: string) => baselineDateKeys.has(dateKey),
    [baselineDateKeys]
  )

  // Mutable snapshot of baseline values for dirty detection — updated on save
  const [originalBaselineEntries, setOriginalBaselineEntries] = useState<WeekEntries>({})
  const seededBaselineSnapRef = useRef<string | null>(null)

  useEffect(() => {
    if (!baselines || baselines.length === 0) {
      seededBaselineSnapRef.current = null
      setOriginalBaselineEntries({})
      return
    }
    // Same fingerprint guard as the entries seed — stay in sync
    const fingerprint = baselines.map((b) => b.id).sort().join(",")
    if (seededBaselineSnapRef.current === fingerprint) return
    seededBaselineSnapRef.current = fingerprint

    const snap: WeekEntries = {}
    for (const bl of baselines) {
      if (!bl.date || bl.value == null) continue
      const key = getDateKey(parseLocalDate(bl.date))
      snap[key] = {
        occurrences: bl.value,
        initials: "",
        environmentalNote: bl.environmentalChanges ?? "",
      }
    }
    setOriginalBaselineEntries(snap)
  }, [baselines])

  const hasBaselineChanges = useMemo(() => {
    for (const key of baselineDateKeys) {
      const original = originalBaselineEntries[key]
      const current = entries[key]
      if (!original && !current) continue
      if (!original || !current) return true
      if (original.occurrences !== current.occurrences) return true
      if ((original.environmentalNote ?? "") !== (current.environmentalNote ?? "")) return true
    }
    return false
  }, [baselineDateKeys, originalBaselineEntries, entries])

  const resetBaseline = useCallback(() => {
    setEntries((prev) => {
      const restored = { ...prev }
      for (const key of baselineDateKeys) {
        const original = originalBaselineEntries[key]
        if (original) {
          restored[key] = { ...original }
        }
      }
      return restored
    })
  }, [baselineDateKeys, originalBaselineEntries])

  const commitBaseline = useCallback(() => {
    const snap: WeekEntries = {}
    for (const key of baselineDateKeys) {
      const current = entries[key]
      if (current) snap[key] = { ...current }
    }
    setOriginalBaselineEntries(snap)
  }, [baselineDateKeys, entries])

  const getChangedBaselines = useCallback(() => {
    if (!baselines) return []
    const changed: UpdateBaselineValueEntry[] = []
    for (const bl of baselines) {
      if (!bl.date || !bl.id) continue
      const key = getDateKey(parseLocalDate(bl.date))
      const current = entries[key]
      if (!current) continue
      // A note edited in the grid is a baseline change too, even when the value stays the same
      const note = current.environmentalNote ?? ""
      if (current.occurrences !== bl.value || note !== (bl.environmentalChanges ?? "")) {
        changed.push({ id: bl.id, value: current.occurrences, environmentalChanges: note.trim() || null })
      }
    }
    return changed
  }, [baselines, entries])

  // ─── DC values dirty detection ───────────────────────────────────────────

  const [originalDcEntries, setOriginalDcEntries] = useState<WeekEntries>({})

  // Read through a ref so seeding doesn't depend on (and re-run after) every saved snapshot
  const originalDcRef = useRef(originalDcEntries)
  originalDcRef.current = originalDcEntries

  /** Seed the loaded DC records; dates outside this load and unsaved edits are left as they are */
  const seedDcRecords = useCallback((dcDateValues: { dateKey: string; value: number; environmentalChange?: string | null }[], loadedRange?: { startDate: string; endDate: string } | null) => {
    const inRange = dateKeyWithin(loadedRange)
    const isLoadedDate = inRange ? (key: string) => inRange(key) && !baselineDateKeys.has(key) : undefined
    const loaded: WeekEntries = {}
    for (const { dateKey, value, environmentalChange } of dcDateValues) {
      if (baselineDateKeys.has(dateKey)) continue
      loaded[dateKey] = {
        occurrences: Math.max(0, Math.floor(value)),
        initials: "",
        environmentalNote: environmentalChange ?? "",
      }
    }
    const saved = originalDcRef.current
    setEntries((current) =>
      mergeSavedEntries({
        current,
        saved,
        loaded,
        isLoadedDate,
        isSame: (a, b) =>
          (a?.occurrences ?? 0) === (b?.occurrences ?? 0) &&
          (a?.environmentalNote ?? "") === (b?.environmentalNote ?? ""),
      }),
    )
    setOriginalDcEntries((previous) => mergeSavedSnapshot({ saved: previous, loaded, isLoadedDate }))
  }, [baselineDateKeys])

  const hasDcChanges = useMemo(() => {
    for (const [key, entry] of Object.entries(entries)) {
      if (baselineDateKeys.has(key)) continue
      const original = originalDcEntries[key]
      if (entry.occurrences !== (original?.occurrences ?? 0)) return true
      if ((entry.environmentalNote ?? "") !== (original?.environmentalNote ?? "")) return true
    }
    return false
  }, [entries, baselineDateKeys, originalDcEntries])

  const commitDcValues = useCallback((dateKeys?: string[]) => {
    const snap: WeekEntries = {}
    for (const [key, entry] of Object.entries(entries)) {
      if (baselineDateKeys.has(key)) continue
      snap[key] = { ...entry }
    }
    // With dates, only those were saved; the rest keeps looking unsaved
    if (dateKeys) setOriginalDcEntries((previous) => commitSavedDates(previous, snap, dateKeys))
    else setOriginalDcEntries(snap)
  }, [entries, baselineDateKeys])

  /** Restore DC entries to their original API values */
  const resetDcValues = useCallback(() => {
    setEntries((prev) => {
      const restored = { ...prev }
      // Reset non-baseline keys to original DC values
      for (const key of Object.keys(restored)) {
        if (baselineDateKeys.has(key)) continue
        const original = originalDcEntries[key]
        if (original) {
          restored[key] = { ...original }
        } else {
          restored[key] = createEmptyDayEntry()
        }
      }
      return restored
    })
  }, [baselineDateKeys, originalDcEntries])

  const getChangedDcDateKeys = useCallback(() => {
    const changed: string[] = []
    for (const [key, entry] of Object.entries(entries)) {
      if (baselineDateKeys.has(key)) continue
      const original = originalDcEntries[key]
      const valueChanged = entry.occurrences !== (original?.occurrences ?? 0)
      const noteChanged = (entry.environmentalNote ?? "") !== (original?.environmentalNote ?? "")
      if (valueChanged || noteChanged) changed.push(key)
    }
    return changed
  }, [entries, baselineDateKeys, originalDcEntries])

  return {
    // Range
    rangeMode,
    dateRange,
    changeMode,
    setRange,
    goToDate,
    fetchStartDate,
    fetchEndDate,
    // Legacy compat
    weekStart,
    weekDays,
    goToPrevWeek,
    goToNextWeek,
    goToCurrentWeek,
    // Navigation
    minDate,
    canGoPrev,
    goToPrev,
    goToNext,
    goToToday,
    // Labels
    periodLabel,
    monthYearLabel,
    // Grid
    rangeDays,
    entries,
    getEntry,
    incrementOccurrences,
    decrementOccurrences,
    setOccurrences,
    setInitials,
    setNote,
    // Stats
    weeklyTotal,
    monthlyAverage,
    eventsLoggedCount,
    staffAvatars,
    staffCount: staffAvatars.length,
    // Helpers
    isToday,
    isBaselineDate,
    // Baseline tracking
    hasBaselineChanges,
    resetBaseline,
    commitBaseline,
    getChangedBaselines,
    // DC values
    hasDcChanges,
    seedDcRecords,
    commitDcValues,
    resetDcValues,
    getChangedDcDateKeys,
  }
}
