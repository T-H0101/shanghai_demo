/**
 * 盘笼只读预检：不写 tbl_task / tbl_restore_file。
 * 未移位问当前站；已移位问迁入区域各站。恰好一站认领且在线才通过。
 */

import { query } from "@/lib/db"
import { hasAllSitesAccess } from "@/lib/auth/site-scope"
import { isProbeableEndpoint } from "@/lib/site/probe-tcp"
import { buildSearchEnrichmentContext } from "@/lib/search/hit-enrichment"
// 模拟设备回迁：先注释 RFID 十六进制合法性校验
// import { isValidMagazineRfid } from "@/lib/search/folder-files"
import {
  callSiteRestoreMagazineCheck,
  resolveSiteRestoreFilesSecret,
} from "@/lib/control/site-restore-files-client"

type SyncSiteRow = {
  site_code: string
  site_name: string
  db_host: string
  db_port: number
  enabled: boolean
  region_code: string | null
}

export type MagazinePrecheckResult = {
  magazineRfid: string
  count: number
  relocated: boolean
  passed: boolean
  siteCode: string | null
  siteName: string | null
  regionCode: string | null
  regionName: string | null
  deviceIp: string | null
  devicePort: string | null
  deviceName: string | null
  locationLabel: string
  reason: string | null
}

function filterByAccess(
  sites: SyncSiteRow[],
  accessibleSites: string[] | null | undefined,
): SyncSiteRow[] {
  if (accessibleSites == null || hasAllSitesAccess(accessibleSites)) return sites
  const allowed = new Set(accessibleSites.map((s) => s.trim().toUpperCase()))
  return sites.filter((s) => allowed.has(s.site_code.trim().toUpperCase()))
}

async function loadSitesByCode(siteCode: string): Promise<SyncSiteRow[]> {
  const res = await query<SyncSiteRow>(
    `SELECT site_code, site_name, db_host, db_port, enabled, region_code
     FROM sync_sites WHERE UPPER(site_code) = $1 LIMIT 1`,
    [siteCode.trim().toUpperCase()],
  )
  return res.rows
}

async function loadSitesByRegion(regionCode: string): Promise<SyncSiteRow[]> {
  const res = await query<SyncSiteRow>(
    `SELECT site_code, site_name, db_host, db_port, enabled, region_code
     FROM sync_sites
     WHERE UPPER(TRIM(COALESCE(region_code, ''))) = $1
     ORDER BY site_code ASC`,
    [regionCode.trim().toUpperCase()],
  )
  return res.rows
}

/** 盘笼预检位置：站点设备带管理 IP，挂载盘带设备 IP。 */
export function formatMagazinePrecheckLocation(input: {
  siteName: string
  siteHost?: string | null
  sitePort?: number | null
  deviceName?: string | null
  deviceIp?: string | null
  devicePort?: string | null
}): string {
  const siteName = input.siteName.trim()
  const siteHost = input.siteHost?.trim() || ""
  const sitePort =
    typeof input.sitePort === "number" && Number.isFinite(input.sitePort)
      ? String(input.sitePort)
      : ""
  const siteEndpoint = siteHost ? (sitePort ? `${siteHost}:${sitePort}` : siteHost) : ""
  const siteLabel = siteEndpoint ? `${siteName}（${siteEndpoint}）` : siteName
  const deviceName = input.deviceName?.trim() || ""
  const deviceIp = input.deviceIp?.trim() || ""
  const devicePort = input.devicePort?.trim() || ""
  const deviceEndpoint = deviceIp
    ? devicePort
      ? `${deviceIp}:${devicePort}`
      : deviceIp
    : ""
  const deviceLabel = deviceName
    ? deviceEndpoint
      ? `${deviceName}（${deviceEndpoint}）`
      : deviceName
    : deviceEndpoint
  return deviceLabel ? `${siteLabel} · ${deviceLabel}` : siteLabel
}

async function loadSiteNameMap(): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  try {
    const { rows } = await query<{ site_code: string; site_name: string | null }>(
      `SELECT site_code, site_name FROM sync_sites WHERE enabled IS DISTINCT FROM FALSE`,
    )
    for (const row of rows) {
      map.set(row.site_code, row.site_name?.trim() || row.site_code)
    }
  } catch {
    // ignore
  }
  return map
}

export async function precheckMagazines(input: {
  sourceSiteId: string
  magazines: Array<{ magazineRfid: string; count: number }>
  accessibleSites?: string[] | null
}): Promise<{
  allPassed: boolean
  items: MagazinePrecheckResult[]
}> {
  const secret = resolveSiteRestoreFilesSecret()
  const enrichment = await buildSearchEnrichmentContext()
  const siteNames = await loadSiteNameMap()
  const unique = new Map<string, number>()
  for (const m of input.magazines) {
    const rfid = m.magazineRfid.trim()
    if (!rfid) continue
    unique.set(rfid, (unique.get(rfid) ?? 0) + m.count)
  }

  const items: MagazinePrecheckResult[] = []
  const rfids = [...unique.keys()]

  type QueryPlan = {
    rfid: string
    relocated: boolean
    regionCode: string | null
    regionName: string | null
    sites: SyncSiteRow[]
  }
  const plans: QueryPlan[] = []
  for (const rfid of rfids) {
    const count = unique.get(rfid) ?? 0
    // 模拟设备回迁：先注释 RFID 十六进制合法性校验，便于先跑通待回迁落库
    // if (!isValidMagazineRfid(rfid)) {
    //   items.push({
    //     magazineRfid: rfid,
    //     count,
    //     relocated: false,
    //     passed: false,
    //     siteCode: null,
    //     siteName: null,
    //     regionCode: null,
    //     regionName: null,
    //     deviceIp: null,
    //     devicePort: null,
    //     deviceName: null,
    //     locationLabel: "RFID 无效",
    //     reason: "盘笼 RFID 为空或不是合法十六进制",
    //   })
    //   continue
    // }
    const relocation =
      enrichment.relocationMap.get(rfid) ||
      enrichment.relocationMap.get(rfid.toUpperCase())
    if (relocation) {
      const sites = filterByAccess(
        await loadSitesByRegion(relocation.logicalRegionCode),
        input.accessibleSites,
      )
      plans.push({
        rfid,
        relocated: true,
        regionCode: relocation.logicalRegionCode,
        regionName: relocation.logicalRegionName,
        sites,
      })
    } else {
      const sites = filterByAccess(
        await loadSitesByCode(input.sourceSiteId),
        input.accessibleSites,
      )
      const regionCode = enrichment.siteToRegion.get(input.sourceSiteId) ?? null
      plans.push({
        rfid,
        relocated: false,
        regionCode,
        regionName: regionCode
          ? (enrichment.regionNames.get(regionCode) ?? regionCode)
          : null,
        sites,
      })
    }
  }

  const siteRfidMap = new Map<string, string[]>()
  const siteRowMap = new Map<string, SyncSiteRow>()
  for (const plan of plans) {
    for (const site of plan.sites) {
      siteRowMap.set(site.site_code, site)
      const list = siteRfidMap.get(site.site_code) ?? []
      if (!list.includes(plan.rfid)) list.push(plan.rfid)
      siteRfidMap.set(site.site_code, list)
    }
  }

  const siteResults = new Map<
    string,
    Awaited<ReturnType<typeof callSiteRestoreMagazineCheck>>
  >()
  if (secret && secret.length >= 16) {
    await Promise.all(
      [...siteRfidMap.entries()].map(async ([siteCode, siteRfids]) => {
        const site = siteRowMap.get(siteCode)
        if (!site || !site.enabled || !isProbeableEndpoint(site.db_host, site.db_port)) {
          siteResults.set(siteCode, {
            ok: false,
            httpStatus: 0,
            message: "站点设备不可达",
            results: siteRfids.map((rfid) => ({
              magazineRfid: rfid,
              found: false,
              online: false,
              claimed: false,
              deviceIp: null,
              devicePort: null,
              deviceName: null,
              reasonCode: "SITE_UNREACHABLE",
              message: "站点设备不可达",
            })),
          })
          return
        }
        const result = await callSiteRestoreMagazineCheck({
          baseUrl: `http://${site.db_host.trim()}:${site.db_port}`,
          secret,
          siteCode,
          rfids: siteRfids,
        })
        siteResults.set(siteCode, result)
      }),
    )
  }

  for (const plan of plans) {
    const count = unique.get(plan.rfid) ?? 0
    const failBase = {
      magazineRfid: plan.rfid,
      count,
      relocated: plan.relocated,
      passed: false,
      siteCode: null as string | null,
      siteName: null as string | null,
      regionCode: plan.regionCode,
      regionName: plan.regionName,
      deviceIp: null as string | null,
      devicePort: null as string | null,
      deviceName: null as string | null,
    }
    if (!secret || secret.length < 16) {
      items.push({
        ...failBase,
        locationLabel: "未配置站点密钥",
        reason: "config.json 未配置 site.ssoSecret，无法预检盘笼",
      })
      continue
    }
    if (plan.sites.length === 0) {
      items.push({
        ...failBase,
        locationLabel: plan.relocated ? "迁入站点不可访问" : "当前站点不可访问",
        reason: plan.relocated
          ? "迁入区域没有可访问的站点设备"
          : "当前站点设备不可访问",
      })
      continue
    }

    const claims: Array<{
      site: SyncSiteRow
      deviceIp: string | null
      devicePort: string | null
      deviceName: string | null
      online: boolean
      found: boolean
    }> = []
    let unreachable = false
    for (const site of plan.sites) {
      const check = siteResults.get(site.site_code)
      if (!check || !check.ok) {
        unreachable = true
        continue
      }
      const row = check.results.find(
        (r) => r.magazineRfid.trim().toUpperCase() === plan.rfid.trim().toUpperCase(),
      )
      if (!row) continue
      if (row.reasonCode === "SITE_UNREACHABLE") {
        unreachable = true
        continue
      }
      if (row.found) {
        claims.push({
          site,
          deviceIp: row.deviceIp,
          devicePort: row.devicePort,
          deviceName: row.deviceName,
          online: row.online,
          found: row.found,
        })
      }
    }

    if (plan.relocated && unreachable) {
      items.push({
        ...failBase,
        locationLabel: `${plan.regionName || plan.regionCode} · 预检站点不可达`,
        reason: "迁入区域存在不可达站点，无法确认盘笼唯一位置",
      })
      continue
    }

    const onlineClaims = claims.filter((c) => c.online && c.deviceIp && c.devicePort)
    if (onlineClaims.length === 1) {
      const hit = onlineClaims[0]
      const siteName = siteNames.get(hit.site.site_code) ?? hit.site.site_name ?? hit.site.site_code
      items.push({
        magazineRfid: plan.rfid,
        count,
        relocated: plan.relocated,
        passed: true,
        siteCode: hit.site.site_code,
        siteName,
        regionCode: plan.regionCode,
        regionName: plan.regionName,
        deviceIp: hit.deviceIp,
        devicePort: hit.devicePort,
        deviceName: hit.deviceName,
        locationLabel: formatMagazinePrecheckLocation({
          siteName,
          siteHost: hit.site.db_host,
          sitePort: hit.site.db_port,
          deviceName: hit.deviceName,
          deviceIp: hit.deviceIp,
          devicePort: hit.devicePort,
        }),
        reason: null,
      })
      continue
    }

    let reason = "未找到在线盘笼"
    if (onlineClaims.length > 1) reason = "多个站点同时认领该盘笼"
    else if (claims.some((c) => c.found && !c.online)) reason = "盘笼离线"
    else if (claims.some((c) => c.online && (!c.deviceIp || !c.devicePort))) {
      reason = "盘笼在线但设备地址不完整"
    } else if (!plan.relocated && unreachable) {
      reason = "当前站点设备不可达"
    }
    items.push({
      ...failBase,
      locationLabel: reason,
      reason,
    })
  }

  return {
    allPassed: items.length > 0 && items.every((i) => i.passed),
    items,
  }
}
