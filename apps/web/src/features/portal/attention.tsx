import Link from 'next/link'
import { Icon } from '../../components/icon'
import { LIST, ROW, SECTION_TITLE, statementPath, TEXT_LINK } from './blocks'
import { noticeView, type L10n } from './format'
import type { BankDetails, Blocker, Notice } from './types'

// "Needs your attention" on Home: what stops or changes the member's payout and what they can do about it in the
// portal, from facts Home already reads (the latest statement's payout blockers, the bank details, unread notices).
// At most three rows; each names one thing and one action. The portal has no contact path to the company, so no row
// asks the member to contact anyone: it says what they can do here (open payment details, open the statement) or only
// what is happening.

const PAYMENT = '/portal/more/payment-details'
const SHOWN = 3
/** Unread notices that belong on Home: changes of the member's own data and money, and plan, dispute and tax news. */
const NOTICE_TEMPLATES = new Set(['dispute.updated', 'plan.change_scheduled', 'tax_form.available', 'bank_detail.changed', 'tax_profile.changed', 'payout.held', 'payout.returned'])
const KNOWN_BLOCKERS = new Set(['tax_profile_missing', 'no_bank_details', 'returned_payment_open', 'hold', 'bank_detail_cooling_off'])

export interface AttentionItem {
  readonly key: string
  readonly title: string
  readonly text: string
  readonly href: string | null
  readonly linkLabel: string | null
}

export function attentionItems({ blockers, bank, notices, terminated, runId, words }: {
  readonly blockers: readonly Blocker[]
  /** null when the read failed: nothing is claimed about the bank details then. */
  readonly bank: BankDetails | null
  readonly notices: readonly Notice[]
  readonly terminated: boolean
  readonly runId: string | null
  readonly words: L10n
}): readonly AttentionItem[] {
  const { t } = words
  const reasons = new Set(blockers.map((blocker) => blocker.reason))
  const coolingOff = bank?.current?.cooling_off_until ?? null
  const waiting = coolingOff !== null && new Date(coolingOff).getTime() > Date.now()
  const items: AttentionItem[] = []
  if (!terminated) {
    if (reasons.has('tax_profile_missing')) {
      items.push({ key: 'tax', title: t('attention.tax_profile.title'), text: t('attention.tax_profile.text'), href: PAYMENT, linkLabel: t('attention.tax_profile.action') })
    }
    if (reasons.has('no_bank_details') || (bank !== null && bank.current === null)) {
      items.push({ key: 'bank', title: t('attention.bank.title'), text: t('attention.bank.text'), href: PAYMENT, linkLabel: t('attention.bank.action') })
    }
    if (reasons.has('returned_payment_open')) {
      items.push({ key: 'returned', title: t('attention.returned.title'), text: t('attention.returned.text'), href: PAYMENT, linkLabel: t('attention.returned.action') })
    }
    if (reasons.has('hold')) {
      items.push({ key: 'hold', title: t('attention.hold.title'), text: t('attention.hold.text'), href: runId === null ? null : statementPath(runId), linkLabel: runId === null ? null : t('notice.link.statement') })
    }
    if (blockers.some((blocker) => !KNOWN_BLOCKERS.has(blocker.reason))) {
      items.push({ key: 'review', title: t('attention.review.title'), text: t('blocker.other'), href: runId === null ? null : statementPath(runId), linkLabel: runId === null ? null : t('notice.link.statement') })
    }
  }
  if (waiting) {
    items.push({
      key: 'cooling-off', title: t('home.cooling_off_title'), href: PAYMENT, linkLabel: t('notice.link.payment'),
      text: t('home.cooling_off_text', { masked: bank?.current?.masked ?? '', until: words.time(coolingOff) }),
    })
  }
  for (const notice of notices) {
    if (!NOTICE_TEMPLATES.has(notice.template)) continue
    // Already said by a row above: the cooling-off row covers a bank change, a blocker covers a hold or a returned payout.
    if (notice.template === 'bank_detail.changed' && waiting) continue
    if (notice.template === 'payout.held' && (reasons.has('hold') || blockers.length > 0)) continue
    if (notice.template === 'payout.returned' && reasons.has('returned_payment_open')) continue
    const view = noticeView(notice, words)
    items.push({ key: notice.id, title: view.title, text: view.text, href: view.href, linkLabel: view.linkLabel })
  }
  return items
}

/** The "Needs your attention" section: at most three rows, then a link to the inbox for the rest. Nothing when nothing needs the member. */
export function Attention({ items, words }: { readonly items: readonly AttentionItem[]; readonly words: L10n }) {
  const { t } = words
  if (items.length === 0) return null
  return (
    <section aria-labelledby="attention-title" className="flex flex-col gap-space-xs">
      <h2 id="attention-title" className={`${SECTION_TITLE} px-space-xs`}>{t('home.attention')}</h2>
      <ul className={LIST}>
        {items.slice(0, SHOWN).map((item) => (
          <li key={item.key} className={`${ROW} flex flex-col gap-0.5`}>
            <h3 className={SECTION_TITLE}>{item.title}</h3>
            <p className="font-body-lg text-body-lg text-on-surface-variant break-words">{item.text}</p>
            {item.href !== null && item.linkLabel !== null && (
              <Link href={item.href} prefetch={false} className={`${TEXT_LINK} self-start`}>
                {item.linkLabel} <Icon name="chevron_right" size={14} />
              </Link>
            )}
          </li>
        ))}
      </ul>
      {items.length > SHOWN && (
        <Link href="/portal/more/notifications" prefetch={false} className={`${TEXT_LINK} px-space-xs self-start`}>{t('home.see_all')} <Icon name="chevron_right" size={14} /></Link>
      )}
    </section>
  )
}
