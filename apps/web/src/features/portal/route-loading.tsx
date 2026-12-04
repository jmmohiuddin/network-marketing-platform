'use client'

import { usePortal } from './shell'

// The loading.tsx of the portal route group: inside the shell while a portal page loads (links do not prefetch, so a
// tap would otherwise show nothing until the server answers, audit E-03). A quiet skeleton and a status sentence in the
// session's language. Kept free of shared modules: this entry loads with every portal page (bundle budget).

const BAR = 'block rounded bg-surface-container motion-safe:animate-pulse'

export function PortalLoading() {
  const { t } = usePortal().words
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-space-md">
      <span aria-hidden="true" className={`${BAR} h-6 w-1/2`} />
      <div aria-hidden="true" className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-col gap-space-sm">
        <span className={`${BAR} h-3 w-1/3`} />
        <span className={`${BAR} h-8 w-2/3`} />
        <span className={`${BAR} h-3 w-1/2`} />
      </div>
      <p className="font-body-md text-body-md text-on-surface-variant">{t('common.loading')}</p>
    </div>
  )
}
