# Sprint R.119 — 文件夹回迁弹框分开显示名称和路径

## 0. Sprint 元信息

| 字段 | 值 |
|---|---|
| Sprint ID | `Sprint R.119` |
| Sprint 标题 | 文件夹回迁弹框分行显示文件夹名称和路径，文件数量不再写可提交数 |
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
| REQ-4.1 | `components/search/restore-folder-dialog.tsx` | 名称和路径分行；去掉可提交数 | 未提交 |

## 5. 后端真实能力 (Backend Reality)

| Req ID | 后端真实能力 | 证据 (SQL / API / 端到端测试) |
|---|---|---|
| REQ-4.1 | 本次只改弹框展示。文件总数仍来自已有任务接口 `fileTotal` | 未新增接口。本机未启动项目 |

## 6. UI 真实能力 (UI Reality)

| Req ID | UI 元素 | 真实点击行为 | 是否误导用户? |
|---|---|---|---|
| REQ-4.1 | 文件夹 / 路径 | 打开弹框即显示名称和路径 | 否 |
| REQ-4.1 | 文件数量 | 显示「文件 N 个」和状态、批次 | 否。有不可提交文件时仍提示缺少物理位置将跳过 |

## 7. Mock / Simulator 状态

| Req ID | Mock 模式 | Simulator | DRY_RUN | 真控制 |
|---|---|---|---|---|
| REQ-4.1 | 无 | 无 | 无 | 否。只改展示文案 |

## 8. 缺失件 (Missing Pieces)

| Req ID | 缺失件 | 原因 |
|---|---|---|
| REQ-4.1 | 52 弹框实测 | 新代码尚未部署 |

## 9. Blocker 类型

| 缺失件 | Blocker Type | 解除条件 |
|---|---|---|
| 服务器实测 | `blocked_by_external_system` | 部署后打开文件夹回迁弹框核对名称、路径和文件数量文案 |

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

弹框文案已按要求改完，服务器页面尚未复核。

## R.5 前端事件审查

### B. 前端变更清单

- 新增页面/组件：无
- 修改按钮/交互：文件夹回迁弹框把名称和路径分行显示，文件数量行去掉可提交数
- 删除按钮/交互：无
- UI-only：文案展示
- 真实后端：仍读取已有任务接口
- simulator / DRY_RUN：无
- 未要求内容：无
- 不属于需求主线：无

### E. 事件测试清单

脚本：`scripts/e2e/test-search.ts` 增加静态检查。本机不启动项目。

### I. 是否允许 commit

代码已改。服务器实测未做，verdict 为 `partial`。
