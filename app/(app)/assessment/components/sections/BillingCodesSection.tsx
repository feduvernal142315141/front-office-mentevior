"use client"

import { useMemo } from "react"
import { Plus, Receipt, Trash2 } from "lucide-react"
import { Button } from "@/components/custom/Button"
import { FloatingInput } from "@/components/custom/FloatingInput"
import { FloatingSelect } from "@/components/custom/FloatingSelect"
import { MultiSelect } from "@/components/custom/MultiSelect"
import { usePlacesOfService } from "@/lib/modules/addresses/hooks/use-places-of-service"
import type { BillingCodeRow } from "../../hooks/useAssessmentForm"

interface BillingCodesSectionProps {
  rows: BillingCodeRow[]
  options: { value: string; label: string }[]
  optionsLoading: boolean
  errors: Record<string, string>
  /** Pinta el empty state en rojo cuando la sección exige al menos una fila */
  hasError?: boolean
  disabled?: boolean
  onAdd: () => void
  onRemove: (index: number) => void
  onUpdate: (index: number, field: keyof BillingCodeRow, value: string | string[]) => void
}

/** Códigos de facturación propuestos: código + unidades por período/semana + settings (texto plano) */
export function BillingCodesSection({
  rows,
  options,
  optionsLoading,
  errors,
  hasError,
  disabled,
  onAdd,
  onRemove,
  onUpdate,
}: BillingCodesSectionProps) {
  const { placesOfService } = usePlacesOfService()
  const posOptions = useMemo(
    () => placesOfService.map((p) => ({ value: p.id, label: p.code ? `${p.name} (${p.code})` : p.name })),
    [placesOfService],
  )

  return (
    <div className="space-y-4">
      {rows.length === 0 && (
        <div className={`flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed py-8 ${hasError ? "border-red-300 bg-red-50/40" : "border-slate-200 bg-slate-50/60"}`}>
          <Receipt className={`h-6 w-6 ${hasError ? "text-red-300" : "text-slate-300"}`} />
          <p className={`text-sm ${hasError ? "text-red-500" : "text-slate-500"}`}>No proposed billing codes added</p>
        </div>
      )}

      {rows.map((row, index) => {
        const rowError = errors[`billing-code-${index}`]
        const posError = errors[`billing-code-pos-${index}`]
        return (
          <div
            key={index}
            data-field={`billing-code-${index}`}
            className={`rounded-xl border p-4 ${rowError ? "border-red-300 bg-red-50/40" : "border-slate-200 bg-slate-50/40"}`}
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_150px_150px_auto]">
              <FloatingSelect
                label="Billing code"
                value={row.billingCodeId}
                onChange={(v) => onUpdate(index, "billingCodeId", v)}
                options={options}
                disabled={disabled || optionsLoading}
                hasError={!!rowError && !row.billingCodeId}
                searchable
              />
              <FloatingInput
                label="Units / period"
                value={row.unitsPeriod}
                onChange={(v) => onUpdate(index, "unitsPeriod", v)}
                onBlur={() => {}}
                inputMode="decimal"
                disabled={disabled}
                hasError={!!rowError && !!row.billingCodeId}
              />
              <FloatingInput
                label="Hours / week"
                value={row.unitsPeriod ? String(Math.round((Number.parseFloat(row.unitsPeriod) || 0) / 26 / 4 * 100) / 100) : ""}
                onChange={() => {}}
                onBlur={() => {}}
                disabled
              />
              <button
                type="button"
                onClick={() => onRemove(index)}
                disabled={disabled}
                className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center self-start rounded-xl border border-red-200/60 bg-gradient-to-b from-red-50 to-red-100/80 text-red-600 transition-all hover:from-red-100 hover:to-red-200/90 disabled:opacity-50"
                title="Remove billing code"
                aria-label="Remove billing code"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            <div
              className="mt-4"
              data-field={`billing-code-pos-${index}`}
              data-validation-label="Places of service POS Recommended Services billing code"
              data-validation-filled={row.placesOfServiceIds.length > 0 ? "true" : "false"}
            >
              <MultiSelect
                id={`assessment-billing-code-pos-${index}`}
                label="POS"
                required
                hasError={!!posError}
                value={row.placesOfServiceIds}
                onChange={(v) => onUpdate(index, "placesOfServiceIds", v)}
                options={posOptions}
                disabled={disabled}
                searchable
                tone="neutral"
                placeholder="Select POS"
                maxVisibleTags={3}
              />
              {posError && <p className="mt-1.5 text-xs font-medium text-red-500">{posError}</p>}
            </div>
            {rowError && <p className="mt-2 text-xs font-medium text-red-500">{rowError}</p>}
          </div>
        )
      })}

      <Button type="button" variant="secondary" onClick={onAdd} disabled={disabled} className="gap-2 flex items-center">
        <Plus className="h-4 w-4" />
        Add billing code
      </Button>
    </div>
  )
}
