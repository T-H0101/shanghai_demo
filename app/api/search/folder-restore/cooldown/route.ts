/**
 * POST /api/search/folder-restore/cooldown
 * 已完成批次推送的文件夹，5 分钟内不可再次回迁。
 */

import { NextRequest, NextResponse } from "next/server"
import {
  requireSession,
  requirePermission,
  requireSiteAccess,
} from "@/lib/auth/middleware"
import { withApiLog } from "@/lib/logging/with-api-log"
import { parseFolderFileKey } from "@/lib/search/folder-files"
import {
  findActiveFolderJob,
  findRecentSuccessfulFolderJob,
  FOLDER_RESTORE_COOLDOWN_MESSAGE,
} from "@/lib/control/restore-jobs"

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

  const active = await findActiveFolderJob(key)
  if (active) {
    return NextResponse.json({
      code: 0,
      data: { blocked: false, active: true },
    })
  }

  const recent = await findRecentSuccessfulFolderJob(key)
  return NextResponse.json({
    code: 0,
    data: {
      blocked: Boolean(recent),
      active: false,
      message: recent ? FOLDER_RESTORE_COOLDOWN_MESSAGE : null,
      batchNo: recent?.batch_no ?? null,
      completedAt: recent?.updated_at ?? null,
    },
  })
}

export const POST = withApiLog(postHandler)
