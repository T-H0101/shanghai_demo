import type { NextRequest } from "next/server"
import {
  DEFAULT_CAPACITY_UNIT_BASE,
  type CapacityUnitBase,
} from "@/lib/format/capacity"
import { readCapacityUnitBaseFromCookieHeader } from "@/lib/preferences/capacity-unit"

/** API Route 从 Cookie 读取用户容量进制偏好 */
export function capacityBaseFromRequest(request: NextRequest | Request): CapacityUnitBase {
  if ("cookies" in request && typeof request.cookies?.get === "function") {
    const v = request.cookies.get("udp_capacity_unit_base")?.value
    if (v === "1000") return 1000
    if (v === "1024") return 1024
  }
  const header =
    "headers" in request ? request.headers.get("cookie") : null
  return readCapacityUnitBaseFromCookieHeader(header) || DEFAULT_CAPACITY_UNIT_BASE
}
