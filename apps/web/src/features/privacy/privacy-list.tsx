'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { useApi } from '../../components/api-provider'
import { Button } from '../../components/button'
import { DataTable, type DataTableColumn } from '../../components/data-table'
import { FiltersBar, type FilterChip } from '../../components/filters-bar'
import { Select, TextInput } from '../../components/form-field'
import { PageHeader } from '../../components/page-header'
import { NotAvailable, Skeleton } from '../../components/states'
import { StatusBadge } from '../../components/status-badge'
import { useToast } from '../../components/toast'
import { formatDateTime } from '../../lib/format'
import { useSession } from '../../lib/session'
import { useResource, type Query } from '../../lib/use-resource'
import { emailError, requiredError } from '../../lib/validation'
import { FormDialog, TextAreaField } from '../admin/form-dialog'
import { tableError, usePagedList } from '../admin/resource'
import { AttentionStrip } from '../cases/attention-strip'
import { CHANNEL_LABELS, deadlineOf, referenceOf, REQUEST_TYPES, STATE_BADGES, STATE_LABELS, TYPE_HELP, TYPE_LABELS, type Deadline } from './format'
import { PRIVACY_REQUESTS_PATH, type PrivacyRequestDetail, type PrivacyRequestRow, type RequestState, type RequestType } from './types'

const MONO = 'font-data-mono-sm text-data-mono-sm'
/** The API's page limit: the figures count open requests from one page of each state. */
const KPI_LIMIT = 200
const FILTER_KEYS = ['state', 'type', 'overdue'] as const
const STATES = Object.keys(STATE_LABELS) as RequestState[]

const DEADLINE_CLASS: Readonly<Record<Deadline['tone'], string>> = {
  neutral: 'text-on-surface-variant',
  warning: 'text-amber-900 font-semibold',
  danger: 'text-error font-semibold',
}

/** The deadline in words: "n days left", "Overdue by n days", "Set when the identity is verified" (C-B5-4). Body text, not code. */
export function DeadlineText({ deadline }: { readonly deadline: Deadline }) {
  return <span className={DEADLINE_CLASS[deadline.tone]}>{deadline.text}</span>
}

/** privacy.policy escalate_before_days, or null while unset or unreadable. */
export function useEscalateDays(): number | null {
  const policy = useResource<{ readonly value: { readonly escalate_before_days: number } | null }>('/v1/settings/privacy.policy')
  return policy.data?.value?.escalate_before_days ?? null
}

function columns(now: number, escalateDays: number | null): readonly DataTableColumn<PrivacyRequestRow>[] {
  return [
    {
      key: 'request', header: 'Request', cell: (row) => (
        <span className="flex flex-col">
          <span>{TYPE_LABELS[row.type]}</span>{' '}
          <span className={`${MONO} text-secondary font-normal`}>{referenceOf(row.id)}</span>
        </span>
      ),
    },
    { key: 'channel', header: 'Channel', cell: (row) => CHANNEL_LABELS[row.channel] },
    { key: 'subject', header: 'Member', cell: (row) => (row.subject === null ? <span className="text-secondary">Not verified yet</span> : <span className={MONO}>{row.subject.external_ref}</span>) },
    { key: 'received', header: 'Received', cell: (row) => <span className="whitespace-nowrap">{formatDateTime(row.received_at)}</span> },
    { key: 'deadline', header: 'Deadline', cell: (row) => <DeadlineText deadline={deadlineOf(row, now, escalateDays)} /> },
    { key: 'state', header: 'State', cell: (row) => <StatusBadge state={STATE_BADGES[row.state]} label={STATE_LABELS[row.state]} /> },
  ]
}

const RECORD_IDS = { type: 'record-type', name: 'record-name', email: 'record-email', ref: 'record-ref', details: 'record-details', via: 'record-via' } as const

/** POST /v1/privacy-requests (step-up via ApiProvider): a request the DPO received by mail or phone (D-B5-16 staff channel). */
function RecordRequestDialog({ onClose }: { readonly onClose: () => void }) {
  const api = useApi()
  const router = useRouter()
  const toast = useToast()
  const [values, setValues] = useState({ type: '', name: '', email: '', ref: '', details: '', via: '' })
  const [errors, setErrors] = useState<Readonly<Record<string, string | null>>>({})
  const set = (field: keyof typeof values) => (value: string) => setValues((current) => ({ ...current, [field]: value }))
  const optional = (value: string) => (value.trim() === '' ? undefined : value.trim())
  function submit(idempotencyKey: string) {
    const found = {
      [RECORD_IDS.type]: values.type === '' ? 'Choose the request type.' : null,
      [RECORD_IDS.email]: values.email.trim() === '' ? null : emailError(values.email),
      [RECORD_IDS.details]: values.type === 'correction' ? requiredError('what should be corrected', values.details) : null,
      [RECORD_IDS.via]: requiredError('how the request was received', values.via),
    }
    setErrors(found)
    const items = Object.entries(found).flatMap(([fieldId, message]) => (message === null ? [] : [{ fieldId, message }]))
    if (items.length > 0) return { items }
    return {
      items: [],
      fieldIds: { type: RECORD_IDS.type, full_name: RECORD_IDS.name, email: RECORD_IDS.email, participant_ref: RECORD_IDS.ref, details: RECORD_IDS.details, received_via: RECORD_IDS.via },
      send: async () => {
        const body = {
          type: values.type, full_name: optional(values.name), email: optional(values.email), participant_ref: optional(values.ref),
          details: optional(values.details), received_via: values.via.trim(),
        }
        const { data } = await api.post<PrivacyRequestDetail>(PRIVACY_REQUESTS_PATH, body, { idempotencyKey })
        toast({ message: 'Request recorded. Verify the requester’s identity next.' })
        router.push(`/privacy/${data.id}`)
      },
    }
  }
  return (
    <FormDialog title="Record a privacy request" size="lg" submitLabel="Record request" onClose={onClose} onSubmit={submit}>
      <p>A request that reached you by mail, phone or in person. It opens a privacy case; verify the identity before submitting it.</p>
      <Select id={RECORD_IDS.type} label="Request type" placeholder="Choose a type" value={values.type} error={errors[RECORD_IDS.type]}
        options={REQUEST_TYPES.map((type) => ({ value: type, label: `${TYPE_LABELS[type]}: ${TYPE_HELP[type]}` }))} onChange={(event) => set('type')(event.target.value)} />
      <TextInput id={RECORD_IDS.name} label="Requester’s name" optional value={values.name} onChange={(event) => set('name')(event.target.value)} maxLength={200} />
      <TextInput id={RECORD_IDS.email} label="Requester’s email address" type="email" optional value={values.email} error={errors[RECORD_IDS.email]} onChange={(event) => set('email')(event.target.value)} />
      <TextInput id={RECORD_IDS.ref} label="Member reference" optional helper="Names the market of the request; without it only DPOs for all markets see it." value={values.ref} onChange={(event) => set('ref')(event.target.value)} maxLength={100} />
      <TextAreaField id={RECORD_IDS.details} label="Details" optional={values.type !== 'correction'} maxLength={2000} value={values.details} error={errors[RECORD_IDS.details]} onChange={set('details')} />
      <TextInput id={RECORD_IDS.via} label="Received via" helper="For example: letter of 12 November, phone call." value={values.via} error={errors[RECORD_IDS.via]} onChange={(event) => set('via')(event.target.value)} maxLength={200} />
    </FormDialog>
  )
}

interface QueueEmpty {
  readonly title: string
  readonly description: string
  readonly icon: string
  readonly action?: ReactNode
}

function RequestTable({ query, now, escalateDays, empty }: { readonly query: Query; readonly now: number; readonly escalateDays: number | null; readonly empty: QueueEmpty }) {
  const list = usePagedList<PrivacyRequestRow>(PRIVACY_REQUESTS_PATH, query)
  return (
    <DataTable caption="Privacy requests" columns={columns(now, escalateDays)} rows={list.rows} rowKey={(row) => row.id} rowHref={(row) => `/privacy/${row.id}`}
      loading={list.loading} error={tableError(list)} empty={empty} pagination={list.pagination} stackOnPhone />
  )
}

const plural = (count: number, one: string, many: string): string => (count === 1 ? one : many)

/** The sentence under the title, from the counts of the figures: what needs the DPO now. */
export function privacySummary(counts: { readonly notVerified: number; readonly overdue: number; readonly soon: number; readonly open: number }, more: boolean): string {
  const n = (count: number) => `${count}${more ? '+' : ''}`
  const parts = [
    ...(counts.notVerified > 0 ? [`${n(counts.notVerified)} ${plural(counts.notVerified, 'needs', 'need')} identity verification`] : []),
    ...(counts.overdue > 0 ? [`${n(counts.overdue)} overdue`] : []),
    ...(counts.soon > 0 ? [`${n(counts.soon)} due soon`] : []),
  ]
  if (parts.length > 0) return `${parts.join(', ')}.`.replace(/^./, (first) => first.toUpperCase())
  return counts.open > 0 ? `${n(counts.open)} open, none overdue.` : 'No open requests.'
}

/**
 * SC-15 Privacy requests (FR-PRV-001, PLAN B5 §5): a live summary, figures that filter the list, filters in the URL, the
 * request table with its deadline.
 * shortcut: counted from the first 200 of each state (no counts route); "n+" says when there are more. Add a counts route if queues grow.
 */
export function PrivacyRequestsPage() {
  const { me, can, readOnly } = useSession()
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const toast = useToast()
  const escalateDays = useEscalateDays()
  const allowed = can('privacy.manage')
  const received = useResource<PrivacyRequestRow[]>(allowed ? PRIVACY_REQUESTS_PATH : null, { state: 'received', limit: KPI_LIMIT })
  const inProgress = useResource<PrivacyRequestRow[]>(allowed ? PRIVACY_REQUESTS_PATH : null, { state: 'in_progress', limit: KPI_LIMIT })
  const [recording, setRecording] = useState(false)
  if (!allowed) return <NotAvailable />
  const now = Date.now()
  const update = (changes: Readonly<Record<string, string | null>>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === '') next.delete(key)
      else next.set(key, value)
    }
    const search = next.toString()
    router.replace(search === '' ? pathname : `${pathname}?${search}`)
  }
  const state = STATES.find((value) => value === params.get('state')) ?? ''
  const type = REQUEST_TYPES.find((value) => value === params.get('type')) ?? ''
  const overdue = params.get('overdue') === 'true'
  const clear = () => update(Object.fromEntries(FILTER_KEYS.map((key) => [key, null])))
  const chips: FilterChip[] = [
    ...(state === '' ? [] : [{ key: 'state', label: `State: ${STATE_LABELS[state]}`, onRemove: () => update({ state: null }) }]),
    ...(type === '' ? [] : [{ key: 'type', label: `Type: ${TYPE_LABELS[type as RequestType]}`, onRemove: () => update({ type: null }) }]),
    ...(overdue ? [{ key: 'overdue', label: 'Overdue', onRemove: () => update({ overdue: null }) }] : []),
  ]
  const query: Query = { state: state === '' ? undefined : state, type: type === '' ? undefined : type, overdue: overdue ? 'true' : undefined }

  const loaded = received.data !== null && inProgress.data !== null
  const failed = received.error !== null || inProgress.error !== null
  const open = [...(received.data ?? []), ...(inProgress.data ?? [])]
  const more = typeof received.meta.next_cursor === 'string' || typeof inProgress.meta.next_cursor === 'string'
  const count = (rows: readonly PrivacyRequestRow[]) => (loaded ? `${rows.length}${more ? '+' : ''}` : null)
  const overdueRows = open.filter((row) => deadlineOf(row, now, escalateDays).tone === 'danger')
  const soonRows = open.filter((row) => deadlineOf(row, now, escalateDays).tone === 'warning')
  const notVerified = received.data ?? []
  const canSeeSettings = me.navigation.some((entry) => entry.path.startsWith('/settings'))

  const formAddress = me.tenant === null || typeof window === 'undefined' ? null : `${window.location.origin}/privacy-request?tenant=${me.tenant.slug}`
  async function copyAddress() {
    if (formAddress === null) return
    try {
      await navigator.clipboard.writeText(formAddress)
      toast({ message: 'Public form address copied.' })
    } catch {
      toast({ message: 'The address could not be copied. Select it and copy it.' })
    }
  }
  const empty: QueueEmpty = chips.length > 0
    ? { title: 'No privacy request matches these filters', description: 'Change a filter, or clear them to see every request.', icon: 'filter_alt_off', action: <Button onClick={clear}>Clear filters</Button> }
    : {
      title: 'No privacy requests yet',
      description: formAddress === null
        ? 'Requests arrive from the portal, from the public form and from you.'
        : `Requests arrive from the portal, from the public form and from you. The public form is at ${formAddress}.`,
      icon: 'inbox',
      action: formAddress === null ? undefined : <Button icon="content_copy" onClick={copyAddress}>Copy link</Button>,
    }
  return (
    <>
      <PageHeader
        title="Privacy requests"
        summary={loaded
          ? privacySummary({ notVerified: notVerified.length, overdue: overdueRows.length, soon: escalateDays === null ? 0 : soonRows.length, open: open.length }, more)
          : failed ? undefined : <Skeleton className="h-4 w-56 mt-1.5" />}
        actions={!readOnly && <Button variant="primary" icon="add_circle" data-testid="primary-action" onClick={() => setRecording(true)}>Record a request</Button>}
      />
      <AttentionStrip label="Show the requests for" items={[
        {
          id: 'not-verified', label: 'Not verified', value: received.data === null ? null : count(notVerified), detail: failed ? 'Could not be loaded.' : 'Identity still to check',
          pressed: state === 'received' && !overdue,
          onPress: () => (state === 'received' && !overdue ? update({ state: null, overdue: null }) : update({ state: 'received', overdue: null })),
        },
        {
          id: 'overdue', label: 'Overdue', value: count(overdueRows), detail: failed ? 'Could not be loaded.' : 'Past their deadline', danger: overdueRows.length > 0,
          pressed: overdue,
          onPress: () => update({ overdue: overdue ? null : 'true', state: null }),
        },
        ...(escalateDays === null ? [] : [{ id: 'soon', label: 'Due soon', value: count(soonRows), detail: failed ? 'Could not be loaded.' : `Due within ${escalateDays} days` }]),
        { id: 'open', label: 'Open requests', value: count(open), detail: failed ? 'Could not be loaded.' : 'Received or in progress' },
      ]} />
      {escalateDays === null && canSeeSettings && (
        <p className="font-caption text-caption text-secondary">Set the escalation days in the privacy settings to see which requests are close to their deadline.</p>
      )}
      <FiltersBar label="Filter privacy requests" chips={chips} onClear={clear} collapseOnPhone>
        <Select label="State" value={state} options={[{ value: '', label: 'All states' }, ...STATES.map((value) => ({ value, label: STATE_LABELS[value] }))]} onChange={(event) => update({ state: event.target.value })} />
        <Select label="Type" value={type} options={[{ value: '', label: 'All types' }, ...REQUEST_TYPES.map((value) => ({ value, label: TYPE_LABELS[value] }))]} onChange={(event) => update({ type: event.target.value })} />
      </FiltersBar>
      <RequestTable key={JSON.stringify(query)} query={query} now={now} escalateDays={escalateDays} empty={empty} />
      {recording && <RecordRequestDialog onClose={() => setRecording(false)} />}
    </>
  )
}
