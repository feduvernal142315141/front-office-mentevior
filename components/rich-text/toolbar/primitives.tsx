"use client"

import { forwardRef, useSyncExternalStore, type ReactNode } from "react"
import type { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

const subscribeNoop = () => () => {}

/** "Mod-b" → "⌘B" on Apple devices, "Ctrl+B" elsewhere */
export function useShortcutLabel(shortcut?: string): string | undefined {
  const isApple = useSyncExternalStore(
    subscribeNoop,
    () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent),
    () => false,
  )
  if (!shortcut) return undefined
  const parts = shortcut.split("-").map((part) => {
    if (part === "Mod") return isApple ? "⌘" : "Ctrl"
    if (part === "Shift") return isApple ? "⇧" : "Shift"
    if (part === "Alt") return isApple ? "⌥" : "Alt"
    return part.length === 1 ? part.toUpperCase() : part
  })
  return isApple ? parts.join("") : parts.join("+")
}

export function TooltipLabel({ label, shortcut }: { label: string; shortcut?: string }) {
  const keys = useShortcutLabel(shortcut)
  return (
    <span className="flex items-center gap-2">
      <span>{label}</span>
      {keys && <kbd className="rounded bg-white/15 px-1.5 py-px font-sans text-[10px] font-medium tracking-wide">{keys}</kbd>}
    </span>
  )
}

interface ToolbarButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  icon: LucideIcon
  label: string
  shortcut?: string
  active?: boolean
  /** Text next to the icon (menus like "Normal text") */
  text?: ReactNode
  showChevron?: boolean
}

export const ToolbarButton = forwardRef<HTMLButtonElement, ToolbarButtonProps>(function ToolbarButton(
  { icon: Icon, label, shortcut, active, text, showChevron, className, disabled, ...rest },
  ref,
) {
  const button = (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      disabled={disabled}
      data-active={active || undefined}
      // Keep the editor's selection: the toolbar must not steal focus on mouse down
      onMouseDown={(e) => e.preventDefault()}
      className={cn(
        "inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg px-1.5 text-slate-600 transition-colors duration-150",
        "hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60",
        "disabled:pointer-events-none disabled:opacity-40",
        "data-[active]:bg-blue-50 data-[active]:text-blue-700 data-[state=open]:bg-slate-100",
        text ? "min-w-8 px-2" : "w-8",
        className,
      )}
      {...rest}
    >
      <Icon className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
      {text && <span className="truncate text-[13px] font-medium">{text}</span>}
      {showChevron && (
        <svg aria-hidden viewBox="0 0 10 6" className="h-1.5 w-2.5 shrink-0 text-slate-400">
          <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      )}
    </button>
  )
  return (
    <Tooltip delayDuration={350}>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="bottom" className="z-[95]">
        <TooltipLabel label={label} shortcut={shortcut} />
      </TooltipContent>
    </Tooltip>
  )
})

export function ToolbarSeparator({ className }: { className?: string }) {
  // Separators only where there is room: narrow toolbars need every pixel for buttons
  return <span role="separator" aria-orientation="vertical" className={cn("mx-1 hidden h-5 w-px shrink-0 bg-slate-200 @md:block", className)} />
}

export function ToolbarGroup({ children, className, label }: { children: ReactNode; className?: string; label: string }) {
  return (
    <div role="group" aria-label={label} className={cn("flex items-center gap-0.5", className)}>
      {children}
    </div>
  )
}

/** Content class shared by every toolbar popover, above the fullscreen layer */
export const POPOVER_CLASS = "z-[95] rounded-xl border border-slate-200 bg-white p-3 shadow-xl shadow-slate-900/10"
