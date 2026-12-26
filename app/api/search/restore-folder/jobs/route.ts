/**
 * GET /api/search/restore-folder/jobs
 * 历史回迁清单，按批次展示。
 */

import { NextRequest, NextResponse } from "next/server"
import { getVisibleSites } from "@/lib/auth/middleware"
import { withApiLog } from "@/lib/logging/with-api-log"
import { requireSearchSession } from "@/lib/search/search-site-scope"
import { listRestoreJobs } from "@/lib/control/restore-jobs"
import { serializeRestoreJob } from "@/lib/control/dispatch-folder-restore"

async function getHandler(request: NextRequest) {
  try {
    const session = await requireSearchSession(request)
    const page = Math.max(1, Number(request.nextUrl.searchParams.get("page") ?? 1) || 1)
    const pageSize = Math.min(
      50,
      Math.max(1, Number(request.nextUrl.searchParams.get("pageSize") ?? 20) || 20),
    )
    const listed = await listRestoreJobs({
      limit: pageSize,
      offset: (page - 1) * pageSize,
      accessibleSites: getVisibleSites(session),
    })
    const items = []
    for (const job of listed.items) {
      items.push(await serializeRestoreJob(job, getVisibleSites(session)))
    }
    return NextResponse.json({
      code: 0,
      data: {
        items,
        total: listed.total,
        page,
        pageSize,
      },
      message: "回迁记录",
    })
  } catch (error) {
    if (error instanceof NextResponse) return error
    return NextResponse.json(
      {
        code: 1,
        error: error instanceof Error ? error.message : "restore_jobs_failed",
      },
      { status: 500 },
    )
  }
}

export const GET = withApiLog(getHandler)
