import type { ReactNode } from 'react'
import { ApiError } from '../../lib/api'
import { CAPTION, LIST, PAGE_TITLE, RowLink, SECTION_TITLE } from './blocks'
import { portalSession, serverGet, settle } from './i18n/server'
import type { TaxForm } from './types'
import { PortalSignOut, UnreadValue } from './ui'

// More (UI_UX §4.4, sc_38 patterns), server-rendered: three groups of whole-row links with the current value where it
// is known. Money: payment details and tax profile, tax statements (only when the distributor has one). Your account:
// notifications, language, my data. Your records: Customers when Team took its place in the bottom bar. Sign out at the
// end as a plain text action: it is not destructive.

export async function MorePage() {
  const session = await portalSession()
  if (session instanceof ApiError) return null
  const { me, words: { t, locale } } = session
  const forms = await settle(serverGet<TaxForm[]>('/v1/me/tax-forms'))
  const customersMoved = me.navigation.some((entry) => entry.key === 'team')
  // The language is shown by its endonym, as the language page lists it.
  const language = me.locales.find((option) => option.code === locale)?.label ?? null
  return (
    <>
      <h1 className={PAGE_TITLE}>{t('nav.more')}</h1>
      <Menu id="more-money" title={t('more.group.money')}>
        <MenuLink href="/portal/more/payment-details" title={t('payment.title')} />
        {/* Hidden only when the read succeeded with none: the page itself shows a failed read with Try again. */}
        {(forms instanceof ApiError || forms.data.length > 0) && <MenuLink href="/portal/more/tax-statements" title={t('tax_forms.title')} />}
      </Menu>
      <Menu id="more-account" title={t('more.group.account')}>
        <MenuLink href="/portal/more/notifications" title={t('notifications.title')} value={<UnreadValue />} />
        <MenuLink href="/portal/more/language" title={t('language.title')} value={language === null ? undefined : <span className={CAPTION} lang={locale}>{language}</span>} />
        <MenuLink href="/portal/more/my-data" title={t('my_data.title')} />
      </Menu>
      {customersMoved && (
        <Menu id="more-records" title={t('home.records')}>
          <MenuLink href="/portal/customers" title={t('nav.customers')} />
        </Menu>
      )}
      <PortalSignOut />
    </>
  )
}

function Menu({ id, title, children }: { readonly id: string; readonly title: string; readonly children: ReactNode }) {
  return (
    <section className="flex flex-col gap-space-xs">
      <h2 id={id} className={`${SECTION_TITLE} px-space-xs`}>{title}</h2>
      <nav aria-labelledby={id}><ul className={LIST}>{children}</ul></nav>
    </section>
  )
}

function MenuLink({ href, title, value }: { readonly href: string; readonly title: string; readonly value?: ReactNode }) {
  return (
    <li>
      <RowLink href={href}>
        <span className="flex items-center justify-between gap-space-sm">
          <span className="font-body-lg text-body-lg text-on-surface break-words min-w-0">{title}</span>
          {value}
        </span>
      </RowLink>
    </li>
  )
}
