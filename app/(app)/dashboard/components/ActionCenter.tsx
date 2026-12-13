"use client"

import { useMemo } from "react"
import Link from "next/link"
import type { LucideIcon } from "lucide-react"
import {
  ArrowRight,
  ClipboardSignature,
  FileClock,
  FileText,
  FolderOpen,
  IdCard,
  ListChecks,
  ShieldAlert,
  UserRoundCheck,
} from "lucide-react"
import type { ActionCenterSummary, ExpiringItem, ExpiringKind, Severity } from "@/lib/types/dashboard.types"
import { SectionCard } from "@/components/custom/SectionCard"
import { RowChevron } from "./RowLink"
import { WidgetSkeleton } from "./WidgetStates"
import { type AttentionFilter, ALL_FILTER } from "./attention-filter"
import type { QuickLink } from "./quick-links"
import { cn } from "@/lib/utils"

interface ActionCenterProps {
  summary?: ActionCenterSummary
  /** Vencimientos ya filtrados por rol */
  items: ExpiringItem[]
  hasExpiringSection: boolean
  allowedKinds: ExpiringKind[]
  /** Pendientes que se resuelven en otra pantalla (notas, billing, applicants) */
  quickLinks: QuickLink[]
  /** `undefined` = el backend todavía no manda la lista */
  monthlySupervisionsPending?: number
  clinicalMonthliesPending?: number
  showMonthlySupervisions: boolean
  showClinicalMonthlies: boolean
  isLoading?: boolean
  /** Abre el panel con el detalle, filtrado o completo */
  onOpenDetail: (filter: AttentionFilter) => void
}

const SEVERITY_RANK: Record<Severity, number> = { critical: 0, serious: 1, warning: 2, good: 3 }

const BADGE_BY_SEVERITY: Record<Severity, string> = {
  critical: "bg-red-50 text-red-700",
  serious: "bg-orange-50 text-orange-700",
  warning: "bg-amber-50 text-amber-700",
  good: "bg-emerald-50 text-emerald-700",
}

const MUTED_BADGE = "bg-slate-100 text-slate-500"

interface Row {
  key: string
  label: string
  icon: LucideIcon
  iconClass: string
  /** `undefined` = el dato todavía no llega del backend */
  count?: number
  badgeClass: string
  href?: string
  filter?: AttentionFilter
}

function quickLinkRow(link: QuickLink): Row {
  return {
    key: link.key,
    label: link.label,
    icon: link.icon,
    iconClass: link.iconClass,
    count: link.count,
    badgeClass: link.count ? "bg-rose-50 text-rose-700" : MUTED_BADGE,
    href: link.href,
  }
}

/** Conteo que solo se resuelve en su pantalla o en el panel; amarillo cuando hay algo */
function pendingRow(
  key: string,
  label: string,
  icon: LucideIcon,
  iconClass: string,
  count: number | undefined,
  filter: AttentionFilter,
): Row {
  return { key, label, icon, iconClass, count, badgeClass: count ? "bg-amber-50 text-amber-700" : MUTED_BADGE, filter }
}

/**
 * Action Center del rediseño: una fila por tipo de pendiente, con su conteo.
 * Cada fila con algo pendiente lleva a donde se resuelve: otra pantalla o el
 * panel de detalle filtrado a ese grupo.
 */
export function ActionCenter({
  summary,
  items,
  hasExpiringSection,
  allowedKinds,
  quickLinks,
  monthlySupervisionsPending,
  clinicalMonthliesPending,
  showMonthlySupervisions,
  showClinicalMonthlies,
  isLoading,
  onOpenDetail,
}: ActionCenterProps) {
  const rows = useMemo(() => {
    const byKind = new Map<ExpiringKind, { count: number; worst: Severity }>()
    for (const item of items) {
      const current = byKind.get(item.kind)
      if (!current) byKind.set(item.kind, { count: 1, worst: item.severity })
      else {
        current.count += 1
        if (SEVERITY_RANK[item.severity] < SEVERITY_RANK[current.worst]) current.worst = item.severity
      }
    }

    // El total por tipo del backend cuenta también la cola que no llegó en la
    // lista (top 20); si no vino, se cuenta lo que sí llegó.
    const countOf = (kind: ExpiringKind): number | undefined => {
      if (summary) return summary.byKind[kind] ?? 0
      if (hasExpiringSection) return byKind.get(kind)?.count ?? 0
      return undefined
    }
    const can = (kind: ExpiringKind) => allowedKinds.includes(kind)
    const expiringRow = (kind: ExpiringKind, label: string, icon: LucideIcon, iconClass: string): Row => {
      const count = countOf(kind)
      return {
        key: kind,
        label,
        icon,
        iconClass,
        count,
        badgeClass: count ? BADGE_BY_SEVERITY[byKind.get(kind)?.worst ?? "warning"] : MUTED_BADGE,
        filter: { type: "kind", kind },
      }
    }

    const list: Row[] = quickLinks.filter((link) => link.position === "top").map(quickLinkRow)

    if (can("PRIOR_AUTHORIZATION")) {
      list.push(expiringRow("PRIOR_AUTHORIZATION", "Authorizations expiring", ShieldAlert, "bg-orange-50 text-orange-500"))
    }
    if (can("CREDENTIAL")) {
      list.push(expiringRow("CREDENTIAL", "Credentials expiring", IdCard, "bg-sky-50 text-sky-600"))
    }
    if (can("CLIENT_DOCUMENT")) {
      list.push(
        pendingRow("client-documents", "Client documents pending", FileText, "bg-emerald-50 text-emerald-600", summary?.clientDocumentsPending, {
          type: "section",
          section: "client-documents",
        }),
      )
      // Los que están por vencer siguen siendo un pendiente: sólo aparecen si hay
      if (countOf("CLIENT_DOCUMENT")) {
        list.push(expiringRow("CLIENT_DOCUMENT", "Client documents expiring", FileClock, "bg-teal-50 text-teal-600"))
      }
    }
    // Debajo de los documentos de cliente, como pide SCRUM-311 punto 7
    if (can("HR_DOCUMENT")) {
      list.push(
        pendingRow("hr-documents", "HR documents pending", FolderOpen, "bg-indigo-50 text-indigo-600", summary?.hrDocumentsPending, {
          type: "section",
          section: "hr-documents",
        }),
      )
      if (countOf("HR_DOCUMENT")) {
        list.push(expiringRow("HR_DOCUMENT", "HR documents expiring", UserRoundCheck, "bg-indigo-50 text-indigo-600"))
      }
    }
    if (showClinicalMonthlies || clinicalMonthliesPending) {
      list.push(
        pendingRow("clinical-monthlies", "Clinical monthlies pending signature", ListChecks, "bg-cyan-50 text-cyan-600", clinicalMonthliesPending, {
          type: "section",
          section: "clinical-monthlies",
        }),
      )
    }
    if (showMonthlySupervisions || monthlySupervisionsPending) {
      list.push(
        pendingRow(
          "monthly-supervisions",
          "Monthly supervisions pending signature",
          ClipboardSignature,
          "bg-fuchsia-50 text-fuchsia-600",
          monthlySupervisionsPending,
          { type: "section", section: "monthly-supervisions" },
        ),
      )
    }

    list.push(...quickLinks.filter((link) => link.position === "bottom").map(quickLinkRow))
    return list
  }, [
    items,
    summary,
    hasExpiringSection,
    allowedKinds,
    quickLinks,
    monthlySupervisionsPending,
    clinicalMonthliesPending,
    showMonthlySupervisions,
    showClinicalMonthlies,
  ])

  const total = rows.reduce((sum, row) => sum + (row.count ?? 0), 0)

  return (
    <SectionCard
      icon={<ListChecks className="h-4 w-4" />}
      title="Action Center"
      action={
        // El panel lista todo lo que se cuenta acá, notas incluidas (SCRUM-311 punto 5)
        <button
          type="button"
          onClick={() => onOpenDetail(ALL_FILTER)}
          className="inline-flex items-center gap-1 text-sm font-semibold text-[#037ECC] hover:underline"
        >
          View All ({total})
          <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
      }
      flush
    >
      {isLoading ? (
        <WidgetSkeleton rows={4} className="p-5" />
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.map((row) => (
            <li key={row.key}>
              <ActionRow row={row} onOpenDetail={onOpenDetail} />
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}

function ActionRow({ row, onOpenDetail }: { row: Row; onOpenDetail: (filter: AttentionFilter) => void }) {
  const Icon = row.icon
  // Un enlace a otra pantalla siempre sirve; el panel solo si hay algo que mostrar
  const interactive = row.count !== undefined && (!!row.href || (!!row.filter && row.count > 0))

  const content = (
    <>
      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", row.iconClass)}>
        <Icon className="h-[18px] w-[18px]" aria-hidden />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-700">{row.label}</span>
      <span
        className={cn(
          "min-w-[2.25rem] rounded-full px-2.5 py-0.5 text-center text-sm font-semibold tabular-nums",
          row.count === undefined ? "bg-slate-50 text-slate-400" : row.badgeClass,
        )}
        title={row.count === undefined ? "Waiting for backend" : undefined}
      >
        {row.count === undefined ? "—" : row.count}
      </span>
      <RowChevron className={cn(!interactive && "invisible")} />
    </>
  )

  const className = cn(
    "group/row flex w-full items-center gap-3 px-5 py-3 text-left",
    interactive && "transition-colors hover:bg-slate-50 focus:outline-none focus-visible:bg-slate-50",
  )

  if (interactive && row.href) {
    return (
      <Link href={row.href} className={className}>
        {content}
      </Link>
    )
  }
  if (interactive && row.filter) {
    return (
      <button type="button" onClick={() => onOpenDetail(row.filter!)} className={className}>
        {content}
      </button>
    )
  }
  return <div className={className}>{content}</div>
}
