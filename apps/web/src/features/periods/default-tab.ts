'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import type { TabItem } from '../../components/tabs'

/**
 * The selected tab, kept in the URL as ?tab= like useTabParam, but a page that knows which tab matters most (the run
 * review opens on its blocking exceptions, reconciliation on its open exceptions) names it: it is shown when the URL
 * names no tab, or one this page does not offer. Other query parameters are kept.
 */
export function useDefaultedTab(tabs: readonly TabItem[], fallback: string): readonly [string, (id: string) => void] {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const requested = params.get('tab')
  const selected = tabs.find((tab) => tab.id === requested)?.id ?? tabs.find((tab) => tab.id === fallback)?.id ?? tabs[0]?.id ?? ''
  const select = (id: string) => {
    const next = new URLSearchParams(params)
    next.set('tab', id)
    router.replace(`${pathname}?${next.toString()}`)
  }
  return [selected, select] as const
}
