/**
 * 单文件回迁前查找盘笼所在设备。
 * 只按 RFID 查询各站点设备是否存在该盘笼，不要求在线。
 */

import { query } from "@/lib/db"
import { hasAllSitesAccess } from "@/lib/auth/site-scope"
import { isProbeableEndpoint } from "@/lib/site/probe-tcp"
import {
  callSiteRestoreMagazineCheck,
  resolveSiteRestoreFilesSecret,
} from "@/lib/control/site-restore-files-client"
import { formatRestoreUserMessage } from "@/lib/control/restore-user-message"

type SyncSiteRow = {
  site_code: string
  site_name: string
  db_host: string
  db_port: number
  enabled: boolean
  region_code: string | null
}

export type LocateMagazineAttempt = {
  siteCode: string
  siteName: string
  found: boolean
  message: string
  reasonCode: string | null
}

export type LocateRestoreMagazineResult = {
  ok: boolean
  httpStatus: number
  message: string
  siteCode: string | null
  siteName: string | null
  deviceIp: string | null
  devicePort: string | null
  deviceName: string | null
  attempts: LocateMagazineAttempt[]
}

function filterByAccess(
  sites: SyncSiteRow[],
  accessibleSites: string[] | null | undefined,
): SyncSiteRow[] {
  if (accessibleSites == null || hasAllSitesAccess(accessibleSites)) return sites
  const allowed = new Set(accessibleSites.map((s) => s.trim().toUpperCase()))
  return sites.filter((s) => allowed.has(s.site_code.trim().toUpperCase()))
}

function fail(
  httpStatus: number,
  message: string,
  attempts: LocateMagazineAttempt[] = [],
): LocateRestoreMagazineResult {
  return {
    ok: false,
    httpStatus,
    message,
    siteCode: null,
    siteName: null,
    deviceIp: null,
    devicePort: null,
    deviceName: null,
    attempts,
  }
}

export async function locateRestoreMagazine(input: {
  magazineRfid: string
  regionCode: string
  accessibleSites?: string[] | null
}): Promise<LocateRestoreMagazineResult> {
  const magazineRfid = input.magazineRfid.trim()
  const regionCode = input.regionCode.trim().toUpperCase()
  if (!magazineRfid) return fail(400, "缺少盘笼RFID")
  if (!regionCode) return fail(400, "缺少目标站点")

  const secret = resolveSiteRestoreFilesSecret()
  if (!secret || secret.length < 16) {
    return fail(503, "config.json 未配置 site.ssoSecret，无法查找盘笼所在设备")
  }

  const res = await query<SyncSiteRow>(
    `SELECT site_code, site_name, db_host, db_port, enabled, region_code
     FROM sync_sites
     WHERE UPPER(TRIM(COALESCE(region_code, ''))) = $1
     ORDER BY site_code ASC`,
    [regionCode],
  )
  const sites = filterByAccess(res.rows, input.accessibleSites)
  if (sites.length === 0) {
    return fail(422, "该站点下无可用设备（未注册、已禁用或无权访问）")
  }

  const attempts: LocateMagazineAttempt[] = []
  const found: Array<{
    site: SyncSiteRow
    deviceIp: string | null
    devicePort: string | null
    deviceName: string | null
  }> = []

  await Promise.all(
    sites.map(async (site) => {
      const siteCode = site.site_code.trim().toUpperCase()
      const siteName = site.site_name?.trim() || siteCode
      if (!site.enabled) {
        attempts.push({
          siteCode,
          siteName,
          found: false,
          message: "站点设备已在总控禁用",
          reasonCode: "SITE_DISABLED",
        })
        return
      }
      if (!isProbeableEndpoint(site.db_host, site.db_port)) {
        attempts.push({
          siteCode,
          siteName,
          found: false,
          message: "站点设备未登记真实业务地址（db_host:db_port）",
          reasonCode: "SITE_ENDPOINT_MISSING",
        })
        return
      }
      const check = await callSiteRestoreMagazineCheck({
        baseUrl: `http://${site.db_host.trim()}:${site.db_port}`,
        secret,
        siteCode,
        rfids: [magazineRfid],
      })
      const row = check.results.find(
        (item) => item.magazineRfid.trim().toUpperCase() === magazineRfid.toUpperCase(),
      )
      if (!check.ok || !row) {
        const missingApi =
          (check.message || "").includes("请更新站点设备")
        attempts.push({
          siteCode,
          siteName,
          found: false,
          message: formatRestoreUserMessage(
            check.message || "站点设备不可达",
            missingApi ? "SITE_API_MISSING" : "SITE_UNREACHABLE",
          ),
          reasonCode: missingApi ? "SITE_API_MISSING" : "SITE_UNREACHABLE",
        })
        return
      }
      if (row.found) {
        found.push({
          site,
          deviceIp: row.deviceIp,
          devicePort: row.devicePort,
          deviceName: row.deviceName,
        })
        attempts.push({
          siteCode,
          siteName,
          found: true,
          message: "已找到盘笼",
          reasonCode: null,
        })
        return
      }
      attempts.push({
        siteCode,
        siteName,
        found: false,
        message: formatRestoreUserMessage(
          row.message || `本站未找到盘笼（RFID=${magazineRfid}）`,
          row.reasonCode,
        ),
        reasonCode: row.reasonCode || "MAGAZINE_NOT_FOUND",
      })
    }),
  )

  attempts.sort((a, b) => a.siteCode.localeCompare(b.siteCode))

  if (found.length === 1) {
    const hit = found[0]
    const siteCode = hit.site.site_code.trim().toUpperCase()
    return {
      ok: true,
      httpStatus: 200,
      message: "已找到盘笼所在设备",
      siteCode,
      siteName: hit.site.site_name?.trim() || siteCode,
      deviceIp: hit.deviceIp,
      devicePort: hit.devicePort,
      deviceName: hit.deviceName,
      attempts,
    }
  }

  if (found.length > 1) {
    return fail(409, "多个设备同时存在该盘笼，无法确定回迁目标", attempts)
  }

  return fail(422, "未找到盘笼所在设备", attempts)
}
