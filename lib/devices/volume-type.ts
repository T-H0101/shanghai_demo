/**
 * tbl_logical_volume.type → 总控 VolumeDTO / 中心库 volume_type / 展示文案
 *
 * 源注释 (disc_files.sql):
 * 1光盘卷；2磁盘卷（NAS）；3硬盘卷；5磁带库卷；6光盘校验卷；7磁带机卷；8接收中转卷
 *
 * 业务前端展示 (LongTermStorage-ui VolumeManagement.volumeTypeNameObj):
 * 0组合卷；1光存储卷；2/3磁存储卷；5磁带存储卷
 *
 * 分组对齐业务树: 光(1) / 磁(2,3) / 磁带(5) / 组合(0)
 */

import type { VolumeType } from "@/lib/api/dto"

/** 业务数字枚举 → 展示文案（优先对齐业务 UI，细类用 schema） */
export const VOLUME_TYPE_SOURCE_LABELS: Record<string, string> = {
  "0": "组合卷",
  "1": "光存储卷",
  "2": "磁存储卷",
  "3": "磁存储卷",
  "5": "磁带存储卷",
  "6": "光盘校验卷",
  "7": "磁带机卷",
  "8": "接收中转卷",
}

/** DTO 档位 → 列表/筛选主文案（对齐业务树） */
export const VOLUME_TYPE_DTO_LABELS: Record<VolumeType, string> = {
  optical: "光存储卷",
  magnetic: "磁存储卷",
  tape: "磁带存储卷",
  composite: "组合卷",
}

/** 数字 type → 中心库规范化存储值 */
const SOURCE_CODE_TO_STORAGE: Record<string, string> = {
  "0": "composite",
  "1": "optical",
  "2": "magnetic",
  "3": "hard_disk",
  "5": "tape",
  "6": "optical_verify",
  "7": "tape_drive",
  "8": "transit",
}

/** 数字 type → DTO 分组（对齐业务树） */
const SOURCE_CODE_TO_DTO: Record<string, VolumeType> = {
  "0": "composite",
  "1": "optical",
  "2": "magnetic",
  "3": "magnetic",
  "5": "tape",
  "6": "optical",
  "7": "tape",
  "8": "composite",
}

/** 已规范化 / 历史英文值 → DTO */
const STORAGE_TO_DTO: Record<string, VolumeType> = {
  optical: "optical",
  optical_verify: "optical",
  magnetic: "magnetic",
  hard_disk: "magnetic",
  hdd: "magnetic",
  tape: "tape",
  tape_drive: "tape",
  composite: "composite",
  transit: "composite",
}

/** 存储键 → 精确展示文案 */
const STORAGE_LABELS: Record<string, string> = {
  optical: "光存储卷",
  optical_verify: "光盘校验卷",
  magnetic: "磁存储卷",
  hard_disk: "磁存储卷",
  hdd: "磁存储卷",
  tape: "磁带存储卷",
  tape_drive: "磁带机卷",
  composite: "组合卷",
  transit: "接收中转卷",
}

function normalizeKey(raw: string | number | null | undefined): string | null {
  if (raw == null || raw === "") return null
  return String(raw).trim().toLowerCase()
}

/** API / Adapter：任意 volume_type → VolumeDTO.type */
export function mapVolumeTypeToDto(raw: string | number | null | undefined): VolumeType {
  const key = normalizeKey(raw)
  if (!key) return "composite"
  return SOURCE_CODE_TO_DTO[key] ?? STORAGE_TO_DTO[key] ?? "composite"
}

/** 展示文案：优先业务 UI / schema 精确名，再回落到 DTO 档位名 */
export function mapVolumeTypeLabel(raw: string | number | null | undefined): string {
  const key = normalizeKey(raw)
  if (!key) return VOLUME_TYPE_DTO_LABELS.composite
  return (
    VOLUME_TYPE_SOURCE_LABELS[key] ??
    STORAGE_LABELS[key] ??
    VOLUME_TYPE_DTO_LABELS[mapVolumeTypeToDto(raw)]
  )
}

/**
 * 同步入库：把业务 type 规范化为英文枚举再写入 unified_volumes.volume_type。
 */
export function canonicalizeVolumeTypeForStorage(raw: unknown): string | null {
  if (raw == null || raw === "") return null
  const key = String(raw).trim().toLowerCase()
  if (SOURCE_CODE_TO_STORAGE[key]) return SOURCE_CODE_TO_STORAGE[key]
  if (key === "hdd") return "hard_disk"
  if (STORAGE_TO_DTO[key] || STORAGE_LABELS[key]) {
    return key === "hard_disk" ? "hard_disk" : key
  }
  return key
}

/**
 * 业务逻辑卷列表可见类型（对齐 store_allocation_list 默认 type in (1,2,3,5)）
 * 排除：6 光盘校验卷 / 7 磁带机卷 / 8 接收中转卷
 * 组合卷不在本白名单：由 unified_workspaces(ws_type∈{2,3}) 另拼进列表（见 loadCompositeVolumes）
 */
export const BUSINESS_LIST_VOLUME_TYPES = [
  "optical",
  "magnetic",
  "hard_disk",
  "hdd",
  "tape",
  "1",
  "2",
  "3",
  "5",
] as const

/**
 * 业务列表可见 del_flag（对齐 store_allocation_list：del_flag in (0,3)）
 * status 列由同步写入 del_flag；NULL 视为未标注、保留展示
 */
export const BUSINESS_LIST_VOLUME_STATUS = ["0", "3"] as const

/** 列表筛选：DTO type → DB volume_type（不含校验卷/中转卷等业务默认不展示类型） */
export function volumeTypeFilterValues(dtoType: string): string[] {
  switch (dtoType) {
    case "optical":
      return ["optical", "1"]
    case "magnetic":
      return ["magnetic", "hard_disk", "hdd", "2", "3"]
    case "tape":
      return ["tape", "5"]
    case "composite":
      return ["composite", "0"]
    default:
      return [dtoType]
  }
}

function sqlTextArrayLiteral(values: readonly string[]): string {
  return `ARRAY[${values.map((v) => `'${v.replace(/'/g, "''")}'`).join(", ")}]::text[]`
}

/**
 * SQL 片段：业务卷列表可见性（类型 + 状态），参数化版本
 * @param alias 表别名，如 "v"
 * @param startParam 下一个 $N 参数序号
 */
export function businessVolumeListVisibilitySql(
  alias: string,
  startParam: number,
): { sql: string; params: unknown[]; nextParam: number } {
  const a = alias ? `${alias}.` : ""
  const typeParam = startParam
  const statusParam = startParam + 1
  return {
    sql:
      `${a}volume_type = ANY($${typeParam})` +
      ` AND (${a}status IS NULL OR TRIM(COALESCE(${a}status::text, '')) = ''` +
      ` OR ${a}status::text = ANY($${statusParam}))`,
    params: [
      [...BUSINESS_LIST_VOLUME_TYPES],
      [...BUSINESS_LIST_VOLUME_STATUS],
    ],
    nextParam: startParam + 2,
  }
}

/**
 * 字面量 SQL（用于已固定 $1 站点 scope、不便再占位的聚合查询）
 * 对齐 store_allocation_list 逻辑卷部分：type in(1,2,3,5) 且 del_flag in(0,3)
 * （组合卷另计，不在本条件）
 */
export function businessVolumeListVisibilitySqlLiteral(alias = "v"): string {
  const a = alias ? `${alias}.` : ""
  return (
    `${a}volume_type = ANY(${sqlTextArrayLiteral(BUSINESS_LIST_VOLUME_TYPES)})` +
    ` AND (${a}status IS NULL OR TRIM(COALESCE(${a}status::text, '')) = ''` +
    ` OR ${a}status::text = ANY(${sqlTextArrayLiteral(BUSINESS_LIST_VOLUME_STATUS)}))`
  )
}
