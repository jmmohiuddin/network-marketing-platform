'use client'

import { useState, type ReactNode } from 'react'
import { Button, LinkButton } from '../../components/button'
import { MeterBar } from '../../components/charts'
import { DataTable, type DataTableColumn } from '../../components/data-table'
import { PageHeader } from '../../components/page-header'
import { RowMenu, type RowMenuItem } from '../../components/row-menu'
import { StatusBadge } from '../../components/status-badge'
import { TabPanel, Tabs } from '../../components/tabs'
import { isNotAvailable } from '../../lib/messages'
import { useSession } from '../../lib/session'
import { useResource, type Resource } from '../../lib/use-resource'
import { LoadFailure, useTabParam } from '../admin/page-states'
import { tableError } from '../admin/resource'
import { MONO, NOTE, SectionTitle } from '../admin/ui'
import { CalendarDialog, ExtendDialog, RenameCalendarDialog } from './calendar-dialogs'
import { inScope, localBound, marketScope } from './format'
import { PeriodsDrawer } from './periods-drawer'
import { BrandDialog, DeleteDialog, MarketDialog } from './structure-dialogs'
import type { Market } from '../../lib/markets'
import type { Brand, Calendar, Checklist } from './types'

const ID_PREFIX = 'structure'
const ADD_LABELS = { markets: 'Add market', brands: 'Add brand', calendars: 'Add calendar' } as const

type Open =
  | { readonly kind: 'market'; readonly market: Market | null }
  | { readonly kind: 'brand'; readonly brand: Brand | null }
  | { readonly kind: 'calendar' }
  | { readonly kind: 'rename-calendar' | 'extend' | 'periods'; readonly calendar: Calendar }
  | { readonly kind: 'delete'; readonly title: string; readonly consequence: string; readonly path: string; readonly done: string }

/** sc_29 section card holding an sc_28 table. */
function TableCard({ id, icon, title, note, children }: { readonly id: string; readonly icon: string; readonly title: string; readonly note: string; readonly children: ReactNode }) {
  return (
    <section className="bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden" aria-labelledby={id}>
      <div className="p-space-md flex flex-col gap-0.5">
        <SectionTitle id={id} icon={icon} title={title} />
        <p className={NOTE}>{note}</p>
      </div>
      {children}
    </section>
  )
}

/** Whether the user may change what belongs to a market (settings.manage with the market in scope). */
type Editable = (marketId: string) => boolean

/**
 * How far a draft market is from go-live, read from its launch checklist (GET /v1/markets/:id/checklist, one small
 * request per draft, only for users who may open the checklist). A live market has no open items to show.
 */
function Readiness({ market }: { readonly market: Market }) {
  const checklist = useResource<Checklist>(market.state === 'draft' ? `/v1/markets/${market.id}/checklist` : null)
  if (market.state !== 'draft') return <span className={NOTE}>{market.state === 'live' ? 'Live: the checklist is closed' : 'Suspended'}</span>
  if (checklist.error !== null) return <span className={NOTE}>Open the checklist to see it</span>
  if (checklist.data === null) return <span className={NOTE} role="status">Reading the checklist…</span>
  const { items, summary } = checklist.data
  const done = summary.complete
  return (
    <div className="flex flex-col gap-1 min-w-32">
      <span className="font-body-sm text-body-sm text-on-surface">{done} of {items.length} ready{summary.missing > 0 ? ` · ${summary.missing} missing` : ''}</span>
      <MeterBar percent={items.length === 0 ? 0 : (done / items.length) * 100} label={`${done} of ${items.length} checklist items complete`} />
    </div>
  )
}

function marketColumns(editable: Editable, launch: boolean, open: (next: Open) => void): DataTableColumn<Market>[] {
  return [
    {
      key: 'market',
      header: 'Market',
      cell: (row) => (
        <div className="flex flex-col">
          <span className="font-semibold text-on-surface">{row.name === row.code ? row.code : <>{row.name} <span className={`${MONO} text-secondary`}>{row.code}</span></>}</span>
          <span className="font-caption text-caption text-secondary font-normal">{row.currency} · {row.time_zone} · {row.languages.join(', ')} · {row.market_pack}</span>
        </div>
      ),
    },
    { key: 'state', header: 'State', cell: (row) => <StatusBadge state={row.state} /> },
    ...(launch ? [{ key: 'readiness', header: 'Launch readiness', cell: (row: Market) => <Readiness market={row} /> }] : []),
    {
      key: 'actions',
      header: 'Actions',
      align: 'end',
      phone: 'footer',
      cell: (row) => {
        const items: RowMenuItem[] = [
          ...(editable(row.id) ? [{ label: 'Edit market', ariaLabel: `Edit market ${row.code}`, icon: 'edit', onSelect: () => open({ kind: 'market', market: row }) }] : []),
          ...(editable(row.id) && row.state === 'draft'
            ? [{ label: 'Delete market', ariaLabel: `Delete market ${row.code}`, icon: 'delete', destructive: true, onSelect: () => open({ kind: 'delete', title: `Delete market ${row.code}`, consequence: `Deletes the draft market ${row.code}. A market that anything refers to cannot be deleted.`, path: `/v1/markets/${row.id}`, done: `Market ${row.code} deleted.` }) }]
            : []),
        ]
        return (
          <div className="flex items-center justify-end gap-space-xs">
            {launch && (
              <LinkButton size="sm" variant={row.state === 'draft' ? 'secondary' : 'tertiary'} href={`/settings/markets/${row.id}`} aria-label={`${row.state === 'draft' ? 'Open' : 'View'} checklist of ${row.code}`}>
                {row.state === 'draft' ? 'Open checklist' : 'View checklist'}
              </LinkButton>
            )}
            {items.length > 0 && <RowMenu label={`More actions for market ${row.code}`} items={items} />}
          </div>
        )
      },
    },
  ]
}

function brandColumns(writable: boolean, open: (next: Open) => void): DataTableColumn<Brand>[] {
  return [
    { key: 'name', header: 'Brand', cell: (row) => <span className="font-semibold text-on-surface">{row.name}</span> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'end',
      phone: 'footer',
      cell: (row) => (writable ? (
        <div className="flex items-center justify-end gap-space-xs">
          <Button size="sm" aria-label={`Rename brand ${row.name}`} onClick={() => open({ kind: 'brand', brand: row })}>Rename</Button>
          <RowMenu label={`More actions for brand ${row.name}`} items={[
            { label: 'Delete brand', ariaLabel: `Delete brand ${row.name}`, icon: 'delete', destructive: true, onSelect: () => open({ kind: 'delete', title: `Delete brand ${row.name}`, consequence: `Deletes the brand ${row.name}. A brand that a role grant is scoped to cannot be deleted.`, path: `/v1/brands/${row.id}`, done: `Brand ${row.name} deleted.` }) },
          ]} />
        </div>
      ) : null),
    },
  ]
}

function calendarColumns(editable: Editable, open: (next: Open) => void): DataTableColumn<Calendar>[] {
  return [
    {
      key: 'name',
      header: 'Calendar',
      cell: (row) => (
        <div className="flex flex-col">
          <span className="font-semibold text-on-surface">{row.name}</span>
          <span className="font-caption text-caption text-secondary font-normal">{row.market.code} · {row.cadence === 'monthly' ? 'Monthly' : 'Weekly'} · cut-off in {row.cutoff_time_zone}</span>
        </div>
      ),
    },
    { key: 'periods', header: 'Periods', cell: (row) => `${row.periods.count} (${row.periods.open} open)` },
    // In the calendar's cut-off zone, as the periods drawer shows it: a local-midnight cut-off reads as midnight (BUG-054).
    { key: 'through', header: 'Generated through', cell: (row) => (row.periods.last_ends_at === null ? '—' : localBound(row.periods.last_ends_at, row.cutoff_time_zone)) },
    {
      key: 'actions',
      header: 'Actions',
      align: 'end',
      phone: 'footer',
      cell: (row) => {
        const items: RowMenuItem[] = editable(row.market.id)
          ? [
            { label: 'Extend', ariaLabel: `Extend calendar ${row.name}`, icon: 'event_upcoming', onSelect: () => open({ kind: 'extend', calendar: row }) },
            { label: 'Rename', ariaLabel: `Rename calendar ${row.name}`, icon: 'edit', onSelect: () => open({ kind: 'rename-calendar', calendar: row }) },
            { label: 'Delete', ariaLabel: `Delete calendar ${row.name}`, icon: 'delete', destructive: true, onSelect: () => open({ kind: 'delete', title: `Delete calendar ${row.name}`, consequence: `Deletes ${row.name} and its periods. Only a calendar whose periods are all open can be deleted.`, path: `/v1/calendars/${row.id}`, done: `Calendar ${row.name} deleted.` }) },
          ]
          : []
        return (
          <div className="flex items-center justify-end gap-space-xs">
            <Button size="sm" aria-label={`Periods of ${row.name}`} onClick={() => open({ kind: 'periods', calendar: row })}>Periods</Button>
            {items.length > 0 && <RowMenu label={`More actions for calendar ${row.name}`} items={items} />}
          </div>
        )
      },
    },
  ]
}

function rowsOf<T>(resource: Resource<readonly T[]>): readonly T[] {
  return resource.data ?? []
}

/** FR-TEN-002 Markets, brands and calendars (no Stitch file: sc_29 section cards + sc_28 tables, guidelines §9). */
export function MarketsPage() {
  const { me, can, readOnly } = useSession()
  const markets = useResource<readonly Market[]>('/v1/markets')
  const brands = useResource<readonly Brand[]>('/v1/brands')
  const calendars = useResource<readonly Calendar[]>('/v1/calendars')
  const tabs = [
    { id: 'markets', label: 'Markets', ...(markets.data === null ? {} : { count: markets.data.length }) },
    { id: 'brands', label: 'Brands', ...(brands.data === null ? {} : { count: brands.data.length }) },
    { id: 'calendars', label: 'Calendars', ...(calendars.data === null ? {} : { count: calendars.data.length }) },
  ]
  const [tab, selectTab] = useTabParam(tabs)
  const [open, setOpen] = useState<Open | null>(null)
  const failure = [markets.error, calendars.error].find(isNotAvailable)
  if (failure !== undefined) return <LoadFailure error={failure} onRetry={markets.reload} />
  const writable = can('settings.manage') && !readOnly
  // PLAN B1 2.2: a market's edits need it in scope; creating a market needs every market in scope.
  const scope = marketScope(me, 'settings.manage')
  const editable: Editable = (marketId) => writable && inScope(scope, marketId)
  const editableMarkets = rowsOf(markets).filter((market) => editable(market.id))
  const canAdd = { markets: writable && scope === 'all', brands: writable, calendars: editableMarkets.length > 0 }
  const launch = can('market.manage') || can('market.signoff')
  const close = () => setOpen(null)
  // Every change is a structure version and can change what the other tabs show (calendar counts, references).
  const saved = () => {
    setOpen(null)
    markets.reload()
    brands.reload()
    calendars.reload()
  }
  const selected = tab as keyof typeof ADD_LABELS
  return (
    <>
      <PageHeader
        title="Markets, brands and calendars"
        breadcrumbs={[{ label: 'Settings', href: '/settings' }, { label: 'Markets' }]}
        summary="Where you sell, under which brands, and the calendars whose periods results are calculated for. Every change asks for a reason and is saved as a new settings version; a new market goes live only through its launch checklist."
        actions={canAdd[selected]
          ? <Button variant="primary" icon="add" data-testid="primary-action" onClick={() => setOpen(selected === 'markets' ? { kind: 'market', market: null } : selected === 'brands' ? { kind: 'brand', brand: null } : { kind: 'calendar' })}>{ADD_LABELS[selected]}</Button>
          : undefined}
      />
      <div data-testid="card">
        <Tabs label="Markets, brands and calendars" idPrefix={ID_PREFIX} tabs={tabs} selected={tab} onSelect={selectTab} />
        <TabPanel idPrefix={ID_PREFIX} tabId={tab}>
          {selected === 'markets' && (
            <TableCard id="markets-title" icon="public" title="Markets" note="A market’s pack and currency change only while it is a draft. A draft shows how much of its launch checklist is done.">
              <DataTable bare caption="Markets" columns={marketColumns(editable, launch, setOpen)} rows={rowsOf(markets)} rowKey={(row) => row.id} loading={markets.loading} error={tableError(markets)}
                empty={{ title: 'No markets yet', description: 'A market is where you sell: it has a currency, a time zone and the languages of its participants. It starts as a draft and goes live through its launch checklist.', icon: 'public' }} />
            </TableCard>
          )}
          {selected === 'brands' && (
            <TableCard id="brands-title" icon="sell" title="Brands" note="Role grants can be scoped to a brand.">
              <DataTable bare caption="Brands" columns={brandColumns(writable, setOpen)} rows={rowsOf(brands)} rowKey={(row) => row.id} loading={brands.loading} error={tableError(brands)}
                empty={{ title: 'No brands yet', description: 'A brand groups what you sell. Add one to scope a role grant to it.', icon: 'sell' }} />
            </TableCard>
          )}
          {selected === 'calendars' && (
            <TableCard id="calendars-title" icon="calendar_month" title="Calendars" note="Each calendar cuts off at local midnight of its own time zone. Its timing never changes once created.">
              <DataTable bare caption="Calendars" columns={calendarColumns(editable, setOpen)} rows={rowsOf(calendars)} rowKey={(row) => row.id} loading={calendars.loading} error={tableError(calendars)}
                empty={{ title: 'No calendars yet', description: 'A calendar sets the periods results are calculated for. Add one to a market once it exists.', icon: 'calendar_month' }} />
            </TableCard>
          )}
        </TabPanel>
      </div>
      {open?.kind === 'market' && <MarketDialog market={open.market} onClose={close} onSaved={saved} />}
      {open?.kind === 'brand' && <BrandDialog brand={open.brand} onClose={close} onSaved={saved} />}
      {open?.kind === 'calendar' && <CalendarDialog markets={editableMarkets} onClose={close} onSaved={saved} />}
      {open?.kind === 'rename-calendar' && <RenameCalendarDialog calendar={open.calendar} onClose={close} onSaved={saved} />}
      {open?.kind === 'extend' && <ExtendDialog calendar={open.calendar} onClose={close} onSaved={saved} />}
      {open?.kind === 'periods' && <PeriodsDrawer calendar={open.calendar} onClose={close} />}
      {open?.kind === 'delete' && <DeleteDialog {...open} onClose={close} onDeleted={saved} />}
    </>
  )
}
