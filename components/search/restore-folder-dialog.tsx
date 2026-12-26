"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { CheckCircle2, File, Folder, Loader2 } from "lucide-react"
import type { SearchFile } from "@/lib/types/search"
import { RestoreNasTreeDialog } from "@/components/search/restore-nas-tree-dialog"
import { toast } from "@/hooks/use-toast"
import { formatApiErrorMessage } from "@/lib/api/http-error"
import { openSiteSsoJump } from "@/lib/site/open-site-sso"
import {
  FOLDER_RESTORE_DEMO_QUERY_MS,
  FOLDER_RESTORE_DEMO_SEND_MS,
  folderRestoreDemoDirectory,
  folderRestoreDemoFileTotal,
  folderRestoreDemoDiscTypeOptions,
  folderRestoreDemoMagazines,
  folderRestoreDemoRootFolderId,
  folderRestoreDemoSitePaths,
  folderRestoreDemoTargetSites,
  type FolderRestoreDemoEntry,
} from "@/lib/search/folder-restore-demo"

const PAGE_SIZE = 50
const DEMO_PAGE_SIZE = 5
const FETCH_INIT: RequestInit = { credentials: "include" }
const SITE_TASK_LIST_PATH = "/task-list"

type MagazineRow = {
  magazineRfid: string
  count: number
  discType?: number | null
  discTypeName?: string | null
  discSide?: number | null
  discTypeResolved?: boolean
  discTypeConflict?: boolean
}

type DiscTypeOption = {
  discType: number
  name: string
  discSide?: number | null
  discCap?: number | null
}

type TargetMount = {
  libId: number
  deviceName: string
  deviceIp?: string | null
  devicePort?: string | null
  deviceType?: string | null
}

type TargetSite = {
  siteCode: string
  siteName: string
  siteHost?: string | null
  sitePort?: number | null
  mounts?: TargetMount[]
}

type FileRow = {
  docType?: "file" | "folder" | string
  folderId?: number | null
  fileName?: string
  displayName?: string
  folderPath?: string | null
  filePath?: string | null
}

type JobSite = {
  id: string
  siteCode: string
  siteName: string | null
  deviceIp: string | null
  devicePort: string | null
  deviceName: string | null
  libId?: number | null
  plannedCount: number
  pushedCount: number
  siteTaskId: string | null
  status: string
  errorMessage: string | null
}

type JobData = {
  id: string
  batchNo: string
  folderPath?: string | null
  fileTotal: number
  restorableTotal: number
  unrestorableTotal: number
  scannedCount: number
  status: string
  precheckPassed: boolean
  errorMessage: string | null
  summary?: {
    magazines?: MagazineRow[]
    allPassed?: boolean
  } | null
  discTypeOptions?: DiscTypeOption[]
  targetSites?: TargetSite[]
  sites?: JobSite[]
}

type SitePathState = {
  mode: "default" | "nas"
  defaultPath: string
  nasPath: string | null
  nasSupported: boolean
  mounts: Array<{ id: string; name: string; path: string }>
  loading: boolean
}

export type RestoreFolderDialogProps = {
  open: boolean
  folder: SearchFile | null
  demo?: boolean
  onOpenChange: (open: boolean) => void
  onSubmitted?: (message: string) => void
}

function folderBody(folder: SearchFile): Record<string, string | number> | null {
  const sourceSiteId = (folder.sourceSiteId || folder.siteCode || "").trim()
  const volumeId = folder.volumeId
  const folderId =
    folder.folderId ??
    (folder.sourceRecordId && Number.isFinite(Number(folder.sourceRecordId))
      ? Number(folder.sourceRecordId)
      : null)
  if (!sourceSiteId || sourceSiteId === "—" || volumeId == null || folderId == null) {
    return null
  }
  return { sourceSiteId, volumeId, folderId }
}

function folderQuery(folder: SearchFile): string | null {
  const body = folderBody(folder)
  if (!body) return null
  return new URLSearchParams({
    sourceSiteId: String(body.sourceSiteId),
    volumeId: String(body.volumeId),
    folderId: String(body.folderId),
  }).toString()
}

function jobStatusText(status: string, hasSiteRows: boolean): string {
  if (status === "counting") return "正在查询"
  if (status === "ready") return "待确认"
  if (status === "pushing") return "发送中"
  if (status === "success") return "清单已发送"
  if (status === "failed") return hasSiteRows ? "发送失败" : "查询失败"
  return status
}

function deviceEndpoint(host?: string | null, port?: number | string | null): string {
  const ip = host?.trim() || ""
  const p = port == null ? "" : String(port).trim()
  if (ip && p) return `${ip}:${p}`
  return ip
}

function demoReadyJob(): JobData {
  const magazines = folderRestoreDemoMagazines()
  const total = folderRestoreDemoFileTotal()
  return {
    id: "demo-folder-restore",
    batchNo: "DEMO-FOLDER-RESTORE",
    folderPath: "/模拟目录",
    fileTotal: total,
    restorableTotal: total,
    unrestorableTotal: 0,
    scannedCount: total,
    status: "ready",
    precheckPassed: true,
    errorMessage: null,
    summary: { magazines, allPassed: true },
    discTypeOptions: folderRestoreDemoDiscTypeOptions(),
    targetSites: folderRestoreDemoTargetSites(),
    sites: [],
  }
}

export function RestoreFolderDialog({
  open,
  folder,
  demo = false,
  onOpenChange,
  onSubmitted,
}: RestoreFolderDialogProps) {
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [job, setJob] = useState<JobData | null>(null)
  const [queryPercent, setQueryPercent] = useState(0)
  const [sendPercent, setSendPercent] = useState(0)
  const [filesOpen, setFilesOpen] = useState(false)
  const [files, setFiles] = useState<FileRow[]>([])
  const [filesLoading, setFilesLoading] = useState(false)
  const [filesError, setFilesError] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [searchAfter, setSearchAfter] = useState<string | null>(null)
  const [cursorStack, setCursorStack] = useState<string[]>([])
  const [page, setPage] = useState(1)
  const [browseFolderId, setBrowseFolderId] = useState<number | null>(null)
  const [browseFolderPath, setBrowseFolderPath] = useState("")
  const [parentFolderId, setParentFolderId] = useState<number | null>(null)
  const [selectedSiteCode, setSelectedSiteCode] = useState("")
  const [selectedLibId, setSelectedLibId] = useState("")
  const [magazineDiscTypes, setMagazineDiscTypes] = useState<Record<string, string>>({})
  const [sitePaths, setSitePaths] = useState<Record<string, SitePathState>>({})
  const [treeSite, setTreeSite] = useState<string | null>(null)
  const [treeMount, setTreeMount] = useState<{ path: string; name: string } | null>(null)
  const [pathPickerOpen, setPathPickerOpen] = useState(false)
  const [jumpingSite, setJumpingSite] = useState<string | null>(null)

  const qs = folder ? folderQuery(folder) : null
  const summary = job?.summary ?? null
  const magazines = summary?.magazines ?? []
  const discTypeOptions = job?.discTypeOptions ?? []
  const targetSites = job?.targetSites ?? []
  const chosenSite =
    targetSites.find((s) => s.siteCode === selectedSiteCode) ??
    (job?.sites ?? [])
      .filter((s) => s.siteCode)
      .map((s) => ({
        siteCode: s.siteCode,
        siteName: s.siteName || s.siteCode,
        siteHost: null,
        sitePort: null,
        mounts: [],
      }))[0] ??
    null
  const selectedMounts = chosenSite?.mounts ?? []
  const chosenMount =
    selectedMounts.find((m) => String(m.libId) === selectedLibId) ??
    (job?.sites ?? [])
      .filter((s) => s.libId != null && String(s.libId) === selectedLibId)
      .map((s) => ({
        libId: Number(s.libId),
        deviceName: s.deviceName || `挂载盘 ${s.libId}`,
        deviceIp: s.deviceIp,
        devicePort: s.devicePort,
      }))[0] ??
    null
  const querying = job?.status === "counting" || (demo && loading)
  const pushing = job?.status === "pushing" || job?.status === "success"
  const confirmed =
    pushing || (job?.status === "failed" && (job.sites?.length ?? 0) > 0)
  const queryWritten = job?.scannedCount ?? 0
  const queryTotal = job?.fileTotal ?? 0
  const liveQueryPercent =
    demo || queryTotal <= 0 || queryWritten <= 0
      ? queryPercent
      : Math.min(99, Math.round((queryWritten / queryTotal) * 100))

  const rootFolderId = folder ? folderBody(folder)?.folderId : null

  const loadDirectory = useCallback(
    async (nextFolderId: number, after: string | null, nextPage: number) => {
      setFilesLoading(true)
      setFilesError(null)
      try {
        if (demo) {
          const listed = folderRestoreDemoDirectory(nextFolderId, nextPage)
          setFiles(listed.items as FolderRestoreDemoEntry[])
          setHasMore(listed.hasMore)
          setSearchAfter(null)
          setBrowseFolderId(listed.currentFolderId)
          setBrowseFolderPath(listed.currentFolderPath)
          setParentFolderId(listed.parentFolderId)
          setPage(listed.page)
          return
        }
        if (!qs) return
        const sp = new URLSearchParams(qs)
        sp.set("browseFolderId", String(nextFolderId))
        sp.set("pageSize", String(PAGE_SIZE))
        if (after) sp.set("searchAfter", after)
        const res = await fetch(`/api/search/folder-files?${sp.toString()}`, FETCH_INIT)
        const body = await res.json().catch(() => ({}))
        if (!res.ok || body?.code !== 0) {
          setFiles([])
          setHasMore(false)
          setSearchAfter(null)
          setFilesError(typeof body?.message === "string" ? body.message : "无法读取当前目录")
          return
        }
        const items = (body?.data?.items ?? []) as FileRow[]
        setFiles(items)
        setHasMore(Boolean(body?.data?.hasMore))
        setSearchAfter(
          typeof body?.data?.nextSearchAfter === "string" ? body.data.nextSearchAfter : null,
        )
        setBrowseFolderId(
          typeof body?.data?.currentFolderId === "number" ? body.data.currentFolderId : nextFolderId,
        )
        setBrowseFolderPath(
          typeof body?.data?.currentFolderPath === "string" ? body.data.currentFolderPath : "",
        )
        setParentFolderId(
          typeof body?.data?.parentFolderId === "number" ? body.data.parentFolderId : null,
        )
        setPage(nextPage)
      } catch {
        setFiles([])
        setHasMore(false)
        setSearchAfter(null)
        setFilesError("无法读取当前目录")
      } finally {
        setFilesLoading(false)
      }
    },
    [demo, qs],
  )

  const openDirectory = useCallback(
    (nextFolderId: number) => {
      setCursorStack([])
      setPage(1)
      setSearchAfter(null)
      void loadDirectory(nextFolderId, null, 1)
    },
    [loadDirectory],
  )

  const loadSitePath = useCallback(
    async (siteCode: string) => {
      if (demo) {
        const demoPath = folderRestoreDemoSitePaths()[siteCode]
        setSitePaths((prev) => ({
          ...prev,
          [siteCode]: {
            mode: "default",
            defaultPath: demoPath?.defaultPath ?? "/data",
            nasPath: null,
            nasSupported: true,
            mounts: demoPath?.mounts ?? [],
            loading: false,
          },
        }))
        return
      }
      setSitePaths((prev) => ({
        ...prev,
        [siteCode]: {
          mode: "default",
          defaultPath: prev[siteCode]?.defaultPath ?? "",
          nasPath: prev[siteCode]?.nasPath ?? null,
          nasSupported: prev[siteCode]?.nasSupported ?? true,
          mounts: prev[siteCode]?.mounts ?? [],
          loading: true,
        },
      }))
      try {
        const res = await fetch(
          `/api/sites/${encodeURIComponent(siteCode)}/restore-target`,
          FETCH_INIT,
        )
        const body = await res.json().catch(() => ({}))
        const data = body?.data ?? {}
        const mounts = Array.isArray(data.mounts) ? data.mounts : []
        setSitePaths((prev) => ({
          ...prev,
          [siteCode]: {
            mode: "default",
            defaultPath: typeof data.defaultPath === "string" ? data.defaultPath.trim() : "",
            nasPath: null,
            nasSupported: data.nasSupported !== false && !data.mountsUnsupported,
            mounts: mounts.map((m: { id?: string; name?: string; path?: string }) => ({
              id: String(m.id ?? m.path ?? ""),
              name: String(m.name ?? m.path ?? ""),
              path: String(m.path ?? ""),
            })),
            loading: false,
          },
        }))
      } catch {
        setSitePaths((prev) => ({
          ...prev,
          [siteCode]: {
            mode: "default",
            defaultPath: "",
            nasPath: null,
            nasSupported: false,
            mounts: [],
            loading: false,
          },
        }))
      }
    },
    [demo],
  )

  const cancelUnconfirmed = useCallback(async () => {
    if (
      demo ||
      !job ||
      job.status === "pushing" ||
      job.status === "success" ||
      (job.status === "failed" && (job.sites?.length ?? 0) > 0)
    ) {
      onOpenChange(false)
      return
    }
    try {
      const res = await fetch("/api/search/folder-restore/cancel", {
        ...FETCH_INIT,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: job.id }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok || body?.code !== 0) {
        setError(typeof body?.message === "string" ? body.message : "取消回迁失败")
        return
      }
      onOpenChange(false)
    } catch {
      setError("取消回迁失败")
    }
  }, [demo, job, onOpenChange])

  const refreshJob = useCallback(async (jobId: string) => {
    const res = await fetch(`/api/search/folder-restore/jobs/${encodeURIComponent(jobId)}`, FETCH_INIT)
    const body = await res.json().catch(() => ({}))
    if (!res.ok || body?.code !== 0) {
      throw new Error(typeof body?.message === "string" ? body.message : "无法读取回迁进度")
    }
    const data = body.data as JobData
    setJob(data)
    return data
  }, [])

  useEffect(() => {
    if (!open || !folder) {
      setJob(null)
      setFiles([])
      setError(null)
      setFilesOpen(false)
      setFilesLoading(false)
      setFilesError(null)
      setCursorStack([])
      setPage(1)
      setSearchAfter(null)
      setBrowseFolderId(null)
      setBrowseFolderPath("")
      setParentFolderId(null)
      setSelectedSiteCode("")
      setSelectedLibId("")
      setMagazineDiscTypes({})
      setSitePaths({})
      setPathPickerOpen(false)
      setJumpingSite(null)
      setQueryPercent(0)
      setSendPercent(0)
      setLoading(false)
      return
    }

    if (demo) {
      let cancelled = false
      setLoading(true)
      setError(null)
      setSelectedSiteCode("")
      setSelectedLibId("")
      setMagazineDiscTypes({})
      setJob({
        ...demoReadyJob(),
        status: "counting",
        precheckPassed: false,
        summary: null,
        scannedCount: 0,
      })
      setQueryPercent(0)
      const started = Date.now()
      const timer = setInterval(() => {
        if (cancelled) return
        const pct = Math.min(100, Math.round(((Date.now() - started) / FOLDER_RESTORE_DEMO_QUERY_MS) * 100))
        setQueryPercent(pct)
        if (pct >= 100) {
          clearInterval(timer)
          setJob(demoReadyJob())
          setLoading(false)
        }
      }, 200)
      return () => {
        cancelled = true
        clearInterval(timer)
      }
    }

    const body = folderBody(folder)
    if (!body) {
      setError("文件夹缺少设备、卷或目录编号")
      return
    }
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null
    ;(async () => {
      setLoading(true)
      setError(null)
      setSelectedSiteCode("")
      setSelectedLibId("")
      setMagazineDiscTypes({})
      setQueryPercent(8)
      try {
        const res = await fetch("/api/search/folder-restore/prepare", {
          ...FETCH_INIT,
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        })
        const json = await res.json().catch(() => ({}))
        if (!res.ok || json?.code !== 0 || !json?.data?.id) {
          if (cancelled) return
          setError(typeof json?.message === "string" ? json.message : "无法开始统计")
          return
        }
        if (cancelled) {
          await fetch("/api/search/folder-restore/cancel", {
            ...FETCH_INIT,
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ jobId: json.data.id }),
          }).catch(() => null)
          return
        }
        let current = json.data as JobData
        setJob(current)
        const poll = async () => {
          if (cancelled) return
          try {
            current = await refreshJob(String(current.id))
            if (cancelled) return
            if (current.status === "counting" || current.status === "pushing") {
              setQueryPercent((p) => Math.min(90, p + 8))
              timer = setTimeout(() => {
                void poll()
              }, 1000)
            } else if (current.status === "ready") {
              setQueryPercent(100)
            }
          } catch (e) {
            if (!cancelled) {
              setError(e instanceof Error ? e.message : "无法读取回迁进度")
            }
          }
        }
        if (current.status === "counting" || current.status === "pushing") {
          if (current.sites?.[0]?.siteCode) setSelectedSiteCode(current.sites[0].siteCode)
          if (current.sites?.[0]?.libId != null) setSelectedLibId(String(current.sites[0].libId))
          timer = setTimeout(() => {
            void poll()
          }, 800)
        } else if (current.status === "ready") {
          setQueryPercent(100)
        } else if (current.sites?.[0]?.siteCode) {
          setSelectedSiteCode(current.sites[0].siteCode)
          if (current.sites[0].libId != null) setSelectedLibId(String(current.sites[0].libId))
        }
      } catch {
        if (!cancelled) setError("无法开始统计")
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [open, folder, demo, refreshJob])

  useEffect(() => {
    if (!selectedSiteCode || pushing) return
    if (job?.status !== "ready") return
    void loadSitePath(selectedSiteCode)
  }, [job?.status, loadSitePath, pushing, selectedSiteCode])

  const selectedFolderPath =
    job?.folderPath?.trim() || folder?.path?.trim() || ""
  const pathTail = selectedFolderPath.replace(/\/+$/, "").split("/").filter(Boolean).pop() || ""
  const selectedFolderName = folder?.fileName?.trim() || pathTail || selectedFolderPath || "—"

  const selectedPathState = selectedSiteCode ? sitePaths[selectedSiteCode] : undefined
  const canConfirm =
    !submitting &&
    !loading &&
    job?.status === "ready" &&
    Boolean(job.precheckPassed) &&
    (job.restorableTotal ?? 0) > 0 &&
    magazines.length > 0 &&
    Boolean(selectedSiteCode) &&
    Boolean(selectedLibId) &&
    Boolean(selectedPathState) &&
    !selectedPathState?.loading &&
    (selectedPathState?.mode !== "nas" || Boolean(selectedPathState.nasPath?.trim())) &&
    magazines.every((magazine) => {
      if (magazine.discTypeResolved && magazine.discType != null) return true
      return Boolean(magazineDiscTypes[magazine.magazineRfid])
    })

  const selectedPathText = (siteCode: string): string => {
    const st = sitePaths[siteCode]
    if (!st || st.loading) return ""
    if (st.mode === "nas") return st.nasPath?.trim() || ""
    return st.defaultPath?.trim() || "设备本地配置"
  }

  const sendTotals = (job?.sites ?? []).reduce(
    (acc, s) => {
      acc.planned += s.plannedCount
      acc.pushed += Math.min(s.pushedCount, s.plannedCount)
      return acc
    },
    { planned: 0, pushed: 0 },
  )
  const overallSendPercent = demo
    ? sendPercent
    : sendTotals.planned > 0
      ? Math.min(100, Math.round((sendTotals.pushed / sendTotals.planned) * 100))
      : 0
  const sendComplete = job?.status === "success" && overallSendPercent >= 100
  const completedJumpSites = useMemo(() => {
    if (!sendComplete) return []
    const seen = new Set<string>()
    const sites: Array<{ siteCode: string; siteName: string }> = []
    for (const site of job?.sites ?? []) {
      const siteCode = (site.siteCode || "").trim()
      if (!siteCode || siteCode === "_unknown" || seen.has(siteCode)) continue
      if (site.status !== "success") continue
      seen.add(siteCode)
      sites.push({
        siteCode,
        siteName: (site.siteName || siteCode).trim() || siteCode,
      })
    }
    return sites
  }, [sendComplete, job?.sites])

  const jumpToSiteTaskList = async (site: { siteCode: string; siteName: string }) => {
    if (demo) {
      toast({
        title: "模拟发送完成",
        description: "模拟模式未向设备提交真实回迁，不能跳转站点设备",
      })
      return
    }
    setJumpingSite(site.siteCode)
    try {
      await openSiteSsoJump(site.siteCode, { redirect: SITE_TASK_LIST_PATH })
      toast({
        title: "正在打开站点设备",
        description: `已签发跳转票据 → ${site.siteName}（${site.siteCode}） 任务列表`,
      })
    } catch (e) {
      toast({
        title: "无法跳转站点设备",
        description: formatApiErrorMessage(e),
        variant: "destructive",
      })
    } finally {
      setJumpingSite(null)
    }
  }

  const startDemoSend = () => {
    if (!chosenSite) return
    const ready = job ?? demoReadyJob()
    setJob({
      ...ready,
      status: "pushing",
      sites: [
        {
          id: chosenSite.siteCode,
          siteCode: chosenSite.siteCode,
          siteName: chosenSite.siteName,
          deviceIp: null,
          devicePort: null,
          deviceName: null,
          plannedCount: ready.restorableTotal,
          pushedCount: 0,
          siteTaskId: null,
          status: "pushing",
          errorMessage: null,
        },
      ],
    })
    setSendPercent(0)
    const started = Date.now()
    const timer = setInterval(() => {
      const ratio = Math.min(1, (Date.now() - started) / FOLDER_RESTORE_DEMO_SEND_MS)
      const pct = Math.round(ratio * 100)
      setSendPercent(pct)
      setJob((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          status: ratio >= 1 ? "success" : "pushing",
          sites: (prev.sites ?? []).map((s) => ({
            ...s,
            pushedCount: Math.round(s.plannedCount * ratio),
            status: ratio >= 1 ? "success" : "pushing",
          })),
        }
      })
      if (ratio >= 1) {
        clearInterval(timer)
        onSubmitted?.("模拟发送完成，未向设备提交真实回迁")
      }
    }, 200)
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) {
            void cancelUnconfirmed()
            return
          }
          onOpenChange(next)
        }}
      >
        <DialogContent
          className="sm:max-w-5xl"
          data-testid="search-restore-folder-dialog"
        >
          <DialogHeader>
            <DialogTitle>文件夹回迁</DialogTitle>
            <DialogDescription>
              汇总文件夹涉及的盘笼，选择站点设备后发起回迁。
              {demo ? " 当前为模拟展示，不会向设备发送真实回迁。" : ""}
            </DialogDescription>
          </DialogHeader>

          {error ? (
            <p className="text-sm text-destructive">{error}</p>
          ) : null}

          <div className="space-y-1 text-sm" data-testid="search-restore-folder-selected">
            <p>文件夹：{selectedFolderName}</p>
            <p>路径：{selectedFolderPath || "—"}</p>
          </div>

          <div className="max-h-[60vh] space-y-4 overflow-auto">
              {demo ? (
                <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  模拟数据：汇总 4 个盘笼。查询和发送各约 20 秒。选择站点设备后模拟发送。
                </p>
              ) : null}

              {querying ? (
                <div className="space-y-2 rounded border px-3 py-3" data-testid="search-restore-folder-query-progress">
                  <div className="flex items-center gap-2 text-sm">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    正在查询文件并写入回迁清单
                  </div>
                  <Progress value={liveQueryPercent} />
                  <p className="text-xs text-muted-foreground">
                    {queryTotal > 0
                      ? `已写入 ${queryWritten}/${queryTotal} · ${liveQueryPercent}%`
                      : `查询进度 ${liveQueryPercent}%`}
                  </p>
                </div>
              ) : (
                <p className="text-sm">
                  {`文件 ${job?.fileTotal ?? 0} 个`}
                  {job && job.unrestorableTotal > 0
                    ? `，缺少物理位置 ${job.unrestorableTotal} 个将跳过`
                    : ""}
                  。状态：{jobStatusText(job?.status || "", (job?.sites?.length ?? 0) > 0)}
                  {job?.batchNo ? ` · 批次 ${job.batchNo}` : ""}
                </p>
              )}

              {job?.status === "failed" && job.errorMessage ? (
                <p className="text-sm text-destructive">{job.errorMessage}</p>
              ) : null}
              {job?.status === "failed"
                ? (job.sites ?? [])
                    .filter((site) => site.errorMessage)
                    .map((site) => (
                      <p key={site.id} className="text-sm text-destructive">
                        {site.errorMessage}
                      </p>
                    ))
                : null}

              {!querying ? (
                <>
                  {pushing ? (
                    <div className="space-y-2" data-testid="search-restore-folder-send-progress">
                      <div className="flex items-center justify-between text-sm">
                        <span className="inline-flex items-center gap-1.5">
                          发送进度
                          {sendComplete ? (
                            <span
                              className="inline-flex items-center gap-1 text-emerald-600"
                              data-testid="search-restore-folder-send-complete"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              清单发送完成
                            </span>
                          ) : null}
                        </span>
                        <span className={sendComplete ? "text-emerald-600" : "text-muted-foreground"}>
                          {sendTotals.pushed}/{sendTotals.planned || job?.restorableTotal || 0}
                          {` · ${overallSendPercent}%`}
                        </span>
                      </div>
                      {sendComplete ? (
                        <div
                          className="space-y-1 text-sm text-muted-foreground"
                          data-testid="search-restore-folder-send-hint"
                        >
                          <p>清单已发送到站点设备，请在站点设备任务列表查看处理进度。</p>
                        </div>
                      ) : null}
                      <Progress
                        value={overallSendPercent}
                        className={
                          sendComplete
                            ? "bg-emerald-100 [&_[data-slot=progress-indicator]]:bg-emerald-600"
                            : undefined
                        }
                      />
                    </div>
                  ) : null}

                  <div className="overflow-hidden rounded-md border">
                  <Table data-testid="search-restore-folder-table">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="align-middle">盘笼 RFID</TableHead>
                        <TableHead className="align-middle">光盘类型</TableHead>
                        <TableHead className="align-middle">文件数</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="[&_tr:last-child]:border-b">
                      {magazines.map((m) => {
                        const resolved = m.discTypeResolved === true && m.discType != null
                        const selectedType = resolved
                          ? String(m.discType)
                          : magazineDiscTypes[m.magazineRfid] ?? ""
                        const selectedName =
                          m.discTypeName ||
                          discTypeOptions.find((item) => String(item.discType) === selectedType)?.name ||
                          (selectedType ? `类型 ${selectedType}` : "")
                        return (
                          <TableRow key={m.magazineRfid}>
                            <TableCell className="align-middle font-mono">{m.magazineRfid}</TableCell>
                            <TableCell className="align-middle">
                              {resolved || pushing || confirmed ? (
                                <span>{selectedName || "—"}</span>
                              ) : (
                                <Select
                                  value={selectedType}
                                  onValueChange={(value) =>
                                    setMagazineDiscTypes((prev) => ({
                                      ...prev,
                                      [m.magazineRfid]: value,
                                    }))
                                  }
                                >
                                  <SelectTrigger
                                    className="h-8 min-w-[10rem]"
                                    data-testid={`search-restore-folder-disc-type-${m.magazineRfid}`}
                                  >
                                    <SelectValue
                                      placeholder={
                                        m.discTypeConflict
                                          ? "中心库类型不一致，请选择"
                                          : "请选择光盘类型"
                                      }
                                    />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {discTypeOptions.map((item) => (
                                      <SelectItem key={item.discType} value={String(item.discType)}>
                                        {item.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              )}
                            </TableCell>
                            <TableCell className="align-middle">{m.count}</TableCell>
                          </TableRow>
                        )
                      })}
                      {magazines.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={3} className="text-center align-middle text-muted-foreground">
                            无盘笼信息
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </TableBody>
                  </Table>
                  </div>

                  <div className="space-y-3 rounded-md border px-3 py-3">
                    <div className="space-y-1.5">
                      <p className="text-sm font-medium">站点设备</p>
                      {pushing ? (
                        <p className="text-sm">
                          {chosenSite
                            ? `${chosenSite.siteName}${deviceEndpoint(chosenSite.siteHost, chosenSite.sitePort) ? `（${deviceEndpoint(chosenSite.siteHost, chosenSite.sitePort)}）` : ""}`
                            : "—"}
                        </p>
                      ) : (
                        <Select
                          value={selectedSiteCode || undefined}
                          onValueChange={(value) => {
                            setSelectedSiteCode(value)
                            setSelectedLibId("")
                          }}
                          disabled={job?.status !== "ready" || targetSites.length === 0}
                        >
                          <SelectTrigger
                            className="w-full"
                            data-testid="search-restore-folder-site-select"
                          >
                            <SelectValue placeholder="请选择回迁的站点设备" />
                          </SelectTrigger>
                          <SelectContent>
                            {targetSites.map((site) => {
                              const endpoint = deviceEndpoint(site.siteHost, site.sitePort)
                              return (
                                <SelectItem key={site.siteCode} value={site.siteCode}>
                                  {site.siteName}
                                  {endpoint ? `（${endpoint}）` : `（${site.siteCode}）`}
                                </SelectItem>
                              )
                            })}
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-sm font-medium">挂载盘</p>
                      {pushing ? (
                        <p className="text-sm">
                          {chosenMount
                            ? `${chosenMount.deviceName}${deviceEndpoint(chosenMount.deviceIp, chosenMount.devicePort) ? `（${deviceEndpoint(chosenMount.deviceIp, chosenMount.devicePort)}）` : ""}`
                            : "—"}
                        </p>
                      ) : (
                        <Select
                          value={selectedLibId || undefined}
                          onValueChange={setSelectedLibId}
                          disabled={
                            job?.status !== "ready" ||
                            !selectedSiteCode ||
                            selectedMounts.length === 0
                          }
                        >
                          <SelectTrigger
                            className="w-full"
                            data-testid="search-restore-folder-mount-select"
                          >
                            <SelectValue
                              placeholder={
                                selectedSiteCode
                                  ? selectedMounts.length === 0
                                    ? "该站点设备下没有挂载盘"
                                    : "请选择回迁的挂载盘"
                                  : "请先选择站点设备"
                              }
                            />
                          </SelectTrigger>
                          <SelectContent>
                            {selectedMounts.map((mount) => {
                              const endpoint = deviceEndpoint(mount.deviceIp, mount.devicePort)
                              return (
                                <SelectItem key={mount.libId} value={String(mount.libId)}>
                                  {mount.deviceName}
                                  {endpoint ? `（${endpoint}）` : ""}
                                </SelectItem>
                              )
                            })}
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span>回迁路径：{selectedSiteCode ? selectedPathText(selectedSiteCode) || "未选择" : "请先选择站点设备"}</span>
                      {!pushing && job?.status === "ready" && selectedSiteCode ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7"
                          data-testid="search-restore-folder-path-btn"
                          onClick={() => setPathPickerOpen(true)}
                        >
                          选择路径
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  <div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      data-testid="search-restore-folder-files-toggle"
                      onClick={() => {
                        const next = !filesOpen
                        setFilesOpen(next)
                        if (next) {
                          const startId = demo
                            ? folderRestoreDemoRootFolderId()
                            : typeof rootFolderId === "number"
                              ? rootFolderId
                              : null
                          if (startId != null) openDirectory(startId)
                        }
                      }}
                    >
                      {filesOpen ? "收起文件列表" : "文件列表"}
                    </Button>
                    {filesOpen ? (
                      <div className="mt-2" data-testid="search-restore-folder-files">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium">文件列表（第 {page} 页）</p>
                            <p className="truncate font-mono text-xs text-muted-foreground">
                              {browseFolderPath || "当前目录"}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={parentFolderId == null || filesLoading}
                              onClick={() => {
                                if (parentFolderId == null) return
                                openDirectory(parentFolderId)
                              }}
                            >
                              返回上级
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={page <= 1 || filesLoading || browseFolderId == null}
                              onClick={() => {
                                if (browseFolderId == null) return
                                if (demo) {
                                  void loadDirectory(browseFolderId, null, page - 1)
                                  return
                                }
                                const next = cursorStack.slice(0, -1)
                                const after = next.length ? next[next.length - 1] : null
                                setCursorStack(next)
                                void loadDirectory(browseFolderId, after, Math.max(1, page - 1))
                              }}
                            >
                              上一页
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={
                                filesLoading ||
                                browseFolderId == null ||
                                !hasMore ||
                                (!demo && !searchAfter)
                              }
                              onClick={() => {
                                if (browseFolderId == null) return
                                if (demo) {
                                  void loadDirectory(browseFolderId, null, page + 1)
                                  return
                                }
                                if (!searchAfter) return
                                setCursorStack((s) => [...s, searchAfter])
                                void loadDirectory(browseFolderId, searchAfter, page + 1)
                              }}
                            >
                              下一页
                            </Button>
                          </div>
                        </div>
                        <ul className="max-h-40 overflow-auto rounded border text-sm">
                          {filesLoading ? (
                            <li className="flex items-center justify-center gap-2 px-2 py-6 text-muted-foreground">
                              <Loader2 className="h-4 w-4 animate-spin" />
                              正在查询当前目录
                            </li>
                          ) : filesError ? (
                            <li className="px-2 py-6 text-center text-destructive">{filesError}</li>
                          ) : (
                            files.map((f, i) => {
                              const isFolder = f.docType === "folder"
                              const label = f.displayName || f.fileName || "—"
                              return (
                                <li key={`${f.docType}-${f.folderId ?? f.fileName}-${i}`} className="border-b last:border-0">
                                  {isFolder && f.folderId != null ? (
                                    <button
                                      type="button"
                                      className="flex w-full items-center gap-2 px-2 py-1 text-left hover:bg-muted/60"
                                      data-testid="search-restore-folder-enter"
                                      onClick={() => openDirectory(f.folderId as number)}
                                    >
                                      <Folder className="h-4 w-4 shrink-0 text-amber-600" />
                                      <span className="font-medium">{label}</span>
                                    </button>
                                  ) : (
                                    <div className="flex items-center gap-2 px-2 py-1">
                                      <File className="h-4 w-4 shrink-0 text-slate-500" />
                                      <span className="font-medium">{label}</span>
                                    </div>
                                  )}
                                </li>
                              )
                            })
                          )}
                          {!filesLoading && !filesError && files.length === 0 ? (
                            <li className="px-2 py-6 text-center text-muted-foreground">
                              当前目录没有文件夹或文件
                            </li>
                          ) : null}
                        </ul>
                        <p className="mt-1 text-xs text-muted-foreground">
                          每页 {demo ? DEMO_PAGE_SIZE : PAGE_SIZE} 条，打开或翻页时按当前目录查询。点击文件夹进入下级。
                        </p>
                      </div>
                    ) : null}
                  </div>
                </>
              ) : null}
            </div>

          <DialogFooter className="sm:flex-wrap">
            <Button
              type="button"
              variant="outline"
              data-testid="search-restore-folder-cancel"
              onClick={() => {
                void cancelUnconfirmed()
              }}
            >
              {confirmed ? "关闭" : "取消"}
            </Button>
            {sendComplete
              ? completedJumpSites.map((site) => (
                  <Button
                    key={site.siteCode}
                    type="button"
                    disabled={Boolean(jumpingSite)}
                    data-testid={`search-restore-folder-jump-site-${site.siteCode}`}
                    onClick={() => {
                      void jumpToSiteTaskList(site)
                    }}
                  >
                    {jumpingSite === site.siteCode
                      ? "跳转中…"
                      : completedJumpSites.length > 1
                        ? `去站点设备查看 · ${site.siteName}`
                        : "去站点设备查看"}
                  </Button>
                ))
              : null}
            {!confirmed ? (
              <Button
                type="button"
                disabled={!canConfirm}
                data-testid="search-restore-folder-confirm"
                onClick={() => {
                  if (!job || !selectedSiteCode || !selectedLibId) return
                  if (demo) {
                    startDemoSend()
                    return
                  }
                  const st = sitePaths[selectedSiteCode]
                  const restoreRootPath =
                    st?.mode === "nas" ? st.nasPath : st?.defaultPath || null
                  setSubmitting(true)
                  void (async () => {
                    try {
                      const res = await fetch("/api/search/restore-folder", {
                        ...FETCH_INIT,
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          jobId: job.id,
                          siteCode: selectedSiteCode,
                          libId: Number(selectedLibId),
                          restoreRootPath,
                          magazineDiscTypes: magazines.map((magazine) => ({
                            magazineRfid: magazine.magazineRfid,
                            discType:
                              magazine.discTypeResolved && magazine.discType != null
                                ? magazine.discType
                                : Number(magazineDiscTypes[magazine.magazineRfid]),
                          })),
                        }),
                      })
                      const json = await res.json().catch(() => ({}))
                      if (!res.ok || json?.code !== 0) {
                        setError(
                          typeof json?.message === "string" ? json.message : "回迁记录未提交",
                        )
                        return
                      }
                      setJob(json.data as JobData)
                      onSubmitted?.(
                        typeof json?.message === "string"
                          ? json.message
                          : "回迁记录已提交，推送中",
                      )
                      const pollPush = async (id: string) => {
                        const latest = await refreshJob(id)
                        if (latest.status === "pushing") {
                          setTimeout(() => {
                            void pollPush(id)
                          }, 1000)
                        }
                      }
                      void pollPush(String(job.id))
                    } catch {
                      setError("回迁记录未提交")
                    } finally {
                      setSubmitting(false)
                    }
                  })()
                }}
              >
                {submitting ? "提交中…" : demo ? "确认模拟发送" : "确认发起回迁"}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {pathPickerOpen && selectedSiteCode ? (
        <Dialog open onOpenChange={(next) => { if (!next) setPathPickerOpen(false) }}>
          <DialogContent className="sm:max-w-lg" data-testid="search-restore-folder-path-dialog">
            <DialogHeader>
              <DialogTitle>选择回迁路径</DialogTitle>
              <DialogDescription>
                {chosenSite?.siteName || selectedSiteCode}
              </DialogDescription>
            </DialogHeader>
            {(() => {
              const siteCode = selectedSiteCode
              const st = sitePaths[siteCode]
              if (st?.loading) {
                return <p className="text-sm text-muted-foreground">读取路径中…</p>
              }
              return (
                <div className="space-y-3 text-sm">
                  <label className="flex items-start gap-2">
                    <Checkbox
                      checked={!st || st.mode === "default"}
                      onCheckedChange={(v) => {
                        if (!v) return
                        setSitePaths((prev) => ({
                          ...prev,
                          [siteCode]: {
                            ...(prev[siteCode] ?? {
                              defaultPath: "",
                              nasPath: null,
                              nasSupported: false,
                              mounts: [],
                              loading: false,
                            }),
                            mode: "default",
                          },
                        }))
                      }}
                    />
                    <span>
                      默认路径
                      {st?.defaultPath ? `：${st.defaultPath}` : "：设备本地配置"}
                    </span>
                  </label>
                  <label className={`flex items-start gap-2 ${st?.nasSupported ? "" : "opacity-60"}`}>
                    <Checkbox
                      checked={st?.mode === "nas"}
                      disabled={!st?.nasSupported}
                      onCheckedChange={(v) => {
                        setSitePaths((prev) => ({
                          ...prev,
                          [siteCode]: {
                            ...(prev[siteCode] ?? {
                              defaultPath: "",
                              nasPath: null,
                              nasSupported: false,
                              mounts: [],
                              loading: false,
                            }),
                            mode: v ? "nas" : "default",
                          },
                        }))
                      }}
                    />
                    <span>使用网盘</span>
                  </label>
                  {st?.mode === "nas" ? (
                    <div className="space-y-1 pl-6">
                      <p className="text-xs text-muted-foreground">双击网盘打开目录树</p>
                      <ul className="max-h-28 overflow-auto rounded border">
                        {st.mounts.map((row) => (
                          <li key={row.id || row.path}>
                            <button
                              type="button"
                              className="flex w-full items-center gap-2 px-2 py-1 text-left hover:bg-muted/60"
                              onDoubleClick={() => {
                                setTreeSite(siteCode)
                                setTreeMount({ path: row.path, name: row.name })
                              }}
                            >
                              <Folder className="h-4 w-4 text-amber-600" />
                              <span className="truncate">{row.name}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                      <p className="text-xs text-muted-foreground">
                        {st.nasPath ? `已选：${st.nasPath}` : "尚未选择目录"}
                      </p>
                    </div>
                  ) : null}
                </div>
              )
            })()}
            <DialogFooter>
              <Button type="button" onClick={() => setPathPickerOpen(false)}>
                确定
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      {treeSite && treeMount ? (
        <RestoreNasTreeDialog
          open
          siteCode={treeSite}
          rootPath={treeMount.path}
          rootName={treeMount.name}
          onOpenChange={(next) => {
            if (!next) {
              setTreeSite(null)
              setTreeMount(null)
            }
          }}
          onConfirm={(path) => {
            const site = treeSite
            setSitePaths((prev) => ({
              ...prev,
              [site]: {
                ...(prev[site] ?? {
                  mode: "nas",
                  defaultPath: "",
                  nasPath: null,
                  nasSupported: true,
                  mounts: [],
                  loading: false,
                }),
                mode: "nas",
                nasPath: path,
              },
            }))
            setTreeSite(null)
            setTreeMount(null)
          }}
        />
      ) : null}
    </>
  )
}
