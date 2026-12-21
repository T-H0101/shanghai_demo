/**
 * 站点预警邮件：基线、认领、限流、按时间串行发送、台账防重
 */

import { query } from "@/lib/db"
import { getAppConfig } from "@/lib/config/app-config"
import { cronLog } from "@/lib/logging/logger"
import { getMailChannelStatus, sendMail } from "@/lib/mail/smtp"
import {
  earlyWarningLevelLabel,
  earlyWarningStatusLabel,
  earlyWarningTypeLabel,
  toIntOrNull,
} from "@/lib/early-warning/display"
import { formatBeijingTime } from "@/lib/time/beijing"

const ADVISORY_LOCK_KEY = 91082001
const SENDING_STALE_MINUTES = 15
const TICK_MS = 30_000

export interface MailSettingsRow {
  enabled: boolean
  enabled_at: Date | string | null
  min_level: number | null
  notify_levels: number[]
  notify_types: number[]
  resend_on_level_upgrade: boolean
  scan_interval_seconds: number
  batch_size: number
}

function parseJsonIntArray(raw: unknown, fallback: number[]): number[] {
  let arr: unknown = raw
  if (typeof raw === "string") {
    try {
      arr = JSON.parse(raw)
    } catch {
      return fallback
    }
  }
  if (!Array.isArray(arr)) return fallback
  const out = arr
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 3)
  return out.length > 0 ? [...new Set(out)].sort((a, b) => a - b) : fallback
}

export interface PendingWarning {
  source_site_id: string
  source_record_id: string
  message: string | null
  warning_type: unknown
  warning_level: unknown
  status: unknown
  triggered_at: Date | string | null
}

let schedulerTimer: ReturnType<typeof setInterval> | null = null
let lastScanAt = 0
let scanRunning = false

export async function loadMailSettings(): Promise<MailSettingsRow | null> {
  const res = await query<{
    enabled: boolean
    enabled_at: Date | string | null
    min_level: number | null
    notify_levels: unknown
    notify_types: unknown
    resend_on_level_upgrade: boolean | null
    scan_interval_seconds: number
    batch_size: number
  }>(
    `SELECT enabled, enabled_at, min_level,
            notify_levels, notify_types, resend_on_level_upgrade,
            scan_interval_seconds, batch_size
     FROM early_warning_mail_settings WHERE id = 1 LIMIT 1`,
  )
  const row = res.rows[0]
  if (!row) return null

  let notifyLevels = parseJsonIntArray(row.notify_levels, [0, 1, 2, 3])
  // 兼容旧 min_level：若库仍是全选默认且配置了 min_level
  if (
    row.min_level != null &&
    Number.isInteger(Number(row.min_level)) &&
    JSON.stringify(row.notify_levels) === JSON.stringify([0, 1, 2, 3])
  ) {
    const min = Number(row.min_level)
    notifyLevels = [0, 1, 2, 3].filter((n) => n >= min)
  }

  return {
    enabled: row.enabled,
    enabled_at: row.enabled_at,
    min_level: row.min_level,
    notify_levels: notifyLevels,
    notify_types: parseJsonIntArray(row.notify_types, [0, 1, 2, 3]),
    resend_on_level_upgrade: row.resend_on_level_upgrade !== false,
    scan_interval_seconds: row.scan_interval_seconds,
    batch_size: row.batch_size,
  }
}

/** 首次启用：当前 open 预警全部记为 skipped_baseline，避免历史洪水 */
export async function seedBaselineForOpenWarnings(): Promise<number> {
  const res = await query<{ n: string }>(
    `WITH open_rows AS (
       SELECT source_site_id, source_record_id
       FROM unified_early_warnings
       WHERE status IN (0, 1)
     ),
     ins AS (
       INSERT INTO early_warning_mail_sent (
         source_site_id, source_record_id, status, attempt_count, updated_at
       )
       SELECT source_site_id, source_record_id, 'skipped_baseline', 0, NOW()
       FROM open_rows
       ON CONFLICT (source_site_id, source_record_id) DO NOTHING
       RETURNING 1
     )
     SELECT COUNT(*)::text AS n FROM ins`,
  )
  return Number(res.rows[0]?.n ?? 0)
}

export type MailRecipientDetail = {
  accountId: string
  username: string
  displayName: string | null
  email: string
}

export async function listRecipientDetails(siteCode: string): Promise<MailRecipientDetail[]> {
  const res = await query<{
    account_id: string
    username: string
    display_name: string | null
    email: string | null
  }>(
    `SELECT a.id::text AS account_id, a.username, a.display_name, a.email
     FROM early_warning_mail_recipients r
     JOIN auth_accounts a ON a.id = r.account_id
     WHERE r.site_code = $1
       AND a.status = 'active'
       AND a.email IS NOT NULL
       AND btrim(a.email) <> ''
     ORDER BY a.username ASC`,
    [siteCode],
  )
  const out: MailRecipientDetail[] = []
  const seen = new Set<string>()
  for (const row of res.rows) {
    const email = String(row.email ?? "").trim()
    if (!email) continue
    const key = email.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push({
      accountId: row.account_id,
      username: row.username,
      displayName: row.display_name,
      email,
    })
  }
  return out
}

export async function listRecipientEmails(siteCode: string): Promise<string[]> {
  const details = await listRecipientDetails(siteCode)
  return details.map((d) => d.email)
}

/** 手动发送单条预警邮件（可重复通知；写台账 sent） */
export async function sendManualEarlyWarningMail(input: {
  siteCode: string
  sourceRecordId: string
}): Promise<{
  recipients: MailRecipientDetail[]
  messageId: string
  dryRun: boolean
}> {
  const channel = getMailChannelStatus()
  if (!channel.configured && !channel.dryRun) {
    throw new Error("邮件服务未就绪")
  }

  const warnRes = await query<PendingWarning>(
    `SELECT source_site_id, source_record_id, message, warning_type,
            warning_level, status, triggered_at
     FROM unified_early_warnings
     WHERE source_site_id = $1 AND source_record_id = $2
     LIMIT 1`,
    [input.siteCode, input.sourceRecordId],
  )
  const w = warnRes.rows[0]
  if (!w) {
    throw new Error("预警不存在或尚未同步到中心库")
  }

  const recipients = await listRecipientDetails(input.siteCode)
  if (recipients.length === 0) {
    throw new Error("该站点设备尚未配置收件人")
  }

  const emails = recipients.map((r) => r.email)
  const siteName = await resolveSiteName(input.siteCode)
  const body = buildMailBody(w, siteName)

  const result = await sendMail({
    to: emails,
    subject: body.subject,
    text: body.text,
  })

  await query(
    `INSERT INTO early_warning_mail_sent (
       source_site_id, source_record_id, status, sent_at, attempt_count,
       recipients_snapshot, last_error, next_retry_at, updated_at
     ) VALUES ($1, $2, 'sent', NOW(), 1, $3::jsonb, NULL, NULL, NOW())
     ON CONFLICT (source_site_id, source_record_id) DO UPDATE SET
       status = 'sent',
       sent_at = NOW(),
       attempt_count = early_warning_mail_sent.attempt_count + 1,
       recipients_snapshot = EXCLUDED.recipients_snapshot,
       last_error = NULL,
       next_retry_at = NULL,
       updated_at = NOW()`,
    [input.siteCode, input.sourceRecordId, JSON.stringify(emails)],
  )

  cronLog.info("early_warning_mail.manual_sent", {
    site: input.siteCode,
    recordId: input.sourceRecordId,
    recipients: emails.length,
    dryRun: result.dryRun,
    messageId: result.messageId,
  })

  return { recipients, messageId: result.messageId, dryRun: result.dryRun }
}

function backoffSeconds(attempt: number): number {
  const exp = Math.min(6, Math.max(0, attempt))
  return Math.min(3600, 60 * 2 ** exp)
}

async function tryAdvisoryLock(): Promise<boolean> {
  const res = await query<{ locked: boolean }>(
    `SELECT pg_try_advisory_lock($1) AS locked`,
    [ADVISORY_LOCK_KEY],
  )
  return Boolean(res.rows[0]?.locked)
}

async function releaseAdvisoryLock(): Promise<void> {
  await query(`SELECT pg_advisory_unlock($1)`, [ADVISORY_LOCK_KEY]).catch(() => undefined)
}

async function recoverStaleSending(): Promise<number> {
  const res = await query(
    `UPDATE early_warning_mail_sent
     SET status = 'failed',
         last_error = COALESCE(last_error, '') || ' | stale sending recovered',
         next_retry_at = NOW(),
         updated_at = NOW()
     WHERE status = 'sending'
       AND updated_at < NOW() - ($1::text || ' minutes')::interval`,
    [String(SENDING_STALE_MINUTES)],
  )
  return res.rowCount ?? 0
}

async function claimWarning(
  siteId: string,
  recordId: string,
  opts: {
    currentLevel: number
    resendOnLevelUpgrade: boolean
  },
): Promise<"claimed" | "busy" | "already_sent"> {
  const existing = await query<{ status: string; last_notified_level: number | null }>(
    `SELECT status, last_notified_level FROM early_warning_mail_sent
     WHERE source_site_id = $1 AND source_record_id = $2
     LIMIT 1`,
    [siteId, recordId],
  )
  if (existing.rows[0]) {
    const st = existing.rows[0].status
    const lastLevel = existing.rows[0].last_notified_level
    if (st === "skipped_baseline") return "already_sent"
    if (st === "sending") return "busy"
    if (st === "sent") {
      const notified = lastLevel == null || !Number.isFinite(Number(lastLevel)) ? -1 : Number(lastLevel)
      const canUpgrade = opts.resendOnLevelUpgrade && opts.currentLevel > notified
      if (!canUpgrade) return "already_sent"
      const upd = await query(
        `UPDATE early_warning_mail_sent
         SET status = 'sending',
             attempt_count = attempt_count + 1,
             last_error = NULL,
             updated_at = NOW()
         WHERE source_site_id = $1
           AND source_record_id = $2
           AND status = 'sent'
           AND COALESCE(last_notified_level, -1) < $3`,
        [siteId, recordId, opts.currentLevel],
      )
      return (upd.rowCount ?? 0) > 0 ? "claimed" : "already_sent"
    }
    // failed / skipped_no_recipient → try claim
    const upd = await query(
      `UPDATE early_warning_mail_sent
       SET status = 'sending',
           attempt_count = attempt_count + 1,
           last_error = NULL,
           updated_at = NOW()
       WHERE source_site_id = $1
         AND source_record_id = $2
         AND status IN ('failed', 'skipped_no_recipient')
         AND (next_retry_at IS NULL OR next_retry_at <= NOW())`,
      [siteId, recordId],
    )
    return (upd.rowCount ?? 0) > 0 ? "claimed" : "busy"
  }

  const ins = await query(
    `INSERT INTO early_warning_mail_sent (
       source_site_id, source_record_id, status, attempt_count, updated_at
     ) VALUES ($1, $2, 'sending', 1, NOW())
     ON CONFLICT (source_site_id, source_record_id) DO NOTHING
     RETURNING id`,
    [siteId, recordId],
  )
  return (ins.rowCount ?? 0) > 0 ? "claimed" : "busy"
}

async function markSent(
  siteId: string,
  recordId: string,
  recipients: string[],
  notifiedLevel: number,
): Promise<void> {
  await query(
    `UPDATE early_warning_mail_sent
     SET status = 'sent',
         sent_at = NOW(),
         recipients_snapshot = $3::jsonb,
         last_notified_level = $4,
         last_error = NULL,
         next_retry_at = NULL,
         updated_at = NOW()
     WHERE source_site_id = $1 AND source_record_id = $2`,
    [siteId, recordId, JSON.stringify(recipients), notifiedLevel],
  )
}

async function markFailed(
  siteId: string,
  recordId: string,
  status: "failed" | "skipped_no_recipient",
  error: string,
  recipients: string[],
): Promise<void> {
  const attemptRes = await query<{ attempt_count: number }>(
    `SELECT attempt_count FROM early_warning_mail_sent
     WHERE source_site_id = $1 AND source_record_id = $2`,
    [siteId, recordId],
  )
  const attempts = Number(attemptRes.rows[0]?.attempt_count ?? 1)
  const delay = backoffSeconds(attempts)
  await query(
    `UPDATE early_warning_mail_sent
     SET status = $3,
         last_error = $4,
         recipients_snapshot = $5::jsonb,
         next_retry_at = NOW() + ($6::text || ' seconds')::interval,
         updated_at = NOW()
     WHERE source_site_id = $1 AND source_record_id = $2`,
    [siteId, recordId, status, error.slice(0, 1000), JSON.stringify(recipients), String(delay)],
  )
}

function buildMailBody(w: PendingWarning, siteName: string): { subject: string; text: string } {
  const type = toIntOrNull(w.warning_type)
  const level = toIntOrNull(w.warning_level)
  const status = toIntOrNull(w.status)
  const title = (w.message || "").trim() || "(无标题)"
  const when = formatBeijingTime(w.triggered_at) || "—"

  const publicUrl = getAppConfig().app.publicUrl.replace(/\/$/, "")
  const link = publicUrl ? `${publicUrl}/early-warning` : "/early-warning"

  const subject = `[站点预警] ${siteName} · ${earlyWarningLevelLabel(level)} · ${title}`.slice(0, 200)
  const isHealth = type === 3
  const text = [
    `站点设备：${siteName}（${w.source_site_id}）`,
    `预警内容：${title}`,
    `类型：${earlyWarningTypeLabel(type)}`,
    `级别：${earlyWarningLevelLabel(level)}`,
    `状态：${earlyWarningStatusLabel(status)}`,
    `预警时间：${when}`,
    `源预警 ID：${w.source_record_id}`,
    ``,
    `请登录总控查看：${link}`,
    isHealth ? `此为总控站点设备离线预警，请在总控完成处理登记。` : `处理请到对应站点设备完成。`,
  ].join("\n")

  return { subject, text }
}

async function resolveSiteName(siteCode: string): Promise<string> {
  const res = await query<{ site_name: string }>(
    `SELECT site_name FROM sync_sites WHERE site_code = $1 LIMIT 1`,
    [siteCode],
  )
  return res.rows[0]?.site_name?.trim() || siteCode
}

async function fetchPending(settings: MailSettingsRow): Promise<PendingWarning[]> {
  if (!settings.enabled_at) return []
  const levels = settings.notify_levels.length > 0 ? settings.notify_levels : [0, 1, 2, 3]
  const types = settings.notify_types.length > 0 ? settings.notify_types : [0, 1, 2, 3]
  const params: unknown[] = [
    settings.enabled_at,
    settings.batch_size,
    levels,
    types,
    settings.resend_on_level_upgrade,
  ]

  const res = await query<PendingWarning>(
    `SELECT w.source_site_id, w.source_record_id, w.message, w.warning_type,
            w.warning_level, w.status, w.triggered_at
     FROM unified_early_warnings w
     LEFT JOIN early_warning_mail_sent s
       ON s.source_site_id = w.source_site_id
      AND s.source_record_id = w.source_record_id
     WHERE w.status IN (0, 1)
       AND w.triggered_at IS NOT NULL
       AND w.triggered_at >= $1::timestamptz
       AND COALESCE(NULLIF(btrim(w.warning_level::text), '')::int, 0) = ANY($3::int[])
       AND COALESCE(NULLIF(btrim(w.warning_type::text), '')::int, -1) = ANY($4::int[])
       AND (
         s.id IS NULL
         OR (
           s.status IN ('failed', 'skipped_no_recipient')
           AND (s.next_retry_at IS NULL OR s.next_retry_at <= NOW())
         )
         OR (
           $5::boolean = TRUE
           AND s.status = 'sent'
           AND COALESCE(NULLIF(btrim(w.warning_level::text), '')::int, 0)
             > COALESCE(s.last_notified_level, -1)
         )
       )
     ORDER BY w.triggered_at ASC NULLS LAST,
              w.status ASC,
              w.source_record_id ASC
     LIMIT $2`,
    params,
  )
  return res.rows
}

export async function runEarlyWarningMailScanOnce(): Promise<{
  scanned: number
  sent: number
  failed: number
  skipped: number
}> {
  const channel = getMailChannelStatus()
  if (!channel.configured && !channel.dryRun) {
    cronLog.debug("early_warning_mail.skip_unconfigured", { missing: channel.missing })
    return { scanned: 0, sent: 0, failed: 0, skipped: 0 }
  }

  const settings = await loadMailSettings()
  if (!settings?.enabled) {
    return { scanned: 0, sent: 0, failed: 0, skipped: 0 }
  }

  const locked = await tryAdvisoryLock()
  if (!locked) {
    cronLog.debug("early_warning_mail.skip_locked")
    return { scanned: 0, sent: 0, failed: 0, skipped: 0 }
  }

  let sent = 0
  let failed = 0
  let skipped = 0
  try {
    const recovered = await recoverStaleSending()
    if (recovered > 0) {
      cronLog.info("early_warning_mail.stale_recovered", { recovered })
    }

    const pending = await fetchPending(settings)
    for (const w of pending) {
      const level = toIntOrNull(w.warning_level) ?? 0
      const claim = await claimWarning(w.source_site_id, w.source_record_id, {
        currentLevel: level,
        resendOnLevelUpgrade: settings.resend_on_level_upgrade,
      })
      if (claim === "already_sent" || claim === "busy") {
        skipped++
        continue
      }

      const recipients = await listRecipientEmails(w.source_site_id)
      if (recipients.length === 0) {
        await markFailed(
          w.source_site_id,
          w.source_record_id,
          "skipped_no_recipient",
          "该站点设备未配置有效收件人邮箱",
          [],
        )
        skipped++
        cronLog.info("early_warning_mail.no_recipient", {
          site: w.source_site_id,
          recordId: w.source_record_id,
        })
        continue
      }

      const siteName = await resolveSiteName(w.source_site_id)
      const body = buildMailBody(w, siteName)
      try {
        await sendMail({
          to: recipients,
          subject: body.subject,
          text: body.text,
        })
        await markSent(w.source_site_id, w.source_record_id, recipients, level)
        sent++
        cronLog.info("early_warning_mail.sent", {
          site: w.source_site_id,
          recordId: w.source_record_id,
          level,
          recipients: recipients.length,
          dryRun: channel.dryRun,
        })
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        await markFailed(w.source_site_id, w.source_record_id, "failed", msg, recipients)
        failed++
        cronLog.error("early_warning_mail.send_failed", {
          site: w.source_site_id,
          recordId: w.source_record_id,
          error: msg,
        })
      }
    }

    return { scanned: pending.length, sent, failed, skipped }
  } finally {
    await releaseAdvisoryLock()
  }
}

/** 配置保存后：清间隔锚点并立刻扫一轮（若已启用） */
export function kickEarlyWarningMailScheduler(): void {
  lastScanAt = 0
  void (async () => {
    if (scanRunning) return
    scanRunning = true
    try {
      const settings = await loadMailSettings().catch(() => null)
      if (!settings?.enabled) {
        cronLog.info("early_warning_mail.kick_skipped", { reason: "disabled" })
        return
      }
      lastScanAt = Date.now()
      const result = await runEarlyWarningMailScanOnce()
      cronLog.info("early_warning_mail.kick", result)
    } catch (e) {
      cronLog.error("early_warning_mail.kick_failed", {
        error: e instanceof Error ? e.message : String(e),
      })
    } finally {
      scanRunning = false
    }
  })()
}

export function startEarlyWarningMailScheduler(): void {
  if (schedulerTimer) return

  const tick = async () => {
    if (scanRunning) return
    try {
      const settings = await loadMailSettings().catch(() => null)
      if (!settings?.enabled) return
      const intervalSec = settings.scan_interval_seconds ?? 300
      const now = Date.now()
      if (now - lastScanAt < intervalSec * 1000) return
      scanRunning = true
      lastScanAt = now
      const result = await runEarlyWarningMailScanOnce()
      if (result.scanned > 0 || result.sent > 0 || result.failed > 0) {
        cronLog.info("early_warning_mail.scan", result)
      }
    } catch (e) {
      cronLog.error("early_warning_mail.scan_failed", {
        error: e instanceof Error ? e.message : String(e),
      })
    } finally {
      scanRunning = false
    }
  }

  void tick()
  schedulerTimer = setInterval(() => {
    void tick()
  }, TICK_MS)
  if (typeof schedulerTimer.unref === "function") schedulerTimer.unref()
  cronLog.info("early_warning_mail.scheduler_started", { tickMs: TICK_MS })
}
