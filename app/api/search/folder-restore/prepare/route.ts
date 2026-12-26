/**
 * POST /api/search/folder-restore/prepare
 * 启动或复用完整文件夹统计和盘笼汇总，立即返回清单进度。
 */

import { NextRequest, NextResponse } from "next/server"
import {
  requireSession,
  requirePermission,
  requireSiteAccess,
  getVisibleSites,
} from "@/lib/auth/middleware"
import { withApiLog } from "@/lib/logging/with-api-log"
import { parseFolderFileKey } from "@/lib/search/folder-files"
import {
  prepareFolderRestoreJob,
  serializeRestoreJob,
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

  const params = new URLSearchParams()
  if (typeof body.sourceSiteId === "string") params.set("sourceSiteId", body.sourceSiteId)
  if (body.volumeId != null) params.set("volumeId", String(body.volumeId))
  if (body.folderId != null) params.set("folderId", String(body.folderId))
  const key = parseFolderFileKey(params)
  if (!key) {
    return NextResponse.json(
      { code: 1, message: "缺少文件夹定位参数 sourceSiteId / volumeId / folderId" },
      { status: 400 },
    )
  }
  try {
    requireSiteAccess(session, key.sourceSiteId)
  } catch (e) {
    if (e instanceof NextResponse) return e
    return NextResponse.json({ error: "forbidden" }, { status: 403 })
  }

  try {
    const job = await prepareFolderRestoreJob({
      key,
      accessibleSites: getVisibleSites(session),
      requestedBy:
        session && typeof session.username === "string" ? session.username : null,
    })
    return NextResponse.json({
      code: 0,
      message:
        job.status === "pushing"
          ? "回迁记录推送中"
          : job.status === "counting"
            ? "正在统计完整文件夹"
            : "已复用回迁清单",
      data: await serializeRestoreJob(job, getVisibleSites(session)),
    })
  } catch (e) {
    const message = e instanceof Error ? e.message : "无法开始统计"
    const cooldown = message.includes("5 分钟内不可以再次回迁")
    return NextResponse.json(
      { code: 1, message },
      { status: cooldown ? 409 : 500 },
    )
  }
}

export const POST = withApiLog(postHandler)
