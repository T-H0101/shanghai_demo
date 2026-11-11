/**
 * 无 bash 时用 Node 启动 standalone。监听地址和校验只读 config.json。
 *
 * 用法:
 *   node scripts/start-standalone.cjs
 *   ./node/node scripts/start-standalone.cjs
 */

const { existsSync, cpSync, rmSync, mkdirSync } = require('fs')
const { spawn } = require('child_process')
const { join } = require('path')
const { readAppConfig } = require('./config/load-config.cjs')

const repoRoot = join(__dirname, '..')
const standaloneDir = join(repoRoot, '.next', 'standalone')
const serverJs = join(standaloneDir, 'server.js')

function prepareAssets() {
  const staticSrc = join(repoRoot, '.next', 'static')
  const staticDest = join(standaloneDir, '.next', 'static')
  const publicSrc = join(repoRoot, 'public')
  const publicDest = join(standaloneDir, 'public')
  if (!existsSync(staticSrc)) {
    console.error('[start-standalone] 缺少 .next/static，请先 pnpm build')
    process.exit(1)
  }
  mkdirSync(join(standaloneDir, '.next'), { recursive: true })
  rmSync(staticDest, { recursive: true, force: true })
  cpSync(staticSrc, staticDest, { recursive: true })
  if (existsSync(publicSrc)) {
    rmSync(publicDest, { recursive: true, force: true })
    cpSync(publicSrc, publicDest, { recursive: true })
  }
  console.log('[start-standalone] 已同步 static / public 到 standalone 目录')
}

if (!existsSync(serverJs)) {
  console.error(`[start-standalone] 未找到 ${serverJs}，请先 pnpm build`)
  process.exit(1)
}

let appConfig
try {
  appConfig = readAppConfig(repoRoot)
} catch (error) {
  console.error(`[start-standalone] ${error instanceof Error ? error.message : error}`)
  process.exit(1)
}

// Next.js standalone 用 HOSTNAME / PORT 表示监听地址，值来自 config.json。
process.env.HOSTNAME = appConfig.app.bindHost
process.env.PORT = String(appConfig.app.port)
process.env.NODE_ENV = process.env.NODE_ENV || 'production'

if (!existsSync(join(standaloneDir, '.next', 'static')) || !existsSync(join(standaloneDir, 'public'))) {
  prepareAssets()
}

if (!appConfig.databaseUrl || !appConfig.sync.packageSecret) {
  console.error('[start-standalone] config.json 缺少 database 或 sync.packageSecret')
  process.exit(1)
}

console.log(`[start-standalone] repo=${repoRoot}`)
console.log(`[start-standalone] config=${appConfig.configPath}`)
console.log(`[start-standalone] listen=http://${process.env.HOSTNAME}:${process.env.PORT}`)
const pub = appConfig.app.publicUrl
if (!pub) {
  console.warn(
    '[start-standalone] 警告: config.json 未设 app.publicUrl。监听 0.0.0.0 时登录和站点回跳不能用监听地址，请写成浏览器可打开的地址',
  )
} else if (pub.includes('0.0.0.0')) {
  console.warn(
    '[start-standalone] 警告: app.publicUrl 含 0.0.0.0，浏览器无法打开。请改为对外真实地址',
  )
} else {
  console.log(`[start-standalone] app.publicUrl=${pub}`)
}
console.log(`[start-standalone] sync.packageSecret len=${appConfig.sync.packageSecret.length}`)
console.log('[start-standalone] 提示: 请用本脚本启动；配置只读取 config.json')

const child = spawn(process.execPath, ['server.js'], {
  cwd: standaloneDir,
  stdio: 'inherit',
  env: process.env,
})

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal)
  process.exit(code ?? 1)
})
