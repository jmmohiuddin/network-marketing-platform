'use client'

import type { ReactNode } from 'react'
import { Button } from '../../../components/button'
import { Icon } from '../../../components/icon'
import { StatusBadge } from '../../../components/status-badge'
import { formatDateTime } from '../format'
import type { BreachContact } from '../types'
import { MONO, NOTE } from '../ui'
import { approvalOf } from './labels'
import type { ShownRow } from './setting-rows'

export interface SettingRowProps {
  readonly row: ShownRow
  /** The key has a change request waiting for its approver ("Finance", "DPO", "market sign-off"). */
  readonly waitingFor?: string
  /** Absent when the user may not change it (read-only session, no settings.manage) or the key is retired. */
  readonly onChange?: () => void
  /** The button's visible text and, unless null, its accessible name; default "Change" / "Change <title>". */
  readonly action?: { readonly label: string; readonly name: string | null }
  /** Under the row, across its width (the breach contacts). */
  readonly children?: ReactNode
}

const titleIdOf = (title: string) => `setting-${title.replace(/\W+/g, '-').toLowerCase()}`

/** The value or, while unset, the badge and the sentence that says what holds. */
function Status({ row, waitingFor }: { readonly row: ShownRow; readonly waitingFor?: string }) {
  const { def, entry } = row
  const since = entry.value_since
  if (def.retired === true) {
    return entry.value === null ? null : <div className="font-data-mono-md text-data-mono-md text-on-surface">{def.show(entry.value as never)}</div>
  }
  return (
    <div className="flex flex-col items-start gap-1 min-w-0">
      {entry.value === null
        ? (
          <>
            {/* A required setting uses the warning tone ("held"): colour and icon, never colour alone. */}
            <StatusBadge state={def.blocks === true ? 'held' : 'draft'} label={def.unsetLabel ?? (def.blocks === true ? 'Required' : 'Not set')} />
            <span className="font-caption text-caption text-secondary">{def.whenUnset}</span>
          </>
        )
        : (
          <>
            <div className="font-data-mono-md text-data-mono-md text-on-surface font-semibold break-words">{def.show(entry.value as never)}</div>
            {since !== null && <span className="font-caption text-caption text-secondary">In force since {formatDateTime(since.effective_from)} (version {since.version}).</span>}
          </>
        )}
      {waitingFor !== undefined && <StatusBadge state="pending" label={`A change waits for ${waitingFor}`} />}
    </div>
  )
}

/**
 * A setting as one compact row of its group: name and explanation, the value in force or what an unset value does,
 * and Change. The row is a list item named by its h3 (tests and screen readers find a setting by its title); rows
 * sit on the group's surface and are not cards of their own.
 */
export function SettingRow({ row, waitingFor, onChange, action, children }: SettingRowProps) {
  const { def } = row
  const titleId = titleIdOf(def.title)
  const label = action?.label ?? 'Change'
  const name = action === undefined ? `Change ${def.title.toLowerCase()}` : action.name
  return (
    <li id={`setting-key-${def.key.replace(/\./g, '-')}`} data-testid={def.testId} aria-labelledby={titleId}
      className="px-space-md py-space-sm grid grid-cols-1 md:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_auto] md:items-center gap-x-space-md gap-y-space-xs">
      <div className="min-w-0 flex flex-col gap-0.5">
        <h3 id={titleId} className="font-body-md text-body-md font-semibold text-on-surface">{def.title}</h3>
        <p className={NOTE}>{def.description}</p>
      </div>
      <Status row={row} waitingFor={waitingFor} />
      {onChange !== undefined && (
        <div className="md:justify-self-end">
          <Button size="sm" icon="edit" aria-label={name ?? undefined} className="max-sm:!h-11 max-sm:w-full" onClick={onChange}>{label}</Button>
        </div>
      )}
      {children !== undefined && <div className="md:col-span-3">{children}</div>}
    </li>
  )
}

/** sc_29 breach contact: role caption, name, email and phone in mono (a quiet block, not a card). */
export function ContactCard({ contact }: { readonly contact: BreachContact }) {
  return (
    <li className="p-space-sm rounded bg-surface-container-low flex items-start justify-between gap-space-sm">
      <div className="min-w-0">
        <span className="font-caption text-caption uppercase tracking-wider text-secondary">{contact.role}</span>
        <h3 className="font-section-heading text-section-heading text-on-surface font-semibold mt-0.5">{contact.name}</h3>
        <p className={`${MONO} text-primary mt-1 break-all`}>{contact.email}</p>
        <p className={`${MONO} text-primary break-all`}>{contact.phone}</p>
      </div>
      <Icon name="contact_phone" size={18} className="text-primary shrink-0" />
    </li>
  )
}

/** Who approves a change of the key, for the "Waiting for ... approval" badge. */
export function approverShort(key: string): string {
  return approvalOf(key)?.short ?? 'second-person'
}
