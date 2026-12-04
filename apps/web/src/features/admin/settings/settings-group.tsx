'use client'

import { useId, type ReactNode } from 'react'
import { FOCUS_RING } from '../../../components/button'
import { Icon } from '../../../components/icon'

export interface SettingsGroupProps {
  /** The section's own id: the target of the section index and of #links. */
  readonly id: string
  /** The id of the h2. */
  readonly titleId: string
  readonly title: string
  /** One sentence under the title: what the group is for. */
  readonly note: ReactNode
  readonly testId?: string
  readonly unset: number
  /** Unset and stopping work: colours the count. */
  readonly blocking: number
  /** Below 640 px the group is an accordion; from there up it is always open and its title is plain text. */
  readonly collapsible: boolean
  readonly open: boolean
  readonly onToggle: () => void
  readonly children: ReactNode
}

/**
 * One group of settings on a surface of its own. Its rows stay in the page whatever the width (a collapsed group is
 * only display:none), so the section index, search and in-page links can always reach them. The count sits beside the
 * h2, not in it, so the heading's name stays the group's name.
 */
export function SettingsGroup({ id, titleId, title, note, testId, unset, blocking, collapsible, open, onToggle, children }: SettingsGroupProps) {
  const panel = useId()
  const count = unset === 0 ? 'All set' : `${unset} not set`
  const countClass = blocking > 0 ? 'bg-amber-100 text-amber-900' : 'bg-surface-container text-on-surface-variant'
  return (
    <section id={id} data-testid={testId} aria-labelledby={titleId} className="scroll-mt-20 bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden">
      <div className="relative flex items-center justify-between gap-space-sm">
        <h2 id={titleId} className="min-w-0 flex-1 font-section-heading text-section-heading text-on-surface">
          {collapsible
            ? (
              <button type="button" aria-expanded={open} aria-controls={panel} onClick={onToggle}
                className={`w-full min-h-12 pl-space-md pr-28 flex items-center gap-space-xs text-left font-semibold rounded-xl ${FOCUS_RING}`}>
                <Icon name="chevron_right" size={18} className={`text-secondary transition-transform motion-reduce:transition-none ${open ? 'rotate-90' : ''}`} />
                {title}
              </button>
            )
            : <span className="block px-space-md pt-space-md">{title}</span>}
        </h2>
        <span className={`${collapsible ? 'absolute right-space-md pointer-events-none' : 'mr-space-md mt-space-md'} shrink-0 px-2 py-0.5 rounded-full font-caption text-caption font-semibold ${countClass}`}>{count}</span>
      </div>
      <div id={panel} className={collapsible && !open ? 'hidden' : undefined}>
        <p className="px-space-md pt-space-xs pb-space-sm font-body-sm text-body-sm text-secondary">{note}</p>
        <ul className="border-t border-surface-container divide-y divide-surface-container">{children}</ul>
      </div>
    </section>
  )
}
