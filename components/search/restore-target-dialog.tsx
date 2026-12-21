"use client"

import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { SearchFile } from "@/lib/types/search"
import { Folder, Loader2 } from "lucide-react"
import { RestoreNasTreeDialog } from "@/components/search/restore-nas-tree-dialog"

type DirEntry = {
  id: string
  name: string
  path: string
  isFolder: boolean
  hasChild?: boolean
}

type TargetMode = "default" | "nas"

export type RestoreTargetDialogProps = {
  open: boolean
  file: SearchFile | null
  submitting?: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (opts: { restoreRootPath: string | null }) => void
}

export function RestoreTargetDialog({
  open,
  file,
  submitting,
  onOpenChange,
  onConfirm,
}: RestoreTargetDialogProps) {
  const siteCode = file?.relocated ? null : file?.siteCode?.trim() || null
  const fanout = Boolean(file?.relocated)

  const [mode, setMode] = useState<TargetMode>("default")
  const [defaultPath, setDefaultPath] = useState("")
  const [nasSupported, setNasSupported] = useState(true)
  const [loading, setLoading] = useState(false)
  const [mounts, setMounts] = useState<DirEntry[]>([])
  /** 网盘模式下已确认的目标路径（树弹框确定后写入） */
  const [nasPath, setNasPath] = useState<string | null>(null)
  const [treeMount, setTreeMount] = useState<DirEntry | null>(null)

  const reset = useCallback(() => {
    setMode("default")
    setDefaultPath("")
    setNasSupported(true)
    setMounts([])
    setNasPath(null)
    setTreeMount(null)
  }, [])

  useEffect(() => {
    if (!open) {
      reset()
      return
    }
    if (fanout || !siteCode || siteCode === "—") {
      setDefaultPath("")
      setMode("default")
      setNasSupported(false)
      return
    }

    let cancelled = false
    ;(async () => {
      setLoading(true)
      try {
        const res = await fetch(
          `/api/sites/${encodeURIComponent(siteCode)}/restore-target`,
          { credentials: "include" },
        )
        const body = await res.json().catch(() => ({}))
        if (cancelled) return
        // 旧站无接口 / 失败：静默，不展示路径、不报错
        if (!res.ok || body?.code !== 0) {
          setDefaultPath("")
          setNasSupported(false)
          setMounts([])
          setMode("default")
          return
        }
        const data = body.data ?? {}
        const path =
          typeof data.defaultPath === "string" ? data.defaultPath.trim() : ""
        setDefaultPath(path)
        const mountList = Array.isArray(data.mounts) ? data.mounts : []
        setMounts(mountList)
        const mountsOk =
          data.nasSupported !== false && !data.mountsUnsupported
        setNasSupported(mountsOk)
        if (!mountsOk) setMode("default")
      } catch {
        if (!cancelled) {
          setDefaultPath("")
          setNasSupported(false)
          setMounts([])
          setMode("default")
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open, siteCode, fanout, reset])

  const selectDefault = () => {
    setMode("default")
  }

  const selectNas = () => {
    if (!nasSupported) return
    setMode("nas")
  }

  const canConfirm =
    !submitting &&
    !loading &&
    (fanout ||
      mode === "default" ||
      (mode === "nas" && Boolean(nasPath?.trim())))

  const defaultLabel = defaultPath.trim()
    ? `默认路径：站点设备本地配置 ${defaultPath.trim()}`
    : "默认路径：站点设备本地配置"

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next && treeMount) return
          onOpenChange(next)
        }}
      >
        <DialogContent
          className="sm:max-w-lg"
          data-testid="search-restore-target-dialog"
        >
          <DialogHeader>
            <DialogTitle>选择回迁目标路径</DialogTitle>
          </DialogHeader>

          {fanout ? (
            <p className="text-sm text-muted-foreground">
              迁入站点扇出：各设备使用本设备默认回迁路径。
            </p>
          ) : (
            <div className="space-y-3">
              {loading ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  读取中…
                </div>
              ) : null}

              <label className="flex cursor-pointer items-start gap-2 text-sm">
                <Checkbox
                  checked={mode === "default"}
                  onCheckedChange={(v) => {
                    if (v) selectDefault()
                  }}
                  data-testid="restore-target-mode-default"
                  className="mt-0.5"
                />
                <span className="break-all leading-5">{defaultLabel}</span>
              </label>

              <div className="space-y-2">
                <label
                  className={`flex items-start gap-2 text-sm ${
                    nasSupported
                      ? "cursor-pointer"
                      : "cursor-not-allowed opacity-60"
                  }`}
                >
                  <Checkbox
                    checked={mode === "nas"}
                    disabled={!nasSupported}
                    onCheckedChange={(v) => {
                      if (v) selectNas()
                      else selectDefault()
                    }}
                    data-testid="restore-target-mode-nas"
                    className="mt-0.5"
                  />
                  <span className="leading-5">使用网盘</span>
                </label>

                {mode === "nas" && nasSupported ? (
                  <div className="space-y-2 pl-6">
                    <p className="text-xs text-muted-foreground">
                      双击网盘打开目录树
                    </p>
                    <div className="h-40 overflow-auto rounded-md border">
                      <ul className="divide-y text-sm">
                        {mounts.map((row) => (
                          <li key={row.id || row.path}>
                            <button
                              type="button"
                              className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-muted/60"
                              title={row.path}
                              onDoubleClick={() => setTreeMount(row)}
                            >
                              <Folder className="h-4 w-4 shrink-0 text-amber-600" />
                              <span className="flex-1 truncate">{row.name}</span>
                            </button>
                          </li>
                        ))}
                        {mounts.length === 0 ? (
                          <li className="px-3 py-8 text-center text-muted-foreground">
                            暂无挂载
                          </li>
                        ) : null}
                      </ul>
                    </div>
                    {nasPath ? (
                      <p className="break-all text-xs text-muted-foreground">
                        已选：{nasPath}
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        尚未选择目录
                      </p>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={Boolean(submitting)}
            >
              取消
            </Button>
            <Button
              type="button"
              disabled={!canConfirm}
              data-testid="search-restore-target-confirm"
              onClick={() => {
                if (fanout || mode === "default") {
                  onConfirm({
                    restoreRootPath: defaultPath.trim() || null,
                  })
                  return
                }
                onConfirm({
                  restoreRootPath: nasPath?.trim() || null,
                })
              }}
            >
              {submitting ? "提交中…" : "确认发起回迁"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {siteCode ? (
        <RestoreNasTreeDialog
          open={Boolean(treeMount)}
          siteCode={siteCode}
          rootPath={treeMount?.path || ""}
          rootName={treeMount?.name}
          onOpenChange={(next) => {
            if (!next) setTreeMount(null)
          }}
          onConfirm={(path) => {
            setNasPath(path)
            setMode("nas")
            setTreeMount(null)
          }}
        />
      ) : null}
    </>
  )
}
