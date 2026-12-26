# Sprint R.122 — 迁入单文件回迁先查找盘笼所在设备

## 0. Sprint 元信息

| 字段 | 值 |
|---|---|
| Sprint ID | `Sprint R.122` |
| Sprint 标题 | 迁入单文件回迁先查找盘笼所在设备，再选择该设备路径 |
| 日期 | 2026-12-26 |
| 对应 requirement 节 | `requirements.md §4.1` |
| 关联文档 | `docs/source/site-restore-file-api-v1.md` |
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
| REQ-4.1 | `app/(platform)/search/page.tsx` | 迁入文件先查找盘笼所在设备 | 未提交 |
| REQ-4.1 | `components/search/restore-target-dialog.tsx` | 去掉扇出提示，始终可选默认路径或网盘 | 未提交 |
| REQ-4.1 | `POST /api/search/restore-file/locate` | 按 RFID 查找盘笼所在设备 | 未提交 |
| REQ-4.1 | `POST /api/search/restore` | 已指定目标设备时只打该设备 | 未提交 |
| REQ-4.1 | 站点 `POST /unified-restore-magazine-check` | 只读查询盘笼是否存在 | 未改站点代码 |

## 5. 后端真实能力 (Backend Reality)

| Req ID | 后端真实能力 | 证据 (SQL / API / 端到端测试) |
|---|---|---|
| REQ-4.1 | 对迁入区域下可访问设备调用站点盘笼检查，按 RFID 判断是否找到 | `locateRestoreMagazine` |
| REQ-4.1 | 恰好一台找到时返回该设备编码，供后续读取默认路径和网盘 | `POST /api/search/restore-file/locate` |
| REQ-4.1 | 确认后只向找到的设备提交待回迁登记，并带上用户选择的路径 | `POST /api/search/restore` 带 `targetSiteCode` |

## 6. UI 真实能力 (UI Reality)

| Req ID | UI 元素 | 真实点击行为 | 是否误导用户? |
|---|---|---|---|
| REQ-4.1 | 查找进度弹框 | 迁入文件点发起回迁后显示查找中 | 否 |
| REQ-4.1 | 未找到提示 | 列出各设备原因，含「本站未找到盘笼」 | 否 |
| REQ-4.1 | 路径弹框 | 找到设备后可选默认路径或网盘 | 否 |

## 7. Mock / Simulator 状态

| Req ID | Mock 模式 | Simulator | DRY_RUN | 真控制 |
|---|---|---|---|---|
| REQ-4.1 | 无 | 无 | 无 | 否。只登记待回迁，不执行物理回迁 |

## 8. 缺失件 (Missing Pieces)

| Req ID | 缺失件 | 原因 |
|---|---|---|
| REQ-4.1 | 52 弹框实测 | 新代码尚未部署 |
| REQ-4.1 | 物理回迁完成 | 总控只登记待回迁，不宣称回迁成功 |

## 9. Blocker 类型

| 缺失件 | Blocker Type | 解除条件 |
|---|---|---|
| 服务器实测 | `blocked_by_external_system` | 部署后对迁入文件点发起回迁，核对查找、未找到提示和路径选择 |
| 物理回迁 | `blocked_by_site_change` | 站点回迁服务实际执行并回写结果 |

## 10. 需要的源端 / 站点 schema/API 变更清单

站点需继续提供 `POST /unified-restore-magazine-check`。无新表。

## 11. 是否影响 requirements 完成率

| 维度 | 数值 |
|---|---|
| 本 Sprint 涉及 Req ID 数 | 1 |
| `complete` | 0 |
| `partial` | 1 |
| **本 Sprint 完成率** | 0 / 1 |

## 12. 最终判决 (Verdict)

### Verdict: `partial`

迁入单文件回迁已改为先查找盘笼所在设备，再选择路径。服务器页面尚未复核。

## R.5 前端事件审查

### B. 前端变更清单

- 新增页面/组件：无。新增查找进度弹框
- 修改按钮/交互：迁入文件发起回迁先查找设备；找到后可选默认路径或网盘
- 删除按钮/交互：去掉扇出默认路径提示
- UI-only：无
- 真实后端：`POST /api/search/restore-file/locate`，随后 `GET /api/sites/{siteCode}/restore-target` 与 `POST /api/search/restore`
- simulator / DRY_RUN：无
- 未要求内容：无
- 不属于需求主线：无

### E. 事件测试清单

脚本：`scripts/e2e/test-search.ts` 增加静态检查。本机不启动项目。

### I. 是否允许 commit

代码已改。服务器实测未做，verdict 为 `partial`。
