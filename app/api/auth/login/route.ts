import { NextRequest, NextResponse } from "next/server"
import { loginWithPassword, setSessionCookie } from "@/lib/auth/server"
import { withApiLog } from "@/lib/logging/with-api-log"
import { log } from "@/lib/logging/logger"

async function postHandler(request: NextRequest) {
  let body: { username?: string; password?: string; siteCode?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ code: "AUTH_BAD_JSON", message: "invalid json" }, { status: 400 })
  }

  const result = await loginWithPassword({
    username: body.username ?? "",
    password: body.password ?? "",
    siteCode: body.siteCode ?? "",
    request,
  })

  if (!result.ok) {
    log.info("auth.login_failed", {
      username: body.username ?? "",
      siteCode: body.siteCode || undefined,
      code: result.code,
    })
    return NextResponse.json({ code: result.code, message: result.message }, { status: result.status })
  }

  log.info("auth.login_ok", {
    username: result.user.username,
    siteCode: body.siteCode || undefined,
    provider: result.user.provider,
  })

  const response = NextResponse.json({
    code: 200,
    message: "authenticated",
    data: {
      provider: result.user.provider,
      user: result.user,
      permissions: result.user.permissions,
    },
  })
  setSessionCookie(response, result.token, request)
  return response
}

export const POST = withApiLog(postHandler)
