/**
 * 按业务身份定位 unified_tasks：source_site_id + source_id（站点 tbl_task.id）。
 * 禁止用中心库 UUID（全量同步 delete+insert 后会变）。
 */

import { query } from "@/lib/db"

export type UnifiedTaskIdentityRow = {
  source_site_id: string
  source_id: string
  task_no: string | null
}

/**
 * @param businessTaskId 站点业务库 tbl_task.id（字符串）
 * @param siteCode 站点编号；多站点同 id 时必填
 */
export async function resolveUnifiedTaskByBusinessId(
  businessTaskId: string,
  siteCode?: string | null,
): Promise<UnifiedTaskIdentityRow | null> {
  const sourceId = String(businessTaskId ?? "").trim()
  if (!sourceId) return null
  const site = String(siteCode ?? "").trim()

  if (site) {
    const result = await query<UnifiedTaskIdentityRow>(
      `SELECT source_site_id, source_id, task_no
       FROM unified_tasks
       WHERE source_id = $1 AND source_site_id = $2
       LIMIT 1`,
      [sourceId, site],
    )
    return result.rows[0] ?? null
  }

  const result = await query<UnifiedTaskIdentityRow>(
    `SELECT source_site_id, source_id, task_no
     FROM unified_tasks
     WHERE source_id = $1
     ORDER BY synced_at DESC NULLS LAST
     LIMIT 2`,
    [sourceId],
  )
  if (result.rows.length === 0) return null
  if (result.rows.length > 1) {
    // 调用方应传 siteCode；此处取最近同步行，避免误用中心 UUID
    return result.rows[0]
  }
  return result.rows[0]
}

/** 列表/详情对外 id：业务主键，不是中心 UUID */
export function taskBusinessId(sourceId: string | null | undefined): string {
  return String(sourceId ?? "").trim()
}
