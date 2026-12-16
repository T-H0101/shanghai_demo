/**
 * GET /api/tasks/[id]/files/export/jobs/[jobId]
 * 查询后台导出作业状态
 */

import { NextRequest, NextResponse } from "next/server"
import { requireSession, requirePermission } from "@/lib/auth/middleware"
import { getTaskFileExportJob } from "@/lib/tasks/task-file-export-job"
import { withApiLog } from "@/lib/logging/with-api-log"

export const dynamic = "force-dynamic"

type Ctx = { params: Promise<any> }

async function getHandler(request: NextRequest, context?: Ctx) {
  try {
    const session = await requireSession(request)
    requirePermission(session, "tasks:read")
  } catch (e) {
    if (e instanceof NextResponse) return e
    return NextResponse.json({ error: "AUTH_ERROR" }, { status: 401 })
  }

  const params = await (context?.params ?? Promise.resolve({ jobId: "" }))
  const jobId = String(params.jobId || "").trim()
  if (!jobId) {
    return NextResponse.json({ code: -1, message: "缺少 jobId" }, { status: 400 })
  }

  const job = getTaskFileExportJob(jobId)
  if (!job) {
    return NextResponse.json({ code: -1, message: "导出任务不存在" }, { status: 404 })
  }

  return NextResponse.json({
    code: 0,
    message: "ok",
    data: {
      jobId: job.id,
      status: job.status,
      rowsPerFile: job.rowsPerFile,
      rowCount: job.rowCount,
      partCount: job.partCount,
      artifactKind: job.artifactKind,
      filename: job.filename,
      error: job.error,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      downloadPath:
        job.status === "done"
          ? `/api/tasks/${encodeURIComponent(job.taskRouteId)}/files/export/jobs/${encodeURIComponent(job.id)}/download`
          : null,
    },
  })
}

export const GET = withApiLog(getHandler)
