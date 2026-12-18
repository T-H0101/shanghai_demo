/**
 * GET/PUT /api/early-warning/mail-settings
 * 业务开关 + 站点↔收件人；SMTP/From 仅 config.json
 */

import { NextRequest, NextResponse } from "next/server"
import { query } from "@/lib/db"
import { requireSession, requirePermission } from "@/lib/auth/middleware"
import { withApiLogMethods } from "@/lib/logging/with-api-log"
import { getMailChannelStatus } from "@/lib/mail/smtp"
import { seedBaselineForOpenWarnings } from "@/lib/early-warning/mail-notify"
import { log } from "@/lib/logging/logger"

type RouteCtx = { params?: Promise<unknown> }

async function getHandler(req: NextRequest, _ctx?: RouteCtx) {
  try {
    const session = await requireSession(req)
    requirePermission(session, "early_warning:read")
  } catch (e) {
    if (e instanceof NextResponse) return e
    return NextResponse.json({ code: 401, message: "unauthorized" }, { status: 401 })
  }

  try {
    const settingsRes = await query<{
      enabled: boolean
      enabled_at: string | null
      min_level: number | null
      notify_levels: unknown
      notify_types: unknown
      resend_on_level_upgrade: boolean
      scan_interval_seconds: number
      batch_size: number
    }>(
      `SELECT enabled, enabled_at::text, min_level,
              notify_levels, notify_types, resend_on_level_upgrade,
              scan_interval_seconds, batch_size
       FROM early_warning_mail_settings WHERE id = 1`,
    )
    const settings = settingsRes.rows[0] ?? {
      enabled: false,
      enabled_at: null,
      min_level: null,
      notify_levels: [0, 1, 2, 3],
      notify_types: [0, 1, 2, 3],
      resend_on_level_upgrade: true,
      scan_interval_seconds: 300,
      batch_size: 50,
    }

    const parseArr = (raw: unknown, fb: number[]) => {
      const a = Array.isArray(raw) ? raw : typeof raw === "string" ? JSON.parse(raw) : fb
      if (!Array.isArray(a)) return fb
      const out = a.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 3)
      return out.length ? [...new Set(out)].sort((x, y) => x - y) : fb
    }
    let notifyLevels = parseArr(settings.notify_levels, [0, 1, 2, 3])
    const notifyTypes = parseArr(settings.notify_types, [0, 1, 2, 3])
    if (
      settings.min_level != null &&
      JSON.stringify(settings.notify_levels) === JSON.stringify([0, 1, 2, 3])
    ) {
      const min = Number(settings.min_level)
      if (Number.isInteger(min)) notifyLevels = [0, 1, 2, 3].filter((n) => n >= min)
    }

    const recipRes = await query<{
      site_code: string
      account_id: string
      username: string
      display_name: string | null
      email: string | null
    }>(
      `SELECT r.site_code, r.account_id::text, a.username, a.display_name, a.email
       FROM early_warning_mail_recipients r
       JOIN auth_accounts a ON a.id = r.account_id
       ORDER BY r.site_code ASC, a.username ASC`,
    )

    const bySite = new Map<
      string,
      Array<{
        accountId: string
        username: string
        displayName: string | null
        email: string | null
      }>
    >()
    for (const row of recipRes.rows) {
      const list = bySite.get(row.site_code) ?? []
      list.push({
        accountId: row.account_id,
        username: row.username,
        displayName: row.display_name,
        email: row.email,
      })
      bySite.set(row.site_code, list)
    }

    const channel = getMailChannelStatus()

    return NextResponse.json({
      code: 0,
      message: "ok",
      data: {
        enabled: settings.enabled,
        enabledAt: settings.enabled_at,
        minLevel: settings.min_level,
        notifyLevels,
        notifyTypes,
        resendOnLevelUpgrade: settings.resend_on_level_upgrade !== false,
        scanIntervalSeconds: settings.scan_interval_seconds,
        batchSize: settings.batch_size,
        recipientsBySite: Object.fromEntries(bySite),
        mailChannelConfigured: channel.configured,
        mailDryRun: channel.dryRun,
      },
    })
  } catch (e) {
    log.error("early_warning.mail_settings_get_failed", {
      error: e instanceof Error ? e.message : String(e),
    })
    return NextResponse.json(
      { code: 500, message: "未知异常", error: "UNKNOWN_EXCEPTION" },
      { status: 500 },
    )
  }
}

async function putHandler(req: NextRequest, _ctx?: RouteCtx) {
  let session
  try {
    session = await requireSession(req)
    requirePermission(session, "platform:operate")
  } catch (e) {
    if (e instanceof NextResponse) return e
    return NextResponse.json({ code: 401, message: "unauthorized" }, { status: 401 })
  }

  let body: {
    enabled?: unknown
    minLevel?: unknown
    notifyLevels?: unknown
    notifyTypes?: unknown
    resendOnLevelUpgrade?: unknown
    scanIntervalSeconds?: unknown
    recipientsBySite?: unknown
  }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ code: 400, message: "invalid json" }, { status: 400 })
  }

  try {
    const before = await query<{ enabled: boolean }>(
      `SELECT enabled FROM early_warning_mail_settings WHERE id = 1`,
    )
    const wasEnabled = Boolean(before.rows[0]?.enabled)

    const updates: string[] = []
    const values: unknown[] = []
    let idx = 1

    let turningOn = false
    if (typeof body.enabled === "boolean") {
      updates.push(`enabled = $${idx}`)
      values.push(body.enabled)
      idx++
      if (body.enabled && !wasEnabled) {
        turningOn = true
        updates.push(`enabled_at = NOW()`)
      }
      if (!body.enabled) {
        updates.push(`enabled_at = NULL`)
      }
    }

    if (body.minLevel === null) {
      updates.push(`min_level = NULL`)
    } else if (body.minLevel !== undefined) {
      const n = Number(body.minLevel)
      if (!Number.isInteger(n) || n < 0 || n > 3) {
        return NextResponse.json({ code: 400, message: "minLevel 须为 0..3 或 null" }, { status: 400 })
      }
      updates.push(`min_level = $${idx}`)
      values.push(n)
      idx++
    }

    const parseBodyArr = (raw: unknown, field: string): number[] | NextResponse => {
      if (!Array.isArray(raw)) {
        return NextResponse.json({ code: 400, message: `${field} 须为数组` }, { status: 400 })
      }
      const out = raw
        .map((v) => Number(v))
        .filter((n) => Number.isInteger(n) && n >= 0 && n <= 3)
      if (out.length === 0) {
        return NextResponse.json(
          { code: 400, message: `${field} 至少勾选一项` },
          { status: 400 },
        )
      }
      return [...new Set(out)].sort((a, b) => a - b)
    }

    if (body.notifyLevels !== undefined) {
      const arr = parseBodyArr(body.notifyLevels, "notifyLevels")
      if (arr instanceof NextResponse) return arr
      updates.push(`notify_levels = $${idx}::jsonb`)
      values.push(JSON.stringify(arr))
      idx++
    }
    if (body.notifyTypes !== undefined) {
      const arr = parseBodyArr(body.notifyTypes, "notifyTypes")
      if (arr instanceof NextResponse) return arr
      updates.push(`notify_types = $${idx}::jsonb`)
      values.push(JSON.stringify(arr))
      idx++
    }
    if (typeof body.resendOnLevelUpgrade === "boolean") {
      updates.push(`resend_on_level_upgrade = $${idx}`)
      values.push(body.resendOnLevelUpgrade)
      idx++
    }

    if (body.scanIntervalSeconds !== undefined) {
      const n = Number(body.scanIntervalSeconds)
      if (!Number.isInteger(n) || n < 30 || n > 86400) {
        return NextResponse.json(
          { code: 400, message: "scanIntervalSeconds 须为 30..86400" },
          { status: 400 },
        )
      }
      updates.push(`scan_interval_seconds = $${idx}`)
      values.push(n)
      idx++
    }

    if (updates.length > 0) {
      updates.push(`updated_at = NOW()`)
      await query(
        `UPDATE early_warning_mail_settings SET ${updates.join(", ")} WHERE id = 1`,
        values,
      )
    }

    let baselineSeeded = 0
    if (turningOn) {
      baselineSeeded = await seedBaselineForOpenWarnings()
      log.info("early_warning.mail_baseline_seeded", {
        actor: session.username,
        baselineSeeded,
      })
    }

    if (body.recipientsBySite !== undefined) {
      if (
        body.recipientsBySite === null ||
        typeof body.recipientsBySite !== "object" ||
        Array.isArray(body.recipientsBySite)
      ) {
        return NextResponse.json(
          { code: 400, message: "recipientsBySite 须为 { siteCode: accountId[] }" },
          { status: 400 },
        )
      }

      const map = body.recipientsBySite as Record<string, unknown>
      await query(`DELETE FROM early_warning_mail_recipients`)

      for (const [siteCode, ids] of Object.entries(map)) {
        const code = String(siteCode || "").trim()
        if (!code || !Array.isArray(ids)) continue
        for (const rawId of ids) {
          const accountId = String(rawId || "").trim()
          if (!accountId) continue
          await query(
            `INSERT INTO early_warning_mail_recipients (site_code, account_id)
             SELECT $1, a.id
             FROM auth_accounts a
             WHERE a.id = $2::uuid
             ON CONFLICT (site_code, account_id) DO NOTHING`,
            [code, accountId],
          )
        }
      }
    }

    const mailScheduleTouched =
      typeof body.enabled === "boolean" || body.scanIntervalSeconds !== undefined
    if (mailScheduleTouched) {
      const { kickEarlyWarningMailScheduler } = await import(
        "@/lib/early-warning/mail-notify"
      )
      kickEarlyWarningMailScheduler()
    }

    return NextResponse.json({
      code: 0,
      message: "ok",
      data: {
        baselineSeeded,
        turningOn,
      },
    })
  } catch (e) {
    log.error("early_warning.mail_settings_put_failed", {
      error: e instanceof Error ? e.message : String(e),
      stack: e instanceof Error ? e.stack?.slice(0, 2000) : undefined,
    })
    return NextResponse.json(
      { code: 500, message: "未知异常", error: "UNKNOWN_EXCEPTION" },
      { status: 500 },
    )
  }
}

export const { GET, PUT } = withApiLogMethods({
  GET: getHandler,
  PUT: putHandler,
})
