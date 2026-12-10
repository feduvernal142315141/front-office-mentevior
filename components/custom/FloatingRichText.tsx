"use client"

import { RichTextEditorLazy, isRichTextEmpty } from "@/components/rich-text"
import type { RichTextVariant } from "@/components/rich-text"
import { cn } from "@/lib/utils"
import { GuidanceContent, LengthCounter, type FloatingTextareaProps } from "./FloatingTextarea"

export interface FloatingRichTextProps extends FloatingTextareaProps {
  /** "compact" (default) for notes and fields; "standard" adds headings, color, alignment */
  variant?: RichTextVariant
}

/**
 * Reemplazo de `FloatingTextarea` con el editor de texto enriquecido: mismas props, guarda HTML
 * (o "" si está vacío) y lee el texto plano que ya estaba guardado.
 *
 * - La guía del template se muestra bajo el campo mientras está vacío (dentro del editor tapaba
 *   el cursor) y desaparece al escribir.
 * - El contador clínico cuenta el texto, no las etiquetas.
 * - Sin imágenes ni tablas: no hay endpoint de subida y el PDF de backend no las dibuja.
 */
export function FloatingRichText({
  label,
  value,
  onChange,
  onBlur,
  placeholder,
  guidance,
  showLengthCounter,
  showCharacterCounter = true,
  hasError,
  maxLength,
  rows = 4,
  disabled,
  required,
  className,
  variant = "compact",
}: FloatingRichTextProps) {
  const empty = isRichTextEmpty(value)
  const showGuidance = !!guidance && empty && !disabled

  return (
    <div className={cn("w-full", className)}>
      <RichTextEditorLazy
        label={label}
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        placeholder={placeholder ?? (guidance ? "Start typing — see the guidance below" : undefined)}
        required={required}
        hasError={hasError}
        maxLength={maxLength}
        disabled={disabled}
        variant={variant}
        minHeight={Math.max(96, rows * 24 + 24)}
        features={{
          image: false,
          table: false,
          // El contador clínico (palabras y caracteres mínimos) reemplaza al del editor
          counter: !showLengthCounter,
        }}
      />

      {showGuidance && (
        <div className="mt-2 rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-3">
          <GuidanceContent guidance={guidance} />
        </div>
      )}

      {showLengthCounter && !disabled && (
        <LengthCounter value={value} showCharacterCounter={showCharacterCounter} />
      )}
    </div>
  )
}
