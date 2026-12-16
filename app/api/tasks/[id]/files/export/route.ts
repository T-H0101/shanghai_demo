/**
 * POST|GET /api/tasks/[id]/files/export
 * 后台创建任务文件报表导出作业（CSV / 超阈值分片 zip）。
 *
 * Query/Body: siteCode, sourceTaskId?
 * 返回: { jobId, status, rowsPerFile } — 只宣称「已提交」，不宣称导出完成
 */

import { NextRequest, NextResponse } from "next/server"
import { requireSession, requirePermission } from "@/lib/auth/middleware"
import { capacityBaseFromRequest } from "@/lib/format/capacity-from-request"
import { isEsConfigured } from "@/lib/search/es-client"
import { businessTaskIdForEs } from "@/lib/tasks/task-es-file-id"
import { resolveUnifiedTaskByBusinessId } from "@/lib/tasks/resolve-unified-task"
import { createTaskFileExportJob } from "@/lib/tasks/task-file-export-job"
import { withApiLogMethods } from "@/lib/logging/with-api-log"

export const dynamic = "force-dynamic"

type Ctx = { params: Promise<any> }

async function resolveTask(
  taskId: string,
  siteCodeFilter: string,
): Promise<{ sourceSiteId: string; sourceId: string; taskNo: string | null } | null> {
  const row = await resolveUnifiedTaskByBusinessId(taskId, siteCodeFilter)
  if (!row) return null
  return {
    sourceSiteId: row.source_site_id,
    sourceId: String(row.source_id),
    taskNo: row.task_no,
  }
}

async function createHandler(request: NextRequest, context?: Ctx) {
  let session
  try {
    session = await requireSession(request)
    requirePermission(session, "tasks:read")
  } catch (e) {
    if (e instanceof NextResponse) return e
    return NextResponse.json({ error: "AUTH_ERROR" }, { status: 401 })
  }

  if (!isEsConfigured()) {
    return NextResponse.json(
      {
        code: -1,
        error: "es_not_configured",
        message: "检索服务未接入，无法导出任务文件列表。",
      },
      { status: 501 },
    )
  }

  const { id: taskId } = await (context?.params ?? Promise.resolve({ id: "" }))
  const sp = request.nextUrl.searchParams
  let body: Record<string, unknown> = {}
  if (request.method === "POST") {
    try {
      body = (await request.json()) as Record<string, unknown>
    } catch {
      body = {}
    }
  }

  const siteCodeFilter =
    (typeof body.siteCode === "string" ? body.siteCode : null) ||
    sp.get("siteCode") ||
    ""
  const sourceTaskIdParam =
    (typeof body.sourceTaskId === "string" ? body.sourceTaskId : null) ||
    sp.get("sourceTaskId") ||
    ""

  try {
    const lookupId = sourceTaskIdParam.trim() || String(taskId ?? "").trim()
    const task = await resolveTask(lookupId, siteCodeFilter)
    if (!task) {
      return NextResponse.json(
        { code: -1, error: "task_not_found", message: "任务不存在" },
        { status: 404 },
      )
    }

    const siteCode = (siteCodeFilter.trim() || task.sourceSiteId).trim()
    const businessTaskId = businessTaskIdForEs({
      sourceSiteId: siteCode,
      sourceId: task.sourceId,
      taskNo: task.taskNo,
    })

    const job = createTaskFileExportJob({
      taskRouteId: String(taskId ?? ""),
      siteCode,
      businessTaskId,
      taskNo: task.taskNo,
      capacityBase: capacityBaseFromRequest(request),
      createdBy:
        session && typeof session.username === "string" ? session.username : null,
    })

    return NextResponse.json({
      code: 0,
      message: "导出任务已提交，后台生成中",
      data: {
        jobId: job.id,
        status: job.status,
        rowsPerFile: job.rowsPerFile,
      },
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : "未知异常"
    console.error(`[API/tasks/files/export] ${message}`)
    return NextResponse.json(
      { code: -1, error: "export_create_failed", message: "导出任务提交失败" },
      { status: 500 },
    )
  }
}

export const { GET, POST } = withApiLogMethods({
  GET: createHandler,
  POST: createHandler,
})
