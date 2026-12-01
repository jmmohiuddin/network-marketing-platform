'use client'

import { useState, type FormEvent } from 'react'
import { useApi } from '../../components/api-provider'
import { Button, FOCUS_RING } from '../../components/button'
import { Disclosure } from '../../components/disclosure'
import { InspectorLayout, InspectorPanel } from '../../components/inspector-panel'
import { TextInput } from '../../components/form-field'
import { Icon } from '../../components/icon'
import { PageHeader } from '../../components/page-header'
import { SegmentedControl } from '../../components/segmented-control'
import { EmptyState, LoadingState } from '../../components/states'
import { StatusBadge } from '../../components/status-badge'
import { useCursorPages } from '../../lib/cursor-pages'
import { formatDay } from '../../lib/format'
import { errorMessage } from '../../lib/messages'
import { useMediaQuery } from '../../lib/use-media-query'
import { useResource } from '../../lib/use-resource'
import { fromLocalInput, isUuid } from '../admin/format'
import { LoadFailure } from '../admin/page-states'
import { MONO, NOTE } from '../admin/ui'
import { positionBadge } from '../people/format'
import { useQueryParams } from '../people/url'
import { DownlineView } from './downline-view'
import { PositionDetails } from './inspector'
import { ChildRows, countsText, nodeName, ReadModelBanner, type TreeQuery } from './tree-list'
import { SEARCH_PATH, TREE_PATH, type ReadModel, type TreeKind, type TreeNode, type TreePage } from './types'

const KINDS = [{ value: 'sponsor', label: 'Sponsor tree', icon: 'share' }, { value: 'placement', label: 'Placement tree', icon: 'grid_view' }] as const
const AS_OF = /^\d{4}-\d{2}-\d{2}$/

export interface ExplorerParams {
  readonly kind: TreeKind
  readonly root: string | null
  readonly asOf: string
  readonly knownAt: string
  readonly viewer: string | null
}

/** The end of the chosen day in the user's time zone, so "as of today" includes everything effective today. */
/** Impossible calendar dates (2026-02-31) are refused: Date would roll them into the next month. */
function endOfLocalDay(date: string): string | null {
  if (!AS_OF.test(date)) return null
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  const local = new Date(year, month - 1, day)
  return local.getMonth() === month - 1 && local.getDate() === day ? fromLocalInput(`${date}T23:59:59.999`) : null
}

/** The API query of the explorer's URL state, or the problem with the dates (known-at needs as-of; never the future). */
export function treeQueryOf(params: ExplorerParams, now: number = Date.now()): { readonly query: TreeQuery; readonly problem: string | null } {
  const base = { kind: params.kind }
  if (params.asOf === '') return { query: base, problem: params.knownAt === '' ? null : 'Choose an as-of date first: known-at looks back at what was recorded about that date.' }
  const asOf = endOfLocalDay(params.asOf)
  if (asOf === null) return { query: base, problem: 'Enter the as-of date as a date.' }
  const dated = { ...base, as_of: asOf }
  if (params.knownAt === '') return { query: dated, problem: null }
  const knownAt = fromLocalInput(params.knownAt)
  if (knownAt === null) return { query: dated, problem: 'Enter a valid known-at date and time.' }
  if (Date.parse(knownAt) > now) return { query: dated, problem: 'Known-at cannot be in the future.' }
  return { query: { ...dated, known_at: knownAt }, problem: null }
}

/** Search by position reference prefix, external reference or name (API search, at most 20). */
function PositionSearch({ kind, label, actionLabel, onPick }: { readonly kind: TreeKind; readonly label: string; readonly actionLabel: string; readonly onPick: (node: TreeNode) => void }) {
  const api = useApi()
  const [text, setText] = useState('')
  const [results, setResults] = useState<readonly TreeNode[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (text.trim() === '') {
      setProblem('Enter a reference or a name.')
      return
    }
    setProblem(null)
    try {
      setResults((await api.get<TreeNode[]>(SEARCH_PATH, { query: { kind, q: text.trim() } })).data)
    } catch (error) {
      setResults(null)
      setProblem(errorMessage(error))
    }
  }
  return (
    <div className="flex flex-col gap-space-xs">
      <form role="search" className="flex items-end gap-space-xs" onSubmit={search}>
        <div className="flex-1 min-w-0">
          <TextInput label={label} icon="search" type="search" maxLength={100} placeholder="Position, reference or name" value={text} error={problem} onChange={(event) => setText(event.target.value)} />
        </div>
        <Button type="submit">Search</Button>
      </form>
      {results !== null && (results.length === 0
        ? <p className={NOTE} role="status">No position matches.</p>
        : (
          <ul className="flex flex-col gap-1" aria-label="Search results">
            {results.map((node) => (
              <li key={node.position_id} className="flex flex-wrap items-center justify-between gap-space-xs bg-surface-container-lowest p-2 rounded shadow-sm">
                <span className="font-body-sm text-body-sm text-on-surface">{nodeName(node)} <span className={`${MONO} text-secondary`}>{node.position_ref}</span></span>
                <Button size="sm" aria-label={`${actionLabel} ${node.position_ref}`} onClick={() => { setResults(null); onPick(node) }}>{actionLabel}</Button>
              </li>
            ))}
          </ul>
        ))}
    </div>
  )
}

/** sc_07 breadcrumbs to the root: buttons that refocus, the focused position last. */
function Crumbs({ page, onFocus }: { readonly page: TreePage; readonly onFocus: (id: string | null) => void }) {
  const crumb = `hover:text-primary transition-colors flex items-center gap-1 font-medium rounded min-h-6 ${FOCUS_RING}`
  return (
    <nav aria-label="Path to the top of the tree" className="bg-surface-container-lowest p-space-sm rounded-xl shadow-sm">
      <ol className="flex items-center gap-1.5 font-body-sm text-body-sm text-secondary flex-wrap">
        <li><button type="button" className={crumb} onClick={() => onFocus(null)}><Icon name="domain" size={16} />Top level</button></li>
        {page.breadcrumbs_truncated && <li aria-label="Levels not shown">…</li>}
        {page.breadcrumbs.map((node) => (
          <li key={node.position_id} className="flex items-center gap-1.5">
            <Icon name="chevron_right" size={14} className="text-outline" />
            <button type="button" className={crumb} onClick={() => onFocus(node.position_id)}>{nodeName(node)}<span className={`${MONO} text-secondary`}>({node.position_ref})</span></button>
          </li>
        ))}
        {page.focus !== null && (
          <li className="flex items-center gap-1.5">
            <Icon name="chevron_right" size={14} className="text-outline" />
            <span aria-current="location" className="font-semibold text-primary flex items-center gap-1 bg-surface-container px-2 py-0.5 rounded">
              {nodeName(page.focus)}<span className={`${MONO} text-secondary`}>({page.focus.position_ref})</span>
            </span>
          </li>
        )}
      </ol>
    </nav>
  )
}

/** The Dock query: from xl the inspector sits beside the tree, below it opens as a drawer. */
const DOCK_QUERY = '(min-width: 1280px)'

/** sc_07 focused node card, flat. The status shows only when it is not Active; "Position details" opens the inspector. */
function FocusCard({ node, panelOpen, onToggle }: { readonly node: TreeNode; readonly panelOpen: boolean; readonly onToggle: () => void }) {
  const name = nodeName(node)
  const facts = [node.owner !== null && node.owner.external_ref !== name ? node.owner.external_ref : null, node.market_code, node.leg === null ? null : `leg ${node.leg}`].filter(Boolean).join(' · ')
  return (
    <section aria-labelledby="focus-title" className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-col gap-space-xs" data-testid="focus-node">
      <div className="flex flex-wrap items-start justify-between gap-space-sm">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 id="focus-title" className="font-title-md text-title-md font-bold tracking-tight text-on-surface break-words">{name}</h2>
            <span className="font-data-mono-sm text-data-mono-sm bg-surface-container px-2 py-0.5 rounded font-medium text-primary">{node.position_ref}</span>
            {node.status !== 'active' && <span className="self-start"><StatusBadge {...positionBadge(node.status)} /></span>}
          </div>
          {facts !== '' && <p className="font-caption text-caption text-secondary mt-0.5">{facts}</p>}
        </div>
        <Button icon="badge" aria-expanded={panelOpen} onClick={onToggle}>Position details</Button>
      </div>
      <p className="font-body-sm text-body-sm text-secondary">{countsText(node)}</p>
    </section>
  )
}

function TreeView({ params, query, panel, onFocus, onPanel, onClearDate }: { readonly params: ExplorerParams; readonly query: TreeQuery; readonly panel: string | null; readonly onFocus: (id: string | null) => void; readonly onPanel: (panel: string | null) => void; readonly onClearDate: () => void }) {
  const pages = useCursorPages()
  const docked = useMediaQuery(DOCK_QUERY)
  const page = useResource<TreePage>(TREE_PATH, { ...query, root: params.root ?? undefined, cursor: pages.cursor })
  const next = typeof page.meta.next_cursor === 'string' ? page.meta.next_cursor : null
  const model = (page.meta.read_model ?? null) as ReadModel | null
  if (page.error !== null) return <LoadFailure error={page.error} onRetry={page.reload} section />
  if (page.data === null) return <LoadingState label="Loading the tree" />
  const { data } = page
  const label = data.focus === null ? 'Top-level positions' : `Positions under ${data.focus.position_ref}`
  // Docked from xl (open unless closed, ?panel=closed); a drawer below xl, closed until asked for (?panel=position).
  const panelOpen = data.focus !== null && (docked ? panel !== 'closed' : panel === 'position')
  const togglePanel = () => onPanel(docked ? (panelOpen ? 'closed' : null) : (panelOpen ? null : 'position'))
  return (
    <div className="flex flex-col gap-space-md">
      <ReadModelBanner model={model} historical={query.as_of !== undefined} />
      <InspectorLayout open={docked && panelOpen}
        inspector={data.focus === null ? null : (
          <InspectorPanel open={panelOpen} onClose={() => onPanel(docked ? 'closed' : null)} title={`Position ${data.focus.position_ref}`} description={data.focus.market_code} icon="badge">
            <PositionDetails key={data.focus.position_id} positionId={data.focus.position_id} onFocus={onFocus} />
          </InspectorPanel>
        )}>
        <div className="flex flex-col gap-space-md min-w-0">
          {data.focus !== null && <Crumbs page={data} onFocus={onFocus} />}
          {data.focus !== null && <FocusCard node={data.focus} panelOpen={panelOpen} onToggle={togglePanel} />}
          <h2 className="font-section-heading text-section-heading text-on-surface">{label}</h2>
          {data.children.length === 0
            ? <EmptyState title={data.focus === null ? 'No position in this tree at that date.' : 'No position directly under this one at that date.'}
              action={data.focus === null && params.asOf !== '' ? <Button onClick={onClearDate}>Clear the date</Button> : undefined} />
            : (
              <ChildRows nodes={data.children} query={query} onFocus={onFocus} label={label}
                pagination={{ hasPrevious: pages.hasPrevious, hasNext: next !== null, onPrevious: pages.previous, onNext: () => next !== null && pages.next(next) }} />
            )}
        </div>
      </InspectorLayout>
    </div>
  )
}

/**
 * SC-07 Genealogy explorer (FR-GEN-003/006/007, API-13/14): search-first, sponsor or placement tree, as of a date and as
 * known at a time, one lazily loaded level at a time, and "View as distributor" through the server's visibility policy.
 * State lives in the URL: ?root&kind&asOf&knownAt&viewer.
 */
export function GenealogyExplorer() {
  const [search, update] = useQueryParams()
  // Position ids go into API paths: anything but a UUID (e.g. "../participants/x") is treated as absent.
  const idParam = (key: string): string | null => {
    const value = search.get(key)
    return value !== null && isUuid(value) ? value : null
  }
  const params: ExplorerParams = {
    kind: search.get('kind') === 'placement' ? 'placement' : 'sponsor',
    root: idParam('root'),
    asOf: search.get('asOf') ?? '',
    knownAt: search.get('knownAt') ?? '',
    viewer: idParam('viewer'),
  }
  const viewing = params.viewer !== null
  const [picking, setPicking] = useState(false)
  const { query, problem } = treeQueryOf(params)
  // A different position starts with the inspector in its default state for the screen size.
  const focus = (id: string | null) => update({ root: id, panel: null })
  return (
    <>
      <PageHeader
        title="Genealogy"
        summary="Who sponsors whom, now or on a past date. Changes go through genealogy cases."
        actions={viewing ? undefined : <Button icon="visibility" onClick={() => setPicking((value) => !value)} aria-expanded={picking}>View as distributor</Button>}
      />
      <section aria-label="Explorer settings" className="flex flex-col gap-space-sm bg-surface-container-low p-space-sm rounded-xl">
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(21rem,auto)] gap-space-sm items-end">
          <PositionSearch kind={viewing ? 'sponsor' : params.kind} label="Find a position" actionLabel="Focus" onPick={(node) => update({ root: node.position_id })} />
          {!viewing && <SegmentedControl label="Tree kind" options={KINDS} value={params.kind} onChange={(kind) => update({ kind: kind === 'sponsor' ? null : kind })} />}
        </div>
        {viewing
          ? <p className={NOTE}>Viewing as a distributor always shows the sponsor tree as it is now. Tree kind and dates apply again once you stop viewing.</p>
          : (
            // Dates are for looking back; today's tree needs neither. Closed until a date is chosen (the URL reopens it).
            <Disclosure summary="Dates" meta={params.asOf === '' ? 'Today' : `As of ${formatDay(params.asOf)}${params.knownAt === '' ? '' : ', as recorded then'}`} defaultOpen={params.asOf !== ''}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-space-sm">
                <TextInput label="As of (valid time)" type="date" value={params.asOf} helper="The end of that day, your local time."
                  onChange={(event) => update({ asOf: event.target.value, ...(event.target.value === '' ? { knownAt: null } : {}) })} />
                <TextInput label="Known at (recorded)" type="datetime-local" optional value={params.knownAt} error={problem}
                  helper="Your local time: what was recorded by then." onChange={(event) => update({ knownAt: event.target.value })} />
              </div>
            </Disclosure>
          )}
      </section>
      {picking && !viewing && (
        <section aria-label="Choose the distributor" className="bg-surface-container-lowest p-space-md rounded-xl shadow-sm flex flex-col gap-space-sm">
          <p className={NOTE}>Shows a distributor’s own downline as the server lets them see it: named levels by the visibility policy, deeper levels as counts only.</p>
          <PositionSearch kind="sponsor" label="Distributor position" actionLabel="View as" onPick={(node) => { setPicking(false); update({ viewer: node.position_id, root: null }) }} />
        </section>
      )}
      {params.viewer !== null
        ? <DownlineView key={`${params.viewer}|${params.root ?? ''}`} viewerId={params.viewer} targetId={params.root ?? params.viewer} onFocus={focus} onStop={() => update({ viewer: null })} />
        : <TreeView key={JSON.stringify([params.root, query])} params={params} query={query} panel={search.get('panel')} onFocus={focus}
          onPanel={(panel) => update({ panel })} onClearDate={() => update({ asOf: null, knownAt: null })} />}
    </>
  )
}
