// @vitest-environment jsdom
import '../../test/dom'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiError, fetchReturning, json, ok, requestBody, requestHeaders } from '../../test/fetch'
import { renderWithProviders } from '../../test/render'
import { adminMe, bodyOf, callsTo, fetchByRoute, headerOf, renderAs } from '../admin/test-support'
import { deadlineOf } from './format'
import { PrivacyRequestPage } from './privacy-detail'
import { PrivacyRequestsPage } from './privacy-list'
import { PublicRequestForm } from './public-request-form'
import type { PrivacyRequestDetail, PrivacyRequestRow } from './types'

const navigation = vi.hoisted(() => ({ search: '', router: { replace: vi.fn(), push: vi.fn() } }))
vi.mock('next/navigation', () => ({
  useRouter: () => navigation.router,
  usePathname: () => '/privacy',
  useSearchParams: () => new URLSearchParams(navigation.search),
}))

const DPO = adminMe({ permissions: ['privacy.manage', 'participant.read'] })
const MARKET = { id: 'm1', code: 'DE', name: 'Germany', currency: 'EUR', state: 'live', market_pack: 'x', time_zone: 'Europe/Berlin', languages: ['de'], minor_unit: 2 }
const DAY = 86_400_000
const NOW = Date.parse('2026-11-19T12:00:00.000Z')
const ID = 'abcdef12-0000-4000-8000-000000000001'
const CASE_ID = '00000000-0000-4000-8000-00000000ca5e'
const SUBJECT = '00000000-0000-4000-8000-0000000000c1'

function row(overrides: Partial<PrivacyRequestRow> = {}): PrivacyRequestRow {
  return {
    id: ID, case_id: CASE_ID, type: 'access', channel: 'public_form', state: 'received', subject: null, verified: false,
    received_at: '2026-11-18T09:00:00.000Z', due_at: null, escalated_at: null, deadline_configured: false, ...overrides,
  }
}

function detail(overrides: Partial<PrivacyRequestDetail> = {}): PrivacyRequestDetail {
  return {
    ...row(), verification_method: null, verification_note: null, verified_at: null, retention_basis: null, outcome: null, closed_at: null,
    case_state: 'open', market_id: null, export: null, requester: { full_name: 'Bea Example', email: 'de-b@example.test' }, corrections: null, blockers: null,
    ...overrides,
  }
}

beforeEach(() => {
  navigation.search = ''
  navigation.router.push.mockReset()
  navigation.router.replace.mockReset()
})

describe('deadline indicator (C-B5-4)', () => {
  it('says when there is no deadline, how many days are left, and when it is overdue', () => {
    expect(deadlineOf(row(), NOW, 5).text).toBe('Set when the identity is verified')
    expect(deadlineOf(row({ verified: true }), NOW, 5).text).toBe('No deadline configured')
    expect(deadlineOf(row({ verified: true, due_at: new Date(NOW + 20 * DAY).toISOString() }), NOW, 5)).toEqual({ text: '20 days left', tone: 'neutral' })
    expect(deadlineOf(row({ verified: true, due_at: new Date(NOW + 3 * DAY).toISOString() }), NOW, 5)).toEqual({ text: '3 days left', tone: 'warning' })
    expect(deadlineOf(row({ verified: true, due_at: new Date(NOW - 2 * DAY).toISOString() }), NOW, 5)).toEqual({ text: 'Overdue by 2 days', tone: 'danger' })
    expect(deadlineOf(row({ state: 'fulfilled', verified: true }), NOW, 5).text).toBe('Closed')
  })
})

describe('SC-15 privacy requests list', () => {
  const listRoutes = (extra: Record<string, (query: URLSearchParams) => Response> = {}) => fetchByRoute({
    'GET /v1/privacy-requests': (query) => json(200, {
      data: query.get('state') === 'in_progress'
        ? [row({ id: 'r2', state: 'in_progress', verified: true, subject: { id: SUBJECT, external_ref: 'DE-B' }, due_at: '2020-01-01T00:00:00.000Z' })]
        : [row()],
      meta: { next_cursor: null },
    }),
    'GET /v1/settings/privacy.policy': () => ok({ key: 'privacy.policy', value: { response_days: { m1: 30 }, escalate_before_days: 5 } }),
    ...extra,
  })

  it('shows the KPIs, the deadline indicators and the filters in the URL', async () => {
    renderAs(DPO, <PrivacyRequestsPage />, listRoutes())
    const kpis = await screen.findByTestId('kpis')
    expect(await within(kpis).findByText('Due within 5 days')).toBeTruthy()
    expect(kpis.textContent).toContain('Open requests2')
    // The summary is built from the same counts; the first two figures are the filters of the list.
    expect(screen.getByText('1 needs identity verification, 1 overdue.')).toBeTruthy()
    expect(within(kpis).getByRole('button', { name: /^Overdue1/ }).getAttribute('aria-pressed')).toBe('false')
    expect(await screen.findAllByText('Set when the identity is verified')).toBeTruthy()
    // The row is the link: its name is the type with the reference.
    expect(screen.getByRole('link', { name: /^Access ABCDEF12/ }).getAttribute('href')).toBe(`/privacy/${ID}`)
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'erasure')
    expect(navigation.router.replace).toHaveBeenCalledWith('/privacy?type=erasure')
    navigation.router.replace.mockClear()
    await userEvent.click(within(kpis).getByRole('button', { name: /^Not verified1/ }))
    expect(navigation.router.replace).toHaveBeenCalledWith('/privacy?state=received')
  })

  it('says what arrives here, and where the public form is, when there is no request yet', async () => {
    const fetchMock = fetchByRoute({
      'GET /v1/privacy-requests': () => json(200, { data: [], meta: { next_cursor: null } }),
      'GET /v1/settings/privacy.policy': () => ok({ key: 'privacy.policy', value: null }),
    })
    renderAs(adminMe({ permissions: ['privacy.manage'] }), <PrivacyRequestsPage />, fetchMock)
    expect(await screen.findByText('No privacy requests yet')).toBeTruthy()
    expect(screen.getByText(/The public form is at .*\/privacy-request\?tenant=acme\./)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeTruthy()
    expect(screen.getByText('No open requests.')).toBeTruthy()
  })

  it('is not available without privacy.manage', () => {
    renderAs(adminMe({ permissions: ['participant.read'] }), <PrivacyRequestsPage />, listRoutes())
    expect(screen.getByText(/Not found or not available/)).toBeTruthy()
  })

  it('records a request received by staff and opens it', async () => {
    const fetchMock = listRoutes({ 'POST /v1/privacy-requests': () => ok(detail({ id: 'new-1' }), 201) })
    renderAs(DPO, <PrivacyRequestsPage />, fetchMock)
    await userEvent.click(await screen.findByRole('button', { name: 'Record a request' }))
    const dialog = await screen.findByRole('dialog', { name: 'Record a privacy request' })
    await userEvent.selectOptions(within(dialog).getByLabelText('Request type'), 'correction')
    await userEvent.type(within(dialog).getByLabelText('Received via'), 'Letter')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Record request' }))
    expect(await within(dialog).findAllByText('Enter what should be corrected.')).toBeTruthy()
    await userEvent.type(within(dialog).getByLabelText(/^Details/), 'New phone number')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Record request' }))
    expect(await screen.findByText('Request recorded. Verify the requester’s identity next.')).toBeTruthy()
    const [, init] = callsTo(fetchMock, 'POST', '/v1/privacy-requests')[0]!
    expect(bodyOf(init)).toEqual({ type: 'correction', details: 'New phone number', received_via: 'Letter' })
    expect(headerOf(init, 'Idempotency-Key')).toBeTruthy()
    expect(navigation.router.push).toHaveBeenCalledWith('/privacy/new-1')
  })
})

describe('SC-15 privacy request detail', () => {
  const detailRoutes = (request: PrivacyRequestDetail, extra: Record<string, (query: URLSearchParams) => Response> = {}) => fetchByRoute({
    [`GET /v1/privacy-requests/${ID}`]: () => ok(request),
    [`GET /v1/cases/${CASE_ID}`]: () => ok({ id: CASE_ID, type: 'privacy', state: request.case_state, effect_preview: null, payload: { request_id: ID } }),
    'GET /v1/markets': () => ok([MARKET]),
    'GET /v1/settings/privacy.policy': () => ok({ key: 'privacy.policy', value: null }),
    [`GET /v1/participants/${SUBJECT}`]: () => ok({ id: SUBJECT, external_ref: 'DE-B', display_name: 'Bea Example' }),
    ...extra,
  })

  it('shows the unsealed requester and verifies the identity with a member and a method', async () => {
    const fetchMock = detailRoutes(detail(), {
      'GET /v1/participants': () => ok([{ id: SUBJECT, external_ref: 'DE-B', display_name: 'Bea Example', market: { id: 'm1', code: 'DE' }, current_type: null, status: 'active' }]),
      [`POST /v1/privacy-requests/${ID}/verify`]: () => ok(detail({ verified: true, verified_at: '2026-11-19T09:00:00.000Z' })),
    })
    renderAs(DPO, <PrivacyRequestPage requestId={ID} />, fetchMock)
    expect(await screen.findByRole('heading', { level: 1, name: 'Access request ABCDEF12' })).toBeTruthy()
    expect(screen.getByText('de-b@example.test')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Case record' }).getAttribute('href')).toBe(`/cases/${CASE_ID}`)
    // Where it stands and the one next step: a progress line, one sentence, one primary button.
    expect(screen.getByRole('list', { name: 'Progress of the request' }).textContent).toContain('Verify identity')
    expect(screen.getByText('Next: verify who is asking. The deadline starts when you do.')).toBeTruthy()
    expect(screen.getByTestId('primary-action').textContent).toContain('Verify identity')
    expect(screen.queryByText('Retention basis')).toBeNull() // rows with nothing in them yet (retention basis, outcome) are not drawn
    expect(screen.queryByText('Outcome')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Verify identity' }))
    const dialog = await screen.findByRole('dialog', { name: 'Verify the requester’s identity' })
    await userEvent.click(within(dialog).getByRole('radio', { name: /^Email matches the member’s contact email/ }))
    await userEvent.type(within(dialog).getByLabelText('Member the request is about'), 'DE-B')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Search member the request is about' }))
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Choose DE-B · Bea Example' }))
    await userEvent.type(within(dialog).getByLabelText('Note'), 'Email matches')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Record verification' }))
    expect(await screen.findByText('Identity verified. The deadline now runs for the member’s market.')).toBeTruthy()
    expect(bodyOf(callsTo(fetchMock, 'POST', `/v1/privacy-requests/${ID}/verify`)[0]![1])).toEqual({ method: 'contact_match', subject_participant_id: SUBJECT, note: 'Email matches' })
  })

  it('after verification the primary is Submit for decision, and it states the retention basis and submits from this page', async () => {
    const verified = detail({ verified: true, verified_at: '2026-11-19T09:00:00.000Z', verification_method: 'other', subject: { id: SUBJECT, external_ref: 'DE-B' } })
    const fetchMock = detailRoutes(verified, {
      [`PATCH /v1/cases/${CASE_ID}`]: () => ok({ id: CASE_ID }),
      [`POST /v1/cases/${CASE_ID}/submit`]: () => ok({ id: CASE_ID, state: 'submitted' }),
    })
    renderAs(DPO, <PrivacyRequestPage requestId={ID} />, fetchMock)
    expect(await screen.findByText('Identity verified. Next: state what is kept and why (the retention basis), then submit the request for a decision.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Verify identity' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Identity' })).toBeTruthy() // the identity section appears once there is an identity to show
    const primary = await screen.findByRole('button', { name: 'Submit for decision' })
    await vi.waitFor(() => expect((primary as HTMLButtonElement).disabled).toBe(false)) // waits for the case record
    await userEvent.click(primary)
    const dialog = await screen.findByRole('dialog', { name: 'Submit the privacy request' })
    await userEvent.type(within(dialog).getByLabelText('Retention basis'), 'Invoices are kept for ten years (tax law).')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Submit for decision' }))
    await vi.waitFor(() => expect(callsTo(fetchMock, 'POST', `/v1/cases/${CASE_ID}/submit`)).toHaveLength(1))
    expect(bodyOf(callsTo(fetchMock, 'PATCH', `/v1/cases/${CASE_ID}`)[0]![1])).toEqual({ payload: { request_id: ID, retention_basis: 'Invoices are kept for ten years (tax law).' } })
  })

  it('offers no email match for an erasure: it proves no control of the mailbox', async () => {
    renderAs(DPO, <PrivacyRequestPage requestId={ID} />, detailRoutes(detail({ type: 'erasure' })))
    await userEvent.click(await screen.findByRole('button', { name: 'Verify identity' }))
    const dialog = await screen.findByRole('dialog', { name: 'Verify the requester’s identity' })
    expect(within(dialog).queryByRole('radio', { name: /^Email matches/ })).toBeNull()
    expect(within(dialog).getAllByRole('radio')).toHaveLength(2)
  })

  it('says "No deadline configured for DE", lists erasure blockers, and downloads the export', async () => {
    const request = detail({
      type: 'erasure', verified: true, verified_at: '2026-11-19T09:00:00.000Z', verification_method: 'other', subject: { id: SUBJECT, external_ref: 'DE-B' },
      market_id: 'm1', blockers: [{ reason: 'open_payable', market_id: 'm1', amount_minor: '500' }],
      export: { id: 'e1', created_at: '2026-11-19T10:00:00.000Z', sha256: 'ab'.repeat(32), bytes: 2048 },
    })
    const fetchMock = detailRoutes(request, { [`GET /v1/privacy-requests/${ID}/export`]: () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }) })
    const createObjectURL = vi.fn(() => 'blob:x')
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() })
    renderAs(DPO, <PrivacyRequestPage requestId={ID} />, fetchMock)
    expect(await screen.findByText('No deadline configured for DE')).toBeTruthy()
    expect(await screen.findByText(/is still owed to the member in DE\./)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Download export' }))
    expect(callsTo(fetchMock, 'GET', `/v1/privacy-requests/${ID}/export`)).toHaveLength(1)
    expect(createObjectURL).toHaveBeenCalled()
  })

  it('shows the erasure blockers only once the case is read without a preview (no flicker into the stored preview)', async () => {
    const request = detail({ type: 'erasure', case_state: 'submitted', blockers: [] })
    let reads = 0
    const fetchMock = detailRoutes(request, {
      [`GET /v1/cases/${CASE_ID}`]: () => (++reads === 1 ? apiError(503, 'SERVICE_UNAVAILABLE', 'Try again later.') : ok({
        id: CASE_ID, type: 'privacy', state: 'submitted', payload: { request_id: ID },
        effect_preview: { request_id: ID, type: 'erasure', subject: { id: SUBJECT, external_ref: 'DE-B' }, cleared: ['participant.contact'], retained: ['journal_entry'], blockers: [] },
      })),
    })
    renderAs(DPO, <PrivacyRequestPage requestId={ID} />, fetchMock)
    expect(await screen.findByText('This section could not be loaded')).toBeTruthy()
    expect(screen.queryByText(/listed in the case’s effect preview when the case is submitted/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByTestId('erasure-preview')).toBeTruthy()
    expect(screen.queryByText(/listed in the case’s effect preview when the case is submitted/)).toBeNull()
  })

  it('saves corrected values for a correction request (only the fields filled in)', async () => {
    const fetchMock = detailRoutes(detail({ type: 'correction' }), {
      [`PUT /v1/privacy-requests/${ID}/corrections`]: () => ok({ fields: ['contact.phone'] }),
    })
    renderAs(DPO, <PrivacyRequestPage requestId={ID} />, fetchMock)
    await userEvent.click(await screen.findByRole('button', { name: 'Enter corrected values' }))
    const dialog = await screen.findByRole('dialog', { name: 'Corrected values' })
    await userEvent.type(within(dialog).getByLabelText(/^Phone/), '+49 30 1234')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save corrected values' }))
    expect(await screen.findByText('Corrected values saved. They apply when the case is approved.')).toBeTruthy()
    expect(bodyOf(callsTo(fetchMock, 'PUT', `/v1/privacy-requests/${ID}/corrections`)[0]![1])).toEqual({ contact: { phone: '+49 30 1234' } })
  })

  it('reads a non-UUID id as not available without asking the API', () => {
    const fetchMock = fetchByRoute({})
    renderAs(DPO, <PrivacyRequestPage requestId="../users" />, fetchMock)
    expect(screen.getByText(/Not found or not available/)).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('SC-41 public privacy request form', () => {
  it('sends the request with an Idempotency-Key and shows the reference only', async () => {
    navigation.search = 'tenant=acme'
    const fetchMock = fetchReturning(ok({ reference: 'ABCDEF12' }, 202))
    renderWithProviders(<PublicRequestForm />, fetchMock)
    expect(screen.queryByLabelText(/Which company/)).toBeNull()
    // The company that receives the request is named, in plain words (no "sign-in name" for a member of the public).
    expect(screen.getByText('acme').closest('p')?.textContent).toBe('This request goes to acme.')
    expect(screen.getByRole('heading', { level: 1, name: 'Make a privacy request' })).toBeTruthy()
    expect(screen.queryByText('Privacy request')).toBeNull() // no eyebrow
    await userEvent.click(screen.getByRole('radio', { name: /^Get a copy of my data/ }))
    await userEvent.type(screen.getByLabelText('Full name'), 'Bea Example')
    await userEvent.type(screen.getByLabelText(/^Email address/), 'de-b@example.test')
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))
    expect((await screen.findByTestId('request-reference')).textContent).toContain('ABCDEF12')
    expect(screen.getByRole('heading', { level: 1, name: 'Request received' })).toBeTruthy()
    expect(screen.getByText(/acme will check your identity and reply to/).textContent).toContain('de-b@example.test')
    expect(screen.getByRole('button', { name: 'Copy reference' })).toBeTruthy()
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/v1/public/privacy-requests')
    expect(requestBody(fetchMock)).toEqual({ tenant: 'acme', type: 'access', full_name: 'Bea Example', email: 'de-b@example.test' })
    expect(requestHeaders(fetchMock).get('Idempotency-Key')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/DPO|perjury/)
  })

  it('asks for the company without ?tenant=, needs details for a correction, and shows refusals', async () => {
    renderWithProviders(<PublicRequestForm />, fetchReturning(apiError(404, 'TENANT_NOT_FOUND', 'No company uses this name.')))
    expect(screen.queryByText(/sign-in name/)).toBeNull()
    await userEvent.click(screen.getByRole('radio', { name: /^Correct my data/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))
    expect(screen.getAllByText('Enter the company this request is for.').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Enter what should be corrected.').length).toBeGreaterThan(0)
    await userEvent.type(screen.getByLabelText('Which company is this for?'), 'nobody')
    await userEvent.type(screen.getByLabelText('Full name'), 'Bea Example')
    await userEvent.type(screen.getByLabelText(/^Email address/), 'de-b@example.test')
    await userEvent.type(screen.getByLabelText(/^Details/), 'My phone is wrong')
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByText('No company uses this name.')).toBeTruthy()
  })
})
