/**
 * 生产构建。客户端 API 模式只来自 config.json 的 app.apiMode。
 */

const { spawnSync } = require("child_process")
const { mkdirSync, writeFileSync } = require("fs")
const { join } = require("path")
const { readAppConfig } = require("./config/load-config.cjs")

const repoRoot = join(__dirname, "..")
const appConfig = readAppConfig(repoRoot)

console.log(`[build] 来源: ${appConfig.configPath}`)
console.log(`[build] 客户端 API 模式: ${appConfig.app.apiMode}`)

// Next.js 16 默认 Turbopack；本项目用 webpack.DefinePlugin 注入 apiMode，必须显式 --webpack
const result = spawnSync(
  process.platform === "win32" ? "pnpm.cmd" : "pnpm",
  ["exec", "next", "build", "--webpack"],
  {
    cwd: repoRoot,
    env: process.env,
    stdio: "inherit",
    // Windows 上直接 spawn pnpm.cmd 会 EINVAL，必须走 shell
    shell: process.platform === "win32",
  },
)

if (result.status !== 0) {
  process.exit(result.status ?? 1)
}

const stampPath = join(repoRoot, ".next", "BUILD_API_MODE")
mkdirSync(join(repoRoot, ".next"), { recursive: true })
writeFileSync(
  stampPath,
  JSON.stringify(
    {
      nextPublicApiMode: appConfig.app.apiMode,
      envSource: "config.json",
      builtAt: new Date().toISOString(),
    },
    null,
    2,
  ) + "\n",
  "utf8",
)
console.log(`[build] 已写入 ${stampPath}`)
