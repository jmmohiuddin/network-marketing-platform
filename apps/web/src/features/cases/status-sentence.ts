// "Where is this case, and what can I do about it", in one sentence (SC-06 case detail). Pure: the page renders it.
import { formatDateTime } from '../../lib/format'
import type { StatusTone } from '../../components/status-line'
import { inSentence, type CaseTypeInfo } from './format'
import type { CaseDetail, DuplicatePayload } from './types'

export interface StatusInput {
  readonly record: CaseDetail
  readonly info: CaseTypeInfo
  readonly myId: string
  /** The viewer may prepare this type of case. */
  readonly canCreate: boolean
  /** The viewer holds the decide permission of the type (not read-only). */
  readonly canDecide: boolean
  /** The viewer prepared, contributed to or gave the first approval of this case: separation of duties keeps them from deciding. */
  readonly involved: boolean
  readonly firstApprover: boolean
  /** The name of whoever submitted it, when the viewer can tell (null: "another user" is not a name). */
  readonly submitter: string | null
  readonly now: number
}

export interface Status {
  readonly tone: StatusTone
  readonly text: string
}

const by = (name: string | null): string => (name === null ? '' : ` by ${inSentence(name)}`)

function openState({ record, canCreate }: StatusInput): Status {
  if (!canCreate) return { tone: 'neutral', text: 'Being prepared. It can be decided once it has been submitted.' }
  if (record.type === 'grievance') return { tone: 'attention', text: 'Received and not acknowledged yet. Acknowledging it starts the resolution deadline.' }
  if (record.type === 'duplicate' && (record.payload as DuplicatePayload).proposed_outcome === undefined) {
    return { tone: 'attention', text: 'Not submitted yet. Choose a proposed outcome on the duplicate investigation page first; a review cannot be submitted without one.' }
  }
  if (record.type === 'privacy') return { tone: 'attention', text: 'Not submitted yet. Verify the requester’s identity first, then submit the request for a decision.' }
  if (record.type === 'returned_payment') return { tone: 'attention', text: 'Not submitted yet. Add your note, then submit it for a decision.' }
  return {
    tone: 'attention',
    text: `Not submitted yet. ${record.evidence.length === 0 ? 'Add the evidence, then submit it for a decision.' : 'Submit it for a decision when it is complete.'}`,
  }
}

function submittedState(input: StatusInput): Status {
  const { record, info, canDecide, involved, firstApprover, submitter, now } = input
  const due = record.due_at === null ? null : Date.parse(record.due_at)
  const late = due !== null && due < now ? `Overdue since ${formatDateTime(record.due_at)}. ` : ''
  const tone: StatusTone = late === '' ? 'neutral' : 'attention'
  if (canDecide && involved) {
    return { tone, text: `${late}${firstApprover ? 'You gave the first approval, so a second approver must decide it.' : 'You prepared or contributed to this case, so someone else must decide it.'}` }
  }
  if (canDecide) {
    if (record.type === 'dispute' && record.assigned_to === null) return { tone: 'attention', text: `${late}Waiting for a reviewer. Start the review to take this dispute.` }
    const needsTwo = record.approvals_required === 2 && record.first_approval !== null && record.first_approval !== undefined
    return { tone: 'attention', text: `${late}Waiting for your decision. Submitted ${formatDateTime(record.submitted_at)}${by(submitter)}.${needsTwo ? ' The first of two approvals is given.' : ''}` }
  }
  const mine = record.opened_by === input.myId || involved
  return { tone, text: `${late}Waiting for a decision by a ${info.deciderRole}.${mine ? ' You prepared this case, so you cannot decide it.' : ''}` }
}

/** The status line of a case for this viewer: its state, what is late, and who acts next. */
export function statusOf(input: StatusInput): Status {
  const { record } = input
  const decided = formatDateTime(record.decided_at)
  switch (record.state) {
    case 'open': return openState(input)
    case 'submitted': return submittedState(input)
    case 'approved':
      if (record.type === 'grievance') return { tone: 'good', text: `Resolved as upheld on ${decided}.` }
      return { tone: 'good', text: record.type === 'dispute' ? `Upheld on ${decided}.` : `Approved on ${decided}. Its change is applied.` }
    case 'rejected':
      if (record.type === 'grievance') return { tone: 'neutral', text: `Resolved as not upheld on ${decided}.` }
      return { tone: 'neutral', text: record.type === 'dispute' ? `Not upheld on ${decided}.` : `Rejected on ${decided}. Nothing was changed.` }
    case 'withdrawn': return { tone: 'neutral', text: 'Withdrawn. Nothing was changed.' }
  }
}
