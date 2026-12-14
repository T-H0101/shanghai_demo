/**
 * 任务列表可见性自检（对齐磁光电 getTaskList）
 * 运行: pnpm exec tsx lib/tasks/__tests__/task-list-visibility-self-check.ts
 */

import { businessTaskListVisibilitySqlLiteral } from "../task-status-display"

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg)
}

const lit = businessTaskListVisibilitySqlLiteral("t")
assert(lit.includes("cancelled"), "excludes cancelled")
assert(lit.includes("epson_api"), "excludes epson_api")
assert(lit.includes("data_preparing"), "excludes data_preparing")
assert(lit.includes("restore_started"), "keeps restore_started path")
assert(lit.includes("(2|41)"), "excludes numeric 2/41 unknowns")

const bare = businessTaskListVisibilitySqlLiteral("")
assert(bare.includes("status IS DISTINCT FROM 'cancelled'"), "bare alias works")
assert(!bare.includes("t.status"), "no t. prefix when alias empty")

console.log("task-list-visibility-self-check: PASS")
