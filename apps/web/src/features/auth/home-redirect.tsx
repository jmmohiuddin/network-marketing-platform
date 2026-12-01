'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { Button } from '../../components/button'
import { SignOutButton } from '../../components/sign-out-button'
import { LoadingState } from '../../components/states'
import { errorMessage } from '../../lib/messages'
import { homePath } from '../../lib/me'
import { useMe } from '../../lib/session'
import { AUTH_TEXT, AuthFooter, AuthHeader } from './auth-card'

/**
 * Role home ("/"): pending MFA first, then the first page of the server's navigation for this user (staff or
 * vendor). Users with no page get an explanation and a way to sign out.
 */
export function HomeRedirect() {
  const { me, error, reload } = useMe()
  const router = useRouter()
  const target = me === null ? null : homePath(me)
  useEffect(() => {
    if (target !== null) router.replace(target)
  }, [target, router])
  if (error !== null) {
    // Inside the auth card: no second card (ErrorState draws its own). The alert carries the reference for support.
    return (
      <>
        <div role="alert"><AuthHeader title="This page could not be loaded"><span>{errorMessage(error)}</span></AuthHeader></div>
        <Button variant="primary" size="lg" className="w-full" onClick={reload}>Try again</Button>
      </>
    )
  }
  if (me === null || target !== null) return <LoadingState plain label="Opening your home page" />
  const who = me.user.display_name === null ? me.user.email : `${me.user.display_name}, ${me.user.email}`
  return (
    <>
      <AuthHeader title="No pages are available to your account">
        Your account has no role that opens a page yet. Ask an administrator {me.realm === 'vendor' ? 'of the operations console' : 'of your company'} to give you one, and tell them this email address.
      </AuthHeader>
      <p className={AUTH_TEXT}>Signed in as <span className="font-semibold text-on-surface">{who}</span>.</p>
      <AuthFooter><SignOutButton realm={me.realm} /></AuthFooter>
    </>
  )
}
