'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { useApi } from '../../../components/api-provider'
import { Banner } from '../../../components/banner'
import { Button } from '../../../components/button'
import { Drawer } from '../../../components/drawer'
import { Icon } from '../../../components/icon'
import { PageHeader } from '../../../components/page-header'
import { StatusLine } from '../../../components/status-line'
import { DataTable, type DataTableColumn } from '../../../components/data-table'
import { errorMessage, isNotAvailable } from '../../../lib/messages'
import { useSession } from '../../../lib/session'
import { useResource } from '../../../lib/use-resource'
import { actorLabel, formatDateTime, personLabel, shortId } from '../format'
import { LoadFailure } from '../page-states'
import { tableError, usePagedList } from '../resource'
import type { AuditEvent, ChainVerification, UserView } from '../types'
import { CODE_BLOCK, MONO } from '../ui'
import { AuditFilterBar, filtersFrom, type ActorOption, type AuditFilters } from './audit-filters'
import { AuditExportDialog } from './export-dialog'

function objectLabel(event: AuditEvent): string {
  if (event.object_type === null) return '—'
  return event.object_id === null ? event.object_type : `${event.object_type} ${shortId(event.object_id)}`
}

// shortcut: names come from the first 200 users of the log's realm (GET /v1/users needs user.manage; vendor users
// read GET /v1/vendor-users) and the signed-in user; any other actor shows its kind and short id. Upgrade when audit
// events carry the actor's name (an API change: a reader without user.manage, such as a Compliance officer, sees ids).
const USER_PAGE_SIZE = 200
const NUMBER = new Intl.NumberFormat()
const TENANT_EVENTS_PATH = '/v1/audit-events'
const VENDOR_EVENTS_PATH = '/v1/vendor-audit-events'

/** Names of the users of the log's realm that the signed-in user may list; usersPath null: only their own. */
function useActorNames(usersPath: string | null): ReadonlyMap<string, string> {
  const { me } = useSession()
  const users = useResource<Pick<UserView, 'id' | 'email' | 'display_name'>[]>(usersPath, { limit: USER_PAGE_SIZE })
  return new Map([[me.user.id, personLabel(me.user)], ...(users.data ?? []).map((user) => [user.id, personLabel(user)] as const)])
}

function Json({ value }: { readonly value: unknown }) {
  return value === null || value === undefined ? <span className={MONO}>—</span> : <pre className={CODE_BLOCK}>{JSON.stringify(value, null, 2)}</pre>
}

/** sc_30 event inspector, as a Drawer: metadata grid, before/after side by side, chain hash in the proof box, links to related events. */
function EventDrawer({ event, names, filters, onFilter, onClose }: {
  readonly event: AuditEvent
  readonly names: ReadonlyMap<string, string>
  readonly filters: AuditFilters
  readonly onFilter: (next: AuditFilters) => void
  readonly onClose: () => void
}) {
  const rows: readonly { readonly label: string; readonly value: ReactNode }[] = [
    { label: 'Time', value: formatDateTime(event.occurred_at) },
    { label: 'Action', value: <span className={MONO}>{event.action}</span> },
    { label: 'Actor', value: <>{actorLabel(event, names)}{event.actor_id === null ? '' : <span className={`${MONO} block text-secondary`}>{event.actor_type} {event.actor_id}</span>}</> },
    { label: 'Object', value: <span className={`${MONO} break-all`}>{event.object_type ?? '—'}{event.object_id === null ? '' : ` ${event.object_id}`}</span> },
    { label: 'Support session', value: <span className={`${MONO} break-all`}>{event.support_session_id ?? '—'}</span> },
    { label: 'Reason', value: event.reason ?? '—' },
    { label: 'Request', value: <span className={`${MONO} break-all`}>{event.request_id ?? '—'}</span> },
  ]
  const related: readonly { readonly label: string; readonly filters: AuditFilters }[] = [
    ...(event.actor_id === null ? [] : [{ label: 'Show events of this actor', filters: { ...filters, actor_id: event.actor_id } }]),
    { label: 'Show events with this action', filters: { ...filters, action: event.action } },
    ...(event.object_type === null || event.object_id === null ? [] : [{ label: 'Show events of this object', filters: { ...filters, object_type: event.object_type, object_id: event.object_id } }]),
  ]
  return (
    <Drawer open onClose={onClose} title={`Audit event ${event.seq}`} description={event.action} icon="history_edu" width="lg">
      <dl className="p-space-sm rounded bg-surface-container-low flex flex-col gap-space-xs">
        {rows.map((row) => (
          <div key={row.label} className="grid grid-cols-1 sm:grid-cols-[10rem_1fr] gap-x-space-md">
            <dt className="text-secondary">{row.label}</dt>
            <dd className="text-on-surface min-w-0">{row.value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-space-xs">
        {related.map((item) => <Button key={item.label} icon="filter_alt" onClick={() => onFilter(item.filters)}>{item.label}</Button>)}
      </div>
      <section aria-labelledby="event-change" className="flex flex-col gap-space-xs">
        <h3 id="event-change" className="font-caption text-caption text-secondary uppercase tracking-wider font-semibold">Before and after</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-space-sm">
          <div className="flex flex-col gap-1"><span className="font-caption text-caption text-secondary">Before</span><Json value={event.before} /></div>
          <div className="flex flex-col gap-1"><span className="font-caption text-caption text-secondary">After</span><Json value={event.after} /></div>
        </div>
      </section>
      <section aria-labelledby="event-proof" className="p-space-sm rounded bg-surface-container-low flex flex-col gap-space-xs">
        <h3 id="event-proof" className="font-caption text-caption text-secondary uppercase tracking-wider font-semibold">Chain hash</h3>
        <span className={`${MONO} text-primary break-all`}>{event.hash ?? '—'}</span>
      </section>
    </Drawer>
  )
}

/** Clicking applies the filter; once it is applied the chip is just a label. */
function ActionChip({ action, applied, onPick }: { readonly action: string; readonly applied: boolean; readonly onPick: () => void }) {
  const look = 'inline-flex items-center min-h-6 bg-surface-variant text-on-surface font-data-mono-sm text-[11px] px-1.5 py-0.5 rounded font-semibold'
  if (applied) return <span className={look}>{action}</span>
  return (
    <button type="button" aria-label={`Filter by action ${action}`} onClick={onPick}
      className={`${look} hover:bg-surface-container-high focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary`}>
      {action}
    </button>
  )
}

function EventsTable({ path, filters, names, opened, onOpen, onFilter, onActions }: {
  readonly path: string
  readonly filters: AuditFilters
  readonly names: ReadonlyMap<string, string>
  /** Sequence number of the event open in the drawer (from the URL), or null. */
  readonly opened: string | null
  readonly onOpen: (seq: string | null) => void
  readonly onFilter: (next: AuditFilters) => void
  /** The action names of the events loaded, for the Action field's suggestions. */
  readonly onActions: (actions: readonly string[]) => void
}) {
  const events = usePagedList<AuditEvent>(path, filters)
  useEffect(() => {
    onActions(events.rows.map((event) => event.action))
  }, [events.rows, onActions])
  if (isNotAvailable(events.error)) return <LoadFailure error={events.error} onRetry={events.reload} section />
  const openedEvent = opened === null ? undefined : events.rows.find((event) => event.seq === opened)
  const columns: readonly DataTableColumn<AuditEvent>[] = [
    {
      key: 'event',
      header: 'Time',
      cell: (event) => (
        <div className="flex flex-wrap items-center gap-x-space-xs">
          <Button variant="tertiary" size="sm" className="font-data-mono-sm" aria-label={`Open event ${event.seq}, ${event.action}`} onClick={() => onOpen(event.seq)}>#{event.seq}</Button>
          <span className={`${MONO} text-on-surface-variant font-normal whitespace-nowrap`}>{formatDateTime(event.occurred_at)}</span>
        </div>
      ),
    },
    {
      key: 'actor',
      header: 'Who',
      cell: (event) => (event.actor_id === null || names.has(event.actor_id)
        ? actorLabel(event, names)
        : <span className={`${MONO} text-on-surface-variant`} title="This person is not in the list you may read; the ID is in the event.">{actorLabel(event, names)}</span>),
    },
    { key: 'action', header: 'Action', cell: (event) => <ActionChip action={event.action} applied={filters.action === event.action} onPick={() => onFilter({ ...filters, action: event.action })} /> },
    { key: 'object', header: 'Target', cell: (event) => <span className={`${MONO} text-on-surface`}>{objectLabel(event)}</span> },
  ]
  const filtered = Object.keys(filters).length > 0
  return (
    <section aria-labelledby="event-sequence" data-testid="card" className="bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden flex flex-col">
      <div className="px-space-md py-space-sm bg-surface-container-low flex flex-wrap items-center justify-between gap-space-sm">
        <div className="flex items-center gap-space-xs">
          <Icon name="view_timeline" size={18} className="text-primary" />
          <h2 id="event-sequence" className="font-section-heading text-section-heading text-on-surface">Event sequence</h2>
        </div>
        <span className={`${MONO} text-on-surface-variant`}>Newest first. Events are never changed or deleted.</span>
      </div>
    <DataTable
      bare
      caption={filtered ? 'Events matching the filters, newest first' : 'All events, newest first'}
      columns={columns}
      rows={events.rows}
      rowKey={(event) => event.seq}
      loading={events.loading}
      error={tableError(events)}
      empty={{ title: filtered ? 'No events match these filters. Clear the filters to see every event.' : 'No events recorded yet.' }}
      pagination={events.pagination}
    />
    {/* No route reads one event by number: a shared link opens it only while it is among the rows loaded here. */}
    {opened !== null && openedEvent === undefined && !events.loading && events.error === null && (
      <Banner tone="info" title={`Event ${opened} is not in this list`} action={<Button variant="tertiary" onClick={() => onOpen(null)}>Dismiss</Button>}>
        It is not among the events loaded for these filters. Narrow the filters (for example by time) to find it.
      </Banner>
    )}
    {openedEvent !== undefined && <EventDrawer event={openedEvent} names={names} filters={filters} onFilter={onFilter} onClose={() => onOpen(null)} />}
    </section>
  )
}

/** The verification line: not run yet (with the button), or its result in one banner (with a way to run it again). */
function Verification({ chain, verifying, onVerify }: { readonly chain: { result?: ChainVerification; error?: string } | null; readonly verifying: boolean; readonly onVerify: () => void }) {
  if (chain?.error !== undefined) {
    return <Banner tone="danger" title="The chain could not be verified" action={<Button loading={verifying} onClick={onVerify}>Try again</Button>}>{chain.error}</Banner>
  }
  const result = chain?.result
  if (result === undefined) {
    return (
      <StatusLine icon="lock" action={<Button icon="sync" loading={verifying} onClick={onVerify}>Verify audit chain</Button>}>
        Chain not verified in this view. Run the verification to check every event.
      </StatusLine>
    )
  }
  const again = <Button loading={verifying} onClick={onVerify}>Verify again</Button>
  const checked = `${NUMBER.format(BigInt(result.events))} events checked at ${formatDateTime(result.verified_at)}.`
  if (result.intact && result.events === '0') return <Banner tone="info" title="Nothing to verify yet" action={again}>No events have been recorded.</Banner>
  if (result.intact) return <Banner tone="success" title="The audit chain is intact" action={again}>{checked} No event was changed or removed.</Banner>
  return (
    <Banner tone="danger" title="The audit chain is broken" action={again}>
      The chain breaks at event {result.first_broken_seq}: that event or one before it was changed or removed. {checked} Tell your security contact and your vendor now.
    </Banner>
  )
}

const EVENT_PARAM = 'event'

/** Filters in the URL, the events matching them and the event opened from the list: one audit log's search. */
function EventSearch({ path, usersPath }: { readonly path: string; readonly usersPath: string | null }) {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const filters = filtersFrom(params)
  const filterKey = JSON.stringify(filters)
  // The open event lives in the URL (?event=<seq>, guidelines 6.1 step 5) so a reload or a shared link reopens it;
  // the state mirrors it so the drawer opens at once (BUG-039).
  const [opened, setOpened] = useState<string | null>(params.get(EVENT_PARAM))
  const [actions, setActions] = useState<ReadonlySet<string>>(new Set())
  const names = useActorNames(usersPath)
  const people: readonly ActorOption[] = [...names].map(([id, label]) => ({ id, label })).sort((left, right) => left.label.localeCompare(right.label))
  function show(next: AuditFilters, event: string | null) {
    const search = new URLSearchParams({ ...next, ...(event === null ? {} : { [EVENT_PARAM]: event }) } as Record<string, string>).toString()
    router.replace(search === '' ? pathname : `${pathname}?${search}`)
  }
  function open(seq: string | null) {
    setOpened(seq)
    show(filters, seq)
  }
  function apply(next: AuditFilters) {
    setOpened(null)
    show(next, null)
  }
  const remember = (seen: readonly string[]) => setActions((known) => (seen.every((action) => known.has(action)) ? known : new Set([...known, ...seen])))
  return (
    <>
      <AuditFilterBar key={`filters ${filterKey}`} applied={filters} onApply={apply} people={people} actions={[...actions].sort()} />
      <EventsTable key={`events ${filterKey}`} path={path} filters={filters} names={names} opened={opened} onOpen={open} onFilter={apply} onActions={remember} />
    </>
  )
}

/** SC-30 Audit log (FR-AUD-001/002, API-09): search, open an event, export within the row cap, verify the chain. */
export function AuditPage() {
  const { can, readOnly } = useSession()
  const api = useApi()
  const filters = filtersFrom(useSearchParams())
  const [exporting, setExporting] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [chain, setChain] = useState<{ result?: ChainVerification; error?: string } | null>(null)
  async function verify() {
    setVerifying(true)
    try {
      const { data } = await api.get<ChainVerification>('/v1/audit-chain/verification')
      setChain({ result: data })
    } catch (error) {
      setChain({ error: errorMessage(error) })
    } finally {
      setVerifying(false)
    }
  }
  return (
    <>
      <PageHeader
        title="Audit log"
        summary="Every security- and data-relevant action, append-only and hash-chained."
        actions={!readOnly && can('export') ? <Button icon="download" onClick={() => setExporting(true)}>Export events</Button> : undefined}
      />
      <Verification chain={chain} verifying={verifying} onVerify={verify} />
      <EventSearch path={TENANT_EVENTS_PATH} usersPath={can('user.manage') ? '/v1/users' : null} />
      {exporting && <AuditExportDialog filters={filters} onClose={() => setExporting(false)} />}
    </>
  )
}

/**
 * Vendor audit log (BUG-012, FR-OPS-001, E-ADR-06): every vendor action and refused vendor access, from
 * GET /v1/vendor-audit-events, searched like the tenant's log. Actors are named from the vendor users.
 */
export function VendorAuditPage() {
  return (
    <>
      <PageHeader
        title="Vendor audit log"
        summary="Every action of vendor users: provisioning, approvals, support sessions and refused access to tenant data. Append-only and hash-chained."
      />
      <EventSearch path={VENDOR_EVENTS_PATH} usersPath="/v1/vendor-users" />
    </>
  )
}
