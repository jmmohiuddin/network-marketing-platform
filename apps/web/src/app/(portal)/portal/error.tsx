'use client'

import { PortalError } from '../../../features/portal/route-error'

/** A page of the portal failed to render: the failure card with Try again, inside the shell and in the member's language. */
export default function PortalErrorPage({ error, reset }: { readonly error: Error & { readonly digest?: string }; readonly reset: () => void }) {
  return <PortalError error={error} reset={reset} />
}
