'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { Button } from '../../../components/button'
import { Disclosure } from '../../../components/disclosure'
import { FiltersBar } from '../../../components/filters-bar'
import { Select, TextInput } from '../../../components/form-field'
import { PageHeader } from '../../../components/page-header'
import { SectionIndex } from '../../../components/section-index'
import { StatusLine } from '../../../components/status-line'
import { EmptyState, LoadingState } from '../../../components/states'
import { TabPanel, Tabs } from '../../../components/tabs'
import { useMediaQuery } from '../../../lib/use-media-query'
import { useSession } from '../../../lib/session'
import { useNow } from '../../../lib/use-now'
import { useResource } from '../../../lib/use-resource'
import { formatDateTime } from '../format'
import { LoadFailure, useTabParam } from '../page-states'
import type { BreachContact } from '../types'
import { AgreementsSection } from './agreements'
import { BreachContactsDialog } from './breach-contacts-dialog'
import { ChangeRequestsSection } from './change-requests'
import { ChooseSettingDialog } from './choose-setting-dialog'
import { type PolicyKey } from './labels'
import { ParticipantTypesSection } from './participant-types'
import type { SettingKey } from './setting-dialog'
import { approverShort, ContactCard, SettingRow } from './setting-row'
import { countRows, GROUPS, matchesRow, SHOW_FILTERS, showOptions, shownRows, statusSentence, type RowDef, type ShowFilter, type ShownRow } from './setting-rows'
import { SettingsGroup } from './settings-group'
import { ActivePvDialog, LargeLineDialog, LateOrderDayDialog, PersonalShareDialog, RankThresholdsDialog, type PersonalShare } from './threshold-dialogs'
import type { ChangeRequest, SettingEntry, SettingsView } from './types'
import { VersionDialog } from './version-dialog'
import { DiffDrawer, VersionsSection } from './versions-section'

const NUMBER = new Intl.NumberFormat()
const MINUTE_MS = 60_000
const THRESHOLD_KEYS = ['compliance.active_pv_minor', 'compliance.rank_thresholds_pv_minor', 'compliance.late_order_day', 'compliance.personal_share_flag'] as const
/** From this width the groups are open and the section index sits in the page. */
const WIDE_QUERY = '(min-width: 640px)'
const ID_PREFIX = 'settings'

function volume(value: string): string {
  return NUMBER.format(BigInt(value))
}

/** Banner title while thresholds are unset; null once every threshold has a value. */
export function unsetThresholdsTitle(thresholds: readonly SettingEntry[]): string | null {
  const unset = thresholds.filter((entry) => entry.value === null).length
  if (unset === 0) return null
  if (unset === thresholds.length) return 'No thresholds are set for you'
  return unset === 1 ? '1 threshold is not set' : `${unset} thresholds are not set`
}

/** Permissions that read GET /v1/settings (ten/routes.ts SETTINGS_READERS). */
const SETTINGS_READERS = ['settings.manage', 'settings.approve', 'privacy.manage', 'market.signoff'] as const

/**
 * SC-29 Tenant settings: the settings readers (settings.manage, settings.approve, privacy.manage, market.signoff) see the
 * policies; participant types and agreement versions show to the roles that propose, approve or publish them.
 */
export function SettingsPage() {
  const { can } = useSession()
  const types = can('settings.manage') || can('participant_type.approve')
  const agreements = can('agreement.publish') || can('market.manage') || can('market.signoff')
  if (SETTINGS_READERS.some(can)) return <PolicySettings types={types} agreements={agreements} />
  return (
    <>
      <PageHeader title="Settings" summary="Participant types and the agreement versions of each market." />
      {types && <ParticipantTypesSection />}
      {agreements && <AgreementsSection />}
    </>
  )
}

type Editing =
  | { readonly kind: 'choose' }
  | { readonly kind: 'setting'; readonly key: SettingKey }
  | { readonly kind: 'version'; readonly key: PolicyKey }

/** The diff drawer's version, kept in the URL as ?version= (UI_UX §4.7). */
function useVersionParam(): readonly [number | null, (version: number | null) => void] {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const version = Number(params.get('version'))
  // Closing the drawer stays on the version history.
  const open = (next: number | null) => router.replace(next === null ? `${pathname}?tab=versions` : `${pathname}?version=${next}`)
  return [Number.isInteger(version) && version > 0 ? version : null, open] as const
}

/** The search text and the Show choice, kept in the URL (?q=, ?show=) and in state so typing is immediate. */
function useSettingsFilter() {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const requested = params.get('show')
  const [show, setShow] = useState<ShowFilter>(SHOW_FILTERS.find((value) => value === requested) ?? 'all')
  function write(nextQuery: string, nextShow: ShowFilter) {
    const next = new URLSearchParams(params.toString())
    if (nextQuery === '') next.delete('q')
    else next.set('q', nextQuery)
    if (nextShow === 'all') next.delete('show')
    else next.set('show', nextShow)
    const search = next.toString()
    router.replace(search === '' ? pathname : `${pathname}?${search}`)
  }
  return {
    query,
    show,
    setQuery: (value: string) => {
      setQuery(value)
      write(value, show)
    },
    setShow: (value: ShowFilter) => {
      setShow(value)
      write(query, value)
    },
  }
}

/** The value in force as one line for a change dialog's "Now:" line; null while unset. */
function nowText(key: SettingKey, value: unknown): string | null {
  if (value === null || value === undefined) return null
  switch (key) {
    case 'compliance.active_pv_minor': return volume(value as string)
    case 'compliance.rank_thresholds_pv_minor': return Object.entries(value as Record<string, string>).map(([name, threshold]) => `${name}: ${volume(threshold)}`).join(', ')
    case 'compliance.late_order_day': return `day ${String(value)} of the month`
    case 'compliance.personal_share_flag': return `more than ${(value as PersonalShare).numerator} out of ${(value as PersonalShare).denominator}`
    case 'privacy.breach_contacts': {
      const count = (value as readonly unknown[]).length
      return `${count} ${count === 1 ? 'contact' : 'contacts'}`
    }
    case 'runs.exception_thresholds': return volume((value as { large_line_minor: string }).large_line_minor)
  }
}

/** SC-29 Tenant settings (API-39, FR-TEN-003): what is set and what blocks work, grouped; participant types, agreements and version history in tabs. */
function PolicySettings({ types, agreements }: { readonly types: boolean; readonly agreements: boolean }) {
  const { can, readOnly } = useSession()
  const settings = useResource<SettingsView>('/v1/settings')
  const requests = useResource<readonly ChangeRequest[]>('/v1/setting-change-requests', { state: 'pending' }) // at most one per money key
  const [editing, setEditing] = useState<Editing | null>(null)
  const [round, setRound] = useState(0)
  const [inspected, inspect] = useVersionParam()
  const filter = useSettingsFilter()
  const wide = useMediaQuery(WIDE_QUERY)
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  const now = useNow(MINUTE_MS)
  const tabs = [
    { id: 'settings', label: 'Settings' },
    ...(types ? [{ id: 'types', label: 'Participant types' }] : []),
    ...(agreements ? [{ id: 'agreements', label: 'Agreement versions' }] : []),
    { id: 'versions', label: 'Version history' },
  ]
  const [chosenTab, selectTab] = useTabParam(tabs)
  // A shared diff link (?version=) opens on the history.
  const tab = inspected === null ? chosenTab : 'versions'
  const view = settings.data
  const loaded = view !== null

  // A #link to a group (the market checklist, a bookmark) opens it on a phone, where groups start closed.
  useEffect(() => {
    if (!loaded) return undefined
    const reveal = () => {
      const id = window.location.hash.slice(1)
      if (!id.startsWith(`${ID_PREFIX}-`)) return
      setExpanded((current) => new Set(current).add(id))
      window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView?.())
    }
    reveal()
    window.addEventListener('hashchange', reveal)
    return () => window.removeEventListener('hashchange', reveal)
  }, [loaded])

  const { live, retired } = useMemo(() => shownRows(view?.values ?? {}), [view])
  const waiting = useMemo(() => new Map((requests.data ?? []).map((request) => [request.key, request])), [requests.data])
  const waitingKeys = useMemo(() => new Set(waiting.keys()), [waiting])
  const counts = useMemo(() => countRows(live, waitingKeys), [live, waitingKeys])
  if (settings.error !== null) return <LoadFailure error={settings.error} onRetry={settings.reload} />

  const writable = can('settings.manage') && !readOnly
  // Saved or cancelled (a 412 means someone else changed a setting meanwhile): read everything again.
  const refresh = () => {
    setEditing(null)
    settings.reload()
    requests.reload()
    setRound((value) => value + 1)
  }
  const entry = (key: string): SettingEntry | undefined => view?.values[key]
  const latestVersion = typeof settings.meta.latest_version === 'number' ? settings.meta.latest_version : 0
  const dialog = { latestVersion, onClose: () => setEditing(null), onSaved: refresh }
  const edit = (def: RowDef) => setEditing(def.edit === 'version' ? { kind: 'version', key: def.key as PolicyKey } : { kind: 'setting', key: def.key as SettingKey })
  const changeable = writable ? live.map((row) => row.def).filter((def) => def.edit !== undefined) : []
  const values = Object.fromEntries(Object.entries(view?.values ?? {}).map(([key, setting]) => [key, setting?.value]))
  const contacts = entry('privacy.breach_contacts')
  const contactList = (contacts?.value ?? null) as readonly BreachContact[] | null
  const thresholds = THRESHOLD_KEYS.flatMap((key) => entry(key) ?? [])
  const unsetTitle = thresholds.length === THRESHOLD_KEYS.length ? unsetThresholdsTitle(thresholds) : null

  const filtering = filter.query.trim() !== '' || filter.show !== 'all'
  const groups = GROUPS.map((group) => {
    const all = live.filter((row) => row.def.group === group.id)
    return { group, all, shown: all.filter((row) => matchesRow(row, filter.query, filter.show, waitingKeys)) }
  }).filter((entryOfGroup) => entryOfGroup.shown.length > 0)
  const retiredShown = filter.show === 'all' ? retired.filter((row) => matchesRow(row, filter.query, 'all', waitingKeys)) : []
  const sectionId = (id: string) => `${ID_PREFIX}-${id}`
  const indexItems = [
    ...groups.map(({ group, all }) => {
      const stats = countRows(all, waitingKeys)
      return { id: sectionId(group.id), label: group.title, count: stats.unset, ...(stats.blocking > 0 ? { tone: 'attention' as const } : {}) }
    }),
    ...(retiredShown.length > 0 ? [{ id: sectionId('retired'), label: 'Retired settings' }] : []),
  ]

  const readNote = readOnly
    ? 'This session is read-only: settings cannot be changed.'
    : !can('settings.manage') ? 'You can read these settings. A Tenant admin changes them.' : null
  const status = view === null ? null : (
    <StatusLine
      tone={counts.blocking > 0 ? 'attention' : counts.unset > 0 ? 'neutral' : 'good'}
      action={counts.blocking > 0 && filter.show !== 'blocks' ? <Button onClick={() => filter.setShow('blocks')}>Show the {counts.blocking}</Button> : undefined}
    >
      {statusSentence(counts, view.version, view.effective_from, formatDateTime)}{readNote !== null && ` ${readNote}`}
    </StatusLine>
  )

  function row(shown: ShownRow) {
    const def = shown.def
    const request = waiting.get(def.key)
    const isContacts = def.key === 'privacy.breach_contacts'
    return (
      <SettingRow
        key={def.key}
        row={shown}
        waitingFor={request === undefined ? undefined : approverShort(def.key)}
        onChange={writable && def.edit !== undefined ? () => edit(def) : undefined}
        action={isContacts ? { label: contactList === null ? 'Add contacts' : 'Change contacts', name: null } : undefined}
      >
        {isContacts && contactList !== null && (
          <ul aria-label="Breach-notification contacts" className="grid grid-cols-1 md:grid-cols-2 gap-space-sm">
            {contactList.map((contact) => <ContactCard key={`${contact.email}|${contact.name}`} contact={contact} />)}
          </ul>
        )}
      </SettingRow>
    )
  }

  const settingsPanel = (
    <div className="flex flex-col gap-space-md">
      <FiltersBar label="Filter settings">
        <TextInput label="Search settings" type="search" icon="search" placeholder="Rounding, payout, threshold" value={filter.query} onChange={(event) => filter.setQuery(event.target.value)} />
        <Select label="Show" value={filter.show} options={showOptions(counts)} onChange={(event) => filter.setShow(event.target.value as ShowFilter)} />
      </FiltersBar>
      {view === null && <LoadingState label="Loading settings" />}
      {view !== null && groups.length === 0 && retiredShown.length === 0 && (
        <EmptyState
          title={filter.query.trim() === '' ? 'No setting matches this choice' : `No setting matches “${filter.query.trim()}”`}
          icon="search_off"
          action={<Button onClick={() => { filter.setQuery(''); filter.setShow('all') }}>Show all {counts.total} settings</Button>}
        >
          Clear the search or choose another filter to see every setting.
        </EmptyState>
      )}
      {view !== null && (groups.length > 0 || retiredShown.length > 0) && (
        <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-space-lg">
          <div className="max-sm:hidden mb-space-md lg:mb-0"><SectionIndex label="Settings sections" items={indexItems} /></div>
          <div className="flex flex-col gap-space-md min-w-0">
            {groups.map(({ group, all, shown }) => {
              const stats = countRows(all, waitingKeys)
              return (
                <SettingsGroup
                  key={group.id}
                  id={sectionId(group.id)}
                  titleId={group.titleId}
                  title={group.title}
                  testId={group.testId}
                  note={<>{group.id === 'thresholds' && unsetTitle !== null && <><span className="font-semibold text-on-surface">{unsetTitle}</span>{'. '}</>}{group.note}</>}
                  unset={stats.unset}
                  blocking={stats.blocking}
                  collapsible={!wide}
                  open={filtering || expanded.has(sectionId(group.id))}
                  onToggle={() => setExpanded((current) => {
                    const next = new Set(current)
                    if (!next.delete(sectionId(group.id))) next.add(sectionId(group.id))
                    return next
                  })}
                >
                  {shown.map(row)}
                </SettingsGroup>
              )
            })}
            {retiredShown.length > 0 && (
              <Disclosure id={sectionId('retired')} summary="Retired settings" meta={retiredShown.length}>
                <p className="font-body-sm text-body-sm text-secondary pb-space-xs">These now live on the plan version and cannot be changed here.</p>
                <ul className="divide-y divide-surface-container">{retiredShown.map(row)}</ul>
              </Disclosure>
            )}
          </div>
        </div>
      )}
    </div>
  )

  return (
    <>
      <PageHeader
        title="Settings"
        summary={view === null || view.version === null
          ? 'The rules your tenant sets for orders, payouts, reports and privacy.'
          : `The rules your tenant sets for orders, payouts, reports and privacy. Version ${view.version} has been in force since ${formatDateTime(view.effective_from)}.`}
        actions={changeable.length > 0 ? <Button variant="primary" icon="edit" data-testid="primary-action" onClick={() => setEditing({ kind: 'choose' })}>Change a setting</Button> : undefined}
      />
      {status}
      <ChangeRequestsSection requests={requests} onChanged={refresh} />
      <div data-testid="card">
        <Tabs label="Settings" idPrefix={ID_PREFIX} tabs={tabs} selected={tab} onSelect={selectTab} phoneSelect />
        <TabPanel idPrefix={ID_PREFIX} tabId={tab}>
          {tab === 'settings' && settingsPanel}
          {tab === 'types' && <ParticipantTypesSection />}
          {tab === 'agreements' && <AgreementsSection />}
          {tab === 'versions' && view !== null && <VersionsSection key={round} inForce={view.version} now={now} onInspect={inspect} />}
          {tab === 'versions' && view === null && <LoadingState label="Loading versions" />}
        </TabPanel>
      </div>
      {inspected !== null && <DiffDrawer version={inspected} onClose={() => inspect(null)} />}
      {editing?.kind === 'choose' && <ChooseSettingDialog choices={changeable} onChoose={edit} onClose={dialog.onClose} />}
      {editing?.kind === 'version' && <VersionDialog keys={[editing.key]} initialKey={editing.key} values={values} latestVersion={latestVersion} onClose={dialog.onClose} onSaved={refresh} />}
      {editing?.kind === 'setting' && editing.key === 'compliance.active_pv_minor' && <ActivePvDialog {...dialog} title="Active earner threshold" now={nowText(editing.key, entry(editing.key)?.value)} current={entry(editing.key)?.value as string | null} />}
      {editing?.kind === 'setting' && editing.key === 'compliance.rank_thresholds_pv_minor' && <RankThresholdsDialog {...dialog} title="Rank thresholds" now={nowText(editing.key, entry(editing.key)?.value)} current={entry(editing.key)?.value as Record<string, string> | null} />}
      {editing?.kind === 'setting' && editing.key === 'runs.exception_thresholds' && <LargeLineDialog {...dialog} title="Large result-line threshold" now={nowText(editing.key, entry(editing.key)?.value)} current={entry(editing.key)?.value as { large_line_minor: string } | null} />}
      {editing?.kind === 'setting' && editing.key === 'compliance.late_order_day' && <LateOrderDayDialog {...dialog} title="Late-order day" now={nowText(editing.key, entry(editing.key)?.value)} current={entry(editing.key)?.value as number | null} />}
      {editing?.kind === 'setting' && editing.key === 'compliance.personal_share_flag' && <PersonalShareDialog {...dialog} title="Personal-use flag" now={nowText(editing.key, entry(editing.key)?.value)} current={entry(editing.key)?.value as PersonalShare | null} />}
      {editing?.kind === 'setting' && editing.key === 'privacy.breach_contacts' && <BreachContactsDialog {...dialog} title="Breach-notification contacts" now={nowText(editing.key, entry(editing.key)?.value)} current={contactList} />}
    </>
  )
}
