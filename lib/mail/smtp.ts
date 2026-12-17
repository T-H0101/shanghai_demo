/**
 * 标准 SMTP 发送（nodemailer）
 * 通道配置仅来自 config.json → mail
 */

import nodemailer from "nodemailer"
import type SMTPTransport from "nodemailer/lib/smtp-transport"
import { getAppConfig } from "@/lib/config/app-config"
import { cronLog } from "@/lib/logging/logger"

export type MailSecureMode = "ssl" | "starttls" | "plain"

export interface SendMailInput {
  to: string[]
  subject: string
  text: string
  html?: string
}

export interface MailChannelStatus {
  configured: boolean
  dryRun: boolean
  missing: string[]
  host: string
  port: number
  secureMode: MailSecureMode
  fromAddress: string
  fromName: string
  hasAuth: boolean
}

export function getMailChannelStatus(): MailChannelStatus {
  const mail = getAppConfig().mail
  const missing: string[] = []
  if (!mail.dryRun) {
    if (!mail.smtp.host) missing.push("mail.smtp.host")
    if (!mail.smtp.port) missing.push("mail.smtp.port")
    if (!mail.from.address) missing.push("mail.from.address")
  } else if (!mail.from.address) {
    // dryRun 仍需要 From 便于日志可读；缺省可用占位
  }

  const configured =
    mail.dryRun ||
    Boolean(mail.smtp.host && mail.smtp.port >= 1 && mail.from.address)

  return {
    configured,
    dryRun: mail.dryRun,
    missing,
    host: mail.smtp.host,
    port: mail.smtp.port,
    secureMode: mail.smtp.secureMode,
    fromAddress: mail.from.address,
    fromName: mail.from.name,
    hasAuth: Boolean(mail.smtp.user),
  }
}

function buildTransportOptions(): SMTPTransport.Options {
  const { smtp } = getAppConfig().mail
  const secure = smtp.secureMode === "ssl"
  const options: SMTPTransport.Options = {
    host: smtp.host,
    port: smtp.port,
    secure,
    connectionTimeout: 20_000,
    greetingTimeout: 20_000,
    socketTimeout: 30_000,
  }
  if (smtp.secureMode === "starttls") {
    options.requireTLS = true
  }
  if (smtp.allowSelfSigned) {
    // 仅本地 Mailpit 等自签场景；生产勿开
    options.tls = { ...(options.tls || {}), rejectUnauthorized: false }
  }
  if (smtp.user) {
    options.auth = {
      user: smtp.user,
      pass: smtp.password,
    }
  }
  return options
}

function formatFrom(): string {
  const { from } = getAppConfig().mail
  const address = from.address || "noreply@localhost"
  if (from.name) return `${from.name} <${address}>`
  return address
}

/** 发送邮件；dryRun 时不连 SMTP，返回假 messageId */
export async function sendMail(input: SendMailInput): Promise<{ messageId: string; dryRun: boolean }> {
  const to = input.to.map((e) => e.trim()).filter(Boolean)
  if (to.length === 0) {
    throw new Error("收件人为空")
  }

  const status = getMailChannelStatus()
  const mail = getAppConfig().mail

  if (mail.dryRun) {
    const messageId = `dryrun-${Date.now()}`
    cronLog.info("mail.dry_run", {
      messageId,
      to,
      subject: input.subject,
      from: formatFrom(),
    })
    return { messageId, dryRun: true }
  }

  if (!status.configured) {
    throw new Error("邮件服务未就绪")
  }

  const transporter = nodemailer.createTransport(buildTransportOptions())
  try {
    const info = await transporter.sendMail({
      from: formatFrom(),
      to: to.join(", "),
      subject: input.subject,
      text: input.text,
      html: input.html,
    })
    return { messageId: String(info.messageId || `smtp-${Date.now()}`), dryRun: false }
  } finally {
    transporter.close()
  }
}
