'use client'

import { FOCUS_RING } from '../../components/button'
import { KpiStrip } from '../../components/kpi-strip'

export interface AttentionItem {
  readonly id: string
  /** Short noun phrase ("Waiting for decision"). */
  readonly label: string
  /** Formatted by the caller; null (still loading) shows an em dash. */
  readonly value: string | null
  readonly detail?: string
  /** The figure needs someone (overdue): drawn in the error colour while it is above zero. */
  readonly danger?: boolean
  /** True while the list below is filtered to this figure. */
  readonly pressed?: boolean
  /** Choosing the figure filters the list to it; absent for a figure that is context only. */
  readonly onPress?: () => void
}

const CELL = 'flex-1 min-w-0 p-space-md flex flex-col gap-space-xxs text-left'

function Figure({ item }: { readonly item: AttentionItem }) {
  return (
    <>
      <span className="font-caption text-caption text-secondary">{item.label}</span>
      <span className={`font-title-md text-title-md font-bold tabular-nums ${item.danger === true ? 'text-error' : 'text-on-surface'}`}>{item.value ?? '—'}</span>
      {item.detail !== undefined && <span className="font-body-sm text-body-sm text-on-surface-variant">{item.detail}</span>}
    </>
  )
}

/**
 * The few figures a queue starts with, as filters of that queue: choosing one narrows the list to it (aria-pressed),
 * choosing it again goes back. A figure with no filter behind it is a plain cell. One quiet surface (KpiStrip), no
 * icons, no cards: the numbers are the way into the list, not decoration above it.
 */
export function AttentionStrip({ label, items }: { readonly label: string; readonly items: readonly AttentionItem[] }) {
  return (
    <div role="group" aria-label={label}>
      <KpiStrip>
        {items.map((item) => (item.onPress === undefined
          ? <div key={item.id} className={CELL}><Figure item={item} /></div>
          : (
            <button key={item.id} type="button" aria-pressed={item.pressed === true} onClick={item.onPress}
              className={`${CELL} min-h-11 transition-colors hover:bg-surface-container-low aria-pressed:bg-primary-fixed/40 ${FOCUS_RING} focus-visible:-outline-offset-2`}>
              <Figure item={item} />
            </button>
          )))}
      </KpiStrip>
    </div>
  )
}
