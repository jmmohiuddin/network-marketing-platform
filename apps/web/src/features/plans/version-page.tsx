'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { useApi } from '../../components/api-provider'
import { Button, LinkButton } from '../../components/button'
import { Select, TextInput } from '../../components/form-field'
import { Disclosure } from '../../components/disclosure'
import { PageHeader } from '../../components/page-header'
import { RowMenu } from '../../components/row-menu'
import { LoadingState } from '../../components/states'
import { StatusBadge } from '../../components/status-badge'
import { TabPanel, Tabs } from '../../components/tabs'
import { useToast } from '../../components/toast'
import { countLabel } from '../../lib/format'
import type { Market } from '../../lib/markets'
import { useSession } from '../../lib/session'
import { LoadFailure, useTabParam } from '../admin/page-states'
import { CompareTab } from './compare-tab'
import { CREDITING_LABELS, effectiveText, simulationPage, STATE_LABELS, versionApi, versionPage } from './format'
import { GoldensTab } from './goldens-tab'
import { GateList, gateSummary, openGates } from './gates'
import { GovernanceBar } from './governance'
import { GuardrailsTab } from './guardrails-tab'
import { useOpenOnHash } from './open-on-hash'
import { RulesTab, type DraftScope } from './rules-tab'
import { RunSimulationDialog, SimulationsTab } from './simulations'
import { TransitionsTab } from './transitions-tab'
import type { CreditingEvent, PlanDetail, PlanSummary, VersionView } from './types'
import { CAPTION, MONO, NOTE, RefusalBanner, ifMatch, reloadedIfStale, usePlanData, type PlanData, type RefusalNames } from './ui'

/** Peer views of the version, in the order a plan admin works: the rules, then what is checked, then what was simulated. */
const TABS = [
  { id: 'rules', label: 'Rules' },
  { id: 'transitions', label: 'Transitions' },
  { id: 'guardrails', label: 'Guardrails' },
  { id: 'goldens', label: 'Golden datasets' },
  { id: 'simulations', label: 'Simulations' },
  { id: 'compare', label: 'Compare' },
] as const
const WIDTH_MIN = 2
const WIDTH_MAX = 20

/** Draft fields saved by PATCH with If-Match: crediting event (required at submit) and placement width (2..20 or none). */
function DraftFields({ scope, onRefused }: { readonly scope: DraftScope; readonly onRefused: (error: unknown) => void }) {
  const api = useApi()
  const toast = useToast()
  const { version } = scope
  const [crediting, setCrediting] = useState<string>(version.crediting_event ?? '')
  const [width, setWidth] = useState(version.placement_width === null ? '' : String(version.placement_width))
  const [widthError, setWidthError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function save(event: FormEvent) {
    event.preventDefault()
    const parsed = width.trim() === '' ? null : Number(width)
    const invalid = parsed !== null && (!Number.isInteger(parsed) || parsed < WIDTH_MIN || parsed > WIDTH_MAX)
    setWidthError(invalid ? `Enter a whole number from ${WIDTH_MIN} to ${WIDTH_MAX}, or leave it empty.` : null)
    if (invalid) return
    setBusy(true)
    onRefused(null)
    try {
      await api.patch(versionApi(scope.plan.id, version.version), { crediting_event: crediting === '' ? null : (crediting as CreditingEvent), placement_width: parsed }, { headers: ifMatch(version) })
      toast({ message: 'Draft fields saved.' })
      scope.reload()
    } catch (error) {
      onRefused(reloadedIfStale(error, scope.reload))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="flex flex-col gap-space-sm" onSubmit={save} noValidate aria-label="Draft fields">
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-space-sm items-end">
        <Select label="Crediting event" value={crediting} placeholder="Choose when an order counts" options={Object.entries(CREDITING_LABELS).map(([value, label]) => ({ value, label }))} onChange={(event) => setCrediting(event.target.value)} />
        <TextInput label="Placement width" optional inputMode="numeric" value={width} error={widthError} helper="Legs per position for automatic placement." onChange={(event) => setWidth(event.target.value)} />
        <Button type="submit" icon="save" loading={busy}>Save draft fields</Button>
      </div>
    </form>
  )
}

function Fact({ label, children }: { readonly label: string; readonly children: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <dt className={CAPTION}>{label}:</dt>
      <dd className={`px-2 py-0.5 rounded bg-surface-container text-on-surface-variant ${MONO}`}>{children}</dd>
    </div>
  )
}

/**
 * The fields set once per version (crediting event, placement width) plus effective date and engine. Closed behind one
 * line of facts; open when the crediting event is missing and the user can set it (a gate needs it).
 */
function DraftFieldsSection({ scope, plan, markets, onRefused }: { readonly scope: DraftScope; readonly plan: PlanSummary; readonly markets: readonly Market[] | null; readonly onRefused: (error: unknown) => void }) {
  const { version } = scope
  const effective = version.effective_from === null ? 'Not scheduled' : effectiveText(version.effective_from, plan.calendars, markets)
  const crediting = version.crediting_event === null ? 'Not set' : CREDITING_LABELS[version.crediting_event]
  const width = version.placement_width === null ? 'Not set' : String(version.placement_width)
  return (
    <section id="draft-fields-section" aria-label="Version fields" data-testid="card">
      <Disclosure id="draft-fields" summary="Draft fields" defaultOpen={scope.canEdit && version.crediting_event === null}
        meta={<span className="max-sm:hidden">Effective from {effective} · Crediting event {crediting} · Placement width {width} · Engine {version.engine_version}</span>}>
        <div className="flex flex-col gap-space-sm">
          <dl className="flex flex-wrap items-center gap-x-space-md gap-y-space-xs">
            <Fact label="Effective from">{effective}</Fact>
            {!scope.canEdit && <Fact label="Crediting event">{crediting}</Fact>}
            {!scope.canEdit && <Fact label="Placement width">{width}</Fact>}
            <Fact label="Engine">{version.engine_version}</Fact>
          </dl>
          {scope.canEdit && <DraftFields key={version.revision} scope={scope} onRefused={onRefused} />}
          {version.state !== 'draft' && version.justification !== null && <p className={NOTE}>Justification: {version.justification}</p>}
        </div>
      </Disclosure>
    </section>
  )
}

/** What the page's one summary line says: the checks still open on a draft, else who acts next. */
function summaryOf(version: VersionView): string | undefined {
  switch (version.state) {
    case 'draft': return openGates(version).length > 0 ? `${gateSummary(version)} before this version can be submitted.` : 'All checks pass. Submit it for review.'
    case 'in_review': return 'In review: a compliance officer who did not write it decides it.'
    case 'approved': return 'Approved: a second approver schedules it.'
    default: return undefined
  }
}

/** SC-04 plan version: header, the one list of checks, draft fields, tabs and the governance bar. */
export function VersionPage({ planId, version: number }: { readonly planId: string; readonly version: number }) {
  const data = usePlanData(planId, number)
  const { plan, version } = data
  if (plan.error !== null || version.error !== null) {
    const error = plan.error ?? version.error
    return <LoadFailure error={error} onRetry={() => { plan.reload(); version.reload() }} />
  }
  if (plan.data === null || version.data === null) return <LoadingState label="Loading the plan version" />
  return <VersionScreen plan={plan.data} version={version.data} data={data} />
}

function VersionScreen({ plan, version, data }: { readonly plan: PlanDetail; readonly version: VersionView; readonly data: PlanData }) {
  const router = useRouter()
  const { can, readOnly } = useSession()
  const [refusal, setRefusal] = useState<unknown>(null)
  const [simulating, setSimulating] = useState(false)
  useOpenOnHash()
  const reload = () => {
    data.version.reload()
    data.plan.reload()
  }
  const scope: DraftScope = { plan, version, canEdit: version.state === 'draft' && can('plan.edit') && !readOnly, reload }
  const names: RefusalNames = {
    calendar: (id) => plan.calendars.find((c) => c.id === id)?.name ?? 'a plan calendar',
    market: (id) => plan.markets.find((m) => m.id === id)?.code ?? 'a plan market',
  }
  const canSimulate = can('plan.simulate') && can('period.read') && !readOnly
  const failing = version.goldens.filter((golden) => golden.last_result?.status === 'fail').length
  const tabs = [
    { id: 'rules', label: 'Rules', count: version.rules.length },
    { id: 'transitions', label: 'Transitions', count: version.transitions.length },
    { id: 'guardrails', label: 'Guardrails', ...(version.guardrails.outstanding.length > 0 ? { count: version.guardrails.outstanding.length, countLabel: 'open', tone: 'attention' as const } : {}) },
    { id: 'goldens', label: 'Golden datasets', ...(failing > 0 ? { count: failing, countLabel: 'failing', tone: 'attention' as const } : version.goldens.length > 0 ? { count: version.goldens.length } : {}) },
    { id: 'simulations', label: 'Simulations', count: version.simulations.length },
    { id: 'compare', label: 'Compare' },
  ]
  const [tab, selectTab] = useTabParam(tabs)
  const base = versionPage(plan.id, version.version)
  return (
    <div className="flex flex-col gap-space-md pb-24">
      <PageHeader
        breadcrumbs={[{ label: 'Plans', href: '/plans' }, { label: plan.name }, { label: `Version ${version.version}` }]}
        title={plan.name}
        state={<StatusBadge state={version.state} label={STATE_LABELS[version.state]} />}
        summary={summaryOf(version)}
        meta={<>
          <span>Version {version.version}</span>
          <span>{plan.markets.map((m) => m.code).join(', ')}</span>
          <span>{plan.calendars.map((c) => c.name).join(', ')}</span>
        </>}
        actions={(
          <>
            <LinkButton className="max-sm:hidden" href={`${base}/caps`} icon="tune">Caps and pools</LinkButton>
            <LinkButton className="max-sm:hidden" href={`${base}/change`} icon="timeline">Change workflow</LinkButton>
            <span className="sm:hidden">
              <RowMenu label="More actions for this version" text="More" items={[
                { label: 'Caps and pools', ariaLabel: 'Open caps and pools', icon: 'tune', onSelect: () => router.push(`${base}/caps`) },
                { label: 'Change workflow', ariaLabel: 'Open the change workflow', icon: 'timeline', onSelect: () => router.push(`${base}/change`) },
              ]} />
            </span>
            {canSimulate && <Button variant="primary" icon="play_arrow" data-testid="primary-action" onClick={() => setSimulating(true)}>Run simulation</Button>}
          </>
        )}
      />
      {refusal !== null && <RefusalBanner error={refusal} names={names} />}
      <GateList version={version} planId={plan.id} canEdit={scope.canEdit} />
      <DraftFieldsSection scope={scope} plan={plan} markets={data.markets.data} onRefused={setRefusal} />
      <div>
        <Tabs label="Plan version views" idPrefix="version" tabs={tabs} selected={tab} onSelect={selectTab} phoneSelect />
        <TabPanel idPrefix="version" tabId={tab}>
          {tab === 'rules' && <RulesTab scope={scope} />}
          {tab === 'transitions' && <TransitionsTab scope={scope} />}
          {tab === 'compare' && <CompareTab plan={plan} version={version.version} />}
          {tab === 'guardrails' && <GuardrailsTab scope={scope} />}
          {tab === 'goldens' && <GoldensTab scope={scope} data={data} canSimulate={can('plan.simulate') && !readOnly} />}
          {tab === 'simulations' && <SimulationsTab plan={plan} version={version} markets={data.markets.data} />}
        </TabPanel>
      </div>
      <GovernanceBar scope={scope} names={names} markets={data.markets.data} onRefused={setRefusal} />
      {simulating && (
        <RunSimulationDialog plan={plan} versionId={version.id} onClose={() => setSimulating(false)}
          onCreated={(simulation) => router.push(simulationPage(plan.id, version.version, simulation.id))} />
      )}
    </div>
  )
}
