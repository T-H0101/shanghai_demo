# Sprint R.116 — 文件夹回迁指定挂载盘并预置缺失离线盘笼

## 0. Sprint 元信息

| 字段 | 值 |
|---|---|
| Sprint ID | `Sprint R.116` |
| Sprint 标题 | 用户指定站点设备和挂载盘，推送前按 RFID 预置缺失的离线盘笼 |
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
| REQ-4.1 | `components/search/restore-folder-dialog.tsx` | 增加挂载盘选择 | 未提交 |
| REQ-4.1 | `lib/control/dispatch-folder-restore.ts` | 确认保存 `lib_id`，推送前调用盘笼预置 | 未提交 |
| REQ-4.1 | `POST /api/search/restore-folder` | 接收 `libId` | 未提交 |
| REQ-4.1 | `unified_restore_job_sites.lib_id` | 新增列 | 未提交 |
| REQ-4.1 | 站点 `POST /unified-restore-magazine-ensure` | 按 RFID 检测，缺失则写入离线盘笼和盘位 | 未提交 |
| REQ-4.1 | 站点 `createRestoreFile` / `createRestoreFiles` | RFID 存在即登记，离线不再拒绝 | 未提交 |

## 5. 后端真实能力 (Backend Reality)

| Req ID | 后端真实能力 | 证据 (SQL / API / 端到端测试) |
|---|---|---|
| REQ-4.1 | 总控从 `unified_devices` 列出所选站点设备下的挂载盘，确认时校验 `lib_id` 属于该站 | 代码路径：`listFolderRestoreTargetSites` → `loadFolderRestoreMount`。本机未启动项目，无运行 SQL 证据 |
| REQ-4.1 | 推送前调用站点 `/unified-restore-magazine-ensure`。站点只按 RFID 查 `tbl_magzines`；不存在则 `mag_order` 为空插入盘笼，并插入 `tbl_slots`；已存在不改状态 | 站点 Central `ensureRestoreMagazines`。本机未对站点库执行插入 |
| REQ-4.1 | 站点登记待回迁时，盘笼 RFID 存在即可写入；查无仍 `MAGAZINE_NOT_FOUND` | 已去掉登记阶段的 `MAGAZINE_OFFLINE` 拒绝 |

本轮不宣称物理回迁完成。离线盘笼暂停等待放入，依赖站点回迁服务，本轮未验证该暂停行为。

## 6. UI 真实能力 (UI Reality)

| Req ID | UI 元素 | 真实点击行为 | 是否误导用户? |
|---|---|---|---|
| REQ-4.1 | 站点设备下拉 | 列出可访问的启用站点设备 | 否 |
| REQ-4.1 | 挂载盘下拉 | 列出该站点设备下已同步、非网盘/报警器的挂载盘 | 否 |
| REQ-4.1 | 确认发起回迁 | 需同时选择站点设备和挂载盘，POST 带 `siteCode` 和 `libId` | 否。文案仍为回迁记录已提交 |

## 7. Mock / Simulator 状态

| Req ID | Mock 模式 | Simulator | DRY_RUN | 真控制 |
|---|---|---|---|---|
| REQ-4.1 | `folderRestoreDemo=1` 展示模拟挂载盘和模拟发送 | 模拟发送不调用站点预置接口 | 无 | 否。真实确认只登记站点待回迁 |

## 8. 缺失件 (Missing Pieces)

| Req ID | 缺失件 | 原因 |
|---|---|---|
| REQ-4.1 | 站点真实取盘 | 站点执行回写仍未完成 |
| REQ-4.1 | 离线盘笼暂停等待放入 | 依赖站点回迁服务，本轮未在服务器验证 |
| REQ-4.1 | 服务器弹框和预置实测 | 新代码尚未部署到 52，站点 Nw/Central 也需同步部署 |

## 9. Blocker 类型

| 缺失件 | Blocker Type | 解除条件 |
|---|---|---|
| 真实取盘 / 离线暂停 | `blocked_by_site_change` | 站点部署新接口，回迁服务按离线盘笼暂停并在放入后继续 |
| 服务器实测 | `blocked_by_external_system` | 部署总控和站点后在 52 验证 |

## 10. 需要的源端 / 站点 schema/API 变更清单

站点不新增表。使用已有 `tbl_magzines`、`tbl_slots`。站点需部署：

- Nw `POST /unified-restore-magazine-ensure`，并加入免登录白名单
- Central `center_restore_magazine_ensure` / `ensureRestoreMagazines`
- 登记待回迁时接受已存在的离线盘笼

缺失盘笼写入规则：

- `tbl_magzines.mag_order` 为空，表示离线
- `lib_id` 为用户所选挂载盘
- 盘位数优先用该库 `slots_per_mag`，并覆盖清单中的最大盘位号
- `tbl_disc_type.disc_side = 2` 时每个盘位写 A/B 两面，`tbl_slots` 条数为盘位数的两倍
- 盘笼和盘位 SQL 放在站点 `dao_lib` / `dao_task`，controller 不直接拼 SQL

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
- 文件夹回迁改为选择站点设备和挂载盘
- 推送前按 RFID 预置缺失的离线盘笼
- 真实取盘和离线暂停尚未在服务器验证
- 新弹框尚未在 52 部署验证

## R.5 前端事件审查

### A. Requirement 对照

见上文 §1–§3。

### B. 前端变更清单

- 新增页面/组件：无新页面；弹框内新增挂载盘下拉
- 修改按钮/交互：确认发起需先选站点设备和挂载盘
- 删除按钮/交互：无
- UI-only：无
- 真实后端：prepare / jobs / restore-folder，以及站点 magazine-ensure
- simulator / DRY_RUN：`folderRestoreDemo=1` 只模拟查询和发送
- 未要求内容：无
- 不属于需求主线：无

### C. API 变更清单

- `POST /api/search/restore-folder` 增加 `libId`
- `GET /api/search/folder-restore/jobs/:id` 的 `targetSites` 增加 `mounts`
- 站点新增 `POST /unified-restore-magazine-ensure`

### D. 数据库变更清单

- 中心库 `unified_restore_job_sites` 增加 `lib_id`
- 站点缺失盘笼时写入 `tbl_magzines`、`tbl_slots`

### E. 事件测试清单

| 项 | 内容 |
|---|---|
| 点击位置 | 文件夹行「发起回迁」；`search-restore-folder-site-select`、`search-restore-folder-mount-select`、`search-restore-folder-confirm` |
| 点击前 | 统计完成，状态待确认 |
| 请求 API | 确认时 `POST /api/search/restore-folder`；推送前站点 `POST /unified-restore-magazine-ensure` |
| API 返回 | 成功时 `code=0`，message 含回迁记录已提交 |
| 数据库 | 确认后 `unified_restore_job_sites.lib_id` 为所选挂载盘；缺失 RFID 时站点新增离线盘笼 |
| 页面刷新 | 弹框进入发送进度 |
| toast | 不出现「回迁成功」 |
| mock/fallback | 模拟模式不请求真实推送 |
| 是否误导 | 文案为清单发送完成 / 回迁记录已提交 |
| requirements | 对应 §4.1 从检索结果发起回迁 |

脚本：`scripts/e2e/test-search.ts` 更新静态检查。本机按约定不启动项目，HTTP 事件测试待 52 部署后执行。

### F. 浏览器验证结果

本机不作为运行验证环境，未打开 52 页面。部署后需核对：

- 未选挂载盘时不能确认
- 选择站点设备后只列出该设备下的挂载盘
- 缺失 RFID 在站点库生成离线盘笼和盘位
- 已存在 RFID 不改在线状态
- 100% 后显示「清单发送完成」和「去站点设备查看」

### G. mock/simulator/DRY_RUN 标记

模拟模式只用于看布局，不代表真实推送或盘笼预置。

### H. 未完成项

- 52 部署后的弹框、预置和推送核对
- 离线盘笼暂停等待放入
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
