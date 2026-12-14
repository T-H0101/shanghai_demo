/**
 * 组合卷（对齐磁光电 store_allocation_list）
 *
 * 业务侧组合卷不在 tbl_logical_volume.type=0，而来自：
 *   tbl_workspace WHERE ws_type IN (2,3) AND depa_id = 0
 * 成员：tbl_volume_workspace ⋈ tbl_logical_volume
 * 详情：列出参与组合的基础卷（含 back_index 回迁源标记）
 */

import { query } from "@/lib/db"
import type { SiteScope } from "@/lib/auth/site-scope"
import { sqlColumnInSiteScope } from "@/lib/auth/site-scope"
import type { VolumeDTO, VolumeMemberDTO, VolumeType } from "@/lib/api/dto"
import {
  mapVolumeTypeLabel,
  mapVolumeTypeToDto,
} from "@/lib/devices/volume-type"
import {
  formatCapacityBytes,
  type CapacityUnitBase,
} from "@/lib/format/capacity"

interface WorkspaceRow {
  id: string
  source_site_id: string
  synced_at: Date | string
  ws_id: string | number | null
  ws_name: string | null
  ws_type: number | null
  depa_id: string | number | null
  site_name: string | null
}

interface MemberRow {
  source_site_id: string
  ws_id: string | number | null
  volume_id: string | number | null
  back_index: number | null
  volume_name: string | null
  volume_type: string | null
  capacity: string | number | null
  used_capacity: string | number | null
}

function toNumber(value: number | string | null | undefined): number | undefined {
  if (value == null || value === "") return undefined
  const parsed = typeof value === "number" ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function formatBytes(
  value: number | string | null | undefined,
  base: CapacityUnitBase,
): string {
  if (value == null || value === "") return ""
  const bytes = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(bytes) || bytes <= 0) return String(value)
  return formatCapacityBytes(bytes, { base, empty: "" })
}

function compositeId(siteCode: string, wsId: string | number): string {
  return `${siteCode}::ws_${wsId}`
}

export function parseCompositeLookupId(
  lookupId: string,
): { wsId: string } | null {
  const m = /^ws_(\d+)$/i.exec(lookupId.trim())
  if (!m) return null
  return { wsId: m[1] }
}

function pickCapacityMember(members: MemberRow[]): MemberRow | null {
  if (members.length === 0) return null
  // 业务列表用 back_index 非 0 的第一项；若无则回落到主卷(back_index=0)/首项
  const secondary = members.find((m) => Number(m.back_index) !== 0)
  if (secondary) return secondary
  const main = members.find((m) => Number(m.back_index) === 0)
  return main ?? members[0]
}

function mapMember(row: MemberRow, base: CapacityUnitBase): VolumeMemberDTO {
  const capacity = toNumber(row.capacity)
  const used = toNumber(row.used_capacity)
  const remaining =
    capacity != null && used != null ? Math.max(capacity - used, 0) : undefined
  return {
    volumeId: String(row.volume_id ?? ""),
    name: row.volume_name ?? `卷-${row.volume_id}`,
    type: mapVolumeTypeToDto(row.volume_type),
    typeLabel: mapVolumeTypeLabel(row.volume_type),
    totalCapacity: formatBytes(row.capacity, base),
    remainingCapacity: remaining == null ? "" : formatBytes(remaining, base),
    backIndex: row.back_index == null ? null : Number(row.back_index),
  }
}

function mapCompositeDto(
  ws: WorkspaceRow,
  members: MemberRow[],
  base: CapacityUnitBase,
): VolumeDTO {
  const siteCode = ws.source_site_id
  const siteName = ws.site_name?.trim() || null
  const wsId = ws.ws_id ?? ""
  const capMember = pickCapacityMember(members)
  const capacity = toNumber(capMember?.capacity)
  const used = toNumber(capMember?.used_capacity)
  const remaining =
    capacity != null && used != null ? Math.max(capacity - used, 0) : undefined
  const syncedAt =
    typeof ws.synced_at === "string" ? ws.synced_at : ws.synced_at.toISOString()
  const memberNames = members.map((m) => m.volume_name ?? String(m.volume_id)).filter(Boolean)
  const statusParts = [
    siteName ? `站点 ${siteName}（${siteCode}）` : `站点 ${siteCode}`,
    memberNames.length > 0 ? `成员 ${memberNames.join(",")}` : "组合卷",
    `同步 ${syncedAt}`,
  ]

  return {
    id: compositeId(siteCode, wsId),
    name: ws.ws_name?.trim() || `组合卷-${wsId}`,
    type: "composite" as VolumeType,
    typeLabel: mapVolumeTypeLabel("0"),
    totalCapacity: formatBytes(capMember?.capacity, base),
    remainingCapacity: remaining == null ? "" : formatBytes(remaining, base),
    info: statusParts.join(" · "),
    siteCode,
    siteName: siteName ?? undefined,
    wsId: String(wsId),
    memberVolumes: members.map((m) => mapMember(m, base)),
  }
}

/** 组合卷工作区：ws_type∈{2,3} 且 depa_id=0（对齐 store_allocation_list） */
export async function loadCompositeVolumes(
  scope: SiteScope,
  base: CapacityUnitBase,
): Promise<VolumeDTO[]> {
  const siteClause = sqlColumnInSiteScope("w.source_site_id", scope, 1)
  const sql = `
    SELECT w.id::text AS id,
           w.source_site_id,
           w.synced_at,
           COALESCE(w.src_ws_id, NULLIF(w.raw_data->>'ws_id','')::bigint) AS ws_id,
           COALESCE(w.ws_name, w.raw_data->>'ws_name') AS ws_name,
           COALESCE(w.ws_type, NULLIF(w.raw_data->>'ws_type','')::int) AS ws_type,
           COALESCE(w.depa_id, NULLIF(w.raw_data->>'depa_id','')::bigint) AS depa_id,
           ss.site_name
    FROM unified_workspaces w
    LEFT JOIN sync_sites ss ON ss.site_code = w.source_site_id
    WHERE ${siteClause.sql}
      AND COALESCE(w.ws_type, NULLIF(w.raw_data->>'ws_type','')::int) IN (2, 3)
      AND COALESCE(w.depa_id, NULLIF(w.raw_data->>'depa_id','')::bigint, 0) = 0
    ORDER BY w.source_site_id, COALESCE(w.ws_name, w.raw_data->>'ws_name') NULLS LAST
  `
  let wsRows: WorkspaceRow[]
  try {
    const res = await query<WorkspaceRow>(sql, siteClause.params)
    wsRows = res.rows
  } catch (err) {
    console.warn(
      "[composite-volumes] unified_workspaces query failed:",
      err instanceof Error ? err.message : err,
    )
    return []
  }
  if (wsRows.length === 0) return []

  const membersByKey = await loadMembersByWorkspace(scope)
  return wsRows.map((ws) => {
    const key = `${ws.source_site_id}::${ws.ws_id}`
    return mapCompositeDto(ws, membersByKey.get(key) ?? [], base)
  })
}

async function loadMembersByWorkspace(
  scope: SiteScope,
  wsIdFilter?: string,
): Promise<Map<string, MemberRow[]>> {
  const siteClause = sqlColumnInSiteScope("vw.source_site_id", scope, 1)
  const params: unknown[] = [...siteClause.params]
  let wsFilterSql = ""
  if (wsIdFilter != null && wsIdFilter !== "") {
    params.push(wsIdFilter)
    wsFilterSql = ` AND COALESCE(vw.workspace_id, NULLIF(vw.raw_data->>'ws_id','')::bigint)::text = $${params.length}`
  }

  const sql = `
    SELECT vw.source_site_id,
           COALESCE(vw.workspace_id, NULLIF(vw.raw_data->>'ws_id','')::bigint) AS ws_id,
           COALESCE(vw.volume_id, NULLIF(vw.raw_data->>'volume_id','')::bigint) AS volume_id,
           NULLIF(vw.raw_data->>'back_index','')::int AS back_index,
           v.volume_name,
           v.volume_type,
           v.capacity,
           v.used_capacity
    FROM unified_volume_workspaces vw
    LEFT JOIN unified_volumes v
      ON v.source_site_id = vw.source_site_id
     AND (
       v.volume_id = COALESCE(vw.volume_id, NULLIF(vw.raw_data->>'volume_id','')::bigint)::text
       OR v.source_id = COALESCE(vw.volume_id, NULLIF(vw.raw_data->>'volume_id','')::bigint)::text
     )
    WHERE ${siteClause.sql}
      ${wsFilterSql}
    ORDER BY v.volume_type NULLS LAST, v.volume_name NULLS LAST
  `

  const map = new Map<string, MemberRow[]>()
  try {
    const res = await query<MemberRow>(sql, params)
    for (const row of res.rows) {
      if (row.ws_id == null || row.volume_id == null) continue
      const key = `${row.source_site_id}::${row.ws_id}`
      const list = map.get(key) ?? []
      list.push(row)
      map.set(key, list)
    }
  } catch (err) {
    console.warn(
      "[composite-volumes] unified_volume_workspaces query failed:",
      err instanceof Error ? err.message : err,
    )
  }
  return map
}

export async function loadCompositeVolumeDetail(
  siteCode: string,
  wsId: string,
  base: CapacityUnitBase,
): Promise<VolumeDTO | null> {
  const scope: SiteScope = { kind: "listed", siteCodes: [siteCode] }
  const siteClause = sqlColumnInSiteScope("w.source_site_id", scope, 1)
  const params = [...siteClause.params, wsId]
  const sql = `
    SELECT w.id::text AS id,
           w.source_site_id,
           w.synced_at,
           COALESCE(w.src_ws_id, NULLIF(w.raw_data->>'ws_id','')::bigint) AS ws_id,
           COALESCE(w.ws_name, w.raw_data->>'ws_name') AS ws_name,
           COALESCE(w.ws_type, NULLIF(w.raw_data->>'ws_type','')::int) AS ws_type,
           COALESCE(w.depa_id, NULLIF(w.raw_data->>'depa_id','')::bigint) AS depa_id,
           ss.site_name
    FROM unified_workspaces w
    LEFT JOIN sync_sites ss ON ss.site_code = w.source_site_id
    WHERE ${siteClause.sql}
      AND COALESCE(w.src_ws_id, NULLIF(w.raw_data->>'ws_id','')::bigint)::text = $${params.length}
      AND COALESCE(w.ws_type, NULLIF(w.raw_data->>'ws_type','')::int) IN (2, 3)
    LIMIT 1
  `
  try {
    const res = await query<WorkspaceRow>(sql, params)
    const ws = res.rows[0]
    if (!ws) return null
    const members = await loadMembersByWorkspace(scope, wsId)
    const key = `${siteCode}::${wsId}`
    return mapCompositeDto(ws, members.get(key) ?? [], base)
  } catch (err) {
    console.warn(
      "[composite-volumes] detail failed:",
      err instanceof Error ? err.message : err,
    )
    return null
  }
}

/** 各站点组合卷数量（用于 sites / dashboard 聚合） */
export async function countCompositeVolumesBySite(
  siteCodes?: string[],
): Promise<Map<string, number>> {
  const params: unknown[] = []
  let siteSql = ""
  if (siteCodes && siteCodes.length > 0) {
    params.push(siteCodes)
    siteSql = ` AND source_site_id = ANY($1)`
  }
  const sql = `
    SELECT source_site_id AS site_code, COUNT(*)::int AS cnt
    FROM unified_workspaces w
    WHERE COALESCE(w.ws_type, NULLIF(w.raw_data->>'ws_type','')::int) IN (2, 3)
      AND COALESCE(w.depa_id, NULLIF(w.raw_data->>'depa_id','')::bigint, 0) = 0
      ${siteSql}
    GROUP BY source_site_id
  `
  const map = new Map<string, number>()
  try {
    const res = await query<{ site_code: string; cnt: number }>(sql, params)
    for (const row of res.rows) map.set(row.site_code, row.cnt)
  } catch {
    // 表未建或无数据时不计
  }
  return map
}
