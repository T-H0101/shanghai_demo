# Roadmap

> **统一路线图 (取代分散在多个 sprint 文档中的路线图)**
> 截至: 2026-12-25

快速完成率推进目标: `docs/summary/ROADMAP_TO_15_REQUIREMENTS.md`

## R.124 盘笼查找失败不再误报总控接口 404 (2026-12-26)

- [x] 查找失败改为业务失败状态，不再返回 HTTP 404。
- [x] 站点设备未能完成盘笼查询时，提示「请更新站点设备」。
- [ ] 52 重新部署总控，并确认成都01站点设备能响应盘笼查询后复核。

R.124 不宣称回迁成功，也不把提示修正算作 requirements §4.1 complete。

## R.123 已完成推送的文件夹 5 分钟内不可再次回迁 (2026-12-26)

- [x] 文件夹批次推送完成后，5 分钟内再次点击回迁会提示并停止。
- [x] 统计接口同样拦截。
- [ ] 服务器弹框核对。

R.123 不宣称回迁成功，也不把冷却提示算作 requirements §4.1 complete。

## R.122 迁入单文件回迁先查找盘笼所在设备 (2026-12-26)

- [x] 去掉迁入扇出默认路径提示。
- [x] 发起回迁时查找盘笼所在设备，未找到则提示各设备原因。
- [x] 找到后按该设备选择默认路径或网盘，再只向该设备提交。
- [ ] 服务器弹框核对。

R.122 不宣称回迁成功，也不把查找盘笼算作 requirements §4.1 complete。

## R.121 文件夹回迁显示并确认盘笼光盘类型 (2026-12-26)

- [x] 弹框在盘笼 RFID 和文件数之间显示光盘类型。
- [x] 中心库同一 RFID 只有一种类型时直接使用；未查到或类型不一致时由用户选择。
- [x] 站点预置缺失盘笼时使用提交的光盘类型，不读挂载盘当前类型。
- [ ] 服务器弹框核对。

R.121 不宣称回迁成功，也不把光盘类型选择算作 requirements §4.1 complete。

## R.120 回迁记录分文件夹和文件，并列出盘笼 (2026-12-26)

- [x] 回迁记录弹框增加文件夹 / 文件页签。
- [x] 记录列出盘笼，多个用逗号分隔。
- [x] 设备名称后显示 IP 和端口。
- [ ] 服务器弹框核对。

R.120 不宣称回迁成功，也不把展示调整算作 requirements §4.1 complete。文件夹回迁仍保留 `unified_restore_jobs` / `unified_restore_job_sites`。

## R.119 文件夹回迁弹框分开显示名称和路径 (2026-12-25)

- [x] 弹框分行显示文件夹名称和路径。
- [x] 文件数量行不再显示可提交数。
- [ ] 服务器弹框核对。

R.119 不宣称回迁成功，也不把展示调整算作 requirements §4.1 complete。

## R.118 回迁记录分列展示并分页 (2026-12-25)

- [x] 回迁记录分列显示站点、设备、挂载盘、文件数量、任务号。
- [x] 回迁记录增加上一页 / 下一页。
- [ ] 服务器弹框核对。

R.118 不宣称回迁成功，也不把展示调整算作 requirements §4.1 complete。

## R.117 文件夹回迁弹框显示本次文件夹 (2026-12-25)

- [x] 弹框显示本次选择的文件夹名称和路径。
- [x] 去掉清单发送完成后的约 5 分钟同步提示。
- [ ] 服务器弹框核对。

R.117 不宣称回迁成功，也不把展示调整算作 requirements §4.1 complete。

## R.116 文件夹回迁指定挂载盘并预置缺失离线盘笼 (2026-12-25)

- [x] 弹框在站点设备下增加挂载盘选择。
- [x] 推送前调用站点接口，按 RFID 检测盘笼。
- [x] 缺失盘笼写入离线 `tbl_magzines` 和 `tbl_slots`；已存在则不改状态。
- [x] 站点登记待回迁时接受已存在的离线盘笼，查无 RFID 仍失败。
- [ ] 服务器联调：选择挂载盘、缺失盘笼预置、离线盘笼暂停等待放入。
- [ ] 站点真实取盘执行（不做本 Sprint）。

R.116 不宣称回迁成功，也不把待回迁登记或离线盘笼预置算作 requirements §4.1 complete。

## R.115 文件夹回迁汇总盘笼并手动指定站点设备 (2026-12-25)

- [x] 统计完整目录树后汇总盘笼 RFID 和文件数，不再定位盘笼所在设备。
- [x] 弹框由用户选择站点设备和回迁路径。
- [x] 确认后把可回迁文件批量推送到所选站点设备。
- [x] 去掉总控盘笼在线/定位预检调用，并移走未再使用的汇总接口。
- [ ] 服务器联调：完整目录、多盘笼汇总、手动选择站点设备、中断续传、硬盘卷。
- [ ] 站点真实取盘执行（不做本 Sprint）。

R.115 不宣称回迁成功，也不把待回迁登记算作 requirements §4.1 complete。

## R.114 文件夹回迁清单发送完成后跳转站点设备 (2026-12-25)

- [x] 文件夹回迁清单发送完成后显示查看进度提示。
- [x] 成功站点各提供一个「去站点设备查看」按钮，多个站点显示多个按钮。
- [x] 跳转到对应站点设备任务列表。
- [ ] 服务器用真实站点设备核对跳转票据。

R.114 不宣称回迁成功。100% 只表示清单发送完成。

## R.113 任务详情关联总控回迁记录 (2026-12-25)

- [x] 单文件回迁登记成功后写入 `unified_restore_file_records`。
- [x] 文件夹回迁任务按站点任务号关联所选文件夹和目标位置。
- [x] 任务列表和详情不再读取 `unified_restore_files`，也不再展示逐文件错误。
- [x] `pnpm db:init` 登记 R.113 DDL。
- [ ] 服务器联调：新发起的文件夹回迁和单文件回迁，在任务同步后能看到总控记录。

R.113 不宣称回迁成功，也不把待回迁登记算作 requirements §4.1 complete。历史单文件回迁如果当时没有写入总控记录，任务详情会显示「总控无此回迁记录」。

## R.112 回迁批次文件明细表 (2026-12-24)

- [x] 弹框查询阶段按批次创建普通明细表，分页写入文件夹和文件。
- [x] 未确认时点取消，删除明细表和待确认记录。
- [x] 推送只发送未推送文件，并按站点返回结果标记已推送或失败。
- [x] 站点拒绝时停止后续批次，展示站点原因；未写入文件的空任务不进入运行中。
- [x] 站点只判断任务是否处于接收状态，不按文件拦截其他回迁任务。
- [x] 进度和重启续传读取明细表，不再依赖 ES 游标。
- [x] 推送中的文件列表读取该批次明细表。
- [x] 批次终态后删除明细表。
- [ ] 服务器联调：重复推送、中断续传、进度不超过计划数。

R.112 不宣称回迁成功，也不把待回迁登记算作 requirements §4.1 complete。

## R.111 统一检索完整文件夹回迁 (2026-12-24)

- [x] ES 按目录路径统计/分页完整文件夹树，汇总改聚合。
- [x] 盘笼只读预检：未移位问当前站，已移位问区域各站并定位设备。
- [x] 总控回迁清单表 `unified_restore_jobs` / `unified_restore_job_sites`。
- [x] 站点拆分创建任务与按 `task_id` 分批写文件，`status=20`，结束后改 `1`。
- [x] 总控后台按站点推送、同站间隔、清单进度落库、重启续传。
- [x] 文件夹回迁弹框进度与预检；检索页历史回迁记录不记入检查未通过的批次。
- [x] 契约 / search e2e 静态检查 / R.111 requirements review。
- [ ] 服务器联调：完整目录、多盘笼、移位定位、预检失败、中断续传、硬盘卷。
- [ ] 站点真实取盘执行（不做本 Sprint）。
- [x] `tbl_restore_file` 明细不再回推总控；任务详情改为关联总控回迁记录（R.113）。

R.111 不宣称回迁成功，也不把待回迁登记算作 requirements §4.1 complete。

## R.109 统一检索当前文件夹回迁 (2026-12-21)

- [x] ES 透出 `folderId`，按归档站 + volume + folder_id 查本层文件。
- [x] 本层文件分页 / 全量盘笼汇总 API。
- [x] 检索页文件夹回迁弹框；路径按站点选择；移位组默认路径。
- [x] 总控分批下发 `/unified-restore-files`；移位组扇出；路径不跨站传递。
- [x] 站点批次登记：一站一任务、last 收齐、按文件返回认领结果。
- [x] 契约 / search e2e 静态检查 / requirements review。
- [ ] 服务器联调：单站单笼、同站双笼、旧笼移位后跨站、本层 0 文件、缺物理位置、硬盘卷。
- [ ] 站点真实取盘执行（不做本 Sprint）。

R.109 不宣称回迁成功，也不把待回迁登记算作 requirements §4.1 complete。

## R.108 站点预警邮件提醒 (2026-12-17)

- [x] DDL：settings / recipients / sent；注册 `init-docker.sh`。
- [x] `config.json` `mail` 四项 + dryRun；nodemailer。
- [x] 扫描器：基线、顾问锁、限流、时间序、失败退避。
- [x] `/early-warning` 收件人多对多 + 测试发送 + 详情通知状态。
- [x] requirements review + `pnpm selfcheck:ew-mail`。
- [ ] 药明 SMTP 四项到位后生产真发联调（不改代码，只改 config）。

R.108 不宣称站点已处理预警，也不把 dryRun 算作真发完成。

## R.107 全局区域筛选 (2026-09-20)

- [x] `?regionCode=` 协议 + SiteContext / localStorage
- [x] SiteSelector 区域-站点树（点区域 / 点站点；一级标记）
- [x] `resolveRequestScope` + 主列表 API
- [x] 动作门禁（SSO / 新建 / 同步 trigger 需具体站）
- [x] e2e:region-scope + requirements review
- [ ] 检索页合并顶部区域（不做本 Sprint）
- [ ] 日志页 UI 接顶部区域（不做本 Sprint）

R.107 不宣称区域级控制或检索/日志已统一到顶部筛选。

## R.106 盘笼再迁（区域选笼 + 仅最新可撤）(2026-09-14)

- [x] DDL：原站/原设备可空；注册 `init-docker.sh`。
- [x] 登记：区域→盘笼（未迁写站设备；再迁无站设备）；页权限全站可见。
- [x] 撤销：同一 RFID 仅最新 `registered` 可撤；非最新按钮置灰。
- [x] 历史：按登记表 RFID 筛选；筛选时可见完整迁移链。
- [x] `GET /api/racks/magazines/by-region` + requirements review。
- [ ] 站点物理移笼与位置回写（不做本 Sprint）。

R.106 不宣称站点已执行移位。

## R.105 站点区域排序与站点列表分组 (2026-09-07)

- [x] `site_regions.sort_order` + `pnpm db:init` 注册。
- [x] `PUT /api/sites/regions/reorder`（全量编码列表，写 audit）。
- [x] 区域 Tab 拖拽排序。
- [x] `GET /api/sites`：先区域顺序、再站点名称；未挂靠排最后。
- [x] `e2e:site-region-sort` + sprint-r105 requirements review。
- [ ] 站点列表内单站拖拽（不做：按名称即可）。
- [ ] REQ-2.1.1 站点 CRUD/启停（不做）。

R.105 不宣称站点全生命周期管理完成。

## R.101 站点预警跨站只读 (2026-08-26)

- [x] 修复 `tbl_early_warning` / feedback dispatcher 字段映射。
- [x] DDL：`status` / `lib_id` / feedback `user_name`；注册 `init-docker.sh`。
- [x] `GET /api/early-warning` 筛选 + 反馈只读；页面 `/early-warning`。
- [x] 与控制台「调度告警」命名分离。
- [ ] 预警处理写回站点（未做，不宣称）。
- [x] 通知责任人邮件通道：见 R.108（真发仍依赖 SMTP config）。
- [ ] 历史脏投影列：依赖站点重新推包。

## R.99 ADFS/OIDC 单边能力 (2026-08-24)

- [x] ADFS `/oauth2/authorize|token` 端点 + code 兑换 + JWKS 验签（env 未配不发会话）。
- [x] `/login` 企业 AD 登录按钮；`sso=not_configured|error` 提示。
- [x] 对外 Origin 单一来源（`PUBLIC_APP_URL`，禁止 `0.0.0.0` Location）。
- [x] `auth_site_user_mappings` + 用户页「站点账号映射」（按当前账号）。
- [x] 站点 SSO ticket 使用映射用户名。
- [x] `e2e:adfs-oidc` + sprint-r99 requirements review。
- [ ] 药明 Test Client ID/Secret 联调（申请中）。
- [ ] 映射定时同步到站点（`blocked_by_site_change`）。

R.99 不宣称 ADFS 集成完成。

## R.98 跨站点盘笼移位登记 (2026-08-18)

- [x] 中心表 `unified_cage_move_register` + `pnpm db:init` 注册。
- [x] `GET/POST /api/racks/cage-moves`（总控登记，不走 control_command 完成证据）。
- [x] `DELETE /api/racks/cage-moves/[id]`：错误登记 `status=cancelled`，检索映射移除（行保留追溯）。
- [x] `/racks` 顶部「盘笼移位」Dialog + 下方 Tab 仅登记历史。
- [x] 选站点检索按最新 RFID 位置扩条件，不改 ES 文档。
- [x] 检索结果展示设备/盘笼RFID，有登记时站点与设备按目标覆盖。
- [x] `e2e:cage-move` + sprint-r98 requirements review。
- [ ] 站点入架后自动上报 RFID 当前位置（`blocked_by_site_change`）。
- [ ] 真实回迁读登记表目标 IP:port（本 Sprint 不做）。
- [ ] REQ-4.3.1 关闭为 complete（需站点配合）。

R.98 不宣称站点已执行移位。

## R.94 最终开发交付验收 (2026-06-30)

- [x] PR #7 合并到 `main`, R.93 作为当前开发基线。
- [ ] 从零本地部署闭环: env/init/db/smoke/login/sync/racks/volumes。
- [ ] requirements 六大模块逐项状态验收, 不用模糊完成度。
- [ ] 页面用户可见文案复查, API 可展示字段纳入 `audit:product-copy`。
- [ ] 清理 obsolete script 入口, 保留 requirements 证据材料。
- [ ] 产出 `docs/database-analysis/sprint-r94-final-acceptance-review.md`。
- [ ] 完整 gate 通过后标记“可交付领导部署测试”。

R.94 不接管生产 HA/k8s、生产 cron/监控/死信重放、企业 ADFS/LDAP/SSO 和真实站点任务执行回写；这些仍由 R.87 / 后续站点改造处理。

## R.24 日志 XLSX 导出与签名边界 (2026-06-19)

- [x] `/api/logs/export` 真实支持 XLSX。
- [x] `x-manifest` 增加 `signature` 元数据边界。
- [x] `e2e:exports` 改为 logs xlsx=200，其余端点继续显式 501。
- [x] `e2e:logs` 增加 xlsx/signature 校验。
- [x] 修复 `pnpm-workspace.yaml` 的 `sharp` build approval 占位值。
- [ ] 真实证书/私钥数字签名。
- [ ] 大文件分片/异步导出。
- [ ] 默认 ≥2 年留存策略。
- [ ] 刻录/回迁全量业务日志接入中心库。

## R.25 悬浮助手去 mock (2026-06-19)

- [x] `GlobalControlBall` 移除 mock notifications。
- [x] 接真实 health/db-health/alerts/control-commands/site-status。
- [x] 去掉假 CPU/内存百分比和“正常运行/已同步/已保护”硬编码。
- [x] 新增 blocker 页展示 `blocked_by_auth` / `blocked_by_external_system` / `blocked_by_site_change`。
- [x] 新增 `e2e:floating-assistant` 并纳入 `e2e:all`。
- [ ] 主机 CPU/内存/磁盘真实 runtime source。
- [ ] 历史趋势和阈值告警。

## R.26 平台 Auth 基座 (2026-06-19)

- [x] `/login` 去掉 mock auth provider，改走真实 `/api/auth/login`。
- [x] 新增 HttpOnly JWT session cookie、`/api/auth/me`、`/api/auth/logout`。
- [x] 新增 `auth_accounts`、`auth_login_audit`、`auth_role_permissions`。
- [x] 支持 scrypt 密码哈希、登录审计、失败锁定和 RBAC permissions。
- [x] 新增 `e2e:auth` 并纳入 `e2e:all`。
- [ ] 企业 ADFS/LDAP provider adapter。
- [ ] 站点 SSO encrypted jump。
- [ ] 登录审计检索/导出 UI 与管理员解锁。
- [ ] 业务 API 全量权限中间件和跨站/跨部门过滤。

## R.23 同步时效白盒证据 (2026-06-18)

- [x] `e2e:site-agent-sync` 增加任务增量同步 `<=10s` 断言。
- [x] 当前白盒样本: Agent→中心落库 `<100ms`。
- [x] 文档明确该证据不替代生产持续样本或百万级全量验收。
- [ ] 生产站点持续增量时延采样。
- [ ] 百万级文件索引全量同步 <=30min 验收。
- [ ] R.25 性能报告。

## R.22 手动同步触发 fail-closed (2026-06-18)

- [x] 新增 `/api/sync/trigger` 501 `blocked_by_site_change` 边界。
- [x] `/sync` 明示网页手动同步触发尚未开放。
- [x] `e2e:sync` 验证 API fail-closed 和页面阻塞态。
- [ ] Site Agent manual-sync command 通道。
- [ ] 网页触发全量/增量同步并写入审计。
- [ ] 同步延迟计时验收。

## R.21 同步告警摘要闭环 (2026-06-18)

- [x] `/sync` 新增真实同步告警摘要。
- [x] 复用现有 `/api/alerts`，聚合 `sync_package_log` / `sync_table_log` 失败记录。
- [x] `e2e:sync` 增加告警 API 和页面接线断言。
- [x] 文档明确不宣称 ClickHouse/ES、硬件告警、通知通道或生产部署完成。
- [ ] 页面手动触发 Agent 全量/增量同步。
- [ ] 设备状态增量同步 ≤10s 和关键接口性能计时验收。
- [ ] 失败告警通知通道、责任人推送和告警阈值配置。

## R.20 Command Center + 日志检索完成 (2026-06-18)

- [x] 首页 Command Center 首屏改造，展示站点、同步、控制队列、告警和 KPI。
- [x] Command Center 只消费现有真实 API，不新增页面/API/表。
- [x] `e2e:all` 增加 `.env.local` 预加载、健康检查和自动 dev server。
- [x] `/logs` 支持关键字、错误码、设备ID、任务类型、站点、状态和时间范围检索。
- [x] `REQ-5.1.3` 提升为 `complete`。
- [x] requirements 完成率提升为 `4/45 = 8.9%`。
- [ ] Firefox/Edge 和 1920×1080 实机验收留待 R.25。

## R.18 基线重构和 Site Agent 协议冻结 (2026-06-12 完成)

- [x] 允许 Site Agent 主动轮询总控并在本地调用数据库/API。
- [x] 生产环境禁止总控直连站点数据库。
- [x] 固化 Site Agent sync/control/heartbeat/HMAC v1 协议。
- [x] 建立 requirement-table integration matrix。
- [x] 建立 pause/resume/reset/priority/inspect/recovery capability matrix。
- [x] 修正 traceability 非法状态和统计冲突。
- [x] requirements 完成率校准为 `3/45 = 6.7%`。
- [x] 编写 `/sites`、`/sync`、`/tasks`、`/control` 网页验收指南。

## R.19 可部署 Site Agent (开发闭环完成，待生产部署)

- [x] 独立 Agent 入口和环境变量引用配置模型。
- [x] heartbeat API、请求级 HMAC、防重放和运行状态表。
- [x] `/sync` 展示真实 Agent 在线/过期/未注册状态。
- [x] systemd 模板、空值环境模板和运维验收说明。
- [x] 真实小表 package push、重试、spool 和幂等。
- [x] HTTP control poll/ack/result，请求级 HMAC、nonce 和租约。
- [x] PostgreSQL action adapter，首期 pause/resume。
- [x] 完整 Agent 白盒 e2e：heartbeat、同步、19→20→19 控制、audit 和回读。
- [ ] 生产站点安装、TLS、长期运行和故障演练。
- [ ] reset/priority/inspect/recovery 官方语义与 adapter。

## R.19E 前端信息架构整合 (2026-06-15)

- [x] 任务列表和控制命令合并到 `/tasks` 双视图。
- [x] `/control` 保留 307 兼容跳转。
- [x] 侧栏移除重复控制入口。
- [x] 顶部伪搜索替换为真实 `/search` 导航并标记外部系统阻塞。
- [x] 新增白盒事件测试并纳入 `e2e:all`。
- [ ] Firefox/Edge 和 1920×1080 实机验收留待 R.25。

详细路线: `docs/summary/ROADMAP_R18_R25.md`

## R.16-Review 控制执行真相审计 (2026-06-12 完成)

> **核心**: 仅审查 R.16, 不新增功能。复核 "任务控制真执行" / "status=20 paused" / "同步回读" 三件事证据, 显式标 blocked_by_site_change, 避免过度宣称。

### 审计发现
- ✅ **status=20 官方证据闭环**: `docs/source/tbl_task_status.docx` L118-119 明确写 "20=任务暂停" (type=0/2/3), L150-151 (type=1); executor.ts L131 `PAUSED_STATUS = 20` 与官方一致
- ✅ **2/6 commandType 与官方枚举完全对齐**: task_pause=20, task_resume=0
- ⚠️ **1/6 是历史 workaround**: task_reset 写 `status=1, burn_status=0` — disc_files.sql L291-292 官方语义不匹配 (status=1=数据准备中, burn_status=0=已完成数据库表合并), R.4 沿用原 SQL; **R.16-Review 显式标注, 不修改**
- ❌ **3/6 是 unsupported**: task_priority_restore/inspect_start/recovery_start 源端缺字段 (R.4 已知)
- ❌ **L7 站点 app 消费 evidence = 0**: 维持 blocked_by_site_change, 不解除

### 真控制 7 层 evidence (R.16-Review 新公式)
| 层 | 完成度 | 证据 |
|---|---|---|
| L1 控制队列框架 | 100% | control_command 表 + 5 函数 |
| L2 总控写入 + 列表 | 100% | POST 201 + GET 列表 |
| L3 executor 6 dispatch | 100% | 6 exec 函数全支持 |
| L4 真写测试站点库 (DRY_RUN=false) | 50% | 3 真写 + 3 unsupported |
| L5 audit_log 落 | 100% | 19 行 task_pause, before/after 完整 |
| L6 状态机 + 同步回读 | 100% | execute 端点 + import:tasks |
| L7 站点应用消费 | 0% | **0 evidence, blocked_by_site_change** |
| **总完成度** | **50.0%** (6/7 层) | L7 阻塞 |

### 风险文案修正
- R.16 文档 `sprint-r.16-task-progress-control-closure.md` L29-32 增补 task_reset workaround 标注
- 前端 toast 全部合规, 无需改 (L292/L324/L334 显式"待确认" / "等待站点拉取")
- 0 处 "暂停成功" / "控制成功" / "真控制完成" 误宣

### 新增 e2e
- `scripts/e2e/test-r16-postreview-truth-audit.ts` (8 步 26 项, **26/26 pass**)
- 重点: 严格区分 4 类 status (success/dry_run_success/unsupported/failed) + UI 静态扫描 9 禁用词 + 边界声明 3 项硬约束

### 验证
- e2e:r16-postreview **26/26**
- e2e:r16-control-loop 17/17 (R.16 原 e2e 维持)
- e2e:tasks 11/11, e2e:control 19/19
- tsc/build/smoke/consistency/baseline/e2e:worker 全过

### 完成率
- **不变**: 6/45 = 13.3% (R.16-Review 不触发 blocked→complete)
- R.16-Review 是**审计强化**非**功能新增**, 完成度公式保持 R.16 后的口径

### 文档
- `docs/database-analysis/sprint-r.16-postreview-control-truth-audit.md` (新增, R.16-Review 主报告)
- `docs/database-analysis/sprint-r.16-task-progress-control-closure.md` (1 处校准: task_reset workaround 标注)

### 后续 Sprint 候选 (R.17+)
- 🚨 L7 站点 app 消费 evidence (领导决策 + 站点 app 团队投入)
- ⚠️ L4 3 DDL patch (priority/source_id/verify_result, 站点运维评估)
- ℹ️ unified_tasks 加 `last_control_at` (R.16 已知缺口)
- ℹ️ disc_files.sql 注释补 status=20
- ℹ️ task_reset SQL 重构 (与站点应用方确认"重置"官方语义)

---

## R.13 统一导出框架 (2026-06-12 完成)

> **核心**: lib/export 单一框架收敛 3 套不一致 CSV/header 实现, 新增 users 导出, audit_log 落库, secret 双层 sanitize, XLSX 显式 partial: blocked_by_dependency_policy。

### 改造
- `lib/export/` 9 文件 ~430 行 (index/csv/json/xlsx/sha256/manifest/sanitize/audit/next-response)
- 重构 3 端点: racks/export (104→90), sync/export (178→130), logs/export (267→220)
- 新增 `/api/users/export` (~130 行, unified_users 白名单 13 列)
- 4 页面接 format 下拉 (logs/sync/racks/users), toast "导出完成 + SHA-256 摘要已生成"
- 头部兼容: 同时输出 x-sha256/x-record-count (新) + x-content-sha256/x-export-record-count (旧)

### 验证
- e2e:exports **173/173** (R.13 新增, 7 端点 × CSV+JSON+XLSX 矩阵 + 审计 + selector + 措辞)
- e2e:all 全过 (11 脚本含 exports)
- 10 项基线全绿
- audit_log 实测 +1 (before=22 → after=23)
- secret/password/database_url 0 命中 (14 项检查)

### 需求状态
- REQ-5.1.2 (日志导出): partial 强化, XLSX 显式 blocked_by_dependency_policy
- REQ-4.3.2 (盘笼导出): partial 强化, 3 格式
- REQ-4.1.2 (检索导出): partial, /api/users/export 落地
- 完成率 6/45 = **13.3%** (R.13 不升 complete)

### 下一 Sprint (R.14 候选)
- 引 exceljs 真实 XLSX (需领导批准依赖)
- /api/logs/export 大文件分片 / 异步导出
- audit_log "谁导了什么" 反查 UI

---

## R.12 /logs 真实日志检索与导出 (2026-06-11 完成)

> **核心**: /logs 页面从 mockAuditLogs 切换到 /api/logs 整合 6 类日志, 含 CSV/JSON 真实下载与 SHA-256 摘要。

### 改造
- `app/logs/page.tsx` 移除 mockAuditLogs / useLoginAuditStore / 假证书, 改 `fetch /api/logs` + `fetch /api/logs/export`
- 6 Tab 真实: sync_package / sync_table / sync_scheduler / sync_consistency / control / audit
- 4 筛选: siteCode / status / keyword / dateFrom-dateTo (debounce 500ms)
- 数字签名按钮显式 "未接入", 不伪造证书 (R.1 §7)
- 登录流水 amber banner 显式 blocked_by_auth

### 新增 API
- `GET /api/logs` (~340 行): 整合 6 表, 6 筛选, 显式 dataSource
- `GET /api/logs/export` (~280 行): CSV/JSON, 真实数据库, x-sha256 头

### 验证
- e2e:logs **37/37** (R.12 新增, 含 SHA-256 摘要校验)
- e2e:all 全过 (10 脚本, 含 logs)
- 7 项基线全绿 (tsc/build/smoke/consistency/baseline/e2e:logs/e2e:all)
- REQ-5.1.2 / REQ-5.1.3 partial 强化, 完成率仍 13.3%

### 下一 Sprint (R.13 候选)
- Excel (xlsx) 导出
- 数字签名密钥托管方案
- 登录审计 (依赖 ADFS)
- /api/logs 性能优化 (分页/索引)

---

## R.11D Settings 多站点真实集成

- [x] Settings 读取 `/api/sites`
- [x] Settings 读取 `/api/sync/sites/status`
- [x] 分开展示 derived/registered provenance 与中心调度配置
- [x] 展示同步周期、最近调度和一致性状态
- [x] 刷新事件浏览器验收
- [ ] 源端 `tbl_site` 真实注册资料
- [ ] 配置写入权限、审计与真实告警阈值

---

## R.11C 每站点最新状态

- [x] `sync_sites` 关联最近 scheduler/package/consistency
- [x] 无日志站点返回 `not_run`
- [x] `/sync` 展示每站点最新状态
- [x] API 不返回连接值或 secret
- [ ] 每日自动执行保证
- [ ] 差异历史、人工修复和按类型配置

---

## R.11B 同步日志真实导出

- [x] package/table/scheduler/consistency 四类真实日志
- [x] CSV/JSON 与 siteCode 过滤
- [x] 记录数和 SHA-256 完整性摘要
- [x] `/sync` 类型选择与真实下载事件
- [ ] Excel 与证书/私钥数字签名
- [ ] 大数据分片/异步导出与两年留存策略
- [ ] `/logs` 页面移除 mock

---

## R.11A 设备真实 CSV 导出

- [x] `GET /api/racks/export` 读取 `unified_devices`
- [x] 支持 siteCode/status 过滤
- [x] 返回记录数与 SHA-256 内容摘要
- [x] `/racks` 导出按钮接真实 API
- [x] e2e 验证附件正文、记录数和摘要
- [ ] Auth/RBAC 可用后补权限过滤与审计

---

## R.10D Racks API fail-closed

- [x] API 失败和空集不回退 mock
- [x] 页面显示 database/empty/error
- [x] `e2e:racks` 纳入 `e2e:all`
- [x] 修正 REQ-4.3.2 过度完成声明
- [x] 实现真实设备导出与事件 e2e (R.11A)

---

## R.10C Users 真实只读化

- [x] `/api/users` 移除 mock fallback
- [x] `/users` 改读 `unified_users`
- [x] 移除假创建、封禁、删除、密码重置和权限同步
- [x] Auth/RBAC 缺口显式 blocked
- [x] `e2e:users` 纳入 `e2e:all`
- [ ] 等真实 Auth、Site 多对多和权限模型后实现写能力

---

## R.10B Settings 真实只读化

- [x] 移除 Settings mock 配置和假成功事件
- [x] 展示真实同步策略、env key 引用、应用与数据库健康
- [x] 写配置、告警发送与认证能力显式 blocked/not_implemented
- [x] `e2e:settings` 纳入 `e2e:all`
- [ ] 配置写入权限与审计
- [ ] CPU/内存/磁盘真实指标源

---

## R.10A 调度参数与多站点安全配置

- [x] scheduler 支持 `--siteCode=SH01`
- [x] `GET /api/sync/config` 去敏读取 `sync_sites`
- [x] `/sync` 只读展示多站点同步配置
- [x] Settings 展示真实运行配置和健康状态 (R.10B)
- [ ] 配置写入、权限和审计

---

## R.9A /sites 页面真实化 (2026-06-11 完成)

> **核心**: /sites 页面从 mockSites 切换到 /api/sites, 写操作按钮 disabled, 真实一致性校验。

### 改造
- `app/sites/page.tsx` 移除 mockSites / mockSiteProvider, 改 `fetch /api/sites`
- 4 个 StatCard 改为 `useMemo` 派生
- 4 个按钮: 注册/启用禁用/SSO → disabled + toast 提示; 一致性 → 真实 R.7 API

### dataSource 显示
- database / derived / empty / error 四态显式 Badge
- 派生态: 顶部标识 + 列表标题说明 + 详情面板 amber 框

### 验证
- e2e:sites 9/9 → **22/22** (新增 13 项 R.9A 检查)
- e2e:all 78/78 → **91/91** (其他 5 脚本不受影响)
- 7 项基线全绿 (tsc/build/smoke/consistency/baseline/e2e:sites/e2e:all)

### 需求状态
- REQ-2.1.1 仍为 `partial` (实现层修复, 源端 blocker 不变)

### 下一 Sprint (R.9B 候选)
- `unified_site_registry` 表落库
- 站点 CRUD + 启用/禁用联动
- ADFS / SSO 接入 (需领导决策)

---

## R.8A-1 Post-Review + 多站点架构确认 (2026-06-11 完成)

> **核心**: e2e 78/78 修复 + 多站点架构结论文档化 + /sites 真实状态检查

### e2e 修复
- control 18/19 → 19/19 (limit=20→200 + DB 连接修正)
- **78/78 全过**

### 多站点架构
- SH01 单站点测试库 (170 表)
- 每站点独立原数据库
- site_registry 设计 (暂不落库)

### /sites 问题
- API: derived (正确)
- **页面: 仍用 mockSites** 🔴
- 下一 Sprint: /sites 真实化

---

## R.8 自动同步与一致性校验调度器 (2026-06-11 完成)

> **对应**: REQ-2.3.3 + REQ-6.1.3

### 新增
- `scripts/scheduler/sync-scheduler.ts` (export→push→consistency→log)
- `sync_scheduler_log` 表 + `GET /api/sync/scheduler/logs` API
- `/sync` 页面 scheduler-card
- `scripts/e2e/test-scheduler.ts` (14/14)
- package scripts: `scheduler:sync` / `scheduler:sync:once` / `e2e:scheduler`

### 下一 Sprint (R.9)
- 站点 app 配合 (poll control_command)
- ADFS 接入 (需领导决策)

---

## R.7C 基线冻结 (2026-06-10 完成)

> **核心**: baseline:check 13 项自动检查，后续 Sprint 必须通过。

### baseline:check 13 项
一致性 7/7 / 污染清零 / executor 无假执行 / /api 状态 / traceability / disc_files.sql / 表数

### CLAUDE.md
§8 新增 `pnpm baseline:check` (任一失败不允许 commit)

---

## R.7B 清理中心库污染 + Schema 基线 (2026-06-10 完成)

> **核心**: 清理 13 行测试污染，7/7 matched；disc_files.sql 纳入基线。

### 清理
- unified_tasks 7 行 / unified_devices 4 行 / unified_volumes 2 行
- 清理后一致性 7/7 matched

### Schema 基线
- disc_files.sql 147 张表解析
- CLAUDE.md 附录 C: 5 级优先级 + 4 项禁止

---

## R.3 Executor 假执行修复 (2026-06-10 完成)

> **核心**: 修正 R.3 审计误判，executor 从假执行改为真连接站点库。

### 修复
- `.env.local` 加 `SITE_DATABASE_URL=postgresql://<site_user>:<site_password>@localhost:5434/star_storage_db`
- executor 改为 `status=20` (paused) / `status=0` (恢复) / `status=1` (重置)
- `selectTaskSnapshot` 连站点库读 before/after 快照

### 验证
- tbl_task.id=9: 0→20 (暂停)→0 (恢复) ✅ 真改
- DRY_RUN=true: dry_run_success (不改表) ✅
- DRY_RUN=false: success (真改) ✅

### 任务控制真实完成度修正
- 暂停/恢复/重置: ⚠️ **降级为"DB 字段写入可行，真实执行未证实"** (无站点程序消费 evidence)
- 巡检/恢复任务: ⚠️ 仍需站点 app 配合
- 优先恢复: ⚠️ 仍需 priority 字段

---

## R.7A 一致性差异修复 + 控制真执行 Post-Review (2026-06-10 完成)

> **核心**: 不新增功能，只修/查真实性问题。

### 一致性差异
- 3 个 mismatched 表全部是**历史测试数据污染**，非 bug，标记 `accepted_difference`

### 控制真执行 Post-Review
- "真控制可行" → **降级为"DB 字段写入可行，真实执行未证实"**
- 无站点程序消费 status=20 的 evidence
- executor 改的是测试库 star_storage_db (5434)，不是生产库

---

## R.7 数据一致性校验 Job (2026-06-10 完成)

> **核心**: REQ-2.3.3 实施, 7 表 source vs unified count_diff 校验, fail-closed。

### 新增
- `scripts/check-sync-consistency.ts` (7 表校验 + log 写入)
- `GET /api/sync/consistency?siteCode=...`
- DB: `sync_consistency_log` (11 字段)
- `/sync` 一致性卡片
- `package.json` check:sync-consistency

### 真实结果 (SH01)
- 4 匹配 / 3 异常 (mismatched 真实暴露)
- tbl_task +7 / tbl_disc_lib +4 / tbl_logical_volume +2

### 7 项验证
tsc 0 / build 24/24 / smoke / e2e:worker / e2e:sync 17/17 / e2e:all 78/78 / check ✅

### 下一 Sprint (R.8+)
- cron 自动每日校验
- missing/extra 跨 DB 真实差异

---

## R.6 前端事件 e2e 实施 (2026-06-10 完成)

> **核心**: 6 个占位脚本 → 真实可运行 e2e, 70/70 通过。

### 6 脚本 (70/70)

- test-dashboard 9/9 / test-tasks 11/11 / test-sync 9/9
- test-control 19/19 / test-sites 9/9 / test-search 13/13

### 5 项验证

- tsc 0 错 / build 23/23 / smoke passed / e2e:worker passed / e2e:all 70/70

### 修复 3 类

- TS2451 (export {}) / HTTP 201 接受 / 同步包 failed 直查

### 下一 Sprint (R.7+)

- Playwright 浏览器截图
- 6 脚本扩展 (新页面/新按钮)
- CI 集成 e2e:all

---

## R.5 前端事件测试强约束 (2026-06-10 完成)

> **核心**: CLAUDE.md §10 强约束, 0 业务功能, 仅规则 + 占位。

### 落地

- CLAUDE.md §10 (一票否决, 10 项禁止, 9 项验收模板 A-I)
- `docs/database-analysis/frontend-event-test-standard.md` (6 类事件 + 9 项验收)
- `scripts/e2e/README.md` + 6 个占位脚本
- `package.json` 加 7 个 `e2e:*` scripts

### 下一 Sprint (R.5+) 强制

任何前端/事件 Sprint 必须:

1. 复制 R.5 §7 验收模板到 `sprint-<X.Y>-requirements-review.md`
2. 完成 9 项 (A-I) 才能 commit
3. 不允许 10 项禁止任何一项

### 缺口清单 (R.5+ 候选)

- 6 个占位脚本实际实施 (~7 人天)
- Playwright 浏览器截图 (R.6, 3 天)
- CI 集成 e2e 自动化 (R.6+)

---

## R.4 Bug 修复周 (2026-06-10 完成)

> **核心**: 修 Sprint R.3 发现的 6 个真实 bug, 0 业务功能, 严格符合 R.1 模板。

### 6 个🔴 bug 修复

| # | Bug | 修复 | 估时 |
|---|---|---|---|
| 1 | /api/tasks/[id] 100% 404 | 接 unified_tasks 真实查, UUID 校验, siteCode 过滤 | 0.5h |
| 2 | /api/search 404 | 显式 not_implemented + blocker banner | 0.5h |
| 3 | /api/sites 100% mock | 真实读 + 派生 fallback | 1h |
| 4 | executor L342 假执行 | schema 检测 + dry_run_success/unsupported | 1h |
| 5 | priority commandType 缺失 | 加 task_priority_restore (5→6 原子) | 1h |
| 6 | R.2 out_of_scope 违规 | REQ-2.2.2/3.2.1 改 blocked_by_auth | 0.5h |

**合计**: 4.5 小时, 0 阻塞。

### R.4 文档更新

- requirements-traceability.md (R.4 stats 修正)
- requirements-traceability.json (R.4 stats + r4_bug_fixes)
- PROJECT_STATUS.md / ROADMAP.md (本段)
- sprint-r.4-requirements-review.md (R.4 严格审查)

### 下一 Sprint (R.5)

- 0 阻塞新功能: REQ-2.3.3 / 4.1.3 / 5.1.2 / 5.1.3 / 5.2.2 / 6.4.3 (~10 人天)
- 决策点: 站点表能否加 paused/priority 字段 (REQ-4.2.2 真控制前提)

---

## R.2 Requirements Traceability Matrix (2026-06-09 完成)

> **核心**: 建立 43 原子需求 × 18 字段追踪矩阵, 作为后续所有开发的唯一验收依据。

### 关键产出

- ✅ `docs/database-analysis/requirements-traceability.md` (人类可读)
- ✅ `docs/database-analysis/requirements-traceability.json` (机器可读, 自动化校验)
- ✅ 任务控制 6 原子专项 (暂停/恢复/重置/巡检/恢复/优先)
- ✅ 4 项站点 schema DDL patch
- ✅ Top 10 按 requirements.md 优先级 (非 UI 排序)
- ✅ `docs/database-analysis/sprint-r.2-requirements-review.md`

### 完成度统计

| 指标 | 数值 |
|---|---|
| 总需求数 | 43 |
| requirements 完成率 | **22.0%** (9/41) |
| 已着手 (complete+partial) | 48.8% (20/41) |
| 依赖外部 (站点/源端/Auth) | 39.6% |
| 永久阻塞 (out_of_scope) | 4.7% |

### Top 3 阻塞 (待领导)

1. **REQ-2.2.1 (ADFS)** — 解锁带动 6 项 (~25 人天)
2. **站点 schema patch** — 任务控制 6 原子真正落地
3. **站点 app poll** — 任务控制 6 原子真执行

### 后续所有 Sprint 必须

- 引用 `requirements-traceability.md` 相关 REQ-ID
- 产出 `sprint-<X.Y>-requirements-review.md` (R.1 模板)
- 更新 `requirements-traceability.{md,json}` 反映新状态
- 禁止跳过 traceability 直接宣称"需求完成 X%"

---

## R.1 requirements.md 上升为最高验收标准 (2026-06-09 完成)

> **核心**: 从"按数据库倒推需求"切换到"严格按需求验收"。

### 9 大强约束 (CLAUDE.md 落地)

1. **requirements.md 最高优先级** — 每次开发前后必须确认 / 审查
2. **需求状态枚举** — 8 选 1 (complete / partial / not_started / blocked_by_source_schema / blocked_by_site_change / blocked_by_auth / blocked_by_external_system / out_of_scope)
3. **严格验收** — 每次 Sprint 完成必须产出 10 字段审查文件
4. **任务控制硬约束** — 暂停/恢复/重置/巡检/恢复 6 原子动作, 缺字段提 schema patch, 不允许伪造
5. **同步策略** — 完整 170 表库为审计基线
6. **控制策略** — 总控必须保留控制能力路线
7. **禁止误导** — 措辞规范
8. **提交前检查** — tsc + build + smoke + (worker e2e) 必须全绿
9. **文档同步** — PROJECT_STATUS + ROADMAP + requirements review 三件套

### 新增文件

- ✅ `docs/database-analysis/requirements-strict-review-template.md` — 13 段严格审查模板

### 任务控制需求标记状态 (R.1 启动后)

| 需求 (REQ ID) | 状态 | Blocker | 真实完成路径 |
|---|---|---|---|
| REQ-4.2.1 新建任务 | `complete` | — | — |
| REQ-4.2.1 暂停 | `partial` | blocked_by_source_schema | 站点表加 `paused` 字段 |
| REQ-4.2.1 恢复 | `partial` | blocked_by_source_schema | 同上 |
| REQ-4.2.1 重置 | `partial` | blocked_by_site_change | 站点 app 改 `tbl_task.status` |
| REQ-4.2.2 优先执行恢复 | `partial` | blocked_by_source_schema | 站点表加 `priority` 字段 |
| REQ-4.2.3 数据巡检 | `partial` | blocked_by_site_change | 站点 app poll `tbl_check_patrol_task` |
| REQ-4.2.3 恢复任务 | `partial` | blocked_by_site_change | 站点 app poll `tbl_hot_restore_record` |
| REQ-4.2.4 任务监控 | `partial` | — | 已有 UI |

### R.1 后续所有 Sprint 强制要求

- 必须产出 `docs/database-analysis/sprint-<X.Y>-requirements-review.md`
- 必须用本模板 13 段全部填写
- 不允许使用"业务完成度"代替"requirements 完成度"
- 不允许把 mock / simulator / DRY_RUN 算入 complete

---

## 4.5 control_command 控制队列 MVP (刚完成)

Sprint 4.5: 总控具备可落地的命令下发骨架, 不假实现。

- 1 张表 (`control_command`, 16 字段 + 4 索引 + 1 触发器)
- 1 service (`lib/control/control-command.ts`, 5 函数)
- 5 个 API (3 总控 + 2 站点轮询)
- Tasks 页面 3 按钮接通 (暂停/恢复/重置, **不改 unified_tasks**)
- `/control` 控制命令列表页 + sidebar 入口
- 端到端 8 步全过 + tsc + build + smoke 干净
- 详情见 `docs/database-analysis/sprint-4.5-control-command-mvp.md`

## 4.6 (下一步)

**目标**: TaskControlProvider 抽象 + 9 thin API + 站点侧完整 HMAC

- 2d TaskControlProvider 抽象 (Sprint 4.1 已设计)
- 0.5d 站点侧完整 HMAC 升级 (nonce + 时间窗)
- 0.5d `/control` 批量操作 (按 status 批量取消)
- 3d WebSocket 推送 (可选, ROI 3)
- 依赖: Sprint 4.5 已完成

## 4.7

**目标**: SSO 跳转入口占位 (Sprint 4.2-C 方案 1 落地)

- 1d `lib/site/site-urls.ts` + `components/site-jump-button.tsx`
- 集成: Tasks/Racks/Volumes 详情页加"在站点管理" 跳转
- 依赖: 站点 URL 配置 (`SITE_URL_*` 环境变量)
- 风险: URL 未配置时按钮 disabled

## 4.8

**目标**: 巡检/恢复/优先控制方案 (Sprint 4.2-C 方案 2 完整版)

- 2d 巡检命令接入 (control_command.action='inspect_start')
- 2d 恢复命令接入 (action='recovery_start')
- 1d 真实站点拉取脚本示例
- 4d 总估时, 站点侧同步开发

### 4.8.2 站点控制真相审计 (2026-06-09 完成 + 重审)

**初版 (基于 source_restore 13 张表)**:
- **结论**: 站点库**没有原生控制机制** (0 control/command 表, 0 函数/触发器/视图)
- **状态**: Site Worker = framework + audit + simulator, **不是执行器**
- **5 个 commandType 全部降级为"审计总控意图"**, 真控制需站点侧 schema 变更
- **等待领导**: 站点表能否加新字段? 站点应用是否读新行? 是否提供真 API 文档?
- 详见 `docs/database-analysis/sprint-4.8.2-site-control-reality-audit.md`

**重审版 (基于 star_storage_db 170 张表) — Sprint 4.8.2-R**:
- **数据库**: 完整 PG 物理备份恢复 (`/Users/tian/Desktop/20260601`), 170 张表 (vs source_restore 13 张)
- **新发现**: 3 张表 cron + 7 张表 progress + 79 张表 status — **调度/进度/状态机基础设施完整**
- **仍然没有**: `paused` / `priority` / `pause` / `resume` / `reset` 字段 (全库 0 命中)
- **结论修正**: D 完全没有 → **A + B + C 部分支持** (有基础设施, 但缺 paused 字段, 无应用代码 evidence)
- **Site Worker 角色升级**: simulator → **调度编排 + 审计监控**
- **5 dispatch 重映射候选** (Sprint 4.9+ 实施, 需领导确认):
  - inspect_start → `tbl_check_patrol_task` / `tbl_data_receive_list`
  - recovery_start → `tbl_hot_restore_record`
  - task_pause/resume/reset → 维持 audit (无 paused 字段)
- **前端按钮恢复** (Sprint 4.8.2-R 落地, 2026-06-09):
  - Tasks 表格 + 详情抽屉新增 **暂停 / 恢复 / 重置** 3 按钮
  - 走 `POST /api/control/commands` (audit/simulator, 不改 `unified_tasks`)
  - Toast 文案明确"已提交到控制队列, 等待站点拉取执行"
- 详见 `docs/database-analysis/sprint-4.8.2-site-control-reality-audit.md` (重写版)

**Overnight Verification (2026-06-09)**:
- **DB**: `star_storage_db` 170 张表确认, 全库扫描 0 paused/priority 命中
- **Site Worker DRY_RUN**: 5/5 命令 (task_pause/resume/reset/inspect_start/recovery_start) 拉取执行, audit_log 5 行 (1:1)
- **UI 按钮**: 暂停/恢复/重置 3 按钮接通 control_command POST (3/3 ok), toast 合规, API mode only
- **smoke + siteCode**: smoke:sync passed, Tasks/Racks/Volumes/Sync 4 端点 siteCode 过滤一致
- **统计**: control_command 37 total (29 success / 7 failed / 1 inflight), audit_log 35 total (11 in last hour)
- **报告**: `docs/audit/sprint-4.8.2-r/REPORT.md` (含 CSV/JSON/Markdown)

### 4.8.3 (下一步) 等待领导决策后再开

- A. 站点表加 control_command 镜像字段 → Site Worker 升级为真控制
- B. 提供站点 API 文档 → 直接走 API
- C. 维持 simulator (当前) → 仅总控侧审计 + 事后追溯

## 5.x (需上级解锁 CLAUDE.md)

5.1 ADFS 集成登录 (5d) → 5.2 JWT 令牌 (4d) → 5.3 账号生命周期 (3d) → 5.4 RBAC (5d) → 5.5 审计 (3d) → 5.6 登录审计 (4d) → 5.7 部门管理 (5d) → 5.8 SSO 跳转真接入 (3d)

**总计 32 人天**, 解锁 REQ-003/006/007/009/017/019/023/040 共 8 项需求。

Sprint 3.0 审计结论: **业务完成度 85%**, 13/146 源端理论表 = 8.9% 真实存在率, 不再大规模接表。

- 13/13 源端实际表全部接入 (11 A + 2 C, 0 D)
- 4/4 同步数据类型覆盖 (设备/文件/权限/任务)
- 11 类需求源端 schema 缺失或 CLAUDE.md 禁止项, **不可实现**
- 详情见 `docs/database-analysis/sprint-3.0-business-value-audit.md`

## 3.1 (下一步)

**目标**: Racks slot 真实明细 drawer (ROI 5)

396 行 unified_slots 真实数据已有, Racks 页面缺 slot 明细。改 1 个 drawer, 调 /api/racks/[id]/slots。

## 3.2

**目标**: Tasks 详情页 _aggregate 来源 badge (ROI 4)

33/44 任务 runtime 真实 + 27/44 user_task_count 真实, 加 badge 标"来自 lib_task 聚合"。

## 3.3

**目标**: Dashboard unified_volumes 总数 tile (ROI 4)

5 个真实 volume, 但 Dashboard 没显示。

## 3.4

**目标**: 同步日志页 dispatcher A/B/C/D 分类 (ROI 3)

sync_table_log 已有 status, 加分类徽章让用户知道哪些表真实可用。

## 3.5

**目标**: unified_tasks.user_task_count 透传 + UI (ROI 3)

TaskDTO.aggregate 字段, drawer 展示 user_task_count。

## 3.6

**目标**: 系统操作 / 运维文档 (ROI 3)

写 4 篇: 启动 / 接入新站点 / 接新表 / 故障排查。



## 已完成

- ✅ **2C.18A-2C.20**: file-index reader/mapper/upsert/importer
- ✅ **2C.18D**: file-index 端到端验证 (独立测试库)
- ✅ **2D.1**: 全表同步分类矩阵
- ✅ **2D.2**: `/api/sync/package` + dispatch registry (2 表: tbl_task + tbl_disc_lib)
- ✅ **2D.3**: 10 张小表 package 化 + Summary 收口
- ✅ **2D.4**: Sync Center + package log API
- ✅ **2E.1**: 任务域字段缺口审查
- ✅ **2E.2**: 用户/站点/平台域接入 (tbl_user + tbl_site + tbl_platform)
- ✅ **2E.3**: 站点域真实性审查 (tbl_site/tbl_platform 是监控域, 不继续)
- ✅ **2F.1**: 任务域 P0 字段补全 (8 字段: task_mode/error_message/runtime_seconds/package_count/success_count/error_count/progress/current_phase)
- ✅ **2F.2A**: tbl_task_items 接入策略审查 (结论: source_restore 中不存在, 不接入, 文档化待源表)
- ✅ **2F.3**: 任务详情页收口 (数据源徽章 / 字段空态 / runtime 格式化 / 计数 0 保留 / API vs mock 差异)
- ✅ **2F.4**: siteCode 全局筛选 (Header 站点选择器 + Tasks/Racks/Sync 联动 + localStorage + URL 同步 + file-index 防跨站)
- ✅ **2G.1**: `/api/sync/package` HMAC 鉴权 (rawBody 优先签名 + 5min 时间窗 + timingSafeEqual + strict/dev 双模式)
- ✅ **2G.2**: Dashboard 真实总览 (`/api/dashboard/summary` + `/api/dashboard/recent-syncs` + SummaryBar + RecentSyncs 组件, 7/7 SQL 对账匹配, 跟随全局 siteCode)
- ✅ **2G.3**: 任务域盘点 (13 张 tbl_* 中仅 3 张任务表, 7 张"假定存在"表全不存在, runtime 推算 P0 唯一可补)
- ✅ **2H.1**: 站点 Package Exporter 模拟器 (`export:package` + `push:package` + `export-and-push` 端到端, 7 张表 HMAC 签名推送)
- ✅ **2H.1R**: Dispatcher 覆盖率审计 (5 A / 5 C / 3 D, D 类为 sourceIdField 错配)
- ✅ **2H.2**: Dispatcher 真实落库修复 (3 D → 0 D, 8 A 类, 真实可用率 38.5% → 61.5%, inlineUpsert 统计口径修正)
- ✅ **2H.3**: 3 张占位表聚合器 (tbl_lib_task / tbl_volume_slot / tbl_user_task 从 C → A, 真实可用率 61.5% → 84.6%, runtime_seconds 真实数据从 0 → 33 个 task)
- ✅ **2H.4**: /volumes 页面 + VolumeDTO.aggregate 透传 + 侧边栏入口 (2H.3 数据落地最后一公里, 5 个真实 volume / 3 个含 _aggregate, API 透传, 页面展示)
- ✅ **2H.5**: Tasks 列表 runtime 列 (来自 2H.3 真实数据, 33/44 任务有真实 runtime 75% 覆盖, formatRuntime 展示)
- ✅ **2H.6**: inlineUpsert inserted/updated 区分 (RETURNING xmax = 0 技巧, 13 张表全部支持真实区分, 端到端 5+5 验证通过)

## 2H.7 (下一步)

**目标**: Racks 页面 slot 真实明细 + 任务详情页 runtime 展示

| 任务 | 说明 |
|---|---|
| Racks 页面 slot 真实明细 (来自 unified_slots) | 396 行真实数据, 缺一个 slot 列表 drawer |
| 任务详情页接 runtime 真实数据 | Tasks 列表 33/44 任务有真实 runtime, 需要 UI 展示 |
| `tbl_hd_info` 5 个缺失列 (disk_id/capacity/used_capacity/total_capacity/slot_index) | 需要从其它表 join 或扩展 source schema |
| inlineUpsert inserted/updated 区分 | 加 `RETURNING (xmax = 0)` 让 PG 返回 inserted/updated 区分 |

## 2D.4 (下一步)

**目标**: 站点同步调度 + 同步日志 UI

| 任务 | 说明 |
|---|---|
| 站点侧推送脚本示例 | bash 包装站点导入 → 推 /api/sync/package |
| 同步日志页面增强 | 在 /logs 页面集成 sync_package_log 列表 |
| package 鉴权骨架 | API key 中间件 (HMAC) |
| package 严格 checksum | SHA-256 |

## 2D.5

**目标**: 用户/站点/平台 P0 小表接入

| 任务 | 说明 |
|---|---|
| tbl_user → unified_users | 用户主表 |
| tbl_site → unified_sites | 站点主表 |
| tbl_platform → unified_platforms | 平台主表 |
| 角色/部门/权限三件套 | P1 权限系统基础 |
| 全部 5 张走 package 化 | dispatch registry 扩展 |

## 2D.6

**目标**: ES 接入 + ClickHouse 日志骨架

| 任务 | 说明 |
|---|---|
| ES 客户端骨架 | lib/elasticsearch/* |
| tbl_file → ES (保持 file-index 作为 PG17 索引) | ES 仅用于全文检索 |
| tbl_sys_log → ClickHouse | 日志分析 |
| tbl_api_log → ClickHouse | API 日志分析 |
| ES 检索 API | /api/search/files?keyword= |

## P2: 大表索引/分析

- dynamic 7 模板表 → ES
- tbl_data_receive_* / tbl_evidence_* / tbl_receipt_* 索引化
- tbl_check_* / tbl_patrol_* 全文检索

## P3: 增强功能

- 审计 (谁/什么时候/改了什么)
- 报表 (周报/月报/年度)
- 运维告警 (容量/温度/失败)
- 多站点策略 (隔离/聚合/对比)
- SSO

## R.83 中心库治理

### R.83.1 center-db-governance (2026-06-23 完成)

- [x] 中心库 `unified_*` 13 → 28 张(15 张新业务表:部门/工作区/项目/接收单/任务文件级/任务校验/任务-项目关系)
- [x] `ALLOWED_PACKAGE_TABLES` 13 → 28
- [x] 170 张 `tbl_*` 治理矩阵(15 R.83.1 + 13 already + 113 R.83.2+ + 29 never)
- [x] audit matrix `--matrix` flag 产出 `audit/center-db-matrix.json`
- [x] 测试污染清理(`pnpm cleanup:test-pollution` 幂等)
- [x] orphan 站点 UI(Dialog 复用)
- [x] README §5.3.1 - §5.3.5

### R.83.2 RBAC + 字典 + 日志 15 张业务表接入 (2026-06-24 完成)

- [x] 中心库 `unified_*` 28 → 43 张(15 张 RBAC/字典/日志/凭据族)
- [x] `ALLOWED_PACKAGE_TABLES` 28 → 43
- [x] 15 个新 dispatcher handler
- [x] 5 个 CRUD API:`/api/rbac/{roles,dicts,logs,credentials,users-mfa}`(`logs` 仅 GET)
- [x] 3 个 UI Tabs 在 `/users`(角色权限 / 字典 / 日志与凭据)
- [x] audit matrix `round` 字段升级为实时查 `ALLOWED_PACKAGE_TABLES`
- [x] README §5.3.6
- [ ] 剩余 98 张 `R.83.3+` 业务表待推

### R.83.3 检查巡检族 15 张业务表接入 (2026-06-26 完成)

- [x] 中心库 `unified_*` 43 → 58 张(15 张检查巡检族:check_category/sub/item/sector/template/task/task_item/file/files/files_2/files_pl/log/patrol/strategy/policy)
- [x] `ALLOWED_PACKAGE_TABLES` 43 → 58
- [x] 15 个新 dispatcher handler(composite PK 支持)
- [x] 2 个 CRUD API:`/api/check/{inspections,patrols}`
- [x] `/check` 新页 5 Tabs(概览 / 检查分类 / 检查任务 / 巡检策略 / 日志)+ sidebar 入口
- [x] audit matrix `round` R.83.3 范围(positions 43-57)+ 桶分布 98 → 83
- [x] README §5.3.7
- [x] **Task 11 真实端到端同步验证**:点击"立即同步"按钮 → dump-now 链路 → 中心库 rowCount > 0(下一任务)
- [ ] 剩余 83 张 `R.83.4+` 业务表待推

### R.83.4 存储卷 + 调度/接口 + 设备业务族 15 张业务表接入 + 多站点真同步验证 (2026-06-26 完成)

- [x] 中心库 `unified_*` 58 → 75 张(15 张业务族:volume/schedule/register/interface_task/hot_backup/hot_restore/device/driver/raid/hd_manager 等)
- [x] `ALLOWED_PACKAGE_TABLES` 58 → 73 + `DUMP_ALLOWED_TABLES` 58 → 73
- [x] 15 个新 dispatcher handler
- [x] 2 个 CRUD API:`/api/volume/storage` + `/api/schedule/ops`
- [x] `/check` 加 2 Tabs(存储卷 / 调度运维)共 7 Tabs(复用现有布局)
- [x] audit matrix `round` R.83.4 范围(positions 58-72)+ 桶分布 83 → 68
- [x] legacy `unified_drivers` 命名冲突透明披露 → rename 为 `_legacy` 后重建
- [x] **多站点真同步验证**(SH01 + BJ02 + UNIQUE(source_site_id, source_record_id) 隔离)— SH01 803 rows / BJ02 47 rows
- [x] README §5.3.8
- [x] 剩余 68 张 `R.83.5+` 业务表 → R.83.5 完成 15 张,剩 53 张 → R.83.6 完成 15 张 → R.83.7 完成 15 张,剩 23 张待 R.83.8+

### R.83.5 数据接收 + 告警 + 媒体族 15 张业务表接入 (2026-06-27 完成)

- [x] 15 张 DDL(`databases/sprint-r83.5/01-data-warning-media-tables.sql`)
- [x] `ALLOWED_PACKAGE_TABLES` 73 → 88 + `DUMP_ALLOWED_TABLES` 73 → 88
- [x] 15 个新 dispatcher handler
- [x] 6 个 CRUD API:`/api/data/receive` + `/api/data/classification` + `/api/early-warning` + `/api/media/disc` + `/api/evidence-verify` + `/api/transfer`
- [x] `/check` 加 2 Tabs(数据接收 / 告警媒体)共 9 Tabs(复用现有布局)
- [x] audit matrix `round` R.83.5 范围(positions 73-87)+ 13 irregular plural overrides
- [x] 桶分布 68 → 53
- [x] 命名一致性:R.83.5 spec 与矩阵文档均用 clean plural
- [x] README §5.3.9

### R.83.6 ISO + 元数据 + 系统族 15 张业务表接入 (2026-06-27 完成)

- [x] 15 张 DDL(`databases/sprint-r83.6/01-iso-meta-system-tables.sql`)
- [x] `ALLOWED_PACKAGE_TABLES` 88 → 103 + `DUMP_ALLOWED_TABLES` 88 → 103
- [x] 15 个新 dispatcher handler
- [x] 3 个 CRUD API:`/api/system-config` + `/api/iso` + `/api/file-ops`
- [x] `/check` 加 2 Tabs(系统配置 / ISO 与文件)共 11 Tabs(复用现有布局)
- [x] audit matrix `round` R.83.6 范围(positions 88-102)+ 14 irregular plural overrides
- [x] 桶分布 53 → 38
- [x] 命名一致性:R.83.6 spec 与矩阵文档均用 clean plural;`tbl_sys` 语义化重命名 `unified_sys_configs`
- [x] README §5.3.10

### R.83.7 导入导出 + 监控 + 系统辅助族 15 张业务表接入 (2026-06-27 完成)

- [x] 15 张 DDL(`databases/sprint-r83.7/01-csv-import-export-monitor-tables.sql`)
- [x] `ALLOWED_PACKAGE_TABLES` 103 → 118 + `DUMP_ALLOWED_TABLES` 103 → 118
- [x] 15 个新 dispatcher handler
- [x] 3 个 CRUD API:`/api/import-export` + `/api/monitor` + `/api/system-aux`
- [x] `/check` 加 2 Tabs(导入导出 / 监控运维)共 13 Tabs(复用现有布局)
- [x] audit matrix `round` R.83.7 范围(positions 103-117)+ 15 irregular plural overrides
- [x] 桶分布 38 → 23 + fallback `R.83.7+` → `R.83.8+`
- [x] 命名一致性:R.83.7 spec 与矩阵文档均用 clean plural(单数 details/files 保留);`tbl_import_folder_data` → `unified_import_folder_datas`,`tbl_export_info` → `unified_export_infos`,`tbl_task_folder` → `unified_task_folders` 等
- [x] README §5.3.11

### R.83.8 任务详情 + 槽位管理族 15 张业务表接入 (2026-06-28 完成)

- [x] 15 张 DDL(`databases/sprint-r83.8/01-task-slot-tables.sql`)
- [x] `ALLOWED_PACKAGE_TABLES` 118 → 133 + `DUMP_ALLOWED_TABLES` 118 → 133
- [x] 15 个新 dispatcher handler
- [x] 3 个 CRUD API:`/api/task-detail` + `/api/slot-files` + `/api/slot-folders`
- [x] `/check` 加 2 Tabs(任务详情 / 槽位管理)共 15 Tabs(复用现有布局)
- [x] audit matrix `round` R.83.8 范围(positions 118-132)+ 15 irregular plural overrides
- [x] 桶分布 23 → 8 + fallback `R.83.8+` → `R.83.9+`
- [x] 命名一致性:`tbl_task_items` → `unified_task_items`,`tbl_task_print` → `unified_task_prints`,`tbl_task_certif_status` → `unified_task_certif_statuses`;slot 表保持单数(`unified_slot_file_15` 等)
- [x] README §5.3.12

### R.83.9 收尾 — 备份/磁盘/下载辅助族 8 张业务表接入 (2026-06-28 完成) — **128 张业务表全部接入**

- [x] 8 张 DDL(`databases/sprint-r83.9/01-final-8-tables.sql`)
- [x] `ALLOWED_PACKAGE_TABLES` 133 → 141 + `DUMP_ALLOWED_TABLES` 133 → 141
- [x] 8 个新 dispatcher handler
- [x] 2 个 CRUD API:`/api/final-batch-a` + `/api/final-batch-b`
- [x] `/check` 加 2 Tabs(备份辅助 / 下载等待)共 17 Tabs(复用现有布局)
- [x] audit matrix `round` R.83.9 范围(positions 133-140)+ 8 irregular plural overrides
- [x] 桶分布 `R.83.9+ | 8` → `R.84+ | 0`(业务表全部接入完成)
- [x] 命名一致性:所有 R.83.9 表用复数 suffix(`unified_backup_dbs` / `unified_disk_checks` / `unified_diskfile_checks` / `unified_hd_powers` / `unified_receipt_file_details` / `unified_slots_parts` / `unified_wait_download_files` / `unified_wait_download_file_tasks`)
- [x] README §5.3.13

## 总结(R.83 中心库治理 9 轮总览)

- 业务表 128 张全部接入(R.83.1-R.83.9,9 轮每轮 15 张除 R.83.9 收尾 8 张)
- 中心库 `unified_*` 143 张(13 既有 + 128 R.83.x + 2 unified_alerts/file_index)
- 同步白名单 141 项,`DUMP_ALLOWED_TABLES` 141 项
- dispatch handlers 8 × 15 = 120 个 + 8 收尾 = 128 个(覆盖全部 141 项白名单中的 dispatcher 路由)
- 多站点真同步:`/sync` 页"立即同步"按钮 → dump-now 链路 → 中心库真实 upsert(SH01 + BJ02 UNIQUE 隔离)
- 治理矩阵文档 100% 覆盖 170 张源表(128 已接入 + 13 already + 29 大表 never)
- 远端推送成功,主分支未污染

## R.92 Closeout (2026-06-29 完成)

- [x] `pnpm env:init` / `pnpm env:check` / `pnpm env:check:production` (环境配置)
- [x] `lib/db/postgres.ts` fail-closed
- [x] /volumes → /racks?view=volumes (用户入口统一)
- [x] Agent → 站点代理 (用户文案)
- [x] 删除 components/check/__tests__/self-check.ts (旧 17-tab)
- [x] 重写 scripts/e2e/test-volumes.ts (merged view)
- [x] 删除 test-login.js
- [x] 归档 docs/summary/DEPLOYMENT_GUIDE.md
- [x] 中立化 7 个过期 r83 sprint scripts
- [x] docs/operations/deployment.md 新增 env init/check + Release Gate
- [x] README.md 快速启动 + 本地验证更新
- [x] 完整 audit: page-scope, product-copy, data-coverage, api-mode-no-fallback, page-no-todo
- [x] 完整 e2e: racks, users, volumes, route-page-integration, command-palette, security-boundaries
