'use client'

import { useState } from 'react'
import { Banner } from '../../components/banner'
import { Button } from '../../components/button'
import { PageHeader } from '../../components/page-header'
import { TabPanel, Tabs } from '../../components/tabs'
import { useToast } from '../../components/toast'
import { countLabel } from '../../lib/format'
import { isNotAvailable } from '../../lib/messages'
import { useSession } from '../../lib/session'
import { useResource } from '../../lib/use-resource'
import { LoadFailure, useTabParam } from '../admin/page-states'
import { usePagedList, type PagedList } from '../admin/resource'
import { marketScope } from '../markets/format'
import { NOTE } from '../admin/ui'
import { ApiKeysTab } from './api-keys-tab'
import { ConnectorsTab } from './connectors-tab'
import { ExportsTab } from './exports-tab'
import type { ProviderRecord } from '../markets/types'
import { HealthTab } from './health-tab'
import { PayoutProvidersTab } from './payout-providers-tab'
import { failingEndpointCount } from './format'
import { CreateServiceAccountDialog } from './key-dialogs'
import { CONNECTORS_PATH, SERVICE_ACCOUNTS_PATH, WEBHOOK_ENDPOINTS_PATH, type Connector, type IssuedSecret, type ServiceAccount, type WebhookEndpoint } from './types'
import { OneTimeSecretDialog } from './ui'
import { CreateEndpointDialog } from './webhook-dialogs'
import { WebhooksTab } from './webhooks-tab'

const ID_PREFIX = 'integrations'
const LOST_SECRET = 'If you did not store it, rotate the secret with no grace period.'

type FormKind = 'account' | 'endpoint' | 'connector'
type PageDialog = { readonly kind: FormKind } | { readonly kind: 'secret'; readonly issued: IssuedSecret }

const paged = (list: PagedList<unknown>) => list.pagination.hasNext || list.pagination.hasPrevious

/** PLAN B6 §5 SC-13 Exports tab: every /v1/exports route needs export.full for all markets (tenant-wide data). */
function useExportsTab() {
  const { me } = useSession()
  return marketScope(me, 'export.full') === 'all' ? [{ id: 'exports', label: 'Exports' }] : []
}

const HEADER_SUMMARY = 'API access, webhooks, storefront connectors, payout providers and data exports.'

/** integration.read without integration.manage (Commission analyst): sync health (PLAN B2 2.7) and the payout providers, read-only (PLAN B4 2.3). */
function HealthOnlyPage() {
  const payoutProviders = useResource<readonly ProviderRecord[]>('/v1/provider-configs', { kind: 'payout' })
  const tabs = [
    { id: 'health', label: 'Sync health' },
    { id: 'payout-providers', label: 'Payout providers', ...(payoutProviders.data === null ? {} : { count: payoutProviders.data.length }) },
    ...useExportsTab(),
  ]
  const [tab, selectTab] = useTabParam(tabs)
  return (
    <>
      <PageHeader title="Integrations" summary="How current the orders from each storefront and API source are, and the payout providers that pay participants." />
      <div data-testid="card">
        <Tabs label="Integrations" idPrefix={ID_PREFIX} tabs={tabs} selected={tab} onSelect={selectTab} phoneSelect />
        <TabPanel idPrefix={ID_PREFIX} tabId={tab}>
          {tab === 'health' && <HealthTab />}
          {tab === 'payout-providers' && <PayoutProvidersTab providers={payoutProviders} />}
          {tab === 'exports' && <ExportsTab />}
        </TabPanel>
      </div>
    </>
  )
}

/**
 * SC-13 Integrations (FR-IAM-006, FR-INT-001, FR-ORD-002, FR-INT-002; PLAN B1 5, B2 5): public API keys of service
 * accounts, webhook subscriptions with their deliveries, storefront connectors and sync health. integration.manage;
 * minting, rotating and revoking ask for step-up. Holders of integration.read alone see sync health and payout providers.
 */
export function IntegrationsPage() {
  const { can } = useSession()
  return can('integration.manage') ? <ManagedIntegrationsPage /> : <HealthOnlyPage />
}

function ManagedIntegrationsPage() {
  const { readOnly } = useSession()
  const toast = useToast()
  const accounts = usePagedList<ServiceAccount>(SERVICE_ACCOUNTS_PATH)
  const endpoints = usePagedList<WebhookEndpoint>(WEBHOOK_ENDPOINTS_PATH)
  const connectors = useResource<readonly Connector[]>(CONNECTORS_PATH)
  const payoutProviders = useResource<readonly ProviderRecord[]>('/v1/provider-configs', { kind: 'payout' })
  const [dialog, setDialog] = useState<PageDialog | null>(null)
  const known = (list: PagedList<unknown>) => !list.loading && list.error === null && !paged(list)
  const tabs = [
    { id: 'api-keys', label: 'API keys', ...(known(accounts) ? { count: accounts.rows.length } : {}) },
    { id: 'webhooks', label: 'Webhooks', ...(known(endpoints) ? { count: endpoints.rows.length } : {}) },
    { id: 'connectors', label: 'Storefronts', ...(connectors.data === null ? {} : { count: connectors.data.length }) },
    { id: 'payout-providers', label: 'Payout providers', ...(payoutProviders.data === null ? {} : { count: payoutProviders.data.length }) },
    { id: 'health', label: 'Sync health' },
    ...useExportsTab(),
  ]
  const [tab, selectTab] = useTabParam(tabs)
  const failure = [accounts.error, endpoints.error].find(isNotAvailable)
  if (failure !== undefined) return <LoadFailure error={failure} onRetry={accounts.reload} />
  const failing = endpoints.loading || endpoints.error !== null ? 0 : failingEndpointCount(endpoints.rows)
  const close = () => setDialog(null)
  const primaries: Readonly<Record<string, { readonly label: string; readonly kind: FormKind }>> = {
    'api-keys': { label: 'Create service account', kind: 'account' },
    webhooks: { label: 'Add webhook endpoint', kind: 'endpoint' },
    connectors: { label: 'Add connector', kind: 'connector' },
  }
  const action = primaries[tab]
  const primary = action === undefined ? undefined
    : <Button variant="primary" icon="add_circle" data-testid="primary-action" onClick={() => setDialog({ kind: action.kind })}>{action.label}</Button>
  return (
    <>
      <PageHeader
        title="Integrations"
        summary={HEADER_SUMMARY}
        actions={readOnly ? undefined : primary}
      />
      {/* Nothing to say while all is well; one alert when an endpoint fails, with the way to it. */}
      {failing > 0 && tab !== 'webhooks' && (
        <Banner tone="warning" title={`${countLabel(failing, 'webhook endpoint is', 'webhook endpoints are')} failing${paged(endpoints) ? ' on this page' : ''}`}
          action={<Button onClick={() => selectTab('webhooks')}>Review webhooks</Button>}>
          The latest attempt to call {failing === 1 ? 'it' : 'them'} failed or was given up. Events for {failing === 1 ? 'it' : 'them'} are not arriving.
        </Banner>
      )}
      <div data-testid="card">
        <Tabs label="Integrations" idPrefix={ID_PREFIX} tabs={tabs} selected={tab} onSelect={selectTab} phoneSelect />
        <TabPanel idPrefix={ID_PREFIX} tabId={tab}>
          {tab === 'api-keys' && <ApiKeysTab accounts={accounts} onChanged={accounts.reload} onCreate={() => setDialog({ kind: 'account' })} />}
          {tab === 'webhooks' && <WebhooksTab endpoints={endpoints} onChanged={endpoints.reload} onAdd={() => setDialog({ kind: 'endpoint' })} />}
          {tab === 'connectors' && <ConnectorsTab connectors={connectors} adding={dialog?.kind === 'connector'} onAddClosed={close} onAdd={() => setDialog({ kind: 'connector' })} />}
          {tab === 'payout-providers' && <PayoutProvidersTab providers={payoutProviders} />}
          {tab === 'health' && <HealthTab />}
          {tab === 'exports' && <ExportsTab />}
        </TabPanel>
      </div>
      {dialog?.kind === 'account' && (
        <CreateServiceAccountDialog
          onClose={close}
          onCreated={() => {
            close()
            accounts.reload()
          }}
        />
      )}
      {dialog?.kind === 'endpoint' && (
        <CreateEndpointDialog
          onClose={close}
          onIssued={(issued) => {
            setDialog({ kind: 'secret', issued })
            endpoints.reload()
          }}
        />
      )}
      {dialog?.kind === 'secret' && (
        <OneTimeSecretDialog
          title="Webhook endpoint added" label="Signing secret" value={dialog.issued.secret} lostHint={LOST_SECRET}
          onClose={() => {
            close()
            toast({ message: 'The endpoint is active. Send a test event to try it.' })
          }}
        >
          <p className={`${NOTE} break-all`}>Events go to {dialog.issued.endpoint.url}. Verify each request with this secret (Standard Webhooks signature headers).</p>
        </OneTimeSecretDialog>
      )}
    </>
  )
}
