'use client'

import { useState, type ReactNode } from 'react'
import { useApi } from '../../components/api-provider'
import { Banner } from '../../components/banner'
import { Button, LinkButton } from '../../components/button'
import { PageHeader } from '../../components/page-header'
import { ErrorState, LoadingState, NotAvailable } from '../../components/states'
import { StatusBadge } from '../../components/status-badge'
import { StatusLine, type StatusTone } from '../../components/status-line'
import { Stepper, type Step } from '../../components/stepper'
import { formatDateTime } from '../../lib/format'
import { MARKETS_PATH, type Market } from '../../lib/markets'
import { errorMessage } from '../../lib/messages'
import { useSession } from '../../lib/session'
import { useResource } from '../../lib/use-resource'
import { isUuid } from '../admin/format'
import { LoadFailure } from '../admin/page-states'
import { BlockerLines } from '../cases/b5-effects'
import { PrivacySubmitDialog } from '../cases/case-actions'
import { EffectPreview } from '../cases/effect-preview'
import { caseTypeInfo } from '../cases/format'
import { usePageTitle } from '../cases/page-title'
import { ParticipantLink } from '../cases/refs'
import type { CaseDetail } from '../cases/types'
import { saveFile } from '../data/transfer'
import { Facts } from '../people/ui'
import { CHANNEL_LABELS, deadlineOf, FIELD_LABELS, METHOD_LABELS, referenceOf, STATE_BADGES, STATE_LABELS, TYPE_LABELS } from './format'
import { CorrectionsDialog, VerifyDialog } from './privacy-dialogs'
import { DeadlineText, useEscalateDays } from './privacy-list'
import { PRIVACY_REQUESTS_PATH, type PrivacyRequestDetail } from './types'

const MONO = 'font-data-mono-sm text-data-mono-sm'
const NOTE = 'font-body-sm text-body-sm text-on-surface-variant'
/** Request types whose submit needs a retention basis (the API's NEEDS_RETENTION_BASIS). */
const NEEDS_BASIS = new Set(['access', 'portability', 'erasure'])

const value = (text: string | null | undefined): ReactNode => (text === null || text === undefined || text === '' ? <span className="text-secondary">Not given</span> : text)

/** A section of the request: a heading and its content on one surface, with no icon band (a band is the same on every card). */
function Section({ id, title, action, testId, children }: { readonly id: string; readonly title: string; readonly action?: ReactNode; readonly testId?: string; readonly children: ReactNode }) {
  return (
    <section aria-labelledby={id} data-testid={testId} className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-col gap-space-md">
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <h2 id={id} className="font-section-heading text-section-heading text-on-surface">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

/** The deadline with the market it was set for (C-B5-4: "No deadline configured for DE"). */
function DeadlineFact({ request, market }: { readonly request: PrivacyRequestDetail; readonly market: Market | undefined }) {
  const escalateDays = useEscalateDays()
  const deadline = deadlineOf(request, Date.now(), escalateDays)
  return (
    <span className="flex flex-col">
      <DeadlineText deadline={deadline.text === 'No deadline configured' ? { ...deadline, text: `No deadline configured for ${market?.code ?? 'the member’s market'}` } : deadline} />
      {request.due_at !== null && <span className={MONO}>{formatDateTime(request.due_at)}</span>}
    </span>
  )
}

function Requester({ request }: { readonly request: PrivacyRequestDetail }) {
  const requester = request.requester
  return (
    <Section id="requester-title" title="Requester">
      {request.channel === 'portal' && <p className={NOTE}>Made in the portal by the signed-in member.</p>}
      {requester === null
        ? request.channel !== 'portal' && <p className={NOTE}>The requester’s details were cleared after the outcome was sent.</p>
        : (
          <Facts items={[
            ...(request.channel === 'portal' ? [] : [
              { label: 'Name', value: value(requester.full_name) },
              { label: 'Email address', value: <span className={MONO}>{value(requester.email)}</span> },
              { label: 'Member reference given', value: <span className={MONO}>{value(requester.participant_ref)}</span> },
            ]),
            ...(request.channel === 'staff' ? [{ label: 'Received via', value: value(requester.received_via) }] : []),
            { label: 'Details', value: value(requester.details) },
          ]} />
        )}
      {requester !== null && <p className="font-caption text-caption text-secondary">Reading these details is recorded in the audit log.</p>}
    </Section>
  )
}

/** Shown once the identity is verified: before that the status line says it is the next step. */
function Verification({ request }: { readonly request: PrivacyRequestDetail }) {
  return (
    <Section id="verification-title" title="Identity">
      <Facts items={[
        { label: 'Method', value: request.verification_method === null ? '—' : METHOD_LABELS[request.verification_method] },
        { label: 'Verified', value: <span className={MONO}>{formatDateTime(request.verified_at)}</span> },
        { label: 'Member', value: request.subject === null ? '—' : <ParticipantLink id={request.subject.id} /> },
        { label: 'Note', value: value(request.verification_note) },
      ]} />
    </Section>
  )
}

function CorrectionsCard({ request, onEdit }: { readonly request: PrivacyRequestDetail; readonly onEdit?: () => void }) {
  const saved = request.corrections
  const rows = saved === null ? [] : [
    ...(saved.display_name === undefined ? [] : [{ label: FIELD_LABELS.display_name!, value: saved.display_name }]),
    ...(saved.contact?.email === undefined ? [] : [{ label: FIELD_LABELS['contact.email']!, value: <span className={MONO}>{saved.contact.email}</span> }]),
    ...(saved.contact?.phone === undefined ? [] : [{ label: FIELD_LABELS['contact.phone']!, value: <span className={MONO}>{saved.contact.phone}</span> }]),
  ]
  return (
    <Section id="corrections-title" title="Corrected values"
      action={onEdit === undefined ? undefined : <Button icon="edit" onClick={onEdit}>{saved === null ? 'Enter corrected values' : 'Change corrected values'}</Button>}>
      {rows.length === 0
        ? <p className={NOTE}>{request.outcome === null ? 'No corrected value saved yet. Save them before submitting the case.' : 'Applied or discarded with the decision.'}</p>
        : <Facts items={rows} />}
    </Section>
  )
}

function ExportCard({ request }: { readonly request: PrivacyRequestDetail }) {
  const api = useApi()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const file = request.export
  if (file === null) return null
  async function download() {
    setBusy(true)
    setProblem(null)
    try {
      const { data } = await api.get<Blob>(`${PRIVACY_REQUESTS_PATH}/${request.id}/export`, { responseType: 'blob', headers: { Accept: 'application/json' } })
      saveFile(data, `privacy-export-${request.id}.json`)
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Section id="export-title" title="Export" action={<Button icon="download" loading={busy} onClick={download}>Download export</Button>}>
      <Facts items={[
        { label: 'Created', value: <span className={MONO}>{formatDateTime(file.created_at)}</span> },
        { label: 'Stored size', value: <span className={MONO}>{file.bytes.toLocaleString()} bytes (compressed)</span> },
        { label: 'SHA-256 of the stored file', value: <span className={`${MONO} break-all`}>{file.sha256}</span> },
      ]} />
      <p className="font-caption text-caption text-secondary">Each download is recorded in the audit log.</p>
      {problem !== null && <Banner tone="danger">{problem}</Banner>}
    </Section>
  )
}

/** Erasure before submit: what defers it now; the cleared and retained lists come with the case's preview at submit. */
function ErasureNow({ request, markets }: { readonly request: PrivacyRequestDetail; readonly markets: readonly Market[] | undefined }) {
  return (
    <Section id="erasure-title" title="Erasure">
      {request.blockers === null
        ? <p className={NOTE}>Blockers are checked once the member is known (verification).</p>
        : <BlockerLines blockers={request.blockers} markets={markets} />}
      <p className={NOTE}>What is cleared and what is kept is listed in the case’s effect preview when the case is submitted.</p>
    </Section>
  )
}

function caseLinkLabel(state: string): string {
  if (state === 'open') return 'Case record'
  if (state === 'submitted') return 'Open the case to decide'
  return 'Open the case'
}

/**
 * Where the request stands, in four (three for a type with no corrected values) steps, and the one sentence that says
 * what is next. The step that is not done yet and comes first is the current one.
 */
function progressOf(request: PrivacyRequestDetail): { readonly steps: readonly Step[]; readonly status: { readonly tone: StatusTone; readonly text: string } } {
  const verified = request.verified_at !== null
  const correction = request.type === 'correction'
  const needsBasis = NEEDS_BASIS.has(request.type)
  const submitted = request.case_state !== 'open'
  const decided = request.outcome !== null
  const stages = [
    { label: 'Verify identity', done: verified },
    ...(correction ? [{ label: 'Enter corrected values', done: request.corrections !== null }] : []),
    { label: needsBasis ? 'State the retention basis and submit' : 'Submit for decision', done: submitted },
    { label: 'Another DPO decides', done: decided },
  ]
  const current = stages.findIndex((stage) => !stage.done)
  const steps: Step[] = stages.map((stage, index) => ({ label: stage.label, status: stage.done ? 'done' : index === current ? 'current' : 'todo' }))
  let status: { tone: StatusTone; text: string }
  if (decided) status = { tone: request.outcome === 'fulfilled' ? 'good' : 'neutral', text: `${STATE_LABELS[request.outcome!]} on ${formatDateTime(request.closed_at)}.` }
  else if (submitted) status = { tone: 'neutral', text: 'Submitted. Another DPO decides it on the case record.' }
  else if (!verified) status = { tone: 'attention', text: 'Next: verify who is asking. The deadline starts when you do.' }
  else if (correction && request.corrections === null) status = { tone: 'attention', text: 'Identity verified. Next: enter the corrected values, then submit the request for a decision.' }
  else if (needsBasis) status = { tone: 'attention', text: 'Identity verified. Next: state what is kept and why (the retention basis), then submit the request for a decision.' }
  else status = { tone: 'attention', text: 'Identity verified. Next: submit the request for a decision.' }
  return { steps, status }
}

/** SC-15 detail (GET /v1/privacy-requests/:id): where it stands, the one next step, requester, identity, corrections, erasure preview, export. */
export function PrivacyRequestPage({ requestId }: { readonly requestId: string }) {
  const { can } = useSession()
  const readable = can('privacy.manage') && isUuid(requestId)
  const detail = useResource<PrivacyRequestDetail>(readable ? `${PRIVACY_REQUESTS_PATH}/${requestId}` : null)
  if (!readable) return <NotAvailable />
  if (detail.error !== null) return <LoadFailure error={detail.error} onRetry={detail.reload} />
  if (detail.data === null) return <LoadingState label="Loading the privacy request" />
  return <RequestView request={detail.data} reload={detail.reload} />
}

function RequestView({ request, reload }: { readonly request: PrivacyRequestDetail; readonly reload: () => void }) {
  const { readOnly } = useSession()
  const caseRecord = useResource<CaseDetail>(`/v1/cases/${request.case_id}`)
  const markets = useResource<Market[]>(MARKETS_PATH)
  const [dialog, setDialog] = useState<'verify' | 'corrections' | 'submit' | null>(null)
  const market = markets.data?.find((candidate) => candidate.id === request.market_id)
  const open = request.case_state === 'open'
  const verified = request.verified_at !== null
  const needsValues = request.type === 'correction' && request.corrections === null
  const reference = referenceOf(request.id)
  const title = `${TYPE_LABELS[request.type]} request ${reference}`
  usePageTitle(`${title} · Privacy requests`)
  const done = () => {
    setDialog(null)
    reload()
    caseRecord.reload()
  }
  const { steps, status } = progressOf(request)
  // The one primary: the next step of the request, while it is open and the viewer may write.
  const next = !open || readOnly ? null
    : !verified ? { label: 'Verify identity', icon: 'fingerprint', open: () => setDialog('verify'), disabled: false }
      : needsValues ? { label: 'Enter corrected values', icon: 'edit_note', open: () => setDialog('corrections'), disabled: false }
        : { label: 'Submit for decision', icon: 'send', open: () => setDialog('submit'), disabled: caseRecord.data === null }
  // While the header's primary is "Enter corrected values", the section does not repeat that button; it offers "Change" once values exist.
  const editValues = open && !readOnly && !(verified && needsValues) ? () => setDialog('corrections') : undefined
  return (
    <>
      <PageHeader
        title={title}
        breadcrumbs={[{ label: 'Privacy requests', href: '/privacy' }, { label: reference }]}
        state={<StatusBadge state={STATE_BADGES[request.state]} label={STATE_LABELS[request.state]} />}
        summary={`${CHANNEL_LABELS[request.channel]} · received ${formatDateTime(request.received_at)}`}
        actions={(
          <>
            <LinkButton icon="gavel" href={`/cases/${request.case_id}`}>{caseLinkLabel(request.case_state)}</LinkButton>
            {next !== null && <Button variant="primary" icon={next.icon} disabled={next.disabled} data-testid="primary-action" onClick={next.open}>{next.label}</Button>}
          </>
        )}
      />
      <Stepper label="Progress of the request" steps={steps} variant="line" />
      <StatusLine tone={status.tone}>{status.text}</StatusLine>
      {request.escalated_at !== null && request.outcome === null && (
        <Banner tone="warning" title="Escalated">Escalated on {formatDateTime(request.escalated_at)}: the deadline is close or has passed.</Banner>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-md items-start">
        <div className="lg:col-span-7 flex flex-col gap-space-md min-w-0">
          <Section id="request-title" title="Request" testId="card">
            <Facts items={[
              { label: 'Type', value: TYPE_LABELS[request.type] },
              { label: 'Channel', value: CHANNEL_LABELS[request.channel] },
              { label: 'Received', value: <span className={MONO}>{formatDateTime(request.received_at)}</span> },
              { label: 'Deadline', value: <DeadlineFact request={request} market={market} /> },
              // Rows with nothing in them yet are not drawn: the steps above already say what is still to do.
              ...(request.retention_basis === null ? [] : [{ label: 'Retention basis', value: request.retention_basis }]),
              ...(request.outcome === null ? [] : [{ label: 'Outcome', value: `${STATE_LABELS[request.outcome]} on ${formatDateTime(request.closed_at)}` }]),
            ]} />
            <p className={NOTE}>Case record {request.case_id.slice(0, 8)}.</p>
          </Section>
          <Requester request={request} />
          {request.type === 'correction' && (
            <CorrectionsCard request={request} onEdit={editValues} />
          )}
        </div>
        <div className="lg:col-span-5 flex flex-col gap-space-md min-w-0">
          {verified && <Verification request={request} />}
          {/* Erasure: the pre-submit blockers only once the case is read without a preview, so the two statements never alternate. */}
          {caseRecord.error !== null && <ErrorState section message={errorMessage(caseRecord.error)} onRetry={caseRecord.reload} />}
          {caseRecord.loading && request.type === 'erasure' && <LoadingState label="Loading the erasure preview" />}
          {caseRecord.data !== null && (caseRecord.data.effect_preview === null
            ? request.type === 'erasure' && <ErasureNow request={request} markets={markets.data ?? undefined} />
            : <EffectPreview record={caseRecord.data} />)}
          <ExportCard request={request} />
        </div>
      </div>
      {dialog === 'verify' && <VerifyDialog request={request} onClose={() => setDialog(null)} onDone={done} />}
      {dialog === 'corrections' && <CorrectionsDialog request={request} onClose={() => setDialog(null)} onDone={done} />}
      {dialog === 'submit' && caseRecord.data !== null && (
        <PrivacySubmitDialog record={caseRecord.data} info={caseTypeInfo('privacy')!} requestType={request.type} onClose={() => setDialog(null)} onDone={done} />
      )}
    </>
  )
}
