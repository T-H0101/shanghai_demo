"use client"

import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ChevronDown, ChevronRight, Folder, Loader2 } from "lucide-react"

type DirEntry = {
  id: string
  name: string
  path: string
  isFolder: boolean
  hasChild?: boolean
}

type TreeNode = {
  id: string
  name: string
  path: string
  hasChild: boolean
  expanded: boolean
  loading: boolean
  children: TreeNode[] | null
}

function humanizeBrowseError(raw: unknown): string {
  const msg = typeof raw === "string" ? raw.trim() : ""
  const lower = msg.toLowerCase()
  if (
    !msg ||
    lower.includes("no_user_login") ||
    lower.includes("token") ||
    msg.includes("未登录")
  ) {
    return "站点设备版本较旧或暂不可浏览该目录"
  }
  if (msg.length > 80 || /^[a-z0-9_./-]+$/i.test(msg)) {
    return "浏览目录失败"
  }
  return msg
}

function toNode(e: DirEntry): TreeNode {
  return {
    id: e.id || e.path,
    name: e.name || e.path,
    path: e.path,
    hasChild: e.hasChild !== false,
    expanded: false,
    loading: false,
    children: null,
  }
}

async function fetchChildren(
  siteCode: string,
  folderPath: string,
): Promise<{ ok: boolean; entries: DirEntry[]; message: string }> {
  const res = await fetch(
    `/api/sites/${encodeURIComponent(siteCode)}/restore-target`,
    {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: folderPath }),
    },
  )
  const body = await res.json().catch(() => ({}))
  if (!res.ok || body?.code !== 0) {
    return {
      ok: false,
      entries: [],
      message: humanizeBrowseError(body?.message),
    }
  }
  return {
    ok: true,
    entries: Array.isArray(body?.data?.entries) ? body.data.entries : [],
    message: "ok",
  }
}

function updateNode(
  nodes: TreeNode[],
  path: string,
  patch: Partial<TreeNode> | ((n: TreeNode) => TreeNode),
): TreeNode[] {
  return nodes.map((n) => {
    if (n.path === path) {
      return typeof patch === "function" ? patch(n) : { ...n, ...patch }
    }
    if (n.children?.length) {
      return { ...n, children: updateNode(n.children, path, patch) }
    }
    return n
  })
}

type TreeRowProps = {
  node: TreeNode
  depth: number
  selectedPath: string | null
  onSelect: (path: string) => void
  onToggle: (node: TreeNode) => void
}

function TreeRow({ node, depth, selectedPath, onSelect, onToggle }: TreeRowProps) {
  const active = selectedPath === node.path
  return (
    <div>
      <button
        type="button"
        className={`flex w-full items-center gap-1 py-1.5 pr-2 text-left text-sm hover:bg-muted/60 ${
          active ? "bg-muted" : ""
        }`}
        style={{ paddingLeft: 8 + depth * 16 }}
        onClick={() => onSelect(node.path)}
        title={node.path}
      >
        <span
          className="inline-flex h-5 w-5 shrink-0 items-center justify-center"
          onClick={(e) => {
            e.stopPropagation()
            onToggle(node)
          }}
        >
          {node.loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
          ) : node.hasChild || (node.children && node.children.length > 0) ? (
            node.expanded ? (
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
            )
          ) : (
            <span className="h-3.5 w-3.5" />
          )}
        </span>
        <Folder className="h-4 w-4 shrink-0 text-amber-600" />
        <span className="truncate">{node.name}</span>
      </button>
      {node.expanded && node.children
        ? node.children.map((child) => (
            <TreeRow
              key={child.id || child.path}
              node={child}
              depth={depth + 1}
              selectedPath={selectedPath}
              onSelect={onSelect}
              onToggle={onToggle}
            />
          ))
        : null}
    </div>
  )
}

export type RestoreNasTreeDialogProps = {
  open: boolean
  siteCode: string
  rootPath: string
  rootName?: string
  onOpenChange: (open: boolean) => void
  onConfirm: (path: string) => void
}

export function RestoreNasTreeDialog({
  open,
  siteCode,
  rootPath,
  rootName,
  onOpenChange,
  onConfirm,
}: RestoreNasTreeDialogProps) {
  const [roots, setRoots] = useState<TreeNode[]>([])
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reset = useCallback(() => {
    setRoots([])
    setSelectedPath(null)
    setLoading(false)
    setError(null)
  }, [])

  useEffect(() => {
    if (!open || !siteCode || !rootPath) {
      if (!open) reset()
      return
    }
    let cancelled = false
    ;(async () => {
      setLoading(true)
      setError(null)
      setSelectedPath(rootPath)
      const root: TreeNode = {
        id: rootPath,
        name: rootName?.trim() || rootPath,
        path: rootPath,
        hasChild: true,
        expanded: true,
        loading: true,
        children: null,
      }
      setRoots([root])
      const res = await fetchChildren(siteCode, rootPath)
      if (cancelled) return
      if (!res.ok) {
        setError(res.message)
        setRoots([
          {
            ...root,
            loading: false,
            expanded: true,
            children: [],
          },
        ])
      } else {
        setRoots([
          {
            ...root,
            loading: false,
            expanded: true,
            hasChild: res.entries.length > 0,
            children: res.entries.map(toNode),
          },
        ])
      }
      setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [open, siteCode, rootPath, rootName, reset])

  const onToggle = async (node: TreeNode) => {
    if (node.loading) return
    if (node.expanded) {
      setRoots((prev) => updateNode(prev, node.path, { expanded: false }))
      return
    }
    if (node.children) {
      setRoots((prev) => updateNode(prev, node.path, { expanded: true }))
      return
    }
    setRoots((prev) =>
      updateNode(prev, node.path, { loading: true, expanded: true }),
    )
    const res = await fetchChildren(siteCode, node.path)
    if (!res.ok) {
      setError(res.message)
      setRoots((prev) =>
        updateNode(prev, node.path, {
          loading: false,
          expanded: false,
          children: null,
        }),
      )
      return
    }
    setError(null)
    setRoots((prev) =>
      updateNode(prev, node.path, {
        loading: false,
        expanded: true,
        hasChild: res.entries.length > 0,
        children: res.entries.map(toNode),
      }),
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex h-[520px] max-h-[85vh] w-full flex-col gap-3 sm:max-w-xl"
        data-testid="search-restore-nas-tree-dialog"
      >
        <DialogHeader className="shrink-0">
          <DialogTitle>选择网盘目录</DialogTitle>
        </DialogHeader>

        <p className="shrink-0 truncate text-xs text-muted-foreground" title={rootPath}>
          {rootPath}
        </p>

        <div className="min-h-0 flex-1 overflow-auto rounded-md border">
          {loading && roots.length === 0 ? (
            <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              加载中…
            </div>
          ) : (
            <div className="py-1">
              {roots.map((n) => (
                <TreeRow
                  key={n.id || n.path}
                  node={n}
                  depth={0}
                  selectedPath={selectedPath}
                  onSelect={setSelectedPath}
                  onToggle={(node) => void onToggle(node)}
                />
              ))}
              {!loading && roots.length === 0 ? (
                <p className="px-3 py-8 text-center text-sm text-muted-foreground">
                  无目录
                </p>
              ) : null}
            </div>
          )}
        </div>

        {error ? (
          <p className="shrink-0 text-xs text-muted-foreground">{error}</p>
        ) : null}
        {selectedPath ? (
          <p className="shrink-0 break-all text-xs text-muted-foreground">
            已选：{selectedPath}
          </p>
        ) : null}

        <DialogFooter className="shrink-0 gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            type="button"
            disabled={!selectedPath?.trim()}
            data-testid="search-restore-nas-tree-confirm"
            onClick={() => {
              if (selectedPath?.trim()) onConfirm(selectedPath.trim())
            }}
          >
            确定
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
