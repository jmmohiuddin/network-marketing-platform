'use client'

import { useState } from 'react'
import { Banner } from '../../components/banner'
import { FOCUS_RING } from '../../components/button'
import { SegmentedControl } from '../../components/segmented-control'
import { LoadingState } from '../../components/states'
import { StatusText, CAPTION, ClosedNotice, Group, LIST, PAGE_TITLE, PortalEmpty, ROW, RowLink, SECTION_TITLE, SHOW_FIRST } from './blocks'
import type { L10n } from './format'
import { usePortal } from './shell'
import { useResource } from '../../lib/use-resource'
import type { Customer, CustomerDetail } from './types'
import { HiddenLabel, PortalFailure, PortalSelect, ShowMore, useShownList } from './ui'

// SC-21 my customers (FR-DIST-005, D-B5-11): the customers you service now (Current) or did (Past), repeat buyers
// (2 or more orders), by name or last order; contact only when the company shows it. No earnings per customer, no
// targets, growth figures, store links or exports.

type StateFilter = 'current' | 'past'

const CHIP = `min-h-11 px-4 rounded-full font-body-md text-body-md ${FOCUS_RING}`

export function CustomersPage() {
  const { profile, words: { t } } = usePortal()
  const [state, setState] = useState<StateFilter>('current')
  const [repeat, setRepeat] = useState(false)
  const [sort, setSort] = useState<'name' | 'last_order'>('name')
  if (profile.terminated) return <><h1 className={PAGE_TITLE}>{t('nav.customers')}</h1><ClosedNotice t={t} /></>
  return (
    <>
      <h1 className={PAGE_TITLE}>{t('nav.customers')}</h1>
      <div className="flex flex-col gap-space-sm">
        <HiddenLabel>
          <SegmentedControl touch label={t('customers.show')} value={state} onChange={(value) => setState(value === 'past' ? 'past' : 'current')}
            options={[{ value: 'current', label: t('customers.current') }, { value: 'past', label: t('customers.past') }]} />
        </HiddenLabel>
        <div className="flex items-end gap-space-sm flex-wrap">
          <button type="button" aria-pressed={repeat} onClick={() => setRepeat(!repeat)}
            className={`${CHIP} ${repeat ? 'bg-primary-container text-on-primary font-semibold' : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'}`}>{t('customers.repeat_buyers')}</button>
          <div className="flex-1 min-w-40">
            <PortalSelect id="customer-sort" label={t('customers.sort_by')} value={sort} onChange={(event) => setSort(event.target.value === 'last_order' ? 'last_order' : 'name')}
              options={[{ value: 'name', label: t('customers.sort_name') }, { value: 'last_order', label: t('customers.last_order') }]} />
          </div>
        </div>
      </div>
      <CustomerList query={{ state, sort, repeat: repeat ? 'true' : undefined }} />
    </>
  )
}

function CustomerList({ query }: { readonly query: { readonly state: StateFilter; readonly sort: string; readonly repeat: string | undefined } }) {
  const { profile, words } = usePortal()
  const { t } = words
  const list = useShownList<Customer[]>('/v1/me/customers', query, SHOW_FIRST)
  if (list.first.error !== null) return <PortalFailure error={list.first.error} onRetry={list.first.reload} />
  if (list.rows === null) return <LoadingState label={t('customers.loading')} />
  if (list.rows.length === 0) {
    return <PortalEmpty title={query.state === 'past' ? t('customers.no_past') : t('customers.none')}>{t('customers.empty_text')}</PortalEmpty>
  }
  const several = profile.positions.length > 1
  return (
    <>
      <ul className={LIST} data-testid="card">
        {list.rows.map((customer) => (
          <li key={`${customer.customer_id}-${customer.since}`}>
            <RowLink href={`/portal/customers/${customer.customer_id}`}>
              <span className="flex items-baseline justify-between gap-space-sm flex-wrap">
                <span className={`${SECTION_TITLE} break-words`}>{customer.display_name ?? t('common.name_not_shown')}</span>
                {customer.repeat && <StatusText tone="good" label={t('customers.repeat_buyer')} />}
              </span>
              <span className="font-body-md text-body-md text-on-surface-variant">
                {[
                  customer.last_order_at === null ? t('customers.no_orders') : t('customers.last_order_on', { at: words.day(customer.last_order_at) }),
                  ...(customer.last_order_at === null ? [] : [t('customers.order_count', { count: customer.order_count })]),
                ].join(' · ')}
              </span>
              {customer.until !== null && <span className={CAPTION}>{t('customers.reassigned', { at: words.day(customer.until) })} {t('customers.no_longer')}</span>}
              {several && <span className={CAPTION}>{t('customers.serviced_by', { ref: customer.serviced_by_position_ref })}</span>}
              {customer.contact_masked != null && <span className={`${CAPTION} break-all`}>{Object.values(customer.contact_masked).join(' · ')}</span>}
            </RowLink>
          </li>
        ))}
      </ul>
      <ShowMore list={list} label={t('customers.more')} count={list.rows.length} />
    </>
  )
}

function servicedText(since: string, until: string | null, words: L10n): string {
  return until === null ? words.t('customers.since', { from: words.day(since) }) : words.t('customers.since_until', { from: words.day(since), to: words.day(until) })
}

export function CustomerPage({ customerId }: { readonly customerId: string }) {
  const { profile, words } = usePortal()
  const { t } = words
  const customer = useResource<CustomerDetail>(profile.terminated ? null : `/v1/me/customers/${customerId}`)
  if (profile.terminated) return <><h1 className={PAGE_TITLE}>{t('customers.customer')}</h1><ClosedNotice t={t} /></>
  if (customer.error !== null) return <PortalFailure error={customer.error} onRetry={customer.reload} />
  if (customer.data === null) return <LoadingState label={t('customers.loading_customer')} />
  const data = customer.data
  const ended = data.servicing.filter((row) => row.until !== null)
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className={`${PAGE_TITLE} break-words`}>{data.display_name ?? t('common.name_not_shown')}</h1>
        {data.contact_masked != null && <span className={`${CAPTION} break-all`}>{Object.values(data.contact_masked).join(' · ')}</span>}
      </div>
      {ended.length > 0 && (
        <Banner tone="info" title={t('customers.servicing_changed')}>
          {ended.map((row) => t('customers.serviced_until', { ref: row.position_ref, at: words.day(row.until!) })).join(' ')}
        </Banner>
      )}
      <Group title={t('customers.serviced_by_you')}>
        <ul className={LIST}>
          {data.servicing.map((row) => (
            <li key={`${row.position_ref}-${row.since}`} className={`${ROW} flex flex-col`}>
              <span className="font-body-lg text-body-lg text-on-surface">{row.position_ref}</span>
              <span className={CAPTION}>{servicedText(row.since, row.until, words)} · {t('customers.order_count', { count: row.order_count })}</span>
            </li>
          ))}
        </ul>
      </Group>
      <Group title={t('customers.last_orders')}>
        {data.last_orders.length === 0
          ? <p className={`${CAPTION} px-space-xs`}>{t('customers.no_orders')}</p>
          : (
            <ul className={LIST}>
              {data.last_orders.map((order) => (
                <li key={order.source_order_id} className={`${ROW} min-h-12 flex items-center justify-between gap-space-sm flex-wrap`}>
                  <span className="font-body-lg text-body-lg text-on-surface">{words.day(order.ordered_at)}</span>
                  <span className={`${CAPTION} break-all`}>{t('customers.order', { id: order.source_order_id })}</span>
                </li>
              ))}
            </ul>
          )}
      </Group>
    </>
  )
}

