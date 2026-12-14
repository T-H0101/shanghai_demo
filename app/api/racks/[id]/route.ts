/**
 * GET /api/racks/[id]
 * 盘架详情 API (R.17 真实化)
 *
 * R.17 修改: 从 mock racks[] 改为 unified_devices 真实查询,
 * 含 slot/magazine 真实关联。
 *
 * 返回:
 *   - rack: RackDTO (含 slot/magazine 聚合)
 *   - cages: 按盘匣分组的 slot 列表
 *   - sourceEvidence: { sourceTable, sourceId, rawData, syncedAt, mapper } 强制披露
 *
 * 严格:
 *   - 不 mock fallback
 *   - 缺数据 → 404 + blocker (R.1 §一)
 *   - 含 sourceEvidence 字段 (R.5 §10 + R.17 §任务 3)
 */

import { NextRequest, NextResponse } from "next/server"
import { query } from "@/lib/db"
import type { ApiResponse, RackDTO, RackSlotGroupDTO, RackSlotDTO, SlotStatus, MediaType, DeviceMode } from "@/lib/api/dto"
import { DEVICE_TYPE_LABELS, pickDeviceIp } from "@/lib/devices/device-display"
import { buildNasMountInfo } from "@/lib/devices/nas-mount-display"
import {
  isDeletedDeviceStatus,
  mapUnifiedStatusToDeviceRuntime,
  mapUnifiedStatusToOnline,
  mapUnifiedStatusToRackStatus,
} from "@/lib/devices/device-status"
import { formatCapacityBytes, type CapacityUnitBase } from "@/lib/format/capacity"
import { capacityBaseFromRequest } from "@/lib/format/capacity-from-request"

// R.17: tbl_slots.disc_type 数值 → 介质类型 + 状态
// disc_type: 0=空位, 1=新盘未使用, 2=封盘, 3=有剩余容量, 4=损坏, 5=硬盘格式化中, 10=中间状态
// hd_type:   0=光盘, 1=硬盘, 2=磁带, 3=阵列
function discTypeToMediaType(discType: number | null | undefined, hdType: number | null | undefined): { mediaType: MediaType; slotStatus: SlotStatus; occupied: boolean } {
  if (hdType === 1) return { mediaType: "hdd", slotStatus: "used", occupied: true }
  if (hdType === 2) return { mediaType: "offline", slotStatus: "used", occupied: true } // 磁带当 offline
  if (hdType === 3) return { mediaType: "hdd", slotStatus: "used", occupied: true } // 阵列按 hdd
  if (discType === 0) return { mediaType: "offline", slotStatus: "free", occupied: false }
  if (discType === 1) return { mediaType: "bd", slotStatus: "used", occupied: true }
  if (discType === 2) return { mediaType: "bd", slotStatus: "used", occupied: true }
  if (discType === 3) return { mediaType: "bd", slotStatus: "used", occupied: true }
  if (discType === 4) return { mediaType: "offline", slotStatus: "error", occupied: true }
  if (discType === 5) return { mediaType: "hdd", slotStatus: "empty", occupied: true } // 格式化中
  return { mediaType: "offline", slotStatus: "empty", occupied: false }
}

/** 非网盘设备容量：null/0 → "0 B"（对齐磁光电）；网盘详情不调用 */
function formatDeviceCapacityBytes(
  bytes: number | null | undefined,
  base: CapacityUnitBase,
): string {
  if (bytes == null || !Number.isFinite(Number(bytes)) || Number(bytes) <= 0) {
    return formatCapacityBytes(0, { base })
  }
  return formatCapacityBytes(bytes, { base })
}

/** 槽位容量：无数据仍可空（盘位格子不强制 0B） */
function formatBytes(
  bytes: number | null | undefined,
  base: CapacityUnitBase,
): string | undefined {
  if (bytes == null || bytes <= 0) return undefined
  const label = formatCapacityBytes(bytes, { base, empty: "" })
  return label || undefined
}

/** 所属站点仅展示名称，不展示站点编码 */
function formatSiteDisplayName(siteName: string | null | undefined): string {
  const name = siteName?.trim()
  return name || "—"
}

async function resolveSiteDisplayName(siteCode: string): Promise<string> {
  try {
    const res = await query<{ site_name: string | null }>(
      `SELECT site_name FROM sync_sites WHERE site_code = $1 LIMIT 1`,
      [siteCode]
    )
    return formatSiteDisplayName(res.rows[0]?.site_name)
  } catch {
    return "—"
  }
}

interface DeviceRow {
  device_id: string
  device_name: string | null
  device_type: string
  status: string | null
  ip_address: string | null
  source_site_id: string
  site_code: string | null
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
}

interface SlotRow {
  source_id: string
  source_record_id: string | null
  source_site_id: string
  slot_id: string | null
  slot_index: number | null
  device_id: string | null
  magazine_id: string | null
  status: string | null
  occupied: boolean | null
  media_id: string | null
  media_type: string | null
  capacity: string | null
  serial_num: string | null
  raw_data: any
}

interface MagazineRow {
  source_id: string
  source_record_id: string | null
  source_site_id: string
  magazine_id: string | null
  device_id: string | null
  status: string | null
  position: string | null
  slot_count: number | null
  barcode: string | null
  rfid: string | null
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    if (!id) {
      return NextResponse.json(
        { code: 400, message: "missing id", data: null, traceId: `api-${Date.now()}` },
        { status: 400 }
      )
    }

    // 1. 查设备。source/device id 在不同站点可重复，存在 siteCode 时必须限定站点。
    const siteCode = request.nextUrl.searchParams.get("siteCode")
    const capacityBase = capacityBaseFromRequest(request)
    const deviceParams: unknown[] = [id]
    const siteCondition = siteCode ? "AND source_site_id = $2" : ""
    if (siteCode) deviceParams.push(siteCode)
    const devRes = await query<DeviceRow>(
      `SELECT device_id, device_name, device_type, status, ip_address,
              source_site_id, site_code, slot_count, cage_count,
              model, manufacturer, serial_no, synced_at,
              total_capacity, used_capacity, used_slots, raw_data
       FROM unified_devices
       WHERE (id::text = $1 OR device_id = $1 OR source_id = $1)
       ${siteCondition}
       ORDER BY (id::text = $1) DESC
       LIMIT 2`,
      deviceParams
    )
    if (!siteCode && devRes.rows.length > 1) {
      return NextResponse.json(
        {
          code: 400,
          message: "siteCode required for ambiguous rack id",
          data: null,
          traceId: `api-${Date.now()}`,
        },
        { status: 400 }
      )
    }
    const dev = devRes.rows[0]
    if (!dev) {
      return NextResponse.json(
        { code: 404, message: "Rack not found", data: null, blocker: "blocked_by_source_schema" as any, traceId: `api-${Date.now()}` },
        { status: 404 }
      )
    }
    if (isDeletedDeviceStatus(dev.status)) {
      return NextResponse.json(
        { code: 404, message: "Rack not found (device deleted)", data: null, traceId: `api-${Date.now()}` },
        { status: 404 }
      )
    }

    const siteDisplayName = await resolveSiteDisplayName(dev.source_site_id)

    const isNas = dev.device_type === "nas"
    const serialNo =
      (dev.serial_no && String(dev.serial_no).trim()) ||
      (dev.raw_data?.sn != null && String(dev.raw_data.sn).trim()) ||
      (dev.raw_data?.SN != null && String(dev.raw_data.SN).trim()) ||
      undefined

    // 网盘：合并 tbl_mount_dir（serial_no = mount id），不展示盘位/容量
    let mountInfo = undefined as ReturnType<typeof buildNasMountInfo>
    if (isNas && serialNo) {
      const mountRes = await query<{
        mount_path: string | null
        mounted_at: Date | string | null
        raw_data: Record<string, unknown> | null
      }>(
        `SELECT mount_path, mounted_at, raw_data
         FROM unified_mount_dirs
         WHERE source_site_id = $1
           AND (
             src_mount_id::text = $2
             OR source_record_id = $2
           )
         ORDER BY synced_at DESC NULLS LAST
         LIMIT 1`,
        [dev.source_site_id, serialNo]
      )
      mountInfo = buildNasMountInfo(mountRes.rows[0], capacityBase)
    }

    if (isNas) {
      const rack: RackDTO = {
        id: dev.device_id,
        rackId: dev.device_id,
        rackName: dev.device_name ?? `设备-${dev.device_id}`,
        siteName: siteDisplayName,
        siteCode: dev.source_site_id,
        datacenter: "",
        cages: [],
        totalSlots: 0,
        usedSlots: 0,
        usagePercent: undefined,
        status: mapUnifiedStatusToRackStatus(dev.status),
        lastSyncAt: typeof dev.synced_at === "string" ? dev.synced_at : dev.synced_at.toISOString(),
        ip: (dev.ip_address && dev.ip_address.trim()) || pickDeviceIp(dev.raw_data) || undefined,
        serialNo,
        deviceType: DEVICE_TYPE_LABELS[dev.device_type] ?? dev.device_type,
        deviceStatus: mapUnifiedStatusToDeviceRuntime(dev.status),
        onlineStatus: mapUnifiedStatusToOnline(dev.status),
        totalCapacity: undefined,
        remainingCapacity: undefined,
        currentTaskCount: 0,
        cageCount: 0,
        slots: [],
        mountInfo,
      }

      return NextResponse.json({
        code: 0,
        message: "ok",
        data: { ...rack, cages: [] },
        source: "database" as const,
        sourceEvidence: {
          sourceTable: "unified_devices+unified_mount_dirs",
          sourceId: dev.device_id,
          rawData: { device: { device_id: dev.device_id, device_type: dev.device_type }, hasMount: Boolean(mountInfo) },
          syncedAt: rack.lastSyncAt,
          mapper: "NAS mount merge (lib.sn → tbl_mount_dir.id)",
        },
        traceId: `api-${Date.now()}`,
      })
    }

    // 2. 查该设备下所有盘匣 (按 site 拉所有, R.17 简化为 site 级)
    //    unified_magazines.device_id 存的是源端 lib_id (int), unified_devices.device_id 存的是 uuid
    //    关联: source lib_id 通过 tbl_magzines 同步时存进 unified_magazines.device_id
    //    暂时按 source_site_id 拉, 在前端按 position 排序
    const magsAll = (await query<MagazineRow>(
      `SELECT source_id, source_site_id, source_record_id, magazine_id, device_id, status,
              position, slot_count, barcode, rfid
       FROM unified_magazines
       WHERE source_site_id = $1
       ORDER BY magazine_id NULLS LAST, source_id`,
      [dev.source_site_id]
    )).rows

    // 3. 查该设备下所有 slot
    const slotRes = await query<SlotRow>(
      `SELECT COALESCE(source_id, source_record_id, slot_id) AS source_id,
              source_record_id, source_site_id, slot_id, slot_index, device_id, magazine_id,
              status, occupied, media_id, media_type, capacity, raw_data
       FROM unified_slots
       WHERE source_site_id = $1
       ORDER BY magazine_id NULLS LAST, slot_index NULLS LAST, COALESCE(source_id, source_record_id)`,
      [dev.source_site_id]
    )
    const slots = slotRes.rows
    // 取 serial_num 从 raw_data (mapper 未独立映射, R.17 增强)
    for (const s of slots) {
      if (!s.serial_num) s.serial_num = s.raw_data?.serial_num ?? undefined
    }

    // 4. 查 unified_disc_media 关联 slot_id
    const slotIds = slots.map(s => s.source_id).filter(Boolean)
    const discMediaBySlot = new Map<string, any>()
    if (slotIds.length > 0) {
      const dmRes = await query<{ slot_id: number | null; disc_label: string | null; source_id: string; used_size: number | null }>(
        `SELECT slot_id, disc_label, source_id, used_size FROM unified_disc_media
         WHERE source_site_id = $1 AND slot_id = ANY($2::int[])`,
        [dev.source_site_id, slotIds.map(s => parseInt(s, 10)).filter(n => !Number.isNaN(n))]
      )
      for (const r of dmRes.rows) {
        if (r.slot_id != null) discMediaBySlot.set(String(r.slot_id), r)
      }
    }

    // 5. 查 unified_hard_disks 关联
    const hdBySlot = new Map<string, any>()
    if (slotIds.length > 0) {
      const hdRes = await query<{ source_id: string; model: string | null; total_capacity: number | null; used_capacity: number | null; health_status: string | null }>(
        `SELECT source_id, model, total_capacity, used_capacity, health_status FROM unified_hard_disks
         WHERE source_site_id = $1 AND source_id = ANY($2::text[])`,
        [dev.source_site_id, slotIds]
      )
      for (const r of hdRes.rows) hdBySlot.set(r.source_id, r)
    }

    // 6. 查 volume-slot 关联 (走 unified_volumes.raw_data._aggregate + 站点源表, R.17 加)
    const volSlotBySlot = new Map<string, any[]>()
    // 中心表已聚合在 unified_volumes.raw_data._aggregate.slot_count, 不存 slot→volume 反向
    // R.17 决定: 走站点 source_restore 直查 (跨库)
    const siteDbUrl = process.env.SITE_DATABASE_URL
    if (siteDbUrl) {
      try {
        const { sourceQuery } = await import("@/lib/db/source-pool")
        const vsRes = await sourceQuery<{ slot_id: number; volume_id: number; on_line: number }>(
          `SELECT slot_id, volume_id, on_line FROM tbl_volume_slot`
        )
        for (const r of vsRes.rows) {
          const arr = volSlotBySlot.get(String(r.slot_id)) ?? []
          arr.push(r)
          volSlotBySlot.set(String(r.slot_id), arr)
        }
      } catch { /* 站点不可达, 跳过 volume 关联 */ }
    }

    // 7. 构造 cages (按盘匣分组)
    const magsById = new Map<string, MagazineRow>()
    for (const m of magsAll) {
      const sourceId = m.source_id ?? m.source_record_id
      magsById.set(m.magazine_id ?? sourceId, m)
    }

    const slotsByMag = new Map<string, SlotRow[]>()
    for (const s of slots) {
      const mid = s.magazine_id ?? "_unassigned"
      const arr = slotsByMag.get(mid) ?? []
      arr.push(s)
      slotsByMag.set(mid, arr)
    }

    const slotGroups: RackSlotGroupDTO[] = []
    for (const [mid, magsList] of Array.from(slotsByMag.entries())) {
      const mag = mid === "_unassigned" ? null : magsById.get(mid)
      const slotDtos: RackSlotDTO[] = magsList.map(s => {
        const slotIdInt = s.slot_id ? parseInt(s.slot_id, 10) : null
        const raw = s.raw_data ?? {}
        const dt = raw.disc_type as number | undefined
        const ht = raw.hd_type as number | undefined
        const { mediaType, slotStatus, occupied } = discTypeToMediaType(dt, ht)
        const disc = slotIdInt != null ? discMediaBySlot.get(String(slotIdInt)) : undefined
        const hd = hdBySlot.get(s.source_id)
        const vss = slotIdInt != null ? volSlotBySlot.get(String(slotIdInt)) : undefined

        return {
          id: s.source_id,
          index: s.slot_index ?? 0,
          occupied: s.occupied ?? occupied,
          status: slotStatus,
          sourceSiteId: s.source_site_id,
          sourceTable: "tbl_slots",
          sourceId: s.source_id,
          cageId: mid === "_unassigned" ? "" : mid,
          cageName: mag?.rfid ?? mag?.barcode ?? `盘匣-${mid}`,
          cageIndex: mag?.position ? parseInt(mag.position, 10) : 0,
          slotId: s.slot_id ?? s.source_id,
          discNo: disc?.disc_label ?? s.serial_num ?? s.source_id,
          label: s.serial_num ?? disc?.disc_label ?? undefined,
          mediaType,
          capacity: formatBytes(s.capacity ? Number(s.capacity) : null, capacityBase) ?? undefined,
          usedCapacity: disc?.used_size
            ? formatBytes(disc.used_size, capacityBase)
            : (hd?.used_capacity ? formatBytes(hd.used_capacity, capacityBase) : undefined),
          remainingCapacity: undefined,
          volumeId: vss?.[0] ? String(vss[0].volume_id) : undefined,
        }
      })

      slotGroups.push({
        cageId: mid === "_unassigned" ? "" : mid,
        cageName: mid === "_unassigned" ? "未分配盘匣" : (mag?.rfid ?? mag?.barcode ?? `盘匣-${mid}`),
        cageIndex: mag?.position ? parseInt(mag.position, 10) : 0,
        slots: slotDtos,
      })
    }
    slotGroups.sort((a, b) => a.cageIndex - b.cageIndex)

    // 8. 构造 rack DTO
    const totalCapacity = dev.total_capacity
    const usedCapacity = dev.used_capacity
    const usagePercent = totalCapacity != null && totalCapacity > 0 && usedCapacity != null
      ? Math.round((usedCapacity / totalCapacity) * 100)
      : undefined
    // 实际盘位：以同步槽位为准，不用 slot_count（最大可扩展规格）
    const usedSlotsCount = slots.filter(s => s.occupied).length

    const rack: RackDTO = {
      id: dev.device_id,
      rackId: dev.device_id,
      rackName: dev.device_name ?? `设备-${dev.device_id}`,
      siteName: siteDisplayName,
      siteCode: dev.source_site_id,
      datacenter: "",
      cages: slotGroups.map(g => g.cageName),
      totalSlots: slots.length,
      usedSlots: usedSlotsCount,
      usagePercent,
      status: mapUnifiedStatusToRackStatus(dev.status),
      lastSyncAt: typeof dev.synced_at === "string" ? dev.synced_at : dev.synced_at.toISOString(),
      ip: (dev.ip_address && dev.ip_address.trim()) || pickDeviceIp(dev.raw_data) || undefined,
      serialNo:
        (dev.serial_no && dev.serial_no.trim()) ||
        (typeof dev.raw_data?.sn === "string" && dev.raw_data.sn.trim()) ||
        (typeof dev.raw_data?.SN === "string" && dev.raw_data.SN.trim()) ||
        undefined,
      deviceType: DEVICE_TYPE_LABELS[dev.device_type] ?? dev.device_type,
      deviceStatus: mapUnifiedStatusToDeviceRuntime(dev.status),
      onlineStatus: mapUnifiedStatusToOnline(dev.status),
      totalCapacity: formatDeviceCapacityBytes(totalCapacity, capacityBase),
      usedCapacity: formatDeviceCapacityBytes(usedCapacity, capacityBase),
      remainingCapacity: formatDeviceCapacityBytes(
        totalCapacity != null && usedCapacity != null
          ? Math.max(totalCapacity - usedCapacity, 0)
          : 0,
        capacityBase,
      ),
      currentTaskCount: 0,
      cageCount: dev.cage_count ?? slotGroups.length,
      slots: slots.map(s => ({
        id: s.source_id,
        index: s.slot_index ?? 0,
        occupied: s.occupied ?? false,
        status: "free" as SlotStatus,
        sourceSiteId: s.source_site_id,
        sourceTable: "tbl_slots",
        sourceId: s.source_id,
      })),
    }

    const response = {
      code: 0,
      message: "ok",
      data: {
        ...rack,
        cages: slotGroups,
      },
      source: "database" as const,
      sourceEvidence: {
        sourceTable: "unified_devices",
        sourceId: dev.device_id,
        rawData: { device: dev, slotCount: slots.length, magazineCount: slotGroups.length },
        syncedAt: rack.lastSyncAt,
        mapper: "R.17 inlineUpsert (Sprint 2H.2)",
      },
      traceId: `api-${Date.now()}`,
    }

    return NextResponse.json(response)
  } catch (error) {
    console.error("[API Error] /api/racks/[id]:", error)
    return NextResponse.json(
      { code: 500, message: "未知异常", data: null, traceId: `api-${Date.now()}` },
      { status: 500 }
    )
  }
}
