"use client"

// Imports directos (no desde el índice): el índice también exporta el editor sin carga diferida
import { RichTextEditorLazy } from "@/components/rich-text/lazy"
import { VARIANT_FEATURES } from "@/components/rich-text/config/features"
import { isRichTextEmpty } from "@/components/rich-text/core/serialize"
import type { RichTextFeatureOverrides, RichTextVariant } from "@/components/rich-text/types"
import { cn } from "@/lib/utils"
import { GuidanceContent, LengthCounter, type FloatingTextareaProps } from "./FloatingTextarea"

/**
 * Todas las herramientas del editor ("full"), pero con el aspecto de campo de "standard":
 * la variante "full" dibuja una hoja angosta sobre fondo gris, pensada para documentos.
 */
export const ALL_RICH_TEXT_FEATURES: RichTextFeatureOverrides = Object.fromEntries(
  VARIANT_FEATURES.full.map((feature) => [feature, true]),
)

export interface FloatingRichTextProps extends FloatingTextareaProps {
  /** Por defecto todas las herramientas; con una variante se usa solo su preset */
  variant?: RichTextVariant
}

/**
 * Reemplazo de `FloatingTextarea` con el editor de texto enriquecido: mismas props, guarda HTML
 * (o "" si está vacío) y lee el texto plano que ya estaba guardado.
 *
 * - La guía del template se muestra bajo el campo mientras está vacío (dentro del editor tapaba
 *   el cursor) y desaparece al escribir.
 * - El contador clínico cuenta el texto, no las etiquetas.
 * - Versión completa del editor en todos los campos. Las imágenes se insertan por URL hasta que
 *   backend tenga el endpoint de subida (sin `onImageUpload` el editor no ofrece subir archivos).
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
  variant,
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
        variant={variant ?? "standard"}
        minHeight={Math.max(96, rows * 24 + 24)}
        // El contador clínico (palabras y caracteres mínimos) reemplaza al del editor
        features={{ ...(variant ? {} : ALL_RICH_TEXT_FEATURES), counter: !showLengthCounter }}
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
