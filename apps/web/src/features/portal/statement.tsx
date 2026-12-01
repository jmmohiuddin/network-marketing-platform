import Link from 'next/link'
import type { ReactNode } from 'react'
import { LinkButton } from '../../components/button'
import { ApiError } from '../../lib/api'
import { AMOUNT, CAPTION, CARD, Failure, Group, linePath, LIST, PAGE_TITLE, ROW, RowLink, SECTION_TITLE, statementPath, StatusText, TEXT_LINK, toneOfState } from './blocks'
import {
  blockerText, disputeBadge, formatMoney, instructionLabel, keyLabel, originText, paidAsText, payoutLine, rankText, withholdingLabel,
  withholdingNote, isoDay, type L10n,
} from './format'
import { portalSession, serverGet, settle } from './i18n/server'
import { ExplanationFrame } from './statement-sheet'
import type { Blocker, Dispute, DisputeState, Explanation, PortalProfile, Statement } from './types'
import { DownloadLink } from './download-link'
import { Icon } from '../../components/icon'

// SC-18 statement detail (sc_18), server-rendered so its core reads without scripts (D-BM-12, T-BM-35): the net as the
// only large number with where the money is, one block that shows how it adds up (D-B5-07 labels, withholding with its
// rate and basis), the earnings per position and bonus where every line is a whole-row link to its explanation, and the
// CSV download link at the end. A line's explanation (route …/lines/<lineId>) renders beside it and becomes a bottom
// sheet on phones once scripts run.

// shortcut: the newest 50 disputes mark their lines; page through GET /v1/me/disputes when someone has more.
const DISPUTES_READ = 50
/** A decided dispute no longer blocks a new one (409 DISPUTE_OPEN only while one is open, D-B5-15). */
const DECIDED: ReadonlySet<DisputeState> = new Set(['upheld', 'not_upheld'])
const PAYMENT = '/portal/more/payment-details'
const NBSP = ' '

export async function StatementPage({ runId, lineId }: { readonly runId: string; readonly lineId?: string }) {
  const session = await portalSession()
  if (session instanceof ApiError) return null
  const { profile, words } = session
  const { t } = words
  const [statement, disputes, explanation] = await Promise.all([
    settle(serverGet<Statement>(`/v1/me/statements/${runId}`)),
    settle(serverGet<Dispute[]>('/v1/me/disputes', { limit: DISPUTES_READ })),
    lineId === undefined ? null : settle(serverGet<Explanation>(`/v1/me/statement-lines/${lineId}/explanation`)),
  ])
  const retryHref = lineId === undefined ? statementPath(runId) : linePath(runId, lineId)
  const retry = <LinkButton href={retryHref} size="lg">{t('common.try_again')}</LinkButton>
  if (statement instanceof ApiError) return <Failure error={statement} t={t} retry={retry} />
  // The latest dispute of each line (the list is newest first).
  const byLine = new Map<string, Dispute>()
  if (!(disputes instanceof ApiError)) for (const dispute of disputes.data) if (!byLine.has(dispute.line_id)) byLine.set(dispute.line_id, dispute)
  const failure = disputes instanceof ApiError
    ? <Failure error={disputes} t={t} section retry={retry} />
    : null
  // The failure shows once: in the open explanation (where the dispute link would be), else above the lines.
  const body = <StatementBody statement={statement.data} disputes={byLine} notice={lineId === undefined ? failure : null} words={words} />
  const open = lineId !== undefined && explanation !== null
  // The same elements with or without the explanation: opening and closing it must not rebuild the statement (focus returns to the line that opened it).
  return (
    <div className={open ? 'flex flex-col gap-space-lg lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-space-lg lg:items-start' : 'flex flex-col gap-space-lg'}>
      <div className="flex flex-col gap-space-lg min-w-0">{body}</div>
      {open && (
        <ExplanationFrame title={t('explanation.title')} closeLabel={t('explanation.close')} closeHref={statementPath(runId)} lineHref={linePath(runId, lineId)}>
          {explanation instanceof ApiError
            ? <Failure error={explanation} t={t} section retry={retry} />
            : <LineExplanation explanation={explanation.data} statement={statement.data} profile={profile} words={words}
              dispute={disputes instanceof ApiError ? undefined : byLine.get(lineId) ?? null} failure={failure} />}
        </ExplanationFrame>
      )}
    </div>
  )
}

const isZero = (minor: string): boolean => BigInt(minor) === 0n

function StatementBody({ statement, disputes, notice, words }: {
  readonly statement: Statement
  readonly disputes: ReadonlyMap<string, Dispute>
  readonly notice: ReactNode
  readonly words: L10n
}) {
  const { t } = words
  const period = words.period(statement.period.starts_at, statement.period.ends_at)
  const refs = statement.positions.map((position) => position.position_ref).join(', ')
  const { summary } = statement
  const empty = [summary.gross_minor, summary.adjustment_minor, summary.clawback_minor, summary.withheld_minor, summary.net_minor].every(isZero)
  return (
    <>
      <div className="flex flex-col gap-0.5">
        <h1 className={`${PAGE_TITLE} break-words`}>{t('statement.title', { period })}</h1>
        <p className={CAPTION}>{t('statement.final_line', { at: words.day(statement.committed_at) })}{refs === '' ? '' : ' · '}{refs}</p>
      </div>
      <NetHero statement={statement} empty={empty} words={words} />
      {!empty && <Reconciliation statement={statement} words={words} />}
      {notice}
      <Lines statement={statement} disputes={disputes} words={words} />
      {/* The file is named after the period's first day in the market zone (BUG-112), not the API's UTC day. */}
      <div className="flex">
        <DownloadLink href={`/v1/me/statements/${statement.run_id}/download`} name={`statement-${isoDay(statement.period.starts_at, words.zone)}.csv`} label={t('statement.download')} />
      </div>
    </>
  )
}

/** What the member can do about a payout blocker inside the portal: one link, or none (only the company can lift a hold). */
function blockerAction(blocker: Blocker, t: L10n['t']): { readonly href: string; readonly label: string } | null {
  if (blocker.reason === 'tax_profile_missing') return { href: PAYMENT, label: t('attention.tax_profile.action') }
  if (blocker.reason === 'no_bank_details') return { href: PAYMENT, label: t('attention.bank.action') }
  if (blocker.reason === 'returned_payment_open') return { href: PAYMENT, label: t('attention.returned.action') }
  return null
}

function NetHero({ statement, empty, words }: { readonly statement: Statement; readonly empty: boolean; readonly words: L10n }) {
  const { t } = words
  const { instructions, blockers } = statement.payout
  const line = payoutLine({ state: payoutStateOf(statement), netMinor: statement.summary.net_minor, instructions, blockers }, words)
  // One payout whose amount is the whole net reads in the line; several, or a part of the net, are listed with their amounts.
  const listed = instructions.length > 1 || instructions.some((instruction) => instruction.amount_minor !== statement.summary.net_minor)
  return (
    <section aria-labelledby="net-title" data-testid="card" className={`${CARD} flex flex-col gap-space-xs`}>
      <h2 id="net-title" className="font-body-md text-body-md text-on-surface-variant">{t('statement.net')}</h2>
      <p className="font-display text-display text-on-surface tracking-tight font-bold break-words tabular-nums">{words.money(statement.summary.net_minor, statement.market)}</p>
      {empty && <p className="font-body-lg text-body-lg text-on-surface">{t('statement.zero')}</p>}
      <div><StatusText tone={line.tone} label={line.text} /></div>
      {listed && (
        <ul className="flex flex-col gap-1 mt-space-xs">
          {instructions.map((instruction, index) => (
            <li key={index} className="flex items-baseline justify-between gap-space-sm flex-wrap font-body-md text-body-md text-on-surface-variant">
              <span>{t('statement.paid_to', { amount: words.money(instruction.amount_minor, statement.market), masked: instruction.masked })}</span>
              <span>{instructionLabel(instruction.state, t)}{instruction.terminal_at === null ? '' : ` · ${words.day(instruction.terminal_at)}`}</span>
            </li>
          ))}
        </ul>
      )}
      {blockers.length > 0 && (
        <ul className="flex flex-col gap-space-xs mt-space-xs">
          {blockers.map((blocker) => {
            const action = blockerAction(blocker, t)
            return (
              <li key={blocker.reason} className="flex flex-col">
                <span className="font-body-lg text-body-lg text-on-surface-variant">{blockerText(blocker, words)}</span>
                {action !== null && <Link href={action.href} prefetch={false} className={`${TEXT_LINK} self-start`}>{action.label} <Icon name="chevron_right" size={14} /></Link>}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** The statement's own payout facts have no summary state: derive the one the list would show from its instructions. */
function payoutStateOf(statement: Statement): 'none' | 'in_transit' | 'settled' | 'returned' | 'failed' | 'mixed' {
  const states = new Set(statement.payout.instructions.map((instruction) => instruction.state))
  if (states.size === 0) return 'none'
  if (states.size > 1) return 'mixed'
  const [only] = [...states]
  return only === 'settled' ? 'settled' : only === 'returned' ? 'returned' : only === 'failed' || only === 'cancelled' ? 'failed' : 'in_transit'
}

/** gross − withheld − clawback + adjustments = net (D-B5-07); every amount as it enters the sum; withholding with its rate. The net itself is the figure above. */
function Reconciliation({ statement, words }: { readonly statement: Statement; readonly words: L10n }) {
  const { t } = words
  const { summary, market } = statement
  const clawback = BigInt(summary.clawback_minor)
  const negate = (minor: string) => (-BigInt(minor)).toString()
  const signed = (minor: string) => words.money(minor, market, true)
  const note = summary.withholding === null ? null : withholdingNote(summary.withholding.rate_basis, t)
  return (
    <Group title={t('statement.adds_up')} testId="reconciliation">
      <dl className={LIST}>
        <Row label={t('statement.gross')} value={words.money(summary.gross_minor, market)} />
        <Row label={t('statement.adjustments')} value={signed(summary.adjustment_minor)} />
        <Row label={withholdingLabel(summary.withholding, words)} value={signed(negate(summary.withheld_minor))} note={note} testId="withholding" />
        {clawback > 0n && <Row label={t('statement.recovered')} value={signed(negate(summary.clawback_minor))} />}
        {clawback < 0n && <Row label={t('statement.carried')} value={signed(negate(summary.clawback_minor))} />}
      </dl>
    </Group>
  )
}

function Row({ label, value, note = null, testId }: { readonly label: string; readonly value: string; readonly note?: string | null; readonly testId?: string }) {
  return (
    <div data-testid={testId} className={`${ROW} min-h-12 flex items-center justify-between gap-space-sm`}>
      <dt className="flex flex-col font-body-lg text-body-lg text-on-surface min-w-0">
        {label}
        {note !== null && <span className={CAPTION}>{note}</span>}
      </dt>
      <dd className={AMOUNT}>{value}</dd>
    </div>
  )
}

/** Lines per position (one position: no grouping level) and bonus; every line is one whole-row link to its explanation. */
function Lines({ statement, disputes, words }: {
  readonly statement: Statement
  readonly disputes: ReadonlyMap<string, Dispute>
  readonly words: L10n
}) {
  const { t } = words
  const single = statement.positions.length === 1
  const money = (minor: string) => words.money(minor, statement.market)
  return (
    <>
      {statement.positions.map((position, index) => (
        <Group key={position.position_id} title={single ? t('statement.your_earnings') : t('statement.earnings_of', { ref: position.position_ref })}
          aside={<span className={CAPTION}>{paidAsText(position.paid_as, t)}</span>}>
          {index === 0 && position.bonuses.length > 0 && <p className={`${CAPTION} px-space-xs`}>{t('statement.lines_hint')}</p>}
          <ul className={LIST}>
            {position.bonuses.map((bonus) => (
              <li key={bonus.rule_key}>
                <div className="flex items-baseline justify-between gap-space-sm bg-surface-container-low px-space-md py-space-sm">
                  <h3 className={SECTION_TITLE}>{keyLabel(bonus.rule_key, t)}</h3>
                  <span className={AMOUNT}>{money(bonus.total_minor)}</span>
                </div>
                <ul className="divide-y divide-outline-variant/40">
                  {bonus.lines.map((line) => {
                    const origin = originText(line.origin_kind, t)
                    const dispute = disputes.get(line.id)
                    const badge = dispute === undefined ? null : disputeBadge(dispute.state, t)
                    return (
                      <li key={line.id}>
                        <RowLink href={linePath(statement.run_id, line.id)} label={t('statement.how_calculated_of', { rule: keyLabel(bonus.rule_key, t), amount: money(line.amount_minor) })}>
                          <span className="flex items-center justify-between gap-space-sm flex-wrap">
                            <span className={AMOUNT}>{money(line.amount_minor)}</span>
                            {badge !== null && <StatusText tone={toneOfState(badge.state)} label={badge.label} />}
                          </span>
                          {origin !== null && <span className={CAPTION}>{line.original_period_id === null ? origin : t('statement.origin_earlier', { origin })}</span>}
                        </RowLink>
                      </li>
                    )
                  })}
                </ul>
              </li>
            ))}
            {!single && (
              <li className={`${ROW} flex items-baseline justify-between gap-space-sm`}>
                <span className="font-body-lg text-body-lg text-on-surface">{t('statement.total_of', { ref: position.position_ref })}</span>
                <span className={AMOUNT}>{money(position.total_minor)}</span>
              </li>
            )}
          </ul>
        </Group>
      ))}
      {!single && statement.positions.length > 0 && (
        <div className={`${CARD} flex items-baseline justify-between gap-space-sm`}>
          <span className="font-body-lg text-body-lg text-on-surface">{t('statement.total_all')}</span>
          <span className={AMOUNT}>{money(statement.person_total_minor)}</span>
        </div>
      )}
    </>
  )
}

/** API-29 explanation: sources aggregated per level (no other person named), steps, rounding, origin; dispute state. */
function LineExplanation({ explanation: data, statement, profile, dispute, failure, words }: {
  readonly explanation: Explanation
  readonly statement: Statement
  readonly profile: PortalProfile
  /** The line's latest dispute; null when it has none, undefined when the dispute states could not be loaded. */
  readonly dispute: Dispute | null | undefined
  /** Shown in place of the dispute link when the dispute states could not be loaded. */
  readonly failure: ReactNode
  readonly words: L10n
}) {
  const { t, locale } = words
  const minorUnit = statement.market.minor_unit
  const baseText = (part: Explanation['parts'][number], base: string) => (part.base_unit === 'money'
    ? words.decimalMoney(base, data.currency)
    : `${words.decimal(base)}${part.base_unit === 'volume' ? ` ${t('explanation.volume')}` : ''}`)
  const badge = dispute == null ? null : disputeBadge(dispute.state, t)
  // Each piece of a source's caption stays on one line ("rate 5 %" never breaks inside); the pieces may wrap between them.
  const piece = (text: string) => text.replace(/ /g, NBSP)
  return (
    <div className="flex flex-col gap-space-md">
      <div className="flex flex-col gap-1">
        <h2 className={SECTION_TITLE}>{keyLabel(data.rule.key, t)}</h2>
        <p className="font-title-lg-mobile text-title-lg-mobile text-on-surface font-bold tabular-nums">{formatMoney(data.amount_minor, data.currency, minorUnit, locale)}</p>
        {data.text[0] !== undefined && <p className="font-body-lg text-body-lg text-on-surface-variant">{data.text[0]}</p>}
      </div>
      <dl className="flex flex-col gap-1">
        <Fact label={t('explanation.period')}>{words.period(data.period.starts_at, data.period.ends_at)}</Fact>
        {data.rank_used.length > 0 && <Fact label={t('explanation.rank_used')}>{rankText(data.rank_used, t)}</Fact>}
        {data.origin !== null && (
          <Fact label={t('explanation.origin')}>
            {data.origin.original_period === null
              ? originText(data.origin.kind, t) ?? t('explanation.current_period')
              : t('explanation.origin_of', {
                origin: originText(data.origin.kind, t) ?? t('explanation.current_period'),
                period: words.period(data.origin.original_period.starts_at, data.origin.original_period.ends_at),
              })}
          </Fact>
        )}
      </dl>
      {data.parts.length > 0 && (
        <section aria-labelledby="sources-title" className="flex flex-col gap-1.5">
          <h3 id="sources-title" className={SECTION_TITLE}>{t('explanation.sources')}</h3>
          <ul className="flex flex-col divide-y divide-outline-variant/40">
            {data.parts.map((part) => (
              <li key={`${part.level ?? 'x'}-${part.label}`} className="flex items-baseline justify-between gap-space-sm py-space-sm">
                <span className="flex flex-col min-w-0">
                  <span className="font-body-lg text-body-lg text-on-surface">{part.label.charAt(0).toUpperCase() + part.label.slice(1)}</span>
                  <span className={CAPTION}>
                    {[
                      piece(t('explanation.source_count', { count: part.count })),
                      ...(part.base === null ? [] : [piece(t('explanation.base', { base: baseText(part, part.base) }))]),
                      ...(part.rate === null ? [] : [piece(t('explanation.rate', { rate: words.percent(part.rate) }))]),
                    ].join(' · ')}
                  </span>
                </span>
                <span className={`${AMOUNT} whitespace-nowrap`}>{words.decimalMoney(part.contribution, data.currency)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(data.steps.length > 0 || data.rounding !== null) && (
        <section aria-labelledby="steps-title" className="flex flex-col gap-1.5">
          <h3 id="steps-title" className={SECTION_TITLE}>{t('explanation.steps')}</h3>
          <ol className="flex flex-col gap-1 font-body-lg text-body-lg text-on-surface-variant list-decimal pl-6">
            {data.steps.map((step, index) => <li key={index}>{step.text}</li>)}
            {data.rounding !== null && (
              <li>{t('explanation.rounded', { before: words.decimal(data.rounding.before), after: words.decimal(data.rounding.after) })}</li>
            )}
          </ol>
        </section>
      )}
      {dispute != null && badge !== null && (
        <div className="flex flex-col gap-1">
          <div><StatusText tone={toneOfState(badge.state)} label={badge.label} /></div>
          {dispute.explanation !== null && <p className="font-body-lg text-body-lg text-on-surface">{dispute.explanation}</p>}
          {dispute.explanation === null && <p className={CAPTION}>{dispute.due_at === null ? t('explanation.no_response_time') : t('explanation.answer_due', { at: words.day(dispute.due_at) })}</p>}
        </div>
      )}
      {dispute === undefined && failure}
      {dispute !== undefined && !profile.terminated && (dispute === null || DECIDED.has(dispute.state)) && (
        <div className="flex flex-col gap-space-xs">
          <LinkButton href={`${linePath(statement.run_id, data.line_id)}/dispute`} prefetch={false} variant="secondary" size="lg" icon="flag">{t('dispute.title')}</LinkButton>
          <p className={CAPTION}>{t('dispute.help')}</p>
        </div>
      )}
    </div>
  )
}

function Fact({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className="flex justify-between gap-space-sm">
      <dt className={CAPTION}>{label}</dt>
      <dd className="font-body-lg text-body-lg text-on-surface text-right">{children}</dd>
    </div>
  )
}
