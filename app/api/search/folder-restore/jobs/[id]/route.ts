/**
 * GET /api/search/folder-restore/jobs/:id
 * 查询统计 / 盘笼汇总 / 推送进度。
 */

import { NextRequest, NextResponse } from "next/server"
import { getVisibleSites, requireSiteAccess } from "@/lib/auth/middleware"
import { withApiLog } from "@/lib/logging/with-api-log"
import { requireSearchSession } from "@/lib/search/search-site-scope"
import { getRestoreJob } from "@/lib/control/restore-jobs"
import { serializeRestoreJob } from "@/lib/control/dispatch-folder-restore"

async function getHandler(
  request: NextRequest,
  context?: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSearchSession(request)
    const { id } = await (context?.params ?? Promise.resolve({ id: "" }))
    const job = await getRestoreJob(id)
    if (!job) {
      return NextResponse.json(
        { code: 1, message: "回迁清单不存在" },
        { status: 404 },
      )
    }
    requireSiteAccess(session, job.source_site_id)
    return NextResponse.json({
      code: 0,
      data: await serializeRestoreJob(job, getVisibleSites(session)),
      message: "回迁清单进度",
    })
  } catch (error) {
    if (error instanceof NextResponse) return error
    return NextResponse.json(
      {
        code: 1,
        error: error instanceof Error ? error.message : "restore_job_failed",
      },
      { status: 500 },
    )
  }
}

export const GET = withApiLog(getHandler)
