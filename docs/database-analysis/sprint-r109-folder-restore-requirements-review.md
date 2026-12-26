# Sprint R.109 — 统一检索当前文件夹回迁（不含子目录）

## 0. Sprint 元信息

| 字段 | 值 |
|---|---|
| Sprint ID | `Sprint R.109` |
| Sprint 标题 | 统一检索支持当前文件夹本层回迁登记 |
| 日期 | 2026-12-21 |
| 对应 requirement 节 | `requirements.md §4.1` |
| 关联文档 | `docs/source/site-restore-file-api-v1.md`、`docs/source/site-restore-files-api-v1.md` |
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
| REQ-4.1 | `lib/search/es-client.ts` / `lib/ports/search-port.ts` / `lib/adapters/opensearch/file-search-adapter.ts` | 修改：folderId + 本层查询 | 未提交 |
| REQ-4.1 | `GET /api/search/folder-files`、`GET /api/search/folder-files/summary` | 新增 | 未提交 |
| REQ-4.1 | `POST /api/search/restore-folder`、`lib/control/dispatch-folder-restore.ts` | 新增 | 未提交 |
| REQ-4.1 | `app/(platform)/search/page.tsx`、`components/search/restore-folder-dialog.tsx` | 修改/新增 | 未提交 |
| REQ-4.1 | 站点 Nw `POST /unified-restore-files`；Central `createRestoreFiles` | 新增（站点仓） | 未提交 |
| REQ-4.1 | `tbl_task` + `tbl_restore_file` | 沿用，不新建表 | — |

## 5. 后端真实能力 (Backend Reality)

| Req ID | 后端真实能力 | 证据 (SQL / API / 端到端测试) |
|---|---|---|
| REQ-4.1 文件夹回迁 | 总控扫 ES 本层文件后，按站点分批调用 `/unified-restore-files`，站点写入 `tbl_task` + `tbl_restore_file`。**不执行物理取盘** | 代码路径：`dispatchFolderRestore` → `callSiteRestoreFiles` → Central `createRestoreFiles`。服务器联调尚未执行 |

本机未启动项目、未连本地库，无 SQL 运行证据。

## 6. UI 真实能力 (UI Reality)

| Req ID | UI 元素 | 真实点击行为 | 是否误导用户? |
|---|---|---|---|
| REQ-4.1 | 文件夹行「发起回迁」 | 打开文件夹回迁弹框，确认后 POST `/api/search/restore-folder` | 否：toast 为「回迁记录已提交」 |
| REQ-4.1 | 弹框分页 / 盘笼摘要 | GET summary + folder-files | 否：文案写明不含子文件夹 |
| REQ-4.1 | 硬盘卷按钮 | 仍禁用 | 否 |

**禁止措辞**：页面/弹框/接口文案使用「回迁记录已提交」，不使用「回迁成功」「已回迁」。

## 7. Mock / Simulator 状态

| Req ID | Mock 模式 | Simulator | DRY_RUN | 真控制 |
|---|---|---|---|---|
| REQ-4.1 文件夹回迁 | 否 | 否 | 否 | 仅登记待回迁，非物理执行 |

## 8. 缺失件 (Missing Pieces)

| Req ID | 缺失件 | 原因 |
|---|---|---|
| REQ-4.1 | 站点真实取盘执行 | 本阶段只落库，站点后续消费 `tbl_restore_file` |
| REQ-4.1 | 服务器端到端实测 | 约定部署后在服务器测 |
| REQ-4.1 | 子文件夹递归回迁 | 明确不做；需进入子文件夹后再发起 |

## 9. Blocker 类型

| 缺失件 | Blocker Type | 解除条件 |
|---|---|---|
| 真实取盘执行 | `blocked_by_site_change` | 站点按 `tbl_restore_file` 执行回迁并回写状态 |
| 服务器联调证据 | `blocked_by_external_system` | 部署后在服务器跑单站单笼 / 跨站移位等用例 |

## 10. 需要的源端 / 站点 schema/API 变更清单

| 变更项 | 涉及表 / API | 具体 DDL / 文档点 |
|---|---|---|
| 站点 Nw 增加批次接口 | `/unified-restore-files` | 已在站点仓实现；部署后生效 |
| Central 批次登记 | `center_restore_files_register` | 一站一任务，last 收齐 |
| 无需新表 | `tbl_task` / `tbl_restore_file` | 任务名写入 batch_id 做重试复用 |

## 11. 是否影响 requirements 完成率

| 维度 | 数值 |
|---|---|
| 本 Sprint 涉及 Req ID 数 | 1 |
| `complete` | 0 |
| `partial` | 1 |
| `not_started` | 0 |
| `blocked_*` | 0（Req 本身仍 partial） |
| `out_of_scope` | 0 |
| **本 Sprint 完成率** | 0 / 1 |
| **全局完成率 (累计)** | 不因本 Sprint 把 REQ-4.1 改为 complete |

## 12. 最终判决 (Verdict)

### Verdict: `partial`

**理由**:
- 文件夹可从检索发起本层回迁登记
- 单文件 `/unified-restore-file` 契约未改
- 真实取盘执行仍待站点
- 服务器实测未做，不能宣称 complete

## A. Requirement 对照

对应 `requirements.md` §4.1。状态 `partial`。

## B. 前端变更清单 (8 项强制披露)

1. 新增组件：`components/search/restore-folder-dialog.tsx`
2. 修改交互：文件夹「发起回迁」打开弹框，不再直接拒绝
3. 删除交互：无
4. UI-only：无
5. 真实后端能力：summary / folder-files / restore-folder
6. simulator / DRY_RUN：无
7. 是否新增 requirements 未要求内容：否；文件夹回迁属于 §4.1 从检索发起回迁
8. 无额外页面

## C. API 变更清单

- 新增 `GET /api/search/folder-files`
- 新增 `GET /api/search/folder-files/summary`
- 新增 `POST /api/search/restore-folder`
- 站点新增 `POST /unified-restore-files`
- 单文件 `POST /api/search/restore` 不变

## D. 数据库变更清单

总控中心库无新 DDL。站点沿用 `tbl_task`、`tbl_restore_file`。

## E. 事件测试清单 (10 项验证)

| # | 项 | 本轮 |
|---|---|---|
| 1 | 点击位置 | 检索结果文件夹行「发起回迁」；`data-testid="search-restore-folder-dialog"` |
| 2 | 点击前状态 | 真实 ES 检索结果 |
| 3 | 点击后 API | GET summary / folder-files；确认后 POST restore-folder |
| 4 | API 返回 | 成功 `code=0` 且 `execution=register_only` |
| 5 | 数据库变化 | 站点 `tbl_task` + `tbl_restore_file`；待服务器验证 |
| 6 | 页面刷新 | 弹框关闭 + toast |
| 7 | toast | 「回迁记录已提交」 |
| 8 | mock/fallback | 无 mock 结果 |
| 9 | 是否误导 | 不宣称回迁成功 |
| 10 | 是否符合 requirements | 从检索发起回迁，partial |

静态检查写入 `scripts/e2e/test-search.ts`。本机未跑依赖服务的 e2e。

## F. 浏览器验证结果

本机不作为运行验证环境。部署后在服务器验证：单站单笼、同站双笼、旧笼移位后跨站、本层 0 文件、缺物理位置、硬盘卷。

## G. mock/simulator/DRY_RUN 标记

无 mock、无 simulator、无 DRY_RUN。登记 ≠ 物理回迁。

## H. 未完成项

- 服务器联调
- 站点真实取盘执行

## I. 是否允许 commit

`partial`：实现与文档已齐，运行验证待服务器。用户未要求本轮 commit。
