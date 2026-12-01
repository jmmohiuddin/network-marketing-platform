'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import { useApi } from '../../components/api-provider'
import { Banner } from '../../components/banner'
import { Button } from '../../components/button'
import { ErrorSummary, type SummaryItem } from '../../components/error-summary'
import { LoadingState } from '../../components/states'
import { isApiError } from '../../lib/api'
import { leavePage } from '../../lib/leave-page'
import { errorMessage, fieldErrors } from '../../lib/messages'
import { afterSignInPath, defaultHome, PORTAL_SIGN_IN_PATH, realmOf, safeNext, tenantSlug, type Realm } from '../../lib/navigation'
import { readRemembered, remember } from '../../lib/remembered-choice'
import { emailError, requiredError } from '../../lib/validation'
import { AUTH_TEXT, AuthHeader } from './auth-card'
import { PasswordField, TouchInput } from './fields'
import { FirebaseSignIn, type SignInSession } from './firebase-sign-in'
import { portalQuery } from './portal-sign-in'

/** The staff realms this form signs in to (the portal has its own sign-in, PortalSignIn). */
type StaffRealm = Exclude<Realm, 'portal'>
type Field = 'tenant' | 'email' | 'password'
type Values = Readonly<Record<Field, string>>
type Errors = Readonly<Partial<Record<Field, string>>>

const FIELDS: Readonly<Record<StaffRealm, readonly Field[]>> = {
  tenant: ['tenant', 'email', 'password'],
  vendor: ['email', 'password'],
}
const ENDPOINT: Readonly<Record<StaffRealm, string>> = { tenant: '/v1/auth/sessions', vendor: '/v1/auth/vendor-sessions' }
const TITLE: Readonly<Record<StaffRealm, string>> = { tenant: 'Sign in', vendor: 'Sign in to the operations console' }
const INTRO: Readonly<Record<StaffRealm, string>> = {
  tenant: 'Use your work email address and password.',
  vendor: 'Vendor staff only. Use your work email address and password.',
}
// There is no password or authenticator reset an active user can start (no such route exists), so the page does not
// promise one: it says who to ask.
const HELP: Readonly<Record<StaffRealm, string>> = {
  tenant: 'Forgotten your password or locked out? Ask an administrator of your company.',
  vendor: 'Forgotten your password or locked out? Ask an administrator of the operations console.',
}
const FAILED_TITLE = 'We could not sign you in'
/** The company last signed in to on this device (a tenant slug only; a convenience, never authoritative). */
const COMPANY_KEY = 'signin.company'

function validate(field: Field, value: string): string | null {
  if (field === 'email') return emailError(value)
  return requiredError(field === 'tenant' ? 'your company sign-in name' : 'your password', value)
}

const companyOf = (values: Values) => values.tenant.trim().toLowerCase()

function bodyFor(realm: StaffRealm, values: Values) {
  const credentials = { email: values.email.trim(), password: values.password }
  return realm === 'tenant' ? { tenant: companyOf(values), ...credentials } : credentials
}

/** One sentence for a failed sign-in. The wrong-credentials answer stays the same for an unknown account (no enumeration). */
function failureText(error: unknown, realm: StaffRealm): string {
  if (isApiError(error, 'INVALID_CREDENTIALS')) {
    return realm === 'tenant'
      ? 'The email address or password is not correct. Check them and the company name, then try again.'
      : 'The email address or password is not correct. Check both and try again.'
  }
  if (isApiError(error, 'SIGN_IN_LOCKED')) {
    return `Too many failed attempts. Wait a few minutes, then try again. If you are still locked out, ask an administrator${realm === 'tenant' ? ' of your company' : ''}.`
  }
  return errorMessage(error)
}

const fieldId = (field: Field) => `signin-${field}`

/** Phones open the keyboard over the page on a programmatic focus, so only a fine pointer gets the field focused. */
const finePointer = (): boolean => typeof window.matchMedia !== 'function' || !window.matchMedia('(pointer: coarse)').matches

export interface SignInFormProps {
  readonly realm: StaffRealm
  /** The web server has FIREBASE_AUTH_DOMAIN (the CSP admits Firebase): only then is Firebase sign-in offered. */
  readonly firebase: boolean
}

/** SC-27 password step for the tenant realm (company + email + password) or the vendor realm. */
export function SignInForm({ realm, firebase }: SignInFormProps) {
  const api = useApi()
  const router = useRouter()
  const params = useSearchParams()
  const fields = FIELDS[realm]
  // A portal page sent here (?next=/portal…) signs in on the portal's own page, with the company and target kept.
  const portalNext = realm === 'tenant' && realmOf(safeNext(params.get('next'))) === 'portal'
  const portalSignIn = `${PORTAL_SIGN_IN_PATH}${portalQuery(tenantSlug(params.get('tenant')), params.get('next'))}`
  useEffect(() => {
    if (portalNext) router.replace(portalSignIn)
  }, [portalNext, portalSignIn, router])
  // An invitation link names the company: it is filled in and fixed, so nobody has to know the sign-in name.
  const knownTenant = realm === 'tenant' ? tenantSlug(params.get('tenant')) : null
  const [values, setValues] = useState<Values>({ tenant: knownTenant ?? '', email: '', password: '' })
  const [errors, setErrors] = useState<Errors>({})
  const [summary, setSummary] = useState<readonly SummaryItem[]>([])
  const [failure, setFailure] = useState<string | null>(null)
  const [remembered, setRemembered] = useState(false)
  const [busy, setBusy] = useState(false)
  const inputs: Readonly<Record<Field, RefObject<HTMLInputElement | null>>> = { tenant: useRef(null), email: useRef(null), password: useRef(null) }

  // The company used last on this device, then focus on the first empty field. Read after mount: the server cannot know it.
  useEffect(() => {
    if (portalNext) return
    let company = knownTenant
    if (realm === 'tenant' && knownTenant === null) {
      const stored = tenantSlug(readRemembered(COMPANY_KEY))
      if (stored !== null) {
        company = stored
        setValues((current) => (current.tenant === '' ? { ...current, tenant: stored } : current))
        setRemembered(true)
      }
    }
    if (finePointer()) (realm === 'tenant' && company === null ? inputs.tenant : inputs.email).current?.focus()
    // Once, on arrival.
  }, [])

  const set = (field: Field, value: string) => {
    setValues((current) => ({ ...current, [field]: value }))
    if (field === 'tenant') setRemembered(false)
  }
  const blur = (field: Field) => {
    if (values[field] !== '') setErrors((current) => ({ ...current, [field]: validate(field, values[field]) ?? undefined }))
  }

  // A full page load, not router.replace: the next page gets its own CSP, without the sign-in page's Firebase sources.
  const finish = (session: SignInSession) => {
    if (realm === 'tenant' && tenantSlug(companyOf(values)) !== null) remember(COMPANY_KEY, companyOf(values))
    leavePage(afterSignInPath(session.next_step, safeNext(params.get('next')) ?? defaultHome(realm)))
  }

  /** Firebase sign-in needs the company first: its value, or null after showing what is wrong. */
  function requireCompany(): string | null {
    const message = validate('tenant', values.tenant)
    setErrors((current) => ({ ...current, tenant: message ?? undefined }))
    setSummary([])
    setFailure(null)
    if (message !== null) inputs.tenant.current?.focus()
    return message === null ? companyOf(values) : null
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFailure(null)
    const found: Errors = Object.fromEntries(fields.flatMap((field) => {
      const message = validate(field, values[field])
      return message === null ? [] : [[field, message]]
    }))
    setErrors(found)
    const invalid = fields.filter((field) => found[field] !== undefined)
    // One mistake is shown on its field and focused; a summary only helps when there are several to find.
    setSummary(invalid.length > 1 ? invalid.map((field) => ({ fieldId: fieldId(field), message: found[field]! })) : [])
    if (invalid.length > 0) {
      if (invalid.length === 1) inputs[invalid[0]!].current?.focus()
      return
    }
    setBusy(true)
    try {
      const { data } = await api.post<SignInSession>(ENDPOINT[realm], bodyFor(realm, values))
      finish(data)
    } catch (error) {
      const server = fieldErrors(error)
      const flagged = fields.filter((field) => server[field] !== undefined)
      if (flagged.length > 0) {
        setErrors(Object.fromEntries(flagged.map((field) => [field, server[field]!])))
        setSummary(flagged.length > 1 ? flagged.map((field) => ({ fieldId: fieldId(field), message: server[field]! })) : [])
        if (flagged.length === 1) inputs[flagged[0]!].current?.focus()
      } else {
        setFailure(failureText(error, realm))
        if (isApiError(error, 'INVALID_CREDENTIALS')) inputs.password.current?.focus()
      }
      setBusy(false)
    }
  }

  const common = (name: Field) => ({
    id: fieldId(name),
    value: values[name],
    error: errors[name],
    onChange: (event: { target: { value: string } }) => set(name, event.target.value),
    onBlur: () => blur(name),
  })

  if (portalNext) return <LoadingState plain label="Opening the portal sign-in" />
  const signedOut = params.get('reason') === 'signed_out'
  return (
    <>
      <AuthHeader title={TITLE[realm]}>{INTRO[realm]}</AuthHeader>
      {signedOut && <Banner tone="info">{safeNext(params.get('next')) === null ? 'You are signed out.' : 'You were signed out. Sign in again to continue where you were.'}</Banner>}
      <form className="flex flex-col gap-space-md" onSubmit={submit} noValidate>
        <ErrorSummary items={summary} />
        {failure !== null && <Banner tone="danger" title={FAILED_TITLE}>{failure}</Banner>}
        {realm === 'tenant' && (
          <TouchInput {...common('tenant')} ref={inputs.tenant} label="Company" type="text" autoComplete="organization" autoCapitalize="none" spellCheck={false}
            readOnly={knownTenant !== null}
            helper={knownTenant !== null ? 'From your invitation link.' : remembered ? 'Remembered on this device. Not yours? Edit it.' : 'Your company’s sign-in name, for example acme.'} />
        )}
        <TouchInput {...common('email')} ref={inputs.email} label="Email address" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} />
        <PasswordField {...common('password')} ref={inputs.password} label="Password" autoComplete="current-password" />
        <Button type="submit" variant="primary" size="lg" icon="login" loading={busy} className="w-full" data-testid="primary-action">Sign in</Button>
        <p className={AUTH_TEXT}>{HELP[realm]}</p>
      </form>
      {firebase && (
        <FirebaseSignIn realm={realm} company={realm === 'tenant' ? requireCompany : undefined} onSignedIn={finish}
          onError={(message) => setFailure(message)} />
      )}
    </>
  )
}
