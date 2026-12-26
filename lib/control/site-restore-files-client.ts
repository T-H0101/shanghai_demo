/**
 * 总控 → 站点：文件夹回迁建任务 / 按 task_id 分批写文件
 */

import { getAppConfig } from "@/lib/config/app-config"
import { UNKNOWN_EXCEPTION_MESSAGE } from "@/lib/api/http-error"
import { formatRestoreUserMessage } from "@/lib/control/restore-user-message"
import { log } from "@/lib/logging/logger"
import type { PhysicalRestorePayload } from "@/lib/search/restore-physical"

export type SiteRestoreFilesItemResult = {
  magazineRfid: string | null
  filePath: string | null
  fileHash: string | null
  accepted: boolean
  reasonCode: string | null
  message: string
  restoreFileId: string | number | null
  taskId: string | number | null
}

export type SiteRestoreFilesResult = {
  ok: boolean
  httpStatus: number
  accepted: boolean
  message: string
  taskId: string | number | null
  acceptedCount: number
  failedCount: number
  results: SiteRestoreFilesItemResult[]
  raw: unknown
}

export type SiteRestoreTaskResult = {
  ok: boolean
  httpStatus: number
  message: string
  taskId: string | number | null
}

export type SiteMagazineCheckItem = {
  magazineRfid: string
  found: boolean
  online: boolean
  claimed: boolean
  deviceIp: string | null
  devicePort: string | null
  deviceName: string | null
  reasonCode: string | null
  message: string
}

export type SiteMagazineCheckResult = {
  ok: boolean
  httpStatus: number
  message: string
  results: SiteMagazineCheckItem[]
}

export function siteRestoreFilesPath(): string {
  return "/unified-restore-files"
}

export function siteRestoreMagazineCheckPath(): string {
  return "/unified-restore-magazine-check"
}

export function siteRestoreTaskPath(): string {
  return "/unified-restore-task"
}

export function siteRestoreMagazineEnsurePath(): string {
  return "/unified-restore-magazine-ensure"
}

export type SiteRestoreMagazineEnsureItem = {
  rfid: string
  disc_type?: number | null
  slots?: Array<{ slot_order: number; disc_side?: number | null }>
}

export type SiteRestoreMagazineEnsureResult = {
  ok: boolean
  httpStatus: number
  message: string
  createdCount: number
  existedCount: number
}

function trimSlash(s: string): string {
  return s.replace(/\/+$/, "")
}

function restoreHeaders(secret: string, siteCode: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "x-unified-restore-file-secret": secret,
    "x-unified-sync-secret": secret,
    "x-site-code": siteCode,
  }
}

async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  timeoutMs: number,
): Promise<{ res: Response | null; raw: unknown; networkError: boolean }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    let raw: unknown = null
    try {
      raw = await res.json()
    } catch {
      raw = null
    }
    return { res, raw, networkError: false }
  } catch (e) {
    log.error("restore.site_network_error", {
      url,
      error: e instanceof Error ? e.message : String(e),
    })
    return { res: null, raw: null, networkError: true }
  } finally {
    clearTimeout(timer)
  }
}

export async function callSiteRestoreTask(input: {
  baseUrl: string
  secret: string
  siteCode: string
  batchId: string
  restoreRootPath?: string | null
  requestedBy?: string | null
  timeoutMs?: number
}): Promise<SiteRestoreTaskResult> {
  const url = `${trimSlash(input.baseUrl)}${siteRestoreTaskPath()}`
  const { res, raw, networkError } = await postJson(
    url,
    restoreHeaders(input.secret, input.siteCode),
    {
      batch_id: input.batchId,
      restore_root_path: input.restoreRootPath || undefined,
      site_code: input.siteCode,
      requested_by: input.requestedBy ?? null,
      source: "central-control",
    },
    input.timeoutMs ?? 30_000,
  )
  if (networkError || !res) {
    return {
      ok: false,
      httpStatus: 0,
      message: UNKNOWN_EXCEPTION_MESSAGE,
      taskId: null,
    }
  }
  const body = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>
  const accepted = body.accepted === true || Number(body.code) === 0
  const taskId =
    typeof body.taskId === "string" || typeof body.taskId === "number"
      ? body.taskId
      : typeof body.task_id === "string" || typeof body.task_id === "number"
        ? body.task_id
        : null
  return {
    ok: res.ok && accepted && taskId != null,
    httpStatus: res.status,
    message: formatRestoreUserMessage(
      typeof body.message === "string" ? body.message : res.statusText || UNKNOWN_EXCEPTION_MESSAGE,
    ),
    taskId,
  }
}

/** 兼容旧部署残留的 restore-precheck.ts。当前文件夹回迁不再调用盘笼在线预检。 */
export async function callSiteRestoreMagazineCheck(input: {
  baseUrl: string
  secret: string
  siteCode: string
  rfids: string[]
  timeoutMs?: number
}): Promise<SiteMagazineCheckResult> {
  const url = `${trimSlash(input.baseUrl)}${siteRestoreMagazineCheckPath()}`
  const { res, raw, networkError } = await postJson(
    url,
    restoreHeaders(input.secret, input.siteCode),
    { rfids: input.rfids, site_code: input.siteCode, source: "central-control" },
    input.timeoutMs ?? 30_000,
  )
  if (networkError || !res) {
    return {
      ok: false,
      httpStatus: 0,
      message: UNKNOWN_EXCEPTION_MESSAGE,
      results: input.rfids.map((rfid) => ({
        magazineRfid: rfid,
        found: false,
        online: false,
        claimed: false,
        deviceIp: null,
        devicePort: null,
        deviceName: null,
        reasonCode: "SITE_UNREACHABLE",
        message: "站点设备不可达",
      })),
    }
  }
  const body = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>
  const accepted = body.accepted === true || Number(body.code) === 0
  const ok = res.ok && accepted
  const rawMessage = typeof body.message === "string" ? body.message.trim() : ""
  const missingApi =
    res.status === 404 ||
    Number(body.code) === -10 ||
    /^no_user_login$/i.test(rawMessage) ||
    /^not found$/i.test(rawMessage) ||
    /^not found$/i.test(res.statusText || "")
  const failureMessage = missingApi
    ? "请更新站点设备"
    : formatRestoreUserMessage(rawMessage || res.statusText || UNKNOWN_EXCEPTION_MESSAGE)
  const rawResults = Array.isArray(body.results) ? body.results : []
  const results: SiteMagazineCheckItem[] = rawResults.map((row) => {
    const r = (row && typeof row === "object" ? row : {}) as Record<string, unknown>
    const rfid = String(r.magazine_rfid ?? r.magazineRfid ?? r.rfid ?? "").trim()
    return {
      magazineRfid: rfid,
      found: r.found === true,
      online: r.online === true,
      claimed: r.claimed === true || (r.found === true && r.online === true),
      deviceIp:
        typeof r.device_ip === "string"
          ? r.device_ip
          : typeof r.deviceIp === "string"
            ? r.deviceIp
            : null,
      devicePort:
        typeof r.device_port === "string" || typeof r.device_port === "number"
          ? String(r.device_port)
          : typeof r.devicePort === "string"
            ? r.devicePort
            : null,
      deviceName:
        typeof r.device_name === "string"
          ? r.device_name
          : typeof r.deviceName === "string"
            ? r.deviceName
            : null,
      reasonCode: typeof r.reasonCode === "string" ? r.reasonCode : null,
      message: formatRestoreUserMessage(
        typeof r.message === "string" ? r.message : "",
        typeof r.reasonCode === "string" ? r.reasonCode : null,
      ),
    }
  })
  return {
    ok,
    httpStatus: res.status,
    message: ok ? formatRestoreUserMessage(rawMessage || "盘笼查询完成") : failureMessage,
    results,
  }
}

export async function callSiteRestoreMagazineEnsure(input: {
  baseUrl: string
  secret: string
  siteCode: string
  libId: number
  deviceIp?: string | null
  devicePort?: string | null
  magazines: SiteRestoreMagazineEnsureItem[]
  timeoutMs?: number
}): Promise<SiteRestoreMagazineEnsureResult> {
  const url = `${trimSlash(input.baseUrl)}${siteRestoreMagazineEnsurePath()}`
  const { res, raw, networkError } = await postJson(
    url,
    restoreHeaders(input.secret, input.siteCode),
    {
      site_code: input.siteCode,
      lib_id: input.libId,
      device_ip: input.deviceIp || undefined,
      device_port: input.devicePort || undefined,
      magazines: input.magazines,
      source: "central-control",
    },
    input.timeoutMs ?? 120_000,
  )
  if (networkError || !res) {
    return {
      ok: false,
      httpStatus: 0,
      message: UNKNOWN_EXCEPTION_MESSAGE,
      createdCount: 0,
      existedCount: 0,
    }
  }
  const body = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>
  const accepted = body.accepted === true || Number(body.code) === 0
  return {
    ok: res.ok && accepted,
    httpStatus: res.status,
    message: formatRestoreUserMessage(
      typeof body.message === "string" ? body.message : res.statusText || UNKNOWN_EXCEPTION_MESSAGE,
    ),
    createdCount: Number(body.createdCount ?? 0) || 0,
    existedCount: Number(body.existedCount ?? 0) || 0,
  }
}

export async function callSiteRestoreFiles(input: {
  baseUrl: string
  secret: string
  siteCode: string
  seq: number
  last: boolean
  taskId: string | number
  restoreRootPath?: string | null
  requestedBy?: string | null
  files: PhysicalRestorePayload[]
  timeoutMs?: number
}): Promise<SiteRestoreFilesResult> {
  const url = `${trimSlash(input.baseUrl)}${siteRestoreFilesPath()}`
  const timeoutMs = input.timeoutMs ?? 120_000
  const { res, raw, networkError } = await postJson(
    url,
    restoreHeaders(input.secret, input.siteCode),
    {
      seq: input.seq,
      last: input.last,
      task_id: input.taskId,
      restore_root_path: input.restoreRootPath || undefined,
      site_code: input.siteCode,
      requested_by: input.requestedBy ?? null,
      source: "central-control",
      files: input.files,
    },
    timeoutMs,
  )
  if (networkError || !res) {
    return {
      ok: false,
      httpStatus: 0,
      accepted: false,
      message: UNKNOWN_EXCEPTION_MESSAGE,
      taskId: input.taskId,
      acceptedCount: 0,
      failedCount: input.files.length,
      results: [],
      raw: null,
    }
  }
  const body = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>
  const accepted = body.accepted === true || Number(body.code) === 0
  const ok = res.ok && accepted
  const rawResults = Array.isArray(body.results) ? body.results : []
  const results: SiteRestoreFilesItemResult[] = rawResults.map((row) => {
    const r = (row && typeof row === "object" ? row : {}) as Record<string, unknown>
    return {
      magazineRfid:
        typeof r.magazine_rfid === "string"
          ? r.magazine_rfid
          : typeof r.magazineRfid === "string"
            ? r.magazineRfid
            : null,
      filePath:
        typeof r.file_path === "string"
          ? r.file_path
          : typeof r.filePath === "string"
            ? r.filePath
            : null,
      fileHash:
        typeof r.file_hash === "string"
          ? r.file_hash
          : typeof r.fileHash === "string"
            ? r.fileHash
            : null,
      accepted: r.accepted === true,
      reasonCode: typeof r.reasonCode === "string" ? r.reasonCode : null,
      message: formatRestoreUserMessage(
        typeof r.message === "string" ? r.message : "",
        typeof r.reasonCode === "string" ? r.reasonCode : null,
      ),
      restoreFileId:
        typeof r.restoreFileId === "string" || typeof r.restoreFileId === "number"
          ? r.restoreFileId
          : null,
      taskId: typeof r.taskId === "string" || typeof r.taskId === "number" ? r.taskId : null,
    }
  })
  if (!ok) {
    log.error("restore.site_batch_failed", {
      siteCode: input.siteCode,
      url,
      httpStatus: res.status,
    })
  }
  return {
    ok,
    httpStatus: res.status,
    accepted,
    message: formatRestoreUserMessage(
      typeof body.message === "string" ? body.message : res.statusText || UNKNOWN_EXCEPTION_MESSAGE,
    ),
    taskId:
      typeof body.taskId === "string" || typeof body.taskId === "number"
        ? body.taskId
        : typeof body.task_id === "string" || typeof body.task_id === "number"
          ? body.task_id
          : input.taskId,
    acceptedCount: Number(body.acceptedCount ?? results.filter((r) => r.accepted).length) || 0,
    failedCount: Number(body.failedCount ?? results.filter((r) => !r.accepted).length) || 0,
    results,
    raw,
  }
}

export function resolveSiteRestoreFilesSecret(): string | null {
  const secret = getAppConfig().site.ssoSecret.trim()
  return secret || null
}
