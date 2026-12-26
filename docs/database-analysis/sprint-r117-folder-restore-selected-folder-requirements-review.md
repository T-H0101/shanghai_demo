# Sprint R.117 — 文件夹回迁弹框显示本次文件夹

## 0. Sprint 元信息

| 字段 | 值 |
|---|---|
| Sprint ID | `Sprint R.117` |
| Sprint 标题 | 文件夹回迁弹框显示本次选择的文件夹，并去掉约 5 分钟同步提示 |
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
| REQ-4.1 | `components/search/restore-folder-dialog.tsx` | 显示本次文件夹；去掉约 5 分钟提示 | 未提交 |

## 5. 后端真实能力 (Backend Reality)

| Req ID | 后端真实能力 | 证据 (SQL / API / 端到端测试) |
|---|---|---|
| REQ-4.1 | 回迁清单接口已返回 `folderPath`，本轮只补弹框展示 | `serializeRestoreJob` 含 `folderPath`。本机未启动项目 |

## 6. UI 真实能力 (UI Reality)

| Req ID | UI 元素 | 真实点击行为 | 是否误导用户? |
|---|---|---|---|
| REQ-4.1 | 本次文件夹 | 打开弹框即显示所选文件夹名称和路径 | 否 |
| REQ-4.1 | 清单发送完成提示 | 只保留到站点设备任务列表查看处理进度 | 否 |

## 7. Mock / Simulator 状态

| Req ID | Mock 模式 | Simulator | DRY_RUN | 真控制 |
|---|---|---|---|---|
| REQ-4.1 | 模拟模式显示 `/模拟目录` | 模拟发送不写库 | 无 | 否 |

## 8. 缺失件 (Missing Pieces)

| Req ID | 缺失件 | 原因 |
|---|---|---|
| REQ-4.1 | 52 弹框实测 | 新代码尚未部署 |

## 9. Blocker 类型

| 缺失件 | Blocker Type | 解除条件 |
|---|---|---|
| 服务器实测 | `blocked_by_external_system` | 部署后在 52 打开文件夹回迁弹框核对 |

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

弹框已显示本次文件夹，服务器页面尚未复核。

## R.5 前端事件审查

### B. 前端变更清单

- 新增页面/组件：无
- 修改按钮/交互：弹框增加本次文件夹展示；删除约 5 分钟提示
- 删除按钮/交互：无
- UI-only：本次文件夹展示
- 真实后端：沿用已有 `folderPath`
- simulator / DRY_RUN：模拟模式显示 `/模拟目录`
- 未要求内容：无
- 不属于需求主线：无

### E. 事件测试清单

脚本：`scripts/e2e/test-search.ts` 增加静态检查。本机不启动项目。

### I. 是否允许 commit

代码已改。服务器实测未做，verdict 为 `partial`。
