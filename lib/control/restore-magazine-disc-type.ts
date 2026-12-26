/**
 * 文件夹回迁盘笼光盘类型。
 * 从中心库 unified_magazines 按 RFID 汇总；同一 RFID 只有一种类型时直接采用。
 * 没有类型，或同一 RFID 出现多种类型时，由用户选择。
 */

import { query } from "@/lib/db/postgres"

export type RestoreDiscTypeOption = {
  discType: number
  name: string
  discSide: number | null
  discCap: number | null
}

export type RestoreMagazineDiscTypeLookup = {
  magazineRfid: string
  discType: number | null
  discTypeName: string | null
  discSide: number | null
  discTypeResolved: boolean
  discTypeConflict: boolean
}

function numberOrNull(value: unknown): number | null {
  if (value == null || value === "") return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function rfidKey(rfid: string): string {
  return rfid.trim().toUpperCase()
}

function optionName(option: RestoreDiscTypeOption | undefined, discType: number): string {
  const name = option?.name?.trim()
  return name || `类型 ${discType}`
}

export async function listRestoreDiscTypeOptions(): Promise<RestoreDiscTypeOption[]> {
  const load = async (withCap: boolean) => {
    const res = await query<{
      src_type_id: string | number | null
      type_name: string | null
      description: string | null
      raw_name: string | null
      disc_side: string | number | null
      disc_cap: string | number | null
    }>(
      withCap
        ? `SELECT src_type_id,
                  type_name,
                  description,
                  COALESCE(raw_data->>'description', raw_data->>'type_name') AS raw_name,
                  COALESCE(disc_side::text, raw_data->>'disc_side') AS disc_side,
                  COALESCE(disc_cap::text, raw_data->>'disc_cap') AS disc_cap
           FROM unified_disc_types
           WHERE src_type_id IS NOT NULL
           ORDER BY src_type_id, synced_at DESC`
        : `SELECT src_type_id,
                  type_name,
                  description,
                  COALESCE(raw_data->>'description', raw_data->>'type_name') AS raw_name,
                  raw_data->>'disc_side' AS disc_side,
                  raw_data->>'disc_cap' AS disc_cap
           FROM unified_disc_types
           WHERE src_type_id IS NOT NULL
           ORDER BY src_type_id, synced_at DESC`,
    )
    return res.rows
  }

  let rows: Awaited<ReturnType<typeof load>> = []
  try {
    rows = await load(true)
  } catch {
    try {
      rows = await load(false)
    } catch {
      return []
    }
  }

  const seen = new Set<number>()
  const options: RestoreDiscTypeOption[] = []
  for (const row of rows) {
    const discType = numberOrNull(row.src_type_id)
    if (discType == null || seen.has(discType)) continue
    seen.add(discType)
    const name =
      row.type_name?.trim() ||
      row.description?.trim() ||
      row.raw_name?.trim() ||
      `类型 ${discType}`
    options.push({
      discType,
      name,
      discSide: numberOrNull(row.disc_side),
      discCap: numberOrNull(row.disc_cap),
    })
  }
  return options.sort((a, b) => a.discType - b.discType)
}

async function loadMagazineDiscTypes(
  keys: string[],
): Promise<Array<{ rfid_key: string; disc_type: number | null }>> {
  if (keys.length === 0) return []
  try {
    const res = await query<{ rfid_key: string; disc_type: string | number | null }>(
      `SELECT UPPER(BTRIM(rfid)) AS rfid_key,
              COALESCE(
                disc_type,
                CASE
                  WHEN raw_data->>'disc_type' ~ '^[0-9]+$' THEN (raw_data->>'disc_type')::int
                  ELSE NULL
                END
              ) AS disc_type
       FROM unified_magazines
       WHERE rfid IS NOT NULL
         AND UPPER(BTRIM(rfid)) = ANY($1::text[])`,
      [keys],
    )
    return res.rows.map((row) => ({
      rfid_key: row.rfid_key,
      disc_type: numberOrNull(row.disc_type),
    }))
  } catch {
    const res = await query<{ rfid_key: string; disc_type: string | number | null }>(
      `SELECT UPPER(BTRIM(rfid)) AS rfid_key,
              CASE
                WHEN raw_data->>'disc_type' ~ '^[0-9]+$' THEN (raw_data->>'disc_type')::int
                ELSE NULL
              END AS disc_type
       FROM unified_magazines
       WHERE rfid IS NOT NULL
         AND UPPER(BTRIM(rfid)) = ANY($1::text[])`,
      [keys],
    )
    return res.rows.map((row) => ({
      rfid_key: row.rfid_key,
      disc_type: numberOrNull(row.disc_type),
    }))
  }
}

export async function lookupRestoreMagazineDiscTypes(
  rfids: string[],
  options?: RestoreDiscTypeOption[],
): Promise<Map<string, RestoreMagazineDiscTypeLookup>> {
  const catalog = options ?? (await listRestoreDiscTypeOptions())
  const byType = new Map(catalog.map((item) => [item.discType, item]))
  const uniqueRfids: string[] = []
  const seen = new Set<string>()
  for (const rfid of rfids) {
    const key = rfidKey(rfid)
    if (!key || seen.has(key)) continue
    seen.add(key)
    uniqueRfids.push(rfid.trim())
  }
  const keys = uniqueRfids.map((rfid) => rfidKey(rfid))
  const rows = await loadMagazineDiscTypes(keys)
  const typesByRfid = new Map<string, Set<number>>()
  for (const key of keys) typesByRfid.set(key, new Set())
  for (const row of rows) {
    if (row.disc_type == null) continue
    const set = typesByRfid.get(row.rfid_key)
    if (set) set.add(row.disc_type)
  }

  const result = new Map<string, RestoreMagazineDiscTypeLookup>()
  for (const rfid of uniqueRfids) {
    const key = rfidKey(rfid)
    const types = [...(typesByRfid.get(key) ?? [])]
    if (types.length === 1) {
      const discType = types[0]
      const option = byType.get(discType)
      result.set(key, {
        magazineRfid: rfid,
        discType,
        discTypeName: optionName(option, discType),
        discSide: option?.discSide ?? null,
        discTypeResolved: true,
        discTypeConflict: false,
      })
      continue
    }
    result.set(key, {
      magazineRfid: rfid,
      discType: null,
      discTypeName: null,
      discSide: null,
      discTypeResolved: false,
      discTypeConflict: types.length > 1,
    })
  }
  return result
}

export function parseMagazineDiscTypeChoices(
  raw: unknown,
): Map<string, number> {
  const choices = new Map<string, number>()
  if (!Array.isArray(raw)) return choices
  for (const item of raw) {
    if (!item || typeof item !== "object") continue
    const row = item as Record<string, unknown>
    const rfid = String(row.magazineRfid ?? row.rfid ?? row.magazine_rfid ?? "").trim()
    const discType = numberOrNull(row.discType ?? row.disc_type)
    if (!rfid || discType == null) continue
    choices.set(rfidKey(rfid), discType)
  }
  return choices
}

export function applyMagazineDiscTypeChoice(input: {
  magazineRfid: string
  lookup: RestoreMagazineDiscTypeLookup | undefined
  chosenType: number | null
  options: RestoreDiscTypeOption[]
}): { ok: true; discType: number; discTypeName: string; discSide: number | null } | { ok: false; message: string } {
  const byType = new Map(input.options.map((item) => [item.discType, item]))
  const lookup = input.lookup
  if (lookup?.discTypeResolved && lookup.discType != null) {
    if (input.chosenType != null && input.chosenType !== lookup.discType) {
      return {
        ok: false,
        message: `盘笼 ${input.magazineRfid} 的光盘类型与中心库记录不一致`,
      }
    }
    return {
      ok: true,
      discType: lookup.discType,
      discTypeName: lookup.discTypeName || optionName(byType.get(lookup.discType), lookup.discType),
      discSide: lookup.discSide,
    }
  }
  if (input.chosenType == null) {
    return {
      ok: false,
      message: lookup?.discTypeConflict
        ? `盘笼 ${input.magazineRfid} 在中心库有多种光盘类型，请选择`
        : `盘笼 ${input.magazineRfid} 未查到光盘类型，请选择`,
    }
  }
  const option = byType.get(input.chosenType)
  if (!option && input.options.length > 0) {
    return {
      ok: false,
      message: `盘笼 ${input.magazineRfid} 选择的光盘类型无效`,
    }
  }
  return {
    ok: true,
    discType: input.chosenType,
    discTypeName: optionName(option, input.chosenType),
    discSide: option?.discSide ?? null,
  }
}
