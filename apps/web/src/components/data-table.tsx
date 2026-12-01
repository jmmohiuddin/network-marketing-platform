'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { Button, FOCUS_RING } from './button'
import { Icon } from './icon'
import { EmptyState } from './states'

export interface DataTableColumn<T> {
  readonly key: string
  /** Units or currency go here, once per table ("Amount (EUR)"). */
  readonly header: string
  readonly cell: (row: T) => ReactNode
  /** end: numbers, right-aligned and tabular. */
  readonly align?: 'start' | 'end'
  /**
   * On a phone (stacked card): hide = leave the column out; footer = show its cell at the bottom of the card without a
   * label, for row actions. A cell that renders null, false or "" is never shown in a card either.
   */
  readonly phone?: 'hide' | 'footer'
}

export interface Pagination {
  readonly hasPrevious: boolean
  readonly hasNext: boolean
  readonly onPrevious: () => void
  readonly onNext: () => void
  /** "Showing 50 rows" style text on the left of the footer, from the response meta. */
  readonly rangeText?: string
}

export interface DataTableProps<T> {
  /** The table's name ("1,284 payees · 412,300.00 total"), visually hidden: the section heading names it on screen. */
  readonly caption: string
  readonly columns: readonly DataTableColumn<T>[]
  readonly rows: readonly T[]
  readonly rowKey: (row: T) => string
  readonly loading?: boolean
  /** A failed load: the message and a retry that keeps the current filters. */
  readonly error?: { readonly message: string; readonly onRetry: () => void } | null
  /** First use: what will appear and the first action. No results: say so and offer to clear filters. */
  readonly empty: { readonly title: string; readonly description?: ReactNode; readonly icon?: string; readonly action?: ReactNode }
  /** Cursor pagination (useCursorPages): Previous and Next only, no page numbers. */
  readonly pagination?: Pagination
  /** comfortable 44 px rows, compact 32 px. */
  readonly density?: 'comfortable' | 'compact'
  /**
   * Below 640 px each row becomes a card (first column as its title, then "header: value" lines) instead of scrolling
   * sideways, so every table is usable on a phone. Default on; pass false only for a table that is meant to be read as
   * a grid. Explicit roles keep the table semantics that display: block would drop.
   */
  readonly stackOnPhone?: boolean
  /** The first column stays visible while the table scrolls sideways (md and up). */
  readonly stickyFirstColumn?: boolean
  /**
   * Make the whole row open this URL: the first column's content becomes the link (give it plain text, no link of its
   * own) and stretches over the row, so the click target is the row, not a 16 px word. Null leaves a row unlinked.
   */
  readonly rowHref?: (row: T) => string | null
  /** false keeps the scroll position when the link only opens a panel on the same page (a docked or drawer inspector). */
  readonly rowHrefScroll?: boolean
  /** The row shown as selected (sc_01 `bg-primary-fixed/20`). */
  readonly selectedKey?: string
  /** Inside a card that already draws the surface (TableSection, a panel, a dialog): no own card background, radius or shadow. */
  readonly bare?: boolean
}

const SKELETON_ROWS = 5
const PAD: Readonly<Record<'comfortable' | 'compact', string>> = { comfortable: 'py-2.5 px-3', compact: 'py-1.5 px-3' }
const STACK_CELL = 'max-sm:flex max-sm:justify-between max-sm:gap-space-sm max-sm:px-0 max-sm:py-1 max-sm:text-right max-sm:before:content-[attr(data-label)] max-sm:before:font-caption max-sm:before:text-caption max-sm:before:text-secondary max-sm:before:text-left'
const STACK_FOOTER = 'max-sm:flex max-sm:justify-end max-sm:gap-space-xs max-sm:px-0 max-sm:pb-0 max-sm:pt-space-xs max-sm:mt-space-xs max-sm:border-t max-sm:border-surface-container'
const STACK_TITLE = 'max-sm:block max-sm:px-0 max-sm:pt-0 max-sm:pb-1 max-sm:text-left'
const STICKY = 'md:sticky md:left-0 md:z-10 md:bg-inherit'

/** sc_01 l.417 footer: range text, then Previous / Next icon buttons. */
export function PaginationBar({ label, pagination, busy = false }: { readonly label: string; readonly pagination: Pagination; readonly busy?: boolean }) {
  const pageButton = 'p-1 rounded text-secondary hover:bg-surface-container disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary'
  return (
    <nav className="px-space-md py-2 bg-surface-container-low flex items-center justify-between gap-space-sm font-caption text-caption text-secondary" aria-label={label}>
      <span>{pagination.rangeText}</span>
      <div className="flex items-center gap-2">
        <button type="button" className={pageButton} aria-label="Previous page" title="Previous page" onClick={pagination.onPrevious} disabled={!pagination.hasPrevious || busy}>
          <Icon name="chevron_left" size={16} />
        </button>
        <button type="button" className={pageButton} aria-label="Next page" title="Next page" onClick={pagination.onNext} disabled={!pagination.hasNext || busy}>
          <Icon name="chevron_right" size={16} />
        </button>
      </div>
    </nav>
  )
}

/** True while the element scrolls sideways: a scrollable region must be reachable by keyboard (WCAG 2.1.1). */
function useScrollsSideways() {
  const ref = useRef<HTMLDivElement>(null)
  const [scrolls, setScrolls] = useState(false)
  useEffect(() => {
    const element = ref.current
    if (element === null) return undefined
    const measure = () => setScrolls(element.scrollWidth > element.clientWidth + 1)
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    if (element.firstElementChild !== null) observer.observe(element.firstElementChild)
    return () => observer.disconnect()
  })
  return { ref, scrolls }
}

/**
 * Data table (sc_01 l.248): cursor pages, loading skeleton, empty and error states. The first column names the
 * row (a th) and should hold its link.
 */
export function DataTable<T>({ caption, columns, rows, rowKey, loading = false, error = null, empty, pagination, density = 'comfortable', stackOnPhone = true, stickyFirstColumn = false, selectedKey, rowHref, rowHrefScroll = true, bare = false }: DataTableProps<T>) {
  const role = (name: string) => (stackOnPhone ? name : undefined)
  const { ref: scroller, scrolls } = useScrollsSideways()
  const cellClass = (column: DataTableColumn<T>, first: boolean, blank: boolean) => [
    PAD[density], 'text-on-surface align-middle [&_a]:inline-flex [&_a]:items-center [&_a]:min-h-6',
    stackOnPhone && (blank || column.phone === 'hide') ? 'max-sm:hidden' : '',
    column.align === 'end' ? 'text-right tabular-nums' : 'text-left',
    first && stickyFirstColumn ? STICKY : '',
    stackOnPhone ? (first ? STACK_TITLE : column.phone === 'footer' ? STACK_FOOTER : STACK_CELL) : '',
  ].filter(Boolean).join(' ')
  // Error and empty states sit under the table, outside its sideways scroll, so a wide table never clips them (BUG-072).
  function state(): ReactNode {
    if (loading) return null
    if (error !== null) {
      return (
        <div className="p-space-lg flex flex-col items-center gap-space-sm text-center" role="alert">
          <Icon name="error" size={24} className="text-error" />
          <p className="font-body-sm text-body-sm text-on-surface">{error.message}</p>
          <Button onClick={error.onRetry}>Try again</Button>
        </div>
      )
    }
    return rows.length === 0 ? <EmptyState title={empty.title} icon={empty.icon} action={empty.action} plain>{empty.description}</EmptyState> : null
  }
  function body(): ReactNode {
    if (loading) {
      return Array.from({ length: SKELETON_ROWS }, (_, row) => (
        <tr key={row} aria-hidden="true">
          {columns.map((column) => <td key={column.key} className={PAD[density]}><span className="block h-3 w-3/4 rounded bg-surface-container motion-safe:animate-pulse" /></td>)}
        </tr>
      ))
    }
    if (error !== null) return null
    const label = (column: DataTableColumn<T>, index: number) => (stackOnPhone && index > 0 && column.phone !== 'footer' ? column.header : undefined)
    const isBlank = (value: ReactNode) => value === null || value === undefined || value === false || value === ''
    return rows.map((row) => {
      const key = rowKey(row)
      const selected = key === selectedKey
      const href = rowHref?.(row) ?? null
      return (
        <tr key={key} role={role('row')} aria-current={selected ? true : undefined}
          className={`${href === null ? '' : 'relative '}${selected ? 'bg-primary-fixed/20 hover:bg-primary-fixed/30' : 'bg-surface-container-lowest hover:bg-surface-container-low'} transition-colors${stackOnPhone ? ' max-sm:block max-sm:relative max-sm:p-space-sm' : ''}`}>
          {columns.map((column, index) => {
            const value = column.cell(row)
            if (index === 0) {
              const title = href === null ? value : <Link href={href} scroll={rowHrefScroll} className="text-primary hover:underline after:absolute after:inset-0 after:content-[''] focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-primary">{value}</Link>
              return <th key={column.key} scope="row" role={role('rowheader')} className={`${cellClass(column, true, false)} font-semibold`} data-label={label(column, index)}>{title}</th>
            }
            return <td key={column.key} role={role('cell')} className={cellClass(column, false, isBlank(value))} data-label={label(column, index)}>{value}</td>
          })}
        </tr>
      )
    })
  }
  return (
    <div className={bare ? 'overflow-hidden' : 'bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden'}>
      {/* relative: absolutely positioned content (sr-only captions and labels) scrolls with the table instead of widening the page (BUG-051). */}
      <div ref={scroller} className={`relative w-full overflow-x-auto${scrolls ? ` ${FOCUS_RING}` : ''}`}
        tabIndex={scrolls ? 0 : undefined} role={scrolls ? 'region' : undefined} aria-label={scrolls ? caption : undefined}>
        <table className={`w-full text-left border-collapse${stackOnPhone ? ' max-sm:block' : ''}`} role={role('table')} aria-busy={loading || undefined}>
          {/* Names the table for assistive technology; the section heading above already says it on screen (BUG-042). */}
          <caption className="sr-only">{caption}</caption>
          <thead role={role('rowgroup')} className={stackOnPhone ? 'max-sm:sr-only' : undefined}>
            <tr role={role('row')} className="bg-surface-container-low text-secondary font-caption text-[11px] uppercase tracking-wider">
              {columns.map((column, index) => (
                <th key={column.key} scope="col" role={role('columnheader')}
                  className={`py-2.5 px-3 font-semibold ${column.align === 'end' ? 'text-right' : 'text-left'}${index === 0 && stickyFirstColumn ? ` ${STICKY}` : ''}`}>
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody role={role('rowgroup')} className={`font-body-sm text-body-sm divide-y divide-surface-container${stackOnPhone ? ' max-sm:block max-sm:divide-y-0 max-sm:space-y-space-sm' : ''}`}>{body()}</tbody>
        </table>
      </div>
      {state()}
      {loading && <p className="sr-only" role="status">Loading rows</p>}
      {pagination !== undefined && <PaginationBar label={`Pages of ${caption}`} pagination={pagination} busy={loading} />}
    </div>
  )
}
