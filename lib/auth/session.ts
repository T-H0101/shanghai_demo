import type { AuthSession } from "@/lib/types/auth"
import { rememberAuthProvider } from "@/lib/auth/last-auth-method"

/** 客户端会话缓存：避免换页时 RouteGuard / 侧栏反复整页转圈 */
let cachedSession: AuthSession | null | undefined
let cachedAt = 0
let inflight: Promise<AuthSession | null> | null = null

/** 会话过期时间（ms epoch）与签发 TTL，供 KeepAlive 半寿命续期 */
let sessionExpiresAt: number | null = null
let sessionTtlSeconds: number | null = null

const CACHE_TTL_MS = 30_000

/** 同步读取缓存（undefined = 尚未拉过） */
export function getCachedSession(): AuthSession | null | undefined {
  return cachedSession
}

export function getSessionExpiry(): {
  expiresAt: number | null
  ttlSeconds: number | null
} {
  return { expiresAt: sessionExpiresAt, ttlSeconds: sessionTtlSeconds }
}

export function noteSessionExpiry(input: {
  expiresAt: number
  ttlSeconds: number
}): void {
  if (Number.isFinite(input.expiresAt) && input.expiresAt > 0) {
    sessionExpiresAt = input.expiresAt
  }
  if (Number.isFinite(input.ttlSeconds) && input.ttlSeconds > 0) {
    sessionTtlSeconds = input.ttlSeconds
  }
}

export function invalidateSessionCache(): void {
  cachedSession = undefined
  cachedAt = 0
  inflight = null
  sessionExpiresAt = null
  sessionTtlSeconds = null
}

export async function getSession(options?: { force?: boolean }): Promise<AuthSession | null> {
  const force = options?.force === true
  if (
    !force &&
    cachedSession !== undefined &&
    Date.now() - cachedAt < CACHE_TTL_MS
  ) {
    return cachedSession
  }
  if (!force && inflight) return inflight

  inflight = (async () => {
    try {
      const response = await fetch("/api/auth/me", {
        cache: "no-store",
        credentials: "include",
      })
      if (!response.ok) {
        cachedSession = null
        cachedAt = Date.now()
        sessionExpiresAt = null
        sessionTtlSeconds = null
        return null
      }
      const payload = await response.json()
      const user = (payload?.data?.user ?? null) as AuthSession | null
      cachedSession = user
      cachedAt = Date.now()
      if (user?.provider) rememberAuthProvider(user.provider)
      const expiresAt = Number(payload?.data?.expiresAt)
      const expiresInSeconds = Number(payload?.data?.expiresInSeconds)
      if (Number.isFinite(expiresAt) && expiresAt > 0) {
        const ttl =
          Number.isFinite(expiresInSeconds) && expiresInSeconds > 0
            ? expiresInSeconds
            : Math.max(1, Math.round((expiresAt - Date.now()) / 1000))
        noteSessionExpiry({ expiresAt, ttlSeconds: ttl })
      }
      return user
    } finally {
      inflight = null
    }
  })()

  return inflight
}

export async function isAuthenticated(): Promise<boolean> {
  return Boolean(await getSession())
}

export async function clearSession(): Promise<string | null> {
  invalidateSessionCache()
  const response = await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "include",
  })
  const payload = await response.json().catch(() => null)
  const url = payload?.data?.adfsLogoutUrl
  return typeof url === "string" && url.length > 0 ? url : null
}
