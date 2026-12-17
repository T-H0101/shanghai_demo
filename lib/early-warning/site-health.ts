/**
 * 平台侧站点离线预警：总控 TCP 探测写 unified_early_warnings（type=3）
 * 规则：无未关闭单则新增；已有未处理/处理中则不动；已完成后再次离线则新开一条。
 */

import { randomUUID } from "node:crypto"
import { query } from "@/lib/db"
import { cronLog } from "@/lib/logging/logger"
import { EARLY_WARNING_TYPE_SITE_HEALTH } from "@/lib/early-warning/display"
import { isProbeableEndpoint, probeTcpHost } from "@/lib/site/probe-tcp"

function formatSiteLabel(code: string, label?: string | null): string {
  const c = (code ?? "").trim()
  if (!c) return "—"
  let name = (label ?? "").trim()
  if (!name || name === c) return c
  if (name.startsWith(`${c} `)) name = name.slice(c.length + 1).trim()
  if (!name || name === c) return c
  return `${name}（${c}）`
}

const ADVISORY_LOCK_KEY = 91090001
const TICK_MS = 30_000

export interface PlatformHealthSettings {
  health_enabled: boolean
  health_probe_interval_seconds: number
  escalate_enabled: boolean
  escalate_interval_hours: number
}

let schedulerTimer: ReturnType<typeof setInterval> | null = null
let lastRunAt = 0
let running = false

export async function loadPlatformHealthSettings(): Promise<PlatformHealthSettings | null> {
  const res = await query<{
    health_enabled: boolean
    health_probe_interval_seconds: number
    escalate_enabled: boolean | null
    escalate_interval_hours: number | null
    escalate_to_error_hours: number | null
  }>(
    `SELECT health_enabled, health_probe_interval_seconds,
            escalate_enabled, escalate_interval_hours, escalate_to_error_hours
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
    health_enabled: row.health_enabled,
    health_probe_interval_seconds: row.health_probe_interval_seconds,
    escalate_enabled: row.escalate_enabled !== false,
    escalate_interval_hours: interval,
  }
}

function buildOfflineMessage(siteName: string, siteCode: string, host: string, port: number): string {
  const label = formatSiteLabel(siteCode, siteName)
  return `${label}离线，地址 ${host}:${port}`
}

/** 全局升级：每满 interval 小时升一级，最高紧急(3) */
function targetLevelAfterHours(settings: PlatformHealthSettings, ageHours: number): number {
  if (!settings.escalate_enabled) return 0
  const step = settings.escalate_interval_hours
  if (!Number.isFinite(step) || step <= 0) return 0
  const steps = Math.floor(ageHours / step)
  return Math.min(3, Math.max(0, steps))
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

type SiteRow = {
  site_code: string
  site_name: string | null
  db_host: string | null
  db_port: number | null
  enabled: boolean
}

type OpenHealth = {
  source_record_id: string
  warning_level: string | null
  status: number | null
  triggered_at: Date | string | null
}

async function listEnabledSites(): Promise<SiteRow[]> {
  const res = await query<SiteRow>(
    `SELECT site_code, site_name, db_host, db_port, COALESCE(enabled, true) AS enabled
     FROM sync_sites
     WHERE COALESCE(enabled, true) = true
     ORDER BY site_code`,
  )
  return res.rows
}

async function findOpenHealth(siteCode: string): Promise<OpenHealth | null> {
  const res = await query<OpenHealth>(
    `SELECT source_record_id, warning_level, status, triggered_at
     FROM unified_early_warnings
     WHERE source_site_id = $1
       AND warning_type::text = $2
       AND status IN (0, 1)
     ORDER BY triggered_at ASC NULLS LAST
     LIMIT 1`,
    [siteCode, String(EARLY_WARNING_TYPE_SITE_HEALTH)],
  )
  return res.rows[0] ?? null
}

async function insertHealthWarning(input: {
  siteCode: string
  siteName: string | null
  host: string
  port: number
}): Promise<string> {
  const recordId = `health:${input.siteCode}:${randomUUID()}`
  const message = buildOfflineMessage(
    input.siteName?.trim() || input.siteCode,
    input.siteCode,
    input.host,
    input.port,
  )
  await query(
    `INSERT INTO unified_early_warnings (
       source_site_id, source_table, source_record_id, synced_at,
       warning_type, warning_level, message, triggered_at, status, lib_id, raw_data
     ) VALUES (
       $1, 'platform_site_health', $2, NOW(),
       $3, '0', $4, NOW(), 0, NULL,
       $5::jsonb
     )`,
    [
      input.siteCode,
      recordId,
      String(EARLY_WARNING_TYPE_SITE_HEALTH),
      message,
      JSON.stringify({
        origin: "platform",
        kind: "site_health_offline",
        db_host: input.host,
        db_port: input.port,
      }),
    ],
  )
  return recordId
}

async function escalateOpenHealth(
  settings: PlatformHealthSettings,
  open: OpenHealth,
  siteCode: string,
): Promise<void> {
  if (!settings.escalate_enabled) return
  if (!open.triggered_at) return
  const triggered = new Date(open.triggered_at)
  if (Number.isNaN(triggered.getTime())) return
  const ageHours = (Date.now() - triggered.getTime()) / 3_600_000
  const want = targetLevelAfterHours(settings, ageHours)
  const current = Number(open.warning_level)
  const cur = Number.isFinite(current) ? current : 0
  if (want <= cur) return
  // 仅升级级别，不改 triggered_at / status
  await query(
    `UPDATE unified_early_warnings
     SET warning_level = $1,
         synced_at = NOW(),
         raw_data = COALESCE(raw_data, '{}'::jsonb) || jsonb_build_object('escalated_to', $1::int, 'escalated_at', NOW())
     WHERE source_site_id = $2
       AND source_record_id = $3
       AND status IN (0, 1)`,
    [String(want), siteCode, open.source_record_id],
  )
  cronLog.info("site_health.escalated", {
    site: siteCode,
    recordId: open.source_record_id,
    from: cur,
    to: want,
    ageHours: Math.round(ageHours * 10) / 10,
  })
}

/** 单轮：探测 + 建单/升级 */
export async function runSiteHealthScanOnce(): Promise<{
  probed: number
  offline: number
  created: number
  escalated: number
}> {
  const settings = await loadPlatformHealthSettings()
  if (!settings?.health_enabled) {
    return { probed: 0, offline: 0, created: 0, escalated: 0 }
  }

  const locked = await tryLock()
  if (!locked) return { probed: 0, offline: 0, created: 0, escalated: 0 }

  let probed = 0
  let offline = 0
  let created = 0
  let escalated = 0
  try {
    const sites = await listEnabledSites()
    for (const site of sites) {
      const open = await findOpenHealth(site.site_code)
      if (open) {
        const before = Number(open.warning_level)
        await escalateOpenHealth(settings, open, site.site_code)
        const afterOpen = await findOpenHealth(site.site_code)
        if (
          afterOpen &&
          Number(afterOpen.warning_level) > (Number.isFinite(before) ? before : 0)
        ) {
          escalated++
        }
      }

      if (!isProbeableEndpoint(site.db_host, site.db_port)) {
        continue
      }
      const host = String(site.db_host).trim()
      const port = Number(site.db_port)
      probed++
      const probe = await probeTcpHost(host, port, 2_000)
      if (probe.ok) continue

      offline++
      const stillOpen = open ?? (await findOpenHealth(site.site_code))
      if (stillOpen) {
        // 未处理/处理中：完全不动
        continue
      }
      await insertHealthWarning({
        siteCode: site.site_code,
        siteName: site.site_name,
        host,
        port,
      })
      created++
      cronLog.info("site_health.created", {
        site: site.site_code,
        host,
        port,
      })
    }
    return { probed, offline, created, escalated }
  } finally {
    await unlock()
  }
}

export function startSiteHealthScheduler(): void {
  if (schedulerTimer) return

  const tick = async () => {
    if (running) return
    try {
      const settings = await loadPlatformHealthSettings().catch(() => null)
      const intervalSec = settings?.health_probe_interval_seconds ?? 300
      if (!settings?.health_enabled) return
      const now = Date.now()
      if (now - lastRunAt < intervalSec * 1000) return
      running = true
      lastRunAt = now
      const result = await runSiteHealthScanOnce()
      if (result.created > 0 || result.escalated > 0 || result.offline > 0) {
        cronLog.info("site_health.scan", result)
      }
    } catch (e) {
      cronLog.error("site_health.scan_failed", {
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
  cronLog.info("site_health.scheduler_started", { tickMs: TICK_MS })
}
