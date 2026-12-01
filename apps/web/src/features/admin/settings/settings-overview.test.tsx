// @vitest-environment jsdom
import '../../../test/dom'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { json } from '../../../test/fetch'
import { adminMe, fetchByRoute, renderAs } from '../test-support'
import { countRows, matchesRow, ROWS, shownRows, showOptions, statusSentence, type ShowFilter } from './setting-rows'
import { SettingsPage } from './settings-page'
import type { SettingEntry } from './types'

const router = vi.hoisted(() => ({ replace: vi.fn(), params: new URLSearchParams() }))
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/settings', useSearchParams: () => router.params }))
afterEach(() => {
  router.params = new URLSearchParams()
  router.replace.mockClear()
})

const SINCE = { version: 2, effective_from: '2026-10-01T00:00:00.000Z' }
const KEYS = [
  'money.rounding_mode', 'money.clawback_policy', 'plan.activation_notice_days', 'compliance.active_pv_minor', 'compliance.rank_thresholds_pv_minor',
  'compliance.late_order_day', 'compliance.personal_share_flag', 'privacy.breach_contacts', 'orders.attribution_precedence', 'orders.crediting_event',
  'payouts.market_policy', 'write_offs.policy',
]
const empty = () => json(200, { data: [], meta: {} })

function routes(values: Record<string, unknown> = {}, keys: readonly string[] = KEYS, requests: readonly unknown[] = []) {
  return fetchByRoute({
    'GET /v1/settings': () => json(200, {
      data: { version: 3, effective_from: '2026-11-01T00:00:00.000Z', values: Object.fromEntries(keys.map((key) => [key, { value: values[key] ?? null, value_since: values[key] === undefined ? null : SINCE }])) },
      meta: { latest_version: 3 },
    }),
    'GET /v1/setting-change-requests': () => json(200, { data: requests, meta: {} }),
    'GET /v1/settings/versions': empty,
    'GET /v1/participant-types': empty,
    'GET /v1/agreement-versions': empty,
    'GET /v1/markets': empty,
  })
}

const ADMIN = adminMe({ permissions: ['settings.manage'] })

describe('the settings status line', () => {
  it('says how many settings are not set and how many of them block work, and shows only those on request', async () => {
    const user = userEvent.setup()
    renderAs(ADMIN, <SettingsPage />, routes())
    // Retired keys are not counted: 12 keys returned, 2 retired.
    expect(await screen.findByText('10 of 10 settings are not set. 4 of them block work until they are set.')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Late-order day' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Show the 4' }))
    expect(screen.queryByRole('heading', { name: 'Late-order day' })).toBeNull()
    for (const title of ['Attribution precedence', 'Minimum payout and tax profile', 'Write-off policy', 'Breach-notification contacts']) {
      expect(screen.getByRole('heading', { name: title })).toBeTruthy()
    }
    expect(router.replace).toHaveBeenLastCalledWith('/settings?show=blocks')
    expect(screen.queryByRole('button', { name: 'Show the 4' })).toBeNull()
  })

  it('confirms that every setting has a value, with the version in force', async () => {
    const all = Object.fromEntries(ROWS.map((row) => [row.key, row.key === 'privacy.breach_contacts' ? [] : 1]))
    renderAs(ADMIN, <SettingsPage />, routes({
      ...all,
      'money.rounding_mode': 'half_even', 'plan.activation_notice_days': 30, 'compliance.active_pv_minor': '5000', 'compliance.rank_thresholds_pv_minor': { leader: '10000' },
      'compliance.late_order_day': 27, 'compliance.personal_share_flag': { numerator: '1', denominator: '3' }, 'orders.attribution_precedence': ['link'],
      'payouts.market_policy': {}, 'write_offs.policy': { second_approver_above_minor: '500' },
    }))
    expect(await screen.findByText(/^Every setting has a value\. Version 3 has been in force since /)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Show the/ })).toBeNull()
  })

  it('tells a reader without settings.manage whom to ask, and offers no change', async () => {
    renderAs(adminMe({ permissions: ['settings.approve'] }), <SettingsPage />, routes({}, ['money.rounding_mode', 'plan.activation_notice_days']))
    expect(await screen.findByText(/You can read these settings\. A Tenant admin changes them\./)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Change/ })).toBeNull()
    expect(screen.queryByTestId('primary-action')).toBeNull()
  })

  it('keeps every group in the page whatever the width, each under its own h2', async () => {
    renderAs(ADMIN, <SettingsPage />, routes())
    for (const name of ['Money policies', 'Participants, orders and integrations', 'Payouts, adjustments and write-offs', 'Compliance thresholds', 'Disputes, privacy requests and the portal']) {
      expect(await screen.findByRole('heading', { level: 2, name })).toBeTruthy()
    }
    // The section index links to them.
    const index = screen.getByRole('navigation', { name: 'Settings sections' })
    expect(within(index).getByRole('link', { name: /^Compliance thresholds/ }).getAttribute('href')).toBe('#settings-thresholds')
    expect(document.getElementById('settings-thresholds')).not.toBeNull()
  })
})

describe('searching and filtering the settings', () => {
  it('finds a setting by words of its title or description and says when nothing matches', async () => {
    const user = userEvent.setup()
    renderAs(ADMIN, <SettingsPage />, routes())
    await user.type(await screen.findByLabelText('Search settings'), 'late')
    expect(screen.getByRole('heading', { name: 'Late-order day' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Rounding mode' })).toBeNull()
    expect(router.replace).toHaveBeenLastCalledWith('/settings?q=late')
    await user.clear(screen.getByLabelText('Search settings'))
    await user.type(screen.getByLabelText('Search settings'), 'zebra')
    expect(await screen.findByText('No setting matches “zebra”')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /^Show all 10 settings/ }))
    expect(screen.getByRole('heading', { name: 'Rounding mode' })).toBeTruthy()
    expect((screen.getByLabelText('Search settings') as HTMLInputElement).value).toBe('')
  })

  it('opens on the filter named in the URL', async () => {
    router.params = new URLSearchParams('show=blocks&q=policy')
    renderAs(ADMIN, <SettingsPage />, routes())
    expect(await screen.findByRole('heading', { name: 'Write-off policy' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Attribution precedence' })).toBeNull()
    expect((screen.getByLabelText('Show') as HTMLSelectElement).value).toBe('blocks')
  })

  it('lists the settings that wait for approval under their own choice', async () => {
    const waiting = {
      id: 'r1', key: 'money.rounding_mode', value: 'half_even', effective_from: '2099-01-01T00:00:00.000Z', reason: 'Align', base_version: 3, state: 'pending',
      requested_by: { id: 'someone', display_name: 'Sam' }, requested_at: '2026-11-17T09:00:00.000Z', decided_by: null, decided_at: null, decision_reason: null, version: null,
      eligible_approvers: [], no_eligible_approver: true,
    }
    const user = userEvent.setup()
    renderAs(ADMIN, <SettingsPage />, routes({}, KEYS, [waiting]))
    await screen.findByText('A change waits for Finance')
    const row = document.getElementById('setting-key-money-rounding_mode')!
    expect(within(row).getByText('A change waits for Finance')).toBeTruthy()
    await user.selectOptions(screen.getByLabelText('Show'), 'waiting')
    expect(Array.from(document.querySelectorAll('li[id^="setting-key-"]')).map((item) => item.id)).toEqual(['setting-key-money-rounding_mode'])
  })
})

describe('tabs of the settings page', () => {
  it('keeps the version history out of the settings list and opens it from ?tab=', async () => {
    router.params = new URLSearchParams('tab=versions')
    renderAs(ADMIN, <SettingsPage />, routes())
    expect(await screen.findByRole('table', { name: 'Settings versions' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Rounding mode' })).toBeNull()
  })

  it('shows the tabs the permissions allow', async () => {
    renderAs(ADMIN, <SettingsPage />, routes())
    const tabs = await screen.findByRole('tablist', { name: 'Settings' })
    expect(within(tabs).getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Settings', 'Participant types', 'Version history'])
  })
})

describe('changing a setting from the header', () => {
  it('reaches a threshold through the same choice as a policy', async () => {
    const user = userEvent.setup()
    renderAs(ADMIN, <SettingsPage />, routes())
    await user.click(await screen.findByTestId('primary-action'))
    const chooser = screen.getByRole('dialog', { name: 'Change a setting' })
    const choice = within(chooser).getByLabelText('Setting') as HTMLSelectElement
    const groups = Array.from(chooser.querySelectorAll('optgroup')).map((group) => group.label)
    expect(groups).toEqual(['Money policies', 'Participants, orders and integrations', 'Payouts, adjustments and write-offs', 'Compliance thresholds', 'Disputes, privacy requests and the portal'])
    await user.selectOptions(choice, 'compliance.late_order_day')
    await user.click(within(chooser).getByRole('button', { name: 'Continue' }))
    const dialog = await screen.findByRole('dialog', { name: 'Change late-order day' })
    expect(within(dialog).getByText('Now: not set.')).toBeTruthy()
    expect(within(dialog).getByText('Every change is saved as a new version with its reason, author and start time.')).toBeTruthy()
  })
})

describe('the large result-line threshold (runs.exception_thresholds)', () => {
  it('can be set where Periods tells the reviewer it is missing, with If-Match and a reason', async () => {
    const user = userEvent.setup()
    const fetchMock = fetchByRoute({
      'GET /v1/settings': () => json(200, {
        data: { version: 3, effective_from: '2026-11-01T00:00:00.000Z', values: { 'runs.exception_thresholds': { value: null, value_since: null }, 'money.rounding_mode': { value: null, value_since: null } } },
        meta: { latest_version: 3 },
      }),
      'GET /v1/setting-change-requests': empty,
      'GET /v1/settings/versions': empty,
      'PUT /v1/settings/runs.exception_thresholds': () => json(200, { data: { key: 'runs.exception_thresholds', version: 4 }, meta: {} }),
    })
    renderAs(ADMIN, <SettingsPage />, fetchMock)
    const row = (await screen.findByRole('heading', { name: 'Large result-line threshold' })).closest('li')!
    expect(within(row).getByText('Result lines are not checked for size: run review says the large-line check is not configured.')).toBeTruthy()
    await user.click(within(row).getByRole('button', { name: 'Change large result-line threshold' }))
    const dialog = screen.getByRole('dialog', { name: 'Change large result-line threshold' })
    await user.click(within(dialog).getByRole('button', { name: 'Save change' }))
    expect(within(dialog).getByRole('alert').textContent).toContain('Enter the amount.')
    await user.type(within(dialog).getByLabelText('Amount from which a result line is a large line'), '5000000')
    await user.type(within(dialog).getByLabelText('Reason for the change'), 'Review lines above 50,000')
    await user.click(within(dialog).getByRole('button', { name: 'Save change' }))
    await screen.findByText('Large result-line threshold saved. It applies from now on.')
    const call = fetchMock.mock.calls.find(([url, init]) => String(url) === '/v1/settings/runs.exception_thresholds' && init?.method === 'PUT')!
    expect(JSON.parse(String(call[1]!.body))).toEqual({ value: { large_line_minor: '5000000' }, reason: 'Review lines above 50,000' })
    expect(new Headers(call[1]!.headers).get('If-Match')).toBe('"3"')
  })
})

describe('setting rows model', () => {
  const entries = (values: Record<string, unknown>): Record<string, SettingEntry> => Object.fromEntries(
    ROWS.map((row) => [row.key, { value: values[row.key] ?? null, value_since: null }]),
  )

  it('classifies exactly the settings whose unset sentence says work is refused or blocked', () => {
    const blocking = ROWS.filter((row) => row.blocks === true).map((row) => row.key).sort()
    expect(blocking).toEqual([
      'adjustments.policy', 'customers.reassignment_rule', 'orders.attribution_precedence', 'orders.new_buyer_type', 'orders.restocking_fee_volume_effect',
      'payouts.bank_detail_cooling_off_hours', 'payouts.market_policy', 'privacy.breach_contacts', 'write_offs.policy',
    ])
    for (const row of ROWS.filter((candidate) => candidate.blocks === true)) expect(row.whenUnset).toMatch(/refused|cannot|blocked|not be prepared/)
  })

  it('counts only live rows and never offers a retired one for change', () => {
    const { live, retired } = shownRows(entries({ 'money.rounding_mode': 'half_up' }))
    expect(live).toHaveLength(28)
    expect(retired.map((row) => row.def.key).sort()).toEqual(['genealogy.placement_width', 'money.clawback_policy', 'orders.crediting_event'])
    expect(retired.every((row) => row.def.edit === undefined)).toBe(true)
    expect(countRows(live, new Set())).toEqual({ total: 28, unset: 27, blocking: 9, set: 1, waiting: 0 })
  })

  it('filters by words, by state and by waiting approval', () => {
    const { live } = shownRows(entries({ 'money.rounding_mode': 'half_up' }))
    const rounding = live.find((row) => row.def.key === 'money.rounding_mode')!
    const breach = live.find((row) => row.def.key === 'privacy.breach_contacts')!
    const pass = (row: typeof rounding, query: string, show: ShowFilter, waiting: readonly string[] = []) => matchesRow(row, query, show, new Set(waiting))
    expect(pass(rounding, 'ROUNDED minor', 'all')).toBe(true)
    expect(pass(rounding, 'payout', 'all')).toBe(false)
    expect(pass(rounding, '', 'set')).toBe(true)
    expect(pass(rounding, '', 'unset')).toBe(false)
    expect(pass(breach, '', 'blocks')).toBe(true)
    expect(pass(rounding, '', 'blocks')).toBe(false)
    expect(pass(rounding, '', 'waiting', ['money.rounding_mode'])).toBe(true)
    expect(showOptions({ total: 27, unset: 26, blocking: 9, set: 1, waiting: 0 }).map((option) => option.label)).toEqual([
      'All settings (27)', 'Block work if not set (9)', 'Not set (26)', 'Set (1)', 'Waiting for approval (0)',
    ])
  })

  it('words the status, singular and plural', () => {
    const format = () => 'Nov 1'
    expect(statusSentence({ total: 27, unset: 27, blocking: 9, set: 0, waiting: 0 }, 2, 'x', format)).toBe('27 of 27 settings are not set. 9 of them block work until they are set.')
    expect(statusSentence({ total: 5, unset: 1, blocking: 1, set: 4, waiting: 0 }, 2, 'x', format)).toBe('1 of 5 settings is not set. 1 of them blocks work until it is set.')
    expect(statusSentence({ total: 5, unset: 2, blocking: 0, set: 3, waiting: 0 }, 2, 'x', format)).toBe('2 of 5 settings are not set. None of them stops work.')
    expect(statusSentence({ total: 5, unset: 0, blocking: 0, set: 5, waiting: 0 }, 5, '2026-11-01', format)).toBe('Every setting has a value. Version 5 has been in force since Nov 1.')
  })
})
