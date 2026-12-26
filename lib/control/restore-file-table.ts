/**
 * 回迁批次文件明细表。
 * 业务上是临时表：确认发起后按批次建普通表，推送按文件标记，终态删除。
 * 不是 PostgreSQL TEMP TABLE，服务重启后续传仍可读。
 */

import { query } from "@/lib/db"
import { collectDescendantFolderIdsInEs, lookupFolderDocInEs } from "@/lib/search/es-client"
import {
  isRestorableFolderFile,
  listFolderFilesRaw,
  listFolderTreeFolders,
  resolveFolderTreeQuery,
  type FolderDirectoryItem,
  type FolderDirectoryPage,
  type FolderFileKey,
} from "@/lib/search/folder-files"
import { validatePhysicalRestoreInput } from "@/lib/search/restore-physical"
import type { RestoreJobRow } from "@/lib/control/restore-jobs"

export type RestoreFilePushStatus = "skipped" | "pending" | "pushed" | "failed"

export type RestoreFileRow = {
  id: string
  row_kind: "file" | "folder"
  source_table: string | null
  source_record_id: string
  folder_id: number | null
  parent_folder_id: number | null
  folder_path: string | null
  file_path: string | null
  restore_file_path: string | null
  file_name: string | null
  file_hash: string | null
  file_size: string | number | null
  magazine_rfid: string | null
  slot_order: number | null
  disc_side: number | null
  device_ip: string | null
  device_port: string | null
  site_code: string | null
  restorable: boolean
  push_status: RestoreFilePushStatus
  error_message: string | null
}

const TABLE_NAME_RE = /^restore_file_[a-z0-9_]+$/

export function restoreFileTableName(batchNo: string): string {
  const safe = batchNo.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "")
  const name = `restore_file_${safe}`
  if (!TABLE_NAME_RE.test(name) || name.length > 63) {
    throw new Error("回迁批次表名无效")
  }
  return name
}

function quoteIdent(name: string): string {
  if (!TABLE_NAME_RE.test(name)) throw new Error("回迁批次表名无效")
  return `"${name}"`
}

export async function restoreFileTableExists(tableName: string | null | undefined): Promise<boolean> {
  if (!tableName || !TABLE_NAME_RE.test(tableName)) return false
  const res = await query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = $1
     ) AS exists`,
    [tableName],
  )
  return Boolean(res.rows[0]?.exists)
}

export async function ensureRestoreFileTable(batchNo: string): Promise<string> {
  const tableName = restoreFileTableName(batchNo)
  const ident = quoteIdent(tableName)
  await query(`
    CREATE TABLE IF NOT EXISTS ${ident} (
      id BIGSERIAL PRIMARY KEY,
      row_kind VARCHAR(16) NOT NULL,
      source_table VARCHAR(64) NOT NULL DEFAULT '',
      source_record_id VARCHAR(64) NOT NULL,
      folder_id INTEGER,
      parent_folder_id INTEGER,
      folder_path TEXT,
      file_path TEXT,
      restore_file_path TEXT,
      file_name TEXT,
      file_hash VARCHAR(128),
      file_size BIGINT,
      magazine_rfid VARCHAR(64),
      slot_order INTEGER,
      disc_side INTEGER,
      device_ip VARCHAR(64),
      device_port VARCHAR(32),
      site_code VARCHAR(32),
      restorable BOOLEAN NOT NULL DEFAULT FALSE,
      push_status VARCHAR(16) NOT NULL DEFAULT 'skipped',
      error_message TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (row_kind, source_table, source_record_id)
    )
  `)
  const indexBase = tableName.slice(0, 50)
  await query(`CREATE INDEX IF NOT EXISTS ${quoteIdent(`${indexBase}_push`)} ON ${ident} (site_code, push_status, id)`)
  await query(`CREATE INDEX IF NOT EXISTS ${quoteIdent(`${indexBase}_folder`)} ON ${ident} (row_kind, folder_id, id)`)
  await query(`CREATE INDEX IF NOT EXISTS ${quoteIdent(`${indexBase}_parent`)} ON ${ident} (row_kind, parent_folder_id, id)`)
  return tableName
}

export async function dropRestoreFileTable(tableName: string | null | undefined): Promise<void> {
  if (!tableName || !TABLE_NAME_RE.test(tableName)) return
  await query(`DROP TABLE IF EXISTS ${quoteIdent(tableName)}`)
}

type InsertRow = {
  rowKind: "file" | "folder"
  sourceTable: string
  sourceRecordId: string
  folderId: number | null
  parentFolderId: number | null
  folderPath: string | null
  filePath: string | null
  restoreFilePath: string | null
  fileName: string | null
  fileHash: string | null
  fileSize: number | null
  magazineRfid: string | null
  slotOrder: number | null
  discSide: number | null
  deviceIp: string | null
  devicePort: string | null
  siteCode: string | null
  restorable: boolean
  pushStatus: RestoreFilePushStatus
}

async function insertRows(tableName: string, rows: InsertRow[]): Promise<void> {
  if (rows.length === 0) return
  const ident = quoteIdent(tableName)
  const params: unknown[] = []
  const values = rows.map((row) => {
    const base = params.length
    params.push(
      row.rowKind,
      row.sourceTable,
      row.sourceRecordId,
      row.folderId,
      row.parentFolderId,
      row.folderPath,
      row.filePath,
      row.restoreFilePath,
      row.fileName,
      row.fileHash,
      row.fileSize,
      row.magazineRfid,
      row.slotOrder,
      row.discSide,
      row.deviceIp,
      row.devicePort,
      row.siteCode,
      row.restorable,
      row.pushStatus,
    )
    const slots = Array.from({ length: 19 }, (_, i) => `$${base + i + 1}`)
    return `(${slots.join(",")})`
  })
  await query(
    `INSERT INTO ${ident} (
       row_kind, source_table, source_record_id, folder_id, parent_folder_id,
       folder_path, file_path, restore_file_path, file_name, file_hash, file_size,
       magazine_rfid, slot_order, disc_side, device_ip, device_port, site_code,
       restorable, push_status
     ) VALUES ${values.join(",")}
     ON CONFLICT (row_kind, source_table, source_record_id) DO NOTHING`,
    params,
  )
}

export async function snapshotRestoreFiles(opts: {
  job: RestoreJobRow
  tableName: string
  shouldContinue?: () => Promise<boolean>
  onFilesWritten?: (written: number) => Promise<void>
}): Promise<void> {
  const continueOrStop = async () => {
    if (!opts.shouldContinue) return true
    return opts.shouldContinue()
  }
  const key: FolderFileKey = {
    sourceSiteId: opts.job.source_site_id,
    volumeId: opts.job.volume_id,
    folderId: Number(opts.job.folder_id),
  }
  const tree = await resolveFolderTreeQuery(key)
  const root = await lookupFolderDocInEs(key)
  await insertRows(opts.tableName, [
    {
      rowKind: "folder",
      sourceTable: root?.source_table ?? "",
      sourceRecordId: String(key.folderId),
      folderId: key.folderId,
      parentFolderId: null,
      folderPath: tree.folderPath || root?.folder_path || null,
      filePath: tree.folderPath || null,
      restoreFilePath: null,
      fileName: root?.folder_name?.trim() || root?.file_name?.trim() || null,
      fileHash: null,
      fileSize: null,
      magazineRfid: null,
      slotOrder: null,
      discSide: null,
      deviceIp: null,
      devicePort: null,
      siteCode: null,
      restorable: false,
      pushStatus: "skipped",
    },
  ])

  const insertFolders = async (
    folders: Array<{
      folderId: number
      parentFolderId: number | null
      folderName: string
      folderPath: string | null
      sourceTable: string | null
      sourceRecordId: string
    }>,
  ) => {
    await insertRows(
      opts.tableName,
      folders.map((folder) => ({
        rowKind: "folder" as const,
        sourceTable: folder.sourceTable ?? "",
        sourceRecordId: folder.sourceRecordId,
        folderId: folder.folderId,
        parentFolderId: folder.folderId === key.folderId ? null : folder.parentFolderId,
        folderPath: folder.folderPath,
        filePath: folder.folderPath,
        restoreFilePath: null,
        fileName: folder.folderName,
        fileHash: null,
        fileSize: null,
        magazineRfid: null,
        slotOrder: null,
        discSide: null,
        deviceIp: null,
        devicePort: null,
        siteCode: null,
        restorable: false,
        pushStatus: "skipped" as const,
      })),
    )
  }

  if (tree.folderPathPrefix) {
    let folderAfter: string | null = null
    for (let page = 0; page < 100000; page++) {
      if (!(await continueOrStop())) return
      const listed = await listFolderTreeFolders({
        key,
        pageSize: 500,
        searchAfter: folderAfter,
      })
      await insertFolders(listed.items)
      if (!listed.hasMore || !listed.nextSearchAfter) break
      folderAfter = listed.nextSearchAfter
    }
  } else {
    const folderIds = await collectDescendantFolderIdsInEs(key)
    for (const folderId of folderIds) {
      if (!(await continueOrStop())) return
      const doc = await lookupFolderDocInEs({
        sourceSiteId: key.sourceSiteId,
        volumeId: key.volumeId,
        folderId,
      })
      if (!doc) continue
      const parentRaw = doc.parent != null ? Number(doc.parent) : NaN
      await insertFolders([
        {
          folderId,
          parentFolderId: Number.isFinite(parentRaw) ? Math.trunc(parentRaw) : null,
          folderName: doc.folder_name?.trim() || doc.file_name?.trim() || "(未命名目录)",
          folderPath: doc.folder_path || doc.disc_path || null,
          sourceTable: doc.source_table ?? null,
          sourceRecordId: String(doc.source_record_id ?? folderId),
        },
      ])
    }
  }

  let fileAfter: string | null = null
  let written = 0
  for (let page = 0; page < 100000; page++) {
    if (!(await continueOrStop())) return
    const listed = await listFolderFilesRaw({
      key,
      pageSize: 500,
      searchAfter: fileAfter,
    })
    const rows: InsertRow[] = []
    for (const hit of listed.items) {
      const sourceRecordId = String(hit.sourceRecordId || hit.docId || "").trim()
      if (!sourceRecordId) continue
      const rfidRaw = (hit.magazineRfid || "").trim()
      const restorable = isRestorableFolderFile(hit)
      let restoreFilePath: string | null = null
      let pushStatus: RestoreFilePushStatus = "skipped"
      if (restorable) {
        const validated = validatePhysicalRestoreInput({
          deviceIp: hit.deviceIp,
          devicePort: hit.devicePort,
          magazineRfid: hit.magazineRfid,
          slotOrder: hit.slotOrder,
          discSide: hit.discSide,
          filePath: hit.filePath,
          folderPath: hit.folderPath,
          fileName: hit.fileName,
          fileHash: hit.hash,
          fileSize: hit.sizeBytes,
          docType: "file",
        })
        if (validated.ok) {
          restoreFilePath = validated.payload.file_path
          pushStatus = "pending"
        }
      }
      rows.push({
        rowKind: "file",
        sourceTable: hit.sourceTable ?? "",
        sourceRecordId,
        folderId: hit.folderId ?? key.folderId,
        parentFolderId: hit.folderId ?? key.folderId,
        folderPath: hit.folderPath,
        filePath: hit.filePath,
        restoreFilePath,
        fileName: hit.fileName,
        fileHash: hit.hash,
        fileSize: hit.sizeBytes,
        magazineRfid: rfidRaw || null,
        slotOrder: hit.slotOrder,
        discSide: hit.discSide,
        deviceIp: hit.deviceIp,
        devicePort: hit.devicePort,
        siteCode: null,
        restorable: pushStatus === "pending",
        pushStatus,
      })
    }
    await insertRows(opts.tableName, rows)
    written += rows.length
    if (opts.onFilesWritten) await opts.onFilesWritten(written)
    if (!listed.hasMore || !listed.nextSearchAfter) break
    fileAfter = listed.nextSearchAfter
  }
}

export async function listPendingRestoreFiles(opts: {
  tableName: string
  siteCode: string
  limit: number
}): Promise<RestoreFileRow[]> {
  const res = await query<RestoreFileRow>(
    `SELECT * FROM ${quoteIdent(opts.tableName)}
     WHERE row_kind = 'file'
       AND push_status = 'pending'
       AND UPPER(site_code) = $1
     ORDER BY id ASC
     LIMIT $2`,
    [opts.siteCode.trim().toUpperCase(), opts.limit],
  )
  return res.rows
}

export async function assignPendingRestoreFilesSite(
  tableName: string,
  siteCode: string,
): Promise<void> {
  await query(
    `UPDATE ${quoteIdent(tableName)}
     SET site_code = $1, updated_at = NOW()
     WHERE row_kind = 'file'
       AND push_status = 'pending'`,
    [siteCode.trim()],
  )
}

export async function listRestoreMagazineEnsureItems(
  tableName: string,
): Promise<Array<{ rfid: string; slots: Array<{ slot_order: number; disc_side: number | null }> }>> {
  const res = await query<{
    magazine_rfid: string | null
    slot_order: number | null
    disc_side: number | null
  }>(
    `SELECT magazine_rfid, slot_order, disc_side
     FROM ${quoteIdent(tableName)}
     WHERE row_kind = 'file'
       AND restorable = TRUE
       AND magazine_rfid IS NOT NULL
       AND BTRIM(magazine_rfid) <> ''`,
  )
  const grouped = new Map<
    string,
    { rfid: string; slots: Array<{ slot_order: number; disc_side: number | null }> }
  >()
  for (const row of res.rows) {
    const rfid = row.magazine_rfid?.trim() || ""
    if (!rfid) continue
    const key = rfid.toUpperCase()
    let item = grouped.get(key)
    if (!item) {
      item = { rfid, slots: [] }
      grouped.set(key, item)
    }
    if (row.slot_order == null) continue
    const slotOrder = Number(row.slot_order)
    if (!Number.isFinite(slotOrder)) continue
    const discSide = row.disc_side == null ? null : Number(row.disc_side)
    if (
      item.slots.some(
        (slot) =>
          slot.slot_order === slotOrder &&
          (slot.disc_side ?? null) === (Number.isFinite(discSide as number) ? discSide : null),
      )
    ) {
      continue
    }
    item.slots.push({
      slot_order: slotOrder,
      disc_side: discSide != null && Number.isFinite(discSide) ? discSide : null,
    })
  }
  return [...grouped.values()]
}

export async function countPendingRestoreFiles(tableName: string, siteCode: string): Promise<number> {
  const res = await query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt FROM ${quoteIdent(tableName)}
     WHERE row_kind = 'file'
       AND push_status = 'pending'
       AND UPPER(site_code) = $1`,
    [siteCode.trim().toUpperCase()],
  )
  return Number(res.rows[0]?.cnt ?? 0) || 0
}

export async function markRestoreFiles(
  tableName: string,
  ids: Array<string | number>,
  status: RestoreFilePushStatus,
  errorMessage?: string | null,
): Promise<void> {
  if (ids.length === 0) return
  await query(
    `UPDATE ${quoteIdent(tableName)}
     SET push_status = $2,
         error_message = $3,
         updated_at = NOW()
     WHERE id = ANY($1::bigint[])
       AND push_status = 'pending'`,
    [ids.map((id) => Number(id)), status, errorMessage ?? null],
  )
}

export async function countRestorePushProgress(
  tableName: string,
  magazineRfids?: string[] | null,
  siteCode?: string | null,
): Promise<{ planned: number; pushed: number; failed: number }> {
  const params: unknown[] = []
  let where = `row_kind = 'file' AND push_status IN ('pending', 'pushed', 'failed')`
  if (magazineRfids && magazineRfids.length > 0) {
    params.push(magazineRfids.map((rfid) => rfid.trim().toUpperCase()))
    where += ` AND UPPER(magazine_rfid) = ANY($${params.length}::text[])`
  } else if (siteCode?.trim()) {
    params.push(siteCode.trim().toUpperCase())
    where += ` AND UPPER(site_code) = $${params.length}`
  }
  const res = await query<{ planned: string; pushed: string; failed: string }>(
    `SELECT
       COUNT(*)::text AS planned,
       COUNT(*) FILTER (WHERE push_status = 'pushed')::text AS pushed,
       COUNT(*) FILTER (WHERE push_status = 'failed')::text AS failed
     FROM ${quoteIdent(tableName)}
     WHERE ${where}`,
    params,
  )
  const planned = Number(res.rows[0]?.planned ?? 0) || 0
  const pushed = Math.min(Number(res.rows[0]?.pushed ?? 0) || 0, planned)
  const failed = Number(res.rows[0]?.failed ?? 0) || 0
  return { planned, pushed, failed }
}

function parseTableCursor(raw?: string | null): { phase: "folder" | "file"; afterId: number } {
  const value = raw?.trim() || ""
  if (value.startsWith("t1|file|")) {
    const id = Number(value.slice("t1|file|".length))
    return { phase: "file", afterId: Number.isFinite(id) ? Math.trunc(id) : 0 }
  }
  if (value.startsWith("t1|folder|")) {
    const id = Number(value.slice("t1|folder|".length))
    return { phase: "folder", afterId: Number.isFinite(id) ? Math.trunc(id) : 0 }
  }
  return { phase: "folder", afterId: 0 }
}

function tableCursor(phase: "folder" | "file", afterId: number): string {
  return `t1|${phase}|${afterId}`
}

export async function listRestoreFileDirectory(opts: {
  tableName: string
  rootFolderId: number
  browseFolderId: number
  pageSize: number
  cursor?: string | null
}): Promise<FolderDirectoryPage> {
  const ident = quoteIdent(opts.tableName)
  const pageSize = Math.min(Math.max(opts.pageSize, 1), 200)
  const browse = await query<RestoreFileRow>(
    `SELECT * FROM ${ident}
     WHERE row_kind = 'folder' AND folder_id = $1
     LIMIT 1`,
    [opts.browseFolderId],
  )
  const browseRow = browse.rows[0]
  if (opts.browseFolderId !== opts.rootFolderId && !browseRow) {
    throw new Error("只能查看本次回迁文件夹内的目录")
  }
  const currentFolderPath = browseRow?.folder_path || ""
  const parentFolderId =
    opts.browseFolderId === opts.rootFolderId
      ? null
      : browseRow?.parent_folder_id ?? opts.rootFolderId

  const cursor = parseTableCursor(opts.cursor)
  const items: FolderDirectoryItem[] = []

  const loadFolders = async (afterId: number, limit: number) => {
    const res = await query<RestoreFileRow>(
      `SELECT * FROM ${ident}
       WHERE row_kind = 'folder'
         AND parent_folder_id = $1
         AND id > $2
       ORDER BY id ASC
       LIMIT $3`,
      [opts.browseFolderId, afterId, limit],
    )
    return res.rows
  }
  const loadFiles = async (afterId: number, limit: number) => {
    const res = await query<RestoreFileRow>(
      `SELECT * FROM ${ident}
       WHERE row_kind = 'file'
         AND folder_id = $1
         AND id > $2
       ORDER BY id ASC
       LIMIT $3`,
      [opts.browseFolderId, afterId, limit],
    )
    return res.rows
  }

  const pushFolder = (row: RestoreFileRow) => {
    if (row.folder_id == null) return
    const name = row.file_name?.trim() || "(未命名目录)"
    items.push({
      docType: "folder",
      folderId: row.folder_id,
      displayName: name,
      fileName: name,
      folderPath: row.folder_path,
      filePath: row.folder_path,
    })
  }
  const pushFile = (row: RestoreFileRow) => {
    const name = row.file_name?.trim() || "(未命名文件)"
    items.push({
      docType: "file",
      folderId: row.folder_id,
      displayName: name,
      fileName: name,
      folderPath: row.folder_path,
      filePath: row.file_path || row.folder_path,
    })
  }

  if (cursor.phase === "folder") {
    const folders = await loadFolders(cursor.afterId, pageSize)
    for (const row of folders) pushFolder(row)
    const lastFolderId = folders.length > 0 ? Number(folders[folders.length - 1].id) : cursor.afterId
    if (folders.length === pageSize) {
      const peek = await loadFolders(lastFolderId, 1)
      if (peek.length > 0) {
        return {
          items,
          nextSearchAfter: tableCursor("folder", lastFolderId),
          hasMore: true,
          currentFolderId: opts.browseFolderId,
          currentFolderPath,
          parentFolderId,
          source: "opensearch",
        }
      }
    }
    const remain = pageSize - items.length
    if (remain <= 0) {
      const peekFiles = await loadFiles(0, 1)
      return {
        items,
        nextSearchAfter: peekFiles.length > 0 ? tableCursor("file", 0) : null,
        hasMore: peekFiles.length > 0,
        currentFolderId: opts.browseFolderId,
        currentFolderPath,
        parentFolderId,
        source: "opensearch",
      }
    }
    const files = await loadFiles(0, remain)
    for (const row of files) pushFile(row)
    const lastFileId = files.length > 0 ? Number(files[files.length - 1].id) : 0
    const moreFiles = files.length === remain ? (await loadFiles(lastFileId, 1)).length > 0 : false
    return {
      items,
      nextSearchAfter: moreFiles ? tableCursor("file", lastFileId) : null,
      hasMore: moreFiles,
      currentFolderId: opts.browseFolderId,
      currentFolderPath,
      parentFolderId,
      source: "opensearch",
    }
  }

  const files = await loadFiles(cursor.afterId, pageSize)
  for (const row of files) pushFile(row)
  const lastFileId = files.length > 0 ? Number(files[files.length - 1].id) : cursor.afterId
  const moreFiles = files.length === pageSize ? (await loadFiles(lastFileId, 1)).length > 0 : false
  return {
    items,
    nextSearchAfter: moreFiles ? tableCursor("file", lastFileId) : null,
    hasMore: moreFiles,
    currentFolderId: opts.browseFolderId,
    currentFolderPath,
    parentFolderId,
    source: "opensearch",
  }
}
