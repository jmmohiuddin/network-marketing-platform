import type { ReactNode } from 'react'

/**
 * A single quiet surface of at most four figures, for pages whose numbers are context rather than the point.
 * Keeps data-testid="kpis" and one `div` per figure (the test and visual-harness contract of the KPI card row).
 * Use KpiCard when a figure carries an icon, a delta or a footer of its own.
 */
export function KpiStrip({ children }: { readonly children: ReactNode }) {
  return (
    <div data-testid="kpis" className="grid grid-cols-2 lg:flex bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden [&>*]:border-b [&>*]:border-outline-variant/60 lg:[&>*]:border-b-0 lg:[&>*]:border-r [&>*:last-child]:border-0 [&>*:last-child:nth-child(odd)]:col-span-2">
      {children}
    </div>
  )
}

export interface KpiStatProps {
  /** Short noun phrase ("Late items"). */
  readonly label: string
  /** Formatted by the caller; null shows an em dash and needs `detail`. */
  readonly value: string | null
  readonly detail?: ReactNode
}

export function KpiStat({ label, value, detail }: KpiStatProps) {
  return (
    <div className="flex-1 min-w-0 p-space-md flex flex-col gap-space-xxs">
      <span className="font-caption text-caption text-secondary">{label}</span>
      <span className="font-title-md text-title-md text-on-surface font-bold tabular-nums">{value ?? '—'}</span>
      {detail !== undefined && <span className="font-body-sm text-body-sm text-on-surface-variant">{detail}</span>}
    </div>
  )
}
