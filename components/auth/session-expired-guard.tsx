"use client"

/**
 * 全局 401：业务 API 会话失效时弹框，确认后跳转登录 / ADFS。
 * 不拦截登录页自身与 auth 探测接口，避免循环。
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { SESSION_EXPIRED_MESSAGE } from "@/lib/api/http-error"

const IGNORE_PATH_PREFIXES = [
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/session",
  "/api/auth/sso/",
  "/api/auth/available-sites",
  "/api/sync/push",
  "/api/sync/package",
]

type NotifyFn = () => void

let notifySessionExpiredImpl: NotifyFn | null = null

/** 业务代码在已知 401 时也可主动唤起（与 fetch 拦截共用同一弹框） */
export function notifySessionExpired(): void {
  notifySessionExpiredImpl?.()
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input
  if (input instanceof URL) return input.href
  if (typeof Request !== "undefined" && input instanceof Request) return input.url
  return String(input)
}

function shouldHandleUnauthorized(url: string): boolean {
  try {
    const path = url.startsWith("http")
      ? new URL(url).pathname
      : (url.split("?")[0] || "")
    if (!path.startsWith("/api/")) return false
    for (const p of IGNORE_PATH_PREFIXES) {
      if (path === p || path.startsWith(p)) return false
    }
    return true
  } catch {
    return false
  }
}

export function SessionExpiredGuard({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const armedRef = useRef(false)

  const show = useCallback(() => {
    if (armedRef.current) return
    // 已在登录页则不弹
    if (typeof window !== "undefined" && window.location.pathname.startsWith("/login")) {
      return
    }
    armedRef.current = true
    setOpen(true)
  }, [])

  useEffect(() => {
    notifySessionExpiredImpl = show
    return () => {
      if (notifySessionExpiredImpl === show) notifySessionExpiredImpl = null
    }
  }, [show])

  useEffect(() => {
    if (typeof window === "undefined") return
    const original = window.fetch.bind(window)

    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const res = await original(input, init)
      if (res.status === 401) {
        const url = requestUrl(input)
        if (shouldHandleUnauthorized(url)) {
          show()
        }
      }
      return res
    }

    return () => {
      window.fetch = original
    }
  }, [show])

  const goLogin = () => {
    setOpen(false)
    window.location.assign("/login")
  }

  const goAdfs = () => {
    setOpen(false)
    window.location.assign("/api/auth/sso/start")
  }

  return (
    <>
      {children}
      <Dialog
        open={open}
        onOpenChange={(v) => {
          // 不允许点遮罩关掉后继续操作；关闭即去登录
          if (!v) goLogin()
        }}
      >
        <DialogContent
          className="max-w-sm"
          onPointerDownOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>{SESSION_EXPIRED_MESSAGE}</DialogTitle>
            <DialogDescription>
              当前会话已失效，请重新登录后再继续操作。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 sm:flex-col sm:space-x-0">
            <Button className="w-full" onClick={goLogin} data-testid="session-expired-login">
              确定，去登录
            </Button>
            <Button
              variant="outline"
              className="w-full"
              onClick={goAdfs}
              data-testid="session-expired-adfs"
            >
              企业 AD 登录
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
