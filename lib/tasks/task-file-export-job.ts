/**
 * 任务文件报表后台导出：
 * - 按 config.export.taskFiles.rowsPerFile（默认 10 万）分片写 CSV
 * - 总行数未超过阈值 → 产物为单个 .csv
 * - 超过 → 多 CSV 用 archiver 打成 .zip
 */

import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  rmSync,
} from "node:fs"
import { isAbsolute, join } from "node:path"
import { randomUUID } from "node:crypto"
import { ZipArchive } from "archiver"
import { getAppConfig } from "@/lib/config/app-config"
import { csvFromRows } from "@/lib/export/csv"
import { formatCapacityBytes, type CapacityUnitBase } from "@/lib/format/capacity"
import {
  isEsConfigured,
  searchFilesInEs,
  type EsIndexDocument,
} from "@/lib/search/es-client"
import { log } from "@/lib/logging/logger"

export type TaskFileExportJobStatus =
  | "queued"
  | "running"
  | "done"
  | "failed"

export type TaskFileExportJob = {
  id: string
  status: TaskFileExportJobStatus
  taskRouteId: string
  siteCode: string
  businessTaskId: string
  taskNo: string | null
  capacityBase: CapacityUnitBase
  rowsPerFile: number
  rowCount: number
  partCount: number
  artifactKind: "csv" | "zip" | null
  filename: string | null
  error: string | null
  createdAt: string
  updatedAt: string
  createdBy: string | null
}

export type CreateTaskFileExportInput = {
  taskRouteId: string
  siteCode: string
  businessTaskId: string
  taskNo: string | null
  capacityBase: CapacityUnitBase
  createdBy?: string | null
}

const EXPORT_COLUMNS = ["fileName", "filePath", "size"] as const
const EXPORT_LABELS = ["文件名", "文件路径", "文件大小"]
const PAGE_SIZE = 500
const ES_TIMEOUT_MS = 60_000

const running = new Set<string>()

function resolveExportRoot(): string {
  const cfg = getAppConfig()
  const dir = cfg.export.taskFiles.dir.trim() || "data/export-jobs"
  if (isAbsolute(dir)) return dir
  return join(cfg.configPath.replace(/[/\\][^/\\]+$/, ""), dir)
}

function jobDir(jobId: string): string {
  return join(resolveExportRoot(), jobId)
}

function metaPath(jobId: string): string {
  return join(jobDir(jobId), "meta.json")
}

function artifactPath(job: TaskFileExportJob): string | null {
  if (!job.filename || !job.artifactKind) return null
  return join(jobDir(job.id), job.filename)
}

function nowIso(): string {
  return new Date().toISOString()
}

function readJob(jobId: string): TaskFileExportJob | null {
  const p = metaPath(jobId)
  if (!existsSync(p)) return null
  try {
    return JSON.parse(readFileSync(p, "utf8")) as TaskFileExportJob
  } catch {
    return null
  }
}

function writeJob(job: TaskFileExportJob): void {
  const dir = jobDir(job.id)
  mkdirSync(dir, { recursive: true })
  job.updatedAt = nowIso()
  writeFileSync(metaPath(job.id), `${JSON.stringify(job, null, 2)}\n`, "utf8")
}

function mapRow(
  doc: EsIndexDocument & { _id: string },
  capacityBase: CapacityUnitBase,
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
        : formatCapacityBytes(sizeBytes, {
            base: capacityBase,
            digits: 1,
            empty: "",
          }),
  }
}

function flushCsvPart(
  jobId: string,
  partIndex: number,
  rows: Array<{ fileName: string; filePath: string; size: string }>,
): string {
  const name = `part-${String(partIndex).padStart(4, "0")}.csv`
  const csv = csvFromRows(rows, [...EXPORT_COLUMNS], [...EXPORT_LABELS])
  writeFileSync(join(jobDir(jobId), name), csv, "utf8")
  return name
}

/** 使用 archiver 流式打包，避免整包进内存 */
function zipCsvParts(
  dir: string,
  partNames: string[],
  zipPath: string,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const output = createWriteStream(zipPath)
    const archive = new ZipArchive({ zlib: { level: 9 } })
    output.on("close", () => resolve())
    output.on("error", reject)
    archive.on("error", reject)
    archive.pipe(output)
    for (const name of partNames) {
      archive.file(join(dir, name), { name })
    }
    void archive.finalize().catch(reject)
  })
}

async function runJob(jobId: string): Promise<void> {
  if (running.has(jobId)) return
  running.add(jobId)
  const job = readJob(jobId)
  if (!job) {
    running.delete(jobId)
    return
  }

  job.status = "running"
  job.error = null
  writeJob(job)

  try {
    if (!isEsConfigured()) {
      throw new Error("OpenSearch 未接入")
    }

    const rowsPerFile = Math.max(1, job.rowsPerFile || 100_000)
    let searchAfter: string | null = null
    let buffer: Array<{ fileName: string; filePath: string; size: string }> = []
    const partNames: string[] = []
    let rowCount = 0
    let partIndex = 0

    for (;;) {
      const result = await searchFilesInEs({
        q: "",
        siteCodes: [job.siteCode],
        taskId: job.businessTaskId,
        statusIn: [1, 2, 7, 8],
        docType: "file",
        limit: PAGE_SIZE,
        searchAfter,
        timeoutMs: ES_TIMEOUT_MS,
      })

      for (const doc of result.items) {
        buffer.push(mapRow(doc, job.capacityBase))
        rowCount += 1
        if (buffer.length >= rowsPerFile) {
          partIndex += 1
          partNames.push(flushCsvPart(jobId, partIndex, buffer))
          buffer = []
          job.rowCount = rowCount
          job.partCount = partNames.length
          writeJob(job)
        }
      }

      if (!result.hasMore || !result.nextSearchAfter) break
      searchAfter = result.nextSearchAfter
    }

    if (buffer.length > 0 || partNames.length === 0) {
      partIndex += 1
      partNames.push(flushCsvPart(jobId, partIndex, buffer))
      buffer = []
    }

    job.rowCount = rowCount
    job.partCount = partNames.length

    const safeNo = (job.taskNo || job.businessTaskId || "task").replace(
      /[^\w.-]+/g,
      "_",
    )
    const dir = jobDir(jobId)

    if (partNames.length === 1 && rowCount <= rowsPerFile) {
      const only = join(dir, partNames[0])
      const filename = `task-files-${safeNo}.csv`
      const dest = join(dir, filename)
      writeFileSync(dest, readFileSync(only))
      job.artifactKind = "csv"
      job.filename = filename
    } else {
      const filename = `task-files-${safeNo}.zip`
      const zipPath = join(dir, filename)
      await zipCsvParts(dir, partNames, zipPath)
      job.artifactKind = "zip"
      job.filename = filename
    }

    job.status = "done"
    job.error = null
    writeJob(job)
    log.info("task_file_export.done", {
      jobId,
      rowCount: job.rowCount,
      partCount: job.partCount,
      artifactKind: job.artifactKind,
    })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    job.status = "failed"
    job.error = message
    writeJob(job)
    log.error("task_file_export.failed", { jobId, error: message })
  } finally {
    running.delete(jobId)
  }
}

export function getTaskFilesRowsPerFile(): number {
  try {
    return getAppConfig().export.taskFiles.rowsPerFile
  } catch {
    return 100_000
  }
}

export function createTaskFileExportJob(
  input: CreateTaskFileExportInput,
): TaskFileExportJob {
  const id = randomUUID()
  const rowsPerFile = getTaskFilesRowsPerFile()
  const job: TaskFileExportJob = {
    id,
    status: "queued",
    taskRouteId: input.taskRouteId,
    siteCode: input.siteCode,
    businessTaskId: input.businessTaskId,
    taskNo: input.taskNo,
    capacityBase: input.capacityBase,
    rowsPerFile,
    rowCount: 0,
    partCount: 0,
    artifactKind: null,
    filename: null,
    error: null,
    createdAt: nowIso(),
    updatedAt: nowIso(),
    createdBy: input.createdBy ?? null,
  }
  mkdirSync(resolveExportRoot(), { recursive: true })
  writeJob(job)
  // 创建时顺带清一次过期（轻量；正式定时在 instrumentation）
  setImmediate(() => {
    try {
      cleanupExpiredTaskFileExportJobs()
    } catch {
      // ignore
    }
  })
  // 后台执行，不阻塞请求
  setImmediate(() => {
    void runJob(id)
  })
  return job
}

export function getTaskFileExportJob(jobId: string): TaskFileExportJob | null {
  return readJob(jobId)
}

export function getTaskFileExportArtifact(
  jobId: string,
): { job: TaskFileExportJob; absolutePath: string; contentType: string } | null {
  const job = readJob(jobId)
  if (!job || job.status !== "done") return null
  const path = artifactPath(job)
  if (!path || !existsSync(path) || !job.filename) return null
  const contentType =
    job.artifactKind === "zip" ? "application/zip" : "text/csv; charset=utf-8"
  return { job, absolutePath: path, contentType }
}

/** 删除单个作业目录（运维/清理用） */
export function cleanupTaskFileExportJob(jobId: string): void {
  const dir = jobDir(jobId)
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true })
}

export function listTaskFileExportJobIds(): string[] {
  const root = resolveExportRoot()
  if (!existsSync(root)) return []
  return readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
}

export function getTaskFilesRetainDays(): number {
  try {
    return getAppConfig().export.taskFiles.retainDays
  } catch {
    return 30
  }
}

/**
 * 清理过期导出产物：
 * - 仅删 status=done|failed 且 updatedAt 早于 retainDays 的目录
 * - queued / running 永不删（含内存 running 集合中的）
 */
export function cleanupExpiredTaskFileExportJobs(opts?: {
  retainDays?: number
  now?: Date
}): { scanned: number; deleted: number; skippedActive: number } {
  const retainDays = Math.max(
    1,
    opts?.retainDays ?? getTaskFilesRetainDays(),
  )
  const nowMs = (opts?.now ?? new Date()).getTime()
  const cutoffMs = nowMs - retainDays * 24 * 60 * 60 * 1000

  let scanned = 0
  let deleted = 0
  let skippedActive = 0

  for (const id of listTaskFileExportJobIds()) {
    scanned += 1
    if (running.has(id)) {
      skippedActive += 1
      continue
    }
    const job = readJob(id)
    if (!job) {
      // 无 meta：按目录 mtime 不可靠，保守跳过
      skippedActive += 1
      continue
    }
    if (job.status === "queued" || job.status === "running") {
      skippedActive += 1
      continue
    }
    if (job.status !== "done" && job.status !== "failed") {
      skippedActive += 1
      continue
    }
    const stamp = Date.parse(job.updatedAt || job.createdAt || "")
    if (!Number.isFinite(stamp) || stamp > cutoffMs) {
      continue
    }
    try {
      cleanupTaskFileExportJob(id)
      deleted += 1
    } catch (e) {
      log.error("task_file_export.cleanup_failed", {
        jobId: id,
        error: e instanceof Error ? e.message : String(e),
      })
    }
  }

  if (deleted > 0 || scanned > 0) {
    log.info("task_file_export.cleanup", {
      retainDays,
      scanned,
      deleted,
      skippedActive,
    })
  }
  return { scanned, deleted, skippedActive }
}

let cleanupTimer: ReturnType<typeof setInterval> | null = null

/** 进程内每天清理一次；启动时先跑一轮。可重复调用，只注册一次。 */
export function startTaskFileExportCleanupScheduler(): void {
  if (cleanupTimer) return
  try {
    cleanupExpiredTaskFileExportJobs()
  } catch (e) {
    log.error("task_file_export.cleanup_start_failed", {
      error: e instanceof Error ? e.message : String(e),
    })
  }
  const dayMs = 24 * 60 * 60 * 1000
  cleanupTimer = setInterval(() => {
    try {
      cleanupExpiredTaskFileExportJobs()
    } catch (e) {
      log.error("task_file_export.cleanup_tick_failed", {
        error: e instanceof Error ? e.message : String(e),
      })
    }
  }, dayMs)
  // 不阻止进程退出
  if (typeof cleanupTimer.unref === "function") cleanupTimer.unref()
}
