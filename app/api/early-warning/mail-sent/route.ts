/**
 * GET /api/early-warning/mail-sent
 * 查询发送台账状态（按站点或单条预警）
 */

import { NextRequest, NextResponse } from "next/server"
import { query } from "@/lib/db"
import { requireSession, requirePermission } from "@/lib/auth/middleware"
import { withApiLog } from "@/lib/logging/with-api-log"
import { log } from "@/lib/logging/logger"

async function getHandler(req: NextRequest) {
  try {
    const session = await requireSession(req)
    requirePermission(session, "early_warning:read")
  } catch (e) {
    if (e instanceof NextResponse) return e
    return NextResponse.json({ code: 401, message: "unauthorized" }, { status: 401 })
  }

  const siteCode = req.nextUrl.searchParams.get("siteCode")?.trim() || ""
  const sourceRecordId = req.nextUrl.searchParams.get("sourceRecordId")?.trim() || ""
  const limitRaw = Number(req.nextUrl.searchParams.get("limit") || 100)
  const limit = Number.isFinite(limitRaw) ? Math.min(500, Math.max(1, Math.floor(limitRaw))) : 100

  try {
    const params: unknown[] = []
    const clauses: string[] = []
    if (siteCode) {
      params.push(siteCode)
      clauses.push(`source_site_id = $${params.length}`)
    }
    if (sourceRecordId) {
      params.push(sourceRecordId)
      clauses.push(`source_record_id = $${params.length}`)
    }
    params.push(limit)
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : ""

    const res = await query<{
      source_site_id: string
      source_record_id: string
      status: string
      sent_at: string | null
      attempt_count: number
      last_error: string | null
      next_retry_at: string | null
      recipients_snapshot: unknown
      updated_at: string | null
    }>(
      `SELECT source_site_id, source_record_id, status,
              sent_at::text, attempt_count, last_error,
              next_retry_at::text, recipients_snapshot, updated_at::text
       FROM early_warning_mail_sent
       ${where}
       ORDER BY updated_at DESC NULLS LAST
       LIMIT $${params.length}`,
      params,
    )

    return NextResponse.json({
      code: 0,
      message: "ok",
      data: {
        items: res.rows.map((r) => ({
          sourceSiteId: r.source_site_id,
          sourceRecordId: r.source_record_id,
          status: r.status,
          sentAt: r.sent_at,
          attemptCount: r.attempt_count,
          lastError: r.last_error,
          nextRetryAt: r.next_retry_at,
          recipientsSnapshot: r.recipients_snapshot,
          updatedAt: r.updated_at,
        })),
      },
    })
  } catch (e) {
    log.error("early_warning.mail_sent_get_failed", {
      error: e instanceof Error ? e.message : String(e),
    })
    return NextResponse.json(
      { code: 500, message: "未知异常", error: "UNKNOWN_EXCEPTION" },
      { status: 500 },
    )
  }
}

export const GET = withApiLog(getHandler)
