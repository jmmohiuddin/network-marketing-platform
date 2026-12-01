// SYNTHETIC fixtures for the area-E audit: the seeded DB holds no committed statements, ranks, customers or notices for a
// portal member, so the money pages could not be seen with real data. Shapes follow apps/web/src/features/portal/types.ts.
// Used by portal-mock.mjs (server-side calls of a second Next server on :3101) and by Playwright routes (browser calls).
export const IDS = {
  run: ['10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000003'],
  line: ['20000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000005'],
  position: '63bb4b03-c47d-4cdd-a48f-b7b09e21f10d',
  customer: ['40000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000003'],
  caseA: '50000000-0000-4000-8000-000000000001', caseB: '50000000-0000-4000-8000-000000000002',
}
const MONEY = { code: 'DE', currency: 'EUR', minor_unit: 2 }
const P = (id, s, e, state = 'paid') => ({ id, starts_at: s, ends_at: e, state })
const PER = [
  P('per-oct', '2026-09-30T22:00:00.000Z', '2026-10-31T23:00:00.000Z'),
  P('per-sep', '2026-08-31T22:00:00.000Z', '2026-09-30T22:00:00.000Z'),
  P('per-aug', '2026-07-31T22:00:00.000Z', '2026-08-31T22:00:00.000Z'),
]
const summaries = (scenario) => [
  { run_id: IDS.run[0], period: PER[0], market: MONEY, committed_at: '2026-11-03T08:00:00.000Z', net_minor: '139600', payout_state: scenario === 'blocked' ? 'none' : 'in_transit' },
  { run_id: IDS.run[1], period: PER[1], market: MONEY, committed_at: '2026-10-02T08:00:00.000Z', net_minor: '87630', payout_state: 'settled' },
  { run_id: IDS.run[2], period: PER[2], market: MONEY, committed_at: '2026-09-02T08:00:00.000Z', net_minor: '0', payout_state: 'none' },
]
const line = (i, amount, origin = 'none', original = null) => ({ id: IDS.line[i], amount_minor: amount, origin_kind: origin, original_period_id: original })
const statement = (scenario, n) => ({
  run_id: IDS.run[n], period: PER[n], market: MONEY, committed_at: summaries(scenario)[n].committed_at,
  positions: [{
    position_id: IDS.position, position_ref: 'P-1', paid_as: [{ ladder: 'main', rank: 'Silver' }], total_minor: '145000',
    bonuses: [
      { rule_key: 'unilevel', rule_name: 'Pays 5 % of pv on sponsor levels 1–3; compression none; reversal: order line', total_minor: '110000', lines: [line(0, '60000'), line(1, '30000'), line(2, '20000')] },
      { rule_key: 'fast_start', rule_name: null, total_minor: '20000', lines: [line(3, '20000')] },
      { rule_key: 'capped_pv_bonus', rule_name: null, total_minor: '15000', lines: [line(4, '15000', 'late_order', 'per-sep')] },
    ],
  }],
  person_total_minor: '145000',
  summary: { gross_minor: '145000', adjustment_minor: '1500', clawback_minor: '4000', withheld_minor: '2900', withholding: { rule_id: 'r1', rate: '0.020000', rate_basis: 'rate' }, net_minor: '139600' },
  payout: scenario === 'blocked'
    ? { instructions: [], blockers: [{ reason: 'bank_detail_cooling_off', until: '2026-12-04T09:00:00.000Z' }, { reason: 'tax_profile_missing' }] }
    : { instructions: [{ amount_minor: '139600', state: 'instructed', terminal_at: null, masked: 'DE•• 3000' }], blockers: [] },
})
const settledStatement = (scenario) => ({
  ...statement(scenario, 1),
  summary: { gross_minor: '90000', adjustment_minor: '0', clawback_minor: '0', withheld_minor: '2370', withholding: { rule_id: 'r1', rate: '0.020000', rate_basis: 'rate' }, net_minor: '87630' },
  payout: { instructions: [{ amount_minor: '87630', state: 'settled', terminal_at: '2026-10-06T10:00:00.000Z', masked: 'DE•• 3000' }], blockers: [] },
})
const explanation = (id) => ({
  line_id: id, run_id: IDS.run[0], template: 'percent_by_level', rule: { key: 'unilevel', name: 'Pays 5 % of pv on sponsor levels 1–3', kind: 'pay.percent_by_level' },
  period: { starts_at: PER[0].starts_at, ends_at: PER[0].ends_at }, amount_minor: '60000', currency: 'EUR', rank_used: [{ ladder: 'main', rank: 'Silver' }],
  parts: [
    { level: 1, label: 'level 1', count: 3, base: '4600.00', base_unit: 'volume', rate: '0.05', contribution: '230.00' },
    { level: 2, label: 'level 2', count: 8, base: '9200.00', base_unit: 'volume', rate: '0.03', contribution: '276.00' },
    { level: 3, label: 'level 3', count: 14, base: '9800.00', base_unit: 'volume', rate: '0.01', contribution: '94.00' },
  ],
  steps: [{ kind: 'sum', text: 'Added the contributions of levels 1 to 3.' }], rounding: { mode: 'half_up', before: '600.004', after: '600.00' }, origin: null, reconciles: true,
  text: ['A percentage of the volume of each level of your team, at the rate of that level.'],
})
const disputes = () => [
  { case_id: IDS.caseA, line_id: IDS.line[1], run_id: IDS.run[0], period: PER[0], amount_minor: '30000', state: 'under_review', opened_at: '2026-11-08T09:30:00.000Z', due_at: '2026-11-29T09:30:00.000Z', overdue: true, explanation: null },
  { case_id: IDS.caseB, line_id: IDS.line[2], run_id: IDS.run[1], period: PER[1], amount_minor: '20000', state: 'upheld', opened_at: '2026-10-09T09:30:00.000Z', due_at: null, overdue: false, explanation: 'The order was counted twice; the line was corrected in the October statement.' },
]
const notices = () => [
  { id: 'n1', template: 'statement.ready', topic: 'statement', mandatory: false, params: { run_id: IDS.run[0], starts_at: PER[0].starts_at, ends_at: PER[0].ends_at, net_minor: '139600', currency: 'EUR', minor_unit: 2 }, created_at: '2026-11-03T08:01:00.000Z', read_at: null },
  { id: 'n2', template: 'payout.sent', topic: 'payout', mandatory: false, params: { amount_minor: '87630', currency: 'EUR', masked: 'DE•• 3000' }, created_at: '2026-10-06T10:01:00.000Z', read_at: '2026-10-07T10:00:00.000Z' },
  { id: 'n3', template: 'bank_detail.changed', topic: 'security', mandatory: true, params: { masked: 'DE•• 3000', previous_masked: 'DE•• 1234', cooling_off_until: '2026-12-04T09:00:00.000Z' }, created_at: '2026-12-01T09:00:00.000Z', read_at: null },
  { id: 'n4', template: 'dispute.updated', topic: 'dispute', mandatory: false, params: { outcome: 'upheld' }, created_at: '2026-10-20T09:00:00.000Z', read_at: null },
]
const rank = () => ({
  position: { id: IDS.position, position_ref: 'P-1' },
  periods: [
    { period: { id: 'per-nov', starts_at: '2026-10-31T23:00:00.000Z', ends_at: '2026-11-30T23:00:00.000Z' }, run_id: null, final: false, paid_as: [{ ladder: 'main', rank: 'Silver' }], titles: [{ ladder: 'main', rank: 'Silver' }], grace_used: null, measures: [{ measure: 'pv', value: '120000' }, { measure: 'gv', value: '1540000' }] },
    { period: PER[0], run_id: IDS.run[0], final: true, paid_as: [{ ladder: 'main', rank: 'Silver' }], titles: [{ ladder: 'main', rank: 'Silver' }], grace_used: [{ ladder: 'main', periods: 0 }], measures: [{ measure: 'pv', value: '110000' }, { measure: 'gv', value: '1480000' }] },
    { period: PER[1], run_id: IDS.run[1], final: true, paid_as: [{ ladder: 'main', rank: 'Bronze' }], titles: [{ ladder: 'main', rank: 'Silver' }], grace_used: [{ ladder: 'main', periods: 1 }], measures: [{ measure: 'pv', value: '90000' }] },
  ],
  requirements: [{
    ladder: 'main', rank: 'Silver', status: 'held',
    items: [
      { kind: 'measure', text: 'pv at least 1,000.00', measure: 'pv', required: '100000', measured: '110000', met: true },
      { kind: 'measure', text: 'gv at least 15,000.00', measure: 'gv', required: '1500000', measured: '1480000', met: false },
      { kind: 'legs', text: '2 qualifying legs', required: 2, met: null },
    ],
  }],
  transition_notice: { effective_from: '2027-01-01T00:00:00.000Z' },
})
const customers = () => [
  { customer_id: IDS.customer[0], display_name: 'Mia Becker', serviced_by_position_ref: 'P-1', since: '2026-09-02T08:00:00.000Z', until: null, last_order_at: '2026-11-14T12:00:00.000Z', order_count: 6, repeat: true, contact_masked: { email: 'm•••@e•••.test' } },
  { customer_id: IDS.customer[1], display_name: null, serviced_by_position_ref: 'P-1', since: '2026-10-12T08:00:00.000Z', until: null, last_order_at: null, order_count: 0, repeat: false },
  { customer_id: IDS.customer[2], display_name: 'Jonas Wagner', serviced_by_position_ref: 'P-1', since: '2026-09-20T08:00:00.000Z', until: '2026-11-20T08:00:00.000Z', last_order_at: '2026-10-30T12:00:00.000Z', order_count: 2, repeat: true },
]
const taxForms = () => [{ id: 't1', tax_year: 2025, form_type: 'DE-ANNUAL', title: 'Annual earnings statement 2025', version: 1, currency: 'EUR', totals: { gross_minor: '1240000', taxable_minor: '1240000', withheld_minor: '24800' }, created_at: '2026-01-15T09:00:00.000Z' }]
const bank = (scenario) => ({ current: { masked: '•••• 3000', scheme: 'iban', created_via: 'self', created_at: '2026-12-01T09:00:00.000Z', cooling_off_until: scenario === 'blocked' ? '2026-12-04T09:00:00.000Z' : '2026-08-31T22:00:00.000Z' }, pending_review: null, history: [{ masked: '•••• 1234', created_via: 'self', created_at: '2026-09-02T09:00:00.000Z', superseded_at: '2026-12-01T09:00:00.000Z' }], owed: scenario === 'blocked' ? [{ market_code: 'DE', currency: 'EUR', minor_unit: 2, payable_minor: '139600' }] : [] })
const taxProfile = () => ({ current: { id: 'tp1', residency: 'DE', entity_type: 'individual', tax_id_masked: '•••••••4321', valid_from: '2026-09-02T09:00:00.000Z', valid_to: null }, history: [], format: { label: 'Steuer-ID (11 digits)', pattern: '^[0-9]{11}$' } })

const page = (data, meta = {}) => ({ status: 200, json: { data, meta: { next_cursor: null, ...meta } } })
const ok = (data) => ({ status: 200, json: { data, meta: {} } })

/** scenario: 'rich' | 'blocked'. Returns {status, json} or null to pass the request on to the real API. */
export function handle(scenario, method, pathname, search) {
  if (scenario === 'passthrough') return null
  if (scenario === 'down' && pathname.startsWith('/v1/me/') && pathname !== '/v1/me' && !pathname.startsWith('/v1/me/team')) return { status: pathname.includes('statements') ? 503 : 500, json: { error: { code: pathname.includes('statements') ? 'SERVICE_UNAVAILABLE' : 'INTERNAL', message: 'x', details: null, request_id: 'req-demo-1234' } } }
  const get = method === 'GET'
  if (get && pathname === '/v1/me/statements') return page(summaries(scenario).slice(0, Number(search.get('limit') ?? 12)))
  let m = /^\/v1\/me\/statements\/([0-9a-f-]{36})$/.exec(pathname)
  if (get && m) { const n = IDS.run.indexOf(m[1]); return n < 0 ? { status: 404, json: { error: { code: 'NOT_FOUND', message: 'x', details: null } } } : ok(n === 0 ? statement(scenario, 0) : n === 1 ? settledStatement(scenario) : { ...statement(scenario, 2), positions: [], person_total_minor: '0', summary: { gross_minor: '0', adjustment_minor: '0', clawback_minor: '0', withheld_minor: '0', withholding: null, net_minor: '0' }, payout: { instructions: [], blockers: [] } }) }
  m = /^\/v1\/me\/statement-lines\/([0-9a-f-]{36})\/explanation$/.exec(pathname)
  if (get && m) return ok(explanation(m[1]))
  if (get && pathname === '/v1/me/disputes') return page(disputes())
  if (method === 'POST' && pathname === '/v1/me/disputes') return { status: 201, json: { data: { case_id: IDS.caseA, due_at: '2026-12-22T09:30:00.000Z' }, meta: {} } }
  if (get && pathname === '/v1/me/rank') return page(rank())
  if (get && pathname === '/v1/me/customers') return page(customers())
  m = /^\/v1\/me\/customers\/([0-9a-f-]{36})$/.exec(pathname)
  if (get && m) return ok({ customer_id: m[1], display_name: 'Mia Becker', contact_masked: { email: 'm•••@e•••.test' }, servicing: [{ position_ref: 'P-1', since: '2026-09-02T08:00:00.000Z', until: null, order_count: 6 }], last_orders: [{ ordered_at: '2026-11-14T12:00:00.000Z', source_order_id: 'SO-10412' }, { ordered_at: '2026-10-21T12:00:00.000Z', source_order_id: 'SO-10377' }] })
  if (get && pathname === '/v1/me/notifications') return page(notices().filter((n) => search.get('unread') !== 'true' || n.read_at === null), { unread_count: 3 })
  if (get && pathname === '/v1/me/tax-forms') return ok(taxForms())
  if (get && pathname === '/v1/me/bank-details') return ok(bank(scenario))
  if (get && pathname === '/v1/me/tax-profile') return ok(taxProfile())
  if (method === 'PUT' && pathname === '/v1/me/bank-details') return { status: 202, json: { data: { state: 'cooling_off', until: '2026-12-05T09:00:00.000Z' }, meta: {} } }
  if (method === 'PUT' && pathname === '/v1/me/tax-profile') return ok({ saved: true })
  if (method === 'POST' && pathname === '/v1/auth/sessions/current/reauth') return ok({ step_up_at: new Date().toISOString() })
  if (method === 'POST' && /^\/v1\/me\/privacy-requests$/.test(pathname)) return { status: 201, json: { data: { id: 'x' }, meta: {} } }
  return null
}

/** Playwright: answer the browser's own /v1 calls from the fixtures (the real API answers whatever is not fixtured). */
export function routes(scenario) {
  return async (ctx) => {
    await ctx.route('**/v1/**', async (route) => {
      const req = route.request()
      const url = new URL(req.url())
      const h = handle(scenario, req.method(), url.pathname, url.searchParams)
      if (h === null) return route.continue()
      return route.fulfill({ status: h.status, contentType: 'application/json', body: JSON.stringify(h.json) })
    })
  }
}
