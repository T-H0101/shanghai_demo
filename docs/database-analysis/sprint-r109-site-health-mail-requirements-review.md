# Sprint R.109 — 站点离线预警 + 邮件多选/升级再发

## Requirement IDs

- REQ-2.1 站点监控 / 离线告警通知 — `partial`

## Requirement 原始文本（摘录）

> 站点监控：…站点离线/硬件异常时自动触发告警，通知相关责任人。

## Implementation

| 项 | 内容 |
|---|---|
| DDL | `databases/sprint-r109/01-early-warning-health-mail.sql`（notify_levels/types、resend_on_level_upgrade、last_notified_level、platform_settings） |
| 探测写表 | `lib/early-warning/site-health.ts`：type=3，文案「名称（编号）离线，地址 ip:port」 |
| 预警配置 UI | 上：站点同步说明；下：总控预警（站点离线可开关）+ 全局升级开关/单一间隔小时 |
| 邮件 | 多选级别/类型过滤；升级再发记 `last_notified_level` |
| API | `platform-settings`、`process`；mail-settings 扩展 |
| UI | 邮件多选；平台预警配置；健康类「预警处理」无「去站点处理」 |
| 调度 | `instrumentation` 启动健康探测（build 阶段跳过） |

## Backend reality

- 总控对 `sync_sites` 启用站 TCP 探测；无未关闭健康单则 INSERT；未处理/处理中不动；已完成后再离线新开一条
- 按配置小时升级级别，不改 `triggered_at`
- 邮件台账键仍为站点+source_record_id；升级再发不新建台账行

## UI reality

- 站点离线详情：预警处理（说明+未处理/处理中/已完成）+ 邮件通知状态
- 站点同步类型：仍「去站点处理」

## Mock / DRY_RUN

- 邮件仍受 `mail.dryRun` / SMTP config 约束；探测为真实 TCP

## Missing pieces

- 探测恢复后自动关闭健康预警（未做，需人工处理完成）
- 站点侧类型枚举不含 3（总控自产，不写回站点）

## Blocker type

- 无（本 Sprint 范围内）

## Verdict

`partial` — 平台离线告警与邮件策略框架完成；通知责任人依赖邮件配置与收件人。
