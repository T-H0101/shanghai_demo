/**
 * POST /api/search/restore-folder
 * 确认后创建清单分站记录并后台推送，立即返回批次号。
 * 只登记站点待回迁，不执行物理回迁。
 */

import { NextRequest, NextResponse } from "next/server"
import {
  requireSession,
  requirePermission,
  requireSiteAccess,
  getVisibleSites,
} from "@/lib/auth/middleware"
import { withApiLog } from "@/lib/logging/with-api-log"
import { getRestoreJob } from "@/lib/control/restore-jobs"
import {
  confirmFolderRestoreJob,
  serializeRestoreJob,
  type FolderRestoreSitePath,
} from "@/lib/control/dispatch-folder-restore"

async function postHandler(req: NextRequest) {
  let session
  try {
    session = await requireSession(req)
    requirePermission(session, "control:submit")
  } catch (e) {
    if (e instanceof NextResponse) return e
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 })
  }

  const jobId = body.jobId ?? body.job_id
  if (jobId == null || String(jobId).trim() === "") {
    return NextResponse.json(
      { code: 1, message: "缺少回迁清单 jobId" },
      { status: 400 },
    )
  }
  const job = await getRestoreJob(String(jobId))
  if (!job) {
    return NextResponse.json({ code: 1, message: "回迁清单不存在" }, { status: 404 })
  }
  try {
    requireSiteAccess(session, job.source_site_id)
  } catch (e) {
    if (e instanceof NextResponse) return e
    return NextResponse.json({ error: "forbidden" }, { status: 403 })
  }

  const sitePaths: FolderRestoreSitePath[] = Array.isArray(body.sitePaths)
    ? (body.sitePaths as FolderRestoreSitePath[])
    : []
  const siteCode = typeof body.siteCode === "string" ? body.siteCode : null
  const libIdRaw = body.libId ?? body.lib_id
  const libId =
    typeof libIdRaw === "number"
      ? libIdRaw
      : typeof libIdRaw === "string" && libIdRaw.trim()
        ? Number(libIdRaw)
        : null
  const restoreRootPath =
    typeof body.restoreRootPath === "string" ? body.restoreRootPath : null
  const magazineDiscTypes = body.magazineDiscTypes ?? body.magazine_disc_types ?? null

  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"

  const result = await confirmFolderRestoreJob({
    jobId: job.id,
    siteCode,
    libId,
    restoreRootPath,
    sitePaths,
    magazineDiscTypes,
    accessibleSites: getVisibleSites(session),
    requestedBy:
      session && typeof session.username === "string" ? session.username : null,
    requestedIp: ip,
  })

  return NextResponse.json(
    {
      code: result.ok ? 0 : -1,
      message: result.message,
      data: result.job
        ? {
            ...(await serializeRestoreJob(result.job, getVisibleSites(session))),
            execution: "register_only",
          }
        : null,
    },
    { status: result.httpStatus },
  )
}

export const POST = withApiLog(postHandler)
