/**
 * 平台侧站点离线预警：总控 TCP 探测写 unified_early_warnings（type=3）
 * 规则：无未关闭单则新增；已有未处理/处理中则不动；已完成后再次离线则新开一条。
 * 级别升级见 escalate.ts（独立定时，不混入探测）。
 */

import { randomUUID } from "node:crypto"
import { query } from "@/lib/db"
import { cronLog } from "@/lib/logging/logger"
import {
  EARLY_WARNING_TYPE_SITE_HEALTH,
  PLATFORM_EARLY_WARNING_SOURCE_TABLE,
} from "@/lib/early-warning/display"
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
}

let schedulerTimer: ReturnType<typeof setInterval> | null = null
let lastRunAt = 0
let running = false

export async function loadPlatformHealthSettings(): Promise<PlatformHealthSettings | null> {
  const res = await query<{
    health_enabled: boolean
    health_probe_interval_seconds: number
  }>(
    `SELECT health_enabled, health_probe_interval_seconds
     FROM early_warning_platform_settings WHERE id = 1 LIMIT 1`,
  )
  const row = res.rows[0]
  if (!row) return null
  return {
    health_enabled: row.health_enabled,
    health_probe_interval_seconds: row.health_probe_interval_seconds,
  }
}

function buildOfflineMessage(siteName: string, siteCode: string, host: string, port: number): string {
  const label = formatSiteLabel(siteCode, siteName)
  return `${label}站点设备离线，地址 ${host}:${port}`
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
       $1, $2, $3, NOW(),
       $4, '0', $5, NOW(), 0, NULL,
       $6::jsonb
     )`,
    [
      input.siteCode,
      PLATFORM_EARLY_WARNING_SOURCE_TABLE,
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

/** 单轮：探测 + 建单（不含级别升级） */
export async function runSiteHealthScanOnce(): Promise<{
  probed: number
  offline: number
  created: number
}> {
  const settings = await loadPlatformHealthSettings()
  if (!settings?.health_enabled) {
    return { probed: 0, offline: 0, created: 0 }
  }

  const locked = await tryLock()
  if (!locked) return { probed: 0, offline: 0, created: 0 }

  let probed = 0
  let offline = 0
  let created = 0
  try {
    const sites = await listEnabledSites()
    for (const site of sites) {
      if (!isProbeableEndpoint(site.db_host, site.db_port)) {
        continue
      }
      const host = String(site.db_host).trim()
      const port = Number(site.db_port)
      probed++
      const probe = await probeTcpHost(host, port, 2_000)
      if (probe.ok) continue

      offline++
      const stillOpen = await findOpenHealth(site.site_code)
      if (stillOpen) {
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
    return { probed, offline, created }
  } finally {
    await unlock()
  }
}

/** 配置保存后：清间隔锚点并立刻探测一轮（若已启用） */
export function kickSiteHealthScheduler(): void {
  lastRunAt = 0
  void (async () => {
    if (running) return
    running = true
    try {
      const settings = await loadPlatformHealthSettings().catch(() => null)
      if (!settings?.health_enabled) {
        cronLog.info("site_health.kick_skipped", { reason: "disabled" })
        return
      }
      lastRunAt = Date.now()
      const result = await runSiteHealthScanOnce()
      cronLog.info("site_health.kick", result)
    } catch (e) {
      cronLog.error("site_health.kick_failed", {
        error: e instanceof Error ? e.message : String(e),
      })
    } finally {
      running = false
    }
  })()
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
      if (result.created > 0 || result.offline > 0) {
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
