'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useApi } from '../../components/api-provider'
import { Banner } from '../../components/banner'
import { Button, LinkButton } from '../../components/button'
import { DataTable } from '../../components/data-table'
import { Select } from '../../components/form-field'
import { PageHeader } from '../../components/page-header'
import { RowMenu, type RowMenuItem } from '../../components/row-menu'
import { SegmentedControl } from '../../components/segmented-control'
import { StatusBadge } from '../../components/status-badge'
import { EmptyState, LoadingState, NotAvailable } from '../../components/states'
import { TabPanel, Tabs } from '../../components/tabs'
import { useCursorPages } from '../../lib/cursor-pages'
import { countLabel, formatDateTime } from '../../lib/format'
import { MARKETS_PATH, type Market } from '../../lib/markets'
import { errorMessage } from '../../lib/messages'
import { readRemembered, remember } from '../../lib/remembered-choice'
import { useSession } from '../../lib/session'
import { useResource } from '../../lib/use-resource'
import { isUuid } from '../admin/format'
import { LoadFailure } from '../admin/page-states'
import { inSentence, personName } from '../cases/format'
import { RestatementDialog, type RestatementPeriod } from '../cases/restatement-dialog'
import { CloseDialog, type ClosePeriod } from './close-dialog'
import { useDefaultedTab } from './default-tab'
import { blockerLabel, canCalculate, cutOffText, hasResults, isFinished, isRunning, marketAmount, periodGroup, periodName, periodShort, PERIOD_STATE_LABELS, reviewPath, rowBlockers, targetPeriod, type PeriodGroup } from './format'
import { blockerChip, PeriodStatus, ReplayBanner, RunDetails, statedBlockerCodes } from './period-panels'
import { useRunRequest } from './run-request'
import type { Calendar, PeriodDetail, PeriodList, PeriodRow, ReplayResult, RunDetail } from './types'

const ID_PREFIX = 'periods'
const MONO = 'font-data-mono-sm text-data-mono-sm'
/** The calendar chosen last, kept in this browser so the page opens on it (the URL still wins). */
const CALENDAR_CHOICE = 'periods.calendar'
/** Up to this many calendars the choice is one segmented control; more become a select. */
const SEGMENTED_MAX = 3

const GROUP_LABELS: Readonly<Record<PeriodGroup, string>> = { attention: 'Needs attention', upcoming: 'Upcoming', history: 'History' }

const busyPeriods = (list: PeriodList) => list.periods.some((period) => period.state === 'calculating' || (period.latest_run !== null && isRunning(period.latest_run.state)))

/** SC-01 Periods and runs (FR-COMP-001/002/008): calendars, the target period's status, its periods and run actions. */
export function PeriodsPage() {
  const { can } = useSession()
  const params = useSearchParams()
  if (!can('period.read')) return <NotAvailable />
  const requested = params.get('calendar')
  const calendarId = requested !== null && isUuid(requested) ? requested : null
  return <CalendarView key={calendarId ?? ''} calendarId={calendarId} />
}

function CalendarView({ calendarId }: { readonly calendarId: string | null }) {
  const api = useApi()
  const router = useRouter()
  const pathname = usePathname()
  const { me, can, readOnly } = useSession()
  const pages = useCursorPages()
  const list = useResource<PeriodList>('/v1/periods', { calendar_id: calendarId ?? undefined, cursor: pages.cursor }, busyPeriods)
  const markets = useResource<Market[]>(MARKETS_PATH)
  const runs = useRunRequest()
  const [replay, setReplay] = useState<{ readonly period: string; readonly result: ReplayResult } | null>(null)
  const [replaying, setReplaying] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [restating, setRestating] = useState<RestatementPeriod | null>(null)
  const [closing, setClosing] = useState<ClosePeriod | null>(null)
  const [showUpcoming, setShowUpcoming] = useState(false)
  const calendars = list.data?.calendars ?? []
  const calendar = calendars.find((candidate) => candidate.id === calendarId)
  const first = calendars[0]?.id
  const allPeriods = calendar === undefined ? [] : list.data?.periods ?? []
  // No (or an unknown) calendar in the URL: the one chosen last, else the first whose market is live (a draft market has no
  // periods to work on), else the first, so the URL always names the calendar shown. Waits for the markets to answer (or fail).
  useEffect(() => {
    if (calendar !== undefined || first === undefined || (markets.data === null && markets.error === null)) return
    const live = calendars.find((candidate) => markets.data?.find((market) => market.id === candidate.market.id)?.state === 'live')?.id
    const chosen = readRemembered(CALENDAR_CHOICE, calendars.map((candidate) => candidate.id)) ?? live ?? first
    router.replace(`${pathname}?calendar=${chosen}`)
  }, [calendar, first, calendars, markets.data, markets.error, pathname, router])
  // The target comes from the newest page, so paging the table never moves the status band and run details.
  // shortcut: only the newest page (50 periods) is searched for the oldest pending period; add a server-side target to the period list when a calendar can have more pending periods than that.
  const head = useResource<PeriodList>(pages.cursor === undefined ? null : '/v1/periods', { calendar_id: calendarId ?? undefined }, busyPeriods)
  const target = targetPeriod(pages.cursor === undefined ? allPeriods : calendar === undefined ? [] : head.data?.periods ?? [])
  const polling = (data: { readonly state: string }) => isRunning(data.state as RunDetail['state']) || data.state === 'calculating'
  const detail = useResource<PeriodDetail>(target === undefined ? null : `/v1/periods/${target.id}`, undefined, polling)
  const latestRunId = target?.latest_run?.id ?? null
  const run = useResource<RunDetail>(latestRunId === null ? null : `/v1/runs/${latestRunId}`, undefined, polling)

  const groups: Readonly<Record<PeriodGroup, readonly PeriodRow[]>> = {
    attention: allPeriods.filter((period) => periodGroup(period) === 'attention'),
    upcoming: allPeriods.filter((period) => periodGroup(period) === 'upcoming'),
    history: allPeriods.filter((period) => periodGroup(period) === 'history'),
  }
  const more = typeof list.meta.next_cursor === 'string' || pages.hasPrevious
  const tabs = (['attention', 'upcoming', 'history'] as const).map((id) => ({
    id, label: GROUP_LABELS[id], count: groups[id].length, countLabel: more ? 'on this page' : undefined, ...(id === 'attention' && groups.attention.length > 0 ? { tone: 'attention' as const } : {}),
  }))
  const [tab, selectTab] = useDefaultedTab(tabs, (['attention', 'upcoming', 'history'] as const).find((id) => groups[id].length > 0) ?? 'attention')

  if (list.error !== null) return <LoadFailure error={list.error} onRetry={list.reload} />
  if (list.data === null || (calendar === undefined && first !== undefined)) return <LoadingState label="Loading periods and runs" />
  if (calendar === undefined) {
    return (
      <>
        <PageHeader title="Periods and runs" />
        <EmptyState title="No calendar yet" icon="calendar_month"
          action={can('market.manage') ? <LinkButton href="/settings/markets">Open markets</LinkButton> : undefined}>
          Periods appear once a market has a calendar. A tenant admin adds calendars in Markets.
        </EmptyState>
      </>
    )
  }
  const market = markets.data?.find((candidate) => candidate.id === calendar.market.id)
  const label = (period: PeriodRow) => periodName(period.starts_at, period.ends_at, calendar.cutoff_time_zone)
  const write = (permission: string) => !readOnly && can(permission)
  const stated = statedBlockerCodes(target)
  const lateHref = can('late.manage') ? `/periods/late?state=pending&market_id=${calendar.market.id}` : null

  async function calculate(period: PeriodRow) {
    setProblem(null)
    if ((await runs.start(period.id)) !== null) list.reload()
  }
  async function replayRun(period: PeriodRow, runId: string) {
    setReplaying(period.id)
    setProblem(null)
    setReplay(null)
    try {
      const { data } = await api.post<ReplayResult>(`/v1/runs/${runId}/replay`, {})
      setReplay({ period: label(period), result: data })
    } catch (error) {
      setProblem(`The replay of ${label(period)} could not run. ${errorMessage(error)}`)
    } finally {
      setReplaying(null)
    }
  }
  const blockers = (period: PeriodRow) => {
    const shown = rowBlockers(period, { planned: calendar.plan !== null, stated: period.id === target?.id ? stated : new Set<string>() })
    return shown.length === 0 ? null : <ul className="flex flex-wrap gap-1 pt-0.5">{shown.map((b) => <li key={b.code} className={`${blockerChip(b)} font-caption text-caption`}>{blockerLabel(b)}</li>)}</ul>
  }
  const reviewable = (period: PeriodRow) => can('run.review') && period.latest_run !== null && hasResults(period.latest_run.state)

  const primary = (() => {
    if (target === undefined) return null
    if (target.state === 'calculated' && reviewable(target)) {
      return <LinkButton variant="primary" icon="verified" href={reviewPath(target.id, target.latest_run!.id)} data-testid="primary-action">Open review</LinkButton>
    }
    if (target.state === 'open' && canCalculate(target) && write('run.execute')) {
      return <Button variant="primary" icon="calculate" loading={runs.busy === target.id} data-testid="primary-action" onClick={() => calculate(target)}>Calculate {periodShort(target.starts_at, target.ends_at, calendar.cutoff_time_zone)}</Button>
    }
    return null
  })()

  /**
   * Row actions, sc_01 style: one button, the rest under "More actions", so a row stays one line (BUG-094). "Open review"
   * is a button only on the rows that need attention; elsewhere the period's name is the link.
   */
  const actions = (period: PeriodRow) => {
    const latest = period.latest_run
    const name = label(period)
    const verb = period.state === 'open' ? 'Calculate' : 'Re-run'
    const buttons: readonly (RowMenuItem & { readonly busy?: boolean })[] = [
      ...(canCalculate(period) && write('run.execute') && !(target?.id === period.id && period.state === 'open')
        ? [{ label: verb, ariaLabel: `${verb} ${name}`, icon: period.state === 'open' ? 'calculate' : 'restart_alt', busy: runs.busy === period.id, onSelect: () => calculate(period) }] : []),
      ...(period.committed_run_id !== null && write('run.execute')
        ? [{ label: 'Replay', ariaLabel: `Replay ${name}`, icon: 'history', busy: replaying === period.id, onSelect: () => replayRun(period, period.committed_run_id!) }] : []),
      ...(isFinished(period.state) && write('restatement.request')
        ? [{ label: 'Request restatement', ariaLabel: `Request restatement of ${name}`, icon: 'history_edu', onSelect: () => setRestating({ id: period.id, label: name }) }] : []),
      // D-B6-04: a paid period is closed by a period.close holder once nothing blocks it.
      ...(period.state === 'paid' && write('period.close')
        ? [{ label: 'Close period', ariaLabel: `Close ${name}`, icon: 'lock', onSelect: () => setClosing({ id: period.id, label: name, marketId: calendar.market.id }) }] : []),
    ]
    const review = tab === 'attention' && reviewable(period) && latest !== null
    const shown = review ? undefined : buttons[0]
    const menu = review ? buttons : buttons.slice(1)
    return (
      <div className="flex items-center justify-end gap-1 sm:whitespace-nowrap">
        {review && <LinkButton size="sm" icon="fact_check" aria-label={`Open review of ${name}`} href={reviewPath(period.id, latest.id)}>Open review</LinkButton>}
        {shown !== undefined && <Button size="sm" icon={shown.icon} loading={shown.busy} aria-label={shown.ariaLabel} onClick={shown.onSelect}>{shown.label}</Button>}
        {menu.length > 0 && <RowMenu label={`More actions for ${name}`} items={menu} busy={menu.some((item) => item.busy === true)} />}
      </div>
    )
  }

  const rows = groups[tab as PeriodGroup] ?? []
  const nextCutOff = groups.upcoming.map((period) => period.ends_at).sort().at(0)
  const calendarChoice = (id: string) => {
    remember(CALENDAR_CHOICE, id)
    router.replace(`${pathname}?calendar=${id}`)
  }
  const choices = calendars.map((c: Calendar) => ({ value: c.id, label: c.name.includes(c.market.code) ? c.name : `${c.name} (${c.market.code})` }))
  const empty: Readonly<Record<PeriodGroup, { readonly title: string; readonly description: string; readonly icon: string }>> = {
    attention: { title: 'Nothing needs attention', description: 'Periods past their cut-off that are waiting to be calculated, reviewed, committed or closed are listed here.', icon: 'task_alt' },
    upcoming: { title: 'No upcoming period', description: 'The calendar generates periods ahead of time; they appear here until their cut-off.', icon: 'event_upcoming' },
    history: { title: 'No closed period yet', description: 'Closed periods are listed here.', icon: 'history' },
  }

  const table = (
    <DataTable
      bare
      caption={`Periods of ${calendar.name}`}
      columns={[
        // Cut-off under the period name, not its own column: the table fits beside nothing at 1280 (BUG-094).
        { key: 'period', header: 'Period · cut-off', cell: (row) => (
          <span className="flex flex-col sm:whitespace-nowrap">
            {tab !== 'attention' && reviewable(row)
              ? <Link className={`${MONO} font-semibold text-primary hover:underline`} href={reviewPath(row.id, row.latest_run!.id)}>{label(row)}</Link>
              : <span className={`${MONO} font-semibold text-on-surface`}>{label(row)}</span>}
            <span className="font-caption text-caption text-secondary font-normal">Cut-off {cutOffText(row.ends_at, calendar.cutoff_time_zone)}</span>
            {row.closed_at !== null && <span className="font-caption text-caption text-secondary font-normal">Closed {formatDateTime(row.closed_at)} by {inSentence(personName(row.closed_by, me.user.id))}</span>}
            {blockers(row)}
          </span>
        ) },
        { key: 'state', header: 'State', cell: (row) => (
          <span className="flex flex-col items-start gap-0.5">
            <StatusBadge state={row.state} label={PERIOD_STATE_LABELS[row.state]} />
            {row.latest_run?.finished_at != null && <span className="font-caption text-caption text-secondary">Run finished {formatDateTime(row.latest_run.finished_at)}</span>}
          </span>
        ) },
        // The currency is in the header only, so the amount stays on one line (BUG-097).
        { key: 'gross', header: `Gross${market === undefined ? '' : ` (${market.currency})`}`, align: 'end' as const, cell: (row: PeriodRow) => (row.latest_run?.gross_minor == null ? null : <span className="whitespace-nowrap">{marketAmount(row.latest_run.gross_minor, market)}</span>) },
        { key: 'late', header: 'Late items', align: 'end' as const, cell: (row: PeriodRow) => (row.late.pending === 0 ? null : lateHref === null ? row.late.pending : <Link className="text-primary font-semibold hover:underline" href={lateHref}>{row.late.pending}</Link>) },
        { key: 'actions', header: 'Actions', align: 'end', phone: 'footer', cell: actions },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      selectedKey={target?.id}
      empty={{ ...empty[tab as PeriodGroup], title: empty[tab as PeriodGroup].title, description: empty[tab as PeriodGroup].description }}
      pagination={{
        hasPrevious: pages.hasPrevious,
        hasNext: typeof list.meta.next_cursor === 'string',
        onPrevious: pages.previous,
        onNext: () => typeof list.meta.next_cursor === 'string' && pages.next(list.meta.next_cursor),
      }}
    />
  )

  return (
    <div className="flex flex-col gap-space-md">
      <PageHeader
        title="Periods and runs"
        summary="Calculate each period after its cut-off once its order sync is healthy, review the run, and have a second person commit it. Committed periods are never edited."
        meta={<>
          {calendar.plan !== null && <span>Plan: <span className="font-semibold text-on-surface">{calendar.plan.name}</span></span>}
          <span>Cut-off time zone: <span className={`${MONO} text-on-surface font-semibold`}>{calendar.cutoff_time_zone}</span></span>
          <span>{calendar.cadence}</span>
        </>}
        actions={<>
          {lateHref !== null && <LinkButton icon="pending_actions" href={lateHref}>Late-transaction queue</LinkButton>}
          {primary}
        </>}
      />
      {calendars.length > 1 && (
        <div className="max-w-md">
          {calendars.length <= SEGMENTED_MAX
            ? <SegmentedControl label="Calendar" options={choices} value={calendar.id} onChange={calendarChoice} />
            : <Select label="Calendar" value={calendar.id} options={choices} onChange={(event) => calendarChoice(event.target.value)} />}
        </div>
      )}
      {calendar.plan === null && (
        <Banner tone="warning" title="No plan covers this calendar"
          action={can('plan.read') ? <LinkButton href="/plans">Open plans</LinkButton> : undefined}>
          Periods of {calendar.name} cannot be calculated until a plan version is in force.
        </Banner>
      )}
      {runs.error !== null && <Banner tone="danger" title="The calculation was refused">{errorMessage(runs.error)}</Banner>}
      {problem !== null && <Banner tone="danger">{problem}</Banner>}
      {replay !== null && <ReplayBanner period={replay.period} result={replay.result} />}
      {target !== undefined && <PeriodStatus period={target} calendar={calendar} detail={detail} run={latestRunId === null ? null : run} market={market} lateHref={lateHref} />}
      <div className="min-w-0 bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden">
        <Tabs label="Periods" idPrefix={ID_PREFIX} tabs={tabs} selected={tab} onSelect={selectTab} phoneSelect />
        <TabPanel idPrefix={ID_PREFIX} tabId={tab}>
          {tab === 'upcoming' && !showUpcoming && groups.upcoming.length > 0 ? (
            <div className="px-space-md pb-space-md flex flex-wrap items-center justify-between gap-space-sm">
              <p className="font-body-md text-body-md text-on-surface">
                {countLabel(groups.upcoming.length, 'upcoming period')}.
                {nextCutOff !== undefined && ` The next cut-off is ${cutOffText(nextCutOff, calendar.cutoff_time_zone)}.`}
              </p>
              <Button onClick={() => setShowUpcoming(true)}>Show periods</Button>
            </div>
          ) : table}
        </TabPanel>
      </div>
      {target !== undefined && <RunDetails period={target} run={latestRunId === null ? null : run} canReview={can('run.review')} />}
      {restating !== null && <RestatementDialog period={restating} onClose={() => setRestating(null)} />}
      {closing !== null && <CloseDialog period={closing} onClose={() => setClosing(null)} onClosed={() => { setClosing(null); list.reload() }} />}
    </div>
  )
}
