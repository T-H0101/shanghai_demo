/**
 * 卷类型 / 业务列表可见性自检
 * 运行: pnpm exec tsx lib/devices/__tests__/volume-type-self-check.ts
 */

import {
  BUSINESS_LIST_VOLUME_TYPES,
  businessVolumeListVisibilitySql,
  businessVolumeListVisibilitySqlLiteral,
  mapVolumeTypeLabel,
  volumeTypeFilterValues,
} from "../volume-type"

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg)
}

assert(mapVolumeTypeLabel("6") === "光盘校验卷", "type 6 label")
assert(mapVolumeTypeLabel("optical_verify") === "光盘校验卷", "optical_verify label")
assert(!volumeTypeFilterValues("optical").includes("optical_verify"), "optical filter 不含校验卷")
assert(!volumeTypeFilterValues("optical").includes("6"), "optical filter 不含 6")
assert(BUSINESS_LIST_VOLUME_TYPES.includes("optical"), "list 含 optical")
assert(!(BUSINESS_LIST_VOLUME_TYPES as readonly string[]).includes("optical_verify"), "list 不含校验卷")

const vis = businessVolumeListVisibilitySql("v", 2)
assert(vis.sql.includes("$2") && vis.sql.includes("$3"), "param placeholders")
assert(vis.nextParam === 4, "nextParam")

const lit = businessVolumeListVisibilitySqlLiteral("v")
assert(lit.includes("optical"), "literal types")
assert(!lit.includes("optical_verify"), "literal 不含校验卷")
assert(lit.includes("'0'") && lit.includes("'3'"), "literal status 0/3")

console.log("volume-type-self-check: PASS")
