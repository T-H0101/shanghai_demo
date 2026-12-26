/**
 * GET /api/search/folder-files/summary
 * 完整文件夹树汇总：count + 盘笼聚合，不把全部文件读进内存
 */

import { NextRequest, NextResponse } from "next/server"
import { requireSiteAccess } from "@/lib/auth/middleware"
import { withApiLog } from "@/lib/logging/with-api-log"
import {
  parseFolderFileKey,
  summarizeFolderFiles,
} from "@/lib/search/folder-files"
import { isEsConfigured } from "@/lib/search/es-client"
import { requireSearchSession } from "@/lib/search/search-site-scope"

async function getHandler(request: NextRequest) {
  try {
    const session = await requireSearchSession(request)
    const key = parseFolderFileKey(request.nextUrl.searchParams)
    if (!key) {
      return NextResponse.json(
        {
          code: 1,
          error: "folder_key_required",
          message: "缺少文件夹定位参数 sourceSiteId / volumeId / folderId",
        },
        { status: 400 },
      )
    }
    requireSiteAccess(session, key.sourceSiteId)
    if (!isEsConfigured()) {
      return NextResponse.json(
        {
          code: 1,
          data: {
            total: 0,
            restorable: 0,
            unrestorable: 0,
            magazines: [],
            siteGroups: [],
            singleExplicitSite: null,
            hasRelocated: false,
            source: "blocked_by_external_system",
            blocker: "es_not_configured",
          },
          message: "全文检索服务暂未接入",
        },
        { status: 503 },
      )
    }

    const summary = await summarizeFolderFiles(key)
    return NextResponse.json({
      code: 0,
      data: { ...summary, source: "opensearch", folder: key },
      message: "完整文件夹树文件汇总",
    })
  } catch (error) {
    if (error instanceof NextResponse) return error
    return NextResponse.json(
      {
        code: 1,
        error: error instanceof Error ? error.message : "folder_summary_failed",
      },
      { status: 500 },
    )
  }
}

export const GET = withApiLog(getHandler)
