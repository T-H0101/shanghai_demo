/**
 * Next.js 启动钩子：注册进程级异常日志（Node runtime）。
 * 文件日志配置见 config.json → log
 * 任务文件导出产物定时清理见 config.json → export.taskFiles.retainDays
 */

export async function register() {
  if (process.env.NEXT_RUNTIME && process.env.NEXT_RUNTIME !== "nodejs") return

  // `next build` 也会跑 instrumentation；此时若启动定时器/连库，进程事件循环不退出
  const isBuild =
    process.env.NEXT_PHASE === "phase-production-build" ||
    process.env.NEXT_PHASE === "phase-export"

  const { log } = await import("@/lib/logging/logger")

  log.info("process.start", {
    pid: process.pid,
    node: process.version,
    cwd: process.cwd(),
    phase: process.env.NEXT_PHASE ?? null,
    isBuild,
  })

  if (isBuild) return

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

  try {
    const { startTaskFileExportCleanupScheduler } = await import(
      "@/lib/tasks/task-file-export-job"
    )
    startTaskFileExportCleanupScheduler()
  } catch (e) {
    log.error("task_file_export.cleanup_scheduler_init_failed", {
      error: e instanceof Error ? e.message : String(e),
    })
  }

  try {
    const { startEarlyWarningMailScheduler } = await import(
      "@/lib/early-warning/mail-notify"
    )
    startEarlyWarningMailScheduler()
  } catch (e) {
    log.error("early_warning_mail.scheduler_init_failed", {
      error: e instanceof Error ? e.message : String(e),
    })
  }

  try {
    const { startSiteHealthScheduler } = await import(
      "@/lib/early-warning/site-health"
    )
    startSiteHealthScheduler()
  } catch (e) {
    log.error("site_health.scheduler_init_failed", {
      error: e instanceof Error ? e.message : String(e),
    })
  }

  try {
    const { startEarlyWarningEscalateScheduler } = await import(
      "@/lib/early-warning/escalate"
    )
    startEarlyWarningEscalateScheduler()
  } catch (e) {
    log.error("early_warning_escalate.scheduler_init_failed", {
      error: e instanceof Error ? e.message : String(e),
    })
  }

  try {
    const { startRestoreJobResumeScheduler } = await import(
      "@/lib/control/dispatch-folder-restore"
    )
    startRestoreJobResumeScheduler()
  } catch (e) {
    log.error("restore.resume_scheduler_init_failed", {
      error: e instanceof Error ? e.message : String(e),
    })
  }
}
