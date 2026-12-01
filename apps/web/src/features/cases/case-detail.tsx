'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useApi } from '../../components/api-provider'
import { ApprovalBar } from '../../components/approval-bar'
import { Banner } from '../../components/banner'
import { Button, LinkButton } from '../../components/button'
import { Disclosure } from '../../components/disclosure'
import { Icon } from '../../components/icon'
import { PageHeader } from '../../components/page-header'
import { StatusBadge } from '../../components/status-badge'
import { StatusLine } from '../../components/status-line'
import { Modal } from '../../components/modal'
import { ErrorState, LoadingState, NotAvailable } from '../../components/states'
import { useToast } from '../../components/toast'
import { formatDateTime } from '../../lib/format'
import { MARKETS_PATH, marketName, type Market } from '../../lib/markets'
import { errorMessage } from '../../lib/messages'
import { useSession } from '../../lib/session'
import { useMediaQuery } from '../../lib/use-media-query'
import { useResource } from '../../lib/use-resource'
import { isUuid, shortId } from '../admin/format'
import { LoadFailure } from '../admin/page-states'
import { approverNames, noApproverText } from '../admin/settings/labels'
import { formatMegabytes } from '../../components/file-drop-zone'
import { AdjustmentDialog, adjustmentRefusal } from './adjustment-dialog'
import { privacyFacts, type DisputePayload, type DisputePreview } from './b5-effects'
import { AddEvidence, AssignDialog, decisionLabelsOf, PrivacySubmitDialog, ReasonDialog, ReturnedSubmitDialog, type CaseDialog } from './case-actions'
import { GRIEVANCE_EVENTS, GRIEVANCE_STATE, GrievanceDeadlinesCard, grievanceFacts, type GrievancePayload } from './grievance'
import { RestatementDialog } from './restatement-dialog'
import { referenceOf } from '../privacy/format'
import { PRIVACY_REQUESTS_PATH, type PrivacyPayload, type PrivacyRequestDetail } from '../privacy/types'
import { EffectPreview } from './effect-preview'
import { MONEY_CASE_TYPES, payeeLink, useCaseMarket } from './money-effects'
import {
  actorName, caseTypeInfo, contributorsOf, EVENT_LABELS, inSentence, instantText, isLive, KIND_LABELS, openerText, OUTCOME_LABELS, personName, reasonLabel,
  SIGNAL_LABELS, STATE_BADGES, STATE_LABELS, type CaseTypeInfo,
} from './format'
import { DocumentLink } from '../markets/gate-inspector'
import { usePageTitle } from './page-title'
import { participantPath, ParticipantLink, PeriodLink, PositionLink, positionPath, SubjectLink, useRefLabel } from './refs'
import { statusOf } from './status-sentence'
import { marketMoney, periodText, signedMoney } from '../periods/format'
import type { CaseDetail, CaseEvent, DuplicatePayload, ParticipantDetail, PositionDetail, RelationshipPayload, TransferPayload, WriteOffPreview } from './types'

const CARD = 'bg-surface-container-lowest rounded shadow-sm p-space-md flex flex-col gap-space-sm'
const LABEL = 'font-caption text-caption uppercase text-secondary font-semibold'

function Fact({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 min-w-0">
      <dt className={LABEL}>{label}</dt>
      <dd className="font-body-sm text-body-sm text-on-surface break-words">{children}</dd>
    </div>
  )
}

/** The proposal of a B4 money case (PLAN B4 §2.1–2.3 payloads); amounts in the case market's currency. */
function MoneyPayloadFacts({ record }: { readonly record: CaseDetail }) {
  const market = useCaseMarket(record)
  const payload = record.payload as { readonly period_id?: string; readonly amount_minor?: string; readonly note?: string; readonly request_id?: string; readonly instruction_id?: string }
  return (
    <>
      {payload.period_id !== undefined && <Fact label="Period"><PeriodLink id={payload.period_id} /></Fact>}
      {payload.amount_minor !== undefined && <Fact label="Amount"><span className="font-data-mono-sm text-data-mono-sm font-semibold">{(record.type === 'adjustment' ? signedMoney : marketMoney)(payload.amount_minor, market)}</span></Fact>}
      {payload.request_id !== undefined && <Fact label="Bank-detail request">{shortId(payload.request_id)} (masked values in the effect preview)</Fact>}
      {payload.instruction_id !== undefined && <Fact label="Payout instruction">{shortId(payload.instruction_id)}</Fact>}
      {record.type !== 'bank_detail' && <Fact label="Note">{payload.note ?? 'None yet'}</Fact>}
    </>
  )
}

/** The proposal of the case, per type (PLAN B2 2.4 payloads). */
function PayloadFacts({ record }: { readonly record: CaseDetail }) {
  if (record.type === 'transfer') {
    const payload = record.payload as TransferPayload
    return (
      <>
        <Fact label="New owner"><ParticipantLink id={payload.to_participant_id} /></Fact>
        <Fact label="Effective from">{instantText(payload.effective_from, formatDateTime)}</Fact>
      </>
    )
  }
  if (record.type === 'restatement') {
    return <Fact label="Note">{(record.payload as { readonly note: string }).note}</Fact>
  }
  if (MONEY_CASE_TYPES.includes(record.type)) return <MoneyPayloadFacts record={record} />
  if (record.type === 'dispute') {
    // The line's stored trace is attached to the case; the page links to it, never dumps it (PLAN B5 §5 SC-06).
    return <Fact label="Distributor’s message">{(record.payload as DisputePayload).message}</Fact>
  }
  if (record.type === 'privacy') return <>{privacyFacts(record).map(([label, value]) => <Fact key={label} label={label}>{value}</Fact>)}</>
  if (record.type === 'grievance') return <>{grievanceFacts(record.payload as GrievancePayload).map(([label, value]) => <Fact key={label} label={label}>{value}</Fact>)}</>
  if (record.type === 'duplicate') {
    const payload = record.payload as DuplicatePayload
    return (
      <>
        <Fact label="Matched participant"><ParticipantLink id={payload.matched_participant_id} /></Fact>
        <Fact label="Matching signals">{payload.matched_kinds.length === 0 ? '—' : payload.matched_kinds.map((kind) => SIGNAL_LABELS[kind] ?? kind).join(', ')}</Fact>
        <Fact label="Proposed outcome">{payload.proposed_outcome === undefined ? 'Not chosen yet' : OUTCOME_LABELS[payload.proposed_outcome]}</Fact>
      </>
    )
  }
  const payload = record.payload as RelationshipPayload
  const from = payload.effective_from ?? payload.valid_from
  return (
    <>
      <Fact label="Tree">{KIND_LABELS[payload.kind]}</Fact>
      <Fact label="Proposed parent"><PositionLink id={payload.proposed_parent_position_id} withOwner={isLive(record)} /></Fact>
      {payload.leg !== undefined && <Fact label="Leg">{payload.leg}</Fact>}
      {from !== undefined && <Fact label={payload.valid_from === undefined ? 'Effective from' : 'Correct from'}>{instantText(from, formatDateTime)}</Fact>}
    </>
  )
}

function eventDetail(event: CaseEvent, myId: string): string | null {
  const data = event.data ?? {}
  if (typeof data.reason === 'string') return data.reason
  if (typeof data.note === 'string') return data.note
  if (event.kind === 'assigned') return data.user_id === null ? 'Unassigned' : `Assigned to ${inSentence(personName(String(data.user_id), myId))}`
  if (event.kind === 'updated' && Array.isArray(data.fields)) return `Changed: ${data.fields.map((field) => String(field).replace('_', ' ')).join(', ')}`
  return null
}

/** The history of the case, folded: the last event is the summary, the rest is one tap away. */
function Timeline({ record, myId }: { readonly record: CaseDetail; readonly myId: string }) {
  const last = record.events.at(-1)
  const label = (event: CaseEvent) => (record.type === 'grievance' ? GRIEVANCE_EVENTS[event.kind] : undefined) ?? EVENT_LABELS[event.kind]
  return (
    <Disclosure id="timeline" summary={`History (${record.events.length} ${record.events.length === 1 ? 'event' : 'events'})`}
      meta={last === undefined ? undefined : <span className="hidden sm:inline">Last: {label(last)}, {formatDateTime(last.occurred_at)}</span>}>
      <ol className="flex flex-col divide-y divide-surface-container" aria-label="History">
        {record.events.map((event) => {
          const detail = eventDetail(event, myId)
          return (
            <li key={event.id} className="py-2 flex flex-col gap-0.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-space-sm">
                <span className="font-body-sm text-body-sm font-semibold text-on-surface">{label(event)}</span>
                <span className="font-data-mono-sm text-data-mono-sm text-secondary">{formatDateTime(event.occurred_at)}</span>
              </div>
              <span className="font-caption text-caption text-secondary">{actorName(record, event.actor_id, myId, record.eligible_approvers)}</span>
              {detail !== null && <p className="font-body-sm text-body-sm text-on-surface-variant break-words">{detail}</p>}
            </li>
          )
        })}
      </ol>
    </Disclosure>
  )
}

/**
 * The evidence list. "Add evidence" is a button once something is attached (the form is open from the start while
 * nothing is). The heading takes focus after a file is attached, because the case reloads and the form is replaced.
 */
function Evidence({ record, canAdd, onAdded, myId }: { readonly record: CaseDetail; readonly canAdd: boolean; readonly onAdded: () => void; readonly myId: string }) {
  const [adding, setAdding] = useState(record.evidence.length === 0)
  return (
    <section className={CARD} aria-labelledby="evidence-title">
      <h2 id="evidence-title" tabIndex={-1} className={`${LABEL} focus:outline-none`}>Evidence ({record.evidence.length})</h2>
      {record.evidence.length === 0 ? <p className="font-body-sm text-body-sm text-secondary">No evidence attached.</p> : (
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-space-xs">
          {record.evidence.map((item) => (
            <li key={item.id} className="p-2 rounded bg-surface border border-outline-variant flex items-start gap-2 min-w-0">
              <Icon name="description" size={18} className="text-primary shrink-0" />
              <div className="flex flex-col min-w-0">
                <DocumentLink className="text-primary font-semibold hover:underline break-all" document={{ id: item.document_id, file_name: item.file_name }} fallback="Evidence document" />
                <span className="font-data-mono-sm text-caption text-secondary">{formatMegabytes(item.size_bytes)} · {personName(item.added_by, myId)} · {formatDateTime(item.added_at)}</span>
                {item.note !== null && <span className="font-caption text-caption text-on-surface-variant break-words">{item.note}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {canAdd && (adding
        ? <AddEvidence caseId={record.id} onAdded={onAdded} />
        : <Button icon="add" className="self-start" onClick={() => setAdding(true)}>Add evidence</Button>)}
    </section>
  )
}

/** D-B4-10: "Approval 1 of 2 by Fay Finance on … — awaiting a second approver", or that none is given yet. */
export function approvalProgress(record: CaseDetail, myId: string): string {
  const first = record.first_approval
  if (first === null || first === undefined) return 'Needs two approvals by different people: approval 1 of 2 is not given yet.'
  const by = first.approver.id === myId ? 'you' : first.approver.display_name ?? 'another user'
  return `Approval 1 of 2 by ${by} on ${formatDateTime(first.decided_at)} — awaiting a second approver.`
}

/**
 * sc_06 separation-of-duties panel, and the one place that says who opened it, who can decide it and who it is assigned
 * to. Assign and Withdraw are quiet text actions here, not buttons next to the decision.
 */
function People({ record, info, myId, involved, canAssign, canWithdraw, onAssign, onWithdraw }: {
  readonly record: CaseDetail
  readonly info: CaseTypeInfo
  readonly myId: string
  readonly involved: boolean
  readonly canAssign: boolean
  readonly canWithdraw: boolean
  readonly onAssign: () => void
  readonly onWithdraw: () => void
}) {
  const approvers = record.eligible_approvers
  return (
    <section className={CARD} aria-labelledby="duties-title">
      <h2 id="duties-title" className={LABEL}>People and rules</h2>
      <p className="font-body-sm text-body-sm text-on-surface">
        {record.submitted_by !== null && record.submitted_by === record.opened_by
          ? <>Opened and submitted by {openerText(record, myId)} · {formatDateTime(record.created_at)}</>
          : (
            <>
              Opened by {openerText(record, myId)} · {formatDateTime(record.created_at)}
              {record.submitted_by !== null && <> · submitted by {inSentence(actorName(record, record.submitted_by, myId, approvers))} · {formatDateTime(record.submitted_at)}</>}
            </>
          )}
      </p>
      <p className="font-body-sm text-body-sm text-on-surface flex flex-wrap items-center gap-x-space-sm">
        <span>Assigned to {record.assigned_to === null ? 'nobody' : inSentence(personName(record.assigned_to, myId, approvers))}</span>
        {canAssign && <Button variant="tertiary" icon="person_add" onClick={onAssign}>Assign</Button>}
      </p>
      {approvers !== null && (
        <p className="font-body-sm text-body-sm text-on-surface-variant">
          {approvers.length === 0 ? noApproverText(info.deciderRole) : `Can decide: ${approverNames(approvers)}`}
        </p>
      )}
      {record.state === 'submitted' && record.approvals_required === 2 && (
        <p className="font-body-sm text-body-sm text-on-surface" data-testid="approval-progress">{approvalProgress(record, myId)}</p>
      )}
      {involved && <p className="font-caption text-caption text-error">You prepared or contributed to this case, so someone else must decide it.</p>}
      {canWithdraw && <Button variant="tertiary" className="self-start text-error" onClick={onWithdraw}>Withdraw this case</Button>}
    </section>
  )
}

/** The privacy case's submit dialog, once the request's type (which decides whether a retention basis is needed) is read. */
function PrivacyRequestSubmit(props: { readonly record: CaseDetail; readonly info: CaseTypeInfo; readonly onClose: () => void; readonly onDone: () => void }) {
  const request = useResource<PrivacyRequestDetail>(`${PRIVACY_REQUESTS_PATH}/${(props.record.payload as PrivacyPayload).request_id}`)
  if (request.data !== null) return <PrivacySubmitDialog {...props} requestType={request.data.type} />
  // Loading and a failed read stay inside the dialog, so Close always returns to the case and Try again reads it again.
  return (
    <Modal open onClose={props.onClose} title="Submit the privacy request">
      {request.error === null
        ? <LoadingState label="Loading the privacy request" />
        : <ErrorState section message={errorMessage(request.error)} onRetry={request.reload} />}
    </Modal>
  )
}

/**
 * What the case is about, in a few words for the title ("P-3 under P-2"), once the references are read; null until then
 * (no flicker of an id). Positions and participants are read the way the body reads them.
 */
function useCaseSubject(record: CaseDetail): string | null {
  const relationship = record.type === 'genealogy_change' || record.type === 'genealogy_correction'
  const parentId = relationship ? (record.payload as RelationshipPayload).proposed_parent_position_id : null
  const parent = useResource<PositionDetail>(parentId === null ? null : positionPath(parentId))
  const newOwnerId = record.type === 'transfer' ? (record.payload as TransferPayload).to_participant_id : null
  const newOwner = useResource<ParticipantDetail>(newOwnerId === null ? null : participantPath(newOwnerId))
  const markets = useResource<Market[]>(record.subject_type === 'market' ? MARKETS_PATH : null)
  const named = record.type === 'privacy' || record.type === 'write_off' || record.type === 'dispute'
  const own = useRefLabel(named || record.subject_type === 'market' ? null : record.subject_type, named || record.subject_type === 'market' ? null : record.subject_id)
  if (record.type === 'privacy') return referenceOf(record.subject_id)
  if (record.type === 'write_off') {
    const payee = (record.effect_preview as WriteOffPreview | null)?.payee
    return payee === undefined ? null : `${payee.external_ref}${payee.display_name === null ? '' : ` · ${payee.display_name}`}`
  }
  if (record.type === 'dispute') return (record.effect_preview as DisputePreview | null)?.position.position_ref ?? null
  if (record.subject_type === 'market') {
    const market = markets.data?.find((candidate) => candidate.id === record.subject_id)
    return market === undefined ? null : marketName(market)
  }
  // useRefLabel answers the short id while the reference loads.
  const subject = own === null || own === shortId(record.subject_id) ? null : own
  if (relationship) return subject === null || parent.data === null ? null : `${subject} under ${parent.data.position_ref}`
  if (record.type === 'transfer') return subject === null || newOwner.data === null ? null : `${subject} to ${newOwner.data.external_ref}`
  return subject
}

/** SC-06 case detail (GET /v1/cases/:id): status, what changes, evidence, people and rules, history, and the decision. */
export function CaseDetailPage({ caseId }: { readonly caseId: string }) {
  const readable = isUuid(caseId)
  const detail = useResource<CaseDetail>(readable ? `/v1/cases/${caseId}` : null)
  // Set when evidence was just attached: the case reloads from scratch, and the new page puts focus on the evidence.
  const focusEvidence = useRef(false)
  if (!readable) return <NotAvailable />
  if (detail.error !== null) return <LoadFailure error={detail.error} onRetry={detail.reload} />
  if (detail.data === null) return <LoadingState label="Loading the case" />
  const info = caseTypeInfo(detail.data.type)
  if (info === undefined) return <NotAvailable />
  return <CaseView record={detail.data} info={info} reload={detail.refresh ?? detail.reload} focusEvidence={focusEvidence} />
}

function CaseView({ record, info, reload, focusEvidence }: { readonly record: CaseDetail; readonly info: CaseTypeInfo; readonly reload: () => void; readonly focusEvidence: { current: boolean } }) {
  const api = useApi()
  const toast = useToast()
  const { me, can, readOnly } = useSession()
  const [dialog, setDialog] = useState<CaseDialog | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [follow, setFollow] = useState<'adjustment' | 'restatement' | null>(null)
  // From lg the decision is in the header; below it, the pinned bar (a header scrolled away is not within reach).
  const wide = useMediaQuery('(min-width: 1024px)')
  const myId = me.user.id
  const preparing = record.state === 'open'
  const live = isLive(record)
  const canCreate = !readOnly && can(info.create)
  const canDecide = !readOnly && can(info.decide)
  const firstApprover = record.first_approval?.approver.id === myId
  const involved = contributorsOf(record).has(myId) || firstApprover
  const subject = useCaseSubject(record)
  const title = subject === null ? info.label : `${info.label}: ${subject}`
  usePageTitle(`${title} · Cases`)
  useEffect(() => {
    if (!focusEvidence.current) return
    focusEvidence.current = false
    document.getElementById('evidence-title')?.focus()
  }, [focusEvidence])
  async function submit() {
    setSubmitting(true)
    setProblem(null)
    try {
      await api.post(`/v1/cases/${record.id}/submit`, {})
      toast({ message: record.type === 'grievance' ? 'Grievance acknowledged. It is now due by its resolution deadline.' : 'Case submitted. A second person decides it.' })
      reload()
    } catch (error) {
      setProblem(errorMessage(adjustmentRefusal(error)))
      setSubmitting(false)
    }
  }
  const done = () => {
    setDialog(null)
    reload()
  }
  // D-B5-15: "Start review" is assigning the dispute to yourself; the distributor then sees it under review.
  async function startReview() {
    setProblem(null)
    try {
      await api.post(`/v1/cases/${record.id}/assign`, { user_id: myId })
      toast({ message: 'Review started. The distributor sees the dispute as under review.' })
      reload()
    } catch (error) {
      setProblem(errorMessage(error))
    }
  }
  const dispute = record.type === 'dispute'
  // A dispute's subject is a result line: named by its position and period (BUG-117), not its id.
  const disputed = dispute ? record.effect_preview as DisputePreview | null : null
  const upheld = record.state === 'approved' ? disputed : null
  const decisionLabels = decisionLabelsOf(record.type)
  const grievance = record.type === 'grievance'
  // D-BM-13: a grievance whose complainant is not on record takes no evidence.
  const takesEvidence = !(grievance && record.subject_type === 'market')
  const submitDialog = record.type === 'returned_payment' || record.type === 'privacy'
  // A duplicate review cannot be submitted without the proposed outcome (the API answers 422 OUTCOME_REQUIRED).
  const outcomeMissing = record.type === 'duplicate' && (record.payload as DuplicatePayload).proposed_outcome === undefined
  // A write-off's subject is a ledger account: name whose receivable it is from the preview (BUG-103).
  const market = useCaseMarket(record)
  const receivableOf = record.type === 'write_off' ? (record.effect_preview as WriteOffPreview | null)?.payee : undefined
  const mayDecide = record.state === 'submitted' && canDecide && !involved
  const decisions = (primary: boolean) => (
    <>
      <Button onClick={() => setDialog('reject')}>{decisionLabels.reject}</Button>
      <Button variant="primary" icon="verified_user" data-testid={primary ? 'primary-action' : undefined} onClick={() => setDialog('approve')}>{decisionLabels.approve}</Button>
    </>
  )
  const startReviewButton = live && canDecide && dispute && record.assigned_to === null
  const status = statusOf({
    record, info, myId, canCreate, canDecide, involved, firstApprover, now: Date.now(),
    submitter: record.submitted_by === null ? null : (() => {
      const name = actorName(record, record.submitted_by, myId, record.eligible_approvers)
      return name === 'Another user' ? null : name
    })(),
  })
  const recap = title
  return (
    <div className={`flex flex-col gap-space-md${mayDecide && !wide ? ' pb-24' : ''}`}>
      <PageHeader
        title={title}
        eyebrow={shortId(record.id)}
        breadcrumbs={[{ label: 'Cases', href: '/cases' }, { label: info.label }]}
        state={<StatusBadge state={STATE_BADGES[record.state]} label={(grievance ? GRIEVANCE_STATE : STATE_LABELS)[record.state]} />}
        meta={(
          <>
            <span>Opened {formatDateTime(record.created_at)}</span>
            {record.due_at !== null && live && <span>Due {formatDateTime(record.due_at)}</span>}
          </>
        )}
        actions={(
          <>
            {upheld !== null && !readOnly && can('case.adjustment.create') && market !== undefined && <Button icon="exposure" onClick={() => setFollow('adjustment')}>Propose adjustment</Button>}
            {upheld !== null && !readOnly && can('restatement.request') && <Button icon="history_edu" onClick={() => setFollow('restatement')}>Request restatement</Button>}
            {startReviewButton && <Button variant={wide && mayDecide ? 'secondary' : 'primary'} icon="rate_review" data-testid={wide && mayDecide ? undefined : 'primary-action'} onClick={startReview}>Start review</Button>}
            {mayDecide && wide && decisions(true)}
            {preparing && canCreate && (
              <Button variant="primary" icon="send" loading={submitting} disabled={outcomeMissing} data-testid="primary-action" onClick={submitDialog ? () => setDialog('submit') : submit}>
                {grievance ? 'Acknowledge' : 'Submit for decision'}
              </Button>
            )}
          </>
        )}
      />
      <StatusLine tone={status.tone}>{status.text}</StatusLine>
      {problem !== null && <Banner tone="danger" title="The action did not go through">{problem}</Banner>}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-md items-start">
        <div className="lg:col-span-7 flex flex-col gap-space-md min-w-0">
          <section className={CARD} aria-labelledby="proposal-title" data-testid="card">
            <h2 id="proposal-title" className={LABEL}>{grievance ? 'Complainant and complaint' : 'Proposal'}</h2>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-space-sm">
              <Fact label={`Subject (${disputed === null ? record.subject_type.replace(/_/g, ' ') : 'commission line'})`}>
                {receivableOf !== undefined ? <>Clawback receivable of {payeeLink(receivableOf)}</>
                  : record.type === 'privacy' ? <Link className="text-primary font-semibold hover:underline" href={`/privacy/${record.subject_id}`}>Privacy request {referenceOf(record.subject_id)}</Link>
                    : disputed !== null ? <>Line of <PositionLink id={disputed.position.id} withOwner={false} /> in <PeriodLink id={disputed.period.id} /></>
                    : <SubjectLink subjectType={record.subject_type} id={record.subject_id} withOwner={live} />}
              </Fact>
              <Fact label="Reason">{reasonLabel(record.reason_code)}</Fact>
              <PayloadFacts record={record} />
            </dl>
            {record.type === 'duplicate' && <LinkButton className="self-start" icon="compare" href={`/cases/duplicates?case=${record.id}`}>Compare side by side</LinkButton>}
          </section>
          {grievance ? <GrievanceDeadlinesCard caseId={record.id} /> : <EffectPreview record={record} />}
        </div>
        <div className="lg:col-span-5 flex flex-col gap-space-md min-w-0">
          <Evidence record={record} canAdd={preparing && canCreate && takesEvidence} myId={myId} onAdded={() => {
            focusEvidence.current = true
            reload()
          }} />
          <People record={record} info={info} myId={myId} involved={!firstApprover && involved && canDecide}
            canAssign={live && canDecide && !(dispute && record.assigned_to === null)} canWithdraw={live && canCreate && record.opened_by === myId}
            onAssign={() => setDialog('assign')} onWithdraw={() => setDialog('withdraw')} />
        </div>
      </div>
      <Timeline record={record} myId={myId} />
      {mayDecide && !wide && (
        <ApprovalBar
          preparedBy="Waiting for your decision"
          actions={decisions(false)}
        />
      )}
      {dialog === 'submit' && record.type === 'privacy' && <PrivacyRequestSubmit record={record} info={info} onClose={() => setDialog(null)} onDone={done} />}
      {dialog === 'submit' && record.type === 'returned_payment' && <ReturnedSubmitDialog record={record} info={info} onClose={() => setDialog(null)} onDone={done} />}
      {follow === 'adjustment' && upheld !== null && market !== undefined && (
        <AdjustmentDialog onClose={() => setFollow(null)} dispute={{
          disputeCaseId: record.id,
          position: { position_id: upheld.position.id, position_ref: upheld.position.position_ref, owner: null, status: null, market_code: market.code, leg: null },
        }} />
      )}
      {follow === 'restatement' && upheld !== null && <RestatementDialog period={{ id: upheld.period.id, label: periodText(upheld.period, undefined) }} onClose={() => setFollow(null)} />}
      {dialog === 'assign' && <AssignDialog record={record} info={info} onClose={() => setDialog(null)} onDone={done} />}
      {(dialog === 'approve' || dialog === 'reject' || dialog === 'withdraw') && (
        <ReasonDialog record={record} info={info} action={dialog} recap={recap} onClose={() => setDialog(null)} onDone={done} />
      )}
    </div>
  )
}
