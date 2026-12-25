/**
 * 总控运行时配置。只读取 config.json，不读取环境变量。
 * 读取规则与 scripts/config/load-config.cjs 保持一致。
 */

import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { type as osType } from "node:os"
import { dirname, join } from "node:path"

const PLAINTEXT_MAX = 50

/**
 * 与站点 Megafile decryptExe 相同：
 *   config.burnTask（根目录） + 按操作系统选文件名
 *   Windows_NT -> OfflineLibSerWindows.exe
 *   其它       -> OfflibService
 */
function resolveBurnTaskProgram(burnTaskRoot: string): string {
  const root = String(burnTaskRoot ?? "").trim()
  if (!root) return ""
  let fileName: string
  if (osType() === "Windows_NT") {
    fileName = "OfflineLibSerWindows.exe"
  } else {
    fileName = "OfflibService"
  }
  return join(root, fileName)
}

export interface AppConfig {
  configPath: string
  app: {
    apiMode: string
    publicUrl: string
    port: number
    bindHost: string
  }
  databaseUrl: string
  database: {
    host: string
    port: number
    name: string
    user: string
    password: string
  }
  compose: {
    projectName: string
    containerName: string
  }
  auth: {
    mode: string
    sessionSecret: string
    sessionTtlSeconds: number
  }
  sync: {
    packageAuthMode: "strict" | "dev"
    packageSecret: string
  }
  site: {
    ssoSecret: string
  }
  search: {
    url: string
    index: string
    username: string
    password: string
  }
  clickhouse: {
    url: string
    database: string
    logTable: string
    user: string
    password: string
  }
  /** 运行日志：文件落盘；dir 相对 config.json 所在目录或绝对路径 */
  log: {
    level: "debug" | "info" | "error"
    dir: string
    console: boolean
  }
  /**
   * 任务文件报表导出
   * - rowsPerFile：每个 CSV 最大行数；缺省 100000。总行数未超过则直接下 CSV，超过则分片后打 zip
   * - dir：后台产物目录（相对 config.json 所在目录或绝对路径）
   * - retainDays：完成/失败产物保留天数；缺省 30。queued/running 永不删
   */
  export: {
    taskFiles: {
      rowsPerFile: number
      dir: string
      retainDays: number
    }
  }
  /**
   * 文件夹回迁后台推送
   * - folderBatchSize：同站每批文件数，缺省 200
   * - folderBatchIntervalSeconds：同一站点上一批返回后的间隔秒数，缺省 1
   */
  restore: {
    folderBatchSize: number
    folderBatchIntervalSeconds: number
  }
  /**
   * 邮件通道（站点预警提醒等）
   * - smtp：主机/端口/加密/账号密码（免密中继时 user/password 可空）
   * - from：发件人地址与显示名
   * - dryRun：true 时不连 SMTP，仅记日志并写台账（本地联调）
   */
  mail: {
    smtp: {
      host: string
      port: number
      secureMode: "ssl" | "starttls" | "plain"
      user: string
      password: string
      /** 仅测试：允许自签名证书；生产必须 false */
      allowSelfSigned: boolean
    }
    from: {
      address: string
      name: string
    }
    dryRun: boolean
  }
}

function decryptOne(programPath: string, text: string): string {
  const stdout = execFileSync(programPath, [text], {
    windowsHide: true,
    timeout: 10_000,
    encoding: "utf8",
  })
  const decrypted = String(stdout ?? "").trim()
  if (!decrypted) throw new Error(`解密程序未返回内容: ${programPath}`)
  return decrypted
}

function decryptSecret(value: unknown, programPath: string): string {
  const text = String(value ?? "").trim()
  if (!text || !programPath) return text
  if (text.includes("|")) {
    return text.split("|").map((part) => decryptOne(programPath, part.trim())).join("")
  }
  if (text.length <= PLAINTEXT_MAX) return text
  return decryptOne(programPath, text)
}

function findConfigPath(startDir: string): string | null {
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

export function readAppConfig(startDir = process.cwd()): AppConfig {
  const configPath = findConfigPath(startDir)
  if (!configPath) {
    throw new Error("未找到 config.json。请复制 config.example.json 为 config.json")
  }

  const config = JSON.parse(readFileSync(configPath, "utf8")) as {
    burnTask?: string
    app?: { apiMode?: string; publicUrl?: string; port?: number; bindHost?: string }
    database?: { host?: string; port?: number; name?: string; user?: string; password?: string }
    compose?: { projectName?: string; containerName?: string }
    auth?: { mode?: string; sessionSecret?: string; sessionTtlSeconds?: number }
    sync?: { packageAuthMode?: string; packageSecret?: string }
    site?: { ssoSecret?: string }
    search?: { url?: string; index?: string; username?: string; password?: string }
    clickhouse?: { url?: string; database?: string; logTable?: string; user?: string; password?: string }
    log?: { level?: string; dir?: string; console?: boolean }
    export?: {
      taskFiles?: { rowsPerFile?: number; dir?: string; retainDays?: number }
    }
    mail?: {
      smtp?: {
        host?: string
        port?: number
        secureMode?: string
        user?: string
        password?: string
        allowSelfSigned?: boolean
      }
      from?: { address?: string; name?: string }
      dryRun?: boolean
    }
    restore?: {
      folderBatchSize?: number
      folderBatchIntervalSeconds?: number
    }
  }
  const program = resolveBurnTaskProgram(String(config.burnTask ?? ""))
  const decrypt = (value: unknown) => decryptSecret(value, program)

  const logLevelRaw = String(config.log?.level ?? "info").trim().toLowerCase()
  const logLevel =
    logLevelRaw === "debug" || logLevelRaw === "error" ? logLevelRaw : "info"

  const database = config.database ?? {}
  const password = decrypt(database.password)
  const port = Number(database.port) || 5432
  const host = String(database.host ?? "").trim()
  const name = String(database.name ?? "").trim()
  const user = String(database.user ?? "").trim()
  const databaseUrl =
    host && user && name && password
      ? `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${name}`
      : ""

  return {
    configPath,
    app: {
      apiMode: String(config.app?.apiMode ?? "api").trim() || "api",
      publicUrl: String(config.app?.publicUrl ?? "").trim(),
      port: Number(config.app?.port) || 3000,
      bindHost: String(config.app?.bindHost ?? "0.0.0.0").trim() || "0.0.0.0",
    },
    databaseUrl,
    database: { host, port, name, user, password },
    compose: {
      projectName: String(config.compose?.projectName ?? "").trim(),
      containerName: String(config.compose?.containerName ?? "").trim(),
    },
    auth: {
      mode: String(config.auth?.mode ?? "local").trim() || "local",
      sessionSecret: decrypt(config.auth?.sessionSecret),
      sessionTtlSeconds: Number(config.auth?.sessionTtlSeconds) || 7200,
    },
    sync: {
      packageAuthMode:
        String(config.sync?.packageAuthMode ?? "strict").trim().toLowerCase() === "dev"
          ? "dev"
          : "strict",
      packageSecret: decrypt(config.sync?.packageSecret),
    },
    site: { ssoSecret: decrypt(config.site?.ssoSecret) },
    search: {
      url: String(config.search?.url ?? "").trim(),
      index: String(config.search?.index ?? "").trim(),
      username: String(config.search?.username ?? "").trim(),
      password: decrypt(config.search?.password),
    },
    clickhouse: {
      url: String(config.clickhouse?.url ?? "").trim(),
      database: String(config.clickhouse?.database ?? "").trim(),
      logTable: String(config.clickhouse?.logTable ?? "").trim(),
      user: String(config.clickhouse?.user ?? "default").trim() || "default",
      password: decrypt(config.clickhouse?.password),
    },
    log: {
      level: logLevel,
      dir: String(config.log?.dir ?? "logs").trim() || "logs",
      console: config.log?.console !== false,
    },
    export: {
      taskFiles: {
        rowsPerFile: (() => {
          const n = Number(config.export?.taskFiles?.rowsPerFile)
          if (Number.isFinite(n) && n >= 1) return Math.floor(n)
          return 100_000
        })(),
        dir:
          String(config.export?.taskFiles?.dir ?? "data/export-jobs").trim() ||
          "data/export-jobs",
        retainDays: (() => {
          const n = Number(config.export?.taskFiles?.retainDays)
          if (Number.isFinite(n) && n >= 1) return Math.floor(n)
          return 30
        })(),
      },
    },
    mail: (() => {
      const modeRaw = String(config.mail?.smtp?.secureMode ?? "starttls")
        .trim()
        .toLowerCase()
      const secureMode =
        modeRaw === "ssl" || modeRaw === "plain" ? modeRaw : "starttls"
      const portNum = Number(config.mail?.smtp?.port)
      return {
        smtp: {
          host: String(config.mail?.smtp?.host ?? "").trim(),
          port: Number.isFinite(portNum) && portNum >= 1 ? Math.floor(portNum) : 0,
          secureMode: secureMode as "ssl" | "starttls" | "plain",
          user: String(config.mail?.smtp?.user ?? "").trim(),
          password: decrypt(config.mail?.smtp?.password),
          allowSelfSigned: config.mail?.smtp?.allowSelfSigned === true,
        },
        from: {
          address: String(config.mail?.from?.address ?? "").trim(),
          name: String(config.mail?.from?.name ?? "").trim(),
        },
        dryRun: config.mail?.dryRun === true,
      }
    })(),
    restore: {
      folderBatchSize: (() => {
        const n = Number(config.restore?.folderBatchSize)
        if (Number.isFinite(n) && n >= 1) return Math.min(Math.floor(n), 500)
        return 200
      })(),
      folderBatchIntervalSeconds: (() => {
        const n = Number(config.restore?.folderBatchIntervalSeconds)
        if (Number.isFinite(n) && n >= 0) return Math.floor(n)
        return 1
      })(),
    },
  }
}

let cached: AppConfig | null = null

export function getAppConfig(): AppConfig {
  if (!cached) cached = readAppConfig(process.cwd())
  return cached
}
