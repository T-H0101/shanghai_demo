/**
 * GET /api/tasks/es-status
 * 仅返回 OpenSearch 是否已配置（读 config），不查任务、不查索引数据。
 */

import { NextRequest, NextResponse } from "next/server"
import { requireSession, requirePermission } from "@/lib/auth/middleware"
import { isEsConfigured } from "@/lib/search/es-client"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  try {
    const session = await requireSession(request)
    requirePermission(session, "tasks:read")
  } catch (e) {
    if (e instanceof NextResponse) return e
    return NextResponse.json({ esConfigured: false }, { status: 401 })
  }

  return NextResponse.json(
    { esConfigured: isEsConfigured() },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  )
}
