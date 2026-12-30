"use client"

import { useState, useEffect } from "react"
import { cn } from "@/lib/utils"
import { ChevronDown } from "lucide-react"

interface CollapsableSectionProps {
  title: string
  subtitle?: string
  icon?: React.ReactNode
  defaultOpen?: boolean
  forceOpen?: boolean
  children: React.ReactNode
  className?: string
  disabled?: boolean
  onToggle?: (isOpen: boolean) => void
  /** Control extra en el header (p.ej. un switch); no dispara el toggle */
  headerAction?: React.ReactNode
  /** Indica que el bloque exige contenido, sin implicar que cada campo interno sea obligatorio. */
  required?: boolean
}

export function CollapsableSection({
  title,
  subtitle,
  icon,
  defaultOpen = false,
  forceOpen,
  children,
  className,
  disabled = false,
  onToggle,
  headerAction,
  required = false,
}: CollapsableSectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen)

  useEffect(() => {
    if (forceOpen !== undefined && forceOpen !== isOpen) {
      setIsOpen(forceOpen)
    }
  }, [forceOpen])

  const handleToggle = () => {
    if (disabled || forceOpen === true) return
    const newState = !isOpen
    setIsOpen(newState)
    onToggle?.(newState)
  }

  return (
    <div className={cn("w-full", className)}>
      <div className={cn(headerAction && "flex items-center gap-4")}>
      <button
        type="button"
        onClick={handleToggle}
        disabled={disabled}
        className={cn(
          "w-full group flex items-center justify-between py-4 transition-colors duration-200",
          headerAction && "flex-1 min-w-0",
          !disabled && "hover:opacity-80 cursor-pointer",
          disabled && "cursor-not-allowed opacity-50"
        )}
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          {icon && (
            <div className="flex-shrink-0 text-gray-400 group-hover:text-gray-600 transition-colors duration-200">
              {icon}
            </div>
          )}

          <div className="flex-1 min-w-0 text-left">
            <h3 className="text-lg font-semibold text-gray-900 tracking-tight">
              {title}
              {required && (
                <>
                  <span aria-hidden="true" className="ml-1 text-[#037ECC]">*</span>
                  <span className="sr-only"> (required)</span>
                </>
              )}
            </h3>
            {subtitle && (
              <p className="text-sm text-gray-500 mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>

        <ChevronDown
          className={cn(
            "w-5 h-5 text-gray-400 transition-all duration-300 flex-shrink-0 ml-4",
            isOpen && "rotate-180 text-[#037ECC]"
          )}
        />
      </button>
      {headerAction && <div className="shrink-0">{headerAction}</div>}
      </div>

      <div className="border-t border-gray-200" />

      <div
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-300 ease-in-out",
          isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        )}
      >
        <div className={cn("min-h-0", isOpen ? "overflow-visible" : "overflow-hidden")}>
          <div className="pt-6 pb-8">{children}</div>
        </div>
      </div>
    </div>
  )
}
