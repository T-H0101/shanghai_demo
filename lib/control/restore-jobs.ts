/**
 * 总控回迁清单读写。批次文件明细在按批次创建的普通表中，终态删除。
 */

import { query } from "@/lib/db"

export type RestoreJobStatus =
  | "counting"
  | "ready"
  | "pushing"
  | "failed"
  | "success"

export type RestoreJobSiteStatus =
  | "pending"
  | "creating_task"
  | "pushing"
  | "success"
  | "failed"

export type RestoreJobRow = {
  id: string
  batch_no: string
  source_type: string
  source_site_id: string
  volume_id: number
  folder_id: number | null
  folder_path: string | null
  file_total: number
  restorable_total: number
  unrestorable_total: number
  scanned_count: number
  status: RestoreJobStatus
  precheck_passed: boolean
  summary_json: unknown
  error_message: string | null
  created_by: string | null
  file_table_name: string | null
  file_snapshot_done: boolean
  created_at: string
  updated_at: string
}

export type RestoreJobSiteRow = {
  id: string
  job_id: string
  site_code: string
  site_name: string | null
  device_ip: string | null
  device_port: string | null
  device_name: string | null
  lib_id: number | null
  magazine_rfids: string[] | null
  planned_count: number
  pushed_count: number
  failed_count: number
  site_task_id: string | null
  restore_root_path: string | null
  batch_seq: number
  es_search_after: string | null
  status: RestoreJobSiteStatus
  error_message: string | null
  created_at: string
  updated_at: string
}

const ACTIVE_STATUSES: RestoreJobStatus[] = ["counting", "ready", "pushing"]
export const FOLDER_RESTORE_COOLDOWN_MS = 5 * 60 * 1000
export const FOLDER_RESTORE_COOLDOWN_MESSAGE =
  "该文件夹批次推送已完成，5 分钟内不可以再次回迁。"

export function folderJobKey(opts: {
  sourceSiteId: string
  volumeId: number
  folderId: number
}): string {
  return `${opts.sourceSiteId}:${opts.volumeId}:${opts.folderId}`
}

export async function findRecentSuccessfulFolderJob(opts: {
  sourceSiteId: string
  volumeId: number
  folderId: number
  withinMs?: number
}): Promise<RestoreJobRow | null> {
  const withinMs = opts.withinMs ?? FOLDER_RESTORE_COOLDOWN_MS
  const res = await query<RestoreJobRow>(
    `SELECT * FROM unified_restore_jobs
     WHERE source_type = 'folder'
       AND source_site_id = $1
       AND volume_id = $2
       AND folder_id = $3
       AND status = 'success'
       AND updated_at > NOW() - ($4::bigint * INTERVAL '1 millisecond')
     ORDER BY updated_at DESC
     LIMIT 1`,
    [opts.sourceSiteId, opts.volumeId, opts.folderId, withinMs],
  )
  return res.rows[0] ?? null
}

export async function findActiveFolderJob(opts: {
  sourceSiteId: string
  volumeId: number
  folderId: number
}): Promise<RestoreJobRow | null> {
  const res = await query<RestoreJobRow>(
    `SELECT * FROM unified_restore_jobs
     WHERE source_type = 'folder'
       AND source_site_id = $1
       AND volume_id = $2
       AND folder_id = $3
       AND status = ANY($4::text[])
     ORDER BY id DESC
     LIMIT 1`,
    [opts.sourceSiteId, opts.volumeId, opts.folderId, ACTIVE_STATUSES],
  )
  return res.rows[0] ?? null
}

export async function insertRestoreJob(input: {
  batchNo: string
  sourceSiteId: string
  volumeId: number
  folderId: number
  createdBy?: string | null
}): Promise<RestoreJobRow> {
  const res = await query<RestoreJobRow>(
    `INSERT INTO unified_restore_jobs (
       batch_no, source_type, source_site_id, volume_id, folder_id,
       status, created_by
     ) VALUES ($1, 'folder', $2, $3, $4, 'counting', $5)
     RETURNING *`,
    [
      input.batchNo,
      input.sourceSiteId,
      input.volumeId,
      input.folderId,
      input.createdBy ?? null,
    ],
  )
  return res.rows[0]
}

export async function getRestoreJob(id: string | number): Promise<RestoreJobRow | null> {
  const res = await query<RestoreJobRow>(
    `SELECT * FROM unified_restore_jobs WHERE id = $1 LIMIT 1`,
    [id],
  )
  return res.rows[0] ?? null
}

export async function updateRestoreJob(
  id: string | number,
  patch: Partial<{
    folderPath: string | null
    fileTotal: number
    restorableTotal: number
    unrestorableTotal: number
    scannedCount: number
    status: RestoreJobStatus
    precheckPassed: boolean
    summaryJson: unknown
    errorMessage: string | null
    fileTableName: string | null
    fileSnapshotDone: boolean
  }>,
): Promise<void> {
  await query(
    `UPDATE unified_restore_jobs SET
       folder_path = COALESCE($2, folder_path),
       file_total = COALESCE($3, file_total),
       restorable_total = COALESCE($4, restorable_total),
       unrestorable_total = COALESCE($5, unrestorable_total),
       scanned_count = COALESCE($6, scanned_count),
       status = COALESCE($7, status),
       precheck_passed = COALESCE($8, precheck_passed),
       summary_json = COALESCE($9::jsonb, summary_json),
       error_message = CASE WHEN $11 THEN $10 ELSE error_message END,
       file_table_name = CASE WHEN $12 THEN $13 ELSE file_table_name END,
       file_snapshot_done = COALESCE($14, file_snapshot_done),
       updated_at = NOW()
     WHERE id = $1`,
    [
      id,
      patch.folderPath ?? null,
      patch.fileTotal ?? null,
      patch.restorableTotal ?? null,
      patch.unrestorableTotal ?? null,
      patch.scannedCount ?? null,
      patch.status ?? null,
      patch.precheckPassed ?? null,
      patch.summaryJson != null ? JSON.stringify(patch.summaryJson) : null,
      patch.errorMessage === undefined ? null : patch.errorMessage,
      patch.errorMessage !== undefined,
      patch.fileTableName !== undefined,
      patch.fileTableName ?? null,
      patch.fileSnapshotDone ?? null,
    ],
  )
}

export async function listRestoreJobSites(
  jobId: string | number,
): Promise<RestoreJobSiteRow[]> {
  await ensureRestoreJobSiteLibIdColumn()
  const res = await query<RestoreJobSiteRow>(
    `SELECT * FROM unified_restore_job_sites
     WHERE job_id = $1
     ORDER BY site_code ASC, id ASC`,
    [jobId],
  )
  return res.rows
}

let restoreJobSiteLibIdReady = false

export async function ensureRestoreJobSiteLibIdColumn(): Promise<void> {
  if (restoreJobSiteLibIdReady) return
  await query(
    `ALTER TABLE unified_restore_job_sites
     ADD COLUMN IF NOT EXISTS lib_id INTEGER`,
  )
  restoreJobSiteLibIdReady = true
}

export async function replaceRestoreJobSites(
  jobId: string | number,
  sites: Array<{
    siteCode: string
    siteName?: string | null
    deviceIp?: string | null
    devicePort?: string | null
    deviceName?: string | null
    libId?: number | null
    magazineRfids?: string[]
    plannedCount: number
    restoreRootPath?: string | null
  }>,
): Promise<void> {
  await ensureRestoreJobSiteLibIdColumn()
  await query(`DELETE FROM unified_restore_job_sites WHERE job_id = $1`, [jobId])
  for (const site of sites) {
    await query(
      `INSERT INTO unified_restore_job_sites (
         job_id, site_code, site_name, device_ip, device_port, device_name, lib_id,
         magazine_rfids, planned_count, restore_root_path, status
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'pending')`,
      [
        jobId,
        site.siteCode,
        site.siteName ?? null,
        site.deviceIp ?? null,
        site.devicePort ?? null,
        site.deviceName ?? null,
        site.libId ?? null,
        site.magazineRfids ?? [],
        site.plannedCount,
        site.restoreRootPath ?? null,
      ],
    )
  }
}

export async function updateRestoreJobSite(
  id: string | number,
  patch: Partial<{
    pushedCount: number
    failedCount: number
    siteTaskId: string | number | null
    restoreRootPath: string | null
    batchSeq: number
    esSearchAfter: string | null
    status: RestoreJobSiteStatus
    errorMessage: string | null
  }>,
): Promise<void> {
  await query(
    `UPDATE unified_restore_job_sites SET
       pushed_count = COALESCE($2, pushed_count),
       failed_count = COALESCE($3, failed_count),
       site_task_id = COALESCE($4, site_task_id),
       restore_root_path = COALESCE($5, restore_root_path),
       batch_seq = COALESCE($6, batch_seq),
       es_search_after = COALESCE($7, es_search_after),
       status = COALESCE($8, status),
       error_message = COALESCE($9, error_message),
       updated_at = NOW()
     WHERE id = $1`,
    [
      id,
      patch.pushedCount ?? null,
      patch.failedCount ?? null,
      patch.siteTaskId != null ? String(patch.siteTaskId) : null,
      patch.restoreRootPath ?? null,
      patch.batchSeq ?? null,
      patch.esSearchAfter ?? null,
      patch.status ?? null,
      patch.errorMessage ?? null,
    ],
  )
}

/** 统计或预检未通过、且从未确认发起的清单，不算批次回迁记录。 */
const UNCONFIRMED_FAILED_JOB_SQL = `
  status = 'failed'
  AND precheck_passed = FALSE
  AND NOT EXISTS (
    SELECT 1 FROM unified_restore_job_sites s
    WHERE s.job_id = unified_restore_jobs.id
  )
`

export async function deleteRestoreJob(id: string | number): Promise<void> {
  await query(`DELETE FROM unified_restore_job_sites WHERE job_id = $1`, [id])
  await query(`DELETE FROM unified_restore_jobs WHERE id = $1`, [id])
}

export async function deleteUnconfirmedFailedRestoreJobs(opts?: {
  sourceSiteId?: string
  volumeId?: number
  folderId?: number
  olderThanSeconds?: number
}): Promise<void> {
  const params: unknown[] = []
  let where = `source_type = 'folder' AND ${UNCONFIRMED_FAILED_JOB_SQL}`
  if (opts?.sourceSiteId) {
    params.push(opts.sourceSiteId)
    where += ` AND source_site_id = $${params.length}`
  }
  if (opts?.volumeId != null) {
    params.push(opts.volumeId)
    where += ` AND volume_id = $${params.length}`
  }
  if (opts?.folderId != null) {
    params.push(opts.folderId)
    where += ` AND folder_id = $${params.length}`
  }
  if (opts?.olderThanSeconds != null && opts.olderThanSeconds > 0) {
    params.push(opts.olderThanSeconds)
    where += ` AND updated_at < NOW() - ($${params.length}::text || ' seconds')::interval`
  }
  const doomed = await query<{ id: string; file_table_name: string | null; batch_no: string }>(
    `SELECT id, file_table_name, batch_no FROM unified_restore_jobs WHERE ${where}`,
    params,
  )
  const { dropRestoreFileTable, restoreFileTableName } = await import("@/lib/control/restore-file-table")
  for (const row of doomed.rows) {
    await dropRestoreFileTable(row.file_table_name || restoreFileTableName(row.batch_no))
  }
  await query(`DELETE FROM unified_restore_jobs WHERE ${where}`, params)
}

export async function listRestoreJobs(opts: {
  limit: number
  offset: number
  accessibleSites?: string[] | null
}): Promise<{ items: RestoreJobRow[]; total: number }> {
  await deleteUnconfirmedFailedRestoreJobs({ olderThanSeconds: 120 })
  const params: unknown[] = []
  let where = `source_type = 'folder' AND NOT (${UNCONFIRMED_FAILED_JOB_SQL})`
  if (opts.accessibleSites && !opts.accessibleSites.includes("*")) {
    params.push(opts.accessibleSites.map((s) => s.trim().toUpperCase()))
    where += ` AND UPPER(source_site_id) = ANY($${params.length}::text[])`
  }
  const countRes = await query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt FROM unified_restore_jobs WHERE ${where}`,
    params,
  )
  params.push(opts.limit, opts.offset)
  const listRes = await query<RestoreJobRow>(
    `SELECT * FROM unified_restore_jobs
     WHERE ${where}
     ORDER BY id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  )
  return {
    items: listRes.rows,
    total: Number(countRes.rows[0]?.cnt ?? 0) || 0,
  }
}

export async function listPushingRestoreJobs(): Promise<RestoreJobRow[]> {
  const res = await query<RestoreJobRow>(
    `SELECT * FROM unified_restore_jobs
     WHERE status = 'pushing'
     ORDER BY id ASC`,
  )
  return res.rows
}

export async function listCountingRestoreJobs(): Promise<RestoreJobRow[]> {
  const res = await query<RestoreJobRow>(
    `SELECT * FROM unified_restore_jobs
     WHERE status = 'counting'
     ORDER BY id ASC`,
  )
  return res.rows
}

export function jobStatusLabel(status: string): string {
  if (status === "counting") return "统计中"
  if (status === "ready") return "待确认"
  if (status === "pushing") return "推送中"
  if (status === "success") return "推送完成"
  if (status === "failed") return "推送失败"
  return status
}
