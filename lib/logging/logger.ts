/**
 * 总控文件日志（按天）：
 *   log      → app-YYYY-MM-DD.log   业务
 *   logger   → sync-YYYY-MM-DD.log  站点推送
 *   cronLog  → cron-YYYY-MM-DD.log  定时任务 / 健康探测
 *
 * 用法：
 *   log.info("写内容")
 *   log.error("写内容", { siteCode: "SH01" })
 *   logger.info("push ok")
 *   cronLog.error("probe failed")
 *
 * level（config.json → log.level）过滤：debug 全写；info 写 info+error；error 只写 error
 * 同时写文件 + stdout（systemctl 下进 journal）
 */

import { appendFileSync, existsSync, mkdirSync } from "node:fs"
import { isAbsolute, join } from "node:path"
import { getAppConfig } from "@/lib/config/app-config"

export type LogLevel = "debug" | "info" | "error"
export type LogChannel = "app" | "sync" | "cron"

export type LogMeta = Record<string, unknown>

export interface Logger {
  debug(message: string, meta?: LogMeta): void
  info(message: string, meta?: LogMeta): void
  error(message: string, meta?: LogMeta): void
}

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  error: 30,
}

function beijingDateStamp(d = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d)
  const y = parts.find((p) => p.type === "year")?.value
  const m = parts.find((p) => p.type === "month")?.value
  const day = parts.find((p) => p.type === "day")?.value
  return `${y}-${m}-${day}`
}

function beijingIso(d = new Date()): string {
  const s = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(d)
  const ms = String(d.getMilliseconds()).padStart(3, "0")
  return `${s.replace(" ", "T")}.${ms}+08:00`
}

function resolveLogDir(): string {
  try {
    const cfg = getAppConfig()
    const dir = cfg.log.dir.trim() || "logs"
    if (isAbsolute(dir)) return dir
    return join(cfg.configPath.replace(/[/\\][^/\\]+$/, ""), dir)
  } catch {
    return join(process.cwd(), "logs")
  }
}

function currentLevel(): LogLevel {
  try {
    return getAppConfig().log.level
  } catch {
    return "info"
  }
}

function consoleEnabled(): boolean {
  try {
    return getAppConfig().log.console
  } catch {
    return true
  }
}

function shouldLog(level: LogLevel): boolean {
  return LEVEL_RANK[level] >= LEVEL_RANK[currentLevel()]
}

function sanitizeMeta(meta?: LogMeta): LogMeta | undefined {
  if (!meta) return undefined
  const out: LogMeta = {}
  for (const [k, v] of Object.entries(meta)) {
    const key = k.toLowerCase()
    if (
      key.includes("secret") ||
      key.includes("password") ||
      key.includes("token") ||
      key.includes("authorization")
    ) {
      out[k] = "[redacted]"
      continue
    }
    if (v instanceof Error) {
      out[k] = { name: v.name, message: v.message }
      continue
    }
    out[k] = v
  }
  return out
}

function writeLine(channel: LogChannel, level: LogLevel, message: string, meta?: LogMeta) {
  if (!shouldLog(level)) return
  const stamp = beijingIso()
  const safe = sanitizeMeta(meta)
  const metaText = safe && Object.keys(safe).length > 0 ? ` ${JSON.stringify(safe)}` : ""
  const line = `${stamp} ${level.toUpperCase().padEnd(5)} [${channel}] ${message}${metaText}\n`

  try {
    const dir = resolveLogDir()
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
    const file = join(dir, `${channel}-${beijingDateStamp()}.log`)
    appendFileSync(file, line, { encoding: "utf8" })
  } catch (e) {
    console.error("[logger] write failed:", e instanceof Error ? e.message : e)
  }

  if (consoleEnabled()) {
    const fn = level === "error" ? console.error : level === "debug" ? console.debug : console.log
    fn(line.trimEnd())
  }
}

function createLogger(channel: LogChannel): Logger {
  return {
    debug(message, meta) {
      writeLine(channel, "debug", message, meta)
    },
    info(message, meta) {
      writeLine(channel, "info", message, meta)
    },
    error(message, meta) {
      writeLine(channel, "error", message, meta)
    },
  }
}

/** 业务日志 → app-*.log */
export const log = createLogger("app")

/** 站点推送 → sync-*.log */
export const logger = createLogger("sync")

/** 定时任务 / 健康探测 → cron-*.log */
export const cronLog = createLogger("cron")

export function loggerForPath(pathname: string): Logger {
  if (pathname.startsWith("/api/sync/push") || pathname.startsWith("/api/sync/package")) {
    return logger
  }
  if (
    pathname.startsWith("/api/sites/reachability") ||
    pathname.startsWith("/api/system/health") ||
    pathname.startsWith("/api/system/db-health") ||
    pathname.startsWith("/api/sync/scheduler")
  ) {
    return cronLog
  }
  return log
}
