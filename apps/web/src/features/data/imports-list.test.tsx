// @vitest-environment jsdom
import '../../test/dom'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { json } from '../../test/fetch'
import { renderWithProviders } from '../../test/render'
import { ImportsList } from './imports-list'
import { callsOf, fetchRoutes, withSession } from './test-support'

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }))
const search = vi.hoisted(() => ({ value: '' }))
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/imports', useSearchParams: () => new URLSearchParams(search.value) }))

const BATCH = {
  id: 'b1', kind: 'overlay', market: 'DE', period_from: '2025-01', period_to: '2025-03', state: 'superseded', mapping_id: 'm2', mapping_version: 2, superseded_by: 'b2',
  created_at: '2026-11-01T10:00:00Z', row_counts: { participants: 3, orders: 3, payout_lines: 4 },
  control_totals: { order_amount_minor: '16000', order_volume_minor: '0', order_refunded_minor: '0', payout_amount_minor: '0' },
  report: { error_count: 0, errors_stored: 0, warnings: [] }, data_quality: null,
}

describe('ImportsList', () => {
  it('lists batches with state, counts and control total, and filters by state through the URL', async () => {
    const user = userEvent.setup()
    const fetchMock = fetchRoutes(['GET', /^\/v1\/imports\?/, () => json(200, { data: [BATCH], meta: { next_cursor: null } })])
    renderWithProviders(withSession(<ImportsList />, ['import.manage']), fetchMock)
    // The whole row opens the batch; the batch's kind and upload date are under its name, the id is on the batch page.
    const link = await screen.findByRole('link', { name: /^DE · 2025-01 to 2025-03/ })
    expect(link.getAttribute('href')).toBe('/imports/b1')
    expect(link.textContent).toContain('Overlay · uploaded')
    expect(within(screen.getByRole('table')).getByText('Superseded')).toBeTruthy()
    expect(screen.getByText('3 orders')).toBeTruthy()
    expect(screen.getByText('Replaced by a later batch')).toBeTruthy()
    expect(screen.queryByText('b1')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Map codes' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Upload export' }).getAttribute('href')).toBe('/imports/new')
    await user.selectOptions(screen.getByLabelText('State'), 'loaded')
    expect(router.replace).toHaveBeenCalledWith('/imports?state=loaded')
    expect(callsOf(fetchMock)[0]).toBe('GET /v1/imports?limit=50')
  })

  it('names the next step of each state and links "Map codes" to the mapping of that batch', async () => {
    search.value = ''
    const rows = [
      { ...BATCH, id: 'v1', state: 'validated', mapping_id: null, mapping_version: null },
      { ...BATCH, id: 'r1', state: 'rejected', mapping_id: null, mapping_version: null, row_counts: null, report: { error_count: 5, errors_stored: 5, warnings: [] } },
      { ...BATCH, id: 'm1', state: 'mapped' },
    ]
    renderWithProviders(withSession(<ImportsList />, ['import.manage']), fetchRoutes(['GET', /^\/v1\/imports\?/, () => json(200, { data: rows, meta: { next_cursor: null } })]))
    expect((await screen.findByRole('link', { name: 'Map codes' })).getAttribute('href')).toBe('/imports/mappings?batch=v1')
    expect(screen.getByText('See 5 errors')).toBeTruthy()
    expect(screen.getByText('Review and load')).toBeTruthy()
    // One page needs no Previous and Next.
    expect(screen.queryByRole('navigation', { name: /Pages of/ })).toBeNull()
  })

  it('sends the state filter from the URL and offers to clear it when nothing matches', async () => {
    search.value = 'state=rejected'
    const fetchMock = fetchRoutes(['GET', /^\/v1\/imports\?/, () => json(200, { data: [], meta: { next_cursor: null } })])
    renderWithProviders(withSession(<ImportsList />, ['import.manage']), fetchMock)
    expect(await screen.findByText('No batches are in this state.')).toBeTruthy()
    expect(callsOf(fetchMock)[0]).toBe('GET /v1/imports?state=rejected&limit=50')
    expect(screen.getByRole('button', { name: 'Show all states' })).toBeTruthy()
  })
})
