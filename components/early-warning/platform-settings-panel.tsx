"use client"

/**
 * 预警配置弹框：
 * - 上：站点同步预警（说明）
 * - 下：总控预警（可扩展项，当前含站点离线）+ 全局升级开关/间隔
 */

import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Loader2, Settings2, Save } from "lucide-react"
import { toast } from "@/hooks/use-toast"
import {
  formatApiErrorMessage,
  httpStatusMessage,
} from "@/lib/api/http-error"

export function EarlyWarningPlatformSettingsButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="h-8 cursor-pointer"
        onClick={() => setOpen(true)}
        data-testid="early-warning-platform-settings"
      >
        <Settings2 className="h-4 w-4 mr-1" />
        预警配置
      </Button>
      <PlatformSettingsDialog open={open} onOpenChange={setOpen} />
    </>
  )
}

function PlatformSettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
}) {
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [healthEnabled, setHealthEnabled] = useState(true)
  const [probeInterval, setProbeInterval] = useState("300")
  const [escalateEnabled, setEscalateEnabled] = useState(true)
  const [escalateHours, setEscalateHours] = useState("24")

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/early-warning/platform-settings", {
        cache: "no-store",
        credentials: "include",
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.message || httpStatusMessage(res.status))
      const d = json.data ?? {}
      setHealthEnabled(d.healthEnabled !== false)
      setProbeInterval(String(d.healthProbeIntervalSeconds ?? 300))
      setEscalateEnabled(d.escalateEnabled !== false)
      setEscalateHours(String(d.escalateIntervalHours ?? 24))
    } catch (e) {
      toast({
        title: "加载预警配置失败",
        description: formatApiErrorMessage(e),
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (open) void load()
  }, [open, load])

  const handleSave = async () => {
    const probe = Number(probeInterval)
    const hours = Number(escalateHours)
    if (!Number.isInteger(probe) || probe < 60 || probe > 86400) {
      toast({ title: "探测间隔须为 60～86400 秒", variant: "destructive" })
      return
    }
    if (!Number.isInteger(hours) || hours < 1 || hours > 8760) {
      toast({ title: "升级间隔须为 1～8760 小时", variant: "destructive" })
      return
    }
    setSaving(true)
    try {
      const res = await fetch("/api/early-warning/platform-settings", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          healthEnabled,
          healthProbeIntervalSeconds: probe,
          escalateEnabled,
          escalateIntervalHours: hours,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.message || httpStatusMessage(res.status))
      toast({ title: "预警配置已保存" })
      onOpenChange(false)
    } catch (e) {
      toast({
        title: "保存失败",
        description: formatApiErrorMessage(e),
        variant: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>预警配置</DialogTitle>
        </DialogHeader>
        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            {/* 站点同步 */}
            <div className="rounded-md border px-3 py-2.5">
              <div className="text-xs font-medium text-muted-foreground">站点设备同步预警</div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                空间不足、温度异常、设备异常等为各站点设备预警同步信息；平台进行邮件策略通知，处理在站点设备侧完成。
              </p>
            </div>

            {/* 总控预警 */}
            <div className="space-y-3 rounded-md border p-3">
              <div>
                <div className="text-sm font-medium">平台预警</div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  由平台检测产生并在本平台处理登记。
                </p>
              </div>

              <div className="rounded-md border border-dashed px-3 py-2.5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium">站点设备离线</div>
                    <div className="text-xs text-muted-foreground">
                      探测站点设备是否在线
                    </div>
                  </div>
                  <Switch checked={healthEnabled} onCheckedChange={setHealthEnabled} />
                </div>
                {healthEnabled ? (
                  <div className="space-y-1.5">
                    <Label className="text-xs">探测间隔（秒）</Label>
                    <Input
                      className="h-8 max-w-[12rem]"
                      value={probeInterval}
                      onChange={(e) => setProbeInterval(e.target.value)}
                    />
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">未处理自动升级级别</div>
                  <div className="text-xs text-muted-foreground">
                    仅平台侧预警（source=platform）：未处理且为警告/错误/严重错误时，超时直接升紧急；站点设备推送不改
                  </div>
                </div>
                <Switch checked={escalateEnabled} onCheckedChange={setEscalateEnabled} />
              </div>
              {escalateEnabled ? (
                <div className="flex items-center gap-2">
                  <Label className="shrink-0 text-xs">间隔（小时）</Label>
                  <Input
                    className="h-8 w-24"
                    value={escalateHours}
                    onChange={(e) => setEscalateHours(e.target.value)}
                  />
                </div>
              ) : null}
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            关闭
          </Button>
          <Button disabled={saving || loading} onClick={() => void handleSave()}>
            {saving ? (
              <Loader2 className="h-4 w-4 mr-1 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-1" />
            )}
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
