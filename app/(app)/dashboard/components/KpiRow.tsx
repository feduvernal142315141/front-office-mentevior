import type { LucideIcon } from "lucide-react"
import { ArrowDownRight, ArrowUpRight, CalendarDays, CheckCircle2, FileSignature, Users } from "lucide-react"
import type { DashboardKpis, KpiValue } from "@/lib/types/dashboard.types"
import type { KpiHrefs } from "../hooks/useDashboardLayout"
import { RowChevron, RowLink } from "./RowLink"
import { cn } from "@/lib/utils"

interface KpiRowProps {
  kpis?: DashboardKpis
  isLoading?: boolean
  /** Sin alcance sobre clientes no se muestra "Active clients" */
  compact?: boolean
  hrefs?: KpiHrefs
}

type Tone = "blue" | "teal" | "violet" | "green"

const TONES: Record<Tone, { card: string; icon: string; ghost: string }> = {
  blue: {
    card: "border-[#037ECC]/20 from-[#037ECC]/[0.08] to-white",
    icon: "text-[#037ECC]",
    ghost: "text-[#037ECC]/15",
  },
  teal: {
    card: "border-teal-200/70 from-teal-50 to-white",
    icon: "text-teal-600",
    ghost: "text-teal-500/15",
  },
  violet: {
    card: "border-violet-200/70 from-violet-50 to-white",
    icon: "text-violet-600",
    ghost: "text-violet-500/15",
  },
  green: {
    card: "border-emerald-200/70 from-emerald-50 to-white",
    icon: "text-emerald-600",
    ghost: "text-emerald-500/15",
  },
}

interface CardDef {
  key: string
  label: string
  icon: LucideIcon
  tone: Tone
  kpi?: KpiValue
  href?: string
  /** Texto bajo el número cuando hay variación: contra qué se compara */
  deltaContext?: string
}

/** Fila de KPIs del rediseño: 4 tarjetas grandes, un número cada una. */
export function KpiRow({ kpis, isLoading, compact = false, hrefs }: KpiRowProps) {
  const notesPending = kpis?.notesPendingSignature

  const cards: CardDef[] = [
    {
      key: "scheduled",
      label: "Scheduled Sessions",
      icon: CalendarDays,
      tone: "blue",
      kpi: kpis?.scheduledSessions,
      href: hrefs?.scheduledSessions,
      deltaContext: "vs. previous period",
    },
    ...(compact
      ? []
      : [
          {
            key: "clients",
            label: "Active Clients",
            icon: Users,
            tone: "teal" as const,
            kpi: kpis?.activeClients,
            href: hrefs?.activeClients,
            deltaContext: "vs. previous month",
          },
        ]),
    {
      key: "notes",
      label: "Notes Pending Signature",
      icon: FileSignature,
      tone: "violet",
      // Llega como conteo pelado; subir es malo
      kpi: typeof notesPending === "number" ? { value: notesPending, higherIsBetter: false } : undefined,
      href: hrefs?.notesPendingSignature,
    },
    {
      key: "completed",
      label: "Completed Sessions",
      icon: CheckCircle2,
      tone: "green",
      kpi: kpis?.completedSessions,
      href: hrefs?.completedSessions,
      deltaContext: "vs. previous period",
    },
  ]

  const grid = cn("grid grid-cols-1 gap-4 sm:grid-cols-2", cards.length === 4 ? "xl:grid-cols-4" : "xl:grid-cols-3")

  if (isLoading) {
    return (
      <div className={grid}>
        {cards.map((card) => (
          <div key={card.key} className="h-[128px] animate-pulse rounded-2xl bg-slate-100" />
        ))}
      </div>
    )
  }

  return (
    <div className={grid}>
      {cards.map(({ key, ...card }) => (
        <KpiCard key={key} {...card} />
      ))}
    </div>
  )
}

function KpiCard({ label, icon: Icon, tone, kpi, href, deltaContext }: Omit<CardDef, "key">) {
  const styles = TONES[tone]
  const direction = kpi?.deltaDirection
  const showDelta = kpi && typeof kpi.deltaPercent === "number" && direction && direction !== "flat"
  const isGood = showDelta ? (direction === "up") === (kpi.higherIsBetter ?? true) : null
  const DeltaIcon = direction === "down" ? ArrowDownRight : ArrowUpRight

  return (
    <RowLink
      href={kpi ? href : undefined}
      className={cn(
        "relative block overflow-hidden rounded-2xl border bg-gradient-to-br px-5 py-4 shadow-sm",
        "transition-all duration-200 ease-out",
        kpi && href && "hover:-translate-y-0.5 hover:shadow-md",
        styles.card,
      )}
    >
      {/* Dentro de la tarjeta y completo: recortado se ve como un error, no como adorno */}
      <Icon
        className={cn("pointer-events-none absolute bottom-4 right-5 h-14 w-14", styles.ghost)}
        strokeWidth={1.5}
        aria-hidden
      />

      <div className="relative flex items-start gap-3">
        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/80 shadow-sm", styles.icon)}>
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        <span className="pt-0.5 text-sm font-semibold leading-tight text-slate-700">{label}</span>
        {kpi && href && <RowChevron className="ml-auto mt-0.5" />}
      </div>

      <div className="relative mt-3 flex items-end gap-2">
        <span className="text-[34px] font-bold leading-none tracking-tight text-slate-900">
          {kpi ? kpi.value.toLocaleString("en-US") : "—"}
        </span>
      </div>

      <p className="relative mt-1.5 h-4 text-xs">
        {!kpi ? (
          <span className="text-slate-400">Waiting for backend</span>
        ) : showDelta ? (
          <span className={cn("inline-flex items-center gap-0.5 font-semibold", isGood ? "text-[#006300]" : "text-[#d03b3b]")}>
            <DeltaIcon className="h-3.5 w-3.5" aria-hidden />
            {Math.abs(kpi.deltaPercent!).toLocaleString("en-US", { maximumFractionDigits: 1 })}%
            {deltaContext && <span className="font-normal text-slate-500">&nbsp;{deltaContext}</span>}
          </span>
        ) : null}
      </p>
    </RowLink>
  )
}
