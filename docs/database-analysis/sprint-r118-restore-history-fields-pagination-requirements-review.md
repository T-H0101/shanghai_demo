# Sprint R.118 — 回迁记录分列展示并分页

## 0. Sprint 元信息

| 字段 | 值 |
|---|---|
| Sprint ID | `Sprint R.118` |
| Sprint 标题 | 回迁记录分列显示站点、设备、挂载盘、文件数量、任务号，并分页 |
| 日期 | 2026-12-25 |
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
| REQ-4.1 | `components/search/restore-history-dialog.tsx` | 分列展示并分页 | 未提交 |
| REQ-4.1 | `lib/control/dispatch-folder-restore.ts` | 回迁记录站点行增加区域名称 | 未提交 |
| REQ-4.1 | `GET /api/search/restore-folder/jobs` | 沿用已有 `page` / `pageSize` / `total` | 未提交 |

## 5. 后端真实能力 (Backend Reality)

| Req ID | 后端真实能力 | 证据 (SQL / API / 端到端测试) |
|---|---|---|
| REQ-4.1 | 历史回迁清单已按 `LIMIT/OFFSET` 分页并返回 `total` | `listRestoreJobs`。本机未启动项目 |
| REQ-4.1 | 站点行补充 `regionName`，设备名和挂载盘名沿用已有字段 | `serializeRestoreJob` |

## 6. UI 真实能力 (UI Reality)

| Req ID | UI 元素 | 真实点击行为 | 是否误导用户? |
|---|---|---|---|
| REQ-4.1 | 回迁记录字段 | 每条列出站点、设备、挂载盘、文件数量、任务号 | 否 |
| REQ-4.1 | 上一页 / 下一页 | 请求 `/api/search/restore-folder/jobs?page=&pageSize=10` | 否 |

## 7. Mock / Simulator 状态

| Req ID | Mock 模式 | Simulator | DRY_RUN | 真控制 |
|---|---|---|---|---|
| REQ-4.1 | 无 | 无 | 无 | 否。只读历史记录 |

## 8. 缺失件 (Missing Pieces)

| Req ID | 缺失件 | 原因 |
|---|---|---|
| REQ-4.1 | 52 弹框实测 | 新代码尚未部署 |

## 9. Blocker 类型

| 缺失件 | Blocker Type | 解除条件 |
|---|---|---|
| 服务器实测 | `blocked_by_external_system` | 部署后打开回迁记录核对分列和分页 |

## 10. 需要的源端 / 站点 schema/API 变更清单

无。

## 11. 是否影响 requirements 完成率

| 维度 | 数值 |
|---|---|
| 本 Sprint 涉及 Req ID 数 | 1 |
| `complete` | 0 |
| `partial` | 1 |
| **本 Sprint 完成率** | 0 / 1 |

## 12. 最终判决 (Verdict)

### Verdict: `partial`

回迁记录已分列并分页，服务器页面尚未复核。

## R.5 前端事件审查

### B. 前端变更清单

- 新增页面/组件：无
- 修改按钮/交互：回迁记录改为分列展示，并增加上一页 / 下一页
- 删除按钮/交互：去掉点击展开后才看到目标信息
- UI-only：无。数据来自已有回迁记录接口
- 真实后端：`GET /api/search/restore-folder/jobs`
- simulator / DRY_RUN：无
- 未要求内容：无
- 不属于需求主线：无

### E. 事件测试清单

脚本：`scripts/e2e/test-search.ts` 增加静态检查。本机不启动项目。

### I. 是否允许 commit

代码已改。服务器实测未做，verdict 为 `partial`。
