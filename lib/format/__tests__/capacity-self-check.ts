/**
 * 容量进制格式化自检（无 DB）
 * 运行: pnpm exec tsx lib/format/__tests__/capacity-self-check.ts
 */

import {
  formatCapacityBytes,
  parseCapacityLabel,
  normalizeCapacityUnitBase,
} from "../capacity"

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg)
}

const bytes140TB_1000 = 140 * 1000 ** 4
const bytes140TB_1024 = 140 * 1024 ** 4

assert(normalizeCapacityUnitBase("1000") === 1000, "normalize 1000")
assert(normalizeCapacityUnitBase("1024") === 1024, "normalize 1024")
assert(normalizeCapacityUnitBase("999") === 1000, "normalize fallback → default 1000")

assert(
  formatCapacityBytes(bytes140TB_1000, { base: 1000 }) === "140 TB",
  `1000 base label, got ${formatCapacityBytes(bytes140TB_1000, { base: 1000 })}`,
)
assert(
  formatCapacityBytes(bytes140TB_1024, { base: 1024 }) === "140 TB",
  `1024 base label, got ${formatCapacityBytes(bytes140TB_1024, { base: 1024 })}`,
)

// 同一字节数：1000 进制展示更大数值
const sameBytes = 140 * 1000 ** 4
const label1000 = formatCapacityBytes(sameBytes, { base: 1000 })
const label1024 = formatCapacityBytes(sameBytes, { base: 1024 })
assert(label1000 === "140 TB", `sameBytes@1000 → 140 TB, got ${label1000}`)
assert(label1024.includes("TB") || label1024.includes("GB"), `sameBytes@1024 got ${label1024}`)
assert(label1000 !== label1024, "同一字节在 1000/1024 下展示不同")

assert(parseCapacityLabel("140 TB", 1000) === bytes140TB_1000, "parse 1000")
assert(parseCapacityLabel("140 TB", 1024) === bytes140TB_1024, "parse 1024")

console.log("capacity-self-check: PASS")
