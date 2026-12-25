import { getAppConfig } from "@/lib/config/app-config"
import { log } from "@/lib/logging/logger"

/**
 * lib/search/es-client.ts
 * OpenSearch/ES HTTP client — 对齐业务 syncDB 推送契约 (snake_case disc_file_index)
 * 分页：keyword 字段排序 + search_after（不用 from，避免 max_result_window=10000）
 * 不按元字段 _id 排序（会走 fielddata，大索引易 CircuitBreakingException）
 * 关键字：wildcard 整段包含（LIKE '%关键字%'），不分词
 * 游标仍用文档 _id 形态 `{site}:{source_table}:{source_record_id}`，与三字段 sort 对齐
 * 默认检索超时 30 分钟（可用 params.timeoutMs 覆盖）
 */

/** 默认检索 HTTP 超时：30 分钟 */
export const DEFAULT_ES_SEARCH_TIMEOUT_MS = 30 * 60 * 1000

const ES_LOG_BODY_MAX = 4000

export type EsIndexDocument = {
  source_site_id?: string
  source_table?: string
  source_record_id?: string
  volume_id?: number | null
  /** 逻辑卷类型：1光盘 2NAS 3硬盘 5磁带库 7磁带机 */
  volume_type?: number | null
  doc_type?: string
  file_name?: string | null
  file_size?: number | null
  folder_id?: number | null
  hash?: string | null
  task_id?: string | null
  items_id?: string | null
  create_date?: string | null
  status?: number | null
  slot_id?: number | null
  slot_order?: number | null
  /** 光盘 AB 面：0=A，1=B（来自 tbl_slots.disc_side） */
  disc_side?: number | null
  magazine_rfid?: string | null
  device_ip?: string | null
  device_port?: string | null
  /** 硬盘序列号（volume_type=3） */
  serial_num?: string | null
  content_type?: string | null
  extension?: string | null
  folder_name?: string | null
  folder_path?: string | null
  disc_path?: string | null
  parent?: number | null
  indexed_at?: string | null
  deleted?: boolean
}

/** @deprecated 旧 camelCase 写入样例；检索已切 snake_case */
export type EsFileDocument = {
  siteCode: string
  fileName: string
  filePath: string
  extension?: string
  hash?: string
  folderPath?: string
  volume?: string
  disc?: string
  department?: string
  taskId?: string
  updatedAt?: string
}

export function isEsConfigured(): boolean {
  const search = getAppConfig().search
  return Boolean(search.url && search.index)
}

function esBaseUrl(): string {
  return getAppConfig().search.url.replace(/\/$/, "")
}

function esIndex(): string {
  return getAppConfig().search.index
}

function esAuthHeaders(): Record<string, string> {
  const search = getAppConfig().search
  const user = search.username
  const pass = search.password
  if (!user || !pass) return {}
  const token = Buffer.from(`${user}:${pass}`, "utf8").toString("base64")
  return { Authorization: `Basic ${token}` }
}

export interface EsSiteRfidFilter {
  inboundRfids?: string[]
  outboundRfids?: string[]
}

export interface EsSearchParams {
  q: string
  siteCodes: string[]
  /** 按索引/当前设备 IP 筛选（含盘笼移位 inbound/outbound） */
  deviceIp?: string
  /** 检索文档类型；至少一项。缺省按仅文件兼容旧调用 */
  docTypes?: Array<"file" | "folder">
  /** @deprecated 请用 docTypes；单类型兼容 */
  docType?: "file" | "folder"
  /** 本层目录：文件 folder_id = 文件夹 source_record_id */
  folderId?: number
  /** 完整目录树：多个 folder_id（路径为空时的回退） */
  folderIds?: number[]
  /** 目录自身路径；匹配该路径及其子路径下的文件 */
  folderPathPrefix?: string
  /** 目录文档 parent，收集子孙目录 */
  parentIds?: number[]
  /** 目录文档 source_record_id */
  sourceRecordId?: string
  /** 仅统计可回迁文件：RFID/盘位/盘面/hash/路径齐全 */
  restorableOnly?: boolean
  /** 逻辑卷 id（与 folderId 联用，避免跨卷目录 id 冲突） */
  volumeId?: number
  /** 站点任务 ID（ES task_id，对应 tbl_task.id / unified_tasks.source_id） */
  taskId?: string
  /** 文件 status 白名单（对齐业务 list_file：1,2,7,8） */
  statusIn?: number[]
  limit: number
  /** 上一页最后一条文档 _id；首页不传 */
  searchAfter?: string | null
  /** from/size 偏移（任务文件列表分页；与 searchAfter 互斥，优先 searchAfter） */
  from?: number
  /** 请求超时毫秒；缺省 30 分钟（后台导出可再加大） */
  timeoutMs?: number
  inboundRfids?: string[]
  outboundRfids?: string[]
  deviceInboundRfids?: string[]
  deviceOutboundRfids?: string[]
}

export type EsCountParams = {
  q: string
  siteCodes: string[]
  deviceIp?: string
  docTypes?: Array<"file" | "folder">
  /** @deprecated 请用 docTypes */
  docType?: "file" | "folder"
  folderId?: number
  folderIds?: number[]
  folderPathPrefix?: string
  parentIds?: number[]
  sourceRecordId?: string
  restorableOnly?: boolean
  volumeId?: number
  taskId?: string
  statusIn?: number[]
  inboundRfids?: string[]
  outboundRfids?: string[]
  deviceInboundRfids?: string[]
  deviceOutboundRfids?: string[]
}

export type EsSearchHit = EsIndexDocument & { _id: string }

export interface EsSearchResult {
  items: EsSearchHit[]
  /** 本页最后一条游标（_id 形态），供下一页 search_after；无下一页时为 null */
  nextSearchAfter: string | null
  hasMore: boolean
}

/** 与 syncDB `_id` 契约一致；拆成三字段供 search_after（doc_values，非 fielddata） */
function parseSearchAfterCursor(after: string): [string, string, string] | null {
  const trimmed = after.trim()
  if (!trimmed) return null
  const first = trimmed.indexOf(":")
  const last = trimmed.lastIndexOf(":")
  if (first <= 0 || last <= first) return null
  const site = trimmed.slice(0, first)
  const table = trimmed.slice(first + 1, last)
  const recordId = trimmed.slice(last + 1)
  if (!site || !table || !recordId) return null
  return [site, table, recordId]
}

function hitCursorId(
  hit: { _id?: string; sort?: unknown[] },
  source: EsIndexDocument
): string {
  if (hit._id && hit._id.includes(":")) return hit._id
  if (Array.isArray(hit.sort) && hit.sort.length >= 3) {
    return `${String(hit.sort[0])}:${String(hit.sort[1])}:${String(hit.sort[2])}`
  }
  const site = source.source_site_id?.trim()
  const table = source.source_table?.trim()
  const recordId =
    source.source_record_id != null ? String(source.source_record_id).trim() : ""
  if (site && table && recordId) return `${site}:${table}:${recordId}`
  return hit._id ?? ""
}

/** LIKE '%keyword%'：转义用户输入中的通配符，避免 * ? \ 被当成语法 */
function escapeWildcardLiteral(value: string): string {
  return value.replace(/[\\*?]/g, "\\$&")
}

function wildcardContains(field: string, keyword: string) {
  return {
    wildcard: {
      [field]: {
        value: `*${escapeWildcardLiteral(keyword)}*`,
        case_insensitive: true,
      },
    },
  }
}

function siteOwnershipFilter(params: {
  siteCodes: string[]
  inboundRfids?: string[]
  outboundRfids?: string[]
}): object | null {
  const inbound = (params.inboundRfids ?? []).filter(Boolean)
  const outbound = (params.outboundRfids ?? []).filter(Boolean)
  if (!params.siteCodes.length) {
    if (inbound.length) {
      return { terms: { magazine_rfid: inbound } }
    }
    return null
  }
  const nativeMust: object[] = [{ terms: { source_site_id: params.siteCodes } }]
  if (outbound.length) {
    nativeMust.push({ bool: { must_not: [{ terms: { magazine_rfid: outbound } }] } })
  }
  const should: object[] = [{ bool: { must: nativeMust } }]
  if (inbound.length) {
    should.push({ terms: { magazine_rfid: inbound } })
  }
  return { bool: { should, minimum_should_match: 1 } }
}

function deviceOwnershipFilter(params: {
  deviceIp: string
  inboundRfids?: string[]
  outboundRfids?: string[]
}): object | null {
  const deviceIp = params.deviceIp.trim()
  if (!deviceIp) return null
  const inbound = (params.inboundRfids ?? []).filter(Boolean)
  const outbound = (params.outboundRfids ?? []).filter(Boolean)
  const nativeMust: object[] = [{ term: { device_ip: deviceIp } }]
  if (outbound.length) {
    nativeMust.push({ bool: { must_not: [{ terms: { magazine_rfid: outbound } }] } })
  }
  const should: object[] = [{ bool: { must: nativeMust } }]
  if (inbound.length) {
    should.push({ terms: { magazine_rfid: inbound } })
  }
  return { bool: { should, minimum_should_match: 1 } }
}

export function normalizeFolderPathPrefix(raw?: string | null): string {
  const trimmed = String(raw ?? "")
    .trim()
    .replace(/\\/g, "/")
  if (!trimmed || trimmed === "—" || trimmed === "-") return ""
  if (trimmed === "/") return "/"
  return trimmed.replace(/\/+$/, "")
}

function resolveDocTypes(params: {
  docTypes?: Array<"file" | "folder">
  docType?: "file" | "folder"
}): Array<"file" | "folder"> {
  if (params.docTypes?.length) {
    const set = new Set<"file" | "folder">()
    for (const t of params.docTypes) {
      if (t === "file" || t === "folder") set.add(t)
    }
    if (set.size > 0) {
      const ordered: Array<"file" | "folder"> = []
      if (set.has("file")) ordered.push("file")
      if (set.has("folder")) ordered.push("folder")
      return ordered
    }
  }
  if (params.docType === "folder") return ["folder"]
  return ["file"]
}

function buildSearchQuery(params: {
  q: string
  siteCodes: string[]
  deviceIp?: string
  docTypes?: Array<"file" | "folder">
  docType?: "file" | "folder"
  folderId?: number
  folderIds?: number[]
  folderPathPrefix?: string
  parentIds?: number[]
  sourceRecordId?: string
  restorableOnly?: boolean
  volumeId?: number
  taskId?: string
  statusIn?: number[]
  inboundRfids?: string[]
  outboundRfids?: string[]
  deviceInboundRfids?: string[]
  deviceOutboundRfids?: string[]
}): object {
  const filters: object[] = []
  const ownership = siteOwnershipFilter(params)
  if (ownership) {
    filters.push(ownership)
  }
  const deviceOwnership = deviceOwnershipFilter({
    deviceIp: params.deviceIp ?? "",
    inboundRfids: params.deviceInboundRfids,
    outboundRfids: params.deviceOutboundRfids,
  })
  if (deviceOwnership) {
    filters.push(deviceOwnership)
  }
  const taskId = params.taskId?.trim()
  if (taskId) {
    // 与业务 syncDB 推送契约一致：task_id 为 keyword 字符串（数值已转 string）
    filters.push({ term: { task_id: taskId } })
  }
  const statusIn = (params.statusIn ?? []).filter((n) => Number.isFinite(n))
  if (statusIn.length > 0) {
    filters.push({ terms: { status: statusIn } })
  }
  if (params.volumeId != null && Number.isFinite(params.volumeId)) {
    filters.push({ term: { volume_id: Math.trunc(params.volumeId) } })
  }
  const folderPathPrefix = normalizeFolderPathPrefix(params.folderPathPrefix)
  if (folderPathPrefix) {
    const childPrefix =
      folderPathPrefix === "/" ? "/" : `${folderPathPrefix}/`
    filters.push({
      bool: {
        should: [
          { term: { "folder_path.keyword": folderPathPrefix } },
          { prefix: { "folder_path.keyword": childPrefix } },
        ],
        minimum_should_match: 1,
      },
    })
  } else if (params.folderIds && params.folderIds.length > 0) {
    filters.push({
      terms: { folder_id: params.folderIds.map((n) => Math.trunc(n)) },
    })
  } else if (params.folderId != null && Number.isFinite(params.folderId)) {
    filters.push({ term: { folder_id: Math.trunc(params.folderId) } })
  }
  if (params.parentIds && params.parentIds.length > 0) {
    filters.push({
      terms: { parent: params.parentIds.map((n) => Math.trunc(n)) },
    })
  }
  const sourceRecordId = params.sourceRecordId?.trim()
  if (sourceRecordId) {
    filters.push({ term: { source_record_id: sourceRecordId } })
  }
  if (params.restorableOnly) {
    filters.push({ exists: { field: "magazine_rfid" } })
    filters.push({ exists: { field: "slot_order" } })
    filters.push({ exists: { field: "disc_side" } })
    filters.push({ exists: { field: "hash" } })
    filters.push({ exists: { field: "folder_path" } })
    filters.push({
      bool: {
        must_not: [
          { term: { magazine_rfid: "" } },
          { term: { hash: "" } },
          { term: { "folder_path.keyword": "" } },
          { term: { volume_type: 3 } },
        ],
      },
    })
  }
  const docTypes = resolveDocTypes(params)
  if (docTypes.length === 1) {
    filters.push({ term: { doc_type: docTypes[0] } })
  } else {
    filters.push({ terms: { doc_type: docTypes } })
  }
  filters.push({
    bool: {
      should: [
        { term: { deleted: false } },
        { bool: { must_not: { exists: { field: "deleted" } } } },
      ],
      minimum_should_match: 1,
    },
  })

  const keyword = params.q?.trim() ?? ""
  // 不分词，整段包含（等价 LIKE '%关键字%'）。「你好中国」不会命中只有「你好」或只有「中国」。
  // 打在 .keyword / keyword 字段上，避免 standard 把中文拆成单字、把 2025-001.jpg 拆成 2025/001/jpg。
  // 路径/目录名：文件可按父路径命中；文件夹可按 folder_name 命中。
  const must =
    keyword && keyword !== "detect"
      ? [
          {
            bool: {
              should: [
                wildcardContains("file_name.keyword", keyword),
                wildcardContains("folder_name.keyword", keyword),
                wildcardContains("folder_path.keyword", keyword),
                wildcardContains("hash", keyword),
                wildcardContains("extension", keyword),
                wildcardContains("source_record_id", keyword),
              ],
              minimum_should_match: 1,
            },
          },
        ]
      : [{ match_all: {} }]

  return {
    bool: {
      must,
      filter: filters,
    },
  }
}

export async function searchFilesInEs(
  params: EsSearchParams
): Promise<EsSearchResult> {
  if (!isEsConfigured()) {
    return { items: [], nextSearchAfter: null, hasMore: false }
  }

  const limit = Math.min(Math.max(params.limit, 1), 500)
  const body: Record<string, unknown> = {
    size: limit,
    track_total_hits: false,
    query: buildSearchQuery(params),
    // keyword + doc_values；禁止 sort _id（fielddata → CircuitBreakingException）
    sort: [
      { source_site_id: "asc" },
      { source_table: "asc" },
      { source_record_id: "asc" },
    ],
  }

  const after = params.searchAfter?.trim()
  if (after) {
    const cursor = parseSearchAfterCursor(after)
    if (cursor) body.search_after = cursor
  } else if (params.from != null && params.from > 0) {
    body.from = Math.min(params.from, 9_900)
  }

  const timeoutMs =
    typeof params.timeoutMs === "number" &&
    Number.isFinite(params.timeoutMs) &&
    params.timeoutMs > 0
      ? Math.floor(params.timeoutMs)
      : DEFAULT_ES_SEARCH_TIMEOUT_MS

  const url = `${esBaseUrl()}/${esIndex()}/_search`
  const bodyJson = JSON.stringify(body)
  const startedAt = Date.now()

  log.info("search.es_query_start", {
    url,
    index: esIndex(),
    timeoutMs,
    size: limit,
    q: params.q?.trim() || "",
    siteCodes: params.siteCodes.length,
    hasSearchAfter: Boolean(after),
    body: bodyJson.length > ES_LOG_BODY_MAX
      ? `${bodyJson.slice(0, ES_LOG_BODY_MAX)}…`
      : bodyJson,
  })

  let res: Response
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...esAuthHeaders(),
      },
      body: bodyJson,
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (err) {
    const durationMs = Date.now() - startedAt
    const message = err instanceof Error ? err.message : String(err)
    const aborted =
      (err instanceof Error && err.name === "TimeoutError") ||
      (err instanceof Error && err.name === "AbortError") ||
      /aborted|timeout/i.test(message)
    log.error("search.es_query_failed", {
      url,
      index: esIndex(),
      timeoutMs,
      durationMs,
      aborted,
      error: message,
      body:
        bodyJson.length > ES_LOG_BODY_MAX
          ? `${bodyJson.slice(0, ES_LOG_BODY_MAX)}…`
          : bodyJson,
    })
    throw new Error(
      aborted
        ? `es_query_failed: timeout after ${timeoutMs}ms`
        : `es_query_failed: ${message}`
    )
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => "")
    const durationMs = Date.now() - startedAt
    log.error("search.es_query_failed", {
      url,
      index: esIndex(),
      timeoutMs,
      durationMs,
      status: res.status,
      response:
        errText.length > ES_LOG_BODY_MAX
          ? `${errText.slice(0, ES_LOG_BODY_MAX)}…`
          : errText,
      body:
        bodyJson.length > ES_LOG_BODY_MAX
          ? `${bodyJson.slice(0, ES_LOG_BODY_MAX)}…`
          : bodyJson,
    })
    throw new Error(
      `es_query_failed: HTTP ${res.status}${errText ? ` ${errText.slice(0, 500)}` : ""}`
    )
  }

  const json = (await res.json()) as {
    hits?: {
      hits?: Array<{ _id?: string; _source?: EsIndexDocument; sort?: unknown[] }>
    }
  }

  const rawHits = json.hits?.hits ?? []
  const items: EsSearchHit[] = rawHits.map((h) => {
    const source = h._source ?? {}
    return {
      ...source,
      _id: hitCursorId(h, source),
    }
  })

  const lastId = items.length > 0 ? items[items.length - 1]._id : null
  const hasMore = items.length >= limit && Boolean(lastId)
  const durationMs = Date.now() - startedAt

  log.info("search.es_query_ok", {
    url,
    index: esIndex(),
    durationMs,
    hits: items.length,
    hasMore,
    nextSearchAfter: hasMore ? lastId : null,
  })

  return {
    items,
    nextSearchAfter: hasMore ? lastId : null,
    hasMore,
  }
}

/** 与检索同条件的精确命中总数（/_count）；千万级可能较慢，应由前端在条件变化时调用一次 */
export async function countFilesInEs(params: EsCountParams): Promise<number> {
  if (!isEsConfigured()) {
    return 0
  }

  const res = await fetch(`${esBaseUrl()}/${esIndex()}/_count`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...esAuthHeaders(),
    },
    body: JSON.stringify({ query: buildSearchQuery(params) }),
    signal: AbortSignal.timeout(60_000),
  })
  if (!res.ok) {
    throw new Error(`es_count_failed: HTTP ${res.status}`)
  }
  const json = (await res.json()) as { count?: number }
  const n = Number(json.count)
  return Number.isFinite(n) && n >= 0 ? n : 0
}

export type EsMagazineAgg = {
  magazineRfid: string
  count: number
}

export async function lookupFolderDocInEs(opts: {
  sourceSiteId: string
  volumeId: number
  folderId: number
}): Promise<EsSearchHit | null> {
  if (!isEsConfigured()) return null
  const result = await searchFilesInEs({
    q: "",
    siteCodes: [opts.sourceSiteId],
    docTypes: ["folder"],
    volumeId: opts.volumeId,
    sourceRecordId: String(opts.folderId),
    limit: 1,
  })
  return result.items[0] ?? null
}

export async function collectDescendantFolderIdsInEs(opts: {
  sourceSiteId: string
  volumeId: number
  folderId: number
}): Promise<number[]> {
  const ids = new Set<number>([opts.folderId])
  let frontier = [opts.folderId]
  for (let depth = 0; depth < 64 && frontier.length > 0; depth++) {
    const next: number[] = []
    for (let i = 0; i < frontier.length; i += 200) {
      const parentIds = frontier.slice(i, i + 200)
      let searchAfter: string | null = null
      for (let page = 0; page < 400; page++) {
        const result = await searchFilesInEs({
          q: "",
          siteCodes: [opts.sourceSiteId],
          docTypes: ["folder"],
          volumeId: opts.volumeId,
          parentIds,
          limit: 500,
          searchAfter,
        })
        for (const doc of result.items) {
          const id = Number(doc.source_record_id)
          if (!Number.isFinite(id) || ids.has(id)) continue
          ids.add(id)
          next.push(id)
        }
        if (!result.hasMore || !result.nextSearchAfter) break
        searchAfter = result.nextSearchAfter
      }
    }
    frontier = next
  }
  return [...ids]
}

/** 文件夹文件按盘笼 RFID 汇总（全量，非当前页） */
export async function aggregateFolderMagazinesInEs(
  params: EsCountParams,
): Promise<{ total: number; magazines: EsMagazineAgg[]; missingRfid: number }> {
  if (!isEsConfigured()) {
    return { total: 0, magazines: [], missingRfid: 0 }
  }

  const query = buildSearchQuery(params)
  const res = await fetch(`${esBaseUrl()}/${esIndex()}/_search`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...esAuthHeaders(),
    },
    body: JSON.stringify({
      size: 0,
      track_total_hits: true,
      query,
      aggs: {
        by_rfid: {
          terms: { field: "magazine_rfid", size: 10000, missing: "" },
        },
      },
    }),
    signal: AbortSignal.timeout(60_000),
  })
  if (!res.ok) {
    throw new Error(`es_agg_failed: HTTP ${res.status}`)
  }
  const json = (await res.json()) as {
    hits?: { total?: number | { value?: number } }
    aggregations?: {
      by_rfid?: { buckets?: Array<{ key?: string; doc_count?: number }> }
    }
  }
  const totalRaw = json.hits?.total
  const total =
    typeof totalRaw === "number"
      ? totalRaw
      : Number(totalRaw?.value ?? 0)
  const buckets = json.aggregations?.by_rfid?.buckets ?? []
  const magazines: EsMagazineAgg[] = []
  let missingRfid = 0
  for (const b of buckets) {
    const key = String(b.key ?? "").trim()
    const count = Number(b.doc_count ?? 0)
    if (!Number.isFinite(count) || count <= 0) continue
    if (!key) {
      missingRfid += count
      continue
    }
    magazines.push({ magazineRfid: key, count })
  }
  return {
    total: Number.isFinite(total) && total >= 0 ? total : 0,
    magazines,
    missingRfid,
  }
}

export async function indexFileInEs(
  doc: EsFileDocument
): Promise<{ id: string }> {
  if (!isEsConfigured()) {
    throw new Error("es_not_configured")
  }
  const res = await fetch(`${esBaseUrl()}/${esIndex()}/_doc`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...esAuthHeaders(),
    },
    body: JSON.stringify(doc),
    signal: AbortSignal.timeout(5000),
  })
  if (!res.ok) {
    throw new Error(`es_index_failed: HTTP ${res.status}`)
  }
  const json = (await res.json()) as { _id?: string }
  return { id: json._id ?? "" }
}
