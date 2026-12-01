'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { AdjustmentDialog } from './adjustment-dialog'
import { Button, LinkButton } from '../../components/button'
import { DataTable } from '../../components/data-table'
import { FiltersBar, type FilterChip } from '../../components/filters-bar'
import { Checkbox, Select } from '../../components/form-field'
import { PageHeader } from '../../components/page-header'
import { StatusBadge } from '../../components/status-badge'
import { NotAvailable, Skeleton } from '../../components/states'
import { TabPanel, Tabs } from '../../components/tabs'
import { formatDateIn } from '../../lib/format'
import { useSession } from '../../lib/session'
import { useResource, type Query } from '../../lib/use-resource'
import { shortId } from '../admin/format'
import { LoadFailure } from '../admin/page-states'
import { tableError, usePagedList } from '../admin/resource'
import { AttentionStrip } from './attention-strip'
import { casesSummary, caseTypeInfo, caseTypeLabel, dueText, openerText, readableTypes, reasonLabel, STATE_BADGES, STATE_LABELS, type CaseTypeInfo } from './format'
import { GrievanceDialog } from './grievance'
import { MarketLabel, useRefLabel } from './refs'
import type { DisputePreview } from './b5-effects'
import { referenceOf } from '../privacy/format'
import type { CaseCounts, CaseRecord, CaseState, WriteOffPreview } from './types'

const ID_PREFIX = 'cases'
const ALL = 'all'
/** ?state=all: every state, decided cases included. No ?state= at all is the default view (see CasesPage). */
const ALL_STATES = 'all'
const STATES: readonly CaseState[] = ['submitted', 'open', 'approved', 'rejected', 'withdrawn']
const STATE_OPTIONS = [...STATES.map((value) => ({ value: value as string, label: STATE_LABELS[value] })), { value: ALL_STATES, label: 'All states' }]
const FILTER_KEYS = ['state', 'assigned', 'overdue', 'subject_type', 'subject_id'] as const

const sumOf = (rows: readonly CaseCounts[], field: keyof Omit<CaseCounts, 'type'>) => rows.reduce((total, row) => total + row[field], 0)

const SUBJECT_KIND = 'font-caption text-caption text-secondary'
const sentenceCase = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

/**
 * Which position or participant the case is about (BUG-070), with its kind under it. A write-off names whose
 * receivable it is and a dispute the disputed position, from the case's preview (BUG-108: the detail's source); a
 * privacy request links to its SC-15 page.
 * shortcut: one GET per row (case rows carry only subject ids, PLAN B2 GET /v1/cases); add subject refs to the list to drop it.
 */
function SubjectCell({ row }: { readonly row: CaseRecord }) {
  const payee = row.type === 'write_off' ? (row.effect_preview as WriteOffPreview | null)?.payee : undefined
  const disputed = row.type === 'dispute' ? (row.effect_preview as DisputePreview | null)?.position : undefined
  const named = payee !== undefined || disputed !== undefined || row.type === 'privacy' || row.subject_type === 'market'
  const label = useRefLabel(named ? null : row.subject_type, named ? null : row.subject_id)
  if (row.type === 'privacy') {
    // relative: this link sits above the row's stretched link, which opens the case.
    return <Link className="relative text-primary font-semibold hover:underline" href={`/privacy/${row.subject_id}`}>Privacy request {referenceOf(row.subject_id)}</Link>
  }
  return (
    <div className="flex flex-col">
      <span className="font-data-mono-sm text-data-mono-sm">
        {row.subject_type === 'market' ? <MarketLabel id={row.subject_id} />
          : payee !== undefined ? `${payee.external_ref}${payee.display_name === null ? '' : ` · ${payee.display_name}`}` : disputed?.position_ref ?? label}
      </span>
      <span className={SUBJECT_KIND}>{payee !== undefined ? 'Clawback receivable' : disputed !== undefined ? 'Disputed line' : sentenceCase(row.subject_type.replace(/_/g, ' '))}</span>
    </div>
  )
}

/**
 * The first column names the case and is the row's link (DataTable rowHref): the type, then the short id, the day it
 * was opened and whose it is ("you" and "the system" tell something; "another user" does not, so it is left out).
 */
function openedNote(row: CaseRecord, myId: string): string {
  if (row.assigned_to === myId) return ' · assigned to you'
  const opener = openerText(row, myId)
  return opener === 'another user' ? '' : ` · opened by ${opener}`
}

function caseColumns(myId: string, now: number) {
  return [
    {
      key: 'case', header: 'Case', cell: (row: CaseRecord) => (
        <span className="flex flex-col">
          <span>{caseTypeLabel(row.type)}</span>{' '}
          <span className="font-data-mono-sm text-data-mono-sm text-secondary font-normal whitespace-nowrap">
            {shortId(row.id)} · {formatDateIn(row.created_at, undefined)}{openedNote(row, myId)}
          </span>
        </span>
      ),
    },
    { key: 'subject', header: 'Subject', cell: (row: CaseRecord) => <SubjectCell row={row} /> },
    { key: 'reason', header: 'Reason', cell: (row: CaseRecord) => reasonLabel(row.reason_code) },
    {
      key: 'due', header: 'Due', cell: (row: CaseRecord) => {
        const due = dueText(row, now)
        return due === null ? null : <span className={`whitespace-nowrap ${due.tone === 'danger' ? 'text-error font-semibold' : ''}`}>{due.text}</span>
      },
    },
    { key: 'state', header: 'State', cell: (row: CaseRecord) => <StatusBadge state={STATE_BADGES[row.state]} label={STATE_LABELS[row.state]} /> },
  ]
}

interface QueueEmpty {
  readonly title: string
  readonly description: string
  readonly icon: string
  readonly action?: ReactNode
}

function CaseQueue({ query, myId, empty }: { readonly query: Query; readonly myId: string; readonly empty: QueueEmpty }) {
  const list = usePagedList<CaseRecord>('/v1/cases', query)
  return (
    <DataTable
      caption="Case queue"
      columns={caseColumns(myId, Date.now())}
      rows={list.rows}
      rowKey={(row) => row.id}
      rowHref={(row) => `/cases/${row.id}`}
      loading={list.loading}
      error={tableError(list)}
      empty={empty}
      pagination={list.pagination}
      stackOnPhone
    />
  )
}

/**
 * SC-06 Cases (FR-CPL-001): a live summary, four figures that filter the queue, a tab per readable registered type (a
 * select on phones), filters in the URL, the queue. Someone who can decide a type opens on the cases waiting for a
 * decision; someone who only prepares opens on the cases still open. "All states" keeps the history one choice away.
 */
export function CasesPage() {
  const { me, can, readOnly } = useSession()
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const readable = readableTypes(can)
  const requested = params.get('type')
  const tab = readable.find((info) => info.type === requested)?.type ?? ALL
  const counts = useResource<CaseCounts[]>(readable.length === 0 ? null : '/v1/cases/counts')
  const subjectType = params.get('subject_type')
  const subjectId = params.get('subject_id')
  const subjectLabel = useRefLabel(subjectType, subjectId)
  const [adjusting, setAdjusting] = useState(false)
  const [recording, setRecording] = useState(false)
  if (readable.length === 0) return <NotAvailable />

  const update = (changes: Readonly<Record<string, string | null>>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === '') next.delete(key)
      else next.set(key, value)
    }
    const search = next.toString()
    router.replace(search === '' ? pathname : `${pathname}?${search}`)
  }
  const decides = readable.some((info) => can(info.decide))
  const defaultState: CaseState = decides ? 'submitted' : 'open'
  const requestedState = params.get('state')
  const chosenState: CaseState | typeof ALL_STATES | null = requestedState === ALL_STATES ? ALL_STATES : STATES.find((value) => value === requestedState) ?? null
  const state = chosenState ?? defaultState
  // The default view has no ?state=, so a link to /cases is the same page for everyone and the URL stays clean.
  const stateParam = (value: CaseState | typeof ALL_STATES): string | null => (value === defaultState ? null : value)
  const mine = params.get('assigned') === 'me'
  const overdue = params.get('overdue') === 'true'
  const clear = () => update(Object.fromEntries(FILTER_KEYS.map((key) => [key, null])))
  const tabCounts = (info: CaseTypeInfo | null) => {
    const rows = (counts.data ?? []).filter((row) => info === null || row.type === info.type)
    if (counts.data === null) return {}
    // attention: something in this tab is waiting for a decision this user can give.
    const needsMe = rows.some((row) => row.submitted > 0 && can(caseTypeInfo(row.type)?.decide ?? ''))
    return { count: sumOf(rows, 'open') + sumOf(rows, 'submitted'), countLabel: 'undecided', ...(needsMe ? { tone: 'attention' as const } : {}) }
  }
  const tabs = [{ id: ALL, label: 'All cases', ...tabCounts(null) }, ...readable.map((info) => ({ id: info.type, label: info.plural, ...tabCounts(info) }))]
  const chips: FilterChip[] = [
    ...(chosenState === null ? [] : [{ key: 'state', label: `State: ${chosenState === ALL_STATES ? 'All states' : STATE_LABELS[chosenState]}`, onRemove: () => update({ state: null }) }]),
    ...(mine ? [{ key: 'assigned', label: 'Assigned to me', onRemove: () => update({ assigned: null }) }] : []),
    ...(overdue ? [{ key: 'overdue', label: 'Overdue', onRemove: () => update({ overdue: null }) }] : []),
    ...(subjectId === null || subjectType === null ? [] : [{ key: 'subject', label: `Subject: ${subjectLabel ?? ''}`, onRemove: () => update({ subject_type: null, subject_id: null }) }]),
  ]
  const query: Query = {
    type: tab === ALL ? undefined : tab,
    state: state === ALL_STATES ? undefined : state,
    assigned_to: mine ? me.user.id : undefined,
    overdue: overdue ? 'true' : undefined,
    subject_type: subjectType ?? undefined,
    subject_id: subjectId ?? undefined,
  }
  const canFile = !readOnly && can('case.genealogy.create')
  const canAdjust = !readOnly && can('case.adjustment.create')
  const canRecord = !readOnly && can('case.grievance.create')
  // A primary only for someone who prepares: a person who decides cases came to decide, so the creating actions are secondary.
  const primary = decides ? null : canFile ? 'file' : canAdjust ? 'adjust' : canRecord ? 'record' : null
  const kpiCounts = counts.data === null ? null : counts.data.filter((row) => tab === ALL || row.type === tab)
  const figure = (field: keyof Omit<CaseCounts, 'type'>) => (kpiCounts === null ? null : String(sumOf(kpiCounts, field)))
  const overdueCount = kpiCounts === null ? 0 : sumOf(kpiCounts, 'overdue')
  // An overdue case is a submitted one, so the figure sets the state as well (an "open" view of overdue cases is always empty).
  const inQueue = (value: CaseState, extra: Readonly<Record<string, string | null>> = {}) => update({ state: stateParam(value), ...extra })
  const noMatch: QueueEmpty = { title: 'No cases match these filters', description: 'Change a filter, or clear them to see the queue again.', icon: 'filter_alt_off', action: <Button onClick={clear}>Clear filters</Button> }
  const queueEmpty: QueueEmpty = chips.length > 0
    ? noMatch
    : state === 'submitted'
      ? { title: 'Nothing is waiting for a decision', description: 'Cases submitted for a decision appear here. Choose All states to see the ones already decided.', icon: 'task_alt', action: <Button onClick={() => update({ state: ALL_STATES })}>Show all states</Button> }
      : state === 'open'
        ? {
          title: 'No open cases',
          description: 'A case is a change that needs a second person’s approval, for example a sponsor change, a manual adjustment or a privacy request. Cases you open stay here until you submit them.',
          icon: 'inbox',
        }
        : noMatch
  return (
    <>
      <PageHeader
        title="Cases"
        summary={counts.data !== null ? casesSummary(counts.data) : counts.error === null ? <Skeleton className="h-4 w-56 mt-1.5" /> : undefined}
        actions={(
          <>
            {can('case.duplicate.read') && <LinkButton href="/cases/duplicates" icon="group_remove">Duplicate investigation</LinkButton>}
            {(can('case.grievance.read') || can('register.read')) && <LinkButton href="/cases/registers" icon="menu_book">Registers</LinkButton>}
            {canRecord && <Button variant={primary === 'record' ? 'primary' : 'secondary'} icon="campaign" data-testid={primary === 'record' ? 'primary-action' : undefined} onClick={() => setRecording(true)}>Record grievance</Button>}
            {canAdjust && <Button variant={primary === 'adjust' ? 'primary' : 'secondary'} icon="exposure" data-testid={primary === 'adjust' ? 'primary-action' : undefined} onClick={() => setAdjusting(true)}>New adjustment</Button>}
            {canFile && <LinkButton variant={primary === 'file' ? 'primary' : 'secondary'} icon="add_circle" href="/cases/genealogy/new" data-testid={primary === 'file' ? 'primary-action' : undefined}>File genealogy case</LinkButton>}
          </>
        )}
      />
      {counts.error === null ? (
        <AttentionStrip label="Show the queue for" items={[
          {
            id: 'waiting', label: 'Waiting for decision', value: figure('submitted'), detail: 'A second person decides',
            pressed: state === 'submitted' && !overdue,
            onPress: () => (state === 'submitted' && !overdue ? update({ state: null, overdue: null }) : inQueue('submitted', { overdue: null })),
          },
          {
            id: 'overdue', label: 'Overdue', value: figure('overdue'), detail: 'Waiting past the due date', danger: overdueCount > 0,
            pressed: overdue,
            onPress: () => (overdue ? update({ overdue: null }) : inQueue('submitted', { overdue: 'true' })),
          },
          {
            id: 'open', label: 'Open', value: figure('open'), detail: 'Being prepared',
            pressed: state === 'open' && !overdue,
            onPress: () => (state === 'open' && !overdue ? update({ state: null, overdue: null }) : inQueue('open', { overdue: null })),
          },
          { id: 'decided', label: 'Decided in 30 days', value: figure('decided_30d'), detail: 'Approved or rejected' },
        ]} />
      ) : <LoadFailure error={counts.error} onRetry={counts.reload} section />}
      <div>
        <Tabs label="Case types" idPrefix={ID_PREFIX} tabs={tabs} selected={tab} onSelect={(id) => update({ type: id === ALL ? null : id })} phoneSelect />
        <TabPanel idPrefix={ID_PREFIX} tabId={tab}>
          <div className="flex flex-col gap-space-md">
            {/* BUG-107: the queue can list decided cases too, so the badges say what they count. */}
            <p className="font-caption text-caption text-secondary max-sm:hidden">Counts on the tabs are undecided cases: open, or waiting for a decision.</p>
            <FiltersBar label="Filter cases" chips={chips} onClear={clear} collapseOnPhone>
              <Select label="State" value={state} options={STATE_OPTIONS} onChange={(event) => update({ state: stateParam(event.target.value as CaseState | typeof ALL_STATES) })} />
              {/* The checkbox at 24 px with a 44 px row (WCAG 2.5.8): the shared one is 20 px. */}
              <Checkbox label="Assigned to me" className="min-h-11 items-center [&_input]:h-6 [&_input]:w-6 [&_input]:mt-0" checked={mine} onChange={(event) => update({ assigned: event.target.checked ? 'me' : null })} />
            </FiltersBar>
            <CaseQueue key={JSON.stringify(query)} query={query} myId={me.user.id} empty={queueEmpty} />
          </div>
        </TabPanel>
      </div>
      {adjusting && <AdjustmentDialog onClose={() => setAdjusting(false)} />}
      {recording && <GrievanceDialog onClose={() => setRecording(false)} />}
    </>
  )
}
