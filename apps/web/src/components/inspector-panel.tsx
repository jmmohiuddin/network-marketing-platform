'use client'

import type { ReactNode } from 'react'
import { useMediaQuery } from '../lib/use-media-query'
import { Drawer } from './drawer'
import { Icon } from './icon'

export interface InspectorPanelProps {
  readonly open: boolean
  readonly onClose: () => void
  readonly title: string
  readonly description?: ReactNode
  readonly icon?: string
  readonly children: ReactNode
}

/** Width at which a docked panel next to the list still leaves the list readable (Tailwind xl). */
const DOCK_QUERY = '(min-width: 1280px)'

/**
 * The detail of the selected row. Docked beside the list from xl; below that it is a Drawer, so choosing a row on a
 * phone or tablet visibly opens something instead of changing a panel far below the fold. Put it inside
 * InspectorLayout when docked. Keep the selection in the URL so a link reopens it.
 */
export function InspectorPanel({ open, onClose, title, description, icon, children }: InspectorPanelProps) {
  const docked = useMediaQuery(DOCK_QUERY)
  if (!docked) return <Drawer open={open} onClose={onClose} title={title} description={description} icon={icon}>{children}</Drawer>
  if (!open) return null
  return (
    <aside aria-label={title} className="xl:sticky xl:top-20 xl:self-start bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden">
      <div className="p-space-md bg-surface-container flex items-start justify-between gap-space-sm">
        <div className="flex items-center gap-2 min-w-0">
          {icon !== undefined && <Icon name={icon} size={20} className="text-primary" />}
          <div className="min-w-0">
            <h2 className="font-section-heading text-section-heading text-on-surface">{title}</h2>
            {description !== undefined && <p className="font-caption text-caption text-secondary">{description}</p>}
          </div>
        </div>
        <button type="button" aria-label="Close panel" title="Close panel" onClick={onClose}
          className="p-1 rounded hover:bg-surface-container-high text-on-surface-variant transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          <Icon name="close" size={20} />
        </button>
      </div>
      <div className="p-space-md space-y-space-md font-body-sm text-body-sm max-h-[calc(100vh-10rem)] overflow-y-auto">{children}</div>
    </aside>
  )
}

/** The list and its docked inspector side by side from xl; the list alone while nothing is selected. */
export function InspectorLayout({ open, children, inspector }: { readonly open: boolean; readonly children: ReactNode; readonly inspector: ReactNode }) {
  return (
    <div className={`grid gap-space-md ${open ? 'xl:grid-cols-[minmax(0,1fr)_26rem]' : ''}`}>
      <div className="min-w-0">{children}</div>
      {inspector}
    </div>
  )
}
