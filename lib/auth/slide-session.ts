/**
 * API 滑动续期：已登录且剩余寿命不足 TTL 一半时重签 cookie。
 * 只验 JWT、不查库；由 withApiLog 统一挂到响应上。
 */

import { NextRequest, NextResponse } from "next/server"
import { AUTH_COOKIE, setSessionCookie } from "@/lib/auth/server"
import {
  createJwt,
  getSessionTtlSeconds,
  verifyJwt,
} from "@/lib/auth/jwt"

const EXCLUDE_PREFIXES = [
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/refresh",
  "/api/auth/session",
  "/api/auth/sso/",
  "/api/auth/available-sites",
  "/api/sync/push",
  "/api/sync/package",
  "/api/site-control/",
  "/api/site-agent/",
]

function pathExcluded(pathname: string): boolean {
  for (const p of EXCLUDE_PREFIXES) {
    if (pathname === p || pathname.startsWith(p)) return true
  }
  return false
}

/**
 * 若请求带有效会话且进入后半段寿命，则在响应上 Set-Cookie 新 JWT。
 * 失败/跳过时原样返回 response。
 */
export function maybeAttachSlidSessionCookie(
  request: NextRequest,
  response: Response,
): Response {
  try {
    if (response.status >= 400) return response

    const pathname = request.nextUrl.pathname
    if (!pathname.startsWith("/api/") || pathExcluded(pathname)) return response

    const raw = request.cookies.get(AUTH_COOKIE)?.value
    if (!raw) return response

    const payload = verifyJwt(raw)
    if (!payload) return response

    const ttl = getSessionTtlSeconds()
    const now = Math.floor(Date.now() / 1000)
    const remaining = payload.exp - now
    // 仍处前半段寿命：不重签，减少写 cookie
    if (remaining > Math.floor(ttl / 2)) return response

    const token = createJwt({
      sub: payload.sub,
      username: payload.username,
      role: payload.role,
      siteCode: payload.siteCode,
    })

    const nextRes =
      response instanceof NextResponse
        ? response
        : new NextResponse(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers: response.headers,
          })

    setSessionCookie(nextRes, token, request)
    return nextRes
  } catch {
    return response
  }
}
