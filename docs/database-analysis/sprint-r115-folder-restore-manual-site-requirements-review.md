# Sprint R.115 — 文件夹回迁汇总盘笼并手动指定站点设备

## 0. Sprint 元信息

| 字段 | 值 |
|---|---|
| Sprint ID | `Sprint R.115` |
| Sprint 标题 | 文件夹回迁汇总盘笼，用户手动指定站点设备后批量推送 |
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
| REQ-4.1 | `components/search/restore-folder-dialog.tsx` | 汇总盘笼，手动选择站点设备和路径 | 未提交 |
| REQ-4.1 | `lib/control/dispatch-folder-restore.ts` | 去掉预检，确认后只推所选站点 | 未提交 |
| REQ-4.1 | `lib/control/restore-file-table.ts` | 快照不再依赖盘笼定位；确认时写入所选站点 | 未提交 |
| REQ-4.1 | `POST /api/search/restore-folder` | 接收 `siteCode` + `restoreRootPath` | 未提交 |
| REQ-4.1 | `lib/control/restore-precheck.ts`、`GET /api/search/folder-files/summary` | 移到 `deprecated/` | 未提交 |

## 5. 后端真实能力 (Backend Reality)

| Req ID | 后端真实能力 | 证据 (SQL / API / 端到端测试) |
|---|---|---|
| REQ-4.1 | 统计完整目录后写盘笼汇总；确认后把 pending 文件 `site_code` 更新为所选站点，再调用该站 `/unified-restore-task` 与 `/unified-restore-files` | 代码路径：prepare → snapshot → confirm → `assignPendingRestoreFilesSite` → push。本机未启动项目，无运行 SQL 证据 |
| REQ-4.1 | 不调用站点盘笼定位或在线预检 | 总控已移除 `precheckMagazines` 与 `callSiteRestoreMagazineCheck` |

本轮不宣称物理回迁完成。推送前仍检查所选站点设备已启用且有业务地址，这不是盘笼在线检查。

## 6. UI 真实能力 (UI Reality)

| Req ID | UI 元素 | 真实点击行为 | 是否误导用户? |
|---|---|---|---|
| REQ-4.1 | 盘笼 RFID / 文件数表 | 展示文件夹涉及的多个盘笼汇总 | 否 |
| REQ-4.1 | 站点设备下拉 | 列出当前用户可访问的启用站点设备 | 否 |
| REQ-4.1 | 选择路径 | 读取所选站点 `GET /api/sites/{siteCode}/restore-target` | 否 |
| REQ-4.1 | 确认发起回迁 | POST `/api/search/restore-folder`，toast/弹框口径为回迁记录已提交 | 否。不写回迁成功 |

## 7. Mock / Simulator 状态

| Req ID | Mock 模式 | Simulator | DRY_RUN | 真控制 |
|---|---|---|---|---|
| REQ-4.1 | `folderRestoreDemo=1` 只展示汇总、选站和模拟发送 | 模拟发送不写库 | 无 | 否。真实确认只登记站点待回迁 |

## 8. 缺失件 (Missing Pieces)

| Req ID | 缺失件 | 原因 |
|---|---|---|
| REQ-4.1 | 站点真实取盘 | 站点执行回写仍未完成 |
| REQ-4.1 | 服务器弹框实测 | 新代码尚未部署到 52 |
| REQ-4.1 | 单文件回迁仍按站点认领 | 本轮只改文件夹回迁 |

## 9. Blocker 类型

| 缺失件 | Blocker Type | 解除条件 |
|---|---|---|
| 真实取盘 | `blocked_by_site_change` | 站点执行回迁并回写任务状态 |

## 10. 需要的源端 / 站点 schema/API 变更清单

本轮不新增站点 schema。文件夹回迁继续使用站点已有：

- `POST /unified-restore-task`
- `POST /unified-restore-files`
- `POST /unified-restore-path`
- `POST /unified-local-dir`

站点仓里的 `/unified-restore-magazine-check` 本仓不删除。总控不再调用。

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
- 文件夹回迁改为汇总盘笼并由用户指定站点设备后批量登记
- 总控不再做盘笼定位和在线预检
- 真实取盘仍未完成
- 新弹框尚未在 52 部署验证

## R.5 前端事件审查

### A. Requirement 对照

见上文 §1–§3。

### B. 前端变更清单

- 新增页面/组件：无新页面；弹框内新增站点设备下拉
- 修改按钮/交互：确认发起改为先选站点设备；路径只针对所选设备
- 删除按钮/交互：去掉按定位设备/挂载盘分行选路径
- UI-only：无
- 真实后端：prepare / jobs / restore-folder / restore-target
- simulator / DRY_RUN：`folderRestoreDemo=1` 只模拟查询和发送
- 未要求内容：无
- 不属于需求主线：无

### C. API 变更清单

- `POST /api/search/restore-folder` 增加 `siteCode`、`restoreRootPath`
- `POST /api/search/folder-restore/prepare`、`GET /api/search/folder-restore/jobs/:id` 返回 `targetSites`
- 停用总控 `GET /api/search/folder-files/summary`

### D. 数据库变更清单

- 无新表。确认时更新批次明细表 pending 行的 `site_code`

### E. 事件测试清单

| 项 | 内容 |
|---|---|
| 点击位置 | 文件夹行「发起回迁」；弹框 `search-restore-folder-site-select`、`search-restore-folder-path-btn`、`search-restore-folder-confirm` |
| 点击前 | 统计完成，状态待确认 |
| 请求 API | `POST /api/search/folder-restore/prepare`，确认时 `POST /api/search/restore-folder` |
| API 返回 | 成功时 `code=0`，message 含回迁记录已提交 |
| 数据库 | 确认后 `unified_restore_job_sites` 写入所选站点；pending 文件 `site_code` 已赋值 |
| 页面刷新 | 弹框进入发送进度 |
| toast | 不出现「回迁成功」 |
| mock/fallback | 模拟模式不请求真实推送 |
| 是否误导 | 文案为清单发送完成 / 回迁记录已提交 |
| requirements | 对应 §4.1 从检索结果发起回迁 |

脚本：`scripts/e2e/test-search.ts` 更新静态检查。本机按约定不启动项目，HTTP 事件测试待 52 部署后执行。

### F. 浏览器验证结果

本机不作为运行验证环境，未打开 52 页面。部署后需核对：

- 弹框展示多个盘笼 RFID 和文件数
- 不展示盘笼所在设备或在线状态
- 未选站点设备时不能确认
- 选择站点设备后可选路径并提交
- 100% 后显示「清单发送完成」和「去站点设备查看」

### G. mock/simulator/DRY_RUN 标记

模拟模式只用于看布局，不代表真实推送。

### H. 未完成项

- 52 部署后的弹框和推送核对
- 真实取盘执行

### I. 是否允许 commit

代码与文档已按本轮范围修改。服务器实测未做，verdict 为 `partial`。是否提交由后续提交检查决定。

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
