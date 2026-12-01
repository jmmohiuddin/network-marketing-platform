'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { useApi } from '../../components/api-provider'
import { Banner } from '../../components/banner'
import { Button } from '../../components/button'
import { CodeInput, type CodeWords } from '../../components/code-input'
import { SignOutButton, useSignOut } from '../../components/sign-out-button'
import { useToast } from '../../components/toast'
import { TOTP_ENROL_PATH, type TotpEnrolment } from '../../components/totp-steps'
import { isApiError } from '../../lib/api'
import { leavePage } from '../../lib/leave-page'
import { errorMessage } from '../../lib/messages'
import { MFA_VERIFY_PATH, realmOf, safeNext, withNext, type Realm } from '../../lib/navigation'
import { useMe } from '../../lib/session'
import { AUTH_TEXT, AuthFooter, AuthHeader } from './auth-card'
import { ENROL_STEPS, EnrolSteps } from './enrol-steps'

/** The page to continue to (from ?next=), its realm, and the MFA pages' shared redirect; portal: a portal page (MFA optional). */
function useTarget() {
  const target = safeNext(useSearchParams().get('next'))
  const realm = realmOf(target)
  return { target, realm, destination: target ?? '/', portal: realm === 'portal' }
}

// Leaving the auth pages is a full page load (leavePage): app pages then run under their own, narrower CSP.

const CODE_WORDS: CodeWords = {
  label: 'Authenticator code',
  helper: 'Codes change every 30 seconds.',
  required: 'Enter the 6-digit code from your authenticator app.',
  digits: 'The code has 6 digits.',
}

/** The way out of the code step for someone on the wrong account: it ends the half-open session and returns to sign-in. */
function UseDifferentAccount({ realm, tenant }: { readonly realm: Realm; readonly tenant: string | null }) {
  const { busy, error, signOut } = useSignOut(realm, tenant)
  return (
    <>
      <Button variant="tertiary" icon="logout" loading={busy} onClick={signOut}>Use a different account</Button>
      {error !== null && <span role="alert" className="font-caption text-caption text-error">{error}</span>}
    </>
  )
}

/** SC-27 second step: the code from the enrolled authenticator app. */
export function MfaVerification() {
  const { realm, destination } = useTarget()
  // Who is signing in; the line is left out while loading or if it cannot be read (the code step works without it).
  const { me } = useMe()
  const roles = me?.roles.map((role) => role.name).join(', ') ?? ''
  return (
    <>
      <AuthHeader title="Enter your 6-digit code">
        Open your authenticator app and enter the code it shows for this account.
      </AuthHeader>
      {me !== null && (
        <p className={AUTH_TEXT}>
          Signing in as <span className="font-semibold text-on-surface">{me.user.display_name ?? me.user.email}</span>
          {me.user.display_name === null ? '' : <> ({me.user.email})</>}{roles === '' ? '' : `, ${roles}`}.
        </p>
      )}
      <CodeInput
        idPrefix="mfa"
        endpoint="/v1/auth/sessions/current/mfa"
        autoFocus
        submitLabel="Verify and continue"
        words={CODE_WORDS}
        onVerified={() => leavePage(destination)}
      />
      <AuthFooter><UseDifferentAccount realm={realm} tenant={me?.tenant?.slug ?? null} /></AuthFooter>
    </>
  )
}

/**
 * TOTP enrolment: forced when the role requires it (AC-35.1: no page until a factor is enrolled), else optional (portal
 * members, and staff whose role needs a factor only for step-up, BUG-110). Enrolment starts on the user's click, so
 * reloading or double rendering never replaces a secret the user is scanning.
 */
export function MfaEnrolment() {
  const api = useApi()
  const router = useRouter()
  const toast = useToast()
  const { target, realm, destination, portal } = useTarget()
  const { me } = useMe()
  // Optional: the member or user may go back without a factor (D-B5-03; mfa.required false).
  const optional = portal || me?.mfa.required === false
  const [enrolment, setEnrolment] = useState<TotpEnrolment | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function start() {
    setBusy(true)
    setError(null)
    try {
      const { data } = await api.post<TotpEnrolment>(TOTP_ENROL_PATH)
      setEnrolment(data)
      setBusy(false)
    } catch (failure) {
      if (isApiError(failure, 'MFA_ALREADY_ENROLLED')) {
        router.replace(withNext(MFA_VERIFY_PATH, target))
        return
      }
      setError(errorMessage(failure))
      setBusy(false)
    }
  }

  function verified() {
    toast({ message: optional ? 'Your authenticator app is set up.' : 'Authenticator app set up. You will enter a code each time you sign in.' })
    // shortcut: a soft navigation keeps the toast, so this one session keeps the auth pages' wider CSP (csp.ts).
    router.replace(destination)
  }

  if (enrolment === null) {
    return (
      <>
        <AuthHeader title="Set up your authenticator app">
          {portal
            ? 'Protect your portal account with a second factor: after you set up an authenticator app on your phone, each sign-in also asks for the 6-digit code it shows.'
            : optional
              ? 'Some actions, such as deciding a case, ask for a fresh code from an authenticator app. Set one up on your phone, one that shows 6-digit time-based codes. It takes about two minutes.'
              : 'Your role needs a second step when you sign in: a 6-digit code from an app on your phone. It takes about two minutes.'}
        </AuthHeader>
        <ol className="list-decimal pl-space-lg flex flex-col gap-space-xs font-body-md text-body-md text-on-surface">
          {ENROL_STEPS.map((step) => <li key={step}>{step}</li>)}
        </ol>
        {error !== null && <Banner tone="danger">{error}</Banner>}
        <Button variant="primary" size="lg" icon="qr_code_2" loading={busy} onClick={start} className="w-full" data-testid="primary-action">Start set-up</Button>
        <AuthFooter>{optional ? <Button variant="tertiary" onClick={() => leavePage(destination)}>Not now</Button> : <SignOutButton realm={realm} />}</AuthFooter>
      </>
    )
  }
  return (
    <>
      <AuthHeader title="Set up your authenticator app">
        Add this account to your authenticator app, then enter the code it shows.
      </AuthHeader>
      <EnrolSteps enrolment={enrolment} onVerified={verified} />
    </>
  )
}
