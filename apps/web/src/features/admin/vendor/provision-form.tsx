'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { useApi } from '../../../components/api-provider'
import { Button, LinkButton } from '../../../components/button'
import { ErrorSummary, type SummaryItem } from '../../../components/error-summary'
import { Select, TextInput } from '../../../components/form-field'
import { PageHeader } from '../../../components/page-header'
import { useToast } from '../../../components/toast'
import { isApiError, newIdempotencyKey } from '../../../lib/api'
import { emailError, requiredError } from '../../../lib/validation'
import { isUuid } from '../format'
import { summaryOf } from '../form-dialog'
import type { TenantDetail } from '../types'
import { ACTIONS, FIELDSET, FORM, GROUP, NOTE, PAIR, SECTION_CARD } from '../ui'

// Mirrors ops/routes.ts createBody; the API validates again and its issues are shown per field.
const SLUG = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/
const COUNTRY = /^[A-Z]{2}$/
const CURRENCY = /^[A-Z]{3}$/
const MINOR_UNIT = /^[0-4]$/
const LANGUAGE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/
const MAX_MARKETS = 50
const MAX_PACK_LENGTH = 64 // ops/routes.ts market_pack max(64)
const UUID_EXAMPLE = '0b9e6c1a-1f2d-4c3b-9a8e-7d6c5b4a3f21'
// Each card's legend holds its h2, so the outline runs h1 > h2 section > h3 market (BUG-041); the group keeps its name.
const CARD_LEGEND = 'font-section-heading text-section-heading text-on-surface mb-space-sm'
// Suggestions only (the fields stay free text; the API validates ISO codes and zones): the common currencies, and the
// time zones this browser knows (Intl.supportedValuesOf is missing in older browsers: then none are offered).
const CURRENCY_SUGGESTIONS = ['EUR', 'USD', 'GBP', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'RON', 'BGN', 'CAD', 'AUD', 'NZD', 'JPY', 'CNY', 'HKD', 'SGD', 'INR', 'BRL', 'MXN', 'ZAR', 'TRY', 'AED']
function timeZoneSuggestions(): readonly string[] {
  try {
    return (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone') ?? []
  } catch {
    return []
  }
}
const CURRENCY_LIST = 'provision-currencies'
const ZONE_LIST = 'provision-time-zones'

const TENANT_FIELDS = ['legal_name', 'slug', 'region', 'isolation_tier', 'dpa_document_id', 'first_admin.email', 'first_admin.display_name', 'second_admin.email', 'second_admin.display_name'] as const
const MARKET_FIELDS = ['code', 'currency', 'minor_unit', 'time_zone', 'languages', 'market_pack'] as const
type TenantField = (typeof TENANT_FIELDS)[number]
type MarketField = (typeof MARKET_FIELDS)[number]
type TenantDraft = Record<TenantField, string>
type MarketDraft = Record<MarketField, string> & { readonly id: number }
type Errors = Readonly<Record<string, string>>

/** Field id of a request body path: "markets.0.code" -> "provision-markets-0-code". */
export const fieldIdOf = (path: string): string => `provision-${path.replace(/\./g, '-')}`

function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone })
    return true
  } catch {
    return false
  }
}

const languagesOf = (text: string): string[] => text.split(',').map((tag) => tag.trim()).filter((tag) => tag !== '')

function tenantError(field: TenantField, value: string): string | null {
  const text = value.trim()
  switch (field) {
    case 'legal_name': return requiredError('the legal name', text)
    case 'slug': return SLUG.test(text) ? null : 'Use lower-case letters, digits and hyphens, starting and ending with a letter or digit.'
    case 'region': return requiredError('the data region', text)
    case 'isolation_tier': return text === '' ? 'Choose the isolation tier.' : null
    case 'dpa_document_id':
      return isUuid(text) ? null : `Enter the agreement’s document ID as a UUID, like ${UUID_EXAMPLE}.`
    case 'first_admin.email': return requiredError('the first admin’s email address', text) ?? emailError(text)
    // BUG-024: required here although the API accepts none; with one admin no admin or approver role can ever be approved (SEC-27).
    case 'second_admin.email': return requiredError('the second admin’s email address', text) ?? emailError(text)
    case 'first_admin.display_name':
    case 'second_admin.display_name': return null
  }
}

function marketError(field: MarketField, value: string): string | null {
  const text = value.trim()
  switch (field) {
    case 'code': return COUNTRY.test(text) ? null : 'Enter a two-letter country code in capitals, for example DE.'
    case 'currency': return CURRENCY.test(text) ? null : 'Enter a three-letter currency code in capitals, for example EUR.'
    case 'minor_unit': return MINOR_UNIT.test(text) ? null : 'Enter the number of decimals of the currency, from 0 to 4.'
    case 'time_zone': return text !== '' && isTimeZone(text) ? null : 'Enter a time zone such as Europe/Berlin.'
    case 'languages': {
      const tags = languagesOf(text)
      return tags.length > 0 && tags.every((tag) => LANGUAGE.test(tag)) ? null : 'Enter language tags separated by commas, for example de, en.'
    }
    case 'market_pack':
      if (text === '') return 'Enter the market pack, or none if the market has no pack.'
      return text.length > MAX_PACK_LENGTH ? `Use at most ${MAX_PACK_LENGTH} characters.` : null
  }
}

/** Field errors keyed by body path. */
export function checkProvisioning(tenant: TenantDraft, markets: readonly Record<MarketField, string>[]): Errors {
  const sameAdmin = tenant['second_admin.email'].trim().toLowerCase() === tenant['first_admin.email'].trim().toLowerCase()
  const tenantErrors = TENANT_FIELDS.flatMap((field) => {
    const duplicate = field === 'second_admin.email' && sameAdmin ? 'Enter a different person from the first admin.' : null
    const error = tenantError(field, tenant[field]) ?? duplicate
    return error === null ? [] : [[field, error] as const]
  })
  const codes = markets.map((market) => market.code.trim())
  const marketErrors = markets.flatMap((market, index) => MARKET_FIELDS.flatMap((field) => {
    const duplicate = field === 'code' && codes.indexOf(codes[index] ?? '') !== index ? 'Each market may appear once.' : null
    const error = marketError(field, market[field]) ?? duplicate
    return error === null ? [] : [[`markets.${index}.${field}`, error] as const]
  }))
  const none = markets.length === 0 ? [['markets', 'Add at least one market.'] as const] : []
  return Object.fromEntries([...tenantErrors, ...marketErrors, ...none])
}

const adminOf = (email: string, displayName: string) => ({ email: email.trim(), display_name: displayName.trim() === '' ? null : displayName.trim() })

function bodyOf(tenant: TenantDraft, markets: readonly MarketDraft[]) {
  return {
    legal_name: tenant.legal_name.trim(),
    slug: tenant.slug.trim(),
    region: tenant.region.trim(),
    isolation_tier: tenant.isolation_tier,
    dpa_document_id: tenant.dpa_document_id.trim(),
    markets: markets.map((market) => ({
      code: market.code.trim(), currency: market.currency.trim(), minor_unit: Number(market.minor_unit.trim()),
      time_zone: market.time_zone.trim(), languages: languagesOf(market.languages), market_pack: market.market_pack.trim(),
    })),
    first_admin: adminOf(tenant['first_admin.email'], tenant['first_admin.display_name']),
    second_admin: adminOf(tenant['second_admin.email'], tenant['second_admin.display_name']),
  }
}

// Placement and slug refusals belong to one field each; REGION_UNAVAILABLE lists the regions on offer.
function refusalSummary(error: unknown, fieldIds: Readonly<Record<string, string>>): SummaryItem[] {
  if (isApiError(error, 'SLUG_TAKEN')) return [{ fieldId: fieldIdOf('slug'), message: error.message }]
  if (isApiError(error, 'TIER_NOT_AVAILABLE')) return [{ fieldId: fieldIdOf('isolation_tier'), message: error.message }]
  if (isApiError(error, 'REGION_UNAVAILABLE')) {
    const regions = (error.details as { regions?: unknown } | null)?.regions
    const offered = Array.isArray(regions) ? ` Available regions: ${regions.join(', ')}.` : ''
    return [{ fieldId: fieldIdOf('region'), message: `${error.message}${offered}` }]
  }
  return summaryOf(error, fieldIds)
}

const EMPTY_TENANT: TenantDraft = Object.fromEntries(TENANT_FIELDS.map((field) => [field, ''])) as TenantDraft
const emptyMarket = (id: number): MarketDraft => ({ id, code: '', currency: '', minor_unit: '', time_zone: '', languages: '', market_pack: '' })

const MARKET_LABELS: Readonly<Record<MarketField, { label: string; helper?: string }>> = {
  code: { label: 'Country code', helper: 'ISO 3166-1, for example DE' },
  currency: { label: 'Currency', helper: 'ISO 4217, for example EUR' },
  minor_unit: { label: 'Currency decimals', helper: '2 for EUR, 0 for JPY' },
  time_zone: { label: 'Time zone', helper: 'For example Europe/Berlin' },
  languages: { label: 'Languages', helper: 'Comma-separated, for example de, en' },
  // No pack catalogue exists yet (B-MKT): the API takes the pack's name as text.
  market_pack: { label: 'Market pack', helper: `The pack with this market’s legal values; none if it has no pack. Up to ${MAX_PACK_LENGTH} characters.` },
}

/**
 * SC-39 Provision tenant (FR-TEN-001, E-ADR-23): POST /v1/tenants with an Idempotency-Key. The tenant starts in
 * provisioning; a second vendor user approves it on the tenant's page before the first admin is invited.
 */
export function ProvisionTenantPage() {
  const api = useApi()
  const toast = useToast()
  const router = useRouter()
  // One Idempotency-Key per attempt at the same body: a retry reuses it, a corrected body gets a new one.
  const [attempt, setAttempt] = useState<{ readonly key: string; readonly body: string } | null>(null)
  const [tenant, setTenant] = useState<TenantDraft>(EMPTY_TENANT)
  const [markets, setMarkets] = useState<readonly MarketDraft[]>([emptyMarket(0)])
  const [nextId, setNextId] = useState(1)
  const [errors, setErrors] = useState<Errors>({})
  const [summary, setSummary] = useState<readonly SummaryItem[]>([])
  const [busy, setBusy] = useState(false)
  const fieldIds = Object.fromEntries([
    ...TENANT_FIELDS.map((field) => [field, fieldIdOf(field)]),
    ...markets.flatMap((_, index) => MARKET_FIELDS.map((field) => [`markets.${index}.${field}`, fieldIdOf(`markets.${index}.${field}`)])),
  ])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const found = checkProvisioning(tenant, markets)
    setErrors(found)
    const items = Object.entries(found).map(([path, message]) => ({ fieldId: fieldIdOf(path === 'markets' ? 'add-market' : path), message }))
    setSummary(items)
    if (items.length > 0) return
    const body = bodyOf(tenant, markets)
    const serialized = JSON.stringify(body)
    const idempotencyKey = attempt?.body === serialized ? attempt.key : newIdempotencyKey()
    setAttempt({ key: idempotencyKey, body: serialized })
    setBusy(true)
    try {
      const { data } = await api.post<TenantDetail>('/v1/tenants', body, { idempotencyKey })
      toast({ message: `${data.legal_name} created. Another vendor user must approve it before its admins are invited.` })
      router.push(`/vendor/tenants/${data.id}`)
    } catch (error) {
      setSummary(refusalSummary(error, fieldIds))
      setBusy(false)
    }
  }
  const tenantField = (field: TenantField, label: string, extra: { helper?: string; optional?: boolean; type?: string } = {}) => (
    <TextInput
      id={fieldIdOf(field)}
      label={label}
      helper={extra.helper}
      optional={extra.optional}
      type={extra.type ?? 'text'}
      value={tenant[field]}
      error={errors[field]}
      onChange={(event) => setTenant({ ...tenant, [field]: event.target.value })}
    />
  )
  const updateMarket = (id: number, field: MarketField, value: string) =>
    setMarkets((list) => list.map((market) => (market.id === id ? { ...market, [field]: value } : market)))
  return (
    <>
      <PageHeader
        title="Provision tenant"
        breadcrumbs={[{ label: 'Tenants', href: '/vendor' }, { label: 'Provision tenant' }]}
        summary="Creates the tenant in provisioning with its region, markets and two admins. After you create it, another vendor user approves it; it goes live once it has a breach-notification contact."
      />
      <form className={`${FORM} [&_input]:scroll-mb-24 [&_select]:scroll-mb-24 [&_button]:scroll-mb-24`} onSubmit={submit} noValidate>
        <ErrorSummary items={summary} />
        <datalist id={CURRENCY_LIST}>{CURRENCY_SUGGESTIONS.map((code) => <option key={code} value={code} />)}</datalist>
        <datalist id={ZONE_LIST}>{timeZoneSuggestions().map((zone) => <option key={zone} value={zone} />)}</datalist>
        <div className={SECTION_CARD} data-testid="card">
        <fieldset className={FIELDSET}>
          <legend className={CARD_LEGEND}><h2>Tenant</h2></legend>
          <div className={PAIR}>
            {tenantField('legal_name', 'Legal name')}
            {tenantField('slug', 'Slug', { helper: 'Lower-case letters, digits and hyphens; staff sign in with it.' })}
            {tenantField('region', 'Data region', { helper: 'Where all of the tenant’s data, backups and exports stay, for example eu. It cannot change after the first data load.' })}
            <Select
              id={fieldIdOf('isolation_tier')}
              label="Isolation tier"
              placeholder="Choose a tier"
              value={tenant.isolation_tier}
              error={errors.isolation_tier}
              options={[{ value: 'pooled', label: 'Pooled database (row-level isolation)' }, { value: 'dedicated', label: 'Dedicated database' }]}
              onChange={(event) => setTenant({ ...tenant, isolation_tier: event.target.value })}
            />
          </div>
          {tenantField('dpa_document_id', 'Signed data processing agreement ID', { helper: `A UUID, like ${UUID_EXAMPLE}. Required before a tenant is created.` })}
        </fieldset>
        </div>
        <div className={SECTION_CARD}>
        <fieldset className={FIELDSET}>
          <legend className={CARD_LEGEND}><h2>Markets</h2></legend>
          {markets.map((market, index) => (
            <div key={market.id} className={GROUP}>
              <div className="flex flex-wrap items-center justify-between gap-space-sm">
                <h3 className="font-section-heading text-section-heading text-on-surface">Market {index + 1}</h3>
                {markets.length > 1 && (
                  <Button variant="tertiary" onClick={() => setMarkets((list) => list.filter((other) => other.id !== market.id))}>Remove market {index + 1}</Button>
                )}
              </div>
              <div className={PAIR}>
                {MARKET_FIELDS.map((field) => (
                  <TextInput
                    key={field}
                    id={fieldIdOf(`markets.${index}.${field}`)}
                    label={MARKET_LABELS[field].label}
                    helper={MARKET_LABELS[field].helper}
                    inputMode={field === 'minor_unit' ? 'numeric' : undefined}
                    list={field === 'currency' ? CURRENCY_LIST : field === 'time_zone' ? ZONE_LIST : undefined}
                    value={market[field]}
                    error={errors[`markets.${index}.${field}`]}
                    onChange={(event) => updateMarket(market.id, field, event.target.value)}
                  />
                ))}
              </div>
            </div>
          ))}
          {markets.length < MAX_MARKETS && (
            <div>
              <Button
                id={fieldIdOf('add-market')}
                onClick={() => {
                  setMarkets((list) => [...list, emptyMarket(nextId)])
                  setNextId((id) => id + 1)
                }}
              >
                Add market
              </Button>
            </div>
          )}
        </fieldset>
        </div>
        <div className={SECTION_CARD}>
        <fieldset className={FIELDSET}>
          <legend className={CARD_LEGEND}><h2>First admin</h2></legend>
          <div className={PAIR}>
            {tenantField('first_admin.email', 'Email address', { type: 'email', helper: 'Invited only after the second vendor user approves.' })}
            {tenantField('first_admin.display_name', 'Name', { optional: true })}
          </div>
        </fieldset>
        </div>
        <div className={SECTION_CARD}>
        <fieldset className={FIELDSET}>
          <legend className={CARD_LEGEND}><h2>Second admin</h2></legend>
          <p className={NOTE}>Giving anyone an admin or approver role needs a second admin to approve it, so every tenant starts with two.</p>
          <div className={PAIR}>
            {tenantField('second_admin.email', 'Email address', { type: 'email', helper: 'A different person from the first admin, invited at the same time.' })}
            {tenantField('second_admin.display_name', 'Name', { optional: true })}
          </div>
        </fieldset>
        </div>
        {/* The submit stays in reach however long the form is: the page is 1,700 px on a desktop and over 2,300 on a phone. */}
        <div className={`${ACTIONS} sticky bottom-0 z-10 -mx-space-lg px-space-lg py-space-sm bg-surface-container-lowest border-t border-outline-variant`}>
          <LinkButton href="/vendor">Cancel</LinkButton>
          <Button type="submit" variant="primary" icon="add_circle" loading={busy} data-testid="primary-action">Create tenant</Button>
        </div>
      </form>
    </>
  )
}
