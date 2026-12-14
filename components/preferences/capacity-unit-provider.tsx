"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import {
  formatCapacityBytes,
  parseCapacityLabel,
  type CapacityUnitBase,
} from "@/lib/format/capacity"
import {
  DEFAULT_CAPACITY_UNIT_BASE,
  readCapacityUnitBaseClient,
  writeCapacityUnitBaseClient,
} from "@/lib/preferences/capacity-unit"

type CapacityUnitContextValue = {
  base: CapacityUnitBase
  /** 偏好变更计数，依赖它可触发按新进制重新拉数 */
  revision: number
  setBase: (base: CapacityUnitBase) => void
  formatBytes: (
    value: number | string | null | undefined,
    options?: { noUnit?: boolean; empty?: string; digits?: number },
  ) => string
  parseLabel: (value: string | null | undefined) => number
}

const CapacityUnitContext = createContext<CapacityUnitContextValue | null>(null)

export function CapacityUnitProvider({ children }: { children: ReactNode }) {
  const [base, setBaseState] = useState<CapacityUnitBase>(DEFAULT_CAPACITY_UNIT_BASE)
  const [revision, setRevision] = useState(0)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    setBaseState(readCapacityUnitBaseClient())
    setReady(true)
  }, [])

  const setBase = useCallback((next: CapacityUnitBase) => {
    const normalized = next === 1000 ? 1000 : 1024
    writeCapacityUnitBaseClient(normalized)
    setBaseState(normalized)
    setRevision((n) => n + 1)
  }, [])

  const value = useMemo<CapacityUnitContextValue>(
    () => ({
      base,
      revision,
      setBase,
      formatBytes: (v, options) => formatCapacityBytes(v, { ...options, base }),
      parseLabel: (v) => parseCapacityLabel(v, base),
    }),
    [base, revision, setBase],
  )

  // 避免 SSR/首屏用默认进制闪一下后再跳到 localStorage；ready 前仍提供默认 context
  void ready

  return (
    <CapacityUnitContext.Provider value={value}>{children}</CapacityUnitContext.Provider>
  )
}

export function useCapacityUnit(): CapacityUnitContextValue {
  const ctx = useContext(CapacityUnitContext)
  if (!ctx) {
    // 无 Provider 时退回默认进制，避免测试/孤立渲染崩溃
    return {
      base: DEFAULT_CAPACITY_UNIT_BASE,
      revision: 0,
      setBase: () => undefined,
      formatBytes: (v, options) =>
        formatCapacityBytes(v, { ...options, base: DEFAULT_CAPACITY_UNIT_BASE }),
      parseLabel: (v) => parseCapacityLabel(v, DEFAULT_CAPACITY_UNIT_BASE),
    }
  }
  return ctx
}
