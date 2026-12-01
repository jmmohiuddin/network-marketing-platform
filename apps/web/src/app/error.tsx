'use client'

import { CardLayout } from '../components/card-layout'
import { ErrorState } from '../components/states'

/** A page crashed while rendering: say so in plain words, offer the retry, quote the reference for support. */
export default function RouteError({ error, reset }: { readonly error: Error & { readonly digest?: string }; readonly reset: () => void }) {
  const reference = error.digest === undefined ? '' : ` Reference: ${error.digest}.`
  return (
    <CardLayout>
      <ErrorState message={`Something went wrong on our side, not in what you entered. Try again; if it keeps happening, tell support.${reference}`} onRetry={reset} />
    </CardLayout>
  )
}
