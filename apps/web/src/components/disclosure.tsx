import type { ReactNode } from 'react'
import { Icon } from './icon'

export interface DisclosureProps {
  /** What is inside, in the user's words ("Run details", "Filters"). The summary is the only control. */
  readonly summary: ReactNode
  /** Quiet text after the summary: a count or a state ("12 rules", "Not set"). */
  readonly meta?: ReactNode
  readonly defaultOpen?: boolean
  readonly id?: string
  readonly children: ReactNode
}

/**
 * Native <details>: reference detail that most visits do not need, one tap away instead of a page below. Keyboard and
 * screen-reader behaviour come from the platform. The summary row is 44 px tall on phones. Do not nest disclosures.
 */
export function Disclosure({ summary, meta, defaultOpen = false, id, children }: DisclosureProps) {
  return (
    <details id={id} open={defaultOpen || undefined} className="group bg-surface-container-lowest rounded-xl shadow-sm">
      <summary className="flex items-center gap-space-sm px-space-md min-h-11 sm:min-h-10 cursor-pointer list-none select-none rounded-xl font-section-heading text-section-heading text-on-surface hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
        <Icon name="chevron_right" size={18} className="text-secondary transition-transform group-open:rotate-90 motion-reduce:transition-none" />
        <span className="min-w-0">{summary}</span>
        {meta !== undefined && <span className="ml-auto font-body-sm text-body-sm text-secondary font-normal">{meta}</span>}
      </summary>
      <div className="px-space-md pb-space-md pt-space-xs">{children}</div>
    </details>
  )
}
