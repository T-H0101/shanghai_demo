/**
 * 只读取项目根 config.json。
 * 长度大于 50 的密码用 burnTask 目录下的解密程序解密，明文只留在返回值里。
 */

const { existsSync, readFileSync } = require("fs")
const { execFileSync } = require("child_process")
const { dirname, join } = require("path")
const os = require("os")

const PLAINTEXT_MAX = 50

/**
 * 与站点 Megafile decryptExe 相同：
 *   config.burnTask（根目录） + 按操作系统选文件名
 *   Windows_NT -> OfflineLibSerWindows.exe
 *   其它       -> OfflibService
 * 同一程序：短明文加密，长密文解密。
 */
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

function decryptOne(programPath, text) {
  const stdout = execFileSync(programPath, [text], {
    windowsHide: true,
    timeout: 10_000,
    encoding: "utf8",
  })
  const decrypted = String(stdout ?? "").trim()
  if (!decrypted) {
    throw new Error(`解密程序未返回内容: ${programPath}`)
  }
  return decrypted
}

function decryptSecret(value, programPath) {
  const text = String(value ?? "").trim()
  if (!text || !programPath) return text
  if (text.includes("|")) {
    return text.split("|").map((part) => decryptOne(programPath, part.trim())).join("")
  }
  if (text.length <= PLAINTEXT_MAX) return text
  return decryptOne(programPath, text)
}

function programPath(config) {
  return resolveBurnTaskProgram(config.burnTask)
}

function findConfigPath(startDir) {
  let dir = startDir
  for (let i = 0; i < 8; i++) {
    const candidate = join(dir, "config.json")
    if (existsSync(candidate)) return candidate
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return null
}

function readAppConfig(startDir = process.cwd()) {
  const configPath =
    findConfigPath(startDir) ?? findConfigPath(join(__dirname, "..", ".."))
  if (!configPath) {
    throw new Error("未找到 config.json。请复制 config.example.json 为 config.json")
  }

  const config = JSON.parse(readFileSync(configPath, "utf8"))
  const decrypt = (value) => decryptSecret(value, programPath(config))
  const app = config.app ?? {}
  const database = config.database ?? {}
  const password = decrypt(database.password)
  const port = Number(database.port) || 5432
  let databaseUrl = ""
  if (database.host && database.user && database.name && password) {
    databaseUrl = `postgresql://${encodeURIComponent(database.user)}:${encodeURIComponent(password)}@${database.host}:${port}/${database.name}`
  }

  const compose = config.compose ?? {}
  const auth = config.auth ?? {}
  const sync = config.sync ?? {}
  const site = config.site ?? {}
  const search = config.search ?? {}
  const clickhouse = config.clickhouse ?? {}
  const log = config.log ?? {}
  const logLevelRaw = String(log.level ?? "info").trim().toLowerCase()
  const logLevel =
    logLevelRaw === "debug" || logLevelRaw === "error" ? logLevelRaw : "info"

  return {
    configPath,
    app: {
      apiMode: String(app.apiMode ?? "api").trim() || "api",
      publicUrl: String(app.publicUrl ?? "").trim(),
      port: Number(app.port) || 3000,
      bindHost: String(app.bindHost ?? "0.0.0.0").trim() || "0.0.0.0",
    },
    databaseUrl,
    database: {
      host: String(database.host ?? "").trim(),
      port,
      name: String(database.name ?? "").trim(),
      user: String(database.user ?? "").trim(),
      password,
    },
    compose: {
      projectName: String(compose.projectName ?? "").trim(),
      containerName: String(compose.containerName ?? "").trim(),
    },
    auth: {
      mode: String(auth.mode ?? "local").trim() || "local",
      sessionSecret: decrypt(auth.sessionSecret),
      sessionTtlSeconds: Number(auth.sessionTtlSeconds) || 7200,
    },
    sync: {
      packageAuthMode: String(sync.packageAuthMode ?? "strict").trim().toLowerCase() === "dev" ? "dev" : "strict",
      packageSecret: decrypt(sync.packageSecret),
    },
    site: {
      ssoSecret: decrypt(site.ssoSecret),
    },
    search: {
      url: String(search.url ?? "").trim(),
      index: String(search.index ?? "").trim(),
      username: String(search.username ?? "").trim(),
      password: decrypt(search.password),
    },
    clickhouse: {
      url: String(clickhouse.url ?? "").trim(),
      database: String(clickhouse.database ?? "").trim(),
      logTable: String(clickhouse.logTable ?? "").trim(),
      user: String(clickhouse.user ?? "default").trim() || "default",
      password: decrypt(clickhouse.password),
    },
    log: {
      level: logLevel,
      dir: String(log.dir ?? "logs").trim() || "logs",
      console: log.console !== false,
    },
  }
}

module.exports = {
  PLAINTEXT_MAX,
  decryptSecret,
  readAppConfig,
}
