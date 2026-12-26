# Sprint R.112 — 回迁批次文件明细表

## 0. Sprint 元信息

| 字段 | 值 |
|---|---|
| Sprint ID | `Sprint R.112` |
| Sprint 标题 | 按批次文件明细表标记推送状态，替代 ES 游标续传 |
| 日期 | 2026-12-24 |
| 对应 requirement 节 | `requirements.md §4.1` |
| 关联文档 | `docs/source/site-restore-files-api-v1.md` |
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
| REQ-4.1 | `databases/sprint-r111/02-restore-file-tables.sql` | `unified_restore_jobs` 增加明细表名和快照完成标记 | 未提交 |
| REQ-4.1 | 运行时表 `restore_file_<批次号>` | 确认发起后创建，终态删除 | 未提交 |
| REQ-4.1 | `lib/control/restore-file-table.ts` | 新增：建表、快照、按文件标记、目录分页、删表 | 未提交 |
| REQ-4.1 | `lib/control/dispatch-folder-restore.ts` | 推送和续传改读明细表；站点拒绝文件后立即停止并展示站点原因 | 未提交 |
| REQ-4.1 | 站点 `createRestoreFiles` / `createRestoreFile` | 只校验任务接收状态，不按文件拦截其他回迁任务；空清单 `last=true` 改为 `status=11` | 未提交 |
| REQ-4.1 | `GET /api/search/folder-files` | 推送中且快照完成后改查明细表 | 未提交 |

## 5. 后端真实能力 (Backend Reality)

| Req ID | 后端真实能力 | 证据 |
|---|---|---|
| REQ-4.1 | 确认发起后从 ES 分页写入批次明细表，再按 `push_status=pending` 推送 | `snapshotRestoreFiles`、`listPendingRestoreFiles` |
| REQ-4.1 | 站点返回已接收或同任务已存在时，将该文件标为 `pushed`；进度按已推送行数统计 | `markRestoreFiles`、`countRestorePushProgress` |
| REQ-4.1 | 重启后续传只发送未推送文件 | `resumePushingRestoreJobs` → `runPush` |
| REQ-4.1 | 站点收到 `last=true` 只表示清单收齐，不是物理回迁完成 | 既有站点契约 |

## 6. UI 真实表现 (UI Reality)

弹框进度读取任务接口返回的已推送数和计划数，并限制不超过计划数。推送中打开文件列表时，若批次明细表已写完，列表来自该表。推送失败时展示站点返回的拒绝原因。已确认发起后的失败记录点关闭只关弹框，不再删除回迁记录。文案仍是「回迁记录已提交 / 推送中 / 清单已发送」，不宣称回迁成功。

## 7. Mock / Simulator / DRY_RUN / 真控制

- Mock：无
- Simulator：检索页模拟回迁仍只做界面演示，不建明细表、不推送
- DRY_RUN：无
- 真控制：向站点登记待回迁文件。物理取盘仍由站点执行，本轮不做

## 8. Missing pieces

- 站点真实取盘
- 服务器联调：中断续传、重复推送、进度是否停在计划数
- 本机中心库未作为运行验证环境
- 本次修复需同时重新部署总控和站点 Nw 后，才能在服务器复测

## 9. Blocker type

`partial`。物理回迁执行仍 `blocked_by_site_change`。

## 10. 需要的源端 schema / 站点 API 变更清单

无新增站点字段。站点需同步部署：`/unified-restore-files` 只判断 `task_id` 是否为 `status=20`，不再因其他任务已登记同一文件而拒绝；`/unified-restore-file` 同样不再按文件拦截。空清单 `last=true` 将任务改为 `status=11`，不改成 `status=1`。

## A. Requirement 对照

REQ-4.1 仍为 `partial`。本轮只修正清单推送进度和续传依据。

## B. 前端变更清单

- 新增页面/组件：无
- 修改交互：发送进度不超过计划数；推送失败后关闭弹框不再删除已确认记录；清单发送完成后显示对号和「清单发送完成」
- 删除按钮：无
- UI-only：完成标记只表示清单已发送，不表示物理回迁完成
- 真实后端：任务进度和推送中文件列表
- simulator：演示模式不变
- 新增 requirements 未单列内容：无新页面。批次明细表用于推送标记和续传

## C. API 变更清单

- `GET /api/search/folder-files`：批次快照完成后改查明细表
- `GET /api/search/folder-restore/jobs/:id`：推送中进度改按明细表统计

## D. 数据库变更清单

- `unified_restore_jobs` 新增 `file_table_name`、`file_snapshot_done`
- 运行时按批次创建并删除 `restore_file_<批次号>`
- 已登记 `databases/sprint-2b0/init-docker.sh`

## E. 事件测试清单

静态检查写入 `scripts/e2e/test-search.ts`。

| 交互 | 用户点击 | 请求 API | 期望口径 |
|---|---|---|---|
| 确认发起 | 确认按钮 | POST restore-folder | 后台建明细表并推送未推送文件 |
| 推送进度 | 弹框轮询 | GET folder-restore/jobs/:id | 已推送数不超过计划数 |
| 文件列表 | 文件列表 | GET folder-files | 快照完成后读批次明细表 |
| 关闭弹框 | 关闭 | 无取消接口 | 后台推送继续 |

## F. 浏览器验证结果

`pnpm exec tsc --noEmit` 通过。`pnpm exec next build --webpack` 通过。`pnpm build` 在本机因 `spawnSync pnpm.cmd` 返回 EINVAL 失败，与本次回迁改动无关。`pnpm e2e:search` 中文件夹回迁静态检查通过；未登录接口返回 HTTP 401。本机中心库 `localhost:5432` 未启动，未做确认发起后的真实推送。服务器联调前不宣称运行验证通过。

## G. mock/simulator/DRY_RUN 标记

无 mock。演示模式仍不写明细表。

## H. 未完成项

- 站点真实取盘
- 服务器联调

## I. 是否允许 commit

本轮用户未要求 commit。提交前仍须 `tsc`、`build`，并完成可执行的业务检查。

## Verdict

`partial`
