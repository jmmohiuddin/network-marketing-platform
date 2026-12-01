import { LinkButton } from '../../components/button'
import { ApiError } from '../../lib/api'
import { CAPTION, CARD, Failure, PAGE_TITLE, PortalEmpty, SECTION_TITLE } from './blocks'
import { currencyDigits, formatMoney, type L10n } from './format'
import { portalSession, serverGet, settle } from './i18n/server'
import type { TaxForm } from './types'
import { DownloadLink } from './download-link'

// Portal year-end tax statements (FR-TAX-003, C-BM-11; sc_18 earnings-list pattern, no Stitch drawing), server-rendered:
// one card per tax year and form with its totals and a CSV download link (works without scripts). No W-9/1099 items,
// no "filed"/"certified" claims, no tax advice, no PDF (CSV only).

export async function TaxStatementsPage() {
  const session = await portalSession()
  if (session instanceof ApiError) return null
  const { words } = session
  const { t } = words
  const forms = await settle(serverGet<TaxForm[]>('/v1/me/tax-forms'))
  return (
    <>
      <h1 className={PAGE_TITLE}>{t('tax_forms.title')}</h1>
      {forms instanceof ApiError && <Failure error={forms} t={t} retry={<LinkButton href="/portal/more/tax-statements" size="lg">{t('common.try_again')}</LinkButton>} />}
      {!(forms instanceof ApiError) && forms.data.length === 0 && <PortalEmpty title={t('tax_forms.empty')}>{t('tax_forms.empty_text')}</PortalEmpty>}
      {!(forms instanceof ApiError) && forms.data.length > 0 && (
        <ul className="flex flex-col gap-space-md" data-testid="card">
          {forms.data.map((form) => <FormCard key={form.id} form={form} words={words} />)}
        </ul>
      )}
    </>
  )
}

function FormCard({ form, words }: { readonly form: TaxForm; readonly words: L10n }) {
  const { t, locale } = words
  const money = (minor: string) => formatMoney(minor, form.currency, currencyDigits(form.currency), locale)
  return (
    <li className={`${CARD} flex flex-col gap-space-sm`}>
      <div className="flex flex-col min-w-0">
        <h2 className={`${SECTION_TITLE} break-words`}>{t('tax_forms.year', { year: String(form.tax_year) })}</h2>
        <span className="font-body-lg text-body-lg text-on-surface-variant break-words">{form.title}</span>
        <span className={CAPTION}>{t('tax_forms.version', { type: form.form_type, version: form.version })}</span>
      </div>
      <dl className="flex flex-col divide-y divide-outline-variant/40">
        <div className="flex items-baseline justify-between gap-space-sm py-space-sm">
          <dt className="font-body-lg text-body-lg text-on-surface">{t('tax_forms.gross')}</dt>
          <dd className="font-body-lg text-body-lg font-semibold text-on-surface tabular-nums">{money(form.totals.gross_minor)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-space-sm py-space-sm">
          <dt className="font-body-lg text-body-lg text-on-surface">{t('tax_forms.withheld')}</dt>
          <dd className="font-body-lg text-body-lg font-semibold text-on-surface tabular-nums">{money(form.totals.withheld_minor)}</dd>
        </div>
      </dl>
      <span className={CAPTION}>{t('tax_forms.created', { at: words.day(form.created_at) })}</span>
      <div className="flex"><DownloadLink href={`/v1/me/tax-forms/${form.id}/download`} label={t('tax_forms.download')} testId="primary-action" /></div>
    </li>
  )
}
