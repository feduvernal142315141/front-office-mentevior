"use client"

import { BarChart3, Info } from "lucide-react"
import { cn } from "@/lib/utils"
import type { AppointmentNoteCategory } from "@/lib/types/appointment-note.types"
import { groupItemsByType } from "@/lib/modules/appointment-notes/utils/group-items-by-type"
import { TREATMENT_NOT_STARTED_MESSAGE } from "@/lib/modules/data-collection-chart/treatment"
import {
  DEFAULT_NUMBER_OF_INTERVALS,
  formatTimeSamplingPercent,
  isTimeSamplingType,
} from "@/lib/modules/data-collection-chart/time-sampling"
import { useCategoryLevelConfig, useItemLevelConfig } from "@/lib/modules/data-collection-chart/use-level-config"
import { resolveEffectiveSettings, toChartDataSettings } from "@/lib/modules/data-collection-chart/effective-config"
import type { AppointmentNoteCategoryItem } from "@/lib/types/appointment-note.types"
import type { DataCollectionConfig } from "@/lib/types/data-collection.types"

interface SessionCategoryCardProps {
  category: AppointmentNoteCategory
  categoryItems: Record<string, { value: number | null; environmentalChange: string }>
  onValueChange: (itemId: string, value: number | null) => void
  onEnvChangeChange: (itemId: string, text: string) => void
  itemErrors?: Set<string>
  /** Items whose treatment hasn't started on the session date: nothing can be collected */
  lockedItemIds?: Set<string>
  disabled?: boolean
  /** Values stay visible and selectable but can't change (an expired Data Collection Access) */
  readOnly?: boolean
  activeItemId?: string
  /** Items whose last save failed: they are only on screen */
  unsavedItemIds?: Set<string>
  /** Item by item saving: an emptied value deletes the record, so it has to look empty */
  showEmptied?: boolean
  onItemFocus?: (itemId: string) => void
}

const READ_ONLY_INPUT = "read-only:bg-slate-50 read-only:text-slate-500 read-only:focus:ring-0"

/** Categoría → grupos por Type → ítems. El Type se muestra una vez por grupo. */
export function SessionCategoryCard({
  category,
  categoryItems,
  onValueChange,
  onEnvChangeChange,
  itemErrors,
  lockedItemIds,
  disabled,
  readOnly = false,
  activeItemId,
  unsavedItemIds,
  showEmptied = false,
  onItemFocus,
}: SessionCategoryCardProps) {
  const groups = groupItemsByType(category.items)
  // Time sampling items need their number of intervals (category settings, or the item's own)
  const hasTimeSampling = category.items.some(isTimeSamplingItem)
  const { config: categoryConfig } = useCategoryLevelConfig(hasTimeSampling ? category.id : undefined)

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 overflow-hidden self-start">
      <div className="flex items-center gap-2 px-4 py-2.5 bg-white border-b border-slate-100">
        <BarChart3 className="h-3.5 w-3.5 text-[#037ECC]" />
        <span className="text-xs font-semibold text-slate-800 flex-1">{category.name}</span>
        <span className="inline-flex items-center justify-center rounded-full bg-[#037ECC]/10 text-[#037ECC] text-[10px] font-bold h-5 min-w-[20px] px-1.5">{category.items.length}</span>
      </div>

      <div className="space-y-3 p-3">
        {groups.map((group) => (
          <div
            key={group.type ?? "__no-type__"}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            {group.type && (
              <div className="flex items-center gap-2 border-b border-[#037ECC]/15 bg-gradient-to-r from-[#037ECC]/[0.08] to-[#037ECC]/[0.02] px-3.5 py-2">
                <span className="h-4 w-1 rounded-full bg-gradient-to-b from-[#037ECC] to-[#079CFB]" />
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[#037ECC]">
                  {group.type}
                </span>
                <span className="ml-auto text-[10px] font-medium text-slate-400">
                  {group.items.length} {group.items.length === 1 ? "item" : "items"}
                </span>
              </div>
            )}
          <div className="divide-y divide-slate-100">
            {group.items.map((item) => {
              const edited = categoryItems[item.id]
              const isUnsaved = unsavedItemIds?.has(item.id) ?? false
              const currentValue = edited && (showEmptied || isUnsaved) ? edited.value : (edited?.value ?? item.value)
              const currentEnv = edited?.environmentalChange ?? item.environmentalChange ?? ""
              const hasError = itemErrors?.has(item.id)
              const isActive = activeItemId === item.id
              const isLocked = lockedItemIds?.has(item.id) ?? false
              return (
                <div
                  key={item.id}
                  className={cn(
                    "px-4 py-3 space-y-2 transition-colors cursor-pointer",
                    isActive && "bg-[#037ECC]/[0.03] border-l-2 border-l-[#037ECC]",
                  )}
                  onClick={() => onItemFocus?.(item.id)}
                >
                  <span className={cn("text-sm font-medium block", isActive ? "text-[#037ECC]" : "text-slate-700")}>{item.name}</span>
                  {isUnsaved && (
                    <span className="inline-flex rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-red-700">
                      Not saved
                    </span>
                  )}
                  {isLocked && (
                    <p className="flex items-start gap-1.5 text-[11px] font-medium text-amber-700">
                      <Info className="mt-px h-3 w-3 shrink-0" />
                      {TREATMENT_NOT_STARTED_MESSAGE}
                    </p>
                  )}
                  <div className="flex items-center gap-3">
                    {isTimeSamplingItem(item) ? (
                      <TimeSamplingValueInput
                        item={item}
                        categoryConfig={categoryConfig}
                        value={currentValue}
                        hasError={!!hasError}
                        disabled={!!disabled || isLocked}
                        readOnly={readOnly}
                        onFocus={() => onItemFocus?.(item.id)}
                        onChange={(value) => onValueChange(item.id, value)}
                      />
                    ) : (
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold uppercase text-slate-400">Value <span className="text-[#037ECC]">*</span></span>
                        <input
                          type="text"
                          inputMode="numeric"
                          data-item-value={item.id}
                          disabled={disabled || isLocked}
                          readOnly={readOnly}
                          value={currentValue ?? ""}
                          onFocus={() => onItemFocus?.(item.id)}
                          onChange={(e) => {
                            if (readOnly) return
                            const raw = e.target.value.replace(/[^0-9.]/g, "")
                            onValueChange(item.id, raw === "" ? null : parseFloat(raw))
                          }}
                          placeholder="—"
                          className={cn(
                            "h-7 w-16 rounded-lg border bg-white text-center text-sm font-semibold tabular-nums text-slate-800 outline-none transition-all disabled:bg-slate-50 disabled:text-slate-400",
                            READ_ONLY_INPUT,
                            hasError
                              ? "border-red-400 ring-1 ring-red-200 focus:border-red-500 focus:ring-2 focus:ring-red-200"
                              : "border-slate-200 focus:border-[#037ECC] focus:ring-2 focus:ring-[#037ECC]/15",
                          )}
                        />
                      </div>
                      {hasError && (
                        <span className="text-[10px] font-medium text-red-500">Value is required</span>
                      )}
                    </div>
                    )}
                    <div className="flex-1 flex items-center gap-1.5 min-w-0">
                      <span className="text-[10px] font-semibold uppercase text-slate-400 shrink-0">Env.</span>
                      <input
                        type="text"
                        value={currentEnv}
                        disabled={disabled || isLocked}
                        readOnly={readOnly}
                        onFocus={() => onItemFocus?.(item.id)}
                        onChange={(e) => { if (!readOnly) onEnvChangeChange(item.id, e.target.value) }}
                        placeholder="Environmental change..."
                        className={cn(
                          "h-7 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700 outline-none focus:border-[#037ECC] focus:ring-2 focus:ring-[#037ECC]/15 transition-all placeholder:text-slate-300 disabled:bg-slate-50 disabled:text-slate-400",
                          READ_ONLY_INPUT,
                        )}
                      />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function isTimeSamplingItem(item: AppointmentNoteCategoryItem): boolean {
  return isTimeSamplingType(item.typeEventCatalogName ?? item.type)
}

/**
 * Time sampling (PIR/WIR/MTS): the session value is the number of intervals scored "+", not a
 * percentage. Whole numbers only and never more than the intervals of the session, with the
 * resulting percentage next to it so a "60" typed as a percentage is caught at once.
 */
function TimeSamplingValueInput({
  item,
  categoryConfig,
  value,
  hasError,
  disabled,
  readOnly,
  onFocus,
  onChange,
}: {
  item: AppointmentNoteCategoryItem
  categoryConfig: DataCollectionConfig | null
  value: number | null
  hasError: boolean
  disabled: boolean
  readOnly: boolean
  onFocus: () => void
  onChange: (value: number | null) => void
}) {
  // Same resolution as the chart next to it: the item only overrides when it has its own type
  const { config: itemConfig } = useItemLevelConfig(item.id)
  const itemSettings = toChartDataSettings(itemConfig)
  const settings = resolveEffectiveSettings(
    itemSettings && { ...itemSettings, type: item.typeEventCatalogId ?? itemSettings.type },
    toChartDataSettings(categoryConfig),
  )
  const intervals =
    settings.numberOfIntervals && settings.numberOfIntervals > 0 ? settings.numberOfIntervals : DEFAULT_NUMBER_OF_INTERVALS
  const percent = value != null ? formatTimeSamplingPercent((Math.min(value, intervals) / intervals) * 100) : null

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] font-semibold uppercase text-slate-400" title='Number of intervals scored "+" in this session'>
          Intervals + <span className="text-[#037ECC]">*</span>
        </span>
        <input
          type="text"
          inputMode="numeric"
          data-item-value={item.id}
          disabled={disabled}
          readOnly={readOnly}
          value={value ?? ""}
          onFocus={onFocus}
          onChange={(e) => {
            if (readOnly) return
            const raw = e.target.value.replace(/[^0-9]/g, "")
            onChange(raw === "" ? null : Math.min(Number(raw), intervals))
          }}
          placeholder="—"
          className={cn(
            "h-7 w-12 rounded-lg border bg-white text-center text-sm font-semibold tabular-nums text-slate-800 outline-none transition-all disabled:bg-slate-50 disabled:text-slate-400",
            READ_ONLY_INPUT,
            hasError
              ? "border-red-400 ring-1 ring-red-200 focus:border-red-500 focus:ring-2 focus:ring-red-200"
              : "border-slate-200 focus:border-[#037ECC] focus:ring-2 focus:ring-[#037ECC]/15",
          )}
        />
        <span className="text-[11px] font-medium text-slate-500 tabular-nums whitespace-nowrap">
          of {intervals}
          {percent && <span className="ml-1 font-semibold text-[#037ECC]">= {percent}</span>}
        </span>
      </div>
      {hasError && <span className="text-[10px] font-medium text-red-500">Value is required</span>}
    </div>
  )
}
