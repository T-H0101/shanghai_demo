/**
 * TaskFileIndexPanel — 任务文件列表入口 + 弹窗
 *
 * - ES 是否接入：页面级只探测一次（刷新页面才重新获取）
 * - 查询：站点 + 业务库 task id（非总控 UUID）
 */

"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Download, FileText, Loader2 } from "lucide-react"
import { useCapacityUnit } from "@/components/preferences/capacity-unit-provider"
import { AppTooltip } from "@/components/shared/tooltip"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { toast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import type { TaskItem } from "@/lib/types/task"
import { TASK_PHASE_LABELS } from "@/lib/types/task"

interface TaskFileItem {
  id: string
  sourceSiteId: string
  fileName: string
  filePath: string | null
  sizeBytes: number | null
  taskId: string | null
}

interface FileListResponse {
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
    taskSourceId: string | null
  }
}

export type TaskFileListTarget = {
  /** 业务 tbl_task.id（非中心 UUID） */
  taskId: string
  taskSiteCode: string
  /** 站点业务库 tbl_task.id（与 taskId 同值，显式传给 API） */
  sourceTaskId?: string | null
  expectedFileCount?: number | null
  taskNo?: string | null
}

interface TaskFileIndexPanelProps {
  taskId: string
  taskSiteCode: string
  sourceTaskId?: string | null
  expectedFileCount?: number | null
  taskNo?: string | null
  /** 页面级探测结果（必传，避免行内重复请求） */
  esConfigured: boolean | null
  trigger?: "button" | "icon"
  className?: string
  onOpen?: (target: TaskFileListTarget) => void
}

interface TaskFileListDialogProps {
  target: TaskFileListTarget | null
  open: boolean
  onOpenChange: (open: boolean) => void
  esConfigured?: boolean | null
}

const FETCH_INIT: RequestInit = { cache: "no-store" }

/** 页面生命周期内只请求一次 es-status */
let esStatusCache: boolean | null = null
let esStatusInflight: Promise<boolean> | null = null

async function fetchEsConfiguredOnce(): Promise<boolean> {
  if (esStatusCache != null) return esStatusCache
  if (!esStatusInflight) {
    esStatusInflight = fetch("/api/tasks/es-status", FETCH_INIT)
      .then(async (res) => {
        const data = (await res.json()) as { esConfigured?: boolean }
        esStatusCache = Boolean(data.esConfigured)
        return esStatusCache
      })
      .catch(() => {
        esStatusCache = false
        return false
      })
      .finally(() => {
        esStatusInflight = null
      })
  }
  return esStatusInflight
}

/** 仅「成功」的备份任务展示文件列表入口（不含硬盘克隆/离线接收等 type=0 变体） */
export function isTaskSuccessForFileList(
  task: Pick<TaskItem, "statusLabel" | "phase" | "type" | "typeLabel">,
): boolean {
  const typeLabel = task.typeLabel?.trim()
  const isBackup =
    typeLabel === "备份任务" ||
    typeLabel === "数据备份" ||
    (task.type === "backup" && (!typeLabel || typeLabel === "备份"))
  if (!isBackup) return false
  const label = task.statusLabel ?? TASK_PHASE_LABELS[task.phase]
  return label === "成功"
}

/** 任务页调用一次即可；刷新页面会重新探测 */
export function useTaskEsConfigured(): boolean | null {
  const [esConfigured, setEsConfigured] = useState<boolean | null>(esStatusCache)

  useEffect(() => {
    let cancelled = false
    void fetchEsConfiguredOnce().then((v) => {
      if (!cancelled) setEsConfigured(v)
    })
    return () => {
      cancelled = true
    }
  }, [])

  return esConfigured
}

function buildFilesQuery(opts: {
  page: number
  pageSize: number
  siteCode: string
  sourceTaskId?: string | null
}): string {
  const qs = new URLSearchParams()
  qs.set("page", String(opts.page))
  qs.set("pageSize", String(opts.pageSize))
  qs.set("siteCode", opts.siteCode)
  if (opts.sourceTaskId?.trim()) qs.set("sourceTaskId", opts.sourceTaskId.trim())
  return qs.toString()
}

export function TaskFileListDialog({
  target,
  open,
  onOpenChange,
  esConfigured: esConfiguredProp,
}: TaskFileListDialogProps) {
  const { formatBytes } = useCapacityUnit()
  const [files, setFiles] = useState<TaskFileItem[]>([])
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize] = useState(50)
  const [error, setError] = useState<string | null>(null)
  const loadSeq = useRef(0)

  const lockedTaskId = target?.taskId ?? null
  const lockedSiteCode = target?.taskSiteCode?.trim() || ""
  const lockedSourceTaskId = target?.sourceTaskId?.trim() || null
  const lockedExpectedCount =
    typeof target?.expectedFileCount === "number" && Number.isFinite(target.expectedFileCount)
      ? target.expectedFileCount
      : null

  const loadPage = useCallback(
    async (
      nextPage: number,
      queryTaskId: string,
      querySiteCode: string,
      querySourceTaskId: string | null,
    ) => {
      if (!queryTaskId || !querySiteCode) return
      const seq = ++loadSeq.current
      setLoading(true)
      setError(null)
      try {
        const qs = buildFilesQuery({
          page: nextPage,
          pageSize,
          siteCode: querySiteCode,
          sourceTaskId: querySourceTaskId,
        })
        const res = await fetch(
          `/api/tasks/${encodeURIComponent(queryTaskId)}/files?${qs}`,
          FETCH_INIT,
        )
        const data = (await res.json()) as FileListResponse
        if (seq !== loadSeq.current) return

        if (!data.esConfigured || data.blocker === "es_not_configured") {
          setError("检索服务未接入")
          setFiles([])
          setTotal(0)
          return
        }
        if (!res.ok || data.code !== 0) {
          setError(data.message || "加载失败")
          setFiles([])
          setTotal(0)
          return
        }
        if (data.message === "task_not_found") {
          setError("未找到任务")
          setFiles([])
          setTotal(0)
          return
        }
        setFiles(data.data.items)
        setTotal(data.data.total)
        setPage(data.data.page)
      } catch {
        if (seq !== loadSeq.current) return
        setError("加载失败")
        setFiles([])
        setTotal(0)
      } finally {
        if (seq === loadSeq.current) setLoading(false)
      }
    },
    [pageSize],
  )

  useEffect(() => {
    if (!open || !lockedTaskId || !lockedSiteCode) return
    setFiles([])
    setTotal(0)
    setPage(1)
    setError(null)
    void loadPage(1, lockedTaskId, lockedSiteCode, lockedSourceTaskId)
  }, [open, lockedTaskId, lockedSiteCode, lockedSourceTaskId, loadPage])

  const syncingHint =
    typeof lockedExpectedCount === "number" &&
    lockedExpectedCount > total &&
    !loading &&
    !error

  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const canUseEs = esConfiguredProp !== false

  async function handleExport() {
    if (!lockedTaskId || !lockedSiteCode || !canUseEs) return
    setExporting(true)
    try {
      const res = await fetch(
        `/api/tasks/${encodeURIComponent(lockedTaskId)}/files/export`,
        {
          ...FETCH_INIT,
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            siteCode: lockedSiteCode,
            sourceTaskId: lockedSourceTaskId,
          }),
        },
      )
      const body = await res.json().catch(() => ({}))
      if (res.status === 501) {
        toast({
          title: "无法导出",
          description: "检索服务未接入",
          variant: "destructive",
        })
        return
      }
      if (!res.ok || body?.code !== 0 || !body?.data?.jobId) {
        toast({
          title: "导出失败",
          description:
            typeof body?.message === "string" ? body.message : "请稍后重试",
          variant: "destructive",
        })
        return
      }

      const jobId = String(body.data.jobId)
      const rowsPerFile =
        typeof body.data.rowsPerFile === "number" ? body.data.rowsPerFile : 100_000
      toast({
        title: "导出任务已提交",
        description: `后台生成中（每文件最多 ${rowsPerFile.toLocaleString()} 条；超出将打包 ZIP）`,
      })

      const statusUrl = `/api/tasks/${encodeURIComponent(lockedTaskId)}/files/export/jobs/${encodeURIComponent(jobId)}`
      const deadline = Date.now() + 30 * 60 * 1000
      let downloadPath: string | null = null
      let filenameHint: string | null = null

      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 1500))
        const st = await fetch(statusUrl, FETCH_INIT)
        const stBody = await st.json().catch(() => ({}))
        if (!st.ok || stBody?.code !== 0) {
          throw new Error(
            typeof stBody?.message === "string" ? stBody.message : "查询导出状态失败",
          )
        }
        const status = stBody?.data?.status
        if (status === "failed") {
          throw new Error(
            typeof stBody?.data?.error === "string"
              ? stBody.data.error
              : "导出失败",
          )
        }
        if (status === "done") {
          downloadPath =
            typeof stBody?.data?.downloadPath === "string"
              ? stBody.data.downloadPath
              : null
          filenameHint =
            typeof stBody?.data?.filename === "string"
              ? stBody.data.filename
              : null
          break
        }
      }

      if (!downloadPath) {
        toast({
          title: "导出仍在进行",
          description: "后台耗时较长，请稍后在同一任务再次导出或联系运维查看产物目录",
          variant: "destructive",
        })
        return
      }

      const fileRes = await fetch(downloadPath, FETCH_INIT)
      if (!fileRes.ok) {
        toast({
          title: "下载失败",
          description: "导出已完成但下载失败，请稍后重试",
          variant: "destructive",
        })
        return
      }
      const blob = await fileRes.blob()
      const disposition = fileRes.headers.get("content-disposition") || ""
      const matched = /filename\*=UTF-8''([^;]+)|filename="?([^\";]+)"?/i.exec(
        disposition,
      )
      const filename = matched
        ? decodeURIComponent((matched[1] || matched[2] || "").replace(/"/g, ""))
        : filenameHint || `task-files-${lockedTaskId}.csv`
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = filename
      a.click()
      URL.revokeObjectURL(url)
      toast({
        title: "导出完成",
        description: `已开始下载 ${filename}`,
      })
    } catch (e) {
      toast({
        title: "导出失败",
        description: e instanceof Error ? e.message : "网络异常",
        variant: "destructive",
      })
    } finally {
      setExporting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) {
          setFiles([])
          setTotal(0)
          setError(null)
        }
      }}
    >
      <DialogContent className="flex max-h-[78vh] w-[min(92vw,1200px)] max-w-[1200px] flex-col gap-3 sm:max-w-[1200px]">
        <DialogHeader>
          <DialogTitle>任务文件列表</DialogTitle>
        </DialogHeader>

        {syncingHint ? (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
            任务统计文件数（{lockedExpectedCount!.toLocaleString()}）大于当前列表数量（
            {total.toLocaleString()}），可能仍在同步中。
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2 text-sm text-slate-600">
          <span>
            共 {total.toLocaleString()} 个文件 · 每页 {pageSize} 条
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={exporting || loading || !canUseEs || !lockedTaskId}
            onClick={() => void handleExport()}
            data-testid="task-file-list-export"
          >
            {exporting ? (
              <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5 mr-1" />
            )}
            导出报表
          </Button>
        </div>

        <div className="min-h-[220px] max-h-[48vh] flex-1 overflow-auto rounded-md border">
          {loading && files.length === 0 ? (
            <div className="flex min-h-[220px] items-center justify-center p-8 text-center text-sm text-slate-500">
              <div>
                <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
                加载文件列表…
              </div>
            </div>
          ) : error ? (
            <div className="flex min-h-[220px] items-center justify-center p-8 text-center text-sm text-slate-500">
              {error}
            </div>
          ) : files.length === 0 ? (
            <div className="flex min-h-[220px] items-center justify-center p-8 text-center text-sm text-slate-500">
              暂无文件
            </div>
          ) : (
            <Table className="table-fixed w-full" containerClassName="overflow-visible">
              <TableHeader className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_rgba(0,0,0,0.06)] dark:bg-slate-900 dark:shadow-[0_1px_0_0_rgba(255,255,255,0.08)]">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-14 bg-white dark:bg-slate-900">序号</TableHead>
                  <TableHead className="w-[26%] bg-white dark:bg-slate-900">文件名</TableHead>
                  <TableHead className="w-[48%] bg-white dark:bg-slate-900">文件路径</TableHead>
                  <TableHead className="w-[18%] bg-white text-right dark:bg-slate-900">
                    文件大小
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {files.map((file, index) => (
                  <TableRow key={file.id}>
                    <TableCell className="align-top tabular-nums text-sm text-slate-500">
                      {index + 1}
                    </TableCell>
                    <TableCell className="align-top whitespace-normal break-all text-sm">
                      {file.fileName}
                    </TableCell>
                    <TableCell className="align-top whitespace-normal break-all font-mono text-xs">
                      {file.filePath || "—"}
                    </TableCell>
                    <TableCell className="align-top whitespace-nowrap text-right tabular-nums text-sm">
                      {file.sizeBytes != null
                        ? formatBytes(file.sizeBytes, { digits: 1 })
                        : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>

        <div className="flex items-center justify-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={loading || page <= 1 || !lockedTaskId || !lockedSiteCode}
            onClick={() =>
              lockedTaskId &&
              lockedSiteCode &&
              void loadPage(page - 1, lockedTaskId, lockedSiteCode, lockedSourceTaskId)
            }
          >
            上一页
          </Button>
          <span className="text-sm text-slate-500">
            第 {page} / {totalPages} 页 · 每页 {pageSize} 条
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={loading || page >= totalPages || !lockedTaskId || !lockedSiteCode}
            onClick={() =>
              lockedTaskId &&
              lockedSiteCode &&
              void loadPage(page + 1, lockedTaskId, lockedSiteCode, lockedSourceTaskId)
            }
          >
            下一页
          </Button>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            关闭
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** 列表/详情入口；不自行探测 ES，只用页面传入的 esConfigured */
export function TaskFileIndexPanel({
  taskId,
  taskSiteCode,
  sourceTaskId,
  expectedFileCount,
  taskNo,
  esConfigured,
  trigger = "button",
  className,
  onOpen,
}: TaskFileIndexPanelProps) {
  const canOpen = esConfigured === true

  function handleOpen() {
    if (!canOpen || !taskId || !taskSiteCode?.trim()) return
    onOpen?.({
      taskId,
      taskSiteCode: taskSiteCode.trim(),
      sourceTaskId: sourceTaskId ?? null,
      expectedFileCount,
      taskNo: taskNo ?? null,
    })
  }

  if (esConfigured === null) {
    return trigger === "icon" ? (
      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled>
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      </Button>
    ) : (
      <Button type="button" size="sm" variant="outline" disabled className={className}>
        <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
        检查中…
      </Button>
    )
  }

  const triggerButton =
    trigger === "icon" ? (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={cn("h-8 w-8", !canOpen && "pointer-events-none opacity-50", className)}
        aria-disabled={!canOpen}
        aria-label="查看文件列表"
        title="查看文件列表"
        onClick={handleOpen}
        data-testid="task-file-list-open"
      >
        <FileText className="h-3.5 w-3.5" />
      </Button>
    ) : (
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-disabled={!canOpen}
        className={cn(!canOpen && "pointer-events-none opacity-50", className)}
        onClick={handleOpen}
        data-testid="task-file-list-open"
      >
        <FileText className="h-3.5 w-3.5 mr-1" />
        查看文件列表
      </Button>
    )

  if (canOpen) return <div className="inline-flex">{triggerButton}</div>

  return (
    <AppTooltip content="检索服务未接入">
      <span className="inline-flex cursor-not-allowed">{triggerButton}</span>
    </AppTooltip>
  )
}
