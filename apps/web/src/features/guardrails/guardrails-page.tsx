'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useApi } from '../../components/api-provider'
import { Banner } from '../../components/banner'
import { Button, FOCUS_RING } from '../../components/button'
import { DataTable, type DataTableColumn } from '../../components/data-table'
import { Drawer } from '../../components/drawer'
import { FileDropZone } from '../../components/file-drop-zone'
import { FiltersBar, type FilterChip } from '../../components/filters-bar'
import { Select } from '../../components/form-field'
import { PageHeader } from '../../components/page-header'
import { LoadingState } from '../../components/states'
import { StatusBadge } from '../../components/status-badge'
import { useToast } from '../../components/toast'
import { newIdempotencyKey } from '../../lib/api'
import { useCursorPages } from '../../lib/cursor-pages'
import { formatDateTime } from '../../lib/format'
import { MARKETS_PATH, type Market } from '../../lib/markets'
import { errorMessage } from '../../lib/messages'
import { useSession } from '../../lib/session'
import { useResource } from '../../lib/use-resource'
import { TextAreaField } from '../admin/form-dialog'
import { isUuid } from '../admin/format'
import { LoadFailure } from '../admin/page-states'
import { tableError } from '../admin/resource'
import { withApprovers } from '../admin/settings/labels'
import { extensionsOf } from '../markets/format'
import { DocumentLink } from '../markets/gate-inspector'
import { useEvidenceFile } from '../markets/evidence-forms'
import type { DocumentLimits } from '../markets/types'
import { PLANS_PATH, STATE_LABELS, versionPage } from '../plans/format'
import { basisLabel, needsReview, resolutionText } from '../plans/guardrails-tab'
import type { Decision, PlanSummary } from '../plans/types'

const DECISIONS_PATH = '/v1/guardrail-decisions'
const JUSTIFICATION_MIN = 20
const JUSTIFICATION_MAX = 2000
const JUSTIFICATION_ID = 'override-justification'
const COMPLIANCE = 'Compliance officer'
const CAPTION = 'font-caption text-caption uppercase tracking-wider text-on-surface-variant font-semibold'

const OUTCOMES = [{ value: 'blocked', label: 'Blocked' }, { value: 'warned', label: 'Warned' }, { value: 'reported', label: 'Reported' }]
const KINDS = [{ value: 'evaluation', label: 'Evaluations' }, { value: 'acknowledgement', label: 'Acknowledgements' }, { value: 'override', label: 'Overrides' }]
const FILTER_KEYS = ['outcome', 'kind', 'pack', 'version'] as const
type FilterKey = (typeof FILTER_KEYS)[number]
type Filters = Readonly<Record<FilterKey, string>>

interface Counts { readonly blocked: number; readonly warned: number; readonly reported: number; readonly overridden: number }

/** Filters and the inspected decision live in the URL (UI_UX 4.7). */
function useUrlState(): { filters: Filters; decision: string | null; set: (changes: Readonly<Record<string, string | null>>) => void } {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const filters = Object.fromEntries(FILTER_KEYS.map((key) => [key, params.get(key) ?? ''])) as Filters
  const set = (changes: Readonly<Record<string, string | null>>) => {
    const next = new URLSearchParams(params.toString())
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === '') next.delete(key)
      else next.set(key, value)
    }
    const search = next.toString()
    router.replace(search === '' ? pathname : `${pathname}?${search}`)
  }
  // Only an id goes into the API path: anything else (dot segments, '?') would reach another endpoint.
  const decision = params.get('decision')
  return { filters, decision: decision !== null && isUuid(decision) ? decision : null, set }
}

/** True when an override may be approved (FR-CPL-008): a warned or blocked evaluation of an overridable rule, or one in compliance review (D-B4-21 b). */
export function overridable(d: Decision): boolean {
  return d.kind === 'evaluation' && d.outcome !== 'reported' && (d.rule.overridable || needsReview(d)) && d.override === null
}

/** Inline override approval inside the inspector (one dialog at a time): justification, optional evidence, step-up. */
function OverrideForm({ decision, onDone }: { readonly decision: Decision; readonly onDone: () => void }) {
  const api = useApi()
  const toast = useToast()
  const limits = useResource<DocumentLimits>('/v1/documents/limits')
  const evidence = useEvidenceFile()
  const [justification, setJustification] = useState('')
  const [key, setKey] = useState(newIdempotencyKey)
  const [error, setError] = useState<string | null>(null)
  const [failure, setFailure] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault()
    const length = justification.trim().length
    const problem = length < JUSTIFICATION_MIN ? `Write at least ${JUSTIFICATION_MIN} characters on why the override is justified.` : null
    setError(problem)
    if (problem !== null) return
    setBusy(true)
    setFailure(null)
    try {
      const document = evidence.file === null ? null : await evidence.upload(api)
      await api.post(`${DECISIONS_PATH}/${decision.id}/override`, { justification: justification.trim(), ...(document === null ? {} : { evidence_document_id: document.id }) }, { idempotencyKey: key })
      toast({ message: `Override of ${decision.rule.id} approved.` })
      onDone()
    } catch (refusal) {
      setFailure(withApprovers(refusal, COMPLIANCE))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="flex flex-col gap-space-sm p-space-sm rounded bg-surface-container-low" onSubmit={submit} onChange={() => setKey(newIdempotencyKey())} noValidate aria-label="Approve override">
      <span className={CAPTION}>Approve override</span>
      <p className="font-caption text-caption text-on-surface-variant">The rule stays in the plan; the override is logged with your justification. You may be asked for a code from your authenticator app.</p>
      {failure !== null && <Banner tone="danger">{errorMessage(failure)}</Banner>}
      <TextAreaField id={JUSTIFICATION_ID} label="Justification" value={justification} error={error} maxLength={JUSTIFICATION_MAX}
        helper={`${JUSTIFICATION_MIN} to ${JUSTIFICATION_MAX} characters.`} onChange={setJustification} />
      {limits.data !== null && (
        <FileDropZone label="Evidence" optional extensions={extensionsOf(limits.data.types)} maxBytes={limits.data.max_file_bytes}
          onFiles={(files) => {
            evidence.choose(files)
            setKey(newIdempotencyKey())
          }} />
      )}
      {limits.error !== null && <p className="font-caption text-caption text-error">Evidence upload is not available right now. {errorMessage(limits.error)}</p>}
      <Button type="submit" variant="primary" icon="gavel" className="self-end" loading={busy}>Approve override</Button>
    </form>
  )
}

function Section({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <section className="flex flex-col gap-space-xxs" aria-label={title}>
      <h3 className={CAPTION}>{title}</h3>
      <div className="p-space-sm bg-surface-container-low rounded flex flex-col gap-space-xs">{children}</div>
    </section>
  )
}

/** sc_11 decision inspector: target, rule and basis, explanation, acknowledgement and override, and the override form. */
function Inspector({ id, onClose, onChanged }: { readonly id: string; readonly onClose: () => void; readonly onChanged: () => void }) {
  const { can, readOnly } = useSession()
  const decision = useResource<Decision>(`${DECISIONS_PATH}/${id}`)
  const d = decision.data
  return (
    <Drawer open onClose={onClose} title={d === null ? 'Guardrail decision' : `${d.rule.id}: ${d.rule.title}`} description={d === null ? undefined : `Decided ${formatDateTime(d.decided_at)}`} icon="gavel">
      {decision.loading && <LoadingState label="Loading the decision" />}
      {decision.error !== null && <LoadFailure error={decision.error} onRetry={decision.reload} section />}
      {d !== null && (
        <>
          <div className="flex flex-wrap items-center gap-space-xs"><StatusBadge state={d.outcome} /><span className="font-caption text-caption text-secondary">{d.kind === 'evaluation' ? 'Evaluation' : d.kind === 'override' ? 'Override' : 'Acknowledgement'}</span></div>
          <Section title="Target">
            <Link className="font-body-sm text-body-sm font-semibold text-primary hover:underline" href={versionPage(d.plan.id, d.version.version)}>{d.plan.name}, version {d.version.version} ({STATE_LABELS[d.version.state]})</Link>
            <p className="font-body-sm text-body-sm text-on-surface-variant">Rules matched: <span className="font-data-mono-sm text-data-mono-sm">{d.detail.rule_keys.join(', ')}</span></p>
          </Section>
          <Section title="Rule and basis">
            <p className="font-body-sm text-body-sm text-on-surface">{d.rule.basis}</p>
            <p className="font-caption text-caption text-on-surface-variant">Basis status: {basisLabel(d.rule.basis_status)} · Market pack: {d.rule.market_pack} · {d.rule.overridable ? 'Can be overridden' : needsReview(d) ? 'Overridable only through compliance review' : 'Cannot be overridden'}{d.rule.mandatory ? ' · Mandatory' : ''}</p>
            {d.rule.source_ref !== null && <p className="font-caption text-caption text-on-surface-variant">Source reference: {d.rule.source_ref}</p>}
          </Section>
          <Section title="Explanation">
            <p className="font-body-sm text-body-sm text-on-surface">{d.detail.explanation}</p>
            {d.detail.opaque && <p className="font-caption text-caption text-on-surface-variant">An expression or module hides what the rule pays on, so it is routed to compliance review.</p>}
          </Section>
          <Section title="Acknowledgement and override">
            <p className="font-body-sm text-body-sm text-on-surface">{resolutionText(d)}</p>
            {d.override !== null && (
              <>
                <p className="font-body-sm text-body-sm text-on-surface-variant">Justification: {d.override.justification}</p>
                {d.override.evidence_document_id !== null && (
                  <DocumentLink className="font-data-mono-sm text-data-mono-sm text-primary underline" document={{ id: d.override.evidence_document_id, file_name: null }} fallback="Evidence document" />
                )}
              </>
            )}
            <p className="font-caption text-caption text-on-surface-variant">Evaluated for {d.decided_by.display_name ?? 'another user'}&apos;s change on {formatDateTime(d.decided_at)}.</p>
          </Section>
          {can('override.approve') && !readOnly && overridable(d) && (
            <OverrideForm decision={d} onDone={() => {
              decision.reload()
              onChanged()
            }} />
          )}
        </>
      )}
    </Drawer>
  )
}

const columns = (inspect: (id: string) => void): readonly DataTableColumn<Decision>[] => [
  {
    // The rule, and right under it what resolves the decision (the action the page exists for), instead of column 6 of 7.
    key: 'rule', header: 'Rule and status', cell: (d) => (
      <span className="flex flex-col">
        <span className="font-data-mono-sm text-data-mono-sm font-semibold text-primary">{d.rule.id}</span>
        {d.kind === 'evaluation' && <span className="font-body-sm text-body-sm text-on-surface font-normal">{resolutionText(d)}</span>}
        <span className="font-caption text-caption text-on-surface-variant font-normal">{basisLabel(d.rule.basis_status)} · {d.rule.market_pack}</span>
      </span>
    ),
  },
  {
    key: 'target', header: 'Target', cell: (d) => (
      <span className="flex flex-col"><span className="font-semibold text-on-surface">{d.plan.name}, version {d.version.version}</span><span className="font-data-mono-sm text-caption text-on-surface-variant">{d.detail.rule_keys.join(', ')}</span></span>
    ),
  },
  { key: 'check', header: 'Check', cell: (d) => <span className="flex flex-col"><span className="font-medium">{d.rule.title}</span><span className="text-on-surface-variant text-caption line-clamp-2">{d.detail.explanation}</span></span> },
  { key: 'outcome', header: 'Outcome', cell: (d) => <span className="flex flex-col items-start gap-1"><StatusBadge state={d.outcome} /><span className="font-caption text-caption text-secondary">{KINDS.find((k) => k.value === d.kind)?.label.replace(/s$/, '')}</span></span> },
  { key: 'actions', header: 'Actions', align: 'end', phone: 'footer', cell: (d) => <Button size="sm" aria-label={`Inspect ${d.rule.id} decision of ${d.plan.name} version ${d.version.version}`} onClick={() => inspect(d.id)}>Inspect</Button> },
]

/** The outcomes in the order of what needs a person first. */
const OUTCOME_ORDER: Readonly<Record<string, number>> = { blocked: 0, warned: 1, reported: 2 }

/**
 * The four counts as the filters they stand for: choosing "Blocked 1" shows the blocked decisions (the outcome in the
 * URL), "Overridden" the overrides (the kind). The API counts what matches the filters, so while an outcome or kind is
 * chosen only the chosen chip keeps its number: the others would read 0 by construction.
 */
function OutcomeChips({ filters, counts, onChange }: { readonly filters: Filters; readonly counts: Counts | null; readonly onChange: (changes: Readonly<Record<string, string | null>>) => void }) {
  const narrowed = filters.outcome !== '' || filters.kind === 'override'
  const chips = [
    { id: 'blocked', label: 'Blocked', count: counts?.blocked, active: filters.outcome === 'blocked', on: { outcome: 'blocked', kind: null } },
    { id: 'warned', label: 'Warned', count: counts?.warned, active: filters.outcome === 'warned', on: { outcome: 'warned', kind: null } },
    { id: 'reported', label: 'Reported', count: counts?.reported, active: filters.outcome === 'reported', on: { outcome: 'reported', kind: null } },
    { id: 'overridden', label: 'Overridden', count: counts?.overridden, active: filters.kind === 'override', on: { outcome: null, kind: 'override' } },
  ]
  const chip = (active: boolean) => `inline-flex items-center gap-space-xs min-h-9 px-space-sm rounded-full font-body-sm text-body-sm ${FOCUS_RING} ${active ? 'bg-primary text-on-primary font-semibold' : 'bg-surface-container-high text-on-surface hover:bg-surface-container'}`
  return (
    <div role="group" aria-label="Filter by outcome" className="flex flex-wrap items-center gap-space-xs">
      <button type="button" className={chip(!narrowed)} aria-pressed={!narrowed} onClick={() => onChange({ outcome: null, kind: null })}>All</button>
      {chips.map((item) => (
        <button key={item.id} type="button" className={chip(item.active)} aria-pressed={item.active} onClick={() => onChange(item.active ? { outcome: null, kind: null } : item.on)}>
          {item.label}
          {item.count !== undefined && (!narrowed || item.active) && <>{' '}<span className="tabular-nums">{item.count}</span></>}
        </button>
      ))}
    </div>
  )
}

/** SC-11 guardrails and overrides log (FR-CPL-007/008): counts, filters, decisions, inspector with override approval. */
export function GuardrailsPage() {
  const { can } = useSession()
  const { filters, decision, set } = useUrlState()
  const markets = useResource<readonly Market[]>(MARKETS_PATH)
  const plans = useResource<readonly PlanSummary[]>(can('plan.read') ? PLANS_PATH : null, { limit: 200 })
  const pages = useCursorPages()
  const packs = [...new Set((markets.data ?? []).map((m) => m.market_pack))].sort()
  const versions = (plans.data ?? []).flatMap((p) => [p.current_version, p.authoring_version].flatMap((v) => (v === null ? [] : [{ value: v.id, label: `${p.name}, version ${v.version}` }])))
  const query = { outcome: filters.outcome || undefined, kind: filters.kind || undefined, market_pack: filters.pack || undefined, plan_version_id: filters.version || undefined }
  const list = useResource<readonly Decision[]>(DECISIONS_PATH, { ...query, cursor: pages.cursor })
  const next = typeof list.meta.next_cursor === 'string' ? list.meta.next_cursor : null
  const counts = (list.meta.counts ?? null) as Counts | null
  const filtered = Object.values(query).some((value) => value !== undefined)
  // A filter change starts again at the first page.
  const setFilters = (changes: Readonly<Record<string, string | null>>) => {
    pages.reset()
    set(changes)
  }
  const labelOf: Readonly<Record<FilterKey, (value: string) => string>> = {
    outcome: (v) => `Outcome: ${OUTCOMES.find((o) => o.value === v)?.label ?? v}`,
    kind: (v) => `Kind: ${KINDS.find((k) => k.value === v)?.label ?? v}`,
    pack: (v) => `Market pack: ${v}`,
    version: (v) => `Plan version: ${versions.find((o) => o.value === v)?.label ?? 'chosen version'}`,
  }
  const chips: FilterChip[] = FILTER_KEYS.filter((key) => filters[key] !== '').map((key) => ({ key, label: labelOf[key](filters[key]), onRemove: () => setFilters({ [key]: null }) }))
  const select = (key: FilterKey, label: string, all: string, options: readonly { value: string; label: string }[]) => (
    <Select label={label} value={filters[key]} options={[{ value: '', label: all }, ...options]} onChange={(event) => setFilters({ [key]: event.target.value })} />
  )
  // Blocked first on the page, then warned: what needs a person leads (a stable sort, so the API's order holds within each outcome).
  const rows = [...(list.data ?? [])].sort((a, b) => (OUTCOME_ORDER[a.outcome] ?? 3) - (OUTCOME_ORDER[b.outcome] ?? 3))
  return (
    <>
      <PageHeader title="Guardrails" summary="Guardrail decisions on plan versions: what each rule matched, and the acknowledgements and overrides that resolved them." />
      <OutcomeChips filters={filters} counts={counts} onChange={setFilters} />
      <FiltersBar label="Filter guardrail decisions" collapseOnPhone chips={chips} onClear={() => setFilters(Object.fromEntries(FILTER_KEYS.map((key) => [key, null])))}>
        {select('kind', 'Kind', 'All kinds', KINDS)}
        {select('pack', 'Market pack', 'All market packs', packs.map((p) => ({ value: p, label: p })))}
        {can('plan.read') && select('version', 'Plan version', 'All plan versions', versions)}
      </FiltersBar>
      <DataTable caption="Guardrail decisions" columns={columns((id) => set({ decision: id }))} rows={rows} rowKey={(d) => d.id} loading={list.loading} error={tableError(list)}
        empty={filtered
          ? { title: 'No decision matches these filters', description: 'Clear a filter to see more decisions.', icon: 'filter_alt_off' }
          : { title: 'No guardrail decision yet', description: 'A decision is recorded each time a plan rule is saved and checked against the market pack’s rules; blocked and warned ones wait here for an acknowledgement or an override.', icon: 'policy' }}
        pagination={{ hasPrevious: pages.hasPrevious, hasNext: next !== null, onPrevious: pages.previous, onNext: () => next !== null && pages.next(next) }} />
      {decision !== null && <Inspector id={decision} onClose={() => set({ decision: null })} onChanged={list.reload} />}
    </>
  )
}
