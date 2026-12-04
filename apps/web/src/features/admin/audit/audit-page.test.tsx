// @vitest-environment jsdom
import '../../../test/dom'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiError, ok } from '../../../test/fetch'
import { adminMe, bodyOf, callsTo, fetchByRoute, renderAs, vendorMe } from '../test-support'
import type { AuditEvent } from '../types'
import { checkDraft, filtersFrom } from './audit-filters'
import { actorLabel } from '../format'
import { AuditPage, VendorAuditPage } from './audit-page'

const navigation = vi.hoisted(() => ({ search: '', router: { replace: vi.fn() } }))
vi.mock('next/navigation', () => ({
  useRouter: () => navigation.router,
  usePathname: () => '/settings/audit',
  useSearchParams: () => new URLSearchParams(navigation.search),
}))

const EVENT: AuditEvent = {
  id: 'e1', seq: '12', occurred_at: '2026-11-12T08:00:00.000Z', actor_type: 'user', actor_id: '00000000-0000-4000-8000-000000000001',
  support_session_id: null, action: 'USER.INVITED', object_type: 'user_account', object_id: '00000000-0000-4000-8000-000000000009',
  before: null, after: { state: 'invited' }, reason: null, request_id: 'req-9', hash: 'ab12',
}

describe('AuditPage', () => {
  beforeEach(() => {
    navigation.search = ''
    navigation.router.replace.mockClear()
  })

  it('searches with the filters from the URL and opens an event', async () => {
    navigation.search = 'action=USER.INVITED'
    const user = userEvent.setup()
    const fetchMock = fetchByRoute({ 'GET /v1/audit-events': () => ok([EVENT]) })
    renderAs(adminMe(), <AuditPage />, fetchMock)
    await user.click(await screen.findByRole('button', { name: 'Open event 12, USER.INVITED' }))
    expect(screen.getByRole('dialog', { name: 'Audit event 12' }).textContent).toContain('"state": "invited"')
    expect(callsTo(fetchMock, 'GET', '/v1/audit-events')[0]?.[0]).toContain('action=USER.INVITED')
  })

  it('names actors by name and email instead of a short id (BUG-020)', async () => {
    const other = { ...EVENT, seq: '13', actor_id: '00000000-0000-4000-8000-000000000002' }
    const vendor = { ...EVENT, seq: '14', actor_type: 'vendor_user', actor_id: '7733a8df-0000-4000-8000-000000000003' }
    const fetchMock = fetchByRoute({
      'GET /v1/audit-events': () => ok([EVENT, other, vendor]),
      'GET /v1/users': () => ok([{ id: other.actor_id, email: 'bo@acme.example', display_name: null, state: 'active', roles: [] }]),
    })
    renderAs(adminMe(), <AuditPage />, fetchMock)
    const table = await screen.findByRole('table', { name: /All events/ })
    expect(await within(table).findByText('bo@acme.example')).toBeTruthy()
    expect(within(table).getByText('Ada Admin (ada@acme.example)')).toBeTruthy()
    expect(within(table).getByText('Vendor user 7733a8df')).toBeTruthy()
    expect(callsTo(fetchMock, 'GET', '/v1/users')[0]?.[0]).toContain('limit=200')
  })

  it('labels an actor it cannot name by kind and short id', () => {
    expect(actorLabel({ actor_type: 'system', actor_id: null }, new Map())).toBe('System')
    expect(actorLabel({ actor_type: 'user', actor_id: '7733a8df-0000-4000-8000-000000000003' }, new Map())).toBe('User 7733a8df')
  })

  it('applies filters through the URL and refuses a malformed id', async () => {
    const user = userEvent.setup()
    renderAs(adminMe(), <AuditPage />, fetchByRoute({ 'GET /v1/audit-events': () => ok([]) }))
    expect(await screen.findByText('No events recorded yet.')).toBeTruthy()
    // The object fields are behind "More filters"; Search is the page's primary action.
    expect(screen.queryByLabelText(/Object ID/)).toBeNull()
    expect(screen.getByTestId('primary-action').textContent).toContain('Search')
    await user.click(screen.getByRole('button', { name: 'More filters' }))
    await user.type(screen.getByLabelText(/Object ID/), '42')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    expect(screen.getByRole('alert').textContent).toContain('Enter a full ID')
    await user.clear(screen.getByLabelText(/Object ID/))
    await user.type(screen.getByLabelText(/^Action/), 'ROLE.GRANTED')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    expect(navigation.router.replace).toHaveBeenCalledWith('/settings/audit?action=ROLE.GRANTED')
  })

  it('explains an export above the row cap', async () => {
    const user = userEvent.setup()
    const fetchMock = fetchByRoute({
      'GET /v1/audit-events': () => ok([EVENT]),
      'POST /v1/audit-exports': () => apiError(422, 'EXPORT_ROW_CAP_EXCEEDED', 'Too large', { row_count: 60000, row_cap: 50000 }),
    })
    renderAs(adminMe(), <AuditPage />, fetchMock)
    await user.click(await screen.findByRole('button', { name: 'Export events' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Export events' }))
    const refusal = await screen.findByText(/Nothing was exported/)
    expect(refusal.textContent).toMatch(/60.000 rows; the limit is 50.000 rows/)
    expect(bodyOf(callsTo(fetchMock, 'POST', '/v1/audit-exports')[0]![1])).toEqual({ filters: {} })
  })

  it('BUG-027: counts one exported event in the singular', async () => {
    const user = userEvent.setup()
    renderAs(adminMe(), <AuditPage />, fetchByRoute({
      'GET /v1/audit-events': () => ok([EVENT]),
      'POST /v1/audit-exports': () => ok({ id: 'x1', row_count: '1', download: '/v1/audit-exports/x1/download' }, 201),
    }))
    await user.click(await screen.findByRole('button', { name: 'Export events' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Export events' }))
    expect((await screen.findByText(/^1 event\. Each download is recorded too\.$/))).toBeTruthy()
  })

  it('offers the CSV of an export within the cap', async () => {
    const user = userEvent.setup()
    renderAs(adminMe(), <AuditPage />, fetchByRoute({
      'GET /v1/audit-events': () => ok([EVENT]),
      'POST /v1/audit-exports': () => ok({ id: 'x1', row_count: '1', download: '/v1/audit-exports/x1/download' }, 201),
    }))
    await user.click(await screen.findByRole('button', { name: 'Export events' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Export events' }))
    expect((await screen.findByRole('link', { name: 'Download CSV' })).getAttribute('href')).toBe('/v1/audit-exports/x1/download')
  })

  it('hides the export without the export permission', async () => {
    renderAs(adminMe({ permissions: ['audit.read'] }), <AuditPage />, fetchByRoute({ 'GET /v1/audit-events': () => ok([]) }))
    await screen.findByText('No events recorded yet.')
    expect(screen.queryByRole('button', { name: 'Export events' })).toBeNull()
  })

  it('reports a broken chain', async () => {
    const user = userEvent.setup()
    renderAs(adminMe(), <AuditPage />, fetchByRoute({
      'GET /v1/audit-events': () => ok([EVENT]),
      'GET /v1/audit-chain/verification': () => ok({ intact: false, first_broken_seq: '7', events: '12', verified_at: '2026-11-12T09:00:00.000Z' }),
    }))
    await user.click(await screen.findByRole('button', { name: 'Verify audit chain' }))
    expect((await screen.findByText('The audit chain is broken')).closest('[role="alert"]')?.textContent).toContain('breaks at event 7')
  })

  it('says once that the chain is not verified, then states the result in one banner and can verify again', async () => {
    const user = userEvent.setup()
    const fetchMock = fetchByRoute({
      'GET /v1/audit-events': () => ok([EVENT]),
      'GET /v1/audit-chain/verification': () => ok({ intact: true, first_broken_seq: null, events: '1200', verified_at: '2026-11-12T09:00:00.000Z' }),
    })
    renderAs(adminMe(), <AuditPage />, fetchMock)
    expect(screen.getByText('Chain not verified in this view. Run the verification to check every event.')).toBeTruthy()
    // No count cards: the one statement of the result is the banner.
    expect(screen.queryByText('Hash-chain state')).toBeNull()
    await user.click(await screen.findByRole('button', { name: 'Verify audit chain' }))
    const banner = (await screen.findByText('The audit chain is intact')).closest('[role="status"]')!
    expect(banner.textContent).toContain('1,200 events checked at')
    expect(banner.textContent).toContain('No event was changed or removed.')
    expect(screen.queryByText('Chain not verified in this view. Run the verification to check every event.')).toBeNull()
    await user.click(within(banner as HTMLElement).getByRole('button', { name: 'Verify again' }))
    await vi.waitFor(() => expect(callsTo(fetchMock, 'GET', '/v1/audit-chain/verification')).toHaveLength(2))
  })

  it('shows the events in four columns with no chain hash, and the action chip filters', async () => {
    const user = userEvent.setup()
    renderAs(adminMe(), <AuditPage />, fetchByRoute({ 'GET /v1/audit-events': () => ok([EVENT]) }))
    const table = await screen.findByRole('table', { name: /All events/ })
    expect(within(table).getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Time', 'Who', 'Action', 'Target'])
    expect(within(table).queryByText(/ab12/)).toBeNull()
    await user.click(within(table).getByRole('button', { name: 'Filter by action USER.INVITED' }))
    expect(navigation.router.replace).toHaveBeenLastCalledWith('/settings/audit?action=USER.INVITED')
  })

  it('filters by a person chosen by name, by a time preset, and by an action suggested from the events', async () => {
    const user = userEvent.setup()
    const other = { ...EVENT, seq: '13', actor_id: '00000000-0000-4000-8000-000000000002', action: 'ROLE.GRANTED' }
    renderAs(adminMe(), <AuditPage />, fetchByRoute({
      'GET /v1/audit-events': () => ok([EVENT, other]),
      'GET /v1/users': () => ok([{ id: other.actor_id, email: 'bo@acme.example', display_name: 'Bo Bee', state: 'active', roles: [] }]),
    }))
    await screen.findByRole('table', { name: /All events/ })
    const who = screen.getByLabelText('Who') as HTMLSelectElement
    await vi.waitFor(() => expect(Array.from(who.options).map((option) => option.textContent)).toContain('Bo Bee (bo@acme.example)'))
    expect(Array.from(who.options).map((option) => option.textContent)).toEqual(['Anyone', 'Ada Admin (ada@acme.example)', 'Bo Bee (bo@acme.example)', 'Someone else (enter an ID)'])
    await vi.waitFor(() => expect(document.querySelectorAll('datalist option')).toHaveLength(2))
    expect(Array.from(document.querySelectorAll('datalist option')).map((option) => option.getAttribute('value'))).toEqual(['ROLE.GRANTED', 'USER.INVITED'])
    await user.selectOptions(who, other.actor_id)
    expect(screen.queryByLabelText('Actor ID')).toBeNull()
    await user.selectOptions(screen.getByLabelText('When'), 'day')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    const url = navigation.router.replace.mock.calls.at(-1)![0] as string
    const query = new URLSearchParams(url.split('?')[1])
    expect(query.get('actor_id')).toBe(other.actor_id)
    expect(Date.now() - Date.parse(query.get('from')!)).toBeGreaterThan(23 * 3_600_000)
    expect(Date.now() - Date.parse(query.get('from')!)).toBeLessThan(25 * 3_600_000)
    expect(query.has('to')).toBe(false)
  })

  it('asks for an ID only for someone who is not in the list, and names a listed person in the chip', async () => {
    navigation.search = 'actor_id=00000000-0000-4000-8000-000000000001'
    const user = userEvent.setup()
    renderAs(adminMe(), <AuditPage />, fetchByRoute({ 'GET /v1/audit-events': () => ok([EVENT]) }))
    await screen.findByRole('table')
    expect((screen.getByLabelText('Who') as HTMLSelectElement).value).toBe('00000000-0000-4000-8000-000000000001')
    expect(screen.getByRole('button', { name: 'Remove filter: Actor: Ada Admin (ada@acme.example)' })).toBeTruthy()
    await user.selectOptions(screen.getByLabelText('Who'), '__other')
    expect(screen.getByLabelText('Actor ID')).toBeTruthy()
  })

  it('finds related events from the inspector', async () => {
    const user = userEvent.setup()
    renderAs(adminMe(), <AuditPage />, fetchByRoute({ 'GET /v1/audit-events': () => ok([EVENT]) }))
    await user.click(await screen.findByRole('button', { name: 'Open event 12, USER.INVITED' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Audit event 12' })).getByRole('button', { name: 'Show events of this actor' }))
    expect(navigation.router.replace).toHaveBeenLastCalledWith('/settings/audit?actor_id=00000000-0000-4000-8000-000000000001')
  })

  it('shows each applied filter as a chip that removes only that filter', async () => {
    navigation.search = 'action=USER.INVITED&object_type=user_account'
    const user = userEvent.setup()
    renderAs(adminMe(), <AuditPage />, fetchByRoute({ 'GET /v1/audit-events': () => ok([EVENT]) }))
    await user.click(await screen.findByRole('button', { name: 'Remove filter: Action: USER.INVITED' }))
    expect(navigation.router.replace).toHaveBeenLastCalledWith('/settings/audit?object_type=user_account')
    await user.click(screen.getByRole('button', { name: 'Clear all filters' }))
    expect(navigation.router.replace).toHaveBeenLastCalledWith('/settings/audit')
  })

  it('opens an event in the inspector with its chain hash and before/after', async () => {
    const user = userEvent.setup()
    renderAs(adminMe(), <AuditPage />, fetchByRoute({ 'GET /v1/audit-events': () => ok([EVENT]) }))
    await user.click(await screen.findByRole('button', { name: 'Open event 12, USER.INVITED' }))
    const drawer = screen.getByRole('dialog', { name: 'Audit event 12' })
    expect(within(drawer).getByText('ab12')).toBeTruthy()
    expect(within(drawer).getByText('Before and after')).toBeTruthy()
    await user.click(within(drawer).getByRole('button', { name: 'Close panel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('keeps the open event in the URL with the filters, and reopens it from a shared link (BUG-039)', async () => {
    navigation.search = 'action=USER.INVITED'
    const user = userEvent.setup()
    renderAs(adminMe(), <AuditPage />, fetchByRoute({ 'GET /v1/audit-events': () => ok([EVENT]) }))
    const button = await screen.findByRole('button', { name: 'Open event 12, USER.INVITED' })
    // Text buttons keep the 24 px minimum target (BUG-040).
    expect(button.className).toContain('min-w-6')
    await user.click(button)
    expect(navigation.router.replace).toHaveBeenLastCalledWith('/settings/audit?action=USER.INVITED&event=12')
    await user.click(within(screen.getByRole('dialog', { name: 'Audit event 12' })).getByRole('button', { name: 'Close panel' }))
    expect(navigation.router.replace).toHaveBeenLastCalledWith('/settings/audit?action=USER.INVITED')
  })

  it('opens the event named in the URL on load, and says so when it is not among the rows loaded', async () => {
    navigation.search = 'event=12'
    const { unmount } = renderAs(adminMe(), <AuditPage />, fetchByRoute({ 'GET /v1/audit-events': () => ok([EVENT]) }))
    expect(await screen.findByRole('dialog', { name: 'Audit event 12' })).toBeTruthy()
    unmount()
    navigation.search = 'event=99'
    renderAs(adminMe(), <AuditPage />, fetchByRoute({ 'GET /v1/audit-events': () => ok([EVENT]) }))
    expect(await screen.findByText('Event 99 is not in this list')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('audit filters', () => {
  it('reads only known filters from the URL', () => {
    expect(filtersFrom(new URLSearchParams('action=A&tab=x&object_type='))).toEqual({ action: 'A' })
  })

  it('needs the end after the start', () => {
    const draft = { actor_id: '', action: '', object_type: '', object_id: '', from: '2026-11-12T10:00', to: '2026-11-12T09:00' }
    expect(checkDraft(draft).errors.to).toBe('The end must be after the start.')
  })
})

describe('VendorAuditPage (BUG-012)', () => {
  beforeEach(() => {
    navigation.search = ''
  })

  it('lists the vendor log with filters from the URL and names vendor users', async () => {
    navigation.search = 'action=TENANT.CREATED'
    const me = vendorMe()
    const created = { ...EVENT, seq: '3', actor_type: 'vendor_user', actor_id: 'a2c4e6f8-0000-4000-8000-000000000002', action: 'TENANT.CREATED', object_type: 'tenant' }
    const fetchMock = fetchByRoute({
      'GET /v1/vendor-audit-events': () => ok([created]),
      'GET /v1/vendor-users': () => ok([{ id: created.actor_id, email: 'ola@vendor.example', display_name: 'Ola Operator' }]),
    })
    renderAs(me, <VendorAuditPage />, fetchMock)
    expect(await within(await screen.findByRole('table')).findByText('Ola Operator (ola@vendor.example)')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Vendor audit log' })).toBeTruthy()
    expect(callsTo(fetchMock, 'GET', '/v1/vendor-audit-events')[0]?.[0]).toContain('action=TENANT.CREATED')
    expect(screen.queryByRole('button', { name: 'Verify audit chain' })).toBeNull()
  })
})
