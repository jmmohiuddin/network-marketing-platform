// @vitest-environment jsdom
import '../../test/dom'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { json, ok } from '../../test/fetch'
import { renderWithProviders } from '../../test/render'
import { ComplianceOverview, coverageOf, latestPerMarket } from './compliance-overview'
import { fetchRoutes, withSession } from './test-support'
import type { Snapshot } from './types'

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/compliance', useSearchParams: () => new URLSearchParams('') }))

const MARKET_DE = '0193a1b2-0000-7000-8000-00000000000d'
const MARKET_FR = '0193a1b2-0000-7000-8000-00000000000f'
const MARKETS: Readonly<Record<string, Snapshot['market']>> = {
  [MARKET_DE]: { id: MARKET_DE, code: 'DE', name: 'Germany' },
  [MARKET_FR]: { id: MARKET_FR, code: 'FR', name: 'France' },
}

function snapshot(id: string, market: string, state: Snapshot['state'], extra: Partial<Snapshot> = {}): Snapshot {
  return {
    id, state, market_id: market, market: MARKETS[market]!, period_from: '2025-01', period_to: '2025-12', method_version: 'cpl-method-1.0.0', failure_reason: null,
    created_at: '2026-11-01T10:00:00Z', reports: ['R1', 'R5'], input_batch_ids: ['b1', 'b2'], input_mapping_versions: [3], ...extra,
  }
}

const figure = (period: string, value: string) => ({
  id: `R1.${period}.customer_share_pct`, key: 'customer_share_pct', unit: 'percent', value, numerator: '600', denominator: '1000',
  population: 'Orders with a known buyer type', population_count: 40, method: 'Net sales of customer orders over net sales.', method_version: 'cpl-method-1.0.0', note: null,
})

const detail = {
  ...snapshot('s2', MARKET_DE, 'ready'),
  input_data_quality: [{ batch_id: 'b1', data_quality: { orders: 40, orders_unknown_purpose: 3, refunded_orders: 0, refunds_without_month: 0, payout_lines: 0, payout_lines_without_source_order: 0, payout_lines_unknown_source_kind: 0, unmapped: { purposes: [], source_kinds: [] } } }],
  results: [
    { report: 'R1', period: '2025-11', period_kind: 'month', partial: false, notes: [], figures: [figure('2025-11', '55.00')], omitted: [] },
    { report: 'R1', period: '2025-12', period_kind: 'month', partial: false, notes: [], figures: [figure('2025-12', '60.00')], omitted: [] },
    { report: 'R5', period: '2025', period_kind: 'year', partial: false, notes: [], figures: [], omitted: [{ key: 'earned_more_than_zero_pct', reason: 'No payout lines were loaded.' }] },
  ],
}

// SC-46 touch (B6): the overview also reads the compliance dashboard counts.
const DASHBOARD = ['GET', /^\/v1\/dashboards\/compliance$/, () => json(200, { data: { guardrail_warnings: 0, open_cases: [], overdue_cases: 0 }, meta: { definitions: [] } })] as const

const list = (rows: readonly Snapshot[]) => () => json(200, { data: rows, meta: { next_cursor: null } })

describe('latestPerMarket', () => {
  it('keeps, per market, the newest snapshot that has figures', () => {
    const rows = [snapshot('s3', MARKET_DE, 'computing'), snapshot('s2', MARKET_DE, 'ready'), snapshot('s1', MARKET_DE, 'ready'), snapshot('s0', MARKET_FR, 'outdated')]
    expect(latestPerMarket(rows).map((row) => row.id)).toEqual(['s2', 's0'])
  })
})

describe('ComplianceOverview (SC-46)', () => {
  afterEach(() => vi.useRealTimers())

  it('shows each market’s latest headline figures with coverage and notes, and what needs attention first', async () => {
    const rows = [
      snapshot('s3', MARKET_DE, 'computing'), snapshot('s2', MARKET_DE, 'ready'),
      snapshot('s9', MARKET_FR, 'failed', { failure_reason: 'Inputs changed while computing.' }),
    ]
    const fetchMock = fetchRoutes(
      DASHBOARD,
      ['GET', /^\/v1\/compliance\/snapshots\?/, list(rows)],
      ['GET', /^\/v1\/compliance\/snapshots\/s2$/, () => json(200, { data: detail, meta: { notice: 'Indicator figures computed from loaded historical data.' } })],
    )
    renderWithProviders(withSession(<ComplianceOverview />, ['compliance.read', 'snapshot.create', 'import.manage']), fetchMock)
    const market = await screen.findByRole('region', { name: 'Germany (DE) · 2025-01 to 2025-12' })
    const r1 = await within(market).findByRole('article', { name: 'R1 Retail-customer share · 2025-12: Customer share of net sales' })
    expect(within(r1).getByText('60.00 %')).toBeTruthy()
    // The change sits under the value (sc_46), its period beside it in caption type (BUG-043).
    expect(within(r1).getByText('+5.00 points').closest('p')?.textContent).toBe('+5.00 points since 2025-11')
    const chart = within(market).getByRole('figure', { name: 'Customer share of net sales by period' })
    expect(within(chart).getByText('Lowest 55.00 % (2025-11), highest 60.00 % (2025-12), latest 60.00 % (2025-12).')).toBeTruthy()
    // The link names the figure it leads to (five identical "Open the rows" links told a screen reader nothing).
    expect(within(r1).getByRole('link', { name: 'Rows behind Customer share of net sales' }).getAttribute('href')).toBe('/compliance/snapshots/s2/rows?figure=R1.2025-12.customer_share_pct')
    expect(within(market).getByRole('article', { name: /^R5 Earnings distribution · 2025/ }).textContent).toContain('No payout lines were loaded.')
    const coverage = within(market).getByRole('list', { name: 'Data coverage' })
    expect(within(coverage).getByText('Loaded import batches').closest('li')!.textContent).toContain('2')
    expect(within(coverage).getByText(/^months 2025-11 to 2025-12 \(2\) · year 2025/)).toBeTruthy()
    expect(screen.getByRole('table', { name: 'Recent snapshots, newest first: 3 shown' })).toBeTruthy()
    // Data-quality warnings and indicators not computed are one disclosure, "Data notes".
    const notes = within(market).getByText('Data notes').closest('details')!
    expect(within(notes).getByText('Indicators not computed')).toBeTruthy()
    expect(notes.textContent).toContain('R5 Share who earned more than zero: No payout lines were loaded.')
    expect(notes.textContent).toContain('a tenant admin sets them')
    expect(within(notes).getByText('3 of 40 orders have an unknown purpose')).toBeTruthy()
    // The sparkline, numerator box and share bar are in the full report, not on the overview card.
    expect(within(r1).queryByText('Numerator / denominator')).toBeNull()
    expect(screen.getByText('1 snapshot is being computed. This page updates every few seconds.')).toBeTruthy()
    const attention = screen.getByRole('region', { name: 'Needs attention' })
    expect(attention.textContent).toContain('The newest snapshot of France (FR) (2025-01 to 2025-12) failed: Inputs changed while computing.')
    expect(screen.getByRole('button', { name: 'Create snapshot' }).className).toContain('bg-primary hover:bg-primary-container')
    expect(screen.getByRole('link', { name: 'Open reports' }).getAttribute('href')).toBe('/compliance/snapshots')
    // "Open imports" is no longer a header button: the upload belongs to the empty state.
    expect(screen.queryByRole('link', { name: 'Open imports' })).toBeNull()
  })

  it('starts from the imports when there is no snapshot yet', async () => {
    renderWithProviders(withSession(<ComplianceOverview />, ['compliance.read', 'import.manage']), fetchRoutes(DASHBOARD, ['GET', /^\/v1\/compliance\/snapshots\?/, list([])]))
    expect(await screen.findByText('No compliance snapshot yet')).toBeTruthy()
    expect(screen.getByText(/1 upload the exports, 2 map and approve the codes, 3 load the batch, 4 create the snapshot/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Upload export' }).getAttribute('href')).toBe('/imports/new')
    expect(screen.queryByRole('button', { name: 'Create snapshot' })).toBeNull()
  })

  it('tells a compliance officer who cannot upload who does, and where mappings await approval', async () => {
    const draft = { id: 'mv5', version: 5, state: 'draft', notes: null, created_by: 'someone-else', created_at: '2026-11-01T10:00:00Z', approved_by: null }
    const fetchMock = fetchRoutes(
      DASHBOARD,
      ['GET', /^\/v1\/compliance\/snapshots\?/, list([])],
      ['GET', /^\/v1\/import-mappings\?/, () => json(200, { data: [draft], meta: { next_cursor: null } })],
    )
    renderWithProviders(withSession(<ComplianceOverview />, ['compliance.read', 'mapping.approve']), fetchMock)
    expect(await screen.findByText('No compliance snapshot yet')).toBeTruthy()
    expect(screen.getByText(/Ask an implementation consultant or tenant admin to upload the exports/)).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Upload export' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Review mappings awaiting approval' }).getAttribute('href')).toBe('/compliance/mappings')
    // The same draft is the first thing in the attention row, linking straight to it.
    const attention = await screen.findByRole('region', { name: 'Needs attention' })
    expect(attention.textContent).toContain('1 mapping version awaits approval')
    expect(within(attention).getByRole('link', { name: 'Review version 5' }).getAttribute('href')).toBe('/compliance/mappings?version=mv5')
  })

  it('draws no attention row when nothing is outdated, failed or waiting', async () => {
    const fetchMock = fetchRoutes(
      DASHBOARD,
      ['GET', /^\/v1\/compliance\/snapshots\?/, list([snapshot('s2', MARKET_DE, 'ready')])],
      ['GET', /^\/v1\/compliance\/snapshots\/s2$/, () => json(200, { data: detail, meta: {} })],
    )
    renderWithProviders(withSession(<ComplianceOverview />, ['compliance.read']), fetchMock)
    await screen.findByRole('region', { name: 'Germany (DE) · 2025-01 to 2025-12' })
    expect(screen.queryByRole('region', { name: 'Needs attention' })).toBeNull()
    // One snapshot: the recent-snapshots table would only repeat it.
    expect(screen.queryByRole('table', { name: /Recent snapshots/ })).toBeNull()
  })

  it('offers a new snapshot for an outdated one, filled in with its market and months', async () => {
    const user = userEvent.setup()
    const fetchMock = fetchRoutes(
      DASHBOARD,
      ['GET', /^\/v1\/compliance\/snapshots\?/, list([snapshot('s2', MARKET_DE, 'outdated')])],
      ['GET', /^\/v1\/compliance\/snapshots\/s2$/, () => json(200, { data: { ...detail, state: 'outdated' }, meta: {} })],
      ['GET', /^\/v1\/markets$/, () => ok([{ id: MARKET_DE, code: 'DE', name: 'Germany', currency: 'EUR' }])],
    )
    renderWithProviders(withSession(<ComplianceOverview />, ['compliance.read', 'snapshot.create', 'settings.manage']), fetchMock)
    expect((await screen.findAllByText('Outdated: figures unchanged, inputs changed since')).length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'Open thresholds in settings' }).getAttribute('href')).toBe('/settings')
    expect(screen.getByRole('region', { name: 'Needs attention' }).textContent).toContain('Snapshot DE 2025-01 to 2025-12 is outdated')
    await user.click(screen.getByRole('button', { name: 'Create a new snapshot' }))
    const dialog = screen.getByRole('dialog', { name: 'Create snapshot' })
    await within(dialog).findByRole('option', { name: 'Germany (DE)' })
    expect((within(dialog).getByLabelText('Market') as HTMLSelectElement).value).toBe('DE')
    expect((within(dialog).getByLabelText('First month') as HTMLInputElement).value).toBe('2025-01')
    expect((within(dialog).getByLabelText('Last month') as HTMLInputElement).value).toBe('2025-12')
  })
})

describe('coverageOf', () => {
  it('names the months and years a snapshot has figures for', () => {
    const result = (period: string, kind: 'month' | 'year', partial = false) =>
      ({ report: 'R1', period, period_kind: kind, partial, notes: [], figures: [], omitted: [] }) as const
    expect(coverageOf([result('2025-02', 'month'), result('2025-01', 'month'), result('2025', 'year', true)]))
      .toBe('months 2025-01 to 2025-02 (2) · year 2025 (partial, not publishable)')
    expect(coverageOf([])).toBe('no period with figures')
  })
})
