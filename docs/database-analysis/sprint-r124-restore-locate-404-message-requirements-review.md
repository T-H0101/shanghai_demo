# Sprint R.124 — 盘笼查找失败不再误报总控接口 404

## 0. Sprint 元信息

| 字段 | 值 |
|---|---|
| Sprint ID | `Sprint R.124` |
| Sprint 标题 | 迁入单文件回迁查找失败时区分总控接口与站点盘笼查询接口 |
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
| REQ-4.1 | `lib/control/locate-restore-magazine.ts` | 查找失败改为 HTTP 422 | 未提交 |
| REQ-4.1 | `lib/control/site-restore-files-client.ts` | 识别站点未开放盘笼查询接口 | 未提交 |
| REQ-4.1 | `lib/control/restore-user-message.ts` | `no_user_login` 改为站点设备未能完成查询 | 未提交 |
| REQ-4.1 | `app/(platform)/search/page.tsx` | 总控接口真正缺失时单独提示 | 未提交 |

## 5. 后端真实能力 (Backend Reality)

| Req ID | 后端真实能力 | 证据 (SQL / API / 端到端测试) |
|---|---|---|
| REQ-4.1 | 52 上 `POST /api/search/restore-file/locate` 已存在。未登录 POST 返回 401，GET 返回 405 | 对 `http://172.168.6.52:3000/api/search/restore-file/locate` 的探测 |
| REQ-4.1 | 中心库 `CD01` 指向 `172.168.6.51:13000` | `sync_sites` 查询 |
| REQ-4.1 | 成都01站点 `/unified-restore-file` 与 `/unified-restore-path` 已开放，返回鉴权失败；`/unified-restore-magazine-check` 仍返回 `no_user_login` | 对 `172.168.6.51:13000` 的 POST 探测 |

## 6. UI 真实能力 (UI Reality)

| Req ID | UI 元素 | 真实点击行为 | 是否误导用户? |
|---|---|---|---|
| REQ-4.1 | 未找到盘笼弹框 | 当前 52 仍是旧代码：查找失败返回 404，站点 `no_user_login` 显示成未知异常 | 是，旧部署会误导。新代码尚未部署 |
| REQ-4.1 | 新提示 | 站点设备未能完成盘笼查询时改为「请更新站点设备」 | 部署后才生效 |

## 7. Mock / Simulator 状态

| Req ID | Mock 模式 | Simulator | DRY_RUN | 真控制 |
|---|---|---|---|---|
| REQ-4.1 | 无 | 无 | 无 | 否。只查找盘笼所在设备，不登记回迁 |

## 8. 缺失件 (Missing Pieces)

| Req ID | 缺失件 | 原因 |
|---|---|---|
| REQ-4.1 | 52 重新部署后的弹框实测 | 新提示尚未部署 |
| REQ-4.1 | 成都01站点盘笼查询 | `blocked_by_site_change`：51 上 Nw 尚未提供 `/unified-restore-magazine-check` |
| REQ-4.1 | 物理回迁完成 | 总控只登记待回迁，不宣称回迁成功 |

## 9. Blocker 类型

| 缺失件 | Blocker Type | 解除条件 |
|---|---|---|
| 服务器实测 | `blocked_by_external_system` | 52 重新 `pnpm build` 并 `pnpm start` 后，再点迁入文件发起回迁 |
| 成都01盘笼查询 | `blocked_by_site_change` | 更新并重启 `172.168.6.51` 的站点 Nw 和 Central，使 `/unified-restore-magazine-check` 不再返回 `no_user_login` |
| 物理回迁 | `blocked_by_site_change` | 站点回迁服务实际执行并回写结果 |

## 10. 需要的源端 / 站点 schema/API 变更清单

| 变更项 | 涉及表 / API | 具体 DDL / 文档点 | 决策人 |
|---|---|---|---|
| 成都01站点设备响应盘笼查询 | Nw `POST /unified-restore-magazine-check`，Central `center_restore_magazine_check` | 确认 `172.168.6.51:13000` 正在运行的站点设备进程已加载该接口 | 站点运维 |

## 11. 是否影响 requirements 完成率

| 维度 | 数值 |
|---|---|
| 本 Sprint 涉及 Req ID 数 | 1 |
| `complete` | 0 |
| `partial` | 1 |
| **本 Sprint 完成率** | 0 / 1 |

## 12. 最终判决 (Verdict)

### Verdict: `partial`

52 上的总控查找接口已经存在。当前页面把查找失败显示成 404，并把站点登录拦截显示成未知异常。新提示尚未部署，成都01站点业务系统也还不能查询盘笼。

## R.5 前端事件审查

### B. 前端变更清单

- 新增页面/组件：无
- 修改按钮/交互：查找接口真正 404 且没有业务结果时，提示总控查找盘笼接口不可用
- 删除按钮/交互：无
- UI-only：无
- 真实后端：`POST /api/search/restore-file/locate`
- simulator / DRY_RUN：无
- 未要求内容：无
- 不属于需求主线：无

### E. 事件测试清单

脚本：`scripts/e2e/test-search.ts` 增加静态检查。本机不启动项目。

### I. 是否允许 commit

代码已改。服务器实测未做，verdict 为 `partial`。
