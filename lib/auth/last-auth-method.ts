/**
 * 客户端记忆上次登录方式，供会话过期后单入口回跳。
 * 不依赖已失效的会话 cookie。
 */

export type LastAuthMethod = "local" | "adfs"

const STORAGE_KEY = "unified.lastAuthMethod"

export function rememberLastAuthMethod(method: LastAuthMethod): void {
  if (typeof window === "undefined") return
  try {
    localStorage.setItem(STORAGE_KEY, method)
  } catch {
    /* ignore */
  }
}

/** 从会话 provider 同步记忆（oidc 与 adfs 均走企业 SSO） */
export function rememberAuthProvider(
  provider: "local" | "adfs" | "oidc" | string | null | undefined,
): void {
  if (provider === "adfs" || provider === "oidc") {
    rememberLastAuthMethod("adfs")
  } else if (provider === "local") {
    rememberLastAuthMethod("local")
  }
}

export function getLastAuthMethod(): LastAuthMethod | null {
  if (typeof window === "undefined") return null
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    if (v === "local" || v === "adfs") return v
  } catch {
    /* ignore */
  }
  return null
}

/** 会话过期后的重新登录入口 */
export function resolveReLoginHref(returnPath?: string): string {
  const method = getLastAuthMethod()
  if (method === "adfs") {
    return "/api/auth/sso/start"
  }
  const path =
    returnPath && returnPath.startsWith("/") && !returnPath.startsWith("//")
      ? returnPath
      : typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search}`
        : "/"
  if (path && path !== "/login" && !path.startsWith("/login?")) {
    return `/login?returnUrl=${encodeURIComponent(path)}`
  }
  return "/login"
}
