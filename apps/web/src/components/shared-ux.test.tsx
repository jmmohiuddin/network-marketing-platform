// @vitest-environment jsdom
import '../test/dom'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readRemembered, remember } from '../lib/remembered-choice'
import { DataTable, type DataTableColumn } from './data-table'
import { Disclosure } from './disclosure'
import { FiltersBar } from './filters-bar'
import { InspectorLayout, InspectorPanel } from './inspector-panel'
import { KpiStat, KpiStrip } from './kpi-strip'
import { PageHeader } from './page-header'
import { SectionIndex } from './section-index'
import { Select } from './form-field'
import { StatusLine } from './status-line'
import { Stepper } from './stepper'
import { Tabs } from './tabs'

afterEach(() => vi.unstubAllGlobals())

interface Row { readonly id: string; readonly name: string; readonly note: string | null }
const rows: readonly Row[] = [{ id: 'a', name: 'Alpha', note: null }, { id: 'b', name: 'Beta', note: 'Checked' }]
const columns: readonly DataTableColumn<Row>[] = [
  { key: 'name', header: 'Name', cell: (row) => row.name },
  { key: 'note', header: 'Note', cell: (row) => row.note },
  { key: 'internal', header: 'Internal', cell: () => 'x', phone: 'hide' },
  { key: 'act', header: 'Actions', cell: (row) => <button type="button">Open {row.id}</button>, phone: 'footer' },
]

describe('DataTable phone cards and row links', () => {
  it('hides blank cells and columns marked hide in the card, and keeps the footer cell without a label', () => {
    render(<DataTable caption="Rows" columns={columns} rows={rows} rowKey={(row) => row.id} empty={{ title: 'None' }} />)
    const [alpha, beta] = screen.getAllByRole('row').slice(1)
    expect(within(alpha!).getAllByRole('cell')[0]!.className).toContain('max-sm:hidden')
    expect(within(beta!).getAllByRole('cell')[0]!.className).not.toContain('max-sm:hidden')
    expect(within(beta!).getByRole('cell', { name: 'x' }).className).toContain('max-sm:hidden')
    const footer = within(beta!).getByRole('cell', { name: 'Open b' })
    expect(footer.getAttribute('data-label')).toBeNull()
    expect(footer.className).toContain('max-sm:border-t')
  })

  it('turns the first column into a row-wide link when rowHref is given, and leaves null rows plain', () => {
    render(<DataTable caption="Rows" columns={columns} rows={rows} rowKey={(row) => row.id} empty={{ title: 'None' }} rowHref={(row) => (row.id === 'a' ? '/things/a' : null)} />)
    const link = screen.getByRole('link', { name: 'Alpha' })
    expect(link.getAttribute('href')).toBe('/things/a')
    expect(link.className).toContain('after:absolute')
    expect(link.closest('tr')!.className).toContain('relative')
    expect(screen.queryByRole('link', { name: 'Beta' })).toBeNull()
  })

  it('shows the explanation and icon of an empty table', () => {
    render(<DataTable caption="Rows" columns={columns} rows={[]} rowKey={(row) => row.id} empty={{ title: 'No rows yet', description: 'Rows appear after the first import.', icon: 'upload_file' }} />)
    expect(screen.getByText('Rows appear after the first import.')).toBeTruthy()
    expect(screen.getByText('upload_file')).toBeTruthy()
  })
})

describe('Disclosure, StatusLine, KpiStrip', () => {
  it('keeps detail closed until opened and names the control by its summary', async () => {
    const user = userEvent.setup()
    render(<Disclosure summary="Run details" meta="12 rules"><p>Hidden detail</p></Disclosure>)
    const details = screen.getByText('Run details').closest('details')!
    expect(details.open).toBe(false)
    await user.click(screen.getByText('Run details'))
    expect(details.open).toBe(true)
    expect(screen.getByText('12 rules')).toBeTruthy()
  })

  it('announces the status sentence and its single action', () => {
    render(<StatusLine tone="attention" action={<button type="button">Review</button>}>9 settings block work.</StatusLine>)
    expect(screen.getByRole('status').textContent).toContain('9 settings block work.')
    expect(screen.getByRole('button', { name: 'Review' })).toBeTruthy()
  })

  it('keeps the kpis test id and one div per figure', () => {
    const { container } = render(<KpiStrip><KpiStat label="Late items" value="3" /><KpiStat label="Open cases" value={null} detail="No cases" /></KpiStrip>)
    const strip = container.querySelector('[data-testid="kpis"]')!
    expect(strip.children).toHaveLength(2)
    expect(strip.children[0]!.tagName).toBe('DIV')
    expect(within(strip as HTMLElement).getByText('—')).toBeTruthy()
  })
})

describe('Tabs, FiltersBar, SectionIndex, PageHeader, Stepper, Select', () => {
  const tabs = [{ id: 'one', label: 'One' }, { id: 'two', label: 'Two', count: 3, tone: 'attention' as const, countLabel: 'to decide' }]

  it('offers a native select on phones when asked, in step with the tab list', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<Tabs label="Views" idPrefix="v" tabs={tabs} selected="one" onSelect={onSelect} phoneSelect />)
    const select = screen.getByRole('combobox', { name: 'Views' })
    expect(within(select).getByRole('option', { name: 'Two (3 to decide)' })).toBeTruthy()
    await user.selectOptions(select, 'two')
    expect(onSelect).toHaveBeenCalledWith('two')
    expect(screen.getByRole('tablist', { name: 'Views' }).className).toContain('hidden sm:flex')
  })

  it('colours an attention count differently from a neutral one and leaves the default tabs without a select', () => {
    render(<Tabs label="Views" idPrefix="v" tabs={tabs} selected="two" onSelect={() => undefined} />)
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.getByTitle('3 to decide').className).toContain('bg-amber-100')
  })

  it('collapses the filter controls behind a counted button on phones, keeping chips visible', async () => {
    const user = userEvent.setup()
    render(<FiltersBar label="Filter" collapseOnPhone chips={[{ key: 'a', label: 'Market: DE', onRemove: () => undefined }]} onClear={() => undefined}><input aria-label="Search" /></FiltersBar>)
    const toggle = screen.getByRole('button', { name: /Filters \(1\)/ })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByLabelText('Search').parentElement!.className).toContain('max-sm:hidden')
    await user.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByLabelText('Search').parentElement!.className).not.toContain('max-sm:hidden')
    expect(screen.getByText('Market: DE')).toBeTruthy()
  })

  it('lists sections as anchors', () => {
    render(<SectionIndex label="Sections" items={[{ id: 'money', label: 'Money', count: 2, tone: 'attention' }, { id: 'people', label: 'People' }]} />)
    const nav = screen.getByRole('navigation', { name: 'Sections' })
    expect(within(nav).getByRole('link', { name: /Money/ }).getAttribute('href')).toBe('#money')
    expect(within(nav).getByRole('link', { name: 'People' })).toBeTruthy()
  })

  it('places the object chip after the title and the meta under the summary', () => {
    render(<PageHeader title="Batch 12" eyebrow="2025-01" summary="Imported" meta={<span>Owner: Ada</span>} />)
    const heading = screen.getByRole('heading', { level: 1 })
    expect(heading.nextElementSibling?.textContent).toBe('2025-01')
    expect(screen.getByText('Owner: Ada')).toBeTruthy()
  })

  it('renders the line stepper as one list that marks the current step', () => {
    render(<Stepper label="Pipeline" variant="line" steps={[{ label: 'Open', status: 'done' }, { label: 'Calculate', status: 'current' }, { label: 'Commit', status: 'todo' }]} />)
    const items = screen.getAllByRole('listitem')
    expect(items.map((item) => item.getAttribute('aria-current'))).toEqual([null, 'step', null])
  })

  it('groups select options', () => {
    render(<Select label="Kind" groups={[{ label: 'Pay', options: [{ value: 'a', label: 'Direct' }] }, { label: 'Rank', options: [{ value: 'b', label: 'Bonus' }] }]} placeholder="Choose" defaultValue="" />)
    const select = screen.getByLabelText('Kind')
    expect(select.querySelectorAll('optgroup')).toHaveLength(2)
  })
})

describe('InspectorPanel', () => {
  it('opens a drawer below the dock width', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }))
    render(<InspectorLayout open inspector={<InspectorPanel open onClose={() => undefined} title="Order 12">Detail</InspectorPanel>}>list</InspectorLayout>)
    expect(document.querySelector('dialog')).not.toBeNull()
  })

  it('docks beside the list from xl and closes from its own button', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }))
    const onClose = vi.fn()
    const user = userEvent.setup()
    render(<InspectorLayout open inspector={<InspectorPanel open onClose={onClose} title="Order 12">Detail</InspectorPanel>}>list</InspectorLayout>)
    expect(screen.getByRole('complementary', { name: 'Order 12' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Close panel' }))
    expect(onClose).toHaveBeenCalled()
  })
})

describe('remembered choice', () => {
  it('returns a stored value only while it is still offered, and survives blocked storage', () => {
    remember('market', 'DE')
    expect(readRemembered('market', ['DE', 'NL'])).toBe('DE')
    expect(readRemembered('market', ['NL'])).toBeNull()
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } })
    expect(readRemembered('market')).toBeNull()
    expect(() => remember('market', 'AT')).not.toThrow()
  })
})
