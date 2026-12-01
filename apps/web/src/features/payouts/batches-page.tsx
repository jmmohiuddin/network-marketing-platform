'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useApi } from '../../components/api-provider'
import { Banner } from '../../components/banner'
import { Button, LinkButton } from '../../components/button'
import { DataTable, type DataTableColumn } from '../../components/data-table'
import { Select } from '../../components/form-field'
import { KpiStat, KpiStrip } from '../../components/kpi-strip'
import { PageHeader } from '../../components/page-header'
import { StatusLine } from '../../components/status-line'
import { EmptyState, LoadingState } from '../../components/states'
import { StatusBadge } from '../../components/status-badge'
import { useToast } from '../../components/toast'
import { ApiError, isApiError } from '../../lib/api'
import { countLabel, formatDateTime } from '../../lib/format'
import { MARKETS_PATH, type Market } from '../../lib/markets'
import { errorMessage, isNotAvailable } from '../../lib/messages'
import { useSession } from '../../lib/session'
import { useResource } from '../../lib/use-resource'
import { shortId } from '../admin/format'
import { FormDialog } from '../admin/form-dialog'
import { LoadFailure } from '../admin/page-states'
import { tableError, usePagedList } from '../admin/resource'
import { inScope, marketScope } from '../markets/format'
import type { ProviderRecord } from '../markets/types'
import { marketMoney } from '../periods/format'
import { adapterText, BATCH_BADGES, batchPath, batchPeriod, BATCH_STATE_LABELS, marketsById, totalsText, unconfiguredSetting } from './format'
import { BATCHES_PATH, PROVIDERS_PATH, SUMMARY_PATH, type Batch, type ProviderSummary } from './types'
import { MONO, RegisterCard } from './ui'

// One open (draft/reviewed) batch per market (D-B4-12): this many covers every market of a tenant.
// shortcut: open batches beyond 200 markets are not counted in the KPIs; page the open lists when a tenant has more.
const OPEN_LIMIT = 200


function batchColumns(markets: ReadonlyMap<string, Market>): DataTableColumn<Batch>[] {
  return [
    // The batch is named by what it pays (market and period); its id is the quiet second line. The first column is the row's link.
    {
      key: 'batch', header: 'Batch', cell: (b) => (
        <span className="flex flex-col">
          <span>{b.market.code} · {batchPeriod(b, markets.get(b.market.id))}</span>
          <span className={`${MONO} text-secondary font-normal`}>Batch {shortId(b.id)}</span>
        </span>
      ),
    },
    {
      key: 'provider', header: 'Provider', cell: (b) => (
        <div className="flex flex-col">
          <span className="font-medium text-on-surface">{b.provider.provider}</span>
          <span className={`${MONO} text-secondary`}>{adapterText(b.provider.adapter)}</span>
        </div>
      ),
    },
    { key: 'total', header: 'Net amount', align: 'end', cell: (b) => <span className="font-data-mono-md text-data-mono-md font-bold whitespace-nowrap">{marketMoney(b.total_minor, markets.get(b.market.id))}</span> },
    { key: 'payees', header: 'Payees', align: 'end', cell: (b) => <span className={`${MONO} font-semibold`}>{b.line_count.toLocaleString()}</span> },
    {
      key: 'state', header: 'Status', cell: (b) => (
        <div className="flex flex-col items-start gap-0.5">
          <StatusBadge state={BATCH_BADGES[b.state]} label={BATCH_STATE_LABELS[b.state]} />
          <span className="font-caption text-caption text-secondary">{b.approved_by !== null
            ? `Approved by ${b.approved_by.display_name ?? 'a user without a name'} · ${formatDateTime(b.approved_at)}`
            : `Prepared by ${b.prepared_by.display_name ?? 'a user without a name'}`}</span>
        </div>
      ),
    },
  ]
}

/** The four figures of the open work, as one strip: shown once a batch exists, with an em dash for a figure that did not load. */
function PayoutKpis({ open, summary, markets }: {
  readonly open: readonly Batch[] | null; readonly summary: readonly ProviderSummary[] | null; readonly markets: ReadonlyMap<string, Market>
}) {
  const ready = markets.size > 0
  const transit = summary === null || !ready ? null : totalsText(summary.map((p) => ({ minor: p.in_transit.amount_minor, marketId: p.market_id })), markets)
  const sum = (pick: (p: ProviderSummary) => number) => (summary === null ? null : summary.reduce((total, p) => total + pick(p), 0))
  const transitCount = sum((p) => p.in_transit.count)
  const failed = sum((p) => p.failed.count)
  const excluded = open === null ? null : open.reduce((total, b) => total + b.exclusions.length, 0)
  const openTotal = open === null || !ready ? null : totalsText(open.map((b) => ({ minor: b.total_minor, marketId: b.market.id })), markets)
  return (
    <KpiStrip>
      <KpiStat label="Open batch total" value={openTotal} detail={open === null ? undefined : `${countLabel(open.length, 'batch', 'batches')} in draft or awaiting approval`} />
      <KpiStat label="In transit" value={transit} detail={transitCount === null ? undefined : `${countLabel(transitCount, 'instruction')} not yet settled`} />
      <KpiStat label="Payees excluded" value={excluded === null ? null : excluded.toLocaleString()} detail={excluded === null ? undefined : 'From the open batches, each with its reasons'} />
      <KpiStat label="Failed instructions" value={failed === null ? null : failed.toLocaleString()} detail={failed === null ? undefined : 'Retry them from their batch'} />
    </KpiStrip>
  )
}

/**
 * What waits on a person, from the queries the page already makes: batches to approve (or to submit), failed
 * instructions. One line each, each with its next step; nothing to do says so.
 */
function NeedsYou({ open, summary, markets, canPrepare }: {
  readonly open: readonly Batch[] | null; readonly summary: readonly ProviderSummary[] | null; readonly markets: ReadonlyMap<string, Market>; readonly canPrepare: boolean
}) {
  if (open === null || summary === null) return null
  const reviewed = open.filter((b) => b.state === 'reviewed')
  const drafts = open.filter((b) => b.state === 'draft')
  const failed = summary.reduce((total, p) => total + p.failed.count, 0)
  const describe = (b: Batch) => `${b.market.code} · ${batchPeriod(b, markets.get(b.market.id))} · ${marketMoney(b.total_minor, markets.get(b.market.id))}`
  const lines = [
    ...(reviewed.length === 0 ? [] : [(
      <StatusLine key="approve" tone="attention" icon="verified_user"
        action={<LinkButton size="sm" href={batchPath(reviewed[0]!.id)}>{reviewed.length === 1 ? 'Review batch' : 'Review first batch'}</LinkButton>}>
        {reviewed.length === 1 ? `1 batch awaits approval: ${describe(reviewed[0]!)}` : `${reviewed.length} batches await approval`}
      </StatusLine>
    )]),
    ...(!canPrepare || drafts.length === 0 ? [] : [(
      <StatusLine key="submit" tone="neutral" icon="edit_note" action={<LinkButton size="sm" href={batchPath(drafts[0]!.id)}>{drafts.length === 1 ? 'Open batch' : 'Open first batch'}</LinkButton>}>
        {drafts.length === 1 ? `1 draft batch is not submitted yet: ${describe(drafts[0]!)}` : `${drafts.length} draft batches are not submitted yet`}
      </StatusLine>
    )]),
    ...(failed === 0 ? [] : [(
      <StatusLine key="failed" tone="attention" icon="error" action={<LinkButton size="sm" href="/payouts/reconciliation">Open reconciliation</LinkButton>}>
        {countLabel(failed, 'failed instruction')}
      </StatusLine>
    )]),
  ]
  return lines.length === 0 ? <StatusLine tone="good">Nothing needs you now: no batch waits for approval and no instruction has failed.</StatusLine> : <div className="flex flex-col gap-space-xs">{lines}</div>
}

/** POST /v1/payout-batches: market (payout.prepare scope) and one of its recorded payout providers with an adapter. */
function PrepareBatchDialog({ markets, onClose }: { readonly markets: readonly Market[]; readonly onClose: () => void }) {
  const api = useApi()
  const router = useRouter()
  const toast = useToast()
  // With one market (and then one provider) there is nothing to choose: it is selected, and still shown, so the click that prepares is the only one.
  const [chosenMarket, setMarketId] = useState('')
  const [chosenProvider, setProviderId] = useState('')
  const marketId = chosenMarket === '' && markets.length === 1 ? markets[0]!.id : chosenMarket
  const [errors, setErrors] = useState<Readonly<Record<string, string | null>>>({})
  const providers = useResource<readonly ProviderRecord[]>(marketId === '' ? null : PROVIDERS_PATH, { market_id: marketId, kind: 'payout', state: 'recorded' })
  const usable = (providers.data ?? []).filter((p) => p.adapter !== null)
  const providerId = chosenProvider === '' && usable.length === 1 ? usable[0]!.id : chosenProvider
  const ids = { market_id: 'prepare-market', provider_config_id: 'prepare-provider' }
  function submit(idempotencyKey: string) {
    const found = { market_id: marketId === '' ? 'Choose the market to pay.' : null, provider_config_id: providerId === '' ? 'Choose the payout provider.' : null }
    setErrors(found)
    const items = Object.entries(found).flatMap(([field, message]) => (message === null ? [] : [{ fieldId: ids[field as keyof typeof ids], message }]))
    if (items.length > 0) return { items }
    return {
      items,
      fieldIds: ids,
      send: async () => {
        try {
          const { data } = await api.post<Batch>(BATCHES_PATH, { market_id: marketId, provider_config_id: providerId }, { idempotencyKey })
          toast({ message: `Batch prepared: ${countLabel(data.line_count, 'payee')} included, ${countLabel(data.exclusions.length, 'payee')} excluded.` })
          router.push(batchPath(data.id))
        } catch (error) {
          const open = isApiError(error, 'BATCH_OPEN') ? (error.details as { batch_id?: string } | null)?.batch_id : undefined
          if (open !== undefined) {
            toast({ message: 'The market already has an open batch: it is shown instead.', tone: 'info' })
            router.push(batchPath(open))
            return
          }
          const unset = unconfiguredSetting(error)
          if (unset !== null && error instanceof ApiError) throw new ApiError(error.status, error.code, unset, error.details, error.requestId)
          throw error
        }
      },
    }
  }
  return (
    <FormDialog title="Prepare batch" submitLabel="Prepare batch" onClose={onClose} onSubmit={submit}>
      <p>Every payee with a payable balance in the market&apos;s committed periods is included at the full amount, unless a rule excludes them; excluded payees are listed with their reasons and keep their balance.</p>
      <Select id={ids.market_id} label="Market" placeholder="Choose a market" value={marketId} error={errors.market_id}
        options={markets.map((m) => ({ value: m.id, label: `${m.code} (${m.currency})` }))}
        onChange={(event) => {
          setMarketId(event.target.value)
          setProviderId('')
        }} />
      {providers.error !== null && <LoadFailure error={providers.error} onRetry={providers.reload} section />}
      {marketId !== '' && providers.loading && <LoadingState label="Loading the market's payout providers" />}
      {marketId !== '' && providers.error === null && (
        <Select id={ids.provider_config_id} label="Payout provider" placeholder="Choose a provider" value={providerId} error={errors.provider_config_id} disabled={providers.data === null}
          helper={providers.data === null ? undefined : usable.length === 0 ? 'No recorded payout provider of this market has an adapter: configure one in Integrations.' : 'Recorded payout providers of the market with an adapter.'}
          options={usable.map((p) => ({ value: p.id, label: `${p.provider} (${adapterText(p.adapter)})` }))} onChange={(event) => setProviderId(event.target.value)} />
      )}
    </FormDialog>
  )
}

/** SC-03 payout batches (FR-PAY-001, D-B4-12): what needs you, the figures, the batch register and Prepare batch (payout.prepare). */
export function PayoutBatchesPage() {
  const { me, can, readOnly } = useSession()
  const marketList = useResource<readonly Market[]>(MARKETS_PATH)
  const markets = marketsById(marketList.data)
  const list = usePagedList<Batch>(BATCHES_PATH)
  const drafts = useResource<readonly Batch[]>(BATCHES_PATH, { state: 'draft', limit: OPEN_LIMIT })
  const reviewed = useResource<readonly Batch[]>(BATCHES_PATH, { state: 'reviewed', limit: OPEN_LIMIT })
  const summary = useResource<{ readonly providers: readonly ProviderSummary[] }>(SUMMARY_PATH)
  const [preparing, setPreparing] = useState(false)
  if (isNotAvailable(list.error)) return <LoadFailure error={list.error} onRetry={list.reload} />
  const open = drafts.data === null || reviewed.data === null ? null : [...drafts.data, ...reviewed.data]
  const canPrepare = can('payout.prepare') && !readOnly
  const prepareScope = marketScope(me, 'payout.prepare')
  const sources = [marketList, drafts, reviewed, summary]
  const kpiError = sources.find((source) => source.error !== null)?.error ?? null
  const retryKpis = () => sources.filter((source) => source.error !== null).forEach((source) => source.reload())
  // First use: no batch anywhere. The strip and the needs-you lines would be four zeros and a shrug.
  const firstUse = !list.loading && list.error === null && list.rows.length === 0 && (open?.length ?? 0) === 0
  return (
    <>
      <PageHeader
        title="Payout batches"
        summary="Prepare a batch per market and provider, have a second person approve it, and follow its instructions until they settle."
        actions={canPrepare ? <Button variant="primary" icon="add_circle" data-testid="primary-action" disabled={marketList.error !== null} onClick={() => setPreparing(true)}>Prepare batch</Button> : undefined}
      />
      {/* One failure, one message: when the register itself failed, its own error says it. */}
      {kpiError !== null && list.error === null && (
        <Banner tone="warning" title="Some figures could not be loaded" action={<Button onClick={retryKpis}>Try again</Button>}>{errorMessage(kpiError)}</Banner>
      )}
      {!firstUse && <NeedsYou open={open} summary={summary.data?.providers ?? null} markets={markets} canPrepare={canPrepare} />}
      {!firstUse && <PayoutKpis open={open} summary={summary.data?.providers ?? null} markets={markets} />}
      {firstUse ? (
        <EmptyState title="No payout batch yet" icon="payments">
          Commit a period, then prepare a batch for a market and provider. A second person approves it before anything is sent.{canPrepare ? '' : ' Ask a payout officer to prepare the first batch.'}
        </EmptyState>
      ) : (
        <RegisterCard title="Batch register" note="Newest first">
          <DataTable
            bare caption="Payout batches" columns={batchColumns(markets)} rows={list.rows} rowKey={(b) => b.id} loading={list.loading}
            error={tableError(list)} pagination={list.pagination} rowHref={(b) => batchPath(b.id)}
            empty={{ title: 'No payout batch yet', icon: 'payments', description: 'Commit a period, then prepare a batch for a market and provider.' }}
          />
        </RegisterCard>
      )}
      {preparing && marketList.data !== null && <PrepareBatchDialog markets={marketList.data.filter((m) => inScope(prepareScope, m.id))} onClose={() => setPreparing(false)} />}
    </>
  )
}
