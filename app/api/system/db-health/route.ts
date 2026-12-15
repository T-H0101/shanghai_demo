/**
 * 数据库健康检查接口
 * GET /api/system/db-health
 *
 * Sprint 2B.0 - 验证 PostgreSQL 连接
 */

import { NextRequest, NextResponse } from "next/server"
import { checkDbHealth } from "@/lib/db"
import { withApiLog } from "@/lib/logging/with-api-log"
import { cronLog } from "@/lib/logging/logger"

export const dynamic = "force-dynamic"

async function getHandler(_request: NextRequest) {
  const health = await checkDbHealth()

  const response = {
    service: "db-health",
    timestamp: new Date().toISOString(),
    database: {
      status: health.status,
      connected: health.connected,
      latencyMs: health.latencyMs,
      pool: health.poolStats,
      error: health.error,
    },
  }

  const statusCode = health.status === "healthy" ? 200 : 503
  const dbMeta = {
    status: health.status,
    connected: health.connected,
    latencyMs: health.latencyMs,
    error: health.error ?? undefined,
  }
  if (statusCode === 200) cronLog.debug("db_health", dbMeta)
  else cronLog.error("db_health", dbMeta)

  return NextResponse.json(response, { status: statusCode })
}

export const GET = withApiLog(getHandler, "cron")
