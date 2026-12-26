/**
 * 完整文件夹回迁：统计并汇总盘笼，确认时按用户所选站点设备和挂载盘推送，重启可续传。
 * 只登记站点待回迁，不执行物理回迁。推送前按 RFID 让站点预置缺失的离线盘笼，不查询盘笼是否在线。

 */

import { randomUUID } from "node:crypto"
import { getClient, query } from "@/lib/db"
import { writeAudit } from "@/lib/control/audit"
import { hasAllSitesAccess } from "@/lib/auth/site-scope"
import { isProbeableEndpoint } from "@/lib/site/probe-tcp"
import { getAppConfig } from "@/lib/config/app-config"
import {
  callSiteRestoreFiles,
  callSiteRestoreMagazineEnsure,
  callSiteRestoreTask,
  resolveSiteRestoreFilesSecret,
} from "@/lib/control/site-restore-files-client"
import {
  deleteRestoreJob,
  deleteUnconfirmedFailedRestoreJobs,
  findActiveFolderJob,
  findRecentSuccessfulFolderJob,
  FOLDER_RESTORE_COOLDOWN_MESSAGE,
  getRestoreJob,
  insertRestoreJob,
  listCountingRestoreJobs,
  listPushingRestoreJobs,
  listRestoreJobSites,
  replaceRestoreJobSites,
  updateRestoreJob,
  updateRestoreJobSite,
  type RestoreJobRow,
  type RestoreJobSiteRow,
} from "@/lib/control/restore-jobs"
import { isEsConfigured } from "@/lib/search/es-client"
import {
  summarizeFolderFiles,
  type FolderFileKey,
} from "@/lib/search/folder-files"
import {
  validatePhysicalRestoreInput,
  type PhysicalRestorePayload,
} from "@/lib/search/restore-physical"
import {
  assignPendingRestoreFilesSite,
  countPendingRestoreFiles,
  countRestorePushProgress,
  dropRestoreFileTable,
  ensureRestoreFileTable,
  listPendingRestoreFiles,
  listRestoreMagazineEnsureItems,
  markRestoreFiles,
  restoreFileTableExists,
  restoreFileTableName,
  snapshotRestoreFiles,
  type RestoreFileRow,
} from "@/lib/control/restore-file-table"
import { log } from "@/lib/logging/logger"
import {
  isNasDeviceTypeLabel,
  pickDeviceIp,
  pickDevicePort,
  resolveDeviceTypeLabel,
} from "@/lib/devices/device-display"
import { isDeletedDeviceStatus } from "@/lib/devices/device-status"
import {
  applyMagazineDiscTypeChoice,
  listRestoreDiscTypeOptions,
  lookupRestoreMagazineDiscTypes,
  parseMagazineDiscTypeChoices,
  type RestoreDiscTypeOption,
} from "@/lib/control/restore-magazine-disc-type"

type SyncSiteRow = {
  site_code: string
  site_name: string
  db_host: string
  db_port: number
  enabled: boolean
  region_code: string | null
}

export type FolderRestoreSitePath = {
  siteCode?: string | null
  regionCode?: string | null
  restoreRootPath?: string | null
}

export type FolderRestoreMagazineSummary = {
  magazineRfid: string
  count: number
  discType?: number | null
  discTypeName?: string | null
  discSide?: number | null
  discTypeResolved?: boolean
  discTypeConflict?: boolean
}

export type FolderRestoreSummaryJson = {
  magazines: FolderRestoreMagazineSummary[]
  allPassed: boolean
}

export type FolderRestoreTargetMount = {
  libId: number
  deviceName: string
  deviceIp: string | null
  devicePort: string | null
  deviceType: string | null
}

export type FolderRestoreTargetSite = {
  siteCode: string
  siteName: string
  siteHost: string | null
  sitePort: number | null
  mounts: FolderRestoreTargetMount[]
}

const preparing = new Set<string>()
const pushing = new Set<string>()
let resumeTimer: ReturnType<typeof setInterval> | null = null

function restoreBatchSize(): number {
  return getAppConfig().restore.folderBatchSize
}

function restoreIntervalMs(): number {
  return Math.max(0, getAppConfig().restore.folderBatchIntervalSeconds) * 1000
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function newBatchNo(): string {
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14)
  return `RJ-${stamp}-${randomUUID().slice(0, 8)}`
}

function pathForSite(paths: FolderRestoreSitePath[], siteCode: string): string | null {
  for (const p of paths) {
    if (p.siteCode && p.siteCode.trim().toUpperCase() === siteCode.trim().toUpperCase()) {
      return p.restoreRootPath?.trim() || null
    }
  }
  return null
}

async function loadSite(siteCode: string): Promise<SyncSiteRow | null> {
  const res = await query<SyncSiteRow>(
    `SELECT site_code, site_name, db_host, db_port, enabled, region_code
     FROM sync_sites WHERE UPPER(site_code) = $1 LIMIT 1`,
    [siteCode.trim().toUpperCase()],
  )
  return res.rows[0] ?? null
}

function parseSummary(job: RestoreJobRow): FolderRestoreSummaryJson | null {
  const raw = job.summary_json
  if (!raw || typeof raw !== "object") return null
  return raw as FolderRestoreSummaryJson
}

async function enrichSummaryMagazineDiscTypes(
  summary: FolderRestoreSummaryJson | null,
  savedTypes: boolean,
): Promise<{
  summary: FolderRestoreSummaryJson | null
  discTypeOptions: RestoreDiscTypeOption[]
}> {
  const discTypeOptions = await listRestoreDiscTypeOptions()
  if (!summary) return { summary, discTypeOptions }
  const magazines = (summary.magazines ?? []).filter((m) => m.magazineRfid?.trim())
  if (magazines.length === 0) {
    return { summary: { ...summary, magazines: summary.magazines ?? [] }, discTypeOptions }
  }
  const lookups = await lookupRestoreMagazineDiscTypes(
    magazines.map((m) => m.magazineRfid),
    discTypeOptions,
  )
  const optionByType = new Map(discTypeOptions.map((item) => [item.discType, item]))
  return {
    discTypeOptions,
    summary: {
      ...summary,
      magazines: magazines.map((magazine) => {
        const savedType =
          magazine.discType != null && Number.isFinite(Number(magazine.discType))
            ? Number(magazine.discType)
            : null
        if (savedTypes && savedType != null) {
          const option = optionByType.get(savedType)
          return {
            ...magazine,
            discType: savedType,
            discTypeName: magazine.discTypeName || option?.name || `类型 ${savedType}`,
            discSide: magazine.discSide ?? option?.discSide ?? null,
            discTypeResolved: true,
            discTypeConflict: false,
          }
        }
        const lookup = lookups.get(magazine.magazineRfid.trim().toUpperCase())
        return {
          ...magazine,
          discType: lookup?.discType ?? null,
          discTypeName: lookup?.discTypeName ?? null,
          discSide: lookup?.discSide ?? null,
          discTypeResolved: lookup?.discTypeResolved === true,
          discTypeConflict: lookup?.discTypeConflict === true,
        }
      }),
    },
  }
}

async function resolveConfirmedMagazineDiscTypes(
  magazines: FolderRestoreMagazineSummary[],
  rawChoices: unknown,
): Promise<
  | { ok: true; magazines: FolderRestoreMagazineSummary[] }
  | { ok: false; message: string }
> {
  const options = await listRestoreDiscTypeOptions()
  const lookups = await lookupRestoreMagazineDiscTypes(
    magazines.map((m) => m.magazineRfid),
    options,
  )
  const choices = parseMagazineDiscTypeChoices(rawChoices)
  const next: FolderRestoreMagazineSummary[] = []
  for (const magazine of magazines) {
    const key = magazine.magazineRfid.trim().toUpperCase()
    const applied = applyMagazineDiscTypeChoice({
      magazineRfid: magazine.magazineRfid,
      lookup: lookups.get(key),
      chosenType: choices.get(key) ?? null,
      options,
    })
    if (!applied.ok) return applied
    next.push({
      ...magazine,
      discType: applied.discType,
      discTypeName: applied.discTypeName,
      discSide: applied.discSide,
      discTypeResolved: true,
      discTypeConflict: false,
    })
  }
  return { ok: true, magazines: next }
}

export async function prepareFolderRestoreJob(input: {
  key: FolderFileKey
  accessibleSites?: string[] | null
  requestedBy?: string | null
}): Promise<RestoreJobRow> {
  const existing = await findActiveFolderJob(input.key)
  if (existing) {
    if (existing.status === "counting") {
      void runPrepare(existing, input)
    }
    return existing
  }
  const recent = await findRecentSuccessfulFolderJob(input.key)
  if (recent) {
    throw new Error(FOLDER_RESTORE_COOLDOWN_MESSAGE)
  }
  await deleteUnconfirmedFailedRestoreJobs({
    sourceSiteId: input.key.sourceSiteId,
    volumeId: input.key.volumeId,
    folderId: input.key.folderId,
  })
  const job = await insertRestoreJob({
    batchNo: newBatchNo(),
    sourceSiteId: input.key.sourceSiteId,
    volumeId: input.key.volumeId,
    folderId: input.key.folderId,
    createdBy: input.requestedBy ?? null,
  })
  void runPrepare(job, input)
  return job
}

async function runPrepare(
  job: RestoreJobRow,
  input: {
    key: FolderFileKey
    accessibleSites?: string[] | null
  },
): Promise<void> {
  const lockKey = String(job.id)
  if (preparing.has(lockKey)) return
  preparing.add(lockKey)
  try {
    if (!isEsConfigured()) {
      await updateRestoreJob(job.id, {
        status: "failed",
        errorMessage: "全文检索服务暂未接入",
      })
      return
    }
    const summary = await summarizeFolderFiles(input.key)
    if (!(await getRestoreJob(job.id))) return
    await updateRestoreJob(job.id, {
      folderPath: summary.folderPath || null,
      fileTotal: summary.total,
      restorableTotal: summary.restorable,
      unrestorableTotal: summary.unrestorable,
      scannedCount: 0,
      errorMessage: null,
    })
    const magazines = summary.magazines
      .filter((m) => m.magazineRfid.trim())
      .map((m) => ({ magazineRfid: m.magazineRfid, count: m.count }))
    const payload: FolderRestoreSummaryJson = {
      magazines,
      allPassed: summary.restorable > 0 && magazines.length > 0,
    }
    if (!payload.allPassed) {
      await dropJobFileTable(job.id)
      if (!(await getRestoreJob(job.id))) return
      await updateRestoreJob(job.id, {
        status: "failed",
        precheckPassed: false,
        summaryJson: payload,
        errorMessage:
          summary.restorable <= 0
            ? "完整文件夹内没有可回迁的文件"
            : "完整文件夹内没有可汇总的盘笼",
      })
      return
    }
    if (!(await getRestoreJob(job.id))) return
    await updateRestoreJob(job.id, {
      precheckPassed: true,
      summaryJson: payload,
      scannedCount: 0,
      errorMessage: null,
    })
    const latest = await getRestoreJob(job.id)
    if (!latest) return
    await ensureJobSnapshot(latest, async () => {
      const current = await getRestoreJob(job.id)
      return current?.status === "counting"
    })
    const afterSnapshot = await getRestoreJob(job.id)
    if (!afterSnapshot || afterSnapshot.status !== "counting" || !afterSnapshot.file_snapshot_done) {
      if (!afterSnapshot) await dropRestoreFileTable(restoreFileTableName(job.batch_no))
      return
    }
    await updateRestoreJob(job.id, {
      status: "ready",
      precheckPassed: true,
      summaryJson: payload,
      scannedCount: summary.total,
      errorMessage: null,
    })
  } catch (e) {
    if (!(await getRestoreJob(job.id))) {
      await dropRestoreFileTable(restoreFileTableName(job.batch_no))
      return
    }
    await dropJobFileTable(job.id)
    await updateRestoreJob(job.id, {
      status: "failed",
      errorMessage: e instanceof Error ? e.message : "统计失败",
    })
  } finally {
    preparing.delete(lockKey)
  }
}

export async function confirmFolderRestoreJob(input: {
  jobId: string | number
  siteCode?: string | null
  libId?: number | null
  restoreRootPath?: string | null
  sitePaths: FolderRestoreSitePath[]
  magazineDiscTypes?: unknown
  accessibleSites?: string[] | null
  requestedBy?: string | null
  requestedIp?: string | null
}): Promise<{ ok: boolean; httpStatus: number; message: string; job: RestoreJobRow | null }> {
  const job = await getRestoreJob(input.jobId)
  if (!job) {
    return { ok: false, httpStatus: 404, message: "回迁清单不存在", job: null }
  }
  if (job.status === "pushing") {
    void runPush(job, input.requestedBy ?? null)
    return {
      ok: true,
      httpStatus: 200,
      message: "回迁记录已提交，推送中",
      job,
    }
  }
  if (job.status !== "ready" || !job.precheck_passed) {
    return {
      ok: false,
      httpStatus: 400,
      message: job.error_message || "统计未完成，不能确认发起",
      job,
    }
  }
  if (!job.file_snapshot_done || !(await restoreFileTableExists(job.file_table_name))) {
    return {
      ok: false,
      httpStatus: 400,
      message: "回迁文件清单尚未写完，不能确认发起",
      job,
    }
  }
  const summary = parseSummary(job)
  const magazines = (summary?.magazines ?? []).filter((m) => m.magazineRfid.trim())
  if (!summary?.allPassed || magazines.length === 0) {
    return {
      ok: false,
      httpStatus: 400,
      message: "盘笼清单未就绪，不能发起回迁",
      job,
    }
  }

  const selectedSiteCode = (
    input.siteCode ||
    input.sitePaths.find((p) => p.siteCode?.trim())?.siteCode ||
    ""
  ).trim()
  if (!selectedSiteCode) {
    return {
      ok: false,
      httpStatus: 400,
      message: "请选择回迁的站点设备",
      job,
    }
  }
  if (
    input.accessibleSites &&
    !hasAllSitesAccess(input.accessibleSites) &&
    !input.accessibleSites.map((s) => s.toUpperCase()).includes(selectedSiteCode.toUpperCase())
  ) {
    return {
      ok: false,
      httpStatus: 403,
      message: `无权向站点设备 ${selectedSiteCode} 提交回迁记录`,
      job,
    }
  }
  const selectedSite = await loadSite(selectedSiteCode)
  if (!selectedSite || !selectedSite.enabled) {
    return {
      ok: false,
      httpStatus: 400,
      message: "所选站点设备不存在或已禁用",
      job,
    }
  }
  const selectedLibId = Number(input.libId)
  if (!Number.isFinite(selectedLibId) || selectedLibId <= 0) {
    return {
      ok: false,
      httpStatus: 400,
      message: "请选择回迁的挂载盘",
      job,
    }
  }
  const selectedMount = await loadFolderRestoreMount(selectedSite.site_code, selectedLibId)
  if (!selectedMount) {
    return {
      ok: false,
      httpStatus: 400,
      message: "所选挂载盘不属于该站点设备",
      job,
    }
  }
  const restoreRootPath =
    input.restoreRootPath?.trim() || pathForSite(input.sitePaths, selectedSiteCode)
  const typed = await resolveConfirmedMagazineDiscTypes(magazines, input.magazineDiscTypes)
  if (!typed.ok) {
    return {
      ok: false,
      httpStatus: 400,
      message: typed.message,
      job,
    }
  }
  const siteRows = [
    {
      siteCode: selectedSite.site_code,
      siteName: selectedSite.site_name,
      deviceIp: selectedMount.deviceIp,
      devicePort: selectedMount.devicePort,
      deviceName: selectedMount.deviceName,
      libId: selectedMount.libId,
      magazineRfids: magazines.map((m) => m.magazineRfid),
      plannedCount: job.restorable_total,
      restoreRootPath,
    },
  ]
  if (job.file_table_name) {
    await assignPendingRestoreFilesSite(job.file_table_name, selectedSite.site_code)
    const pending = await countPendingRestoreFiles(
      job.file_table_name,
      selectedSite.site_code,
    )
    if (pending <= 0) {
      return {
        ok: false,
        httpStatus: 400,
        message: "完整文件夹内没有可回迁的文件",
        job,
      }
    }
  }
  await replaceRestoreJobSites(job.id, siteRows)
  await updateRestoreJob(job.id, {
    status: "pushing",
    summaryJson: {
      ...summary,
      magazines: typed.magazines,
      allPassed: summary.allPassed,
    },
    errorMessage: null,
  })

  await writeAudit({
    commandNo: `RESTORE-FOLDER-${job.batch_no}`.slice(0, 64),
    action: "restore_folder_register",
    targetTable: "unified_restore_jobs",
    targetId: String(job.id),
    before: null,
    after: {
      batchNo: job.batch_no,
      folder: {
        sourceSiteId: job.source_site_id,
        volumeId: job.volume_id,
        folderId: job.folder_id,
      },
      sites: siteRows.map((s) => s.siteCode),
    },
    actor: input.requestedBy ?? null,
    actorIp: input.requestedIp ?? null,
    siteCode: job.source_site_id,
    dryRun: false,
    result: "success",
    errorMessage: null,
  })

  const latest = (await getRestoreJob(job.id)) ?? job
  void runPush(latest, input.requestedBy ?? null)
  return {
    ok: true,
    httpStatus: 200,
    message: "回迁记录已提交，推送中",
    job: latest,
  }
}

async function refreshSiteProgressFromTable(
  tableName: string,
  rows: RestoreJobSiteRow[],
): Promise<void> {
  for (const row of rows) {
    const progress = await countRestorePushProgress(tableName, row.magazine_rfids, row.site_code)
    await updateRestoreJobSite(row.id, {
      pushedCount: progress.pushed,
      failedCount: progress.failed,
    })
    if (progress.planned !== row.planned_count) {
      await query(
        `UPDATE unified_restore_job_sites
         SET planned_count = $2, updated_at = NOW()
         WHERE id = $1`,
        [row.id, progress.planned],
      )
    }
  }
}

async function dropJobFileTable(jobId: string | number): Promise<void> {
  const latest = await getRestoreJob(jobId)
  if (!latest?.file_table_name) return
  await dropRestoreFileTable(latest.file_table_name)
  await updateRestoreJob(jobId, {
    fileTableName: null,
    fileSnapshotDone: false,
  })
}

async function ensureJobSnapshot(
  job: RestoreJobRow,
  shouldContinue?: () => Promise<boolean>,
): Promise<string> {
  const tableName = job.file_table_name || (await ensureRestoreFileTable(job.batch_no))
  if (!(await restoreFileTableExists(tableName))) {
    await ensureRestoreFileTable(job.batch_no)
  }
  if (job.file_table_name !== tableName) {
    await updateRestoreJob(job.id, { fileTableName: tableName })
  }
  if (!job.file_snapshot_done) {
    await snapshotRestoreFiles({
      job,
      tableName,
      shouldContinue,
      onFilesWritten: async (written) => {
        if (!(await getRestoreJob(job.id))) return
        await updateRestoreJob(job.id, { scannedCount: written })
      },
    })
    if (shouldContinue && !(await shouldContinue())) {
      return tableName
    }
    const sites = await listRestoreJobSites(job.id)
    if (sites.length > 0) await refreshSiteProgressFromTable(tableName, sites)
    await updateRestoreJob(job.id, {
      fileTableName: tableName,
      fileSnapshotDone: true,
    })
  }
  return tableName
}

export async function cancelFolderRestoreJob(input: {
  jobId: string | number
  accessibleSites?: string[] | null
}): Promise<{ ok: boolean; httpStatus: number; message: string }> {
  const job = await getRestoreJob(input.jobId)
  if (!job) {
    return { ok: true, httpStatus: 200, message: "回迁记录已取消" }
  }
  if (
    input.accessibleSites &&
    !hasAllSitesAccess(input.accessibleSites) &&
    !input.accessibleSites.map((s) => s.toUpperCase()).includes(job.source_site_id.toUpperCase())
  ) {
    return { ok: false, httpStatus: 403, message: "无权取消该回迁记录" }
  }
  const sites = await listRestoreJobSites(job.id)
  if (
    job.status === "pushing" ||
    job.status === "success" ||
    sites.length > 0
  ) {
    return { ok: false, httpStatus: 400, message: "回迁已确认发起，不能取消" }
  }
  const tableName = job.file_table_name || restoreFileTableName(job.batch_no)
  await deleteRestoreJob(job.id)
  await dropRestoreFileTable(tableName)
  return { ok: true, httpStatus: 200, message: "回迁记录已取消" }
}

async function runPush(job: RestoreJobRow, requestedBy: string | null): Promise<void> {
  const lockKey = String(job.id)
  if (pushing.has(lockKey)) return
  pushing.add(lockKey)
  const client = await getClient()
  const lockId = String(job.id)
  try {
    const locked = await client.query<{ locked: boolean }>(
      "SELECT pg_try_advisory_lock(hashtext($1)) AS locked",
      [`restore-job-${lockId}`],
    )
    if (!locked.rows[0]?.locked) return
    const secret = resolveSiteRestoreFilesSecret()
    if (!secret || secret.length < 16) {
      await updateRestoreJob(job.id, {
        status: "failed",
        errorMessage: "config.json 未配置 site.ssoSecret，无法调用站点设备待回迁接口",
      })
      await dropJobFileTable(job.id)
      return
    }
    const latestJob = (await getRestoreJob(job.id)) ?? job
    const tableName = await ensureJobSnapshot(latestJob)
    const sites = await listRestoreJobSites(job.id)
    const bySite = new Map<string, RestoreJobSiteRow[]>()
    for (const row of sites) {
      const list = bySite.get(row.site_code) ?? []
      list.push(row)
      bySite.set(row.site_code, list)
    }
    await Promise.all(
      [...bySite.entries()].map(([siteCode, rows]) =>
        pushOneSite({
          job: latestJob,
          siteCode,
          rows,
          secret,
          requestedBy,
          tableName,
        }),
      ),
    )
    const latestRows = await listRestoreJobSites(job.id)
    await refreshSiteProgressFromTable(tableName, latestRows)
    const refreshed = await listRestoreJobSites(job.id)
    const anyFailed = refreshed.some((r) => r.status === "failed")
    const allDone = refreshed.length > 0 && refreshed.every((r) => r.status === "success")
    const siteError = refreshed.find((r) => r.status === "failed" && r.error_message)?.error_message
    await updateRestoreJob(job.id, {
      status: allDone ? "success" : "failed",
      errorMessage: allDone
        ? null
        : siteError || (anyFailed ? "部分站点推送失败" : "推送未完成"),
    })
    await dropJobFileTable(job.id)
  } catch (e) {
    log.error("restore.folder_push_failed", {
      jobId: job.id,
      error: e instanceof Error ? e.message : String(e),
    })
    await updateRestoreJob(job.id, {
      status: "failed",
      errorMessage: e instanceof Error ? e.message : "推送失败",
    })
    await dropJobFileTable(job.id)
  } finally {
    try {
      await client.query("SELECT pg_advisory_unlock(hashtext($1))", [`restore-job-${lockId}`])
    } catch {
      // 连接异常时锁随会话释放
    }
    client.release()
    pushing.delete(lockKey)
  }
}

function fileMatchKey(rfid: string | null, filePath: string | null, fileHash: string | null): string {
  return `${(rfid || "").trim().toUpperCase()}|${(filePath || "").trim()}|${(fileHash || "").trim()}`
}

function payloadFromRestoreFile(row: RestoreFileRow): PhysicalRestorePayload | null {
  const validated = validatePhysicalRestoreInput({
    deviceIp: row.device_ip,
    devicePort: row.device_port,
    magazineRfid: row.magazine_rfid,
    slotOrder: row.slot_order,
    discSide: row.disc_side,
    filePath: row.restore_file_path || row.file_path,
    folderPath: row.folder_path,
    fileName: row.file_name,
    fileHash: row.file_hash,
    fileSize: row.file_size != null ? Number(row.file_size) : null,
    docType: "file",
  })
  return validated.ok ? validated.payload : null
}

async function pushOneSite(opts: {
  job: RestoreJobRow
  siteCode: string
  rows: RestoreJobSiteRow[]
  secret: string
  requestedBy: string | null
  tableName: string
}): Promise<void> {
  const lead = opts.rows[0]
  if (!lead) return
  if (opts.rows.every((r) => r.status === "success")) return

  const site = await loadSite(opts.siteCode)
  const markFailed = async (message: string) => {
    for (const row of opts.rows) {
      await updateRestoreJobSite(row.id, { status: "failed", errorMessage: message })
    }
  }
  if (!site || !site.enabled) {
    await markFailed(`${opts.siteCode}: 站点设备已在总控禁用`)
    return
  }
  if (!isProbeableEndpoint(site.db_host, site.db_port)) {
    await markFailed(`${opts.siteCode}: 未登记真实业务地址`)
    return
  }

  const baseUrl = `http://${site.db_host.trim()}:${site.db_port}`
  const libId = lead.lib_id != null ? Number(lead.lib_id) : NaN
  if (!Number.isFinite(libId) || libId <= 0) {
    await markFailed(`${opts.siteCode}: 未选择挂载盘`)
    return
  }
  const magazines = await listRestoreMagazineEnsureItems(opts.tableName)
  if (magazines.length === 0) {
    await markFailed(`${opts.siteCode}: 盘笼清单未就绪`)
    return
  }
  const typeByRfid = new Map<string, number>()
  for (const magazine of parseSummary(opts.job)?.magazines ?? []) {
    const rfid = magazine.magazineRfid?.trim()
    const discType = magazine.discType != null ? Number(magazine.discType) : NaN
    if (!rfid || !Number.isFinite(discType)) continue
    typeByRfid.set(rfid.toUpperCase(), discType)
  }
  const magazinesWithType = magazines.map((magazine) => ({
    ...magazine,
    disc_type: typeByRfid.get(magazine.rfid.trim().toUpperCase()) ?? null,
  }))
  if (magazinesWithType.some((magazine) => magazine.disc_type == null)) {
    await markFailed(`${opts.siteCode}: 盘笼光盘类型未确定`)
    return
  }
  const ensured = await callSiteRestoreMagazineEnsure({
    baseUrl,
    secret: opts.secret,
    siteCode: opts.siteCode,
    libId,
    deviceIp: lead.device_ip,
    devicePort: lead.device_port,
    magazines: magazinesWithType,
  })
  if (!ensured.ok) {
    await markFailed(`${opts.siteCode}: ${ensured.message || "盘笼检测失败"}`)
    return
  }

  let taskId = lead.site_task_id
  if (!taskId) {
    for (const row of opts.rows) {
      await updateRestoreJobSite(row.id, { status: "creating_task" })
    }
    const created = await callSiteRestoreTask({
      baseUrl,
      secret: opts.secret,
      siteCode: opts.siteCode,
      batchId: opts.job.batch_no,
      restoreRootPath: lead.restore_root_path,
      requestedBy: opts.requestedBy,
    })
    if (!created.ok || created.taskId == null) {
      await markFailed(`${opts.siteCode}: ${created.message || "创建回迁任务失败"}`)
      return
    }
    taskId = String(created.taskId)
    for (const row of opts.rows) {
      await updateRestoreJobSite(row.id, {
        siteTaskId: taskId,
        status: "pushing",
      })
    }
  }

  let seq = lead.batch_seq
  const batchSize = restoreBatchSize()
  const intervalMs = restoreIntervalMs()

  const persistProgress = async () => {
    await refreshSiteProgressFromTable(opts.tableName, opts.rows)
    for (const row of opts.rows) {
      await updateRestoreJobSite(row.id, {
        batchSeq: seq,
        status: "pushing",
      })
    }
  }

  const sendBatch = async (rows: RestoreFileRow[], last: boolean) => {
    const payloads: PhysicalRestorePayload[] = []
    const sendRows: RestoreFileRow[] = []
    for (const row of rows) {
      const payload = payloadFromRestoreFile(row)
      if (!payload) {
        await markRestoreFiles(opts.tableName, [row.id], "failed", "文件缺少回迁所需物理位置")
        continue
      }
      payloads.push(payload)
      sendRows.push(row)
    }
    if (payloads.length === 0 && !last) return
    seq += 1
    const result = await callSiteRestoreFiles({
      baseUrl,
      secret: opts.secret,
      siteCode: opts.siteCode,
      seq,
      last,
      taskId: taskId as string,
      restoreRootPath: lead.restore_root_path,
      requestedBy: opts.requestedBy,
      files: payloads,
    })
    if (!result.ok) {
      const pendingLeft = await countPendingRestoreFiles(opts.tableName, opts.siteCode)
      if (last && pendingLeft === 0 && /不可接收|status\s*=\s*1|已收齐/.test(result.message || "")) {
        await persistProgress()
        return
      }
      throw new Error(result.message || "站点接收文件失败")
    }
    if (sendRows.length > 0) {
      const byKey = new Map(
        result.results.map((item) => [
          fileMatchKey(item.magazineRfid, item.filePath, item.fileHash),
          item,
        ]),
      )
      const pushedIds: Array<string | number> = []
      const failedIds: Array<string | number> = []
      let rejectMessage = ""
      for (const row of sendRows) {
        const matched = byKey.get(
          fileMatchKey(row.magazine_rfid, row.restore_file_path || row.file_path, row.file_hash),
        )
        if (matched) {
          if (matched.accepted) pushedIds.push(row.id)
          else {
            failedIds.push(row.id)
            if (!rejectMessage) {
              rejectMessage = matched.message || matched.reasonCode || "站点未接收该文件"
            }
          }
          continue
        }
        if (result.results.length === 0 && result.failedCount === 0 && result.acceptedCount >= sendRows.length) {
          pushedIds.push(row.id)
        }
      }
      await markRestoreFiles(opts.tableName, pushedIds, "pushed")
      await markRestoreFiles(
        opts.tableName,
        failedIds,
        "failed",
        rejectMessage || "站点未接收该文件",
      )
      if (failedIds.length > 0) {
        throw new Error(rejectMessage || "站点未接收该文件")
      }
      const unmarked = sendRows.filter(
        (row) => !pushedIds.map(String).includes(String(row.id)) && !failedIds.map(String).includes(String(row.id)),
      )
      if (
        unmarked.length > 0 &&
        result.failedCount === 0 &&
        result.acceptedCount >= sendRows.length
      ) {
        const fallbackIds = unmarked.map((row) => row.id)
        await markRestoreFiles(opts.tableName, fallbackIds, "pushed")
        pushedIds.push(...fallbackIds)
        unmarked.length = 0
      }
      if (unmarked.length > 0) {
        throw new Error("站点返回结果无法对应到本批文件，未标记为已推送")
      }
    }
    await persistProgress()
    if (!last && intervalMs > 0) await sleep(intervalMs)
  }

  try {
    for (let page = 0; page < 100000; page++) {
      const pending = await listPendingRestoreFiles({
        tableName: opts.tableName,
        siteCode: opts.siteCode,
        limit: batchSize,
      })
      if (pending.length === 0) {
        await sendBatch([], true)
        break
      }
      await sendBatch(pending, false)
    }
    const siteFailed = (
      await Promise.all(
        opts.rows.map((row) =>
          countRestorePushProgress(opts.tableName, row.magazine_rfids, row.site_code),
        ),
      )
    ).some((item) => item.failed > 0)
    await refreshSiteProgressFromTable(opts.tableName, opts.rows)
    if (siteFailed) {
      await markFailed(`${opts.siteCode}: 部分文件未被站点接收`)
      return
    }
    for (const row of opts.rows) {
      await updateRestoreJobSite(row.id, {
        batchSeq: seq,
        status: "success",
        errorMessage: null,
      })
    }
  } catch (e) {
    await refreshSiteProgressFromTable(opts.tableName, opts.rows)
    const message = e instanceof Error ? e.message : "推送失败"
    await markFailed(`${opts.siteCode}: ${message}`)
    const pushed = (
      await Promise.all(
        opts.rows.map((row) =>
          countRestorePushProgress(opts.tableName, row.magazine_rfids, row.site_code),
        ),
      )
    ).reduce((sum, item) => sum + item.pushed, 0)
    if (taskId && pushed === 0) {
      try {
        await sendBatch([], true)
      } catch {
        // 空清单收尾失败时，站点任务保持接收中，不把未写入的任务标成运行中
      }
    }
  }
}

export async function resumePushingRestoreJobs(): Promise<void> {
  const counting = await listCountingRestoreJobs()
  for (const job of counting) {
    if (job.folder_id == null) continue
    void runPrepare(job, {
      key: {
        sourceSiteId: job.source_site_id,
        volumeId: job.volume_id,
        folderId: job.folder_id,
      },
      accessibleSites: null,
    })
  }
  const jobs = await listPushingRestoreJobs()
  for (const job of jobs) {
    void runPush(job, job.created_by)
  }
}

export function startRestoreJobResumeScheduler(): void {
  if (resumeTimer) return
  void resumePushingRestoreJobs().catch((e) => {
    log.error("restore.resume_init_failed", {
      error: e instanceof Error ? e.message : String(e),
    })
  })
  resumeTimer = setInterval(() => {
    void resumePushingRestoreJobs().catch((e) => {
      log.error("restore.resume_tick_failed", {
        error: e instanceof Error ? e.message : String(e),
      })
    })
  }, 15_000)
  if (typeof resumeTimer.unref === "function") resumeTimer.unref()
}

function isFolderRestoreMountType(deviceType: string | null | undefined): boolean {
  const label = resolveDeviceTypeLabel(deviceType) || deviceType || ""
  if (!label) return false
  if (isNasDeviceTypeLabel(label) || label === "网盘" || label === "报警器" || label === "nas" || label === "alarm") {
    return false
  }
  if (label === "出版设备" || label === "publisher") return false
  return true
}

function parseLibId(raw: string | number | null | undefined): number | null {
  if (raw == null || raw === "") return null
  const n = Number(String(raw).trim())
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : null
}

async function listFolderRestoreMounts(siteCodes: string[]): Promise<Map<string, FolderRestoreTargetMount[]>> {
  const grouped = new Map<string, FolderRestoreTargetMount[]>()
  if (siteCodes.length === 0) return grouped
  const res = await query<{
    source_site_id: string
    source_id: string | null
    device_id: string | null
    device_name: string | null
    device_type: string | null
    ip_address: string | null
    status: string | null
    raw_data: Record<string, unknown> | null
  }>(
    `SELECT source_site_id, source_id, device_id, device_name, device_type, ip_address, status, raw_data
     FROM unified_devices
     WHERE source_site_id = ANY($1::text[])
     ORDER BY source_site_id ASC, device_name ASC NULLS LAST, source_id ASC`,
    [siteCodes],
  )
  for (const row of res.rows) {
    if (isDeletedDeviceStatus(row.status)) continue
    if (!isFolderRestoreMountType(row.device_type)) continue
    const libId = parseLibId(row.source_id) ?? parseLibId(row.device_id)
    if (libId == null) continue
    const raw = row.raw_data && typeof row.raw_data === "object" ? row.raw_data : {}
    const deviceIp = row.ip_address?.trim() || pickDeviceIp(raw)
    const devicePort = pickDevicePort(raw)
    const siteKey = row.source_site_id.trim().toUpperCase()
    const list = grouped.get(siteKey) ?? []
    if (list.some((item) => item.libId === libId)) continue
    list.push({
      libId,
      deviceName: row.device_name?.trim() || `挂载盘 ${libId}`,
      deviceIp,
      devicePort,
      deviceType: row.device_type,
    })
    grouped.set(siteKey, list)
  }
  return grouped
}

async function loadFolderRestoreMount(
  siteCode: string,
  libId: number,
): Promise<FolderRestoreTargetMount | null> {
  const grouped = await listFolderRestoreMounts([siteCode])
  return grouped.get(siteCode.trim().toUpperCase())?.find((item) => item.libId === libId) ?? null
}

export async function listFolderRestoreTargetSites(
  accessibleSites?: string[] | null,
): Promise<FolderRestoreTargetSite[]> {
  const res = await query<{
    site_code: string
    site_name: string | null
    db_host: string | null
    db_port: number | null
  }>(
    `SELECT site_code, site_name, db_host, db_port
     FROM sync_sites
     WHERE enabled = TRUE
     ORDER BY site_code ASC`,
  )
  const allowed =
    accessibleSites == null || hasAllSitesAccess(accessibleSites)
      ? null
      : new Set(accessibleSites.map((code) => code.trim().toUpperCase()))
  const sites = res.rows.filter(
    (row) => !allowed || allowed.has(row.site_code.trim().toUpperCase()),
  )
  const mounts = await listFolderRestoreMounts(sites.map((row) => row.site_code))
  return sites.map((row) => ({
    siteCode: row.site_code,
    siteName: row.site_name?.trim() || row.site_code,
    siteHost: row.db_host,
    sitePort: row.db_port != null ? Number(row.db_port) : null,
    mounts: mounts.get(row.site_code.trim().toUpperCase()) ?? [],
  }))
}

export async function serializeRestoreJob(
  job: RestoreJobRow,
  accessibleSites?: string[] | null,
) {
  const sites = await listRestoreJobSites(job.id)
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
    for (const row of rows) {
      const regionCode = row.region_code?.trim() || ""
      const info = {
        regionCode,
        regionName: regionCode ? row.region_name?.trim() || regionCode : "",
        siteHost: row.db_host?.trim() || null,
        sitePort: row.db_port != null ? Number(row.db_port) : null,
      }
      regionBySite.set(row.site_code, info)
      regionBySite.set(row.site_code.trim().toUpperCase(), info)
    }
  } catch {
    // 区域名或设备地址查不到时，回迁记录仍返回设备与挂载盘
  }
  const tableReady =
    (job.status === "pushing" || job.status === "ready") &&
    job.file_snapshot_done &&
    (await restoreFileTableExists(job.file_table_name))
  const siteProgress = new Map<string, { planned: number; pushed: number; failed: number }>()
  if (tableReady && job.file_table_name) {
    for (const site of sites) {
      siteProgress.set(
        String(site.id),
        await countRestorePushProgress(job.file_table_name, site.magazine_rfids, site.site_code),
      )
    }
  }
  const enriched = await enrichSummaryMagazineDiscTypes(
    parseSummary(job),
    job.status !== "ready" && job.status !== "counting",
  )
  const regionForSite = (siteCode: string) => {
    const hit =
      regionBySite.get(siteCode) ||
      regionBySite.get(siteCode.trim().toUpperCase()) ||
      null
    return {
      regionCode: hit?.regionCode || null,
      regionName: hit?.regionName || null,
      siteHost: hit?.siteHost ?? null,
      sitePort: hit?.sitePort ?? null,
    }
  }
  return {
    id: job.id,
    batchNo: job.batch_no,
    sourceType: job.source_type,
    sourceSiteId: job.source_site_id,
    volumeId: job.volume_id,
    folderId: job.folder_id,
    folderPath: job.folder_path,
    fileTotal: job.file_total,
    restorableTotal: job.restorable_total,
    unrestorableTotal: job.unrestorable_total,
    scannedCount: job.scanned_count,
    status: job.status,
    precheckPassed: job.precheck_passed,
    summary: enriched.summary ?? job.summary_json,
    discTypeOptions: enriched.discTypeOptions,
    targetSites: await listFolderRestoreTargetSites(accessibleSites),
    errorMessage: job.error_message,
    createdBy: job.created_by,
    createdAt: job.created_at,
    updatedAt: job.updated_at,
    sites: sites.map((s) => {
      const live = siteProgress.get(String(s.id))
      const plannedCount = live?.planned ?? s.planned_count
      const pushedCount = Math.min(live?.pushed ?? s.pushed_count, plannedCount)
      const region = regionForSite(s.site_code)
      return {
        id: s.id,
        siteCode: s.site_code,
        siteName: s.site_name,
        regionCode: region.regionCode,
        regionName: region.regionName,
        siteHost: region.siteHost,
        sitePort: region.sitePort,
        deviceIp: s.device_ip,
        devicePort: s.device_port,
        deviceName: s.device_name,
        libId: s.lib_id != null ? Number(s.lib_id) : null,
        magazineRfids: (s.magazine_rfids ?? []).map((rfid) => rfid.trim()).filter(Boolean),
        plannedCount,
        pushedCount,
        failedCount: live?.failed ?? s.failed_count,
        siteTaskId: s.site_task_id,
        restoreRootPath: s.restore_root_path,
        batchSeq: s.batch_seq,
        status: s.status,
        errorMessage: s.error_message,
      }
    }),
  }
}
