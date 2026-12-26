/**
 * GET /api/search/restore-file/records
 * 单文件回迁历史记录，按页返回。
 */

import { NextRequest, NextResponse } from "next/server"
import { getVisibleSites } from "@/lib/auth/middleware"
import { withApiLog } from "@/lib/logging/with-api-log"
import { requireSearchSession } from "@/lib/search/search-site-scope"
import {
  listRestoreFileRecords,
  serializeRestoreFileRecord,
} from "@/lib/control/restore-file-records"

async function getHandler(request: NextRequest) {
  try {
    const session = await requireSearchSession(request)
    const page = Math.max(1, Number(request.nextUrl.searchParams.get("page") ?? 1) || 1)
    const pageSize = Math.min(
      50,
      Math.max(1, Number(request.nextUrl.searchParams.get("pageSize") ?? 20) || 20),
    )
    const listed = await listRestoreFileRecords({
      limit: pageSize,
      offset: (page - 1) * pageSize,
      accessibleSites: getVisibleSites(session),
    })
    const items = []
    for (const row of listed.items) {
      items.push(await serializeRestoreFileRecord(row))
    }
    return NextResponse.json({
      code: 0,
      data: {
        items,
        total: listed.total,
        page,
        pageSize,
      },
      message: "回迁记录",
    })
  } catch (error) {
    if (error instanceof NextResponse) return error
    return NextResponse.json(
      {
        code: 1,
        error: error instanceof Error ? error.message : "restore_file_records_failed",
      },
      { status: 500 },
    )
  }
}

export const GET = withApiLog(getHandler)
