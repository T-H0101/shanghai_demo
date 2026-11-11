/**
 * 从 config.json 取出 Docker 启动所需字段，再执行后续命令。
 * 用法: node scripts/config/with-config.cjs docker compose up -d postgres
 */

const { spawnSync } = require("child_process")
const { join } = require("path")
const { readAppConfig } = require("./load-config.cjs")

const repoRoot = join(__dirname, "..", "..")
const config = readAppConfig(repoRoot)
const [command, ...args] = process.argv.slice(2)
if (!command) {
  console.error("[config] 缺少要执行的命令")
  process.exit(1)
}

const env = { ...process.env }
if (config.database.password) env.POSTGRES_PASSWORD = config.database.password
if (config.database.port) env.POSTGRES_PORT = String(config.database.port)
if (config.compose.projectName) env.COMPOSE_PROJECT_NAME = config.compose.projectName
if (config.compose.containerName) env.POSTGRES_CONTAINER_NAME = config.compose.containerName

const result = spawnSync(command, args, {
  cwd: repoRoot,
  env,
  stdio: "inherit",
})

if (result.error) {
  console.error(`[config] 无法执行 ${command}: ${result.error.message}`)
  process.exit(1)
}

process.exit(result.status ?? 1)
