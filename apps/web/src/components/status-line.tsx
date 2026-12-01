import type { ReactNode } from 'react'
import { Icon } from './icon'

export type StatusTone = 'neutral' | 'attention' | 'good'

const TONE: Readonly<Record<StatusTone, { readonly surface: string; readonly icon: string; readonly name: string }>> = {
  neutral: { surface: 'bg-surface-container-lowest border-outline-variant', icon: 'info', name: 'text-secondary' },
  attention: { surface: 'bg-amber-50 border-amber-300', icon: 'flag', name: 'text-amber-900' },
  good: { surface: 'bg-tertiary-fixed/30 border-tertiary-container/40', icon: 'check_circle', name: 'text-on-tertiary-fixed-variant' },
}

export interface StatusLineProps {
  readonly tone?: StatusTone
  /** One or two sentences: where things stand and what needs the user, in plain words. */
  readonly children: ReactNode
  /** The one next step (a button or link). */
  readonly action?: ReactNode
  /** Material Symbols name; defaults to the tone's icon. */
  readonly icon?: string
}

/**
 * The "where do things stand" line at the top of a page: replaces a row of count cards when the answer is a
 * sentence. A condition that must stay visible and demands action is a Banner; this one only summarises.
 */
export function StatusLine({ tone = 'neutral', children, action, icon }: StatusLineProps) {
  const look = TONE[tone]
  return (
    <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm px-space-md py-space-sm rounded-lg border ${look.surface}`} role="status">
      <p className="flex items-start gap-space-sm font-body-md text-body-md text-on-surface min-w-0">
        <Icon name={icon ?? look.icon} size={18} className={`mt-0.5 shrink-0 ${look.name}`} />
        <span>{children}</span>
      </p>
      {action !== undefined && <div className="flex items-center gap-space-xs shrink-0">{action}</div>}
    </div>
  )
}
