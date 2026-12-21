/**
 * 总控 → 站点 Nw：回迁目标路径浏览
 * - POST /unified-restore-path  默认配置路径
 * - POST /unified-local-dir     挂载根 / 下钻目录（Central TCP）
 */

import { getAppConfig } from "@/lib/config/app-config"
import { log } from "@/lib/logging/logger"

export type SiteDirEntry = {
  id: string
  name: string
  path: string
  isFolder: boolean
  hasChild?: boolean
  physical?: string | null
  source_kind?: string | null
  protocol?: number | null
  src_path?: string | null
  mount_point?: string | null
}

function trimSlash(s: string): string {
  return s.replace(/\/+$/, "")
}

export function resolveSiteRestoreSecret(): string | null {
  const secret = getAppConfig().site.ssoSecret.trim()
  return secret || null
}

async function postSiteJson(opts: {
  baseUrl: string
  path: string
  secret: string
  siteCode?: string | null
  body?: Record<string, unknown>
  timeoutMs?: number
}): Promise<{ ok: boolean; httpStatus: number; json: Record<string, unknown> }> {
  const url = `${trimSlash(opts.baseUrl)}${opts.path}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 20_000)
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-unified-restore-file-secret": opts.secret,
        "x-unified-sync-secret": opts.secret,
        "x-unified-local-dir-secret": opts.secret,
        ...(opts.siteCode ? { "x-site-code": opts.siteCode } : {}),
      },
      body: JSON.stringify(opts.body ?? {}),
      signal: controller.signal,
    })
    let json: Record<string, unknown> = {}
    try {
      json = (await res.json()) as Record<string, unknown>
    } catch {
      json = {}
    }
    return { ok: res.ok, httpStatus: res.status, json }
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchSiteRestoreDefaultPath(input: {
  baseUrl: string
  secret: string
  siteCode?: string | null
}): Promise<{ ok: boolean; path: string; configured: boolean; message: string }> {
  try {
    const res = await postSiteJson({
      ...input,
      path: "/unified-restore-path",
      body: { site_code: input.siteCode ?? null },
    })
    const data =
      res.json.data && typeof res.json.data === "object"
        ? (res.json.data as Record<string, unknown>)
        : {}
    const path = typeof data.path === "string" ? data.path.trim() : ""
    const configured = data.configured === true || Boolean(path)
    if (!res.ok || res.json.code !== 0) {
      return {
        ok: false,
        path: "",
        configured: false,
        message:
          typeof res.json.message === "string"
            ? res.json.message
            : "读取站点设备默认回迁路径失败",
      }
    }
    return { ok: true, path, configured, message: "ok" }
  } catch (e) {
    log.error("restore.browse_default_path_failed", {
      siteCode: input.siteCode ?? undefined,
      error: e instanceof Error ? e.message : String(e),
    })
    return {
      ok: false,
      path: "",
      configured: false,
      message: e instanceof Error ? e.message : String(e),
    }
  }
}

export async function fetchSiteLocalDir(input: {
  baseUrl: string
  secret: string
  siteCode?: string | null
  path?: string
  mode?: "mount" | "all"
}): Promise<{ ok: boolean; entries: SiteDirEntry[]; message: string }> {
  try {
    const res = await postSiteJson({
      ...input,
      path: "/unified-local-dir",
      body: {
        site_code: input.siteCode ?? null,
        path: input.path ?? "",
        onlyFolder: 1,
        mode: input.mode ?? "mount",
      },
    })
    if (!res.ok || res.json.code !== 0) {
      return {
        ok: false,
        entries: [],
        message:
          typeof res.json.message === "string"
            ? res.json.message
            : "浏览站点设备目录失败",
      }
    }
    const raw = Array.isArray(res.json.data) ? res.json.data : []
    const entries: SiteDirEntry[] = []
    for (const row of raw) {
      if (!row || typeof row !== "object") continue
      const r = row as Record<string, unknown>
      const p = typeof r.path === "string" ? r.path.trim() : ""
      if (!p) continue
      entries.push({
        id: r.id != null ? String(r.id) : p,
        name: typeof r.name === "string" && r.name.trim() ? r.name.trim() : p,
        path: p,
        isFolder: r.isFolder !== false,
        hasChild: Boolean(r.hasChild || r.hasSubFolder),
        physical: typeof r.physical === "string" ? r.physical : null,
        source_kind: typeof r.source_kind === "string" ? r.source_kind : null,
        protocol: typeof r.protocol === "number" ? r.protocol : null,
        src_path: typeof r.src_path === "string" ? r.src_path : null,
        mount_point: typeof r.mount_point === "string" ? r.mount_point : null,
      })
    }
    return { ok: true, entries, message: "ok" }
  } catch (e) {
    log.error("restore.browse_local_dir_failed", {
      siteCode: input.siteCode ?? undefined,
      path: input.path,
      error: e instanceof Error ? e.message : String(e),
    })
    return {
      ok: false,
      entries: [],
      message: e instanceof Error ? e.message : String(e),
    }
  }
}
