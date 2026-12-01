'use client'

import { useState } from 'react'
import { Button, LinkButton } from '../../../components/button'
import { DataTable, type DataTableColumn } from '../../../components/data-table'
import { PageHeader } from '../../../components/page-header'
import { StatusBadge } from '../../../components/status-badge'
import { StatusLine } from '../../../components/status-line'
import { TabPanel, Tabs } from '../../../components/tabs'
import { countLabel } from '../../../lib/format'
import { isNotAvailable } from '../../../lib/messages'
import { useResource } from '../../../lib/use-resource'
import { formatDateTime, jobHealthLabel } from '../format'
import { LoadFailure, useTabParam } from '../page-states'
import { tableError, usePagedList } from '../resource'
import type { TenantView } from '../types'
import { MONO } from '../ui'
import { RequestSessionDialog } from './request-session-dialog'

const STATES = ['provisioning', 'implementation', 'live', 'archived'] as const
const STATE_LABELS: Readonly<Record<string, string>> = { provisioning: 'Provisioning', implementation: 'Implementation', live: 'Live', archived: 'Archived' }
// Only tenants whose staff can decide a support request (support/requests.ts SUPPORTED_TENANT_STATES).
const SUPPORTED_STATES = new Set(['implementation', 'live'])
const ID_PREFIX = 'tenants'
// shortcut: the counts of the status line and the state tabs read the first 200 tenants (by slug); the table pages them.
const COUNT_PAGE_SIZE = 200

/** sc_39 queue-health cell: a dot and the counts; failed jobs get the danger badge. */
function JobHealth({ tenant }: { readonly tenant: TenantView }) {
  if (tenant.job_health.failed > 0) return <StatusBadge state="failed" label={jobHealthLabel(tenant.job_health)} />
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden="true" className="w-2 h-2 rounded-full bg-tertiary-container shrink-0" />
      <span className="font-caption text-caption text-tertiary font-medium">{jobHealthLabel(tenant.job_health)}</span>
    </span>
  )
}

function columns(onRequest: (tenant: TenantView) => void): readonly DataTableColumn<TenantView>[] {
  return [
    {
      key: 'tenant',
      header: 'Tenant',
      // The row links to the tenant (rowHref): the name is plain text, the slug a second word.
      cell: (tenant) => <><span className="font-section-heading text-body-sm font-semibold">{tenant.legal_name}</span>{' '}<span className={`${MONO} font-semibold ml-1`}>({tenant.slug})</span></>,
    },
    { key: 'region', header: 'Region · tier', cell: (tenant) => <span className="font-caption text-caption">{tenant.region} · {tenant.isolation_tier}</span> },
    { key: 'state', header: 'State', cell: (tenant) => <StatusBadge state={tenant.state} label={STATE_LABELS[tenant.state]} /> },
    { key: 'jobs', header: 'Background jobs', cell: (tenant) => <JobHealth tenant={tenant} /> },
    { key: 'created', header: 'Created', cell: (tenant) => <span className={`${MONO} text-secondary whitespace-nowrap`}>{formatDateTime(tenant.created_at)}</span> },
    {
      key: 'actions',
      header: 'Action',
      align: 'end',
      phone: 'footer',
      // What this tenant needs from the vendor: the second approval while it provisions, a support session once it can decide one.
      cell: (tenant) => (SUPPORTED_STATES.has(tenant.state)
        ? <Button size="sm" aria-label={`Request a support session for ${tenant.slug}`} onClick={() => onRequest(tenant)}>Request session</Button>
        : tenant.state === 'provisioning'
          ? <LinkButton size="sm" href={`/vendor/tenants/${tenant.id}`} aria-label={`Review and approve ${tenant.slug}`}>Review and approve</LinkButton>
          : null),
    },
  ]
}

function TenantTable({ state, onRequest }: { readonly state: string; readonly onRequest: (tenant: TenantView) => void }) {
  const tenants = usePagedList<TenantView>('/v1/tenants', { state: state === '' ? undefined : state })
  if (isNotAvailable(tenants.error)) return <LoadFailure error={tenants.error} onRetry={tenants.reload} section />
  return (
    <DataTable
      caption={state === '' ? 'All tenants, by slug' : `Tenants in ${STATE_LABELS[state]?.toLowerCase() ?? state}, by slug`}
      columns={columns(onRequest)}
      rows={tenants.rows}
      rowKey={(tenant) => tenant.id}
      rowHref={(tenant) => `/vendor/tenants/${tenant.id}`}
      loading={tenants.loading}
      error={tableError(tenants)}
      empty={{
        title: state === '' ? 'No tenants yet' : 'No tenant is in this state',
        description: state === '' ? 'A tenant is one customer: its data region, markets and two admins. Provision the first one; another vendor user approves it.' : undefined,
        icon: 'corporate_fare',
        action: state === '' ? <LinkButton href="/vendor/provisioning/new" icon="add_circle">Provision tenant</LinkButton> : undefined,
      }}
      pagination={tenants.pagination}
    />
  )
}

/** SC-39 Vendor operations console, Tenants (FR-OPS-001): region, tier, state and job health; no business data. */
export function TenantsPage() {
  const [requesting, setRequesting] = useState<TenantView | null>(null)
  const counted = useResource<readonly TenantView[]>('/v1/tenants', { limit: COUNT_PAGE_SIZE })
  const all = counted.data ?? []
  const byState = (state: string) => all.filter((tenant) => tenant.state === state).length
  const tabs = [
    { id: 'all', label: 'All', ...(counted.data === null ? {} : { count: all.length }) },
    ...STATES.map((state) => ({ id: state, label: STATE_LABELS[state] ?? state, ...(counted.data === null ? {} : { count: byState(state) }), ...(state === 'provisioning' && byState(state) > 0 ? { tone: 'attention' as const } : {}) })),
  ]
  const [tab, selectTab] = useTabParam(tabs)
  const waiting = byState('provisioning')
  const failedJobs = all.filter((tenant) => tenant.job_health.failed > 0).length
  return (
    <>
      <PageHeader
        title="Tenants"
        summary="Every tenant with its data region, state and background-job health. This console shows operational metadata only: business data needs a support session the tenant approves."
        actions={<LinkButton href="/vendor/provisioning/new" variant="primary" icon="add_circle" data-testid="primary-action">Provision tenant</LinkButton>}
      />
      {counted.data !== null && (
        <StatusLine tone={waiting > 0 || failedJobs > 0 ? 'attention' : 'neutral'} icon="corporate_fare">
          {countLabel(all.length, 'tenant')}{all.length >= COUNT_PAGE_SIZE && ' on this page'} · {waiting > 0 ? `${waiting} waiting for a second vendor user` : 'none waiting for a second vendor user'} · {failedJobs > 0 ? `${countLabel(failedJobs, 'tenant')} with failed jobs` : 'no failed jobs'}
        </StatusLine>
      )}
      <div data-testid="card">
        <Tabs label="Tenants by state" idPrefix={ID_PREFIX} tabs={tabs} selected={tab} onSelect={selectTab} phoneSelect />
        <TabPanel idPrefix={ID_PREFIX} tabId={tab}>
          <TenantTable key={tab} state={tab === 'all' ? '' : tab} onRequest={setRequesting} />
        </TabPanel>
      </div>
      {requesting !== null && <RequestSessionDialog tenant={requesting} onClose={() => setRequesting(null)} onRequested={() => setRequesting(null)} />}
    </>
  )
}
