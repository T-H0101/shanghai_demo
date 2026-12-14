# 总控离线部署说明（Linux x86_64）

适用包：`药明康德离线部署包/unified_setup`（或同结构交付包）。  
配置以 `config.json` 为准（不再使用 `.env.local`）。  
PostgreSQL 用 Docker；总控应用用 systemd。

> 交付压缩包请用 **`.tar.gz`**（Linux 上打）。不要用 zip 经 Windows 解压再重打 `node_modules`，会破坏 pnpm 软链。

---

## 0. 包内目录（对照）

解压后常见结构：

```text
unified_setup/
  unified/                 # 源码 + tools +（建议含完整）node_modules
  docker/x86/              # Docker 静态包 + compose 插件
    docker-27.5.1.tgz
    docker-compose-linux-x86_64
  images/postgres17.tar    # postgres:17 离线镜像
  burnTask/                # 含 OfflibService、libstdc++.so.6.0.28
  应用部署.txt
  docker-runc问题处理.txt
  离线部署说明（可与本文同步）
```

下文假定交付包解压在 `/tmp/unified_setup`，最终应用目录为 `/opt/unified`。按现场路径替换即可。

---

## 1. 安装 Docker（离线静态包）

### 1.1 是否需要装

```bash
uname -m          # 应为 x86_64
docker version
docker compose version
```

两条都能正常输出版本 → 跳到「导入镜像」。  
没有或不可用 → 继续。

### 1.2 安装 Engine + Compose

```bash
cd /tmp
tar -xzf /tmp/unified_setup/docker/x86/docker-27.5.1.tgz
sudo cp /tmp/docker/* /usr/bin/
sudo chmod +x /usr/bin/docker /usr/bin/dockerd /usr/bin/containerd /usr/bin/runc

# 覆盖可能存在的旧 runc（麒麟等常见 1.0.0-rc3）
sudo cp /tmp/docker/runc /usr/bin/runc
sudo cp /tmp/docker/runc /usr/local/bin/runc 2>/dev/null || true
sudo chmod +x /usr/bin/runc /usr/local/bin/runc 2>/dev/null || true
runc --version    # 应为 1.1.x / 1.2.x，不能是 1.0.0-rc3

sudo mkdir -p /usr/libexec/docker/cli-plugins
sudo cp /tmp/unified_setup/docker/x86/docker-compose-linux-x86_64 \
  /usr/libexec/docker/cli-plugins/docker-compose
sudo chmod +x /usr/libexec/docker/cli-plugins/docker-compose
```

### 1.3 写 systemd 与 daemon.json（可用 vi）

```bash
sudo groupadd docker 2>/dev/null || true
sudo vi /etc/systemd/system/docker.service
```

写入：

```ini
[Unit]
Description=Docker Application Container Engine
After=network-online.target
Wants=network-online.target

[Service]
Type=notify
ExecStart=/usr/bin/dockerd
ExecReload=/bin/kill -s HUP $MAINPID
Restart=always
RestartSec=2
Delegate=yes
KillMode=process
OOMScoreAdjust=-500

[Install]
WantedBy=multi-user.target
```

```bash
sudo mkdir -p /etc/docker
sudo vi /etc/docker/daemon.json
```

离线机写入（不要配外网 registry-mirrors）：

```json
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "100m",
    "max-file": "3"
  }
}
```

启动：

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now docker
docker version
docker compose version
```

### 1.4 导入 Postgres 镜像并验证

```bash
docker load -i /tmp/unified_setup/images/postgres17.tar
docker images | grep postgres
docker run --rm postgres:17 echo ok
# 应输出 ok
```

若 `docker run` 报 `permission denied` / OCI runtime，见包内 `docker-runc问题处理.txt`：用静态包内 `runc` 覆盖 `/usr/bin` 与 `/usr/local/bin` 后 `systemctl restart docker` 再测。

---

## 2. 放置 burnTask 与应用目录

```bash
# burnTask（加解密程序路径需与 config:init 一致）
sudo mkdir -p /opt/megafile
sudo cp -a /tmp/unified_setup/burnTask /opt/megafile/burnTask
sudo chmod +x /opt/megafile/burnTask/OfflibService

# 应用
sudo mkdir -p /opt
sudo cp -a /tmp/unified_setup/unified /opt/unified

# tools 可执行位（经 Windows 中转后常丢失）
sudo chmod +x /opt/unified/tools/pnpm /opt/unified/tools/node/bin/node
```

### 2.1 PATH（必须）

```bash
sudo tee /etc/profile.d/unified-tools.sh >/dev/null <<'EOF'
export PATH="/opt/unified/tools:/opt/unified/tools/node/bin:$PATH"
EOF
sudo chmod 644 /etc/profile.d/unified-tools.sh
source /etc/profile.d/unified-tools.sh

hash -r
which node
which pnpm
node --version
pnpm --version
```

离线机可跳过 `pnpm config set registry ...`。

### 2.2 node_modules 软链说明（重要）

pnpm 的 `node_modules` 含大量软链。若经 Windows zip/资源管理器拷贝，软链易断，后续会出现：

- build：`Can't resolve 'readable-stream/passthrough'`
- 类型检查异常
- 启动：`Cannot find module '@swc/helpers/...'`

**正确做法**：在联网 Linux 准备机上确认软链后打 tar：

```bash
# 准备机
cd /opt/unified
ls -la node_modules/.pnpm/node_modules/lazystream
# 应类似: lazystream -> ../lazystream@1.0.1/node_modules/lazystream

tar -czf /tmp/node_modules-linux-x86.tar.gz node_modules
# 不要使用 tar -h（会展开软链）
```

离线机替换：

```bash
cd /opt/unified
rm -rf node_modules
tar -xzf /path/to/node_modules-linux-x86.tar.gz
ls -la node_modules/.pnpm/node_modules/lazystream   # 仍应为软链
```

整份 `.tar.gz` 经 Windows 时只作文件搬运，**不要在 Windows 上解压再重打**。

---

## 3. burnTask 加密报错处理（GLIBCXX）

### 3.1 现象

```text
/opt/megafile/burnTask/OfflibService: /lib64/libstdc++.so.6: version `GLIBCXX_3.4.26' not found
[config:init] Command failed: ... OfflibService ...
```

原因：系统自带的 `libstdc++` 过旧；`OfflibService` 需要较新的 GLIBCXX。  
包内已带：`/opt/megafile/burnTask/libstdc++.so.6.0.28`。

### 3.2 处理

```bash
cd /opt/megafile/burnTask
ln -sf libstdc++.so.6.0.28 libstdc++.so.6

# 自测（在 burnTask 目录，或写全路径）
LD_LIBRARY_PATH=/opt/megafile/burnTask:$LD_LIBRARY_PATH \
  /opt/megafile/burnTask/OfflibService unified123
# 应输出一长串密文

# 当前会话建议 export，供 config:init / 启动解密使用
export LD_LIBRARY_PATH=/opt/megafile/burnTask:$LD_LIBRARY_PATH
```

说明：

- `libstdc++` 在 **burnTask 目录**，不在 `/opt/unified`。
- 仅做软链、未 `export` 时，若程序带 `$ORIGIN` 也可能跑通 `config:init`；为稳妥，会话与 systemd 都建议带上 `LD_LIBRARY_PATH`。

---

## 4. 初始化配置

```bash
cd /opt/unified
export LD_LIBRARY_PATH=/opt/megafile/burnTask:$LD_LIBRARY_PATH
source /etc/profile.d/unified-tools.sh

pnpm config:init --burn-task /opt/megafile/burnTask --public-url http://服务器IP:3000
```

自动写入（密文）：

- 库：`unified_disc_platform` / 用户 `unified` / 密码 `unified123`（加密）
- `auth.sessionSecret` / `sync.packageSecret` / `site.ssoSecret`（随机生成并加密）

请核对：

```bash
vi /opt/unified/config.json
# app.publicUrl 必须是浏览器可访问地址（不要 0.0.0.0；IP 勿写错）
# search.url 按现场 OpenSearch 填写（若启用）
# packageSecret / ssoSecret 需与站点 Megafile 配置一致时可改后重新加密
```

---

## 5. 数据库与构建

```bash
cd /opt/unified
export LD_LIBRARY_PATH=/opt/megafile/burnTask:$LD_LIBRARY_PATH
source /etc/profile.d/unified-tools.sh

# 依赖已随包带齐时，install 应很快结束
pnpm install

pnpm db:up
pnpm db:init
# 需要清空数据卷重建时: pnpm db:down:volumes 后再 db:up / db:init

pnpm build
```

### 5.1 build 类型检查失败（可选临时处理）

若 webpack 已通过，仅 TypeScript 报类似 `SelectTrigger` / `children` 类型错误，且确认是离线 `node_modules` 类型解析异常，可临时改 `next.config.mjs`：

```js
typescript: {
  ignoreBuildErrors: true,
},
```

再执行 `pnpm build`。有完整软链的 `node_modules` 后建议改回 `false`。

### 5.2 启动缺 `@swc/helpers`（standalone 漏拷）

```text
Error: Cannot find module '@swc/helpers/_/_interop_require_default'
```

从仓库 `node_modules` 补进 standalone：

```bash
cd /opt/unified
mkdir -p .next/standalone/node_modules/@swc
if [ -d node_modules/@swc/helpers ]; then
  cp -a node_modules/@swc/helpers .next/standalone/node_modules/@swc/
else
  SRC=$(ls -d node_modules/.pnpm/@swc+helpers@*/node_modules/@swc/helpers | head -n1)
  cp -a "$SRC" .next/standalone/node_modules/@swc/
fi
```

根因仍是软链不完整时，优先替换为准备机打的 `node_modules-linux-x86.tar.gz` 后重新 `pnpm build`。

---

## 6. 试跑与 systemd

```bash
cd /opt/unified
export LD_LIBRARY_PATH=/opt/megafile/burnTask:$LD_LIBRARY_PATH

node /opt/unified/scripts/start-standalone.cjs
# 浏览器访问 http://服务器IP:3000
# Ctrl+C 停掉后再装服务
```

```bash
sudo cp /opt/unified/unified.service /etc/systemd/system/
sudo vi /etc/systemd/system/unified.service
```

在 `[Service]` 中建议增加：

```ini
Environment=LD_LIBRARY_PATH=/opt/megafile/burnTask
```

（若 unit 里已有 `Environment=`，合并为同一段或再加一行，以实际 unit 为准。）

```bash
sudo systemctl daemon-reload
sudo systemctl enable unified
sudo systemctl start unified
sudo systemctl status unified
journalctl -u unified -f
```

---

## 7. 密钥核对（与站点）

```bash
grep packageSecret /opt/unified/config.json
grep syncPackageSecret /opt/megafile/MultimediumCentral/syncDB/config.json
grep ssoSecret /opt/unified/config.json
grep secretKey /opt/megafile/MultimediumCentral/config.json
```

密文需用同一 `OfflibService`（及相同 `LD_LIBRARY_PATH`）理解后比对，或按现场约定保持一致。

---

## 8. 流程速查

| 顺序 | 步骤 |
|------|------|
| 1 | 解压交付包（推荐 tar.gz） |
| 2 | 安装 Docker 静态包 + Compose；覆盖旧 runc |
| 3 | `docker load` postgres17.tar；`docker run --rm postgres:17 echo ok` |
| 4 | 放置 burnTask、unified；PATH；chmod |
| 5 | burnTask：`libstdc++.so.6` 软链 + `LD_LIBRARY_PATH` |
| 6 | `pnpm config:init` |
| 7 | 确认 `node_modules` 软链完好（否则换 tar 包） |
| 8 | `pnpm install` → `db:up` → `db:init` → `pnpm build` |
| 9 | `start-standalone` 试跑 → systemd（含 LD_LIBRARY_PATH） |

---

## 9. 常见问题

| 现象 | 处理 |
|------|------|
| `bash: /bin/runc: Permission denied` | `chmod +x`；`file runc` 看架构是否 x86_64；分区是否 noexec |
| 容器 permission denied | 换静态包内 runc，见 `docker-runc问题处理.txt` |
| OfflibService GLIBCXX_3.4.26 | burnTask 内软链 libstdc++ + LD_LIBRARY_PATH |
| `./OfflibService: No such file` | 当前目录不对；用 `/opt/megafile/burnTask/OfflibService` |
| readable-stream / @swc/helpers | 用 Linux `tar.gz` 重装完整 `node_modules` 后 rebuild |
| publicUrl 打不开 | `config.json` 中 IP/域名写错或写成 `0.0.0.0` |

---

## 10. 相关文档

- 在线部署步骤：`D:\项目记录\19-光盘库管理平台（总控平台）\部署\部署unified.txt`
- 仓库部署入口：`docs/operations/deployment.md`
- runc 专项：交付包内 `docker-runc问题处理.txt`
