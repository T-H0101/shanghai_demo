/**
 * 设备容量聚合 — 对齐 MultimediumCentral lib_libCap（无 DB）
 * 运行: pnpm exec tsx lib/site/__tests__/site-storage-self-check.ts
 */

import {
  computeDeviceCap,
  isOnlineMagazine,
  type MagRef,
  type SlotAgg,
} from "../site-storage"

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg)
}

const discCap = 100 * 1024 * 1024 * 1024 // 100 GiB / 面

const typeMap = new Map([[1, { disc_cap: discCap, disc_side: 1 }]])

function slot(
  disc_type: number,
  sides: number,
  restPerSide: number,
  opts?: { serial?: boolean },
): SlotAgg {
  const max = discCap * sides
  const rest = restPerSide * sides
  const withSerial = opts?.serial !== false
  return {
    disc_type,
    max_cap: max,
    rest_cap: rest,
    total: sides,
    total_slot: sides,
    max_cap_serial: withSerial ? max : 0,
    rest_cap_serial: withSerial ? rest : 0,
    total_serial: withSerial ? sides : 0,
  }
}

// ── isOnlineMagazine ─────────────────────────────────────────
assert(isOnlineMagazine("1", {}), "position 有值 → 在线")
assert(isOnlineMagazine("0", {}), "position=0 → 在线")
assert(isOnlineMagazine(null, { mag_order: 2 }), "raw.mag_order → 在线")
assert(!isOnlineMagazine(null, {}), "无 position/mag_order → 离线")
assert(!isOnlineMagazine("", { mag_order: "" }), "空串 → 离线")

// ── 光盘库：离线盘笼不计入（修复「总容量被放大」）────────────
const onlineMag: MagRef = { mag_id: "m1", disc_type: 1, online: true }
const offlineMag: MagRef = { mag_id: "m2", disc_type: 1, online: false }
const slotMap = new Map<string, SlotAgg[]>([
  ["m1", [slot(1, 10, discCap), slot(2, 20, 0), slot(3, 5, discCap / 2)]],
  // 离线笼若误计入会把总容量放大约 3 倍
  ["m2", [slot(1, 10, discCap), slot(2, 20, 0), slot(3, 5, discCap / 2)]],
  ["m2b", [slot(1, 10, discCap), slot(2, 20, 0), slot(3, 5, discCap / 2)]],
])

const onlyOnline = computeDeviceCap(
  6, // 三代库
  [onlineMag, offlineMag, { mag_id: "m2b", disc_type: 1, online: false }],
  slotMap,
  typeMap,
)

const sidesOnline = 10 + 20 + 5
const expectedTotal = sidesOnline * discCap
const expectedRest = 10 * discCap + 5 * (discCap / 2) // type1 + type3；满盘 type2 不计 rest
assert(onlyOnline.total_cap === expectedTotal, `仅在线笼 total，got ${onlyOnline.total_cap}`)
assert(onlyOnline.rest_cap === expectedRest, `仅在线笼 rest，got ${onlyOnline.rest_cap}`)
assert(
  onlyOnline.used_cap === expectedTotal - expectedRest,
  `used = total - rest，got ${onlyOnline.used_cap}`,
)

// 旧错误口径（含离线笼）约为 3 倍
const wrongTotal = expectedTotal * 3
assert(onlyOnline.total_cap * 3 === wrongTotal, "对照：3 笼全计会 ×3")
assert(onlyOnline.total_cap !== wrongTotal, "修复后不得再 ×3")

// ── 光盘库：disc_type=4 损坏不计入 ───────────────────────────
const withDamaged = new Map<string, SlotAgg[]>([
  ["m1", [slot(1, 10, discCap), slot(4, 50, 0)]],
])
const capNoDamage = computeDeviceCap(
  6,
  [{ mag_id: "m1", disc_type: 1, online: true }],
  withDamaged,
  typeMap,
)
assert(capNoDamage.total_cap === 10 * discCap, "损坏盘 type4 不计入总容量")

// ── 光盘库：盘型缺失则跳过该笼 ───────────────────────────────
const skipMissingType = computeDeviceCap(
  6,
  [{ mag_id: "m1", disc_type: 99, online: true }],
  slotMap,
  typeMap,
)
assert(skipMissingType.total_cap === 0, "盘型缺失不退回 SUM(max_cap)")

// ── 硬盘库：仅 serial_num 非空 ───────────────────────────────
const hdSlots = new Map<string, SlotAgg[]>([
  [
    "hm1",
    [
      {
        disc_type: 1,
        max_cap: 1000,
        rest_cap: 800,
        total: 1,
        total_slot: 1,
        max_cap_serial: 500,
        rest_cap_serial: 400,
        total_serial: 1,
      },
    ],
  ],
])
const hdCap = computeDeviceCap(
  8,
  [{ mag_id: "hm1", disc_type: 0, online: true }],
  hdSlots,
  typeMap,
)
assert(hdCap.total_cap === 500, "硬盘库用 serial 容量")
assert(hdCap.rest_cap === 400, "硬盘库 rest 来自 type1 serial")
assert(hdCap.used_cap === 100, "硬盘库 used")

// ── 离线库容量为 0 ───────────────────────────────────────────
const offlineLib = computeDeviceCap(
  2,
  [{ mag_id: "m1", disc_type: 1, online: true }],
  slotMap,
  typeMap,
)
assert(offlineLib.total_cap === 0 && offlineLib.used_cap === 0, "离线库容量为 0")

console.log("site-storage-self-check: OK")
