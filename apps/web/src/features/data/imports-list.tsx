'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Button, LinkButton } from '../../components/button'
import { Select } from '../../components/form-field'
import { PageHeader } from '../../components/page-header'
import { NotAvailable } from '../../components/states'
import { StatusBadge } from '../../components/status-badge'
import { DataTable, type DataTableColumn } from '../../components/data-table'
import { useCursorPages } from '../../lib/cursor-pages'
import { countLabel, formatDateIn } from '../../lib/format'
import { errorMessage, isNotAvailable } from '../../lib/messages'
import { useSession } from '../../lib/session'
import { mappingPath } from './batch-mapping'
import { humanize, periodRange } from './format'
import { BATCH_STATES, type Batch, type BatchState, type PageMeta } from './types'
import { useResource } from '../../lib/use-resource'
import { TableSection } from './ui'

const PAGE_SIZE = 50

const MONO = 'font-data-mono-sm text-data-mono-sm'
const KIND_NAMES = { overlay: 'Overlay', migration: 'Migration' } as const

/** The one next step of a batch in words (what the person does next, not the state again). */
function nextStep(batch: Batch): { readonly text: string; readonly href?: string } {
  const errors = batch.report?.error_count ?? 0
  switch (batch.state) {
    case 'uploaded': return { text: 'Being checked' }
    case 'rejected': return { text: `See ${countLabel(errors, 'error')}` }
    case 'validated': return { text: 'Map codes', href: mappingPath(batch) }
    case 'mapped': return { text: 'Review and load' }
    case 'loaded': return { text: 'View' }
    case 'superseded': return { text: 'Replaced by a later batch' }
  }
}

// sc_24 l.250 batch table, reduced to what tells batches apart: which one, where it stands, what to do next, how big.
// The whole row opens the batch (its id, control totals and validation report are on that page).
const COLUMNS: readonly DataTableColumn<Batch>[] = [
  {
    key: 'batch', header: 'Batch',
    cell: (batch) => (
      <span className="flex flex-col">
        <span className={MONO}>{batch.market} · {periodRange(batch.period_from, batch.period_to)}</span>
        <span className="font-caption text-caption font-normal text-secondary">{KIND_NAMES[batch.kind]} · uploaded {formatDateIn(batch.created_at, undefined)}</span>
      </span>
    ),
  },
  { key: 'state', header: 'State', cell: (batch) => <StatusBadge state={batch.state} /> },
  {
    key: 'next', header: 'Next step', cell: (batch) => {
      const step = nextStep(batch)
      // A second link inside the row link sits above its stretched target.
      return step.href === undefined ? step.text : <Link href={step.href} className="relative z-10 text-primary font-semibold hover:underline max-sm:min-h-11">{step.text}</Link>
    },
  },
  { key: 'volume', header: 'Volume', align: 'end', cell: ({ row_counts: counts }) => (counts === null ? null : countLabel(counts.orders, 'order')) },
]

const isBatchState = (value: string | null): value is BatchState => (BATCH_STATES as readonly (string | null)[]).includes(value)

/** SC-24 batch list: every upload with its state, counts and control total; newest first. */
export function ImportsList() {
  const { readOnly } = useSession()
  const router = useRouter()
  const params = useSearchParams()
  const filter = params.get('state')
  const state = isBatchState(filter) ? filter : undefined
  const pages = useCursorPages()
  const { data, meta, error, loading, reload } = useResource<Batch[]>('/v1/imports', { state, cursor: pages.cursor, limit: PAGE_SIZE })

  if (error !== null && isNotAvailable(error)) return <NotAvailable />

  function choose(value: string) {
    pages.reset()
    router.replace(value === '' ? '/imports' : `/imports?state=${value}`)
  }

  const nextCursor = (meta as PageMeta).next_cursor ?? null
  const rows = data ?? []
  return (
    <>
      <PageHeader
        title="Data imports"
        summary="Upload the exports of one market and period, then map, approve and load them."
        actions={<>
          <LinkButton href="/imports/mappings" icon="route">Import mappings</LinkButton>
          {!readOnly && <LinkButton href="/imports/new" variant="primary" icon="cloud_upload" data-testid="primary-action">Upload export</LinkButton>}
        </>}
      />
      <TableSection
        first
        title="Import batches"
        summary="Every upload with where it stands and what to do next; newest first."
        controls={(
          <Select
            label="State"
            value={state ?? ''}
            options={[{ value: '', label: 'All states' }, ...BATCH_STATES.map((value) => ({ value, label: humanize(value) }))]}
            onChange={(event) => choose(event.target.value)}
          />
        )}
      >
        <DataTable
          bare
          caption={state === undefined ? `Import batches, newest first: ${rows.length} shown` : `${humanize(state)} batches: ${rows.length} shown`}
          columns={COLUMNS}
          rows={rows}
          rowKey={(batch) => batch.id}
          rowHref={(batch) => `/imports/${batch.id}`}
          loading={loading}
          error={error === null ? null : { message: errorMessage(error), onRetry: reload }}
          empty={state === undefined
            ? { title: 'No imports yet.', icon: 'cloud_upload', description: 'Upload the participants, orders and payout lines exports of one market to begin.', action: readOnly ? undefined : <LinkButton href="/imports/new" variant="primary" icon="cloud_upload">Upload export</LinkButton> }
            : { title: 'No batches are in this state.', icon: 'filter_alt_off', action: <Button onClick={() => choose('')}>Show all states</Button> }}
          pagination={nextCursor === null && !pages.hasPrevious ? undefined : { hasPrevious: pages.hasPrevious, hasNext: nextCursor !== null, onPrevious: pages.previous, onNext: () => nextCursor !== null && pages.next(nextCursor), rangeText: `${rows.length} shown` }}
        />
      </TableSection>
    </>
  )
}
