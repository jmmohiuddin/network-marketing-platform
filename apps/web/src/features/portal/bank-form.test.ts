import { describe, expect, it } from 'vitest'
import { bankBody as staffBankBody, bankErrors as staffBankErrors, ibanValid as staffIbanValid, taxBody as staffTaxBody } from '../people/finance-dialogs'
import { bankBody, bankFieldsInError, ibanValid, taxBody, type BankForm } from './bank-form'

// The portal keeps its own copy of the staff dialogs' bank and tax rules so its payment page does not load the staff
// dialogs (bundle budget). This test holds the two to the same answers.

const BLANK: BankForm = { scheme: 'iban', account_holder: '', iban: '', bic: '', account_number: '', bank_code: '' }
const staff = (form: BankForm) => ({ ...form, contact_email: '' })

const FORMS: readonly BankForm[] = [
  BLANK,
  { ...BLANK, account_holder: 'Dana Example', iban: 'DE89 3704 0044 0532 0130 00' },
  { ...BLANK, account_holder: 'Dana Example', iban: 'DE00 3704 0044 0532 0130 00' },
  { ...BLANK, account_holder: ' ', iban: 'de89370400440532013000', bic: 'COBADEFFXXX' },
  { ...BLANK, account_holder: 'Dana', iban: 'DE89370400440532013000', bic: 'COBA' },
  { ...BLANK, account_holder: 'Dana', iban: 'DE89370400440532013000', bic: 'cobadeff' },
  { ...BLANK, scheme: 'local', account_holder: 'Dana' },
  { ...BLANK, scheme: 'local', account_holder: 'Dana', account_number: '1234', bank_code: '1' },
  { ...BLANK, scheme: 'local', account_holder: 'Dana', account_number: '123', bank_code: '123456789012345678901' },
  { ...BLANK, scheme: 'local', account_holder: ' Dana ', account_number: ' 12345678 ', bank_code: ' 0123 ' },
]

describe('portal bank and tax rules equal the staff dialogs’', () => {
  it.each(FORMS.map((form, index) => [index, form] as const))('form %i: same fields in error and same request body', (_index, form) => {
    expect([...bankFieldsInError(form)].sort()).toEqual(Object.keys(staffBankErrors(staff(form))).sort())
    expect(bankBody(form)).toEqual(staffBankBody(staff(form)))
  })

  it('checks an IBAN the same way', () => {
    for (const iban of ['DE89 3704 0044 0532 0130 00', 'DE00 3704 0044 0532 0130 00', 'GB82WEST12345698765432', 'x', '', 'DE89370400440532013000 ']) {
      expect(ibanValid(iban)).toBe(staffIbanValid(iban))
    }
    expect(ibanValid('DE89 3704 0044 0532 0130 00')).toBe(true)
    expect(ibanValid('DE00 3704 0044 0532 0130 00')).toBe(false)
  })

  it('builds the tax-profile body of the changed fields only, or nothing', () => {
    const current = { residency: 'DE', entity_type: 'individual' }
    for (const form of [
      { residency: 'DE', entity_type: 'individual', tax_id: '' },
      { residency: 'de', entity_type: 'company', tax_id: '' },
      { residency: 'AT', entity_type: '', tax_id: ' ab 12 ' },
      { residency: '', entity_type: 'individual', tax_id: '' },
    ]) {
      expect(taxBody(form, current)).toEqual(staffTaxBody(form, current))
      expect(taxBody(form, null)).toEqual(staffTaxBody(form, null))
    }
    expect(taxBody({ residency: 'DE', entity_type: 'individual', tax_id: '' }, current)).toBeNull()
  })
})
