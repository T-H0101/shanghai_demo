/**
 * lib/api/api-providers.ts
 * API Providers — 仅在 API 模式 (NEXT_PUBLIC_API_MODE !== "mock") 下使用。
 *
 * R.90 PR 前修复: 本文件**禁止** import mock provider / mock 数据 /
 * lib/mock/*。Mock 模式的选择在 `lib/api/index.ts` 完成, 这里只负责
 * 调用真实 /api/* 端点, 失败时抛 `ApiUnavailableError`。
 *
 * 边界:
 * - 这里不 import 任何 mock 数据, 不调用 mockXxxProvider, 不引用 lib/mock/*。
 * - 失败统一抛 ApiUnavailableError (UI 应捕获并展示 blocked_by_external_system)。
 * - 真实后端不可达 / 端点不存在 / 端点返回 error, 全部由 fetchWithFallback 抛错。
 *
 * 与 lib/api/index.ts 的关系:
 *   index.ts 决定:  mode==="api"  -> 使用本文件的 apiXxxProvider
 *                   mode==="mock" -> 使用 mockXxxProvider
 *   本文件不感知 mock 模式存在, 完全无 mock 字面量.
 */

import type {
  SiteProvider, TaskProvider, UserProvider, RackProvider,
  TaskFilters, CreateTaskInput,
  ConsistencyReport, SyncResult,
} from "./providers"
import { fetchWithFallback, ApiUnavailableError } from "./fallback"
import { httpStatusMessage } from "./http-error"
import type { RackSlotDetailDTO } from "./dto"
import type { TaskItem } from "@/lib/types/task"
import type { Rack } from "@/lib/types/rack"
import {
  type RackListCategory,
  type RackListStats,
} from "@/lib/devices/rack-list-query"

const API_BASE = ""

export { ApiUnavailableError }

/**
 * Dashboard 数据（从 tasks/ racks/ sites 聚合）
 * 调用 /api/dashboard/summary 真实端点; 端点不存在时 fetchWithFallback 抛 ApiUnavailableError.
 */
export async function fetchDashboardSummary() {
  return fetchWithFallback(
    `${API_BASE}/api/dashboard/summary`,
    undefined, // R.90: API 模式不允许 mock fallback
    "DashboardSummary"
  )
}

// ============================================================
// API Site Provider — 纯 /api/* 端点
// ============================================================

export const apiSiteProvider: SiteProvider = {
  getAll: async () => {
    return fetchWithFallback(
      `${API_BASE}/api/sites`,
      undefined,
      "SiteProvider.getAll"
    )
  },

  getById: async (id: string) => {
    const sites = (await fetchWithFallback(
      `${API_BASE}/api/sites`,
      undefined,
      "SiteProvider.getById"
    )) as any[]
    return sites.find((s: any) => s.id === id)
  },

  getStats: async () => {
    return fetchWithFallback(
      `${API_BASE}/api/dashboard/summary`,
      undefined,
      "SiteProvider.getStats"
    ).then((data: any) => data?.sites ?? null)
  },

  // R.90: 写方法在 API 模式下不通过 provider 暴露 (走 /api/sync/* + Agent pull).
  // 这里抛 ApiUnavailableError, 让 UI 走 control_command 队列.
  syncSite: async (id: string) => {
    throw new ApiUnavailableError(
      "Site",
      "syncSite",
      "API mode: syncSite 必须走 control_command 队列 (R.88 contract), 不允许 provider 直接 mock"
    )
  },

  checkConsistency: async (id: string): Promise<ConsistencyReport> => {
    throw new ApiUnavailableError(
      "Site",
      "checkConsistency",
      "API mode: checkConsistency 走 /api/sync/consistency 真实端点 (R.7)"
    )
  },
}

// ============================================================
// API Task Provider — 纯 /api/* 端点
// ============================================================

let _tasksDataSource: "database" | "fallback" = "fallback"

export function getTasksDataSource(): "database" | "fallback" {
  return _tasksDataSource
}

export interface TaskListPage {
  items: TaskItem[]
  total: number
  page: number
  pageSize: number
}

/** 分页任务列表（api 模式）；page/pageSize 默认 1/20 */
export async function fetchTasksPage(filters?: TaskFilters): Promise<TaskListPage> {
  const page = Math.max(1, filters?.page ?? 1)
  const pageSize = Math.min(200, Math.max(1, filters?.pageSize ?? 20))
  const params = new URLSearchParams()
  if (filters?.type && filters.type !== "all") params.set("type", filters.type)
  if (filters?.status) params.set("status", filters.status)
  if (filters?.siteCode) params.set("siteCode", filters.siteCode)
  else if (filters?.regionCode) params.set("regionCode", filters.regionCode)
  if (filters?.keyword) params.set("keyword", filters.keyword)
  if (filters?.deviceId) params.set("deviceId", filters.deviceId)
  else if (filters?.device) params.set("device", filters.device)
  if (filters?.statusFilter && filters.statusFilter !== "all") {
    params.set("statusFilter", filters.statusFilter)
  } else if (filters?.phase && filters.phase !== "all") {
    params.set("phase", filters.phase)
  }
  params.set("page", String(page))
  params.set("pageSize", String(pageSize))

  const response = await fetch(`${API_BASE}/api/tasks?${params.toString()}`, {
    cache: "no-store",
    credentials: "include",
  })
  if (!response.ok) throw new Error(httpStatusMessage(response.status))
  const json = await response.json()
  if (json.code !== 0) throw new Error(json.message ?? "tasks request failed")
  _tasksDataSource = json.source === "database" ? "database" : "fallback"
  const data = json.data
  if (Array.isArray(data)) {
    return { items: data, total: data.length, page, pageSize }
  }
  return {
    items: Array.isArray(data?.items) ? data.items : [],
    total: Number(data?.total) || 0,
    page: Number(data?.page) || page,
    pageSize: Number(data?.pageSize) || pageSize,
  }
}

export const apiTaskProvider: TaskProvider = {
  getAll: async (filters?: TaskFilters) => {
    try {
      const result = await fetchTasksPage({
        ...filters,
        page: filters?.page ?? 1,
        pageSize: filters?.pageSize ?? 100,
      })
      return result.items
    } catch (err) {
      _tasksDataSource = "fallback"
      throw new ApiUnavailableError("Task", "getAll", err)
    }
  },

  getById: async (id: string, siteCode?: string) => {
    const qs = siteCode ? `?siteCode=${encodeURIComponent(siteCode)}` : ""
    return fetchWithFallback(
      `${API_BASE}/api/tasks/${encodeURIComponent(id)}${qs}`,
      undefined,
      "TaskProvider.getById"
    )
  },

  getStats: async () => {
    return fetchWithFallback(
      `${API_BASE}/api/dashboard/summary`,
      undefined,
      "TaskProvider.getStats"
    ).then((data: any) => data?.tasks ?? null)
  },

  // 写方法: API 模式不暴露, 走 control_command 队列 (R.4.5).
  getLogs: async (taskId: string) => {
    throw new ApiUnavailableError(
      "Task",
      "getLogs",
      "API mode: task logs 走 /api/tasks/[id]/files + audit_log; provider 暂未实现"
    )
  },

  getAlerts: async () => {
    throw new ApiUnavailableError(
      "Task",
      "getAlerts",
      "API mode: alerts 走 /api/alerts 端点 (R.7A); provider 暂未实现"
    )
  },

  createTask: async (input: CreateTaskInput) => {
    throw new ApiUnavailableError(
      "Task",
      "createTask",
      "API mode: createTask 走 /api/tasks/create (R.4.5 control_command 队列)"
    )
  },

  updateTask: async (id: string, updates: any) => {
    throw new ApiUnavailableError(
      "Task",
      "updateTask",
      "API mode: updateTask 走 control_command 队列"
    )
  },

  advancePhase: async (id: string) => {
    throw new ApiUnavailableError("Task", "advancePhase", "API mode: control_command 队列")
  },

  pauseTask: async (id: string) => {
    throw new ApiUnavailableError("Task", "pauseTask", "API mode: control_command 队列")
  },

  resumeTask: async (id: string) => {
    throw new ApiUnavailableError("Task", "resumeTask", "API mode: control_command 队列")
  },

  retryTask: async (id: string) => {
    throw new ApiUnavailableError("Task", "retryTask", "API mode: control_command 队列")
  },

  completeTask: async (id: string) => {
    throw new ApiUnavailableError("Task", "completeTask", "API mode: control_command 队列")
  },

  failTask: async (id: string, reason: string) => {
    throw new ApiUnavailableError("Task", "failTask", "API mode: control_command 队列")
  },

  createTaskFromDevice: async (
    deviceId: string,
    taskType: any,
    params?: Record<string, string>
  ) => {
    throw new ApiUnavailableError(
      "Task",
      "createTaskFromDevice",
      "API mode: control_command 队列"
    )
  },
}

// ============================================================
// API Rack Provider — 纯 /api/* 端点
// ============================================================

let _racksDataSource: "database" | "empty" | "error" = "empty"

export function getRacksDataSource(): "database" | "empty" | "error" {
  return _racksDataSource
}

export async function fetchRackSlots(
  rackId: string,
  siteCode: string
): Promise<RackSlotDetailDTO> {
  const response = await fetch(
    `${API_BASE}/api/racks/${encodeURIComponent(rackId)}/slots?siteCode=${encodeURIComponent(siteCode)}`
  )
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const json = await response.json()
  if (json.code !== 0) throw new Error(json.message)
  return json.data
}

export type RackListPageQuery = {
  siteCode?: string
  regionCode?: string
  siteCodes?: string[] | null
  category?: RackListCategory
  keyword?: string
  page: number
  pageSize: number
}

export type RackListPageResult = {
  data: Rack[]
  total: number
  page: number
  pageSize: number
  scopeTotal: number
  siteCounts: Record<string, number>
  categoryCounts: Record<RackListCategory, number>
  stats: RackListStats
}

const EMPTY_CATEGORY_COUNTS: Record<RackListCategory, number> = {
  all: 0,
  hdd: 0,
  optical: 0,
  offline: 0,
  nas: 0,
  abnormal: 0,
}

export async function fetchRacksPage(
  query: RackListPageQuery,
): Promise<RackListPageResult> {
  const qs = new URLSearchParams()
  if (query.siteCode) qs.set("siteCode", query.siteCode)
  else if (query.regionCode) qs.set("regionCode", query.regionCode)
  if (query.siteCodes) qs.set("siteCodes", query.siteCodes.join(","))
  if (query.category && query.category !== "all") qs.set("category", query.category)
  if (query.keyword) qs.set("keyword", query.keyword)
  qs.set("page", String(Math.max(1, query.page || 1)))
  qs.set("pageSize", String(Math.max(1, query.pageSize || 50)))

  try {
    const response = await fetch(`${API_BASE}/api/racks?${qs.toString()}`, {
      cache: "no-store",
      credentials: "include",
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const json = await response.json()
    if (json.code !== 0) throw new Error(json.message)
    const racks = Array.isArray(json.data) ? json.data : []
    const meta = json.meta ?? {}
    const scopeTotal = Number(meta.scopeTotal ?? racks.length) || 0
    _racksDataSource = scopeTotal > 0 ? "database" : "empty"
    return {
      data: racks,
      total: Number(meta.total ?? racks.length) || 0,
      page: Number(meta.page ?? query.page) || 1,
      pageSize: Number(meta.pageSize ?? query.pageSize) || 50,
      scopeTotal,
      siteCounts: meta.siteCounts && typeof meta.siteCounts === "object" ? meta.siteCounts : {},
      categoryCounts: {
        ...EMPTY_CATEGORY_COUNTS,
        ...(meta.categoryCounts ?? {}),
      },
      stats: meta.stats ?? {
        total: 0,
        normal: 0,
        warning: 0,
        fault: 0,
        maintenance: 0,
        online: 0,
        offline: 0,
        totalCapacity: "0 B",
        remainingCapacity: "0 B",
        usedSlots: 0,
        totalSlotsAll: 0,
        avgUsage: 0,
      },
    }
  } catch (err) {
    _racksDataSource = "error"
    throw new ApiUnavailableError("Rack", "getPage", err)
  }
}

export const apiRackProvider: RackProvider = {
  getAll: async (siteCode?: string, regionCode?: string) => {
    const qs = new URLSearchParams()
    if (siteCode) qs.set("siteCode", siteCode)
    else if (regionCode) qs.set("regionCode", regionCode)
    const q = qs.toString()
    const url = q ? `${API_BASE}/api/racks?${q}` : `${API_BASE}/api/racks`

    try {
      const response = await fetch(url, { cache: "no-store", credentials: "include" })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const json = await response.json()
      if (json.code !== 0) throw new Error(json.message)
      const racks = Array.isArray(json.data) ? json.data : []
      _racksDataSource = racks.length > 0 ? "database" : "empty"
      return racks
    } catch (err) {
      _racksDataSource = "error"
      throw new ApiUnavailableError("Rack", "getAll", err)
    }
  },

  getById: async (id: string, siteCode?: string) => {
    try {
      const qs = siteCode ? `?siteCode=${encodeURIComponent(siteCode)}` : ""
      const response = await fetch(`${API_BASE}/api/racks/${encodeURIComponent(id)}${qs}`)
      if (!response.ok) return undefined
      const json = await response.json()
      if (json.code !== 0) return undefined
      return json.data
    } catch {
      return undefined
    }
  },

  getStats: async (siteCode?: string, regionCode?: string) => {
    try {
      // 只取 meta.stats，避免再拉一遍全量列表
      const page = await fetchRacksPage({
        siteCode,
        regionCode,
        page: 1,
        pageSize: 1,
      })
      return page.stats
    } catch {
      return {
        total: 0,
        normal: 0,
        warning: 0,
        fault: 0,
        maintenance: 0,
        online: 0,
        offline: 0,
        totalCapacity: "0 B",
        remainingCapacity: "0 B",
        usedSlots: 0,
        totalSlotsAll: 0,
        avgUsage: 0,
      }
    }
  },

  // 写方法: API 模式不暴露, 走 control_command 队列.
  registerTransfer: async (input: any) => {
    throw new ApiUnavailableError("Rack", "registerTransfer", "API mode: control_command 队列")
  },

  syncRacks: async () => {
    throw new ApiUnavailableError("Rack", "syncRacks", "API mode: /api/sync/trigger")
  },

  addMedia: async (rackId: string, slotIndex: number, media: any) => {
    throw new ApiUnavailableError("Rack", "addMedia", "API mode: control_command 队列")
  },

  mountNetworkDrive: async (mount: any) => {
    throw new ApiUnavailableError("Rack", "mountNetworkDrive", "API mode: control_command 队列")
  },

  updateDeviceMode: async (rackId: string, mode: string) => {
    throw new ApiUnavailableError("Rack", "updateDeviceMode", "API mode: control_command 队列")
  },
}

// ============================================================
// API Volume Provider (通过 Rack 端点)
// ============================================================

export async function fetchVolumes(siteCode?: string, regionCode?: string) {
  const qs = new URLSearchParams()
  if (siteCode) qs.set("siteCode", siteCode)
  else if (regionCode) qs.set("regionCode", regionCode)
  const q = qs.toString()
  const url = q ? `${API_BASE}/api/volumes?${q}` : `${API_BASE}/api/volumes`

  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const json = await response.json()
    if (json.code !== 0) throw new Error(json.message)
    return json
  } catch (err) {
    throw new ApiUnavailableError("Volume", "fetchVolumes", err)
  }
}

// ============================================================
// API Alert Provider (通过统一告警端点)
// ============================================================

export async function fetchAlerts(params?: {
  level?: string
  status?: string
  siteCode?: string
  page?: number
  pageSize?: number
}) {
  const searchParams = new URLSearchParams()
  if (params?.level) searchParams.set("level", params.level)
  if (params?.status) searchParams.set("status", params.status)
  if (params?.siteCode) searchParams.set("siteCode", params.siteCode)
  if (params?.page) searchParams.set("page", String(params.page))
  if (params?.pageSize) searchParams.set("pageSize", String(params.pageSize))

  const query = searchParams.toString()

  return fetchWithFallback(
    `${API_BASE}/api/alerts${query ? `?${query}` : ""}`,
    undefined,
    "Alerts"
  )
}

// ============================================================
// API User Provider — 纯 /api/* 端点
// ============================================================

export const apiUserProvider: UserProvider = {
  getAll: async () => {
    return fetchWithFallback(`${API_BASE}/api/users`, undefined, "UserProvider.getAll")
  },

  getById: async (id: string) => {
    const users = (await fetchWithFallback(
      `${API_BASE}/api/users`,
      undefined,
      "UserProvider.getById"
    )) as any[]
    return users.find((u: any) => u.id === id)
  },

  // 写方法: API 模式不暴露
  getStats: async () => {
    throw new ApiUnavailableError("User", "getStats", "API mode: /api/users/stats")
  },

  createUser: async (input: any) => {
    throw new ApiUnavailableError("User", "createUser", "API mode: control_command 队列")
  },

  updateUser: async (id: string, updates: any) => {
    throw new ApiUnavailableError("User", "updateUser", "API mode: control_command 队列")
  },

  syncPermissions: async (id: string): Promise<SyncResult> => {
    throw new ApiUnavailableError(
      "User",
      "syncPermissions",
      "API mode: /api/auth/permission-sync (R.66)"
    )
  },
}