/**
 * GET /api/tasks/[id]/files/export/jobs/[jobId]/download
 * 下载已完成的 CSV 或 ZIP 产物
 */

import { createReadStream, existsSync, statSync } from "node:fs"
import { NextRequest, NextResponse } from "next/server"
import { requireSession, requirePermission } from "@/lib/auth/middleware"
import { getTaskFileExportArtifact } from "@/lib/tasks/task-file-export-job"
import { withApiLog } from "@/lib/logging/with-api-log"
import { Readable } from "node:stream"

export const dynamic = "force-dynamic"

type Ctx = { params: Promise<any> }

async function getHandler(request: NextRequest, context?: Ctx) {
  try {
    const session = await requireSession(request)
    requirePermission(session, "tasks:read")
  } catch (e) {
    if (e instanceof NextResponse) return e
    return NextResponse.json({ error: "AUTH_ERROR" }, { status: 401 })
  }

  const params = await (context?.params ?? Promise.resolve({ id: "", jobId: "" }))
  const jobId = String(params.jobId || "").trim()
  if (!jobId) {
    return NextResponse.json({ code: -1, message: "缺少 jobId" }, { status: 400 })
  }

  const artifact = getTaskFileExportArtifact(jobId)
  if (!artifact) {
    return NextResponse.json(
      { code: -1, message: "导出尚未完成或不存在" },
      { status: 404 },
    )
  }

  const { job, absolutePath, contentType } = artifact
  if (!existsSync(absolutePath)) {
    return NextResponse.json({ code: -1, message: "导出文件不存在" }, { status: 404 })
  }

  const stat = statSync(absolutePath)
  const stream = createReadStream(absolutePath)
  const webStream = Readable.toWeb(stream) as unknown as ReadableStream

  const filename = job.filename || `task-files-${jobId}.bin`
  const encoded = encodeURIComponent(filename)

  return new NextResponse(webStream, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(stat.size),
      "Content-Disposition": `attachment; filename="${filename.replace(/"/g, "")}"; filename*=UTF-8''${encoded}`,
      "Cache-Control": "no-store",
    },
  })
}

export const GET = withApiLog(getHandler)
