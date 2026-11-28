import { ServicePlanUnitOfTime } from "@/lib/modules/service-plans/constants/service-plan-data-collection.enums"

const MS_PER_UNIT: Record<ServicePlanUnitOfTime, number> = {
  [ServicePlanUnitOfTime.SECONDS]: 1000,
  [ServicePlanUnitOfTime.MINUTES]: 60_000,
  [ServicePlanUnitOfTime.HOURS]: 3_600_000,
  [ServicePlanUnitOfTime.DAYS]: 86_400_000,
}

/**
 * Calculate session duration in the given unit from appointment start/end.
 * Returns null if dates are invalid or duration is zero.
 */
export function getSessionDurationInUnit(
  startsAt: string,
  endsAt: string,
  unitOfTime: ServicePlanUnitOfTime,
): number | null {
  const diffMs = new Date(endsAt).getTime() - new Date(startsAt).getTime()
  if (!Number.isFinite(diffMs) || diffMs <= 0) return null
  return diffMs / (MS_PER_UNIT[unitOfTime] ?? MS_PER_UNIT[ServicePlanUnitOfTime.MINUTES])
}
