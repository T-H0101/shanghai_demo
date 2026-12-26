/**
 * GET /api/tasks/[id]
 * [id] = 站点业务库 tbl_task.id（source_id），非中心 UUID。
 * 建议带 siteCode；多站点同 id 时无 siteCode 返回 400。
 */

import { NextRequest, NextResponse } from "next/server"
import { query } from "@/lib/db"
import type { ApiResponse, TaskDTO, TaskType, Priority } from "@/lib/api/dto"
import { formatTaskTypeLabelFromUnified, resolveNumericTaskType } from "@/lib/tasks/task-type-display"
import {
  formatTaskStatusLabelFromUnified,
  resolveNumericTaskStatus,
  resolveTaskPhaseFromBusiness,
  resolveTaskStatusFromBusiness,
} from "@/lib/tasks/task-status-display"
import { loadTaskPathAggregate } from "@/lib/tasks/task-path-aggregate"
import {
  loadUnifiedDiscAggregates,
  mergeDiscAggregateIntoTaskRow,
} from "@/lib/tasks/task-disc-aggregate"

const TYPE_MAP: Record<string, TaskType> = {
  backup: "backup",
  restore: "restore",
  burn_and_seal: "other",
  epson_api: "other",
  scan: "device_scan",
  optical_copy: "other",
  volume_copy: "migrate",
  s3: "other",
  package: "full_package",
  evidence: "other",
  power_on: "other",
  remote_backup: "other",
}

interface TaskRow {
  id: string
  source_id: string
  source_site_id: string
  task_no: string
  task_name: string | null
  task_type: string
  status: string
  phase: string | null
  priority: string | null
  operator: string | null
  department: string | null
  archive_name: string | null
  source_path: string | null
  package_path: string | null
  device_id: string | null
  total_files: number
  total_size: number
  created_at: Date | string | null
  updated_at: Date | string | null
  synced_at: Date | string
  task_create_at: Date | string | null
  task_end_at: Date | string | null
  task_mode: number | null
  error_message: string | null
  runtime_seconds: number | null
  package_count: number | null
  success_count: number | null
  error_count: number | null
  progress: number | null
  current_phase: string | null
}

function toIsoString(value: Date | string | null | undefined): string | undefined {
  if (value == null) return undefined
  return typeof value === "string" ? value : value.toISOString()
}

function mapTaskToDTO(row: TaskRow): TaskDTO {
  const numericStatus = resolveNumericTaskStatus(row.status, row.task_type)
  const numericType = resolveNumericTaskType(row.task_type)
  const statusLabel = formatTaskStatusLabelFromUnified(row.task_type, row.status, row.task_mode)
  const phase = resolveTaskPhaseFromBusiness(numericStatus, numericType, row.task_mode, row.status, {
    packageCount: row.package_count,
    successCount: row.success_count,
  })
  const status = resolveTaskStatusFromBusiness(numericStatus, row.status)
  const businessId = String(row.source_id)
  return {
    // 对外身份 = 站点 tbl_task.id（非中心 UUID）
    id: businessId,
    sourceId: businessId,
    taskNo: row.task_no,
    name: row.task_name || row.task_no,
    type: TYPE_MAP[row.task_type] ?? "other",
    typeLabel: formatTaskTypeLabelFromUnified(row.task_type, row.task_mode),
    statusLabel,
    phase,
    status,
    priority: (row.priority as Priority) ?? "normal",
    progress: status === "completed"
      ? 100
      : (row.progress != null ? row.progress : null),
    archiveName: row.archive_name ?? "",
    dataClassification: "",
    siteName: row.source_site_id,
    siteCode: row.source_site_id,
    operator: row.operator ?? "",
    department: row.department ?? undefined,
    sourcePath: row.source_path ?? "",
    packagePath: row.package_path ?? "",
    volumeId: undefined,
    backupScope: "full",
    deviceId: row.device_id ?? undefined,
    startedAt: toIsoString(row.task_create_at) ?? "",
    updatedAt: toIsoString(row.task_end_at) ?? toIsoString(row.updated_at) ?? "",
    completedAt: toIsoString(row.task_end_at),
    fileCount: row.total_files ?? undefined,
    totalSize: row.total_size ? `${row.total_size}` : undefined,
    taskMode: row.task_mode ?? undefined,
    errorMessage: row.error_message ?? undefined,
    runtime: row.runtime_seconds ?? undefined,
    packageCount: row.package_count ?? undefined,
    successCount: row.success_count ?? undefined,
    errorCount: row.error_count ?? undefined,
    currentPhase: row.current_phase ?? undefined,
    sm3Status: undefined,
    recentLogs: [],
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const siteCode = request.nextUrl.searchParams.get("siteCode")?.trim() || ""
    const businessId = String(id ?? "").trim()

    if (!businessId) {
      return NextResponse.json(
        {
          code: 404,
          message: "Task not found",
          data: null,
          source: "database",
          traceId: `api-${Date.now()}`,
        },
        { status: 404 }
      )
    }

    // 按站点 + 业务 tbl_task.id 定位（禁止中心 UUID）
    const whereConditions = ["source_id = $1"]
    const queryParams: unknown[] = [businessId]
    if (siteCode) {
      whereConditions.push(`source_site_id = $2`)
      queryParams.push(siteCode)
    }

    const queryResult = await query<TaskRow>(
      `SELECT id, source_id, source_site_id, task_no, task_name, task_type,
              status, phase, priority, operator, department, archive_name,
              source_path, package_path, device_id, total_files, total_size,
              created_at, updated_at, synced_at, task_create_at, task_end_at,
              task_mode, error_message,
              runtime_seconds, package_count, success_count, error_count,
              progress, current_phase
       FROM unified_tasks
       WHERE ${whereConditions.join(" AND ")}
       ORDER BY synced_at DESC NULLS LAST
       LIMIT 2`,
      queryParams
    )
    const rows = queryResult.rows

    if (rows.length === 0) {
      return NextResponse.json(
        {
          code: 404,
          message: "Task not found",
          data: null,
          source: "database",
          traceId: `api-${Date.now()}`,
        },
        { status: 404 }
      )
    }

    if (!siteCode && rows.length > 1) {
      return NextResponse.json(
        {
          code: 400,
          message: "siteCode required for ambiguous task id",
          data: null,
          source: "database",
          traceId: `api-${Date.now()}`,
        },
        { status: 400 }
      )
    }

    let row = rows[0] as TaskRow
    // 已有库未回写时，按 unified_disc_media 即时补封包/成功/异常
    if (row.package_count == null || row.success_count == null || row.error_count == null) {
      const discMap = await loadUnifiedDiscAggregates(row.source_site_id, [row.source_id])
      row = mergeDiscAggregateIntoTaskRow(row, discMap.get(String(row.source_id)))
    }
    const adaptedTask = mapTaskToDTO(row)
    if (row.device_id) {
      const deviceResult = await query<{ device_name: string }>(
        `SELECT device_name FROM unified_devices
         WHERE device_id = $1 AND source_site_id = $2
         LIMIT 1`,
        [row.device_id, row.source_site_id]
      )
      if (deviceResult.rows[0]?.device_name) {
        adaptedTask.deviceName = deviceResult.rows[0].device_name
      }
    }

    // 路径：普通任务 unified_task_items；物理回迁(1-2) 关联总控回迁记录
    const pathAgg = await loadTaskPathAggregate(row.source_site_id, row.source_id, {
      taskType: row.task_type,
      taskMode: row.task_mode,
    })
    if (pathAgg.volumeNames) adaptedTask.volumeId = pathAgg.volumeNames
    if (pathAgg.pathSource) adaptedTask.pathSource = pathAgg.pathSource
    if (pathAgg.restoreKind) adaptedTask.restoreKind = pathAgg.restoreKind
    if (pathAgg.paths.length > 0) {
      adaptedTask.pathPairs = pathAgg.paths
      adaptedTask.sourcePath = pathAgg.sourcePath
      adaptedTask.packagePath = pathAgg.backupPath
    } else {
      if (pathAgg.sourcePath) adaptedTask.sourcePath = pathAgg.sourcePath
      if (pathAgg.backupPath) adaptedTask.packagePath = pathAgg.backupPath
    }
    if (pathAgg.restoreErrorMessage && !adaptedTask.errorMessage) {
      adaptedTask.errorMessage = pathAgg.restoreErrorMessage
    }

    const response: ApiResponse<TaskDTO> & { source?: string } = {
      code: 0,
      message: "ok",
      data: adaptedTask,
      source: "database",
      traceId: `api-${Date.now()}`,
    }

    return NextResponse.json(response)
  } catch (error) {
    console.error("[API Error] /api/tasks/[id]:", error)
    return NextResponse.json(
      {
        code: 500,
        message: "未知异常",
        data: null,
        source: "database",
        error: error instanceof Error ? error.message : String(error),
        traceId: `api-${Date.now()}`,
      },
      { status: 500 }
    )
  }
}
