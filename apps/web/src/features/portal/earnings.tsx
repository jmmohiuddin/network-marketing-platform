import { Disclosure } from '../../components/disclosure'
import { LinkButton } from '../../components/button'
import { ApiError } from '../../lib/api'
import { AMOUNT, CAPTION, Failure, Group, LIST, MoreLink, PAGE_TITLE, PortalEmpty, RowLink, SECTION_TITLE, SHOW_FIRST, statementPath, linePath, StatusText, toneOfState } from './blocks'
import { disputeBadge, payoutState, type L10n } from './format'
import { portalSession, serverList, settle, shownCount } from './i18n/server'
import type { Dispute, DisputeState, PortalMarket, StatementSummary } from './types'

// SC-18 list, server-rendered (D-BM-12): committed statements only, newest first (GET /v1/me/statements), and the
// participant's disputes with their state and the company's explanation (GET /v1/me/disputes). Disputes that still need
// an answer come first; decided ones wait under "Earlier disputes". "Show more" is a link (?statements=14, ?disputes=14)
// that works without scripts.

export interface EarningsQuery {
  readonly statements?: string | string[]
  readonly disputes?: string | string[]
}

const rowsOf = <R,>(data: readonly R[]): readonly R[] => data
const DECIDED: ReadonlySet<DisputeState> = new Set(['upheld', 'not_upheld'])

export async function EarningsPage({ query }: { readonly query: EarningsQuery }) {
  const session = await portalSession()
  if (session instanceof ApiError) return null
  const { profile, words } = session
  const { t } = words
  const shown = { statements: shownCount(query.statements, SHOW_FIRST), disputes: shownCount(query.disputes, SHOW_FIRST) }
  const [statements, disputes] = await Promise.all([
    settle(serverList<StatementSummary[], StatementSummary>('/v1/me/statements', {}, shown.statements, rowsOf)),
    settle(serverList<Dispute[], Dispute>('/v1/me/disputes', {}, shown.disputes, rowsOf)),
  ])
  const more = (name: keyof typeof shown) => `/portal/earnings?${new URLSearchParams({ statements: String(shown.statements), disputes: String(shown.disputes), [name]: String(shown[name] + SHOW_FIRST) })}`
  const open = disputes instanceof ApiError ? [] : disputes.rows.filter((dispute) => !DECIDED.has(dispute.state))
  const decided = disputes instanceof ApiError ? [] : disputes.rows.filter((dispute) => DECIDED.has(dispute.state))
  const retry = <LinkButton href="/portal/earnings" size="lg">{t('common.try_again')}</LinkButton>
  return (
    <>
      <h1 className={PAGE_TITLE}>{t('nav.earnings')}</h1>
      {open.length > 0 && (
        <Group id="disputes" title={t('earnings.open_disputes')}>
          <ul className={LIST}>{open.map((dispute) => <li key={dispute.case_id}><DisputeRow dispute={dispute} market={profile.market} words={words} /></li>)}</ul>
        </Group>
      )}
      <Group title={t('earnings.statements')}>
        {statements instanceof ApiError && <Failure error={statements} t={t} section retry={retry} />}
        {!(statements instanceof ApiError) && statements.rows.length === 0 && (
          <PortalEmpty title={t('home.no_statement')} action={<LinkButton href="/portal/more/payment-details" size="lg" prefetch={false}>{t('home.check_payment')}</LinkButton>}>
            {t('earnings.empty')}
          </PortalEmpty>
        )}
        {!(statements instanceof ApiError) && statements.rows.length > 0 && (
          <ul className={LIST} data-testid="card">
            {statements.rows.map((row) => <li key={row.run_id}><StatementRow row={row} words={words} /></li>)}
          </ul>
        )}
        {!(statements instanceof ApiError) && statements.more && <MoreLink href={more('statements')} label={t('earnings.more_statements')} t={t} />}
      </Group>
      {disputes instanceof ApiError && <Group id="disputes" title={t('earnings.disputes')}><Failure error={disputes} t={t} section retry={retry} /></Group>}
      {decided.length > 0 && (
        <Disclosure id={open.length > 0 ? 'earlier-disputes' : 'disputes'} summary={t('earnings.earlier_disputes', { count: decided.length })}>
          <ul className="divide-y divide-outline-variant/40 -mx-space-md">
            {decided.map((dispute) => <li key={dispute.case_id}><DisputeRow dispute={dispute} market={profile.market} words={words} /></li>)}
          </ul>
        </Disclosure>
      )}
      {!(disputes instanceof ApiError) && disputes.more && <MoreLink href={`${more('disputes')}#disputes`} label={t('earnings.more_disputes')} t={t} />}
    </>
  )
}

function StatementRow({ row, words }: { readonly row: StatementSummary; readonly words: L10n }) {
  const payout = payoutState(row.payout_state, row.net_minor, words.t)
  const period = words.period(row.period.starts_at, row.period.ends_at)
  const amount = words.money(row.net_minor ?? '0', row.market)
  // "No payout due" is a plain fact, not a success.
  const tone = payout.state === 'closed' ? 'neutral' : toneOfState(payout.state)
  return (
    <RowLink href={statementPath(row.run_id)} label={`${period}, ${amount}, ${payout.label}`}>
      <span className="flex items-baseline justify-between gap-space-sm">
        <span className={SECTION_TITLE}>{period}</span>
        <span className={AMOUNT}>{amount}</span>
      </span>
      <span><StatusText tone={tone} label={payout.label} /></span>
    </RowLink>
  )
}

function DisputeRow({ dispute, market, words }: { readonly dispute: Dispute; readonly market: PortalMarket; readonly words: L10n }) {
  const { t } = words
  const badge = disputeBadge(dispute.state, t)
  const answer = dispute.due_at === null
    ? t('earnings.no_response_time')
    : dispute.overdue ? t('earnings.answer_late', { at: words.day(dispute.due_at) }) : t('earnings.answer_due', { at: words.day(dispute.due_at) })
  return (
    <RowLink href={linePath(dispute.run_id, dispute.line_id)}>
      <span className={SECTION_TITLE}>{words.money(dispute.amount_minor, market)} · {words.period(dispute.period.starts_at, dispute.period.ends_at)}</span>
      <span><StatusText tone={toneOfState(badge.state)} label={badge.label} /></span>
      {dispute.explanation === null
        ? <span className={CAPTION}>{answer}</span>
        : <span className="font-body-lg text-body-lg text-on-surface-variant">{dispute.explanation}</span>}
      <span className={CAPTION}>{t('earnings.opened', { at: words.day(dispute.opened_at) })}</span>
    </RowLink>
  )
}
