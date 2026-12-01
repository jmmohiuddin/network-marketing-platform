'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Button, FOCUS_RING } from '../../components/button'
import { DataTable, type DataTableColumn } from '../../components/data-table'
import { FiltersBar, type FilterChip } from '../../components/filters-bar'
import { Icon } from '../../components/icon'
import { Select, TextInput } from '../../components/form-field'
import { PageHeader } from '../../components/page-header'
import { StatusBadge } from '../../components/status-badge'
import { countLabel, formatDateIn } from '../../lib/format'
import { MARKETS_PATH, type Market } from '../../lib/markets'
import { useSession } from '../../lib/session'
import { useResource } from '../../lib/use-resource'
import { usePagedList, tableError } from '../admin/resource'
import { MONO } from '../admin/ui'
import { PARTICIPANT_TYPES_PATH, type ParticipantType } from '../admin/settings/types'
import { EnrolDialog } from './enrol-dialog'
import { participantBadge, typeLabel } from './format'
import { pageBar } from './ui'
import { PARTICIPANTS_PATH, type ParticipantRow } from './types'
import { useQueryParams } from './url'

/** "1 active", "2 positions, 1 active", "No position": the count that matters first (a position can be pending or ended). */
export function positionsText(positions: ParticipantRow['positions']): string {
  if (positions.count === 0) return 'No position'
  if (positions.count === positions.active) return positions.count === 1 ? '1 active' : `${positions.count} active`
  return `${countLabel(positions.count, 'position')}, ${positions.active} active`
}

const COLUMNS: readonly DataTableColumn<ParticipantRow>[] = [
  {
    // The whole row opens the record (rowHref), so this cell is plain text: the name, then the reference only when it differs.
    key: 'participant', header: 'Participant', cell: (row) => {
      const name = row.display_name ?? row.external_ref
      return (
        <span className="flex flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-space-xs">
            <span>{name}</span>
            {row.status === 'merged' && <StatusBadge {...participantBadge('merged')} />}
            {row.pseudonymised_at != null && <StatusBadge state="retired" label="Personal data erased" />}
          </span>
          <span className={`${MONO} font-normal text-secondary`}>
            {name === row.external_ref ? null : <>{row.external_ref}<span className="sm:hidden"> · </span></>}
            <span className="sm:hidden">{row.market.code}</span>
          </span>
        </span>
      )
    },
  },
  { key: 'type', header: 'Type', cell: (row) => (row.current_type === null ? 'No type today' : typeLabel(row.current_type)) },
  { key: 'market', header: 'Market', phone: 'hide', cell: (row) => <span className={MONO}>{row.market.code}</span> },
  { key: 'positions', header: 'Positions', cell: (row) => positionsText(row.positions) },
  { key: 'enrolled', header: 'Enrolled', cell: (row) => <span className="whitespace-nowrap">{formatDateIn(row.enrolled_at, undefined)}</span> },
]

interface Filters {
  readonly q: string
  readonly market_id: string
  readonly type_code: string
}

function ParticipantTable({ filters, filtered, onClear, action }: { readonly filters: Filters; readonly filtered: boolean; readonly onClear?: () => void; readonly action?: ReactNode }) {
  const list = usePagedList<ParticipantRow>(PARTICIPANTS_PATH, {
    q: filters.q || undefined, market_id: filters.market_id || undefined, type_code: filters.type_code || undefined,
  })
  return (
    <DataTable
      caption="Participants" columns={COLUMNS} rows={list.rows} rowKey={(row) => row.id} rowHref={(row) => `/people/${row.id}`} loading={list.loading}
      error={tableError(list)} pagination={pageBar(list)}
      empty={filtered
        ? { title: 'No participant matches these filters.', icon: 'search_off', description: 'Check the spelling, or search by the reference instead of the name.', action: onClear === undefined ? undefined : <Button onClick={onClear}>Clear search and filters</Button> }
        : { title: 'No participant is enrolled yet.', icon: 'group', description: 'Participants appear here once they are enrolled or migrated.', action }}
    />
  )
}

/**
 * People list (PLAN B2 5, no Stitch drawing: guidelines §9 with the sc_28 table and sc_30 filter console): search by
 * reference or name, market and type filters in the URL, and "Enrol participant" for participant.manage.
 */
export function PeopleList() {
  const { can, readOnly } = useSession()
  const router = useRouter()
  const [params, update] = useQueryParams()
  const filters: Filters = { q: params.get('q') ?? '', market_id: params.get('market') ?? '', type_code: params.get('type') ?? '' }
  const [search, setSearch] = useState(filters.q)
  const [enrolling, setEnrolling] = useState(false)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const markets = useResource<readonly Market[]>(MARKETS_PATH)
  const types = useResource<readonly ParticipantType[]>(PARTICIPANT_TYPES_PATH, { state: 'active' })
  const marketCode = markets.data?.find((market) => market.id === filters.market_id)?.code ?? filters.market_id
  const chips: FilterChip[] = [
    ...(filters.q === '' ? [] : [{ key: 'q', label: `Search: ${filters.q}`, onRemove: () => { setSearch(''); update({ q: null }) } }]),
    ...(filters.market_id === '' ? [] : [{ key: 'market', label: `Market: ${marketCode}`, onRemove: () => update({ market: null }) }]),
    ...(filters.type_code === '' ? [] : [{ key: 'type', label: `Type: ${filters.type_code}`, onRemove: () => update({ type: null }) }]),
  ]
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    update({ q: search.trim() })
  }
  const clearAll = () => { setSearch(''); update({ q: null, market: null, type: null }) }
  const enrol = can('participant.manage') && !readOnly
    ? <Button variant="primary" icon="person_add" data-testid="primary-action" onClick={() => setEnrolling(true)}>Enrol participant</Button>
    : undefined
  const narrowed = (filters.market_id === '' ? 0 : 1) + (filters.type_code === '' ? 0 : 1)
  // On a phone the name search stays in sight and market and type sit behind one button; from sm up all three show.
  const optional = optionsOpen ? '' : 'max-sm:hidden'
  return (
    <>
      <PageHeader title="People" summary="Find a participant by name or reference. Contact details stay masked." actions={enrol} />
      <FiltersBar label="Filter participants" chips={chips} onClear={clearAll}>
        <form role="search" className="md:col-span-2 flex items-end gap-space-xs" onSubmit={submit}>
          <div className="flex-1 min-w-0">
            <TextInput label="Name or reference" icon="search" type="search" maxLength={200} value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
          <Button type="submit">Search</Button>
        </form>
        <button type="button" aria-expanded={optionsOpen} onClick={() => setOptionsOpen((value) => !value)}
          className={`sm:hidden flex items-center justify-between min-h-11 px-space-sm rounded bg-surface-container font-body-md text-body-md font-medium text-on-surface ${FOCUS_RING}`}>
          <span className="inline-flex items-center gap-space-xs"><Icon name="filter_list" size={18} />Market and type{narrowed > 0 && ` (${narrowed})`}</span>
          <Icon name={optionsOpen ? 'expand_less' : 'expand_more'} size={18} />
        </button>
        <div className={optional}>
          <Select label="Market" value={filters.market_id} onChange={(event) => update({ market: event.target.value })}
            options={[{ value: '', label: 'All markets' }, ...(markets.data ?? []).map((market) => ({ value: market.id, label: market.code }))]} />
        </div>
        <div className={optional}>
          <Select label="Type" value={filters.type_code} onChange={(event) => update({ type: event.target.value })}
            options={[{ value: '', label: 'All types' }, ...(types.data ?? []).map((type) => ({ value: type.code, label: typeLabel(type) }))]} />
        </div>
      </FiltersBar>
      <ParticipantTable key={`${filters.q}|${filters.market_id}|${filters.type_code}`} filters={filters} filtered={chips.length > 0} onClear={clearAll} action={enrol} />
      {enrolling && <EnrolDialog markets={markets.data ?? []} types={types.data ?? []} onClose={() => setEnrolling(false)} onEnrolled={(id) => router.push(`/people/${id}`)} />}
    </>
  )
}
