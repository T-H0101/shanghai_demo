'use client'

import { Suspense } from 'react'
import { Toaster } from '@/components/ui/toaster'
import { SiteProvider } from '@/lib/site/site-context'
import { CommandPalette } from '@/components/shared/command-palette'
import { CapacityUnitProvider } from '@/components/preferences/capacity-unit-provider'

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <CapacityUnitProvider>
      <Suspense fallback={null}>
        <SiteProvider>{children}</SiteProvider>
      </Suspense>
      <CommandPalette />
      <Toaster />
    </CapacityUnitProvider>
  )
}
