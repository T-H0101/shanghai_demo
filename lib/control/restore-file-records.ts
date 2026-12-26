/**
 * 总控单文件回迁记录。
 * 站点登记成功后写入，任务表同步后按站点 + 站点任务号关联展示。
 */

import { query } from "@/lib/db"

export type RestoreFileRecordInput = {
  requestId: string
  siteCode: string
  siteName?: string | null
  siteTaskId?: string | number | null
  filePath: string
  restoreRootPath?: string | null
  deviceIp?: string | null
  devicePort?: string | null
  deviceName?: string | null
  magazineRfid?: string | null
  restoreFileId?: string | number | null
  createdBy?: string | null
}

export type RestoreFileRecordRow = {
  id: string
  request_id: string
  site_code: string
  site_name: string | null
  site_task_id: string | null
  file_path: string
  restore_root_path: string | null
  device_ip: string | null
  device_port: string | null
  device_name: string | null
  magazine_rfid: string | null
  restore_file_id: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

let restoreFileRecordMagazineReady = false

export async function ensureRestoreFileRecordMagazineColumn(): Promise<void> {
  if (restoreFileRecordMagazineReady) return
  await query(
    `ALTER TABLE unified_restore_file_records
     ADD COLUMN IF NOT EXISTS magazine_rfid VARCHAR(100)`,
  )
  restoreFileRecordMagazineReady = true
}

export async function insertRestoreFileRecord(input: RestoreFileRecordInput): Promise<void> {
  await ensureRestoreFileRecordMagazineColumn()
  const siteCode = input.siteCode.trim().toUpperCase()
  const siteTaskId =
    input.siteTaskId == null || String(input.siteTaskId).trim() === ""
      ? null
      : String(input.siteTaskId).trim()
  const filePath = input.filePath.trim()
  const magazineRfid = input.magazineRfid?.trim() || null
  if (!siteCode || !filePath) {
    throw new Error("单文件回迁记录缺少站点或文件路径")
  }

  if (siteTaskId) {
    await query(
      `INSERT INTO unified_restore_file_records (
         request_id, site_code, site_name, site_task_id, file_path, restore_root_path,
         device_ip, device_port, device_name, magazine_rfid, restore_file_id, created_by
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       ON CONFLICT (site_code, site_task_id) WHERE site_task_id IS NOT NULL
       DO UPDATE SET
         request_id = EXCLUDED.request_id,
         site_name = COALESCE(EXCLUDED.site_name, unified_restore_file_records.site_name),
         file_path = EXCLUDED.file_path,
         restore_root_path = COALESCE(EXCLUDED.restore_root_path, unified_restore_file_records.restore_root_path),
         device_ip = COALESCE(EXCLUDED.device_ip, unified_restore_file_records.device_ip),
         device_port = COALESCE(EXCLUDED.device_port, unified_restore_file_records.device_port),
         device_name = COALESCE(EXCLUDED.device_name, unified_restore_file_records.device_name),
         magazine_rfid = COALESCE(EXCLUDED.magazine_rfid, unified_restore_file_records.magazine_rfid),
         restore_file_id = COALESCE(EXCLUDED.restore_file_id, unified_restore_file_records.restore_file_id),
         created_by = COALESCE(EXCLUDED.created_by, unified_restore_file_records.created_by),
         updated_at = NOW()`,
      [
        input.requestId.slice(0, 64),
        siteCode,
        input.siteName ?? null,
        siteTaskId,
        filePath,
        input.restoreRootPath?.trim() || null,
        input.deviceIp?.trim() || null,
        input.devicePort?.trim() || null,
        input.deviceName?.trim() || null,
        magazineRfid,
        input.restoreFileId == null ? null : String(input.restoreFileId).slice(0, 64),
        input.createdBy ?? null,
      ],
    )
    return
  }

  await query(
    `INSERT INTO unified_restore_file_records (
       request_id, site_code, site_name, site_task_id, file_path, restore_root_path,
       device_ip, device_port, device_name, magazine_rfid, restore_file_id, created_by
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [
      input.requestId.slice(0, 64),
      siteCode,
      input.siteName ?? null,
      null,
      filePath,
      input.restoreRootPath?.trim() || null,
      input.deviceIp?.trim() || null,
      input.devicePort?.trim() || null,
      input.deviceName?.trim() || null,
      magazineRfid,
      input.restoreFileId == null ? null : String(input.restoreFileId).slice(0, 64),
      input.createdBy ?? null,
    ],
  )
}

async function magazineFromAudit(requestId: string): Promise<string | null> {
  try {
    const res = await query<{ magazine_rfid: string | null }>(
      `SELECT NULLIF(BTRIM(after_json->'payload'->>'magazine_rfid'), '') AS magazine_rfid
         FROM audit_log
        WHERE after_json->>'requestId' = $1
          AND action IN ('restore_file_register', 'restore_file_register_fanout')
        ORDER BY id DESC
        LIMIT 1`,
      [requestId],
    )
    return res.rows[0]?.magazine_rfid?.trim() || null
  } catch {
    return null
  }
}

async function fillMissingMagazine(row: RestoreFileRecordRow): Promise<RestoreFileRecordRow> {
  if (row.magazine_rfid?.trim()) return row
  const magazineRfid = await magazineFromAudit(row.request_id)
  if (!magazineRfid) return row
  try {
    await query(
      `UPDATE unified_restore_file_records
          SET magazine_rfid = $2, updated_at = NOW()
        WHERE id = $1
          AND (magazine_rfid IS NULL OR BTRIM(magazine_rfid) = '')`,
      [row.id, magazineRfid],
    )
  } catch {
    // 回填失败时仍返回审计里的盘笼，列表可以展示
  }
  return { ...row, magazine_rfid: magazineRfid }
}

export async function listRestoreFileRecords(opts: {
  limit: number
  offset: number
  accessibleSites?: string[] | null
}): Promise<{ items: RestoreFileRecordRow[]; total: number }> {
  await ensureRestoreFileRecordMagazineColumn()
  const params: unknown[] = []
  let where = "TRUE"
  if (opts.accessibleSites && !opts.accessibleSites.includes("*")) {
    params.push(opts.accessibleSites.map((site) => site.trim().toUpperCase()))
    where += ` AND UPPER(site_code) = ANY($${params.length}::text[])`
  }
  const countRes = await query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt FROM unified_restore_file_records WHERE ${where}`,
    params,
  )
  params.push(opts.limit, opts.offset)
  const listRes = await query<RestoreFileRecordRow>(
    `SELECT * FROM unified_restore_file_records
      WHERE ${where}
      ORDER BY id DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  )
  const items = []
  for (const row of listRes.rows) {
    items.push(await fillMissingMagazine(row))
  }
  return {
    items,
    total: Number(countRes.rows[0]?.cnt ?? 0) || 0,
  }
}

export async function serializeRestoreFileRecord(row: RestoreFileRecordRow) {
  const regionBySite = new Map<
    string,
    { regionCode: string; regionName: string; siteHost: string | null; sitePort: number | null }
  >()
  try {
    const { rows } = await query<{
      site_code: string
      region_code: string | null
      region_name: string | null
      db_host: string | null
      db_port: number | null
    }>(
      `SELECT s.site_code, s.region_code, r.name AS region_name, s.db_host, s.db_port
         FROM sync_sites s
         LEFT JOIN site_regions r ON r.code = s.region_code`,
    )
    for (const site of rows) {
      const regionCode = site.region_code?.trim() || ""
      const info = {
        regionCode,
        regionName: regionCode ? site.region_name?.trim() || regionCode : "",
        siteHost: site.db_host?.trim() || null,
        sitePort: site.db_port != null ? Number(site.db_port) : null,
      }
      regionBySite.set(site.site_code, info)
      regionBySite.set(site.site_code.trim().toUpperCase(), info)
    }
  } catch {
    // 区域名或设备地址查不到时，回迁记录仍返回设备与挂载盘
  }
  const region =
    regionBySite.get(row.site_code) ||
    regionBySite.get(row.site_code.trim().toUpperCase()) ||
    null
  return {
    id: String(row.id),
    requestId: row.request_id,
    siteCode: row.site_code,
    siteName: row.site_name,
    regionCode: region?.regionCode || null,
    regionName: region?.regionName || null,
    siteHost: region?.siteHost ?? null,
    sitePort: region?.sitePort ?? null,
    deviceIp: row.device_ip,
    devicePort: row.device_port,
    deviceName: row.device_name,
    magazineRfid: row.magazine_rfid,
    filePath: row.file_path,
    restoreRootPath: row.restore_root_path,
    fileTotal: 1,
    siteTaskId: row.site_task_id,
    createdAt: row.created_at,
  }
}
