import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { LinkButton } from '../components/button'
import { CardLayout } from '../components/card-layout'
import { AuthHeader } from '../features/auth/auth-card'
import { translator } from '../features/portal/i18n'
import { documentLang } from '../features/portal/i18n/server'
import { PortalNotFound } from '../features/portal/not-found'
import { SURFACE_HEADER } from '../lib/navigation'

const onPortal = async () => (await headers()).get(SURFACE_HEADER) === 'portal'

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await onPortal()) ? translator(await documentLang())('failure.not_available') : 'Not found or not available' }
}

/**
 * Unknown URLs and notFound(): the same page as "no permission" (UX-03 §6, so a page never confirms that something
 * exists outside the user's scope); under /portal in the portal's language (BUG-136). The staff words say both reasons
 * and what to check, because a visitor who is signed out, or on another account, reads the same page. The heading stays the
 * shared one (the portal's tests and the 403 pages say it too); the sentence and the button are what changed.
 */
export default async function NotFound() {
  return (
    <CardLayout>
      {(await onPortal())
        ? await PortalNotFound()
        : (
          <>
            <AuthHeader title="Not found or not available to you">
              This page does not exist, or your account cannot open it. If you followed a link, check that you are signed in with the right account.
            </AuthHeader>
            <LinkButton href="/" variant="primary" size="lg" className="w-full">Go to the home page</LinkButton>
          </>
        )}
    </CardLayout>
  )
}
