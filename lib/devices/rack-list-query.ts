/**
 * 设备管理列表查询：分页参数、分类/关键词筛选、KPI 聚合
 * 对应设备管理列表 GET /api/racks（requirements.md §4.3 / §6.1）
 */

import type { RackStats } from "@/lib/types/rack"
import {
  DEVICE_TYPE_LABELS,
  isHddDeviceTypeLabel,
  isNasDeviceTypeLabel,
  isOfflineLibraryTypeLabel,
  isOpticalDeviceTypeLabel,
  pickDeviceIp,
} from "@/lib/devices/device-display"
import {
  mapUnifiedStatusToDeviceRuntime,
  mapUnifiedStatusToRackStatus,
} from "@/lib/devices/device-status"
import { formatCapacityBytes, type CapacityUnitBase } from "@/lib/format/capacity"

export const RACK_LIST_PAGE_SIZE_DEFAULT = 50
export const RACK_LIST_PAGE_SIZE_MAX = 500

export type RackListCategory =
  | "all"
  | "hdd"
  | "optical"
  | "offline"
  | "nas"
  | "abnormal"

export type RackListQueryInput = {
  page?: string | null
  pageSize?: string | null
  limit?: string | null
  keyword?: string | null
  category?: string | null
  siteCodes?: string | null
  hasSiteCodes: boolean
}

export type RackListPagination = {
  enabled: boolean
  page: number
  pageSize: number
}

export type RackListFilterRow = {
  device_id: string
  device_name: string | null
  device_type: string
  status: string | null
  ip_address: string | null
  source_site_id: string
  site_name: string | null
  total_capacity: number | null
  used_capacity: number | null
  used_slots: number | null
  slot_count: number | null
  raw_data?: Record<string, unknown> | null
}

export type RackListStats = RackStats & {
  online: number
  offline: number
  maintenance: number
}

const CATEGORY_SET = new Set<RackListCategory>([
  "all",
  "hdd",
  "optical",
  "offline",
  "nas",
  "abnormal",
])

export function parseRackListPagination(
  input: Pick<RackListQueryInput, "page" | "pageSize" | "limit">,
): RackListPagination {
  const pageRaw = input.page?.trim() ?? ""
  const pageSizeRaw = input.pageSize?.trim() ?? ""
  const limitRaw = input.limit?.trim() ?? ""
  const enabled = pageRaw !== "" || pageSizeRaw !== "" || limitRaw !== ""
  const page = Math.max(1, Number.parseInt(pageRaw || "1", 10) || 1)
  const sizeSource = pageSizeRaw || limitRaw || String(RACK_LIST_PAGE_SIZE_DEFAULT)
  const pageSize = Math.min(
    RACK_LIST_PAGE_SIZE_MAX,
    Math.max(1, Number.parseInt(sizeSource, 10) || RACK_LIST_PAGE_SIZE_DEFAULT),
  )
  return { enabled, page, pageSize }
}

export function parseRackListCategory(raw: string | null | undefined): RackListCategory {
  const value = (raw ?? "all").trim() as RackListCategory
  return CATEGORY_SET.has(value) ? value : "all"
}

export function parseRackListSiteCodes(
  raw: string | null | undefined,
  present: boolean,
): string[] | null {
  if (!present) return null
  return (raw ?? "")
    .split(",")
    .map((code) => code.trim())
    .filter(Boolean)
}

export function deviceTypeLabel(deviceType: string | null | undefined): string {
  if (!deviceType) return ""
  return DEVICE_TYPE_LABELS[deviceType] ?? deviceType
}

export function matchRackListCategory(
  row: Pick<RackListFilterRow, "device_type" | "status">,
  category: RackListCategory,
): boolean {
  if (category === "all") return true
  const label = deviceTypeLabel(row.device_type)
  if (category === "hdd") {
    return isHddDeviceTypeLabel(label) || isHddDeviceTypeLabel(row.device_type)
  }
  if (category === "optical") {
    return isOpticalDeviceTypeLabel(label) || isOpticalDeviceTypeLabel(row.device_type)
  }
  if (category === "offline") {
    return (
      isOfflineLibraryTypeLabel(label) || isOfflineLibraryTypeLabel(row.device_type)
    )
  }
  if (category === "nas") {
    return isNasDeviceTypeLabel(label) || isNasDeviceTypeLabel(row.device_type)
  }
  const runtime = mapUnifiedStatusToDeviceRuntime(row.status)
  const rackStatus = mapUnifiedStatusToRackStatus(row.status)
  return (
    runtime === "error" ||
    runtime === "warning" ||
    rackStatus === "warning" ||
    rackStatus === "fault" ||
    rackStatus === "maintenance"
  )
}

export function matchRackListKeyword(row: RackListFilterRow, keyword: string): boolean {
  const kw = keyword.trim()
  if (!kw) return true
  const ip =
    (row.ip_address && row.ip_address.trim()) || pickDeviceIp(row.raw_data) || ""
  const siteName = row.site_name?.trim() || ""
  const label = deviceTypeLabel(row.device_type)
  return (
    row.device_id.includes(kw) ||
    (row.device_name ?? "").includes(kw) ||
    siteName.includes(kw) ||
    ip.includes(kw) ||
    (row.device_type ?? "").includes(kw) ||
    label.includes(kw)
  )
}

export function filterRackListRows<T extends RackListFilterRow>(
  rows: T[],
  opts: {
    siteCodes: string[] | null
    category: RackListCategory
    keyword: string
  },
): T[] {
  const siteSet = opts.siteCodes ? new Set(opts.siteCodes) : null
  return rows.filter((row) => {
    if (siteSet && !siteSet.has(row.source_site_id)) return false
    if (!matchRackListCategory(row, opts.category)) return false
    return matchRackListKeyword(row, opts.keyword)
  })
}

export function countRackListBySite(rows: Array<{ source_site_id: string }>): Record<string, number> {
  const map: Record<string, number> = {}
  for (const row of rows) {
    const code = row.source_site_id
    if (!code) continue
    map[code] = (map[code] ?? 0) + 1
  }
  return map
}

export function countRackListByCategory(
  rows: Array<Pick<RackListFilterRow, "device_type" | "status">>,
): Record<RackListCategory, number> {
  const map = {
    all: rows.length,
    hdd: 0,
    optical: 0,
    offline: 0,
    nas: 0,
    abnormal: 0,
  } satisfies Record<RackListCategory, number>
  for (const row of rows) {
    if (matchRackListCategory(row, "hdd")) map.hdd += 1
    if (matchRackListCategory(row, "optical")) map.optical += 1
    if (matchRackListCategory(row, "offline")) map.offline += 1
    if (matchRackListCategory(row, "nas")) map.nas += 1
    if (matchRackListCategory(row, "abnormal")) map.abnormal += 1
  }
  return map
}

function usagePercentOf(row: RackListFilterRow): number | undefined {
  if (row.device_type === "nas") return undefined
  const total = row.total_capacity
  const used = row.used_capacity
  if (total != null && total > 0 && used != null) {
    return Math.round((used / total) * 100)
  }
  return 0
}

/** 分页列表 KPI：容量/状态来自 unified_devices；盘位优先用实际槽位统计 */
export function buildRackListStats(
  rows: RackListFilterRow[],
  base: CapacityUnitBase,
  slotCounts?: Map<string, { totalSlots: number; usedSlots: number }>,
): RackListStats {
  let online = 0
  let offline = 0
  let warning = 0
  let fault = 0
  let normal = 0
  let totalBytes = 0
  let remainingBytes = 0
  let usedSlots = 0
  let totalSlotsAll = 0
  const usageValues: number[] = []

  for (const row of rows) {
    const runtime = mapUnifiedStatusToDeviceRuntime(row.status)
    const rackStatus = mapUnifiedStatusToRackStatus(row.status)
    if (runtime === "online") online += 1
    else offline += 1
    if (runtime === "warning" || rackStatus === "warning") warning += 1
    if (runtime === "error" || rackStatus === "fault") fault += 1
    if (rackStatus === "normal") normal += 1

    if (row.device_type !== "nas") {
      const total = Number(row.total_capacity ?? 0)
      const used = Number(row.used_capacity ?? 0)
      if (Number.isFinite(total) && total > 0) totalBytes += total
      if (Number.isFinite(total) && total > 0 && Number.isFinite(used)) {
        remainingBytes += Math.max(total - used, 0)
      }
      const actual = slotCounts?.get(`${row.source_site_id}::${row.device_id}`)
      usedSlots += actual ? actual.usedSlots : Number(row.used_slots ?? 0) || 0
      totalSlotsAll += actual ? actual.totalSlots : Number(row.slot_count ?? 0) || 0
    }

    const usage = usagePercentOf(row)
    if (typeof usage === "number") usageValues.push(usage)
  }

  return {
    total: rows.length,
    normal,
    warning,
    fault,
    maintenance: 0,
    online,
    offline,
    totalCapacity: formatCapacityBytes(totalBytes, { base, empty: "0 B" }),
    remainingCapacity: formatCapacityBytes(remainingBytes, { base, empty: "0 B" }),
    usedSlots,
    totalSlotsAll,
    avgUsage:
      usageValues.length > 0
        ? Math.round(usageValues.reduce((sum, value) => sum + value, 0) / usageValues.length)
        : 0,
  }
}

export function emptyRackListStats(base: CapacityUnitBase): RackListStats {
  return buildRackListStats([], base)
}

export function sliceRackListPage<T>(rows: T[], page: number, pageSize: number): T[] {
  const start = (page - 1) * pageSize
  return rows.slice(start, start + pageSize)
}
