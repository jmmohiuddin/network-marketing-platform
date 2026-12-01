'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState } from 'react'
import { useApi } from '../../components/api-provider'
import { ApprovalBar } from '../../components/approval-bar'
import { Banner } from '../../components/banner'
import { Button, LinkButton } from '../../components/button'
import { KpiStat, KpiStrip } from '../../components/kpi-strip'
import { PageHeader } from '../../components/page-header'
import { StatusLine } from '../../components/status-line'
import { StatusBadge } from '../../components/status-badge'
import { LoadingState, NotAvailable } from '../../components/states'
import { TabPanel, Tabs } from '../../components/tabs'
import { useToast } from '../../components/toast'
import { countLabel, formatDateTime } from '../../lib/format'
import { MARKETS_PATH, type Market } from '../../lib/markets'
import { errorMessage } from '../../lib/messages'
import { useSession } from '../../lib/session'
import { useResource } from '../../lib/use-resource'
import { shortId } from '../admin/format'
import { LoadFailure } from '../admin/page-states'
import { useIdempotencyKey } from '../admin/resource'
import { approverNames, noApproverText } from '../admin/settings/labels'
import { downloadCsv, saveFile } from '../data/transfer'
import { CommitDialog } from './commit-dialog'
import { useDefaultedTab } from './default-tab'
import { WithholdingTab, withholdingLinesPath } from './withholding'
import { ledgerPath } from '../ledger/format'
import { hasResults, isFinished, isRunning, marketMoney, periodShort, periodText, reviewPath, RUN_STATE_LABELS, signedMoney } from './format'
import { LinesTable } from './lines-tab'
import { AdjustmentsTab, ChangesTab, ExceptionsTab, MoversTab, VarianceTab } from './review-tabs'
import { useRunRequest } from './run-request'
import type { CommitRequest, PeriodDetail, PeriodList, RunDetail, RunReview } from './types'

const ID_PREFIX = 'review'
const FINANCE = 'Finance approver'

/** SC-02 Run review (FR-COMP-005/006): KPIs, review tabs, and the approval bar that requests or commits the run. */
export function RunReviewPage({ periodId, runId }: { readonly periodId: string; readonly runId: string }) {
  const { can } = useSession()
  if (!can('run.review')) return <NotAvailable />
  return <ReviewView periodId={periodId} runId={runId} />
}

function ReviewView({ periodId, runId }: { readonly periodId: string; readonly runId: string }) {
  const run = useResource<RunDetail>(`/v1/runs/${runId}`, undefined, (data) => isRunning(data.state))
  const period = useResource<PeriodDetail>(`/v1/periods/${periodId}`)
  const calendars = useResource<PeriodList>(period.data === null ? null : '/v1/periods', { calendar_id: period.data?.calendar_id, limit: 1 })
  const markets = useResource<Market[]>(MARKETS_PATH)
  const review = useResource<RunReview>(run.data !== null && hasResults(run.data.state) ? `/v1/runs/${runId}/review` : null)
  const failure = run.error ?? period.error ?? calendars.error ?? review.error
  if (failure !== null) return <LoadFailure error={failure} onRetry={() => [run, period, calendars, review].forEach((resource) => resource.reload())} />
  if (run.data === null || period.data === null || calendars.data === null) return <LoadingState label="Loading the run" />
  if (run.data.period_id !== periodId) return <NotAvailable />
  const calendar = calendars.data.calendars.find((candidate) => candidate.id === period.data!.calendar_id)
  const zone = calendar?.cutoff_time_zone
  const label = periodText(period.data, zone)
  const market = markets.data?.find((candidate) => candidate.id === period.data!.market_id)
  return <Review run={run.data} period={period.data} label={label} zone={zone} market={market} review={review.data} reload={() => [run, period, review].forEach((resource) => resource.reload())} />
}

interface ReviewProps {
  readonly run: RunDetail
  readonly period: PeriodDetail
  readonly label: string
  /** The calendar's cut-off zone, for period names. */
  readonly zone: string | undefined
  readonly market: Market | undefined
  readonly review: RunReview | null
  readonly reload: () => void
}

function Review({ run, period, label, zone, market, review, reload }: ReviewProps) {
  const api = useApi()
  const toast = useToast()
  const router = useRouter()
  const pathname = usePathname()
  const { me, can, readOnly } = useSession()
  const runs = useRunRequest()
  const requestKey = useIdempotencyKey()
  const [acknowledged, setAcknowledged] = useState<ReadonlySet<string>>(new Set())
  const [request, setRequest] = useState<CommitRequest | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState<'request' | 'export' | null>(null)
  const [committing, setCommitting] = useState(false)
  // PLAN B-MKT §5 SC-02 / BUG-131: the API lets tax.read and run.review read the run's tax lines (KPI); the tab and /tax need tax.read.
  const lineReader = (can('tax.read') || can('run.review')) && review !== null
  const taxReader = can('tax.read') && review !== null
  const taxLines = useResource<unknown[]>(lineReader ? '/v1/tax/lines' : null, { run_id: run.id, limit: 1 })
  const withheld = (taxLines.meta.totals as { readonly withheld_minor: string } | undefined)?.withheld_minor ?? null
  const blocking = review?.exceptions.filter((exception) => exception.blocking) ?? []
  const information = (review?.exceptions.length ?? 0) - blocking.length
  const acknowledgedCount = blocking.filter((exception) => acknowledged.has(exception.id)).length
  // The exceptions badge says what it counts: the ones that block the commit (attention colour), else those with no action.
  const exceptionBadge = review === null ? {} : blocking.length > 0
    ? { count: blocking.length, countLabel: 'blocking', tone: 'attention' as const }
    : information > 0 ? { count: information, countLabel: 'information' } : {}
  const tabs = [
    { id: 'exceptions', label: 'Exceptions', ...exceptionBadge },
    { id: 'variance', label: 'Variance' },
    { id: 'movers', label: 'Top movers', ...(review === null ? {} : { count: review.movers.length }) },
    { id: 'lines', label: 'Lines' },
    { id: 'changes', label: 'What changed' },
    { id: 'adjustments', label: 'Adjustments', ...(review === null ? {} : { count: review.adjustments.reduce((sum, row) => sum + row.count, 0) }) },
    ...(taxReader && market !== undefined ? [{ id: 'withholding', label: 'Withholding' }] : []),
  ]
  // The blocking exceptions are what the approver must decide on: the review opens on them when there are any.
  const [tab, selectTab] = useDefaultedTab(tabs, blocking.length > 0 ? 'exceptions' : 'variance')
  const write = (permission: string) => !readOnly && can(permission)
  const calculated = run.state === 'calculated'
  const involved = run.prepared_by.id === me.user.id || run.commit_requested_by === me.user.id
  // who may commit commits directly: requesting would make them the requester, whom the API refuses as committer
  const mayCommit = write('run.commit') && !involved
  const acknowledge = (id: string, on: boolean) => setAcknowledged((current) => new Set([...current].filter((value) => value !== id).concat(on ? [id] : [])))
  const ruleKeys = review?.variance.map((row) => row.rule_key) ?? []

  async function requestCommit() {
    setBusy('request')
    setProblem(null)
    try {
      const { data } = await api.post<CommitRequest>(`/v1/runs/${run.id}/request-commit`, {}, { idempotencyKey: requestKey })
      setRequest(data)
      toast({ message: 'Commit requested. Someone who may commit runs decides it.' })
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setBusy(null)
    }
  }
  async function exportLines() {
    setBusy('export')
    setProblem(null)
    try {
      const { blob, filename } = await downloadCsv(`/v1/runs/${run.id}/lines`, { format: 'csv' })
      saveFile(blob, filename)
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setBusy(null)
    }
  }
  async function rerun() {
    const id = await runs.start(period.id)
    if (id !== null) router.push(reviewPath(period.id, id))
  }

  const totals = review?.totals
  const previousGross = totals?.previous?.gross_minor
  const adjustments = review?.adjustments ?? []
  // The request's answer names who may commit; after a reload only the time is known (GET /v1/runs carries no approvers).
  const commitState = request !== null
    ? (request.eligible_approvers.length === 0 ? noApproverText(FINANCE) : `Waiting for: ${approverNames(request.eligible_approvers)}`)
    : run.commit_requested_at === null ? undefined : `Commit requested ${formatDateTime(run.commit_requested_at)}`
  const short = zone === undefined ? label : periodShort(period.starts_at, period.ends_at, zone)
  const decisionOpen = calculated && blocking.length > 0
  return (
    <div className={`flex flex-col gap-space-md${calculated ? ' pb-24' : ''}`}>
      <PageHeader
        title={`Run review — ${short}`}
        breadcrumbs={[{ label: 'Periods and runs', href: `/periods?calendar=${period.calendar_id}` }, { label: 'Run review' }]}
        state={<StatusBadge state={run.state} label={RUN_STATE_LABELS[run.state]} />}
        meta={<>
          <span>{label}</span>
          <span>{run.plan_version.plan.name} v{run.plan_version.version}</span>
          <span>Prepared by {run.prepared_by.display_name ?? 'another user'} · {formatDateTime(run.finished_at)}</span>
          <span className="font-data-mono-sm text-data-mono-sm">Run {shortId(run.id)}</span>
        </>}
        actions={<>
          {!readOnly && review !== null && <Button icon="download" loading={busy === 'export'} onClick={exportLines}>Export lines CSV</Button>}
          {(calculated || run.state === 'failed') && !isFinished(period.state) && write('run.execute') && <Button icon="restart_alt" loading={runs.busy === period.id} onClick={rerun}>Re-run</Button>}
        </>}
      />
      {run.state === 'failed' && <Banner tone="danger" title="The run failed">{run.error?.message ?? 'The calculation did not finish.'} {run.error === null ? '' : `(${run.error.code})`} Re-run the period after fixing the cause.</Banner>}
      {isRunning(run.state) && <Banner tone="info" title="Calculating">{run.progress ?? 'Waiting for a worker'}. This page updates when the run finishes.</Banner>}
      {run.state === 'discarded' && <Banner tone="warning" title="Superseded">A newer run of this period replaced this one; its results stay for reference.</Banner>}
      {run.state === 'committed' && (
        <Banner tone="success" title="Committed"
          action={run.journal_entry_id != null && can('ledger.read') ? <LinkButton icon="receipt_long" href={ledgerPath(period.market_id, undefined, { entry: run.journal_entry_id })}>Open the journal entry</LinkButton> : undefined}>
          Committed {formatDateTime(run.committed_at)}. The results of this period are fixed; corrections go through a restatement.{run.journal_entry_id === null ? ' No journal entry was posted for this run: either no payee had a non-zero amount, or the run was committed before the ledger existed.' : ''}
        </Banner>
      )}
      {runs.error !== null && <Banner tone="danger" title="The re-run was refused">{errorMessage(runs.error)}</Banner>}
      {problem !== null && <Banner tone="danger">{problem}</Banner>}
      {review === null ? (hasResults(run.state) && <LoadingState label="Loading the review" />) : (
        <>
          <KpiStrip>
            <KpiStat label="Gross" value={marketMoney(totals!.current.gross_minor, market)}
              detail={previousGross === undefined ? 'No committed previous period' : `${signedMoney((BigInt(totals!.current.gross_minor) - BigInt(previousGross)).toString(), market)} vs previous`} />
            <KpiStat label="Payees" value={totals!.current.payee_count.toLocaleString()} detail={totals!.previous === null ? undefined : `${totals!.previous.payee_count.toLocaleString()} previously`} />
            <KpiStat label="Lines" value={totals!.current.line_count.toLocaleString()} detail={totals!.previous === null ? undefined : `${totals!.previous.line_count.toLocaleString()} previously`} />
            <KpiStat label="Adjustments" value={marketMoney(adjustments.reduce((sum, row) => sum + BigInt(row.amount_minor), 0n).toString(), market)}
              detail={`${adjustments.reduce((sum, row) => sum + row.count, 0)} lines`} />
            {lineReader && (
              <KpiStat label="Withheld" value={withheld === null ? null : marketMoney(withheld, market)}
                detail={taxLines.error !== null ? 'The withholding total could not be loaded.'
                  : !taxReader ? 'Withheld from this run' : <Link className="text-primary font-semibold hover:underline" href={withholdingLinesPath(period.market_id, period.id, run.id)}>Withholding lines</Link>} />
            )}
          </KpiStrip>
          {/* On the Exceptions tab the list itself says how many are acknowledged; elsewhere this line keeps the gate in view. */}
          {decisionOpen && tab !== 'exceptions' && (
            <StatusLine tone="attention" icon="flag" action={<Button size="sm" onClick={() => selectTab('exceptions')}>Show exceptions</Button>}>
              {countLabel(blocking.length, 'blocking exception')} must be acknowledged before this run can be committed: {acknowledgedCount} of {blocking.length} acknowledged.
            </StatusLine>
          )}
          <div>
            <Tabs label="Run review" idPrefix={ID_PREFIX} tabs={tabs} selected={tab} onSelect={selectTab} phoneSelect />
            <TabPanel idPrefix={ID_PREFIX} tabId={tab}>
              {tab === 'variance' && <VarianceTab review={review} market={market} zone={zone} />}
              {tab === 'movers' && <MoversTab review={review} market={market} zone={zone} onLines={(id) => router.replace(`${pathname}?tab=lines&payee=${id}`)} />}
              {tab === 'exceptions' && <ExceptionsTab review={review} acknowledged={acknowledged} onAcknowledge={calculated && write('run.commit') ? acknowledge : null} />}
              {tab === 'lines' && <LinesTable runId={run.id} market={market} ruleKeys={ruleKeys} />}
              {tab === 'changes' && <ChangesTab review={review} runId={run.id} version={run.plan_version.version} />}
              {tab === 'adjustments' && <AdjustmentsTab review={review} market={market} runId={run.id} ruleKeys={ruleKeys} />}
              {tab === 'withholding' && market !== undefined && <WithholdingTab market={market} runId={run.id} />}
            </TabPanel>
          </div>
        </>
      )}
      {calculated && (
        <ApprovalBar
          preparedBy={`Prepared by ${run.prepared_by.id === me.user.id ? 'you' : run.prepared_by.display_name ?? 'another user'}`}
          preparedAt={formatDateTime(run.finished_at)}
          blockedReason={can('run.commit') && involved ? 'You prepared or requested this run, so someone else must commit it.' : undefined}
          approvers={commitState}
          summary={decisionOpen ? `${acknowledgedCount} of ${blocking.length} blocking exceptions acknowledged` : undefined}
          actions={<>
            {run.commit_requested_at === null && request === null && write('run.execute') && !mayCommit && (
              <Button variant="primary" icon="send" loading={busy === 'request'} data-testid="primary-action" onClick={requestCommit}>Request commit</Button>
            )}
            {mayCommit && review !== null && (
              <Button variant="primary" icon="verified" data-testid="primary-action" onClick={() => setCommitting(true)}>Commit run</Button>
            )}
          </>}
        />
      )}
      {committing && review !== null && (
        <CommitDialog run={run} review={review} period={label} market={market} withheld={withheld} acknowledged={acknowledged} onAcknowledge={acknowledge}
          onClose={() => setCommitting(false)} onDone={() => {
            setCommitting(false)
            reload()
          }} />
      )}
    </div>
  )
}
