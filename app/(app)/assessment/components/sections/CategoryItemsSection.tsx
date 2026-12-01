"use client"

import { useMemo } from "react"
import { FolderOpen, Loader2, RotateCcw } from "lucide-react"
import { FloatingInput } from "@/components/custom/FloatingInput"
import { FloatingSelect } from "@/components/custom/FloatingSelect"
import { FloatingTextarea } from "@/components/custom/FloatingTextarea"
import { MultiSelect } from "@/components/custom/MultiSelect"
import { INTENSITY_KEY_OPTIONS, ASSESSMENT_PDF_STRATEGY_GROUPS } from "@/lib/constants/assessment.constants"
import { HYPOTHESIZED_FUNCTION_OPTIONS } from "@/lib/constants/hypothesized-function"
import { typeIsFrequency } from "@/lib/modules/service-plans/constants/data-collection.constants"
import { usePlacesOfService } from "@/lib/modules/addresses/hooks/use-places-of-service"
import type {
  ClientCategoryWithItems,
  HypothesizedFunction,
  IntensityCatalogItem,
} from "@/lib/types/assessment.types"
import {
  EMPTY_CATEGORY_ITEM,
  parseManagementStrategies,
  type CategoryItemFormValue,
} from "../../hooks/useAssessmentForm"

interface CategoryItemsSectionProps {
  clientSelected: boolean
  categories: ClientCategoryWithItems[]
  /**
   * Nombre del método de colección por item id. Intensity e Intensity description
   * sólo aplican a items Frequency; un item sin entrada (método desconocido) los muestra.
   */
  collectionMethodByItemId?: Record<string, string>
  /**
   * Valores iniciales por item, configurados en el Client Service Plan. Se muestran
   * mientras el usuario no elija otros; cambiarlos acá no toca el Service Plan.
   * Lista desde el contrato 2026-09-07.
   */
  hypothesizedFunctionByItemId?: Record<string, HypothesizedFunction[]>
  /** `GET /intensity/catalog` — name/description se guardan como strings en el assessment. */
  intensities?: IntensityCatalogItem[]
  isLoading: boolean
  values: Record<string, CategoryItemFormValue>
  /** Errores por campo dinámico, indexados con el id del item. */
  errors?: Record<string, string>
  /** Pinta los empty states en rojo cuando la sección exige al menos un item evaluado */
  hasError?: boolean
  disabled?: boolean
  onUpdate: (itemId: string, field: keyof CategoryItemFormValue, value: string | string[]) => void
  onClear: (itemId: string) => void
}

function isTouched(value: CategoryItemFormValue): boolean {
  return (
    value.description !== undefined ||
    value.procedures !== undefined ||
    !!value.intensityKey ||
    !!value.intensityDescription.trim() ||
    value.hypothesizedFunction.length > 0 ||
    value.placesOfServiceIds.length > 0 ||
    !!value.preventiveStrategies.trim() ||
    !!value.managementStrategies.trim()
  )
}

/**
 * Evaluación por item del Service Plan activo del cliente: intensidad,
 * descripción y función hipotetizada. Sólo los items tocados viajan al backend.
 */
export function CategoryItemsSection({
  clientSelected,
  categories,
  collectionMethodByItemId = {},
  hypothesizedFunctionByItemId = {},
  intensities = [],
  isLoading,
  values,
  errors = {},
  hasError,
  disabled,
  onUpdate,
  onClear,
}: CategoryItemsSectionProps) {
  const { placesOfService } = usePlacesOfService()
  const posOptions = useMemo(
    () => placesOfService.map((p) => ({ value: p.id, label: p.code ? `${p.name} (${p.code})` : p.name })),
    [placesOfService],
  )

  const preventiveStrategyOptions = useMemo(
    () => {
      const group = ASSESSMENT_PDF_STRATEGY_GROUPS.find((g) => g.flagKey === "showPreventiveAndAntecedentStrategies")
      const opts = (group?.fields ?? []).map((f) => ({ value: f.label, label: f.label }))
      opts.push({ value: "Other", label: "Other" })
      return opts
    },
    [],
  )

  const consequenceStrategyOptions = useMemo(
    () => {
      const group = ASSESSMENT_PDF_STRATEGY_GROUPS.find((g) => g.flagKey === "showConsequenceBasedStrategies")
      const options = (group?.fields ?? []).map((field) => ({ value: field.label, label: field.label }))
      options.push({ value: "Other", label: "Other" })
      return options
    },
    [],
  )

  const catalogDescriptions = useMemo(
    () => new Set(intensities.map((item) => item.description.trim()).filter(Boolean)),
    [intensities],
  )

  const intensityOptions = useMemo(() => {
    if (intensities.length === 0) return INTENSITY_KEY_OPTIONS
    return intensities.map((item) => ({ value: item.name, label: item.name }))
  }, [intensities])

  const descriptionByName = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of intensities) {
      map.set(item.name, item.description)
    }
    return map
  }, [intensities])

  const handleIntensityChange = (itemId: string, nextKey: string, current: CategoryItemFormValue) => {
    onUpdate(itemId, "intensityKey", nextKey)
    const catalogDescription = descriptionByName.get(nextKey)
    if (catalogDescription == null) return
    // Precarga del catálogo: sólo pisa si estaba vacío o era otra description del catálogo
    const trimmed = current.intensityDescription.trim()
    if (!trimmed || catalogDescriptions.has(trimmed)) {
      onUpdate(itemId, "intensityDescription", catalogDescription)
    }
  }

  if (!clientSelected) {
    return (
      <div className={`flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed py-8 ${hasError ? "border-red-300 bg-red-50/40" : "border-slate-200 bg-slate-50/60"}`}>
        <FolderOpen className={`h-6 w-6 ${hasError ? "text-red-300" : "text-slate-300"}`} />
        <p className="text-sm text-slate-500">Select a client to load their service plan items</p>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-[#037ECC]" />
      </div>
    )
  }

  if (categories.length === 0) {
    return (
      <div className={`flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed py-8 ${hasError ? "border-red-300 bg-red-50/40" : "border-slate-200 bg-slate-50/60"}`}>
        <FolderOpen className={`h-6 w-6 ${hasError ? "text-red-300" : "text-slate-300"}`} />
        <p className="text-sm font-medium text-slate-600">No active service plan</p>
        <p className="max-w-md text-center text-sm text-slate-500">
          This client has no active service plan with categories, so there are no items to evaluate.
          You can still save the assessment.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {categories.filter((c) => c.items.length > 0).map((category) => (
        <div key={category.id}>
          {category.name && !/^category$/i.test(category.name.trim()) && (
            <h4 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-400">
              {category.name}
            </h4>
          )}
          <div className="space-y-3">
            {category.items.map((item) => {
              const value = values[item.id] ?? EMPTY_CATEGORY_ITEM
              const touched = isTouched(value)
              const collectionMethod = collectionMethodByItemId[item.id]
              const showIntensity = !collectionMethod || typeIsFrequency(collectionMethod)
              const isMaladaptive = /maladaptive/i.test(category.name)
              const managementStrategies = parseManagementStrategies(value.managementStrategies)
              // Precarga del Service Plan: se muestra hasta que el usuario elija otras
              const hypothesizedFunction = hypothesizedFunctionByItemId[item.id] ?? []
              const hypothesizedFunctionError = errors[`hypothesized-function-${item.id}`]
              const placesOfServiceError = errors[`places-of-service-${item.id}`]

              const intensitySelectOptions =
                value.intensityKey && !intensityOptions.some((o) => o.value === value.intensityKey)
                  ? [...intensityOptions, { value: value.intensityKey, label: value.intensityKey }]
                  : intensityOptions

              return (
                <div
                  key={item.id}
                  data-field={`category-item-${item.id}`}
                  data-validation-label={item.name}
                  className={`rounded-xl border p-4 transition-colors ${
                    touched ? "border-[#037ECC]/30 bg-[#037ECC]/[0.03]" : "border-slate-200 bg-slate-50/40"
                  }`}
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 text-sm font-medium text-slate-800">{item.name}</span>
                    {touched && (
                      <button
                        type="button"
                        onClick={() => onClear(item.id)}
                        disabled={disabled}
                        className="flex items-center gap-1 text-xs font-medium text-slate-400 transition-colors hover:text-red-500 disabled:opacity-50"
                        title="Clear this item's evaluation"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Clear
                      </button>
                    )}
                  </div>
                  {showIntensity && isMaladaptive && (
                    <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-[200px_1fr]">
                      <div data-field={`intensity-${item.id}`}>
                        <FloatingSelect
                          label="Intensity"
                          value={value.intensityKey}
                          onChange={(v) => handleIntensityChange(item.id, v, value)}
                          options={intensitySelectOptions}
                          disabled={disabled}
                        />
                      </div>
                      <div data-field={`intensity-description-${item.id}`}>
                        <FloatingInput
                          label="Intensity description"
                          value={value.intensityDescription}
                          onChange={(v) => onUpdate(item.id, "intensityDescription", v)}
                          onBlur={() => {}}
                          disabled={disabled}
                        />
                      </div>
                    </div>
                  )}
                  {/* Fuera de Maladaptive sólo hay dos selects: se reparten el ancho y muestran hasta 8 tags antes del "+N more" */}
                  <div
                    className={
                      isMaladaptive
                        ? "grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4"
                        : "grid grid-cols-1 items-start gap-4 md:grid-cols-2"
                    }
                  >
                    <div data-field={`hypothesized-function-${item.id}`}>
                      <MultiSelect
                        label="Hypothesized function"
                        value={
                          value.hypothesizedFunction.length > 0
                            ? value.hypothesizedFunction
                            : hypothesizedFunction
                        }
                        onChange={(v) => onUpdate(item.id, "hypothesizedFunction", v)}
                        options={HYPOTHESIZED_FUNCTION_OPTIONS}
                        hasError={!!hypothesizedFunctionError}
                        disabled={disabled}
                        required
                        tone="neutral"
                        placeholder="Select functions"
                        maxVisibleTags={isMaladaptive ? 2 : 8}
                      />
                      {hypothesizedFunctionError && (
                        <p className="mt-1.5 text-xs font-medium text-red-500">{hypothesizedFunctionError}</p>
                      )}
                    </div>
                    <div
                      data-field={`places-of-service-${item.id}`}
                      data-validation-label="POS"
                      data-validation-filled={value.placesOfServiceIds.length > 0 ? "true" : "false"}
                    >
                      <MultiSelect
                        id={`assessment-category-pos-${category.id}-${item.id}`}
                        label="POS"
                        value={value.placesOfServiceIds}
                        onChange={(v) => onUpdate(item.id, "placesOfServiceIds", v)}
                        options={posOptions}
                        hasError={!!placesOfServiceError}
                        disabled={disabled}
                        required
                        searchable
                        tone="neutral"
                        placeholder="Select POS"
                        maxVisibleTags={isMaladaptive ? 2 : 8}
                      />
                      {placesOfServiceError && (
                        <p className="mt-1.5 text-xs font-medium text-red-500">{placesOfServiceError}</p>
                      )}
                    </div>
                    {isMaladaptive ? (
                      <>
                        <div data-field={`preventive-antecedent-strategies-${item.id}`}>
                          <MultiSelect
                            label="Preventive & Antecedent Strategies"
                            value={value.preventiveStrategies ? value.preventiveStrategies.split(", ").filter(Boolean) : []}
                            onChange={(v) => onUpdate(item.id, "preventiveStrategies", v.join(", "))}
                            options={preventiveStrategyOptions}
                            disabled={disabled}
                            searchable
                            tone="neutral"
                            placeholder="Select strategies"
                            maxVisibleTags={1}
                          />
                        </div>
                        {value.preventiveStrategies.includes("Other") && (
                          <div data-field={`other-preventive-strategy-${item.id}`}>
                            <FloatingInput
                              label="Other preventive strategy"
                              value={value.otherPreventiveStrategies ?? ""}
                              onChange={(v) => onUpdate(item.id, "otherPreventiveStrategies", v)}
                              onBlur={() => {}}
                              disabled={disabled}
                            />
                          </div>
                        )}
                        <div data-field={`consequence-based-strategies-${item.id}`}>
                          <MultiSelect
                            label="Consequence-Based Strategies"
                            value={managementStrategies}
                            onChange={(v) => onUpdate(item.id, "managementStrategies", v.join(", "))}
                            options={consequenceStrategyOptions}
                            disabled={disabled}
                            searchable
                            tone="neutral"
                            placeholder="Select strategies"
                            maxVisibleTags={1}
                          />
                        </div>
                        {managementStrategies.includes("Other") && (
                          <div data-field={`other-consequence-strategy-${item.id}`}>
                            <FloatingInput
                              label="Other strategy"
                              value={value.otherManagementStrategies}
                              onChange={(v) => onUpdate(item.id, "otherManagementStrategies", v)}
                              onBlur={() => {}}
                              disabled={disabled}
                            />
                          </div>
                        )}
                      </>
                    ) : null}
                  </div>
                  {!isMaladaptive && (
                    <div className="mt-4 space-y-4">
                      <div data-field={`description-${item.id}`}>
                        <FloatingTextarea
                          label="Description"
                          value={value.description ?? item.description ?? ""}
                          onChange={(v) => onUpdate(item.id, "description", v)}
                          onBlur={() => {}}
                          disabled={disabled}
                          rows={8}
                        />
                      </div>
                      <div data-field={`procedures-${item.id}`}>
                        <FloatingTextarea
                          label="Procedures"
                          value={value.procedures ?? item.procedures ?? ""}
                          onChange={(v) => onUpdate(item.id, "procedures", v)}
                          onBlur={() => {}}
                          disabled={disabled}
                          rows={8}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
