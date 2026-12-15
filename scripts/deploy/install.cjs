/**
 * 一键安装总控。
 *
 * 准备：代码、Node/pnpm、Docker、postgres:17 镜像（或 images/postgres17.tar）。
 * OpenSearch 不在本脚本内启动，检索地址留空，需人工部署后再写入 config.json。
 *
 * 用法:
 *   pnpm install:center -- --burn-task D:/opt/megafile/burnTask --public-url http://127.0.0.1:3000
 *   pnpm install:center -- --burn-task /opt/megafile/burnTask --no-start
 *
 * 已有 config.json 时不覆盖。加 --force 会重新生成登录、同步和 SSO 密钥。
 * 数据库密码固定为 unified123，与原先 .env.example 一致。
 */

const { existsSync, writeFileSync, readFileSync } = require("fs")
const { execFileSync, spawnSync } = require("child_process")
const { join } = require("path")
const { randomBytes } = require("crypto")

const os = require("os")

function resolveBurnTaskProgram(burnTaskRoot) {
  const root = String(burnTaskRoot ?? "").trim()
  if (!root) return ""
  let fileName
  if (os.type() === "Windows_NT") {
    fileName = "OfflineLibSerWindows.exe"
  } else {
    fileName = "OfflibService"
  }
  return join(root, fileName)
}
const DB_NAME = "unified_disc_platform"
const DB_USER = "unified"
const DB_PASSWORD = "unified123"
const DB_PORT = 5432
const APP_PORT = 3000
const repoRoot = join(__dirname, "..", "..")

function parseArgs(argv) {
  const opts = {
    burnTask: "",
    publicUrl: "http://127.0.0.1:3000",
    force: false,
    noStart: false,
    skipBuild: false,
    pgTar: "",
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === "--force") opts.force = true
    else if (arg === "--no-start") opts.noStart = true
    else if (arg === "--skip-build") opts.skipBuild = true
    else if (arg === "--burn-task") opts.burnTask = argv[++i] ?? ""
    else if (arg === "--public-url") opts.publicUrl = argv[++i] ?? ""
    else if (arg === "--pg-tar") opts.pgTar = argv[++i] ?? ""
    else if (arg === "--help" || arg === "-h") opts.help = true
    else throw new Error(`未知参数: ${arg}`)
  }
  return opts
}

function printHelp() {
  console.log(`用法:
  node scripts/deploy/install.cjs --burn-task <解密程序目录> [选项]

选项:
  --public-url <url>   浏览器访问地址，默认 http://127.0.0.1:3000
  --pg-tar <file>      本地 postgres:17 镜像包，默认 images/postgres17.tar
  --force              已有 config.json 时重新生成并覆盖
  --skip-build         不执行 pnpm build
  --no-start           安装完成后不启动总控
`)
}

function randomText(bytes) {
  return randomBytes(bytes).toString("hex")
}

function encryptPiece(exe, piece) {
  const cipher = execFileSync(exe, [piece], {
    encoding: "utf8",
    windowsHide: true,
    timeout: 10_000,
  }).trim()
  if (!cipher || cipher.length <= 50) {
    throw new Error("加密程序没有返回可用密文")
  }
  const back = execFileSync(exe, [cipher], {
    encoding: "utf8",
    windowsHide: true,
    timeout: 10_000,
  }).trim()
  if (back !== piece) {
    throw new Error("加密结果无法用同一程序解回原文")
  }
  return cipher
}

function encryptPlain(exe, plain) {
  const parts = []
  for (let i = 0; i < plain.length; i += 50) {
    parts.push(encryptPiece(exe, plain.slice(i, i + 50)))
  }
  return parts.join("|")
}

function writeConfig(opts, exe) {
  const configPath = join(repoRoot, "config.json")
  if (existsSync(configPath) && !opts.force) {
    console.log("[install] 已有 config.json，不重新生成密码")
    return JSON.parse(readFileSync(configPath, "utf8"))
  }
  if (!opts.burnTask) {
    throw new Error("首次安装必须提供 --burn-task，例如 /opt/megafile/burnTask")
  }
  if (!existsSync(exe)) {
    throw new Error(`未找到解密程序: ${exe}`)
  }

  const sessionSecret = randomText(16)
  const packageSecret = randomText(16)
  const ssoSecret = randomText(32)

  const config = {
    burnTask: opts.burnTask,
    app: {
      apiMode: "api",
      publicUrl: opts.publicUrl,
      port: APP_PORT,
      bindHost: "0.0.0.0",
    },
    database: {
      host: "localhost",
      port: DB_PORT,
      name: DB_NAME,
      user: DB_USER,
      password: encryptPlain(exe, DB_PASSWORD),
    },
    compose: {
      projectName: "unified-disc-platform",
      containerName: "unified_disc_postgres",
    },
    auth: {
      mode: "local",
      sessionSecret: encryptPlain(exe, sessionSecret),
      sessionTtlSeconds: 7200,
    },
    sync: {
      packageAuthMode: "strict",
      packageSecret: encryptPlain(exe, packageSecret),
    },
    site: {
      ssoSecret: encryptPlain(exe, ssoSecret),
    },
    search: {
      url: "",
      index: "disc_file_index",
      username: "",
      password: "",
    },
    clickhouse: {
      url: "",
      database: "unified_logs",
      logTable: "task_logs_dev",
      user: "default",
      password: "",
    },
    log: {
      level: "info",
      dir: "logs",
      console: true,
    },
  }
  writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n", "utf8")
  console.log("[install] 已写入 config.json（密码和密钥为密文，明文未落盘）")
  console.log(`[install] database=${DB_NAME} user=${DB_USER} password=${DB_PASSWORD} port=${DB_PORT}`)
  if (opts.force) {
    console.log("[install] --force 已重新生成登录、同步和 SSO 密钥。数据库密码未变")
  }
  return config
}

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: repoRoot,
    stdio: "inherit",
    env: process.env,
  })
  if (result.error) {
    throw new Error(`无法执行 ${command}: ${result.error.message}`)
  }
  if (result.status !== 0) {
    throw new Error(`${command} 退出码 ${result.status}`)
  }
}

function ensurePostgresImage(pgTar) {
  const inspect = spawnSync("docker", ["image", "inspect", "postgres:17"], { stdio: "ignore" })
  if (inspect.status === 0) {
    console.log("[install] 已有镜像 postgres:17")
    return
  }
  const candidates = [
    pgTar,
    join(repoRoot, "images", "postgres17.tar"),
    join(repoRoot, "..", "images", "postgres17.tar"),
  ].filter(Boolean)
  const tar = candidates.find((file) => existsSync(file))
  if (!tar) {
    throw new Error("没有 postgres:17 镜像，也没有 images/postgres17.tar。可用 --pg-tar 指定镜像包")
  }
  console.log(`[install] docker load ${tar}`)
  run("docker", ["load", "-i", tar])
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    printHelp()
    return
  }

  const burnTask = opts.burnTask || "/opt/megafile/burnTask"
  opts.burnTask = burnTask
  const exe = resolveBurnTaskProgram(burnTask)
  writeConfig(opts, exe)

  ensurePostgresImage(opts.pgTar)
  console.log("[install] 启动 PostgreSQL")
  run(process.execPath, [
    join(repoRoot, "scripts", "config", "with-config.cjs"),
    "docker",
    "compose",
    "up",
    "-d",
    "--wait",
    "--wait-timeout",
    "60",
    "postgres",
  ])

  console.log("[install] 初始化中心库")
  run(process.execPath, [
    join(repoRoot, "scripts", "config", "with-config.cjs"),
    "bash",
    join(repoRoot, "databases", "sprint-2b0", "init-docker.sh"),
  ])

  const standalone = join(repoRoot, ".next", "standalone", "server.js")
  if (!opts.skipBuild && !existsSync(standalone)) {
    if (!existsSync(join(repoRoot, "node_modules"))) {
      console.log("[install] pnpm install")
      run(process.platform === "win32" ? "pnpm.cmd" : "pnpm", ["install"])
    }
    console.log("[install] pnpm build")
    run(process.platform === "win32" ? "pnpm.cmd" : "pnpm", ["build"])
  }

  console.log("[install] OpenSearch 未启动。人工部署后，把地址写入 config.json 的 search.url")
  if (opts.noStart) {
    console.log("[install] 完成。启动命令: pnpm start")
    return
  }
  console.log("[install] 启动总控")
  run(process.platform === "win32" ? "pnpm.cmd" : "pnpm", ["start"])
}

try {
  main()
} catch (error) {
  console.error(`[install] ${error instanceof Error ? error.message : error}`)
  process.exit(1)
}
