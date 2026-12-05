"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "@/lib/compat/sonner"

import { CustomModal } from "@/components/custom/CustomModal"
import { useDirtyBaseline } from "@/lib/hooks/use-dirty-baseline"
import { useUnsavedChangesGuard } from "@/lib/hooks/use-unsaved-changes-guard"
import { FloatingInput } from "@/components/custom/FloatingInput"
import { FloatingSelect } from "@/components/custom/FloatingSelect"
import { FloatingTextarea } from "@/components/custom/FloatingTextarea"
import { PremiumDatePicker } from "@/components/custom/PremiumDatePicker"
import { Button } from "@/components/custom/Button"

import {
  deleteClientCategoryObjective,
  deleteClientItemObjective,
} from "@/lib/modules/client-service-plan/services/client-data-collection.service"
import { OPERATOR_SMART_CRITERIA_OPTIONS } from "@/lib/types/data-collection.types"
import {
  defaultOperatorForDirection,
  type ObjectiveDirection,
} from "@/lib/modules/service-plans/constants/objective-direction"

type ObjectiveFieldErrorKey =
  | "name"
  | "startDate"
  | "operatorSmartCriteria"
  | "valueSmartCriteria"
  | "periodSmartCriteriaCatalogId"
  | "valueDuration"
  | "periodDurationCatalogId"

type ObjectiveFieldErrors = Partial<Record<ObjectiveFieldErrorKey, boolean>>

function validateObjectiveForm(form: ObjectiveRow, maxCriteriaValue?: number): ObjectiveFieldErrors {
  const errors: ObjectiveFieldErrors = {}
  if (!form.name.trim()) errors.name = true
  if (!form.startDate) errors.startDate = true
  if (!form.operatorSmartCriteria) errors.operatorSmartCriteria = true
  if (!form.valueSmartCriteria) errors.valueSmartCriteria = true
  // Percentages live in 0–100: a "150%" criterion can never be met
  if (maxCriteriaValue !== undefined && Number(form.valueSmartCriteria) > maxCriteriaValue) {
    errors.valueSmartCriteria = true
  }
  if (!form.periodSmartCriteriaCatalogId) errors.periodSmartCriteriaCatalogId = true
  // "0 sesiones consecutivas" no es un criterio de dominio válido
  if (!form.valueDuration || Number(form.valueDuration) < 1) errors.valueDuration = true
  if (!form.periodDurationCatalogId) errors.periodDurationCatalogId = true
  return errors
}

export interface ObjectiveRow {
  localId: string
  recordId?: string
  name: string
  statusId?: string
  status?: string
  startDate: string
  estimatedEndDate: string
  endDate: string
  operatorSmartCriteria: string
  valueSmartCriteria: string
  periodSmartCriteriaCatalogId: string
  valueDuration: string
  periodDurationCatalogId: string
  /** Read from backend, never sent back */
  closedBy?: "AUTO" | "MANUAL" | null
  needsReview?: boolean
}

export function createEmptyObjective(direction: ObjectiveDirection = "decrease"): ObjectiveRow {
  return {
    localId: crypto.randomUUID(),
    name: "",
    startDate: "",
    estimatedEndDate: "",
    endDate: "",
    operatorSmartCriteria: defaultOperatorForDirection(direction),
    valueSmartCriteria: "",
    periodSmartCriteriaCatalogId: "",
    valueDuration: "",
    periodDurationCatalogId: "",
  }
}

interface ObjectiveFormModalProps {
  open: boolean
  onClose: () => void
  objective: ObjectiveRow | null
  mode: "category" | "item"
  onSave: (objective: ObjectiveRow) => void
  onDelete: (objective: ObjectiveRow) => void
  periodSelectOptions: { value: string; label: string }[]
  /** Sentido de la serie según la categoría (Maladaptive reduce, skills adquieren) */
  direction: ObjectiveDirection
  /** Builds the Mastery criteria name from the row values, so the Name field stays live-synced */
  buildAutoName?: (objective: ObjectiveRow) => string
  readOnly?: boolean
  /** Highest valid criteria value (100 for percentage types); undefined = no limit */
  maxCriteriaValue?: number
}

export function ObjectiveFormModal({
  open,
  onClose,
  objective,
  mode,
  onSave,
  onDelete,
  periodSelectOptions,
  direction,
  buildAutoName,
  readOnly = false,
  maxCriteriaValue,
}: ObjectiveFormModalProps) {
  const isEdit = !!objective?.recordId

  const [form, setForm] = useState<ObjectiveRow>(() => objective ?? createEmptyObjective(direction))
  const [fieldErrors, setFieldErrors] = useState<ObjectiveFieldErrors>({})
  const [isDeleting, setIsDeleting] = useState(false)
  // Name captured at open time. It decides WHICH template rebuilds the name (Mastery vs
  // STO#N, keeping its number) no matter what the provider typed into the field since —
  // every value change regenerates the name from this seed. `null` = custom name, never touch.
  const [autoNameSeed, setAutoNameSeed] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      const initial = objective ?? createEmptyObjective(direction)
      const name = initial.name.trim()
      const isAutoName = !objective || !name || name.startsWith("Mastery") || /^STO#\d+/.test(name)
      const seed = buildAutoName && isAutoName ? name : null
      setAutoNameSeed(seed)
      setForm(seed !== null && !name ? { ...initial, name: buildAutoName!(initial) } : initial)
      setFieldErrors({})
    }
  }, [open, objective, buildAutoName, direction])

  const update = useCallback(
    (field: keyof ObjectiveRow, value: string) => {
      if (readOnly) return
      setForm((prev) => {
        const next = { ...prev, [field]: value }
        // Auto-fill duration period when smart criteria period is selected
        if (field === "periodSmartCriteriaCatalogId" && value && !prev.periodDurationCatalogId) {
          next.periodDurationCatalogId = value
        }
        // Any value change rewrites the name in real time, even after manual name edits
        if (field !== "name" && buildAutoName && autoNameSeed !== null) {
          next.name = buildAutoName({ ...next, name: autoNameSeed })
        }
        return next
      })
      setFieldErrors((prev) => {
        if (!(field in prev)) return prev
        const next = { ...prev }
        delete next[field as ObjectiveFieldErrorKey]
        return next
      })
    },
    [buildAutoName, autoNameSeed, readOnly]
  )

  const handleSave = useCallback(() => {
    if (readOnly) return
    const errors = validateObjectiveForm(form, maxCriteriaValue)
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      return
    }
    setFieldErrors({})
    onSave(form)
    onClose()
  }, [form, onSave, onClose, readOnly, maxCriteriaValue])

  // ── Cambios sin guardar ─────────────────────────────────────────────────
  const formSnapshot = useMemo(() => JSON.stringify(form), [form])
  const { hasChanges } = useDirtyBaseline({ ready: open, snapshot: formSnapshot })

  const { guard } = useUnsavedChangesGuard({ isDirty: hasChanges, onSave: handleSave })

  const requestClose = useCallback(() => guard(onClose), [guard, onClose])

  const handleDelete = useCallback(async () => {
    if (readOnly) return
    if (!objective) return
    if (objective.recordId) {
      setIsDeleting(true)
      try {
        if (mode === "item") {
          await deleteClientItemObjective(objective.recordId)
        } else {
          await deleteClientCategoryObjective(objective.recordId)
        }
        toast.success("Objective removed")
      } catch {
        toast.error("Failed to delete objective")
        setIsDeleting(false)
        return
      }
      setIsDeleting(false)
    }
    onDelete(objective)
    onClose()
  }, [objective, mode, onDelete, onClose, readOnly])

  const handleClear = useCallback(() => {
    if (readOnly) return
    setForm((prev) => {
      const cleared = {
        ...createEmptyObjective(direction),
        localId: prev.localId,
        recordId: prev.recordId,
      }
      return buildAutoName ? { ...cleared, name: buildAutoName(cleared) } : cleared
    })
    setAutoNameSeed("")
    setFieldErrors({})
  }, [buildAutoName, direction, readOnly])

  return (
    <CustomModal
      open={open}
      onOpenChange={(next) => { if (!next) requestClose() }}
      title={readOnly ? "View Objective" : isEdit ? "Edit Objective" : "New Objective"}
      maxWidthClassName="sm:max-w-[720px]"
      allowSelectOverflow
      contentClassName="sm:!overflow-visible"
    >
      <div className="px-4 sm:px-6 py-5 space-y-5">
        {/* Name */}
        <FloatingTextarea
          label="Name"
          value={form.name}
          onChange={(v) => update("name", v)}
          onBlur={() => {}}
          rows={2}
          required
          hasError={!!fieldErrors.name}
          disabled={readOnly}
        />

        {/* Dates */}
        <div className={form.endDate ? "grid grid-cols-1 sm:grid-cols-3 gap-4" : "grid grid-cols-1 sm:grid-cols-2 gap-4"}>
          <PremiumDatePicker
            label="Start Date"
            value={form.startDate}
            onChange={(v) => update("startDate", v)}
            required
            hasError={!!fieldErrors.startDate}
            disabled={readOnly}
          />
          <PremiumDatePicker
            label="Estimated End Date"
            value={form.estimatedEndDate}
            onChange={(v) => update("estimatedEndDate", v)}
            disabled={readOnly}
          />
          {form.endDate && (
            <PremiumDatePicker
              label="End Date (Mastered)"
              value={form.endDate}
              onChange={() => {}}
              disabled
            />
          )}
        </div>

        {/* Smart Criteria */}
        <div>
    
          <div className="grid grid-cols-[120px_1fr_1fr] gap-3">
            <FloatingSelect
              label="Smart Criteria"
              value={form.operatorSmartCriteria}
              onChange={(v) => update("operatorSmartCriteria", v)}
              options={OPERATOR_SMART_CRITERIA_OPTIONS}
              required
              hasError={!!fieldErrors.operatorSmartCriteria}
              disabled={readOnly}
            />
            <FloatingInput
              label={maxCriteriaValue === 100 ? "Value (%)" : "Value"}
              value={form.valueSmartCriteria}
              onChange={(v) => update("valueSmartCriteria", v.replace(/[^0-9.]/g, ""))}
              onBlur={() => {}}
              inputMode="numeric"
              required
              hasError={!!fieldErrors.valueSmartCriteria}
              disabled={readOnly}
            />
            <FloatingSelect
              label="Period"
              value={form.periodSmartCriteriaCatalogId}
              onChange={(v) => update("periodSmartCriteriaCatalogId", v)}
              options={periodSelectOptions}
              required
              hasError={!!fieldErrors.periodSmartCriteriaCatalogId}
              disabled={readOnly}
            />
          </div>
          {maxCriteriaValue !== undefined && Number(form.valueSmartCriteria) > maxCriteriaValue && (
            <p className="text-xs text-red-600 px-1">The value must be between 0 and {maxCriteriaValue}.</p>
          )}
        </div>

        {/* Duration */}
        <div>
          <label className="text-sm font-medium text-slate-600 mb-2 block">Duration</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FloatingInput
              label="Value"
              value={form.valueDuration}
              onChange={(v) => update("valueDuration", v.replace(/[^0-9.]/g, ""))}
              onBlur={() => {}}
              inputMode="numeric"
              required
              hasError={!!fieldErrors.valueDuration}
              disabled={readOnly}
            />
            <FloatingSelect
              label="Period"
              value={form.periodDurationCatalogId}
              onChange={(v) => update("periodDurationCatalogId", v)}
              options={periodSelectOptions}
              required
              hasError={!!fieldErrors.periodDurationCatalogId}
              disabled={readOnly}
            />
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-t border-gray-100">
        <div>
          {!readOnly && !isEdit && (
            <Button type="button" variant="secondary" onClick={handleClear} className="!text-red-600 !border-red-200 hover:!bg-red-50">
              Clear
            </Button>
          )}
        </div>
        <div className="flex items-center gap-3">
          <Button type="button" variant="secondary" onClick={requestClose}>
            {readOnly ? "Close" : "Cancel"}
          </Button>
          {!readOnly && (
            <Button type="button" onClick={handleSave}>
              {isEdit ? "Update" : "Create"}
            </Button>
          )}
        </div>
      </div>
    </CustomModal>
  )
}
