/**
 * 初始化 config.json（替代旧的 pnpm env:init）。
 *
 *   pnpm config:init
 *   pnpm config:init -- --force
 *   pnpm config:init -- --burn-task /opt/megafile/burnTask --public-url http://10.0.0.8:3000
 *
 * - 从 config.example.json 生成 config.json
 * - 数据库名/用户/密码固定：unified_disc_platform / unified / unified123
 * - 自动生成 sessionSecret、packageSecret、ssoSecret
 * - 调用 burnTask 下加解密程序写入密文（明文不落盘）
 *   与站点相同：Windows_NT -> OfflineLibSerWindows.exe，其它 -> OfflibService
 */

const { existsSync, readFileSync, writeFileSync } = require("fs")
const { execFileSync } = require("child_process")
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
    force: false,
    burnTask: "/opt/megafile/burnTask",
    publicUrl: "http://127.0.0.1:3000",
    plain: false,
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === "--force") opts.force = true
    else if (arg === "--plain") opts.plain = true
    else if (arg === "--burn-task") opts.burnTask = argv[++i] ?? ""
    else if (arg === "--public-url") opts.publicUrl = argv[++i] ?? ""
    else if (arg === "--help" || arg === "-h") opts.help = true
    else throw new Error(`未知参数: ${arg}`)
  }
  return opts
}

function printHelp() {
  console.log(`用法:
  node scripts/config/init.cjs [选项]

选项:
  --burn-task <dir>    解密程序目录，默认 /opt/megafile/burnTask
  --public-url <url>   浏览器访问地址，默认 http://127.0.0.1:3000
  --force              已有 config.json 时覆盖并重新生成密钥
  --plain              不调用加密程序，明文写入（仅排障）
`)
}

function randomText(bytes) {
  return randomBytes(bytes).toString("hex")
}

function mask(value) {
  const text = String(value ?? "")
  if (text.length <= 8) return "****"
  return `${text.slice(0, 4)}...${text.slice(-2)}`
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
  if (!exe) return plain
  const parts = []
  for (let i = 0; i < plain.length; i += 50) {
    parts.push(encryptPiece(exe, plain.slice(i, i + 50)))
  }
  return parts.join("|")
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    printHelp()
    return
  }

  const examplePath = join(repoRoot, "config.example.json")
  const configPath = join(repoRoot, "config.json")
  if (!existsSync(examplePath)) {
    throw new Error(`缺少模板: ${examplePath}`)
  }
  if (existsSync(configPath) && !opts.force) {
    console.log(`[config:init] 已有 ${configPath}`)
    console.log("[config:init] 如需重建: pnpm config:init -- --force")
    return
  }

  const exe = resolveBurnTaskProgram(opts.burnTask)
  let encryptExe = ""
  if (opts.plain) {
    console.log("[config:init] --plain：密码和密钥以明文写入")
  } else if (!exe || !existsSync(exe)) {
    throw new Error(
      `未找到加解密程序: ${exe || "(空路径)"}\n` +
        `请确认 burnTask 下有 OfflineLibSerWindows.exe（Windows）或 OfflibService（Linux）\n` +
        `或临时用: pnpm config:init -- --plain`,
    )
  } else {
    encryptExe = exe
    console.log(`[config:init] 加解密程序: ${exe}`)
  }

  const sessionSecret = randomText(16)
  const packageSecret = randomText(16)
  const ssoSecret = randomText(32)

  const example = JSON.parse(readFileSync(examplePath, "utf8"))
  const config = {
    ...example,
    burnTask: opts.burnTask,
    app: {
      ...(example.app || {}),
      apiMode: "api",
      publicUrl: opts.publicUrl,
      port: APP_PORT,
      bindHost: "0.0.0.0",
    },
    database: {
      ...(example.database || {}),
      host: "localhost",
      port: DB_PORT,
      name: DB_NAME,
      user: DB_USER,
      password: encryptPlain(encryptExe, DB_PASSWORD),
    },
    compose: {
      projectName: "unified-disc-platform",
      containerName: "unified_disc_postgres",
    },
    auth: {
      ...(example.auth || {}),
      mode: "local",
      sessionSecret: encryptPlain(encryptExe, sessionSecret),
      sessionTtlSeconds: 7200,
    },
    sync: {
      ...(example.sync || {}),
      packageAuthMode: "strict",
      packageSecret: encryptPlain(encryptExe, packageSecret),
    },
    site: {
      ...(example.site || {}),
      ssoSecret: encryptPlain(encryptExe, ssoSecret),
    },
    search: {
      ...(example.search || {}),
      url: "",
      index: "disc_file_index",
      username: "",
      password: "",
    },
    clickhouse: {
      ...(example.clickhouse || {}),
      url: "",
      database: "unified_logs",
      logTable: "task_logs_dev",
      user: "default",
      password: "",
    },
    log: {
      ...(example.log || {}),
      level: String(example.log?.level ?? "info"),
      dir: String(example.log?.dir ?? "logs"),
      console: example.log?.console !== false,
    },
  }

  writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n", "utf8")

  console.log(`[config:init] 已写入 ${configPath}`)
  console.log(`[config:init] burnTask=${opts.burnTask}`)
  console.log(`[config:init] publicUrl=${opts.publicUrl}`)
  console.log(`[config:init] database=${DB_NAME} user=${DB_USER} password=${DB_PASSWORD}`)
  console.log(`[config:init] sessionSecret(明文脱敏)=${mask(sessionSecret)}`)
  console.log(`[config:init] packageSecret(明文脱敏)=${mask(packageSecret)}`)
  console.log(`[config:init] ssoSecret(明文脱敏)=${mask(ssoSecret)}`)
  console.log("[config:init] 密码和密钥已按加密程序写入密文（--plain 除外），明文未落盘")
  console.log("")
  console.log("请与站点核对:")
  console.log("  sync.packageSecret  <->  Megafile syncDB/config.json syncPackageSecret")
  console.log("  site.ssoSecret      <->  Megafile unifiedDiscSso.secretKey（64 hex）")
  console.log("需要时再改 app.publicUrl / search.url")
}

try {
  main()
} catch (error) {
  console.error(`[config:init] ${error instanceof Error ? error.message : error}`)
  process.exit(1)
}
