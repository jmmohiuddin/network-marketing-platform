import type { ReactNode } from 'react'
import { valueText } from './labels'
import { PolicyValue } from './policy-value'
import type { PersonalShare } from './threshold-dialogs'
import type { SettingEntry } from './types'

const NUMBER = new Intl.NumberFormat()

function volume(value: string): string {
  return NUMBER.format(BigInt(value))
}

export type GroupId = 'money' | 'operations' | 'payouts' | 'thresholds' | 'privacy' | 'filings'

export interface GroupDef {
  readonly id: GroupId
  /** The id of the group's h2 (the section is labelled by it). */
  readonly titleId: string
  readonly title: string
  readonly note: string
  readonly testId?: string
}

/** The groups in the order the page shows them; the h2 names are the ones the page has always used. */
export const GROUPS: readonly GroupDef[] = [
  { id: 'money', titleId: 'money-title', title: 'Money policies', note: 'How amounts are rounded, how large a result line may be before its review stops on it, and the notice before a plan version activates.' },
  { id: 'operations', titleId: 'operations-title', title: 'Participants, orders and integrations', note: 'How enrolments, orders and storefront syncs are handled. The product ships no default value for any of them.' },
  { id: 'payouts', titleId: 'payouts-title', title: 'Payouts, adjustments and write-offs', note: 'Rules for paying out earnings balances, manual adjustments and write-offs. The product ships no default value; each change waits for a Finance approver where marked.', testId: 'payout-policies' },
  { id: 'thresholds', titleId: 'thresholds-title', title: 'Compliance thresholds', note: 'The values the compliance reports apply. The product ships no default values. Reports leave out the matching indicator until a value is set; agree each value with your compliance adviser or counsel.' },
  { id: 'privacy', titleId: 'portal-policies-title', title: 'Disputes, privacy requests and the portal', note: 'Deadlines for commission disputes and data-subject requests, what distributors see of their customers and their downline, and who is told of a breach. The product ships no default value for the deadlines.', testId: 'portal-policies' },
  { id: 'filings', titleId: 'filings-exports-title', title: 'Plan filings and data exports', note: 'Where a plan change must be filed with an authority first, and when a full export of your data is generated. The product ships no default value for either.', testId: 'filing-export-policies' },
]

/** How a row is changed: a new version with an effective date (policy keys), or at once (thresholds, breach contacts). */
export type EditKind = 'version' | 'setting'

export interface RowDef {
  readonly key: string
  readonly title: string
  readonly description: string
  /** What holds while the value is unset (DEC-14, E-ADR-11: no default is shipped). */
  readonly whenUnset: string
  readonly group: GroupId
  /** Unset, this setting stops work (orders, payouts, adjustments, write-offs, go-live); else it only reduces a report or a default applies. */
  readonly blocks?: true
  /** The chip shown while unset, when not "Not set" ("Platform default" where one applies, BR-MNY-02). */
  readonly unsetLabel?: string
  /** Retired keys are shown, never offered for a change (the API answers SETTING_RETIRED). */
  readonly retired?: true
  /** Absent for retired rows. */
  readonly edit?: EditKind
  readonly testId?: string
  readonly show: (value: never) => ReactNode
}

const policy = (key: string) => (value: unknown) => <PolicyValue name={key} value={value} />

/** The retired rows keep their last value in words. */
const lastValue = (key: string) => (value: unknown) => `Retired (last value: ${valueText(key, value)})`

/**
 * Every setting the page can show, grouped. A row is shown only when the API returned its key for the viewer
 * (GET /v1/settings sends the keys the caller may read). `blocks` is a static reading of each `whenUnset` sentence.
 */
export const ROWS: readonly RowDef[] = [
  {
    key: 'money.rounding_mode', group: 'money', edit: 'version', title: 'Rounding mode',
    description: 'How money amounts are rounded to the market currency’s minor unit.',
    unsetLabel: 'Platform default', whenUnset: 'Not set for your tenant: the platform rule BR-MNY-02 applies, rounding half up.',
    show: policy('money.rounding_mode'),
  },
  {
    key: 'plan.activation_notice_days', group: 'money', edit: 'version', title: 'Plan notice period',
    description: 'Days of notice before a new plan version activates (BR-PLN-04).',
    whenUnset: 'No notice period is recorded. The product ships none.',
    show: policy('plan.activation_notice_days'),
  },
  // D-B3-11: Periods tells the reviewer "no large-line threshold is set"; this is where it is set (the value read by run review).
  {
    key: 'runs.exception_thresholds', group: 'money', edit: 'setting', title: 'Large result-line threshold',
    description: 'A calculation result line at or above this amount is a blocking review exception, in the minor units of the market currency.',
    whenUnset: 'Result lines are not checked for size: run review says the large-line check is not configured.',
    show: (value: { readonly large_line_minor: string }) => `${volume(value.large_line_minor)} (minor units of the currency)`,
  },
  // D-B5-20 / D-B2-08: the DPO approves; the visibility policy has a platform safe default.
  {
    key: 'genealogy.visibility_policy', group: 'privacy', edit: 'version', title: 'Downline depth masking', testId: 'visibility-policy',
    description: 'Levels named to a distributor; deeper levels show only as counts per level. Every change waits for the DPO’s approval.',
    unsetLabel: 'Platform default', whenUnset: 'Names 1 level down; contact of personally sponsored hidden.',
    show: policy('genealogy.visibility_policy'),
  },
  // PLAN B2 5 SC-29: the B2 keys, each with what holds while unset.
  {
    key: 'orders.attribution_precedence', group: 'operations', edit: 'version', blocks: true, title: 'Attribution precedence',
    description: 'Which hint names the distributor credited with an order: a link, a code or the customer’s servicer.',
    whenUnset: 'Orders are refused until set.', show: policy('orders.attribution_precedence'),
  },
  {
    key: 'orders.purpose_required', group: 'operations', edit: 'version', title: 'Order purpose required',
    description: 'Whether each order must say if it is for resale or personal use; orders without one are flagged.',
    whenUnset: 'Orders without a purpose are not flagged.', show: policy('orders.purpose_required'),
  },
  {
    key: 'orders.new_buyer_type', group: 'operations', edit: 'version', blocks: true, title: 'Type of new buyers',
    description: 'The participant type given to buyers an order names who are not enrolled yet.',
    whenUnset: 'Orders from buyers who are not enrolled are refused until set.', show: policy('orders.new_buyer_type'),
  },
  {
    key: 'orders.restocking_fee_volume_effect', group: 'operations', edit: 'version', blocks: true, title: 'Restocking-fee volume effect',
    description: 'Whether a restocking fee reduces the volume a return takes back.',
    whenUnset: 'Events with a restocking fee are refused until set.', show: policy('orders.restocking_fee_volume_effect'),
  },
  {
    key: 'customers.reassignment_rule', group: 'operations', edit: 'version', blocks: true, title: 'Customer reassignment rule',
    description: 'Where the customers of a terminated position go, and after how many days.',
    whenUnset: 'Positions that service customers cannot be terminated until set.', show: policy('customers.reassignment_rule'),
  },
  {
    key: 'participants.duplicate_matching', group: 'operations', edit: 'version', title: 'Duplicate matching',
    description: 'Which hashed signals two participants must share to open a duplicate case at enrolment.',
    whenUnset: 'No duplicate matching.', show: policy('participants.duplicate_matching'),
  },
  {
    key: 'integrations.sync_health', group: 'operations', edit: 'version', title: 'Sync health thresholds',
    description: 'How long a storefront or API source may go without an accepted event before it is behind, then failing.',
    whenUnset: 'Sources are only marked failing; behind is not measured.', show: policy('integrations.sync_health'),
  },
  // PLAN B4 §5 SC-29: the D-B4-18 keys.
  {
    key: 'payouts.market_policy', group: 'payouts', edit: 'version', blocks: true, title: 'Minimum payout and tax profile',
    description: 'Per market: the smallest payable that is paid, and whether a payee needs a tax profile to be paid.',
    whenUnset: 'Payout batches cannot be prepared until set.', show: policy('payouts.market_policy'),
  },
  {
    key: 'payouts.bank_detail_cooling_off_hours', group: 'payouts', edit: 'version', blocks: true, title: 'Bank-detail cooling-off',
    description: 'Hours a new bank account is left out of payout batches after its approval.',
    whenUnset: 'Bank-detail changes and payout batches are refused until set.', show: policy('payouts.bank_detail_cooling_off_hours'),
  },
  {
    key: 'payouts.shared_account_threshold', group: 'payouts', edit: 'version', title: 'Shared-account threshold',
    description: 'Payees sharing one bank account at which a bank-detail change is flagged to its approver.',
    whenUnset: 'Shared accounts are counted but not flagged.', show: policy('payouts.shared_account_threshold'),
  },
  {
    key: 'payouts.dormant_after_days', group: 'payouts', edit: 'version', title: 'Dormant balance age',
    description: 'Days a payable stays unpaid before it is listed as dormant.',
    whenUnset: 'The dormant balances list is not available.', show: policy('payouts.dormant_after_days'),
  },
  {
    key: 'payouts.provider_review_reminder_days', group: 'payouts', edit: 'version', title: 'Provider review reminder',
    description: 'Days before a payout provider’s review date at which its market managers are reminded.',
    whenUnset: 'No reminder is sent; the review chips still show.', show: policy('payouts.provider_review_reminder_days'),
  },
  {
    key: 'adjustments.policy', group: 'payouts', edit: 'version', blocks: true, title: 'Adjustment policy',
    description: 'When a manual adjustment needs a second approver, which accounts count as new, and what happens for a related or new account.',
    whenUnset: 'Manual adjustments are refused until set.', show: policy('adjustments.policy'),
  },
  {
    key: 'write_offs.policy', group: 'payouts', edit: 'version', blocks: true, title: 'Write-off policy',
    description: 'When a receivable is eligible for write-off and above which amount a second approver decides.',
    whenUnset: 'Write-offs are refused until set.', show: policy('write_offs.policy'),
  },
  {
    key: 'compliance.active_pv_minor', group: 'thresholds', edit: 'setting', title: 'Active earner threshold',
    description: 'Personal volume in a month at which an earner counts as active (report R4).',
    whenUnset: 'Report R4 leaves out the active-earner figures.',
    show: (value: string) => `${volume(value)} (minor units of volume)`,
  },
  {
    key: 'compliance.rank_thresholds_pv_minor', group: 'thresholds', edit: 'setting', title: 'Rank thresholds',
    description: 'Personal volume at which each rank is reached; late orders that cross one are counted (report R4).',
    whenUnset: 'Report R4 leaves out the count of late orders crossing a rank threshold.',
    show: (value: Readonly<Record<string, string>>) => (
      <ul className="flex flex-col gap-0.5">{Object.entries(value).map(([name, threshold]) => <li key={name}>{name}: {volume(threshold)}</li>)}</ul>
    ),
  },
  {
    key: 'compliance.late_order_day', group: 'thresholds', edit: 'setting', title: 'Late-order day',
    description: 'Day of the month from which an order counts as placed at the end of the period (report R4).',
    whenUnset: 'Report R4 leaves out the late-order figures.',
    show: (value: number) => `Day ${value} of the month`,
  },
  {
    key: 'compliance.personal_share_flag', group: 'thresholds', edit: 'setting', title: 'Personal-use flag',
    description: 'Share of a payee’s multi-level pay from personal-use orders above which the payee is flagged (report R2).',
    whenUnset: 'Report R2 shows the shares but leaves out the count of flagged payees.',
    show: (value: PersonalShare) => `More than ${value.numerator} out of ${value.denominator}`,
  },
  // PLAN B5 §5 SC-29: the D-B5-20 keys.
  {
    key: 'disputes.policy', group: 'privacy', edit: 'version', title: 'Dispute policy',
    description: 'How long after a commit a distributor may dispute a statement line, and per market the days to respond.',
    whenUnset: 'No dispute window and no response time: disputes are taken at any time and get no due date.', show: policy('disputes.policy'),
  },
  {
    key: 'privacy.policy', group: 'privacy', edit: 'version', title: 'Privacy request deadlines',
    description: 'Per market the days to answer a data-subject request, and how many days before the deadline it escalates. Changes wait for the DPO.',
    whenUnset: 'Privacy requests get no deadline and are never escalated; the privacy queue says "No deadline configured".', show: policy('privacy.policy'),
  },
  {
    key: 'portal.customer_contact_visible', group: 'privacy', edit: 'version', title: 'Customer contact in the portal',
    description: 'Whether distributors see the masked contact details of the customers they service. Changes wait for the DPO.',
    whenUnset: 'Distributors do not see their customers’ contact details.', show: policy('portal.customer_contact_visible'),
  },
  {
    key: 'privacy.breach_contacts', group: 'privacy', edit: 'setting', blocks: true, unsetLabel: 'No breach contact recorded', title: 'Breach-notification contacts',
    description: 'People to notify when personal data may have been breached. Your vendor’s operations staff can read the list.',
    whenUnset: 'Go-live and the first data load are blocked until at least one contact is recorded.',
    show: (value: readonly unknown[]) => `${value.length} ${value.length === 1 ? 'contact' : 'contacts'} recorded`,
  },
  // PLAN B6 §5 SC-29: the D-B6-17 keys.
  {
    key: 'plan.filing_requirements', group: 'filings', edit: 'version', title: 'Plan filing requirements',
    description: 'The markets where a plan change needs a recorded filing before its version is scheduled. Changes wait for a market sign-off holder.',
    whenUnset: 'No market requires a filing: plan versions are scheduled without one.', show: policy('plan.filing_requirements'),
  },
  {
    key: 'exports.full_schedule', group: 'filings', edit: 'version', title: 'Full data export schedule',
    description: 'How often a signed export of all your data is generated, in UTC. Changes ask for your authenticator code.',
    whenUnset: 'Manual exports only: run one from Integrations, Exports.', show: policy('exports.full_schedule'),
  },
  // D-B6-05 / D-B3-06 / D-B4-06: moved to the plan version; shown, never changed.
  {
    key: 'orders.crediting_event', group: 'operations', retired: true, title: 'Crediting event',
    description: 'Retired: the crediting event is set on each plan version.', whenUnset: 'Retired: the crediting event is set on each plan version.',
    show: lastValue('orders.crediting_event'),
  },
  {
    key: 'genealogy.placement_width', group: 'operations', retired: true, title: 'Placement width',
    description: 'Retired: set on the plan version. A value kept here applies only to markets without a plan version.', whenUnset: 'Retired: set on the plan version.',
    show: lastValue('genealogy.placement_width'),
  },
  {
    key: 'money.clawback_policy', group: 'money', retired: true, title: 'Clawback default',
    description: 'Retired: set per bonus on the plan version.', whenUnset: 'Retired: set per bonus on the plan version.',
    show: lastValue('money.clawback_policy'),
  },
]

/** Keys the API refuses to write (SETTING_RETIRED). */
export const RETIRED_KEYS: readonly string[] = ROWS.filter((row) => row.retired === true).map((row) => row.key)

/** A row with the entry the API returned for it. */
export interface ShownRow {
  readonly def: RowDef
  readonly entry: SettingEntry
}

export type ShowFilter = 'all' | 'blocks' | 'unset' | 'set' | 'waiting'
export const SHOW_FILTERS: readonly ShowFilter[] = ['all', 'blocks', 'unset', 'set', 'waiting']

export const isUnset = (row: ShownRow): boolean => row.entry.value === null

/** The rows of the keys the API returned, split into live and retired. */
export function shownRows(values: Readonly<Record<string, SettingEntry | undefined>>): { readonly live: readonly ShownRow[]; readonly retired: readonly ShownRow[] } {
  const found = ROWS.flatMap((def) => {
    const entry = values[def.key]
    return entry === undefined ? [] : [{ def, entry }]
  })
  return { live: found.filter((row) => row.def.retired !== true), retired: found.filter((row) => row.def.retired === true) }
}

export interface SettingCounts {
  readonly total: number
  readonly unset: number
  /** Unset and stopping work. */
  readonly blocking: number
  readonly set: number
  readonly waiting: number
}

export function countRows(rows: readonly ShownRow[], waitingKeys: ReadonlySet<string>): SettingCounts {
  const unset = rows.filter(isUnset)
  return {
    total: rows.length,
    unset: unset.length,
    blocking: unset.filter((row) => row.def.blocks === true).length,
    set: rows.length - unset.length,
    waiting: rows.filter((row) => waitingKeys.has(row.def.key)).length,
  }
}

/** Whether a row passes the search text and the Show choice. */
export function matchesRow(row: ShownRow, query: string, show: ShowFilter, waitingKeys: ReadonlySet<string>): boolean {
  const text = query.trim().toLowerCase()
  if (text !== '') {
    const haystack = `${row.def.title} ${row.def.description} ${row.def.whenUnset}`.toLowerCase()
    if (!text.split(/\s+/).every((word) => haystack.includes(word))) return false
  }
  switch (show) {
    case 'blocks': return isUnset(row) && row.def.blocks === true
    case 'unset': return isUnset(row)
    case 'set': return !isUnset(row)
    case 'waiting': return waitingKeys.has(row.def.key)
    default: return true
  }
}

/** The Show choices with their counts, in words. */
export function showOptions(counts: SettingCounts): readonly { readonly value: ShowFilter; readonly label: string }[] {
  return [
    { value: 'all', label: `All settings (${counts.total})` },
    { value: 'blocks', label: `Block work if not set (${counts.blocking})` },
    { value: 'unset', label: `Not set (${counts.unset})` },
    { value: 'set', label: `Set (${counts.set})` },
    { value: 'waiting', label: `Waiting for approval (${counts.waiting})` },
  ]
}

const plural = (count: number, one: string, many: string): string => (count === 1 ? one : many)

/** The status line's sentence: where the settings stand and what is blocked. */
export function statusSentence(counts: SettingCounts, version: number | null, since: string | null, formatDate: (iso: string) => string): string {
  if (counts.unset === 0) {
    return version === null || since === null
      ? 'Every setting has a value.'
      : `Every setting has a value. Version ${version} has been in force since ${formatDate(since)}.`
  }
  const head = `${counts.unset} of ${counts.total} ${plural(counts.total, 'setting', 'settings')} ${plural(counts.unset, 'is', 'are')} not set.`
  if (counts.blocking === 0) return `${head} ${counts.unset === 1 ? 'It does not stop work.' : 'None of them stops work.'}`
  return `${head} ${counts.blocking} of them ${plural(counts.blocking, 'blocks', 'block')} work until ${plural(counts.blocking, 'it is', 'they are')} set.`
}
