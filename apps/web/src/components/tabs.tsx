'use client'

import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { FOCUS_RING } from './button'

export interface TabItem {
  readonly id: string
  readonly label: string
  /** Count suffix from the response meta ("Pending 3"). */
  readonly count?: number
  /** What the count counts ("undecided"), read after it and shown on hover when the label alone does not say. */
  readonly countLabel?: string
  /** attention colours the count: something in this tab needs the user. */
  readonly tone?: 'attention'
}

export interface TabsProps {
  /** Names the tab list for assistive technology. */
  readonly label: string
  /** Prefix for tab and panel ids; pass the same value to TabPanel. */
  readonly idPrefix: string
  readonly tabs: readonly TabItem[]
  readonly selected: string
  /** Keep the selection in the URL (?tab=...), so links reproduce the view. */
  readonly onSelect: (id: string) => void
  /** Below 640 px show the tabs as one native select (a long tab list would wrap into rows of buttons). */
  readonly phoneSelect?: boolean
}

/** Arrow keys wrap, Home/End jump: the APG tabs keyboard model (also used by SegmentedControl). */
export function targetIndex(key: string, index: number, count: number): number | null {
  if (key === 'ArrowRight') return (index + 1) % count
  if (key === 'ArrowLeft') return (index - 1 + count) % count
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return null
}

const TAB = `px-3 py-2 text-body-sm font-body-sm rounded-t whitespace-nowrap transition-colors ${FOCUS_RING}`
const SELECTED = 'font-semibold text-primary border-b-2 border-primary bg-surface-container-lowest'
const IDLE = 'font-medium text-secondary hover:text-on-surface border-b-2 border-transparent'

/** Page tabs (sc_01 l.214): peer views of one object, never steps. One tab stop; arrow keys move and select. */
export function Tabs({ label, idPrefix, tabs, selected, onSelect, phoneSelect = false }: TabsProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = targetIndex(event.key, index, tabs.length)
    const tab = next === null ? undefined : tabs[next]
    if (next === null || tab === undefined) return
    event.preventDefault()
    refs.current[next]?.focus()
    onSelect(tab.id)
  }
  return (
    <>
    {phoneSelect && (
      <div className="sm:hidden px-space-md py-space-sm bg-surface-container-low rounded-t-xl">
        <select aria-label={label} value={selected} onChange={(event) => onSelect(event.target.value)}
          className={`w-full h-11 px-space-sm rounded bg-surface-bright border border-outline-variant font-body-lg text-body-lg text-on-surface ${FOCUS_RING}`}>
          {tabs.map((tab) => <option key={tab.id} value={tab.id}>{tab.label}{tab.count === undefined ? '' : ` (${tab.count}${tab.countLabel === undefined ? '' : ` ${tab.countLabel}`})`}</option>)}
        </select>
      </div>
    )}
    {/* Wraps instead of scrolling: a tab out of view gave no sign that it existed (BUG-034). */}
    <div className={`${phoneSelect ? 'hidden sm:flex' : 'flex'} flex-wrap items-center gap-1 px-space-md pt-space-sm bg-surface-container-low rounded-t-xl`} role="tablist" aria-label={label}>
      {tabs.map((tab, index) => {
        const isSelected = tab.id === selected
        return (
          <button
            key={tab.id}
            ref={(element) => {
              refs.current[index] = element
            }}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${tab.id}`}
            aria-selected={isSelected}
            // Only the selected tab's panel is rendered, so only that tab may point at it.
            aria-controls={isSelected ? `${idPrefix}-panel-${tab.id}` : undefined}
            tabIndex={isSelected ? 0 : -1}
            className={`${TAB} ${isSelected ? SELECTED : IDLE}`}
            onClick={() => onSelect(tab.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {tab.label}
            {tab.count !== undefined && ' '}
            {tab.count !== undefined && (
              <span className={`ml-1 inline-flex items-center justify-center min-w-5 px-1.5 rounded-full text-[11px] font-semibold ${tab.tone === 'attention' ? 'bg-amber-100 text-amber-900' : 'bg-secondary-container text-on-secondary-container'}`} title={tab.countLabel === undefined ? undefined : `${tab.count} ${tab.countLabel}`}>
                {tab.count}
                {tab.countLabel !== undefined && ' '}
                {tab.countLabel !== undefined && <span className="sr-only">{tab.countLabel}</span>}
              </span>
            )}
          </button>
        )
      })}
    </div>
    </>
  )
}

export interface TabPanelProps {
  readonly idPrefix: string
  readonly tabId: string
  readonly children: ReactNode
}

/** The selected tab's content. */
export function TabPanel({ idPrefix, tabId, children }: TabPanelProps) {
  return (
    <div role="tabpanel" id={`${idPrefix}-panel-${tabId}`} aria-labelledby={`${idPrefix}-tab-${tabId}`} tabIndex={0} className={`pt-space-md rounded ${FOCUS_RING}`}>
      {children}
    </div>
  )
}
