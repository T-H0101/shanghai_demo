/**
 * 完整文件夹树文件：按归档站 + 卷 + 目录路径（含子目录）查询。
 * 路径为空时回退为 parent 收集子孙 folder_id。
 * 汇总走 ES count + magazine_rfid 聚合，不把全部文件读进内存。
 */

import {
  aggregateFolderMagazinesInEs,
  collectDescendantFolderIdsInEs,
  countFilesInEs,
  isEsConfigured,
  lookupFolderDocInEs,
  normalizeFolderPathPrefix,
  searchFilesInEs,
  type EsSearchHit,
} from "@/lib/search/es-client"
import {
  buildSearchEnrichmentContext,
  enrichSearchHits,
  loadDeviceNameByIp,
} from "@/lib/search/hit-enrichment"
import { query } from "@/lib/db"
import type { EnrichedSearchHit } from "@/lib/search/hit-enrichment"
import type { FileSearchHit } from "@/lib/ports/search-port"

export type FolderFileKey = {
  sourceSiteId: string
  volumeId: number
  folderId: number
}

export type FolderTreeQuery = {
  folderPath: string
  folderPathPrefix?: string
  folderIds?: number[]
}

export type FolderMagazineSummary = {
  magazineRfid: string
  count: number
}

export type FolderSiteGroup = {
  key: string
  kind: "site" | "region"
  siteCode: string | null
  siteName: string | null
  regionCode: string | null
  regionName: string | null
  relocated: boolean
  fileCount: number
  magazineRfids: string[]
}

export type FolderFilesSummary = {
  total: number
  restorable: number
  unrestorable: number
  magazines: FolderMagazineSummary[]
  siteGroups: FolderSiteGroup[]
  singleExplicitSite: string | null
  hasRelocated: boolean
  folderPath: string
}

const treeQueryCache = new Map<string, { at: number; query: FolderTreeQuery }>()
const TREE_CACHE_MS = 30_000

function parsePositiveInt(raw: string | null): number | null {
  if (raw == null || raw.trim() === "") return null
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 0) return null
  return Math.trunc(n)
}

export function parseFolderFileKey(params: URLSearchParams): FolderFileKey | null {
  const sourceSiteId = (params.get("sourceSiteId") ?? params.get("siteCode") ?? "")
    .trim()
    .toUpperCase()
  const volumeId = parsePositiveInt(params.get("volumeId"))
  const folderId = parsePositiveInt(params.get("folderId"))
  if (!sourceSiteId || volumeId == null || folderId == null) return null
  return { sourceSiteId, volumeId, folderId }
}

function treeCacheKey(key: FolderFileKey): string {
  return `${key.sourceSiteId}:${key.volumeId}:${key.folderId}`
}

export async function resolveFolderTreeQuery(
  key: FolderFileKey,
): Promise<FolderTreeQuery> {
  const cacheKey = treeCacheKey(key)
  const cached = treeQueryCache.get(cacheKey)
  if (cached && Date.now() - cached.at < TREE_CACHE_MS) return cached.query

  const folderDoc = await lookupFolderDocInEs(key)
  const folderPath = normalizeFolderPathPrefix(
    folderDoc?.folder_path || folderDoc?.disc_path || "",
  )
  let querySpec: FolderTreeQuery
  if (folderPath) {
    querySpec = { folderPath, folderPathPrefix: folderPath }
  } else {
    const folderIds = await collectDescendantFolderIdsInEs(key)
    querySpec = { folderPath: "", folderIds }
  }
  treeQueryCache.set(cacheKey, { at: Date.now(), query: querySpec })
  return querySpec
}

export async function folderFileEsParams(key: FolderFileKey) {
  const tree = await resolveFolderTreeQuery(key)
  return {
    q: "",
    siteCodes: [key.sourceSiteId],
    docTypes: ["file"] as Array<"file" | "folder">,
    volumeId: key.volumeId,
    folderPathPrefix: tree.folderPathPrefix,
    folderIds: tree.folderIds,
  }
}

export function isRestorableFolderFile(hit: {
  magazineRfid?: string | null
  slotOrder?: number | null
  discSide?: number | null
  hash?: string | null
  folderPath?: string | null
  filePath?: string | null
  fileName?: string | null
  volumeType?: number | null
}): boolean {
  if (hit.volumeType === 3) return false
  if (!hit.magazineRfid?.trim()) return false
  if (hit.slotOrder == null || !Number.isFinite(hit.slotOrder) || hit.slotOrder < 0) {
    return false
  }
  if (hit.discSide == null || !Number.isFinite(hit.discSide) || hit.discSide < 0) {
    return false
  }
  if (!hit.hash?.trim()) return false
  const path = (hit.folderPath || hit.filePath || "").trim()
  if (!path || path === "—" || path === "-") return false
  return true
}

export function isValidMagazineRfid(raw: string | null | undefined): boolean {
  const rfid = String(raw ?? "")
    .trim()
    .toUpperCase()
  return Boolean(rfid) && rfid.length % 2 === 0 && /^[0-9A-F]+$/.test(rfid)
}

async function loadSiteNameMap(): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  try {
    const { rows } = await query<{ site_code: string; site_name: string | null }>(
      `SELECT site_code, site_name FROM sync_sites WHERE enabled IS DISTINCT FROM FALSE`,
    )
    for (const row of rows) {
      map.set(row.site_code, row.site_name?.trim() || row.site_code)
    }
  } catch {
    // ignore
  }
  return map
}

function mapHitToFileSearchHit(
  doc: Awaited<ReturnType<typeof searchFilesInEs>>["items"][number],
  key: FolderFileKey,
): FileSearchHit {
  const sourceTable = doc.source_table ?? null
  const volumeId =
    doc.volume_id != null && Number.isFinite(Number(doc.volume_id))
      ? Number(doc.volume_id)
      : key.volumeId
  const displayName = doc.file_name || "(未命名文件)"
  return {
    docId: doc._id || undefined,
    sourceSiteId: doc.source_site_id ?? key.sourceSiteId,
    sourceTable,
    sourceRecordId: doc.source_record_id ?? "",
    folderId:
      doc.folder_id != null && Number.isFinite(Number(doc.folder_id))
        ? Number(doc.folder_id)
        : key.folderId,
    docType: "file",
    displayName,
    fileName: displayName,
    filePath: doc.folder_path || doc.disc_path || null,
    folderPath: doc.folder_path || null,
    extension: doc.extension ?? null,
    contentType: doc.content_type ?? null,
    sizeBytes:
      doc.file_size != null && Number.isFinite(Number(doc.file_size))
        ? Number(doc.file_size)
        : null,
    volumeId,
    volumeCode: String(volumeId),
    volumeName: null,
    volumeType:
      doc.volume_type != null && Number.isFinite(Number(doc.volume_type))
        ? Number(doc.volume_type)
        : null,
    slotId:
      doc.slot_id != null && Number.isFinite(Number(doc.slot_id))
        ? Number(doc.slot_id)
        : null,
    slotOrder:
      doc.slot_order != null && Number.isFinite(Number(doc.slot_order))
        ? Number(doc.slot_order)
        : null,
    discSide:
      doc.disc_side != null && Number.isFinite(Number(doc.disc_side))
        ? Number(doc.disc_side)
        : null,
    magazineRfid: doc.magazine_rfid?.trim() || null,
    deviceIp: doc.device_ip?.trim() || null,
    devicePort: doc.device_port?.trim() || null,
    deviceName: null,
    serialNum: doc.serial_num?.trim() || null,
    hash: doc.hash ?? null,
    taskId: doc.task_id ?? null,
    status:
      doc.status != null && Number.isFinite(Number(doc.status))
        ? Number(doc.status)
        : null,
    createDate: doc.create_date ?? null,
    updatedAt: doc.create_date ?? doc.indexed_at ?? null,
    discCode: null,
  }
}

async function enrichHits(hits: FileSearchHit[]): Promise<EnrichedSearchHit[]> {
  const enrichment = await buildSearchEnrichmentContext()
  const previewIps = hits
    .map((h) => {
      const rfid = h.magazineRfid?.trim()
      const relocated = rfid ? enrichment.relocationMap.has(rfid) : false
      if (relocated) return ""
      return (h.deviceIp || "").trim()
    })
    .filter(Boolean)
  const [siteNames, deviceNames] = await Promise.all([
    loadSiteNameMap(),
    loadDeviceNameByIp(previewIps),
  ])
  return enrichSearchHits(hits, {
    volumeNames: new Map(),
    siteNames,
    relocationMap: enrichment.relocationMap,
    siteToRegion: enrichment.siteToRegion,
    regionNames: enrichment.regionNames,
    deviceNames,
  })
}

export async function listFolderFiles(opts: {
  key: FolderFileKey
  pageSize: number
  searchAfter?: string | null
}): Promise<{
  items: EnrichedSearchHit[]
  nextSearchAfter: string | null
  hasMore: boolean
  source: "opensearch" | "blocked_by_external_system"
  blocker?: string
}> {
  if (!isEsConfigured()) {
    return {
      items: [],
      nextSearchAfter: null,
      hasMore: false,
      source: "blocked_by_external_system",
      blocker: "es_not_configured",
    }
  }
  const esParams = await folderFileEsParams(opts.key)
  const result = await searchFilesInEs({
    ...esParams,
    limit: opts.pageSize,
    searchAfter: opts.searchAfter ?? null,
  })
  const hits = result.items.map((doc) => mapHitToFileSearchHit(doc, opts.key))
  const items = await enrichHits(hits)
  return {
    items,
    nextSearchAfter: result.nextSearchAfter,
    hasMore: result.hasMore,
    source: "opensearch",
  }
}

export type FolderDirectoryItem = {
  docType: "file" | "folder"
  folderId: number | null
  displayName: string
  fileName: string
  folderPath: string | null
  filePath: string | null
}

export type FolderDirectoryPage = {
  items: FolderDirectoryItem[]
  nextSearchAfter: string | null
  hasMore: boolean
  currentFolderId: number
  currentFolderPath: string
  parentFolderId: number | null
  source: "opensearch" | "blocked_by_external_system"
  blocker?: string
}

function folderPathOf(doc: EsSearchHit | null | undefined): string {
  return normalizeFolderPathPrefix(doc?.folder_path || doc?.disc_path || "")
}

function folderIdOf(doc: EsSearchHit): number | null {
  const id = Number(doc.source_record_id)
  return Number.isFinite(id) ? Math.trunc(id) : null
}

function isPathInsideRoot(rootPath: string, browsePath: string): boolean {
  if (!rootPath || !browsePath) return false
  return browsePath === rootPath || browsePath.startsWith(`${rootPath}/`)
}

async function loadFolderDoc(key: FolderFileKey, folderId: number): Promise<EsSearchHit | null> {
  return lookupFolderDocInEs({
    sourceSiteId: key.sourceSiteId,
    volumeId: key.volumeId,
    folderId,
  })
}

async function browseFolderInsideRoot(
  key: FolderFileKey,
  browseFolderId: number,
): Promise<{ browsePath: string; parentFolderId: number | null }> {
  const rootDoc = await loadFolderDoc(key, key.folderId)
  if (browseFolderId === key.folderId) {
    return { browsePath: folderPathOf(rootDoc), parentFolderId: null }
  }
  const browseDoc = await loadFolderDoc(key, browseFolderId)
  if (!browseDoc) {
    throw new Error("目录不存在")
  }
  const rootPath = folderPathOf(rootDoc)
  const browsePath = folderPathOf(browseDoc)
  let inside = isPathInsideRoot(rootPath, browsePath)
  if (!inside) {
    let current: EsSearchHit | null = browseDoc
    for (let depth = 0; depth < 64 && current; depth++) {
      const parentId = current.parent != null ? Number(current.parent) : NaN
      if (!Number.isFinite(parentId)) break
      if (Math.trunc(parentId) === key.folderId) {
        inside = true
        break
      }
      current = await loadFolderDoc(key, Math.trunc(parentId))
    }
  }
  if (!inside) {
    throw new Error("只能查看本次回迁文件夹内的目录")
  }
  const parentRaw = browseDoc.parent != null ? Number(browseDoc.parent) : NaN
  let parentFolderId = Number.isFinite(parentRaw) ? Math.trunc(parentRaw) : key.folderId
  if (parentFolderId !== key.folderId) {
    const parentDoc = await loadFolderDoc(key, parentFolderId)
    const parentPath = folderPathOf(parentDoc)
    if (!parentDoc || (rootPath && parentPath && !isPathInsideRoot(rootPath, parentPath))) {
      parentFolderId = key.folderId
    }
  }
  return { browsePath, parentFolderId }
}

function mapDirectoryFolder(doc: EsSearchHit): FolderDirectoryItem | null {
  const folderId = folderIdOf(doc)
  if (folderId == null) return null
  const name = doc.folder_name?.trim() || doc.file_name?.trim() || "(未命名目录)"
  const folderPath = folderPathOf(doc) || null
  return {
    docType: "folder",
    folderId,
    displayName: name,
    fileName: name,
    folderPath,
    filePath: folderPath,
  }
}

function mapDirectoryFile(doc: EsSearchHit, key: FolderFileKey): FolderDirectoryItem {
  const name = doc.file_name?.trim() || "(未命名文件)"
  const folderPath = doc.folder_path || doc.disc_path || null
  return {
    docType: "file",
    folderId:
      doc.folder_id != null && Number.isFinite(Number(doc.folder_id))
        ? Number(doc.folder_id)
        : key.folderId,
    displayName: name,
    fileName: name,
    folderPath,
    filePath: folderPath,
  }
}

function parseDirectoryCursor(raw?: string | null): {
  phase: "folder" | "file"
  esAfter: string | null
} {
  const value = raw?.trim() || ""
  if (value.startsWith("v1|file|")) {
    const esAfter = value.slice("v1|file|".length).trim()
    return { phase: "file", esAfter: esAfter || null }
  }
  if (value.startsWith("v1|folder|")) {
    const esAfter = value.slice("v1|folder|".length).trim()
    return { phase: "folder", esAfter: esAfter || null }
  }
  return { phase: "folder", esAfter: null }
}

function directoryCursor(phase: "folder" | "file", esAfter: string | null): string {
  return `v1|${phase}|${esAfter ?? ""}`
}

/** 当前目录的子文件夹和文件，按页查询 ES，不展开整棵树。 */
export async function listFolderDirectory(opts: {
  key: FolderFileKey
  browseFolderId: number
  pageSize: number
  cursor?: string | null
}): Promise<FolderDirectoryPage> {
  const empty: FolderDirectoryPage = {
    items: [],
    nextSearchAfter: null,
    hasMore: false,
    currentFolderId: opts.browseFolderId,
    currentFolderPath: "",
    parentFolderId: null,
    source: "blocked_by_external_system",
    blocker: "es_not_configured",
  }
  if (!isEsConfigured()) return empty

  const scope = await browseFolderInsideRoot(opts.key, opts.browseFolderId)
  const pageSize = Math.min(Math.max(opts.pageSize, 1), 200)
  const cursor = parseDirectoryCursor(opts.cursor)
  const items: FolderDirectoryItem[] = []

  const searchFolders = (limit: number, searchAfter: string | null) =>
    searchFilesInEs({
      q: "",
      siteCodes: [opts.key.sourceSiteId],
      docTypes: ["folder"],
      volumeId: opts.key.volumeId,
      parentIds: [opts.browseFolderId],
      limit,
      searchAfter,
    })
  const searchFiles = (limit: number, searchAfter: string | null) =>
    searchFilesInEs({
      q: "",
      siteCodes: [opts.key.sourceSiteId],
      docTypes: ["file"],
      volumeId: opts.key.volumeId,
      folderId: opts.browseFolderId,
      limit,
      searchAfter,
    })

  if (cursor.phase === "folder") {
    const folders = await searchFolders(pageSize, cursor.esAfter)
    for (const doc of folders.items) {
      const item = mapDirectoryFolder(doc)
      if (item) items.push(item)
    }
    if (folders.hasMore && folders.nextSearchAfter) {
      return {
        items,
        nextSearchAfter: directoryCursor("folder", folders.nextSearchAfter),
        hasMore: true,
        currentFolderId: opts.browseFolderId,
        currentFolderPath: scope.browsePath,
        parentFolderId: scope.parentFolderId,
        source: "opensearch",
      }
    }
    const remain = pageSize - items.length
    if (remain <= 0) {
      const peek = await searchFiles(1, null)
      return {
        items,
        nextSearchAfter: peek.items.length > 0 ? directoryCursor("file", null) : null,
        hasMore: peek.items.length > 0,
        currentFolderId: opts.browseFolderId,
        currentFolderPath: scope.browsePath,
        parentFolderId: scope.parentFolderId,
        source: "opensearch",
      }
    }
    const files = await searchFiles(remain, null)
    for (const doc of files.items) items.push(mapDirectoryFile(doc, opts.key))
    return {
      items,
      nextSearchAfter:
        files.hasMore && files.nextSearchAfter
          ? directoryCursor("file", files.nextSearchAfter)
          : null,
      hasMore: Boolean(files.hasMore && files.nextSearchAfter),
      currentFolderId: opts.browseFolderId,
      currentFolderPath: scope.browsePath,
      parentFolderId: scope.parentFolderId,
      source: "opensearch",
    }
  }

  const files = await searchFiles(pageSize, cursor.esAfter)
  for (const doc of files.items) items.push(mapDirectoryFile(doc, opts.key))
  return {
    items,
    nextSearchAfter:
      files.hasMore && files.nextSearchAfter
        ? directoryCursor("file", files.nextSearchAfter)
        : null,
    hasMore: Boolean(files.hasMore && files.nextSearchAfter),
    currentFolderId: opts.browseFolderId,
    currentFolderPath: scope.browsePath,
    parentFolderId: scope.parentFolderId,
    source: "opensearch",
  }
}

export type FolderTreeFolder = {
  folderId: number
  parentFolderId: number | null
  folderName: string
  folderPath: string | null
  sourceTable: string | null
  sourceRecordId: string
}

/** 完整目录树的文件夹，供回迁批次明细表写入。 */
export async function listFolderTreeFolders(opts: {
  key: FolderFileKey
  pageSize: number
  searchAfter?: string | null
}): Promise<{
  items: FolderTreeFolder[]
  nextSearchAfter: string | null
  hasMore: boolean
}> {
  const tree = await resolveFolderTreeQuery(opts.key)
  const result = await searchFilesInEs({
    q: "",
    siteCodes: [opts.key.sourceSiteId],
    docTypes: ["folder"],
    volumeId: opts.key.volumeId,
    folderPathPrefix: tree.folderPathPrefix,
    folderIds: tree.folderPathPrefix ? undefined : tree.folderIds,
    limit: opts.pageSize,
    searchAfter: opts.searchAfter ?? null,
  })
  const items: FolderTreeFolder[] = []
  for (const doc of result.items) {
    const folderId = folderIdOf(doc)
    if (folderId == null) continue
    const parentRaw = doc.parent != null ? Number(doc.parent) : NaN
    items.push({
      folderId,
      parentFolderId: Number.isFinite(parentRaw) ? Math.trunc(parentRaw) : null,
      folderName: doc.folder_name?.trim() || doc.file_name?.trim() || "(未命名目录)",
      folderPath: folderPathOf(doc) || null,
      sourceTable: doc.source_table ?? null,
      sourceRecordId: String(doc.source_record_id ?? folderId),
    })
  }
  return {
    items,
    nextSearchAfter: result.nextSearchAfter,
    hasMore: result.hasMore,
  }
}

export async function listFolderFilesRaw(opts: {
  key: FolderFileKey
  pageSize: number
  searchAfter?: string | null
}): Promise<{
  items: FileSearchHit[]
  nextSearchAfter: string | null
  hasMore: boolean
}> {
  const esParams = await folderFileEsParams(opts.key)
  const result = await searchFilesInEs({
    ...esParams,
    limit: opts.pageSize,
    searchAfter: opts.searchAfter ?? null,
  })
  return {
    items: result.items.map((doc) => mapHitToFileSearchHit(doc, opts.key)),
    nextSearchAfter: result.nextSearchAfter,
    hasMore: result.hasMore,
  }
}

export async function summarizeFolderFiles(
  key: FolderFileKey,
): Promise<FolderFilesSummary> {
  const empty: FolderFilesSummary = {
    total: 0,
    restorable: 0,
    unrestorable: 0,
    magazines: [],
    siteGroups: [],
    singleExplicitSite: null,
    hasRelocated: false,
    folderPath: "",
  }
  if (!isEsConfigured()) return empty

  const tree = await resolveFolderTreeQuery(key)
  const esParams = {
    q: "",
    siteCodes: [key.sourceSiteId],
    docTypes: ["file"] as Array<"file" | "folder">,
    volumeId: key.volumeId,
    folderPathPrefix: tree.folderPathPrefix,
    folderIds: tree.folderIds,
  }
  const [agg, restorable] = await Promise.all([
    aggregateFolderMagazinesInEs(esParams),
    countFilesInEs({ ...esParams, restorableOnly: true }),
  ])

  const magazines: FolderMagazineSummary[] = agg.magazines
    .filter((m) => m.magazineRfid.trim())
    .map((m) => ({
      magazineRfid: m.magazineRfid,
      count: m.count,
    }))

  const total = agg.total
  const restorableClamped = Math.min(Math.max(restorable, 0), total)

  return {
    total,
    restorable: restorableClamped,
    unrestorable: Math.max(0, total - restorableClamped),
    magazines,
    siteGroups: [],
    singleExplicitSite: null,
    hasRelocated: false,
    folderPath: tree.folderPath,
  }
}
