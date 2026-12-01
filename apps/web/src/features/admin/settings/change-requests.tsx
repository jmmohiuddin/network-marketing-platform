'use client'

import { useState } from 'react'
import { useApi } from '../../../components/api-provider'
import { Button } from '../../../components/button'
import { RequestCard } from '../../../components/request-card'
import { StatusBadge } from '../../../components/status-badge'
import { useToast } from '../../../components/toast'
import { ApiError } from '../../../lib/api'
import { useSession } from '../../../lib/session'
import { useNow } from '../../../lib/use-now'
import type { Resource } from '../../../lib/use-resource'
import { requiredError } from '../../../lib/validation'
import { FormDialog, TextAreaField } from '../form-dialog'
import { formatDateTime, shortId } from '../format'
import { LoadFailure } from '../page-states'
import { NOTE, SECTION_CARD, SectionTitle } from '../ui'
import { approvalOf, approverNames, FINANCE_APPROVAL, keyLabel, noApproverText, withApprovers, type Approval } from './labels'
import { PolicyValue } from './policy-value'
import type { ChangeRequest } from './types'

const REASON_ID = 'change-request-reason'
const MINUTE_MS = 60_000

/** BUG-083: a change whose effective time has passed cannot be approved any more (the API refuses a past date). */
export const EFFECTIVE_PASSED = 'The effective time of this change has passed. Withdraw it and request it again with a new date.'

/** 422 SETTING_EFFECTIVE_FROM_INVALID on a decision says the same as the card. */
export function decisionRefusal(error: unknown): unknown {
  return error instanceof ApiError && error.code === 'SETTING_EFFECTIVE_FROM_INVALID'
    ? new ApiError(error.status, error.code, EFFECTIVE_PASSED, error.details, error.requestId)
    : error
}

type Action = { readonly kind: 'approve' | 'reject' | 'withdraw'; readonly request: ChangeRequest }

// A request whose key lost its approver is shown as a Finance one (the only approver role before B2).
const approverOf = (request: ChangeRequest): Approval => approvalOf(request.key) ?? FINANCE_APPROVAL

const TITLES = { approve: 'Approve', reject: 'Reject', withdraw: 'Withdraw' } as const

/**
 * Decides (settings.approve, step-up through ApiProvider: the retry reuses the dialog's Idempotency-Key) or withdraws
 * (the requester) one money change request. A separation-of-duties refusal names who can decide instead.
 */
function RequestDialog({ action, onClose, onDone }: { readonly action: Action; readonly onClose: () => void; readonly onDone: () => void }) {
  const api = useApi()
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const { kind, request } = action
  const label = `${TITLES[kind]} ${keyLabel(request.key).toLowerCase()} change`
  function submit(idempotencyKey: string) {
    const missing = requiredError(`the reason ${kind === 'withdraw' ? 'for withdrawing' : 'for your decision'}`, reason)
    setError(missing)
    if (missing !== null) return { items: [{ fieldId: REASON_ID, message: missing }] }
    return {
      items: [],
      fieldIds: { reason: REASON_ID },
      send: async () => {
        try {
          if (kind === 'withdraw') {
            await api.post(`/v1/setting-change-requests/${request.id}/withdraw`, { reason: reason.trim() })
          } else {
            await api.post(`/v1/setting-change-requests/${request.id}/decision`, { decision: kind, reason: reason.trim() }, { idempotencyKey })
          }
        } catch (failure) {
          throw decisionRefusal(withApprovers(failure, approverOf(request).role))
        }
        toast({ message: kind === 'approve' ? `${keyLabel(request.key)} change approved.` : kind === 'reject' ? `${keyLabel(request.key)} change rejected.` : `${keyLabel(request.key)} change withdrawn.` })
        onDone()
      },
    }
  }
  return (
    <FormDialog title={label} submitLabel={label} submitVariant={kind === 'approve' ? 'primary' : 'destructive-solid'} onClose={onClose} onSubmit={submit}>
      <p>
        <PolicyValue name={request.key} value={request.value} /> from {formatDateTime(request.effective_from)}.
        {kind === 'approve' && ' Approving saves the new version. You may be asked for a code from your authenticator app.'}
        {kind === 'reject' && ' No version is saved. You may be asked for a code from your authenticator app.'}
      </p>
      <TextAreaField id={REASON_ID} label="Reason" value={reason} error={error} onChange={setReason} />
    </FormDialog>
  )
}

interface CardProps {
  readonly request: ChangeRequest
  /** Approve is the primary action only when it is the only request listed (one primary per view). */
  readonly single: boolean
  readonly onAction: (action: Action) => void
  readonly now: number
}

function ChangeRequestCard({ request, single, onAction, now }: CardProps) {
  const { me, can, readOnly } = useSession()
  const approval = approverOf(request)
  const own = request.requested_by.id === me.user.id
  const canDecide = !readOnly && can(approval.permission) && !own && !request.no_eligible_approver
  const passed = Date.parse(request.effective_from) < now
  const actions = readOnly ? undefined : (
    <>
      {own && can('settings.manage') && <Button onClick={() => onAction({ kind: 'withdraw', request })}>Withdraw</Button>}
      {canDecide && <Button variant="destructive" onClick={() => onAction({ kind: 'reject', request })}>Reject</Button>}
      {canDecide && !passed && <Button variant={single ? 'primary' : 'secondary'} icon="verified_user" onClick={() => onAction({ kind: 'approve', request })}>Approve</Button>}
    </>
  )
  return (
    <li>
      <RequestCard
        reference={shortId(request.id)}
        title={keyLabel(request.key)}
        state={<StatusBadge state="pending" label={`Waiting for ${approval.short} approval`} />}
        fields={[
          { label: 'New value', value: <PolicyValue name={request.key} value={request.value} /> },
          { label: 'Effective from', value: formatDateTime(request.effective_from), detail: `Based on version ${request.base_version}` },
          { label: 'Requested by', value: request.requested_by.display_name ?? 'Another user', detail: formatDateTime(request.requested_at) },
          {
            label: 'Can approve',
            value: request.no_eligible_approver ? noApproverText(approval.role) : approverNames(request.eligible_approvers),
          },
        ]}
        reason={request.reason}
        actions={actions}
      >
        {passed && <p className={NOTE}>{EFFECTIVE_PASSED}</p>}
        {own && <p className={NOTE}>You requested this change, so a {approval.role} who did not request it must decide it.</p>}
      </RequestCard>
    </li>
  )
}

/** FR-TEN-003 changes waiting for their approver (second person, FR-IAM-004): money for Finance, visibility for the DPO. */
export function ChangeRequestsSection({ requests, onChanged }: { readonly requests: Resource<readonly ChangeRequest[]>; readonly onChanged: () => void }) {
  const [action, setAction] = useState<Action | null>(null)
  const now = useNow(MINUTE_MS)
  const list = requests.data ?? []
  // Nothing waits, nothing is shown: an empty card above the settings is 200 px of nothing (S-08).
  if (requests.error === null && requests.data !== null && list.length === 0) return null
  if (requests.error === null && requests.data === null) return null
  return (
    <section className={SECTION_CARD} aria-labelledby="change-requests-title">
      <SectionTitle id="change-requests-title" icon="pending_actions" title="Changes waiting for approval" />
      <p className={NOTE}>A change to a money, privacy or plan-filing setting takes effect only after a second person approves it: Finance, the DPO or a market sign-off holder.</p>
      {requests.error !== null && <LoadFailure error={requests.error} onRetry={requests.reload} section />}
      {list.length > 0 && (
        <ul aria-label="Changes waiting for approval" className="flex flex-col gap-space-md">
          {list.map((request) => <ChangeRequestCard key={request.id} request={request} single={list.length === 1} onAction={setAction} now={now} />)}
        </ul>
      )}
      {action !== null && (
        <RequestDialog
          action={action}
          onClose={() => setAction(null)}
          onDone={() => {
            setAction(null)
            onChanged()
          }}
        />
      )}
    </section>
  )
}
