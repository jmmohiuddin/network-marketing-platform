'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useApi } from '../../components/api-provider'
import { Banner } from '../../components/banner'
import { Button, LinkButton } from '../../components/button'
import { LoadingState } from '../../components/states'
import { isApiError } from '../../lib/api'
import { useResource } from '../../lib/use-resource'
import { AMOUNT, CAPTION, CARD, ClosedNotice, PAGE_TITLE, SECTION_TITLE, statementPath } from './blocks'
import { errorText, formatMoney, keyLabel, type L10n } from './format'
import { usePortal } from './shell'
import type { Explanation, Statement } from './types'
import { PortalFailure, PortalTextarea } from './ui'

// FR-CAS-003 "Dispute this line" (POST /v1/me/disputes, Idempotency-Key): the message goes with the line's trace to the
// company; refusals (already open, window closed) are explained in words. Focus follows the outcome: to the message
// field when it is empty, to the confirmation once the dispute is sent.

const MESSAGE_MAX = 2000

interface Opened {
  readonly case_id: string
  readonly due_at: string | null
}

export function DisputePage({ runId, lineId }: { readonly runId: string; readonly lineId: string }) {
  const { profile, words: { t } } = usePortal()
  const statement = useResource<Statement>(profile.terminated ? null : `/v1/me/statements/${runId}`)
  const explanation = useResource<Explanation>(profile.terminated ? null : `/v1/me/statement-lines/${lineId}/explanation`)
  if (profile.terminated) return <><h1 className={PAGE_TITLE}>{t('dispute.title')}</h1><ClosedNotice t={t} /></>
  const failed = statement.error ?? explanation.error
  if (failed !== null) return <PortalFailure error={failed} onRetry={() => { statement.reload(); explanation.reload() }} />
  if (statement.data === null || explanation.data === null) return <LoadingState label={t('dispute.loading')} />
  return <DisputeForm runId={runId} lineId={lineId} statement={statement.data} line={explanation.data} />
}

function DisputeForm({ runId, lineId, statement, line }: { readonly runId: string; readonly lineId: string; readonly statement: Statement; readonly line: Explanation }) {
  const api = useApi()
  const { words } = usePortal()
  const { t } = words
  const [message, setMessage] = useState('')
  const [key, setKey] = useState(() => crypto.randomUUID())
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [opened, setOpened] = useState<Opened | null>(null)
  const confirmation = useRef<HTMLHeadingElement>(null)
  // The form is gone once the dispute is sent: focus goes to the confirmation, which a screen reader then reads.
  useEffect(() => {
    if (opened !== null) confirmation.current?.focus()
  }, [opened])
  function change(value: string) {
    setMessage(value)
    setFieldError(null)
    setKey(crypto.randomUUID()) // another message is another action
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    const text = message.trim()
    if (text === '') {
      setFieldError(t('dispute.message_required'))
      document.getElementById('dispute-message')?.focus()
      return
    }
    setFieldError(null)
    setRefusal(null)
    setBusy(true)
    try {
      setOpened((await api.post<Opened>('/v1/me/disputes', { line_id: lineId, message: text }, { idempotencyKey: key })).data)
    } catch (error) {
      setRefusal(refusalText(error, words))
    } finally {
      setBusy(false)
    }
  }
  if (opened !== null) {
    return (
      <>
        <h1 ref={confirmation} tabIndex={-1} className={`${PAGE_TITLE} focus:outline-none`}>{t('dispute.opened')}</h1>
        <Banner tone="success" title={t('dispute.sent')}>
          {opened.due_at === null ? t('dispute.no_response_time') : t('dispute.answers_by', { at: words.day(opened.due_at) })}
        </Banner>
        <LinkButton href={statementPath(runId)} prefetch={false} size="lg" variant="primary">{t('dispute.back')}</LinkButton>
      </>
    )
  }
  return (
    <>
      <h1 className={PAGE_TITLE}>{t('dispute.title')}</h1>
      <form noValidate onSubmit={submit} className={`${CARD} flex flex-col gap-space-md`}>
        <section aria-label={t('dispute.the_line')} className="flex flex-col gap-0.5 pb-space-md border-b border-outline-variant/40">
          <div className="flex items-baseline justify-between gap-space-sm">
            <span className={SECTION_TITLE}>{keyLabel(line.rule.key, t)}</span>
            <span className={AMOUNT}>{formatMoney(line.amount_minor, line.currency, statement.market.minor_unit, words.locale)}</span>
          </div>
          <span className={CAPTION}>{words.period(statement.period.starts_at, statement.period.ends_at)}</span>
        </section>
        <p className="font-body-lg text-body-lg text-on-surface-variant">{t('dispute.intro')}</p>
        <PortalTextarea id="dispute-message" label={t('dispute.message')} rows={5} maxLength={MESSAGE_MAX} value={message} error={fieldError}
          helper={t('dispute.counter', { used: message.length, max: MESSAGE_MAX })} onChange={(event) => change(event.target.value)} />
        {refusal !== null && <Banner tone="danger" title={t('dispute.not_opened')}>{refusal}</Banner>}
        <Button type="submit" variant="primary" size="lg" loading={busy} data-testid="primary-action">{t('dispute.send')}</Button>
      </form>
    </>
  )
}

function refusalText(error: unknown, words: L10n): string {
  if (isApiError(error, 'DISPUTE_WINDOW_CLOSED')) {
    const closed = (error.details as { closed_at?: unknown } | null)?.closed_at
    if (typeof closed === 'string') return words.t('dispute.window_closed', { at: words.day(closed) })
  }
  return errorText(error, words.t)
}
