"use client"

import { useMemo, useState } from "react"
import {
  BadgeCheck,
  CalendarClock,
  FileSignature,
  FileText,
  FolderOpen,
  IdCard,
  Inbox,
  ShieldCheck,
} from "lucide-react"
import type {
  ClinicalMonthlyPendingSignature,
  ExpiringItem,
  ExpiringKind,
  MonthlySupervisionPendingSignature,
  PendingDocumentsGroup,
  PendingSignatureParties,
} from "@/lib/types/dashboard.types"
import { EXPIRING_KIND_LABEL, formatDaysRemaining, sortExpiringItems } from "@/lib/modules/dashboard/utils/severity"
import { formatReportMonthLong, parseReportMonth } from "@/lib/utils/report-month"
import { type AttentionFilter, type AttentionSection, matchesFilter, showsSection } from "./attention-filter"
import type { QuickLink } from "./quick-links"
import { SectionCard } from "@/components/custom/SectionCard"
import { Button } from "@/components/custom/Button"
import { RowChevron, RowLink } from "./RowLink"
import { SeverityBadge } from "./SeverityBadge"
import { SEVERITY_STYLES } from "./tokens"
import { WidgetEmptyState, WidgetSkeleton } from "./WidgetStates"
import { cn } from "@/lib/utils"

const KIND_ICON: Record<ExpiringKind, React.ElementType> = {
  PRIOR_AUTHORIZATION: ShieldCheck,
  CREDENTIAL: IdCard,
  CLIENT_DOCUMENT: FileText,
  HR_DOCUMENT: BadgeCheck,
}

const COLLAPSED_COUNT = 6

/** Documentos sin entregar de un grupo: el conteo del Action Center y su detalle */
export interface PendingDocumentsSection {
  visible: boolean
  count?: number
  groups?: PendingDocumentsGroup[]
  /** A dónde ir si el backend manda el conteo pero todavía no la lista */
  fallbackHref?: string
}

interface AttentionPanelProps {
  /** Vencimientos que el rol puede ver, sin filtrar: el panel aplica `filter` */
  items: ExpiringItem[]
  hasExpiringData: boolean
  /** Vencimientos que existen pero no llegaron: el backend manda el top 20 */
  truncatedCount?: number
  quickLinks: QuickLink[]
  clientDocuments: PendingDocumentsSection
  hrDocuments: PendingDocumentsSection
  monthlySupervisionItems?: MonthlySupervisionPendingSignature[]
  clinicalMonthlyItems?: ClinicalMonthlyPendingSignature[]
  isLoading?: boolean
  filter: AttentionFilter
  onShowAll: () => void
}

/**
 * Panel "Action Center": todo lo que espera una acción, del más urgente al menos.
 *
 * Lista lo mismo que cuenta el Action Center (SCRUM-311 punto 5): antes solo
 * mostraba vencimientos y quedaba vacío con 12 notas pendientes. Al abrirse desde
 * una fila muestra solo ese grupo y ofrece "View all" para ver el resto (punto 8).
 */
export function AttentionPanel({
  items,
  hasExpiringData,
  truncatedCount = 0,
  quickLinks,
  clientDocuments,
  hrDocuments,
  monthlySupervisionItems,
  clinicalMonthlyItems,
  isLoading,
  filter,
  onShowAll,
}: AttentionPanelProps) {
  const [expanded, setExpanded] = useState(false)
  const isFiltered = filter.type !== "all"

  const expiring = useMemo(
    () => sortExpiringItems(items.filter((item) => matchesFilter(item, filter))),
    [items, filter],
  )
  // Con un filtro activo se muestra todo el grupo: colapsar justo lo que el
  // usuario acaba de pedir ver sería trabajarle en contra.
  const visibleExpiring = expanded || isFiltered ? expiring : expiring.slice(0, COLLAPSED_COUNT)
  const hiddenCount = expiring.length - visibleExpiring.length

  const links = isFiltered ? [] : quickLinks.filter((link) => link.count && link.href)
  const showsDocs = (section: AttentionSection, docs: PendingDocumentsSection) =>
    docs.visible && !!docs.count && showsSection(filter, section)
  const showClientDocs = showsDocs("client-documents", clientDocuments)
  const showHrDocs = showsDocs("hr-documents", hrDocuments)
  const clinicalMonthlies = showsSection(filter, "clinical-monthlies") ? (clinicalMonthlyItems ?? []) : []
  const supervisions = showsSection(filter, "monthly-supervisions") ? (monthlySupervisionItems ?? []) : []

  const isEmpty =
    links.length === 0 &&
    expiring.length === 0 &&
    !showClientDocs &&
    !showHrDocs &&
    clinicalMonthlies.length === 0 &&
    supervisions.length === 0

  const totalShown =
    links.reduce((sum, link) => sum + (link.count ?? 0), 0) +
    expiring.length +
    (showClientDocs ? (clientDocuments.count ?? 0) : 0) +
    (showHrDocs ? (hrDocuments.count ?? 0) : 0) +
    clinicalMonthlies.length +
    supervisions.length

  return (
    <SectionCard
      icon={<CalendarClock className="h-4 w-4" />}
      title="Needs your attention"
      subtitle={!isLoading && totalShown > 0 ? `${totalShown} pending` : undefined}
      action={
        // Un solo "View all" sin importar desde qué fila se entró (SCRUM-311 punto 8)
        isFiltered ? (
          <button
            type="button"
            onClick={onShowAll}
            className="text-sm font-semibold text-[#037ECC] hover:underline focus:outline-none focus-visible:underline"
          >
            View all
          </button>
        ) : undefined
      }
      flush
    >
      <div className="space-y-5 px-5 py-4">
        {isLoading && <WidgetSkeleton rows={4} />}

        {!isLoading && isEmpty && !isFiltered && (
          <WidgetEmptyState
            icon={<Inbox className="h-5 w-5" />}
            title="Nothing needs your attention"
            description="No pending signatures, documents or expirations are waiting for you."
            tone="positive"
          />
        )}

        {!isLoading && isEmpty && isFiltered && (
          <div className="py-10 text-center">
            <p className="text-sm font-semibold text-slate-800">Nothing in this group</p>
            <Button variant="ghost" onClick={onShowAll} className="mt-3">
              View all
            </Button>
          </div>
        )}

        {!isLoading && links.length > 0 && (
          <PanelGroup title="To review">
            {links.map((link) => {
              const Icon = link.icon
              return (
                <li key={link.key}>
                  <RowLink href={link.href} className={ROW_CLASS}>
                    <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", link.iconClass)}>
                      <Icon className="h-4 w-4" aria-hidden />
                    </span>
                    <p className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">{link.label}</p>
                    <CountBadge count={link.count!} />
                    <RowChevron />
                  </RowLink>
                </li>
              )
            })}
          </PanelGroup>
        )}

        {!isLoading && expiring.length > 0 && (
          <PanelGroup title="Expiring">
            {visibleExpiring.map((item) => {
              const Icon = KIND_ICON[item.kind]
              return (
                <li key={item.id}>
                  <RowLink
                    href={item.href}
                    className={cn(ROW_CLASS, "border-l-2", SEVERITY_STYLES[item.severity].row, item.href && "hover:bg-slate-50")}
                  >
                    <RowIcon icon={Icon} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900">{item.title}</p>
                      <p className="truncate text-xs text-slate-500">
                        {item.subject} · {EXPIRING_KIND_LABEL[item.kind]}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span
                        className={cn(
                          "hidden text-xs font-medium tabular-nums sm:block",
                          item.daysRemaining < 0 ? "text-[#d03b3b]" : "text-slate-500",
                        )}
                      >
                        {formatDaysRemaining(item.daysRemaining)}
                      </span>
                      <SeverityBadge severity={item.severity} />
                      {item.href && <RowChevron />}
                    </div>
                  </RowLink>
                </li>
              )
            })}
            {!isFiltered && (hiddenCount > 0 || expanded) && (
              <li className="flex justify-center pt-2">
                <Button variant="ghost" onClick={() => setExpanded((prev) => !prev)}>
                  {expanded ? "Show less" : `Show ${hiddenCount} more`}
                </Button>
              </li>
            )}
            {/* La cola que el backend no manda: la lista no es el inventario completo */}
            {truncatedCount > 0 && !isFiltered && (
              <li className="pt-2 text-center text-xs text-slate-400">
                {truncatedCount.toLocaleString("en-US")} more expiring beyond the most urgent shown here
              </li>
            )}
          </PanelGroup>
        )}

        {!isLoading && !hasExpiringData && (filter.type === "kind" || filter.type === "critical") && (
          <p className="text-center text-sm text-slate-500">Expirations are not available yet.</p>
        )}

        {!isLoading && showClientDocs && (
          <PendingDocumentsGroupList title="Client documents pending" section={clientDocuments} icon={FileText} />
        )}

        {!isLoading && showHrDocs && (
          <PendingDocumentsGroupList title="HR documents pending" section={hrDocuments} icon={FolderOpen} />
        )}

        {!isLoading && clinicalMonthlies.length > 0 && (
          <PanelGroup title="Clinical monthlies pending signature">
            {clinicalMonthlies.map((item) => (
              <li key={item.id}>
                <SignatureRow
                  href={`/clinical-monthly/${encodeURIComponent(item.id)}/edit`}
                  title={item.clientName}
                  detail={[formatPendingMonth(item.startMonthYear), item.coSignerName].filter(Boolean).join(" · ")}
                  parties={item}
                />
              </li>
            ))}
          </PanelGroup>
        )}

        {!isLoading && supervisions.length > 0 && (
          <PanelGroup title="Monthly supervisions pending signature">
            {supervisions.map((item) => (
              <li key={item.id}>
                <SignatureRow
                  href={`/monthly-supervisions/${encodeURIComponent(item.id)}/edit`}
                  title={item.clientName}
                  detail={formatPendingMonth(item.requestedReportDate)}
                  parties={item}
                />
              </li>
            ))}
          </PanelGroup>
        )}
      </div>
    </SectionCard>
  )
}

const ROW_CLASS = "flex items-center gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-slate-50"

function PanelGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <p className="mb-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{title}</p>
      <ul className="-mx-2 divide-y divide-slate-100">{children}</ul>
    </section>
  )
}

function RowIcon({ icon: Icon }: { icon: React.ElementType }) {
  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white">
      <Icon className="h-4 w-4 text-slate-500" aria-hidden />
    </div>
  )
}

function CountBadge({ count }: { count: number }) {
  return (
    <span className="min-w-[2.25rem] rounded-full bg-amber-50 px-2.5 py-0.5 text-center text-sm font-semibold tabular-nums text-amber-700">
      {count}
    </span>
  )
}

/**
 * Documentos sin entregar, uno por dueño (SCRUM-311 puntos 6 y 7). Cada fila
 * abre la pestaña de documentos de ese cliente o miembro del staff.
 */
function PendingDocumentsGroupList({
  title,
  section,
  icon,
}: {
  title: string
  section: PendingDocumentsSection
  icon: React.ElementType
}) {
  const groups = section.groups ?? []
  return (
    <PanelGroup title={title}>
      {groups.map((group) => (
        <li key={group.ownerId}>
          <RowLink href={group.href} className={cn(ROW_CLASS, "border-l-2 border-amber-400")}>
            <RowIcon icon={icon} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900">{group.ownerName}</p>
              <p className="truncate text-xs text-slate-500">
                {group.documentNames?.join(", ") ??
                  `${group.pendingCount} required document${group.pendingCount === 1 ? "" : "s"} missing`}
              </p>
            </div>
            <CountBadge count={group.pendingCount} />
            {group.href && <RowChevron />}
          </RowLink>
        </li>
      ))}
      {/* El conteo llegó pero el detalle todavía no: al menos llevar a la pantalla */}
      {groups.length === 0 && (
        <li>
          <RowLink href={section.fallbackHref} className={cn(ROW_CLASS, "border-l-2 border-amber-400")}>
            <RowIcon icon={icon} />
            <p className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">
              {section.count} required document{section.count === 1 ? "" : "s"} missing
            </p>
            {section.fallbackHref && <RowChevron />}
          </RowLink>
        </li>
      )}
    </PanelGroup>
  )
}

/**
 * Documento de dos firmas (SCRUM-311 puntos 7 y 11): le aparece a quien debe
 * firmar y a quien lo mandó a firmar, y dice cuál de los dos casos es.
 */
function SignatureRow({
  href,
  title,
  detail,
  parties,
}: {
  href: string
  title: string
  detail: string
  parties: PendingSignatureParties
}) {
  const waitingOn = parties.pendingSigners?.join(", ")
  const status =
    parties.awaitingMySignature === true
      ? "Your signature is needed"
      : parties.awaitingMySignature === false
        ? `Waiting for ${waitingOn || "the other party"} to sign`
        : waitingOn
          ? `Missing signature: ${waitingOn}`
          : null

  return (
    <RowLink href={href} className={cn(ROW_CLASS, "border-l-2 border-amber-400")}>
      <RowIcon icon={FileSignature} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-900">{title}</p>
        <p className="truncate text-xs text-slate-500">{detail}</p>
        {status && (
          <p
            className={cn(
              "truncate text-xs font-medium",
              parties.awaitingMySignature ? "text-amber-700" : "text-slate-600",
            )}
          >
            {status}
          </p>
        )}
      </div>
      <RowChevron />
    </RowLink>
  )
}

function formatPendingMonth(value?: string): string {
  const parsed = parseReportMonth(value)
  if (parsed) return formatReportMonthLong(parsed)

  const legacy = /^(0[1-9]|1[0-2])(\d{4})$/.exec(value?.trim() ?? "")
  return legacy ? formatReportMonthLong(`${legacy[2]}${legacy[1]}`) : "Month unavailable"
}
