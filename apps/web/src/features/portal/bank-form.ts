// The member's own bank-details and tax-profile checks and request bodies. The same rules as the staff dialogs
// (features/people/finance-dialogs, which the portal used to import whole: its modals, case forms and session code
// travelled with the payment page, ~25 KB gzip, NFR-PERF-06); bank-form.test.ts compares the two on the same inputs, so
// they cannot drift apart. The member form has no contact e-mail field.

export type Scheme = 'iban' | 'local'

export interface BankForm {
  readonly scheme: Scheme
  readonly account_holder: string
  readonly iban: string
  readonly bic: string
  readonly account_number: string
  readonly bank_code: string
}

export type BankField = 'account_holder' | 'iban' | 'bic' | 'account_number' | 'bank_code'

/** ISO 13616 check: 15 to 34 letters and digits, country and check digits first, mod 97 = 1. */
export function ibanValid(value: string): boolean {
  const iban = value.replace(/\s+/g, '').toUpperCase()
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false
  const digits = `${iban.slice(4)}${iban.slice(0, 4)}`.replace(/[A-Z]/g, (letter) => String(letter.charCodeAt(0) - 55))
  let remainder = 0
  for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97
  return remainder === 1
}

/** The fields of the chosen scheme that fail the client checks (the API checks again). */
export function bankFieldsInError(form: BankForm): readonly BankField[] {
  const failed: BankField[] = []
  if (form.account_holder.trim() === '') failed.push('account_holder')
  if (form.scheme === 'iban') {
    if (!ibanValid(form.iban)) failed.push('iban')
    if (form.bic.trim() !== '' && !/^[A-Za-z]{6}[A-Za-z0-9]{2}([A-Za-z0-9]{3})?$/.test(form.bic.trim())) failed.push('bic')
  } else {
    if (!/^[A-Za-z0-9]{4,34}$/.test(form.account_number.trim())) failed.push('account_number')
    if (!/^[A-Za-z0-9]{1,20}$/.test(form.bank_code.trim())) failed.push('bank_code')
  }
  return failed
}

/** The PUT body: only the fields of the chosen scheme (the API refuses others). */
export function bankBody(form: BankForm): Readonly<Record<string, string>> {
  return form.scheme === 'iban'
    ? { scheme: 'iban', account_holder: form.account_holder.trim(), iban: form.iban.replace(/\s+/g, '').toUpperCase(), ...(form.bic.trim() === '' ? {} : { bic: form.bic.trim().toUpperCase() }) }
    : { scheme: 'local', account_holder: form.account_holder.trim(), account_number: form.account_number.trim(), bank_code: form.bank_code.trim() }
}

/** The tax-profile PUT body: changed fields only; null when nothing would change. */
export function taxBody(
  form: { readonly residency: string; readonly entity_type: string; readonly tax_id: string },
  current: { readonly residency: string | null; readonly entity_type: string | null } | null,
): Readonly<Record<string, string>> | null {
  const residency = form.residency.trim().toUpperCase()
  const body = {
    ...(residency !== '' && residency !== current?.residency ? { residency } : {}),
    ...(form.entity_type !== '' && form.entity_type !== current?.entity_type ? { entity_type: form.entity_type } : {}),
    ...(form.tax_id.trim() === '' ? {} : { tax_id: form.tax_id.replace(/\s+/g, '').toUpperCase() }),
  }
  return Object.keys(body).length === 0 ? null : body
}
