# Sprint R.113 — 任务详情关联总控回迁记录

## 0. Sprint 元信息

| 字段 | 值 |
|---|---|
| Sprint ID | `Sprint R.113` |
| Sprint 标题 | 任务同步后按总控回迁记录展示文件夹或文件及目标位置 |
| 日期 | 2026-12-25 |
| 对应 requirement 节 | `requirements.md §4.1`、`§4.2` |
| 关联文档 | `docs/source/site-restore-file-api-v1.md`、`docs/source/site-restore-files-api-v1.md` |
| 总控负责人 | 总控 |
| 验证人 | 待服务器验证 |

## 1. Requirement IDs 列表

| Req ID | 需求原文 (≤30 字) | 状态枚举 |
|---|---|---|
| REQ-4.1 | 支持从检索结果直接发起回迁任务 | `partial` |
| REQ-4.2.4 | 查看与监控刻录、回迁任务进度状态 | `partial` |

## 2. Requirement 原始文本 (逐字摘录)

```
核心：实现跨存储卷、跨光盘库节点、跨数据中心的统一检索，解决数据割裂问题，支持从检索结果直接发起回迁任务。
```

```
1\. 查看与监控所有刻录、回迁任务的执行进度、状态；2. 任务完成/失败/超时自动推送提醒至责任人（AD账号绑定的邮箱）；3. 任务异常（失败/超时）自动触发告警。4.支持刻录成功或失败的详细日志导。
```

## 3. 需求状态枚举

| Req ID | 状态 |
|---|---|
| REQ-4.1 | `partial` |
| REQ-4.2.4 | `partial` |

## 4. 实现明细 (Implementation)

| Req ID | 文件 / API / 表 | 改动类型 | commit hash |
|---|---|---|---|
| REQ-4.1 | `databases/sprint-r113/01-restore-file-records.sql` | 新增单文件回迁记录表 | 未提交 |
| REQ-4.1 | `lib/control/dispatch-site-restore-file.ts` | 站点登记成功后写入总控记录 | 未提交 |
| REQ-4.2.4 | `lib/tasks/task-path-aggregate.ts` | 物理回迁改关联总控记录 | 未提交 |
| REQ-4.2.4 | `app/(platform)/tasks/page.tsx` | 详情展示文件夹或文件及目标位置 | 未提交 |
| REQ-4.2.4 | `GET /api/tasks`、`GET /api/tasks/[id]` | 返回记录级 pathPairs | 未提交 |

## 5. 后端真实能力 (Backend Reality)

| Req ID | 后端真实能力 | 证据 (SQL / API / 端到端测试) |
|---|---|---|
| REQ-4.1 | 单文件回迁成功后写入 `unified_restore_file_records`。文件夹回迁继续写 `unified_restore_jobs` / `unified_restore_job_sites`。批次文件表仍终态删除。 | 中心库已建 `unified_restore_file_records`。当前表内 0 行，因为改后尚未再发起单文件回迁。 |
| REQ-4.2.4 | 任务列表和详情按 `source_site_id + source_id` 关联总控记录，不再查询 `unified_restore_files`。 | 站点 `52` 任务 `122` 关联到 `folder_path=/馆藏/碎文件2`、`restore_root_path=/data`。 |

## 6. UI 真实能力 (UI Reality)

| Req ID | UI 元素 | 真实点击行为 | 是否误导用户? |
|---|---|---|---|
| REQ-4.2.4 | 任务详情「路径信息」 | 打开详情后展示总控记录的文件夹或文件，以及一个或多个目标位置 | 不宣称回迁成功 |
| REQ-4.2.4 | 无记录时 | 显示「总控无此回迁记录」 | 不把空路径说成站点已回传明细 |

## 7. Mock / Simulator / DRY_RUN / 真控制

| 项 | 标记 |
|---|---|
| Mock | 否。任务路径来自中心库总控记录 |
| Simulator | 否 |
| DRY_RUN | 否 |
| 真控制 | 本 Sprint 不做物理取盘，只做登记后的展示关联 |

## 8. 缺失件 (Missing Pieces)

| Req ID | 缺失件 | 原因 |
|---|---|---|
| REQ-4.1 | 真实取盘执行 | 站点后续消费 `tbl_restore_file`，本阶段只登记 |
| REQ-4.2.4 | 逐文件失败原因 | 业务系统不再推送 `tbl_restore_file`，总控只保留记录级路径 |
| REQ-4.2.4 | 历史单文件回迁路径 | 改前只写审计日志，未保存站点任务号，无法回补 |
| REQ-4.2.4 | 站点本地发起的回迁 | 总控没有对应记录 |

## 9. Blocker 类型

| 缺失件 | Blocker Type | 解除条件 |
|---|---|---|
| 真实取盘执行 | `blocked_by_site_change` | 站点按 `tbl_restore_file` 执行并回写任务状态 |
| 逐文件失败原因 | `out_of_scope` | 本轮明确不回推文件明细；若以后要看逐文件原因，需另定回传方案 |
| 历史单文件回迁路径 | `partial` | 只能展示改后新发起的记录 |
| 站点本地回迁路径 | `blocked_by_site_change` | 若要展示，需站点另行回传或总控另建同步 |

## 10. 需要的源端 / 站点 schema/API 变更清单

| 变更项 | 涉及表 / API | 具体 DDL / 文档点 | 决策人 |
|---|---|---|---|
| 业务系统停止推送 `tbl_restore_file` | 站点同步清单 | 已按用户说明停止；总控展示不再依赖该表 | 站点运维 |
| 站点任务继续同步 `tbl_task` | `tbl_task` | 总控用同步后的任务号关联自己的回迁记录 | 站点运维 |
| 真实取盘与任务状态回写 | 站点应用 | 本 Sprint 不改 | 领导 + 站点 |

## 11. 是否影响 requirements 完成率

| 维度 | 数值 |
|---|---|
| 本 Sprint 涉及 Req ID 数 | 2 |
| `complete` | 0 |
| `partial` | 2 |
| `not_started` | 0 |
| `blocked_*` | 0 |
| `out_of_scope` | 0 |
| **本 Sprint 完成率** | 0 / 2 |
| **全局完成率 (累计)** | 不因本 Sprint 把 REQ-4.1 或 REQ-4.2.4 计为 complete |

## 12. 最终判决 (Verdict)

### Verdict: `partial`

**理由**:
- 任务详情展示改为总控记录级路径，不再依赖 `tbl_restore_file` 回推
- 文件夹回迁不长期保存全部文件
- 真实取盘仍未完成
- 历史单文件回迁和站点本地回迁可能没有总控记录

## R.5 前端事件审查

### A. Requirement 对照

见上文 §1–§3。

### B. 前端变更清单

- 新增页面/组件：无
- 修改按钮/交互：任务详情路径信息。文件夹回迁显示「回迁文件夹」，单文件回迁显示「回迁文件路径」，并显示目标位置
- 删除按钮/交互：去掉逐文件「回迁状态」「回迁说明」
- UI-only：无
- 真实后端：路径来自总控表关联
- simulator / DRY_RUN：无
- 未要求内容：无记录时显示「总控无此回迁记录」，用于避免空白路径被理解成站点已回传

### C. API 变更清单

- `GET /api/tasks`、`GET /api/tasks/[id]`：物理回迁 pathPairs 改为总控记录，并增加 `restoreKind`

### D. 数据库变更清单

- 新增 `unified_restore_file_records`
- 已登记 `databases/sprint-2b0/init-docker.sh`

### E. 事件测试清单

| 项 | 内容 |
|---|---|
| 点击位置 | 任务管理列表行，打开详情抽屉 |
| 点击前 | 任务已从站点同步；总控已有对应回迁记录 |
| 请求 API | `GET /api/tasks`，详情使用列表返回的 pathPairs |
| API 返回 | 文件夹任务 `restoreKind=folder`；单文件任务 `restoreKind=file` |
| 数据库 | `unified_restore_job_sites.site_task_id` 或 `unified_restore_file_records.site_task_id` |
| 页面刷新 | 详情显示记录级路径，不展开全部文件 |
| toast | 本改动无新 toast |
| mock/fallback | 无 |
| 是否误导 | 不出现「回迁成功」 |
| requirements | 对应 §4.1 / §4.2 查看任务 |

脚本：`scripts/e2e/test-tasks.ts` 增加静态检查。

### F. 浏览器验证结果

本地 `http://localhost:3000/tasks?siteCode=52`：
- 打开任务 `52-122` 详情，路径信息显示「回迁文件夹 `/馆藏/碎文件2`」和「回迁目标路径 `/data`」，没有展开 3000 个文件。
- 打开历史单文件任务 `52-113`，显示「总控无此回迁记录」。
- 打开备份任务 `52-111`，仍显示源数据路径和备份路径。

### G. mock/simulator/DRY_RUN 标记

展示读取中心库真实表。没有用 mock 路径冒充。

### H. 未完成项

- 改后新发起一次单文件回迁，确认任务同步后能显示该文件记录
- 历史单文件回迁记录回补
- 真实取盘执行

### I. 是否允许 commit

代码与文档已按本轮范围修改。运行验证未在服务器完成，verdict 为 `partial`。是否提交由后续提交检查决定。

## 13. 提交前检查清单

- [x] §1 所有 Req ID 已列
- [x] §3 每个 Req ID 打了状态标签
- [x] §5 后端真实能力已说明
- [x] §7 已区分 mock / simulator / DRY_RUN / 真控制
- [x] §8 缺失件已列出
- [x] §9 blocker 类型已标注
- [x] §10 变更清单已列出
- [x] §11 requirements 完成率已计算
- [x] §12 verdict 已给出
- [x] PROJECT_STATUS.md / ROADMAP.md 已更新
