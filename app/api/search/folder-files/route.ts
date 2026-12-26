/**
 * GET /api/search/folder-files
 * 查看回迁文件夹的当前目录：子文件夹 + 本层文件。
 * 批次明细表已写完时查该表，否则按页查询 ES。
 * browseFolderId 缺省为本次回迁的根文件夹。
 */

import { NextRequest, NextResponse } from "next/server"
import { requireSiteAccess } from "@/lib/auth/middleware"
import { withApiLog } from "@/lib/logging/with-api-log"
import { findActiveFolderJob } from "@/lib/control/restore-jobs"
import {
  listRestoreFileDirectory,
  restoreFileTableExists,
} from "@/lib/control/restore-file-table"
import { listFolderDirectory, parseFolderFileKey } from "@/lib/search/folder-files"
import { requireSearchSession } from "@/lib/search/search-site-scope"

const DEFAULT_LIMIT = 50

function parseBrowseFolderId(raw: string | null, fallback: number): number | null {
  if (raw == null || raw.trim() === "") return fallback
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 0) return null
  return Math.trunc(n)
}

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

    const browseFolderId = parseBrowseFolderId(
      request.nextUrl.searchParams.get("browseFolderId"),
      key.folderId,
    )
    if (browseFolderId == null) {
      return NextResponse.json(
        { code: 1, error: "browse_folder_invalid", message: "目录编号无效" },
        { status: 400 },
      )
    }

    const pageSize = Math.min(
      Number(request.nextUrl.searchParams.get("pageSize") ?? DEFAULT_LIMIT),
      200,
    )
    const searchAfterRaw = request.nextUrl.searchParams.get("searchAfter")
    const searchAfter =
      searchAfterRaw != null && searchAfterRaw.trim() !== ""
        ? searchAfterRaw.trim()
        : null

    const activeJob = await findActiveFolderJob(key)
    const useSnapshot =
      (activeJob?.status === "pushing" || activeJob?.status === "ready") &&
      Boolean(activeJob.file_snapshot_done) &&
      (await restoreFileTableExists(activeJob.file_table_name))
    const result = useSnapshot && activeJob?.file_table_name
      ? await listRestoreFileDirectory({
          tableName: activeJob.file_table_name,
          rootFolderId: key.folderId,
          browseFolderId,
          pageSize: Number.isFinite(pageSize) && pageSize > 0 ? pageSize : DEFAULT_LIMIT,
          cursor: searchAfter,
        })
      : await listFolderDirectory({
          key,
          browseFolderId,
          pageSize: Number.isFinite(pageSize) && pageSize > 0 ? pageSize : DEFAULT_LIMIT,
          cursor: searchAfter,
        })

    if (result.source === "blocked_by_external_system") {
      return NextResponse.json({
        code: 0,
        data: {
          items: [],
          nextSearchAfter: null,
          hasMore: false,
          currentFolderId: browseFolderId,
          currentFolderPath: "",
          parentFolderId: null,
          source: result.source,
          blocker: result.blocker ?? "es_unavailable",
        },
        message: "全文检索服务暂未接入",
      })
    }

    return NextResponse.json({
      code: 0,
      data: {
        items: result.items,
        nextSearchAfter: result.nextSearchAfter,
        hasMore: result.hasMore,
        currentFolderId: result.currentFolderId,
        currentFolderPath: result.currentFolderPath,
        parentFolderId: result.parentFolderId,
        source: "opensearch",
        pageSize,
        folder: key,
      },
      message: "当前目录文件",
    })
  } catch (error) {
    if (error instanceof NextResponse) return error
    const message = error instanceof Error ? error.message : "folder_files_failed"
    const status =
      message === "目录不存在" || message === "只能查看本次回迁文件夹内的目录" ? 400 : 500
    return NextResponse.json(
      {
        code: 1,
        error: message,
        message,
      },
      { status },
    )
  }
}

export const GET = withApiLog(getHandler)
