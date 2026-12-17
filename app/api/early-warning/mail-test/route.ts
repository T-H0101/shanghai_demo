/**
 * POST /api/early-warning/mail-test
 * 发送测试邮件到指定地址或当前登录账号邮箱
 */

import { NextRequest, NextResponse } from "next/server"
import { requireSession, requirePermission } from "@/lib/auth/middleware"
import { withApiLog } from "@/lib/logging/with-api-log"
import { getMailChannelStatus, sendMail } from "@/lib/mail/smtp"
import { log } from "@/lib/logging/logger"
import { query } from "@/lib/db"

async function postHandler(req: NextRequest) {
  let session
  try {
    session = await requireSession(req)
    requirePermission(session, "platform:operate")
  } catch (e) {
    if (e instanceof NextResponse) return e
    return NextResponse.json({ code: 401, message: "unauthorized" }, { status: 401 })
  }

  let body: { to?: unknown } = {}
  try {
    body = await req.json()
  } catch {
    body = {}
  }

  const channel = getMailChannelStatus()
  if (!channel.configured && !channel.dryRun) {
    return NextResponse.json(
      {
        code: 400,
        message: `邮件通道未配置: ${(channel.missing.length ? channel.missing : ["mail"]).join(", ")}`,
      },
      { status: 400 },
    )
  }

  let to = typeof body.to === "string" ? body.to.trim() : ""
  if (!to && session.email) {
    to = String(session.email).trim()
  }
  if (!to && session.id) {
    const acc = await query<{ email: string | null }>(
      `SELECT email FROM auth_accounts WHERE id = $1::uuid LIMIT 1`,
      [session.id],
    )
    to = String(acc.rows[0]?.email ?? "").trim()
  }
  if (!to) {
    return NextResponse.json(
      { code: 400, message: "未提供收件人，且当前账号无邮箱" },
      { status: 400 },
    )
  }

  try {
    const result = await sendMail({
      to: [to],
      subject: "[总控] 站点预警邮件通道测试",
      text: [
        "这是一封总控站点预警邮件通道测试信。",
        `发送时间：${new Date().toISOString()}`,
        `操作人：${session.username}`,
        channel.dryRun ? "模式：dryRun（未真实连接 SMTP）" : "模式：真实 SMTP",
      ].join("\n"),
    })
    log.info("early_warning.mail_test_sent", {
      to,
      dryRun: result.dryRun,
      messageId: result.messageId,
      actor: session.username,
    })
    return NextResponse.json({
      code: 0,
      message: result.dryRun ? "dryRun 已记录（未连 SMTP）" : "测试邮件已提交发送",
      data: { to, dryRun: result.dryRun, messageId: result.messageId },
    })
  } catch (e) {
    log.error("early_warning.mail_test_failed", {
      to,
      error: e instanceof Error ? e.message : String(e),
    })
    return NextResponse.json(
      {
        code: 500,
        message: "测试邮件发送失败",
        error: e instanceof Error ? e.message : String(e),
      },
      { status: 500 },
    )
  }
}

export const POST = withApiLog(postHandler)
