'use client'

import { buttonClass } from '../../components/button'
import { usePortal } from './shell'

// The error.tsx of the portal route group: a page that failed to render shows this card inside the shell, in the
// member's language, with Try again, instead of the framework's page outside it. The reference is the digest the
// framework attaches to a server error. Kept free of shared modules: this entry loads with every portal page (bundle budget).

export function PortalError({ error, reset }: { readonly error: Error & { readonly digest?: string }; readonly reset: () => void }) {
  const { t } = usePortal().words
  return (
    <div role="alert" className="bg-surface-container-lowest rounded-xl shadow-sm px-space-md py-space-lg flex flex-col items-start gap-space-sm">
      <h1 className="font-section-heading text-section-heading text-on-surface">{t('failure.page')}</h1>
      <p className="font-body-lg text-body-lg text-on-surface-variant">
        {error.digest === undefined ? t('errors.server') : t('errors.server_reference', { reference: error.digest })}
      </p>
      <button type="button" onClick={reset} className={buttonClass('primary', 'lg')}>{t('common.try_again')}</button>
    </div>
  )
}
