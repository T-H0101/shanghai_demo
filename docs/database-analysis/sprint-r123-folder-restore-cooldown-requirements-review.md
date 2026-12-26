# Sprint R.123 — 已完成推送的文件夹 5 分钟内不可再次回迁

## 0. Sprint 元信息

| 字段 | 值 |
|---|---|
| Sprint ID | `Sprint R.123` |
| Sprint 标题 | 文件夹批次推送完成后 5 分钟内不可再次回迁 |
| 日期 | 2026-12-26 |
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
| REQ-4.1 | `app/(platform)/search/page.tsx` | 文件夹回迁前检查冷却并提示 | 未提交 |
| REQ-4.1 | `POST /api/search/folder-restore/cooldown` | 查询最近完成批次是否仍在 5 分钟内 | 未提交 |
| REQ-4.1 | `POST /api/search/folder-restore/prepare` | 冷却期内拒绝新建统计 | 未提交 |
| REQ-4.1 | `unified_restore_jobs` | 按 `status=success` 和 `updated_at` 判断 | 未改表 |

## 5. 后端真实能力 (Backend Reality)

| Req ID | 后端真实能力 | 证据 (SQL / API / 端到端测试) |
|---|---|---|
| REQ-4.1 | 查询同一文件夹最近一条 `status=success` 且 `updated_at` 在 5 分钟内的批次 | `findRecentSuccessfulFolderJob` |
| REQ-4.1 | 有进行中的统计或推送时不按冷却拦截，继续复用原批次 | `findActiveFolderJob` |
| REQ-4.1 | 冷却期内 prepare 返回失败，不新建批次 | `prepareFolderRestoreJob` |

## 6. UI 真实能力 (UI Reality)

| Req ID | UI 元素 | 真实点击行为 | 是否误导用户? |
|---|---|---|---|
| REQ-4.1 | 文件夹「发起回迁」 | 冷却期内弹出「暂不可再次回迁」，不打开回迁弹框 | 否 |
| REQ-4.1 | 文件「发起回迁」 | 仍沿用原有 5 分钟内再次发起确认 | 否 |

## 7. Mock / Simulator 状态

| Req ID | Mock 模式 | Simulator | DRY_RUN | 真控制 |
|---|---|---|---|---|
| REQ-4.1 | 演示开关不查真实批次 | 无 | 无 | 否。只登记待回迁 |

## 8. 缺失件 (Missing Pieces)

| Req ID | 缺失件 | 原因 |
|---|---|---|
| REQ-4.1 | 52 弹框实测 | 新代码尚未部署 |
| REQ-4.1 | 物理回迁完成 | 总控只登记待回迁，不宣称回迁成功 |

## 9. Blocker 类型

| 缺失件 | Blocker Type | 解除条件 |
|---|---|---|
| 服务器实测 | `blocked_by_external_system` | 部署后对刚完成推送的文件夹再次点回迁，核对提示 |
| 物理回迁 | `blocked_by_site_change` | 站点回迁服务实际执行并回写结果 |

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

已完成推送的文件夹会在 5 分钟内被拦截。服务器页面尚未复核。

## R.5 前端事件审查

### B. 前端变更清单

- 新增页面/组件：无。新增冷却提示弹框
- 修改按钮/交互：文件夹发起回迁前检查是否刚完成批次推送
- 删除按钮/交互：无
- UI-only：无
- 真实后端：`POST /api/search/folder-restore/cooldown`、`POST /api/search/folder-restore/prepare`
- simulator / DRY_RUN：演示开关不走冷却检查
- 未要求内容：无
- 不属于需求主线：无

### E. 事件测试清单

脚本：`scripts/e2e/test-search.ts` 增加静态检查。本机不启动项目。

### I. 是否允许 commit

代码已改。服务器实测未做，verdict 为 `partial`。
