'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { useApi } from '../../components/api-provider'
import { Button } from '../../components/button'
import { ErrorSummary, type SummaryItem } from '../../components/error-summary'
import { MeterBar } from '../../components/charts'
import { InspectorLayout } from '../../components/inspector-panel'
import { PageHeader } from '../../components/page-header'
import { LoadingState } from '../../components/states'
import { StatusBadge } from '../../components/status-badge'
import { useToast } from '../../components/toast'
import { ApiError, isApiError, newIdempotencyKey } from '../../lib/api'
import { errorMessage } from '../../lib/messages'
import { useSession } from '../../lib/session'
import { useMediaQuery } from '../../lib/use-media-query'
import { useResource } from '../../lib/use-resource'
import { LoadFailure } from '../admin/page-states'
import { GateInspector } from './gate-inspector'
import { byNeed, GateTable } from './gate-table'
import { ProviderDialog, ReviewDateDialog, WithdrawProviderDialog } from './provider-dialogs'
import { DecisionDialog, RequestHistory, SignOffBar } from './sign-off'
import type { Checklist, ChecklistItem, DocumentLimits, GoLiveRequest, ProviderRecord } from './types'

type Open =
  | { readonly kind: 'provider'; readonly providerKind: 'payout' | 'payment' }
  | { readonly kind: 'withdraw-provider'; readonly record: ProviderRecord }
  | { readonly kind: 'review-provider'; readonly record: ProviderRecord }
  | { readonly kind: 'decision'; readonly decision: 'approve' | 'reject' | 'withdraw' }

/**
 * Where the checklist stands, in one line and one bar (it replaces four count cards). On a market that is not a draft
 * there is nothing missing to count: the items are closed, only provider approvals can still be recorded.
 */
function ProgressLine({ data }: { readonly data: Checklist }) {
  const { market, summary, items, pending_request: pending } = data
  const total = items.length
  return (
    <section data-testid="card" aria-label="Checklist progress" className="p-space-md bg-surface-container-lowest rounded-xl shadow-sm flex flex-col gap-space-xs">
      {market.state === 'draft'
        ? (
          <>
            <p className="font-body-md text-body-md text-on-surface">
              <span className="font-semibold tabular-nums">{summary.complete} of {total}</span> items complete · {summary.missing} missing · {summary.needs_risk_acceptance} need risk acceptance{pending === null ? '' : ' · go-live waits for sign-off'}
            </p>
            <MeterBar percent={total === 0 ? 0 : (summary.complete / total) * 100} label={`${summary.complete} of ${total} items complete`} />
          </>
        )
        : <p className="font-body-md text-body-md text-on-surface">This market is {market.state === 'live' ? 'live' : 'suspended'}. Its items are closed; provider approvals can still be recorded.</p>}
    </section>
  )
}

/** The items that block a go-live request, each a link to its row. The refusal of a go-live request replaces this panel. */
function StillMissing({ missing, onGo }: { readonly missing: readonly ChecklistItem[]; readonly onGo: (item: string) => void }) {
  return (
    <section aria-labelledby="missing-title" className="p-space-md rounded-lg border border-amber-300 bg-amber-50 flex flex-col gap-space-xs">
      <h2 id="missing-title" className="font-section-heading text-section-heading text-on-surface">Still missing ({missing.length})</h2>
      <p className="font-body-sm text-body-sm text-on-surface-variant">A go-live request needs each of these recorded first. Each one is a row below, listed first.</p>
      <ul className="flex flex-wrap gap-x-space-md gap-y-space-xxs">
        {missing.map((item) => (
          <li key={item.item}>
            <button type="button" onClick={() => onGo(item.item)} className="inline-flex items-center min-h-6 text-left text-primary underline underline-offset-2 hover:text-primary-container rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{item.title}</button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** CHECKLIST_INCOMPLETE details.missing as summary items linked to each item's row. */
export function missingItems(error: unknown): SummaryItem[] {
  if (!(error instanceof ApiError)) return [{ message: errorMessage(error) }]
  const missing = (error.details as { missing?: { item: string; title: string; reason: string }[] } | null)?.missing
  if (error.code !== 'CHECKLIST_INCOMPLETE' || missing === undefined) return [{ message: errorMessage(error) }]
  return missing.map((item) => ({ fieldId: `gate-${item.item}`, message: `${item.title}: ${item.reason}` }))
}

/** ?item= (inspected item) and ?filter= (category) in the URL (UI_UX §4.7): the value, a setter and a remover. */
function useParam(name: string): readonly [string | null, (value: string) => void, () => void] {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const write = (next: URLSearchParams) => router.replace(next.size === 0 ? pathname : `${pathname}?${next.toString()}`)
  return [
    params.get(name),
    (value: string) => {
      const next = new URLSearchParams(params.toString())
      next.set(name, value)
      write(next)
    },
    () => {
      const next = new URLSearchParams(params.toString())
      next.delete(name)
      write(next)
    },
  ] as const
}

/** Width from which the inspector sits beside the table (the same as InspectorPanel's). */
const DOCK_QUERY = '(min-width: 1280px)'

/** What the market's state means for enrolments and orders (BUG-059: the header changes once it is live). */
export function stateSentence(code: string, state: Checklist['market']['state']): string {
  if (state === 'live') return `${code} is live: enrolments and orders for it are accepted.`
  if (state === 'suspended') return `${code} is suspended.`
  return `Enrolments and orders for ${code} are accepted only once it is live.`
}

/** Titles of the mandatory pack rules still at screening: signing off accepts their risk in writing (FR-CPL-012). */
export function screeningRules(checklist: Checklist): string[] {
  return checklist.items
    .filter((item) => item.status === 'needs_risk_acceptance')
    .flatMap((item) => item.detail?.rules ?? [])
    .filter((rule) => rule.mandatory && rule.basis_status === 'screening')
    .map((rule) => rule.title)
}

/**
 * Why the user cannot record the item now, or null when they can. Provider approvals stay open on a live market:
 * its payouts need one recorded there (BUG-099, PLAN B4 W-B4-0), and the API takes them until a go-live request waits.
 */
function lockedReason(checklist: Checklist, canPrepare: boolean, item: ChecklistItem): string | null {
  if (!canPrepare) return 'Only users who prepare market launches record entries.'
  if (checklist.market.state !== 'draft' && item.kind !== 'provider') return 'The market is live: its checklist is closed.'
  if (checklist.pending_request !== null) return 'Entries are locked while a go-live request waits for sign-off. Withdraw it to change them.'
  return null
}

/** SC-17 Market launch checklist (FR-TEN-004, FR-CPL-012; Stitch sc_17 in the sc_01 shell). */
export function ChecklistPage({ marketId }: { readonly marketId: string }) {
  const api = useApi()
  const toast = useToast()
  const { can, readOnly } = useSession()
  const checklist = useResource<Checklist>(`/v1/markets/${marketId}/checklist`)
  const history = useResource<readonly GoLiveRequest[]>(`/v1/markets/${marketId}/go-live-requests`)
  const providers = useResource<readonly ProviderRecord[]>('/v1/provider-configs', { market_id: marketId })
  const canPrepare = can('market.manage') && !readOnly
  const limits = useResource<DocumentLimits>(canPrepare ? '/v1/documents/limits' : null)
  const [itemParam, inspect, uninspect] = useParam('item')
  const [filter, setFilter] = useParam('filter')
  const docked = useMediaQuery(DOCK_QUERY)
  // Docked, the inspector shows the first item that needs doing until it is closed; below xl it opens when an item is chosen.
  const [dockedClosed, setDockedClosed] = useState(false)
  const [open, setOpen] = useState<Open | null>(null)
  const [requestKey, setRequestKey] = useState(newIdempotencyKey)
  const [requesting, setRequesting] = useState(false)
  const [problems, setProblems] = useState<readonly SummaryItem[]>([])
  if (checklist.error !== null) return <LoadFailure error={checklist.error} onRetry={checklist.reload} />
  const data = checklist.data
  if (data === null) return <LoadingState label="Loading the launch checklist" />
  const reload = () => {
    setOpen(null)
    // A refusal lists the checklist as it was when go-live was requested; once anything is recorded the banner's live list replaces it (BUG-053).
    setProblems([])
    checklist.reload()
    history.reload()
    providers.reload()
  }
  async function requestGoLive() {
    setRequesting(true)
    try {
      await api.post(`/v1/markets/${marketId}/go-live-requests`, {}, { idempotencyKey: requestKey })
      setRequestKey(newIdempotencyKey())
      setProblems([])
      toast({ message: `Go-live of ${data!.market.code} requested. A Compliance officer signs it off.` })
      reload()
    } catch (error) {
      // The summary links to each missing item's row: every row must be shown for its link to land.
      if (isApiError(error, 'CHECKLIST_INCOMPLETE') && filter !== null && filter !== 'all') setFilter('all')
      setProblems(missingItems(error))
    } finally {
      setRequesting(false)
    }
  }
  const { market, pending_request: pending } = data
  const byPriority = byNeed(data.items)
  const selected = byPriority.find((item) => item.item === itemParam) ?? byPriority.find((item) => item.status !== 'complete') ?? byPriority[0]!
  const missing = data.items.filter((item) => item.status === 'missing')
  const canRequest = canPrepare && market.state === 'draft' && pending === null
  const inspectorOpen = itemParam !== null || (docked && !dockedClosed)
  // A link to a row: show every row (a category filter could hide it), then put focus on the item's button there.
  function goTo(item: string) {
    if (filter !== null && filter !== 'all') setFilter('all')
    window.requestAnimationFrame(() => {
      const button = document.getElementById(`gate-${item}`)
      button?.scrollIntoView?.({ block: 'center' })
      button?.focus()
    })
  }
  return (
    <div className={pending === null ? 'flex flex-col gap-space-md' : 'flex flex-col gap-space-md pb-24'}>
      <PageHeader
        title={`Launch checklist: ${market.name} (${market.code})`}
        state={<StatusBadge state={market.state} />}
        breadcrumbs={[{ label: 'Settings', href: '/settings' }, { label: 'Markets', href: '/settings/markets' }, { label: market.code }]}
        summary={`Market pack ${market.market_pack}. ${stateSentence(market.code, market.state)}`}
        actions={canRequest ? <Button variant="primary" icon="verified_user" data-testid="primary-action" loading={requesting} onClick={requestGoLive}>Request go-live</Button> : undefined}
      />
      <ProgressLine data={data} />
      {/* One list of what is missing: the refusal of a go-live request (with each reason) takes the place of the plain one. */}
      {problems.length > 0 ? <ErrorSummary items={problems} title="Go-live cannot be requested yet" /> : market.state === 'draft' && missing.length > 0 && <StillMissing missing={missing} onGo={goTo} />}
      <InspectorLayout
        open={inspectorOpen}
        inspector={(
          <GateInspector
            marketId={marketId}
            item={selected}
            open={inspectorOpen}
            onClose={() => {
              uninspect()
              setDockedClosed(true)
            }}
            locked={lockedReason(data, canPrepare, selected)}
            limits={limits}
            providers={providers}
            onRecorded={reload}
            onRecordProvider={(providerKind) => setOpen({ kind: 'provider', providerKind })}
            onWithdrawProvider={(record) => setOpen({ kind: 'withdraw-provider', record })}
            onSetProviderReview={canPrepare ? (record) => setOpen({ kind: 'review-provider', record }) : null}
          />
        )}
      >
        <GateTable
          items={data.items}
          filter={filter ?? 'all'}
          onFilter={setFilter}
          selected={selected.item}
          onInspect={(item) => {
            setDockedClosed(false)
            inspect(item)
          }}
          providers={providers.data}
        />
      </InspectorLayout>
      <RequestHistory requests={history} />
      {pending !== null && <SignOffBar checklist={data} request={pending} onDecide={(decision) => setOpen({ kind: 'decision', decision })} />}
      {open?.kind === 'provider' && limits.data !== null && <ProviderDialog marketId={marketId} kind={open.providerKind} limits={limits.data} onClose={() => setOpen(null)} onSaved={reload} />}
      {open?.kind === 'withdraw-provider' && <WithdrawProviderDialog record={open.record} onClose={() => setOpen(null)} onSaved={reload} />}
      {open?.kind === 'review-provider' && <ReviewDateDialog record={open.record} onClose={() => setOpen(null)} onSaved={reload} />}
      {open?.kind === 'decision' && pending !== null && (
        <DecisionDialog request={pending} decision={open.decision} marketCode={market.code} riskRules={screeningRules(data)} onClose={() => setOpen(null)} onDone={reload} />
      )}
    </div>
  )
}
