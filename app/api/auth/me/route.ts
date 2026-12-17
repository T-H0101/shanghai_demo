import { NextRequest, NextResponse } from "next/server"
import { AUTH_COOKIE, sessionFromRequest } from "@/lib/auth/server"
import { verifyJwt } from "@/lib/auth/jwt"
import { withApiLog } from "@/lib/logging/with-api-log"

async function getHandler(request: NextRequest) {
  const user = await sessionFromRequest(request)
  if (!user) {
    return NextResponse.json(
      { code: "AUTH_UNAUTHENTICATED", message: "unauthenticated" },
      { status: 401 },
    )
  }

  const raw = request.cookies.get(AUTH_COOKIE)?.value
  const payload = raw ? verifyJwt(raw) : null
  const expiresAt = payload?.exp ? payload.exp * 1000 : null
  const expiresInSeconds =
    payload?.exp != null ? Math.max(0, payload.exp - Math.floor(Date.now() / 1000)) : null

  return NextResponse.json({
    code: 200,
    message: "ok",
    data: {
      user,
      permissions: user.permissions,
      expiresAt,
      expiresInSeconds,
    },
  })
}

export const GET = withApiLog(getHandler)
