# Sprint R.120 — 回迁记录分文件夹和文件，并列出盘笼

## 0. Sprint 元信息

| 字段 | 值 |
|---|---|
| Sprint ID | `Sprint R.120` |
| Sprint 标题 | 回迁记录弹框分文件夹和文件页签，列出盘笼，设备名称后显示 IP 端口 |
| 日期 | 2026-12-26 |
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
| REQ-4.1 | `components/search/restore-history-dialog.tsx` | 文件夹 / 文件页签；列出盘笼；设备显示 IP 端口 | 未提交 |
| REQ-4.1 | `GET /api/search/restore-file/records` | 单文件回迁记录分页 | 未提交 |
| REQ-4.1 | `unified_restore_file_records.magazine_rfid` | 单文件记录补记盘笼 | 未提交 |
| REQ-4.1 | `unified_restore_jobs` / `unified_restore_job_sites` | 保持原表结构 | 未提交 |

## 5. 后端真实能力 (Backend Reality)

| Req ID | 后端真实能力 | 证据 (SQL / API / 端到端测试) |
|---|---|---|
| REQ-4.1 | 文件夹记录继续读 `unified_restore_jobs` / `unified_restore_job_sites`，盘笼来自 `magazine_rfids` | `serializeRestoreJob` |
| REQ-4.1 | 单文件记录读 `unified_restore_file_records` 并分页 | `GET /api/search/restore-file/records` |
| REQ-4.1 | 设备 IP 端口来自 `sync_sites.db_host` / `db_port` | 序列化时按 `site_code` 查询 |

## 6. UI 真实能力 (UI Reality)

| Req ID | UI 元素 | 真实点击行为 | 是否误导用户? |
|---|---|---|---|
| REQ-4.1 | 文件夹 / 文件页签 | 分别请求文件夹批次和单文件记录 | 否 |
| REQ-4.1 | 设备 | 显示名称（IP:端口） | 否 |
| REQ-4.1 | 盘笼 | 多个 RFID 用逗号分隔 | 否 |

## 7. Mock / Simulator 状态

| Req ID | Mock 模式 | Simulator | DRY_RUN | 真控制 |
|---|---|---|---|---|
| REQ-4.1 | 无 | 无 | 无 | 否。只读历史记录 |

## 8. 缺失件 (Missing Pieces)

| Req ID | 缺失件 | 原因 |
|---|---|---|
| REQ-4.1 | 52 弹框实测 | 新代码尚未部署 |
| REQ-4.1 | 改前单文件记录的盘笼 | 当时没有写入 `magazine_rfid`；能从审计回填的才显示 |

## 9. Blocker 类型

| 缺失件 | Blocker Type | 解除条件 |
|---|---|---|
| 服务器实测 | `blocked_by_external_system` | 部署后打开回迁记录核对两个页签、盘笼和设备 IP 端口 |

## 10. 需要的源端 / 站点 schema/API 变更清单

无。中心库需执行 `databases/sprint-r120/01-restore-file-record-magazine.sql`。

## 11. 是否影响 requirements 完成率

| 维度 | 数值 |
|---|---|
| 本 Sprint 涉及 Req ID 数 | 1 |
| `complete` | 0 |
| `partial` | 1 |
| **本 Sprint 完成率** | 0 / 1 |

## 12. 最终判决 (Verdict)

### Verdict: `partial`

回迁记录已能分文件夹和文件查看，并列出盘笼。服务器页面尚未复核。

## R.5 前端事件审查

### B. 前端变更清单

- 新增页面/组件：无。沿用回迁记录弹框
- 修改按钮/交互：增加文件夹 / 文件页签；设备名称后显示 IP 端口；列出盘笼
- 删除按钮/交互：无
- UI-only：无
- 真实后端：`GET /api/search/restore-folder/jobs`、`GET /api/search/restore-file/records`
- simulator / DRY_RUN：无
- 未要求内容：无
- 不属于需求主线：无

### E. 事件测试清单

脚本：`scripts/e2e/test-search.ts` 增加静态检查。本机不启动项目。

### I. 是否允许 commit

代码已改。服务器实测未做，verdict 为 `partial`。
