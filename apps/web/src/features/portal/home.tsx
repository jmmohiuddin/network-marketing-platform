import { LinkButton } from '../../components/button'
import { ApiError } from '../../lib/api'
import { Attention, attentionItems } from './attention'
import { CAPTION, CARD, ClosedNotice, Failure, LIST, PAGE_TITLE, PortalEmpty, RowLink, SECTION_TITLE, StatusText } from './blocks'
import { paidAsText, payoutLine, type L10n } from './format'
import { portalSession, serverGet, settle } from './i18n/server'
import type { BankDetails, Notice, Statement, StatementSummary } from './types'

// SC-37 distributor home (sc_37), server-rendered (D-BM-12): the latest statement's net as the only large number with
// one payout line, what needs the member (at most three rows), and two short links to the records. Everything comes from
// the three reads Home already makes plus the latest statement; no activity snapshot, targets, leg counts, repeat
// rates (BR-HON-01, UI_UX §4.4), and no expected payout date: the API has none.

const NOTICE_PAGE = 50
const PAYMENT = '/portal/more/payment-details'

export async function PortalHome() {
  const session = await portalSession()
  if (session instanceof ApiError) return null
  const { me, profile, words } = session
  const { t } = words
  const [latest, bank, notices] = await Promise.all([
    settle(serverGet<StatementSummary[]>('/v1/me/statements', { limit: 1 })),
    settle(serverGet<BankDetails>('/v1/me/bank-details')),
    settle(serverGet<Notice[]>('/v1/me/notifications', { unread: 'true', limit: NOTICE_PAGE })),
  ])
  const summary = latest instanceof ApiError ? null : latest.data[0] ?? null
  const detail = summary === null ? null : await settle(serverGet<Statement>(`/v1/me/statements/${summary.run_id}`))
  const statement = detail === null || detail instanceof ApiError ? null : detail.data
  const position = profile.positions[0]
  // The rank of the member's first position, not of whichever position the statement lists first.
  const paidAs = statement?.positions.find((row) => row.position_id === position?.id)?.paid_as ?? []
  const team = me.navigation.some((entry) => entry.key === 'team')
  // A migrated participant may have no name: greet without one, never by the e-mail address (BUG-138).
  const name = profile.display_name ?? me.user.display_name
  const items = attentionItems({
    blockers: statement?.payout.blockers ?? [], bank: bank instanceof ApiError ? null : bank.data, notices: notices instanceof ApiError ? [] : notices.data,
    terminated: profile.terminated, runId: summary?.run_id ?? null, words,
  })
  return (
    <>
      <h1 className={`${PAGE_TITLE} break-words`}>{name === null ? t('home.welcome_back') : t('home.welcome', { name })}</h1>
      {profile.terminated && <ClosedNotice t={t} />}
      {latest instanceof ApiError
        ? <Failure error={latest} t={t} section retry={<LinkButton href="/portal" size="lg">{t('common.try_again')}</LinkButton>} />
        : <LatestStatement summary={summary} statement={statement} words={words} />}
      <Attention items={items} words={words} />
      {!profile.terminated && (
        <section className="flex flex-col gap-space-xs">
          <h2 id="records-title" className={`${SECTION_TITLE} px-space-xs`}>{t('home.records')}</h2>
          <nav aria-labelledby="records-title">
            <ul className={LIST}>
              <li>
                <RowLink href="/portal/rank">
                  <span className={SECTION_TITLE}>{t('nav.rank')}</span>
                  <span className={CAPTION}>{paidAs.length > 0 ? paidAsText(paidAs, t) : t('home.rank_row')}</span>
                </RowLink>
              </li>
              <li>
                {team
                  ? <RowLink href="/portal/team"><span className={SECTION_TITLE}>{t('nav.team')}</span><span className={CAPTION}>{t('home.team_row')}</span></RowLink>
                  : <RowLink href="/portal/customers"><span className={SECTION_TITLE}>{t('nav.customers')}</span><span className={CAPTION}>{t('home.customers_row')}</span></RowLink>}
              </li>
            </ul>
          </nav>
        </section>
      )}
    </>
  )
}

function LatestStatement({ summary, statement, words }: { readonly summary: StatementSummary | null; readonly statement: Statement | null; readonly words: L10n }) {
  const { t } = words
  if (summary === null) {
    return (
      <PortalEmpty heading="h2" title={t('home.no_statement')} action={<LinkButton href={PAYMENT} size="lg" prefetch={false}>{t('home.check_payment')}</LinkButton>}>
        {t('home.no_statement_text')}
      </PortalEmpty>
    )
  }
  const line = payoutLine({ state: summary.payout_state, netMinor: summary.net_minor, instructions: statement?.payout.instructions, blockers: statement?.payout.blockers }, words)
  return (
    <section aria-labelledby="latest-title" data-testid="card" className={`${CARD} flex flex-col gap-space-xs`}>
      <h2 id="latest-title" className={SECTION_TITLE}>{t('home.latest', { period: words.period(summary.period.starts_at, summary.period.ends_at) })}</h2>
      <p className="font-display text-display text-on-surface tracking-tight font-bold break-words tabular-nums">{words.money(summary.net_minor ?? '0', summary.market)}</p>
      <div><StatusText tone={line.tone} label={line.text} /></div>
      <p className={CAPTION}>{t('statement.final_line', { at: words.day(summary.committed_at) })}</p>
      <div className="mt-space-sm">
        <LinkButton href={`/portal/earnings/${summary.run_id}`} prefetch={false} variant="primary" size="lg" className="w-full" data-testid="primary-action">{t('home.view_statement')}</LinkButton>
      </div>
    </section>
  )
}
