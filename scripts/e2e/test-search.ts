/**
 * Search 事件 e2e - Sprint R.48 当前实现
 *
 * 覆盖:
 *   - /search 页面 200 (不 404)
 *   - /api/search 真实查询 source file index, HTTP 200
 *   - 响应 source=opensearch / es / unified_file_index / blocked_by_external_system
 *   - UI 保留 blocker/limitation banner
 *   - 不允许 mock 搜索结果
 *   - 不允许 mock 冒充
 */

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
  console.log("=== Search 事件 e2e ===\n")

  // 1. 页面能打开 (R.4 修复: 不允许 404)
  const pageRes = await fetch(`${BASE}/search`)
  check("页面 /search 200 (R.4 修复, 不允许 404)", pageRes.status === 200, `HTTP ${pageRes.status}`)

  // 2. /api/search 当前应为 R.48 真实查询接口
  const searchRes = await fetch(`${BASE}/api/search?q=test&limit=20`)
  const search = await searchRes.json()
  const source = search.data?.source ?? search.meta?.source
  const blocker = search.data?.blocker ?? search.meta?.blocker ?? null
  const items = search.data?.items ?? []
  const requirements = search.data?.requirements ?? search.meta?.requirements ?? []
  const missingDimensions = search.data?.missingDimensions ?? []

  check(
    "/api/search 返回 200 真实查询接口 (R.48)",
    searchRes.status === 200 && search.code === 0,
    `HTTP ${searchRes.status}`
  )
  check(
    "source 显式为真实源或外部阻塞",
    source === "opensearch" || source === "es" || source === "unified_file_index" || source === "blocked_by_external_system",
    `source=${source}`
  )
  check(
    "blocker 仅在外部索引不可用时出现",
    source === "blocked_by_external_system" ? typeof blocker === "string" : blocker === null,
    `blocker=${blocker}`
  )

  // 3. 响应含 REQ 关联
  check(
    "响应含 REQ-4.1.1 / REQ-4.1.2 关联",
    Array.isArray(requirements) &&
      requirements.includes("REQ-4.1.1") &&
      requirements.includes("REQ-4.1.2"),
    `reqs=${Array.isArray(requirements) ? requirements.join(",") : ""}`
  )
  check(
    "响应含 limitations / missingDimensions",
    Array.isArray(missingDimensions),
    `missing=${missingDimensions.join(",")}`
  )

  // 4. 不允许假数据或越界大查询
  check(
    "items 为真实受限查询数组",
    Array.isArray(items) && items.length <= 20,
    `items=${items.length}`
  )

  // 5. 不允许 mock 冒充
  const noMock = JSON.stringify(search)
  check(
    "禁止 mock 冒充 (R.1 §7)",
    !noMock.includes('"source":"mock"'),
    "未发现 mock"
  )

  // 6. UI blocker/limitations 验证 (前端代码层 grep)
  const { readFile } = await import("node:fs/promises")
  const searchPage = await readFile("app/(platform)/search/page.tsx", "utf8")
  const folderDialog = await readFile("components/search/restore-folder-dialog.tsx", "utf8")
  const restoreHistory = await readFile("components/search/restore-history-dialog.tsx", "utf8")
  const folderFiles = await readFile("lib/search/folder-files.ts", "utf8")
  const folderDispatch = await readFile("lib/control/dispatch-folder-restore.ts", "utf8")
  const restoreFileTable = await readFile("lib/control/restore-file-table.ts", "utf8")
  const magazineDiscType = await readFile("lib/control/restore-magazine-disc-type.ts", "utf8")
  const restoreTargetDialog = await readFile("components/search/restore-target-dialog.tsx", "utf8")
  const locateMagazine = await readFile("lib/control/locate-restore-magazine.ts", "utf8")
  check(
    "前端含 blocker/limitation banner",
    searchPage.includes("search-blocker-banner") && searchPage.includes("AlertTriangle"),
    "已发现限制说明元素"
  )
  check(
    "前端调用 /api/search 并处理真实结果",
    searchPage.includes("/api/search") && searchPage.includes("body.data.items"),
    "已发现真实结果处理"
  )
  check(
    "前端不直接展示后端内部 blocker 原因",
    !searchPage.includes("data.meta.reason") &&
      !searchPage.includes("body?.meta?.reason") &&
      searchPage.includes("SEARCH_BLOCKER_REASON"),
    "使用产品化检索阻塞文案"
  )
  check(
    "结果表含备份位置列与详情按钮；无盘笼列表列",
    searchPage.includes(">备份位置<") &&
      searchPage.includes("search-row-detail") &&
      searchPage.includes("search-detail-dialog") &&
      !searchPage.includes(">盘笼</TableHead>") &&
      !searchPage.includes(">存储卷</TableHead>"),
    "列表备份位置 + 详情弹窗"
  )
  check(
    "筛选为站点，无存储卷下拉",
    searchPage.includes("search-region-filter") &&
      searchPage.includes("全部站点") &&
      !searchPage.includes("search-volume-filter") &&
      !searchPage.includes("全部存储卷") &&
      !searchPage.includes("归档存储卷"),
    "站点筛选替代卷"
  )
  check(
    "硬盘卷禁用发起回迁",
    searchPage.includes("canInitiatePhysicalRestore") &&
      searchPage.includes("硬盘卷暂不支持"),
    "volume_type=3 不可回迁"
  )
  check(
    "检索栏支持文件/文件夹勾选且至少选一项",
    searchPage.includes('data-testid="search-doc-type-filters"') &&
      searchPage.includes('data-testid="search-doc-type-file"') &&
      searchPage.includes('data-testid="search-doc-type-folder"') &&
      searchPage.includes("hasDocTypeSelection") &&
      searchPage.includes("请至少勾选「文件」或「文件夹」后再检索"),
    "文件/文件夹多选，至少一项"
  )
  check(
    "结果表含类型列（文件/文件夹）",
    searchPage.includes(">类型</TableHead>") &&
      searchPage.includes('f.docType === "folder" ? "文件夹" : "文件"'),
    "混合结果可区分类型"
  )

  const esClient = await readFile("lib/search/es-client.ts", "utf8")
  check(
    "OpenSearch 按 docTypes 过滤，并支持文件夹名关键字",
    esClient.includes("resolveDocTypes") &&
      esClient.includes("{ terms: { doc_type: docTypes } }") &&
      esClient.includes('wildcardContains("folder_name.keyword", keyword)') &&
      esClient.includes('wildcardContains("folder_path.keyword", keyword)'),
    "docTypes + folder_name/folder_path 关键字"
  )
  check(
    "OpenSearch 支持按 device_ip 筛选（含移位 inbound/outbound）",
    esClient.includes("deviceOwnershipFilter") &&
      esClient.includes("{ term: { device_ip: deviceIp } }") &&
      esClient.includes("params.folderPathPrefix") &&
      esClient.includes("folder_path.keyword"),
    "设备筛选 + 完整文件夹路径前缀"
  )
  check(
    "文件夹回迁为完整目录树，汇总盘笼后手动选择站点设备和挂载盘",
    searchPage.includes("RestoreFolderDialog") &&
      searchPage.includes("setRestoreFolder") &&
      searchPage.includes("回迁记录") &&
      folderDialog.includes("/api/search/folder-restore/prepare") &&
      folderDialog.includes("/api/search/folder-restore/cancel") &&
      folderDialog.includes("search-restore-folder-cancel") &&
      folderDialog.includes("/api/search/restore-folder") &&
      folderDialog.includes("/api/search/folder-files") &&
      folderDialog.includes("browseFolderId") &&
      folderDialog.includes("文件列表") &&
      folderDialog.includes("返回上级") &&
      folderDialog.includes(">盘笼 RFID</TableHead>") &&
      folderDialog.includes(">光盘类型</TableHead>") &&
      folderDialog.includes(">文件数</TableHead>") &&
      folderDialog.includes("请选择光盘类型") &&
      folderDialog.includes("中心库类型不一致，请选择") &&
      folderDialog.includes("magazineDiscTypes") &&
      folderDialog.includes("search-restore-folder-site-select") &&
      folderDialog.includes("请选择回迁的站点设备") &&
      folderDialog.includes("search-restore-folder-mount-select") &&
      folderDialog.includes("请选择回迁的挂载盘") &&
      folderDialog.includes("libId: Number(selectedLibId)") &&
      folderDialog.includes("回迁路径") &&
      folderDialog.includes("发送进度") &&
      folderDialog.includes("search-restore-folder-send-complete") &&
      folderDialog.includes("清单发送完成") &&
      folderDialog.includes("search-restore-folder-send-hint") &&
      folderDialog.includes("请在站点设备任务列表查看处理进度") &&
      folderDialog.includes("search-restore-folder-selected") &&
      folderDialog.includes("文件夹：") &&
      folderDialog.includes("路径：") &&
      folderDialog.includes("文件 ${job?.fileTotal ?? 0} 个") &&
      !folderDialog.includes("可提交") &&
      !folderDialog.includes("本次文件夹") &&
      !folderDialog.includes("约 5 分钟") &&
      folderDialog.includes("completedJumpSites.map") &&
      folderDialog.includes("search-restore-folder-jump-site-") &&
      folderDialog.includes("去站点设备查看") &&
      folderDialog.includes("openSiteSsoJump") &&
      folderDialog.includes("SITE_TASK_LIST_PATH") &&
      !folderDialog.includes("含子文件夹") &&
      folderDialog.includes("不会向设备发送真实回迁") &&
      searchPage.includes("isFolderRestoreDemoEnabled") &&
      searchPage.includes("不会向设备发送真实回迁") &&
      folderFiles.includes("folderPathPrefix") &&
      folderFiles.includes("aggregateFolderMagazinesInEs") &&
      folderFiles.includes("listFolderDirectory") &&
      folderFiles.includes("parentIds") &&
      folderDispatch.includes("callSiteRestoreTask") &&
      folderDispatch.includes("callSiteRestoreMagazineEnsure") &&
      folderDispatch.includes("listRestoreMagazineEnsureItems") &&
      folderDispatch.includes("请选择回迁的挂载盘") &&
      folderDispatch.includes("resolveConfirmedMagazineDiscTypes") &&
      folderDispatch.includes("盘笼光盘类型未确定") &&
      magazineDiscType.includes("discTypeConflict") &&
      magazineDiscType.includes("types.length === 1") &&
      folderDispatch.includes("deleteUnconfirmedFailedRestoreJobs") &&
      folderDispatch.includes("assignPendingRestoreFilesSite") &&
      folderDispatch.includes("listFolderRestoreTargetSites") &&
      folderDispatch.includes("snapshotRestoreFiles") &&
      folderDispatch.includes("listPendingRestoreFiles") &&
      folderDispatch.includes("dropJobFileTable") &&
      folderDispatch.includes("throw new Error(rejectMessage") &&
      folderDispatch.includes("回迁已确认发起，不能取消") &&
      !folderDispatch.includes("precheckMagazines") &&
      !folderDispatch.includes("callSiteRestoreMagazineCheck") &&
      restoreFileTable.includes("push_status") &&
      restoreFileTable.includes("assignPendingRestoreFilesSite") &&
      restoreFileTable.includes("DROP TABLE IF EXISTS") &&
      !folderDispatch.includes("listFolderFilesRaw") &&
      !folderDialog.includes("回迁成功") &&
      !searchPage.includes("回迁成功"),
    "完整文件夹回迁；汇总盘笼后按所选站点设备和挂载盘推送"
  )
  check(
    "回迁记录分列展示站点、设备、挂载盘、文件数量、任务号并分页",
    restoreHistory.includes('label="站点"') &&
      restoreHistory.includes('label="设备"') &&
      restoreHistory.includes('label="挂载盘"') &&
      restoreHistory.includes('label="盘笼"') &&
      restoreHistory.includes('label="文件数量"') &&
      restoreHistory.includes("任务号") &&
      restoreHistory.includes("deviceText(site)") &&
      restoreHistory.includes("search-restore-history-tab-folder") &&
      restoreHistory.includes("search-restore-history-tab-file") &&
      restoreHistory.includes("search-restore-history-prev") &&
      restoreHistory.includes("search-restore-history-next") &&
      restoreHistory.includes("pageSize=${PAGE_SIZE}") &&
      restoreHistory.includes("/api/search/restore-folder/jobs?page=") &&
      restoreHistory.includes("/api/search/restore-file/records?page="),
    "回迁记录分列 + 文件夹/文件页签 + 分页"
  )
  check(
    "发起回迁调用 /api/search/restore 且成功弹框+5分钟确认再发",
    searchPage.includes("/api/search/restore") &&
      searchPage.includes("回迁记录已提交") &&
      searchPage.includes('data-testid="search-restore-success-dialog"') &&
      searchPage.includes('data-testid="search-restore-confirm-dialog"') &&
      searchPage.includes("再次发起回迁") &&
      searchPage.includes("wasRestoreSubmittedRecently") &&
      searchPage.includes("openSiteSsoJump") &&
      searchPage.includes("SITE_TASK_LIST_PATH") &&
      searchPage.includes("fileSize") &&
      searchPage.includes("/api/search/restore-file/locate") &&
      searchPage.includes("search-restore-locate-dialog") &&
      searchPage.includes("查找盘笼所在设备") &&
      searchPage.includes("fanoutByRegion: false") &&
      !searchPage.includes("迁入站点扇出") &&
      !restoreTargetDialog.includes("迁入站点扇出") &&
      restoreTargetDialog.includes("使用网盘") &&
      locateMagazine.includes("callSiteRestoreMagazineCheck") &&
      locateMagazine.includes("本站未找到盘笼") &&
      locateMagazine.includes("fail(422, \"未找到盘笼所在设备\"") &&
      locateMagazine.includes("请更新站点设备") &&
      !locateMagazine.includes("业务系统") &&
      searchPage.includes("总控查找盘笼接口不可用") &&
      searchPage.includes("/api/search/folder-restore/cooldown") &&
      searchPage.includes("search-restore-folder-cooldown-dialog") &&
      searchPage.includes("5 分钟内不可以再次回迁") &&
      !searchPage.includes("回迁成功") &&
      !searchPage.includes("已回迁"),
    "物理位置登记口径（成功弹框 / 5分钟确认 / 去站点设备查看）"
  )

  const restorePhysical = await readFile("lib/search/restore-physical.ts", "utf8")
  check(
    "根目录 / 组路径时不被剥成空串",
    restorePhysical.includes("stripTrailingSlashesPreserveRoot") &&
      restorePhysical.includes('if (raw === "/") return "/"'),
    "OS 真有 / 时拼成 /文件名；空路径不臆造"
  )

  // 8. 回迁 API：缺字段应 400（需登录时可能 401，均不可伪装成功）
  const restoreRes = await fetch(`${BASE}/api/search/restore`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ targetSiteCode: "SH01" }),
  })
  const restoreBody = await restoreRes.json().catch(() => ({}))
  check(
    "POST /api/search/restore 缺物理位置时不返回成功",
    restoreRes.status !== 200 || restoreBody?.code !== 0,
    `HTTP ${restoreRes.status} code=${restoreBody?.code}`
  )
  check(
    "回迁响应不宣称执行完成",
    !JSON.stringify(restoreBody).includes("回迁成功") &&
      !JSON.stringify(restoreBody).includes("已回迁"),
    "文案合规"
  )

  // 7. 多种 siteCode 验证
  for (const sc of ["SH01", "BJ02", ""]) {
    const url = `${BASE}/api/search?q=x${sc ? `&siteCode=${sc}` : ""}`
    const r = await fetch(url)
    const j = await r.json()
    const scSource = j.data?.source ?? j.meta?.source
    check(
      `siteCode=${sc || "(empty)"} 返回真实或显式阻塞`,
      r.status === 200 &&
        (scSource === "opensearch" ||
          scSource === "es" ||
          scSource === "unified_file_index" ||
          scSource === "blocked_by_external_system"),
      `HTTP ${r.status} source=${scSource}`
    )
  }

  console.log(`\n=== Search: ${pass} pass, ${fail} fail ===`)
  process.exit(fail > 0 ? 1 : 0)
}

main().catch((err) => {
  console.error("❌ search test crashed:", err)
  process.exit(1)
})

export {}
