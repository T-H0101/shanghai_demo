/**
 * Next.js 启动钩子：注册进程级异常日志（Node runtime）。
 * 文件日志配置见 config.json → log
 */

export async function register() {
  if (process.env.NEXT_RUNTIME && process.env.NEXT_RUNTIME !== "nodejs") return

  const { log } = await import("@/lib/logging/logger")

  log.info("process.start", {
    pid: process.pid,
    node: process.version,
    cwd: process.cwd(),
  })

  process.on("unhandledRejection", (reason) => {
    log.error("unhandledRejection", {
      error: reason instanceof Error ? reason.message : String(reason),
      stack: reason instanceof Error ? reason.stack?.slice(0, 2000) : undefined,
    })
  })

  process.on("uncaughtException", (err) => {
    log.error("uncaughtException", {
      error: err.message,
      stack: err.stack?.slice(0, 2000),
    })
  })
}
