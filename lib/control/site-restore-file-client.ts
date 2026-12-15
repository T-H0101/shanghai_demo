/**
 * 总控 → 站点：按物理位置写入待回迁记录（仅 INSERT，不执行回迁）
 * POST /unified-restore-file（路径可用 SITE_RESTORE_FILE_PATH 覆盖）
 * 鉴权与任务控制 / 立即推送同源密钥。
 */

import { getAppConfig } from "@/lib/config/app-config"
import type { PhysicalRestorePayload } from "@/lib/search/restore-physical"
import { UNKNOWN_EXCEPTION_MESSAGE } from "@/lib/api/http-error"
import { formatRestoreUserMessage } from "@/lib/control/restore-user-message"
import { log } from "@/lib/logging/logger"

export type SiteRestoreFileResult = {
  ok: boolean
  httpStatus: number
  code: number
  accepted: boolean
  reasonCode: string | null
  message: string
  restoreFileId: string | number | null
  taskId: string | number | null
  libIp: string | null
  libPort: string | null
  deviceName: string | null
  raw: unknown
}

export type SiteRestoreFileCallInput = {
  baseUrl: string
  secret: string
  payload: PhysicalRestorePayload
  siteCode?: string | null
  timeoutMs?: number
}

function trimSlash(s: string): string {
  return s.replace(/\/+$/, "")
}

function pickStr(...vals: unknown[]): string | null {
  for (const v of vals) {
    if (typeof v === "string" && v.trim()) return v.trim()
    if (typeof v === "number" && Number.isFinite(v)) return String(v)
  }
  return null
}

export function siteRestoreFilePath(): string {
  return "/unified-restore-file"
}

export function resolveSiteRestoreFileSecret(): string | null {
  const secret = getAppConfig().site.ssoSecret.trim()
  return secret || null
}

export async function callSiteRestoreFile(
  input: SiteRestoreFileCallInput,
): Promise<SiteRestoreFileResult> {
  const base = trimSlash(input.baseUrl)
  const path = siteRestoreFilePath()
  const url = `${base}${path}`
  const timeoutMs = input.timeoutMs ?? 30_000

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-unified-restore-file-secret": input.secret,
        "x-unified-sync-secret": input.secret,
        ...(input.siteCode ? { "x-site-code": input.siteCode } : {}),
      },
      body: JSON.stringify({
        ...input.payload,
        site_code: input.payload.site_code ?? input.siteCode ?? null,
        source: input.payload.source ?? "central-control",
      }),
      signal: controller.signal,
    })
    let raw: unknown = null
    try {
      raw = await res.json()
    } catch {
      raw = null
    }
    const body = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>
    const code = typeof body.code === "number" ? body.code : res.ok ? 0 : -1
    const accepted = body.accepted === true || code === 0
    const idRaw = body.restoreFileId ?? body.id ?? body.restore_file_id ?? null
    const taskRaw = body.taskId ?? body.task_id ?? null
    const reasonCode = (body.reasonCode as string) ?? (accepted ? null : "EXEC_FAILED")
    const rawMessage =
      typeof body.message === "string"
        ? body.message
        : res.statusText || UNKNOWN_EXCEPTION_MESSAGE
    const ok = res.ok && accepted
    if (!ok) {
      log.error("restore.site_call_failed", {
        siteCode: input.siteCode ?? undefined,
        url,
        httpStatus: res.status,
        reasonCode,
        rawMessage,
      })
    } else {
      log.info("restore.site_call_ok", {
        siteCode: input.siteCode ?? undefined,
        url,
        restoreFileId: idRaw ?? undefined,
      })
    }
    return {
      ok,
      httpStatus: res.status,
      code,
      accepted,
      reasonCode,
      message: formatRestoreUserMessage(rawMessage, reasonCode),
      restoreFileId:
        typeof idRaw === "string" || typeof idRaw === "number" ? idRaw : null,
      taskId: typeof taskRaw === "string" || typeof taskRaw === "number" ? taskRaw : null,
      libIp: pickStr(body.lib_ip, body.device_ip, body.libIp, body.deviceIp),
      libPort: pickStr(body.lib_port, body.device_port, body.libPort, body.devicePort),
      deviceName: pickStr(body.device_name, body.deviceName, body.name),
      raw,
    }
  } catch (e) {
    console.error("[site-restore-file] network error:", e)
    log.error("restore.site_network_error", {
      siteCode: input.siteCode ?? undefined,
      url,
      error: e instanceof Error ? e.message : String(e),
    })
    return {
      ok: false,
      httpStatus: 0,
      code: -1,
      accepted: false,
      reasonCode: "NETWORK_ERROR",
      message: UNKNOWN_EXCEPTION_MESSAGE,
      restoreFileId: null,
      taskId: null,
      libIp: null,
      libPort: null,
      deviceName: null,
      raw: null,
    }
  } finally {
    clearTimeout(timer)
  }
}
