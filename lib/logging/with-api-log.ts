/**
 * API Route 统一日志包装：请求耗时 + 未捕获异常。
 * sync 推送走 logger，定时/健康走 cronLog，其余走 log。
 *
 * 导出类型必须符合 Next 生成的 validator：
 *   (request, context: { params: Promise<...> }) => Response
 */

import { NextRequest, NextResponse } from "next/server"
import { maybeAttachSlidSessionCookie } from "@/lib/auth/slide-session"
import {
  cronLog,
  log,
  logger,
  loggerForPath,
  type LogChannel,
  type Logger,
} from "@/lib/logging/logger"

/** 与 Next `.next/types/validator.ts` 对齐 */
type AppRouteContext = { params: Promise<any> }

type AppRouteHandler = (
  request: NextRequest,
  context: AppRouteContext,
) => Promise<Response | void> | Response | void

/** 业务 handler 可只收 request */
type AnyRouteHandler = (
  request: NextRequest,
  context?: AppRouteContext,
) => Promise<Response | void> | Response | void

function loggerOf(pathname: string, forced?: LogChannel): Logger {
  if (forced === "sync") return logger
  if (forced === "cron") return cronLog
  if (forced === "app") return log
  return loggerForPath(pathname)
}

export function withApiLog(
  handler: AnyRouteHandler,
  forcedChannel?: LogChannel,
): AppRouteHandler {
  return async (request, context) => {
    const started = Date.now()
    const method = request.method
    const pathname = request.nextUrl.pathname
    const routeLog = loggerOf(pathname, forcedChannel)
    const siteCode =
      request.headers.get("x-site-code") ||
      request.nextUrl.searchParams.get("siteCode") ||
      undefined

    try {
      const response = await handler(request, context)
      if (!response) {
        routeLog.error("api.empty_response", { method, path: pathname })
        return NextResponse.json(
          { code: 500, message: "未知异常", error: "UNKNOWN_EXCEPTION" },
          { status: 500 },
        )
      }
      const ms = Date.now() - started
      const status = response.status
      const meta = { method, path: pathname, status, ms, siteCode: siteCode || undefined }
      if (status >= 500) routeLog.error("api", meta)
      else if (status >= 400) routeLog.info("api", meta)
      else routeLog.debug("api", meta)
      // 已登录业务请求：剩余寿命不足一半时重签 cookie（排除 sync/auth 特例）
      if (forcedChannel === "sync") return response
      return maybeAttachSlidSessionCookie(request, response)
    } catch (err) {
      const ms = Date.now() - started
      routeLog.error("api.unhandled", {
        method,
        path: pathname,
        ms,
        siteCode: siteCode || undefined,
        error: err instanceof Error ? err.message : String(err),
        stack: err instanceof Error ? err.stack?.slice(0, 2000) : undefined,
      })
      return NextResponse.json(
        { code: 500, message: "未知异常", error: "UNKNOWN_EXCEPTION" },
        { status: 500 },
      )
    }
  }
}

/** 包装同一文件内多个 method export */
export function withApiLogMethods<T extends Record<string, AnyRouteHandler>>(
  handlers: T,
  forcedChannel?: LogChannel,
): { [K in keyof T]: AppRouteHandler } {
  const out = {} as { [K in keyof T]: AppRouteHandler }
  for (const key of Object.keys(handlers) as Array<keyof T>) {
    out[key] = withApiLog(handlers[key], forcedChannel)
  }
  return out
}
