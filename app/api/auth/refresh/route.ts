/**
 * POST /api/auth/refresh
 * 滑动续期：当前会话仍有效则重签 JWT 并刷新 cookie。
 */

import { NextRequest, NextResponse } from "next/server"
import { getSessionTtlSeconds } from "@/lib/auth/jwt"
import { refreshSessionToken, setSessionCookie } from "@/lib/auth/server"
import { withApiLog } from "@/lib/logging/with-api-log"

async function postHandler(request: NextRequest) {
  const result = await refreshSessionToken(request)
  if (!result.ok) {
    return NextResponse.json(
      { code: "AUTH_UNAUTHENTICATED", message: "unauthenticated" },
      { status: 401 },
    )
  }

  const expiresInSeconds = getSessionTtlSeconds()
  const response = NextResponse.json({
    code: 200,
    message: "refreshed",
    data: {
      provider: result.user.provider,
      expiresInSeconds,
    },
  })
  setSessionCookie(response, result.token, request)
  return response
}

export const POST = withApiLog(postHandler)
