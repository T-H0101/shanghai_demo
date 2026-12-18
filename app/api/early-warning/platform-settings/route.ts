/**
 * GET/PUT /api/early-warning/platform-settings
 * 总控预警配置（站点离线等可扩展类型 + 全局升级策略）
 */

import { NextRequest, NextResponse } from "next/server"
import { query } from "@/lib/db"
import { requireSession, requirePermission } from "@/lib/auth/middleware"
import { withApiLogMethods } from "@/lib/logging/with-api-log"
import { log } from "@/lib/logging/logger"

type RouteCtx = { params?: Promise<unknown> }

type PlatformRow = {
  health_enabled: boolean
  health_probe_interval_seconds: number
  escalate_enabled: boolean | null
  escalate_interval_hours: number | null
  escalate_to_error_hours: number | null
}

async function getHandler(req: NextRequest, _ctx?: RouteCtx) {
  try {
    const session = await requireSession(req)
    requirePermission(session, "early_warning:read")
  } catch (e) {
    if (e instanceof NextResponse) return e
    return NextResponse.json({ code: 401, message: "unauthorized" }, { status: 401 })
  }

  try {
    const res = await query<PlatformRow>(
      `SELECT health_enabled, health_probe_interval_seconds,
              escalate_enabled, escalate_interval_hours, escalate_to_error_hours
       FROM early_warning_platform_settings WHERE id = 1`,
    )
    const row = res.rows[0]
    const escalateInterval =
      row?.escalate_interval_hours != null && Number(row.escalate_interval_hours) > 0
        ? Number(row.escalate_interval_hours)
        : row?.escalate_to_error_hours != null && Number(row.escalate_to_error_hours) > 0
          ? Number(row.escalate_to_error_hours)
          : 24

    return NextResponse.json({
      code: 0,
      message: "ok",
      data: {
        healthEnabled: row?.health_enabled !== false,
        healthProbeIntervalSeconds: row?.health_probe_interval_seconds ?? 300,
        escalateEnabled: row?.escalate_enabled !== false,
        escalateIntervalHours: escalateInterval,
      },
    })
  } catch (e) {
    log.error("early_warning.platform_settings_get_failed", {
      error: e instanceof Error ? e.message : String(e),
    })
    return NextResponse.json(
      { code: 500, message: "未知异常", error: "UNKNOWN_EXCEPTION" },
      { status: 500 },
    )
  }
}

async function putHandler(req: NextRequest, _ctx?: RouteCtx) {
  try {
    const session = await requireSession(req)
    requirePermission(session, "platform:operate")
  } catch (e) {
    if (e instanceof NextResponse) return e
    return NextResponse.json({ code: 401, message: "unauthorized" }, { status: 401 })
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ code: 400, message: "invalid json" }, { status: 400 })
  }

  try {
    const updates: string[] = []
    const values: unknown[] = []
    let idx = 1

    if (typeof body.healthEnabled === "boolean") {
      updates.push(`health_enabled = $${idx++}`)
      values.push(body.healthEnabled)
    }
    if (body.healthProbeIntervalSeconds !== undefined) {
      const n = Number(body.healthProbeIntervalSeconds)
      if (!Number.isInteger(n) || n < 60 || n > 86400) {
        return NextResponse.json(
          { code: 400, message: "healthProbeIntervalSeconds 须为 60..86400" },
          { status: 400 },
        )
      }
      updates.push(`health_probe_interval_seconds = $${idx++}`)
      values.push(n)
    }
    if (typeof body.escalateEnabled === "boolean") {
      updates.push(`escalate_enabled = $${idx++}`)
      values.push(body.escalateEnabled)
    }
    if (body.escalateIntervalHours !== undefined) {
      const n = Number(body.escalateIntervalHours)
      if (!Number.isInteger(n) || n < 1 || n > 8760) {
        return NextResponse.json(
          { code: 400, message: "escalateIntervalHours 须为 1..8760" },
          { status: 400 },
        )
      }
      updates.push(`escalate_interval_hours = $${idx++}`)
      values.push(n)
    }

    if (updates.length === 0) {
      return NextResponse.json({ code: 400, message: "无更新字段" }, { status: 400 })
    }
    updates.push(`updated_at = NOW()`)
    await query(
      `UPDATE early_warning_platform_settings SET ${updates.join(", ")} WHERE id = 1`,
      values,
    )

    // 保存后立即按新开关/间隔生效（对齐业务 schedule 停启体验）
    const healthTouched =
      typeof body.healthEnabled === "boolean" ||
      body.healthProbeIntervalSeconds !== undefined
    const escalateTouched =
      typeof body.escalateEnabled === "boolean" ||
      body.escalateIntervalHours !== undefined
    if (healthTouched) {
      const { kickSiteHealthScheduler } = await import("@/lib/early-warning/site-health")
      kickSiteHealthScheduler()
    }
    if (escalateTouched) {
      const { kickEarlyWarningEscalateScheduler } = await import(
        "@/lib/early-warning/escalate"
      )
      kickEarlyWarningEscalateScheduler()
    }

    return NextResponse.json({ code: 0, message: "ok", data: {} })
  } catch (e) {
    log.error("early_warning.platform_settings_put_failed", {
      error: e instanceof Error ? e.message : String(e),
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
