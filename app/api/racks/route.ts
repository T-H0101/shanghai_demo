/**
 * GET /api/racks
 * 盘架列表 API
 *
 * API mode: 读取 unified_devices 真实中心表
 * 查询失败或空数据时由调用方显式处理，不允许 mock fallback。
 *
 * device_status 口径（tbl_disc_lib）:
 *   1 online / 0 offline / 2 deleted(不展示) / 3 warning / 4 error
 */

import { NextRequest, NextResponse } from "next/server"
import { query } from "@/lib/db"
import { requireSession, requirePermission } from "@/lib/auth/middleware"
import { resolveRequestScope, sqlColumnInSiteScope } from "@/lib/auth/site-scope"
import type { RackDTO } from "@/lib/api/dto"
import { DEVICE_TYPE_LABELS, pickDeviceIp, pickDevicePort } from "@/lib/devices/device-display"
import {
  isDeletedDeviceStatus,
  mapUnifiedStatusToDeviceRuntime,
  mapUnifiedStatusToOnline,
  mapUnifiedStatusToRackStatus,
} from "@/lib/devices/device-status"
import { formatCapacityBytes, type CapacityUnitBase } from "@/lib/format/capacity"
import { capacityBaseFromRequest } from "@/lib/format/capacity-from-request"
import {
  loadActualSlotCountsForDevices,
  type DeviceSlotCount,
} from "@/lib/devices/actual-slot-counts"
import {
  buildRackListStats,
  countRackListByCategory,
  countRackListBySite,
  emptyRackListStats,
  filterRackListRows,
  parseRackListCategory,
  parseRackListPagination,
  parseRackListSiteCodes,
  sliceRackListPage,
} from "@/lib/devices/rack-list-query"

interface DeviceRow {
  device_id: string
  device_name: string | null
  device_type: string
  status: string | null
  ip_address: string | null
  source_site_id: string
  site_code: string | null
  site_name: string | null
  slot_count: number | null
  cage_count: number | null
  model: string | null
  manufacturer: string | null
  serial_no: string | null
  synced_at: Date | string
  total_capacity: number | null
  used_capacity: number | null
  used_slots: number | null
  raw_data: Record<string, unknown> | null
  source_id?: string | null
}

/**
 * 非网盘容量展示：对齐磁光电 formatCapacityBytes
 * null/undefined/<=0 → "0 B"；网盘不走此函数（保持 —）
 */
function formatDeviceCapacityBytes(
  bytes: number | null | undefined,
  base: CapacityUnitBase,
): string {
  if (bytes == null || !Number.isFinite(Number(bytes)) || Number(bytes) <= 0) {
    return formatCapacityBytes(0, { base })
  }
  return formatCapacityBytes(bytes, { base })
}

/** 所属站点仅展示名称，不展示站点编码 */
function formatSiteDisplayName(siteName: string | null | undefined): string {
  const name = siteName?.trim()
  return name || "—"
}

function mapDeviceToRackDTO(
  row: DeviceRow,
  base: CapacityUnitBase,
  slotCount?: DeviceSlotCount,
): RackDTO {
  const deviceStatus = mapUnifiedStatusToDeviceRuntime(row.status)
  const rackStatus = mapUnifiedStatusToRackStatus(row.status)
  const onlineStatus = mapUnifiedStatusToOnline(row.status)

  const totalCapacity = row.total_capacity
  const isNas = row.device_type === "nas"
  const usedCapacity = row.used_capacity
  const hasCapacityData = !isNas && totalCapacity != null && totalCapacity > 0
  const usagePercent = hasCapacityData && usedCapacity != null
    ? Math.round((usedCapacity / totalCapacity!) * 100)
    : isNas
      ? undefined
      : 0

  const ip =
    (row.ip_address && row.ip_address.trim()) ||
    pickDeviceIp(row.raw_data) ||
    undefined
  const port = pickDevicePort(row.raw_data) ?? undefined

  // 盘位：实际在线槽位（含硬盘托盘裁剪），不用 slot_count（最大可扩展规格）
  const totalSlots = isNas ? 0 : (slotCount?.totalSlots ?? 0)
  const usedSlots = isNas ? 0 : (slotCount?.usedSlots ?? 0)
  const cageCount = isNas
    ? 0
    : (slotCount?.cageCount ?? row.cage_count ?? undefined)

  return {
    id: row.device_id,
    rackId: row.device_id,
    rackName: row.device_name ?? `设备-${row.device_id}`,
    siteName: formatSiteDisplayName(row.site_name),
    siteCode: row.source_site_id,
    datacenter: "",
    cages: [],
    totalSlots,
    usedSlots,
    usagePercent: usagePercent,
    status: rackStatus,
    lastSyncAt: typeof row.synced_at === "string"
      ? row.synced_at
      : row.synced_at.toISOString(),
    floor: undefined,
    room: undefined,
    ip,
    port,
    serialNo:
      (row.serial_no && row.serial_no.trim()) ||
      (typeof row.raw_data?.sn === "string" && row.raw_data.sn.trim()) ||
      (typeof row.raw_data?.SN === "string" && row.raw_data.SN.trim()) ||
      undefined,
    deviceType: DEVICE_TYPE_LABELS[row.device_type] ?? row.device_type,
    deviceStatus,
    onlineStatus,
    totalCapacity: isNas ? undefined : formatDeviceCapacityBytes(totalCapacity, base),
    usedCapacity: isNas ? undefined : formatDeviceCapacityBytes(usedCapacity, base),
    remainingCapacity: isNas
      ? undefined
      : formatDeviceCapacityBytes(
          totalCapacity != null && usedCapacity != null
            ? Math.max(totalCapacity - usedCapacity, 0)
            : 0,
          base,
        ),
    currentTaskCount: 0,
    mode: undefined,
    cageCount,
  }
}

export async function GET(request: NextRequest) {
  try {
    const session = await requireSession(request)
    requirePermission(session, "racks:read")
    const scope = await resolveRequestScope(session, {
      siteCode: request.nextUrl.searchParams.get("siteCode"),
      regionCode: request.nextUrl.searchParams.get("regionCode"),
    })

    const searchParams = request.nextUrl.searchParams
    const status = searchParams.get("status")
    const pagination = parseRackListPagination({
      page: searchParams.get("page"),
      pageSize: searchParams.get("pageSize"),
      limit: searchParams.get("limit"),
    })
    const category = parseRackListCategory(searchParams.get("category"))
    const keyword = (searchParams.get("keyword") ?? "").trim()
    const treeSiteCodes = parseRackListSiteCodes(
      searchParams.get("siteCodes"),
      searchParams.has("siteCodes"),
    )
    const capacityBase = capacityBaseFromRequest(request)

    // 默认排除 deleted
    const conditions: string[] = [`(d.status IS NULL OR d.status <> 'deleted')`]
    const params: unknown[] = []
    let paramIndex = 1

    if (scope.kind === "listed" && scope.siteCodes.length === 0) {
      return NextResponse.json({
        code: 0,
        message: "ok",
        data: [],
        source: "database",
        ...(pagination.enabled
          ? {
              meta: {
                total: 0,
                page: pagination.page,
                pageSize: pagination.pageSize,
                scopeTotal: 0,
                siteCounts: {},
                categoryCounts: countRackListByCategory([]),
                stats: emptyRackListStats(capacityBase),
              },
            }
          : {}),
      })
    }

    const siteClause = sqlColumnInSiteScope("d.source_site_id", scope, paramIndex)
    conditions.push(siteClause.sql)
    params.push(...siteClause.params)
    paramIndex = siteClause.nextParam

    if (status) {
      if (status === "deleted") {
        conditions[0] = `d.status = $${paramIndex++}`
        params.push("deleted")
      } else {
        conditions.push(`d.status = $${paramIndex++}`)
        params.push(status)
      }
    }

    const whereClause = `WHERE ${conditions.join(" AND ")}`

    const sql = `SELECT d.device_id, d.source_id, d.device_name, d.device_type, d.status, d.ip_address,
                        d.source_site_id, d.site_code, ss.site_name, d.slot_count, d.cage_count,
                        d.model, d.manufacturer, d.serial_no, d.synced_at,
                        d.total_capacity, d.used_capacity, d.used_slots, d.raw_data
                 FROM unified_devices d
                 LEFT JOIN sync_sites ss ON ss.site_code = d.source_site_id
                 ${whereClause}
                 ORDER BY d.device_id`

    const { rows } = await query<DeviceRow>(sql, params)
    const visible = rows.filter(
      (row) => !isDeletedDeviceStatus(row.status) || status === "deleted",
    )

    const treeScoped = pagination.enabled
      ? filterRackListRows(visible, {
          siteCodes: treeSiteCodes,
          category: "all",
          keyword: "",
        })
      : visible
    const filtered = pagination.enabled
      ? filterRackListRows(visible, {
          siteCodes: treeSiteCodes,
          category,
          keyword,
        })
      : visible
    const pageRows = pagination.enabled
      ? sliceRackListPage(filtered, pagination.page, pagination.pageSize)
      : filtered

    // 列表与 KPI 共用一次盘位统计；查询已改为等值关联，千级设备不再走 OR JOIN
    const slotScopeRows = pagination.enabled ? visible : pageRows
    const slotCounts = await loadActualSlotCountsForDevices(
      slotScopeRows
        .filter((row) => row.device_type !== "nas")
        .map((row) => ({
          sourceSiteId: row.source_site_id,
          deviceId: row.device_id,
          sourceId: row.source_id,
          deviceType: row.device_type,
        })),
    )
    const data = pageRows.map((row) =>
      mapDeviceToRackDTO(
        row,
        capacityBase,
        slotCounts.get(`${row.source_site_id}::${row.device_id}`),
      ),
    )

    return NextResponse.json({
      code: 0,
      message: "ok",
      data,
      source: "database" as const,
      ...(pagination.enabled
        ? {
            meta: {
              total: filtered.length,
              page: pagination.page,
              pageSize: pagination.pageSize,
              scopeTotal: visible.length,
              siteCounts: countRackListBySite(visible),
              categoryCounts: countRackListByCategory(treeScoped),
              stats: buildRackListStats(visible, capacityBase, slotCounts),
            },
          }
        : {}),
      sourceEvidence: {
        sourceTable: "unified_devices",
        rowCount: data.length,
        syncedAt: data[0]?.lastSyncAt ?? new Date().toISOString(),
        mapper: "Sprint 2H.2 inlineUpsert (R.17 复核)",
      },
      traceId: `api-${Date.now()}`,
    })
  } catch (error) {
    if (error instanceof NextResponse) return error
    console.error("[API Error] /api/racks:", error)
    return NextResponse.json(
      {
        code: 500,
        message: "未知异常",
        data: [],
        source: "error",
        traceId: `api-${Date.now()}`,
      },
      { status: 500 }
    )
  }
}
