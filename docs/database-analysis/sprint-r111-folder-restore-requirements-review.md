# Sprint R.111 — 统一检索完整文件夹回迁（含子目录）

## 0. Sprint 元信息

| 字段 | 值 |
|---|---|
| Sprint ID | `Sprint R.111` |
| Sprint 标题 | 完整文件夹回迁：统计、盘笼预检、清单推送与历史记录 |
| 日期 | 2026-12-24 |
| 对应 requirement 节 | `requirements.md §4.1` |
| 关联文档 | `docs/source/site-restore-files-api-v1.md`、`docs/source/site-restore-file-api-v1.md` |
| 总控负责人 | 总控 |
| 验证人 | 待服务器验证 |

## 1. Requirement IDs 列表

| Req ID | 需求原文 (≤30 字) | 状态枚举 |
|---|---|---|
| REQ-4.1 | 支持从检索结果直接发起回迁任务 | `partial` |

## 2. Requirement 原始文本 (逐字摘录)

```
核心：实现跨存储卷、跨光盘库节点、跨数据中心的统一检索，解决数据割裂问题，支持从检索结果直接发起回迁任务。
```

## 3. 需求状态枚举

| Req ID | 状态 |
|---|---|
| REQ-4.1 | `partial` |

## 4. 实现明细 (Implementation)

| Req ID | 文件 / API / 表 | 改动类型 | commit hash |
|---|---|---|---|
| REQ-4.1 | `lib/search/es-client.ts`、`lib/search/folder-files.ts` | 修改：完整目录树路径查询 + count/聚合 | 未提交 |
| REQ-4.1 | `databases/sprint-r111/01-restore-jobs.sql` | 新增 `unified_restore_jobs` / `unified_restore_job_sites` | 未提交 |
| REQ-4.1 | `POST /api/search/folder-restore/prepare`、`GET /api/search/folder-restore/jobs/:id`、`GET /api/search/restore-folder/jobs`、`POST /api/search/restore-folder` | 新增/修改 | 未提交 |
| REQ-4.1 | `lib/control/restore-precheck.ts`、`lib/control/dispatch-folder-restore.ts` | 新增/修改：只读预检、后台推送、重启续传 | 未提交 |
| REQ-4.1 | `components/search/restore-folder-dialog.tsx`、`restore-history-dialog.tsx`、`app/(platform)/search/page.tsx` | 修改/新增 | 未提交 |
| REQ-4.1 | 站点 Nw `/unified-restore-magazine-check`、`/unified-restore-task`、`/unified-restore-files` | 新增/修改（站点仓） | 未提交 |

## 5. 后端真实能力 (Backend Reality)

| Req ID | 后端真实能力 | 证据 (SQL / API / 端到端测试) |
|---|---|---|
| REQ-4.1 文件夹回迁 | 总控按完整目录树统计并做盘笼只读预检；全部通过后写回迁清单，各站创建 `tbl_task(status=20)`，再按 `task_id` 分批写 `tbl_restore_file`；`last=true` 后任务改为 `status=1`。**不执行物理取盘** | 代码路径：prepare → precheck → confirm → `callSiteRestoreTask` / `callSiteRestoreFiles`。本机未启动项目、未连本地库，无 SQL 运行证据 |

## 6. UI 真实能力 (UI Reality)

| Req ID | UI 元素 | 真实点击行为 | 是否误导用户? |
|---|---|---|---|
| REQ-4.1 | 文件夹行「发起回迁」 | 打开弹框，POST prepare，轮询统计/预检 | 否：确认前不可提交 |
| REQ-4.1 | 确认发起回迁 | POST `/api/search/restore-folder`，切到推送进度 | 否：toast 为「回迁记录已提交」 |
| REQ-4.1 | 检索页「回迁记录」 | GET `/api/search/restore-folder/jobs` | 否：检查未通过的批次不记入 |
| REQ-4.1 | 硬盘卷按钮 | 仍禁用 | 否 |

**禁止措辞**：页面/弹框/接口文案使用「回迁记录已提交 / 推送中 / 推送失败」，不使用「回迁成功」「已回迁」。

## 7. Mock / Simulator 状态

| Req ID | Mock 模式 | Simulator | DRY_RUN | 真控制 |
|---|---|---|---|---|
| REQ-4.1 文件夹回迁 | 否 | 否 | 否 | 仅登记待回迁，非物理执行 |

## 8. 缺失件 (Missing Pieces)

| Req ID | 缺失件 | 原因 |
|---|---|---|
| REQ-4.1 | 站点真实取盘执行 | 本阶段只落库，站点后续消费 `tbl_restore_file` |
| REQ-4.1 | `tbl_restore_file` 明细回推总控 | 本轮明确不做 |
| REQ-4.1 | 服务器端到端实测 | 约定部署后在服务器测完整目录、多盘笼、移位定位、预检失败、中断续传、硬盘卷 |

## 9. Blocker 类型

| 缺失件 | Blocker Type | 解除条件 |
|---|---|---|
| 真实取盘执行 | `blocked_by_site_change` | 站点按 `tbl_restore_file` 执行回迁并回写状态 |
| 回迁明细回推总控 | `blocked_by_site_change` | 站点把 `tbl_restore_file` 同步到总控展示链路 |
| 服务器联调 | `blocked_by_external_system` | 部署后在服务器验证站点 Nw/Central 与 ES |

## 10. 需要的源端 / 站点 schema/API 变更清单

| 变更项 | 涉及表 / API | 具体 DDL / 文档点 | 决策人 |
|---|---|---|---|
| 站点提供只读预检 | Nw `/unified-restore-magazine-check` | 按 RFID 查 `tbl_magzines` + `tbl_disc_lib`，不写库 | 站点运维 |
| 站点拆分建任务 | Nw `/unified-restore-task` | 只建 `tbl_task`，`status=20`，`task_name=回迁:{批次号}` | 站点运维 |
| 站点按 task_id 收文件 | Nw `/unified-restore-files` | 必须带 `task_id`；`last=true` 将任务改为 `status=1` | 站点运维 |
| 中心库回迁清单 | `unified_restore_jobs` / `unified_restore_job_sites` | `databases/sprint-r111/01-restore-jobs.sql` | 总控 |

本轮不改站点表结构。

## 11. 是否影响 requirements 完成率

| 维度 | 数值 |
|---|---|
| 本 Sprint 涉及 Req ID 数 | 1 |
| `complete` | 0 |
| `partial` | 1 |
| `not_started` | 0 |
| `blocked_*` | 0 |
| `out_of_scope` | 0 |
| **本 Sprint 完成率** | 0 / 1 |
| **全局完成率 (累计)** | 不因本 Sprint 把 REQ-4.1 计为 complete |

## 12. 最终判决 (Verdict)

### Verdict: `partial`

**理由**:
- 完整文件夹统计、预检、清单、分站推送和历史记录已接到真实 API
- 站点侧只登记待回迁，不执行物理取盘
- 本机不作为运行验证环境，服务器联调未做
- 不能宣称 REQ-4.1 complete，也不能宣称回迁成功

## 13. 提交前检查清单 (强制)

- [x] §1 所有 Req ID 已列
- [x] §3 每个 Req ID 打了 1 个状态标签
- [x] §5 后端真实能力已说明；运行 SQL 证据待服务器
- [x] §7 明确 mock / simulator / DRY_RUN / 真控制
- [x] §8 缺失件不隐藏
- [x] §9 blocker 类型已标
- [x] §10 站点 API 变更清单已列
- [x] §11 requirements 完成率已计算
- [x] §12 verdict 给出
- [x] PROJECT_STATUS.md / ROADMAP.md 同步更新

## A. Requirement 对照

对应 `requirements.md §4.1`「支持从检索结果直接发起回迁任务」。本轮把文件夹回迁从本层扩大为完整目录树，状态仍为 `partial`。

## B. 前端变更清单

- 新增：回迁记录弹框 `components/search/restore-history-dialog.tsx`
- 修改：文件夹回迁弹框改为统计/预检/推送进度；文件列表默认收起，按当前目录展示子文件夹与文件并翻页
- 修改：检索页增加「回迁记录」按钮
- 删除：移位组「迁入站点扇出」路径提示
- UI-only：无
- 真实后端：prepare / jobs / restore-folder / folder-files
- simulator / DRY_RUN：无
- 新增 requirements 未单列的「回迁记录」按钮：用于查看总控回迁清单，属于 §4.1 回迁任务发起后的进度查看，不是新业务页

## C. API 变更清单

- 新增 `POST /api/search/folder-restore/prepare`
- 新增 `GET /api/search/folder-restore/jobs/:id`
- 新增 `GET /api/search/restore-folder/jobs`
- 修改 `POST /api/search/restore-folder`：确认后后台推送
- 修改 folder-files / summary：完整目录树统计 + 聚合；文件列表改为当前目录分页查询

## D. 数据库变更清单

- 新增 `unified_restore_jobs`
- 新增 `unified_restore_job_sites`
- 已登记 `databases/sprint-2b0/init-docker.sh`

## E. 事件测试清单

静态检查写入 `scripts/e2e/test-search.ts`。本机未启动项目，浏览器点击与站点联调留待服务器。

| 交互 | 用户点击 | 请求 API | 期望口径 |
|---|---|---|---|
| 文件夹发起回迁 | 结果行按钮 | prepare + 轮询 job | 统计中不可确认 |
| 预检失败 | 无确认 | job.precheckPassed=false | 确认按钮不可用 |
| 确认发起 | 确认按钮 | POST restore-folder | 「回迁记录已提交」 |
| 回迁记录 | 页头按钮 | GET restore-folder/jobs | 检查未通过的批次不展示 |
| 关闭弹框 | 关闭 | 无取消接口 | 后台推送继续 |

## F. 浏览器验证结果

本机按约定不启动项目。部署后在服务器验证。

## G. mock/simulator/DRY_RUN 标记

无 mock，无 simulator，无 DRY_RUN。站点写入待回迁表属于真实登记，不是物理回迁完成。

## H. 未完成项

- 站点真实取盘
- `tbl_restore_file` 回推总控
- 服务器联调

## I. 是否允许 commit

文档与代码口径按 `partial` 披露。本轮用户未要求 commit。若后续提交，仍须服务器验证或明确标注未做运行验证。
