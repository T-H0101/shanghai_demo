# Sprint R.114 — 文件夹回迁清单发送完成后跳转站点设备

## 0. Sprint 元信息

| 字段 | 值 |
|---|---|
| Sprint ID | `Sprint R.114` |
| Sprint 标题 | 文件夹回迁清单发送完成后按站点跳转任务列表 |
| 日期 | 2026-12-25 |
| 对应 requirement 节 | `requirements.md §4.1`、`§4.2` |
| 关联文档 | `docs/source/site-restore-files-api-v1.md` |
| 总控负责人 | 总控 |
| 验证人 | 待服务器验证 |

## 1. Requirement IDs 列表

| Req ID | 需求原文 (≤30 字) | 状态枚举 |
|---|---|---|
| REQ-4.1 | 支持从检索结果直接发起回迁任务；跳转至对应站点系统详情页 | `partial` |
| REQ-4.2.4 | 查看与监控刻录、回迁任务进度状态 | `partial` |

## 2. Requirement 原始文本 (逐字摘录)

```
核心：实现跨存储卷、跨光盘库节点、跨数据中心的统一检索，解决数据割裂问题，支持从检索结果直接发起回迁任务。
```

```
支持千万级文件索引的模糊检索，响应时间≤3秒；支持检索结果筛选、跳转至对应站点系统详情页。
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
| REQ-4.1 | `components/search/restore-folder-dialog.tsx` | 清单发送完成后按成功站点显示跳转按钮 | 未提交 |
| REQ-4.1 | `GET /api/sites/{siteCode}/sso` | 复用已有站点跳转 | — |
| REQ-4.1 | `scripts/e2e/test-search.ts` | 增加静态检查 | 未提交 |

## 5. 后端真实能力 (Backend Reality)

本轮没有新增回迁 API 或数据库表。跳转调用已有 `GET /api/sites/{siteCode}/sso?redirect=/task-list`，与单文件回迁成功弹框同一契约。

| Req ID | 后端真实能力 | 证据 (SQL / API / 端到端测试) |
|---|---|---|
| REQ-4.1 | 清单发送完成只表示站点已收齐清单。跳转打开站点设备任务列表，不读取站点执行结果 | 复用现有 SSO 接口 |
| REQ-4.2.4 | 总控任务管理仍需等待站点任务表同步 | 无新查询 |

## 6. UI 真实能力 (UI Reality)

| Req ID | UI 元素 | 真实点击行为 | 是否误导用户? |
|---|---|---|---|
| REQ-4.1 | 清单发送完成后的提示 | 显示「请在站点设备任务列表查看处理进度」 | 否。不写回迁成功 |
| REQ-4.1 | 「去站点设备查看」 | 一个成功站点一个按钮；多个站点多个按钮 | 否 |
| REQ-4.1 | 模拟模式按钮 | toast 说明未向设备提交真实回迁 | 否 |

## 7. Mock / Simulator 状态

| Req ID | Mock 模式 | Simulator | DRY_RUN | 真控制 |
|---|---|---|---|---|
| REQ-4.1 | 文件夹回迁模拟只展示按钮，点击不跳转 | 无 | 无 | 否。跳转查看任务列表，不是物理取盘 |

## 8. 缺失件 (Missing Pieces)

| Req ID | 缺失件 | 原因 |
|---|---|---|
| REQ-4.1 | 站点真实取盘 | 站点执行回写仍未完成 |
| REQ-4.1 | 跳转到具体站点任务详情 | 当前与单文件回迁一致，落地任务列表 |

## 9. Blocker 类型

| 缺失件 | Blocker Type | 解除条件 |
|---|---|---|
| 真实取盘 | `blocked_by_site_change` | 站点执行回迁并回写任务状态 |

## 10. 需要的源端 / 站点 schema/API 变更清单

本轮不新增站点 schema。跳转依赖站点已有任务列表页 `/task-list`。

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
| **全局完成率 (累计)** | 不因本 Sprint 把 REQ-4.1 计为 complete |

## 12. 最终判决 (Verdict)

### Verdict: `partial`

**理由**:
- 文件夹回迁清单发送完成后可以按站点跳转任务列表
- 100% 只表示清单发送完成
- 真实取盘仍未完成

## R.5 前端事件审查

### A. Requirement 对照

见上文 §1–§3。

### B. 前端变更清单

- 新增页面/组件：无
- 修改按钮/交互：清单发送完成后增加提示和「去站点设备查看」按钮；多个成功站点显示多个按钮
- 删除按钮/交互：无
- UI-only：跳转按钮调用已有 SSO，不新增回迁执行
- 真实后端：`GET /api/sites/{siteCode}/sso`
- simulator / DRY_RUN：`folderRestoreDemo=1` 只展示按钮，点击提示模拟模式
- 未要求内容：无
- 不属于需求主线：无

### C. API 变更清单

- 无新增 API。按钮调用 `GET /api/sites/{siteCode}/sso?redirect=/task-list`

### D. 数据库变更清单

- 无

### E. 事件测试清单

| 项 | 内容 |
|---|---|
| 点击位置 | 文件夹回迁弹框底部 `search-restore-folder-jump-site-{siteCode}` |
| 点击前 | 任务状态为清单发送完成，进度 100% |
| 请求 API | `GET /api/sites/{siteCode}/sso?redirect=/task-list` |
| API 返回 | `status=ready` 且含 `jumpUrl` |
| 数据库 | 本点击不改中心库 |
| 页面刷新 | toast「正在打开站点设备」并新开任务列表 |
| toast | 不出现「回迁成功」 |
| mock/fallback | 模拟模式提示不能跳转 |
| 是否误导 | 文案为清单发送完成和去站点设备查看 |
| requirements | 对应 §4.1 跳转站点系统 |

脚本：`scripts/e2e/test-search.ts` 增加静态检查。

### F. 浏览器验证结果

本地 `http://localhost:3000/search?folderRestoreDemo=1`：
- 模拟发送到 14/14 · 100% 后显示「清单发送完成」和查看任务列表提示。
- 底部出现两个按钮：「去站点设备查看 · 上海业务系统A」「去站点设备查看 · 上海业务系统B」。
- 点击上海业务系统A 后 toast 为「模拟模式未向设备提交真实回迁，不能跳转站点设备」。
- 本机 `GET /api/sites/52/sso?redirect=/task-list` 返回 `blocked_by_config`，真实跳转票据待服务器验证。

### G. mock/simulator/DRY_RUN 标记

模拟模式只用于看按钮布局，不代表真实跳转。

### H. 未完成项

- 服务器上真实站点设备跳转票据验证
- 真实取盘执行

### I. 是否允许 commit

代码与文档已按本轮范围修改。真实站点跳转未在服务器完成，verdict 为 `partial`。是否提交由后续提交检查决定。

## 13. 提交前检查清单

- [x] §1 所有 Req ID 已列
- [x] §3 每个 Req ID 打了状态标签
- [x] §5 后端真实能力已说明
- [x] §7 已区分 mock / simulator / DRY_RUN / 真控制
- [x] §8 缺失件不隐藏
- [x] §9 blocker 类型已标
- [x] §10 站点变更清单已写
- [x] §11 requirements 完成率已计算
- [x] §12 verdict 已给出
