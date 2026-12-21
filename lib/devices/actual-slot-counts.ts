/**
 * 设备「实际盘位」统计
 *
 * 不用 unified_devices.slot_count（源端 slots = 最大可扩展规格）。
 * 口径对齐详情盘位图（/api/racks/[id]/slots）：
 * - 仅在线盘笼（mag_order 非空，与 slots API 一致）
 * - 硬盘库按 slot_order 排序后再 sliceHdMagazineSlots
 * - occupied：列值为真，或 disc_type 非空且 ≠ 0（未刻/满盘/未满/坏盘均算占用）
 */

import { query } from "@/lib/db"
import { sliceHdMagazineSlots } from "@/lib/devices/hd-tray-slice"

export type DeviceSlotCount = {
  totalSlots: number
  usedSlots: number
  /** 在线盘笼/托盘数（裁剪后仍有槽位的组） */
  cageCount: number
}

function numberValue(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null
  const n = typeof value === "number" ? value : Number(value)
  return Number.isFinite(n) ? n : null
}

function isSlotOccupied(occupied: boolean | null, discType: number | null): boolean {
  if (occupied) return true
  return discType !== null && discType !== 0
}

function deviceLookupKeys(deviceId: string, sourceId?: string | null): string[] {
  const keys = [deviceId]
  if (sourceId && sourceId !== deviceId) keys.push(sourceId)
  return keys
}

function parseRawData(
  raw: Record<string, unknown> | string | null | undefined,
): Record<string, unknown> {
  if (!raw) return {}
  if (typeof raw === "object" && !Array.isArray(raw)) return raw
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch {
      /* ignore */
    }
  }
  return {}
}

/**
 * 批量统计设备实际盘位（列表用）
 * @param devices 当前页/范围内的设备标识
 */
export async function loadActualSlotCountsForDevices(
  devices: Array<{
    sourceSiteId: string
    deviceId: string
    sourceId?: string | null
    deviceType?: string | null
  }>,
): Promise<Map<string, DeviceSlotCount>> {
  const result = new Map<string, DeviceSlotCount>()
  if (devices.length === 0) return result

  const siteCodes = [...new Set(devices.map((d) => d.sourceSiteId))]
  const deviceKeys = [
    ...new Set(devices.flatMap((d) => deviceLookupKeys(d.deviceId, d.sourceId))),
  ]

  // 结果 key：siteCode::deviceId（调用方用列表里的 device_id）
  const canonicalByKey = new Map<string, string>()
  for (const d of devices) {
    const canonical = `${d.sourceSiteId}::${d.deviceId}`
    result.set(canonical, { totalSlots: 0, usedSlots: 0, cageCount: 0 })
    for (const k of deviceLookupKeys(d.deviceId, d.sourceId)) {
      canonicalByKey.set(`${d.sourceSiteId}::${k}`, canonical)
    }
  }

  // 拆成两次等值查询，避免 slots×magazines 的 OR JOIN 把千级设备拖到数十秒
  const [{ rows: magRows }, { rows: slotRows }] = await Promise.all([
    query<{
      source_site_id: string
      magazine_id: string | null
      source_id: string | null
      source_record_id: string | null
      position: string | null
      mag_raw_order: string | null
      mag_disc_type: string | null
    }>(
      `SELECT source_site_id,
              magazine_id,
              source_id,
              source_record_id,
              position,
              raw_data->>'mag_order' AS mag_raw_order,
              raw_data->>'disc_type' AS mag_disc_type
       FROM unified_magazines
       WHERE source_site_id = ANY($1::text[])
         AND (raw_data->>'mag_order') IS NOT NULL`,
      [siteCodes],
    ),
    query<{
      source_site_id: string
      device_id: string | null
      magazine_id: string | null
      occupied: boolean | null
      slot_index: number | null
      raw_slot_order: string | null
      raw_disc_type: string | null
      source_id: string | null
    }>(
      `SELECT source_site_id,
              device_id,
              magazine_id,
              occupied,
              slot_index,
              raw_data->>'slot_order' AS raw_slot_order,
              raw_data->>'disc_type' AS raw_disc_type,
              source_id
       FROM unified_slots
       WHERE source_site_id = ANY($1::text[])
         AND device_id = ANY($2::text[])`,
      [siteCodes, deviceKeys],
    ),
  ])

  const magByKey = new Map<
    string,
    {
      position: string | null
      mag_raw_order: string | null
      mag_disc_type: string | null
    }
  >()
  const rememberMag = (
    site: string,
    key: string | null | undefined,
    mag: (typeof magRows)[number],
  ) => {
    const trimmed = key?.trim()
    if (!trimmed) return
    const mapKey = `${site}::${trimmed}`
    if (!magByKey.has(mapKey)) magByKey.set(mapKey, mag)
  }
  for (const mag of magRows) rememberMag(mag.source_site_id, mag.magazine_id, mag)
  for (const mag of magRows) rememberMag(mag.source_site_id, mag.source_record_id, mag)
  for (const mag of magRows) rememberMag(mag.source_site_id, mag.source_id, mag)

  const deviceTypeByCanonical = new Map<string, string | null>()
  for (const d of devices) {
    deviceTypeByCanonical.set(`${d.sourceSiteId}::${d.deviceId}`, d.deviceType ?? null)
  }

  const rows = slotRows.flatMap((slot) => {
    const magazineId = slot.magazine_id?.trim()
    if (!magazineId) return []
    const mag = magByKey.get(`${slot.source_site_id}::${magazineId}`)
    if (!mag) return []
    const deviceId = slot.device_id?.trim()
    const canonical = deviceId
      ? canonicalByKey.get(`${slot.source_site_id}::${deviceId}`)
      : undefined
    return [
      {
        source_site_id: slot.source_site_id,
        device_id: slot.device_id,
        device_type: canonical ? (deviceTypeByCanonical.get(canonical) ?? null) : null,
        magazine_id: slot.magazine_id,
        cage_position: mag.position,
        mag_raw_order: mag.mag_raw_order,
        mag_disc_type: mag.mag_disc_type,
        occupied: slot.occupied,
        slot_index: slot.slot_index,
        raw_slot_order: slot.raw_slot_order,
        raw_disc_type: slot.raw_disc_type,
        source_id: slot.source_id,
        raw_data: null,
      },
    ]
  })

  type MagBucket = {
    deviceType: string | null
    magOrder: number
    magDiscType: number | null
    slots: Array<{ occupied: boolean; sortKey: number }>
  }

  const byDevice = new Map<string, Map<string, MagBucket>>()

  for (const row of rows) {
    const deviceId = row.device_id?.trim()
    if (!deviceId) continue
    const canonical = canonicalByKey.get(`${row.source_site_id}::${deviceId}`)
    if (!canonical) continue

    const raw = parseRawData(row.raw_data)
    const magId = String(row.magazine_id ?? "unassigned")
    const magOrder =
      numberValue(row.cage_position) ?? numberValue(row.mag_raw_order) ?? 0
    const magDiscType = numberValue(row.mag_disc_type)
    const discType =
      numberValue(row.raw_disc_type) ?? numberValue(raw.disc_type)
    const occupied = isSlotOccupied(row.occupied, discType)
    const sortKey =
      numberValue(row.slot_index) ??
      numberValue(row.raw_slot_order) ??
      numberValue(raw.slot_order) ??
      Number.MAX_SAFE_INTEGER

    let magMap = byDevice.get(canonical)
    if (!magMap) {
      magMap = new Map()
      byDevice.set(canonical, magMap)
    }
    let bucket = magMap.get(magId)
    if (!bucket) {
      bucket = {
        deviceType: row.device_type,
        magOrder,
        // 硬盘库托盘缺 disc_type 时按 9 兜底（与 slots API 一致）
        magDiscType:
          magDiscType ??
          (row.device_type === "hdd_library" || row.device_type === "sas_hdd_library"
            ? 9
            : null),
        slots: [],
      }
      magMap.set(magId, bucket)
    }
    bucket.slots.push({ occupied, sortKey })
  }

  for (const [canonical, magMap] of byDevice) {
    const magCount = magMap.size
    let totalSlots = 0
    let usedSlots = 0
    let cageCount = 0

    for (const bucket of magMap.values()) {
      // 与详情一致：先按 slot_order 排序，再裁剪
      bucket.slots.sort((a, b) => a.sortKey - b.sortKey)
      const isHdd =
        bucket.deviceType === "hdd_library" ||
        bucket.deviceType === "sas_hdd_library"
      const sliced = isHdd
        ? sliceHdMagazineSlots(bucket.slots, {
            magDiscType: bucket.magDiscType,
            magOrder: bucket.magOrder,
            magCount,
            deviceType: bucket.deviceType,
          })
        : bucket.slots
      if (sliced.length === 0) continue
      cageCount += 1
      totalSlots += sliced.length
      usedSlots += sliced.filter((s) => s.occupied).length
    }

    result.set(canonical, { totalSlots, usedSlots, cageCount })
  }

  return result
}

/** 从已加载的详情盘位列表统计（详情抽屉用） */
export function countSlotsFromDetail(
  slots: Array<{ occupied?: boolean | null }>,
): DeviceSlotCount {
  const totalSlots = slots.length
  const usedSlots = slots.filter((s) => Boolean(s.occupied)).length
  return { totalSlots, usedSlots, cageCount: 0 }
}
