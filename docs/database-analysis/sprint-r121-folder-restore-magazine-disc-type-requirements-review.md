# Sprint R.121 — 文件夹回迁显示并确认盘笼光盘类型

## 0. Sprint 元信息

| 字段 | 值 |
|---|---|
| Sprint ID | `Sprint R.121` |
| Sprint 标题 | 文件夹回迁弹框显示盘笼光盘类型，并在预置缺失盘笼时使用该类型 |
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
| REQ-4.1 | `components/search/restore-folder-dialog.tsx` | 盘笼表增加光盘类型列 | 未提交 |
| REQ-4.1 | `lib/control/restore-magazine-disc-type.ts` | 中心库按 RFID 汇总光盘类型 | 未提交 |
| REQ-4.1 | `POST /api/search/restore-folder` | 确认时接收各盘笼光盘类型 | 未提交 |
| REQ-4.1 | `POST /unified-restore-magazine-ensure` | 新增缺失盘笼时使用提交的类型 | 未提交 |
| REQ-4.1 | `unified_magazines` / `unified_disc_types` | 只读查询，无新表 | 未提交 |

## 5. 后端真实能力 (Backend Reality)

| Req ID | 后端真实能力 | 证据 (SQL / API / 端到端测试) |
|---|---|---|
| REQ-4.1 | 按 RFID 查询中心库 `unified_magazines.disc_type`，缺列时读 `raw_data.disc_type` | `lookupRestoreMagazineDiscTypes` |
| REQ-4.1 | 同一 RFID 只有一种非空类型时直接采用；没有类型或出现多种类型时要求用户选择 | `types.length === 1` / `discTypeConflict` |
| REQ-4.1 | 确认后把类型写入 `unified_restore_jobs.summary_json`，推送前随盘笼清单提交站点 | `confirmFolderRestoreJob`、`callSiteRestoreMagazineEnsure` |
| REQ-4.1 | 站点新增盘笼使用提交的 `disc_type`，并按该类型的 `disc_side` 写盘位 | `ensureRestoreMagazines`、`daoLib.get_disc_type` |

## 6. UI 真实能力 (UI Reality)

| Req ID | UI 元素 | 真实点击行为 | 是否误导用户? |
|---|---|---|---|
| REQ-4.1 | 光盘类型列 | 查到唯一类型时显示名称；未查到或类型不一致时显示下拉 | 否 |
| REQ-4.1 | 确认发起 | 任一盘笼没有类型时按钮不可用 | 否 |

## 7. Mock / Simulator 状态

| Req ID | Mock 模式 | Simulator | DRY_RUN | 真控制 |
|---|---|---|---|---|
| REQ-4.1 | 演示开关只看布局，含一条需选择、一条类型冲突的模拟盘笼 | 无 | 无 | 否。只登记待回迁，不执行物理回迁 |

## 8. 缺失件 (Missing Pieces)

| Req ID | 缺失件 | 原因 |
|---|---|---|
| REQ-4.1 | 52 弹框实测 | 新代码尚未部署 |
| REQ-4.1 | 站点 Central 同步部署 | 预置接口需使用提交的光盘类型 |
| REQ-4.1 | 物理回迁完成 | 总控只登记待回迁，不宣称回迁成功 |

## 9. Blocker 类型

| 缺失件 | Blocker Type | 解除条件 |
|---|---|---|
| 服务器实测 | `blocked_by_external_system` | 部署总控和站点 Central 后，打开文件夹回迁弹框核对光盘类型列 |
| 物理回迁 | `blocked_by_site_change` | 站点回迁服务实际执行并回写结果 |

## 10. 需要的源端 / 站点 schema/API 变更清单

站点 Central 的 `/unified-restore-magazine-ensure` 需接收每个盘笼的 `disc_type`。无新表。中心库需已有 `unified_magazines` 与 `unified_disc_types` 同步数据；`disc_type` 列缺失时回退 `raw_data`。

## 11. 是否影响 requirements 完成率

| 维度 | 数值 |
|---|---|
| 本 Sprint 涉及 Req ID 数 | 1 |
| `complete` | 0 |
| `partial` | 1 |
| **本 Sprint 完成率** | 0 / 1 |

## 12. 最终判决 (Verdict)

### Verdict: `partial`

文件夹回迁已能显示并提交盘笼光盘类型。服务器页面和站点预置尚未复核。

## R.5 前端事件审查

### B. 前端变更清单

- 新增页面/组件：无。沿用文件夹回迁弹框
- 修改按钮/交互：盘笼表增加光盘类型列；未确定类型时需选择后才能确认
- 删除按钮/交互：无
- UI-only：无
- 真实后端：任务查询返回中心库类型；确认接口校验并保存类型
- simulator / DRY_RUN：演示开关不请求设备
- 未要求内容：无
- 不属于需求主线：无

### C. API 变更清单

- `GET /api/search/folder-restore/jobs/:id` 的盘笼汇总增加光盘类型，并返回可选类型
- `POST /api/search/restore-folder` 增加 `magazineDiscTypes`
- 站点 `POST /unified-restore-magazine-ensure` 的每个盘笼增加 `disc_type`

### D. 数据库变更清单

无新 DDL。确认后的类型写在已有 `unified_restore_jobs.summary_json`。

### E. 事件测试清单

脚本：`scripts/e2e/test-search.ts` 增加静态检查。本机不启动项目。

### F. 浏览器验证结果

未在服务器打开弹框。本机不作为运行验证环境。

### G. mock/simulator/DRY_RUN 标记

演示开关仍只用于看布局，不写回迁记录。

### H. 未完成项

服务器弹框、站点预置接口尚未实测。

### I. 是否允许 commit

代码已改。服务器实测未做，verdict 为 `partial`。
