/**
 * POST /api/search/folder-restore/cancel
 * 取消尚未确认发起的文件夹回迁：删除批次明细表和待确认记录。
 * 已确认推送的批次不能取消。
 */

import { NextRequest, NextResponse } from "next/server"
import {
  requireSession,
  requirePermission,
  getVisibleSites,
} from "@/lib/auth/middleware"
import { withApiLog } from "@/lib/logging/with-api-log"
import { cancelFolderRestoreJob } from "@/lib/control/dispatch-folder-restore"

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
    return NextResponse.json({ code: 1, message: "缺少回迁清单编号" }, { status: 400 })
  }

  const result = await cancelFolderRestoreJob({
    jobId: String(jobId),
    accessibleSites: getVisibleSites(session),
  })
  return NextResponse.json(
    { code: result.ok ? 0 : 1, message: result.message },
    { status: result.httpStatus },
  )
}

export const POST = withApiLog(postHandler)
