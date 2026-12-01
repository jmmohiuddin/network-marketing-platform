// @vitest-environment jsdom
import '../../test/dom'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiError, fetchReturning, ok, requestBody } from '../../test/fetch'
import { renderWithProviders } from '../../test/render'
import { SignInForm } from './sign-in-form'


const navigation = vi.hoisted(() => ({ search: '', leavePage: vi.fn(), router: { replace: vi.fn(), push: vi.fn() } }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(navigation.search), useRouter: () => navigation.router }))
vi.mock('../../lib/leave-page', () => ({ leavePage: navigation.leavePage }))

async function fill(user: ReturnType<typeof userEvent.setup>, values: Record<string, string>) {
  for (const [label, value] of Object.entries(values)) await user.type(screen.getByLabelText(label), value)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
}

describe('SignInForm', () => {
  beforeEach(() => {
    navigation.search = ''
    navigation.leavePage.mockClear()
    window.localStorage.clear() // the company used last is remembered on the device
  })

  it('renders the card header without an eyebrow, one full-width primary submit and the help line', () => {
    renderWithProviders(<SignInForm realm="vendor" firebase={false} />, fetchReturning())
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in to the operations console' })).toBeTruthy()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.queryByText('Operations console')).toBeNull() // no eyebrow kicker above the title (craft floor)
    expect(screen.getByTestId('primary-action').textContent).toContain('Sign in')
    expect(screen.queryByLabelText('Company')).toBeNull()
    expect(screen.getByText(/Forgotten your password or locked out\? Ask an administrator of the operations console\./)).toBeTruthy()
  })

  it('titles the company sign-in "Sign in" and promises no password reset', () => {
    renderWithProviders(<SignInForm realm="tenant" firebase={false} />, fetchReturning())
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeTruthy()
    expect(screen.getByText('Forgotten your password or locked out? Ask an administrator of your company.')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/reset (link|your password)/i)
  })

  it('shows and hides the password on request and keeps it a password field otherwise', async () => {
    const user = userEvent.setup()
    renderWithProviders(<SignInForm realm="vendor" firebase={false} />, fetchReturning())
    const field = screen.getByLabelText('Password') as HTMLInputElement
    expect(field.type).toBe('password')
    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(field.type).toBe('text')
    await user.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(field.type).toBe('password')
  })

  it('shows one mistake on its field and focuses it, with no summary', async () => {
    const user = userEvent.setup()
    const fetchMock = fetchReturning()
    renderWithProviders(<SignInForm realm="vendor" firebase={false} />, fetchMock)
    await user.type(screen.getByLabelText('Email address'), 'ops@vendor.example')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByText('Enter your password.')).toBeTruthy()
    expect(screen.queryByText('There is a problem')).toBeNull()
    expect(document.activeElement).toBe(screen.getByLabelText('Password'))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('remembers the company used last on this device, offers to change it and focuses the email field', async () => {
    const user = userEvent.setup()
    const fetchMock = fetchReturning(ok({ expires_at: '2026-11-12T20:00:00Z', next_step: 'none' }, 201))
    const { unmount } = renderWithProviders(<SignInForm realm="tenant" firebase={false} />, fetchMock)
    expect(((screen.getByLabelText('Company') as HTMLInputElement).value)).toBe('')
    expect(document.activeElement).toBe(screen.getByLabelText('Company')) // nothing remembered: start at the first empty field
    await fill(user, { Company: 'acme', 'Email address': 'ada@acme.example', Password: 'correct horse battery' })
    await waitFor(() => expect(navigation.leavePage).toHaveBeenCalled())
    unmount()
    renderWithProviders(<SignInForm realm="tenant" firebase={false} />, fetchReturning())
    const company = screen.getByLabelText('Company') as HTMLInputElement
    expect(company.value).toBe('acme')
    expect(company.readOnly).toBe(false)
    expect(screen.getByText('Remembered on this device. Not yours? Edit it.')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByLabelText('Email address'))
    await user.type(company, '2')
    expect(screen.queryByText('Remembered on this device. Not yours? Edit it.')).toBeNull()
  })

  it('ignores a remembered value that is not a company slug and one the link names', () => {
    window.localStorage.setItem('nmp.choice.signin.company', 'Not A Slug!')
    const { unmount } = renderWithProviders(<SignInForm realm="tenant" firebase={false} />, fetchReturning())
    expect((screen.getByLabelText('Company') as HTMLInputElement).value).toBe('')
    unmount()
    window.localStorage.setItem('nmp.choice.signin.company', 'other')
    navigation.search = 'tenant=acme'
    renderWithProviders(<SignInForm realm="tenant" firebase={false} />, fetchReturning())
    expect((screen.getByLabelText('Company') as HTMLInputElement).value).toBe('acme')
  })

  it('lists missing fields in a focused summary without calling the API', async () => {
    const user = userEvent.setup()
    const fetchMock = fetchReturning()
    renderWithProviders(<SignInForm realm="tenant" firebase={false} />, fetchMock)
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    const summary = screen.getByRole('alert')
    expect(document.activeElement).toBe(summary)
    expect(summary.textContent).toContain('Enter your company sign-in name.')
    expect(screen.getByLabelText('Email address').getAttribute('aria-invalid')).toBe('true')
    expect(fetchMock).not.toHaveBeenCalled() // BUG-101: no Firebase config request either
  })

  it('fills in and fixes the company named by an invitation link', async () => {
    const user = userEvent.setup()
    navigation.search = 'tenant=acme'
    const fetchMock = fetchReturning(ok({ expires_at: '2026-11-12T20:00:00Z', next_step: 'none' }))
    renderWithProviders(<SignInForm realm="tenant" firebase={false} />, fetchMock)
    const company = screen.getByLabelText('Company') as HTMLInputElement
    expect(company.value).toBe('acme')
    expect(company.readOnly).toBe(true)
    await fill(user, { 'Email address': 'ada@acme.example', Password: 'correct horse battery' })
    expect(requestBody(fetchMock, 0)).toEqual({ tenant: 'acme', email: 'ada@acme.example', password: 'correct horse battery' })
  })

  it('signs in to the tenant and goes to MFA verification, keeping next', async () => {
    const user = userEvent.setup()
    navigation.search = 'next=%2Fsettings%2Faudit'
    const fetchMock = fetchReturning(ok({ expires_at: '2026-11-12T20:00:00Z', next_step: 'mfa_verification' }, 201))
    renderWithProviders(<SignInForm realm="tenant" firebase={false} />, fetchMock)
    await fill(user, { Company: ' Acme ', 'Email address': 'ada@acme.example', Password: 'correct horse battery' })
    await waitFor(() => expect(navigation.leavePage).toHaveBeenCalledWith('/signin/mfa?next=%2Fsettings%2Faudit'))
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/v1/auth/sessions')
    expect(requestBody(fetchMock, 0)).toEqual({ tenant: 'acme', email: 'ada@acme.example', password: 'correct horse battery' })
  })

  it('shows the generic failure and lets the user try again', async () => {
    const user = userEvent.setup()
    renderWithProviders(<SignInForm realm="tenant" firebase={false} />, fetchReturning(apiError(401, 'INVALID_CREDENTIALS', 'The email or password is not correct.')))
    await fill(user, { Company: 'acme', 'Email address': 'ada@acme.example', Password: 'wrong' })
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('We could not sign you in')
    expect(alert.textContent).toContain('The email address or password is not correct. Check them and the company name, then try again.')
    expect(screen.queryByText('There is a problem')).toBeNull() // one failed attempt is one message
    expect(document.activeElement).toBe(screen.getByLabelText('Password'))
    expect((screen.getByRole('button', { name: 'Sign in' }) as HTMLButtonElement).getAttribute('aria-busy')).toBeNull()
    expect(navigation.leavePage).not.toHaveBeenCalled()
  })

  it('says what to do when the account is locked, without a promise of a reset', async () => {
    const user = userEvent.setup()
    renderWithProviders(<SignInForm realm="tenant" firebase={false} />, fetchReturning(apiError(429, 'SIGN_IN_LOCKED', 'Too many failed sign-in attempts. Try again later.')))
    await fill(user, { Company: 'acme', 'Email address': 'ada@acme.example', Password: 'wrong' })
    expect((await screen.findByRole('alert')).textContent).toContain('Too many failed attempts. Wait a few minutes, then try again. If you are still locked out, ask an administrator of your company.')
  })

  it('uses the vendor endpoint without a company field and lands on the console', async () => {
    const user = userEvent.setup()
    const fetchMock = fetchReturning(ok({ expires_at: '2026-11-12T20:00:00Z', next_step: 'none' }, 201))
    renderWithProviders(<SignInForm realm="vendor" firebase={false} />, fetchMock)
    expect(screen.queryByLabelText('Company')).toBeNull()
    await fill(user, { 'Email address': 'ops@vendor.example', Password: 'long enough secret' })
    await waitFor(() => expect(navigation.leavePage).toHaveBeenCalledWith('/vendor'))
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/v1/auth/vendor-sessions')
  })

  it('never follows a next that the URL parser turns into another origin', async () => {
    const user = userEvent.setup()
    navigation.search = `next=${encodeURIComponent('/.//evil.com')}`
    renderWithProviders(<SignInForm realm="vendor" firebase={false} />, fetchReturning(ok({ expires_at: '2026-11-12T20:00:00Z', next_step: 'none' }, 201)))
    await fill(user, { 'Email address': 'ops@vendor.example', Password: 'long enough secret' })
    await waitFor(() => expect(navigation.leavePage).toHaveBeenCalledWith('/vendor'))
  })

  it('sends a portal target to the portal sign-in, keeping the company and the target', async () => {
    navigation.search = `tenant=acme&next=${encodeURIComponent('/portal/earnings')}`
    const fetchMock = fetchReturning()
    renderWithProviders(<SignInForm realm="tenant" firebase={false} />, fetchMock)
    await waitFor(() => expect(navigation.router.replace).toHaveBeenCalledWith(`/portal/signin?tenant=acme&next=${encodeURIComponent('/portal/earnings')}`))
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('confirms a sign-out, and says the page will be there again when the person was sent here from one', () => {
    navigation.search = 'reason=signed_out'
    const { unmount } = renderWithProviders(<SignInForm realm="tenant" firebase={false} />, fetchReturning())
    expect(screen.getByText('You are signed out.').closest('[role="status"]')?.getAttribute('data-tone')).toBe('info')
    unmount()
    navigation.search = 'reason=signed_out&next=%2Fcases'
    renderWithProviders(<SignInForm realm="tenant" firebase={false} />, fetchReturning())
    expect(screen.getByText('You were signed out. Sign in again to continue where you were.')).toBeTruthy()
  })
})
