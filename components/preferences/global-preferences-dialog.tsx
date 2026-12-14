"use client"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { useCapacityUnit } from "@/components/preferences/capacity-unit-provider"
import type { CapacityUnitBase } from "@/lib/format/capacity"
import { toast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"

interface GlobalPreferencesDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const CAPACITY_OPTIONS: Array<{
  value: CapacityUnitBase
  title: string
  description: string
}> = [
  {
    value: 1000,
    title: "1000（默认）",
    description: "与业务系统展示一致（十进制）",
  },
  {
    value: 1024,
    title: "1024",
    description: "二进制进制（KiB / MiB / GiB）",
  },
]

export function GlobalPreferencesDialog({
  open,
  onOpenChange,
}: GlobalPreferencesDialogProps) {
  const { base: capacityBase, setBase: setCapacityBase } = useCapacityUnit()

  const handleCapacityChange = (next: CapacityUnitBase) => {
    if (next === capacityBase) return
    setCapacityBase(next)
    toast({
      title: "容量进制已更新",
      description:
        next === 1000
          ? "已切换为 1000，与业务系统展示一致"
          : "已切换为 1024（二进制）",
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-md"
        data-testid="global-preferences-dialog"
      >
        <DialogHeader>
          <DialogTitle>全局设置</DialogTitle>
          <DialogDescription>
            仅影响本机展示偏好，后续可在此扩展更多全局选项。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-1">
          <section className="space-y-3" data-testid="global-pref-capacity-section">
            <div className="space-y-1">
              <Label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                容量单位进制
              </Label>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                仅影响容量数字展示，不改变底层存储字节数。
              </p>
            </div>
            <div className="grid gap-2">
              {CAPACITY_OPTIONS.map((opt) => {
                const selected = capacityBase === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleCapacityChange(opt.value)}
                    className={cn(
                      "flex w-full flex-col items-start rounded-lg border px-3 py-2.5 text-left transition-colors",
                      selected
                        ? "border-blue-500 bg-blue-50/80 dark:border-blue-400 dark:bg-blue-950/40"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600 dark:hover:bg-slate-800/80",
                    )}
                    data-testid={`global-pref-capacity-${opt.value}`}
                    aria-pressed={selected}
                  >
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {opt.title}
                    </span>
                    <span className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {opt.description}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  )
}
