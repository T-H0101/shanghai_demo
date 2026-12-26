# 部署手册

本文是部署入口。README 只保留最短路径，细节放在这里。

## 1. 部署模式

| 场景 | 推荐方式 | 说明 |
|---|---|---|
| 本地开发 | `pnpm dev` + Docker PG | 只验证代码和中心库 |
| 测试/生产（离线 x86） | 见 [offline-x86-deploy.md](./offline-x86-deploy.md) | `unified_setup`：静态 Docker、postgres tar、`config.json`、burnTask 加解密、systemd |
| 历史离线包（旧） | 见 [offline-deploy.md](./offline-deploy.md) | 旧 `unified-offline` + `.env.local` 流程，仅作参考 |
| Linux 在线部署 | `D:\项目记录\19-光盘库管理平台（总控平台）\部署\部署unified.txt` | `config.json` + Docker PG + systemd 总控 |
| 测试服务器 | Docker image + 外部 PG | 推荐 |
| 生产 | k8s / systemd + secret manager | 推荐 |
| 只看页面 | 本地开发模式 | 不作为验收证据 |

## 2. 环境变量

中心服务必须配置:

```bash
DATABASE_URL=...
AUTH_SESSION_SECRET=...
SYNC_PACKAGE_SECRET=...
SITE_AGENT_SECRET=...
```

启用 OpenSearch/ES 文件检索时还需要:

```bash
SEARCH_ES_URL=...
SEARCH_ES_INDEX=...
```

本地 PostgreSQL 初始化还需要:

```bash
POSTGRES_PASSWORD=...
DB_PASSWORD=...
```

每个站点 Agent 单独配置:

```bash
SITE_CODE=SH01
SITE_DATABASE_URL=...
SITE_AGENT_SECRET=...
PLATFORM_BASE_URL=https://center.example.com
```

生产规则:

- 真实密钥只放 secret manager、systemd EnvironmentFile、k8s Secret 或 CI/CD secret。
- `sync_sites` 只能保存 `credential_ref`，不能保存数据库明文密码。
- 多站点不是在中心服务里写多个 `SITE_DATABASE_URL`；每个站点各跑自己的 Agent。

## 2.1 一键安装

代码、Node、pnpm、Docker 和 `postgres:17` 镜像准备好后执行。没有镜像时，把离线包放在 `images/postgres17.tar`，或用 `--pg-tar` 指定。OpenSearch 不由该脚本启动。

```bash
pnpm install:center -- --burn-task /opt/megafile/burnTask --public-url http://127.0.0.1:3000
```

脚本会在没有 `config.json` 时写入数据库名 `unified_disc_platform`、用户 `unified`、固定密码 `unified123`，并用 `burnTask` 下加解密程序写入密文（Linux=`OfflibService`，Windows=`OfflineLibSerWindows.exe`，与站点一致）。明文密码不落盘。登录密钥、同步包密钥和 SSO 密钥仍随机生成。接着只启动 PostgreSQL 并初始化中心库。已有 `config.json` 时不覆盖；加 `--force` 会重新生成那三项密钥，数据库密码不变。

### 运行日志（文件）

在 `config.json`（见 `config.example.json`）增加 `log` 段，相对路径相对 `config.json` 所在目录：

```json
"log": {
  "level": "info",
  "dir": "logs",
  "console": true
}
```

- `level`：`debug` / `info` / `error`（低于该级别的不写）
- `dir`：日志目录；按天产出三类文件：
  - `app-YYYY-MM-DD.log`：业务功能（登录、控制、回迁等）
  - `sync-YYYY-MM-DD.log`：站点推送收包
  - `cron-YYYY-MM-DD.log`：定时任务与健康探测（同步调度器、文件索引任务、站点可达性、系统/库健康检查）
- `console`：是否同时打到进程 stdout/stderr
- 目录已在 `.gitignore` 中忽略；生产请保证进程对 `log.dir` 可写
- 调度脚本 `pnpm scheduler:sync` / `import:file-index-job-runner` 也写入 `cron-*.log`（与 Web 同目录）

### 任务文件报表导出（后台）

可选配置（缺省每文件 10 万行，产物目录 `data/export-jobs`）：

```json
"export": {
  "taskFiles": {
    "rowsPerFile": 100000,
    "dir": "data/export-jobs",
    "retainDays": 30
  }
}
```

- 未配置时代码默认 `rowsPerFile=100000`、`retainDays=30`
- 总行数 ≤ `rowsPerFile` → 下载单个 CSV；超过 → 分片 CSV 后用依赖 `archiver` 流式打 ZIP
- `retainDays`：仅清理 `done`/`failed` 且超过保留天数的目录；`queued`/`running`（正在打包）不删。进程启动后每天定时清一次，创建导出时也会顺带清
- 产物目录需可写；已在 `.gitignore` 忽略 `data/export-jobs/`
- 离线部署需同步更新含 `archiver` 的 `node_modules` / lockfile

## 3. 本地首次启动

```bash
pnpm install
pnpm env:init
pnpm env:check
pnpm db:up
pnpm db:init
pnpm smoke:sync
pnpm dev
```

新开一个终端, 同步站点数据到中心库:

```bash
pnpm export-and-push SH01
pnpm export-and-push BJ02
pnpm scheduler:sync:once -- --siteCode=SH01
```

本地默认账号为 `admin / admin`。该账号只用于开发验收；测试服务器和生产环境必须通过运维流程更换默认口令、密钥和账号策略。
企业 ADFS 登录需另配 `OIDC_ISSUER_URL`、`OIDC_CLIENT_ID`、`OIDC_CLIENT_SECRET`，回调须与 ADFS 登记地址完全一致（药明 Test 例：`OIDC_REDIRECT_URI=https://10.111.46.158/api/auth/sso/callback`，HTTPS:443，无 `:3000`）。Claim 按对方规则配 `OIDC_CLAIM_EMPLOYEE_ID=info`、`OIDC_CLAIM_EMAIL=...`。`PUBLIC_APP_URL` 必须写成员工浏览器地址（与回调同源），禁止 `0.0.0.0` 或仅写 Node 监听端口；登录/OIDC/站点回跳都用该 Origin。未配置时「企业 AD 登录」会 302 到 `{PUBLIC_APP_URL}/login?sso=not_configured`，不签发会话。Secret 只放 `.env.local` / EnvironmentFile，勿提交仓库。
`pnpm smoke:sync` 只验证同步通道并自清理 `TEST_SMOKE`; 页面业务数据由 `export-and-push` 写入中心库。`pnpm export-and-push` 需要总控 HTTP 服务已启动。

验证:

```bash
set -a && source .env.local && set +a
pnpm exec tsc --noEmit
pnpm build
pnpm smoke:sync
pnpm e2e:login
```

### 3.1 验证页面数据

部署后, 确认总控页面可加载本地示例站点数据:

```bash
# 1. 启动数据库 + 初始化
pnpm db:up
pnpm db:init

# 2. 运行同步通道自检 (不保留业务页面数据)
pnpm smoke:sync

# 3. 启动开发服务器
pnpm dev

# 4. 新开一个终端, 同步站点数据到中心库
pnpm export-and-push SH01
pnpm export-and-push BJ02
pnpm scheduler:sync:once -- --siteCode=SH01
```

验证清单:

| 页面 | 路由 | 验证内容 |
|---|---|---|
| 站点管理 | `http://localhost:3000/sites` | 应显示 1+ 注册站点 |
| 任务管理 | `http://localhost:3000/tasks` | 应显示同步后的任务列表 |
| 盘架管理 | `http://localhost:3000/racks` | 应显示设备列表 |
| 巡检视图 | `http://localhost:3000/racks?view=inspection` | 应显示巡检概览 (原 `/check` 页面合并至此) |
| 存储卷视图 | `http://localhost:3000/racks?view=volumes` | 应显示存储卷数据 (原 `/volumes` 页面合并至此) |
| 用户与权限 | `http://localhost:3000/users` | 应显示用户列表 |
| 审计日志 | `http://localhost:3000/logs` | 应显示同步日志 |
| 同步中心 | `http://localhost:3000/sync` | 应显示同步状态 |
| 统一检索 | `http://localhost:3000/search` | 依赖 ES 接入, 未接入时显示 blocker banner |

**原始路由验证** (确认 redirect 生效):

```bash
# /check → /racks?view=inspection
curl -s -o /dev/null -w "%{redirect_url}" http://localhost:3000/check
# 期望: .../racks?view=inspection

# /volumes → /racks?view=volumes
curl -s -o /dev/null -w "%{redirect_url}" http://localhost:3000/volumes
# 期望: .../racks?view=volumes

# /control → /tasks?view=commands
curl -s -o /dev/null -w "%{redirect_url}" http://localhost:3000/control
# 期望: .../tasks?view=commands
```

页面路由一览:

| 路由 | 类型 | 说明 |
|---|---|---|
| `/` | 主页面 | 控制台 Dashboard |
| `/sync` | 主页面 | 同步中心 |
| `/tasks` | 主页面 | 任务管理 (`?view=commands` 控制命令) |
| `/racks` | 主页面 | 盘架管理 (`?view=inspection` 巡检, `?view=volumes` 存储卷) |
| `/users` | 主页面 | 用户与权限 |
| `/sites` | 主页面 | 站点管理 |
| `/logs` | 主页面 | 审计日志 |
| `/settings` | 主页面 | 系统设置 |
| `/search` | 主页面 | 统一检索 |
| `/check` | **redirect** → `/racks?view=inspection` | 原始 17-tab 页面已合并 |
| `/volumes` | **redirect** → `/racks?view=volumes` | 原始 475 行页面已合并 |
| `/control` | **alias redirect** → `/tasks?view=commands` | 控制命令已合并 |
| `/login` | 公开页面 | 登录 |

## 4. Docker 镜像

构建:

```bash
docker build -t unified-disc-platform:latest .
```

运行前先准备 env 文件，不要把真实值提交:

```bash
docker run -d \
  --name unified-disc-platform \
  --env-file .env.production \
  -p 3000:3000 \
  unified-disc-platform:latest
```

健康检查:

```bash
curl -fsS http://127.0.0.1:3000/api/system/health
```

## 5. 数据库初始化

中心库初始化统一走:

```bash
pnpm db:init
```

它会执行 `databases/sprint-2b0/init-docker.sh` 中登记的 DDL patch。新增 schema 时必须追加到该脚本，不能只手动改库。

脚本通过 `docker exec -i ... < file.sql` 灌库（不用 `docker cp`），在 Windows Git Bash 下可正常执行。Windows 上请用 Git Bash 跑 `pnpm db:init`（或确保 PATH 中有 `bash`）。

当前 `pnpm db:init` 已包含 R.86 `file_index_jobs` 调度账本，R.98 `unified_cage_move_register`（总控盘笼移位登记表），R.105 `site_regions.sort_order`（站点区域展示顺序），R.110 `unified_slots(source_site_id, device_id)` / `unified_magazines(source_site_id)` 列表查询索引，R.111 `unified_restore_jobs` / `unified_restore_job_sites` 回迁清单，R.112 `unified_restore_jobs.file_table_name` / `file_snapshot_done`，R.113 `unified_restore_file_records` 单文件回迁记录，R.116 `unified_restore_job_sites.lib_id`，以及 R.120 `unified_restore_file_records.magazine_rfid`。批次明细表由总控在确认发起后按批次创建，终态删除。已有中心库只需再跑一次 `pnpm db:init`，或执行 `databases/sprint-r111/01-restore-jobs.sql`、`databases/sprint-r111/02-restore-file-tables.sql`、`databases/sprint-r113/01-restore-file-records.sql`、`databases/sprint-r116/01-restore-job-site-lib.sql` 与 `databases/sprint-r120/01-restore-file-record-magazine.sql`。开发环境启用文件索引增量任务时, 初始化后执行:

```bash
pnpm import:file-index-job-bootstrap -- --sites SH01
```

## 6. 新站点接入

1. 在站点部署 Agent。
2. 在中心库 `sync_sites` 注册站点，只保存连接元数据和 `credential_ref`。
3. 在站点 Agent 侧配置真实 `SITE_DATABASE_URL`。
4. 跑一次真实验证:

```bash
pnpm dev
pnpm export-and-push <site>
pnpm scheduler:sync:once -- --siteCode=<site>
pnpm check:sync-consistency -- --siteCode=<site>
pnpm e2e:sites
```

> 中心不保存站点 DB 密码。每站点 Agent 自持 `SITE_DATABASE_URL`，凭据由运维通过 secret manager / EnvironmentFile 下发。

本地拿到一个 restore 站点库时, 可先把它当成新站点库验证:

```bash
# 示例: restore 库暴露在 localhost:5434/star_storage_db
SITE_DATABASE_URL=postgresql://starxdb@localhost:5434/star_storage_db pnpm export-and-push SH02
pnpm check:sync-consistency -- --siteCode=SH02
```

生产接入时不要把 `SITE_DATABASE_URL` 放在中心服务环境里; 它应只存在于对应站点 Agent。

注册示例:

```sql
INSERT INTO sync_sites (
  site_code,
  site_name,
  source_type,
  db_host,
  db_port,
  db_name,
  db_user,
  credential_ref,
  enabled,
  sync_interval_seconds
)
VALUES (
  'BJ02',
  '北京 02 站点',
  'postgres',
  'bj02-db.example.com',
  5432,
  'star_storage_db',
  'bj02_agent',
  'CREDENTIAL_BJ02_DB_PASSWORD',
  TRUE,
  3600
);
```

## 7. 发布前检查

```bash
set -a && source .env.local && set +a
pnpm exec tsc --noEmit
pnpm build
pnpm smoke:sync
pnpm baseline:check
pnpm audit:center-db -- --strict --matrix
docker build -t unified-disc-platform:release-check .
```

若涉及 UI 或事件:

```bash
pnpm e2e:all
```

## 8. R.85 OpenSearch/ES 搜索 profile

R.85 起, `tbl_file*` / `tbl_folder*` 走 OpenSearch/ES 检索, 由 `SearchPort` 抽象。

启动 search-only profile (不依赖 PG, 仅本地验证 ES wiring):

```bash
docker compose -f docker-compose.search.yml --env-file .env.local up -d
```

写入测试数据:

```bash
set -a && source .env.local && set +a
SEARCH_ES_URL=http://localhost:9201 \
SEARCH_ES_INDEX=disc_file_index \
pnpm tsx scripts/index/file-indexer.ts --limit 50 --site SH01
```

调用 `/api/search`:

```bash
curl -s 'http://localhost:3000/api/search?q=test'
# 期望:
#   - source=opensearch (ES 可用)
#   - source=blocked_by_external_system (ES 不可用, blocker=es_not_configured)
```

完整文件夹回迁（含子目录）还需站点 Nw 提供：

- `POST /unified-restore-magazine-ensure`（按 RFID 检测盘笼；不存在则按总控提交的光盘类型写入离线 `tbl_magzines` 和 `tbl_slots`。双面光盘每个盘位写 A/B 两面，已存在则不改状态。不使用挂载盘当前光盘类型）
- `POST /unified-restore-task`
- `POST /unified-restore-files`（必须带 `task_id`）
- `POST /unified-restore-path`
- `POST /unified-local-dir`
- `POST /unified-restore-magazine-check`（迁入后的单文件回迁用来查找盘笼所在设备。站点 Nw 必须同步更新并重启；若该接口仍被登录拦截，总控会提示「请更新站点设备」。查找失败不再用 HTTP 404 表示总控接口缺失）

文件夹回迁不再调用站点 `/unified-restore-magazine-check`。迁入后的单文件回迁会调用该接口，按 RFID 查找盘笼所在设备，不要求盘笼在线。覆盖更新代码时，若部署目录仍留有旧文件 `lib/control/restore-precheck.ts`，需要同步更新 `lib/control/site-restore-files-client.ts`，否则生产构建会因缺少 `callSiteRestoreMagazineCheck` 失败。用户选择站点设备和该设备下的挂载盘后，总控在创建回迁任务前调用 `/unified-restore-magazine-ensure`。弹框在盘笼 RFID 和文件数之间显示光盘类型：中心库按 RFID 查询，同一 RFID 只有一种类型时直接使用，未查到或同一 RFID 有多种类型时由用户选择。缺失盘笼按该类型预置为离线，回迁服务遇到离线盘笼时应暂停并等待放入；库中没有盘笼信息时回迁任务会失败。已有盘笼即使离线也不改状态。站点登记待回迁时，盘笼 RFID 已存在即可写入，不再因 `mag_order` 为空拒绝。

总控接口：

- `POST /api/search/folder-restore/prepare`
- `POST /api/search/folder-restore/cooldown`
- `POST /api/search/folder-restore/cancel`
- `GET /api/search/folder-restore/jobs/:id`
- `GET /api/search/folder-files`
- `GET /api/sites/{siteCode}/restore-target`
- `POST /api/search/restore-file/locate`
- `POST /api/search/restore`
- `POST /api/search/restore-folder`
- `GET /api/search/restore-folder/jobs`

已有 `config.json` 可补：

```json
"restore": {
  "folderBatchSize": 200,
  "folderBatchIntervalSeconds": 1
}
```

缺省即为上述值。成功口径仅为「回迁记录已提交 / 推送中 / 推送失败 / 清单发送完成」。文件夹回迁清单发送完成后，可按成功站点跳转到对应站点设备任务列表。站点只判断任务是否处于接收状态，不因其他任务已登记同一文件而拒绝。站点拒绝文件时，回迁记录展示站点原因。迁入后的单文件回迁先查找盘笼所在设备；未找到时按各设备原因提示，找到后与未迁移一样选择该设备的默认路径或网盘。已完成批次推送的文件夹，5 分钟内不可以再次回迁。文件夹回迁弹框分行显示文件夹名称和路径，盘笼表在 RFID 和文件数之间显示光盘类型。检索页回迁记录分文件夹和文件页签，按站点、设备（含 IP 端口）、挂载盘、盘笼、文件数量、任务号分列，并按页翻阅。空清单结束时站点任务应为警告，而不是运行中。业务系统不再推送 `tbl_restore_file`。任务管理在任务表同步后，按站点任务号关联总控回迁记录：文件夹回迁展示所选文件夹和目标位置，单文件回迁展示该文件和目标位置。已有中心库需执行 `databases/sprint-r113/01-restore-file-records.sql`、`databases/sprint-r116/01-restore-job-site-lib.sql` 与 `databases/sprint-r120/01-restore-file-record-magazine.sql`。契约见 `docs/source/site-restore-files-api-v1.md` 与 `docs/source/site-restore-file-api-v1.md`。该能力需同时部署总控、站点 Nw 和 Central。本机不作为该能力的运行验证环境，部署后在服务器测完整目录、多盘笼汇总、手动选择站点设备和挂载盘、缺失盘笼预置、中断续传、硬盘卷。

禁止:

- 不把 `tbl_file*` / `tbl_folder*` 全量写入 PG `unified_*`。
- 不在 API route 直接 import OpenSearch 客户端 (必须经 `SearchPort`)。
- 不在 route 写 SQL 拼接 (必须经 domain service + port + adapter)。

## 9. 多站点接入 (R.90)

**原则**: 中心服务**只保存总控数据库** (`unified_disc_platform`); **不在中心服务里配置多个站点的数据库密码**。每个站点独立部署 Agent, Agent 侧持有 `SITE_DATABASE_URL`。

### 9.1 部署拓扑

```
[ Site A Agent ]   [ Site B Agent ]   [ Site C Agent ]
   SITE_DATABASE_URL  SITE_DATABASE_URL  SITE_DATABASE_URL
        |                  |                  |
        +------- HMAC + HTTPS ------------------+
                              |
                              v
                [ Center service (本仓库) ]
                    DATABASE_URL -> unified_disc_platform
                    sync_sites -> credential_ref (无明文)
```

### 9.2 接入步骤 (部署后只有总控数据库时)

1. **总控库准备**:
   ```bash
   set -a && source .env.local && set +a
   pnpm db:init            # 中心库 schema (含 sync_sites, file_index_jobs, R.83 中心库)
   pnpm audit:classify-source-tables   # 必须 needs_decision=0
   ```

2. **新站点 `sync_sites` 注册** (中心库):
   ```sql
   INSERT INTO sync_sites (
     site_code, site_name, source_type,
     db_host, db_port, db_name, db_user,
     credential_ref, enabled, sync_interval_seconds
   ) VALUES (
     'SH02', '上海 02 站点', 'postgres',
     'sh02-db.example.com', 5432, 'star_storage_db', 'sh02_agent',
     'CREDENTIAL_SH02_DB_PASSWORD', TRUE, 3600
   );
   ```

3. **站点 Agent 单独部署** (站点侧):
   - Agent 持有自己的 `SITE_DATABASE_URL` (不传给中心服务)。
   - Agent 持有自己的 `SITE_AGENT_SECRET` (HMAC-SHA256 凭据, 与中心服务的 `SITE_AGENT_SECRET` 对称)。
   - Agent 持有 `PLATFORM_BASE_URL=https://center.example.com`。

4. **文件索引 bootstrap** (中心库, 触发新站点的 file_index_jobs):
   ```bash
   pnpm import:file-index-job-bootstrap -- --sites SH02
   # 期望: inserted=29 skipped=0
   ```

5. **触发首次同步 + 校验**:
   ```bash
   # 中心库执行 (调度器会读 sync_sites, 派发到 Agent)
   pnpm scheduler:sync:once -- --siteCode=SH02

   # 一致性校验
   pnpm check:sync-consistency -- --siteCode=SH02
   # 期望: matched = pg_unified 表数, failed = 0
   ```

6. **`source_site_id` 校验** (确保中心库按站点隔离):
   ```sql
   -- 中心库 unified_* 表必须按 source_site_id 分桶
   SELECT source_site_id, COUNT(*) FROM unified_tasks GROUP BY source_site_id;
   -- 期望: 每个注册站点独立 bucket, 不串
   ```

### 9.3 禁止

- ❌ 在中心服务环境变量里配置多个站点的数据库连接串。
- ❌ 把 `db_password` 写在 `sync_sites` 里 (只能用 `credential_ref`)。
- ❌ 让中心服务直连站点 DB (绕开 Agent)。
- ❌ 跨站数据混桶 (无 `source_site_id` 过滤的查询)。

---

## 10. 定制同步 (开发阶段真实支持项)

> 本节只写**当前真实支持**的同步配置项。生产 HA / cron / 监控 / 死信重放 等
> 不在本 Sprint 范围, 留待 R.87 接管。

### 10.1 同步白名单 (固定 141 张)

- 全局白名单 = R.83.9 `ALLOWED_PACKAGE_TABLES` 141 张, 由 `lib/sync/package-schema.ts` 集中定义。
- 当前**没有**站点级覆盖 (`table_whitelist_override`) — R.91 后再实现。
- 真实校验: `pnpm audit:center-db -- --strict --matrix` 输出 `package whitelist tables present: 141/141`。

### 10.2 同步间隔

- 字段: `sync_sites.sync_interval_seconds` (默认 3600)。
- 调度方式: `pnpm scheduler:sync:once -- --siteCode=<site>` 手动触发一次; R.87 加 cron 自动跑。

### 10.3 表级 / 站点级启停

- 整站启停: `UPDATE sync_sites SET enabled = FALSE WHERE site_code = '<site>';`
- 单 (site, file_index_es table) 启停: `UPDATE file_index_jobs SET is_enabled = FALSE WHERE source_site_id = '<site>' AND source_table = '<table>';`
- 单 (site, pg_unified table) 启停: **当前没有**, 站点级 enabled 是唯一控制。需要的话手动 UPDATE `unified_<table>` 行 (开发阶段手动操作)。

### 10.4 文件索引 bootstrap (新站点必跑)

每站点接入后**必须**跑:

```bash
pnpm import:file-index-job-bootstrap -- --sites <site_code>
# 期望: inserted=29 skipped=0
```

跳过这一步 = `tbl_file*` / `tbl_folder*` 不进入 ES, `/api/search` 命中数=0。

### 10.5 校验一致性 (开发阶段)

```bash
# 同步链路 smoke
pnpm smoke:sync   # packageStatus=success

# 中心库完整性
pnpm audit:center-db -- --strict --matrix   # 0 fail

# 文件索引分类
pnpm audit:classify-source-tables   # needs_decision=0

# 单 (site, table) 索引 worker (手动触发)
pnpm import:file-index-job-runner -- --site SH02 --table tbl_file --batch 100
```

### 10.6 站点预警邮件提醒 (R.108)

1. **执行 DDL**（或完整 `pnpm db:init`）: `databases/sprint-r108/01-early-warning-mail.sql`
2. **填写 `config.json` → `mail`**（页面不配这些）:

| 字段 | 说明 |
|---|---|
| `mail.smtp.host` / `port` | SMTP 主机端口 |
| `mail.smtp.secureMode` | `ssl` / `starttls` / `plain` |
| `mail.smtp.user` / `password` | 认证；IP 白名单免密中继可空 |
| `mail.smtp.allowSelfSigned` | 仅本地自签（Mailpit）；生产必须 `false` |
| `mail.from.address` / `name` | 发件人 |
| `mail.dryRun` | 本地联调可先 `true`；生产真发必须 `false` |

3. **上线顺序**: 配收件人 → 页面「发送测试」通过 → **最后再开「启用邮件提醒」**（开启会对当前 open 预警做基线跳过，不会群发历史）。
4. 自检: `pnpm selfcheck:ew-mail`（需库可达）。

### 10.7 R.87 接管项 (本 Sprint 不实现)

| 项 | 接管点 |
|---|---|
| 调度 cron (`scheduler:file-index`) | R.87 生产硬化 |
| 监控告警 (status=dead_letter / stuck_running > 30m) | R.87 |
| 死信重放 CLI | R.87 |
| `last_run_duration_ms` 阈值告警 | R.87 |
| 站点级白名单覆盖 (`site_config.table_whitelist_override`) | R.91+ |
| 单 PG 表级启停 (admin UI) | R.91+ |
| 权限过滤强化 (按 dept / site) | R.87 + §4.1 业务 |

---

## 11. 常见问题

| 现象 | 处理 |
|---|---|
| `password authentication failed` | 运行 `pnpm env:check` 验证 DB 三元组；旧 volume 不会自动改密码 |
| `service app not found` | 根 `docker-compose.yml` 主要用于本地数据服务；应用建议用 Dockerfile 单独部署 |
| `baseline:check` 连接失败 | 先 `set -a && source .env.local && set +a`；或直接运行 `pnpm env:check` |
| `env:check` 报 POSTGRES_PASSWORD 缺失 | 旧 `.env.local` 缺字段，运行 `pnpm env:init --force` 重建 |
| `env:check` 报占位符密钥 | 运行 `pnpm env:init --force` 生成随机密钥 |
| 搜索结果为空 | OpenSearch/ES 未接入或索引未构建，按 [大表与 ES 规划](../architecture/es-large-table-roadmap.md) 处理 |
| SCRAM 认证失败 (旧 volume 密码不一致) | `pnpm env:init --force` → `pnpm env:check` → `pnpm db:down:volumes` → `pnpm db:up` → `pnpm db:init` → `pnpm smoke:sync` |

## 12. 环境初始化与检查 (R.92)

R.92 起所有 DB 依赖脚本前必须 `pnpm env:check` 通过。

### 12.1 首次初始化

```bash
# 1. 生成 .env.local (从 .env.example, 含一致 DB 三元组 + 随机密钥)
pnpm env:init

# 2. 验证配置
pnpm env:check
# 期望输出: ✅ .env.local 存在 / ✅ DB 三元组一致 / ✅ 密钥非占位符 ...

# 3. 启动 PostgreSQL
pnpm db:up

# 4. 初始化中心库
pnpm db:init
```

### 12.2 重建 .env.local

```bash
pnpm env:init --force
# 重新生成 .env.local (DB 三元组一致 + 新随机密钥)
```

### 12.3 生产环境检查

```bash
pnpm env:check:production
# 额外检查: AUTH_MODE != dev, 无占位符密钥, SITE_AGENT_SECRET 已配置
```

### 12.4 DB 三元组一致性

`.env.local` 中三处密码必须完全相同:

- `DATABASE_URL` 的 password 段
- `POSTGRES_PASSWORD` (Docker PG 初始化时使用)
- `DB_PASSWORD` (e2e 脚本直读)

`pnpm env:init` 自动统一三者；`pnpm env:check` 自动验证。

**重要**: 修改 `.env.local` 不会自动修改已有 Docker volume 内的密码。密码不一致时必须 `pnpm db:down:volumes` 重建数据卷。

## 13. Release Gate (R.92 强制)

每次 PR 合并前必须依次通过:

```bash
pnpm env:check                  # 1. 环境配置
pnpm exec tsc --noEmit          # 2. 类型检查
pnpm build                      # 3. 生产构建
pnpm smoke:sync                 # 4. 同步链路
pnpm cleanup:test-pollution     # 5. 清理中心库测试污染
pnpm baseline:check             # 6. 同步/控制基线
pnpm audit:center-db -- --strict --matrix  # 7. 中心库完整性
pnpm audit:page-scope           # 8. 页面范围
pnpm audit:product-copy         # 9. 用户文案
pnpm audit:data-coverage        # 10. 数据覆盖
pnpm audit:api-mode-no-fallback # 11. 禁止 mock fallback
pnpm audit:page-no-todo         # 12. 页面无 TODO 注释
pnpm e2e:route-page-integration # 13. 路由-页面集成
pnpm e2e:racks                  # 14. 盘架管理 (含 inspection/volumes 视图)
pnpm e2e:users                  # 15. 用户与权限
pnpm e2e:volumes                # 16. 存储卷视图
pnpm e2e:command-palette        # 17. 命令面板
pnpm e2e:security-boundaries    # 18. 安全边界
pnpm e2e:search-r85             # 19. OpenSearch/ES 文件检索边界
pnpm e2e:search-es              # 20. 本地 ES 接入
```

任一失败不允许合并。

## 14. R.94 从零开发交付验收

R.94 是本地开发交付闭环验收，不代表生产 HA / k8s / 真实站点长期运行完成。

```bash
pnpm env:init --force
pnpm env:check
pnpm db:down:volumes
pnpm db:up
pnpm db:init
pnpm smoke:sync
pnpm dev
```

新开一个终端:

```bash
pnpm export-and-push SH01
pnpm export-and-push BJ02
pnpm scheduler:sync:once -- --siteCode=SH01
pnpm e2e:login
pnpm e2e:sync
pnpm e2e:racks
pnpm e2e:volumes
```

验收点:

- `auth_accounts` 包含本地 `group_admin` 开发账号, 登录接口不返回 password hash。
- `sync_sites`, `file_index_jobs`, `control_command`, `sync_package_log`, R.93 identity columns、R.98 `unified_cage_move_register` 均由 `pnpm db:init` 创建。
- `TEST_SMOKE` 执行后必须自清理, `pnpm audit:center-db -- --strict --matrix` 不允许出现测试污染。
- SH01 / BJ02 restore 站点库或本地 fixture 必须通过 `export-and-push` 写入中心库, 页面数据验收不能只依赖 `smoke:sync`。
- `.env.local` 中 `DATABASE_URL`, `POSTGRES_PASSWORD`, `DB_PASSWORD` 三元组必须一致。
- 生产或测试服务器不得使用 README 中的本地默认账号/密钥作为最终凭据。

## 15. 药明 ADFS OAuth Test 配置命令（已发凭据）

> 药明邮件原文要点（Test 已完成登记）。**Secret 仅用于测服 EnvironmentFile / `.env.local`，勿贴到群聊或公开仓库外发。**  
> 正式生产须另申请 Production Client，勿直接复用本 Secret。

### 15.1 药明回执（真实申请内容）

| 项 | 值 |
|---|---|
| Display Name | `SVC0003171-蓝光一体化管理平台` |
| Client ID | `f574ec7b-76b7-4dc0-a27a-b035ba4283e5` |
| Secret | `RbhHlRzTvHQiSDGXvBmoSqCLTdESAJ2GwFexMBm8` |
| Redirect URI（已登记） | `https://10.111.46.158/api/auth/sso/callback` |
| Claim 员工号 | LDAP `info` → outgoing `info` |
| Claim 邮箱 | LDAP `E-Mail-Addresses` → outgoing `E-Mail Address` |
| Issuer（Test） | `https://stsdev.wuxiapptec.com/adfs` |

前置：本机/测服浏览器能打开 `https://10.111.46.158/`（HTTPS **443**，登记回调**无** `:3000`）。总控进程仍可听 `3000`，由 Nginx 终结 TLS。

### 15.2 写入测服 `.env.local`（Linux）

在总控部署目录执行（路径按实机改，常见 `/opt/shanghai_demo`）：

```bash
cd /opt/shanghai_demo

# 备份
cp -a .env.local ".env.local.bak.$(date +%Y%m%d%H%M%S)"

# 按药明回执写入 / 覆盖 OIDC 与对外 Origin（幂等：有则改，无则追加）
upsert_env() {
  local key="$1" val="$2" file=".env.local"
  if grep -q "^${key}=" "$file" 2>/dev/null; then
    sed -i "s|^${key}=.*|${key}=${val}|" "$file"
  else
    printf '\n%s=%s\n' "$key" "$val" >> "$file"
  fi
}

upsert_env OIDC_ISSUER_URL 'https://stsdev.wuxiapptec.com/adfs'
upsert_env OIDC_CLIENT_ID 'f574ec7b-76b7-4dc0-a27a-b035ba4283e5'
upsert_env OIDC_CLIENT_SECRET 'RbhHlRzTvHQiSDGXvBmoSqCLTdESAJ2GwFexMBm8'
upsert_env OIDC_CLIENT_SECRET_KEY_REF 'OIDC_CLIENT_SECRET'
upsert_env OIDC_REDIRECT_URI 'https://10.111.46.158/api/auth/sso/callback'
upsert_env OIDC_SCOPE 'openid'
upsert_env OIDC_CLAIM_EMPLOYEE_ID 'info'
upsert_env OIDC_CLAIM_EMAIL 'email,E-Mail Address,Email-Address,emailaddress'
upsert_env PUBLIC_APP_URL 'https://10.111.46.158'

# 核对（Secret 仅显示长度）
grep -E '^(OIDC_|PUBLIC_APP_URL=)' .env.local | sed -E 's/^(OIDC_CLIENT_SECRET=).*/\1***len='$(grep '^OIDC_CLIENT_SECRET=' .env.local | cut -d= -f2- | wc -c)'***/'

# 加载并重启（按你们实际启动方式二选一）
set -a && source .env.local && set +a
bash scripts/start-standalone.sh
# 或: systemctl restart shanghai-demo
```

### 15.3 本机 Windows（PowerShell）对照

在仓库根目录：

```powershell
cd D:\xzty_project\shanghai_demo
Copy-Item .env.local ".env.local.bak.$(Get-Date -Format 'yyyyMMddHHmmss')"

function Set-EnvLine([string]$Key, [string]$Value) {
  $path = ".env.local"
  $lines = Get-Content $path -ErrorAction SilentlyContinue
  if (-not $lines) { $lines = @() }
  $found = $false
  $out = foreach ($line in $lines) {
    if ($line -match "^$([regex]::Escape($Key))=") {
      $found = $true
      "$Key=$Value"
    } else { $line }
  }
  if (-not $found) { $out += "$Key=$Value" }
  $out | Set-Content $path -Encoding utf8
}

Set-EnvLine 'OIDC_ISSUER_URL' 'https://stsdev.wuxiapptec.com/adfs'
Set-EnvLine 'OIDC_CLIENT_ID' 'f574ec7b-76b7-4dc0-a27a-b035ba4283e5'
Set-EnvLine 'OIDC_CLIENT_SECRET' 'RbhHlRzTvHQiSDGXvBmoSqCLTdESAJ2GwFexMBm8'
Set-EnvLine 'OIDC_CLIENT_SECRET_KEY_REF' 'OIDC_CLIENT_SECRET'
Set-EnvLine 'OIDC_REDIRECT_URI' 'https://10.111.46.158/api/auth/sso/callback'
Set-EnvLine 'OIDC_SCOPE' 'openid'
Set-EnvLine 'OIDC_CLAIM_EMPLOYEE_ID' 'info'
Set-EnvLine 'OIDC_CLAIM_EMAIL' 'email,E-Mail Address,Email-Address,emailaddress'
Set-EnvLine 'PUBLIC_APP_URL' 'https://10.111.46.158'

Select-String -Path .env.local -Pattern '^(OIDC_|PUBLIC_APP_URL=)'
```

本机若无 `https://10.111.46.158` 的 443，只能改配置对照；真登录请在已挂证书的测服上执行 §15.2 并重启。

### 15.4 联调检查

```bash
# 1) 未登录打开登录页，点「企业 AD 登录」应跳到 stsdev（不应再出现 sso=not_configured）
# 2) 域账号登录成功后应回到 https://10.111.46.158/ 并建立总控会话
# 3) 总控出站须能访问:
curl -sI 'https://stsdev.wuxiapptec.com/adfs/.well-known/openid-configuration' | head -n1
```
