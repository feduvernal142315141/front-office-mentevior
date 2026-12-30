"use client"

import { useState } from "react"
import { HexColorInput, HexColorPicker } from "react-colorful"
import { Ban, Check } from "lucide-react"
import { cn } from "@/lib/utils"

interface ColorPickerProps {
  title: string
  colors: { name: string; value: string }[]
  value: string | null
  onSelect: (color: string) => void
  onClear: () => void
  clearLabel?: string
}

/** Preset swatches plus a custom color; every swatch is a labelled button */
export function ColorPicker({ title, colors, value, onSelect, onClear, clearLabel = "Default" }: ColorPickerProps) {
  const [custom, setCustom] = useState(value ?? "#2563eb")
  const [showCustom, setShowCustom] = useState(false)
  const current = value?.toLowerCase()

  return (
    <div className="w-[228px] space-y-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{title}</p>
      <div className="grid grid-cols-6 gap-1.5">
        {colors.map((color) => {
          const selected = current === color.value.toLowerCase()
          return (
            <button
              key={color.value}
              type="button"
              title={color.name}
              aria-label={color.name}
              aria-pressed={selected}
              onClick={() => onSelect(color.value)}
              className={cn(
                "relative h-7 w-7 rounded-md border border-black/10 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                selected && "ring-2 ring-blue-500 ring-offset-1",
              )}
              style={{ backgroundColor: color.value }}
            >
              {selected && <Check className="absolute inset-0 m-auto h-3.5 w-3.5 text-white mix-blend-difference" aria-hidden />}
            </button>
          )
        })}
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onClear}
          className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          <Ban className="h-3.5 w-3.5" aria-hidden /> {clearLabel}
        </button>
        <button
          type="button"
          onClick={() => setShowCustom((v) => !v)}
          aria-expanded={showCustom}
          className="inline-flex h-8 flex-1 items-center justify-center rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          Custom…
        </button>
      </div>
      {showCustom && (
        <div className="space-y-2">
          <HexColorPicker color={custom} onChange={setCustom} style={{ width: "100%", height: 140 }} />
          <div className="flex items-center gap-2">
            <span className="h-8 w-8 shrink-0 rounded-md border border-black/10" style={{ backgroundColor: custom }} />
            <HexColorInput
              color={custom}
              onChange={setCustom}
              prefixed
              aria-label="Hex color"
              className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 px-2 font-mono text-xs uppercase focus:border-blue-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => onSelect(custom)}
              className="h-8 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
