"use client"

import { useCallback, useMemo } from "react"
import { format } from "date-fns"
import { useClientDataCollectionValues } from "@/lib/modules/client-service-plan/hooks/use-client-data-collection-values"
import { useClientAppointments } from "@/lib/modules/schedules/hooks/use-client-appointments"
import type { Appointment } from "@/lib/types/appointment.types"
import type { ChartConfig, ChartInterval } from "@/lib/modules/service-plans/constants/chart.constants"
import { ServicePlanUnitOfTime } from "@/lib/modules/service-plans/constants/service-plan-data-collection.enums"
import type {
  ClientServicePlanItemBaseline,
  ClientServicePlanItemObjective,
} from "@/lib/types/client-service-plan.types"
import { resolveChartAppearance } from "./appearance"
import { buildChartModel } from "./build-chart-model"
import type { ChartDataSettings } from "./effective-config"
import { mergeChartRecords } from "./inputs"
import { createChartMetric, resolveChartMetricKind } from "./metric"
import { getSessionDurationInUnit } from "./session-duration"
import { resolveActiveObjective, sortObjectivesByStart } from "./objectives"
import type { ChartLiveEntry, ChartRecord } from "./types"
import { useObjectivePeriod } from "./use-objective-period"

interface UseDataCollectionChartParams {
  /** `clientServicePlanCategoryItemId` */
  itemId: string
  /** Needed by Rate, whose values are divided by the appointment duration */
  clientId?: string | null
  typeName?: string | null
  settings?: ChartDataSettings | null
  chartConfig?: ChartConfig | null
  baselines?: ClientServicePlanItemBaseline[]
  objectives?: ClientServicePlanItemObjective[]
  chartDays: Date[]
  interval: ChartInterval
  /** If provided (even `[]`) the per-item request is skipped */
  preloadedRecords?: ChartRecord[]
  preloadedLoading?: boolean
  /** Records the screen already holds and that are fresher than the chart's own request */
  freshRecords?: ChartRecord[]
  live?: Record<string, ChartLiveEntry>
  baselineEdits?: Map<string, number>
  /** Rate: if provided, the client's appointments are not requested again */
  preloadedAppointments?: Appointment[]
  /** Rate: the appointment of a day when it is already known (session note) */
  appointmentIdByDate?: Record<string, string>
  compact?: boolean
}

export function useDataCollectionChart({
  itemId,
  clientId,
  typeName,
  settings,
  chartConfig,
  baselines,
  objectives,
  chartDays,
  interval,
  preloadedRecords,
  preloadedLoading = false,
  freshRecords,
  live,
  baselineEdits,
  preloadedAppointments,
  appointmentIdByDate,
  compact,
}: UseDataCollectionChartParams) {
  const usePreload = preloadedRecords !== undefined
  const startDate = chartDays.length > 0 ? format(chartDays[0], "yyyy-MM-dd") : ""
  const endDate = chartDays.length > 0 ? format(chartDays[chartDays.length - 1], "yyyy-MM-dd") : ""

  const fetched = useClientDataCollectionValues({
    clientServicePlanCategoryItemId: usePreload ? "" : itemId,
    startDate: usePreload ? "" : startDate,
    endDate: usePreload ? "" : endDate,
  })

  // The first treatment day keeps its column even when the range starts later (it marks the
  // phase change), so its value has to be requested apart
  const firstSto = sortObjectivesByStart(objectives)[0]?.startDate.slice(0, 10)
  const pinnedDate = firstSto && startDate && firstSto < startDate ? firstSto : ""
  const pinned = useClientDataCollectionValues({
    clientServicePlanCategoryItemId: pinnedDate ? itemId : "",
    startDate: pinnedDate,
    endDate: pinnedDate,
  })

  const kind = resolveChartMetricKind(typeName)
  const needsAppointments = kind === "rate" && preloadedAppointments === undefined
  const fetchedAppointments = useClientAppointments({
    clientId: needsAppointments ? (clientId ?? "") : "",
    dateFrom: startDate,
    dateTo: endDate,
  })

  const unitOfTime = settings?.unitOfTime
  const appointments = preloadedAppointments ?? fetchedAppointments.appointments
  const resolveDuration = useCallback(
    (dateKey: string, appointmentId?: string | null) => {
      const id = appointmentId || appointmentIdByDate?.[dateKey]
      const appointment =
        (id ? appointments.find((a) => a.id === id) : undefined) ??
        appointments.find((a) => (a.date ?? a.startsAt?.slice(0, 10)) === dateKey)
      if (!appointment) return null
      return getSessionDurationInUnit(
        appointment.startsAt,
        appointment.endsAt,
        (unitOfTime as ServicePlanUnitOfTime) || ServicePlanUnitOfTime.MINUTES,
      )
    },
    [appointments, appointmentIdByDate, unitOfTime],
  )

  const weeklyValue = settings?.weeklyValue
  const numberOfIntervals = settings?.numberOfIntervals
  const metric = useMemo(
    () => createChartMetric({ typeName, weeklyValue, unitOfTime, numberOfIntervals, resolveDuration }),
    [typeName, weeklyValue, unitOfTime, numberOfIntervals, resolveDuration],
  )

  const appearance = useMemo(
    () => resolveChartAppearance(chartConfig, metric.kind, unitOfTime),
    [chartConfig, metric.kind, unitOfTime],
  )

  const records = useMemo(
    () =>
      mergeChartRecords(pinned.records, usePreload ? preloadedRecords : fetched.records, freshRecords ?? []),
    [pinned.records, usePreload, preloadedRecords, fetched.records, freshRecords],
  )

  const objectivePeriod = useObjectivePeriod(resolveActiveObjective(objectives)?.periodSmartCriteriaCatalogId)

  const model = useMemo(
    () =>
      buildChartModel({
        metric,
        rangeDays: chartDays,
        interval,
        baselines,
        objectives,
        objectivePeriod,
        records,
        live,
        baselineEdits,
        pinBaselines: appearance.baseline.pinned,
        compact,
      }),
    [metric, chartDays, interval, baselines, objectives, objectivePeriod, records, live, baselineEdits, appearance.baseline.pinned, compact],
  )

  return {
    model,
    metric,
    appearance,
    records,
    isLoading:
      (usePreload ? preloadedLoading : fetched.isLoading) || (needsAppointments && fetchedAppointments.isLoading),
    refetch: async () => {
      await Promise.all([fetched.refetch(), pinned.refetch()])
    },
  }
}
