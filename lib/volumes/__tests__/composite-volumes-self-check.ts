/**
 * 组合卷解析自检
 * 运行: pnpm exec tsx lib/volumes/__tests__/composite-volumes-self-check.ts
 */

import { parseCompositeLookupId } from "../composite-volumes"

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg)
}

assert(parseCompositeLookupId("ws_1")?.wsId === "1", "ws_1")
assert(parseCompositeLookupId("ws_12")?.wsId === "12", "ws_12")
assert(parseCompositeLookupId("WS_3")?.wsId === "3", "case")
assert(parseCompositeLookupId("vol_1") == null, "not composite")
assert(parseCompositeLookupId("1") == null, "plain id")

console.log("composite-volumes-self-check: PASS")
