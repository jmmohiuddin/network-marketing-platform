// @vitest-environment jsdom
import '../../test/dom'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiError, fetchReturning, ok, requestBody } from '../../test/fetch'
import { renderWithProviders } from '../../test/render'
import { adminMe } from '../admin/test-support'
import { ENROL_STEPS } from './enrol-steps'
import { MfaEnrolment, MfaVerification } from './mfa'

const navigation = vi.hoisted(() => ({ search: 'next=%2Fimports', router: { replace: vi.fn() }, leavePage: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => navigation.router, useSearchParams: () => new URLSearchParams(navigation.search) }))
vi.mock('../../lib/leave-page', () => ({ leavePage: navigation.leavePage }))

const ENROLMENT = { secret: 'JBSWY3DPEHPK3PXP', otpauth_uri: 'otpauth://totp/NMP:ada%40acme.example?secret=JBSWY3DPEHPK3PXP&issuer=NMP' }

describe('MfaEnrolment', () => {
  beforeEach(() => navigation.router.replace.mockClear())

  it('starts on request, shows QR and key, confirms the code and continues', async () => {
    const user = userEvent.setup()
    const fetchMock = fetchReturning(ok(adminMe()), ok(ENROLMENT, 201), ok({ assurance: 'aal2' }))
    renderWithProviders(<MfaEnrolment />, fetchMock)
    expect(await screen.findByText(/Your role needs a second step when you sign in/)).toBeTruthy()
    // The three steps are announced before anything starts, and the same three are numbered while it runs.
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([...ENROL_STEPS])
    expect(screen.queryByText('Second factor')).toBeNull() // no eyebrow
    // Only GET /v1/me: enrolment starts on the click, never on render.
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Sign out')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Start set-up' }))
    expect(await screen.findByRole('img', { name: /QR code that adds this account/ })).toBeTruthy()
    expect(screen.getByText('JBSW Y3DP EHPK 3PXP')).toBeTruthy()
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['1. Install an authenticator app', '2. Add this account', '3. Enter the 6-digit code'])
    expect(screen.queryByRole('link', { name: 'Open in authenticator app' })).toBeNull() // a pointer that can scan: the QR code leads
    await user.type(screen.getByLabelText('Verification code'), '123 456')
    await user.click(screen.getByRole('button', { name: 'Confirm code' }))
    await waitFor(() => expect(navigation.router.replace).toHaveBeenCalledWith('/imports'))
    expect(fetchMock.mock.calls[2]?.[0]).toBe('/v1/auth/mfa/totp/confirm')
    expect(requestBody(fetchMock, 2)).toEqual({ code: '123456' })
    expect(screen.getByText('Authenticator app set up. You will enter a code each time you sign in.')).toBeTruthy()
  })

  it('leads with a link that opens the authenticator app on a touch device, and adds a clock hint from the second wrong code', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)', addEventListener: () => undefined, removeEventListener: () => undefined }))
    const wrong = () => apiError(422, 'MFA_CODE_INVALID', 'The code is not valid. Enter the current code from your app.')
    renderWithProviders(<MfaEnrolment />, fetchReturning(ok(adminMe()), ok(ENROLMENT, 201), wrong(), wrong()))
    await user.click(await screen.findByRole('button', { name: 'Start set-up' }))
    const open = await screen.findByRole('link', { name: 'Open in authenticator app' })
    expect(open.getAttribute('href')).toBe(ENROLMENT.otpauth_uri)
    expect(screen.getByText('JBSW Y3DP EHPK 3PXP')).toBeTruthy() // the key stays one tap away
    expect(screen.getByText('Scan from another screen')).toBeTruthy()
    await user.type(screen.getByLabelText('Verification code'), '123456')
    await user.click(screen.getByRole('button', { name: 'Confirm code' }))
    expect(await screen.findByText('The code is not valid. Enter the current code from your app.')).toBeTruthy()
    expect(screen.queryByText(/date and time are set automatically/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Confirm code' }))
    expect(await screen.findByText(/If it keeps failing, check that your phone’s date and time are set automatically/)).toBeTruthy()
    vi.unstubAllGlobals()
  })

  it('never turns anything but an otpauth address into a link', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)', addEventListener: () => undefined, removeEventListener: () => undefined }))
    renderWithProviders(<MfaEnrolment />, fetchReturning(ok(adminMe()), ok({ ...ENROLMENT, otpauth_uri: 'javascript:alert(1)' }, 201)))
    await user.click(await screen.findByRole('button', { name: 'Start set-up' }))
    await screen.findByRole('img', { name: /QR code that adds this account/ })
    expect(screen.queryByRole('link', { name: 'Open in authenticator app' })).toBeNull()
    vi.unstubAllGlobals()
  })

  it('goes to verification when a factor is already enrolled', async () => {
    const user = userEvent.setup()
    renderWithProviders(<MfaEnrolment />, fetchReturning(ok(adminMe()), apiError(409, 'MFA_ALREADY_ENROLLED')))
    await screen.findByText(/Your role needs a second step when you sign in/)
    await user.click(screen.getByRole('button', { name: 'Start set-up' }))
    await waitFor(() => expect(navigation.router.replace).toHaveBeenCalledWith('/signin/mfa?next=%2Fimports'))
  })
  it('BUG-110: does not claim the role needs a factor when it is optional, and lets the user go back', async () => {
    const user = userEvent.setup()
    renderWithProviders(<MfaEnrolment />, fetchReturning(ok(adminMe({ mfa: { required: false, enrolled: false, verified: false } }))))
    expect(await screen.findByText(/Some actions, such as deciding a case, ask for a fresh code/)).toBeTruthy()
    expect(screen.queryByText(/Your role needs a second step/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Not now' }))
    expect(navigation.leavePage).toHaveBeenCalledWith('/imports')
  })
})

describe('MfaVerification', () => {
  beforeEach(() => navigation.router.replace.mockClear())

  it('puts focus on the code field on arrival (BUG-021)', () => {
    renderWithProviders(<MfaVerification />, fetchReturning())
    expect(document.activeElement).toBe(screen.getByLabelText('Authenticator code'))
    expect(screen.getByRole('heading', { level: 1, name: 'Enter your 6-digit code' })).toBeTruthy()
  })

  it('checks the code format before sending and shows a wrong code on the field', async () => {
    const user = userEvent.setup()
    const fetchMock = fetchReturning(ok(adminMe()), apiError(422, 'MFA_CODE_INVALID', 'The code is not valid. Enter the current code from your app.'), ok({ assurance: 'aal2' }))
    renderWithProviders(<MfaVerification />, fetchMock)
    const field = screen.getByLabelText('Authenticator code')
    await user.type(field, '123')
    await user.click(screen.getByRole('button', { name: 'Verify and continue' }))
    expect(screen.getByText('The code has 6 digits.')).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await user.type(field, '456')
    await user.click(screen.getByRole('button', { name: 'Verify and continue' }))
    expect(await screen.findByText('The code is not valid. Enter the current code from your app.')).toBeTruthy()
    expect(field.getAttribute('aria-invalid')).toBe('true')
    await user.click(screen.getByRole('button', { name: 'Verify and continue' }))
    await waitFor(() => expect(navigation.leavePage).toHaveBeenCalledWith('/imports')) // a full load: the app page's own CSP
    expect(fetchMock.mock.calls[1]?.[0]).toBe('/v1/auth/sessions/current/mfa')
  })

  it('says who is signing in, from GET /v1/me, and offers a way out for the wrong account (no step chip)', async () => {
    renderWithProviders(<MfaVerification />, fetchReturning(ok(adminMe())))
    expect(await screen.findByText('Ada Admin')).toBeTruthy()
    expect(screen.getByText(/Signing in as/).textContent).toContain('ada@acme.example')
    expect(screen.queryByText('Step 2 / 2')).toBeNull()
    expect(screen.queryByText('Second factor')).toBeNull()
    expect(screen.getByRole('button', { name: 'Use a different account' })).toBeTruthy()
  })
})
