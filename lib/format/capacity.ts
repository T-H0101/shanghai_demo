/**
 * 容量字节格式化 / 解析（总控全局共用）
 * 进制由用户偏好决定：1000（默认，对齐业务）或 1024（二进制）
 */

export type CapacityUnitBase = 1000 | 1024

export const CAPACITY_UNIT_STORAGE_KEY = "udp_capacity_unit_base"
export const CAPACITY_UNIT_COOKIE = "udp_capacity_unit_base"
export const DEFAULT_CAPACITY_UNIT_BASE: CapacityUnitBase = 1000

const UNITS = ["B", "KB", "MB", "GB", "TB", "PB"] as const

/** 向零截断小数（对齐业务 formatCapacityBytes，非四舍五入） */
export function truncateDecimal(value: number, digits = 2): number {
  const num = Number(value)
  if (!Number.isFinite(num)) return 0
  const d = Math.max(0, Math.min(20, Number(digits) || 0))
  const sign = num < 0 ? -1 : 1
  const str = String(Math.abs(num))
  const sci = /^(\d+)(?:\.(\d+))?e([+-]?\d+)$/i.exec(str)
  let plain = str
  if (sci) {
    const digitsPart = sci[1] + (sci[2] || "")
    const exp = parseInt(sci[3], 10)
    const point = sci[1].length + exp
    if (point <= 0) plain = `0.${"0".repeat(-point)}${digitsPart}`
    else if (point >= digitsPart.length) plain = `${digitsPart}${"0".repeat(point - digitsPart.length)}`
    else plain = `${digitsPart.slice(0, point)}.${digitsPart.slice(point)}`
  }
  const dot = plain.indexOf(".")
  if (dot < 0) return sign * Number(plain)
  const intPart = plain.slice(0, dot) || "0"
  if (d === 0) return sign * Number(intPart)
  const frac = plain.slice(dot + 1, dot + 1 + d)
  if (!frac) return sign * Number(intPart)
  return sign * Number(`${intPart}.${frac}`)
}

export function normalizeCapacityUnitBase(raw: unknown): CapacityUnitBase {
  const n = typeof raw === "string" ? Number(raw.trim()) : Number(raw)
  if (n === 1024) return 1024
  if (n === 1000) return 1000
  return DEFAULT_CAPACITY_UNIT_BASE
}

/**
 * 字节 → 可读容量
 * @param empty 无效/空时返回值，默认 "—"
 */
export function formatCapacityBytes(
  value: number | string | null | undefined,
  options?: {
    base?: CapacityUnitBase
    /** 默认 false：带单位；true 只返回数字 */
    noUnit?: boolean
    empty?: string
    /** 小数位，默认 2（截断） */
    digits?: number
  },
): string {
  const base = options?.base ?? DEFAULT_CAPACITY_UNIT_BASE
  const empty = options?.empty ?? "—"
  const digits = options?.digits ?? 2
  if (value == null || value === "") return empty
  const num = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(num) || num <= 0) {
    return options?.noUnit ? "0" : `0 ${UNITS[0]}`
  }
  if (num < 1) {
    return options?.noUnit ? String(num) : `${num} ${UNITS[0]}`
  }

  let size = num
  let index = 0
  while (size >= base && index < UNITS.length - 1) {
    size /= base
    index++
  }
  size = truncateDecimal(size, digits)
  if (options?.noUnit) return String(size)
  return `${size} ${UNITS[index]}`
}

/** 解析 "130.4 GB" / "140GB" → 字节（按指定进制） */
export function parseCapacityLabel(
  value: string | null | undefined,
  base: CapacityUnitBase = DEFAULT_CAPACITY_UNIT_BASE,
): number {
  if (!value) return 0
  const match = String(value).trim().match(/^([\d.]+)\s*(B|KB|MB|GB|TB|PB)$/i)
  if (!match) return 0
  const unitIndex = UNITS.indexOf(match[2].toUpperCase() as (typeof UNITS)[number])
  if (unitIndex < 0) return 0
  return Number(match[1]) * base ** unitIndex
}

/** 拆成数值与单位，供 KPI 两行展示 */
export function splitCapacityLabel(label: string | null | undefined): {
  value: string
  unit: string
} {
  if (!label || label === "—") return { value: "—", unit: "" }
  const match = String(label).trim().match(/^([\d.]+)\s*([A-Za-z]+)$/)
  if (!match) return { value: label, unit: "" }
  return { value: match[1], unit: match[2] }
}
