"use client"

/**
 * Dashboard 真实总览摘要
 *
 * API mode: 调用 /api/dashboard/summary, 跟随全局 siteCode
 * Mock mode: 隐藏不渲染 (保持原 mock 卡片)
 * 失败: 显示"统计加载失败"占位
 */

import { useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Activity,
  Database,
  HardDrive,
  Users,
  Package,
  AlertTriangle,
  RefreshCw,
  Building2,
  CheckCircle2,
} from "lucide-react"
import { useSite } from "@/lib/site/site-context"
import { formatBeijingTime, formatBeijingTimeOnly } from "@/components/shared/time-format"
import { isApiMode } from "@/lib/api"
import { formatApiErrorMessage } from "@/lib/api/http-error"
import {
  fetchDashboardSummary,
  type DashboardSummaryData,
  type DashboardSource,
} from "@/lib/api/dashboard-provider"

interface StatTile {
  label: string
  value: string
  hint?: string
  icon: typeof Activity
  tone: "blue" | "indigo" | "amber" | "emerald" | "slate" | "red"
}

function toneClasses(tone: StatTile["tone"]): string {
  switch (tone) {
    case "blue":
      return "bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-300"
    case "indigo":
      return "bg-indigo-50 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-300"
    case "amber":
      return "bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-300"
    case "emerald":
      return "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-300"
    case "red":
      return "bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-300"
    default:
      return "bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
  }
}

function formatLastSync(value: string | null): string {
  if (!value) return "—"
  return formatBeijingTime(value)
}

function formatRate(value: number | null): string {
  if (value === null || value === undefined) return "—"
  return `${value}%`
}

function buildTiles(d: DashboardSummaryData): StatTile[] {
  return [
    {
      label: "任务",
      value: String(d.taskCount),
      hint: d.taskCount > 0 ? `累计入中心库` : "暂无任务",
      icon: Activity,
      tone: "blue",
    },
    {
      label: "挂载盘",
      value: String(d.deviceCount),
      hint: d.deviceCount > 0 ? `已注册统一挂载盘` : "暂无挂载盘",
      icon: HardDrive,
      tone: "indigo",
    },
    {
      label: "卷",
      value: String(d.volumeCount),
      hint: d.volumeCount > 0 ? `统一卷条目` : "暂无卷",
      icon: Database,
      tone: "amber",
    },
    {
      label: "用户",
      value: String(d.userCount),
      hint: d.userCount > 0 ? `统一用户条目` : "暂无用户",
      icon: Users,
      tone: "slate",
    },
    {
      label: "同步包",
      value: String(d.packageCount),
      hint:
        d.packageCount > 0
          ? `失败 ${d.failedPackageCount} · 成功率 ${formatRate(d.successRate)}`
          : "暂无同步包",
      icon: Package,
      tone: d.failedPackageCount > 0 ? "red" : "emerald",
    },
    {
      label: "最后同步",
      value: formatLastSync(d.lastSyncAt),
      hint: d.siteCount !== null ? `已接入 ${d.siteCount} 设备` : "单设备视图",
      icon: d.siteCount !== null ? Building2 : CheckCircle2,
      tone: "slate",
    },
  ]
}

export function DashboardSummaryBar() {
  const { siteCode, regionCode, isReady } = useSite()
  const [data, setData] = useState<DashboardSummaryData | null>(null)
  const [source, setSource] = useState<DashboardSource>("unavailable")
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!isReady) return
    if (!isApiMode()) {
      setData(null)
      setSource("mock")
      setError(null)
      return
    }
    let cancelled = false
    setLoading(true)
    fetchDashboardSummary(siteCode, { regionCode }).then((res) => {
      if (cancelled) return
      setData(res.data)
      setSource(res.source)
      setError(res.error ? formatApiErrorMessage(res.error) : null)
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [isReady, siteCode, regionCode])

  if (!isApiMode()) return null

  if (source === "unavailable" || error) {
    return (
      <Card className="p-4 flex items-center justify-between gap-4 bg-white dark:bg-slate-800">
        <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <AlertTriangle className="h-4 w-4 text-amber-500" />
          <span>统计加载失败{error ? ` (${error})` : ""}</span>
        </div>
        <button
          type="button"
          onClick={() => {
            setLoading(true)
            fetchDashboardSummary(siteCode, { regionCode }).then((res) => {
              setData(res.data)
              setSource(res.source)
              setError(res.error ? formatApiErrorMessage(res.error) : null)
              setLoading(false)
            })
          }}
          className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center gap-1"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
          重试
        </button>
      </Card>
    )
  }

  if (!data) return null

  const tiles = buildTiles(data)
  const siteLabel = siteCode
    ? siteCode
    : regionCode
      ? `站点 ${regionCode}`
      : "全部"

  return (
    <Card className="p-4 bg-white dark:bg-slate-800">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">总览统计</span>
          <Badge className="bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-[10px]">
            {siteLabel}
          </Badge>
          <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 text-[10px]">
            实时
          </Badge>
        </div>
        <span className="text-[10px] text-slate-400 dark:text-slate-500">
          {loading ? "加载中..." : `刷新于 ${formatBeijingTimeOnly(new Date())}`}
        </span>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {tiles.map((tile) => {
          const Icon = tile.icon
          return (
            <div
              key={tile.label}
              className="flex flex-col gap-1.5 rounded border border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 p-3"
            >
              <div className="flex items-center gap-1.5">
                <div className={`p-1 rounded ${toneClasses(tile.tone)}`}>
                  <Icon className="h-3.5 w-3.5" />
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  {tile.label}
                </span>
              </div>
              <div className="text-xl font-bold tabular-nums break-words text-slate-900 dark:text-slate-100 leading-tight">
                {tile.value}
              </div>
              {tile.hint && (
                <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">
                  {tile.hint}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </Card>
  )
}
