'use client'

import { useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { useApi } from '../../../components/api-provider'
import { Banner } from '../../../components/banner'
import { Button } from '../../../components/button'
import { ConfirmDialog } from '../../../components/modal'
import { FiltersBar } from '../../../components/filters-bar'
import { Select } from '../../../components/form-field'
import { PageHeader } from '../../../components/page-header'
import { StatusBadge } from '../../../components/status-badge'
import { DataTable, type DataTableColumn } from '../../../components/data-table'
import { useToast } from '../../../components/toast'
import { leavePage } from '../../../lib/leave-page'
import { isNotAvailable } from '../../../lib/messages'
import { enterSupportSession } from '../../../lib/support-session'
import { useSession } from '../../../lib/session'
import { useResource } from '../../../lib/use-resource'
import { durationLabel, formatDateTime, remainingLabel, supportScopeText } from '../format'
import { LoadFailure } from '../page-states'
import { useNow } from '../../../lib/use-now'
import { tableError, usePagedList } from '../resource'
import type { SupportSession } from '../types'
import { MONO } from '../ui'
import { RequestSessionDialog } from './request-session-dialog'

const PATH = '/v1/support-sessions'
const COUNTDOWN_TICK_MS = 30_000
const READY_PAGE_SIZE = 50
const STATES = ['requested', 'approved', 'active', 'denied', 'expired', 'ended'] as const

/** The vendor may end only a session it requested that is active (support/decisions.ts endInVendorRealm). */
export function canEnd(session: SupportSession, userId: string): boolean {
  return session.state === 'active' && session.requester_id === userId
}

/** Its requester may work in an approved or active session while its window is open (support/access.ts). */
export function canOpen(session: SupportSession, userId: string, now: number): boolean {
  const open = session.state === 'approved' || session.state === 'active'
  const inWindow = session.starts_at !== null && session.ends_at !== null && Date.parse(session.starts_at) <= now && now < Date.parse(session.ends_at)
  return open && inWindow && session.requester_id === userId
}

function windowLabel(session: SupportSession, now: number): string {
  if (session.starts_at === null || session.ends_at === null) return `${durationLabel(session.requested_minutes)} asked for`
  const open = session.state === 'active' || session.state === 'approved'
  return open ? `Ends ${formatDateTime(session.ends_at)} (in ${remainingLabel(session.ends_at, now, session.starts_at)})` : `${formatDateTime(session.starts_at)} to ${formatDateTime(session.ends_at)}`
}

function SessionsTable({ state, onEnd }: { readonly state: string; readonly onEnd: (session: SupportSession) => void }) {
  const { me } = useSession()
  const sessions = usePagedList<SupportSession>(PATH, { state: state === '' ? undefined : state })
  const now = useNow(COUNTDOWN_TICK_MS)
  if (isNotAvailable(sessions.error)) return <LoadFailure error={sessions.error} onRetry={sessions.reload} section />
  const columns: readonly DataTableColumn<SupportSession>[] = [
    { key: 'tenant', header: 'Tenant', cell: (session) => <span className="font-data-mono-md text-data-mono-md font-semibold text-primary">{session.tenant_slug}</span> },
    { key: 'reason', header: 'Reason', cell: (session) => session.reason },
    { key: 'scope', header: 'Areas (view only)', cell: (session) => supportScopeText(session.scope.permissions) },
    { key: 'by', header: 'Requested by', cell: (session) => (session.requester_id === me.user.id ? 'You' : 'Another vendor user') },
    { key: 'state', header: 'State', cell: (session) => <StatusBadge state={session.state} /> },
    { key: 'window', header: 'Window', cell: (session) => <span className={MONO}>{windowLabel(session, now)}</span> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'end',
      phone: 'footer',
      // Opening the tenant app is the strip above the table; here a session can only be ended.
      cell: (session) => (canEnd(session, me.user.id)
        ? <Button variant="destructive" size="sm" aria-label={`End session for ${session.tenant_slug}`} onClick={() => onEnd(session)}>End session</Button>
        : null),
    },
  ]
  return (
    <DataTable
      caption="Support session requests and sessions of all tenants, newest first"
      columns={columns}
      rows={sessions.rows}
      rowKey={(session) => session.id}
      loading={sessions.loading}
      error={tableError(sessions)}
      empty={{ title: state === '' ? 'No support session has been requested yet.' : 'No session is in this state.' }}
      pagination={sessions.pagination}
    />
  )
}

/**
 * The sessions the vendor user may work in now (approved or active, their own, inside the window): each with the time
 * left and the button that opens the tenant's app read-only. The first thing the page shows, because it is the task.
 */
function ReadyToOpen() {
  const { me } = useSession()
  const approved = useResource<readonly SupportSession[]>('/v1/support-sessions', { state: 'approved', limit: READY_PAGE_SIZE })
  const active = useResource<readonly SupportSession[]>('/v1/support-sessions', { state: 'active', limit: READY_PAGE_SIZE })
  const now = useNow(COUNTDOWN_TICK_MS)
  const seen = new Set<string>()
  const ready = [...(approved.data ?? []), ...(active.data ?? [])]
    .filter((session) => !seen.has(session.id) && seen.add(session.id) && canOpen(session, me.user.id, now))
    .sort((left, right) => (left.ends_at ?? '').localeCompare(right.ends_at ?? ''))
  if (ready.length === 0) return null
  return (
    <section aria-labelledby="ready-title" className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-col gap-space-sm">
      <h2 id="ready-title" className="font-section-heading text-section-heading text-on-surface">Ready to open ({ready.length})</h2>
      <ul className="flex flex-col divide-y divide-surface-container">
        {ready.map((session) => (
          <li key={session.id} className="py-space-xs flex flex-wrap items-center justify-between gap-space-sm">
            <span className="flex flex-col min-w-0">
              <span className="font-body-md text-body-md font-semibold text-on-surface">{session.tenant_slug}</span>
              <span className="font-caption text-caption text-secondary">{session.ends_at === null ? '' : `Ends in ${remainingLabel(session.ends_at, now, session.starts_at)}. `}Read-only: {supportScopeText(session.scope.permissions)}</span>
            </span>
            <Button
              icon="open_in_new"
              aria-label={`Open the tenant app of ${session.tenant_slug} (read-only)`}
              onClick={() => {
                enterSupportSession(session.id)
                leavePage('/')
              }}
            >
              Open tenant app
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** SC-39 Support sessions (FR-IAM-005): request access to a tenant, follow the decision, end your own active session. */
export function VendorSessionsPage() {
  const api = useApi()
  const toast = useToast()
  const params = useSearchParams()
  const [state, setState] = useState('')
  const [requesting, setRequesting] = useState(false)
  const [ending, setEnding] = useState<SupportSession | null>(null)
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((count) => count + 1)
  return (
    <>
      <PageHeader
        title="Support sessions"
        summary="Ask a tenant for a read-only, time-boxed session; its admins decide. You have no standing access: a session ends at the approved time and the tenant sees every view in its log."
        actions={<Button variant="primary" icon="add_moderator" data-testid="primary-action" onClick={() => setRequesting(true)}>Request support session</Button>}
      />
      {params.get('reason') === 'session_closed' && (
        <Banner tone="info" title="Your support session is no longer open">The tenant ended it or its window closed. Ask for a new session if you still need access.</Banner>
      )}
      {/* Keyed by the page's version: a request or an ended session reads the strip again. */}
      <div data-testid="card"><ReadyToOpen key={version} /></div>
      <FiltersBar label="Filter support sessions">
        <Select
          label="State"
          value={state}
          options={[{ value: '', label: 'All states' }, ...STATES.map((value) => ({ value, label: value.charAt(0).toUpperCase() + value.slice(1) }))]}
          onChange={(event) => setState(event.target.value)}
        />
      </FiltersBar>
      <SessionsTable key={`${state}:${version}`} state={state} onEnd={setEnding} />
      {requesting && (
        <RequestSessionDialog
          onClose={() => setRequesting(false)}
          onRequested={() => {
            setRequesting(false)
            refresh()
          }}
        />
      )}
      <ConfirmDialog
        open={ending !== null}
        title="End support session"
        consequence={`Your access to ${ending?.tenant_slug ?? 'the tenant'} ends now. The tenant keeps the session log.`}
        confirmLabel="End session"
        destructive
        returnFocusTo="main h1"
        onCancel={() => setEnding(null)}
        onConfirm={async () => {
          if (ending === null) return
          await api.post(`${PATH}/${ending.id}/end`)
          toast({ message: 'Your support session has ended.' })
          setEnding(null)
          refresh()
        }}
      />
    </>
  )
}
