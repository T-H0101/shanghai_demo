/**
 * 总控 → 站点近期限免登 ticket（与 MultimediumNw modules/crypto-util.js 算法对齐）
 * AES-256-GCM + Base64URL；payload 含 username / siteCode / returnUrl / iat
 */

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"
import { getAppConfig } from "@/lib/config/app-config"
import { publicAbsoluteUrl, type OriginRequest } from "@/lib/http/public-origin"

const DEFAULT_TTL_SECONDS = 3600

function toBase64Url(str: string): string {
  return str.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function fromBase64Url(str: string): string {
  let s = str.replace(/-/g, "+").replace(/_/g, "/")
  while (s.length % 4) s += "="
  return s
}

function siteSsoSecret(): string {
  return getAppConfig().site.ssoSecret.trim()
}

function secretKeyBuffer(): Buffer {
  const hex = siteSsoSecret()
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error(
      "config.json site.ssoSecret 必须是 64 位 hex（32 字节），与 Megafile unifiedDiscSso.secretKey 一致",
    )
  }
  return Buffer.from(hex, "hex")
}

export interface SiteSsoTicketPayload {
  username: string
  siteCode: string
  returnUrl: string
  /** 站点落地路径（相对路径，如 /early-warning-list 或 /#/early-warning-list） */
  redirect?: string
  iat: number
  jti?: string
}

/**
 * 规范化 SSO 落地路径，拒绝外链 / 协议相对 URL。
 * 站点 UI 多为 hash 路由：纯路径 /foo 会规范为 /#/foo，便于 NW consume 拼 ?token=。
 */
export function normalizeSiteSsoRedirect(raw: string | null | undefined): string | undefined {
  if (raw == null) return undefined
  let path = String(raw).trim()
  if (!path) return undefined
  try {
    path = decodeURIComponent(path)
  } catch {
    return undefined
  }
  path = path.trim()
  if (!path.startsWith("/") || path.startsWith("//")) return undefined
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(path)) return undefined
  if (path.length > 200) return undefined
  if (!/^\/[#/?A-Za-z0-9_\-.%=&]*$/.test(path)) return undefined
  if (path === "/" || path === "/#/" || path === "/#") return undefined
  if (path.startsWith("/#/")) return path
  if (path.startsWith("/#")) return `/#/${path.slice(2)}`
  return `/#${path}`
}

export function encryptSiteSsoTicket(
  data: Omit<SiteSsoTicketPayload, "iat"> & { iat?: number },
): string {
  const key = secretKeyBuffer()
  const enhanced = JSON.stringify({
    username: data.username,
    siteCode: data.siteCode,
    returnUrl: data.returnUrl,
    redirect: data.redirect,
    jti: data.jti ?? randomBytes(8).toString("hex"),
    iat: data.iat ?? Date.now(),
  })
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  let encrypted = cipher.update(enhanced, "utf8", "hex")
  encrypted += cipher.final("hex")
  const authTag = cipher.getAuthTag().toString("hex")
  const rawPayload = `${iv.toString("hex")}.${encrypted}.${authTag}`
  return toBase64Url(Buffer.from(rawPayload).toString("base64"))
}

export function decryptSiteSsoTicket(
  ticket: string,
  ttlSeconds = DEFAULT_TTL_SECONDS,
): SiteSsoTicketPayload | null {
  try {
    const key = secretKeyBuffer()
    const rawStr = Buffer.from(fromBase64Url(ticket), "base64").toString("utf8")
    const [ivHex, encryptedHex, authTagHex] = rawStr.split(".")
    if (!ivHex || !encryptedHex || !authTagHex) return null
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(ivHex, "hex"),
    )
    decipher.setAuthTag(Buffer.from(authTagHex, "hex"))
    let decrypted = decipher.update(encryptedHex, "hex", "utf8")
    decrypted += decipher.final("utf8")
    const data = JSON.parse(decrypted) as SiteSsoTicketPayload
    if (!data.username || !data.siteCode) return null
    if (Date.now() - Number(data.iat) > ttlSeconds * 1000) return null
    return data
  } catch {
    return null
  }
}

export function buildSiteJumpUrl(input: {
  host: string
  port: number
  ticket: string
  https?: boolean
}): string {
  const scheme = input.https ? "https" : "http"
  const path = "/unified-sso/consume"
  const consumePath = path.startsWith("/") ? path : `/${path}`
  return `${scheme}://${input.host}:${input.port}${consumePath}?ticket=${encodeURIComponent(input.ticket)}`
}

/** 退出回跳总控 /sites：与登录/OIDC 共用对外 Origin。 */
export function resolveCentralPortalSitesUrl(req?: OriginRequest): string {
  return publicAbsoluteUrl("/sites", req)
}

export function isSiteSsoSecretConfigured(): boolean {
  return /^[0-9a-fA-F]{64}$/.test(siteSsoSecret())
}
