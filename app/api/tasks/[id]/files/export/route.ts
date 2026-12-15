/**
 * GET /api/tasks/[id]/files/export
 *
 * 导出当前任务在 OpenSearch 中的全量文件列表（文件名 / 路径 / 大小）。
 * 过滤同列表：source_site_id + 业务 task_id（非总控 UUID）。
 */

import { NextRequest, NextResponse } from "next/server"
import { requireSession, requirePermission } from "@/lib/auth/middleware"
import { query } from "@/lib/db"
import { buildExport } from "@/lib/export"
import { toNextResponse } from "@/lib/export/next-response"
import { capacityBaseFromRequest } from "@/lib/format/capacity-from-request"
import { formatCapacityBytes } from "@/lib/format/capacity"
import {
  isEsConfigured,
  searchFilesInEs,
  type EsIndexDocument,
} from "@/lib/search/es-client"
import { businessTaskIdForEs } from "@/lib/tasks/task-es-file-id"

export const dynamic = "force-dynamic"

const EXPORT_COLUMNS = ["fileName", "filePath", "size"] as const
const EXPORT_LABELS = ["文件名", "文件路径", "文件大小"]

const MAX_EXPORT_ROWS = 100_000
const PAGE_SIZE = 500

async function resolveTask(
  taskId: string,
  siteCodeFilter: string,
): Promise<{ sourceSiteId: string; sourceId: string; taskNo: string | null } | null> {
  const taskResult = await query<{
    source_site_id: string
    source_id: string
    task_no: string | null
  }>(
    `SELECT source_site_id, source_id, task_no
     FROM unified_tasks
     WHERE id::text = $1
        OR (source_id = $1 AND ($2 = '' OR source_site_id = $2))
     ORDER BY (id::text = $1) DESC
     LIMIT 1`,
    [taskId, siteCodeFilter],
  )
  if (taskResult.rows.length === 0) return null
  const row = taskResult.rows[0]
  return {
    sourceSiteId: row.source_site_id,
    sourceId: String(row.source_id),
    taskNo: row.task_no,
  }
}

function mapRow(
  doc: EsIndexDocument & { _id: string },
  capacityBase: ReturnType<typeof capacityBaseFromRequest>,
) {
  const sizeBytes =
    doc.file_size != null && Number.isFinite(Number(doc.file_size))
      ? Number(doc.file_size)
      : null
  return {
    fileName: doc.file_name?.trim() || "(未命名文件)",
    filePath: doc.folder_path?.trim() || doc.disc_path?.trim() || "",
    size:
      sizeBytes == null
        ? ""
        : formatCapacityBytes(sizeBytes, { base: capacityBase, digits: 1, empty: "" }),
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
    return NextResponse.json({ error: "AUTH_ERROR" }, { status: 401 })
  }

  if (!isEsConfigured()) {
    return NextResponse.json(
      {
        error: "es_not_configured",
        message: "OpenSearch 未接入，无法导出任务文件列表。",
      },
      { status: 501 },
    )
  }

  const { id: taskId } = await params
  const siteCodeFilter = request.nextUrl.searchParams.get("siteCode") ?? ""
  const sourceTaskIdParam = request.nextUrl.searchParams.get("sourceTaskId") ?? ""
  const formatRaw = (request.nextUrl.searchParams.get("format") ?? "csv").toLowerCase()
  const format = formatRaw === "json" ? "json" : "csv"

  try {
    const task = await resolveTask(taskId, siteCodeFilter)
    if (!task) {
      return NextResponse.json({ error: "task_not_found", message: "任务不存在" }, { status: 404 })
    }

    const siteCode = (siteCodeFilter.trim() || task.sourceSiteId).trim()
    const businessTaskId = businessTaskIdForEs({
      sourceSiteId: siteCode,
      sourceId: sourceTaskIdParam.trim() || task.sourceId,
      taskNo: task.taskNo,
    })

    const capacityBase = capacityBaseFromRequest(request)
    const rows: Array<{ fileName: string; filePath: string; size: string }> = []
    let searchAfter: string | null = null

    while (rows.length < MAX_EXPORT_ROWS) {
      const result = await searchFilesInEs({
        q: "",
        siteCodes: [siteCode],
        taskId: businessTaskId,
        statusIn: [1, 2, 7, 8],
        docType: "file",
        limit: PAGE_SIZE,
        searchAfter,
      })
      for (const doc of result.items) {
        rows.push(mapRow(doc, capacityBase))
        if (rows.length >= MAX_EXPORT_ROWS) break
      }
      if (!result.hasMore || !result.nextSearchAfter) break
      searchAfter = result.nextSearchAfter
    }

    const exportResult = buildExport({
      exportType: "task-files",
      dataSource: "opensearch:disc_file_index",
      format,
      columns: [...EXPORT_COLUMNS],
      columnLabels: [...EXPORT_LABELS],
      rows,
      siteCode,
      filters: {
        taskSourceId: businessTaskId,
        taskNo: task.taskNo,
      },
      filenamePrefix: `task-files-${task.taskNo || businessTaskId}`,
    })

    return toNextResponse(exportResult)
  } catch (err) {
    const message = err instanceof Error ? err.message : "未知异常"
    console.error(`[API/tasks/files/export] ${message}`)
    return NextResponse.json(
      { error: "es_query_failed", message: "导出失败" },
      { status: 500 },
    )
  }
}
