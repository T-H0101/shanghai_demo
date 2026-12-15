/**
 * 系统健康检查接口
 * GET /api/system/health
 *
 * 不依赖数据库的基础健康检查
 */

import { NextResponse } from "next/server"
import { withApiLog } from "@/lib/logging/with-api-log"
import { cronLog } from "@/lib/logging/logger"

export const dynamic = "force-dynamic"

async function getHandler() {
  const memoryMb = process.memoryUsage().heapUsed / 1024 / 1024
  const memoryStatus = memoryMb < 500 ? "ok" : "warning"
  const response = {
    service: "optical-disc-management",
    status: "ok",
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || "1.0.0",
    uptime: process.uptime(),
    checks: {
      api: "ok",
      memory: memoryStatus,
    },
  }

  const healthMeta = {
    uptime: response.uptime,
    memoryMb: Math.round(memoryMb),
    memory: memoryStatus,
  }
  if (memoryStatus === "ok") cronLog.debug("system_health", healthMeta)
  else cronLog.info("system_health", healthMeta)

  return NextResponse.json(response)
}

export const GET = withApiLog(getHandler, "cron")
