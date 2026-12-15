/**
 * OpenSearch 文件文档 task_id 与总控任务的对应关系
 *
 * - ES 由业务 syncDB 推送，task_id = 站点库 tbl_task.id（字符串）
 * - 总控任务编号常见为 `{siteCode}-{sourceId}`（如 CD01-1001）
 * - 查询必须带 source_site_id，避免多站点自增 id 冲突
 */

export function businessTaskIdForEs(input: {
  sourceSiteId: string
  sourceId: string
  taskNo?: string | null
}): string {
  const site = String(input.sourceSiteId ?? "").trim()
  const sourceId = String(input.sourceId ?? "").trim()
  const taskNo = String(input.taskNo ?? "").trim()

  if (site && taskNo.startsWith(`${site}-`)) {
    const rest = taskNo.slice(site.length + 1).trim()
    if (rest) return rest
  }

  // 兼容其它「前缀-业务id」编号
  const m = /^[A-Za-z0-9]+-(.+)$/.exec(taskNo)
  if (m?.[1]?.trim()) return m[1].trim()

  return sourceId
}
