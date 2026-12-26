# Project Status

> **截至**: 2026-12-25
> **当前主线**: 统一检索完整文件夹回迁（含子目录）

## Sprint R.124 — 盘笼查找失败不再误报总控接口 404 (partial)

**目标**: 迁入单文件回迁查找盘笼失败时，页面不再把总控接口显示成 404，站点未开放盘笼查询接口时给出明确原因。

**对应**: `requirements.md` §4.1。状态：`partial`。

**交付**:
- `POST /api/search/restore-file/locate` 已在 52 部署；未登录 POST 返回 401，GET 返回 405
- 查找失败改为 HTTP 422，避免浏览器把业务失败显示成 `404 Not Found`
- 站点设备未能完成盘笼查询时，提示「请更新站点设备」
- 审查：`docs/database-analysis/sprint-r124-restore-locate-404-message-requirements-review.md`

**非宣称**: 回迁成功、requirements §4.1 complete。成都01站点设备当前运行进程仍需能响应盘笼查询后，查找才能完成。

## Sprint R.123 — 已完成推送的文件夹 5 分钟内不可再次回迁 (partial)

**目标**: 文件夹批次推送完成后，5 分钟内不可以再次回迁，并给出与文件回迁类似的提示。

**对应**: `requirements.md` §4.1。状态：`partial`。

**交付**:
- 检索页点击文件夹回迁时，若该文件夹最近一次批次推送已完成且未满 5 分钟，弹出提示并停止
- 统计接口同样拦截，避免绕过页面再次开批
- 审查：`docs/database-analysis/sprint-r123-folder-restore-cooldown-requirements-review.md`

**非宣称**: 回迁成功、requirements §4.1 complete。

## Sprint R.122 — 迁入单文件回迁先查找盘笼所在设备 (partial)

**目标**: 迁入后的单文件回迁不再提示扇出默认路径。先查找盘笼所在设备；未找到则提示各设备原因；找到后与未迁移一样选择该设备的默认路径或网盘，再只向该设备提交。

**对应**: `requirements.md` §4.1。状态：`partial`。

**交付**:
- 去掉「迁入站点扇出：各设备使用本设备默认回迁路径。」
- 发起回迁时显示查找盘笼所在设备的进度
- 未找到时沿用各设备「本站未找到盘笼」等现有原因
- 找到后打开默认路径 / 网盘选择，并向该设备提交
- 审查：`docs/database-analysis/sprint-r122-relocated-file-restore-locate-requirements-review.md`

**非宣称**: 回迁成功、requirements §4.1 complete。

## Sprint R.121 — 文件夹回迁显示并确认盘笼光盘类型 (partial)

**目标**: 文件夹回迁弹框在盘笼 RFID 和文件数之间显示光盘类型。类型来自中心库盘笼记录，不取目标挂载盘当前类型。未查到，或同一 RFID 有多种类型时，由用户选择。站点预置缺失盘笼时使用提交的类型。

**对应**: `requirements.md` §4.1。状态：`partial`。

**交付**:
- 中心库按 RFID 汇总 `unified_magazines` 的光盘类型；同一类型的多条记录直接采用
- 弹框增加光盘类型列；每个盘笼都有类型后才能确认
- 确认时把类型写入回迁批次，推送前随盘笼预置提交给站点
- 站点新增缺失盘笼时使用该类型，并按单面或双面写入盘位
- 审查：`docs/database-analysis/sprint-r121-folder-restore-magazine-disc-type-requirements-review.md`

**非宣称**: 回迁成功、requirements §4.1 complete。

## Sprint R.120 — 回迁记录分文件夹和文件，并列出盘笼 (partial)

**目标**: 回迁记录弹框用文件夹 / 文件页签查看两种回迁，并列出涉及的盘笼。设备名称后显示 IP 和端口。表结构保持不变。

**对应**: `requirements.md` §4.1。状态：`partial`。

**交付**:
- 回迁记录弹框增加「文件夹」「文件」页签，各自翻页
- 记录列出盘笼；多个盘笼用逗号分隔
- 设备显示为名称（IP:端口）
- 单文件记录补记 `magazine_rfid`，已有记录可从审计回填
- 审查：`docs/database-analysis/sprint-r120-restore-history-file-tab-magazine-requirements-review.md`

**非宣称**: 回迁成功、requirements §4.1 complete。

---

## Sprint R.119 — 文件夹回迁弹框分开显示名称和路径 (partial)

**目标**: 文件夹回迁弹框把文件夹名称和路径分行展示，文件数量不再写可提交数。

**对应**: `requirements.md` §4.1。状态：`partial`。

**交付**:
- 弹框顶部改为「文件夹」和「路径」两行
- 统计行改为「文件 N 个。状态：… · 批次 …」
- 审查：`docs/database-analysis/sprint-r119-folder-restore-name-path-requirements-review.md`

**非宣称**: 回迁成功、requirements §4.1 complete。

---

## Sprint R.118 — 回迁记录分列展示并分页 (partial)

**目标**: 回迁记录按站点、设备、挂载盘、文件数量、任务号分列展示，并支持分页。

**对应**: `requirements.md` §4.1。状态：`partial`。

**交付**:
- 回迁记录不再把目标信息挤在一行
- 每条记录列出站点、设备、挂载盘、文件数量、任务号
- 回迁记录按页查询，每页 10 条
- 审查：`docs/database-analysis/sprint-r118-restore-history-fields-pagination-requirements-review.md`

**非宣称**: 回迁成功、requirements §4.1 complete。

---

## Sprint R.117 — 文件夹回迁弹框显示本次文件夹 (partial)

**目标**: 文件夹回迁弹框显示本次选择的文件夹，并去掉清单发送完成后的约 5 分钟同步提示。

**对应**: `requirements.md` §4.1。状态：`partial`。

**交付**:
- 弹框顶部显示「本次文件夹」名称和路径
- 去掉「总控任务管理需等待站点设备同步后才会出现（约 5 分钟）。」
- 审查：`docs/database-analysis/sprint-r117-folder-restore-selected-folder-requirements-review.md`

**非宣称**: 回迁成功、requirements §4.1 complete。

---

## Sprint R.116 — 文件夹回迁指定挂载盘并预置缺失离线盘笼 (partial)

**目标**: 用户选择站点设备及其挂载盘。推送前调用站点接口，按 RFID 检测 `tbl_magzines`；不存在则写入离线盘笼和盘位，已存在则不改状态。

**对应**: `requirements.md` §4.1「支持从检索结果直接发起回迁任务」。状态：`partial`（预置和登记链路已改；真实取盘、离线暂停仍依赖站点回迁服务）。

**交付**:
- 弹框增加挂载盘选择，确认时提交 `libId`
- 总控推送前调用 `POST /unified-restore-magazine-ensure`
- 站点按 RFID 查询；缺失时写入 `mag_order` 为空的 `tbl_magzines` 和对应 `tbl_slots`
- 站点登记待回迁时，已存在的离线盘笼不再按 `MAGAZINE_OFFLINE` 拒绝；查无 RFID 仍失败
- 中心库 `unified_restore_job_sites` 增加 `lib_id`
- 审查：`docs/database-analysis/sprint-r116-folder-restore-magazine-ensure-requirements-review.md`

**非宣称**: 回迁成功、盘笼已上线、站点已执行物理取盘、requirements §4.1 complete。

---

## Sprint R.115 — 文件夹回迁汇总盘笼并手动指定站点设备 (partial)

**目标**: 文件夹回迁只展示完整目录涉及的多个盘笼，由用户手动选择站点设备后，把可回迁文件批量推送到该设备。总控不再查询盘笼所在设备，也不再查询盘笼是否在线。

**对应**: `requirements.md` §4.1「支持从检索结果直接发起回迁任务」。状态：`partial`（登记链路按新流程改完；真实取盘执行仍 blocked_by_site_change）。

**交付**:
- 弹框展示盘笼 RFID 和文件数
- 用户选择站点设备并选择该设备回迁路径后确认发起
- 确认后把本批可回迁文件打上所选站点，只向这一站推送
- 去掉总控盘笼预检调用；未再使用的 `GET /api/search/folder-files/summary` 和预检实现移到 `deprecated/`
- 审查：`docs/database-analysis/sprint-r115-folder-restore-manual-site-requirements-review.md`

**非宣称**: 回迁成功、站点已执行物理取盘、requirements §4.1 complete。

---

## Sprint R.114 — 文件夹回迁清单发送完成后跳转站点设备 (partial)

**目标**: 文件夹回迁清单发送到 100% 后，提供与单文件回迁相同的「去站点设备查看」入口。对应多个站点设备时，按站点分别展示多个按钮。

**对应**: `requirements.md` §4.1「支持从检索结果直接发起回迁任务」、§4.1「跳转至对应站点系统详情页」。状态：`partial`（跳转只打开站点任务列表；真实取盘仍 blocked_by_site_change）。

**交付**:
- 清单发送完成后提示查看站点设备任务列表
- 一个成功站点显示一个「去站点设备查看」按钮；多个站点显示多个按钮
- 跳转复用站点 SSO，落地 `/task-list`
- 审查：`docs/database-analysis/sprint-r114-folder-restore-site-jump-requirements-review.md`

**非宣称**: 回迁成功、站点已执行物理取盘。100% 只表示清单发送完成。

---

## Sprint R.113 — 任务详情关联总控回迁记录 (partial)

**目标**: 业务系统停止推送 `tbl_restore_file` 后，任务管理按站点任务号关联总控自己的回迁记录。文件夹回迁展示所选文件夹和目标位置；单文件回迁展示该文件和目标位置。不展示逐文件错误，整体状态看同步过来的任务。

**对应**: `requirements.md` §4.1「支持从检索结果直接发起回迁任务」、§4.2「查看与监控所有刻录、回迁任务的执行进度、状态」。状态：`partial`（展示链路改为总控记录；真实取盘执行仍 blocked_by_site_change）。

**交付**:
- 新增 `unified_restore_file_records`，单文件回迁登记成功后写入文件路径、目标位置、站点任务号
- 文件夹回迁继续使用已有 `unified_restore_jobs` / `unified_restore_job_sites`，不长期保存全部文件
- 任务列表和详情不再读取 `unified_restore_files`
- 任务详情去掉逐文件回迁状态和说明；无总控记录时显示「总控无此回迁记录」
- 审查：`docs/database-analysis/sprint-r113-restore-record-display-requirements-review.md`

**非宣称**: 回迁成功、站点已执行物理取盘、requirements §4.1 complete。

---

## Sprint R.112 — 回迁批次文件明细表 (partial)

**目标**: 确认发起后按批次建立普通明细表，推送按文件标记是否已推送，进度和重启续传都读这张表；批次终态后删除。

**对应**: `requirements.md` §4.1「支持从检索结果直接发起回迁任务」。状态：`partial`（清单登记与推送标记；真实取盘执行仍 blocked_by_site_change）。

**交付**:
- 弹框查询阶段按批次创建 `restore_file_<批次号>`，写入文件夹和文件
- 确认发起后不再重扫 ES；推送、进度、续传和文件列表都读该表
- 未确认时点取消：删除明细表和待确认记录
- 站点接收或同任务已存在后，将该文件标为已推送；进度不超过计划数
- 站点拒绝文件时立即停止，展示站点原因；空任务不改成运行中
- 站点只判断任务是否处于接收状态，不因其他任务已登记同一文件而拒绝
- 清单发送到 100% 且批次状态为已发送时，进度条旁显示完成标记
- 批次成功或失败后 `DROP TABLE`
- 审查：`docs/database-analysis/sprint-r112-restore-file-table-requirements-review.md`

**非宣称**: 回迁成功、站点已执行物理取盘、requirements §4.1 complete。

---

## Sprint R.111 — 统一检索完整文件夹回迁 (partial)

**目标**: 检索页对文件夹发起回迁时，统计当前目录及全部子目录文件，按盘笼只读预检并定位站点设备，全部通过后总控落回迁清单，站点按 `task_id` 分批接收文件。

**对应**: `requirements.md` §4.1「支持从检索结果直接发起回迁任务」。状态：`partial`（登记完成；真实取盘执行仍 blocked_by_site_change）。

**交付**:
- ES：按 `folder_path` 展开完整目录树；统计走 count + `magazine_rfid` 聚合
- 预检：未移位问当前站，已移位问迁入区域各站；恰好一站认领且在线才通过
- 总控表：`unified_restore_jobs` / `unified_restore_job_sites`，只记汇总
- 下发：各站先建任务 `status=20`，再按 `task_id` 分批推送；`last=true` 后改为 `1`
- 检索页：弹框显示统计/预检/推送进度；文件列表按当前目录查询子文件夹与文件并翻页，点文件夹进入下级；页头「回迁记录」查看历史批次，检查未通过的不记入
- 契约：`docs/source/site-restore-files-api-v1.md`
- 审查：`docs/database-analysis/sprint-r111-folder-restore-requirements-review.md`

**非宣称**: 回迁成功、站点已执行物理取盘、requirements §4.1 complete。`tbl_restore_file` 明细回推总控本轮不做。

---

## Sprint R.109 — 统一检索当前文件夹回迁 (partial)

**目标**: 检索页对当前文件夹发起回迁时，只展开本层文件（不含子目录），按盘笼汇总、按站点选路径，分批登记站点待回迁。

**对应**: `requirements.md` §4.1「支持从检索结果直接发起回迁任务」。状态：`partial`（登记完成；真实取盘执行仍 blocked_by_site_change）。

**交付**:
- ES：hit 透出 `folderId`；按归档站 + `volume_id` + `folder_id` 查本层文件
- 总控 API：`GET /api/search/folder-files`、`GET /api/search/folder-files/summary`、`POST /api/search/restore-folder`
- 检索页：文件夹回迁弹框（盘笼摘要、本层文件分页、按站点选路径；移位组默认路径、不选网盘）
- 下发：总控扫 ES，批大小 200，按站点调用 `/unified-restore-files`；移位组区域扇出；A 站路径不传 B 站
- 站点 Nw/Central：`POST /unified-restore-files` → `center_restore_files_register`；一站一任务，`last=true` 仅表示清单收齐
- 契约：`docs/source/site-restore-files-api-v1.md`
- 审查：`docs/database-analysis/sprint-r109-folder-restore-requirements-review.md`

**非宣称**: 回迁成功、站点已执行物理取盘、子文件夹已回迁、requirements §4.1 complete。

---

## Sprint R.108 — 站点预警邮件提醒 (partial)

**目标**: 站点预警有数据时按站点收件人发邮件；防全量重推重复发；首次启用不刷历史。

**对应**: `requirements.md` §2.1 通知相关责任人。状态：`partial`（通道+台账+UI 完成；真发依赖 config SMTP）。

**交付**:
- DDL：`early_warning_mail_settings` / `recipients` / `sent`（`databases/sprint-r108/01-early-warning-mail.sql`）
- `config.json` → `mail`（smtp + from + dryRun）；页面不配 From/SMTP
- 扫描：instrumentation；基线 `skipped_baseline`；顾问锁；按 `triggered_at` 升序串行
- API：mail-settings / mail-sent / mail-test；UI：`/early-warning` 邮件提醒配置
- 审查：`docs/database-analysis/sprint-r108-early-warning-mail-requirements-review.md`
- 自检：`pnpm selfcheck:ew-mail`

**非宣称**: 站点已处理预警；未配 SMTP 时已完成真发；硬件离线探针告警。

---

## Sprint R.107 — 全局区域筛选 (partial)

**目标**: 顶部站点选择器支持区域-站点树；点区域写入 `?regionCode=`；列表 API 按区域∩权限过滤；空区域空数据。

**对应**: `requirements.md` §2.1 统一视图。状态：`partial`。

**交付**:
- Context：`regionCode` + URL/localStorage；site 覆盖 region
- UI：`SiteSelector` 树；一级 `·区域`/`·站点`；未挂靠站点平铺（无「未分区」项）
- Scope：`resolveRequestScope`；tasks/dashboard/early-warning/packages/racks/volumes/trend/logs 等
- 动作门禁：SSO / 新建任务 / 同步 trigger 仍要求具体站
- 审查：`docs/database-analysis/sprint-r107-region-scope-requirements-review.md`
- e2e：`pnpm e2e:region-scope`

**非宣称**: 检索/日志页已跟顶部区域；区域可下发控制。

---

## Sprint R.106 — 盘笼再迁与仅最新可撤 (partial)

**目标**: 登记原位置改为「区域→盘笼」；支持迁入后再迁；同一 RFID 仅最新登记可撤销；历史按已登记 RFID 筛选。

**对应**: `requirements.md` §4.3 盘笼移位登记。状态：`partial`。

**交付**:
- DDL：`source_site_code` / `source_device_ip` 可空（`databases/sprint-r106/01-cage-move-source-nullable.sql`）
- API：`/api/racks/magazines/by-region`；登记/撤销/RFID 筛选；无站级裁剪
- UI：移位 Dialog 区域选笼；历史 RFID 筛选；非最新撤销置灰
- 审查：`docs/database-analysis/sprint-r106-cage-remigrate-requirements-review.md`

**非宣称**: 站点已物理移笼；再迁后一定有盘位叠加。

---

## Sprint R.105 — 站点区域排序与站点列表分组 (partial)

**目标**: 总控可调整站点区域顺序；站点列表同一区域显示在一起，区域内按站点名称排。

**对应**: `requirements.md` §2.1 站点配置展示。状态：`partial`（排序/分组完成；§2.1 站点 CRUD/启停未做）。

**交付**:
- DDL：`site_regions.sort_order`（`databases/sprint-r105/01-site-region-sort.sql`）
- API：`PUT /api/sites/regions/reorder`；`GET /api/sites` 按区域序+名称
- UI：站点区域 Tab 拖拽；站点列表分组分隔
- 审查：`docs/database-analysis/sprint-r105-requirements-review.md`
- e2e：`pnpm e2e:site-region-sort`

**非宣称**: 站点新增/禁用/删除已完成；业务系统会推送区域顺序。

---

## Sprint R.103 — 站点区域维护 (partial)

**目标**: 总控维护「站点区域」并挂靠业务站点（上海1/2/3 → 上海）；不改业务系统推送。

**对应**: 盘笼移位前置（地区/区域归属）。状态：`partial`（CRUD + 挂靠完成；移位目标改区域 / 回迁扇出未做）。

**交付**:
- DDL：`site_regions` + `sync_sites.region_code`（`databases/sprint-r103/01-site-regions.sql`）
- API：`/api/sites/regions`、`/api/sites/regions/[code]`（读 `sites:list`，写 `platform:operate`）
- UI：站点管理 Tab「站点区域」；站点列表展示「所属区域」

**非宣称**: 盘笼移位已按区域下发；业务系统会推送区域。

---

## Sprint RBAC-M — 菜单级细粒度权限 (partial)

**目标**: 功能权限与侧栏菜单共用权限码；拆掉 `platform:read` 大一统；审计员仅审计日志。

**对应**: `requirements.md` §3.2（总控侧）/ §6.2.4。状态：`partial`（总控菜单+读 API 可用；自定义角色与站点内设备/卷 ACL 未做）。

**交付**:
- `lib/auth/permissions-catalog.ts` + `menu-permissions.ts`
- 一次性迁移 `rbac.menu_permissions_v1`；审计员仅 `audit:read`
- 侧栏按 session 过滤；RouteGuard 无权限重定向
- 角色 Tab：可访问菜单推导 + 权限勾选保存（`group_admin` 锁定）
- `pnpm e2e:rbac-menus`；审查 `docs/database-analysis/sprint-rbac-m-requirements-review.md`

**非宣称**: 站点内设备/卷细粒度、自定义角色 CRUD、改权限后免重新登录。

---

## Sprint R.101 — 站点预警同步与只读列表 (partial)

**目标**: 修复 `tbl_early_warning` / feedback 推包字段映射，提供跨站「站点预警」只读列表；与控制台「调度告警」分离。

**对应**: `requirements.md` §2.1 站点监控相关。状态：`partial`（只读可见；处理/通知未做）。

**交付**:
- Dispatcher：`type/s_level/title/create_date/status/lib_id` 与 feedback `early_warning_id/content/user_name` 对齐
- DDL：`unified_early_warnings.status/lib_id`、`unified_early_warning_feedbacks.user_name`
- `GET /api/early-warning` 筛选 + 反馈只读；页面 `/early-warning`
- 审查：`docs/database-analysis/sprint-r101-site-early-warning-requirements-review.md`

**非宣称**: 总控可处理预警、已通知责任人、历史脏数据无需重推即可完整。

---

## Sprint R.99 — ADFS OIDC 单边能力 (partial)

**目标**: 在药明尚未发放 Client ID/Secret 时，补齐总控侧授权码链路、登录入口、AD↔站点映射与审计 provider。

**对应**: `requirements.md` §2.2 / §2.1.2。REQ-2.2.1 仍为 `partial`。

**交付**:
- ADFS 端点 `{issuer}/oauth2/authorize|token`；callback 真换 token + JWKS 验签；未配置 302 回 `{PUBLIC_APP_URL}/login?sso=not_configured`，不发会话；对外 Origin 统一 `lib/http/public-origin.ts`，不使用监听地址 `0.0.0.0`
- 登录页「企业 AD 登录」；退出可带 ADFS logoutUrl
- 表 `auth_site_user_mappings` + `/api/auth/account-mappings` CRUD + `/users`「站点账号映射」（按当前账号，不区分 AD/密码）
- 站点 SSO ticket 用户名优先映射表；无映射则总控用户名
- `pnpm e2e:adfs-oidc`；审查 `docs/database-analysis/sprint-r99-adfs-oidc-requirements-review.md`

**非宣称**: 真域账号登录成功、Claim 字段已与药明对齐、映射已同步到站点。

---

## 任务文件报表后台导出

**目标**: 任务「导出报表」改为后台作业；`config.export.taskFiles.rowsPerFile`（默认 100000）控制每 CSV 行数；未超阈值下载 CSV，超过则分片后用 `archiver` 打 ZIP；`retainDays`（默认 30）定时清理过期 `done`/`failed` 产物，不删正在打包的作业。

**交付**: `POST /api/tasks/[id]/files/export` → job；`GET .../jobs/[jobId]` 轮询；`GET .../download` 下载；产物目录 `export.taskFiles.dir`（默认 `data/export-jobs`）；`instrumentation` 启动日清。

**非宣称**: 导出即时完成、千万级可在请求内同步返回。

---

## 跨站回迁登记（物理位置，register_only）

**目标**: 检索「发起回迁」校验物理位置六元组齐全后，调目标站 `POST /unified-restore-file`：站点创建 `tbl_task`（`task_type=1`/`task_mode=2`）并 `INSERT tbl_restore_file`（含 `task_id`/`size`/`restore_root_path`，`restore_status=1`），**不写** `tbl_task_items`，**不执行**物理回迁。

**对应**: `requirements.md` §4.1（从检索发起回迁）。状态：`partial`（落库完成；真实取盘执行仍 blocked_by_site_change）。

**交付**:
- 总控：`POST /api/search/restore`；校验 magazine_rfid、slot_order、disc_side、file_path、file_hash；可选 `size` / `restoreRootPath`；直调站点业务地址
- 总控路径选择：检索页弹框；`GET/POST /api/sites/:id/restore-target`（`:id` 可为 site_code）代理站 `/unified-restore-path`、`/unified-local-dir`（默认配置路径或网盘挂载下钻；扇出不统一指定）
- 站点 Nw：`/unified-restore-file`（body `restore_root_path` 优先，否则 `unifiedDisc.restore.path`）；`/unified-restore-path`；`/unified-local-dir`
- Central：`center_restore_file_register` → `tbl_task` + `tbl_restore_file`（无 task_items）
- 字段映射：`device_ip→lib_ip`，`magazine_rfid→mag_rfid`，`file_path→file_full_path`，`file_hash→hash`，`disc_side→disc_side`，`size→size`，路径→`restore_root_path`
- Toast：「回迁记录已提交…」，禁止「回迁成功」
- 契约：`docs/source/site-restore-file-api-v1.md`
- **R.100 展示链路**：站点推送 `tbl_restore_file` → 总控 `unified_restore_files`；任务详情对 `task_type=1`+`task_mode=2` 展示回迁文件路径 / 目标路径 / 状态 / `restore_comment`

**非宣称**: 站点已执行回迁、光盘已取出、需求 complete。

---

## Sprint R.98 — 跨站点盘笼移位登记 (partial)

**目标**: 人为把盘笼从站点 A 迁到站点 B 后，在总控登记 RFID 与两端设备 IP/port；统一检索选目标站时按登记表扩 `magazine_rfid`，结果展示按最新登记覆盖站点/设备（不改 OpenSearch 文档）。

**对应**: `requirements.md` §4.3.1 / §4.1.1。REQ-4.3.1 仍为 `partial`（缺站点自动上报、缺站点执行回写）。

**交付**:
- 中心表 `unified_cage_move_register`（`pnpm db:init` 已登记）
- `GET/POST /api/racks/cage-moves`，`DELETE /api/racks/cage-moves/[id]`；顶部 Dialog 登记；下方「盘笼移位」Tab 仅历史（已去掉「数据恢复」Tab）
- 检索/count/export：`(source_site_id IN selected AND RFID NOT IN outbound) OR RFID IN inbound`；取消登记后该 RFID 不再扩条件
- 检索结果列表/导出：站点后展示盘笼；设备与归档存储卷改到详情；有移位登记时站点/设备按最新目标覆盖
- 光盘库设备详情盘位：有入站移位登记时按 RFID 映射原设备同笼历史 `disc_type`/容量展示（推送落库不变；撤销登记回退当前设备态）
- Toast：「盘笼移位已登记到总控…」/「已撤销这次移位登记…」，禁止「移位成功」
- `pnpm e2e:cage-move`；审查 `docs/database-analysis/sprint-r98-requirements-review.md`

**非宣称**: 站点已执行移位、ES 文档已改归属、回迁完成、站点盘位业务数据已恢复。

---

## Sprint R.94 — Final Acceptance Closeout (进行中)

**目标**: 在 PR #7 已合并的 `main` 基础上, 完成最后一轮开发交付验收: 从零部署复验、requirements 逐项状态核查、前端产品化文案复查、mock/obsolete 入口清理、admin seed 可用性、README/部署文档收口。

**当前边界**:
- 本地 requirements 开发闭环作为交付候选验收。
- 不声称生产 HA/k8s、真实站点长期运行、企业 SSO/RBAC、真实任务控制执行回写完成。
- 所有完成结论必须以 `docs/database-analysis/sprint-r94-final-acceptance-review.md` 的当前命令证据为准。

**R.93 已合并基线**:
- PR #7 已合并到 `main`。
- 已打通小/中表 dispatcher、racks/volumes 真实数据、ES 9201 本地路径、env:init 主路径、核心 e2e。
- R.94 只做最终验收和收尾, 不新增 requirements 外功能。

---

> **截至**: 2026-06-24
> **Sprint**: Sprint R.83.2 RBAC + 字典 + 日志 15 张业务表接入
> **当前主线**: 中心库统一表 28 → 43 张(15 张 RBAC/字典/日志/凭据),5 个 CRUD API,3 个 /users Tabs,audit matrix round 字段升级

---

## Sprint R.83.2 — RBAC + 字典 + 日志 15 张业务表接入(已完成)

**目标**:中心库 `unified_*` 业务表从 28 张扩展到 43 张,新增 RBAC/字典/日志/凭据族,落地 CRUD API + UI Tabs。

**交付**:
- 15 张 DDL(`databases/sprint-r83.2/01-rbac-dict-log-tables.sql`)— Task 1+2,commit `689d1ae` `03ba03e`
- 白名单 28→43 + self-check — Task 3,commit `84b79d8`
- 15 个新 dispatcher handler — Task 3(含)、Task 4 commit
- 5 个 CRUD API(`/api/rbac/{roles,dicts,logs,credentials,users-mfa}`)+ self-check — Task 5,commit `ab2b340`
- 3 个 UI Tabs(`/users` 页 角色权限/字典/日志与凭据)+ self-check — Task 6,commit `d6cadf2`
- audit matrix round 字段实时查仓储 — Task 7,commit `d407dcb`
- 治理矩阵文档 15 行 R.83.2 标记 + 桶分布表更新 — Task 8,commit `82dfe8a`
- README §5.3.6 + PROJECT_STATUS + ROADMAP — Task 9(本任务)

**测试结果**:
- `pnpm exec tsc --noEmit` — clean
- `pnpm smoke:sync` — pass
- `pnpm test:r83.2-whitelist` — pass
- `pnpm test:r83.2-api` — pass
- `pnpm test:r83.2-ui` — pass
- `pnpm test:matrix-round` — pass
- `pnpm audit:center-db --strict --matrix` — pass(unifiedCount=43)

**已知遗留**(非本 Sprint 范围,已记入 requirements review):
- `e2e:site-agent-sync` HTTP 207 partial 失败(pre-existing,无关本 Sprint)
- 大表 `tbl_file_*` / `tbl_folder_*` 仍 `blocked_by_external_system`
- 剩余 98 张 `R.83.3+` 业务表待后续 Sprint 推

## Sprint R.83.3 — 检查巡检族 15 张业务表接入(已完成)

**目标**:中心库 `unified_*` 业务表从 43 张扩展到 58 张,新增 tbl_check_* 检查巡检族,落地 CRUD API + /check 新页,新增 Task 11 真实端到端同步验证(修复 R.83.1/R.83.2 遗留的 mock-only gap)。

**交付**:
- 15 张 DDL(`databases/sprint-r83.3/01-check-inspection-tables.sql`)— Task 1+2,commits `7330b27` `ae6348d` `183f8a5`(命名修正)
- 白名单 43→58 + self-check — Task 3,commit `0f18ad9`
- 15 个新 dispatcher handler + composite 支持 — Task 4,commits `138e6f7` `5f808cc`
- 2 个 CRUD API(`/api/check/{inspections,patrols}`)+ self-check — Task 5,commit `e759c15`
- /check 新页 5 Tabs + nav 注入 — Task 6,commit `ebfdf11`
- audit matrix round R.83.3 范围 + 桶分布 98→83 — Task 7+8,commits `dfd03c9` `973b74b`
- README §5.3.7 + PROJECT_STATUS + ROADMAP — Task 9(本任务)

**关键修复**:R.83.3 早期 plan 误判命名冲突,经用户指出后修正 `unified_check_files_2/_pl` → `unified_check_file/unified_check_files`(clean names)。R.83.1 实际是 `unified_receipt_files`,无冲突。

**测试结果**:tsc clean, smoke pass, whitelist 10/10, api 12/12, ui 20/20, matrix 16/16, audit 0 fail。

**已知遗留**:`Task 11 真实点击同步`与 requirements review 是下一个任务,Task 11 是 R.83.3 与之前 Sprint 最大的差异。

## Sprint R.83.4 — 存储卷 + 调度/接口 + 设备业务族 15 张业务表接入(已完成)

**目标**:中心库 `unified_*` 从 60 → 75 张,新增 tbl_volume_* + tbl_schedule_* + tbl_register_* + tbl_interface_task + tbl_hot_backup/restore + tbl_device_device + tbl_drivers + tbl_raid_group + tbl_hd_manager,落地 2 API + 2 Tabs,**新增多站点真同步验证**。

**交付**:
- 15 张 DDL(`databases/sprint-r83.4/01-storage-schedule-tables.sql`)— Task 1+2,commits `9d4f0f8` `c1125e8`
- Legacy `unified_drivers` rename 为 `_legacy`,按 R.83.4 标准重建(透明披露的命名冲突修复)
- 白名单 58→73 + self-check + R.83.3 sanity fix — Task 3+fix,commits `1ef0153` `4b40381` `947cd75`
- 15 个新 dispatcher handler — Task 4,commit `35d94d7`
- 2 个 CRUD API(`/api/volume/storage` + `/api/schedule/ops`)+ self-check — Task 5,commit `4608517`
- /check 加 2 Tabs(存储卷 + 调度运维)共 7 tabs(复用,不新建页) — Task 6,commit `2e0a318`
- audit matrix round R.83.4 + 桶分布 83→68 — Task 7+8,commits `2e74ace` `f95056e`
- 多站点真同步(SH01 + BJ02 + UNIQUE 隔离验证)— Task 9,commit `d1bde21`

**关键修复**:
1. R.83.4 早期 plan 误判命名冲突,经用户提醒"总控不是只照搬"后,修正 `unified_drivers` legacy 命名,符合多站点隔离原则
2. R.83.3 sanity check 的 `=== 58` 字面量与 R.83.4 后 `length=73` 冲突,改为 `>= 58`

**测试结果**:tsc clean, smoke pass, whitelist 11/11, api 12/12, ui 26/26, matrix 18/18, audit 0 fail, e2e 多站点真同步 PASS。

**审计**: `docs/database-analysis/sprint-r83.4-requirements-review.md`

## Sprint R.83.5 — 数据接收 + 告警 + 媒体族 15 张业务表接入(已完成)

**目标**:中心库 `unified_*` 从 75 → 90 张,新增 tbl_data_receive_* + tbl_early_warning_* + tbl_disc_* + tbl_evidence_* + tbl_verify_* + tbl_download/upload,落地 6 API + 2 Tabs。

**交付**:
- 15 张 DDL(`databases/sprint-r83.5/01-data-warning-media-tables.sql`)— Task 1+2,commit `b3029f0`
- 白名单 73→88 + self-check — Task 3,commits `d56bf6a` `e9106fe` `6836be9`(包括 R.83.4 test literal 修复)
- 15 个新 dispatcher handler — Task 4,commit `6836be9`
- 6 个 CRUD API(`/api/data/{receive,classification}` + `/api/early-warning` + `/api/media/disc` + `/api/evidence-verify` + `/api/transfer`)+ self-check — Task 5,commit `1de4bb9`
- /check 加 2 Tabs(数据接收 + 告警媒体)共 9 tabs(复用)— Task 6,commit `73ebe73`
- audit matrix round R.83.5 + 13 irregular plural overrides — Task 7,commit `bebc436`
- 治理矩阵文档 15 行 R.83.5 标记 + 桶分布 68→53 — Task 8,commit `75451c1`

**命名一致性**:R.83.5 spec 用复数命名(`unified_data_receive_lists` 等),与 R.83.3/R.83.4 clean plural pattern 一致;矩阵文档 row 列同步更新到复数。

**审计**: `docs/database-analysis/sprint-r83.5-requirements-review.md`

## Sprint R.83.6 — ISO + 元数据 + 系统族 15 张业务表接入(已完成)

**目标**:中心库 `unified_*` 从 90 → 105 张,新增 tbl_iso_* + tbl_meta_data + tbl_sys_* + tbl_mount_* + tbl_buffer_* + tbl_cd_cabinet + tbl_film_operat + tbl_ft_* + tbl_back_window + tbl_zip_file + tbl_temp_slots + tbl_lib_group,落地 3 API + 2 Tabs。

**交付**:
- 15 张 DDL(`databases/sprint-r83.6/01-iso-meta-system-tables.sql`)— Task 1+2,commit `2d53cbd`
- 白名单 88→103 + self-check — Task 2,commits `fdbd386` `faf2780`
- 3 个 CRUD API(`/api/system-config` + `/api/iso` + `/api/file-ops`)+ self-check — Task 3,commit `4b37eb0`
- /check 加 2 Tabs(系统配置 + ISO 与文件)共 11 tabs(复用)— Task 3,commit `c67d8ea`
- audit matrix round R.83.6 + 14 irregular plural overrides — Task 4,commit `6185fba`
- 治理矩阵文档 15 行 R.83.6 标记 + 桶分布 53→38 — Task 5,commit `89969b6`

**命名一致性**:R.83.6 spec 用复数命名(`unified_iso_locations` / `unified_sys_configs` / `unified_back_windows` 等),与 R.83.3/R.83.4/R.83.5 clean plural pattern 一致;`tbl_sys` 语义化重命名为 `unified_sys_configs`;矩阵文档 row 列同步更新到复数。

**审计**: `docs/database-analysis/sprint-r83.6-requirements-review.md`

## Sprint R.83.7 — 导入导出 + 监控 + 系统辅助族 15 张业务表接入(已完成)

**目标**:中心库 `unified_*` 从 105 → 120 张,新增 tbl_csv_details + tbl_import_folder_* + tbl_upload_details + tbl_download_details + tbl_export_info + tbl_error_rate + tbl_escape + tbl_remote_backup + tbl_monitor_path + tbl_platform_monitor + tbl_site_monitor + tbl_project_monitor_files + tbl_task_folder,落地 3 API + 2 Tabs。

**交付**:
- 15 张 DDL(`databases/sprint-r83.7/01-csv-import-export-monitor-tables.sql`)— Task 1,commit `3655843`
- 白名单 103→118 + self-check — Task 2,commit `84533d2`
- 15 个新 dispatcher handler — Task 2,commit `cf402f8`
- 3 个 CRUD API(`/api/import-export` + `/api/monitor` + `/api/system-aux`)+ self-check — Task 3,commit `779599f`
- /check 加 2 Tabs(导入导出 + 监控运维)共 13 tabs(复用)— Task 3,commit `779599f`
- audit matrix round R.83.7 + 15 irregular plural overrides — Task 4,commit `d9b8212`
- 治理矩阵文档 15 行 R.83.7 标记 + 桶分布 38→23 + fallback `R.83.7+` → `R.83.8+` — Task 5,commit `8328f12`

**命名一致性**:R.83.7 spec 用复数命名(`unified_import_folder_datas` / `unified_export_infos` / `unified_error_rates` / `unified_escapes` / `unified_remote_backups` / `unified_monitor_paths` / `unified_platform_monitors` / `unified_site_monitors` / `unified_task_folders` 等);单数保留(`unified_csv_details` / `unified_upload_details` / `unified_download_details` / `unified_project_monitor_files`);矩阵文档 row 列同步对齐到 R.83.7 chosen names。

**审计**: `docs/database-analysis/sprint-r83.7-requirements-review.md`

## Sprint R.83.8 — 任务详情 + 槽位管理族 15 张业务表接入(已完成)

**目标**:中心库 `unified_*` 从 120 → 135 张,新增 tbl_task_items + tbl_task_print + tbl_task_certif_status + tbl_slot_file_* (6 张) + tbl_slot_folder_* (6 张),落地 3 API + 2 Tabs。

**交付**:
- 15 张 DDL(`databases/sprint-r83.8/01-task-slot-tables.sql`)— Task 1,commit `734ce2d`
- 白名单 118→133 + self-check — Task 2,commits `79ef26b` `b0055d8`
- 3 个 CRUD API(`/api/task-detail` + `/api/slot-files` + `/api/slot-folders`)+ self-check + /check 加 2 Tabs(任务详情 + 槽位管理)共 15 tabs — Task 3,commit `be9331f`
- audit matrix round R.83.8 + 15 irregular plural overrides + fallback `R.83.8+` → `R.83.9+` — Task 4,commit `06cf057`
- 治理矩阵文档 15 行 R.83.8 标记 + 桶分布 23→8 — Task 5,commit `cd23db5`

**命名一致性**:slot 文件/文件夹表保持单数(`unified_slot_file_*` 等,因为源表语义已是单数);`unified_task_items` / `unified_task_prints` / `unified_task_certif_statuses` 用 R.83.7 复数化规则。

**审计**: `docs/database-analysis/sprint-r83.8-requirements-review.md`

## Sprint R.83.9 — 收尾:备份/磁盘/下载辅助族 8 张业务表接入(已完成) — **128 张业务表全部接入**

**目标**:完成 **128 张业务表全部接入**目标(`tbl_file_*/tbl_folder_*` 大表走 ES/ClickHouse 独立路径)。

**交付**:
- 8 张 DDL(`databases/sprint-r83.9/01-final-8-tables.sql`)— Task 1,commit `b6b32d1`
- 白名单 133→141 + self-check — Task 2,commits `eb3de48` `6e508be`
- 2 个 CRUD API(`/api/final-batch-a` + `/api/final-batch-b`)+ self-check + /check 加 2 Tabs(备份辅助 + 下载等待)共 17 tabs — Task 3
- audit matrix round R.83.9 + 8 irregular plural overrides + fallback `R.83.9+` → `R.84+` — Task 4,commit `a4b9b74`
- 治理矩阵文档 8 行 R.83.9 标记 + 桶分布更新到 `R.84+ = 0` — Task 5,commit `926fec8`

**命名一致性**:`tbl_backup_db` → `unified_backup_dbs`、`tbl_disk_check` → `unified_disk_checks` 等所有 R.83.9 表用复数命名(suffix),与 R.83.7/R.83.5 pattern 一致。

**总进度(R.83.1-R.83.9)**:
- 中心库 `unified_*` 表:**143 张**
- 同步白名单:**141 项**
- 业务表 128 张全部接入(R.83.9 后 `R.84+ = 0`)
- 远端推送成功,主分支 `7f81424` 未动

**审计**: `docs/database-analysis/sprint-r83.9-requirements-review.md`

## Sprint R.83.1 — center-db-governance (2026-06-23)

- `databases/sprint-r83.1/01-department-receipt-tables.sql`: 15 张 unified_* 表 DDL(部门/工作区/项目/任务接收单/接收单/任务文件级/任务校验/任务-项目关系),均含 `(source_site_id, source_record_id)` 唯一约束、`synced_at NOT NULL`、GIN 索引
- `databases/sprint-2b0/init-docker.sh`: 新 DDL 接入 db:init 迁移链
- `lib/sync/package-schema.ts`: ALLOWED_PACKAGE_TABLES 13 → 28
- `lib/sync/package-dispatcher.ts`: 15 个新 dispatcher handler,inlineUpsert 支持 source_record_id 与复合 PK(`__composite__` 模式)
- `scripts/audit/center-db-integrity.ts`: 新增 `--matrix` flag,产出 `audit/center-db-matrix.json`
- `docs/database-analysis/r83-170-table-governance-matrix.md`: 170 张 tbl_* 逐行分类(15 R.83.1 + 13 already + 113 R.83.2+ + 29 never)
- `scripts/cleanup/center-db-test-pollution.ts`: 幂等清理 TEST_/PKG_TEST 行(默认 dry-run,--apply 才真删,清理前 dump 到 archive/),207 行已清理
- `app/api/sites/orphans/route.ts` + `lib/types/orphan-sites.ts`: GET orphan 详情端点(只读中心库,不连 restore)
- `app/sites/page.tsx`: "查看明细" 按钮 + Dialog(复用现有 Dialog,不新增独立页面)
- `README.md`: §5.3.2 finding 解读表 + §5.3.3 矩阵 JSON 字段 + §5.3.4 清理脚本 + §5.3.5 决策清单模板
- `pnpm audit:center-db --strict --matrix`: 20 checks, 0 fail, 1 warn(140 张未分类 tbl_* 属预期,后续轮推)
- req 状态不变(`partial`),为后续 R.83.2+ 创造前置条件

## Sprint card-layout-fix (R.78) — 卡片排版整体修复 (2026-06-22)

- DetailPanel 重构: 去 ScrollArea 包装,改 `h-full flex-1 min-h-0 overflow-y-auto`,父容器决定高度
- DetailRow value 加 `min-w-0 break-words dark:text-slate-100`,长 IP / 邮箱自动换行不撑爆
- Card 显式 `bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 overflow-hidden`
- CardHeader 加 `border-b border-slate-100 dark:border-slate-800`,标题 / 内容视觉分隔
- Drawer 内部 ScrollArea 改 `flex-1 min-h-0`(去掉 viewport 固定高度)
- 首页 dashboard 数字加 `tabular-nums`,alert message 加 `break-words line-clamp-2`
- `e2e:card-layout` 新增 25 项断言 100% 通过
- 顺手清理 `package.json` 的 dead `e2e:theme-background` 引用
- `REQ-§6.2` 视觉合规 R.78 增强

---

## Sprint dark-theme-overhaul (R.77) — 全平台暗色主题整体重做 (2026-06-22)

- 11 个 page.tsx + 30+ 组件 + Recharts + 状态映射函数 全部加 `dark:` 前缀变体
- `app/globals.css` 新增 12 个 CSS 变量(`--app-surface-2/3` / `--app-text-1/2/3/4` / `--app-info/warn/error/success` 系列)
- `styles/dark.css` 扩展 12 个色族覆盖(blue/amber/red/emerald/orange/indigo + purple/pink/sky/rose/violet/teal/cyan/fuchsia/lime/yellow)
- `lib/chart-theme.ts` 新文件: Recharts 动态 palette(lightPalette / darkPalette)
- `app/login/page.tsx` 用 `useTheme()` + mounted guard 动态背景,LoginCard 浅色玻璃/暗色玻璃双主题
- `e2e:dark-mode` 新增 44 项断言,100% 通过
- login (27) + theme-background (10) e2e 无回归
- `REQ-§6.2` 视觉合规 — 暗色主题从 `partial` → `complete`

---

## Sprint R.24 — 日志 XLSX 导出与签名边界 (2026-06-19)

- `/api/logs/export?format=xlsx` 改为真实 Excel 下载，输出 OOXML 二进制，不再返回 501 占位。
- `x-manifest` 新增 `signature` 元数据；未配置 `EXPORT_SIGNING_KEY_REF` 时显式 `blocked_by_config`，不伪造数字签名完成。
- `audit_log` 继续记录成功导出。
- `pnpm-workspace.yaml` 修复 `sharp` build approval 占位值，恢复脚本执行。
- `REQ-5.1.2` 仍是 `partial`：已完成 `/logs` Excel/CSV/JSON 真实导出，未完成证书签名、大文件分片、留存策略和刻录/回迁全量业务日志。

---

## Sprint R.25 — 悬浮助手去 mock (2026-06-19)

- `GlobalControlBall` 移除 `lib/mock/notifications` 和假状态文案。
- 真实接入 `/api/system/health`、`/api/system/db-health`、`/api/alerts`、`/api/control/commands`、`/api/sync/sites/status`。
- 系统页不再展示伪造的 `23%` CPU / `45%` 内存，而是改展示真实接口、告警、命令和 Agent 摘要。
- 新增阻塞页，显式展示 `blocked_by_auth`、`blocked_by_external_system`、`blocked_by_site_change`。
- 这是 `REQ-6.4.2` / `REQ-4.2.4` 的 partial 强化，不提升 requirements 完成率。

---

## Sprint R.26 — 平台 Auth 基座 (2026-06-19)

- `/login` 移除 mock 登录链路，改为调用真实 `/api/auth/login`。
- 新增 `auth_accounts` / `auth_login_audit` / `auth_role_permissions`，支持 scrypt 密码哈希、HttpOnly JWT cookie、登录审计、失败锁定和 RBAC 权限目录。
- 新增 `/api/auth/me` 和 `/api/auth/logout`，Header 与 RouteGuard 改读服务端 session。
- `ADFS/LDAP` 仍为外部 IdP 接入边界，不宣称企业直连完成。
- `blocked_by_auth` 从 9 项降到 6 项；requirements 完成率保持 `4/45 = 8.9%`。

---

## Sprint R.23 — 同步时效白盒证据 (2026-06-18)

- `e2e:site-agent-sync` 新增任务增量同步耗时断言：Agent 读取恢复库并写入中心库必须 `<=10s`。
- 本次白盒样本为 `<100ms`，证明当前小表增量 package 链路具备低延迟能力。
- 强化 `REQ-6.1.3` 的 partial 证据；不替代生产持续时延样本、百万级全量同步和长期运行验收。
- requirements 完成率保持 `4/45 = 8.9%`。

---

## Sprint R.22 — 手动同步触发 fail-closed (2026-06-18)

- 新增 `POST /api/sync/trigger`，当前返回 501 `blocked_by_site_change`，明确 Site Agent manual-sync command 通道未开放。
- `/sync` 新增“手动同步触发”阻塞态说明卡，不提供假按钮，不写同步日志，不伪造完成态。
- 扩展 `e2e:sync`，验证 API fail-closed 和页面阻塞态。
- 强化 `REQ-2.3.2` 的 partial 证据；requirements 完成率保持 `4/45 = 8.9%`。

---

## Sprint R.21 — 同步告警摘要闭环 (2026-06-18)

- `/sync` 新增“同步告警摘要”卡片，读取现有 `GET /api/alerts`。
- 告警来源限定为真实中心库 `sync_package_log` / `sync_table_log`，不接 ClickHouse，不伪造站点硬件告警。
- 扩展 `e2e:sync`，验证 `/api/alerts` 返回 sync/table 告警且页面接线存在。
- 强化 `REQ-2.3.2`、`REQ-2.1.3`、`REQ-6.4.2` 的 partial 证据。
- requirements 完成率保持 `4/45 = 8.9%`；未把通知通道、硬件监控或生产部署标成完成。

---

## Sprint R.20 — Command Center UI redesign + 日志检索完成 (2026-06-18)

- 首页首屏改为 Command Center，集中展示站点 Agent、同步包、控制队列、告警和核心 KPI。
- Command Center 只消费现有真实 API，不新增页面/API/表，不使用 mock fallback。
- `e2e:all` 改为自检 runner：自动加载 `.env.local`、检查健康状态、必要时启动 `pnpm dev`。
- `/logs` 新增错误码、设备ID、任务类型检索，`GET /api/logs` 同步支持结构化过滤。
- 新增 `e2e:command-center`，扩展 `e2e:logs`。
- `REQ-5.1.3` 从 `partial` 提升为 `complete`。
- requirements 完成率提升为 `4/45 = 8.9%`。

---

## Sprint R.19E — 任务与控制前端整合 (2026-06-15)

- `/tasks` 收敛为“任务列表 / 控制命令”双视图，控制结果读取真实 `control_command`。
- 命令视图每 5 秒刷新，区分 pending、running、success、failed、unsupported 和历史 DRY_RUN。
- 侧栏移除重复“控制命令”入口；`/control` 保留 307 兼容跳转。
- 顶部无事件搜索框改为真实 `/search` 导航，并明确标注“待 ES”。
- 未新增 API、页面或表；requirements 完成率保持 `3/45 = 6.7%`。

---

## Sprint R.19D — 节点跳转与 Site Agent 暂停/继续闭环 (2026-06-15)

- 总控删除重复的本地任务创建表单，按 `SITE_NODE_TASK_CREATE_URL_<SITE>` 跳转节点；当前 SH01 地址为空，按钮 fail closed。
- site-control poll/ack/result 升级为请求级 HMAC、时间窗、siteCode 绑定和 nonce 防重放。
- `control_command` 使用 `FOR UPDATE SKIP LOCKED` 原子租约；final result 支持幂等和冲突拒绝。
- 独立 Agent 新增耐久控制 store、HTTP transport、PostgreSQL adapter 和控制协调器。
- 暂停仅允许官方运行状态到 20；继续恢复持久化暂停前状态，纠正历史 `resume=0` 假设。
- 恢复库真实 E2E 完成 `19→20→19`，并验证中心 command、audit、立即同步和 heartbeat capability。
- Settings 增加 secret-free Auth 配置状态边界，不实现假 JWT/RBAC。
- reset/priority/inspect/recovery、节点 URL 和生产 Agent 部署仍未完成。
- requirements 完成率保持 `3/45 = 6.7%`；REQ-4.2.2 仍为 `partial`。

白盒说明：`docs/testing/r19d-site-agent-control-whitebox-guide.md`。

---

## Sprint R.19C — Site Agent 混合同步闭环 (2026-06-15)

- Agent 从 `SITE_DATABASE_URL` 读取完整测试站点库，不再依赖 `source_restore` exporter 脚本。
- 首次同步发送 13 张允许小表；`tbl_task` 后续按 `id + update_dt` 增量，其余 12 表按稳定 SHA-256 快照变化发送。
- 复用 `POST /api/sync/package` 的 HMAC、白名单、幂等、dispatcher 和 package/table 日志，不新增 API、页面或表。
- package 发送前原子写入本地 spool；中心未确认时不推进 watermark，重启后优先补传。
- heartbeat 上报真实 `lastSyncAt` 和 `spoolDepth`。
- 多站点真实数据暴露同源设备 ID 冲突后，`/api/racks/[id]` 已按 `siteCode` 限定设备，详情 396 个站点 slots 与设备 slots 96 条关系恢复一致。
- `pnpm e2e:site-agent-sync-core` 11/11、`pnpm e2e:site-agent-sync` 13/13 通过。
- `pnpm e2e:racks` 24/24 通过。
- 白盒 e2e 实测 13 表 bootstrap、无变化跳过、37 条真实任务增量、离线 spool、恢复补传和 duplicated 幂等。
- 未完成完整文件索引、角色/权限/部门关系、最终失败告警和生产站点长期部署。
- requirements 完成率保持 `3/45 = 6.7%`，本 Sprint 强化 4 个 `partial`，不虚升 `complete`。

下一步: R.19D 实现 Agent HTTP control poll/ack/result；同步侧随后补失败告警和实测延迟报告。

---

## Sprint R.19B — 独立 Site Agent heartbeat client (2026-06-12)

- 新增 `pnpm agent:site` 独立进程入口，默认周期 heartbeat，支持 `--once` 验收。
- Agent 在站点侧使用 `SITE_DATABASE_URL` 执行 `SELECT 1` 探活，并主动调用总控。
- secret/数据库 URL 只从环境读取；结构化日志仅显示 env key ref 和安全运行字段。
- 初始 control capability 全部 `supported=false`，不把未实现 adapter 宣称为真实控制。
- 新增 systemd service、空值环境模板和部署文档。
- `pnpm e2e:site-agent-client` 7/7 通过；SH01 runtime 实测
  `e2e-site-agent-client / r19b-e2e / reachable=true`。
- 尚未证明生产站点已安装长期运行，requirements 完成率保持 `3/45 = 6.7%`。

下一步: R.19C 实现真实小表 package push、重试、spool 和 batch 幂等。

---

## Sprint R.19A — Site Agent heartbeat 基础设施 (2026-06-12)

- 新增 `POST /api/site-agent/heartbeat`，使用请求级 HMAC-SHA256、5 分钟时间窗和数据库 nonce 防重放。
- 新增 `site_agent_runtime` / `site_agent_nonce` 中心表；只保存安全运行字段，不保存数据库 URL、密码或 secret。
- `/api/sync/sites/status` 聚合 Agent `online/degraded/stale/offline/not_registered`。
- `/sync` “每站点最新状态”新增 Site Agent 列；SH01 实测 `online / r19a-e2e`，BJ02 显示 `not_registered`。
- 新增 `pnpm e2e:site-agent` 并纳入 `e2e:all`，17/17 通过。
- 本单元不宣称独立 Agent、同步补传或控制执行完成，requirements 完成率保持 `3/45 = 6.7%`。

下一步: R.19B 实现站点侧独立进程、真实小表 package push、重试和本地 spool。

---

## Sprint R.18 — 基线重构和 Site Agent 协议冻结 (2026-06-12)

- 实施决策: 允许 Site Agent 主动轮询总控，并在站点本地通过可替换 adapter 调数据库/API。
- 生产边界: 总控不直接连接或修改生产站点数据库。
- 固化 sync/control/heartbeat/HMAC/幂等协议和网页验收说明。
- 建立 requirement 到源表、存储分类、API/UI/e2e 的接入矩阵。
- 修复 traceability: 所有状态规范为 8 选 1；旧 JSON 统计与条目不一致。
- 诚实下调 7 个过度 complete 项，requirements 完成率校准为 `3/45 = 6.7%`。
- 不改业务代码，不把协议冻结宣称为 Agent 已完成。

下一步: R.19 实现独立 Site Agent、heartbeat、真实 package push、HTTP control poll/ack/result 和本地幂等。

---

## Sprint R.13 — 统一导出框架 (2026-06-12 完成)

> **范围**: lib/export 抽象 + 4 端点接框架 + /api/users/export 新增 + audit_log 落库 + 4 页面 format 下拉
> **结论**: 3 套不一致 csvEscape/header 收敛为单一框架, secret 双层 sanitize, XLSX 显式 partial: blocked_by_dependency_policy, 完成率 13.3% 不变

### 框架 (lib/export/)

| 文件 | 行数 | 职责 |
|---|---|---|
| index.ts | ~120 | buildExport 入口 + exportHeaders |
| csv.ts | ~30 | RFC 4180 CSV CRLF |
| json.ts | ~40 | 稳定 JSON schema |
| xlsx.ts | ~40 | 显式 not_implemented |
| sha256.ts | ~12 | 完整性摘要 (非签名) |
| manifest.ts | ~40 | ExportManifest 构建 |
| sanitize.ts | ~80 | 字段 + 值黑名单 |
| audit.ts | ~40 | recordExport → audit_log |
| next-response.ts | ~30 | NextResponse 适配器 |
| **合计** | **~430** | 单一框架 |

### 端点改造 / 新增

| 端点 | 状态 | 说明 |
|---|---|---|
| /api/racks/export | refactor 104→90 行 | csv/json/xlsx + sanitize + audit |
| /api/sync/export | refactor 178→130 行 | 4 kind 保留, 框架接管 CSV/JSON 主体 |
| /api/logs/export | refactor 267→220 行 | 6 类查询保留, 主体走框架 + xlsx 501 |
| **/api/users/export** | **新增 ~130 行** | unified_users 白名单 13 列, 不导 raw_data |

### 前端 (4 页面接入)
- /sync: sync-export-format Select 下拉 (csv/json/xlsx)
- /racks: racks-export-format Select 下拉
- /users: PageHeader actions 新增 export 按钮 + 下拉
- /logs: XLSX 第三按钮, 501 toast 提示

### 审计 (audit_log 落库)
- 复用现有表, 不新建
- action='export', actor='system' (ADFS 未接入), result='success'
- after_json = 完整 ExportManifest (含 sha256, dataSource, filters)
- 失败仅 warn, 不阻断导出本身

### XLSX 决策: blocked_by_dependency_policy
- 项目无 xlsx/exceljs 依赖 (~700KB-1.1MB)
- CLAUDE.md 禁无关重依赖, 需领导决策
- R.1 §7 禁伪造 → 不能用 .xlsx 文件名包 CSV
- HTTP 501 + 显式 message, 前端 toast "导出格式暂未接入"

### Secret Sanitize (双层)
- 字段名黑名单: password/secret/token/api_key/database_url 等 15 类 (子串)
- 值 regex 黑名单: PostgreSQL 账号密码 URL / Bearer token / OpenAI token / Slack token 等 5 类
- e2e 实测: 7 端点 × CSV+JSON = 14 项检查全 0 命中

### 头部兼容 (R.13 同时输出新旧两套)
- 新 (R.13 统一): x-sha256 / x-record-count / x-export-type / x-export-format / x-manifest
- 旧 (兼容): x-content-sha256 / x-export-record-count / x-export-kind
- 旧 e2e (test-racks/test-sync) 无需修改

### 验证 (10 项全过)
- tsc 0 错 / build 成功 / smoke / consistency 7/7 / baseline 13/13
- **e2e:exports 173/173** (R.13 新增)
- e2e:logs 37/37 / e2e:sync / e2e:racks / e2e:all 全过

### 下一 Sprint (R.14 候选)
- 引 exceljs 真实 XLSX (需领导批准依赖)
- /api/logs/export 大文件分片 / 异步导出 (REQ-5.1.2 要求)
- 用 audit_log 反查"谁导了什么" UI 面板
- 嵌套 JSON 字段深度 sanitize

---

## Sprint R.12 — /logs 真实日志检索与导出 (2026-06-11 完成)

> **范围**: /logs 页面 + /api/logs 整合 6 类日志, 不接 ClickHouse / 不伪造系统日志 / 不写 secret
> **结论**: 实现层从 mock 转为真实数据库, REQ-5.1.2/5.1.3 partial 强化, 完成率 13.3% 不变

### 改造

| 原 (R.12 之前) | 现 (R.12) |
|---|---|
| `import { auditLogs } from "@/lib/mock/audit"` | 移除, 改 `fetch /api/logs` |
| 7 个 mock Tab (operations/security/system/task/compliance/alerts/login) | 6 个真实 Tab (sync_package/sync_table/sync_scheduler/sync_consistency/control/audit) |
| 8 个 mock 字段筛选 | 4 个真实筛选 (siteCode/status/keyword/dateFrom-dateTo, debounce 500ms) |
| `handleExport` 1.5s setTimeout 假下载 | `fetch /api/logs/export` 真实下载, 含 SHA-256 显示 |
| `handleVerifySignature` 假证书 | 按钮改名 "数字签名校验 (未接入)" + toast 提示 |
| 硬编码 `auditStats` | `useMemo` 从真实数据派生 |
| `useLoginAuditStore` 客户端 zustand | 完全移除, 改 amber banner 显式 blocked_by_auth |

### 新增 API
- `GET /api/logs` (~340 行): 整合 6 类日志, 6 筛选, 显式 dataSource
- `GET /api/logs/export` (~280 行): CSV/JSON, 真实数据库, SHA-256 完整性摘要, x-record-count 头

### 支持日志类型 (6 类)
1. sync_package_log (R.2D.4)
2. sync_table_log (R.2D.4)
3. sync_scheduler_log (R.8)
4. sync_consistency_log (R.7)
5. control_command (R.4)
6. audit_log (既有)

### 阻塞显式
- 登录流水 → blocked_by_auth (依赖 ADFS)
- 数字签名 → 需证书/私钥托管 (R.1 §7 禁止伪造)
- Excel → 仍缺 (R.11B 已记)

### 7 项验证 (全绿)
- tsc: 0 错 / build: 成功 / smoke: passed
- check:sync-consistency SH01: 7/7 matched
- baseline:check: 13/13
- e2e:logs: **37/37** (R.12 新增)
- e2e:all: 全过 (含 logs)

### 详情
- `docs/database-analysis/sprint-r.12-requirements-review.md`
- `scripts/e2e/test-logs.ts`

### 下一 Sprint (R.13 候选)
- Excel (xlsx) 导出 (R.11B/R.12 缺)
- 数字签名密钥托管方案
- 登录审计 (依赖 ADFS)
- `/api/logs` 性能: 当前每类取 50 行, 大数据场景需分页/索引优化

---

## Sprint R.11D — Settings 多站点真实集成

- `/settings` 从 3 个真实接口扩展为 5 个，新增站点注册/派生与每站点最新状态。
- 页面分开展示 `/api/sites` provenance 和 `sync_sites` 中心调度配置。
- 当前浏览器验证：7 个 derived 站点、2 个调度配置站点；BJ02 `not_run`，SH01 `partial/matched 7/0`。
- 写配置、Auth/RBAC/ADFS 和真实告警阈值继续 fail-closed。
- REQ-2.1.1、REQ-6.4.3 均保持 `partial`，完成率仍为 `6 / 45 = 13.3%`。

---

## Sprint R.11C — 每站点最新同步与一致性状态

- 新增 `GET /api/sync/sites/status`，按 `sync_sites` 关联每站点最近 scheduler/package/consistency 记录。
- 无日志站点明确返回 `not_run`，不填充假成功状态。
- `/sync` 展示站点周期、调度、导出/推送、最近数据包和一致性状态。
- REQ-2.3.3 从滞后的 `not_started` 纠正为 `partial`；每日保证、人工修复和类型化配置仍缺失。
- requirements 完成率保持 `6 / 45 = 13.3%`。

---

## Sprint R.11B — 同步日志真实导出

- 新增 `GET /api/sync/export`，真实读取 package/table/scheduler/consistency 四类日志。
- 支持 CSV、JSON、siteCode 和 SHA-256 完整性摘要；单次上限 5000 条。
- `/sync` 可选择四类日志并触发真实 CSV 下载。
- REQ-5.1.2 从 `not_started` 调整为 `partial`；SHA-256 不冒充证书数字签名。
- requirements 完成率保持 `6 / 45 = 13.3%`。

---

## Sprint R.11A — 设备真实 CSV 导出

- 新增 `GET /api/racks/export`，从 `unified_devices` 按站点/状态导出真实 CSV。
- 响应包含附件文件名、数据源、记录数和 SHA-256 内容摘要。
- `/racks` 导出按钮已接真实 API；SH01 附件 4 条，与设备列表一致。
- REQ-4.3.2 因 Auth/RBAC 与站点权限过滤未接入，继续保持 `partial`。
- requirements 完成率保持 `6 / 45 = 13.3%`。

---

## Sprint R.10D — Racks API fail-closed

- `apiRackProvider` 列表、详情和统计不再在 API 失败时回退 mock。
- `/racks` 在 API 模式下明确展示 `database`、`empty`、`error`，空集不再填充 `mockRacks`。
- 当前真实数据：中心库 13 台设备，SH01 4 台；浏览器验收显示 SH01 3 在线、1 离线。
- 新增 `e2e:racks` 并纳入 `e2e:all`。
- 追踪审计发现 REQ-4.3.2 的真实导出未实现，状态从 `complete` 诚实修正为 `partial`；完成率 15.6% → 13.3%。

---

## Sprint R.10C — Users 真实只读化

- `/api/users` 移除 mock fallback，中心库失败或空数据时 fail-closed。
- `/users` 移除 mock 用户、站点、任务、权限树和全部 local state 假写操作。
- 页面只读展示 `unified_users` 当前 4 条记录与来源字段。
- 账号生命周期、密码重置、RBAC 和权限同步明确 `blocked_by_auth`。
- 新增 `e2e:users` 并纳入 `e2e:all`；需求状态和完成率不虚增。

---

## Sprint R.10B — Settings 真实只读化

- `/settings` 移除 `defaultSettings` mock、local state 假保存、假导出和假邮件成功。
- 页面真实读取同步配置、应用健康和中心数据库健康，只展示安全 env key 引用。
- 配置写入、邮件/Webhook、JWT/RBAC/ADFS 与真实告警阈值显式标记阻塞。
- 新增 `e2e:settings` 并纳入 `e2e:all`。
- REQ-6.4.2、REQ-6.4.3 仍为 `partial`；requirements 完成率仍为 15.6%。

---

## Sprint R.10A — 调度参数与多站点安全配置

- scheduler 正确支持 `--siteCode=SH01`。
- 新增 `GET /api/sync/config`，真实读取 `sync_sites`，仅返回安全字段和 env key 引用。
- `/sync` 展示多站点同步周期、启用状态、凭据键引用，并声明中心配置不是源端真实性证据。
- REQ-6.4.3：`not_started` → `partial`；requirements 完成率仍为 15.6%。

---

## Sprint R.9A — /sites 页面真实化 (2026-06-11 完成)

> **范围**: /sites 页面从 mockSites 切换到 /api/sites, 不新增表/API/页面
> **结论**: 实现层从 mock 转为真实 derived, 需求层不变 (REQ-2.1.1 仍 blocked_by_source_schema)

### 改造

| 原 (R.8A-1 之前) | 现 (R.9A) |
|---|---|
| `import { sites as mockSites }` | 移除, 改 `fetch('/api/sites')` |
| `useState<Site[]>(mockSites)` 6 站点 | `useState<Site[]>([])` + `useEffect` + 7 derived 站点 |
| 4 个 StatCard 硬编码 siteStats | `useMemo` 从真实数据派生 |
| `handleSync` 1.5s 假同步 | `loadSites()` 真实刷新 |
| `handleCreateSite` 假创建 | disabled + `handleUnsupported` toast |
| `handleToggleStatus` 假切换 | Power 按钮 disabled |
| `handleSSO` 假跳转 | SSO 按钮 disabled (REQ-2.1.2 blocked_by_auth) |
| `mockSiteProvider.checkConsistency` 假报告 | 真实 `GET /api/sync/consistency?siteCode=...` (R.7) |

### dataSource 显示
- `database` 绿色 / `derived` 琥珀 (含派生说明) / `empty` 灰色 / `error` 红色
- 派生态: 顶部 Badge + 列表标题旁 "(由同步数据派生，名称/IP/联系人暂缺)" + 详情面板 amber 框

### 写操作按钮禁用 (4 个)
1. 注册新站点 → disabled + "站点登记功能未接入"
2. 启用/禁用 (Power) → disabled + "站点启用/禁用功能未接入"
3. SSO → disabled + "REQ-2.1.2 blocked_by_auth"
4. 一致性校验 → **真实** (R.7 API)

### 7 项验证 (全绿)
- tsc: 0 错 / build: 成功 / smoke: passed
- check:sync-consistency SH01: 7/7 matched
- baseline:check: 13/13
- e2e:sites: **22/22** (R.6 9 项 → R.9A 22 项)
- e2e:all: **91/91** (R.8A-1 78/78 → R.9A +13)

### 详情
- `docs/database-analysis/sprint-r.9a-sites-page-real-data.md`
- `docs/database-analysis/sprint-r.9a-requirements-review.md`

### 下一 Sprint (R.9B 候选)
- `unified_site_registry` 表落库 (R.8A-1 设计, 暂未实施)
- 站点 CRUD API + 页面 (基于 site_registry)
- 站点启用/禁用联动 (需 site_registry.enabled)
- ADFS / SSO 跳转接入 (需领导决策, REQ-2.1.2)

---

## Sprint R.8A-1 — R.8 Post-Review + 多站点架构 (2026-06-11 完成)

### e2e 修复
- R.8 遗留 control 18/19 → **19/19** (limit=20→200 + DB 连接修正)
- **e2e:all 78/78 全过** ✅

### 多站点架构结论
- SH01 是单站点测试库 (170 表)
- 每站点应独立原数据库
- 总控通过 source_site_id 区分
- site_registry 设计完成 (暂不落库)

### /sites 真实状态
- API: derived (正确)
- **页面: 仍用 mockSites** 🔴 (未修)
- 下一 Sprint: /sites 页面改为读 /api/sites

---

## Sprint R.8 — 自动同步与一致性校验调度器 (2026-06-11 完成)

> **对应**: REQ-2.3.3 + REQ-6.1.3 (§2.3.3 数据一致性校验 + §6.1.3 同步时效)

### 新增
- `scripts/scheduler/sync-scheduler.ts` (export→push→consistency→log)
- `sync_scheduler_log` 表 (12 字段)
- `GET /api/sync/scheduler/logs` API
- `/sync` 页面 scheduler-card 区域
- `scripts/e2e/test-scheduler.ts` (14/14 全过)
- package scripts: `scheduler:sync` / `scheduler:sync:once` / `e2e:scheduler`

### 调度执行结果
- export: success / push: success (去重 skipped) / consistency: matched
- duration: 1575ms
- status: success

### 验证
- tsc: 0 错 / build: 25/25 / smoke: passed
- check:sync-consistency: 7/7 matched
- baseline:check: 13 pass, 0 fail
- e2e:scheduler: 14/14
- e2e:all: 77/78 (control 1 fail R.6 遗留)

---

## Sprint R.7C — 基线冻结 (2026-06-10 完成)

### baseline:check (13 项)
- ✅ 一致性 7/7 matched
- ✅ 污染数据清零 (3 表)
- ✅ executor 无假执行
- ✅ /api/sites 不返回 mock
- ✅ /api/search 501 not_implemented
- ✅ traceability out_of_scope = 0
- **13 pass, 0 fail**

### CLAUDE.md
§8 提交前检查新增 `pnpm baseline:check` (任一失败不允许提交)

---

## Sprint R.7B — 清理中心库污染 + Schema 基线 (2026-06-10 完成)

### 清理
- unified_tasks SH01 污染 7 行已删 (INGEST/FIX-TEST/V-TEST/ACCEPT/TASK_2026)
- unified_devices SH01 污染 4 行已删 (DEV-INGEST/DL_SH01)
- unified_volumes SH01 污染 2 行已删 (VOL_001/002)
- 清理后一致性: **7/7 matched, exit code 0** ✅

### Schema 基线
- disc_files.sql 纳入 (147 张表, 含 tbl_file/tbl_folder/控制表)
- CLAUDE.md 附录 C: Schema Source Priority 5 级
- 禁止只看 source_restore 13 表下结论

---

## Sprint R.3 — Executor 假执行修复 (2026-06-10 完成)

> **核心**: 修正 R.3 审计的误判 + 修复 executor.ts 让任务控制真执行。

### R.3 审计误判

- ❌ R.3 说"站点库无 paused 字段 → 真控制 0%"
- ✅ 真相: 站点用 `status=20` 整数枚举表达暂停 (来自 `real-field-mapper.ts` TASK_STATUS_0_2_3[20]='paused')
- ✅ executor 修复: 不再查 `paused` 列名, 改为 `UPDATE tbl_task SET status=20`

### 验证

- `tbl_task.id=9`: status 0→20 (暂停)→0 (恢复) ✅ 真改
- DRY_RUN=true: dry_run_success, 不改表 ✅
- DRY_RUN=false: success, 真改 tbl_task.status ✅

### 任务控制真实完成度修正

| 原子 | R.3 之前 | R.3 之后 | R.7A 修正 |
|---|---|---|---|
| 暂停 (status=20) | 0% (假执行) | ✅ 真执行可行 | ⚠️ **DB 字段写入可行，真实执行未证实** |
| 恢复 (status=0) | 0% (假执行) | ✅ 真执行可行 | ⚠️ **DB 字段写入可行，真实执行未证实** |
| 重置 (status=1) | 0% (假执行) | ✅ 真执行可行 | ⚠️ **DB 字段写入可行，真实执行未证实** |
| 巡检 | 0% (无站点 app) | ⚠️ 仍需站点 app 配合 | 不变 |
| 恢复任务 | 0% (无站点 app) | ⚠️ 仍需站点 app 配合 | 不变 |
| 优先恢复 | 0% (无 priority 字段) | ⚠️ 仍需站点加 priority 字段 | 不变 |

**R.7A 降级原因**: 无站点程序消费 status=20 的 evidence (Sprint 4.8: "不假设站点有 paused 字段")。executor 改的是测试库 star_storage_db (5434)，不是生产库。

---

## Sprint R.7A — 一致性差异修复 + 控制真执行 Post-Review (2026-06-10 完成)

> **核心**: REQ-2.3.3 实施, 7 表 source vs unified count_diff 校验, 真实 fail-closed。

### 新增产出

- ✅ `scripts/check-sync-consistency.ts` (~280 行) — 7 表 count_diff + JSON 输出 + log 写入
- ✅ `GET /api/sync/consistency?siteCode=SH01` — 读 log, 不每次跑全量
- ✅ DB 表 `sync_consistency_log` (11 字段, 3 状态 CHECK)
- ✅ `/sync` 页面新增一致性卡片 (consistency-card + 4 字段 + 4 状态 Badge)
- ✅ `package.json` 加 `check:sync-consistency` script
- ✅ e2e:test-sync 9→17 (R.7 新增 8 项)

### 真实校验结果 (SH01, R.7 跑出)

| 表 | src | unified | diff | 状态 |
|---|---|---|---|---|
| tbl_task | 37 | 44 | +7 | ❌ mismatched |
| tbl_disc_lib | 4 | 8 | +4 | ❌ mismatched |
| tbl_logical_volume | 3 | 5 | +2 | ❌ mismatched |
| tbl_magzines / tbl_slots / tbl_hd_info / tbl_disc | — | — | 0 | ✅ matched |
| **合计** | **519** | **532** | **+13** | **4 匹配 / 3 异常 / mismatched** |

### 7 项验证全绿

- ✅ `pnpm exec tsc --noEmit` — 0 错
- ✅ `pnpm build` — 24/24 静态页 (+/api/sync/consistency)
- ✅ `pnpm smoke:sync` — passed
- ✅ `pnpm test:e2e:worker` — 3 命令 dry_run_success
- ✅ `pnpm e2e:sync` — 17/17 (R.6 9 + R.7 8)
- ✅ `pnpm e2e:all` — 78/78 (R.6 70 + R.7 8)
- ✅ `pnpm check:sync-consistency -- --siteCode=SH01` — mismatched 真实写入 log

### R.7 范围严格

- ✅ 0 业务页面新增 (只是 /sync 加 1 Card)
- ✅ 0 修改同步协议 (R.2G.1 HMAC 维持)
- ✅ 0 接 tbl_file/tbl_folder 全量
- ✅ 0 伪造一致性结果 (mismatched 真实暴露)

### Requirements 影响

- REQ-2.3.3: not_started → **partial** (R.7 实施, 无 cron 自动化)
- 完成率: 15.6% 维持 (partial +1, not_started -1, 总数不变)

### 缺口 (R.8+ 候选)

- cron 自动每日校验 (REQ-2.3.3 完整)
- missing/extra 跨 DB 真实差异
- 失败告警 push (REQ-4.2.4)

---

## Sprint R.6 — 前端事件 e2e 实施 (2026-06-10 完成)

> **核心**: 把 Sprint R.5 占位脚本改成真实可运行 e2e, 验证 6 个核心页面/事件。

### 6 个 e2e 脚本 (70/70 通过)

| 脚本 | 测试用例 | 通过率 | 关键验证 |
|---|---|---|---|
| test-dashboard.ts | 9 | 9/9 ✅ | 6 tile 真实 + siteCode 切换 + dataSource 显式 |
| test-tasks.ts | 11 | 11/11 ✅ | 列表/详情/暂停按钮 + toast + 控制链路 |
| test-sync.ts | 9 | 9/9 ✅ | HMAC 401 + packages + table log + DRY_RUN 标记 |
| test-control.ts | 19 | 19/19 ✅ | 6 commandType POST + 状态机 + 前端 toast |
| test-sites.ts | 9 | 9/9 ✅ | /api/sites derived (R.4 修复) + 8 端点联动 |
| test-search.ts | 13 | 13/13 ✅ | 501 not_implemented + UI banner + 3 siteCode |
| **合计** | **70** | **70/70** | 0 失败 |

### 5 项验证全绿

- ✅ `pnpm exec tsc --noEmit` — 0 错
- ✅ `pnpm build` — 23/23 静态页
- ✅ `pnpm smoke:sync` — passed
- ✅ `pnpm test:e2e:worker` — 3 命令 dry_run_success + audit_log
- ✅ `pnpm e2e:all` — 70/70

### 修复 3 类问题 (R.6 实施中发现)

1. **TS2451 重复声明** — 6 文件加 `export {}` 让 tsc 当 module
2. **HTTP 201 接受** — POST control_command 返 201 (不是 200), 断言放宽
3. **同步包 failed 验证** — API limit=20 hardcoded, 改 docker exec psql 直查

### R.6 范围严格

- ✅ 0 业务代码
- ✅ 0 新增页面/API/表
- ✅ 0 修改业务逻辑
- ✅ 仅: 6 个 e2e 脚本 + 1 实施文档 + 1 review + 2 文档段

### 仍未覆盖 (R.7+ 候选)

- 真实浏览器 (Playwright) — R.6 沙箱无
- console.error / React warning — 需真实 DOM
- network 错误 (4xx/5xx UI 表现)
- 真实用户点击 + 浏览器渲染

---

## Sprint R.5 — 前端事件测试强约束 (2026-06-10 完成)

> **核心**: 在 CLAUDE.md 新增第 10 强约束 (一票否决), 落地测试标准 + 占位脚本, **0 业务功能**。

### CLAUDE.md §10 强约束 (一票否决)

每次 Sprint 涉及前端/按钮/表单/API/mock→real 必须**同时产出 4 类验证**: 交互测试 + API 验证 + DB 验证 + 浏览器验证。

### 强制产出 (R.5 起)

- ✅ `docs/database-analysis/frontend-event-test-standard.md` (9 节, 6 类事件 + 9 项验收模板)
- ✅ `scripts/e2e/README.md` (6 个占位脚本计划, ~10 人天缺口清单)
- ✅ 6 个占位脚本: `test-{dashboard,tasks,sync,control,sites,search}.ts`
- ✅ `package.json` 加 7 个 scripts: `e2e:{dashboard,tasks,sync,control,sites,search,all}`
- ✅ `CLAUDE.md` 加 10 项禁止 (偷偷新增/不测点击/不测浏览器/toast 冒充/200 冒充...)

### 9 项 Sprint 验收模板 (A-I)

A. Requirement 对照 / B. 前端变更 8 项披露 / C. API 变更 / D. DB 变更 / E. 事件测试 10 项 / F. 浏览器验证 / G. mock/simulator/DRY_RUN 标记 / H. 未完成项 / I. **是否允许 commit**

### 10 项禁止 (R.5 新增)

1. 偷偷新增页面
2. 偷偷新增按钮
3. 写了按钮但不测点击
4. 写了 API 但不接前端
5. 接了前端但不测浏览器
6. 用 mock 冒充真实数据
7. 用 toast 冒充成功
8. 用 DRY_RUN 冒充真实执行
9. 用 200 响应冒充需求完成
10. 只跑 tsc/build 不跑业务事件测试

### R.5 范围严格

- ✅ 0 业务代码
- ✅ 0 新增页面 / 0 新增 API / 0 新增表
- ✅ 0 修改业务逻辑
- ✅ 仅: 1 CLAUDE.md 强约束 + 1 测试标准 + 1 scripts/e2e README + 6 占位脚本 + 7 package.json scripts

### R.5 缺口 (R.5+ 候选)

| 缺口 | 估时 | 建议 Sprint |
|---|---|---|
| test-tasks.ts 实际实施 | 2d | R.5+ (前端按钮 Sprint) |
| test-control.ts 实际实施 | 1.5d | R.5+ (控制命令 Sprint) |
| test-dashboard.ts / test-sync.ts / test-sites.ts / test-search.ts | 4d | R.5+ |
| Playwright 浏览器截图 | 3d | R.6 |

---

## Sprint R.4 — Bug 修复周 (2026-06-10 完成)

> **核心**: 修 Sprint R.3 发现的 6 个真实 bug, 0 业务功能, 0 新增页面/表/API。

### 6 个🔴 bug 修复结果

| # | Bug | 修复 | 真实度变化 |
|---|---|---|---|
| 1 | /api/tasks/[id] 100% 404 | 接 unified_tasks 真实查, UUID 校验, siteCode 过滤 | 0/100 → 100/100 |
| 2 | /api/search 404 | 显式 not_implemented 路由 + blocker banner | 0/100 → 100/100 (显式阻塞) |
| 3 | /api/sites 100% mock | 真实读 unified_sites + 派生 fallback | 10/100 → 90/100 |
| 4 | executor L342 假执行 | schema 检测 + dry_run_success/unsupported 显式 + 真连 site pool | 0/100 (exec) → 100/100 (fail-closed) |
| 5 | priority commandType 缺失 | 加 task_priority_restore (5→6 原子) | 0% → partial |
| 6 | R.2 out_of_scope 违规 | REQ-2.2.2/3.2.1 改 blocked_by_auth | 违规修正 |

### R.4 严格验收 (符合 R.1 模板)

- ✅ tsc/build/smoke/e2e:worker 全绿
- ✅ 0 业务功能, 0 新增页面, 0 新增表, 0 修改需求
- ✅ 0 行业务代码 (R.4 仅改 bug 文件 + 文档)

### R.4 文档更新

- ✅ `docs/database-analysis/requirements-traceability.md` (R.4 修正)
- ✅ `docs/database-analysis/requirements-traceability.json` (R.4 修正)
- ✅ `docs/database-analysis/sprint-r.4-requirements-review.md` (R.4 审查)

---

## Sprint R.2 — Requirements Traceability Matrix (2026-06-09 完成)

> **核心**: 基于 R.1 9 大强约束, 建立正式 43 原子需求 × 18 字段追踪矩阵, 作为后续所有开发的唯一验收依据。

### 关键产出

- ✅ `docs/database-analysis/requirements-traceability.md` (人类可读, 含 43 原子 × 18 字段)
- ✅ `docs/database-analysis/requirements-traceability.json` (机器可读, 自动化校验)
- ✅ 任务控制 6 原子专项 (暂停/恢复/重置/巡检/恢复/优先) — **不能消失**
- ✅ 4 项站点 schema DDL patch 建议 (paused/priority/verify_result/checksum)
- ✅ Top 10 下一步开发项, 按 requirements.md 优先级 (非 UI 排序)
- ✅ `docs/database-analysis/sprint-r.2-requirements-review.md` (R.1 模板严格审查)

### 43 原子需求完成度 (R.1 公式)

| 指标 | 数值 | 公式 |
|---|---|---|
| **总需求数** | **43** | (43 atomic) |
| **complete** | **9** | 20.9% |
| **partial** | **11** | 25.6% |
| **not_started** | **7** | 16.3% |
| **blocked_by_source_schema** | **6** | 14.0% |
| **blocked_by_site_change** | **5** | 11.6% |
| **blocked_by_auth** | **7** | 16.3% |
| **out_of_scope** | **2** | 4.7% |
| **requirements 完成率** | **9 / 41 = 22.0%** | complete / (total - out_of_scope) |

### 任务控制 6 原子状态 (170 张表全扫后)

| 原子 | REQ-ID | 真控制 | 链路 | UI | audit | Blocker |
|---|---|---|---|---|---|---|
| 暂停 | REQ-4.2.2 | 0% | 100% | ✅ | 100% | blocked_by_source_schema |
| 恢复 | REQ-4.2.2 | 0% | 100% | ✅ | 100% | blocked_by_source_schema |
| 重置 | REQ-4.2.2 | 0% | 100% | ✅ | 100% | blocked_by_site_change |
| 巡检 | REQ-4.2.3 | 0% | 100% | ❌ | 100% | blocked_by_site_change |
| 恢复任务 | REQ-4.2.3 | 0% | 100% | ❌ | 100% | blocked_by_site_change |
| 优先恢复 | REQ-4.2.2 | 0% | 100% | ❌ | 100% | blocked_by_source_schema |

### 站点 schema patch 建议 (4 项 DDL)

1. `ALTER TABLE tbl_task ADD COLUMN paused BOOLEAN DEFAULT FALSE;` (+ pause_reason, paused_at)
2. `ALTER TABLE tbl_task ADD COLUMN priority SMALLINT DEFAULT 0;` (+ priority_source)
3. `ALTER TABLE tbl_check_patrol_task ADD COLUMN source_id/verify_result/checksum;` (3 列)
4. `ALTER TABLE tbl_hot_restore_record ADD COLUMN source_id/restore_priority;` (2 列)

### Top 3 阻塞 (待领导)

- **#1 ADFS (REQ-2.2.1)** — 解锁可带动 6 项 (~25 人天)
- **#2 站点 schema patch** — 任务控制 6 原子 + 巡检/恢复 真正落地
- **#3 站点 app poll** — 任务控制 6 原子真执行

### 禁止措辞 (R.1 §7 落地)

- ❌ "控制能力已完成" / "任务暂停已实现" / "需求完成度 85%"
- ✅ "控制队列框架完成" / "DRY_RUN 模拟完成" / "requirements 完成度 22.0%"

---

## Sprint R.1 — requirements.md 上升为最高验收标准 (2026-06-09 完成)

> **背景**: 项目已从"按数据库倒推需求"阶段进入"严格按需求验收"阶段。Sprint 4.8.2-R 暴露的问题: 任务控制需求被部分跳过 / 降级 / 误称完成, 必须用 9 大强约束强制规范。

### 9 大强约束 (CLAUDE.md 已落地)

1. **requirements.md 最高优先级** — 每次开发前后必须确认 / 审查
2. **需求状态枚举** — 8 选 1 (complete / partial / not_started / blocked_by_source_schema / blocked_by_site_change / blocked_by_auth / blocked_by_external_system / out_of_scope)
3. **严格验收** — 每次 Sprint 完成必须产出 10 字段审查文件
4. **任务控制硬约束** — 暂停/恢复/重置/巡检/恢复 6 原子动作必须以需求为准, 缺字段必须提 schema patch, 不允许伪造
5. **同步策略** — 完整 170 表库为审计基线, 大表走 ES/ClickHouse
6. **控制策略** — 总控必须保留控制能力路线, 不允许关闭需求
7. **禁止误导** — 措辞规范 (10 个禁止措辞 + 10 个必须措辞)
8. **提交前检查** — tsc + build + smoke + (worker e2e) 必须全绿
9. **文档同步** — PROJECT_STATUS + ROADMAP + requirements review 三件套

### 新增文件

- ✅ `docs/database-analysis/requirements-strict-review-template.md` — 13 段严格审查模板, 强制产出

### 关键修正 (CLAUDE.md 重写)

- ✅ 最高优先级文档表新增 `requirements-strict-review-template.md` (🚨 最高)
- ✅ 9 大强约束章节加入 "一票否决, 不可绕过"
- ✅ 附录 A: 站点 schema/API 变更建议模板 (Sprint 4.8.2-R 启动)
- ✅ 附录 B: requirements 完成率公式 (禁止用"业务完成度"代替)

### 任务控制需求当前状态 (基于 Sprint 4.8.2-R 170 张表全扫)

| 需求 | 当前状态 | Blocker | 真实完成路径 |
|---|---|---|---|
| REQ-4.2.1 新建任务 | `complete` | — | 已有 |
| REQ-4.2.1 暂停 | `partial` | blocked_by_source_schema | 站点表加 `paused` 字段 + 站点 app 读 |
| REQ-4.2.1 恢复 | `partial` | blocked_by_source_schema | 同上 |
| REQ-4.2.1 重置 | `partial` | blocked_by_site_change | 站点 app 改 `tbl_task.status` |
| REQ-4.2.2 优先执行恢复 | `partial` | blocked_by_source_schema | 站点表加 `priority` 字段 + 调度改造 |
| REQ-4.2.3 数据巡检 | `partial` | blocked_by_site_change | 站点 app poll `tbl_check_patrol_task` |
| REQ-4.2.3 恢复任务 | `partial` | blocked_by_site_change | 站点 app poll `tbl_hot_restore_record` |
| REQ-4.2.4 任务监控 | `partial` | — | 已有 UI + 监控数据 |

**禁止**:
- ❌ 把"audit 提交到 control_command" 称为"任务控制已完成"
- ❌ 把"DRY_RUN 模拟" 称为"真控制"
- ❌ 把"按钮接通" 称为"管控完成"

**只能说**:
- ✅ "控制队列框架完成"
- ✅ "DRY_RUN 模拟完成"
- ✅ "audit 链路完成"
- ✅ "等待站点 schema / app 配合后升级为真控制"

### 后续 Sprint 强制要求

**任何后续 Sprint 完成时, 必须产出 `docs/database-analysis/sprint-<X.Y>-requirements-review.md`, 否则不允许 commit。**

模板 13 段, 关键段: §1 Req IDs / §3 状态枚举 / §5 后端真实能力 / §7 Mock/Simulator/DRY_RUN/真控制 4 区分 / §10 schema/API 变更清单 / §12 verdict (pass/partial/fail)。

---

## Sprint 3.0R 需求对照审计 (2026-06-08)

需求 vs 实现 真实对照。完整审计见 `docs/database-analysis/sprint-3.0r-requirements-reality-check.md`。

### 4 个率

| 率 | 数值 | 含义 |
|---|---|---|
| **需求完成度** | **28.1%** (9/32) | 完整实现 ✅ |
| 业务完成度 | 85% (Sprint 3.0) | 4/4 同步类型 |
| **可演示率** | **64%** (4.5/7) | 真实数据 + 端到端 demo |
| **可落地率** | **64%** (7/11) | 生产可用功能 |

### 8 大能力现状 (一句话)

| 能力 | 现状 | 根因 |
|---|---|---|
| JWT | ❌ Mock UI 演示, 0 真实 | CLAUDE.md 禁止 |
| RBAC | ❌ 无实现 | CLAUDE.md + 源端 3 行无 role |
| 登录 | ❌ Mock UI, 418 行演示 | CLAUDE.md 禁止 |
| 同步 | ✅ **核心能力, 13/13 源表处理完成** | — |
| 文件检索 | ⚠️ 任务级, 不是跨站 ES | CLAUDE.md 禁止 ES |
| 恢复 | ✅ 监控完整, ❌ 不发起 | 设计选择 (单向 pull) |
| 设备控制 | ✅ 监控完整, ❌ 不控制 | 设计选择 (单向) |
| 审计 | ⚠️ 同步层有, ❌ 业务操作 | CLAUDE.md 禁止登录/权限 |

### 32 项需求分布

| 状态 | 数量 | 占比 |
|---|---|---|
| ✅ completed | 9 | 28.1% |
| ⚠️ partial | 10 | 31.3% |
| ❌ not_started | 11 | 34.4% |
| 🚫 out_of_scope (CLAUDE.md 主动不做) | 2 | 6.3% |

### 14 项不可实现原因分布

| 类型 | 数量 | 说明 |
|---|---|---|
| CLAUDE.md 禁止项 | 8 | 登录/SSO/JWT/RBAC/审计/部门/ES/ClickHouse |
| 源端无数据 | 5 | tbl_site/tbl_platform/tbl_depa/tbl_file/tbl_folder 0 行 |
| 源端 schema 缺字段 | 4 | errorMessage/progress/checksum/移位 |
| 设计选择 (单向) | 2 | 任务控制/设备控制 |

### 下一阶段唯一推荐

**Sprint 3.7 — Racks slot drawer 真实数据 (ROI 5)**:
- 396 行 unified_slots 真实数据已有
- Racks 页面缺 slot 明细
- 1 个 drawer + 1 个 API 增强
- 完成后业务完成度 85% → 88%

**不再推荐**: 接新表 (133 张理论表 0 行) / 登录权限 (CLAUDE.md) / ES (CLAUDE.md) / 任务控制 (单向设计) / 设备控制 (单向设计)

---

## 已完成功能

### 中心库 (PostgreSQL 17)
- `unified_tasks` — 任务主表
- `unified_devices` — 设备主表
- `unified_volumes` — 逻辑卷主表
- `unified_disc_media` — 物理盘片
- `unified_hard_disks` — 硬盘主表
- `unified_slots` — 盘位明细中心表（当前仅 1 条 package 测试记录）
- `unified_file_index` — 任务级文件索引 (Sprint 2C.18)
- `unified_folder_index` — 任务级目录索引
- `sync_package_log` — 同步包日志
- `sync_table_log` — 同步表日志

### API
| 端点 | 数据源 | 状态 |
|---|---|---|
| `GET /api/tasks` | unified_tasks | ✅ 真实数据 (含 Sprint 2F.1 runtime/progress 等 8 字段) |
| `GET /api/tasks/[id]` | unified_tasks | ✅ |
| `GET /api/tasks/[id]/files` | unified_file_index | ✅ (Sprint 2C.19) |
| `GET /api/racks` | unified_devices | ✅ |
| `GET /api/racks/[id]` | unified_devices | ✅ |
| `GET /api/racks/[id]/slots` | unified_slots | ✅ 真实中心库；无明细返回 empty |
| `GET /api/volumes` | unified_logical_volumes | ✅ |
| `GET /api/sync/logs` | sync_package_log | ✅ |
| `GET /api/sync/packages` | sync_package_log | ✅ (Sprint 2D.4) |
| `POST /api/sync/package` | dispatch registry | ✅ (Sprint 2D.2, HMAC Sprint 2G.1) |
| `GET /api/dashboard/summary` | unified_* + sync_package_log | ✅ (Sprint 2G.2) |
| `GET /api/dashboard/recent-syncs` | sync_package_log | ✅ (Sprint 2G.2) |

### 前端页面
- **Tasks** (`/tasks`) — 真实任务列表 + 详情 drawer + 文件索引后置
  - Sprint 2F.3 收口: 数据源徽章 (DB / MOCK) + 实时运行字段空态 (speed/remainingTime → "暂无实时数据")
  - 进度展示: null/0 → "—", completed → "100%"
  - 运行耗时格式化: 28s / 5m31s / 1h12m
  - 计数字段保留 0 (真实 0 区别于 null)
  - 错误信息过滤 "0" 占位符
  - 多线程封包/重试次数/数据分类 在 API 模式统一空态 (mock 模式保留)
- **Racks** (`/racks`) — 设备列表
- **Sync Center** (`/sync`) — package/table 同步日志
- **Volumes** (`/volumes`) — Sprint 2H.4 上线, 5 个真实 volume, 3 个含 _aggregate 聚合 (slot_count/online/offline), 顶部 4 tile 统计 + 列表 + Drawer 详情

### 同步能力
- **小表 CLI import** — 9 张小表 + file-index
- **package endpoint** — 接收站点推送 (Sprint 2D.2 起)
- **file-index** — 任务级文件/目录索引 (taskId + watermark + limit)
- **package-log/table-log** — 全程追踪
- **Sprint 2F.4 全局 siteCode 筛选** — Header 站点选择器, Tasks/Racks/Sync Center 自动联动, localStorage 记忆 + URL 同步, 支持 All Sites 视角
- **Sprint 2G.1 /api/sync/package HMAC 鉴权** — 写入入口强制 HMAC-SHA256, 5 分钟时间窗, rawBody 优先签名, `crypto.timingSafeEqual` 防侧信道, strict/dev 双模式
- **Sprint 2G.2 Dashboard 真实总览** — 6 项总览 tile (任务/设备/卷/用户/包/最后同步) + 最近 10 条同步记录, 跟随全局 siteCode, 7/7 SQL 对账匹配, mock 模式自动隐藏
- **Sprint 2G.3 任务域盘点** — 13 张 tbl_* 中只有 3 张任务表 (task/lib_task/user_task), 7 张"假定存在"表全部不存在, runtime 推算为 P0 唯一可补
- **Sprint 2H.1 站点 Package Exporter 模拟器** — `pnpm export:package` / `push:package` / `export-and-push`, 7 张表端到端签名推送
- **Sprint 2H.1R Dispatcher 覆盖率审计** — 13 张白名单 5/5/3 (A/C/D), 3 张 D 类 (magzines/slots/logical_volume) 字段名错配
- **Sprint 2H.2 Dispatcher 真实落库修复** — 3 张 D 类全部修成 A 类, sourceIdField/列映射修正, inlineUpsert 统计口径修正 (failed/partial/skipped 真实反映), 真实可用率 38.5% → 61.5%
- **Sprint 2H.3 3 张占位表聚合器** — `tbl_lib_task` → `unified_tasks.runtime_seconds` (33/44 任务 75% 真实覆盖), `tbl_volume_slot` → `unified_volumes.raw_data._aggregate` (15/25 volume 真实 slot_count/online/offline), `tbl_user_task` → `unified_tasks.raw_data._aggregate.user_task_count` (27/44 真实关联数), dispatcher 从 `skip: true` 升级为调用聚合器, 真实可用率 61.5% → 84.6%
- **Sprint 2H.4 /volumes 页面** — `app/volumes/page.tsx` 完整页面 (顶部 4 tile: 卷总数/容量/盘位/聚合覆盖 + 列表 + Drawer 详情), `VolumeDTO.aggregate` 透传 `_aggregate`, 侧边栏 "存储卷" 入口, 把 2H.3 写入的真实数据落地到 UI
- **Sprint 2H.5 Tasks 列表 runtime 列** — Tasks 表格新增"运行耗时" 列, `formatRuntime(t.runtime)` 真实展示 2H.3 写入的 33/44 任务 runtime (75% 真实覆盖)
- **Sprint 2H.6 inlineUpsert inserted/updated 区分** — `RETURNING (xmax = 0) AS is_insert`, 全部 13 张白名单表真实区分 inserted vs updated, route.ts 透传 `TableSummary.inserted/updated`, 端到端 5+5 验证通过 (新 source_id → inserted, 重复 source_id → updated)
- **Sprint 3.0 全库业务价值审计** — 13/13 源表真实接入, 11 类需求源端缺失或禁止, 业务完成度 85%
- **Sprint 3.0R 需求对照** — 32 项需求矩阵 (✅ 9 / ⚠️ 10 / ❌ 11 / 🚫 2), 需求完成度 28.1%
- **Sprint 3.1 部署指南** — 完整 6 步启动 + HMAC + siteCode + 一键检查
- **Sprint 4.0 需求实现矩阵** — 40 个原子需求, 4 层映射, 6 状态分类
- **Sprint 4.1 任务控制能力审计** — 7 个原子动作 0 真实, 16 接口 + 13 字段 MVP
- **Sprint 4.2 PG 备份审查 + 同步策略收敛 + 控制方案 2 选 + 路线图** — 170 源表 / 13 白名单 (7.6%), 收口每小时同步, 设计 SSO 跳转 + 控制队列 2 方案
- **Sprint 4.5 control_command 控制队列 MVP** — 1 张表 (16 字段) + 1 service (5 函数) + 5 API (3 总控 + 2 站点) + Tasks 按钮接通 (暂停/恢复/重置, 不改 unified_tasks) + /control 列表页 + sidebar 入口, 端到端 8 步全过, tsc/build/smoke 全部干净

## 已接入表 (13 张)

| 源表 | target | sync_mode | status |
|---|---|---|---|
| tbl_task | unified_tasks | full | done |
| tbl_disc_lib | unified_devices | full | done |
| tbl_magzines | (unified_devices join) | aggregate | done |
| tbl_slots | unified_devices 汇总 + unified_slots 明细 | full/aggregate | partial：汇总完成，明细待站点真实 package |
| tbl_hd_info | unified_hard_disks | full | done |
| tbl_lib_task | (unified_tasks join) | aggregate | done (Sprint 2H.3) |
| tbl_disc | unified_disc_media | full | done |
| tbl_logical_volume | unified_logical_volumes | full | done |
| tbl_volume_slot | (unified_volumes join) | aggregate | done (Sprint 2H.3) |
| tbl_user_task | (unified_tasks join) | aggregate | done (Sprint 2H.3) |
| tbl_user | unified_users | full | done (Sprint 2E.2) |
| tbl_site | unified_sites | full | done (Sprint 2E.2) |
| tbl_platform | unified_platforms | full | done (Sprint 2E.2) |
| tbl_file | unified_file_index | incremental (taskId+watermark+limit) | partial |
| tbl_folder | unified_folder_index | incremental | partial |

**累计 13 张源表 done + 2 张大表 partial (file-index)**

## 未完成

### 短期
- 让站点按真实 `tbl_slots` 字段推送盘位明细，并修正 package mapper
- 补充任务实时进度、速度、剩余时间的站点数据源
- 多站点筛选
- 同步日志页面 UI 增强
- package 鉴权 (生产 API key / mTLS)
- package 严格 checksum (SHA-256)

## Sprint 4.8.2 站点控制真相审计 (2026-06-09)

### 初版 (基于 source_restore 13 张表)
- **结论**: 站点库**完全没有被外部控制的机制** (0 control/command/queue 表, 0 函数, 0 触发器, 0 视图)
- **关键发现**: `tbl_task.status` 无 "paused" 语义, 无 priority 字段. 即使修改 `tbl_task.status` 也**无证据**说明站点应用会执行
- **Site Worker 现状**: 框架 + audit + simulator, **不是执行器**. 5 个 commandType 全部降级为 "审计总控意图"
- **前端按钮**: 维持当前状态 (暂停/恢复/重置 已删, 不恢复). 推进/标记完成/失败 保留 (本地 UI, 不误导)
- 详见 `docs/database-analysis/sprint-4.8.2-site-control-reality-audit.md`

### 重审版 (基于 star_storage_db 170 张表) — Sprint 4.8.2-R
- **数据库**: 完整 PG 物理备份恢复 (`/Users/tian/Desktop/20260601`), 170 张表 (vs source_restore 13 张)
- **新发现**:
  - ✅ **3 张表有 cron** (`tbl_schedule_job`, `tbl_data_receive_list.schedule_cron`, `tbl_check_patrol_strategy.cron`)
  - ✅ **7 张表有 progress** (`tbl_hot_backup_record`, `tbl_hot_restore_record`, `tbl_interface_task.job_progress` 等)
  - ✅ **79 张表有 status 字段** (state machine 基础完整)
  - ✅ 调度/进度/状态机基础设施**完整存在**
- **仍然没有**: `paused` / `priority` / `pause` / `resume` / `reset` 字段 (**全库 0 命中**)
- **新候选 control 表**:
  - `tbl_hot_restore_record` (recovery_start 目标, 含 progress/status/error_message)
  - `tbl_hot_backup_record` (热备目标)
  - `tbl_check_patrol_task` (inspect_start 目标, 含 status/success_count/fail_count)
  - `tbl_data_receive_list` (数据接收/巡检入口, 含 schedule_cron)
- **结论修正**: 从 "D 完全没有" → "A + B + C 部分支持" (有基础设施, 但缺关键 paused 字段, 无应用代码 evidence)
- **Site Worker 角色升级**: simulator → **调度编排 + 审计监控**
- **5 dispatch 重映射** (Sprint 4.9+ 实施, 需领导确认):
  - inspect_start → `tbl_check_patrol_task` 或 `tbl_data_receive_list`
  - recovery_start → `tbl_hot_restore_record`
  - task_pause/resume/reset → 维持 audit (无 paused 字段)
- **前端按钮恢复** (Sprint 4.8.2-R 落地):
  - Tasks 表格操作列 + 详情抽屉新增 **暂停 / 恢复 / 重置** 3 按钮
  - 调用走 `POST /api/control/commands` (audit/simulator, 不直接改 `unified_tasks`)
  - Toast 文案明确: "已提交到控制队列, 等待站点拉取执行" (不误导用户)
- 详见 `docs/database-analysis/sprint-4.8.2-site-control-reality-audit.md` (重写版)

### Overnight Verification (Sprint 4.8.2-R, 2026-06-09)
- **DB 验证**: `star_storage_db` 170 张表确认, 全库扫描 0 paused/priority 命中
- **Site Worker DRY_RUN**: 5/5 命令 (task_pause/resume/reset/inspect_start/recovery_start) 通过 worker 拉取, 写入 audit_log 5 行 (1:1 对应)
- **UI 按钮**: 暂停/恢复/重置 走 control_command POST → 3/3 ok, toast 文案合规, API mode only
- **smoke + siteCode**: smoke:sync passed, 4 端点 (Tasks/Racks/Volumes/Sync) siteCode 过滤一致
- **未解决限制**: paused/priority 字段全库 0 命中, 站点应用 poll 行为无 evidence
- **报告文件**: `docs/audit/sprint-4.8.2-r/REPORT.md` (含 CSV/JSON/Markdown)
- **统计**: control_command 37 total (29 success / 7 failed / 1 inflight), audit_log 35 total (11 in last hour)

## Sprint 2D.6 结论

- Racks 盘位格子不再根据 `totalSlots` 推断为空闲。
- API mode 仅显示 `unified_slots` 已同步明细；没有明细时显示空态并保留汇总。
- Tasks 的非完成任务没有可靠实时进度来源，继续显示 `—`，不做自动增长。
- `speed`、`remainingTime`、未同步的 `sm3Status` 均显示 `—`。
- 设备控制 API 未实现；API mode 继续明确提示，不伪造成功。

### 中期
- 站点侧推送客户端 (CLI / Agent)
- P1 小表 package 化 (tbl_user / tbl_site / tbl_platform)
- 站点同步调度器 (每小时触发)

### 长期
- ES 接入 (tbl_file / tbl_folder 全文检索)
- ClickHouse 接入 (tbl_sys_log / tbl_api_log)
- 鉴权 / SSO
- 审计 / 报表 / 告警

---

## Sprint R.44–R.54 — Quality Push (2026-06-20)

**目标**: 从 24/45 = 53.3% 推进到 28/45 = 62.2%

### R.44 Route/Page Integration Audit
- `test-route-page-integration.ts`: 12 页面全部可达, 81/81 checks passed
- 发现: racks page 仍有 mock import (已知遗留)

### R.45 UI/UX Consistency
- CSS design tokens (`--app-bg`, `--app-surface`, `--app-border`, `--app-primary`, `--app-warning`)
- `.app-card`, `.app-interactive`, `.app-focus` 工具类
- `docs/design/command-center-design-system.md` 设计规范

### R.46 170-Table Source Inventory
- `scripts/audit/source-schema-inventory.ts` 扫描 star_storage_db 全部 170 表
- 关键发现: tbl_file_2 (40K+ rows), tbl_task (37), tbl_sys_log (85), tbl_slots (396) 有数据
- 关键发现: tbl_depa (0), tbl_device_device (0), tbl_check_* (0) 全空

### R.47 Log Source Adapter
- `GET /api/logs/source` 从 tbl_sys_log + tbl_task 读取真实日志 (122 行)
- 缺失字段: device_id, disc_no, file_list, error_message

### R.48 Search API Rewrite
- `/api/search` 从 501 重写为真实查询 tbl_file_* 分区
- 支持: keyword, suffix, checksum 维度 (40K+ 行)
- 缺失: department 维度 (tbl_depa 0 行), 千万级性能 (需 ES)

### R.49 Site Monitoring Verification
- 验证 heartbeat + agent status + offline detection + alerts 全部真实完成
- REQ-2.1.3, REQ-6.4.2, REQ-6.4.3 → complete

### R.50 Task Control Truth Table
- 冻结 6 原子动作真值表
- pause/resume: 完整 (tbl_task.status=20 真实写入)
- reset/priority/inspect: 缺失/阻塞

### R.51 Security Boundary Tests
- 13/13 安全测试通过
- JWT HttpOnly + HMAC-SHA256 + scrypt hash + no secret leakage
- REQ-6.2.1, REQ-6.2.2 → complete

### R.54 Matrix Backfill
- 28/45 = 62.2% (严格诚实)
- 17 项无法标记 complete (5 auth, 3 source_schema, 1 site_change, 1 external, 7 partial)

### R.55-R.68 Plan: Center-Owned Read Path & 45/45 Candidate
- 18 任务全部完成, 9 review 文档 + 1 final review (sprint-r68)
- **29/45 strict = 64.4%** (was 28/45 = 62.2%)
- **45/45 candidate** (every req has a code path or candidate boundary)
- 关键交付:
  - `lib/sync/dump/{manifest,parser,ingest}.ts` (table_backup.sql 协议)
  - `lib/search/{es-client,file-index-repository}.ts` (ES 边界)
  - `lib/logs/{clickhouse-client,log-repository}.ts` (CH 边界)
  - `lib/control/{task-create,cage-move}.ts` (中心创建任务/笼位移动)
  - `lib/site-agent/control/task-create-adapter.ts` (真实 station INSERT)
  - `lib/auth/{oidc-provider,ldap-provider,account-mapping,rbac-policy}.ts`
  - `app/api/{tasks/create,racks/cage-move,auth/sso/*,auth/permissions,auth/departments,auth/permission-sync}/route.ts`
  - 站点 read path 全部走中心 store (unified_* / ES / CH), 禁止直接读 site_restore_db
  - UI 文案统一为"控制队列已提交" / "中心库 unified_X"

### 新增文件
- `scripts/e2e/test-route-page-integration.ts`
- `scripts/e2e/test-security-boundaries.ts`
- `scripts/audit/source-schema-inventory.ts`
- `lib/source/log-source.ts`
- `lib/source/file-index-source.ts`
- `app/api/logs/source/route.ts`
- `docs/design/command-center-design-system.md`
- 9 个 sprint review 文档

### R.92 Closeout (2026-06-29 完成)

**状态**: PR #7 收尾与交付验证完成。

**关键交付**:
- `pnpm env:init` / `pnpm env:check` / `pnpm env:check:production` (环境配置硬约束)
- `lib/db/postgres.ts` 移除硬编码 fallback，缺 DATABASE_URL 直接 fail-closed
- 全站 `/volumes` 用户入口 → `/racks?view=volumes` (dashboard stats cards + command center)
- 用户可见 "Agent" → "站点代理" (8 文件, 12 处替换)
- 移除 `mock` as displayed data source type
- `components/check/__tests__/self-check.ts` 删除 (旧 17-tab /check 页已 redirect)
- `scripts/e2e/test-volumes.ts` 重写, 测试 /racks?view=volumes
- 6 个 e2e 测试更新对 merged view 的引用
- `test-login.js` 临时文件删除
- `docs/summary/DEPLOYMENT_GUIDE.md` 归档到 `docs/archive/`
- 7 个过期 sprint 脚本中立化
- `docs/operations/deployment.md` 新增 env init/check + Release Gate 章节
- `README.md` 快速启动增加 env:init, 本地验证增加 env:check

**真实状态**:
- §2.3 业务同步 → `complete`
- §4.2 任务控制 → `partial` + `blocked_by_site_change` (R.88 契约已落地, 站点代理未接入)
- §5.2 文件索引 → `partial` (R.85 port + R.86 调度, R.87 cron/监控未做)
- §2.2/§3.x 登录 / RBAC / SSO → `blocked_by_auth`

**未实现 (留待后续 Sprint / 领导决策)**:
- 站点 app poll control_command 队列 (需站点 app 团队配合)
- 站点库 schema 改造 (tbl_task.paused / priority 字段)
- 真实站点控制执行 (task → station DB 写入)
- 企业 SSO / LDAP 真实接入 (需 IdP 配置)
- 生产 HA / k8s / secret manager (R.87+)
- R.91.2+ racks 浏览/恢复 Tab 控制命令 UX 增强
