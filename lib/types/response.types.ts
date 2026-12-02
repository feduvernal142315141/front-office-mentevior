
export interface PaginatedResponse<T> {
  entities: T[]
  pagination: {
    page: number
    pageSize: number
    total: number
  }
}

export interface MutationResult {
  progress: number
  clientId?: string
  priorAuthorizationId?: string
  assessmentPendingLock?: boolean
  assessmentId?: string | null
  assessmentType?: string | null
}

export interface UpdateMutationResult {
  progress: number | null
  clientId?: string
  priorAuthorizationId?: string
  assessmentPendingLock?: boolean
  assessmentId?: string | null
  assessmentType?: string | null
}
