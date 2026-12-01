'use client'

import { useEffect } from 'react'

/**
 * The browser tab's title for a page whose name is only known once its data is in ("Genealogy change: P-3 under P-2"
 * instead of the route's "Case" for every case). Set once the title is known; the next route sets its own, so nothing is
 * restored here (restoring would race the next page's title).
 */
export function usePageTitle(title: string | null): void {
  useEffect(() => {
    if (title !== null) document.title = title
  }, [title])
}
