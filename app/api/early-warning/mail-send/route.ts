/**
 * GET  /api/early-warning/mail-send?siteCode= — 预览该站收件人
 * POST /api/early-warning/mail-send — 手动发送单条预警邮件
 */

import { NextRequest, NextResponse } from "next/server"
import { requireSession, requirePermission } from "@/lib/auth/middleware"
import { withApiLogMethods } from "@/lib/logging/with-api-log"
import { log } from "@/lib/logging/logger"
import {
  listRecipientDetails,
  sendManualEarlyWarningMail,
} from "@/lib/early-warning/mail-notify"
import { getMailChannelStatus } from "@/lib/mail/smtp"

type RouteCtx = { params?: Promise<unknown> }

async function getHandler(req: NextRequest, _ctx?: RouteCtx) {
  try {
    const session = await requireSession(req)
    requirePermission(session, "early_warning:read")
  } catch (e) {
    if (e instanceof NextResponse) return e
    return NextResponse.json({ code: 401, message: "unauthorized" }, { status: 401 })
  }

  const siteCode = req.nextUrl.searchParams.get("siteCode")?.trim() || ""
  if (!siteCode) {
    return NextResponse.json({ code: 400, message: "siteCode required" }, { status: 400 })
  }

  try {
    const recipients = await listRecipientDetails(siteCode)
    const channel = getMailChannelStatus()
    return NextResponse.json({
      code: 0,
      message: "ok",
      data: {
        siteCode,
        recipients: recipients.map((r) => ({
          accountId: r.accountId,
          username: r.username,
          displayName: r.displayName,
          email: r.email,
          label: `${r.displayName || r.username}（${r.email}）`,
        })),
        mailChannelConfigured: channel.configured,
        mailDryRun: channel.dryRun,
      },
    })
  } catch (e) {
    log.error("early_warning.mail_send_preview_failed", {
      siteCode,
      error: e instanceof Error ? e.message : String(e),
    })
    return NextResponse.json(
      { code: 500, message: "未知异常", error: "UNKNOWN_EXCEPTION" },
      { status: 500 },
    )
  }
}

async function postHandler(req: NextRequest, _ctx?: RouteCtx) {
  let session
  try {
    session = await requireSession(req)
    requirePermission(session, "platform:operate")
  } catch (e) {
    if (e instanceof NextResponse) return e
    return NextResponse.json({ code: 401, message: "unauthorized" }, { status: 401 })
  }

  let body: { siteCode?: unknown; sourceRecordId?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ code: 400, message: "invalid json" }, { status: 400 })
  }

  const siteCode = typeof body.siteCode === "string" ? body.siteCode.trim() : ""
  const sourceRecordId =
    typeof body.sourceRecordId === "string" ? body.sourceRecordId.trim() : ""
  if (!siteCode || !sourceRecordId) {
    return NextResponse.json(
      { code: 400, message: "siteCode 与 sourceRecordId 必填" },
      { status: 400 },
    )
  }

  try {
    const result = await sendManualEarlyWarningMail({ siteCode, sourceRecordId })
    log.info("early_warning.mail_manual_ok", {
      siteCode,
      sourceRecordId,
      actor: session.username,
      recipients: result.recipients.length,
      dryRun: result.dryRun,
    })
    return NextResponse.json({
      code: 0,
      message: result.dryRun ? "已记录（调试模式，未实际投递）" : "邮件提醒已提交发送",
      data: {
        dryRun: result.dryRun,
        messageId: result.messageId,
        recipients: result.recipients.map((r) => ({
          username: r.username,
          displayName: r.displayName,
          email: r.email,
          label: `${r.displayName || r.username}（${r.email}）`,
        })),
      },
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    log.error("early_warning.mail_manual_failed", {
      siteCode,
      sourceRecordId,
      error: msg,
      actor: session.username,
    })
    return NextResponse.json(
      { code: 400, message: msg, error: msg },
      { status: 400 },
    )
  }
}

export const { GET, POST } = withApiLogMethods({
  GET: getHandler,
  POST: postHandler,
})
