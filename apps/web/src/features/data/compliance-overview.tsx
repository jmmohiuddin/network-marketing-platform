'use client'

import { countLabel } from '../../lib/format'
import Link from 'next/link'
import { useState } from 'react'
import { Button, LinkButton } from '../../components/button'
import { PageHeader } from '../../components/page-header'
import { EmptyState, ErrorState, LoadingState, NotAvailable } from '../../components/states'
import { StatusBadge } from '../../components/status-badge'
import { errorMessage, isNotAvailable } from '../../lib/messages'
import { useSession } from '../../lib/session'
import { useResource } from '../../lib/use-resource'
import { marketName } from '../../lib/markets'
import { DataTable } from '../../components/data-table'
import { Icon } from '../../components/icon'
import { ComplianceKpis } from './compliance-kpis'
import { CreateSnapshotDialog, type SnapshotRequest } from './create-snapshot-dialog'
import { changeLabel, dateTime, figureAmount, figureLabel, figureUnit, HEADLINE_KEYS, integer, periodRange, REPORT_NAMES, SNAPSHOTS_PATH } from './format'
import { TrendChart } from './period-views'
import { qualityWarnings, rowsHref } from './snapshot-report'
import { computing, SNAPSHOT_COLUMNS, snapshotHref } from './snapshots-list'
import { Disclosure } from '../../components/disclosure'
import { AttentionRow, FactRow, FactRows, LIST, NOTE, Panel, SECTION_HEADING, TableSection, type AttentionItem } from './ui'
import type { Figure, MappingVersion, PeriodResult, ReportCode, Snapshot, SnapshotDetail } from './types'

// shortcut: the overview reads the newest 200 snapshots; a market whose last usable snapshot is older is listed
// only in the snapshot list. Page through when a tenant keeps more.
const RECENT_LIMIT = 200
/** Rows of the recent snapshots table; the snapshot list has the rest. */
const RECENT_ROWS = 10
/** One API page of mapping versions: the drafts waiting for approval are among the newest. */
const DRAFTS_LIMIT = 200

const usable = (snapshot: Snapshot) => snapshot.state === 'ready' || snapshot.state === 'outdated'

/** Per market, the newest snapshot with figures (ready, or outdated with unchanged figures); newest first. */
export function latestPerMarket(snapshots: readonly Snapshot[]): readonly Snapshot[] {
  return snapshots.filter((snapshot, index) =>
    usable(snapshot) && !snapshots.slice(0, index).some((earlier) => usable(earlier) && earlier.market_id === snapshot.market_id))
}

/** The report's latest period: its headline figure, or why that figure was not computed. */
function headlineOf(results: readonly PeriodResult[], report: ReportCode) {
  const latest = results.filter((result) => result.report === report).sort((a, b) => b.period.localeCompare(a.period))[0]
  if (latest === undefined) return null
  const key = HEADLINE_KEYS[report]
  return {
    result: latest,
    figure: latest.figures.find((figure) => figure.key === key) ?? null,
    omitted: latest.omitted.find((item) => item.key === key) ?? null,
  }
}

/** SC-46 change since the previous period (under the value, as sc_46 l.92); the sparkline, numerator and share bar are in the full report. */
function HeadlineTrend({ results, figure }: { readonly results: readonly PeriodResult[]; readonly figure: Figure }) {
  if (figure.value === null) return null
  const series = results
    .filter((result) => result.report === results[0]?.report && result.period_kind === 'month')
    .sort((a, b) => a.period.localeCompare(b.period))
    .flatMap((result) => {
      const value = result.figures.find((candidate) => candidate.key === figure.key)?.value
      return value == null ? [] : [{ period: result.period, value }]
    })
  const previous = series.at(-2)
  if (previous === undefined) return null
  return (
    <p className="mt-0.5 flex flex-wrap items-baseline gap-x-space-xs">
      <span className="font-data-mono-sm text-data-mono-sm text-on-surface font-semibold">{changeLabel(figure.unit, figure.value, previous.value)}</span>{' '}
      <span className="font-caption text-caption text-secondary">since {previous.period}</span>
    </p>
  )
}

/** sc_46 l.77 headline card: report, figure, value, change, and the link to the rows behind it. */
function HeadlineCard({ snapshotId, results, figure, context, first }: {
  readonly snapshotId: string
  readonly results: readonly PeriodResult[]
  readonly figure: Figure
  readonly context: string
  readonly first: boolean
}) {
  const label = figureLabel(figure.key)
  return (
    <article aria-label={`${context}: ${label}`} data-testid={first ? 'card' : undefined} className="bg-surface-container-lowest rounded p-space-md shadow-sm flex flex-col justify-between gap-space-sm">
      <div className="flex flex-col">
        <span className="font-caption text-caption text-secondary uppercase font-semibold tracking-wider mb-space-xs">{context}</span>
        <h3 className="font-section-heading text-section-heading text-on-surface font-medium">{label}</h3>
        <p className="mt-space-sm flex flex-wrap items-baseline gap-x-space-xs">
          <span className="font-data-mono-lg text-data-mono-lg text-primary font-bold tabular-nums break-all">{figureAmount(figure)}</span>
          {figureUnit(figure) !== undefined && ' '}
          {figureUnit(figure) !== undefined && <span className="font-caption text-caption text-secondary">{figureUnit(figure)}</span>}
        </p>
        <HeadlineTrend results={results} figure={figure} />
      </div>
      <Link href={rowsHref(snapshotId, figure.id)} aria-label={`Rows behind ${label}`} className="text-primary font-body-sm text-body-sm font-semibold hover:underline inline-flex items-center gap-0.5 min-h-6 max-sm:min-h-11">
        Rows behind this figure
        <Icon name="arrow_forward" size={14} />
      </Link>
    </article>
  )
}

function Headline({ snapshot, report, first }: { readonly snapshot: SnapshotDetail; readonly report: ReportCode; readonly first: boolean }) {
  const headline = headlineOf(snapshot.results, report)
  const context = `${report} ${REPORT_NAMES[report]} · ${headline?.result.period ?? 'no period'}${headline?.result.partial === true ? ' · partial year, not publishable' : ''}`
  if (headline?.figure != null) {
    return <HeadlineCard snapshotId={snapshot.id} results={snapshot.results.filter((result) => result.report === report)} figure={headline.figure} context={context} first={first} />
  }
  const reason = headline === null ? 'No period of this report has data in the snapshot.' : (headline.omitted?.reason ?? 'Not computed.')
  return (
    <article aria-label={`${context}: ${figureLabel(HEADLINE_KEYS[report])}`} data-testid={first ? 'card' : undefined} className="bg-surface-container-lowest rounded p-space-md shadow-sm flex flex-col gap-space-xs">
      <span className="font-caption text-caption text-secondary uppercase font-semibold tracking-wider">{context}</span>
      <h3 className="font-section-heading text-section-heading text-on-surface font-medium">{figureLabel(HEADLINE_KEYS[report])}</h3>
      <span className="font-data-mono-lg text-data-mono-lg text-on-surface font-bold">—</span>
      <p className="font-body-sm text-body-sm text-on-surface-variant">{reason}</p>
    </article>
  )
}

/** "months 2025-01 to 2025-06 (6) · year 2025 (partial)": the periods the snapshot has figures for. */
export function coverageOf(results: readonly PeriodResult[]): string {
  const months = [...new Set(results.filter((result) => result.period_kind === 'month').map((result) => result.period))].sort()
  const years = [...new Map(results.filter((result) => result.period_kind === 'year').map((result) => [result.period, result.partial])).entries()].sort()
  const parts = [
    months.length === 0 ? null : `months ${periodRange(months[0]!, months.at(-1)!)} (${months.length})`,
    ...years.map(([year, partial]) => `year ${year}${partial ? ' (partial, not publishable)' : ''}`),
  ]
  return parts.filter((part) => part !== null).join(' · ') || 'no period with figures'
}

/** Indicators of the latest periods that were not computed, once each, with the reason (unset thresholds among them). */
function omittedOf(snapshot: SnapshotDetail): readonly string[] {
  const latest = snapshot.reports.flatMap((report) => headlineOf(snapshot.results, report)?.result ?? [])
  const lines = latest.flatMap((result) => result.omitted.map((item) => `${result.report} ${figureLabel(item.key)}: ${item.reason ?? 'no reason was recorded.'}`))
  return [...new Set(lines)]
}

interface MarketOverviewProps {
  readonly snapshotId: string
  /** The first market's first card carries the visual-harness test id. */
  readonly first: boolean
}

/** One market: its latest usable snapshot's headline figures, data coverage and notes. What needs action is in the page's attention row. */
function MarketOverview({ snapshotId, first }: MarketOverviewProps) {
  const { can } = useSession()
  const { data: snapshot, meta, error, reload } = useResource<SnapshotDetail>(`/v1/compliance/snapshots/${snapshotId}`)
  if (error !== null) return <ErrorState message={errorMessage(error)} onRetry={reload} section />
  if (snapshot === null) return <LoadingState label="Loading the latest figures" />
  const title = `${marketName(snapshot.market)} · ${periodRange(snapshot.period_from, snapshot.period_to)}`
  const warnings = qualityWarnings(snapshot.input_data_quality)
  const omitted = omittedOf(snapshot)
  const notes = warnings.length + omitted.length
  const versions = snapshot.input_mapping_versions.map((version) => `v${version}`).join(', ') || '—'
  // SC-46 chart: the first monthly report's headline by month (R1 retail-customer share when computed).
  const monthly = [...snapshot.results].filter((result) => result.period_kind === 'month').sort((a, b) => a.period.localeCompare(b.period))
  const trendReport = snapshot.reports.find((report) => monthly.some((result) => result.report === report))
  const trend = trendReport === undefined ? null : <TrendChart results={monthly.filter((result) => result.report === trendReport)} figureKey={HEADLINE_KEYS[trendReport]} />
  return (
    <section className="flex flex-col gap-space-md" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <h2 className={`${SECTION_HEADING} flex flex-wrap items-center gap-space-xs`}>{title} {snapshot.state === 'outdated' && <StatusBadge state="outdated" label="Outdated: figures unchanged, inputs changed since" />}</h2>
        <Link href={`/compliance/snapshots/${snapshot.id}`} className="text-primary font-body-sm text-body-sm font-medium hover:underline inline-flex items-center gap-0.5 min-h-6 max-sm:min-h-11">
          Open the full report <Icon name="arrow_forward" size={14} />
        </Link>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-space-md">
        {snapshot.reports.map((report, index) => <Headline key={report} snapshot={snapshot} report={report} first={first && index === 0} />)}
      </div>
      {typeof meta.notice === 'string' && <p className={NOTE}>{meta.notice}</p>}
      {notes > 0 && (
        <Disclosure summary="Data notes" meta={String(notes)}>
          <div className="flex flex-col gap-space-sm">
            {warnings.length > 0 && (
              <div>
                <h3 className="font-body-md text-body-md font-semibold text-on-surface">Data-quality warnings</h3>
                <ul className={`${LIST} ${NOTE}`}>{warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
              </div>
            )}
            {omitted.length > 0 && (
              <div>
                <h3 className="font-body-md text-body-md font-semibold text-on-surface">Indicators not computed</h3>
                <ul className={`${LIST} ${NOTE}`}>{omitted.map((line) => <li key={line}>{line}</li>)}</ul>
                {can('settings.manage')
                  ? <div className="mt-space-xs"><LinkButton href="/settings" icon="tune">Open thresholds in settings</LinkButton></div>
                  : <p className={`${NOTE} mt-space-xs`}>Thresholds are tenant settings with no default; a tenant admin sets them.</p>}
              </div>
            )}
          </div>
        </Disclosure>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-md items-start">
        {trend !== null && <div className="lg:col-span-8">{trend}</div>}
        <Panel title={`Data coverage: ${snapshot.market.code}`} icon="fact_check" className={trend === null ? 'lg:col-span-12' : 'lg:col-span-4'}>
          <FactRows label="Data coverage">
            <FactRow icon="database" label="Loaded import batches" value={integer(snapshot.input_batch_ids.length)} />
            <FactRow icon="calendar_month" label="Periods with figures" detail={coverageOf(snapshot.results)} />
            <FactRow icon="route" label="Mapping versions" value={versions} />
            <FactRow icon="menu_book" label="Method version" value={snapshot.method_version} />
            <FactRow icon="schedule" label="Computed" detail={dateTime(snapshot.created_at)} />
          </FactRows>
        </Panel>
      </div>
    </section>
  )
}

/** Per market, the newest snapshot (any state): the one a failure is about. */
const newestPerMarket = (snapshots: readonly Snapshot[]) =>
  snapshots.filter((snapshot, index) => !snapshots.slice(0, index).some((earlier) => earlier.market_id === snapshot.market_id))

/** SC-46 Compliance overview, the MVP-A landing: what needs the compliance team first, then the latest R1-R5 headline figures per market. */
export function ComplianceOverview() {
  const { me, can, readOnly } = useSession()
  const { data, error, loading, reload } = useResource<Snapshot[]>('/v1/compliance/snapshots', { limit: RECENT_LIMIT }, computing)
  // Mapping drafts the person may approve (a draft they saved themselves needs someone else). Read only with mapping.approve.
  const drafts = useResource<MappingVersion[]>(can('mapping.approve') ? '/v1/import-mappings' : null, { limit: DRAFTS_LIMIT, kind: 'overlay' })
  // The dialog mounts per opening, so a "Create a new snapshot" for a market starts filled in.
  const [creating, setCreating] = useState<Partial<SnapshotRequest> | null>(null)
  if (error !== null && isNotAvailable(error)) return <NotAvailable />

  const mayCreate = !readOnly && can('snapshot.create')
  const snapshots = data ?? []
  const latest = latestPerMarket(snapshots)
  const recent = snapshots.slice(0, RECENT_ROWS)
  const running = snapshots.filter((snapshot) => snapshot.state === 'computing').length
  const awaiting = (drafts.data ?? []).filter((version) => version.state === 'draft' && version.created_by !== me.user.id)
  const items: AttentionItem[] = [
    ...(awaiting.length === 0 ? [] : [{
      key: 'mappings', text: `${countLabel(awaiting.length, 'mapping version')} ${awaiting.length === 1 ? 'awaits' : 'await'} approval`,
      action: <Link className="text-primary font-semibold hover:underline inline-flex items-center min-h-6 max-sm:min-h-11" href={`/compliance/mappings?version=${awaiting[0]!.id}`}>{awaiting.length === 1 ? `Review version ${awaiting[0]!.version}` : 'Review the newest'}</Link>,
    }]),
    ...latest.filter((snapshot) => snapshot.state === 'outdated').map((snapshot) => ({
      key: `outdated-${snapshot.id}`, text: `Snapshot ${snapshot.market.code} ${periodRange(snapshot.period_from, snapshot.period_to)} is outdated: an import or mapping changed after it was computed.`,
      action: mayCreate ? <Button size="sm" onClick={() => setCreating({ market: snapshot.market.code, period_from: snapshot.period_from, period_to: snapshot.period_to })}>Create a new snapshot</Button> : undefined,
    })),
    ...newestPerMarket(snapshots).filter((snapshot) => snapshot.state === 'failed').map((snapshot) => ({
      key: `failed-${snapshot.id}`, text: `The newest snapshot of ${marketName(snapshot.market)} (${periodRange(snapshot.period_from, snapshot.period_to)}) failed: ${(snapshot.failure_reason ?? 'no reason was recorded').replace(/\.$/, '')}.`,
    })),
  ]
  const approver = can('mapping.approve') ? <Link className="text-primary font-semibold hover:underline inline-flex items-center min-h-6" href="/compliance/mappings">Review mappings awaiting approval</Link> : null
  return (
    <>
      <PageHeader
        title="Compliance overview"
        summary="The latest indicator figures of each market, from its newest snapshot. They describe past periods only."
        actions={<>
          <LinkButton href={SNAPSHOTS_PATH} icon="description">Open reports</LinkButton>
          {mayCreate && <Button variant="primary" icon="add_circle" onClick={() => setCreating({})} data-testid="primary-action">Create snapshot</Button>}
        </>}
      />
      <AttentionRow items={items} />
      {running > 0 && <p className={NOTE} role="status">{countLabel(running, 'snapshot')} {running === 1 ? 'is' : 'are'} being computed. This page updates every few seconds.</p>}
      {can('compliance.read') && <ComplianceKpis />}
      {error !== null && <ErrorState message={errorMessage(error)} onRetry={reload} section />}
      {loading && <LoadingState label="Loading the latest snapshots" />}
      {data !== null && snapshots.length === 0 && (
        <EmptyState
          title="No compliance snapshot yet" icon="fact_check"
          action={can('import.manage') ? <LinkButton href="/imports/new" variant="primary" icon="cloud_upload">Upload export</LinkButton> : approver}
        >
          <p>A snapshot needs a loaded import for a market: 1 upload the exports, 2 map and approve the codes, 3 load the batch, 4 create the snapshot.</p>
          {!can('import.manage') && <p className="mt-space-xs">Ask an implementation consultant or tenant admin to upload the exports.{can('mapping.approve') && awaiting.length > 0 ? ' A mapping is waiting for your approval.' : ''}</p>}
        </EmptyState>
      )}
      {data !== null && snapshots.length > 0 && latest.length === 0 && <p className="font-body-sm text-body-sm text-secondary">No snapshot has figures yet.</p>}
      {latest.map((snapshot, index) => <MarketOverview key={snapshot.id} snapshotId={snapshot.id} first={index === 0} />)}
      {data !== null && snapshots.length > 1 && (
        <TableSection
          title="Recent snapshots"
          summary={`The newest ${countLabel(recent.length, 'snapshot')}; the snapshot list has every one.`}
          controls={<LinkButton href={SNAPSHOTS_PATH} size="sm" icon="history_edu">All snapshots</LinkButton>}
        >
          <DataTable caption={`Recent snapshots, newest first: ${recent.length} shown`} columns={SNAPSHOT_COLUMNS} rows={recent} rowKey={(snapshot) => snapshot.id} rowHref={snapshotHref} empty={{ title: 'No snapshots yet.' }} bare />
        </TableSection>
      )}
      {mayCreate && creating !== null && <CreateSnapshotDialog open initial={creating} onClose={() => setCreating(null)} />}
    </>
  )
}
