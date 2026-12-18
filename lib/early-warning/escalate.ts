/**
 * 总控自产预警级别升级（独立于站点离线探测 / 邮件）
 * 仅处理 source_table=platform；站点推送镜像一律不改。种类由 warning_type 区分。
 * 规则：未处理(status=0) 且级别 0/1/2 → 相对 triggered_at 超时后原记录升为紧急(3)。
 */

import { query } from "@/lib/db"
import { cronLog } from "@/lib/logging/logger"
import { PLATFORM_EARLY_WARNING_SOURCE_TABLE } from "@/lib/early-warning/display"

const ADVISORY_LOCK_KEY = 91090002
const TICK_MS = 30_000
/** 调度自身最短间隔（秒）；业务超时仍由 escalate_interval_hours 决定 */
const JOB_MIN_INTERVAL_SEC = 60

export interface EscalateSettings {
  enabled: boolean
  intervalHours: number
}

let schedulerTimer: ReturnType<typeof setInterval> | null = null
let lastRunAt = 0
let running = false

export async function loadEscalateSettings(): Promise<EscalateSettings | null> {
  const res = await query<{
    escalate_enabled: boolean | null
    escalate_interval_hours: number | null
    escalate_to_error_hours: number | null
  }>(
    `SELECT escalate_enabled, escalate_interval_hours, escalate_to_error_hours
     FROM early_warning_platform_settings WHERE id = 1 LIMIT 1`,
  )
  const row = res.rows[0]
  if (!row) return null
  const interval =
    row.escalate_interval_hours != null && Number(row.escalate_interval_hours) > 0
      ? Number(row.escalate_interval_hours)
      : row.escalate_to_error_hours != null && Number(row.escalate_to_error_hours) > 0
        ? Number(row.escalate_to_error_hours)
        : 24
  return {
    enabled: row.escalate_enabled !== false,
    intervalHours: interval,
  }
}

async function tryLock(): Promise<boolean> {
  const res = await query<{ ok: boolean }>(`SELECT pg_try_advisory_lock($1) AS ok`, [
    ADVISORY_LOCK_KEY,
  ])
  return Boolean(res.rows[0]?.ok)
}

async function unlock(): Promise<void> {
  await query(`SELECT pg_advisory_unlock($1)`, [ADVISORY_LOCK_KEY]).catch(() => undefined)
}

/** 单轮：把超时未处理且未到紧急的预警直接升为紧急 */
export async function runEarlyWarningEscalateOnce(): Promise<{ updated: number }> {
  const settings = await loadEscalateSettings()
  if (!settings?.enabled) {
    return { updated: 0 }
  }

  const locked = await tryLock()
  if (!locked) return { updated: 0 }

  try {
    const hours = Math.max(1, Math.floor(settings.intervalHours))
    const res = await query<{ source_site_id: string; source_record_id: string }>(
      `UPDATE unified_early_warnings
       SET warning_level = '3',
           synced_at = NOW(),
           raw_data = COALESCE(raw_data, '{}'::jsonb)
             || jsonb_build_object(
                  'escalated_to', 3,
                  'escalated_at', to_jsonb(NOW())
                )
       WHERE status = 0
         AND source_table = $2
         AND warning_level IS NOT NULL
         AND btrim(warning_level::text) IN ('0', '1', '2')
         AND triggered_at IS NOT NULL
         AND triggered_at <= NOW() - make_interval(hours => $1::int)
       RETURNING source_site_id, source_record_id`,
      [hours, PLATFORM_EARLY_WARNING_SOURCE_TABLE],
    )
    const updated = res.rowCount ?? 0
    if (updated > 0) {
      cronLog.info("early_warning_escalate.done", {
        updated,
        intervalHours: hours,
        samples: res.rows.slice(0, 5).map((r) => ({
          site: r.source_site_id,
          recordId: r.source_record_id,
        })),
      })
    }
    return { updated }
  } finally {
    await unlock()
  }
}

/** 配置保存后调用：清间隔锚点并立刻跑一轮 */
export function kickEarlyWarningEscalateScheduler(): void {
  lastRunAt = 0
  void (async () => {
    if (running) return
    running = true
    try {
      const settings = await loadEscalateSettings().catch(() => null)
      if (!settings?.enabled) {
        cronLog.info("early_warning_escalate.kick_skipped", { reason: "disabled" })
        return
      }
      lastRunAt = Date.now()
      const result = await runEarlyWarningEscalateOnce()
      cronLog.info("early_warning_escalate.kick", result)
    } catch (e) {
      cronLog.error("early_warning_escalate.kick_failed", {
        error: e instanceof Error ? e.message : String(e),
      })
    } finally {
      running = false
    }
  })()
}

export function startEarlyWarningEscalateScheduler(): void {
  if (schedulerTimer) return

  const tick = async () => {
    if (running) return
    try {
      const settings = await loadEscalateSettings().catch(() => null)
      if (!settings?.enabled) return
      const now = Date.now()
      if (now - lastRunAt < JOB_MIN_INTERVAL_SEC * 1000) return
      running = true
      lastRunAt = now
      const result = await runEarlyWarningEscalateOnce()
      if (result.updated > 0) {
        cronLog.info("early_warning_escalate.scan", result)
      }
    } catch (e) {
      cronLog.error("early_warning_escalate.scan_failed", {
        error: e instanceof Error ? e.message : String(e),
      })
    } finally {
      running = false
    }
  }

  void tick()
  schedulerTimer = setInterval(() => {
    void tick()
  }, TICK_MS)
  if (typeof schedulerTimer.unref === "function") schedulerTimer.unref()
  cronLog.info("early_warning_escalate.scheduler_started", {
    tickMs: TICK_MS,
    jobMinIntervalSec: JOB_MIN_INTERVAL_SEC,
  })
}
