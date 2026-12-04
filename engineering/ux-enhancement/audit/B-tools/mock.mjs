// Route-level API mocks for the audit of area B: the REAL production web build is driven, only /v1 GETs listed here are
// answered from fixtures (shapes copied from apps/web/src/features/*/types.ts); everything else goes to the real API.
// Fixture data is MOCKED: it is not the database's data.
import { createRequire } from 'node:module'
import fs from 'node:fs'
const require = createRequire('/home/user/network-marketing-platform/package.json')
export const { chromium } = require('@playwright/test')
export const CHROME = '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'
export const QA = '/tmp/claude-0/-home-user-network-marketing-platform/0917efa7-2fb2-5eb7-a234-0684ca6d4858/scratchpad/qa'
export const BASE = 'http://127.0.0.1:3100'
export const VPS = { desktop: [1440, 900], tablet: [768, 1024], mobile: [390, 844] }

const u = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
export const ID = {
  calNL: '5f9d260a-29c3-4423-a93b-de774f6bf9ec', calDE: 'f9306531-823a-40fd-828a-4127d580e35d',
  mktNL: 'f44241fd-1f15-444f-ad9e-53b756f6a966', mktDE: 'c6932aef-448f-4fd8-8d77-ace54cd8c496',
  planCore: u(101), planDE: u(102), v1: u(111), v2: u(112), v3: u(113),
  periodNov: u(201), periodDec: u(202), periodOct: u(203), periodSep: u(204),
  runNov: u(301), runOct: u(302), sim1: u(401), batch1: u(501), batch2: u(502), batch3: u(503),
  alex: u(901), pat: u(902), dec1: u(601), dec2: u(602), dec3: u(603),
  pos1: u(701), part1: u(801),
}
const person = (id, name) => ({ id, display_name: name })
const ALEX = person(ID.alex, 'Alex Analyst')
const PAT = person(ID.pat, 'Pat Payout')

// ---------- periods
const iso = (y, m, d = 1, h = 0) => new Date(Date.UTC(y, m - 1, d, h)).toISOString()
function monthPeriod(i, y, m, over = {}) {
  // Amsterdam: month starts at 23:00Z the day before (winter), 22:00Z (summer) -- fixture uses 23:00Z/22:00Z loosely
  const startH = m >= 4 && m <= 10 ? 22 : 23
  const prev = new Date(Date.UTC(y, m - 1, 1)); prev.setUTCDate(0)
  const next = new Date(Date.UTC(y, m, 1)); next.setUTCDate(0)
  const endH = m + 1 >= 4 && m + 1 <= 10 ? 22 : 23
  return {
    id: u(1000 + i), calendar_id: ID.calNL,
    starts_at: new Date(Date.UTC(prev.getUTCFullYear(), prev.getUTCMonth(), prev.getUTCDate(), startH)).toISOString(),
    ends_at: new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth(), next.getUTCDate(), endH)).toISOString(),
    cut_off_passed: true, state: 'closed', committed_run_id: u(2000 + i), latest_run: { id: u(2000 + i), state: 'committed', gross_minor: String(900000 + i * 41234), finished_at: iso(y, m + 1, 3, 9) },
    blockers: [], late: { pending: 0, decided: 0 }, closed_at: iso(y, m + 1, 9, 10), closed_by: ID.alex, ...over,
  }
}
const SYNC_BEHIND = { code: 'SYNC_BEHIND', message: 'Order sync is behind.', details: { sources: [{ name: 'Shopify EU', state: 'behind' }], last_sync_at: iso(2026, 11, 29, 8) } }
const BEFORE = { code: 'BEFORE_CUTOFF', message: 'The period has not reached its cut-off yet.', details: {} }
export function periodsNL(scenario = 'calculated') {
  const future = [[2027, 6], [2027, 5], [2027, 4], [2027, 3], [2027, 2], [2027, 1], [2026, 12]].map(([y, m], i) => monthPeriod(i, y, m, { cut_off_passed: false, state: 'open', committed_run_id: null, latest_run: null, closed_at: null, closed_by: null, blockers: [BEFORE] }))
  const nov = monthPeriod(20, 2026, 11, {
    id: ID.periodNov, state: scenario === 'syncbehind' ? 'open' : 'calculated', committed_run_id: null, closed_at: null, closed_by: null,
    latest_run: scenario === 'syncbehind' ? null : { id: ID.runNov, state: 'calculated', gross_minor: '1284560', finished_at: iso(2026, 12, 1, 7, 30) },
    blockers: scenario === 'syncbehind' ? [SYNC_BEHIND] : [], late: { pending: 3, decided: 1 },
  })
  const oct = monthPeriod(21, 2026, 10, { id: ID.periodOct, state: 'paid', closed_at: null, closed_by: null, committed_run_id: ID.runOct, latest_run: { id: ID.runOct, state: 'committed', gross_minor: '1190220', finished_at: iso(2026, 11, 3, 9) } })
  const hist = [[2026, 9], [2026, 8], [2026, 7], [2026, 6], [2026, 5], [2026, 4], [2026, 3], [2026, 2]].map(([y, m], i) => monthPeriod(30 + i, y, m))
  return [...future, nov, oct, ...hist]
}
const CAL_NL = { id: ID.calNL, name: 'NL monthly', cadence: 'monthly', cutoff_time_zone: 'Europe/Amsterdam', market: { id: ID.mktNL, code: 'NL' }, plan: { id: ID.planCore, name: 'Acme Core' } }
const CAL_DE = { id: ID.calDE, name: 'DE monthly', cadence: 'monthly', cutoff_time_zone: 'Europe/Berlin', market: { id: ID.mktDE, code: 'DE' }, plan: { id: ID.planDE, name: 'Acme Core DE' } }
const SYNC_OK = { state: 'healthy', last_sync_at: iso(2026, 12, 1, 6), sources: [{ source: 'shopify_eu', name: 'Shopify EU', state: 'healthy', last_success_at: iso(2026, 12, 1, 6) }] }
const SYNC_BAD = { state: 'behind', last_sync_at: iso(2026, 11, 29, 8), sources: [{ source: 'shopify_eu', name: 'Shopify EU', state: 'behind', last_success_at: iso(2026, 11, 29, 8) }] }

// ---------- run review
const RULES = ['unilevel', 'fast_start', 'rank_bonus', 'leadership_pool', 'retail_margin', 'matching', 'generation_bonus', 'car_fund']
const money = (n) => String(n)
export const REVIEW = {
  comparison: { run_id: ID.runOct, period: { id: ID.periodOct, starts_at: iso(2026, 9, 30, 22), ends_at: iso(2026, 10, 31, 23) } },
  totals: { current: { gross_minor: '1284560', line_count: 412, payee_count: 187 }, previous: { gross_minor: '1190220', line_count: 388, payee_count: 176 } },
  variance: RULES.map((k, i) => ({ rule_key: k, kind: i === 3 ? 'pay.pool' : i === 2 ? 'pay.flat' : 'pay.percent_by_level', pass: i === 3 ? 6 : 4, previous_minor: money(200000 - i * 20000), current_minor: money(215000 - i * 19000 + (i === 5 ? 80000 : 0)), delta_minor: money(15000 + i * 1000 + (i === 5 ? 80000 : 0)) })),
  movers: Array.from({ length: 20 }, (_, i) => ({ participant: { id: u(800 + i), external_ref: `NL-${1000 + i}`, display_name: ['Mila de Vries', 'Jan Bakker', 'Sanne Visser', 'Daan Smit', 'Lotte Meijer'][i % 5] }, previous_minor: money(40000 - i * 1500), current_minor: money(52000 - i * 1100), delta_minor: money(12000 + i * 400) })),
  exceptions: [
    { id: 'large_line:1', kind: 'large_line', blocking: true, message: 'Line of 18,450.00 EUR for NL-1003 (Daan Smit) exceeds the large-line threshold of 10,000.00 EUR.', ref: null },
    { id: 'new_payee:12', kind: 'new_payee', blocking: false, message: '12 payees are paid for the first time.', ref: null },
    { id: 'sync_stale', kind: 'sync_stale', blocking: true, message: 'Order sync of Shopify EU was behind when this run calculated.', ref: null },
    { id: 'rank_drop:2', kind: 'rank_drop', blocking: false, message: '2 payees lost a rank they held last period.', ref: null },
  ],
  changes: { plan_version_changed: true, previous_plan_version: u(111), settings_version_changed: false, inputs: { current: { orders: 5120, order_events: 5977, positions: 1203 }, previous: { orders: 4890, order_events: 5612, positions: 1180 } }, transition_changes: 7, cap_applications: [{ capKey: 'payout_ceiling', method: 'proportional', bound: true, affected: [1, 2, 3] }] },
  adjustments: [{ origin_type: 'late_transaction', count: 3, amount_minor: '12040' }, { origin_type: 'clawback', count: 5, amount_minor: '-8300' }, { origin_type: 'manual', count: 1, amount_minor: '2500' }],
}
const RUN_NOV = {
  id: ID.runNov, period_id: ID.periodNov, state: 'calculated', progress: null, totals: REVIEW.totals.current, error: null, inputs_hash: 'sha256:9f2c7a1b44e8d0c3a5b6f7e8d9c0b1a2f3e4d5c6b7a8f9e0d1c2b3a4f5e6d7c8', lines_hash: 'sha256:aa11', engine_version: '0.2.0',
  prepared_by: ALEX, review_opened_at: null, commit_requested_at: null, commit_requested_by: null, finished_at: iso(2026, 12, 1, 7, 30), committed_at: null, journal_entry_id: null,
  plan_version: { id: ID.v3, plan: { id: ID.planCore, name: 'Acme Core' }, version: 3 }, snapshot: { known_at: iso(2026, 12, 1, 7, 0), row_counts: { orders: 5120, order_events: 5977 } },
}

// ---------- plans
const rule = (rule_key, kind, pass, rendering, extra = {}) => ({ rule_key, kind, pass, params: { rate: '0.05' }, depends_on: [], reversal_policy: kind.startsWith('pay.') ? 'order_line' : null, calendar_id: null, ordinal: 0, extension: false, rendering, ...extra })
export const RULES_V3 = [
  rule('pv', 'volume.personal', '1', 'Personal volume of all orders, excluding no item class'),
  rule('pv_retail', 'volume.personal', '1', 'Personal volume of retail orders only', { ordinal: 1 }),
  rule('gv', 'volume.group', '2', 'Group volume of the sponsor tree, 6 levels deep'),
  rule('gv_enrolled', 'volume.enrolled_group', '2', 'Group volume of personally enrolled legs', { ordinal: 1 }),
  rule('active_customers', 'count.customers', '2', 'Customers who ordered in the period', { ordinal: 2 }),
  rule('leg_balance', 'measure.derived', '2', 'Smaller leg volume divided by larger leg volume', { ordinal: 3, extension: true }),
  rule('rank_main', 'ladder', '3', 'Rank ladder main: Bronze at 300 pv, Silver at 1,000 pv and 2 customers, Gold at 3,000 gv, Platinum at 10,000 gv', {}),
  rule('carry_pv', 'carry', '3', 'Carries up to 40 % of unused pv for 2 periods', { ordinal: 1 }),
  rule('counter_months', 'counter', '3', 'Counts consecutive months at Silver or above', { ordinal: 2 }),
  rule('retail_margin', 'pay.retail_margin', '4', 'Pays 25 % margin on retail orders to the seller', {}),
  rule('unilevel', 'pay.percent_by_level', '4', 'Pays 8 %, 5 %, 3 %, 2 %, 1 % of pv on sponsor levels 1 to 5', { ordinal: 1 }),
  rule('fast_start', 'pay.fast_start', '4', 'Pays 20 % of the first order of a new enrolee for 3 periods', { ordinal: 2 }),
  rule('rank_bonus', 'pay.flat', '4', 'Pays 50 EUR at Silver, 150 EUR at Gold, 400 EUR at Platinum once per period', { ordinal: 3 }),
  rule('generation_bonus', 'pay.generations', '4', 'Pays 4 % of gv on generation 1 to 3 below Gold leaders', { ordinal: 4 }),
  rule('matching', 'pay.matching', '5', 'Matches 10 % of unilevel earnings of enrolled Gold leaders', {}),
  rule('leadership_pool', 'pay.pool', '6', 'Pool of 2 % of market sales shared by rank, Platinum 3 shares, Gold 1 share', {}),
  rule('max_share_bonus', 'limit.max_share_from_purpose', '7', 'Bonuses may not exceed 60 % of the net sales of the period', {}),
  rule('payout_ceiling', 'cap', '8', 'Caps total payout per payee at 25,000 EUR per period, proportional', {}),
  rule('per_person_cap', 'cap', '8', 'Caps rank bonus per person at 400 EUR', { ordinal: 1 }),
  rule('points', 'points_factor', '10', 'Points factor 1.0 for starter kits', {}),
  rule('reparent', 'genealogy.reparent_on_termination', 'structure', 'Terminated positions pass their children to the sponsor', {}),
  rule('change_window', 'genealogy.change_window', 'structure', 'Sponsor changes allowed within 30 days of enrolment', { ordinal: 1 }),
]
const GOLD = (n, pass = true) => ({ id: u(1500 + n), name: ['Single payee, 3 levels', 'Rank promotion edge', 'Pool split by rank', 'Cap proportional', 'Clawback on refund'][n], calendar_id: ID.calNL, covers: n === 0 ? ['leg_balance'] : [], last_result: { status: pass ? 'pass' : 'fail', mismatches: pass ? [] : [{ payee_position_id: ID.pos1, rule_key: 'unilevel', origin_type: null, origin_id: null, expected_minor: '5000', actual_minor: '4700' }], error: null }, last_run_at: iso(2026, 11, 28, 10) })
export function versionView(state = 'draft', over = {}) {
  return {
    id: ID.v3, plan_id: ID.planCore, version: 3, state, revision: 9, effective_from: state === 'draft' ? null : iso(2027, 1, 1, 0), justification: state === 'draft' ? null : 'Add generation bonus and rank bonus.',
    engine_version: '0.2.0', crediting_event: 'paid', placement_width: 2, content_hash: 'ab', based_on_version_id: ID.v2, submitted_by: state === 'draft' ? null : ID.alex, submitted_at: state === 'draft' ? null : iso(2026, 11, 28, 10),
    approved_by: ['approved', 'scheduled', 'active'].includes(state) ? ID.pat : null, activated_by: null, activated_at: null, retired_at: null, created_by: ID.alex, created_at: iso(2026, 11, 20, 8),
    rules: RULES_V3, transitions: [{ state_item: 'carry_pv', rule: 'carry', map: [], reason: null }, { state_item: 'counter_months', rule: 'reset', map: [], reason: 'Counter restarts under the new ladder' }],
    validation: { ok: false, errors: [{ rule_key: 'generation_bonus', code: 'RULE_INVALID', path: 'params.levels[2].rate', message: 'Rate must be between 0 and 1.' }, { rule_key: null, code: 'PLAN_INVALID', path: '', message: 'Ladder main has no rank named in rank_bonus.' }] },
    guardrails: { decisions: [DEC(1), DEC(2)], outstanding: [{ decision_id: ID.dec1, rule_id: 'e2e-fixture-starter@2026-01-01', outcome: 'warned', reason: 'acknowledgement_required' }] },
    goldens: [GOLD(0), GOLD(1), GOLD(2), GOLD(3, false), GOLD(4)],
    simulations: [{ id: ID.sim1, state: 'completed', finished_at: iso(2026, 11, 28, 11), period: { id: ID.periodOct, calendar_id: ID.calNL, starts_at: iso(2026, 9, 30, 22), ends_at: iso(2026, 10, 31, 23) } }],
    gates: { validation: false, crediting_event: true, goldens: false, coverage: false, guardrails: false, simulation: true, transitions: true },
    uncovered_extension_rules: ['leg_balance'], missing_transitions: [], ...over,
  }
}
function DEC(n) {
  const ids = [ID.dec1, ID.dec2, ID.dec3]
  return {
    id: ids[n - 1], kind: 'evaluation', outcome: n === 1 ? 'warned' : 'blocked', detail: { rule_keys: n === 1 ? ['fast_start'] : ['rank_bonus', 'payout_ceiling'], explanation: n === 1 ? 'fast_start pays on the enrolee’s first order, which can read as a recruiting payment.' : 'rank_bonus pays a fixed amount on a rank reached by recruiting alone.', opaque: false }, decided_at: iso(2026, 11, 27, 9),
    refers_to_decision_id: null, plan_version_id: ID.v3,
    rule: { id: n === 1 ? 'e2e-fixture-starter@2026-01-01' : 'e2e-fixture-rank@2026-01-01', title: n === 1 ? 'Starter payments' : 'Rank bonus basis', outcome: n === 1 ? 'warned' : 'blocked', overridable: true, mandatory: false, basis: 'Payments must rest on retail sales to end consumers.', basis_status: 'screening', source_ref: null, market_pack: 'e2e-fixture' },
    plan: { id: ID.planCore, name: 'Acme Core' }, version: { id: ID.v3, version: 3, state: 'draft' }, decided_by: ALEX, acknowledgement: null, override: null,
  }
}
export const PLAN_CORE = {
  id: ID.planCore, name: 'Acme Core', brand: null, markets: [{ id: ID.mktNL, code: 'NL' }], calendars: [{ id: ID.calNL, name: 'NL monthly', cadence: 'monthly', market_code: 'NL' }],
  current_version: { id: ID.v2, version: 2, state: 'active', effective_from: iso(2026, 9, 30, 22) }, authoring_version: { id: ID.v3, version: 3, state: 'draft' },
  versions: [{ id: ID.v3, version: 3, state: 'draft', effective_from: null, submitted_by: null, approved_by: null, activated_by: null, created_at: iso(2026, 11, 20, 8) }, { id: ID.v2, version: 2, state: 'active', effective_from: iso(2026, 9, 30, 22), submitted_by: ID.alex, approved_by: ID.pat, activated_by: ID.pat, created_at: iso(2026, 8, 1, 8) }, { id: ID.v1, version: 1, state: 'retired', effective_from: iso(2026, 1, 1), submitted_by: ID.alex, approved_by: ID.pat, activated_by: ID.pat, created_at: iso(2025, 11, 1, 8) }],
}
export const PLAN_DE = { ...PLAN_CORE, id: ID.planDE, name: 'Acme Core DE', markets: [{ id: ID.mktDE, code: 'DE' }], calendars: [{ id: ID.calDE, name: 'DE monthly', cadence: 'monthly', market_code: 'DE' }], current_version: null, authoring_version: { id: u(121), version: 1, state: 'in_review' } }
const SIM = {
  simulation: { id: ID.sim1, plan_version_id: ID.v3, period_id: ID.periodOct, kind: 'simulation', state: 'completed', baseline_run_id: ID.runOct, content_hash: 'aa', error: null, requested_by: ID.alex, requested_at: iso(2026, 11, 28, 10, 55), finished_at: iso(2026, 11, 28, 11) },
  totals: { simulated_minor: '1243000', baseline_minor: '1190220', delta_minor: '52780' },
  comparison: {
    by_rule: RULES.slice(0, 6).map((k, i) => ({ rule_key: k, baseline_minor: money(200000 - i * 20000), simulated_minor: money(210000 - i * 19000), delta_minor: money(10000 + i * 1000) })),
    distribution: [{ bucket: '<-10%', payees: 4 }, { bucket: '-10..-1%', payees: 12 }, { bucket: '-1..+1%', payees: 120 }, { bucket: '+1..+10%', payees: 31 }, { bucket: '>+10%', payees: 9 }, { bucket: 'new', payees: 3 }, { bucket: 'gone', payees: 1 }],
    cap_effects: [{ cap_key: 'payout_ceiling', method: 'proportional', base_minor: '2500000', cap_minor: '2500000', proposed_minor: '2650000', bound: true, affected: [{ payee_position_id: ID.pos1, rule_key: 'unilevel', before_minor: '150000', after_minor: '100000' }] }],
    guardrail_flags: [{ decision_id: ID.dec1, rule_id: 'e2e-fixture-starter@2026-01-01', outcome: 'warned', reason: 'acknowledgement_required' }], payees_changed: 56, reconciles: true,
  }, warnings: [],
}
export const GOVERNANCE = {
  version: { id: ID.v3, version: 3, state: 'in_review', effective_from: null, notice_sent_at: null, notice_recipients: null },
  items: [
    { key: 'simulation', ok: true, reason: null, details: null }, { key: 'goldens', ok: false, reason: '1 golden dataset fails: Cap proportional.', details: null },
    { key: 'guardrails', ok: false, reason: 'One guardrail decision is open.', details: { decisions: [1] } }, { key: 'transitions', ok: true, reason: null, details: null },
    { key: 'filing', ok: false, reason: 'A filing is required for NL before scheduling.', details: { market_ids: [ID.mktNL], required: [{ market_id: ID.mktNL, sources: ['pack'], rule_id: 'nl-plan-filing', authority: 'AFM' }] } },
    { key: 'notice', ok: false, reason: 'A 30-day notice period applies.', details: null }, { key: 'approvals', ok: false, reason: 'Compliance approval is missing.', details: null },
  ],
  filings: [{ market: { id: ID.mktNL, code: 'NL' }, required: true, current: null, history: [] }],
  notice: { days: 30, earliest_effective_on: '2027-01-01', sent_at: null, recipients: null }, approvals: { compliance: null, activation: null }, first_run_id: null,
}

// ---------- payouts
const MKT_NL = { id: ID.mktNL, code: 'NL' }
const PROV = { id: u(2501), provider: 'Acme Bank SEPA', adapter: 'bank_file_csv', state: 'recorded' }
const PAYEES = ['Mila de Vries', 'Jan Bakker', 'Sanne Visser', 'Daan Smit', 'Lotte Meijer', 'Noor Jansen', 'Finn Mulder', 'Eva Bos']
const payee = (i) => ({ id: u(800 + i), external_ref: `NL-${1000 + i}`, display_name: PAYEES[i % PAYEES.length] })
const batch = (id, state, over = {}) => ({
  id, market: MKT_NL, provider: PROV, period: { id: ID.periodOct, starts_at: iso(2026, 9, 30, 22), ends_at: iso(2026, 10, 31, 23), state: 'paid' }, state, total_minor: '1042310', currency: 'EUR', line_count: 176,
  exclusions: Array.from({ length: 11 }, (_, i) => ({ participant: payee(i + 30), reasons: [{ reason: i % 3 === 0 ? 'below_minimum' : i % 3 === 1 ? 'no_bank_detail' : 'hold', detail: i % 3 === 0 ? { minimum_minor: '2500' } : i % 3 === 2 ? { hold_id: u(1), reason: 'Identity check', placed_at: iso(2026, 11, 5) } : {} }] })),
  instruction_counts: state === 'draft' || state === 'reviewed' ? {} : { settled: 150, pending: 10, failed: 6, returned: 10 }, prepared_by: PAT, submitted_by: state === 'draft' ? null : PAT, approved_by: ['approved', 'instructing', 'settled'].includes(state) ? person(u(903), 'Fin Approver') : null,
  submitted_at: state === 'draft' ? null : iso(2026, 11, 20, 10), approved_at: null, cancelled_at: null, cancel_reason: null, created_at: iso(2026, 11, 20, 9), eligible_approvers: state === 'reviewed' ? [person(u(903), 'Fin Approver')] : undefined, ...over,
})
export const BATCHES = [batch(ID.batch1, 'reviewed'), batch(ID.batch2, 'instructing', { period: { id: ID.periodSep, starts_at: iso(2026, 8, 31, 22), ends_at: iso(2026, 9, 30, 22), state: 'paid' }, total_minor: '981200' }), batch(ID.batch3, 'settled', { total_minor: '902000', line_count: 160 })]
const SUMMARY = { providers: [{ id: PROV.id, provider: PROV.provider, market_id: ID.mktNL, in_transit: { count: 10, amount_minor: '88000' }, settled: { count: 150, amount_minor: '845000' }, returned: { count: 10, amount_minor: '30100' }, failed: { count: 6, amount_minor: '79210' }, open_exceptions: 2 }] }
const ITEMS = Array.from({ length: 12 }, (_, i) => ({ id: u(3000 + i), batch_id: ID.batch2, market_id: ID.mktNL, provider_config_id: PROV.id, participant: payee(i), amount_minor: String(4000 + i * 3300), currency: 'EUR', state: ['settled', 'settled', 'returned', 'failed', 'pending', 'accepted'][i % 6], provider_ref: `E2E-${9000 + i}`, last_error: i % 6 === 3 ? 'Account closed' : i % 6 === 2 ? 'Returned: AC04' : null, events: [{ type: 'instructed', at: iso(2026, 11, 21, 9), source: 'platform' }, { type: 'settled', at: iso(2026, 11, 22, 9), source: 'provider' }], returned_case_id: null }))
const EXCEPTIONS = [{ id: u(3100), provider_config_id: PROV.id, kind: 'unknown_reference', reference: 'E2E-9999', amount_minor: '12500', instruction_id: null, state: 'open', created_at: iso(2026, 11, 23, 9), resolved_by: null, resolved_at: null, resolution_note: null }, { id: u(3101), provider_config_id: PROV.id, kind: 'amount_mismatch', reference: 'E2E-9004', amount_minor: '16000', instruction_id: u(3004), state: 'open', created_at: iso(2026, 11, 23, 9, 5), resolved_by: null, resolved_at: null, resolution_note: null }]

// ---------- late queue, overview, qualification
const LATE = Array.from({ length: 8 }, (_, i) => ({ id: u(3500 + i), state: i < 6 ? 'pending' : 'decided', handling: 'adjustment', origin_type: i % 2 === 0 ? 'order' : 'order_event', order: { id: u(3600 + i), source_order_id: `SO-77${100 + i}` }, original_period: { id: ID.periodOct, starts_at: iso(2026, 9, 30, 22), ends_at: iso(2026, 10, 31, 23), state: 'paid' }, effect_estimate: { amount_minor: String(5000 + i * 700), volumes: { pv: String(8000 + i * 300) }, attributed_position_id: i % 3 === 0 ? null : ID.pos1 }, created_at: iso(2026, 11, 20 + (i % 5)), decided_at: null, decision_reason: null }))

export function install(page, opts = {}) {
  const json = (route, data, meta = {}, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ data, meta }) })
  const scenario = opts.periods ?? 'calculated'
  const planState = opts.versionState ?? 'draft'
  return page.route('**/v1/**', async (route) => {
    const req = route.request()
    if (req.method() !== 'GET') return route.continue()
    const url = new URL(req.url())
    const p = url.pathname.replace(/^\/v1/, '')
    const q = url.searchParams
    let m
    const periodsAll = periodsNL(scenario)
    if (p === '/periods') {
      const cal = q.get('calendar_id')
      return json(route, { calendars: [CAL_NL, CAL_DE], periods: cal === ID.calDE ? [] : periodsAll.slice(0, q.get('limit') === '1' ? 1 : 50) }, { next_cursor: null })
    }
    if ((m = /^\/periods\/([^/]+)$/.exec(p))) {
      const per = periodsAll.find((x) => x.id === m[1])
      if (!per) return route.continue()
      return json(route, { ...per, market_id: ID.mktNL, runs: per.latest_run ? [{ id: per.latest_run.id, state: per.latest_run.state, prepared_by: ALEX, started_at: per.latest_run.finished_at, finished_at: per.latest_run.finished_at, gross_minor: per.latest_run.gross_minor }] : [], plan_version: { id: ID.v3, plan: { id: ID.planCore, name: 'Acme Core' }, version: 3 }, sync: scenario === 'syncbehind' ? SYNC_BAD : SYNC_OK, late: { ...per.late, consumed: 0 }, restatements: [] })
    }
    if ((m = /^\/runs\/([^/]+)$/.exec(p))) return json(route, m[1] === ID.runNov ? (opts.runState ? { ...RUN_NOV, ...opts.runState } : RUN_NOV) : { ...RUN_NOV, id: m[1], state: 'committed', committed_at: iso(2026, 11, 3, 10), journal_entry_id: u(4001), period_id: ID.periodOct })
    if ((m = /^\/runs\/([^/]+)\/review$/.exec(p))) return json(route, REVIEW)
    if (/^\/runs\/[^/]+\/lines$/.test(p)) return json(route, Array.from({ length: 15 }, (_, i) => ({ id: u(5000 + i), payee_position_id: ID.pos1, payee_participant_id: u(800 + i), rule_key: RULES[i % 8], bonus_type: 'pay', source_kind: 'rule', pass: 4, amount_minor: String(12000 + i * 777), currency: 'EUR', origin_type: i % 7 === 3 ? 'late_transaction' : null, origin_id: null, original_period_id: i % 7 === 3 ? ID.periodOct : null })), { next_cursor: 'x' })
    if (/^\/runs\/[^/]+\/transitions$/.test(p)) return json(route, [])
    if (p === '/tax/lines') return json(route, [], { totals: { withheld_minor: '96300' } })
    if ((m = /^\/participants\/([^/]+)$/.exec(p)) && opts.participants !== false && m[1].startsWith('00000000-0000-4000-8000-0000000008')) {
      const i = Number(m[1].slice(-3)) % 8
      return json(route, { id: m[1], external_ref: `NL-${1000 + Number(m[1].slice(-2))}`, display_name: PAYEES[i], market: MKT_NL, positions: [{ id: ID.pos1, position_ref: 'P-1001', owned_to: null }], status: 'active', pseudonymised_at: null })
    }
    if (p === '/plans') return json(route, [PLAN_CORE, PLAN_DE], { next_cursor: null })
    if ((m = /^\/plans\/([^/]+)$/.exec(p))) return json(route, m[1] === ID.planDE ? PLAN_DE : PLAN_CORE)
    if ((m = /^\/plans\/([^/]+)\/versions\/(\d+)$/.exec(p))) return json(route, versionView(opts.versionState ?? 'draft'))
    if (/\/versions\/\d+\/governance$/.test(p)) return json(route, GOVERNANCE)
    if (p === '/simulations') return json(route, [{ ...SIM.simulation, totals: SIM.totals }], { next_cursor: null })
    if ((m = /^\/simulations\/([^/]+)$/.exec(p))) return json(route, SIM)
    if (/^\/simulations\/[^/]+\/payees$/.test(p)) return json(route, Array.from({ length: 10 }, (_, i) => ({ participant: { id: u(800 + i), external_ref: `NL-${1000 + i}`, display_name: PAYEES[i % 8] }, baseline_minor: String(30000 + i * 900), simulated_minor: String(33000 + i * 800), delta_minor: String(3000 - i * 100), by_rule: RULES.slice(0, 3).map((k) => ({ rule_key: k, baseline_minor: '10000', simulated_minor: '11000' })) })), { next_cursor: null })
    if (p === '/payout-batches') return json(route, q.get('state') ? BATCHES.filter((b) => b.state === q.get('state')) : BATCHES, { next_cursor: null })
    if ((m = /^\/payout-batches\/([^/]+)$/.exec(p))) return json(route, BATCHES.find((b) => b.id === m[1]) ?? BATCHES[0])
    if (/^\/payout-batches\/[^/]+\/lines$/.test(p)) return json(route, Array.from({ length: 12 }, (_, i) => ({ participant: payee(i), amount_minor: String(4000 + i * 3300), bank_detail: { id: u(1), masked: `NL•• •••• •••• ${1000 + i}` } })), { next_cursor: null })
    if (/^\/payout-batches\/[^/]+\/instructions$/.test(p)) return json(route, [], { next_cursor: null })
    if (p === '/payout-reconciliation/summary') return json(route, SUMMARY)
    if (p === '/payout-reconciliation/items') return json(route, q.get('state') ? ITEMS.filter((i) => i.state === q.get('state')) : ITEMS, { next_cursor: null })
    if (p === '/payout-exceptions') return json(route, EXCEPTIONS, { next_cursor: null })
    if (p === '/provider-configs') return json(route, [{ id: PROV.id, provider: PROV.provider, adapter: 'bank_file_csv', state: 'recorded', kind: 'payout', market_id: ID.mktNL }], {})
    if (p === '/guardrail-decisions') return json(route, [DEC(1), DEC(2), { ...DEC(1), id: ID.dec3, kind: 'acknowledgement', outcome: 'warned', acknowledgement: null }], { next_cursor: null, counts: { blocked: 1, warned: 2, reported: 0, overridden: 0 } })
    if ((m = /^\/guardrail-decisions\/([^/]+)$/.exec(p))) return json(route, DEC(m[1] === ID.dec2 ? 2 : 1))
    if (p === '/documents/limits') return json(route, { max_file_bytes: 5000000, types: [{ ext: '.pdf', mime: 'application/pdf' }] })
    if (p === '/dashboards/executive') {
      const rows = [{ market: { id: ID.mktNL, code: 'NL', currency: 'EUR', minor_unit: 2 }, calendar_id: ID.calNL, period: { id: ID.periodOct, starts_at: iso(2026, 9, 30, 22), ends_at: iso(2026, 10, 31, 23), state: 'paid' }, run_id: ID.runOct, net_sales_minor: '4120000', payout_minor: '1190220', payout_share_pct: '28.89', active_earners: 176, retail_share_pct: '61.20', retail_share_reason: null, retail_snapshot_id: null, partial: false, partial_reasons: [] },
        { market: { id: ID.mktDE, code: 'DE', currency: 'EUR', minor_unit: 2 }, calendar_id: ID.calDE, period: { id: u(2999), starts_at: iso(2026, 9, 30, 22), ends_at: iso(2026, 10, 31, 23), state: 'committed' }, run_id: null, net_sales_minor: '910000', payout_minor: '240000', payout_share_pct: '26.37', active_earners: 41, retail_share_pct: null, retail_share_reason: 'no_snapshot', retail_snapshot_id: null, partial: true, partial_reasons: [{ source: 's', name: 'Shopify DE', state: 'behind' }] }]
      const trend = [[2026, 6], [2026, 7], [2026, 8], [2026, 9], [2026, 10]].map(([y, mm], i) => ({ period: { id: u(2900 + i), starts_at: iso(y, mm, 1), ends_at: iso(y, mm + 1, 1) }, net_sales_minor: String(3600000 + i * 130000), payout_minor: String(1000000 + i * 40000), payout_share_pct: String(27 + i * 0.4), active_earners: 150 + i * 6 }))
      return json(route, { rows: q.get('market_id') === ID.mktDE ? [rows[1]] : q.get('market_id') ? [rows[0]] : rows, ...(q.get('market_id') ? { trend } : {}) }, { definitions: [{ key: 'net_sales_minor', label: 'Net sales', definition: 'Order net amounts of the period, after refunds.', source: 'orders' }] })
    }
    if (p === '/late-transactions') return json(route, q.get('state') === 'decided' ? LATE.filter((x) => x.state === 'decided') : LATE.filter((x) => x.state === 'pending'), { next_cursor: null, counts: { pending: 6, decided_30d: 2 } })
    if ((m = /^\/orders\/([^/]+)$/.exec(p)) && m[1].startsWith('00000000-0000-4000-8000-00000000036')) return json(route, { id: m[1], market: MKT_NL, source_order_id: 'SO-77100' })
    if ((m = /^\/positions\/([^/]+)\/qualification$/.exec(p))) return json(route, [[2026, 10, 'Gold'], [2026, 9, 'Silver'], [2026, 8, 'Silver'], [2026, 7, 'Bronze'], [2026, 6, 'Bronze']].map(([y, mm, r], i) => ({ period: { id: u(2800 + i), starts_at: iso(y, mm, 1), ends_at: iso(y, mm + 1, 1), calendar_id: ID.calNL }, run_id: u(2000 + i), plan_version: { id: ID.v2, version: 2 }, paid_as: [{ ladder: 'main', rank: r }], titles: [{ ladder: 'main', rank: r }, { ladder: 'leadership', rank: i < 2 ? 'Director' : null }], grace_used: [], counters: [{ key: 'counter_months', value: 5 - i }], carry: [{ key: 'carry_pv', amountMinor: '120000', periodsHeld: 1 }], one_time_flags: i === 4 ? ['fast_start_used'] : [], banked: [{ key: 'bank_pv', amountMinor: '45000' }], measures: [{ measure: 'pv', valueMinor: String(300000 + i * 20000) }, { measure: 'gv', valueMinor: String(3100000 - i * 150000) }, { measure: 'active_customers', valueMinor: String(6 - i) }, { measure: 'leg_balance', valueMinor: '640' }, { measure: 'pv_retail', valueMinor: '120000' }] })), { next_cursor: null })
    return route.continue()
  })
}

export async function open(email, vp, opts = {}) {
  const browser = await chromium.launch({ executablePath: CHROME })
  const ctx = await browser.newContext({ viewport: { width: VPS[vp][0], height: VPS[vp][1] }, storageState: JSON.parse(fs.readFileSync(`${QA}/state/${email}.json`, 'utf8')) })
  const page = await ctx.newPage()
  if (opts.mock !== false) await install(page, opts)
  return { browser, ctx, page }
}
