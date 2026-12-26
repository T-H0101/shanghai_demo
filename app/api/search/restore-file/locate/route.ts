/**
 * POST /api/search/restore-file/locate
 * 单文件回迁前按 RFID 查找盘笼所在设备。只查询，不登记回迁。
 */

import { NextRequest, NextResponse } from "next/server"
import { requireSession, requirePermission, getVisibleSites } from "@/lib/auth/middleware"
import { withApiLog } from "@/lib/logging/with-api-log"
import { locateRestoreMagazine } from "@/lib/control/locate-restore-magazine"

async function postHandler(req: NextRequest) {
  let session
  try {
    session = await requireSession(req)
    requirePermission(session, "control:submit")
  } catch (e) {
    if (e instanceof NextResponse) return e
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 })
  }

  const magazineRfid =
    typeof body.magazineRfid === "string"
      ? body.magazineRfid
      : typeof body.magazine_rfid === "string"
        ? body.magazine_rfid
        : ""
  const regionCode =
    typeof body.regionCode === "string"
      ? body.regionCode
      : typeof body.region_code === "string"
        ? body.region_code
        : typeof body.logicalRegionCode === "string"
          ? body.logicalRegionCode
          : ""

  const result = await locateRestoreMagazine({
    magazineRfid,
    regionCode,
    accessibleSites: getVisibleSites(session),
  })

  return NextResponse.json(
    {
      code: result.ok ? 0 : -1,
      message: result.message,
      data: {
        siteCode: result.siteCode,
        siteName: result.siteName,
        deviceIp: result.deviceIp,
        devicePort: result.devicePort,
        deviceName: result.deviceName,
        attempts: result.attempts,
      },
    },
    { status: result.httpStatus },
  )
}

export const POST = withApiLog(postHandler)
