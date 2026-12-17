/**
 * PATCH /api/sites/[id] - 编辑站点
 * DELETE /api/sites/[id] - 禁用/删除站点
 *
 * Sprint R.30 - REQ-2.1.1: 站点配置
 */

import { NextRequest, NextResponse } from "next/server"
import { query } from "@/lib/db/postgres"
import { requireSession, requirePermission } from "@/lib/auth/middleware"
import { writeAudit } from "@/lib/control/audit"
import { withApiLogMethods } from "@/lib/logging/with-api-log"
import { log } from "@/lib/logging/logger"

/** 支持 id=UUID 或 site_code；避免对非 UUID 做 ::uuid 强转导致整句失败 */
async function findSyncSite(idOrCode: string) {
  return query(
    `SELECT * FROM sync_sites
     WHERE site_code = $1 OR id::text = $1
     LIMIT 1`,
    [idOrCode],
  )
}

type RouteCtx = { params: Promise<{ id: string }> }

async function patchHandler(req: NextRequest, context?: RouteCtx) {
  try {
    const session = await requireSession(req)
    requirePermission(session, "platform:operate")
  } catch (e) {
    if (e instanceof NextResponse) return e
  }

  const { id } = await (context?.params ?? Promise.resolve({ id: "" }))
  if (!id) {
    return NextResponse.json({ error: "missing site id" }, { status: 400 })
  }
  let body: any
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 })
  }

  const { name, ip, port, db_host, db_port, contact, enabled } = body ?? {}
  const resolvedHost = db_host ?? ip
  const resolvedPort = db_port ?? port

  try {
    const before = await findSyncSite(id)
    if (before.rows.length === 0) {
      return NextResponse.json({ error: "site not found" }, { status: 404 })
    }

    const updates: string[] = []
    const values: unknown[] = []
    let idx = 1

    if (name !== undefined) {
      if (typeof name !== "string") {
        return NextResponse.json({ error: "name must be a string" }, { status: 400 })
      }
      const trimmedName = name.trim()
      if (!trimmedName || trimmedName.length > 200) {
        return NextResponse.json({ error: "name must be 1..200 chars" }, { status: 400 })
      }
      updates.push(`site_name = $${idx}`)
      values.push(trimmedName)
      idx++
    }
    if (resolvedHost !== undefined) {
      updates.push(`db_host = $${idx}`)
      values.push(resolvedHost)
      idx++
    }
    if (resolvedPort !== undefined) {
      updates.push(`db_port = $${idx}`)
      values.push(resolvedPort)
      idx++
    }
    if (contact !== undefined) {
      return NextResponse.json(
        { error: "contact is stored in sites table; not supported on sync_sites PATCH yet" },
        { status: 400 },
      )
    }
    if (enabled !== undefined) {
      updates.push(`enabled = $${idx}`)
      values.push(enabled)
      idx++
    }

    if (updates.length === 0) {
      return NextResponse.json({ error: "no fields to update" }, { status: 400 })
    }

    updates.push(`updated_at = NOW()`)
    values.push(id)

    await query(
      `UPDATE sync_sites SET ${updates.join(", ")}
       WHERE site_code = $${idx} OR id::text = $${idx}`,
      values,
    )

    await writeAudit({
      action: enabled === false ? "disable_site" : "update_site",
      targetTable: "sync_sites",
      targetId: id,
      before: before.rows[0],
      after: body,
      actor: "admin",
      result: "success",
    })

    return NextResponse.json({ ok: true, message: "site updated" })
  } catch (e) {
    log.error("sites.patch_failed", {
      id,
      error: e instanceof Error ? e.message : String(e),
      stack: e instanceof Error ? e.stack?.slice(0, 2000) : undefined,
    })
    return NextResponse.json({ message: "未知异常", error: "UNKNOWN_EXCEPTION" }, { status: 500 })
  }
}

async function deleteHandler(_req: NextRequest, context?: RouteCtx) {
  try {
    const session = await requireSession(_req)
    requirePermission(session, "platform:operate")
  } catch (e) {
    if (e instanceof NextResponse) return e
  }

  const { id } = await (context?.params ?? Promise.resolve({ id: "" }))
  if (!id) {
    return NextResponse.json({ error: "missing site id" }, { status: 400 })
  }

  try {
    const before = await findSyncSite(id)
    if (before.rows.length === 0) {
      return NextResponse.json({ error: "site not found" }, { status: 404 })
    }

    // Soft delete: disable instead of hard delete
    await query(
      `UPDATE sync_sites SET enabled = false, updated_at = NOW()
       WHERE site_code = $1 OR id::text = $1`,
      [id],
    )

    await writeAudit({
      action: "disable_site",
      targetTable: "sync_sites",
      targetId: id,
      before: before.rows[0],
      after: { enabled: false },
      actor: "admin",
      result: "success",
    })

    return NextResponse.json({ ok: true, message: "site disabled" })
  } catch (e) {
    log.error("sites.delete_failed", {
      id,
      error: e instanceof Error ? e.message : String(e),
      stack: e instanceof Error ? e.stack?.slice(0, 2000) : undefined,
    })
    return NextResponse.json({ message: "未知异常", error: "UNKNOWN_EXCEPTION" }, { status: 500 })
  }
}

export const { PATCH, DELETE } = withApiLogMethods({
  PATCH: patchHandler,
  DELETE: deleteHandler,
})
