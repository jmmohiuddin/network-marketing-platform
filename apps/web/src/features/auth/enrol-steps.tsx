'use client'

import { useRef, type ReactNode } from 'react'
import { buttonClass } from '../../components/button'
import { CodeInput } from '../../components/code-input'
import { Icon } from '../../components/icon'
import { QrCode } from '../../components/qr-code'
import { SecretText } from '../../components/secret-text'
import type { TotpEnrolment } from '../../components/totp-steps'
import { TOTP_ENROL_PATH } from '../../components/totp-steps'
import { isApiError } from '../../lib/api'
import { errorMessage } from '../../lib/messages'
import { useMediaQuery } from '../../lib/use-media-query'

/** The three steps of enrolment, the same three the page announces before it starts (so the numbers agree). */
export const ENROL_STEPS = [
  'Install an authenticator app, for example Google Authenticator, Microsoft Authenticator or 1Password.',
  'Add this account to the app: scan the QR code or type the key.',
  'Enter the 6-digit code the app shows.',
] as const

const CLOCK_HINT = 'Codes change every 30 seconds. If it keeps failing, check that your phone’s date and time are set automatically.'

/** Only a real otpauth:// URI becomes a link: the value comes from the API, but a link target is never trusted blindly. */
const isOtpauth = (uri: string): boolean => /^otpauth:\/\/(totp|hotp)\//i.test(uri)

function Step({ number, title, children }: { readonly number: number; readonly title: string; readonly children?: ReactNode }) {
  return (
    <li className="flex flex-col gap-space-sm py-space-md first:pt-0 last:pb-0">
      <h2 className="font-section-heading text-section-heading text-on-surface"><span aria-hidden="true" className="text-secondary font-normal">{number}. </span>{title}</h2>
      {children}
    </li>
  )
}

/**
 * Scan (or type) the new secret, then confirm the app's code (POST /v1/auth/mfa/totp/confirm): the session is then
 * verified with a fresh step-up time. Plain sections divided by hairlines, not tinted panels inside the card.
 * A phone cannot scan its own screen: there the first choice is a link that opens the authenticator app with the same
 * otpauth:// URI the QR code holds (a plain anchor: no script, nothing for the CSP to refuse); the QR code stays for
 * scanning from another screen.
 */
export function EnrolSteps({ enrolment, onVerified }: { readonly enrolment: TotpEnrolment; readonly onVerified: () => void }) {
  const phone = useMediaQuery('(pointer: coarse)')
  const misses = useRef(0)
  const open = isOtpauth(enrolment.otpauth_uri) && (
    <a href={enrolment.otpauth_uri} className={buttonClass('primary', 'lg', 'w-full')}>
      <Icon name="open_in_new" size={16} />Open in authenticator app
    </a>
  )
  const qr = (
    <div className="flex justify-center">
      <QrCode value={enrolment.otpauth_uri} label="QR code that adds this account to your authenticator app. The same key is shown as text below." />
    </div>
  )
  return (
    <ol className="flex flex-col divide-y divide-outline-variant/60">
      <Step number={1} title="Install an authenticator app">
        <p className="font-body-md text-body-md text-on-surface-variant">For example Google Authenticator, Microsoft Authenticator or 1Password. Skip this if you already have one.</p>
      </Step>
      <Step number={2} title="Add this account">
        {phone && open !== false ? (
          <>
            {open}
            <p className="font-body-md text-body-md text-on-surface-variant">Nothing happens? Type the setup key in the app, or scan the code from another screen.</p>
            <SecretText label="Setup key" value={enrolment.secret} />
            <details className="group">
              <summary className="flex items-center min-h-11 cursor-pointer font-body-md text-body-md font-semibold text-primary">Scan from another screen</summary>
              {qr}
            </details>
          </>
        ) : (
          <>
            <p className="font-body-md text-body-md text-on-surface-variant">In the app, add an account and scan this code.</p>
            {qr}
            <p className="font-body-md text-body-md text-on-surface-variant">Cannot scan? Type this key in the app instead. Do not share it.</p>
            <SecretText label="Setup key" value={enrolment.secret} />
          </>
        )}
      </Step>
      <Step number={3} title="Enter the 6-digit code">
        <CodeInput
          idPrefix="enrol"
          endpoint={`${TOTP_ENROL_PATH}/confirm`}
          submitLabel="Confirm code"
          onVerified={onVerified}
          failureText={(error) => {
            const text = errorMessage(error)
            if (!isApiError(error, 'MFA_CODE_INVALID')) return text
            misses.current += 1
            return misses.current >= 2 ? `${text} ${CLOCK_HINT}` : text
          }}
        />
      </Step>
    </ol>
  )
}
