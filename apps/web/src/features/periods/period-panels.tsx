'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { Banner } from '../../components/banner'
import { Disclosure } from '../../components/disclosure'
import { Icon } from '../../components/icon'
import { KpiStat, KpiStrip } from '../../components/kpi-strip'
import { Stepper, type Step } from '../../components/stepper'
import { StatusBadge } from '../../components/status-badge'
import { LoadingState } from '../../components/states'
import { formatDateTime } from '../../lib/format'
import type { Market } from '../../lib/markets'
import type { Resource } from '../../lib/use-resource'
import { shortId } from '../admin/format'
import { LoadFailure } from '../admin/page-states'
import { blockerLabel, blockerText, cutOffText, isRunning, listedBlockers, marketMoney, PERIOD_STATE_LABELS, periodName, periodShort, REPLAY_LABELS, reviewPath, RUN_STATE_LABELS } from './format'
import type { Blocker, Calendar, PeriodDetail, PeriodRow, ReplayResult, RunDetail, Sync } from './types'

const MONO = 'font-data-mono-sm text-data-mono-sm'
const HEADING = 'font-section-heading text-section-heading text-on-surface'

const STEPS = ['Open', 'Cut-off', 'Calculating', 'Calculated', 'Committed', 'Paid', 'Closed'] as const

/** Index of the period's current step in STEPS: "Cut-off" once the cut-off passed while still open. */
function stepOf(period: PeriodRow): number {
  if (period.state === 'open') return period.cut_off_passed ? 1 : 0
  return STEPS.indexOf(PERIOD_STATE_LABELS[period.state] as (typeof STEPS)[number])
}

/**
 * The target period's lifecycle as one line: steps reached read in the normal text colour, the current one is bold, steps
 * to come are plain text (never faded by opacity, which failed contrast). Phones get "Step 4 of 7 · Calculated".
 */
export function StateTimeline({ period, calendar }: { readonly period: PeriodRow; readonly calendar: Calendar }) {
  const current = stepOf(period)
  const steps: readonly Step[] = STEPS.map((label, index) => ({ label, status: index < current ? 'done' : index === current ? 'current' : 'todo' }))
  return (
    <section aria-labelledby="timeline-title">
      <h2 id="timeline-title" className="sr-only">Lifecycle · {periodName(period.starts_at, period.ends_at, calendar.cutoff_time_zone)}</h2>
      <div className="max-sm:hidden"><Stepper label="Period lifecycle" variant="line" steps={steps} /></div>
      <p className="sm:hidden font-body-sm text-body-sm text-secondary">Step {current + 1} of {STEPS.length} · <span className="font-semibold text-primary">{STEPS[current]}</span></p>
    </section>
  )
}

const SYNC_LABELS: Readonly<Record<Sync['state'], string>> = {
  failing: 'Failing', behind: 'Behind', thresholds_not_set: 'Thresholds not set', healthy: 'Healthy', none: 'No sources',
}

/** The newest successful sync among the market's sources. */
function lastSuccess(sync: Sync): string | null {
  return sync.sources.map((source) => source.last_success_at).filter((at): at is string => at !== null).sort().at(-1) ?? null
}

/** The codes of the blockers the band names for the target: their rows do not repeat them. */
export const statedBlockerCodes = (period: PeriodRow | undefined): ReadonlySet<string> => new Set((period === undefined ? [] : listedBlockers(period)).map((blocker) => blocker.code))

interface BandText {
  readonly heading: string
  readonly sentence: ReactNode
}

/** The one thing to know about the target period, in words (the audit's band copy). */
function bandText(period: PeriodRow, calendar: Calendar, detail: PeriodDetail | null, run: RunDetail | null): BandText {
  const short = periodShort(period.starts_at, period.ends_at, calendar.cutoff_time_zone)
  const cutOff = cutOffText(period.ends_at, calendar.cutoff_time_zone)
  const latest = period.latest_run
  switch (period.state) {
    case 'calculating':
      return { heading: `Calculating ${short}`, sentence: `${run?.progress ?? 'Waiting for a worker'}. This page updates when the run finishes.` }
    case 'calculated': {
      const who = run?.prepared_by.display_name ?? 'Another user'
      return { heading: `${short} is calculated`, sentence: `${who} finished the run${latest?.finished_at == null ? '' : ` on ${formatDateTime(latest.finished_at)}`}. A second person commits it.` }
    }
    case 'committed':
    case 'paid':
      return { heading: `${short} is ${period.state}`, sentence: `${run?.committed_at == null ? 'Committed' : `Committed ${formatDateTime(run.committed_at)}`}. Corrections go through a restatement.` }
    case 'closed':
      return { heading: `${short} is closed`, sentence: 'Closed periods are never edited.' }
    default: {
      if (!period.cut_off_passed) return { heading: `${short} is open`, sentence: `Orders are still arriving. Cut-off is ${cutOff}.` }
      const sync = detail?.sync
      if (period.blockers.some((blocker) => blocker.code === 'SYNC_BEHIND')) {
        return { heading: `${short} cannot be trusted yet`, sentence: 'Calculating now may be refused until order sync recovers.' }
      }
      if (listedBlockers(period).length > 0) return { heading: `${short} is waiting`, sentence: `Cut-off passed ${cutOff}.` }
      return { heading: `${short} is ready to calculate`, sentence: `Cut-off passed ${cutOff}.${sync?.state === 'healthy' ? ' Order sync is healthy.' : ''}` }
    }
  }
}

/**
 * One surface for the target period instead of the lifecycle strip, four KPI cards and a blockers list: what it is
 * waiting for in a sentence, its lifecycle on one line, and four figures. The primary action sits in the page header.
 */
export function PeriodStatus({ period, calendar, detail, run, market, lateHref }: {
  readonly period: PeriodRow
  readonly calendar: Calendar
  readonly detail: Resource<PeriodDetail>
  readonly run: Resource<RunDetail> | null
  readonly market: Market | undefined
  /** The late-item queue of this market, for who may manage it. */
  readonly lateHref: string | null
}) {
  const sync = detail.data?.sync
  const latest = period.latest_run
  const stated = listedBlockers(period).filter((blocker) => blocker.code !== 'BEFORE_CUTOFF')
  const text = bandText(period, calendar, detail.data, run?.data ?? null)
  const blockers = listedBlockers(period)
  return (
    <div className="flex flex-col gap-space-sm">
      <section aria-labelledby="status-title" className="rounded-xl bg-surface-container-low p-space-md flex flex-col gap-space-sm" data-testid="status">
        <div className="flex flex-wrap items-center gap-space-sm">
          <h2 id="status-title" className={HEADING}>{text.heading}</h2>
          <StatusBadge state={period.state} label={PERIOD_STATE_LABELS[period.state]} />
        </div>
        <p className="font-body-md text-body-md text-on-surface">{text.sentence}</p>
        {stated.length > 0 && (
          <ul className="flex flex-col gap-space-xxs" aria-label="What blocks this period">
            {stated.map((blocker) => (
              <li key={blocker.code} className="flex items-start gap-space-xs font-body-sm text-body-sm text-on-surface">
                <Icon name={blocker.code === 'SYNC_BEHIND' ? 'sync_problem' : 'block'} size={16} className="mt-0.5 shrink-0 text-error" />
                <span>{blockerText(blocker)}</span>
              </li>
            ))}
          </ul>
        )}
        <StateTimeline period={period} calendar={calendar} />
      </section>
      <KpiStrip>
        <KpiStat label="Order sync" value={sync === undefined ? null : SYNC_LABELS[sync.state]}
          detail={detail.error !== null ? 'Sync health could not be read.' : sync === undefined ? 'Loading' : `Last sync ${formatDateTime(lastSuccess(sync))}`} />
        <KpiStat label="Gross" value={latest === null ? null : marketMoney(latest.gross_minor, market)}
          detail={latest === null ? 'Not calculated yet' : `Run ${RUN_STATE_LABELS[latest.state].toLowerCase()}`} />
        <KpiStat label="Late items" value={String(period.late.pending)}
          detail={lateHref !== null && period.late.pending > 0 ? <Link className="text-primary font-semibold hover:underline" href={lateHref}>Review pending items</Link> : `${period.late.decided} decided`} />
        <KpiStat label="Readiness" value={blockers.length === 0 ? 'Ready' : `${blockers.length} ${blockers.length === 1 ? 'blocker' : 'blockers'}`}
          detail={blockers.length === 0 ? 'Nothing blocks a calculation' : blockers.map(blockerLabel).join(', ')} />
      </KpiStrip>
    </div>
  )
}

/** The replay verdict with its hashes (FR-COMP-008, W-B3-5). */
export function ReplayBanner({ period, result }: { readonly period: string; readonly result: ReplayResult }) {
  return (
    <Banner tone={result.status === 'match' ? 'success' : 'danger'} title={`Replay of ${period}: ${REPLAY_LABELS[result.status] ?? result.status}`}>
      <dl className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-x-space-sm font-caption text-caption" data-testid="replay-hashes">
        <dt className="text-secondary">Inputs hash</dt><dd className={`${MONO} break-all`}>{result.inputs_hash}</dd>
        <dt className="text-secondary">Result hash</dt><dd className={`${MONO} break-all`}>{result.result_hash ?? '—'}</dd>
        <dt className="text-secondary">Lines hash</dt><dd className={`${MONO} break-all`}>{result.lines_hash ?? '—'}</dd>
        <dt className="text-secondary">Engine version</dt><dd className={MONO}>{result.engine_version}</dd>
      </dl>
    </Banner>
  )
}

function Fact({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-space-sm p-2 rounded bg-surface-container-low">
      <dt className="font-body-sm text-body-sm text-secondary">{label}</dt>
      <dd className={`${MONO} text-on-surface text-right min-w-0 break-all`}>{children}</dd>
    </div>
  )
}

/** A blocker chip: sync health in the error tone (it can clear any moment), structural blockers neutral. */
export const blockerChip = (blocker: Blocker): string =>
  `px-2 py-0.5 rounded ${blocker.code === 'SYNC_BEHIND' ? 'bg-error-container text-on-error-container' : 'bg-secondary-container text-on-secondary-container'}`

/**
 * Who prepared the target's latest run and from which inputs: reference detail, closed until asked for (sc_01 run
 * diagnostics). Blockers are in the status band, not repeated here.
 */
export function RunDetails({ run, canReview, period }: { readonly run: Resource<RunDetail> | null; readonly canReview: boolean; readonly period: PeriodRow }) {
  const data = run?.data ?? null
  return (
    <div data-testid="diagnostics">
      <h2 className="sr-only">Run diagnostics</h2>
      <Disclosure summary="Run details" meta={data === null ? undefined : <StatusBadge state={data.state} label={RUN_STATE_LABELS[data.state]} />}>
        <div className="flex flex-col gap-space-sm">
          {run === null && <p className="font-body-sm text-body-sm text-secondary">No run of this period yet.</p>}
          {run?.error != null && <LoadFailure error={run.error} onRetry={run.reload} section />}
          {run !== null && run.error === null && data === null && <LoadingState label="Loading the run" plain />}
          {data !== null && (
            <>
              {isRunning(data.state) && <p role="status" className="font-body-sm text-body-sm text-primary font-medium">{data.progress ?? 'Waiting for a worker'}…</p>}
              {data.error !== null && <Banner tone="danger" title="The run failed">{data.error.message} ({data.error.code})</Banner>}
              <dl className="grid grid-cols-1 md:grid-cols-2 gap-1">
                <Fact label="Run">{shortId(data.id)}</Fact>
                <Fact label="Plan version">{`${data.plan_version.plan.name} v${data.plan_version.version}`}</Fact>
                <Fact label="Prepared by">{data.prepared_by.display_name ?? '—'}</Fact>
                {data.snapshot !== null && <Fact label="Inputs known at">{formatDateTime(data.snapshot.known_at)}</Fact>}
                {data.snapshot !== null && <Fact label="Orders · events">{`${data.snapshot.row_counts.orders ?? 0} · ${data.snapshot.row_counts.order_events ?? 0}`}</Fact>}
                {data.inputs_hash !== null && <Fact label="Inputs hash">{data.inputs_hash}</Fact>}
              </dl>
              {canReview && (data.state === 'calculated' || data.state === 'committed') && (
                <Link className="inline-flex items-center min-h-6 font-body-sm text-body-sm text-primary hover:underline font-semibold" href={reviewPath(period.id, data.id)}>Open the run review</Link>
              )}
            </>
          )}
        </div>
      </Disclosure>
    </div>
  )
}
