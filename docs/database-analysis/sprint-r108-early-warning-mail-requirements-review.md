# Sprint R.108 — 站点预警邮件提醒

## Requirement IDs

- REQ-2.1 站点监控 / 通知相关责任人 — `partial`
- 对齐 `requirements.md`：站点离线/硬件异常时自动触发告警，通知相关责任人（本 Sprint 落地「站点预警表 → 邮件」通道，非硬件探针本身）

## Requirement 原始文本（摘录）

> 站点监控：1. 实时监控站点系统运行状态、光盘库、离线库硬件节点状态；2. 站点离线/硬件异常时自动触发告警，通知相关责任人。

## Implementation

| 项 | 内容 |
|---|---|
| DDL | `databases/sprint-r108/01-early-warning-mail.sql`：settings / recipients / sent；已登记 `init-docker.sh` |
| config | `config.json` → `mail`：smtp 四要素 + from + dryRun；见 `config.example.json` / `config.说明.md` |
| 发送 | `lib/mail/smtp.ts`（nodemailer）；`lib/early-warning/mail-notify.ts` 扫描/基线/顾问锁/限流/退避 |
| API | `GET/PUT /api/early-warning/mail-settings`；`GET /api/early-warning/mail-sent`；`POST /api/early-warning/mail-test` |
| UI | `/early-warning`「邮件提醒配置」；详情「邮件通知」状态 |
| 调度 | `instrumentation.ts` → `startEarlyWarningMailScheduler` |
| 自检 | `pnpm selfcheck:ew-mail` |

## Backend reality

- 真表 + 真 SMTP 封装；`dryRun=true` 时不连 SMTP，只写日志/台账语义
- 防重键：`(source_site_id, source_record_id)`，**无** FK 到 `unified_early_warnings`（兼容 full 先删后插）
- 首次启用：seed `skipped_baseline`；扫描要求 `triggered_at >= enabled_at`
- 多实例：`pg_try_advisory_lock`；认领状态 `sending`

## UI reality

- 页面可配：启用、间隔、最低级别、站点↔收件人多选、测试发送
- 页面**不可**改 SMTP/From（仅展示通道是否已配置 / dryRun）
- 无「已处理成功」误导；通知 ≠ 站点已处理

## Mock / Simulator / DRY_RUN / 真控制

| 能力 | 标记 |
|---|---|
| dryRun | 本地联调假发送 |
| 真实 SMTP | config 四项配齐后真发 |
| 站点写回 | **未做** |

## Missing pieces

- 硬件探针类「站点离线」自动告警仍非本表能力
- 生产需执行 R.108 DDL 并填写 `mail` 后测试发送再开 enabled

## Blocker type

- 真发依赖外部 SMTP：`blocked_by_external_system`（未配齐前）
- 业务配置与台账：本 Sprint 已落地

## Verdict

`partial` — 邮件通知通道与防重/基线完成；真发取决于 config；不宣称需求 §2.1 全部 complete。

## 是否允许 commit

- 前端变更已披露：预警页新增邮件配置入口与详情通知状态
- 无假「发送成功」冒充站点处理
- `tsc --noEmit` 通过
- 部署：执行 R.108 DDL；`config.json` 填 mail；上线清单见 deployment.md
