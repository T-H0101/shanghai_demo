"use client"

/**
 * 滑动续期补充：有操作时，若会话已进入后半段寿命则 POST /api/auth/refresh。
 * 主路径是服务端 withApiLog 重签 cookie；此处覆盖未包 withApiLog 的接口与纯闲置页面。
 */

import { useEffect, useRef } from "react"
import { notifySessionExpired } from "@/components/auth/session-expired-guard"
import {
  getSessionExpiry,
  noteSessionExpiry,
} from "@/lib/auth/session"

/** 轮询间隔：短 TTL（如 10s）下也要能赶上半寿命 */
const CHECK_INTERVAL_MS = 2_000
/** 两次 refresh 最小间隔，避免打爆 */
const MIN_REFRESH_GAP_MS = 2_000

export function SessionKeepAlive() {
  const lastActivityAtRef = useRef(0)
  const lastRefreshAtRef = useRef(0)
  const inflightRef = useRef(false)

  useEffect(() => {
    if (typeof window === "undefined") return

    const markActivity = () => {
      lastActivityAtRef.current = Date.now()
    }

    markActivity()

    const opts: AddEventListenerOptions = { capture: true, passive: true }
    window.addEventListener("mousemove", markActivity, opts)
    window.addEventListener("mousedown", markActivity, opts)
    window.addEventListener("keydown", markActivity, opts)
    window.addEventListener("touchstart", markActivity, opts)
    window.addEventListener("scroll", markActivity, opts)
    document.addEventListener("visibilitychange", markActivity)

    const tryRefresh = async () => {
      if (inflightRef.current) return
      if (typeof document !== "undefined" && document.hidden) return

      const now = Date.now()
      if (now - lastActivityAtRef.current > CHECK_INTERVAL_MS * 2) {
        // 近几秒完全无活动：不主动续（真闲置交给 TTL 过期）
        return
      }
      if (now - lastRefreshAtRef.current < MIN_REFRESH_GAP_MS) return

      const expiry = getSessionExpiry()
      if (expiry?.expiresAt != null && expiry.ttlSeconds != null) {
        const remainingMs = expiry.expiresAt - now
        const halfMs = (expiry.ttlSeconds * 1000) / 2
        // 仍在前半段：不续
        if (remainingMs > halfMs) return
      }
      // 尚无过期信息时：有活动也尝试一次，便于首次同步 expiresAt

      inflightRef.current = true
      try {
        const res = await fetch("/api/auth/refresh", {
          method: "POST",
          credentials: "include",
          cache: "no-store",
        })
        lastRefreshAtRef.current = Date.now()
        if (res.status === 401) {
          notifySessionExpired()
          return
        }
        if (res.ok) {
          const payload = await res.json().catch(() => null)
          const expiresInSeconds = Number(payload?.data?.expiresInSeconds)
          if (Number.isFinite(expiresInSeconds) && expiresInSeconds > 0) {
            noteSessionExpiry({
              expiresAt: Date.now() + expiresInSeconds * 1000,
              ttlSeconds: expiresInSeconds,
            })
          }
        }
      } catch {
        lastRefreshAtRef.current = Date.now()
      } finally {
        inflightRef.current = false
      }
    }

    const timer = window.setInterval(() => {
      void tryRefresh()
    }, CHECK_INTERVAL_MS)

    return () => {
      window.clearInterval(timer)
      window.removeEventListener("mousemove", markActivity, opts)
      window.removeEventListener("mousedown", markActivity, opts)
      window.removeEventListener("keydown", markActivity, opts)
      window.removeEventListener("touchstart", markActivity, opts)
      window.removeEventListener("scroll", markActivity, opts)
      document.removeEventListener("visibilitychange", markActivity)
    }
  }, [])

  return null
}
