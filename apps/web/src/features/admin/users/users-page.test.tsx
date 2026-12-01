// @vitest-environment jsdom
import '../../../test/dom'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiError, json, ok } from '../../../test/fetch'
import { adminMe, bodyOf, callsTo, fetchByRoute, headerOf, renderAs } from '../test-support'
import type { GrantRequest, RoleView, UserView } from '../types'
import { UsersPage } from './users-page'

const navigation = vi.hoisted(() => ({ search: '', router: { replace: vi.fn(), push: vi.fn() } }))
vi.mock('next/navigation', () => ({
  useRouter: () => navigation.router,
  usePathname: () => '/settings/users',
  useSearchParams: () => new URLSearchParams(navigation.search),
}))

const ME = adminMe()
const MARKET = '0b9e6c1a-1f2d-4c3b-9a8e-7d6c5b4a3f21'
const created = '2026-11-01T10:00:00.000Z'

const USERS: UserView[] = [
  {
    id: 'u2', email: 'bob@acme.example', display_name: 'Bob Builder', state: 'active', mfa_enrolled: true, last_sign_in_at: null, created_at: created,
    roles: [{ assignment_id: 'a1', role_id: 'r-analyst', name: 'Commission analyst', market_ids: null, valid_to: null }],
  },
  { id: 'u3', email: 'cy@acme.example', display_name: null, state: 'invited', mfa_enrolled: false, last_sign_in_at: null, created_at: created, roles: [] },
]
const ROLES: RoleView[] = [
  { id: 'r-admin', name: 'Tenant admin', permissions: ['user.manage', 'settings.manage'], is_base: true, mfa_required: true, privileged: true },
  { id: 'r-analyst', name: 'Commission analyst', permissions: ['compliance.read'], is_base: true, mfa_required: false, privileged: false },
]
const PENDING: GrantRequest[] = [
  { id: 'g1', user_id: 'u2', role_id: 'r-admin', market_ids: null, valid_to: null, requested_by: ME.user.id, state: 'pending', created_at: created },
  { id: 'g2', user_id: 'u3', role_id: 'r-admin', market_ids: [MARKET], valid_to: null, requested_by: 'u2', state: 'pending', created_at: created },
]

function routes(extra: Record<string, () => Response> = {}) {
  return fetchByRoute({
    'GET /v1/users': () => ok(USERS),
    'GET /v1/roles': () => json(200, { data: ROLES, meta: { permissions: ['user.manage', 'settings.manage', 'compliance.read'] } }),
    'GET /v1/role-grant-requests': () => ok(PENDING),
    'GET /v1/markets': () => ok([{ id: MARKET, code: 'DE', name: 'Germany', currency: 'EUR' }, { id: 'm-fr', code: 'FR', name: 'France', currency: 'EUR' }]),
    ...extra,
  })
}

/** Opens a row's "More actions" menu and returns the item of that name (menu items are not in the table). */
async function openMenuItem(user: ReturnType<typeof userEvent.setup>, email: string, itemName: string): Promise<void> {
  await user.click(await screen.findByRole('button', { name: `More actions for ${email}` }))
  await user.click(await screen.findByRole('menuitem', { name: itemName }))
}

describe('UsersPage', () => {
  beforeEach(() => {
    navigation.search = ''
  })

  it('lists users with roles, scopes and grants waiting for a second admin', async () => {
    renderAs(ME, <UsersPage />, routes())
    const bob = (await screen.findByText('Bob Builder')).closest('tr')!
    expect(within(bob).getByText('bob@acme.example')).toBeTruthy()
    expect(within(bob).getByText('Commission analyst').closest('li')?.textContent).toContain('All markets')
    expect(within(bob).getByText('Waiting for a second admin')).toBeTruthy()
    expect(within(bob).getByText('App active')).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Pending approvals 2' })).toBeTruthy()
    const cy = screen.getByText('cy@acme.example').closest('tr')!
    expect(within(cy).getByText('No app yet')).toBeTruthy()
    expect(within(cy).getByText('Never signed in')).toBeTruthy()
    // Resending is in the row's menu, next to the other things done to a person; Assign role stays visible.
    expect(within(cy).getByRole('button', { name: 'Assign role to cy@acme.example' })).toBeTruthy()
    expect(within(cy).queryByRole('button', { name: 'Resend invitation to cy@acme.example' })).toBeNull()
    await userEvent.setup().click(within(cy).getByRole('button', { name: 'More actions for cy@acme.example' }))
    const items = screen.getAllByRole('menuitem').map((item) => item.getAttribute('aria-label'))
    expect(items).toEqual(['Declared related participants of cy@acme.example', 'Resend invitation to cy@acme.example', 'Deactivate cy@acme.example'])
  })

  it('opens with a status line that says who needs attention, and its parts act', async () => {
    const user = userEvent.setup()
    renderAs(ME, <UsersPage />, routes())
    const waiting = await screen.findByRole('button', { name: '2 grants waiting for a second admin' })
    const status = waiting.closest('[role="status"]')!
    expect(status.textContent).toContain('2 users · 1 without an authenticator app · 2 grants waiting for a second admin')
    // The static notice and the four count cards are gone.
    expect(screen.queryByTestId('kpis')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Admin and approver roles need a second admin' })).toBeNull()
    await user.click(within(status as HTMLElement).getByRole('button', { name: '1 without an authenticator app' }))
    expect(screen.queryByText('Bob Builder')).toBeNull()
    expect(screen.getByText('cy@acme.example')).toBeTruthy()
    expect((screen.getByLabelText('No authenticator app') as HTMLInputElement).checked).toBe(true)
    await user.click(within(status as HTMLElement).getByRole('button', { name: '2 grants waiting for a second admin' }))
    expect(navigation.router.replace).toHaveBeenLastCalledWith('/settings/users?tab=approvals')
  })

  it('filters the loaded page by name, role and state and says when nothing matches', async () => {
    const user = userEvent.setup()
    renderAs(ME, <UsersPage />, routes())
    await screen.findByText('Bob Builder')
    await user.type(screen.getByLabelText('Search by name or email'), 'CY@')
    expect(screen.queryByText('Bob Builder')).toBeNull()
    expect(screen.getByText('cy@acme.example')).toBeTruthy()
    await user.clear(screen.getByLabelText('Search by name or email'))
    await user.selectOptions(screen.getByLabelText('Has role'), 'r-analyst')
    expect(screen.getByText('Bob Builder')).toBeTruthy()
    expect(screen.queryByText('cy@acme.example')).toBeNull()
    await user.selectOptions(screen.getByLabelText('State'), 'invited')
    expect(await screen.findByText('No user matches these filters')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByText('Bob Builder')).toBeTruthy()
    expect(screen.getByText('cy@acme.example')).toBeTruthy()
  })

  it('links a person to their audit events when the viewer may read the log, and warns before deactivating oneself', async () => {
    const user = userEvent.setup()
    const me = adminMe({ navigation: [{ key: 'audit', label: 'Audit log', path: '/settings/audit' }] })
    const own: UserView = { ...USERS[0]!, id: me.user.id, email: me.user.email, display_name: 'Ada Admin' }
    renderAs(me, <UsersPage />, routes({ 'GET /v1/users': () => ok([own]) }))
    await openMenuItem(user, me.user.email, `View audit log of ${me.user.email}`)
    expect(navigation.router.push).toHaveBeenCalledWith(`/settings/audit?actor_id=${me.user.id}`)
    await openMenuItem(user, me.user.email, `Deactivate ${me.user.email}`)
    expect(screen.getByText(/This is your own account: you lose access\./)).toBeTruthy()
  })

  it('shows no audit link when the log is not in the viewer’s navigation', async () => {
    const user = userEvent.setup()
    renderAs(ME, <UsersPage />, routes())
    await user.click(await screen.findByRole('button', { name: 'More actions for bob@acme.example' }))
    expect(screen.queryByRole('menuitem', { name: /View audit log/ })).toBeNull()
  })

  it('invites a user with an Idempotency-Key and reloads the list', async () => {
    const user = userEvent.setup()
    const fetchMock = routes({ 'POST /v1/users': () => ok({ user: USERS[1] }, 201) })
    renderAs(ME, <UsersPage />, fetchMock)
    await user.click(await screen.findByRole('button', { name: 'Invite user' }))
    await user.click(screen.getByRole('button', { name: 'Send invitation' }))
    expect(screen.getByRole('alert').textContent).toContain('Enter the email address.')
    await user.type(screen.getByLabelText('Email address'), 'new@acme.example')
    await user.click(screen.getByRole('button', { name: 'Send invitation' }))
    expect(await screen.findByText('Invitation sent to new@acme.example. The link in it works once.')).toBeTruthy()
    const [, init] = callsTo(fetchMock, 'POST', '/v1/users')[0]!
    expect(bodyOf(init)).toEqual({ email: 'new@acme.example' })
    expect(headerOf(init, 'Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/)
    expect(callsTo(fetchMock, 'GET', '/v1/users').length).toBe(2)
  })

  it('assigns a privileged role for some markets and says it waits for a second admin', async () => {
    const user = userEvent.setup()
    const fetchMock = routes({ 'POST /v1/users/u2/role-assignments': () => ok({ assignment: null, request: PENDING[0] }, 202) })
    renderAs(ME, <UsersPage />, fetchMock)
    await user.click(await screen.findByRole('button', { name: 'Assign role to bob@acme.example' }))
    await user.selectOptions(screen.getByLabelText('Role'), 'r-admin')
    expect(within(screen.getByRole('dialog')).getByText(/takes effect only after another admin approves it/)).toBeTruthy()
    await user.click(screen.getByLabelText('Only some markets'))
    await user.click(screen.getByRole('button', { name: 'Assign role' }))
    expect(screen.getByRole('alert').textContent).toContain('Choose at least one market, or all markets.')
    await user.click(screen.getByLabelText('Germany (DE)'))
    await user.click(screen.getByRole('button', { name: 'Assign role' }))
    expect(await screen.findByText(/Tenant admin for Bob Builder \(bob@acme.example\) waits for a second admin/)).toBeTruthy()
    const [, init] = callsTo(fetchMock, 'POST', '/v1/users/u2/role-assignments')[0]!
    expect(bodyOf(init)).toEqual({ role_id: 'r-admin', market_ids: [MARKET] })
  })

  it('revokes a role after confirmation', async () => {
    const user = userEvent.setup()
    const fetchMock = routes({ 'POST /v1/role-assignments/a1/revoke': () => ok({ id: 'a1' }) })
    renderAs(ME, <UsersPage />, fetchMock)
    await user.click(await screen.findByRole('button', { name: 'Revoke Commission analyst from bob@acme.example' }))
    expect(screen.getByText('bob@acme.example loses Commission analyst (All markets) now.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Revoke role' }))
    expect(await screen.findByText('Commission analyst was revoked from bob@acme.example.')).toBeTruthy()
  })

  it('BUG-028: after Deactivate, focus lands on the users list, not the body', async () => {
    const user = userEvent.setup()
    renderAs(ME, <UsersPage />, routes({ 'POST /v1/users/u2/deactivate': () => ok({ id: 'u2' }) }))
    await openMenuItem(user, 'bob@acme.example', 'Deactivate bob@acme.example')
    await user.click(screen.getByRole('button', { name: 'Deactivate user' }))
    expect(await screen.findByText('bob@acme.example was deactivated.')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('tabpanel'))
  })

  it('BUG-028: Cancel still returns focus to the button that opened the confirmation', async () => {
    const user = userEvent.setup()
    renderAs(ME, <UsersPage />, routes())
    const opener = await screen.findByRole('button', { name: 'Revoke Commission analyst from bob@acme.example' })
    await user.click(opener)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(document.activeElement).toBe(opener)
  })

  it('BUG-028: after Reject grant, focus lands on the approvals list once the card is gone', async () => {
    navigation.search = 'tab=approvals'
    const user = userEvent.setup()
    let decided = false
    renderAs(ME, <UsersPage />, routes({
      'GET /v1/role-grant-requests': () => ok(decided ? [PENDING[0]] : PENDING),
      'POST /v1/role-grant-requests/g2/decision': () => {
        decided = true
        return ok({ id: 'g2' })
      },
    }))
    await user.click(await screen.findByRole('button', { name: 'Reject Tenant admin grant' }))
    expect(within(screen.getByRole('dialog')).getByText('You may be asked for a code from your authenticator app.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Reject grant' }))
    expect(await screen.findByText('The grant request was rejected.')).toBeTruthy()
    await vi.waitFor(() => expect(screen.queryByRole('button', { name: 'Reject Tenant admin grant' })).toBeNull())
    await vi.waitFor(() => expect(document.activeElement).toBe(screen.getByRole('tabpanel')))
  })

  it('keeps the confirmation open with the reason when the last admin would be removed', async () => {
    const user = userEvent.setup()
    const refusal = 'This would leave the tenant without an administrator.'
    renderAs(ME, <UsersPage />, routes({ 'POST /v1/users/u2/deactivate': () => apiError(422, 'LAST_ADMIN', refusal) }))
    await openMenuItem(user, 'bob@acme.example', 'Deactivate bob@acme.example')
    await user.click(screen.getByRole('button', { name: 'Deactivate user' }))
    expect(await screen.findByText(refusal)).toBeTruthy()
    expect(screen.getByRole('dialog', { name: 'Deactivate user' })).toBeTruthy()
  })

  it('shows why the requester cannot decide their own grant and shows the SoD refusal of the API', async () => {
    navigation.search = 'tab=approvals'
    const user = userEvent.setup()
    const refusal = 'A grant must be decided by an admin who neither requested nor receives it.'
    const fetchMock = routes({ 'POST /v1/role-grant-requests/g2/decision': () => apiError(422, 'SOD_SELF_APPROVAL', refusal) })
    renderAs(ME, <UsersPage />, fetchMock)
    const own = (await screen.findByText('You asked for this grant. Another admin must decide it.')).closest('li')!
    expect(within(own).queryByRole('button')).toBeNull()
    const other = (await screen.findByText('DE')).closest('li')!
    expect(within(other).getByText('Tenant admin')).toBeTruthy()
    expect(within(other).getByText('Privileged grant pending')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Approve Tenant admin grant' }))
    await user.click(screen.getByRole('button', { name: 'Approve grant' }))
    expect(await screen.findByText(refusal)).toBeTruthy()
    const [, init] = callsTo(fetchMock, 'POST', '/v1/role-grant-requests/g2/decision')[0]!
    expect(bodyOf(init)).toEqual({ decision: 'approved', reason: null })
    expect(headerOf(init, 'Idempotency-Key')).not.toBeNull()
  })
})

describe('UsersPage roles tab (SC-28 permission matrix)', () => {
  it('shows what one role holds, grouped by area, and picks another role from the list', async () => {
    navigation.search = 'tab=roles'
    const user = userEvent.setup()
    renderAs(ME, <UsersPage />, routes())
    const detail = await screen.findByRole('region', { name: 'Tenant admin' })
    expect(within(detail).getByText('Base role · 0 users · 2 permissions')).toBeTruthy()
    expect(within(detail).getByText('Needs an authenticator app')).toBeTruthy()
    expect(within(detail).getByText('Granting it needs a second admin')).toBeTruthy()
    expect(within(detail).getByRole('heading', { level: 4, name: 'Settings and access' })).toBeTruthy()
    expect(within(detail).getByText('Manage users and roles')).toBeTruthy()
    await user.click(within(screen.getByRole('navigation', { name: 'Roles' })).getByRole('button', { name: /Commission analyst/ }))
    const next = screen.getByRole('region', { name: 'Commission analyst' })
    expect(within(next).getByText('Base role · 1 user · 1 permission')).toBeTruthy()
    expect(within(next).getByText('No authenticator app required')).toBeTruthy()
  })

  it('keeps the permission matrix a grid behind Compare roles: it never stacks into cards on a phone', async () => {
    navigation.search = 'tab=roles'
    renderAs(ME, <UsersPage />, routes())
    const matrix = await screen.findByRole('table', { name: /Permission matrix/ })
    expect(matrix.closest('details')!.querySelector('summary')!.textContent).toContain('Compare roles')
    expect(matrix.className).not.toContain('max-sm:block')
    expect(matrix.getAttribute('role')).toBeNull()
  })

  it('shows capabilities as rows and roles as columns, and the changes from the starting role before creating', async () => {
    navigation.search = 'tab=roles'
    const user = userEvent.setup()
    renderAs(ME, <UsersPage />, routes())
    const matrix = await screen.findByRole('table', { name: /Permission matrix/ })
    expect(within(matrix).getByRole('columnheader', { name: 'Tenant admin' })).toBeTruthy()
    const row = within(matrix).getByText('Read compliance reports').closest('tr')!
    // Each cell is an icon (hidden from assistive technology) followed by the word.
    expect([...row.querySelectorAll('td')].map((cell) => cell.firstElementChild?.lastChild?.textContent)).toEqual(['No', 'Yes'])
    await user.click(screen.getByRole('button', { name: 'Create role' }))
    const dialog = screen.getByRole('dialog', { name: 'Create role' })
    await user.selectOptions(within(dialog).getByLabelText(/Start from the permissions of/), 'r-admin')
    await user.click(within(dialog).getByLabelText('Change tenant settings'))
    await user.click(within(dialog).getByLabelText('Read compliance reports'))
    expect(within(dialog).getByRole('status').textContent).toBe('Changes from Tenant admin: adds Read compliance reports. removes Change tenant settings.')
  })
})

describe('UsersPage user drawer (D-B4-11)', () => {
  const declaration = { id: 'd1', participant: { id: 'p-b', external_ref: 'DE-B', display_name: null }, relation: 'relative', declared_by: ME.user.id, declared_at: created, withdrawn_at: null }

  beforeEach(() => {
    navigation.search = ''
    navigation.router.replace.mockReset()
  })

  it('opens the drawer by ?user= and lists declared related participants with withdraw', async () => {
    const user = userEvent.setup()
    navigation.search = 'user=u2'
    const fetchMock = routes({
      'GET /v1/users/u2/related-participants': () => ok([declaration]),
      'POST /v1/users/u2/related-participants/d1/withdraw': () => ok({ ...declaration, withdrawn_at: created }),
    })
    renderAs(ME, <UsersPage />, fetchMock)
    const drawer = await screen.findByRole('dialog', { name: 'Bob Builder' })
    const section = within(drawer).getByTestId('related-participants')
    expect(within(section).getByRole('heading', { name: 'Declared related participants' })).toBeTruthy()
    expect(await within(section).findByText('DE-B')).toBeTruthy()
    await user.click(within(section).getByRole('button', { name: 'Withdraw the declaration of DE-B' }))
    await user.click(within(section).getByRole('button', { name: 'Withdraw declaration' }))
    expect(callsTo(fetchMock, 'POST', '/v1/users/u2/related-participants/d1/withdraw')).toHaveLength(0)
    await user.type(within(section).getByLabelText('Reason for withdrawing'), 'Not related')
    await user.click(within(section).getByRole('button', { name: 'Withdraw declaration' }))
    expect(await screen.findByText('Declaration of DE-B withdrawn.')).toBeTruthy()
    expect(bodyOf(callsTo(fetchMock, 'POST', '/v1/users/u2/related-participants/d1/withdraw')[0]![1])).toEqual({ reason: 'Not related' })
  })

  it('declares a participant as a relative with an Idempotency-Key', async () => {
    const user = userEvent.setup()
    navigation.search = 'user=u2'
    const fetchMock = routes({
      'GET /v1/users/u2/related-participants': () => ok([]),
      'GET /v1/participants': () => ok([{ id: 'p-b', external_ref: 'DE-B', display_name: null, market: { id: MARKET, code: 'DE' }, current_type: null, status: 'active' }]),
      'POST /v1/users/u2/related-participants': () => ok(declaration, 201),
    })
    renderAs(ME, <UsersPage />, fetchMock)
    const drawer = await screen.findByRole('dialog', { name: 'Bob Builder' })
    expect(await within(drawer).findByText('No related participant declared.')).toBeTruthy()
    await user.type(within(drawer).getByLabelText('Participant'), 'DE-B{Enter}')
    await user.click(await within(drawer).findByRole('button', { name: /Choose DE-B/ }))
    await user.selectOptions(within(drawer).getByLabelText('Relation'), 'relative')
    await user.click(within(drawer).getByRole('button', { name: 'Declare' }))
    expect(await screen.findByText('DE-B declared related.')).toBeTruthy()
    const [, init] = callsTo(fetchMock, 'POST', '/v1/users/u2/related-participants')[0]!
    expect(bodyOf(init)).toEqual({ participant_id: 'p-b', relation: 'relative' })
    expect(headerOf(init, 'idempotency-key')).not.toBeNull()
  })

  it('shows no Withdraw on the signed-in user’s own declarations (the API refuses them)', async () => {
    const own: UserView = { ...USERS[0]!, id: ME.user.id, email: ME.user.email, display_name: 'Ada Admin' }
    navigation.search = `user=${ME.user.id}`
    renderAs(ME, <UsersPage />, routes({ 'GET /v1/users': () => ok([own]), [`GET /v1/users/${ME.user.id}/related-participants`]: () => ok([declaration]) }))
    const drawer = await screen.findByRole('dialog', { name: 'Ada Admin' })
    expect(await within(drawer).findByText('DE-B')).toBeTruthy()
    expect(within(drawer).queryByRole('button', { name: /Withdraw/ })).toBeNull()
    expect(within(drawer).getByText('Declared')).toBeTruthy()
    expect(within(drawer).getByText('Another user manager must withdraw your own declarations.')).toBeTruthy()
  })

  it('announces missing Declare fields in a focused error summary', async () => {
    const user = userEvent.setup()
    navigation.search = 'user=u2'
    renderAs(ME, <UsersPage />, routes({ 'GET /v1/users/u2/related-participants': () => ok([]) }))
    const drawer = await screen.findByRole('dialog', { name: 'Bob Builder' })
    await within(drawer).findByText('No related participant declared.')
    await user.click(within(drawer).getByRole('button', { name: 'Declare' }))
    const summary = await within(drawer).findByRole('alert')
    expect(within(summary).getByRole('link', { name: 'Choose the participant.' })).toBeTruthy()
    expect(within(summary).getByRole('link', { name: 'Choose the relation.' })).toBeTruthy()
    expect(document.activeElement).toBe(summary)
  })

  it('opens the drawer from the row action', async () => {
    const user = userEvent.setup()
    renderAs(ME, <UsersPage />, routes())
    await openMenuItem(user, 'bob@acme.example', 'Declared related participants of bob@acme.example')
    expect(navigation.router.replace).toHaveBeenCalledWith('/settings/users?user=u2')
  })
})
