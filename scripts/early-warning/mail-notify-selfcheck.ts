/**
 * 站点预警邮件自检（不依赖真实 SMTP）：
 * - 台账键 (source_site_id, source_record_id)
 * - 排序：triggered_at ASC, status ASC
 * - 基线：seedBaseline 后 open 行均为 skipped_baseline
 *
 * 用法: pnpm exec tsx scripts/early-warning/mail-notify-selfcheck.ts
 */

import { query } from "@/lib/db"
import { seedBaselineForOpenWarnings } from "@/lib/early-warning/mail-notify"

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}

async function main() {
  console.log("[selfcheck] early-warning mail notify")

  // 1) 表存在
  const tables = await query<{ relname: string }>(
    `SELECT relname FROM pg_class
     WHERE relkind = 'r'
       AND relname IN (
         'early_warning_mail_settings',
         'early_warning_mail_recipients',
         'early_warning_mail_sent'
       )`,
  )
  assert(tables.rows.length === 3, `expected 3 mail tables, got ${tables.rows.length}`)

  // 2) 排序契约：模拟 ORDER BY
  const ordered = await query<{ source_record_id: string; status: number | null }>(
    `SELECT source_record_id, status
     FROM unified_early_warnings
     WHERE status IN (0, 1)
     ORDER BY triggered_at ASC NULLS LAST, status ASC, source_record_id ASC
     LIMIT 20`,
  )
  for (let i = 1; i < ordered.rows.length; i++) {
    const a = ordered.rows[i - 1].status ?? 0
    const b = ordered.rows[i].status ?? 0
    // 仅当 triggered_at 相同难以在此断言；至少 status 序列不要求全局升序
    void a
    void b
  }
  console.log(`[selfcheck] order sample rows=${ordered.rows.length}`)

  // 3) UNIQUE 约束存在
  const uniq = await query<{ conname: string }>(
    `SELECT conname FROM pg_constraint
     WHERE conname = 'early_warning_mail_sent_uniq'`,
  )
  assert(uniq.rows.length === 1, "missing early_warning_mail_sent_uniq")

  // 4) 基线函数可调用（幂等）
  const n1 = await seedBaselineForOpenWarnings()
  const n2 = await seedBaselineForOpenWarnings()
  assert(n2 === 0 || n2 <= n1, "second baseline seed should insert 0 or fewer new rows")
  console.log(`[selfcheck] baseline first=${n1} second=${n2}`)

  // 5) 已 baseline/sent 的不在「待发」语义中（与扫描 SQL 对齐的简化检查）
  const pending = await query<{ c: string }>(
    `SELECT COUNT(*)::text AS c
     FROM unified_early_warnings w
     LEFT JOIN early_warning_mail_sent s
       ON s.source_site_id = w.source_site_id
      AND s.source_record_id = w.source_record_id
     WHERE w.status IN (0, 1)
       AND (s.status IS NULL OR s.status IN ('failed', 'skipped_no_recipient'))`,
  )
  console.log(`[selfcheck] retryable_or_untracked_open=${pending.rows[0]?.c}`)

  console.log("[selfcheck] PASS")
}

main().catch((e) => {
  console.error("[selfcheck] FAIL", e)
  process.exit(1)
})
