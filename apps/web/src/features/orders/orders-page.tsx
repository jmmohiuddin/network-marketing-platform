'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Button, FOCUS_RING, LinkButton } from '../../components/button'
import { DataTable, type DataTableColumn } from '../../components/data-table'
import { FilterChips, FiltersBar, type FilterChip } from '../../components/filters-bar'
import { Checkbox, Select, TextInput } from '../../components/form-field'
import { Icon } from '../../components/icon'
import { InspectorLayout, InspectorPanel } from '../../components/inspector-panel'
import { PageHeader } from '../../components/page-header'
import { SegmentedControl } from '../../components/segmented-control'
import { StatusBadge } from '../../components/status-badge'
import { NotAvailable } from '../../components/states'
import { TabPanel, Tabs } from '../../components/tabs'
import { countLabel, formatDateIn } from '../../lib/format'
import { marketName, MARKETS_PATH, type Market } from '../../lib/markets'
import { useSession } from '../../lib/session'
import { useMediaQuery } from '../../lib/use-media-query'
import { useResource, type Query, type Resource } from '../../lib/use-resource'
import { isUuid, shortId } from '../admin/format'
import { LoadFailure } from '../admin/page-states'
import { tableError, usePagedList } from '../admin/resource'
import { ExceptionsTab } from './exceptions-tab'
import { ATTRIBUTION_LABELS, moneyText, PURPOSE_LABELS, sourceText, timeText, volumesText } from './format'
import { OrderBody, useConnectorNames, useMinorUnits, useOrder } from './order-inspector'
import type { OrderListRow, OrderSummary } from './types'
import { VolumesTab } from './volumes-tab'
import { ColumnChooser, ListExport, type ColumnOption } from '../views/list-tools'
import { SavedViewsBar, type SavedView } from '../views/saved-views'
import { pageBar } from '../people/ui'

const ID_PREFIX = 'orders'
const FILTERS = ['market_id', 'source_system', 'purpose', 'flag', 'late', 'from', 'to', 'buyer_id', 'attributed_position_id'] as const
type Filter = (typeof FILTERS)[number]
type Filters = Readonly<Record<Filter, string>>
/** URL keys of the list's state: an opening without any of them gets the user's default view (a shared ?order= link keeps its inspector). */
const LIST_PARAMS = [...FILTERS, 'order', 'sort', 'columns', 'view'] as const

/** PLAN B6 2.5 order sorts, as GET /v1/orders and the export take them. */
const SORT_OPTIONS = [
  { value: 'credited_at_desc', label: 'Credited, newest first' },
  { value: 'credited_at_asc', label: 'Credited, oldest first' },
  { value: 'amount_desc', label: 'Amount, high to low' },
  { value: 'amount_asc', label: 'Amount, low to high' },
] as const
const DEFAULT_SORT = SORT_OPTIONS[0].value
/** The registry's order columns (PLAN B6 2.5), in its order; the order itself is always shown, as the row's link. */
const COLUMN_OPTIONS: readonly ColumnOption[] = [
  { key: 'source_order_id', label: 'Order', required: true }, { key: 'ordered_at', label: 'Ordered' }, { key: 'credited_at', label: 'Credited' },
  { key: 'market', label: 'Market' }, { key: 'buyer_ref', label: 'Buyer' }, { key: 'buyer_type', label: 'Buyer type' }, { key: 'purpose', label: 'Purpose' },
  { key: 'attributed_position_ref', label: 'Attributed to' }, { key: 'amount', label: 'Amount and volume' }, { key: 'tax', label: 'Tax' },
  { key: 'currency', label: 'Currency' }, { key: 'period', label: 'Period' }, { key: 'late', label: 'Status' }, { key: 'flags', label: 'Flags' },
]
// Five columns that answer "which order, whose, when, how much, anything wrong"; the column chooser keeps all fourteen.
const DEFAULT_COLUMNS = ['source_order_id', 'buyer_ref', 'credited_at', 'amount', 'flags']
const DENSITY_OPTIONS = [{ value: 'compact', label: 'Compact' }, { value: 'comfortable', label: 'Comfortable' }]

/** The columns of ?columns= that the registry knows, the order first; the default set when none is valid. */
function columnsOf(param: string | null): readonly string[] {
  const chosen = COLUMN_OPTIONS.map((option) => option.key).filter((key) => (param ?? '').split(',').includes(key))
  return chosen.length === 0 ? DEFAULT_COLUMNS : chosen.includes('source_order_id') ? chosen : ['source_order_id', ...chosen]
}

/** The local day (YYYY-MM-DD) of an instant, moved by days: the inverse of dayStart for a saved view's from/to. */
function dayOf(value: unknown, plusDays = 0): string | null {
  if (typeof value !== 'string') return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  date.setDate(date.getDate() + plusDays)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null)

/** The URL of a saved view: its API filters back as the filter form's values, its columns, sort and id. */
function viewParams(view: SavedView): Record<string, string | null> {
  const f = view.filters
  return {
    market_id: text(f.market_id), source_system: text(f.source_system), purpose: text(f.purpose), flag: text(f.flag),
    late: f.late === 'true' || f.late === true ? 'true' : null, from: dayOf(f.from), to: dayOf(f.to, -1),
    sort: view.sort, columns: view.columns.join(','), view: view.id, order: null,
  }
}

const PURPOSE_OPTIONS = [{ value: '', label: 'Any purpose' }, ...Object.entries(PURPOSE_LABELS).map(([value, label]) => ({ value, label }))]
const FLAG_OPTIONS = [{ value: '', label: 'Any' }, { value: 'purpose_missing', label: 'Purpose missing' }, { value: 'attribution_conflict', label: 'Attribution conflict' }]
const FILTER_LABELS: Readonly<Record<Filter, string>> = {
  market_id: 'Market', source_system: 'Source', purpose: 'Purpose', flag: 'Flag', late: 'Late', from: 'Credited from', to: 'Credited to',
  buyer_id: 'Buyer', attributed_position_id: 'Attributed to',
}
/** The filters that come from a link (a participant record, a position), not from the form: shown as chips only. */
const LINKED = ['buyer_id', 'attributed_position_id'] as const

/** A local calendar day as the instant it starts; `to` is exclusive, so the day after the chosen end. */
function dayStart(day: string, plusDays = 0): string | undefined {
  if (day === '') return undefined
  const date = new Date(`${day}T00:00`)
  date.setDate(date.getDate() + plusDays)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

function apiQuery(filters: Filters): Query {
  return {
    market_id: filters.market_id || undefined,
    source_system: filters.source_system || undefined,
    purpose: filters.purpose || undefined,
    flag: filters.flag || undefined,
    late: filters.late === 'true' ? 'true' : undefined,
    from: dayStart(filters.from),
    to: dayStart(filters.to, 1),
    // Ids go into the API query: anything but a UUID is ignored, never sent.
    buyer_id: isUuid(filters.buyer_id) ? filters.buyer_id : undefined,
    attributed_position_id: isUuid(filters.attributed_position_id) ? filters.attributed_position_id : undefined,
  }
}

/** The summary counts (GET /v1/orders/summary) the page needs: market and dates of the filters. */
function summaryQuery(query: Query): Query {
  return { market_id: query?.market_id, from: query?.from, to: query?.to }
}

/**
 * What needs the person, from GET /v1/orders/summary: only the counts above zero, each with the one step that deals
 * with it. Nothing is drawn when nothing needs anyone (the total is under the table). Keeps data-testid="kpis".
 */
function NeedsAttention({ summary, update, openTab }: {
  readonly summary: Resource<OrderSummary>
  readonly update: (changes: Readonly<Record<string, string | null>>) => void
  readonly openTab: (id: string) => void
}) {
  const { can } = useSession()
  const data = summary.data
  if (summary.error !== null) return <LoadFailure error={summary.error} onRetry={summary.reload} section />
  if (data === null) return null
  const step = 'min-h-8 max-sm:min-h-11'
  const items: { readonly key: string; readonly text: string; readonly action: ReactNode }[] = []
  const add = (condition: boolean, item: { readonly key: string; readonly text: string; readonly action: ReactNode }) => {
    if (condition) items.push(item)
  }
  add(data.held > 0, { key: 'held', text: `${countLabel(data.held, 'inbound event')} held`, action: <Button variant="tertiary" className={step} onClick={() => openTab('exceptions')}>Open the exception queue</Button> })
  add(data.late_pending > 0 && can('late.manage'), { key: 'late', text: `${countLabel(data.late_pending, 'late item')} pending`, action: <Link className={`${step} inline-flex items-center font-body-sm text-body-sm text-primary font-semibold hover:underline`} href="/periods/late">Open late transactions</Link> })
  add(data.attribution_conflict > 0, { key: 'conflict', text: countLabel(data.attribution_conflict, 'attribution conflict'), action: <Button variant="tertiary" className={step} onClick={() => update({ flag: 'attribution_conflict', order: null, view: null })}>Show them</Button> })
  add(data.purpose_missing > 0, { key: 'purpose', text: `${countLabel(data.purpose_missing, 'order')} without a purpose`, action: <Button variant="tertiary" className={step} onClick={() => update({ flag: 'purpose_missing', order: null, view: null })}>Show them</Button> })
  if (items.length === 0) return null
  return (
    <section aria-label="Needs attention" data-testid="kpis" className="flex flex-col gap-space-xs px-space-md py-space-sm rounded-lg border bg-amber-50 border-amber-300">
      <h2 className="flex items-center gap-space-xs font-section-heading text-section-heading text-amber-900"><Icon name="flag" size={18} />Needs attention</h2>
      <ul className="flex flex-col sm:flex-row sm:flex-wrap gap-x-space-lg gap-y-space-xxs">
        {items.map((item) => (
          <li key={item.key} className="flex flex-wrap items-center gap-x-space-xs font-body-md text-body-md text-on-surface">
            <span className="tabular-nums">{item.text}</span>
            {item.action}
          </li>
        ))}
      </ul>
    </section>
  )
}

function OrdersTable({ query, columns, density, selected, hrefOf, filtered, onClear }: {
  readonly filtered: boolean
  readonly onClear: () => void
  readonly query: Query
  readonly columns: readonly string[]
  readonly density: 'compact' | 'comfortable'
  readonly selected: string | null
  readonly hrefOf: (id: string) => string
}) {
  const { can } = useSession()
  const list = usePagedList<OrderListRow>('/v1/orders', query)
  const minorUnits = useMinorUnits()
  const connectorNames = useConnectorNames()
  const MONO = 'font-data-mono-sm text-data-mono-sm'
  const cells: Readonly<Record<string, DataTableColumn<OrderListRow>>> = {
    // The whole row opens the order (rowHref): this cell is plain text.
    source_order_id: {
      key: 'source_order_id', header: 'Order', cell: (row) => (
        <div className="flex flex-col">
          <span className={`${MONO} font-bold break-all`}>{row.source_order_id}</span>
          <span className="font-caption text-caption font-normal text-secondary break-all">{sourceText(row.source_system, connectorNames)} · {row.market.code}</span>
        </div>
      ),
    },
    ordered_at: { key: 'ordered_at', header: 'Ordered', cell: (row) => <span className={`${MONO} text-secondary`}>{formatDateIn(row.ordered_at, undefined)} {timeText(row.ordered_at)}</span> },
    credited_at: { key: 'credited_at', header: 'Credited', cell: (row) => <div className="flex flex-col max-sm:flex-row max-sm:gap-1"><span className="whitespace-nowrap">{formatDateIn(row.credited_at, undefined)}</span><span className="font-caption text-caption text-secondary">{timeText(row.credited_at)}</span></div> },
    market: { key: 'market', header: 'Market', cell: (row) => row.market.code },
    buyer_ref: { key: 'buyer_ref', header: 'Buyer', cell: (row) => <div className="flex flex-col max-sm:items-end"><span className="font-medium">{row.buyer.display_name ?? row.buyer.external_ref}</span>{row.buyer.display_name !== null && row.buyer.display_name !== row.buyer.external_ref && <span className="font-caption text-caption text-secondary">{row.buyer.external_ref}</span>}</div> },
    buyer_type: { key: 'buyer_type', header: 'Buyer type', cell: (row) => row.buyer_type.code },
    purpose: { key: 'purpose', header: 'Purpose', cell: (row) => (row.purpose_missing ? <StatusBadge state="under_review" label="Purpose missing" /> : PURPOSE_LABELS[row.purpose]) },
    attributed_position_ref: {
      key: 'attributed_position_ref', header: 'Attributed to', cell: (row) => (
        <div className="flex flex-col">
          <span className={MONO}>{row.attributed_position?.position_ref ?? '—'}</span>
          <span className="font-caption text-caption text-secondary">{row.attribution_source === null ? 'Not attributed' : ATTRIBUTION_LABELS[row.attribution_source]}</span>
        </div>
      ),
    },
    amount: {
      key: 'amount', header: 'Amount and volume', align: 'end', cell: (row) => (
        <div className="flex flex-col items-end">
          <span className={`${MONO} font-bold`}>{moneyText(row.amount_minor, row.currency, minorUnits.get(row.market.id))}</span>
          <span className="font-data-mono-sm text-[11px] text-tertiary font-semibold">{volumesText(row.volumes, minorUnits.get(row.market.id))}</span>
        </div>
      ),
    },
    tax: { key: 'tax', header: 'Tax', align: 'end', cell: (row) => <span className={MONO}>{moneyText(row.tax_minor, row.currency, minorUnits.get(row.market.id))}</span> },
    currency: { key: 'currency', header: 'Currency', cell: (row) => row.currency },
    period: { key: 'period', header: 'Period', cell: (row) => <span className={MONO}>{row.period_id === null ? '—' : shortId(row.period_id)}</span> },
    late: { key: 'late', header: 'Status', cell: (row) => (row.late ? <StatusBadge state="held" label="Late" /> : <StatusBadge state="committed" label="Recorded" />) },
    // One cell for everything that is wrong with the order; empty (and left out of the card) when nothing is.
    flags: {
      key: 'flags', header: 'Flags', cell: (row) => (!row.late && !row.purpose_missing && !row.attribution_conflict ? null : (
        <div className="flex flex-wrap gap-1 sm:justify-start max-sm:justify-end">
          {row.late && <StatusBadge state="held" label="Late" />}
          {row.purpose_missing && <StatusBadge state="under_review" label="Purpose missing" />}
          {row.attribution_conflict && <StatusBadge state="under_review" label="Conflict" />}
        </div>
      )),
    },
  }
  return (
    <DataTable
      caption="Orders"
      density={density}
      selectedKey={selected ?? undefined}
      columns={columns.flatMap((key) => cells[key] ?? [])}
      rows={list.rows}
      rowKey={(row) => row.id}
      loading={list.loading}
      error={tableError(list)}
      rowHref={(row) => hrefOf(row.id)} rowHrefScroll={false}
      empty={filtered
        ? { title: 'No orders match these filters.', icon: 'search_off', action: <Button onClick={onClear}>Clear filters</Button> }
        : { title: 'No orders yet.', icon: 'shopping_bag', description: 'Orders arrive from your connected stores and systems.', action: can('integration.read') ? <LinkButton href="/settings/integrations">Open integrations</LinkButton> : undefined }}
      pagination={pageBar(list)}
    />
  )
}

function OrdersTab({ filters, update, selected, opening, summary, openTab }: {
  readonly filters: Filters
  readonly update: (changes: Readonly<Record<string, string | null>>) => void
  readonly selected: string | null
  /** The page opened without list state in the URL: apply the user's default view. */
  readonly opening: boolean
  readonly summary: Resource<OrderSummary>
  readonly openTab: (id: string) => void
}) {
  const params = useSearchParams()
  const docked = useMediaQuery('(min-width: 1280px)')
  const [density, setDensity] = useState<'compact' | 'comfortable'>('compact')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const sort = SORT_OPTIONS.find((option) => option.value === params.get('sort'))?.value ?? DEFAULT_SORT
  const columns = columnsOf(params.get('columns'))
  const pathname = usePathname()
  const markets = useResource<Market[]>(MARKETS_PATH)
  const order = useOrder(selected)
  const connectorNames = useConnectorNames()
  const [draft, setDraft] = useState<Filters>(filters)
  const query = apiQuery(filters)
  const set = (key: Filter, value: string) => setDraft((current) => ({ ...current, [key]: value }))
  const apply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    update({ ...draft, order: null, view: null })
  }
  const marketLabel = (id: string) => markets.data?.find((market) => market.id === id)?.code ?? id
  const chipLabel = (key: Filter) => {
    const value = filters[key]
    if (key === 'market_id') return marketLabel(value)
    if (key === 'purpose') return PURPOSE_LABELS[value as keyof typeof PURPOSE_LABELS] ?? value
    if (key === 'late') return 'yes'
    if (key === 'buyer_id') return 'one participant'
    if (key === 'attributed_position_id') return 'one position'
    return value
  }
  const chips: FilterChip[] = FILTERS.filter((key) => filters[key] !== '').map((key) => ({
    key,
    label: `${FILTER_LABELS[key]}: ${chipLabel(key)}`,
    onRemove: () => {
      setDraft((current) => ({ ...current, [key]: '' }))
      update({ [key]: null, order: null, view: null })
    },
  }))
  const clearAll = () => {
    setDraft(Object.fromEntries(FILTERS.map((key) => [key, ''])) as Filters)
    update({ ...Object.fromEntries(FILTERS.map((key) => [key, null])), order: null, view: null })
  }
  const listQuery = { ...query, sort }
  // A saved view keeps the form's filters; the two linked ids are a look at one participant or position, not a view.
  const saved = Object.fromEntries(Object.entries(query ?? {}).filter(([key, value]) => value !== undefined && !(LINKED as readonly string[]).includes(key)))
  const hrefOf = (id: string) => {
    const next = new URLSearchParams(params)
    next.set('order', id)
    return `${pathname}?${next.toString()}`
  }
  const formCount = FILTERS.filter((key) => filters[key] !== '' && !(LINKED as readonly string[]).includes(key)).length
  const total = summary.data?.orders
  const scoped = filters.market_id !== '' || filters.from !== '' || filters.to !== ''
  const panelOpen = selected !== null
  return (
    <div className="flex flex-col gap-space-md">
      <NeedsAttention summary={summary} update={update} openTab={openTab} />
      <div className="flex flex-wrap items-end justify-between gap-space-sm">
        <div className="flex flex-wrap items-center gap-space-xs">
          <SavedViewsBar list="orders" current={{ filters: saved, columns, sort }} activeId={params.get('view')} applyDefault={opening}
            onApply={(view) => update(viewParams(view))} />
          <button type="button" aria-expanded={filtersOpen} aria-controls="orders-filters" onClick={() => setFiltersOpen((value) => !value)}
            className={`inline-flex items-center gap-space-xs h-8 max-sm:h-11 px-space-sm rounded bg-surface-container hover:bg-surface-container-high font-body-sm text-body-sm font-medium text-on-surface ${FOCUS_RING}`}>
            <Icon name="filter_list" size={16} />Filters{formCount > 0 && ` (${formCount})`}<Icon name={filtersOpen ? 'expand_less' : 'expand_more'} size={16} />
          </button>
        </div>
        <div className="flex flex-wrap items-end gap-space-xs max-sm:w-full">
          <div className="w-56 max-sm:w-auto max-sm:flex-1"><Select label="Sort" value={sort} options={SORT_OPTIONS} onChange={(event) => update({ sort: event.target.value, view: null, order: null })} /></div>
          <div className="max-sm:hidden"><ColumnChooser options={COLUMN_OPTIONS} selected={columns} onApply={(chosen) => update({ columns: chosen.join(','), view: null })} /></div>
          <div className="max-sm:hidden"><SegmentedControl label="Row density" options={DENSITY_OPTIONS} value={density} onChange={(value) => setDensity(value === 'comfortable' ? 'comfortable' : 'compact')} /></div>
          <ListExport label="Export orders" path="/v1/orders/export" query={{ ...listQuery, columns: columns.join(',') }} filename="orders.csv" />
        </div>
      </div>
      {filtersOpen && (
        <form id="orders-filters" onSubmit={apply} noValidate>
          <FiltersBar label="Filter orders" actions={<Button type="submit" icon="filter_list">Apply filters</Button>}>
            <Select label="Market" value={draft.market_id} options={[{ value: '', label: 'All markets' }, ...(markets.data ?? []).map((market) => ({ value: market.id, label: marketName(market) }))]} onChange={(event) => set('market_id', event.target.value)} />
            <TextInput label="Source system" value={draft.source_system} onChange={(event) => set('source_system', event.target.value)} />
            <Select label="Purpose" value={draft.purpose} options={PURPOSE_OPTIONS} onChange={(event) => set('purpose', event.target.value)} />
            <Select label="Flag" value={draft.flag} options={FLAG_OPTIONS} onChange={(event) => set('flag', event.target.value)} />
            <TextInput label="Credited from" type="date" value={draft.from} onChange={(event) => set('from', event.target.value)} />
            <TextInput label="Credited to" type="date" value={draft.to} onChange={(event) => set('to', event.target.value)} />
            <Checkbox label="Late orders only" checked={draft.late === 'true'} onChange={(event) => set('late', event.target.checked ? 'true' : '')} />
          </FiltersBar>
        </form>
      )}
      <FilterChips chips={chips} onClear={clearAll} />
      {total !== undefined && (
        <p className="font-caption text-caption text-secondary">{countLabel(total, 'order')} {scoped ? 'in the chosen market and dates' : 'in your markets'}</p>
      )}
      <InspectorLayout open={docked && panelOpen}
        inspector={(
          <InspectorPanel open={panelOpen} onClose={() => update({ order: null })} icon="manage_search"
            title={order.data === null ? 'Order' : `Order ${order.data.source_order_id}`}
            description={order.data === null ? undefined : `${sourceText(order.data.source_system, connectorNames)} · ${order.data.market.code}`}>
            <OrderBody order={order} />
          </InspectorPanel>
        )}>
        <OrdersTable key={JSON.stringify(listQuery)} query={listQuery} columns={columns} density={density} selected={selected} hrefOf={hrefOf} filtered={chips.length > 0} onClear={clearAll} />
      </InspectorLayout>
    </div>
  )
}

/** SC-31 Orders and returns (FR-ORD-001..005): ingested orders, the exception queue and product volumes; tab in ?tab=. */
export function OrdersPage() {
  const { can } = useSession()
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const readsOrders = can('order.read')
  const [opening, setOpening] = useState(() => !LIST_PARAMS.some((key) => params.has(key)))
  const filters = Object.fromEntries(FILTERS.map((key) => [key, params.get(key) ?? ''])) as Filters
  // One summary read for the page: the counts that need attention and the held count on the exception-queue tab.
  const summary = useResource<OrderSummary>(readsOrders ? '/v1/orders/summary' : null, summaryQuery(apiQuery(filters)))
  if (!readsOrders && !can('product.manage')) return <NotAvailable />
  const held = summary.data?.held ?? 0
  const tabs = [
    ...(readsOrders ? [{ id: 'orders', label: 'Orders' }] : []),
    { id: 'exceptions', label: 'Exception queue', ...(held > 0 ? { count: held, countLabel: 'held', tone: 'attention' as const } : {}) },
    { id: 'volumes', label: 'Product volumes' },
  ]
  const tab = tabs.find((candidate) => candidate.id === params.get('tab'))?.id ?? tabs[0]!.id
  const openTab = (id: string) => router.replace(`${pathname}?tab=${id}`, { scroll: false })
  const update = (changes: Readonly<Record<string, string | null>>) => {
    setOpening(false)
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === '') next.delete(key)
      else next.set(key, value)
    }
    const search = next.toString()
    router.replace(search === '' ? pathname : `${pathname}?${search}`, { scroll: false })
  }
  return (
    <>
      <PageHeader title="Orders and returns" summary="Orders as your stores and systems sent them, with buyer type, purpose and attribution. Corrections arrive as refunds, returns or chargebacks." />
      <div>
        <Tabs label="Orders" idPrefix={ID_PREFIX} tabs={tabs} selected={tab} onSelect={openTab} phoneSelect />
        <TabPanel idPrefix={ID_PREFIX} tabId={tab}>
          {tab === 'orders' && <OrdersTab key={JSON.stringify(filters)} filters={filters} update={update} selected={params.get('order')} opening={opening} summary={summary} openTab={openTab} />}
          {tab === 'exceptions' && <ExceptionsTab />}
          {tab === 'volumes' && <VolumesTab />}
        </TabPanel>
      </div>
    </>
  )
}
