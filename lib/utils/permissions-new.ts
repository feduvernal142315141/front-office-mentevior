export enum PermissionAction {
  NONE = 0,
  CREATE = 1,
  EDIT = 2,
  DELETE = 4,
  BLOCK = 8,
  READ = 16,
  SIGN = 32,
  ALL = 31,
  ALL_WITH_SIGN = 63,
}

import {
  getPermissionName,
  LEGACY_PERMISSION_ID_TO_MODULE,
  normalizePermissionModule,
} from "@/lib/constants/permissions-map"

export enum PermissionModule {
  USERS_PROVIDERS = "users_providers",
  CLIENTS = "clients",
  CLIENT_SERVICE_PLAN = "client_service_plan",
  CLINICAL_REVIEW = "clinical_review",
  SCHEDULE = "schedule",
  SESSION_NOTE = "session_note",
  CLINICAL_MONTHLY = "clinical_monthly",
  MONTHLY_SUPERVISIONS = "monthly_supervisions",
  SERVICE_LOG = "service_log",
  ASSESSMENT = "assessment",

  BEHAVIOR_PLAN = "behavior_plan",
  MALADAPTIVE_BEHAVIORS = "maladaptive_behaviors",
  REPLACEMENT_PROGRAMS = "replacement_programs",
  CAREGIVER_PROGRAMS = "caregiver_programs",
  
  ROLE = "role",
  MY_COMPANY = "account_profile",
  BILLING = "services_pending_billing",
  ACCOUNT_PROFILE = "account_profile",
  SERVICES_PENDING_BILLING = "services_pending_billing",
  BILLED_CLAIMS = "billed_claims",
  BILLING_CODE = "billing_code",
  PAYERS = "payers",
  SESSION_CONFIG = "session_config",
  SERVICE_PLAN_CONFIG = "service_plan_config",
  SUPERVISION_CONFIG = "supervision_config",
  CASE_SUPERVISION = "case_supervision",
  PROVIDER_ON_FILE = "provider_on_file",
  PHYSICIANS = "physicians",
  SERVICE_PLANS = "service_plans",
  MONTHLY_REPORT = "monthly_report",
  CLINICAL_DOCUMENTS = "clinical_documents",
  HR_DOCUMENTS = "hr_documents",
  AGREEMENTS = "agreements",
  APPLICANTS = "applicants",
  
  DATASHEETS = "datasheets",
  ON_SITE_COLLECTION = "on_site_collection",
  CHARTS = "charts",
  DATA_ANALYSIS = "data_analysis",
  RAW_DATA = "raw_data",
  
  SIGNATURES_CAREGIVER = "signatures_caregiver",
  /** Temporary Data Collection editing on locked notes (SCRUM-309) */
  DATA_COLLECTION_ACCESS = "data_collection_access",
  
  SESSION_NOTE_CONFIGURATION = "session_note_configuration",
  CLINICAL_MONTHLY_CONFIGURATION = "clinical_monthly_configuration",
  SERVICE_LOG_CONFIGURATION = "service_log_configuration",
  MONTHLY_SUPERVISIONS_CONFIGURATION = "monthly_supervisions_configuration",
  ASSESSMENT_CONFIGURATION = "assessment_configuration",
}

/**
 * Parses a permission entry: `moduleName-31` or `backend-uuid-31` (JWT often uses UUID prefix).
 * The numeric suffix is always the last `-<digits>` segment.
 */
export function parsePermission(permission: string): { module: string; value: number } | null {
  const match = permission.match(/^(.+)-(\d+)$/)
  if (!match) return null

  const prefix = match[1]
  const value = parseInt(match[2], 10)
  if (isNaN(value)) return null

  const rawModule =
    getPermissionName(prefix) ?? LEGACY_PERMISSION_ID_TO_MODULE[prefix] ?? prefix
  const module = normalizePermissionModule(rawModule)
  return { module, value }
}

function findPermissionForModule(
  permissions: string[],
  module: PermissionModule | string,
): string | undefined {
  const moduleStr = String(module)
  return permissions.find((p) => parsePermission(p)?.module === moduleStr)
}

export function hasModulePermission(
  permissions: string[],
  module: PermissionModule | string,
  action: PermissionAction
): boolean {
  const permission = findPermissionForModule(permissions, module)
  if (!permission) return false

  const parsed = parsePermission(permission)
  if (!parsed) return false

  return (parsed.value & action) === action
}

export function canRead(permissions: string[], module: PermissionModule | string): boolean {
  return hasModulePermission(permissions, module, PermissionAction.READ)
}

export function canCreate(permissions: string[], module: PermissionModule | string): boolean {
  return hasModulePermission(permissions, module, PermissionAction.CREATE)
}

export function canEdit(permissions: string[], module: PermissionModule | string): boolean {
  return hasModulePermission(permissions, module, PermissionAction.EDIT)
}

export function canDelete(permissions: string[], module: PermissionModule | string): boolean {
  return hasModulePermission(permissions, module, PermissionAction.DELETE)
}

export function canBlock(permissions: string[], module: PermissionModule | string): boolean {
  return hasModulePermission(permissions, module, PermissionAction.BLOCK)
}

export function canView(permissions: string[], module: PermissionModule | string): boolean {
  const value = getModulePermissionValue(permissions, module)
  return value > 0
}

export function getModulePermissionValue(permissions: string[], module: PermissionModule | string): number {
  const permission = findPermissionForModule(permissions, module)
  if (!permission) return 0

  const parsed = parsePermission(permission)
  return parsed?.value ?? 0
}

export function createPermissionString(module: PermissionModule | string, value: number): string {
  return `${module}-${value}`
}

export function setModulePermission(
  permissions: string[],
  module: PermissionModule | string,
  value: number
): string[] {
  const moduleStr = String(module)
  const filtered = permissions.filter((p) => parsePermission(p)?.module !== moduleStr)

  if (value > 0) {
    filtered.push(createPermissionString(module, value))
  }

  return filtered
}

export function getModuleActions(permissions: string[], module: PermissionModule | string): PermissionAction[] {
  const value = getModulePermissionValue(permissions, module)
  const actions: PermissionAction[] = []
  
  if (value & PermissionAction.READ) actions.push(PermissionAction.READ)
  if (value & PermissionAction.CREATE) actions.push(PermissionAction.CREATE)
  if (value & PermissionAction.EDIT) actions.push(PermissionAction.EDIT)
  if (value & PermissionAction.DELETE) actions.push(PermissionAction.DELETE)
  if (value & PermissionAction.BLOCK) actions.push(PermissionAction.BLOCK)
  if (value & PermissionAction.SIGN) actions.push(PermissionAction.SIGN)
  
  return actions
}

export function permissionsToObject(permissions: string[]): Record<string, number> {
  const obj: Record<string, number> = {}
  
  permissions.forEach(permission => {
    const parsed = parsePermission(permission)
    if (parsed) {
      obj[parsed.module] = parsed.value
    }
  })
  
  return obj
}

export function objectToPermissions(obj: Record<string, number>): string[] {
  return Object.entries(obj)
    .filter(([_, value]) => value > 0)
    .map(([module, value]) => createPermissionString(module, value))
}

export function debugPermissions(permissions: string[], module: PermissionModule | string): void {
  console.group(`🔍 Debug Permissions for module: ${module}`)

  const permission = findPermissionForModule(permissions, module)
  console.log("📋 All permissions:", permissions)
  console.log(`🎯 Looking for module: "${module}"`)
  console.log(`✅ Found permission:`, permission || "❌ NOT FOUND")
  
  if (permission) {
    const parsed = parsePermission(permission)
    if (parsed) {
      console.log(`📊 Parsed value: ${parsed.value}`)
      console.log(`✓ Can CREATE:`, !!(parsed.value & PermissionAction.CREATE))
      console.log(`✓ Can EDIT:`, !!(parsed.value & PermissionAction.EDIT))
      console.log(`✓ Can DELETE:`, !!(parsed.value & PermissionAction.DELETE))
      console.log(`✓ Can BLOCK:`, !!(parsed.value & PermissionAction.BLOCK))
    }
  }
  
  console.groupEnd()
}
