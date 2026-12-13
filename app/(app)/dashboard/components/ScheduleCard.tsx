"use client"

import Link from "next/link"
import { format, parseISO } from "date-fns"
import { ArrowRight, CalendarClock, CalendarDays, Check, MapPin, Monitor, MoreVertical } from "lucide-react"
import type { Appointment, AppointmentStatus } from "@/lib/types/appointment.types"
import { SectionCard } from "@/components/custom/SectionCard"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { WidgetEmptyState, WidgetSkeleton } from "./WidgetStates"
import { cn } from "@/lib/utils"

interface ScheduleCardProps {
  appointments: Appointment[]
  /** Si el rango es solo hoy: cambia los textos vacíos y del pie */
  isToday: boolean
  /** Rango legible, p. ej. "Dec 6 – Dec 12, 2026" */
  rangeLabel: string
  isLoading?: boolean
  error?: string | null
  onRetry?: () => void
  /** Con alcance de compañía se muestra quién atiende cada cita */
  showProvider?: boolean
}

/** Cuántas filas antes de mandar al calendario */
const MAX_ROWS = 8

const STATUS_STYLES: Record<AppointmentStatus, { label: string; badge: string; bar: string }> = {
  Scheduled: { label: "Scheduled", badge: "border-emerald-200 bg-emerald-50 text-emerald-700", bar: "bg-emerald-500" },
  InProgress: { label: "In Progress", badge: "border-sky-200 bg-sky-50 text-sky-700", bar: "bg-sky-500" },
  Completed: { label: "Completed", badge: "border-teal-200 bg-teal-50 text-teal-700", bar: "bg-teal-500" },
  Cancelled: { label: "Cancelled", badge: "border-slate-200 bg-slate-50 text-slate-500", bar: "bg-slate-300" },
  NoShow: { label: "No Show", badge: "border-amber-200 bg-amber-50 text-amber-700", bar: "bg-amber-500" },
}

function formatTime(iso?: string): string | null {
  if (!iso) return null
  try {
    return format(parseISO(iso), "h:mm a")
  } catch {
    return null
  }
}

/** "5:00 PM – 7:00 PM"; sin hora de fin, solo la de inicio */
function formatTimeRange(appointment: Appointment): string {
  const start = formatTime(appointment.startsAt) ?? "—"
  const end = formatTime(appointment.endsAt)
  return end ? `${start} – ${end}` : start
}

/** "Fri, Dec 11" — el día de la cita, tomado de su fecha local */
function formatDay(appointment: Appointment): string {
  const day = appointment.date ?? appointment.startsAt?.slice(0, 10)
  if (!day) return "—"
  try {
    return format(parseISO(day), "EEE, MMM d")
  } catch {
    return "—"
  }
}

/**
 * Lugar de la cita. El tipo (Clinic/Home/Telehealth) llega en
 * `placeOfServiceName` cuando backend lo agregue al listado; mientras tanto se
 * muestra el apodo de la dirección del cliente, que es lo que sí llega.
 */
function LocationCell({ appointment }: { appointment: Appointment }) {
  const label = appointment.placeOfServiceName ?? appointment.addressLabel
  if (!label) return <span className="text-slate-400">—</span>
  const Icon = /tele/i.test(label) ? Monitor : MapPin
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-slate-600">
      <Icon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
      <span className="truncate" title={label}>
        {label}
      </span>
    </span>
  )
}

/**
 * "Schedule" del dashboard (SCRUM-311 punto 3): al abrir muestra las citas de
 * hoy y, si se cambia el rango de arriba, las de ese rango, igual que las tarjetas.
 */
export function ScheduleCard({
  appointments,
  isToday,
  rangeLabel,
  isLoading,
  error,
  onRetry,
  showProvider,
}: ScheduleCardProps) {
  const visible = appointments.slice(0, MAX_ROWS)
  const hidden = appointments.length - visible.length

  return (
    <SectionCard
      icon={<CalendarDays className="h-4 w-4" />}
      title="Schedule"
      subtitle={[isToday ? "Today" : rangeLabel, !isLoading && appointments.length > 0
          ? `${appointments.length} appointment${appointments.length === 1 ? "" : "s"}`
          : null]
        .filter(Boolean)
        .join(" · ")}
      action={
        <Link
          href="/schedules"
          className="inline-flex items-center gap-1 text-sm font-semibold text-[#037ECC] hover:underline"
        >
          View Calendar
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      }
      flush
    >
      {isLoading && <WidgetSkeleton rows={4} className="p-5" />}

      {!isLoading && error && (
        <div className="p-6 text-center text-sm text-slate-500">
          We couldn&apos;t load the appointments.{" "}
          {onRetry && (
            <button type="button" onClick={onRetry} className="font-semibold text-[#037ECC] hover:underline">
              Try again
            </button>
          )}
        </div>
      )}

      {!isLoading && !error && appointments.length === 0 && (
        <WidgetEmptyState
          tone="neutral"
          icon={<CalendarClock className="h-5 w-5" />}
          title={isToday ? "No appointments today" : "No appointments in this range"}
          description={isToday ? "Nothing is scheduled for today." : `Nothing is scheduled for ${rangeLabel}.`}
        />
      )}

      {!isLoading && !error && appointments.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="bg-slate-50 text-left text-xs font-semibold text-slate-500">
                <th className="py-2.5 pl-5 pr-3 font-semibold">Date</th>
                <th className="px-3 py-2.5 font-semibold">Time</th>
                <th className="px-3 py-2.5 font-semibold">Client</th>
                <th className="px-3 py-2.5 font-semibold">Service (CPT)</th>
                <th className="px-3 py-2.5 font-semibold">Location</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
                <th className="w-12 py-2.5 pr-4" aria-label="Actions" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((appointment) => {
                const status = STATUS_STYLES[appointment.status] ?? STATUS_STYLES.Scheduled
                return (
                  <tr key={appointment.id} className="transition-colors hover:bg-slate-50/60">
                    <td className="py-2.5 pl-5 pr-3">
                      <div className="flex items-center gap-3">
                        <span className={cn("h-8 w-1 shrink-0 rounded-full", status.bar)} aria-hidden />
                        <span className="whitespace-nowrap font-medium text-slate-700">{formatDay(appointment)}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="whitespace-nowrap rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-700">
                        {formatTimeRange(appointment)}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-slate-900">{appointment.clientName ?? "—"}</p>
                      {showProvider && appointment.providerName && (
                        <p className="text-xs text-slate-500">{appointment.providerName}</p>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{appointment.billingCodeName ?? "—"}</td>
                    <td className="max-w-[180px] px-3 py-2.5">
                      <LocationCell appointment={appointment} />
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                          status.badge,
                        )}
                      >
                        {appointment.status === "Scheduled" && <Check className="h-3 w-3" aria-hidden />}
                        {status.label}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                            aria-label={`Actions for ${appointment.clientName ?? "appointment"}`}
                          >
                            <MoreVertical className="h-4 w-4" />
                          </button>
                        </DropdownMenuTrigger>
                        {/* `bg-popover` no existe en el tema: sin fondo explícito el menú queda transparente */}
                        <DropdownMenuContent align="end" className="min-w-[11rem] rounded-xl border-slate-200 bg-white p-1.5 shadow-[0_8px_24px_rgba(15,23,42,0.12)]">
                          <DropdownMenuItem asChild className="cursor-pointer rounded-lg px-3 py-2 text-sm text-slate-700 focus:bg-slate-50 focus:text-slate-900">
                            <Link href="/schedules">View in calendar</Link>
                          </DropdownMenuItem>
                          {appointment.clientId && (
                            <DropdownMenuItem asChild className="cursor-pointer rounded-lg px-3 py-2 text-sm text-slate-700 focus:bg-slate-50 focus:text-slate-900">
                              <Link href={`/clients/${appointment.clientId}/profile`}>Open client</Link>
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {hidden > 0 && (
            <div className="border-t border-slate-100 px-5 py-2.5 text-xs text-slate-500">
              +{hidden} more {isToday ? "today" : "in this range"} ·{" "}
              <Link href="/schedules" className="font-semibold text-[#037ECC] hover:underline">
                see them in the calendar
              </Link>
            </div>
          )}
        </div>
      )}
    </SectionCard>
  )
}
