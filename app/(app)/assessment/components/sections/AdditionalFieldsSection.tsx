"use client"

import { Trash2, Plus } from "lucide-react"
import { FloatingRichText } from "@/components/custom/FloatingRichText"
import type { AssessmentAdditionalField, AssessmentAdditionalSection } from "@/lib/types/assessment.types"

interface Props {
  section: AssessmentAdditionalSection
  fields: AssessmentAdditionalField[]
  disabled?: boolean
  errors: Record<string, string>
  onChange: (section: AssessmentAdditionalSection, fields: AssessmentAdditionalField[]) => void
}

export function AdditionalFieldsSection({ section, fields, disabled, errors, onChange }: Props) {
  const update = (index: number, change: Partial<AssessmentAdditionalField>) =>
    onChange(section, fields.map((field, i) => i === index ? { ...field, ...change } : field))
  return <div className="space-y-4 pt-4">
    {fields.map((field, index) => {
      const key = `additional-${section}-${index}`
      return <div key={field.id ?? field.clientKey ?? index} data-field={key} className="space-y-3 rounded-xl border border-slate-200 p-4">
        <div className="flex items-center gap-2">
          <label className="flex-1 text-sm font-medium">
            Field title
            <input aria-label={`Additional field ${index + 1} title`} maxLength={255} required disabled={disabled}
              value={field.title} onChange={e => update(index, { title: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" />
          </label>
          <button type="button" aria-label="Delete field" disabled={disabled}
            onClick={() => onChange(section, fields.filter((_, i) => i !== index))}
            className="p-2 text-red-600 disabled:opacity-30"><Trash2 size={16} /></button>
        </div>
        <FloatingRichText label="Content" value={field.content} onChange={content => update(index, { content })}
          onBlur={() => {}} rows={6} disabled={disabled} required hasError={Boolean(errors[key])} />
        {errors[key] && <p className="text-xs text-red-500">{errors[key]}</p>}
      </div>
    })}
    <button type="button" disabled={disabled} onClick={() => onChange(section, [...fields, {
      id: null, clientKey: crypto.randomUUID(), title: "", content: "", sortOrder: fields.length,
    }])} className="ml-auto flex items-center gap-1 text-sm font-medium text-[#037ECC] disabled:opacity-40">
      <Plus size={14} /> Add fields
    </button>
  </div>
}
