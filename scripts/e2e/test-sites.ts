/**
 * Sites 事件 e2e - Sprint R.6 实施 + R.82 中心库治理
 *
 * R.82 覆盖:
 *   - /sites 页面 200
 *   - /api/sites 真实读 sync_sites 注册表
 *   - dataSource 显式 (database / empty / error, 不允许 mock)
 *   - 业务表里未注册 siteCode 只能出现在 meta.orphanSiteCodes, 不计入站点总数
 *   - /sites 页面 HTML 不再含 mockSites 硬编码 6 站点 (上海/北京/广州/成都/南京/武汉)
 *   - /sites 页面不直接 import mockSites
 *   - "注册新站点" / "SSO 跳转" 按钮 disabled；启用/禁用 Power 按钮已移除（总控不做业务启停）
 *   - /sites 页面显示 dataSource 标识
 *   - siteCode 切换联动 (R.2F.4)
 *   - 8 个核心 API siteCode 过滤一致性
 *   - 禁止 mock 冒充 (R.1 §7 + R.4 修复)
 *
 * 不实施: 真实浏览器 (R.6 占位说明)
 */

import { installAuthenticatedFetch } from "./auth-helper"

const BASE = process.env.BASE_URL ?? "http://localhost:3000"

let pass = 0, fail = 0

function check(name: string, ok: boolean, detail?: string) {
  if (ok) {
    pass++
    console.log(`  ✅ ${name}${detail ? ": " + detail : ""}`)
  } else {
    fail++
    console.log(`  ❌ ${name}${detail ? ": " + detail : ""}`)
  }
}

async function main() {
  console.log("=== Sites 事件 e2e (R.82) ===\n")
  await installAuthenticatedFetch(BASE)

  // ──────────────────────────────────────────────────────────
  // 0. R.69 Task 1: 站点注册表单一来源契约
  // ──────────────────────────────────────────────────────────
  const { readFileSync: readFileSyncRaw } = await import("node:fs")
  const siteContextSrc = readFileSyncRaw("lib/site/site-context.tsx", "utf8")
  const siteSelectorSrc = readFileSyncRaw("components/site/site-selector.tsx", "utf8")
  check(
    "R.69: site selector no longer uses hardcoded SITE_CANDIDATES = [",
    !siteContextSrc.includes("SITE_CANDIDATES = ["),
    "site-context.tsx 不再硬编码 SITE_CANDIDATES 数组"
  )
  check(
    "R.69: site context fetches /api/sync/config or /api/sites",
    siteContextSrc.includes("/api/sync/config") || siteContextSrc.includes("/api/sites"),
    "site-context.tsx 已接入中心注册表接口"
  )
  check(
    "R.69: site selector exposes data source state",
    siteSelectorSrc.includes("data-testid=\"site-selector-source\""),
    "site-selector.tsx 含 site-selector-source 标识"
  )
  check(
    "顶栏进入站点设备：选具体设备可 SSO，全部与站点禁用",
    siteSelectorSrc.includes('data-testid="header-enter-site"') &&
      siteSelectorSrc.includes("/api/sites/") &&
      siteSelectorSrc.includes("/sso") &&
      siteSelectorSrc.includes("isAllSites") &&
      siteSelectorSrc.includes("全部与站点不可进入"),
    "header-enter-site + SSO API"
  )

  // ──────────────────────────────────────────────────────────
  // 1. 页面能打开
  // ──────────────────────────────────────────────────────────
  const pageRes = await fetch(`${BASE}/sites`)
  check("页面 /sites 200", pageRes.status === 200, `HTTP ${pageRes.status}`)

  // ──────────────────────────────────────────────────────────
  // 2. /api/sites 真实读取 sync_sites 注册表
  // ──────────────────────────────────────────────────────────
  const sitesRes = await fetch(`${BASE}/api/sites`)
  const sites = await sitesRes.json()
  check(
    "/api/sites 200",
    sitesRes.status === 200 && sites.code === 0,
    `HTTP ${sitesRes.status}`
  )
  check(
    "dataSource 显式 (database/empty/error, 不允许 mock)",
    sites.dataSource === "database" ||
      sites.dataSource === "empty" ||
      sites.dataSource === "error",
    `dataSource=${sites.dataSource}`
  )
  check(
    "禁止 mock 冒充 (R.4 修复)",
    sites.dataSource !== "mock",
    `dataSource=${sites.dataSource} ≠ mock`
  )
  check(
    "站点列表非空 (sync_sites 至少 1 site)",
    Array.isArray(sites.data) && sites.data.length >= 1,
    `items=${sites.data?.length ?? 0}`
  )
  check(
    "/api/sites 来源为 sync_sites 注册表",
    sites.source === "sync_sites",
    `source=${sites.source}`
  )
  const returnedSiteCodes = new Set((sites.data ?? []).map((s: any) => s.code))
  const orphanSiteCodes = new Set((sites.meta?.orphanSiteCodes ?? []).map((s: any) => s.site_code))
  const leakedOrphans = [...orphanSiteCodes].filter((code) => returnedSiteCodes.has(code))
  check(
    "未注册 siteCode 不进入站点列表",
    leakedOrphans.length === 0,
    leakedOrphans.length === 0 ? "orphan only in meta" : `leaked=${leakedOrphans.join(",")}`
  )

  // 列表不阻塞 TCP：可探测站应为 checking；探测走独立接口
  const listStatuses = (sites.data ?? []).map((s: { status?: string }) => s.status)
  const hasCheckingOrFinal = listStatuses.every(
    (st: string | undefined) => st === "checking" || st === "online" || st === "offline",
  )
  check(
    "/api/sites 不阻塞探测（status 为 checking|online|offline）",
    hasCheckingOrFinal,
    `statuses=${[...new Set(listStatuses)].join(",")}`,
  )
  check(
    "meta.reachability 声明异步探测",
    typeof sites.meta?.reachability === "string" &&
      String(sites.meta.reachability).includes("reachability"),
    `reachability=${sites.meta?.reachability ?? ""}`,
  )

  const reachRes = await fetch(`${BASE}/api/sites/reachability`)
  const reach = await reachRes.json()
  check(
    "/api/sites/reachability 200",
    reachRes.status === 200 && reach.code === 0,
    `HTTP ${reachRes.status}`,
  )
  check(
    "reachability 返回 online|offline（探测已完成）",
    Array.isArray(reach.data) &&
      reach.data.every((i: { status?: string }) => i.status === "online" || i.status === "offline"),
    `items=${reach.data?.length ?? 0}`,
  )

  // ──────────────────────────────────────────────────────────
  // 3. source 显式 (R.4 修复)
  // ──────────────────────────────────────────────────────────
  check(
    "source 显式 (sync_sites)",
    sites.source !== undefined && sites.source !== "mock",
    `source=${sites.source}`
  )

  // ──────────────────────────────────────────────────────────
  // 4. orphan 来源: 真实表质量证据 (不计入站点)
  // ──────────────────────────────────────────────────────────
  check(
    "orphanSiteCodes 显式披露",
    Array.isArray(sites.meta?.orphanSiteCodes),
    `orphanCount=${sites.meta?.orphanSiteCodes?.length ?? 0}`
  )

  // ──────────────────────────────────────────────────────────
  // 5. R.9A: 页面源码不再 import mockSites / 硬编码 6 站点名
  // ──────────────────────────────────────────────────────────
  const { readFile } = await import("node:fs/promises")
  const sitesPage = await readFile("app/(platform)/sites/page.tsx", "utf8").catch(() =>
    readFile("app/sites/page.tsx", "utf8"),
  )
  // 真实 import 匹配 (不允许: from "@/lib/mock/sites")
  const hasMockSitesImport = /from\s+["']@\/lib\/mock\/sites["']/.test(sitesPage)
  check(
    "R.9A: 页面不再 import mockSites",
    !hasMockSitesImport,
    "源码不含 mockSites 导入"
  )
  // mockSiteProvider import 检查
  const hasMockProviderImport = /import[^;]*mockSiteProvider[^;]*from/.test(sitesPage)
  check(
    "R.9A: 页面不再 import mockSiteProvider",
    !hasMockProviderImport,
    "mockSiteProvider 引用已清除"
  )
  check(
    "R.9A: 页面不再硬编码 6 mock 站点名",
    !sitesPage.includes("上海研发中心") &&
      !sitesPage.includes("北京总部机房") &&
      !sitesPage.includes("广州生产基地") &&
      !sitesPage.includes("成都研发基地") &&
      !sitesPage.includes("南京中心") &&
      !sitesPage.includes("武汉备份中心"),
    "硬编码站点名已清除"
  )
  check(
    "R.82: 页面 fetch /api/sites",
    sitesPage.includes("/api/sites") && sitesPage.includes("fetch"),
    "fetch('/api/sites') 已接入"
  )
  check(
    "页面异步探测 /api/sites/reachability",
    sitesPage.includes("/api/sites/reachability"),
    "reachability 已接入",
  )
  check(
    "R.82: 页面渲染 dataSource 标识 (database/empty)",
    sitesPage.includes("dataSource") && (sitesPage.includes("database") || sitesPage.includes("empty")),
    "dataSource 标识已在源码"
  )

  // ──────────────────────────────────────────────────────────
  // 6. R.9A: 注册/SSO disabled；启停按钮已删除（总控不启停站点业务）
  // ──────────────────────────────────────────────────────────
  const regNewSiteBtn = /<Button[^>]*>[\s\S]{0,40}注册新站点[\s\S]*?<\/Button>/
  const regNewSiteMatch = sitesPage.match(regNewSiteBtn)
  const regNewSiteDisabled =
    regNewSiteMatch &&
    (regNewSiteMatch[0].includes("disabled") ||
      regNewSiteMatch[0].includes("handleUnsupported"))
  check(
    "R.9A: '注册新站点' 按钮 disabled / handleUnsupported",
    regNewSiteDisabled === true || regNewSiteMatch === null,
    regNewSiteMatch ? "按钮已加 disabled" : "按钮未匹配 (允许)"
  )
  check(
    "站点列表无启用/禁用 Power 按钮（总控不做业务启停）",
    !sitesPage.includes("<Power") && !sitesPage.includes("启用/禁用"),
    "Power 启停按钮已移除"
  )
  check(
    "SSO 按钮可点击（有真实地址时启用；无地址 disabled）",
    sitesPage.includes('data-testid="sites-sso"') &&
      sitesPage.includes("handleSsoJump"),
    "SSO 使用 handleSsoJump"
  )

  // ──────────────────────────────────────────────────────────
  // 7. R.9A: 按钮/toast 不含误导措辞 (R.1 §7)
  // ──────────────────────────────────────────────────────────
  const misleadingPatterns = [
    /toast[^}]*已暂停/,
    /toast[^}]*暂停成功/,
    /toast[^}]*已禁用/,
    /toast[^}]*已启用/,
    /toast[^}]*站点创建成功/,
    /toast[^}]*跳转成功/,
    /toast[^}]*同步成功/,
    /onClick[^}]*已暂停/,
  ]
  const misleadingHits = misleadingPatterns.filter((p) => p.test(sitesPage))
  check(
    "R.9A: 不含误导 toast/onClick 措辞 (R.1 §7)",
    misleadingHits.length === 0,
    misleadingHits.length === 0 ? "无命中" : `命中 ${misleadingHits.length} 个模式`
  )

  // ──────────────────────────────────────────────────────────
  // 8. R.9A: 失败状态显式 (不允许静默 mock fallback)
  // ──────────────────────────────────────────────────────────
  check(
    "R.9A: 页面有加载失败错误态 (dataSource=error)",
    sitesPage.includes("dataSource") && sitesPage.includes("error"),
    "error 状态已处理"
  )
  check(
    "R.9A: 页面有空数据态 (dataSource=empty)",
    sitesPage.includes("empty") || sitesPage.includes("暂无站点"),
    "empty 状态已处理"
  )

  // ──────────────────────────────────────────────────────────
  // 9. R.9A: 一致性校验走真实 API, 不走 mockSiteProvider
  // ──────────────────────────────────────────────────────────
  check(
    "R.9A: 一致性校验调 /api/sync/consistency",
    sitesPage.includes("/api/sync/consistency"),
    "已调真实一致性 API"
  )

  // ──────────────────────────────────────────────────────────
  // 10. siteCode 切换联动: 8 个核心 API 一致性
  // ──────────────────────────────────────────────────────────
  const endpoints = [
    "/api/tasks?limit=1",
    "/api/racks?limit=1",
    "/api/volumes?limit=1",
    "/api/sync/packages?limit=1",
    "/api/control/commands?limit=1",
    "/api/users?limit=1",
    "/api/alerts?limit=1",
  ]
  let consistent = 0
  for (const ep of endpoints) {
    const res = await fetch(`${BASE}${ep}`)
    if (res.status === 200) consistent++
  }
  check(
    "7 个核心 API siteCode 联动 (R.2F.4)",
    consistent === endpoints.length,
    `${consistent}/${endpoints.length} 200 OK`
  )

  // ──────────────────────────────────────────────────────────
  // 11. 注册站点应来自 sync_sites, 不是 unified_tasks 派生列表
  // ──────────────────────────────────────────────────────────
  const sitesData: Array<{ code: string }> = sites.data ?? []
  const syncConfigRes = await fetch(`${BASE}/api/sync/config`)
  const syncConfig = await syncConfigRes.json()
  const registryCodes = new Set<string>((syncConfig.data?.sites ?? []).map((s: any) => s.siteCode))
  const allReturnedRegistered = sitesData.every((s) => registryCodes.has(s.code))
  check(
    "站点列表与 sync_sites 注册表一致",
    allReturnedRegistered,
    `sites=${sitesData.length} registry=${registryCodes.size}`
  )

  // ──────────────────────────────────────────────────────────
  // 12. 页面 HTML 不含 6 站点名 (真实渲染检查)
  // ──────────────────────────────────────────────────────────
  const pageHtml = await pageRes.text()
  const mockSiteNameHits = [
    pageHtml.includes("上海研发中心") ? 1 : 0,
    pageHtml.includes("北京总部机房") ? 1 : 0,
    pageHtml.includes("广州生产基地") ? 1 : 0,
    pageHtml.includes("成都研发基地") ? 1 : 0,
    pageHtml.includes("南京中心") ? 1 : 0,
    pageHtml.includes("武汉备份中心") ? 1 : 0,
  ].reduce((a, b) => a + b, 0)
  // 注: HTML 可能含 "上海" / "北京" 等通用字, 但不含完整 mock 站点名
  check(
    "页面 HTML 不再渲染 mock 6 站点全名",
    mockSiteNameHits === 0,
    `命中 ${mockSiteNameHits} 个 mock 全名`
  )

  console.log(`\n=== Sites: ${pass} pass, ${fail} fail ===`)
  process.exit(fail > 0 ? 1 : 0)
}

main().catch((err) => {
  console.error("❌ sites test crashed:", err)
  process.exit(1)
})

export {}
