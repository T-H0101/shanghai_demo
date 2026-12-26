/** 统一检索文档类型：文件 / 文件夹 */

export type SearchDocType = "file" | "folder"

const VALID = new Set<SearchDocType>(["file", "folder"])

/**
 * 解析 URL 中的 docType / docTypes（支持重复参数与逗号分隔）。
 * 无有效值时返回 null（调用方应拒绝检索）。
 */
export function parseSearchDocTypes(params: URLSearchParams): SearchDocType[] | null {
  const raw: string[] = []
  for (const key of ["docTypes", "docType"] as const) {
    for (const value of params.getAll(key)) {
      for (const part of value.split(",")) {
        const trimmed = part.trim().toLowerCase()
        if (trimmed) raw.push(trimmed)
      }
    }
  }
  const selected = new Set<SearchDocType>()
  for (const part of raw) {
    if (VALID.has(part as SearchDocType)) {
      selected.add(part as SearchDocType)
    }
  }
  if (selected.size === 0) return null
  // 稳定顺序：file 在前
  const ordered: SearchDocType[] = []
  if (selected.has("file")) ordered.push("file")
  if (selected.has("folder")) ordered.push("folder")
  return ordered
}

export function serializeSearchDocTypes(types: SearchDocType[]): string {
  return types.join(",")
}
