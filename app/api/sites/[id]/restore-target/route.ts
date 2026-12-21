/**
 * GET  /api/sites/[id]/restore-target
 *   读取站点默认回迁路径 +（可选）挂载根列表
 * POST /api/sites/[id]/restore-target
 *   body: { path?: string } 下钻站点目录（仅文件夹）
 *
 * 路径参数与同级 `[id]` / `[id]/sso` 对齐（Next 同层动态段名必须一致）。
 * 调用方通常传 site_code（如 SH01）。
 */

import { NextRequest, NextResponse } from "next/server"
import { query } from "@/lib/db"
import {
  requireSession,
  requirePermission,
  requireSiteAccess,
} from "@/lib/auth/middleware"
import { isProbeableEndpoint } from "@/lib/site/probe-tcp"
import {
  fetchSiteLocalDir,
  fetchSiteRestoreDefaultPath,
  resolveSiteRestoreSecret,
} from "@/lib/control/site-restore-browse-client"
import { withApiLogMethods } from "@/lib/logging/with-api-log"

export const dynamic = "force-dynamic"

type Ctx = { params: Promise<any> }

/** 旧站未白名单 unified-* 浏览接口时会回 no_user_login / code -10 */
function isSiteBrowseUnsupported(message: string | null | undefined): boolean {
  const m = String(message || "").trim().toLowerCase()
  if (!m) return false
  return (
    m === "no_user_login" ||
    m.includes("no_user_login") ||
    m.includes("token信息错误") ||
    m.includes("token")
  )
}

function friendlyBrowseMessage(message: string | null | undefined): string {
  if (isSiteBrowseUnsupported(message)) {
    return "暂不支持浏览网盘，请使用默认路径"
  }
  const m = String(message || "").trim()
  if (!m) return "站点设备暂不可浏览目录，请使用默认路径"
  if (m.length > 80 || /^[a-z0-9_./-]+$/i.test(m)) {
    return "站点设备暂不可浏览目录，请使用默认路径"
  }
  return m
}

async function loadSite(idOrCode: string) {
  const res = await query<{
    site_code: string
    site_name: string
    db_host: string
    db_port: number
    enabled: boolean
  }>(
    `SELECT site_code, site_name, db_host, db_port, enabled
     FROM sync_sites
     WHERE site_code = $1 OR id::text = $1
     LIMIT 1`,
    [idOrCode],
  )
  return res.rows[0] ?? null
}

async function getHandler(req: NextRequest, context?: Ctx) {
  let session
  try {
    session = await requireSession(req)
    requirePermission(session, "control:submit")
  } catch (e) {
    if (e instanceof NextResponse) return e
    return NextResponse.json({ code: 401, message: "unauthorized" }, { status: 401 })
  }

  const { id: raw } = await (context?.params ?? Promise.resolve({ id: "" }))
  const idOrCode = String(raw || "").trim()
  if (!idOrCode) {
    return NextResponse.json({ code: 400, message: "缺少设备编码" }, { status: 400 })
  }

  const site = await loadSite(idOrCode)
  if (!site) {
    return NextResponse.json(
      { code: 404, message: `设备未注册: ${idOrCode}` },
      { status: 404 },
    )
  }
  const siteCode = site.site_code
  try {
    requireSiteAccess(session, siteCode)
  } catch (e) {
    if (e instanceof NextResponse) return e
  }
  if (!site.enabled) {
    return NextResponse.json({ code: 403, message: "设备已禁用" }, { status: 403 })
  }
  if (!isProbeableEndpoint(site.db_host, site.db_port)) {
    return NextResponse.json(
      { code: 422, message: "设备未登记真实业务地址（db_host:db_port）" },
      { status: 422 },
    )
  }

  const secret = resolveSiteRestoreSecret()
  if (!secret || secret.length < 16) {
    return NextResponse.json(
      { code: 503, message: "config.json 未配置 site.ssoSecret" },
      { status: 503 },
    )
  }

  const baseUrl = `http://${site.db_host.trim()}:${site.db_port}`
  const [def, mounts] = await Promise.all([
    fetchSiteRestoreDefaultPath({ baseUrl, secret, siteCode }),
    fetchSiteLocalDir({ baseUrl, secret, siteCode, path: "", mode: "mount" }),
  ])

  const mountsUnsupported =
    !mounts.ok && isSiteBrowseUnsupported(mounts.message)
  const pathUnsupported = !def.ok && isSiteBrowseUnsupported(def.message)
  // 旧站：浏览接口不可用，仍允许用默认路径提交（不传 restoreRootPath，由站本地配置）
  const nasSupported = mounts.ok && !mountsUnsupported

  return NextResponse.json({
    code: 0,
    message: "ok",
    data: {
      siteCode,
      siteName: site.site_name,
      defaultPath: def.path,
      defaultConfigured: def.configured,
      defaultMessage:
        def.ok || pathUnsupported ? null : friendlyBrowseMessage(def.message),
      mounts: mounts.ok ? mounts.entries : [],
      mountsMessage: mounts.ok
        ? null
        : friendlyBrowseMessage(mounts.message),
      mountsUnsupported: mountsUnsupported || pathUnsupported,
      nasSupported,
    },
  })
}

async function postHandler(req: NextRequest, context?: Ctx) {
  let session
  try {
    session = await requireSession(req)
    requirePermission(session, "control:submit")
  } catch (e) {
    if (e instanceof NextResponse) return e
    return NextResponse.json({ code: 401, message: "unauthorized" }, { status: 401 })
  }

  const { id: raw } = await (context?.params ?? Promise.resolve({ id: "" }))
  const idOrCode = String(raw || "").trim()
  if (!idOrCode) {
    return NextResponse.json({ code: 400, message: "缺少设备编码" }, { status: 400 })
  }

  let body: { path?: string }
  try {
    body = (await req.json()) as { path?: string }
  } catch {
    return NextResponse.json({ code: 400, message: "invalid json" }, { status: 400 })
  }
  const parentPath = typeof body.path === "string" ? body.path.trim() : ""
  if (!parentPath) {
    return NextResponse.json({ code: 400, message: "缺少 path" }, { status: 400 })
  }

  const site = await loadSite(idOrCode)
  if (!site || !site.enabled || !isProbeableEndpoint(site.db_host, site.db_port)) {
    return NextResponse.json({ code: 422, message: "设备不可用" }, { status: 422 })
  }
  const siteCode = site.site_code
  try {
    requireSiteAccess(session, siteCode)
  } catch (e) {
    if (e instanceof NextResponse) return e
  }
  const secret = resolveSiteRestoreSecret()
  if (!secret || secret.length < 16) {
    return NextResponse.json(
      { code: 503, message: "config.json 未配置 site.ssoSecret" },
      { status: 503 },
    )
  }

  const baseUrl = `http://${site.db_host.trim()}:${site.db_port}`
  const listed = await fetchSiteLocalDir({
    baseUrl,
    secret,
    siteCode,
    path: parentPath,
    mode: "mount",
  })
  if (!listed.ok) {
    return NextResponse.json(
      {
        code: -1,
        message: friendlyBrowseMessage(listed.message),
        data: {
          entries: [],
          unsupported: isSiteBrowseUnsupported(listed.message),
        },
      },
      { status: isSiteBrowseUnsupported(listed.message) ? 200 : 502 },
    )
  }
  return NextResponse.json({
    code: 0,
    message: "ok",
    data: { path: parentPath, entries: listed.entries },
  })
}

export const { GET, POST } = withApiLogMethods({
  GET: getHandler,
  POST: postHandler,
})
