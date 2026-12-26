"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

const FETCH_INIT: RequestInit = { credentials: "include" }
const PAGE_SIZE = 10

type HistoryKind = "folder" | "file"

type JobSite = {
  id: string
  siteCode: string
  siteName: string | null
  regionCode?: string | null
  regionName?: string | null
  siteHost?: string | null
  sitePort?: number | string | null
  deviceIp: string | null
  devicePort: string | null
  deviceName: string | null
  magazineRfids?: string[] | null
  plannedCount: number
  pushedCount: number
  siteTaskId: string | null
  status: string
  errorMessage: string | null
}

type JobItem = {
  id: string
  batchNo: string
  sourceSiteId: string
  folderPath: string | null
  folderId: number | null
  fileTotal: number
  status: string
  errorMessage: string | null
  createdAt: string
  summary?: {
    magazines?: Array<{ magazineRfid?: string | null }>
  } | null
  sites: JobSite[]
}

type FileItem = {
  id: string
  requestId: string
  siteCode: string
  siteName: string | null
  regionCode?: string | null
  regionName?: string | null
  siteHost?: string | null
  sitePort?: number | string | null
  deviceIp: string | null
  devicePort: string | null
  deviceName: string | null
  magazineRfid?: string | null
  filePath: string
  restoreRootPath?: string | null
  fileTotal: number
  siteTaskId: string | null
  createdAt: string
}

function statusText(status: string): string {
  if (status === "counting") return "统计中"
  if (status === "ready") return "待确认"
  if (status === "pushing") return "推送中"
  if (status === "success") return "推送完成"
  if (status === "failed") return "推送失败"
  return status
}

function siteStatusText(status: string): string {
  if (status === "failed") return "推送失败"
  if (status === "success") return "已收齐清单"
  if (status === "pushing" || status === "creating_task") return "推送中"
  return status
}

function endpointText(host?: string | number | null, port?: string | number | null): string {
  const ip = host == null ? "" : String(host).trim()
  const p = port == null ? "" : String(port).trim()
  if (ip && p) return `${ip}:${p}`
  return ip
}

function namedEndpoint(name: string, endpoint: string): string {
  if (name && endpoint) return `${name}（${endpoint}）`
  return name || endpoint || "—"
}

function deviceText(site: {
  siteName: string | null
  siteCode: string
  siteHost?: string | null
  sitePort?: number | string | null
}): string {
  return namedEndpoint(site.siteName?.trim() || site.siteCode || "", endpointText(site.siteHost, site.sitePort))
}

function mountText(site: {
  deviceName: string | null
  deviceIp: string | null
  devicePort: string | null
}): string {
  return namedEndpoint(site.deviceName?.trim() || "", endpointText(site.deviceIp, site.devicePort))
}

function magazinesText(rfids: Array<string | null | undefined>): string {
  const list = rfids.map((rfid) => rfid?.trim() || "").filter(Boolean)
  return list.length ? list.join(", ") : "—"
}

function folderMagazines(job: JobItem, site?: JobSite): string {
  if (site?.magazineRfids?.length) return magazinesText(site.magazineRfids)
  return magazinesText((job.summary?.magazines ?? []).map((item) => item.magazineRfid))
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 break-all">{value}</span>
    </div>
  )
}

function TaskField({ taskId, suffix }: { taskId: string | null; suffix?: string }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] gap-2">
      <span className="text-muted-foreground">任务号</span>
      <span>
        {taskId ? (
          <Link className="underline" href="/tasks">
            {taskId}
          </Link>
        ) : (
          "—"
        )}
        {suffix ? ` · ${suffix}` : ""}
      </span>
    </div>
  )
}

export function RestoreHistoryDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [kind, setKind] = useState<HistoryKind>("folder")
  const [folderItems, setFolderItems] = useState<JobItem[]>([])
  const [fileItems, setFileItems] = useState<FileItem[]>([])
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const itemsEmpty = kind === "folder" ? folderItems.length === 0 : fileItems.length === 0

  useEffect(() => {
    if (!open) {
      setPage(1)
      setKind("folder")
      return
    }
    let cancelled = false
    ;(async () => {
      setLoading(true)
      setError(null)
      try {
        const endpoint =
          kind === "folder"
            ? `/api/search/restore-folder/jobs?page=${page}&pageSize=${PAGE_SIZE}`
            : `/api/search/restore-file/records?page=${page}&pageSize=${PAGE_SIZE}`
        const res = await fetch(endpoint, FETCH_INIT)
        const body = await res.json().catch(() => ({}))
        if (cancelled) return
        if (!res.ok || body?.code !== 0) {
          setError(typeof body?.message === "string" ? body.message : "无法读取回迁记录")
          setFolderItems([])
          setFileItems([])
          setTotal(0)
          return
        }
        if (kind === "folder") {
          setFolderItems((body?.data?.items ?? []) as JobItem[])
        } else {
          setFileItems((body?.data?.items ?? []) as FileItem[])
        }
        setTotal(Number(body?.data?.total ?? 0) || 0)
      } catch {
        if (!cancelled) {
          setError("无法读取回迁记录")
          setFolderItems([])
          setFileItems([])
          setTotal(0)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open, page, kind])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl" data-testid="search-restore-history-dialog">
        <DialogHeader>
          <DialogTitle>回迁记录</DialogTitle>
          <DialogDescription>
            按文件夹或文件查看回迁记录。未确认发起的文件夹批次不记入。成功只表示站点已收到回迁清单或待回迁记录。
          </DialogDescription>
        </DialogHeader>
        <Tabs
          value={kind}
          onValueChange={(value) => {
            setKind(value === "file" ? "file" : "folder")
            setPage(1)
          }}
        >
          <TabsList>
            <TabsTrigger value="folder" data-testid="search-restore-history-tab-folder">
              文件夹
            </TabsTrigger>
            <TabsTrigger value="file" data-testid="search-restore-history-tab-file">
              文件
            </TabsTrigger>
          </TabsList>
        </Tabs>
        {error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : (
          <ul className="max-h-[60vh] space-y-3 overflow-auto text-sm">
            {kind === "folder"
              ? folderItems.map((job) => {
                  const sites = job.sites ?? []
                  return (
                    <li
                      key={job.id}
                      className="space-y-2 rounded border px-3 py-3"
                      data-testid="search-restore-history-item"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-medium">{job.batchNo}</span>
                        <span className="shrink-0 text-muted-foreground">{statusText(job.status)}</span>
                      </div>
                      <Field
                        label="文件夹"
                        value={job.folderPath || `目录 ${job.folderId ?? "—"}`}
                      />
                      {sites.length === 0 ? (
                        <>
                          <Field label="站点" value="—" />
                          <Field label="设备" value="—" />
                          <Field label="挂载盘" value="—" />
                          <Field label="盘笼" value={folderMagazines(job)} />
                          <Field label="文件数量" value={String(job.fileTotal)} />
                          <Field label="任务号" value="—" />
                        </>
                      ) : (
                        sites.map((site) => (
                          <div key={site.id} className="space-y-1 rounded bg-muted/40 px-2 py-2">
                            <Field
                              label="站点"
                              value={site.regionName || site.regionCode || "—"}
                            />
                            <Field label="设备" value={deviceText(site)} />
                            <Field label="挂载盘" value={mountText(site)} />
                            <Field label="盘笼" value={folderMagazines(job, site)} />
                            <Field
                              label="文件数量"
                              value={`${site.plannedCount || job.fileTotal}`}
                            />
                            <TaskField
                              taskId={site.siteTaskId}
                              suffix={site.status ? siteStatusText(site.status) : undefined}
                            />
                            {site.errorMessage ? (
                              <p className="text-destructive">{site.errorMessage}</p>
                            ) : null}
                          </div>
                        ))
                      )}
                      {job.status === "failed" && job.errorMessage ? (
                        <p className="text-destructive">{job.errorMessage}</p>
                      ) : null}
                    </li>
                  )
                })
              : fileItems.map((item) => (
                  <li
                    key={item.id}
                    className="space-y-2 rounded border px-3 py-3"
                    data-testid="search-restore-history-file-item"
                  >
                    <Field label="文件" value={item.filePath || "—"} />
                    <div className="space-y-1 rounded bg-muted/40 px-2 py-2">
                      <Field
                        label="站点"
                        value={item.regionName || item.regionCode || "—"}
                      />
                      <Field label="设备" value={deviceText(item)} />
                      <Field label="挂载盘" value={mountText(item)} />
                      <Field label="盘笼" value={magazinesText([item.magazineRfid])} />
                      <Field label="文件数量" value="1" />
                      <TaskField taskId={item.siteTaskId} />
                    </div>
                  </li>
                ))}
            {itemsEmpty ? (
              <li className="py-8 text-center text-muted-foreground">
                {loading ? "正在读取回迁记录" : "暂无回迁记录"}
              </li>
            ) : null}
          </ul>
        )}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loading || page <= 1}
              data-testid="search-restore-history-prev"
              onClick={() => setPage((cur) => Math.max(1, cur - 1))}
            >
              上一页
            </Button>
            <span className="text-sm text-muted-foreground" data-testid="search-restore-history-page">
              第 {page} / {totalPages} 页 · 共 {total} 条
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loading || page >= totalPages}
              data-testid="search-restore-history-next"
              onClick={() => setPage((cur) => cur + 1)}
            >
              下一页
            </Button>
          </div>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            关闭
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
