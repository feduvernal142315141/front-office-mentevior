"use client"

import { useCallback } from "react"
import { Plus, Trash2 } from "lucide-react"
import { toast } from "@/lib/compat/sonner"
import { cn } from "@/lib/utils"

import { Button } from "@/components/custom/Button"
import { FloatingInput } from "@/components/custom/FloatingInput"
import { FloatingSelect } from "@/components/custom/FloatingSelect"
import { FloatingNumberStepper } from "@/components/custom/FloatingNumberStepper"
import { SERVICE_PLAN_UNIT_OF_TIME_OPTIONS } from "@/lib/modules/service-plans/constants/data-collection.constants"
import { PremiumDatePicker } from "@/components/custom/PremiumDatePicker"
import { useModulePermissions } from "@/lib/hooks/use-module-permissions"
import {
  isDailyAveragePercentPending,
  isValidDailyAveragePercent,
  sanitizeDailyAveragePercentInput,
} from "@/lib/utils/daily-average-percent"
import { PermissionModule } from "@/lib/utils/permissions-new"
import {
  deleteClientCategoryBaseline,
  deleteClientItemBaseline,
} from "@/lib/modules/client-service-plan/services/client-data-collection.service"

export interface BaselineRow {
  localId: string
  recordId?: string
  date: string
  value: string
  periodCatalogId: string
  /** Duración de la sesión (Rate/Duration), en la unidad del Period */
  sessionDuration: string
  /** Time-sampling (PIR/WIR/MTS): configuración propia de ese día */
  intervalLength?: string
  unitOfTime?: string
  suggestedNumberOfRecordings?: string
  /** Time-sampling: Daily Average % (string, coma o punto); es lo que se grafica */
  dailyAveragePercent?: string
  /** Porcentaje tal como llegó del backend: sirve para saber si el analista lo cambió */
  loadedDailyAveragePercent?: string
  /** Configuración tal como llegó del backend (Time-sampling): solo se envía si cambia */
  loadedIntervalLength?: string
  loadedUnitOfTime?: string
  loadedSuggestedNumberOfRecordings?: string
  comments: string
  show: boolean
}

export function timeSamplingDefaults(d: {
  intervalLength: number
  unitOfTime: string
  suggestedNumberOfRecordings: number
}): Pick<BaselineRow, "intervalLength" | "unitOfTime" | "suggestedNumberOfRecordings"> {
  return {
    intervalLength: String(d.intervalLength),
    unitOfTime: d.unitOfTime,
    suggestedNumberOfRecordings: String(d.suggestedNumberOfRecordings),
  }
}

export function createEmptyBaseline(): BaselineRow {
  return {
    localId: crypto.randomUUID(),
    date: "",
    value: "",
    periodCatalogId: "",
    sessionDuration: "",
    comments: "",
    show: true,
  }
}

interface BaselinesTabContentProps {
  baselines: BaselineRow[]
  onChange: (baselines: BaselineRow[]) => void
  mode: "category" | "item"
  periodSelectOptions: { value: string; label: string }[]
  showErrors?: boolean
  hideAddButton?: boolean
  readOnly?: boolean
  /** Rate/Duration: muestra el campo para cargar a mano la duración de la sesión */
  requiresSessionDuration?: boolean
  /**
   * Rate, Duration, Latency e Interresponse time: el Period se reemplaza por la "Unit of time"
   * del item (solo lectura). Todas las filas, nuevas o ya guardadas, siguen la unidad elegida
   * arriba solo para las filas nuevas (`unit`, `id` = Period equivalente). Las filas ya guardadas
   * conservan su unidad y su Period (cada fila muestra la suya); cambiar la unidad del ítem no las reinterpreta.
   */
  rateUnit?: { id: string; label: string; unit: string }
  /**
   * Time-sampling: cada día de baseline lleva su propio Interval length, Unit of time y
   * Suggested number of recordings (en lugar de Value y Period). Estos son los valores por
   * defecto de las filas nuevas (los del Type).
   */
  timeSampling?: {
    intervalLength: number
    unitOfTime: string
    suggestedNumberOfRecordings: number
    /** Field names of the procedure ("Sample every" / "Moments per session" for MTS) */
    labels?: { intervalLength: string; recordings: string }
  }
}

export function BaselinesTabContent({
  baselines,
  onChange,
  mode,
  periodSelectOptions,
  showErrors = false,
  hideAddButton = false,
  readOnly = false,
  requiresSessionDuration = false,
  rateUnit,
  timeSampling,
}: BaselinesTabContentProps) {
  const { canCreate, canEdit, canDelete } = useModulePermissions(PermissionModule.CLIENT_SERVICE_PLAN)
  const actionsDisabled = readOnly || !canEdit
  const showAdd = !hideAddButton && canCreate && !actionsDisabled

  /** Unidad que muestra una fila: la guardada en el baseline; si no tiene, la del ítem (filas nuevas) */
  const rowUnitLabel = useCallback(
    (row: BaselineRow) => {
      if (!rateUnit) return undefined
      return SERVICE_PLAN_UNIT_OF_TIME_OPTIONS.find((o) => o.value === row.unitOfTime)?.label ?? rateUnit.label
    },
    [rateUnit]
  )

  const sessionDurationLabel = useCallback(
    (row: BaselineRow) => {
      const period = rowUnitLabel(row) ?? periodSelectOptions.find((o) => o.value === row.periodCatalogId)?.label
      return period ? `Session duration (${period.toLowerCase()})` : "Session duration"
    },
    [periodSelectOptions, rowUnitLabel]
  )

  const handleAdd = useCallback(() => {
    onChange([
      ...baselines,
      {
        ...createEmptyBaseline(),
        periodCatalogId: rateUnit?.id ?? "",
        ...(rateUnit ? { unitOfTime: rateUnit.unit } : {}),
        ...(timeSampling ? timeSamplingDefaults(timeSampling) : {}),
      },
    ])
  }, [baselines, onChange, rateUnit, timeSampling])

  const handleUpdate = useCallback(
    (localId: string, field: keyof BaselineRow, value: string | boolean) => {
      if (actionsDisabled) return
      onChange(
        baselines.map((row) => {
          if (row.localId === localId) return { ...row, [field]: value }
          if (field === "periodCatalogId" && value && !row.periodCatalogId) {
            return { ...row, periodCatalogId: value as string }
          }
          return row
        })
      )
    },
    [actionsDisabled, baselines, onChange]
  )

  const handleDelete = useCallback(
    async (row: BaselineRow) => {
      if (!canDelete || actionsDisabled) return
      if (row.recordId) {
        try {
          if (mode === "item") {
            await deleteClientItemBaseline(row.recordId)
          } else {
            await deleteClientCategoryBaseline(row.recordId)
          }
          toast.success("Baseline removed")
        } catch {
          toast.error("Failed to delete baseline")
          return
        }
      }
      onChange(baselines.filter((b) => b.localId !== row.localId))
    },
    [actionsDisabled, baselines, canDelete, mode, onChange]
  )

  return (
    <div className="space-y-5 pb-2">
      {baselines.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-4 text-center">
          <p className="text-sm text-slate-500">No baselines configured yet.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {baselines.map((row) => (
            <div
              key={row.localId}
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 space-y-3 overflow-visible relative z-0 focus-within:z-50"
            >
              <div className="grid grid-cols-2 gap-3 sm:flex sm:items-end">
                <div className="col-span-2 flex-1 min-w-0 sm:col-span-1">
                  <PremiumDatePicker
                    label="Date"
                    value={row.date}
                    onChange={(v) => handleUpdate(row.localId, "date", v)}
                    hasError={showErrors && !row.date}
                    required
                    disabled={actionsDisabled}
                  />
                </div>
                {timeSampling ? (
                  <>
                    <div className="flex-1 min-w-0">
                      <FloatingNumberStepper
                        label={timeSampling.labels?.intervalLength ?? "Interval length"}
                        value={Number(row.intervalLength) || timeSampling.intervalLength}
                        onChange={(v) => handleUpdate(row.localId, "intervalLength", String(v))}
                        min={1}
                        max={9999}
                        hasError={showErrors && !(Number(row.intervalLength) > 0)}
                        disabled={actionsDisabled}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <FloatingSelect
                        label="Unit of time"
                        value={row.unitOfTime || timeSampling.unitOfTime}
                        onChange={(v) => handleUpdate(row.localId, "unitOfTime", v)}
                        options={SERVICE_PLAN_UNIT_OF_TIME_OPTIONS}
                        dropdownPosition="bottom"
                        disabled={actionsDisabled}
                      />
                    </div>
                    <div className="col-span-2 flex-1 min-w-0 sm:col-span-1">
                      <FloatingInput
                        label={timeSampling.labels?.recordings ?? "Suggested number of recordings"}
                        value={row.suggestedNumberOfRecordings ?? String(timeSampling.suggestedNumberOfRecordings)}
                        onChange={(v) => handleUpdate(row.localId, "suggestedNumberOfRecordings", v.replace(/[^0-9]/g, ""))}
                        onBlur={() => {}}
                        inputMode="numeric"
                        hasError={showErrors && row.suggestedNumberOfRecordings !== undefined && !(Number(row.suggestedNumberOfRecordings) > 0)}
                        required
                        disabled={actionsDisabled}
                      />
                    </div>
                    <div className="col-span-2 flex-1 min-w-0 sm:col-span-1">
                      <FloatingInput
                        label="Daily Average %"
                        value={row.dailyAveragePercent ?? ""}
                        onChange={(v) => handleUpdate(row.localId, "dailyAveragePercent", sanitizeDailyAveragePercentInput(v))}
                        onBlur={() => {}}
                        inputMode="decimal"
                        hasError={showErrors && isDailyAveragePercentPending(row) && !isValidDailyAveragePercent(row.dailyAveragePercent)}
                        required
                        disabled={actionsDisabled}
                      />
                    </div>
                  </>
                ) : (
                  <>
                <div className="flex-1 min-w-0">
                  <FloatingInput
                    label="Value"
                    value={row.value}
                    onChange={(v) => handleUpdate(row.localId, "value", v.replace(/[^0-9.-]/g, ""))}
                    onBlur={() => {}}
                    inputMode="numeric"
                    hasError={showErrors && !row.value}
                    required
                    disabled={actionsDisabled}
                  />
                </div>
                <div className="flex-1 min-w-0 relative">
                  {rateUnit ? (
                    <FloatingInput
                      label="Unit of time"
                      value={rowUnitLabel(row) ?? ""}
                      onChange={() => {}}
                      onBlur={() => {}}
                      disabled
                    />
                  ) : (
                    <FloatingSelect
                      label="Period"
                      value={row.periodCatalogId}
                      onChange={(v) => handleUpdate(row.localId, "periodCatalogId", v)}
                      options={periodSelectOptions}
                      dropdownPosition="bottom"
                      hasError={showErrors && !row.periodCatalogId}
                      required
                      disabled={actionsDisabled}
                    />
                  )}
                </div>
                  </>
                )}
                {requiresSessionDuration && (
                  <div className="col-span-2 flex-1 min-w-0 sm:col-span-1">
                    <FloatingInput
                      label={sessionDurationLabel(row)}
                      value={row.sessionDuration}
                      onChange={(v) => handleUpdate(row.localId, "sessionDuration", v.replace(/[^0-9.]/g, ""))}
                      onBlur={() => {}}
                      inputMode="decimal"
                      hasError={showErrors && !(Number(row.sessionDuration) > 0)}
                      required
                      disabled={actionsDisabled}
                    />
                  </div>
                )}
                {/* Time sampling already fills the row with its setup: the note goes on its own line */}
                <div className={cn("flex-1 min-w-0", requiresSessionDuration || timeSampling ? "hidden" : "hidden 2xl:block")}>
                  <FloatingInput
                    label="Environmental Changes"
                    value={row.comments}
                    onChange={(v) => handleUpdate(row.localId, "comments", v)}
                    onBlur={() => {}}
                    disabled={actionsDisabled}
                  />
                </div>
                {canDelete && !actionsDisabled && (
                  <button
                    type="button"
                    onClick={() => void handleDelete(row)}
                    className={cn(
                      "shrink-0 flex items-center justify-center h-9 w-9 rounded-lg sm:mb-1 col-span-2 justify-self-end sm:col-span-1 sm:justify-self-auto",
                      "text-red-400 hover:text-red-600 hover:bg-red-50",
                      "transition-colors"
                    )}
                    title="Remove baseline"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
              <div className={requiresSessionDuration || timeSampling ? undefined : "2xl:hidden"}>
                <FloatingInput
                  label="Environmental Changes"
                  value={row.comments}
                  onChange={(v) => handleUpdate(row.localId, "comments", v)}
                  onBlur={() => {}}
                  disabled={actionsDisabled}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {showAdd && (
        <div className="flex justify-center pt-1">
          <Button type="button" onClick={handleAdd} className="gap-2">
            <Plus className="h-4 w-4" />
            Add baseline
          </Button>
        </div>
      )}
    </div>
  )
}
