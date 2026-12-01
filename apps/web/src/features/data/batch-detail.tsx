'use client'

import { countLabel, formatDateIn } from '../../lib/format'
import Link from 'next/link'
import { useState } from 'react'
import { useApi } from '../../components/api-provider'
import { Banner } from '../../components/banner'
import { Button, LinkButton } from '../../components/button'
import { Disclosure } from '../../components/disclosure'
import { ConfirmDialog } from '../../components/modal'
import { PageHeader } from '../../components/page-header'
import { ErrorState, LoadingState, NotAvailable } from '../../components/states'
import { StatusBadge } from '../../components/status-badge'
import { Stepper, type Step } from '../../components/stepper'
import { useToast } from '../../components/toast'
import { MARKETS_PATH, type Market } from '../../lib/markets'
import { errorMessage, isNotAvailable } from '../../lib/messages'
import { useSession } from '../../lib/session'
import { useResource } from '../../lib/use-resource'
import type { SettingsView } from '../admin/settings/types'
import { moneyText } from '../orders/format'
import { BatchFindings } from './batch-findings'
import { BatchMappingBody, mappingPath, useMappingVersions } from './batch-mapping'
import { dateTime, integer, periodRange } from './format'
import type { Batch, BatchState, DataQuality, MappingVersion } from './types'
import { CODE, Facts, FactRow, FactRows, LIST, NOTE, Panel, TableSection } from './ui'

const SUMMARY: Readonly<Record<BatchState, string>> = {
  uploaded: 'The files are being checked.',
  rejected: 'The files were rejected and nothing was stored. Fix the errors below and upload the files again.',
  validated: 'The files passed validation. Map the partner codes, have the mapping approved, then load.',
  mapped: 'A mapping version is attached. Load the batch to make it available to compliance reports.',
  loaded: 'The batch is loaded and in force for its market and period.',
  superseded: 'A later batch for this period replaced this one. It stays readable, and snapshots made with it keep pointing to it.',
}

const share = (part: number, whole: number) => `${integer(part)} of ${integer(whole)}`

function DataQualityReport({ quality }: { readonly quality: DataQuality }) {
  const unmapped = [...quality.unmapped.purposes, ...quality.unmapped.source_kinds]
  return (
    <>
      <FactRows label="Data quality">
        <FactRow label="Orders with unknown purpose" value={share(quality.orders_unknown_purpose, quality.orders)} />
        <FactRow label="Refunded orders without a refund month" value={share(quality.refunds_without_month, quality.refunded_orders)} />
        <FactRow label="Payout lines without a source order" value={share(quality.payout_lines_without_source_order, quality.payout_lines)} />
        <FactRow label="Payout lines with unknown source kind" value={share(quality.payout_lines_unknown_source_kind, quality.payout_lines)} />
      </FactRows>
      {unmapped.length > 0 && (
        <p className={NOTE}>
          Partner codes the mapping did not name were loaded as unknown: <span className={CODE}>{unmapped.join(', ')}</span>.
        </p>
      )}
    </>
  )
}

/**
 * What the validation found, in one line of counts and the control totals the batch is reconciled against when it loads.
 * Money reads in the market's currency (the exact minor units are in the tooltip); warnings are things to confirm in the mapping.
 */
function Checks({ batch, market }: { readonly batch: Batch; readonly market: Market | undefined }) {
  const counts = batch.row_counts
  const totals = batch.control_totals
  const warnings = batch.report?.warnings ?? []
  const money = (minor: string) => <span title={`${integer(minor)} minor units`}>{market === undefined ? `${integer(minor)} minor units` : moneyText(minor, market.currency, market.minor_unit)}</span>
  return (
    <>
      {counts !== null && (
        <p className="font-body-md text-body-md text-on-surface" aria-label="Row counts">
          {countLabel(counts.participants, 'participant')} · {countLabel(counts.orders, 'order')} · {countLabel(counts.payout_lines, 'payout line')}
        </p>
      )}
      {totals !== null && (
        <Facts label="Control totals" items={[
          ['Order amount', money(totals.order_amount_minor)],
          ['Order volume', money(totals.order_volume_minor)],
          ['Refunded', money(totals.order_refunded_minor)],
          ['Payout amount', money(totals.payout_amount_minor)],
        ]} />
      )}
      {warnings.length > 0 && (
        <div className="flex flex-col gap-space-xxs">
          <h3 className="font-body-md text-body-md font-semibold text-on-surface">To confirm in the mapping</h3>
          <ul className={`${LIST} ${NOTE}`} aria-label="Warnings">
            {warnings.map((warning) => (
              <li key={`${warning.file}:${warning.code}`}>{warning.file}: {warning.detail} ({integer(warning.count)})</li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

/** The four stages of an import and where this batch is: upload, map, approve (another person), load. */
export function importSteps(batch: Batch, versions: readonly MappingVersion[]): readonly Step[] {
  const errors = batch.report?.error_count ?? 0
  const orders = batch.row_counts === null ? null : countLabel(batch.row_counts.orders, 'order')
  if (batch.state === 'rejected') {
    return [{ label: 'Upload', status: 'blocked', detail: countLabel(errors, 'error') }, { label: 'Map codes', status: 'todo' }, { label: 'Approval', status: 'todo' }, { label: 'Load', status: 'todo' }]
  }
  const loaded = batch.state === 'loaded' || batch.state === 'superseded'
  const attached = batch.mapping_version !== null
  const approved = versions.some((version) => version.state === 'approved')
  const drafted = versions.some((version) => version.state === 'draft')
  const mapped = attached || approved || drafted || loaded
  const approvedDone = attached || approved || loaded
  return [
    { label: 'Upload', status: 'done', detail: [orders, countLabel(errors, 'error')].filter(Boolean).join(', ') },
    { label: 'Map codes', status: mapped ? 'done' : 'current', detail: mapped ? undefined : 'No mapping version yet' },
    { label: 'Approval', status: approvedDone ? 'done' : mapped ? 'current' : 'todo', detail: approvedDone ? undefined : mapped ? 'Another user must approve' : undefined },
    { label: 'Load', status: loaded ? 'done' : approvedDone ? 'current' : 'todo', detail: loaded ? undefined : attached ? 'Ready to load' : approved ? 'Attach the approved version' : undefined },
  ]
}

/** SC-24 batch detail: the stages, what to do next, the checks, data quality; the primary action follows the state. */
export function BatchDetail({ batchId }: { readonly batchId: string }) {
  const api = useApi()
  const toast = useToast()
  const { can, readOnly } = useSession()
  const { data: batch, error, loading, reload } = useResource<Batch>(`/v1/imports/${batchId}`)
  const markets = useResource<Market[]>(MARKETS_PATH)
  const mapping = batch?.state === 'validated' || batch?.state === 'mapped'
  const versions = useMappingVersions(batch !== null && mapping ? batch : null)
  // The first load needs a breach-notification contact. Only a settings manager can read it, so only they are told whether it is missing.
  const settings = useResource<SettingsView>(batch?.state === 'mapped' && can('settings.manage') ? '/v1/settings' : null)
  const [confirmLoad, setConfirmLoad] = useState(false)

  if (error !== null) return isNotAvailable(error) ? <NotAvailable /> : <ErrorState message={errorMessage(error)} onRetry={reload} />
  if (loading || batch === null) return <LoadingState label="Loading the import batch" />

  async function load() {
    const { meta } = await api.post<Batch>(`/v1/imports/${batchId}/load`)
    const superseded = Array.isArray(meta.superseded) ? meta.superseded.length : 0
    toast({ message: superseded === 0 ? 'Batch loaded.' : `Batch loaded. ${countLabel(superseded, 'earlier batch', 'earlier batches')} of this period ${superseded === 1 ? 'is' : 'are'} now superseded.`, tone: 'success' })
    setConfirmLoad(false)
    reload()
  }

  const period = periodRange(batch.period_from, batch.period_to)
  const migration = batch.kind === 'migration'
  const errorCount = batch.report?.error_count ?? 0
  const market = markets.data?.find((candidate) => candidate.code === batch.market)
  const breachMissing = settings.data !== null && (settings.data.values['privacy.breach_contacts']?.value ?? null) === null
  const steps = importSteps(batch, versions.data ?? [])
  const current = steps.findIndex((step) => step.status === 'current' || step.status === 'blocked')
  // The stage line waits for the mapping versions while they decide it, so it does not change under the reader's eyes.
  const showSteps = batch.state !== 'uploaded' && (!mapping || versions.data !== null || versions.error !== null)
  const actions = batch.state === 'rejected'
    ? (readOnly ? undefined : <LinkButton href={migration ? '/imports/new?kind=migration' : '/imports/new'} variant="primary" icon="cloud_upload" data-testid="primary-action">Upload corrected files</LinkButton>)
    : batch.state === 'mapped'
      ? (readOnly ? undefined : <Button variant="primary" onClick={() => setConfirmLoad(true)} data-testid="primary-action">Load batch</Button>)
      : batch.state !== 'loaded' ? undefined
        : migration ? (can('migration.manage') || can('migration.signoff') ? <LinkButton href="/imports/migration" icon="move_up">Migrations</LinkButton> : undefined)
          : can('compliance.read') ? <LinkButton href="/compliance" icon="verified_user">Compliance reports</LinkButton> : undefined
  return (
    <>
      <PageHeader
        title={`${migration ? 'Migration import' : 'Import'} ${batch.market} · ${period}`} state={<StatusBadge state={batch.state} />} summary={SUMMARY[batch.state]} actions={actions}
        breadcrumbs={[{ label: 'Data imports', href: '/imports' }, { label: `${batch.market} · ${period}` }]}
      />
      {showSteps && (
        <div className="flex flex-col gap-space-xxs">
          <Stepper label="Import stages" variant="line" steps={steps} />
          {current >= 0 && <p className={NOTE}>Step {current + 1} of {steps.length}: {steps[current]!.label}{steps[current]!.detail === undefined ? '' : `. ${steps[current]!.detail}`}</p>}
        </div>
      )}
      {batch.state === 'rejected' && (
        <Banner tone="danger" title="Rejected: nothing was stored">
          {countLabel(errorCount, 'validation error')} {errorCount === 1 ? 'was' : 'were'} found. The files are not kept; upload corrected files as a new batch.
        </Banner>
      )}
      {batch.state === 'superseded' && batch.superseded_by !== null && (
        <Banner tone="info" title="Superseded, read-only">
          Replaced by <Link href={`/imports/${batch.superseded_by}`} className="text-primary font-semibold hover:underline">a later batch</Link>. Snapshots made with this batch still show their figures.
        </Banner>
      )}
      {mapping && (
        <Panel first title="What to do next" icon="route" meta={batch.mapping_version === null ? undefined : `Mapping version ${batch.mapping_version}`}>
          {batch.mapping_version !== null && <p className={NOTE}>Version {batch.mapping_version} is attached. Attach another approved version to replace it before loading.</p>}
          {readOnly
            ? batch.mapping_version === null && <p className={NOTE}>No mapping version is attached yet.</p>
            : <BatchMappingBody batch={batch} versions={versions} primary={batch.state === 'validated'} onAttached={reload} />}
          {batch.state === 'mapped' && (breachMissing
            ? (
              <Banner tone="warning" title="No breach-notification contact is recorded" action={<LinkButton href="/settings" icon="settings">Open settings</LinkButton>}>
                Loading is refused until one is recorded under Settings, Privacy. Add it first, then load.
              </Banner>
            )
            : settings.data === null && <p className={NOTE}>Loading also needs a breach-notification contact in Settings. If it is refused for that reason, a tenant admin adds one under Settings, Privacy.</p>)}
        </Panel>
      )}
      {batch.state !== 'rejected' && (
        <Panel first={!mapping} title="Checks" icon="fact_check" meta={`Uploaded ${dateTime(batch.created_at)}`}>
          <Checks batch={batch} market={market} />
        </Panel>
      )}
      {batch.data_quality !== null && (
        <Panel title="Data-quality report" icon="rule">
          <DataQualityReport quality={batch.data_quality} />
        </Panel>
      )}
      {errorCount > 0 && (
        <TableSection first={batch.state === 'rejected'} title="Validation errors" summary="What to fix in each file before uploading again.">
          <BatchFindings batchId={batch.id} errorCount={errorCount} stored={batch.report?.errors_stored ?? 0} />
        </TableSection>
      )}
      <Disclosure summary="Batch details" meta={`Uploaded ${formatDateIn(batch.created_at, undefined)}`}>
        <Facts label="Batch details" items={[
          ['Batch id', <span key="id" className={CODE}>{batch.id}</span>],
          ['Kind', migration ? 'Migration' : 'Overlay'],
          ['Mapping version', batch.mapping_version === null ? 'None attached' : `Version ${batch.mapping_version}`],
        ]} />
        {mapping && !readOnly && <p className={`${NOTE} mt-space-sm`}>The mapping editor for this batch is at <Link className="text-primary hover:underline" href={mappingPath(batch)}>Open mapping</Link>.</p>}
      </Disclosure>
      <ConfirmDialog
        open={confirmLoad}
        title="Load batch"
        consequence={migration
          ? `Loads ${batch.market} ${period} with migration mapping version ${batch.mapping_version ?? '—'} as staged history. Compliance snapshots are not affected; a migration then applies it to the market. The tenant needs a breach-notification contact in Settings.`
          : `Loads ${batch.market} ${period} with mapping version ${batch.mapping_version ?? '—'} into the compliance data. Loaded batches of this market within the same months become superseded (kept, read-only), and snapshots made with them are marked Outdated. The tenant needs a breach-notification contact in Settings.`}
        confirmLabel="Load batch"
        onConfirm={load}
        onCancel={() => setConfirmLoad(false)}
      />
    </>
  )
}
