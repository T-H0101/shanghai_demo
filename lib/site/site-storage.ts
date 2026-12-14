/**
 * 站点/设备存储容量聚合
 *
 * 对齐 MultimediumCentral `lib_controller.js` → `lib_libCap` / `systemLibInfo`：
 * - 光盘库: 仅在线盘笼（mag_order 非空）；槽位仅 disc_type∈{1,2,3,10}；
 *   total = Σ(面数 × disc_type.disc_cap)；rest = Σ(rest_cap) for type 1/3/10
 * - 硬盘库: 仅 serial_num 非空槽位；total = Σ(max_cap)；rest = type 1/3 的 rest_cap
 * - 磁带库: 全槽位；口径同硬盘库累加规则
 * - 离线库: 容量为 0
 * - used = max(0, total - rest)
 */

import { query } from "@/lib/db"
import {
  DEFAULT_CAPACITY_UNIT_BASE,
  formatCapacityBytes,
  type CapacityUnitBase,
} from "@/lib/format/capacity"

/** 与 MultimediumCentral CD_LIB_TYPES 一致 */
const CD_LIB_TYPES = new Set([1, 3, 4, 6, 15])
/** 离线库：2 二代离线 / 5 一代离线 */
const OFFLINE_LIB_TYPES = new Set([2, 5])
/** 硬盘库/阵列：8 / 10(混) / 11 SAS */
const HD_LIB_TYPES = new Set([8, 10, 11])
/** 磁带库：9 / 13 */
const TAPE_LIB_TYPES = new Set([9, 13])
/** 光盘库容量统计介质状态（与 total_size_slots_by_mags disc_type_list 一致） */
const CD_CAP_DISC_TYPES = new Set([1, 2, 3, 10])

export interface SiteStorageBytes {
  totalCap: number
  usedCap: number
  restCap: number
}

export interface DeviceCap {
  total_cap: number
  used_cap: number
  rest_cap: number
}

type JsonRecord = Record<string, unknown>

export type SlotAgg = {
  disc_type: number
  max_cap: number
  rest_cap: number
  /** 近似物理盘数（行数；双面盘会偏大，CD 容量用 total_slot） */
  total: number
  /** 盘面数 = slot 行数（双面盘每盘 2 行） */
  total_slot: number
  /** 硬盘库口径：仅 serial_num 非空 */
  max_cap_serial: number
  rest_cap_serial: number
  total_serial: number
}

export type MagRef = {
  mag_id: string
  disc_type: number
  /** mag_order / position 非空 = 在线盘笼 */
  online: boolean
}

function asNumber(value: unknown): number {
  if (value == null || value === "") return 0
  const n = typeof value === "number" ? value : Number(value)
  return Number.isFinite(n) ? n : 0
}

function rawOf(row: { raw_data?: unknown }): JsonRecord {
  const raw = row.raw_data
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw as JsonRecord
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as JsonRecord
      }
    } catch {
      /* ignore */
    }
  }
  return {}
}

function hasNonEmptySerial(raw: JsonRecord): boolean {
  const serial = raw.serial_num ?? raw.serialNum ?? raw.SERIAL_NUM
  return serial != null && String(serial).trim() !== ""
}

/** 业务：mag_order != null 才算在线盘笼 */
export function isOnlineMagazine(
  position: string | null | undefined,
  raw: JsonRecord,
): boolean {
  if (position != null && String(position).trim() !== "") return true
  const order = raw.mag_order ?? raw.magOrder
  return order != null && String(order).trim() !== ""
}

export function formatStorageBytes(
  bytes: number,
  base: CapacityUnitBase = DEFAULT_CAPACITY_UNIT_BASE,
): string {
  return formatCapacityBytes(bytes, { base })
}

export function toSiteStorageDisplay(
  cap: SiteStorageBytes | undefined,
  base: CapacityUnitBase = DEFAULT_CAPACITY_UNIT_BASE,
): {
  storageTotal: string
  storageUsed: string
  storageUsedPercent: number
} {
  if (!cap || cap.totalCap <= 0) {
    return { storageTotal: "—", storageUsed: "—", storageUsedPercent: 0 }
  }
  const used = Math.max(0, Math.min(cap.usedCap, cap.totalCap))
  return {
    storageTotal: formatStorageBytes(cap.totalCap, base),
    storageUsed: formatStorageBytes(used, base),
    storageUsedPercent: Math.round((used / cap.totalCap) * 100),
  }
}

function finalize(one: DeviceCap): DeviceCap {
  one.used_cap = one.total_cap - one.rest_cap > 0 ? one.total_cap - one.rest_cap : 0
  return one
}

async function loadSiteContext(siteCodes: string[]) {
  const devicesRes = await query<{ source_site_id: string; device_id: string | null; raw_data: unknown }>(
    `SELECT source_site_id, device_id, raw_data
     FROM unified_devices WHERE source_site_id = ANY($1)`,
    [siteCodes],
  )

  let mags: Array<{
    source_site_id: string
    magazine_id: string | null
    device_id: string | null
    disc_type: number | null
    position: string | null
    raw_data: unknown
  }>
  try {
    const magsRes = await query<{
      source_site_id: string
      magazine_id: string | null
      device_id: string | null
      disc_type: number | null
      position: string | null
      raw_data: unknown
    }>(
      `SELECT source_site_id, magazine_id, device_id, disc_type, position, raw_data
       FROM unified_magazines WHERE source_site_id = ANY($1)`,
      [siteCodes],
    )
    mags = magsRes.rows
  } catch {
    try {
      const magsRes = await query<{
        source_site_id: string
        magazine_id: string | null
        device_id: string | null
        disc_type: null
        position: string | null
        raw_data: unknown
      }>(
        `SELECT source_site_id, magazine_id, device_id,
                NULL::int AS disc_type, position, raw_data
         FROM unified_magazines WHERE source_site_id = ANY($1)`,
        [siteCodes],
      )
      mags = magsRes.rows
    } catch {
      const magsRes = await query<{
        source_site_id: string
        magazine_id: string | null
        device_id: string | null
        disc_type: null
        position: null
        raw_data: unknown
      }>(
        `SELECT source_site_id, magazine_id, device_id,
                NULL::int AS disc_type, NULL::text AS position, raw_data
         FROM unified_magazines WHERE source_site_id = ANY($1)`,
        [siteCodes],
      )
      mags = magsRes.rows
    }
  }

  let slots: Array<{
    source_site_id: string
    magazine_id: string | null
    capacity_bytes: number | string | null
    remaining_capacity: number | string | null
    raw_data: unknown
  }>
  try {
    const slotsRes = await query<{
      source_site_id: string
      magazine_id: string | null
      capacity_bytes: number | string | null
      remaining_capacity: number | string | null
      raw_data: unknown
    }>(
      `SELECT source_site_id, magazine_id, capacity_bytes, remaining_capacity, raw_data
       FROM unified_slots WHERE source_site_id = ANY($1)`,
      [siteCodes],
    )
    slots = slotsRes.rows
  } catch {
    const slotsRes = await query<{
      source_site_id: string
      magazine_id: string | null
      capacity_bytes: null
      remaining_capacity: null
      raw_data: unknown
    }>(
      `SELECT source_site_id, magazine_id,
              NULL::bigint AS capacity_bytes,
              NULL::bigint AS remaining_capacity,
              raw_data
       FROM unified_slots WHERE source_site_id = ANY($1)`,
      [siteCodes],
    )
    slots = slotsRes.rows
  }

  let types: Array<{
    source_site_id: string
    src_type_id: number | string | null
    disc_cap: number | string | null
    disc_side: number | string | null
    raw_data: unknown
  }>
  try {
    const typesRes = await query<{
      source_site_id: string
      src_type_id: number | string | null
      disc_cap: number | string | null
      disc_side: number | string | null
      raw_data: unknown
    }>(
      `SELECT source_site_id, src_type_id, disc_cap, disc_side, raw_data
       FROM unified_disc_types WHERE source_site_id = ANY($1)`,
      [siteCodes],
    )
    types = typesRes.rows
  } catch {
    try {
      const typesRes = await query<{
        source_site_id: string
        src_type_id: number | string | null
        disc_cap: null
        disc_side: null
        raw_data: unknown
      }>(
        `SELECT source_site_id, src_type_id,
                NULL::bigint AS disc_cap, NULL::smallint AS disc_side, raw_data
         FROM unified_disc_types WHERE source_site_id = ANY($1)`,
        [siteCodes],
      )
      types = typesRes.rows
    } catch {
      types = []
    }
  }

  return { devices: devicesRes.rows, mags, slots, types }
}

export function buildIndexes(ctx: Awaited<ReturnType<typeof loadSiteContext>>) {
  const discTypeBySite = new Map<string, Map<number, { disc_cap: number; disc_side: number }>>()
  const discTypeGlobal = new Map<number, { disc_cap: number; disc_side: number }>()
  for (const row of ctx.types) {
    const raw = rawOf(row)
    const id = asNumber(row.src_type_id ?? raw.id)
    const disc_cap = asNumber(row.disc_cap ?? raw.disc_cap)
    if (!id || disc_cap <= 0) continue
    const entry = { disc_cap, disc_side: asNumber(row.disc_side ?? raw.disc_side) || 1 }
    if (!discTypeBySite.has(row.source_site_id)) discTypeBySite.set(row.source_site_id, new Map())
    discTypeBySite.get(row.source_site_id)!.set(id, entry)
    if (!discTypeGlobal.has(id)) discTypeGlobal.set(id, entry)
  }

  const slotsBySiteMag = new Map<string, Map<string, SlotAgg[]>>()
  for (const row of ctx.slots) {
    const magId = row.magazine_id ? String(row.magazine_id) : String(rawOf(row).mag_id ?? "")
    if (!magId) continue
    const raw = rawOf(row)
    const disc_type = asNumber(raw.disc_type ?? raw.media_type)
    const max_cap = asNumber(row.capacity_bytes ?? raw.max_cap)
    const rest_cap = asNumber(row.remaining_capacity ?? raw.rest_cap)
    const withSerial = hasNonEmptySerial(raw)
    if (!slotsBySiteMag.has(row.source_site_id)) slotsBySiteMag.set(row.source_site_id, new Map())
    const magMap = slotsBySiteMag.get(row.source_site_id)!
    if (!magMap.has(magId)) magMap.set(magId, [])
    const list = magMap.get(magId)!
    let agg = list.find((x) => x.disc_type === disc_type)
    if (!agg) {
      agg = {
        disc_type,
        max_cap: 0,
        rest_cap: 0,
        total: 0,
        total_slot: 0,
        max_cap_serial: 0,
        rest_cap_serial: 0,
        total_serial: 0,
      }
      list.push(agg)
    }
    agg.max_cap += max_cap
    agg.rest_cap += rest_cap
    agg.total += 1
    agg.total_slot += 1
    if (withSerial) {
      agg.max_cap_serial += max_cap
      agg.rest_cap_serial += rest_cap
      agg.total_serial += 1
    }
  }

  const magsBySiteDevice = new Map<string, Map<string, MagRef[]>>()
  for (const row of ctx.mags) {
    const raw = rawOf(row)
    const magId = row.magazine_id ? String(row.magazine_id) : String(raw.mag_id ?? "")
    const deviceId = row.device_id ? String(row.device_id) : String(raw.lib_id ?? "")
    if (!magId || !deviceId) continue
    if (!magsBySiteDevice.has(row.source_site_id)) magsBySiteDevice.set(row.source_site_id, new Map())
    const devMap = magsBySiteDevice.get(row.source_site_id)!
    if (!devMap.has(deviceId)) devMap.set(deviceId, [])
    devMap.get(deviceId)!.push({
      mag_id: magId,
      disc_type: asNumber(row.disc_type ?? raw.disc_type),
      online: isOnlineMagazine(row.position, raw),
    })
  }

  return { discTypeBySite, discTypeGlobal, slotsBySiteMag, magsBySiteDevice }
}

/**
 * 单设备容量 — 对齐 MultimediumCentral accumulateCdMagCap / accumulateMagCap
 */
export function computeDeviceCap(
  libType: number,
  mags: MagRef[],
  slotMagMap: Map<string, SlotAgg[]> | undefined,
  typeMap: Map<number, { disc_cap: number; disc_side: number }>,
): DeviceCap {
  const one: DeviceCap = { total_cap: 0, used_cap: 0, rest_cap: 0 }

  if (OFFLINE_LIB_TYPES.has(libType)) {
    return finalize(one)
  }

  if (CD_LIB_TYPES.has(libType)) {
    for (const mag of mags) {
      // 仅在线盘笼
      if (!mag.online) continue
      const diskType = typeMap.get(mag.disc_type)
      // 业务：找不到盘型则跳过该笼（不退回 SUM(max_cap)）
      if (!diskType) continue

      const slotRows = (slotMagMap?.get(mag.mag_id) ?? []).filter((s) =>
        CD_CAP_DISC_TYPES.has(s.disc_type),
      )
      let totalSide = 0
      for (const slot of slotRows) {
        totalSide += slot.total_slot
        // disc_type: 1新盘 2满盘 3未满 10特殊 — 满盘不计入 rest
        if (slot.disc_type === 1 || slot.disc_type === 3 || slot.disc_type === 10) {
          one.rest_cap += slot.rest_cap
        }
      }
      // disc_cap 为单面容量 × 盘面数
      one.total_cap += totalSide * diskType.disc_cap
    }
    return finalize(one)
  }

  const useSerialFilter = HD_LIB_TYPES.has(libType)
  if (HD_LIB_TYPES.has(libType) || TAPE_LIB_TYPES.has(libType)) {
    for (const mag of mags) {
      for (const slot of slotMagMap?.get(mag.mag_id) ?? []) {
        const maxCap = useSerialFilter ? slot.max_cap_serial : slot.max_cap
        const restCap = useSerialFilter ? slot.rest_cap_serial : slot.rest_cap
        // 无 serial 过滤时，业务仍按全部聚合行累加 max_cap（含 type0）
        // 有 serial 过滤时，仅累加带序列号的槽位
        if (useSerialFilter) {
          if (slot.total_serial <= 0) continue
          one.total_cap += maxCap
          if (slot.disc_type === 1 || slot.disc_type === 3) {
            one.rest_cap += restCap
          }
        } else {
          one.total_cap += slot.max_cap
          if (slot.disc_type === 1 || slot.disc_type === 3) {
            one.rest_cap += slot.rest_cap
          }
        }
      }
    }
    return finalize(one)
  }

  // 未知类型：保守按 max_cap / rest_cap 全量（与旧行为接近，避免直接归零）
  for (const mag of mags) {
    for (const slot of slotMagMap?.get(mag.mag_id) ?? []) {
      one.total_cap += slot.max_cap
      one.rest_cap += slot.rest_cap
    }
  }
  return finalize(one)
}

/**
 * 按站点聚合全部设备容量（对标 systemLibInfo 库合计）
 */
export async function aggregateSitesStorage(
  siteCodes: string[],
): Promise<Map<string, SiteStorageBytes>> {
  const result = new Map<string, SiteStorageBytes>()
  for (const code of siteCodes) result.set(code, { totalCap: 0, usedCap: 0, restCap: 0 })
  if (siteCodes.length === 0) return result

  const ctx = await loadSiteContext(siteCodes)
  const { discTypeBySite, discTypeGlobal, slotsBySiteMag, magsBySiteDevice } = buildIndexes(ctx)

  for (const device of ctx.devices) {
    const raw = rawOf(device)
    if (asNumber(raw.device_status) === 2) continue
    const deviceId = device.device_id ? String(device.device_id) : String(raw.lib_id ?? "")
    if (!deviceId) continue

    const typeMap = discTypeBySite.get(device.source_site_id) ?? discTypeGlobal
    const one = computeDeviceCap(
      asNumber(raw.type),
      magsBySiteDevice.get(device.source_site_id)?.get(deviceId) ?? [],
      slotsBySiteMag.get(device.source_site_id),
      typeMap,
    )

    const site = result.get(device.source_site_id)!
    site.totalCap += one.total_cap
    site.usedCap += one.used_cap
    site.restCap += one.rest_cap
  }

  return result
}

/**
 * 把按设备聚合的容量写回 unified_devices，供设备管理页复用
 */
export async function refreshSiteDeviceCapacities(siteCode: string): Promise<number> {
  const ctx = await loadSiteContext([siteCode])
  const { discTypeBySite, discTypeGlobal, slotsBySiteMag, magsBySiteDevice } = buildIndexes(ctx)
  const typeMap = discTypeBySite.get(siteCode) ?? discTypeGlobal
  let updated = 0

  for (const device of ctx.devices) {
    const raw = rawOf(device)
    if (asNumber(raw.device_status) === 2) continue
    const deviceId = device.device_id ? String(device.device_id) : String(raw.lib_id ?? "")
    if (!deviceId) continue

    const one = computeDeviceCap(
      asNumber(raw.type),
      magsBySiteDevice.get(siteCode)?.get(deviceId) ?? [],
      slotsBySiteMag.get(siteCode),
      typeMap,
    )

    try {
      await query(
        `UPDATE unified_devices
         SET total_capacity = $1,
             used_capacity = $2,
             updated_at = NOW()
         WHERE source_site_id = $3
           AND (device_id = $4 OR source_id = $4)`,
        [one.total_cap, one.used_cap, siteCode, deviceId],
      )
      updated++
    } catch (err) {
      console.warn(
        `[site-storage] refresh device ${deviceId} failed:`,
        err instanceof Error ? err.message : err,
      )
    }
  }

  return updated
}
