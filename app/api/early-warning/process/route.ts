/**
 * POST /api/early-warning/process
 * 总控处理登记（主要用于站点离线 type=3；也可写状态+反馈）
 */

import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "node:crypto"
import { query } from "@/lib/db"
import { requireSession, requirePermission } from "@/lib/auth/middleware"
import { withApiLog } from "@/lib/logging/with-api-log"
import {
  EARLY_WARNING_TYPE_SITE_HEALTH,
  PLATFORM_EARLY_WARNING_FEEDBACK_SOURCE_TABLE,
} from "@/lib/early-warning/display"
import { log } from "@/lib/logging/logger"

async function postHandler(req: NextRequest) {
  let session
  try {
    session = await requireSession(req)
    requirePermission(session, "platform:operate")
  } catch (e) {
    if (e instanceof NextResponse) return e
    return NextResponse.json({ code: 401, message: "unauthorized" }, { status: 401 })
  }

  let body: {
    siteCode?: unknown
    sourceRecordId?: unknown
    status?: unknown
    content?: unknown
  }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ code: 400, message: "invalid json" }, { status: 400 })
  }

  const siteCode = String(body.siteCode ?? "").trim()
  const sourceRecordId = String(body.sourceRecordId ?? "").trim()
  const status = Number(body.status)
  const content = String(body.content ?? "").trim()

  if (!siteCode || !sourceRecordId) {
    return NextResponse.json(
      { code: 400, message: "siteCode / sourceRecordId 必填" },
      { status: 400 },
    )
  }
  if (![0, 1, 2].includes(status)) {
    return NextResponse.json({ code: 400, message: "status 须为 0/1/2" }, { status: 400 })
  }
  if (!content) {
    return NextResponse.json({ code: 400, message: "请填写处理说明" }, { status: 400 })
  }

  try {
    const warn = await query<{ warning_type: string | null }>(
      `SELECT warning_type FROM unified_early_warnings
       WHERE source_site_id = $1 AND source_record_id = $2
       LIMIT 1`,
      [siteCode, sourceRecordId],
    )
    if (!warn.rows[0]) {
      return NextResponse.json({ code: 404, message: "预警不存在" }, { status: 404 })
    }
    const typeNum = Number(warn.rows[0].warning_type)
    if (typeNum !== EARLY_WARNING_TYPE_SITE_HEALTH) {
      return NextResponse.json(
        {
          code: 400,
          message: "仅支持总控站点设备离线预警的处理登记；站点设备同步预警请到站点设备处理",
        },
        { status: 400 },
      )
    }

    await query(
      `UPDATE unified_early_warnings
       SET status = $1::smallint,
           resolved_at = CASE WHEN $1::smallint = 2 THEN NOW() ELSE resolved_at END,
           synced_at = NOW()
       WHERE source_site_id = $2 AND source_record_id = $3`,
      [status, siteCode, sourceRecordId],
    )

    const fbId = `pfb:${randomUUID()}`
    await query(
      `INSERT INTO unified_early_warning_feedbacks (
         source_site_id, source_table, source_record_id, synced_at,
         feedback_text, feedback_at, user_name, raw_data
       ) VALUES (
         $1, $2, $3, NOW(),
         $4, NOW(), $5, $6::jsonb
       )`,
      [
        siteCode,
        PLATFORM_EARLY_WARNING_FEEDBACK_SOURCE_TABLE,
        fbId,
        content,
        session.username,
        JSON.stringify({
          origin: "platform",
          warning_source_record_id: sourceRecordId,
          status,
        }),
      ],
    )

    log.info("early_warning.platform_process", {
      site: siteCode,
      recordId: sourceRecordId,
      status,
      actor: session.username,
    })

    return NextResponse.json({
      code: 0,
      message: "ok",
      data: { status, feedbackId: fbId },
    })
  } catch (e) {
    log.error("early_warning.process_failed", {
      error: e instanceof Error ? e.message : String(e),
    })
    return NextResponse.json(
      { code: 500, message: "未知异常", error: "UNKNOWN_EXCEPTION" },
      { status: 500 },
    )
  }
}

export const POST = withApiLog(postHandler)
