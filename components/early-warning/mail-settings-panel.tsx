"use client"

/**
 * 站点预警邮件业务配置（无 SMTP/From 表单；通道在 config.json）
 * 左右栏：左站点 / 右该站已选收件人；弹框勾选有邮箱用户
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react"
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
import { Badge } from "@/components/ui/badge"
import { Loader2, Mail, Plus, Save, Send, Trash2, UserPlus } from "lucide-react"
import { toast } from "@/hooks/use-toast"
import {
  formatApiErrorMessage,
  httpStatusMessage,
  isSessionExpiredError,
} from "@/lib/api/http-error"
import {
  EARLY_WARNING_LEVEL_LABELS,
  EARLY_WARNING_TYPE_LABELS,
} from "@/lib/early-warning/display"
import { ALL_SITES, useSiteSites } from "@/lib/site/site-context"
import { formatSiteLabel } from "@/components/users/site-field"
import { Checkbox } from "@/components/ui/checkbox"
import { cn } from "@/lib/utils"
import { formatBeijingTime } from "@/lib/time/beijing"

type AccountOpt = {
  id: string
  username: string
  displayName: string | null
  email: string | null
}

type Recipient = {
  accountId: string
  username: string
  displayName: string | null
  email: string | null
}

type SettingsData = {
  enabled: boolean
  enabledAt: string | null
  minLevel: number | null
  notifyLevels: number[]
  notifyTypes: number[]
  resendOnLevelUpgrade: boolean
  scanIntervalSeconds: number
  batchSize: number
  recipientsBySite: Record<string, Recipient[]>
  mailChannelConfigured: boolean
  mailDryRun: boolean
}

export function EarlyWarningMailSettingsButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        size="sm"
        className="h-8 cursor-pointer bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
        onClick={() => setOpen(true)}
        data-testid="early-warning-mail-settings"
      >
        <Mail className="h-4 w-4 mr-1" />
        邮件提醒配置
      </Button>
      <EarlyWarningMailSettingsDialog open={open} onOpenChange={setOpen} />
    </>
  )
}

function EarlyWarningMailSettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
}) {
  const { sites } = useSiteSites()
  const siteOptions = useMemo(
    () =>
      (sites ?? [])
        .filter((s) => s.code && s.code !== ALL_SITES)
        .map((s) => ({
          code: s.code,
          name: s.label,
        })),
    [sites],
  )

  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [enabled, setEnabled] = useState(false)
  const [notifyLevels, setNotifyLevels] = useState<number[]>([0, 1, 2, 3])
  const [notifyTypes, setNotifyTypes] = useState<number[]>([0, 1, 2, 3])
  const [resendOnUpgrade, setResendOnUpgrade] = useState(true)
  const [scanInterval, setScanInterval] = useState("300")
  const [channelConfigured, setChannelConfigured] = useState(false)
  const [dryRun, setDryRun] = useState(false)
  const [enabledAt, setEnabledAt] = useState<string | null>(null)
  const [selectedSite, setSelectedSite] = useState<string>("")
  /** site -> account ids */
  const [recipientsBySite, setRecipientsBySite] = useState<Record<string, string[]>>({})
  const [accounts, setAccounts] = useState<AccountOpt[]>([])
  const [pickerOpen, setPickerOpen] = useState(false)

  const accountById = useMemo(() => {
    const m = new Map<string, AccountOpt>()
    for (const a of accounts) m.set(a.id, a)
    return m
  }, [accounts])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [settingsRes, accountsRes] = await Promise.all([
        fetch("/api/early-warning/mail-settings", { cache: "no-store", credentials: "include" }),
        fetch("/api/auth/accounts?status=active&limit=500", {
          cache: "no-store",
          credentials: "include",
        }),
      ])
      const settingsJson = await settingsRes.json().catch(() => ({}))
      const accountsJson = await accountsRes.json().catch(() => ({}))

      if (!settingsRes.ok) {
        throw new Error(settingsJson.message || httpStatusMessage(settingsRes.status))
      }

      const data = settingsJson.data as SettingsData
      setEnabled(Boolean(data.enabled))
      setEnabledAt(data.enabledAt)
      setNotifyLevels(
        Array.isArray(data.notifyLevels) && data.notifyLevels.length
          ? data.notifyLevels
          : [0, 1, 2, 3],
      )
      setNotifyTypes(
        Array.isArray(data.notifyTypes) && data.notifyTypes.length
          ? data.notifyTypes
          : [0, 1, 2, 3],
      )
      setResendOnUpgrade(data.resendOnLevelUpgrade !== false)
      setScanInterval(String(data.scanIntervalSeconds || 300))
      setChannelConfigured(Boolean(data.mailChannelConfigured))
      setDryRun(Boolean(data.mailDryRun))

      const map: Record<string, string[]> = {}
      const extraAccounts: AccountOpt[] = []
      for (const [site, list] of Object.entries(data.recipientsBySite || {})) {
        map[site] = list.map((r) => r.accountId)
        for (const r of list) {
          extraAccounts.push({
            id: r.accountId,
            username: r.username,
            displayName: r.displayName,
            email: r.email,
          })
        }
      }
      setRecipientsBySite(map)

      const accItems = Array.isArray(accountsJson.data)
        ? accountsJson.data
        : Array.isArray(accountsJson.data?.items)
          ? accountsJson.data.items
          : []
      const opts: AccountOpt[] = accItems
        .map((a: Record<string, unknown>) => ({
          id: String(a.id ?? ""),
          username: String(a.username ?? ""),
          displayName: (a.displayName ?? a.display_name ?? null) as string | null,
          email: (a.email as string | null) ?? null,
        }))
        .filter((a: AccountOpt) => a.id && a.email && String(a.email).trim())

      // 合并已保存收件人，避免列表接口权限不足时右侧空白
      const merged = new Map<string, AccountOpt>()
      for (const a of [...opts, ...extraAccounts]) {
        if (!a.id) continue
        if (!merged.has(a.id)) merged.set(a.id, a)
      }
      setAccounts([...merged.values()])

      setSelectedSite((prev) => {
        if (prev && siteOptions.some((s) => s.code === prev)) return prev
        return siteOptions[0]?.code || ""
      })
    } catch (e) {
      toast({
        title: "加载邮件配置失败",
        description: formatApiErrorMessage(e),
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }, [siteOptions])

  useEffect(() => {
    if (open) void load()
  }, [open, load])

  const selectedIds = recipientsBySite[selectedSite] ?? []
  const selectedUsers = selectedIds
    .map((id) => accountById.get(id))
    .filter((a): a is AccountOpt => Boolean(a))

  const removeUser = (accountId: string) => {
    if (!selectedSite) return
    setRecipientsBySite((prev) => ({
      ...prev,
      [selectedSite]: (prev[selectedSite] ?? []).filter((id) => id !== accountId),
    }))
  }

  const applyPickerSelection = (ids: string[]) => {
    if (!selectedSite) return
    setRecipientsBySite((prev) => ({ ...prev, [selectedSite]: ids }))
    setPickerOpen(false)
  }

  const handleSave = async () => {
    const interval = Number(scanInterval)
    if (!Number.isInteger(interval) || interval < 30 || interval > 86400) {
      toast({ title: "扫描间隔须为 30～86400 秒", variant: "destructive" })
      return
    }
    if (notifyLevels.length === 0 || notifyTypes.length === 0) {
      toast({ title: "请至少勾选一个通知级别和一种类型", variant: "destructive" })
      return
    }
    setSaving(true)
    try {
      const res = await fetch("/api/early-warning/mail-settings", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled,
          notifyLevels,
          notifyTypes,
          resendOnLevelUpgrade: resendOnUpgrade,
          scanIntervalSeconds: interval,
          recipientsBySite,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(json.message || httpStatusMessage(res.status))
      }
      const seeded = Number(json.data?.baselineSeeded ?? 0)
      toast({
        title: "配置已保存",
        description: json.data?.turningOn
          ? `已启用邮件提醒${seeded > 0 ? `（已有 ${seeded} 条历史预警不会重复通知）` : ""}`
          : undefined,
      })
      await load()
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
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[90vh] max-w-4xl flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
          <DialogHeader className="shrink-0 border-b px-5 py-4">
            <DialogTitle>站点预警邮件提醒</DialogTitle>
          </DialogHeader>

          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={channelConfigured ? "default" : "secondary"}>
                  {channelConfigured
                    ? dryRun
                      ? "邮件服务：调试模式"
                      : "邮件服务可用"
                    : "邮件服务未就绪"}
                </Badge>
                {enabledAt && (
                  <span className="text-xs text-muted-foreground">
                    启用时间：{formatBeijingTime(enabledAt) || enabledAt}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-4 rounded-md border px-3 py-2">
                <div>
                  <div className="font-medium">启用邮件提醒</div>
                  <div className="text-xs text-muted-foreground">仅通知启用后新产生的预警</div>
                </div>
                <Switch
                  checked={enabled}
                  onCheckedChange={setEnabled}
                  data-testid="ew-mail-enabled"
                />
              </div>

              <div className="space-y-1.5">
                <Label>扫描间隔（秒）</Label>
                <Input
                  value={scanInterval}
                  onChange={(e) => setScanInterval(e.target.value)}
                  className="h-8 max-w-xs"
                  data-testid="ew-mail-interval"
                />
              </div>

              <div className="space-y-2">
                <Label>通知级别（多选）</Label>
                <div className="flex flex-wrap gap-3">
                  {EARLY_WARNING_LEVEL_LABELS.map((label, i) => {
                    const checked = notifyLevels.includes(i)
                    return (
                      <label key={label} className="flex items-center gap-2 text-sm">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(v) => {
                            setNotifyLevels((prev) => {
                              if (v === true) return [...new Set([...prev, i])].sort()
                              return prev.filter((x) => x !== i)
                            })
                          }}
                        />
                        {label}
                      </label>
                    )
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <Label>通知类型（多选）</Label>
                <div className="flex flex-wrap gap-3">
                  {EARLY_WARNING_TYPE_LABELS.map((label, i) => {
                    const checked = notifyTypes.includes(i)
                    return (
                      <label key={label} className="flex items-center gap-2 text-sm">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(v) => {
                            setNotifyTypes((prev) => {
                              if (v === true) return [...new Set([...prev, i])].sort()
                              return prev.filter((x) => x !== i)
                            })
                          }}
                        />
                        {label}
                      </label>
                    )
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 rounded-md border px-3 py-2">
                <div>
                  <div className="font-medium">级别升级后再发送</div>
                  <div className="text-xs text-muted-foreground">
                    同条预警级别升高后，再发一封邮件
                  </div>
                </div>
                <Switch checked={resendOnUpgrade} onCheckedChange={setResendOnUpgrade} />
              </div>

              <div className="space-y-2">
                <Label>站点设备收件人</Label>
                <div className="grid h-72 grid-cols-2 gap-0 overflow-hidden rounded-md border">
                  {/* 左：站点 */}
                  <div className="flex min-h-0 min-w-0 flex-col border-r">
                    <div className="flex h-10 shrink-0 items-center border-b bg-muted/40 px-3 text-xs font-medium text-muted-foreground">
                      设备
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto">
                      {siteOptions.length === 0 ? (
                        <p className="p-3 text-xs text-muted-foreground">暂无可用设备</p>
                      ) : (
                        siteOptions.map((s) => {
                          const count = recipientsBySite[s.code]?.length ?? 0
                          const active = selectedSite === s.code
                          return (
                            <button
                              key={s.code}
                              type="button"
                              className={cn(
                                "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors",
                                active
                                  ? "bg-slate-100 dark:bg-slate-800"
                                  : "hover:bg-muted/50",
                              )}
                              onClick={() => setSelectedSite(s.code)}
                              data-testid={`ew-mail-site-${s.code}`}
                              title={
                                count > 0
                                  ? `${formatSiteLabel(s.code, s.name)} · 已选 ${count} 人`
                                  : formatSiteLabel(s.code, s.name)
                              }
                            >
                              <span className="min-w-0 truncate">
                                {formatSiteLabel(s.code, s.name)}
                              </span>
                              {count > 0 && (
                                <Badge
                                  variant="secondary"
                                  className="shrink-0 tabular-nums"
                                  title={`该站收件人 ${count} 人`}
                                >
                                  {count}
                                </Badge>
                              )}
                            </button>
                          )
                        })
                      )}
                    </div>
                  </div>

                  {/* 右：已选用户 */}
                  <div className="flex min-h-0 min-w-0 flex-col">
                    <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b bg-muted/40 px-3">
                      <span className="min-w-0 truncate text-xs font-medium text-muted-foreground">
                        已选收件人
                        {selectedSite ? ` · ${selectedSite}` : ""}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 shrink-0 px-2"
                        disabled={!selectedSite}
                        onClick={() => setPickerOpen(true)}
                        data-testid="ew-mail-add-users"
                      >
                        <UserPlus className="h-3.5 w-3.5 mr-1" />
                        选择用户
                      </Button>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto">
                      {!selectedSite ? (
                        <p className="p-3 text-xs text-muted-foreground">请先选择左侧设备</p>
                      ) : selectedUsers.length === 0 ? (
                        <p className="p-3 text-xs text-muted-foreground">
                          尚未选择收件人，点击「选择用户」添加
                        </p>
                      ) : (
                        selectedUsers.map((u) => {
                          const name =
                            (u.displayName || u.username || "").trim() || u.username
                          const email = (u.email || "").trim()
                          return (
                            <div
                              key={u.id}
                              className="flex items-start justify-between gap-2 border-b border-border/40 px-3 py-2 last:border-0"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-sm font-medium" title={name}>
                                  {name}
                                </div>
                                {email ? (
                                  <div
                                    className="truncate text-xs text-muted-foreground"
                                    title={email}
                                  >
                                    {email}
                                  </div>
                                ) : (
                                  <div className="text-xs text-amber-600 dark:text-amber-400">
                                    未配置邮箱
                                  </div>
                                )}
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                                onClick={() => removeUser(u.id)}
                                aria-label={`移除 ${u.username}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          )
                        })
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="shrink-0 gap-2 border-t px-5 py-3">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              关闭
            </Button>
            <Button
              disabled={saving || loading}
              onClick={() => void handleSave()}
              data-testid="ew-mail-save"
            >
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

      <UserPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        accounts={accounts}
        initialSelectedIds={selectedIds}
        siteLabel={
          selectedSite
            ? formatSiteLabel(
                selectedSite,
                siteOptions.find((s) => s.code === selectedSite)?.name,
              )
            : ""
        }
        onConfirm={applyPickerSelection}
      />
    </>
  )
}

function UserPickerDialog({
  open,
  onOpenChange,
  accounts,
  initialSelectedIds,
  siteLabel,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  accounts: AccountOpt[]
  initialSelectedIds: string[]
  siteLabel: string
  onConfirm: (ids: string[]) => void
}) {
  const [draft, setDraft] = useState<Set<string>>(new Set())
  const [keyword, setKeyword] = useState("")

  useEffect(() => {
    if (open) {
      setDraft(new Set(initialSelectedIds))
      setKeyword("")
    }
  }, [open, initialSelectedIds])

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    if (!q) return accounts
    return accounts.filter((a) => {
      const hay = `${a.username} ${a.displayName ?? ""} ${a.email ?? ""}`.toLowerCase()
      return hay.includes(q)
    })
  }, [accounts, keyword])

  const toggle = (id: string, checked: boolean) => {
    setDraft((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[80vh] w-[min(560px,95vw)] max-w-xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b px-4 py-3">
          <DialogTitle className="text-base">
            选择收件人{siteLabel ? ` · ${siteLabel}` : ""}
          </DialogTitle>
        </DialogHeader>
        <div className="shrink-0 border-b px-4 py-2">
          <Input
            className="h-8"
            placeholder="搜索用户名 / 邮箱"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            data-testid="ew-mail-user-search"
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {filtered.length === 0 ? (
            <p className="p-3 text-xs text-muted-foreground">
              {accounts.length === 0
                ? "无可用账号（需 active 且已填写邮箱）"
                : "无匹配用户"}
            </p>
          ) : (
            filtered.map((a) => {
              const checked = draft.has(a.id)
              const name =
                (a.displayName || a.username || "").trim() || a.username
              const email = (a.email || "").trim()
              return (
                <label
                  key={a.id}
                  className="flex cursor-pointer items-start gap-2 rounded px-2 py-2 hover:bg-muted/40"
                >
                  <Checkbox
                    checked={checked}
                    onCheckedChange={(v) => toggle(a.id, v === true)}
                    className="mt-0.5"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm" title={name}>
                      {name}
                    </span>
                    {email ? (
                      <span
                        className="block truncate text-xs text-muted-foreground"
                        title={email}
                      >
                        {email}
                      </span>
                    ) : null}
                  </span>
                </label>
              )
            })
          )}
        </div>
        <DialogFooter className="shrink-0 gap-2 border-t px-4 py-3">
          <span className="mr-auto self-center text-xs text-muted-foreground tabular-nums">
            已选 {draft.size} 人
          </span>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button
            onClick={() => onConfirm([...draft])}
            data-testid="ew-mail-picker-confirm"
          >
            <Plus className="h-4 w-4 mr-1" />
            确定
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const MAIL_STATUS_LABEL: Record<string, string> = {
  sent: "已通知",
  failed: "发送失败",
  skipped_no_recipient: "无收件人",
  skipped_baseline: "启用前已存在（不通知）",
  sending: "发送中",
}

export function EarlyWarningManualMailButton({
  siteCode,
  sourceRecordId,
  warningTitle,
  onSent,
}: {
  siteCode: string
  sourceRecordId: string
  warningTitle?: string
  onSent?: () => void
}) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [recipients, setRecipients] = useState<Array<{ label: string; email: string }>>([])
  const [channelOk, setChannelOk] = useState(true)
  const [dryRun, setDryRun] = useState(false)

  const openDialog = async () => {
    setOpen(true)
    setLoading(true)
    try {
      const qs = new URLSearchParams({ siteCode })
      const res = await fetch(`/api/early-warning/mail-send?${qs}`, {
        cache: "no-store",
        credentials: "include",
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        const err = new Error(json.message || httpStatusMessage(res.status))
        if (res.status === 401 || isSessionExpiredError(err)) {
          setOpen(false)
          return
        }
        throw err
      }
      setRecipients(
        Array.isArray(json.data?.recipients)
          ? json.data.recipients.map((r: { label?: string; email?: string }) => ({
              label: String(r.label || r.email || ""),
              email: String(r.email || ""),
            }))
          : [],
      )
      setChannelOk(Boolean(json.data?.mailChannelConfigured))
      setDryRun(Boolean(json.data?.mailDryRun))
    } catch (e) {
      setOpen(false)
      if (isSessionExpiredError(e)) return
      toast({
        title: "无法打开邮件提醒",
        description: formatApiErrorMessage(e),
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const confirmSend = async () => {
    setSending(true)
    try {
      const res = await fetch("/api/early-warning/mail-send", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ siteCode, sourceRecordId }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(json.message || json.error || httpStatusMessage(res.status))
      }
      toast({
        title: json.message || "邮件提醒已提交",
        description: `将通知 ${json.data?.recipients?.length ?? recipients.length} 人`,
      })
      setOpen(false)
      onSent?.()
    } catch (e) {
      toast({
        title: "发送失败",
        description: formatApiErrorMessage(e),
        variant: "destructive",
      })
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-8 w-full cursor-pointer"
        onClick={() => void openDialog()}
        data-testid="ew-mail-manual"
      >
        <Send className="h-3.5 w-3.5 mr-1.5" />
        手动邮件提醒
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>确认发送邮件提醒</DialogTitle>
          </DialogHeader>
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              {warningTitle ? (
                <p className="text-muted-foreground">
                  预警：<span className="text-foreground font-medium">{warningTitle}</span>
                </p>
              ) : null}
              <p>将发送给：</p>
              {recipients.length === 0 ? (
                <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
                  该设备尚未配置收件人，请先添加后再发送。
                </p>
              ) : (
                <ul className="max-h-48 space-y-1 overflow-y-auto rounded-md border p-2">
                  {recipients.map((r) => (
                    <li key={r.email} className="px-1 py-1">
                      {r.label}
                    </li>
                  ))}
                </ul>
              )}
              {!channelOk && (
                <p className="text-xs text-destructive">邮件服务未就绪，暂时无法发送。</p>
              )}
              {dryRun && (
                <p className="text-xs text-muted-foreground">当前为调试模式，不会实际投递邮件。</p>
              )}
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setOpen(false)} disabled={sending}>
              取消
            </Button>
            <Button
              disabled={sending || loading || recipients.length === 0 || !channelOk}
              onClick={() => void confirmSend()}
              data-testid="ew-mail-manual-confirm"
            >
              {sending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Send className="h-4 w-4 mr-1" />}
              确认发送
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function EarlyWarningMailStatus({
  siteCode,
  sourceRecordId,
  refreshKey = 0,
}: {
  siteCode: string
  sourceRecordId: string
  refreshKey?: number
}) {
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      setLoading(true)
      try {
        const qs = new URLSearchParams({
          siteCode,
          sourceRecordId,
          limit: "1",
        })
        const res = await fetch(`/api/early-warning/mail-sent?${qs}`, {
          cache: "no-store",
          credentials: "include",
        })
        const json = await res.json().catch(() => ({}))
        if (cancelled) return
        const item = Array.isArray(json.data?.items) ? json.data.items[0] : null
        setStatus(item?.status ?? null)
        setError(item?.lastError ?? null)
      } catch {
        if (!cancelled) setStatus(null)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [siteCode, sourceRecordId, refreshKey])

  if (loading) {
    return <Detailish label="邮件通知" value={<Loader2 className="h-3.5 w-3.5 animate-spin" />} />
  }
  return (
    <Detailish
      label="邮件通知"
      value={
        <span title={error || undefined}>
          {status ? MAIL_STATUS_LABEL[status] || status : "未通知"}
        </span>
      }
    />
  )
}

function Detailish({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2 border-b border-slate-100 dark:border-slate-700 last:border-0 text-sm">
      <span className="text-slate-500 dark:text-slate-400 shrink-0">{label}</span>
      <span className="text-slate-900 dark:text-slate-100 text-right font-medium min-w-0 break-words">
        {value}
      </span>
    </div>
  )
}
