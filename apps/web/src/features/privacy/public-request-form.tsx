'use client'

import { useSearchParams } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { useApi } from '../../components/api-provider'
import { Banner } from '../../components/banner'
import { Button } from '../../components/button'
import { ErrorSummary, type SummaryItem } from '../../components/error-summary'
import { RadioGroup } from '../../components/form-field'
import { newIdempotencyKey } from '../../lib/api'
import { tenantSlug } from '../../lib/navigation'
import { emailError, requiredError } from '../../lib/validation'
import { summaryOf } from '../admin/form-dialog'
import { AUTH_TEXT, AuthHeader } from '../auth/auth-card'
import { TouchInput, TouchTextArea } from '../auth/fields'
import { PUBLIC_TYPE_LABELS, REQUEST_TYPES, TYPE_HELP } from './format'
import type { RequestType } from './types'

const IDS = { tenant: 'request-company', type: 'request-type', name: 'request-name', email: 'request-email', ref: 'request-ref', details: 'request-details' } as const
const NAME_MAX = 200
const EMAIL_MAX = 320
const REF_MAX = 100
const DETAILS_MAX = 2000

type Field = keyof typeof IDS
type Values = Readonly<Record<Field, string>>
type Errors = Readonly<Partial<Record<Field, string>>>

function validate(values: Values, needsCompany: boolean): Errors {
  const found: Partial<Record<Field, string | null>> = {
    tenant: needsCompany ? requiredError('the company this request is for', values.tenant) : null,
    type: values.type === '' ? 'Choose what you want to do.' : null,
    name: requiredError('your full name', values.name),
    email: emailError(values.email),
    details: values.type === 'correction' ? requiredError('what should be corrected', values.details) : null,
  }
  return Object.fromEntries(Object.entries(found).filter(([, message]) => message !== null)) as Errors
}

const optional = (value: string) => (value.trim() === '' ? undefined : value.trim())

/** The reference to keep, with a button to copy it (a phone user has to quote it later, in an email or a call). */
function Reference({ reference }: { readonly reference: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  async function copy() {
    try {
      await navigator.clipboard.writeText(reference)
      setStatus('copied')
    } catch {
      setStatus('failed')
    }
  }
  return (
    <section aria-label="Request reference" data-testid="request-reference" className="flex flex-col gap-space-xs p-space-md rounded-lg border border-outline-variant">
      <span className="font-caption text-caption text-secondary">Request reference</span>
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <code className="font-data-mono-lg text-data-mono-lg text-on-surface font-semibold select-all">{reference}</code>
        <Button icon="content_copy" onClick={copy}>Copy reference</Button>
      </div>
      <p className="font-caption text-caption text-secondary" role="status">
        {status === 'copied' && 'Reference copied.'}
        {status === 'failed' && 'The reference could not be copied. Select it and copy it.'}
      </p>
    </section>
  )
}

/**
 * SC-41 public privacy request (FR-PRV-001, POST /v1/public/privacy-requests): request type, name, email, member reference
 * and details. The answer is a reference number only: it never says whether the company knows the person. With ?tenant
 * the page says which company receives the request; without it, it asks for the company in the words of the link or
 * letter the person was given (a member of the public has no "sign-in name").
 */
export function PublicRequestForm() {
  const api = useApi()
  const params = useSearchParams()
  const knownTenant = tenantSlug(params.get('tenant'))
  const [values, setValues] = useState<Values>({ tenant: knownTenant ?? '', type: '', name: '', email: '', ref: '', details: '' })
  const [errors, setErrors] = useState<Errors>({})
  const [summary, setSummary] = useState<readonly SummaryItem[]>([])
  const [failure, setFailure] = useState<string | null>(null)
  // One Idempotency-Key per identical body: a retry after a lost answer is not recorded twice.
  const [attempt, setAttempt] = useState<{ readonly key: string; readonly body: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<{ readonly reference: string; readonly company: string; readonly email: string } | null>(null)
  const heading = useRef<HTMLDivElement>(null)
  const set = (field: Field) => (value: string) => setValues((current) => ({ ...current, [field]: value }))

  function focusField(field: Field) {
    document.getElementById(IDS[field])?.focus()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFailure(null)
    const found = validate(values, knownTenant === null)
    setErrors(found)
    const invalid = (Object.keys(IDS) as Field[]).filter((field) => found[field] !== undefined)
    // One mistake is shown on its field and focused; a summary only helps when there are several to find.
    setSummary(invalid.length > 1 ? invalid.map((field) => ({ fieldId: IDS[field], message: found[field]! })) : [])
    if (invalid.length > 0) {
      if (invalid.length === 1) focusField(invalid[0]!)
      return
    }
    const body = {
      tenant: values.tenant.trim().toLowerCase(), type: values.type, full_name: values.name.trim(), email: values.email.trim(),
      participant_ref: optional(values.ref), details: optional(values.details),
    }
    const text = JSON.stringify(body)
    const key = attempt !== null && attempt.body === text ? attempt.key : newIdempotencyKey()
    setAttempt({ key, body: text })
    setBusy(true)
    try {
      const { data } = await api.post<{ readonly reference: string }>('/v1/public/privacy-requests', body, { idempotencyKey: key })
      setSent({ reference: data.reference, company: body.tenant, email: body.email })
      // The page is replaced by the receipt: focus its heading so a screen reader starts there.
      requestAnimationFrame(() => heading.current?.focus())
    } catch (error) {
      const items = summaryOf(error, { tenant: IDS.tenant, type: IDS.type, full_name: IDS.name, email: IDS.email, participant_ref: IDS.ref, details: IDS.details })
      const named = items.filter((item) => item.fieldId !== undefined)
      if (named.length === 0) {
        setFailure(items[0]?.message ?? 'The request could not be sent. Try again.')
      } else {
        const byId = new Map(named.map((item) => [item.fieldId!, item.message]))
        setErrors(Object.fromEntries((Object.keys(IDS) as Field[]).flatMap((field) => (byId.has(IDS[field]) ? [[field, byId.get(IDS[field])!]] : []))))
        setSummary(named.length > 1 ? named : [])
        if (named.length === 1) focusField((Object.keys(IDS) as Field[]).find((field) => IDS[field] === named[0]!.fieldId)!)
      }
    } finally {
      setBusy(false)
    }
  }

  if (sent !== null) {
    return (
      <>
        <div ref={heading} tabIndex={-1} className="focus:outline-none">
          <AuthHeader title="Request received">
            <>{sent.company} will check your identity and reply to <span className="font-semibold text-on-surface break-all">{sent.email}</span>. Keep this reference and quote it if you contact the company about this request.</>
          </AuthHeader>
        </div>
        <Reference reference={sent.reference} />
      </>
    )
  }
  return (
    <>
      <AuthHeader title="Make a privacy request">
        Tell us what you want and how to reach you. The company checks your identity before it answers.
      </AuthHeader>
      <form className="flex flex-col gap-space-lg" onSubmit={submit} noValidate>
        <ErrorSummary items={summary} />
        {failure !== null && <Banner tone="danger" title="The request was not sent">{failure}</Banner>}
        {knownTenant === null
          ? (
            <TouchInput id={IDS.tenant} label="Which company is this for?" autoCapitalize="none" spellCheck={false}
              helper="Use the name in the link or letter you were given, for example acme. If you do not have one, ask the company that sent you here."
              value={values.tenant} error={errors.tenant} onChange={(event) => set('tenant')(event.target.value)} />
          )
          : <p className={AUTH_TEXT}>This request goes to <span className="font-semibold text-on-surface">{knownTenant}</span>.</p>}
        <div id={IDS.type} tabIndex={-1} className="focus:outline-none">
          <RadioGroup legend="What would you like to do?" name="request-type" value={values.type} error={errors.type} onChange={set('type')}
            options={REQUEST_TYPES.map((type: RequestType) => ({ value: type, label: PUBLIC_TYPE_LABELS[type], helper: TYPE_HELP[type] }))} />
        </div>
        <TouchInput id={IDS.name} label="Full name" autoComplete="name" maxLength={NAME_MAX} value={values.name} error={errors.name} onChange={(event) => set('name')(event.target.value)} />
        <TouchInput id={IDS.email} label="Email address" type="email" autoComplete="email" maxLength={EMAIL_MAX} helper="We reply to this address. Check it carefully."
          value={values.email} error={errors.email} onChange={(event) => set('email')(event.target.value)} />
        <TouchInput id={IDS.ref} label="Distributor or customer number" optional maxLength={REF_MAX} helper="If you have one. It helps the company find your record."
          value={values.ref} onChange={(event) => set('ref')(event.target.value)} />
        <TouchTextArea id={IDS.details} label="Details" optional={values.type !== 'correction'} maxLength={DETAILS_MAX}
          helper={values.type === 'correction' ? 'Say which data is wrong and what it should be.' : 'Anything that helps the company find your data.'}
          value={values.details} error={errors.details ?? null} onChange={(event) => set('details')(event.target.value)} />
        <Button type="submit" variant="primary" size="lg" icon="send" loading={busy} className="w-full sm:w-auto sm:self-end" data-testid="primary-action">Send request</Button>
      </form>
    </>
  )
}
