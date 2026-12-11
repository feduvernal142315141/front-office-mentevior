import { Layers, ShieldCheck } from "lucide-react"
import type { AuthorizationUtilizationItem } from "@/lib/types/dashboard.types"
import { UTILIZATION_THRESHOLDS } from "@/lib/modules/dashboard/utils/severity"
import { SectionCard } from "@/components/custom/SectionCard"
import { Meter } from "./Meter"
import { RowChevron, RowLink } from "./RowLink"
import { WidgetEmptyState, WidgetPendingBackend, WidgetSkeleton } from "./WidgetStates"
import { cn } from "@/lib/utils"

interface AuthorizationUtilizationProps {
  data?: { items: AuthorizationUtilizationItem[] }
  isLoading?: boolean
}

/** Filas a mostrar: el widget comparte fila con el Action Center */
const MAX_CLIENTS = 6

interface ClientUtilization {
  key: string
  clientName: string
  /** El código más consumido del cliente: es el que define el riesgo */
  top: AuthorizationUtilizationItem
  codes: AuthorizationUtilizationItem[]
}

function formatUnits(units: number): string {
  return units.toLocaleString("en-US", { maximumFractionDigits: 2 })
}

/**
 * El backend manda una fila por cliente + código. Una barra por cliente, con su
 * código más consumido: sumar unidades de códigos distintos no significa nada
 * (una unidad de 97153 no es una de 97155).
 */
export function groupByClient(items: AuthorizationUtilizationItem[]): ClientUtilization[] {
  const groups = new Map<string, ClientUtilization>()
  for (const item of items) {
    const key = item.clientId ?? item.clientName
    const group = groups.get(key)
    if (!group) {
      groups.set(key, { key, clientName: item.clientName, top: item, codes: [item] })
      continue
    }
    group.codes.push(item)
    if (item.percentUsed > group.top.percentUsed) group.top = item
  }
  return [...groups.values()].sort((a, b) => b.top.percentUsed - a.top.percentUsed)
}

export function AuthorizationUtilization({ data, isLoading }: AuthorizationUtilizationProps) {
  const clients = data ? groupByClient(data.items).slice(0, MAX_CLIENTS) : []

  return (
    <SectionCard
      icon={<Layers className="h-4 w-4" />}
      title="Authorization Utilization"
      action={
        // Sólo existe el periodo vigente: los anteriores dependen de backend
        <span
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600"
          title={`Each client shows its most used billing code. Flagged at ${UTILIZATION_THRESHOLDS.warning}% of the authorized units.`}
        >
          Current period
        </span>
      }
    >
      {isLoading && <WidgetSkeleton rows={4} />}

      {!isLoading && !data && <WidgetPendingBackend label="Authorization utilization" />}

      {!isLoading && data && clients.length === 0 && (
        <WidgetEmptyState
          icon={<ShieldCheck className="h-5 w-5" />}
          title="No active authorizations"
          description="Nothing to track in the current period."
          tone="neutral"
        />
      )}

      {!isLoading && clients.length > 0 && (
        <ul className="space-y-1">
          {clients.map(({ key, clientName, top, codes }) => {
            const others = codes.length - 1
            const detail =
              `${top.billingCode} · ${formatUnits(top.unitsUsed)} / ${formatUnits(top.unitsAuthorized)} units` +
              (others > 0 ? ` · +${others} more code${others > 1 ? "s" : ""}` : "")
            return (
              <li key={key}>
                <RowLink
                  href={top.href}
                  className={cn(
                    "-mx-2 grid grid-cols-[minmax(0,8.5rem)_1fr_auto] items-center gap-3 rounded-xl px-2 py-2 transition-colors",
                    top.href && "hover:bg-slate-50",
                  )}
                >
                  <span className="truncate text-sm font-medium text-slate-800" title={`${clientName} — ${detail}`}>
                    {clientName}
                  </span>
                  <Meter percent={top.percentUsed} severity={top.severity} size="md" />
                  <span className="flex items-center gap-1">
                    <span className="w-10 text-right text-sm font-semibold tabular-nums text-slate-900">
                      {top.percentUsed}%
                    </span>
                    <RowChevron className={cn(!top.href && "invisible")} />
                  </span>
                </RowLink>
              </li>
            )
          })}
        </ul>
      )}
    </SectionCard>
  )
}
