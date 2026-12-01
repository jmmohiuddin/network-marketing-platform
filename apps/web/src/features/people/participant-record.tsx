'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Button, LinkButton } from '../../components/button'
import { DataTable, type DataTableColumn } from '../../components/data-table'
import { Disclosure } from '../../components/disclosure'
import { PageHeader } from '../../components/page-header'
import { RowMenu } from '../../components/row-menu'
import { SectionIndex, type SectionIndexItem } from '../../components/section-index'
import { LoadingState } from '../../components/states'
import { StatusBadge } from '../../components/status-badge'
import { TabPanel, Tabs } from '../../components/tabs'
import { formatDateIn, formatDateTime } from '../../lib/format'
import { useSession } from '../../lib/session'
import { useResource } from '../../lib/use-resource'
import { LoadFailure } from '../admin/page-states'
import { tableError, usePagedList } from '../admin/resource'
import { MONO, NOTE, ROW_ACTIONS } from '../admin/ui'
import type { PositionView } from '../genealogy/types'
import { ACCOUNT_TYPES, parentOrigin, participantBadge, participantName, positionBadge, rangeText, servicingSource, typeLabel } from './format'
import { ContactEmailDialog, ServicerDialog, StatusDialog, statusChoices, TypeDialog, UnmaskDialog } from './record-dialogs'
import { PARTICIPANTS_PATH, type ContactField, type OwnedPosition, type ParticipantDetail, type ServicedCustomer, type ServicingEntry } from './types'
import { BalancesTab, BankingTab, HoldsTab, TaxTab } from './finance-tabs'
import { Facts, RecordCard } from './ui'
import { PortalAccess } from './portal-access'
import { Banner } from '../../components/banner'

const ID_PREFIX = 'participant'
const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'positions', label: 'Positions' },
  { id: 'servicing', label: 'Servicing' },
  { id: 'payouts', label: 'Payouts' },
  { id: 'history', label: 'Agreements and cases' },
] as const
type TabId = (typeof TABS)[number]['id']

/**
 * The ten tabs of earlier releases folded into five. Links from the tax and ledger pages (?tab=tax, ?tab=balances) and
 * bookmarks keep working: an old id opens the tab that now holds it, and a payout section also scrolls to itself.
 */
const LEGACY_TABS: Readonly<Record<string, { readonly tab: TabId; readonly section?: string }>> = {
  types: { tab: 'positions' },
  agreements: { tab: 'history' },
  cases: { tab: 'history' },
  banking: { tab: 'payouts', section: 'payouts-banking' },
  tax: { tab: 'payouts', section: 'payouts-tax' },
  holds: { tab: 'payouts', section: 'payouts-holds' },
  balances: { tab: 'payouts', section: 'payouts-balances' },
}

/** The selected tab of ?tab=, with a legacy id resolved; unknown or missing ids open the overview. */
export function resolveTab(requested: string | null): { readonly tab: TabId; readonly section: string | null } {
  if (requested === null) return { tab: 'overview', section: null }
  const known = TABS.find((entry) => entry.id === requested)
  if (known !== undefined) return { tab: known.id, section: null }
  const legacy = LEGACY_TABS[requested]
  return legacy === undefined ? { tab: 'overview', section: null } : { tab: legacy.tab, section: legacy.section ?? null }
}

const PAYOUT_SECTIONS: readonly SectionIndexItem[] = [
  { id: 'payouts-banking', label: 'Banking' },
  { id: 'payouts-tax', label: 'Tax' },
  { id: 'payouts-holds', label: 'Holds' },
]
const PAYOUT_SECTIONS_WITH_BALANCES: readonly SectionIndexItem[] = [...PAYOUT_SECTIONS, { id: 'payouts-balances', label: 'Balances' }]

const CONTACT_FIELDS: readonly ContactField[] = ['email', 'phone', 'address']

const isCurrent = (from: string, to: string | null, now: number): boolean => Date.parse(from) <= now && (to === null || Date.parse(to) > now)

/** The type in force now, or null. */
export function currentType(detail: Pick<ParticipantDetail, 'types'>, now: number = Date.now()): ParticipantDetail['types'][number]['type'] | null {
  return detail.types.find((entry) => isCurrent(entry.valid_from, entry.valid_to, now))?.type ?? null
}

type Dialog =
  | { readonly kind: 'unmask' | 'type' | 'servicer' | 'contact' }
  | { readonly kind: 'status'; readonly position: OwnedPosition }

/** Identity and contact. The name, reference, market, enrolment date and status are in the page header, so they are not repeated here. */
function Overview({ detail, onUnmask, onRecordEmail }: { readonly detail: ParticipantDetail; readonly onUnmask?: () => void; readonly onRecordEmail?: () => void }) {
  const masked = detail.contact_masked
  const action = onUnmask === undefined && onRecordEmail === undefined ? undefined : (
    <div className="flex flex-wrap gap-space-xs">
      {onRecordEmail !== undefined && <Button size="sm" icon="mail" onClick={onRecordEmail}>Record e-mail</Button>}
      {onUnmask !== undefined && <Button size="sm" icon="visibility" onClick={onUnmask}>Show contact</Button>}
    </div>
  )
  return (
    <RecordCard id="identity-title" testId="card" icon="fingerprint" title="Identity and contact" action={action}>
      <Facts items={[
        { label: 'Account', value: ACCOUNT_TYPES[detail.account_type] },
        ...(detail.merged_into === null ? [] : [{ label: 'Merged into', value: <Link className="text-primary hover:underline" href={`/people/${detail.merged_into.id}`}>{detail.merged_into.external_ref}</Link> }]),
        { label: 'Email address', value: <span className={MONO}>{masked?.email ?? 'Not recorded'}</span> },
        { label: 'Phone', value: <span className={MONO}>{masked?.phone ?? 'Not recorded'}</span> },
        { label: 'Address', value: <span className={MONO}>{masked?.address ?? 'Not recorded'}</span> },
      ]} />
      {onUnmask !== undefined && <p className={NOTE}>Contact details are masked. Show contact reveals them and is recorded.</p>}
    </RecordCard>
  )
}

/** The position's sponsor now and how it came to be (W-B3-8: a re-parent names the plan rule). */
function SponsorNow({ positionId }: { readonly positionId: string }) {
  // shortcut: one GET /v1/positions/:id per row (a participant holds few positions); add parents to GET /v1/participants/:id if records grow.
  const position = useResource<PositionView>(`/v1/positions/${positionId}`)
  if (position.error !== null) return <span className={NOTE}>Could not be read</span>
  if (position.data === null) return <span className={NOTE}>Loading…</span>
  const sponsor = position.data.parents.sponsor
  if (sponsor === null) return <span className={NOTE}>None (top of the tree)</span>
  return (
    <span className="flex flex-col">
      <span className={MONO}>{sponsor.position_ref}</span>
      <span className={NOTE}>{parentOrigin(sponsor)}, since {formatDateTime(sponsor.valid_from)}</span>
    </span>
  )
}

function Positions({ detail, choicesOf, onStatus, onChangeType }: { readonly detail: ParticipantDetail; readonly choicesOf: (position: OwnedPosition) => readonly string[]; readonly onStatus?: (position: OwnedPosition) => void; readonly onChangeType?: () => void }) {
  const { can } = useSession()
  const columns: readonly DataTableColumn<OwnedPosition>[] = [
    {
      key: 'ref', header: 'Position', cell: (position) => can('genealogy.read')
        ? <Link className={`${MONO} min-w-6 text-primary hover:underline`} href={`/genealogy?root=${position.id}`}>{position.position_ref}</Link>
        : <span className={MONO}>{position.position_ref}</span>,
    },
    { key: 'market', header: 'Market', phone: 'hide', cell: (position) => <span className={MONO}>{position.market.code}</span> },
    { key: 'status', header: 'Status', cell: (position) => <StatusBadge {...positionBadge(position.status)} /> },
    { key: 'since', header: 'Status since', cell: (position) => <span className={`${MONO} whitespace-nowrap`}>{formatDateTime(position.status_from)}</span> },
    { key: 'owned', header: 'Owned', phone: 'hide', cell: (position) => <span className={MONO}>{rangeText(position.owned_from, position.owned_to, formatDateTime)}</span> },
    ...(can('genealogy.read') ? [{ key: 'sponsor', header: 'Sponsor now', cell: (position: OwnedPosition) => <SponsorNow positionId={position.id} /> }] : []),
    {
      key: 'actions', header: 'Actions', align: 'end', phone: 'footer', cell: (position) => onStatus === undefined || position.owned_to !== null || choicesOf(position).length === 0
        ? null
        : <div className={ROW_ACTIONS}><Button size="sm" aria-label={`Change status of ${position.position_ref}`} onClick={() => onStatus(position)}>Change status</Button></div>,
    },
  ]
  return (
    <div className="flex flex-col gap-space-md">
      <RecordCard id="positions-title" icon="account_tree" title="Positions owned">
        {detail.duplicate_hold && <p className={NOTE}>A duplicate review is open: a pending position cannot be activated until the case is decided.</p>}
        <DataTable bare caption="Positions, one row each" columns={columns} rows={detail.positions} rowKey={(position) => `${position.id}|${position.owned_from}`}
          empty={{ title: 'No position.', icon: 'account_tree', description: 'Only participant types that can hold positions get one.' }} />
      </RecordCard>
      <Disclosure summary="Type history" meta={detail.types.length} id="type-history">
        <Types detail={detail} onChange={onChangeType} />
      </Disclosure>
    </div>
  )
}

/** The participant's effective-dated types: the table and "Change type" (inside the Type history disclosure). */
function Types({ detail, onChange }: { readonly detail: ParticipantDetail; readonly onChange?: () => void }) {
  const rows = [...detail.types].reverse()
  const columns: readonly DataTableColumn<ParticipantDetail['types'][number]>[] = [
    { key: 'type', header: 'Type', cell: (entry) => <div className="flex flex-col"><span className="font-semibold">{entry.type.name}</span>{entry.type.code !== entry.type.name && <span className={`${MONO} text-secondary`}>{entry.type.code}</span>}</div> },
    { key: 'range', header: 'Valid', cell: (entry) => <span className={MONO}>{rangeText(entry.valid_from, entry.valid_to, formatDateTime)}</span> },
    { key: 'state', header: 'State', cell: (entry) => (isCurrent(entry.valid_from, entry.valid_to, Date.now()) ? <StatusBadge state="active" label="In force" /> : Date.parse(entry.valid_from) > Date.now() ? <StatusBadge state="scheduled" label="Scheduled" /> : <StatusBadge state="superseded" label="Ended" />) },
  ]
  return (
    <div className="flex flex-col gap-space-sm">
      {onChange !== undefined && <div className="flex justify-end"><Button size="sm" icon="edit" onClick={onChange}>Change type</Button></div>}
      <DataTable bare caption="Types history" columns={columns} rows={rows} rowKey={(entry) => `${entry.type.id}|${entry.valid_from}`} empty={{ title: 'No type recorded.' }} />
    </div>
  )
}

const CUSTOMER_COLUMNS: readonly DataTableColumn<ServicedCustomer>[] = [
  { key: 'customer', header: 'Customer', cell: (row) => <Link className="text-primary hover:underline" href={`/people/${row.participant.id}`}>{participantName(row.participant)}</Link> },
  { key: 'source', header: 'Source', cell: (row) => servicingSource(row.source) },
  { key: 'since', header: 'Since', cell: (row) => <span className={`${MONO} whitespace-nowrap`}>{formatDateTime(row.valid_from)}</span> },
]

/** The customers one position services now (cursor pages, no invented totals). */
function PositionCustomers({ position }: { readonly position: OwnedPosition }) {
  const list = usePagedList<ServicedCustomer>(`/v1/positions/${position.id}/customers`)
  return (
    <div className="flex flex-col gap-space-xs">
      <h3 className="font-section-heading text-section-heading text-on-surface">Customers of <span className={MONO}>{position.position_ref}</span></h3>
      <DataTable bare caption={`Customers of ${position.position_ref}`} columns={CUSTOMER_COLUMNS} rows={list.rows} rowKey={(row) => row.participant.id}
        loading={list.loading} error={tableError(list)} pagination={list.pagination} empty={{ title: 'This position services no customer now.' }} />
    </div>
  )
}

const SERVICER_COLUMNS: readonly DataTableColumn<ServicingEntry>[] = [
  {
    key: 'servicer', header: 'Servicer', cell: (entry) => entry.position === null
      ? 'The company'
      // owner_name is the owner now: on an ended row it may not be who owned the position then (BUG-080).
      : <span><span className={MONO}>{entry.position.position_ref}</span>{entry.position.owner_name === null || entry.valid_to !== null ? '' : ` · ${entry.position.owner_name}`}</span>,
  },
  { key: 'source', header: 'Source', cell: (entry) => servicingSource(entry.source) },
  { key: 'range', header: 'Valid', cell: (entry) => <span className={MONO}>{rangeText(entry.valid_from, entry.valid_to, formatDateTime)}</span> },
]

function Servicing({ detail, onChange }: { readonly detail: ParticipantDetail; readonly onChange?: () => void }) {
  const history = useResource<readonly ServicingEntry[]>(`${PARTICIPANTS_PATH}/${detail.id}/servicing`)
  const owned = detail.positions.filter((position) => position.owned_to === null)
  return (
    <div className="flex flex-col gap-space-md">
      <RecordCard id="servicer-title" icon="support_agent" title="Who services this participant"
        action={onChange === undefined ? undefined : <Button size="sm" icon="swap_horiz" onClick={onChange}>Change servicer</Button>}>
        <DataTable bare caption="Servicer history" columns={SERVICER_COLUMNS} rows={history.data ?? []} rowKey={(entry) => entry.valid_from}
          loading={history.loading} error={tableError(history)} empty={{ title: 'No servicer recorded: servicing applies to end customers.' }} />
      </RecordCard>
      {owned.length > 0 && (
        <RecordCard id="customers-title" icon="people_alt" title="Customers serviced by these positions">
          {owned.map((position) => <PositionCustomers key={position.id} position={position} />)}
        </RecordCard>
      )}
    </div>
  )
}

function Agreements({ detail }: { readonly detail: ParticipantDetail }) {
  const columns: readonly DataTableColumn<ParticipantDetail['agreements'][number]>[] = [
    { key: 'version', header: 'Version', cell: (entry) => <span className="font-semibold">{entry.version.label}</span> },
    { key: 'accepted', header: 'Accepted', cell: (entry) => <span className={`${MONO} whitespace-nowrap`}>{formatDateTime(entry.accepted_at)}</span> },
    { key: 'evidence', header: 'Evidence', cell: (entry) => (entry.evidence === null ? '—' : <span className={MONO}>{entry.evidence.channel} · {entry.evidence.reference}</span>) },
  ]
  return (
    <RecordCard id="agreements-title" icon="description" title="Agreement acceptances">
      <DataTable bare caption="Accepted agreement versions" columns={columns} rows={detail.agreements} rowKey={(entry) => entry.version.id} empty={{ title: 'No agreement accepted.' }} />
    </RecordCard>
  )
}

const CASE_LINK = 'inline-flex items-center min-h-8 max-sm:min-h-11 text-primary hover:underline'

/** Links to the case list, only for the case types the user can read (the list is "not available" otherwise). */
function Cases({ detail }: { readonly detail: ParticipantDetail }) {
  const { can, readOnly } = useSession()
  const caseLink = (type: 'participant' | 'position', id: string) => `/cases?subject_type=${type}&subject_id=${id}`
  const duplicates = can('case.duplicate.read')
  const genealogy = can('case.genealogy.read')
  return (
    <RecordCard id="cases-title" icon="gavel" title="Cases">
      <p className={NOTE}>Duplicate reviews are about the participant; genealogy changes, corrections and transfers are about a position.{!readOnly && can('case.genealogy.create') && ' Start a case from the page header.'}</p>
      {duplicates || genealogy
        ? (
          <ul className="flex flex-col gap-space-xs">
            {duplicates && <li><Link className={CASE_LINK} href={caseLink('participant', detail.id)}>Cases about {detail.external_ref}</Link></li>}
            {genealogy && detail.positions.map((position) => (
              <li key={`${position.id}|${position.owned_from}`}><Link className={CASE_LINK} href={caseLink('position', position.id)}>Cases about position {position.position_ref}</Link></li>
            ))}
          </ul>
        )
        : <p className={NOTE}>Cases are handled by support and compliance; your role cannot open them.</p>}
    </RecordCard>
  )
}

/** ?tab= with the legacy ids resolved; selecting writes the new id. */
function useRecordTab(): { readonly tab: TabId; readonly section: string | null; readonly select: (id: string) => void } {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const { tab, section } = resolveTab(params.get('tab'))
  return { tab, section, select: (id) => router.replace(`${pathname}?tab=${encodeURIComponent(id)}`) }
}

/** Banking, tax, holds and balances stacked, with an index; a legacy ?tab=tax scrolls to its section once. */
function Payouts({ detail, section, balances }: { readonly detail: ParticipantDetail; readonly section: string | null; readonly balances: boolean }) {
  useEffect(() => {
    if (section !== null) document.getElementById(section)?.scrollIntoView?.({ block: 'start' })
  }, [section])
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[10rem_minmax(0,1fr)] gap-space-md items-start">
      <SectionIndex label="Payout sections" items={balances ? PAYOUT_SECTIONS_WITH_BALANCES : PAYOUT_SECTIONS} />
      <div className="flex flex-col gap-space-md min-w-0">
        <section id="payouts-banking" className="scroll-mt-20"><BankingTab detail={detail} /></section>
        <section id="payouts-tax" className="scroll-mt-20"><TaxTab detail={detail} /></section>
        <section id="payouts-holds" className="scroll-mt-20"><HoldsTab detail={detail} /></section>
        {balances && <section id="payouts-balances" className="scroll-mt-20"><BalancesTab detail={detail} /></section>}
      </div>
    </div>
  )
}

/**
 * SC-09 Participant record (FR-PAR-001/005/006, FR-CRM-001; PLAN B2 5): header with the exceptions that need a
 * reader (merged, duplicate review, erased), then five tabs in the URL (?tab=). Contact stays masked unless shown
 * through the audited step-up dialog.
 */
export function ParticipantRecord({ participantId }: { readonly participantId: string }) {
  const { can, readOnly } = useSession()
  const router = useRouter()
  const record = useResource<ParticipantDetail>(`${PARTICIPANTS_PATH}/${participantId}`)
  const { tab, section, select: selectTab } = useRecordTab()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  if (record.error !== null) return <LoadFailure error={record.error} onRetry={record.reload} />
  const detail = record.data
  if (detail === null) return <LoadingState label="Loading the participant" />
  const write = (permission: string) => !readOnly && can(permission)
  const erased = detail.pseudonymised_at != null
  const available = CONTACT_FIELDS.filter((field) => detail.contact_masked?.[field] !== undefined)
  const type = currentType(detail)
  const owned = detail.positions.filter((position) => position.owned_to === null)
  const firstPosition = owned[0]
  const choicesOf = (position: OwnedPosition) => statusChoices(position.status,
    { canManage: write('participant.manage'), canTerminate: write('participant.terminate'), duplicateHold: detail.duplicate_hold })
  const close = () => setDialog(null)
  const changed = () => {
    setDialog(null)
    record.reload()
  }
  const title = detail.display_name ?? detail.external_ref
  // The reference is shown once: as the title when the participant has no name, else in the line under it.
  const facts = [title === detail.external_ref ? null : detail.external_ref, detail.market.code, type === null ? 'No type in force' : typeLabel(type), `enrolled ${formatDateIn(detail.enrolled_at, undefined)}`].filter(Boolean).join(' · ')
  const exceptions = detail.status === 'merged' || detail.duplicate_hold || erased
  const more = [
    ...(detail.positions.length > 0 ? [{ label: 'Qualification history', ariaLabel: 'Qualification history', icon: 'military_tech', onSelect: () => router.push(`/people/${detail.id}/qualification`) }] : []),
  ]
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'People', href: '/people' }, { label: title }]}
        title={title}
        state={exceptions ? (
          <span className="flex flex-wrap items-center gap-space-xs">
            {detail.status === 'merged' && <StatusBadge {...participantBadge(detail.status)} />}
            {detail.duplicate_hold && <StatusBadge state="under_review" label="Duplicate review" />}
            {erased && <StatusBadge state="retired" label="Personal data erased" />}
          </span>
        ) : undefined}
        summary={facts}
        actions={<>
          {can('genealogy.read') && firstPosition !== undefined && <LinkButton icon="account_tree" href={`/genealogy?root=${firstPosition.id}`}>Open in genealogy</LinkButton>}
          {more.length > 0 && <RowMenu label="More about this participant" text="More" icon="more_horiz" items={more} />}
          {write('case.genealogy.create') && <LinkButton variant="primary" icon="rule" data-testid="primary-action" href={owned.length === 1 ? `/cases/genealogy/new?position=${owned[0]!.id}` : '/cases/genealogy/new'}>Start case</LinkButton>}
        </>}
      />
      <div>
        <Tabs label="Participant record" idPrefix={ID_PREFIX} tabs={TABS} selected={tab} onSelect={selectTab} phoneSelect />
        <TabPanel idPrefix={ID_PREFIX} tabId={tab}>
          {tab === 'overview' && (
            <div className="flex flex-col gap-space-md">
              {erased && (
                <Banner tone="info" title="Personal data erased">
                  Erased on {formatDateTime(detail.pseudonymised_at)} at the member’s request. Name, contact and identity document are cleared; positions, results and ledger postings are kept without the name.
                </Banner>
              )}
              <Overview detail={detail} onUnmask={write('participant.unmask') && available.length > 0 && !erased ? () => setDialog({ kind: 'unmask' }) : undefined}
                onRecordEmail={write('participant.manage') && !available.includes('email') && !erased && detail.merged_into === null ? () => setDialog({ kind: 'contact' }) : undefined} />
              {/* Remounted when an e-mail is recorded, so a refused invitation's message does not outlive its cause. */}
              <PortalAccess key={detail.contact_masked?.email ?? 'no-email'} participantId={detail.id} erased={erased} />
            </div>
          )}
          {tab === 'positions' && <Positions detail={detail} choicesOf={choicesOf} onStatus={write('participant.manage') || write('participant.terminate') ? (position) => setDialog({ kind: 'status', position }) : undefined}
            onChangeType={write('participant.manage') && detail.status === 'active' ? () => setDialog({ kind: 'type' }) : undefined} />}
          {/* shortcut: "Change servicer" shows for participants without positions (end customers); the API refuses others with NOT_A_CUSTOMER. Upgrade when the record carries the type flags. */}
          {tab === 'servicing' && <Servicing detail={detail} onChange={write('servicing.manage') && detail.positions.length === 0 ? () => setDialog({ kind: 'servicer' }) : undefined} />}
          {tab === 'payouts' && <Payouts detail={detail} section={section} balances={can('ledger.read')} />}
          {tab === 'history' && (
            <div className="flex flex-col gap-space-md">
              <Agreements detail={detail} />
              <Cases detail={detail} />
            </div>
          )}
        </TabPanel>
      </div>
      {dialog?.kind === 'unmask' && <UnmaskDialog participantId={detail.id} available={available} onClose={close} />}
      {dialog?.kind === 'status' && <StatusDialog position={dialog.position} choices={choicesOf(dialog.position)} onClose={close} onDone={changed} />}
      {dialog?.kind === 'type' && <TypeDialog participantId={detail.id} currentCode={type?.code ?? null} onClose={close} onDone={changed} />}
      {dialog?.kind === 'servicer' && <ServicerDialog customerId={detail.id} onClose={close} onDone={changed} />}
      {dialog?.kind === 'contact' && <ContactEmailDialog participantId={detail.id} onClose={close} onDone={changed} />}
    </>
  )
}
