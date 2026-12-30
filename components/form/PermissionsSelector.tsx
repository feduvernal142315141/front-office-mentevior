"use client"

import { useFormContext } from "react-hook-form"
import { Checkbox } from "@/components/custom/Checkbox"
import { 
  PermissionModule, 
  PermissionAction,
  permissionsToObject,
  objectToPermissions,
  getModuleActions
} from "@/lib/utils/permissions-new"
import { useState, useEffect, Fragment } from "react"
import { ChevronRight, Check, Eraser, Eye, ShieldCheck, UserCheck } from "lucide-react"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip"
import { isHiddenPermissionModule } from "@/lib/constants/hidden-modules"

type PermissionRow = { key: PermissionModule; label: string }

function visibleRows(rows: PermissionRow[]): PermissionRow[] {
  return rows.filter((row) => !isHiddenPermissionModule(row.key))
}

const CORE_MODULES = visibleRows([
  { key: PermissionModule.USERS_PROVIDERS, label: "Users" },
  { key: PermissionModule.CLIENTS, label: "Clients" },
  { key: PermissionModule.CLIENT_SERVICE_PLAN, label: "Client Service Plan" },
  { key: PermissionModule.CLINICAL_REVIEW, label: "Clinical Review" },
  { key: PermissionModule.SCHEDULE, label: "Schedules" },
  { key: PermissionModule.SESSION_NOTE, label: "Session Note" },
  { key: PermissionModule.CLINICAL_MONTHLY, label: "Clinical Monthly" },
  { key: PermissionModule.MONTHLY_SUPERVISIONS, label: "Monthly Supervisions" },
  { key: PermissionModule.CASE_SUPERVISION, label: "Case Supervision Log" },
  { key: PermissionModule.SERVICE_LOG, label: "Service Log" },
  { key: PermissionModule.ASSESSMENT, label: "Assessment" },
])

const BEHAVIOR_PLAN = {
  key: PermissionModule.BEHAVIOR_PLAN,
  label: "Behavior Plan",
  children: visibleRows([
    { key: PermissionModule.MALADAPTIVE_BEHAVIORS, label: "Maladaptive Behaviors" },
    { key: PermissionModule.REPLACEMENT_PROGRAMS, label: "Replacement Programs" },
    { key: PermissionModule.CAREGIVER_PROGRAMS, label: "Caregiver Programs" },
  ]),
}

const DATA_COLLECTION = {
  label: "Data Collection",
  children: visibleRows([
    { key: PermissionModule.DATASHEETS, label: "Datasheets" },
    { key: PermissionModule.ON_SITE_COLLECTION, label: "On-site Collection" },
    { key: PermissionModule.CHARTS, label: "Charts" },
    { key: PermissionModule.DATA_ANALYSIS, label: "Data Analysis" },
    { key: PermissionModule.RAW_DATA, label: "Raw Data" },
  ]),
}

const BILLING = {
  label: "Billing",
  children: visibleRows([
    { key: PermissionModule.SERVICES_PENDING_BILLING, label: "Services Pending Billing" },
    { key: PermissionModule.BILLED_CLAIMS, label: "Batch Claims" },
    { key: PermissionModule.BILLING_CODE, label: "Billing Codes" },
    { key: PermissionModule.PAYERS, label: "Payers" },
  ]),
}

const TEMPLATE_DOCUMENTS = {
  label: "Template Documents",
  children: visibleRows([
    { key: PermissionModule.SESSION_NOTE_CONFIGURATION, label: "Session Note" },
    { key: PermissionModule.SERVICE_LOG_CONFIGURATION, label: "Service Log" },
    { key: PermissionModule.CLINICAL_MONTHLY_CONFIGURATION, label: "Clinical Monthly" },
    { key: PermissionModule.MONTHLY_SUPERVISIONS_CONFIGURATION, label: "Monthly Supervision" },
    { key: PermissionModule.ASSESSMENT_CONFIGURATION, label: "Assessment" },
  ]),
}

const DOCUMENTS = {
  label: "Documents",
  children: visibleRows([
    { key: PermissionModule.CLINICAL_DOCUMENTS, label: "Clinical Documents" },
    { key: PermissionModule.HR_DOCUMENTS, label: "HR Documents" },
  ]),
}

const MY_COMPANY_MODULES = visibleRows([
  { key: PermissionModule.SESSION_CONFIG, label: "Session" },
  { key: PermissionModule.SERVICE_PLAN_CONFIG, label: "Service Plan Events" },
  { key: PermissionModule.SUPERVISION_CONFIG, label: "Supervision" },
  { key: PermissionModule.ROLE, label: "Roles" },
  { key: PermissionModule.ACCOUNT_PROFILE, label: "Account Profile" },
  { key: PermissionModule.PHYSICIANS, label: "Referring Physicians" },
  { key: PermissionModule.PROVIDER_ON_FILE, label: "Providers on File" },
  { key: PermissionModule.SERVICE_PLANS, label: "Service Plans" },
  { key: PermissionModule.MONTHLY_REPORT, label: "Monthly Report" },
  { key: PermissionModule.SIGNATURES_CAREGIVER, label: "Signatures Caregiver" },
  { key: PermissionModule.DATA_COLLECTION_ACCESS, label: "Data Collection Access" },
  { key: PermissionModule.AGREEMENTS, label: "Agreements" },
  { key: PermissionModule.APPLICANTS, label: "Applicants" },
])

const MY_COMPANY_EXPANDABLES = [
  BILLING,
  DATA_COLLECTION,
  TEMPLATE_DOCUMENTS,
  DOCUMENTS,
].filter((group) => group.children.length > 0)

const ALL_SELECTOR_MODULES = [
  ...CORE_MODULES.map((m) => m.key),
  ...BEHAVIOR_PLAN.children.map((c) => c.key),
  ...MY_COMPANY_EXPANDABLES.flatMap((group) => group.children.map((c) => c.key)),
  ...MY_COMPANY_MODULES.map((m) => m.key),
]

const ALL_COMPANY_SELECTOR_MODULES = [
  ...MY_COMPANY_EXPANDABLES.flatMap((group) => group.children.map((c) => c.key)),
  ...MY_COMPANY_MODULES.map((m) => m.key),
]

const ACTIONS = [
  { key: PermissionAction.READ, label: "Read" },
  { key: PermissionAction.CREATE, label: "Create" },
  { key: PermissionAction.EDIT, label: "Edit" },
  { key: PermissionAction.DELETE, label: "Delete" },
  { key: PermissionAction.BLOCK, label: "Block" },
  { key: PermissionAction.SIGN, label: "Sign" },
] as const

/**
 * Módulos de configuración (pantallas de setup de Session/Events): solo admiten
 * la acción Edit. Las demás acciones se muestran deshabilitadas y cualquier bit
 * extra que traiga un rol viejo se ignora al mostrar y al guardar.
 */
const EDIT_ONLY_MODULES = new Set<string>([
  PermissionModule.SESSION_CONFIG,
  PermissionModule.SERVICE_PLAN_CONFIG,
  PermissionModule.SUPERVISION_CONFIG,
])

/** Data Collection Access: read the list, grant (Create) and revoke (Edit); nothing is deleted. */
const READ_CREATE_EDIT = PermissionAction.READ | PermissionAction.CREATE | PermissionAction.EDIT

function allowedActionsMask(module: string): number {
  if (EDIT_ONLY_MODULES.has(module)) return PermissionAction.EDIT
  if (module === PermissionModule.DATA_COLLECTION_ACCESS) return READ_CREATE_EDIT
  if (module === PermissionModule.MONTHLY_SUPERVISIONS) return PermissionAction.ALL_WITH_SIGN
  return PermissionAction.ALL
}

function isActionAllowed(module: string, action: PermissionAction): boolean {
  return (allowedActionsMask(module) & action) === action
}

interface PermissionsSelectorProps {
  name?: string
  disabled?: boolean
}

export function PermissionsSelector({
  name = "permissions",
  disabled = false,
}: PermissionsSelectorProps) {
  const { setValue, watch } = useFormContext()
  const currentPermissions = watch(name) as string[] || []
  const [permissionsObj, setPermissionsObj] = useState<Record<string, number>>({})
  const [behaviorPlanExpanded, setBehaviorPlanExpanded] = useState(false)
  const [myCompanyExpanded, setMyCompanyExpanded] = useState(false)
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({})
  
  useEffect(() => {
    const obj = permissionsToObject(currentPermissions)
    setPermissionsObj(obj)
  }, [currentPermissions])
  
  /** Valor del módulo limitado a sus acciones permitidas. */
  const effectiveValue = (module: string): number => {
    return (permissionsObj[module] || 0) & allowedActionsMask(module)
  }

  const toggleAction = (module: string, action: PermissionAction) => {
    if (disabled || !isActionAllowed(module, action)) return

    const currentValue = effectiveValue(module)
    let newValue: number

    if (currentValue & action) {
      newValue = currentValue & ~action
    } else {
      newValue = currentValue | action
    }

    const newObj = { ...permissionsObj, [module]: newValue }
    setPermissionsObj(newObj)

    const newPermissions = objectToPermissions(newObj)
    setValue(name, newPermissions, { shouldDirty: true, shouldValidate: true })
  }

  const setModuleAccess = (module: string, value: number) => {
    if (disabled) return

    const newObj = { ...permissionsObj, [module]: value & allowedActionsMask(module) }
    setPermissionsObj(newObj)

    const newPermissions = objectToPermissions(newObj)
    setValue(name, newPermissions, { shouldDirty: true, shouldValidate: true })
  }

  const hasAction = (module: string, action: PermissionAction): boolean => {
    return (effectiveValue(module) & action) === action
  }

  const hasFullAccess = (module: string): boolean => {
    const mask = allowedActionsMask(module)
    return effectiveValue(module) === mask
  }

  const hasAnyPermission = (module: string): boolean => {
    return effectiveValue(module) > 0
  }
  
  const toggleAllMyCompany = () => {
    const allHaveFullAccess = ALL_COMPANY_SELECTOR_MODULES.every(m => hasFullAccess(m))
    
    const newObj = { ...permissionsObj }
    ALL_COMPANY_SELECTOR_MODULES.forEach(m => {
      newObj[m] = allHaveFullAccess ? 0 : allowedActionsMask(m)
    })
    
    setPermissionsObj(newObj)
    const newPermissions = objectToPermissions(newObj)
    setValue(name, newPermissions, { shouldDirty: true, shouldValidate: true })
  }
  
  const allMyCompanyChildModules = ALL_COMPANY_SELECTOR_MODULES
  const allMyCompanySelected = allMyCompanyChildModules.every(m => hasFullAccess(m))
  const someMyCompanySelected = allMyCompanyChildModules.some(m => hasAnyPermission(m))
  
  const selectAllPermissions = () => {
    if (disabled) return
    
    const allModules = ALL_SELECTOR_MODULES

    const newObj: Record<string, number> = {}
    allModules.forEach(m => {
      newObj[m] = allowedActionsMask(m)
    })
    
    setPermissionsObj(newObj)
    const newPermissions = objectToPermissions(newObj)
    setValue(name, newPermissions, { shouldDirty: true, shouldValidate: true })
  }
  
  const clearAllPermissions = () => {
    if (disabled) return
    
    setPermissionsObj({})
    setValue(name, [], { shouldDirty: true, shouldValidate: true })
  }
  
  const applyPreset = (preset: 'readonly' | 'clinical' | 'supervisor') => {
    if (disabled) return
    
    const newObj: Record<string, number> = {}
    
    if (preset === 'readonly') {
      // Read Only: Solo lectura en TODOS los módulos (Core + Behavior Plan + Company Configuration expandables).
      // Los módulos solo-Edit no admiten Read, así que quedan fuera.
      const allModules = ALL_SELECTOR_MODULES
      allModules.forEach(m => {
        if (isActionAllowed(m, PermissionAction.READ)) {
          newObj[m] = PermissionAction.READ
        }
      })
    } else if (preset === 'clinical') {
      const clinicalModules = [
        PermissionModule.CLIENTS,
        PermissionModule.SCHEDULE,
        PermissionModule.SESSION_NOTE,
        PermissionModule.MONTHLY_SUPERVISIONS,
        PermissionModule.SERVICE_LOG,
        PermissionModule.ASSESSMENT,
      ]
      clinicalModules.forEach(m => {
        newObj[m] = allowedActionsMask(m)
      })
    } else if (preset === 'supervisor') {
      const supervisorModules = [
        PermissionModule.USERS_PROVIDERS,
        PermissionModule.CLIENTS,
        PermissionModule.SCHEDULE,
        PermissionModule.SESSION_NOTE,
        PermissionModule.CLINICAL_MONTHLY,
        PermissionModule.MONTHLY_SUPERVISIONS,
        PermissionModule.SERVICE_LOG,
        PermissionModule.ASSESSMENT,
        PermissionModule.CASE_SUPERVISION,
      ]
      
      supervisorModules.forEach(m => {
        newObj[m] = allowedActionsMask(m)
      })
    }
    
    setPermissionsObj(newObj)
    const newPermissions = objectToPermissions(newObj)
    setValue(name, newPermissions, { shouldDirty: true, shouldValidate: true })
  }
  
  const totalModulesWithPermissions = Object.keys(permissionsObj).filter(m => effectiveValue(m) > 0).length
  const totalModulesWithFullAccess = Object.keys(permissionsObj).filter(m => hasFullAccess(m) && effectiveValue(m) > 0).length
  
  // Detect which preset is currently active
  const detectActivePreset = (): 'readonly' | 'clinical' | 'supervisor' | null => {
    const allModules = ALL_SELECTOR_MODULES
    const readableModules = allModules.filter(m => isActionAllowed(m, PermissionAction.READ))
    const matchesReadOnly = readableModules.every(m => permissionsObj[m] === PermissionAction.READ) &&
      totalModulesWithPermissions === readableModules.length
    if (matchesReadOnly) {
      return 'readonly'
    }

    const clinicalCoreModules = [
      PermissionModule.CLIENTS,
      PermissionModule.SCHEDULE,
      PermissionModule.SESSION_NOTE,
      PermissionModule.MONTHLY_SUPERVISIONS,
      PermissionModule.SERVICE_LOG,
      PermissionModule.ASSESSMENT,
    ]
    
    const hasClinicalModules = clinicalCoreModules.every(m => permissionsObj[m] === allowedActionsMask(m))
    const hasNoClinicalMonthly = !permissionsObj[PermissionModule.CLINICAL_MONTHLY]
    const extraClinical = Object.entries(permissionsObj).filter(([key, value]) => (
      value > 0 &&
      !isHiddenPermissionModule(key) &&
      !clinicalCoreModules.includes(key as PermissionModule)
    ))
    
    if (hasClinicalModules && hasNoClinicalMonthly && extraClinical.length === 0) {
      return 'clinical'
    }
    
    const supervisorCoreModules = [
      PermissionModule.USERS_PROVIDERS,
      PermissionModule.CLIENTS,
      PermissionModule.SCHEDULE,
      PermissionModule.SESSION_NOTE,
      PermissionModule.CLINICAL_MONTHLY,
      PermissionModule.MONTHLY_SUPERVISIONS,
      PermissionModule.SERVICE_LOG,
      PermissionModule.ASSESSMENT,
      PermissionModule.CASE_SUPERVISION,
    ]
    const hasSupervisorModules = supervisorCoreModules.every(m => permissionsObj[m] === allowedActionsMask(m))
    const extraSupervisor = Object.entries(permissionsObj).filter(([key, value]) => (
      value > 0 &&
      !isHiddenPermissionModule(key) &&
      !supervisorCoreModules.includes(key as PermissionModule)
    ))
    
    if (hasSupervisorModules && extraSupervisor.length === 0) {
      return 'supervisor'
    }
    
    return null
  }
  
  const activePreset = detectActivePreset()
  const allPermissionsSelected = ALL_SELECTOR_MODULES.every((m) => hasFullAccess(m))

  const getAccessLevelBadge = (moduleKey: string) => {
    const value = effectiveValue(moduleKey)
    const actions = getModuleActions([`${moduleKey}-${value}`], moduleKey)

    if (value === 0) return null

    if (value === allowedActionsMask(moduleKey)) {
      return (
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-200 border-emerald-300 cursor-help transition-all duration-120">
              <Check className="w-3 h-3 mr-1" />
              Full Access
            </Badge>
          </TooltipTrigger>
          <TooltipContent side="left" className="bg-slate-900 text-white">
            All permissions enabled (Read, Create, Edit, Delete, Block, Sign)
          </TooltipContent>
        </Tooltip>
      )
    }
    
    const actionCount = actions.length
    let badgeColor = "bg-blue-50 text-blue-700 border-blue-200"
    
    if (actionCount === 4) {
      badgeColor = "bg-cyan-50 text-cyan-700 border-cyan-200"
    } else if (actionCount === 3) {
      badgeColor = "bg-sky-50 text-sky-700 border-sky-200"
    } else if (actionCount === 2) {
      badgeColor = "bg-amber-50 text-amber-700 border-amber-200"
    } else if (actionCount === 1) {
      badgeColor = "bg-slate-100 text-slate-700 border-slate-300"
    }
    
    const actionNames = actions.map((a: PermissionAction) => {
      if (a === PermissionAction.READ) return "Read"
      if (a === PermissionAction.CREATE) return "Create"
      if (a === PermissionAction.EDIT) return "Edit"
      if (a === PermissionAction.DELETE) return "Delete"
      if (a === PermissionAction.BLOCK) return "Block"
      if (a === PermissionAction.SIGN) return "Sign"
      return ""
    }).filter(Boolean).join(", ")
    
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="outline" className={`${badgeColor} cursor-help transition-all duration-120`}>
            Limited
          </Badge>
        </TooltipTrigger>
        <TooltipContent side="left" className="bg-slate-900 text-white">
          {actionNames}
        </TooltipContent>
      </Tooltip>
    )
  }
  
  const renderExpandableWithRealChildren = (
    module: { label: string; children: { key: PermissionModule; label: string }[] },
    isExpanded: boolean,
    toggleExpanded: () => void
  ) => {
    const childrenWithPermissions = module.children.filter(c => hasAnyPermission(c.key))
    const allChildrenHavePermission = childrenWithPermissions.length === module.children.length && childrenWithPermissions.length > 0
    const someChildrenHavePermission = childrenWithPermissions.length > 0
    
    const toggleAllChildren = (checked: boolean) => {
      const newObj = { ...permissionsObj }
      module.children.forEach(child => {
        newObj[child.key] = checked ? allowedActionsMask(child.key) : 0
      })
      setPermissionsObj(newObj)
      const newPermissions = objectToPermissions(newObj)
      setValue(name, newPermissions, { shouldDirty: true, shouldValidate: true })
    }
    
    return (
      <Fragment key={module.label}>
        <tr className={cn(
          "transition-all duration-150",
          someChildrenHavePermission && "bg-blue-50/30",
          "hover:bg-slate-50/80 hover:shadow-[inset_0_0_0_1px_rgba(148,163,184,0.1)]"
        )}>
          <td className="px-6 py-3">
            <div className="flex items-center gap-3">
              <Checkbox
                checked={allChildrenHavePermission}
                indeterminate={someChildrenHavePermission && !allChildrenHavePermission}
                onCheckedChange={toggleAllChildren}
                disabled={disabled}
                size="sm"
              />
              <button
                type="button"
                onClick={toggleExpanded}
                className="flex items-center gap-2 text-sm font-medium transition-colors hover:text-[#037ECC]"
              >
                <ChevronRight 
                  className={cn(
                    "w-4 h-4 text-slate-400 transition-transform duration-200",
                    isExpanded && "rotate-90"
                  )} 
                />
                <span className={someChildrenHavePermission ? "text-slate-800" : "text-slate-500"}>
                  {module.label}
                </span>
                <Badge variant="outline" className="bg-slate-50 text-slate-600 border-slate-200 text-[10px] px-1.5 py-0">
                  {module.children.length} sub-modules
                </Badge>
              </button>
            </div>
          </td>
          
          <td colSpan={6} className="px-4 py-3 text-center">
          </td>
          
          <td className="px-6 py-3 text-right">
            {allChildrenHavePermission ? (
              <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-200 border-emerald-200">
                <Check className="w-3 h-3 mr-1" />
                All Selected
              </Badge>
            ) : someChildrenHavePermission ? (
              <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200">
                {childrenWithPermissions.length} of {module.children.length}
              </Badge>
            ) : null}
          </td>
        </tr>
        
        {isExpanded && module.children.map((child) => renderModuleRow(child, true))}
      </Fragment>
    )
  }
  
  const renderModuleRow = (module: { key: PermissionModule; label: string; hasChildren?: boolean }, isChild = false) => {
    const isChecked = hasAnyPermission(module.key)
    const isFull = hasFullAccess(module.key)
    
    return (
      <tr 
        key={module.key}
        className={cn(
          "transition-all duration-120 group",
          isChecked && "bg-blue-50/20",
          "hover:bg-gradient-to-r hover:from-[#037ECC]/5 hover:to-transparent",
          "border-b border-slate-100/50"
        )}
      >
        <td className="py-3 px-6">
          <div className={cn("flex items-center gap-3", isChild && "pl-6")}>
            <Checkbox
              checked={isChecked}
              onCheckedChange={(checked) => {
                setModuleAccess(module.key, checked ? PermissionAction.ALL : 0)
              }}
              disabled={disabled}
              size="sm"
            />
            <span className={cn(
              "text-sm font-medium transition-colors",
              isChecked ? "text-slate-800" : "text-slate-500"
            )}>
              {module.label}
            </span>
            {module.hasChildren && (
              <span className="text-xs text-slate-400 ml-1">
                (has sub-items)
              </span>
            )}
          </div>
        </td>
        
        {ACTIONS.map(({ key: action, label }) => (
          <td key={action} className="px-4 py-3 text-center">
            <div className="flex items-center justify-center">
              <Checkbox
                checked={hasAction(module.key, action)}
                onCheckedChange={() => toggleAction(module.key, action)}
                disabled={disabled || !isActionAllowed(module.key, action)}
                size="sm"
              />
            </div>
          </td>
        ))}
        
        <td className="px-6 py-3 text-right">
          {getAccessLevelBadge(module.key)}
        </td>
      </tr>
    )
  }
  
  return (
    <div className="space-y-6">
      <div className="sticky top-0 z-40 bg-white/80 backdrop-blur-lg border-b border-slate-200/50 px-6 py-3 shadow-sm -mt-2 mb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider mr-1">Presets</span>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => applyPreset('readonly')}
                  disabled={disabled}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-3 py-1.5",
                    "text-xs font-medium rounded-lg",
                    "disabled:opacity-50 disabled:cursor-not-allowed",
                    "transition-all duration-150",
                    "shadow-sm hover:shadow",
                    activePreset === 'readonly'
                      ? "bg-blue-500 text-white border-blue-500 ring-2 ring-blue-500/20"
                      : "bg-white text-slate-700 border border-slate-200 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700"
                  )}
                >
                  <Eye className="w-3.5 h-3.5" />
                  Read Only
                </button>
              </TooltipTrigger>
              <TooltipContent className="bg-slate-900 text-white">
                View-only access to all modules (Read permission only)
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => applyPreset('clinical')}
                  disabled={disabled}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-3 py-1.5",
                    "text-xs font-medium rounded-lg",
                    "disabled:opacity-50 disabled:cursor-not-allowed",
                    "transition-all duration-150",
                    "shadow-sm hover:shadow",
                    activePreset === 'clinical'
                      ? "bg-purple-500 text-white border-purple-500 ring-2 ring-purple-500/20"
                      : "bg-white text-slate-700 border border-slate-200 hover:bg-purple-50 hover:border-purple-300 hover:text-purple-700"
                  )}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Clinical RBT
                </button>
              </TooltipTrigger>
              <TooltipContent className="bg-slate-900 text-white">
                Default permissions for RBT clinical staff
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => applyPreset('supervisor')}
                  disabled={disabled}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-3 py-1.5",
                    "text-xs font-medium rounded-lg",
                    "disabled:opacity-50 disabled:cursor-not-allowed",
                    "transition-all duration-150",
                    "shadow-sm hover:shadow",
                    activePreset === 'supervisor'
                      ? "bg-emerald-500 text-white border-emerald-500 ring-2 ring-emerald-500/20"
                      : "bg-white text-slate-700 border border-slate-200 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-700"
                  )}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  Supervisor
                </button>
              </TooltipTrigger>
              <TooltipContent className="bg-slate-900 text-white">
                Can create, edit, and supervise but not delete critical data
              </TooltipContent>
            </Tooltip>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={clearAllPermissions}
              disabled={disabled || totalModulesWithPermissions === 0}
              className="
                inline-flex items-center gap-1.5 px-3 py-1.5 
                text-xs font-medium text-slate-600
                bg-white border border-slate-200 rounded-lg
                hover:bg-red-50 hover:border-red-200 hover:text-red-700
                disabled:opacity-50 disabled:cursor-not-allowed
                transition-all duration-150
                shadow-sm hover:shadow
              "
            >
              <Eraser className="w-3.5 h-3.5" />
              Clear
            </button>
            <button
              type="button"
              onClick={selectAllPermissions}
              disabled={disabled}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5",
                "text-xs font-medium rounded-lg",
                "disabled:opacity-50 disabled:cursor-not-allowed",
                "transition-all duration-150",
                "shadow-sm hover:shadow-md",
                allPermissionsSelected
                  ? "bg-gradient-to-r from-[#037ECC] to-[#0369a8] text-white ring-2 ring-[#037ECC]/20"
                  : "bg-white text-slate-700 border border-slate-200 hover:bg-[#037ECC]/5 hover:border-[#037ECC]/30 hover:text-[#037ECC]"
              )}
            >
              <Check className="w-3.5 h-3.5" />
              Select All
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="px-6 py-4 bg-gradient-to-r from-slate-50 to-white border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-800">Core Modules</h3>
          <p className="text-xs text-slate-500 mt-1">Configure permissions for main system modules</p>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200/60 bg-slate-50/30">
                <th className="px-6 py-3 text-left text-xs font-medium text-[#037ECC]/80 uppercase tracking-wider">
                  Module Name
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-[#037ECC]/80 uppercase tracking-wider">
                  Read
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-[#037ECC]/80 uppercase tracking-wider">
                  Create
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-[#037ECC]/80 uppercase tracking-wider">
                  Edit
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-[#037ECC]/80 uppercase tracking-wider">
                  Delete
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-[#037ECC]/80 uppercase tracking-wider">
                  Block
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-[#037ECC]/80 uppercase tracking-wider">
                  Sign
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-[#037ECC]/80 uppercase tracking-wider">
                  Access Level
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {CORE_MODULES.map((module) => renderModuleRow(module))}
              
              {BEHAVIOR_PLAN.children.length > 0 && renderExpandableWithRealChildren(
                BEHAVIOR_PLAN,
                behaviorPlanExpanded,
                () => setBehaviorPlanExpanded(!behaviorPlanExpanded)
              )}
            </tbody>
          </table>
        </div>
      </div>
      
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="w-full px-6 py-4 bg-gradient-to-r from-slate-50 to-white border-b border-slate-200 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMyCompanyExpanded(!myCompanyExpanded)}
            className="flex items-center gap-3 hover:opacity-80 transition-opacity"
          >
            <ChevronRight 
              className={cn(
                "w-5 h-5 text-slate-400 transition-transform duration-200",
                myCompanyExpanded && "rotate-90"
              )} 
            />
            <div className="text-left">
              <h3 className="text-base font-semibold text-slate-800">Company Configuration</h3>
              <p className="text-xs text-slate-500 mt-1">
                Configure permissions for company management modules
              </p>
            </div>
          </button>
          
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (disabled) return
                const newObj = { ...permissionsObj }
                allMyCompanyChildModules.forEach((m: string) => {
                  newObj[m] = 0
                })
                setPermissionsObj(newObj)
                const newPermissions = objectToPermissions(newObj)
                setValue(name, newPermissions, { shouldDirty: true, shouldValidate: true })
              }}
              disabled={disabled || !someMyCompanySelected}
              className="
                inline-flex items-center gap-1.5 px-2.5 py-1.5 
                text-xs font-medium text-slate-600
                bg-white border border-slate-200 rounded-lg
                hover:bg-red-50 hover:border-red-200 hover:text-red-700
                disabled:opacity-50 disabled:cursor-not-allowed
                transition-all duration-150
                shadow-sm hover:shadow
              "
            >
              <Eraser className="w-3 h-3" />
              Clear
            </button>
            <button
              type="button"
              onClick={() => toggleAllMyCompany()}
              disabled={disabled}
              className={cn(
                "inline-flex items-center gap-1.5 px-2.5 py-1.5",
                "text-xs font-medium rounded-lg",
                "disabled:opacity-50 disabled:cursor-not-allowed",
                "transition-all duration-150",
                "shadow-sm hover:shadow-md",
                allMyCompanySelected
                  ? "bg-gradient-to-r from-[#037ECC] to-[#0369a8] text-white ring-2 ring-[#037ECC]/20"
                  : "bg-white text-slate-700 border border-slate-200 hover:bg-[#037ECC]/5 hover:border-[#037ECC]/30 hover:text-[#037ECC]"
              )}
            >
              <Check className="w-3 h-3" />
              Select All
            </button>
          </div>
        </div>
        
        {myCompanyExpanded && (
          <div className="animate-in slide-in-from-top-2 duration-200">
            
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200/60 bg-slate-50/30">
                    <th className="px-6 py-3 text-left text-xs font-medium text-[#037ECC]/80 uppercase tracking-wider">
                      Module Name
                    </th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-[#037ECC]/80 uppercase tracking-wider">
                      Read
                    </th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-[#037ECC]/80 uppercase tracking-wider">
                      Create
                    </th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-[#037ECC]/80 uppercase tracking-wider">
                      Edit
                    </th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-[#037ECC]/80 uppercase tracking-wider">
                      Delete
                    </th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-[#037ECC]/80 uppercase tracking-wider">
                      Block
                    </th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-[#037ECC]/80 uppercase tracking-wider">
                      Sign
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-[#037ECC]/80 uppercase tracking-wider">
                      Access Level
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {MY_COMPANY_EXPANDABLES.map((group) => (
                    <Fragment key={group.label}>
                      {renderExpandableWithRealChildren(
                        group,
                        Boolean(expandedGroups[group.label]),
                        () => setExpandedGroups((prev) => ({
                          ...prev,
                          [group.label]: !prev[group.label],
                        }))
                      )}
                    </Fragment>
                  ))}
                  
                  {MY_COMPANY_MODULES.map((module) => renderModuleRow(module))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div className="bg-blue-50/50 border border-blue-200/50 rounded-lg px-4 py-3">
        <div className="flex items-center gap-2 text-sm text-blue-800">
          <div className="w-2 h-2 rounded-full bg-blue-500" />
          <span>
            <strong>{Object.keys(permissionsObj).filter((key) => effectiveValue(key) > 0 && !isHiddenPermissionModule(key)).length}</strong> modules with permissions •
            <strong className="ml-2">{Object.keys(permissionsObj).filter((key) => hasFullAccess(key) && effectiveValue(key) > 0 && !isHiddenPermissionModule(key)).length}</strong> with full access
          </span>
        </div>
      </div>
    </div>
  )
}
