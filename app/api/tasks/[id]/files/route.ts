/**
 * GET /api/tasks/[id]/files
 *
 * 任务文件列表 — 只读 OpenSearch disc_file_index。
 * 过滤：source_site_id + task_id（业务库 tbl_task.id，非总控 UUID）。
 *
 * Query:
 *   page / pageSize / keyword
 *   siteCode — 建议必传（多站点自增 id 消歧）
 *   sourceTaskId — 可选，站点业务任务 id；不传则从 unified_tasks 解析
 */

import { NextRequest, NextResponse } from "next/server"
import { requireSession, requirePermission } from "@/lib/auth/middleware"
import { query } from "@/lib/db"
import {
  countFilesInEs,
  isEsConfigured,
  searchFilesInEs,
} from "@/lib/search/es-client"
import { businessTaskIdForEs } from "@/lib/tasks/task-es-file-id"

export const dynamic = "force-dynamic"

interface TaskFileItem {
  id: string
  sourceSiteId: string
  fileName: string
  filePath: string | null
  sizeBytes: number | null
  taskId: string | null
}

interface ApiResponse {
  code: number
  message: string
  source: "opensearch" | "blocked_by_external_system" | "empty"
  blocker?: string
  esConfigured: boolean
  data: {
    items: TaskFileItem[]
    page: number
    pageSize: number
    total: number
    siteCode: string | null
    /** ES 过滤用的业务 task_id */
    taskSourceId: string | null
  }
}

async function resolveTask(
  taskId: string,
  siteCodeFilter: string,
): Promise<{
  sourceSiteId: string
  sourceId: string
  taskNo: string | null
} | null> {
  const id = String(taskId ?? "").trim()
  if (!id) return null
  const site = String(siteCodeFilter ?? "").trim()

  const taskResult = await query<{
    source_site_id: string
    source_id: string
    task_no: string | null
  }>(
    `SELECT source_site_id, source_id, task_no
     FROM unified_tasks
     WHERE id::text = $1
        OR (
          source_id = $1
          AND ($2 = '' OR source_site_id = $2)
        )
     ORDER BY
       CASE WHEN id::text = $1 THEN 0 ELSE 1 END,
       synced_at DESC NULLS LAST
     LIMIT 1`,
    [id, site],
  )
  if (taskResult.rows.length === 0) return null
  const row = taskResult.rows[0]
  return {
    sourceSiteId: row.source_site_id,
    sourceId: String(row.source_id),
    taskNo: row.task_no,
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(request)
    requirePermission(session, "tasks:read")
  } catch (e) {
    if (e instanceof NextResponse) return e
    return NextResponse.json(
      { code: 401, message: "未登录", esConfigured: isEsConfigured(), data: null },
      { status: 401 },
    )
  }

  const { id: taskId } = await params
  const searchParams = request.nextUrl.searchParams
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10) || 1)
  const pageSize = Math.min(
    200,
    Math.max(1, parseInt(searchParams.get("pageSize") ?? "50", 10) || 50),
  )
  const keyword = searchParams.get("keyword") ?? ""
  const siteCodeFilter = searchParams.get("siteCode") ?? ""
  const sourceTaskIdParam = searchParams.get("sourceTaskId") ?? ""

  const noStore = { "Cache-Control": "no-store" }

  const empty = (extra?: Partial<ApiResponse>): NextResponse =>
    NextResponse.json<ApiResponse>(
      {
        code: 0,
        message: "ok",
        source: "empty",
        esConfigured: isEsConfigured(),
        data: {
          items: [],
          page,
          pageSize,
          total: 0,
          siteCode: null,
          taskSourceId: null,
        },
        ...extra,
      },
      { headers: noStore },
    )

  if (!isEsConfigured()) {
    return NextResponse.json<ApiResponse>(
      {
        code: 0,
        message: "ok",
        source: "blocked_by_external_system",
        blocker: "es_not_configured",
        esConfigured: false,
        data: {
          items: [],
          page,
          pageSize,
          total: 0,
          siteCode: null,
          taskSourceId: null,
        },
      },
      { headers: noStore },
    )
  }

  try {
    const task = await resolveTask(taskId, siteCodeFilter)
    if (!task) {
      return empty({ source: "empty", message: "task_not_found" })
    }

    const siteCode = (siteCodeFilter.trim() || task.sourceSiteId).trim()
    if (!siteCode) {
      return empty({ source: "empty", message: "site_required" })
    }

    const businessTaskId = businessTaskIdForEs({
      sourceSiteId: siteCode,
      sourceId: sourceTaskIdParam.trim() || task.sourceId,
      taskNo: task.taskNo,
    })
    if (!businessTaskId) {
      return empty({ source: "empty", message: "task_source_id_missing" })
    }

    // 对齐业务 list_file / 卷浏览：status in (1,2,7,8)；推送本身不过滤，查询侧收敛
    const esParams = {
      q: keyword,
      siteCodes: [siteCode],
      taskId: businessTaskId,
      statusIn: [1, 2, 7, 8],
      docType: "file" as const,
    }

    const [total, result] = await Promise.all([
      countFilesInEs(esParams),
      searchFilesInEs({
        ...esParams,
        limit: pageSize,
        from: (page - 1) * pageSize,
        searchAfter: null,
      }),
    ])

    const items: TaskFileItem[] = result.items.map((doc) => ({
      id: doc._id,
      sourceSiteId: doc.source_site_id ?? siteCode,
      fileName: doc.file_name?.trim() || "(未命名文件)",
      filePath: doc.folder_path?.trim() || doc.disc_path?.trim() || null,
      sizeBytes:
        doc.file_size != null && Number.isFinite(Number(doc.file_size))
          ? Number(doc.file_size)
          : null,
      taskId: doc.task_id ?? businessTaskId,
    }))

    return NextResponse.json<ApiResponse>(
      {
        code: 0,
        message: "ok",
        source: "opensearch",
        esConfigured: true,
        data: {
          items,
          page,
          pageSize,
          total,
          siteCode,
          taskSourceId: businessTaskId,
        },
      },
      { headers: noStore },
    )
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "未知异常"
    console.error(`[API/tasks/files] Error: ${errorMessage}`)
    return NextResponse.json<ApiResponse>(
      {
        code: 500,
        message: errorMessage.includes("es_") ? errorMessage : "未知异常",
        source: "blocked_by_external_system",
        blocker: "es_query_failed",
        esConfigured: true,
        data: {
          items: [],
          page,
          pageSize,
          total: 0,
          siteCode: null,
          taskSourceId: null,
        },
      },
      { status: 500, headers: noStore },
    )
  }
}
