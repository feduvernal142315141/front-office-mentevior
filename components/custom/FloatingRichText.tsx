"use client"

import { memo, useCallback, useMemo, useRef } from "react"
// Imports directos (no desde el índice): el índice también exporta el editor sin carga diferida
import { RichTextEditorLazy } from "@/components/rich-text/lazy"
import { VARIANT_FEATURES } from "@/components/rich-text/config/features"
import { isRichTextEmpty, richTextByteLength, RICH_TEXT_MAX_BYTES } from "@/components/rich-text/core/serialize"
import type { RichTextFeatureOverrides, RichTextVariant } from "@/components/rich-text/types"
import { uploadRichTextImage } from "@/lib/modules/files/services/rich-text-image-upload.service"
import { cn } from "@/lib/utils"
import { GuidanceContent, LengthCounter, type FloatingTextareaProps } from "./FloatingTextarea"

/**
 * Todas las herramientas del editor ("full"), pero con el aspecto de campo de "standard":
 * la variante "full" dibuja una hoja angosta sobre fondo gris, pensada para documentos.
 */
export const ALL_RICH_TEXT_FEATURES: RichTextFeatureOverrides = Object.fromEntries(
  VARIANT_FEATURES.full.map((feature) => [feature, true]),
)

/**
 * El editor solo se redibuja cuando cambian sus propias props. Los formularios pasan `onChange`
 * como función nueva en cada render; por eso `FloatingRichText` le entrega funciones estables y
 * así escribir en un campo no redibuja los demás editores de la página.
 */
const StableEditor = memo(RichTextEditorLazy)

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
 * - Versión completa del editor en todos los campos. Las imágenes se suben desde el dispositivo
 *   con `POST /files/images` o se insertan por URL.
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
  // Backend rejects (422) a field over 64 KiB of HTML; signed image URLs count toward it
  const bytes = richTextByteLength(value)
  const tooLong = bytes > RICH_TEXT_MAX_BYTES

  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const onBlurRef = useRef(onBlur)
  onBlurRef.current = onBlur
  const handleChange = useCallback((html: string) => onChangeRef.current(html), [])
  const handleBlur = useCallback(() => onBlurRef.current?.(), [])

  // El contador clínico (palabras y caracteres mínimos) reemplaza al del editor
  const features = useMemo(
    () => ({ ...(variant ? {} : ALL_RICH_TEXT_FEATURES), counter: !showLengthCounter }),
    [variant, showLengthCounter],
  )

  return (
    <div className={cn("w-full", className)}>
      <StableEditor
        label={label}
        value={value}
        onChange={handleChange}
        onBlur={handleBlur}
        placeholder={placeholder ?? (guidance ? "Start typing — see the guidance below" : undefined)}
        required={required}
        hasError={hasError || tooLong}
        maxLength={maxLength}
        disabled={disabled}
        variant={variant ?? "standard"}
        minHeight={Math.max(96, rows * 24 + 24)}
        features={features}
        onImageUpload={uploadRichTextImage}
      />

      {showGuidance && (
        <div className="mt-2 rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-3">
          <GuidanceContent guidance={guidance} />
        </div>
      )}

      {tooLong && !disabled && (
        <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">
          This field is too long to save ({Math.ceil(bytes / 1024)} KB of {RICH_TEXT_MAX_BYTES / 1024} KB). Remove an
          image or shorten the text.
        </p>
      )}

      {showLengthCounter && !disabled && (
        <LengthCounter value={value} showCharacterCounter={showCharacterCounter} />
      )}
    </div>
  )
}
