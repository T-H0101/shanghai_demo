# config.json 说明

本文件说明项目根目录 `config.json` 的字段。JSON 不能写注释，字段含义以本文为准。

推荐用 `pnpm config:init` 生成 `config.json`（复制模板、填写库名/用户/固定密码 `unified123`、随机生成 session/package/sso 密钥，并调用 `burnTask` 下程序加密写入）。也可用 `pnpm config:init -- --force` 重建。`config.json` 含密文，已加入 `.gitignore`，不要提交。

`next dev`、`pnpm build`、`pnpm start` 和 `pnpm db:*` 只读取 `config.json`。不读取 `.env.local`，也不把配置写进业务代码使用的环境变量。长度大于 50 的密码调用 `burnTask` 目录下的解密程序。解密结果只留在内存，不写回文件。

缺少 `config.json` 时进程直接失败。

加解密规则（与站点 Megafile `decryptExe` 一致）：`burnTask` 只配根目录。代码按操作系统拼文件名：`Windows_NT` → `OfflineLibSerWindows.exe`，其它 → `OfflibService`。完整路径 = `burnTask + 文件名`。同一程序：短明文加密，长密文解密。字段长度大于 50，或含 `|` 分段密文时调用；`burnTask` 为空且长度不超过 50 时按原文使用。

示例:

```bash
pnpm config:init -- --burn-task /opt/megafile/burnTask --public-url http://10.0.0.8:3000
```

OpenSearch 地址留空，需人工部署后再填 `search.url`。`packageSecret` / `ssoSecret` 生成后需与站点侧对齐。

## burnTask

| 字段 | 说明 |
|---|---|
| burnTask | 加解密程序所在目录，例如 `/opt/megafile/burnTask`。Linux 实际调用 `OfflibService`，Windows 调用 `OfflineLibSerWindows.exe` |

## app

| 字段 | 原环境变量名（代码不再读取） | 说明 |
|---|---|---|
| apiMode | `NEXT_PUBLIC_API_MODE` | `api` 或 `mock`。真实接口必须是 `api`。该值在构建时写入前端包，修改后需要重新构建 |
| publicUrl | `PUBLIC_APP_URL` | 浏览器能打开的总控地址，用于登录和 SSO 回跳。不要写 `0.0.0.0` |
| port | `PORT` | 监听端口 |
| bindHost | `BIND_HOST` | 监听地址。对局域网提供访问时用 `0.0.0.0` |

## database

总控自己的 PostgreSQL，不是 Megafile 的库。

| 字段 | 说明 |
|---|---|
| host | 数据库主机 |
| port | 数据库端口 |
| name | 库名 |
| user | 数据库用户 |
| password | 数据库密码。只保存一份，生产环境写长度大于 50 的密文 |

启动时用解密后的密码同时生成 `DATABASE_URL`、`POSTGRES_PASSWORD`、`DB_PASSWORD`。`POSTGRES_PASSWORD` 只在首次创建 Docker 数据卷时生效。

## compose

只给本机 Docker 启动总控数据库。

| 字段 | 原环境变量名（代码不再读取） | 说明 |
|---|---|---|
| projectName | `COMPOSE_PROJECT_NAME` | Compose 项目名 |
| containerName | `POSTGRES_CONTAINER_NAME` | Postgres 容器名 |

端口使用 `database.port`，注入为 `POSTGRES_PORT`。

## auth

| 字段 | 原环境变量名（代码不再读取） | 说明 |
|---|---|---|
| mode | `AUTH_MODE` | 当前使用 `local` |
| sessionSecret | `AUTH_SESSION_SECRET` | 会话签名密钥。生产环境存密文 |
| sessionTtlSeconds | `AUTH_SESSION_TTL_SECONDS` | 会话有效秒数 |

## sync

Megafile 向总控推送同步包。

| 字段 | 原环境变量名（代码不再读取） | 说明 |
|---|---|---|
| packageAuthMode | `SYNC_PACKAGE_AUTH_MODE` | `strict` 或 `dev`。生产使用 `strict` |
| packageSecret | `SYNC_PACKAGE_SECRET` | 同步包 HMAC 密钥。生产环境存密文，双方使用同一密钥 |

## site

总控调用 Megafile 接口时使用。这里不保存 Megafile 的数据库地址或密码。业务系统地址在中心库 `sync_sites.db_host`、`db_port`。

| 字段 | 原环境变量名（代码不再读取） | 说明 |
|---|---|---|
| ssoSecret | `SITE_SSO_SECRET` | 与 Megafile `unifiedDiscSso.secretKey` 一致。生产环境存密文。SSO、通知推送、任务暂停/重置共用 |

## search

地址为空表示未接入。

| 字段 | 原环境变量名（代码不再读取） | 说明 |
|---|---|---|
| url | `SEARCH_ES_URL` | OpenSearch 地址 |
| index | `SEARCH_ES_INDEX` | 索引名 |
| username | `SEARCH_ES_USERNAME` | 用户名。不需要认证时留空 |
| password | `SEARCH_ES_PASSWORD` | 密码密文。留空表示不发送认证头 |

## clickhouse

地址为空表示未接入。

| 字段 | 原环境变量名（代码不再读取） | 说明 |
|---|---|---|
| url | `CLICKHOUSE_URL` | ClickHouse 地址 |
| database | `CLICKHOUSE_DATABASE` | 库名 |
| logTable | `CLICKHOUSE_LOG_TABLE` | 日志表名 |
| user | `CLICKHOUSE_USER` | 用户名 |
| password | `CLICKHOUSE_PASSWORD` | 密码密文。留空表示无密码 |

## mail

站点预警等邮件通道。页面不配置 SMTP/From。

| 字段 | 说明 |
|---|---|
| smtp.host | SMTP 主机 |
| smtp.port | SMTP 端口 |
| smtp.secureMode | `ssl` / `starttls` / `plain` |
| smtp.user | 认证账号；IP 白名单免密中继时可空 |
| smtp.password | 认证密码（可密文）；免密时可空 |
| smtp.allowSelfSigned | `true` 时信任自签名证书（仅 Mailpit 等本地测试）；**生产必须 `false`** |
| from.address | 发件人邮箱 |
| from.name | 发件人显示名 |
| dryRun | `true` 时不连 SMTP，只打日志（本地联调） |

## restore

文件夹回迁后台推送。缺省即可。

| 字段 | 说明 |
|---|---|
| folderBatchSize | 同一站点每批文件数，缺省 200，最大 500 |
| folderBatchIntervalSeconds | 同一站点上一批返回后的间隔秒数，缺省 1 |

## 不要写入 config.json

以下配置属于已停用的总控直连站点库，加载器不会读取：

- `SOURCE_DATABASE_URL`
- `SITE_DATABASE_URL`
- `SITE_WORKER_*`
- `SITE_AGENT_CONTROL_*`
- `INGEST_API_KEY_*`
- `ADMIN_TOKEN`
