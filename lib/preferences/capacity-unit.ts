/**
 * 容量进制用户偏好（localStorage + cookie，供前端与 API 共用）
 */

import {
  CAPACITY_UNIT_COOKIE,
  CAPACITY_UNIT_STORAGE_KEY,
  DEFAULT_CAPACITY_UNIT_BASE,
  normalizeCapacityUnitBase,
  type CapacityUnitBase,
} from "@/lib/format/capacity"

export {
  CAPACITY_UNIT_COOKIE,
  CAPACITY_UNIT_STORAGE_KEY,
  DEFAULT_CAPACITY_UNIT_BASE,
  type CapacityUnitBase,
}

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60

export function readCapacityUnitBaseFromCookieHeader(
  cookieHeader: string | null | undefined,
): CapacityUnitBase {
  if (!cookieHeader) return DEFAULT_CAPACITY_UNIT_BASE
  const parts = cookieHeader.split(";")
  for (const part of parts) {
    const [k, ...rest] = part.trim().split("=")
    if (k === CAPACITY_UNIT_COOKIE) {
      return normalizeCapacityUnitBase(rest.join("="))
    }
  }
  return DEFAULT_CAPACITY_UNIT_BASE
}

/** 浏览器端读取当前偏好（优先 localStorage，再 cookie） */
export function readCapacityUnitBaseClient(): CapacityUnitBase {
  if (typeof window === "undefined") return DEFAULT_CAPACITY_UNIT_BASE
  try {
    const fromLs = window.localStorage.getItem(CAPACITY_UNIT_STORAGE_KEY)
    if (fromLs != null) return normalizeCapacityUnitBase(fromLs)
  } catch {
    /* ignore */
  }
  try {
    const match = document.cookie
      .split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith(`${CAPACITY_UNIT_COOKIE}=`))
    if (match) return normalizeCapacityUnitBase(match.slice(CAPACITY_UNIT_COOKIE.length + 1))
  } catch {
    /* ignore */
  }
  return DEFAULT_CAPACITY_UNIT_BASE
}

export function writeCapacityUnitBaseClient(base: CapacityUnitBase): void {
  if (typeof window === "undefined") return
  const value = String(normalizeCapacityUnitBase(base))
  try {
    window.localStorage.setItem(CAPACITY_UNIT_STORAGE_KEY, value)
  } catch {
    /* ignore */
  }
  try {
    const secure = window.location.protocol === "https:" ? "; Secure" : ""
    document.cookie = `${CAPACITY_UNIT_COOKIE}=${value}; Path=/; Max-Age=${ONE_YEAR_SECONDS}; SameSite=Lax${secure}`
  } catch {
    /* ignore */
  }
}

export function capacityUnitBaseLabel(base: CapacityUnitBase): string {
  return base === 1024 ? "1024（二进制）" : "1000（默认，与业务系统一致）"
}
