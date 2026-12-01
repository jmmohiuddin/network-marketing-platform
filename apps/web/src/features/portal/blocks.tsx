// Portal building blocks that render on the server and in client islands alike (no hooks): class sets, a titled card,
// divided list rows that are whole links, quiet status text, compact empty and failure cards, the closed-account notice
// and the "Show more" link. A page is a sequence of sections; a section is one card; rows inside are divided, never
// cards of their own (STRATEGY §3, audit E-07).
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Banner } from '../../components/banner'
import { LinkButton } from '../../components/button'
import { Icon } from '../../components/icon'
import { toneOf } from '../../components/status-badge'
import { isApiError } from '../../lib/api'
import { isNotAvailable } from '../../lib/messages'
import { errorText, type PayoutTone } from './format'
import type { Translate } from './i18n'
import { LinkChevron } from './link-pending'

/** sc_37 section card. */
export const CARD = 'bg-surface-container-lowest rounded-xl p-space-md shadow-sm'
/** A card whose rows are divided by hairlines (no padding of its own: the rows carry theirs). */
export const LIST = 'bg-surface-container-lowest rounded-xl shadow-sm divide-y divide-outline-variant/40 overflow-hidden'
/** The padding of a divided row. */
export const ROW = 'px-space-md py-space-sm'
export const SECTION_TITLE = 'font-section-heading text-section-heading text-on-surface'
export const PAGE_TITLE = 'font-title-lg-mobile text-title-lg-mobile text-on-surface tracking-tight'
export const CAPTION = 'font-caption text-caption text-on-surface-variant'
/** An amount: Inter with tabular figures. */
export const AMOUNT = 'font-body-lg text-body-lg font-semibold text-on-surface tabular-nums whitespace-nowrap'
/** Text link with a 44 px touch height. */
export const TEXT_LINK = 'inline-flex items-center gap-0.5 min-h-11 font-body-md text-body-md text-primary font-semibold hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary'

/** Items shown before "Show more" (PLAN B5 §5). */
export const SHOW_FIRST = 7

const TONE_TEXT: Readonly<Record<PayoutTone, string>> = {
  good: 'text-tertiary', progress: 'text-primary', attention: 'text-amber-900', danger: 'text-error', neutral: 'text-on-surface-variant',
}
// Icons that already exist in the icon font subset (StatusBadge, Banner): state is text plus icon, never colour alone.
const TONE_ICON: Readonly<Record<PayoutTone, string>> = {
  good: 'check_circle', progress: 'schedule', attention: 'warning', danger: 'error', neutral: 'radio_button_unchecked',
}

/** A StatusBadge state value as a quiet status tone. */
export function toneOfState(state: string): PayoutTone {
  const tone = toneOf(state)
  return tone === 'success' ? 'good' : tone === 'info' ? 'progress' : tone === 'warning' ? 'attention' : tone === 'danger' ? 'danger' : 'neutral'
}

/** Status as an icon and a word at 14 px: the quiet replacement for a filled 11 px badge inside rows. */
export function StatusText({ tone, label }: { readonly tone: PayoutTone; readonly label: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 font-body-md text-body-md font-medium ${TONE_TEXT[tone]}`}>
      <Icon name={TONE_ICON[tone]} size={16} />
      <span>{label}</span>
    </span>
  )
}

/** D-B5-06: team, customers, rank and new disputes are closed to a terminated participant. */
export function ClosedNotice({ t }: { readonly t: Translate }) {
  return <Banner tone="info" title={t('closed.title')}>{t('closed.text')}</Banner>
}

const STATE_CARD = 'bg-surface-container-lowest rounded-xl shadow-sm px-space-md py-space-lg flex flex-col items-start gap-space-sm'

/** A compact empty state: what will appear here, why it is empty and the one useful next step. */
export function PortalEmpty({ title, children, action, heading = 'p' }: {
  readonly title: string
  readonly children?: ReactNode
  readonly action?: ReactNode
  readonly heading?: 'p' | 'h2'
}) {
  const Heading = heading
  return (
    <div className={STATE_CARD}>
      <Heading className={SECTION_TITLE}>{title}</Heading>
      {children !== undefined && <div className="font-body-lg text-body-lg text-on-surface-variant">{children}</div>}
      {action}
    </div>
  )
}

/**
 * A failed read: 404/403 "Not found or not available to you", a closed account, else the error by its code with an
 * optional retry control (a button in a client island, a link on a server page; 44 px either way).
 */
export function Failure({ error, t, section = false, retry }: {
  readonly error: unknown
  readonly t: Translate
  readonly section?: boolean
  readonly retry?: ReactNode
}) {
  if (isApiError(error, 'PARTICIPANT_TERMINATED')) return <ClosedNotice t={t} />
  const Heading = section ? 'h2' : 'h1'
  if (isNotAvailable(error)) {
    return (
      <section className={STATE_CARD}>
        <Heading className={SECTION_TITLE}>{t('failure.not_available')}</Heading>
        <p className="font-body-lg text-body-lg text-on-surface-variant">{t(section ? 'failure.not_available_section' : 'failure.not_available_page')}</p>
        <Link href="/portal" className={TEXT_LINK}>{t('failure.home')}</Link>
      </section>
    )
  }
  return (
    <div className={STATE_CARD} role="alert">
      <Heading className={SECTION_TITLE}>{t(section ? 'failure.section' : 'failure.page')}</Heading>
      <p className="font-body-lg text-body-lg text-on-surface-variant">{errorText(error, t)}</p>
      {retry}
    </div>
  )
}

/** A section: its heading (h2) above one card of rows or text; `aside` trails the heading. Rows use `LIST`. */
export function Group({ title, aside, children, id, testId }: {
  readonly title: string
  readonly aside?: ReactNode
  readonly children: ReactNode
  readonly id?: string
  readonly testId?: string
}) {
  return (
    <section id={id} data-testid={testId} aria-labelledby={id === undefined ? undefined : `${id}-title`} className="flex flex-col gap-space-xs">
      <div className="flex items-baseline justify-between gap-space-sm px-space-xs">
        <h2 id={id === undefined ? undefined : `${id}-title`} className={SECTION_TITLE}>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

/** A card with its heading inside (forms and prose); rows of facts use `Group` and `LIST` instead. */
export function Section({ title, aside, children, id, testId }: {
  readonly title: string
  readonly aside?: ReactNode
  readonly children: ReactNode
  readonly id?: string
  readonly testId?: string
}) {
  return (
    <section id={id} data-testid={testId} aria-labelledby={id === undefined ? undefined : `${id}-title`} className={`${CARD} flex flex-col gap-space-sm`}>
      <div className="flex items-baseline justify-between gap-space-sm">
        <h2 id={id === undefined ? undefined : `${id}-title`} className={SECTION_TITLE}>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

const ROW_LINK = 'group flex items-center justify-between gap-space-sm px-space-md py-space-sm min-h-14 hover:bg-surface-container-low transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary'

/** A divided row that is one whole link (56 px or taller); a chevron, or a spinner while the next page loads. */
export function RowLink({ href, children, label, scroll, replace }: {
  readonly href: string
  readonly children: ReactNode
  /** The accessible name when the visible content is not the name ("October 2026, €1,396.00, On its way"). */
  readonly label?: string
  readonly scroll?: boolean
  readonly replace?: boolean
}) {
  return (
    <Link href={href} prefetch={false} scroll={scroll} replace={replace} aria-label={label} className={ROW_LINK}>
      <div className="flex flex-col min-w-0 flex-1">{children}</div>
      <LinkChevron />
    </Link>
  )
}

/** Server-page "Show more": a plain link asking for more rows (works without scripts). */
export function MoreLink({ href, label, t }: { readonly href: string; readonly label: string; readonly t: Translate }) {
  return (
    <LinkButton href={href} scroll={false} size="lg" aria-label={label}>{t('common.show_more')}</LinkButton>
  )
}

export const statementPath = (runId: string): string => `/portal/earnings/${runId}`
export const linePath = (runId: string, lineId: string): string => `${statementPath(runId)}/lines/${lineId}`
