'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { useApi } from '../../components/api-provider'
import { Banner } from '../../components/banner'
import { Button, LinkButton } from '../../components/button'
import { Disclosure } from '../../components/disclosure'
import { Drawer } from '../../components/drawer'
import { ErrorSummary, type SummaryItem } from '../../components/error-summary'
import { FieldError, FormField, Select, TextInput, TEXTAREA_CLASS } from '../../components/form-field'
import { ConfirmDialog } from '../../components/modal'
import { RowMenu } from '../../components/row-menu'
import { SectionIndex, type SectionIndexItem } from '../../components/section-index'
import { useToast } from '../../components/toast'
import { ApiError, isApiError } from '../../lib/api'
import { countLabel } from '../../lib/format'
import { errorMessage, fieldErrors } from '../../lib/messages'
import { CODE_BLOCK } from '../admin/ui'
import { isBonus, kindGroups, kindLabel, passBadge, PASSES, REVERSAL_LABELS, RULE_KINDS, versionApi, versionPage } from './format'
import { openTarget, useOpenOnHash } from './open-on-hash'
import type { PlanSummary, Rule, VersionView } from './types'
import { CARD, H2, ifMatch, MONO, NOTE, RefusalBanner, reloadedIfStale } from './ui'

const RULE_KEY = /^[a-z][a-z0-9_]{0,63}$/
/** Caps and pools are edited with their own forms on SC-05. */
const STRUCTURED_KINDS = new Set(['cap', 'pay.pool'])
const ORDINAL_LIMIT = 1000

export interface DraftScope {
  readonly plan: PlanSummary
  readonly version: VersionView
  /** draft, plan.edit, not a support session. */
  readonly canEdit: boolean
  readonly reload: () => void
}

const capsPage = (scope: DraftScope) => `${versionPage(scope.plan.id, scope.version.version)}/caps`

interface RuleForm {
  readonly key: string
  readonly kind: string
  readonly params: string
  readonly reversal: string
  readonly calendar: string
  readonly ordinal: string
}

const formOf = (rule: Rule | null): RuleForm => ({
  key: rule?.rule_key ?? '',
  kind: rule?.kind ?? '',
  params: JSON.stringify(rule?.params ?? {}, null, 2),
  reversal: rule?.reversal_policy ?? '',
  calendar: rule?.calendar_id ?? '',
  ordinal: String(rule?.ordinal ?? 0),
})

/** The key of a rule, cap or pool: the pattern, and on create a key no rule of the draft has (PUT …/rules/:key replaces that rule). */
export function ruleKeyIssue(key: string, rules: readonly Rule[], creating: boolean): string | null {
  if (!RULE_KEY.test(key)) return 'Use 1 to 64 lower-case letters, digits or underscores, starting with a letter.'
  return creating && rules.some((r) => r.rule_key === key) ? `A rule named ${key} already exists; edit it instead.` : null
}

/** Client checks before PUT …/rules/:ruleKey; the engine validates the parameters on the server. */
function ruleFormIssues(form: RuleForm, rules: readonly Rule[], creating: boolean): { issues: Record<string, string>; params: unknown } {
  const issues: Record<string, string> = {}
  const keyIssue = ruleKeyIssue(form.key, rules, creating)
  if (keyIssue !== null) issues.key = keyIssue
  if (form.kind === '') issues.kind = 'Choose the rule kind.'
  const ordinal = Number(form.ordinal)
  if (!Number.isInteger(ordinal) || Math.abs(ordinal) > ORDINAL_LIMIT) issues.ordinal = `Enter a whole number from -${ORDINAL_LIMIT} to ${ORDINAL_LIMIT}.`
  let params: unknown = null
  try {
    params = JSON.parse(form.params)
    if (typeof params !== 'object' || params === null || Array.isArray(params)) issues.params = 'The parameters are one JSON object: { … }.'
  } catch {
    issues.params = 'The parameters are not valid JSON.'
  }
  return { issues, params }
}

/** RULE_INVALID details as "path: message" lines (per-path server errors). */
const ruleIssues = (error: unknown): readonly { path: string; message: string }[] =>
  error instanceof ApiError && error.code === 'RULE_INVALID' ? ((error.details as { errors?: { path: string; message: string }[] } | null)?.errors ?? []) : []

/**
 * The rule editor drawer: key, kind, parameters, reversal policy, calendar, ordinal; saved by PUT with If-Match.
 * shortcut: JSON params textarea with per-path server errors for kinds other than caps and pools; structured forms per kind when plan admins ask.
 */
function RuleDrawer({ scope, rule, onClose }: { readonly scope: DraftScope; readonly rule: Rule | null; readonly onClose: () => void }) {
  const api = useApi()
  const toast = useToast()
  const [form, setForm] = useState<RuleForm>(() => formOf(rule))
  const [issues, setIssues] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const set = (field: keyof RuleForm) => (value: string) => setForm({ ...form, [field]: value })
  const kinds = RULE_KINDS.filter((kind) => !STRUCTURED_KINDS.has(kind) || kind === rule?.kind)
  // Calendar and ordinal are set once and rarely: tucked away, but open when this rule uses them or one has an error.
  const advancedOpen = issues.ordinal !== undefined || (rule !== null && (rule.ordinal !== 0 || rule.calendar_id !== null))
  function formatJson() {
    try {
      const parsed: unknown = JSON.parse(form.params)
      setForm({ ...form, params: JSON.stringify(parsed, null, 2) })
      setIssues({ ...issues, params: '' })
    } catch {
      setIssues({ ...issues, params: 'The parameters are not valid JSON.' })
    }
  }
  async function save(event: FormEvent) {
    event.preventDefault()
    const checked = ruleFormIssues(form, scope.version.rules, rule === null)
    setIssues(checked.issues)
    setFailure(null)
    if (Object.keys(checked.issues).length > 0) return
    setBusy(true)
    try {
      const body = {
        kind: form.kind, params: checked.params, ordinal: Number(form.ordinal),
        reversal_policy: isBonus(form.kind) && form.reversal !== '' ? form.reversal : null,
        calendar_id: form.calendar === '' ? null : form.calendar,
      }
      const { data } = await api.put<{ guardrails: { new_decisions: readonly unknown[] } }>(`${versionApi(scope.plan.id, scope.version.version)}/rules/${form.key}`, body, { headers: ifMatch(scope.version) })
      const decisions = data.guardrails.new_decisions.length
      toast({ message: decisions === 0 ? `Rule ${form.key} saved.` : `Rule ${form.key} saved. ${countLabel(decisions, 'new guardrail decision')}: see the Guardrails tab.`, tone: decisions === 0 ? 'success' : 'info' })
      onClose()
      scope.reload()
    } catch (error) {
      setIssues(fieldErrors(error))
      setFailure(reloadedIfStale(error, scope.reload))
      setBusy(false)
    }
  }
  const pathIssues = ruleIssues(failure)
  const summary: SummaryItem[] = Object.entries(issues).map(([field, message]) => ({ fieldId: `rule-${field}`, message }))
  const structured = STRUCTURED_KINDS.has(form.kind)
  return (
    <Drawer open onClose={busy ? () => undefined : onClose} title={rule === null ? 'Add rule' : `Edit rule ${rule.rule_key}`} description={rule === null ? undefined : kindLabel(rule.kind)} icon="rule" width="lg">
      <form className="flex flex-col gap-space-md" onSubmit={save} noValidate>
        <ErrorSummary items={summary} />
        {failure !== null && pathIssues.length === 0 && <RefusalBanner error={failure} title={isApiError(failure, 'GUARDRAIL_BLOCKED') ? 'The rule was not saved' : undefined} />}
        <TextInput id="rule-key" label="Rule key" value={form.key} readOnly={rule !== null} error={issues.key} helper="Lower-case letters, digits and underscores; other rules refer to it." onChange={(event) => set('key')(event.target.value)} />
        <Select id="rule-kind" label="Kind" value={form.kind} placeholder="Choose a kind" error={issues.kind} groups={kindGroups(kinds)} onChange={(event) => set('kind')(event.target.value)} />
        {structured
          ? <Banner tone="info" action={<LinkButton href={capsPage(scope)} icon="tune">Open caps and pools</LinkButton>}>Caps and pools have their own form with scope, method and priority order.</Banner>
          : (
            <div className="flex flex-col gap-space-xs">
              <FormField id="rule-params" label="Parameters (JSON)" error={issues.params === '' ? null : issues.params} helper="Amounts are minor units in strings. The engine's parameters for this kind, without key and kind.">
                {(control) => (
                  <textarea {...control} className={`${TEXTAREA_CLASS} min-h-60 font-data-mono-sm text-data-mono-sm`} spellCheck={false} value={form.params} onChange={(event) => set('params')(event.target.value)} />
                )}
              </FormField>
              <div><Button size="sm" icon="data_object" onClick={formatJson}>Format JSON</Button></div>
            </div>
          )}
        {pathIssues.length > 0 && (
          <div role="alert" className="flex flex-col gap-space-xxs">
            <p className="font-body-sm text-body-sm text-on-surface font-semibold">{errorMessage(failure)}</p>
            {pathIssues.map((issue) => <FieldError key={`${issue.path}-${issue.message}`} message={issue.path === '' ? issue.message : `${issue.path}: ${issue.message}`} />)}
          </div>
        )}
        {isBonus(form.kind) && (
          <Select id="rule-reversal" label="Reversal policy" value={form.reversal} placeholder="Choose how refunds reverse it"
            options={Object.entries(REVERSAL_LABELS).map(([value, label]) => ({ value, label }))} onChange={(event) => set('reversal')(event.target.value)} />
        )}
        <Disclosure key={advancedOpen ? 'advanced-open' : 'advanced'} summary="Advanced" meta="Calendar and ordinal" defaultOpen={advancedOpen}>
          <div className="flex flex-col gap-space-md">
            <Select id="rule-calendar" label="Calendar" value={form.calendar} helper="A rule scoped to one calendar runs only in that calendar's runs."
              options={[{ value: '', label: 'Every plan calendar' }, ...scope.plan.calendars.map((c) => ({ value: c.id, label: `${c.name} (${c.market_code})` }))]} onChange={(event) => set('calendar')(event.target.value)} />
            <TextInput id="rule-ordinal" label="Ordinal" inputMode="numeric" value={form.ordinal} error={issues.ordinal} helper="Order among rules of the same pass; overlapping caps need different ordinals." onChange={(event) => set('ordinal')(event.target.value)} />
          </div>
        </Disclosure>
        <div className="sticky bottom-0 -mx-space-md -mb-space-md px-space-md py-space-sm bg-surface-container-lowest flex flex-wrap justify-end gap-space-sm border-t border-surface-container">
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          {!structured && <Button type="submit" variant="primary" icon="save" loading={busy}>Save rule</Button>}
        </div>
      </form>
    </Drawer>
  )
}

function RuleItem({ rule, scope, errors, onEdit, onDelete }: { readonly rule: Rule; readonly scope: DraftScope; readonly errors: readonly string[]; readonly onEdit: () => void; readonly onDelete: () => void }) {
  const calendar = scope.plan.calendars.find((c) => c.id === rule.calendar_id)
  const structured = STRUCTURED_KINDS.has(rule.kind)
  return (
    <li className="px-space-sm py-space-xs rounded bg-surface-container-low flex flex-col gap-space-xs">
      <div className="flex items-start justify-between gap-space-sm">
        <div className="min-w-0 flex flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className={`${MONO} font-bold text-primary`}>{rule.rule_key}</span>
            <span className="font-body-sm text-body-sm font-semibold text-on-surface">{kindLabel(rule.kind)}</span>
            {rule.extension && <span className="px-2 py-0.5 rounded bg-primary-fixed text-primary text-[11px] font-semibold">Extension</span>}
            {calendar !== undefined && <span className="px-2 py-0.5 rounded bg-surface-container text-secondary text-[11px] font-semibold">{calendar.name}</span>}
          </div>
          <p className="font-body-sm text-body-sm text-on-surface-variant">{rule.rendering}</p>
        </div>
        {scope.canEdit && (
          <div className="flex items-center gap-1 shrink-0">
            {structured
              ? <LinkButton size="sm" href={capsPage(scope)} aria-label={`Edit ${rule.rule_key} on the caps and pools page`}>Edit</LinkButton>
              : <Button size="sm" icon="edit" aria-label={`Edit rule ${rule.rule_key}`} onClick={onEdit}>Edit</Button>}
            <RowMenu label={`More actions for ${rule.rule_key}`} items={[{ label: 'Delete rule', ariaLabel: `Delete rule ${rule.rule_key}`, icon: 'delete', destructive: true, onSelect: onDelete }]} />
          </div>
        )}
      </div>
      {errors.map((message) => <FieldError key={message} message={message} />)}
      {!scope.canEdit && (
        <details>
          <summary className="cursor-pointer font-caption text-caption text-primary font-semibold">Parameters of {rule.rule_key}</summary>
          <pre className={`${CODE_BLOCK} mt-space-xs`}>{JSON.stringify(rule.params, null, 2)}</pre>
        </details>
      )}
    </li>
  )
}

/** How many rules a pass shows before it starts closed (a small plan opens every pass). */
const OPEN_ALL_UP_TO = 8

const matches = (rule: Rule, query: string, calendarName: string | undefined): boolean =>
  [rule.rule_key, kindLabel(rule.kind), rule.rendering, calendarName ?? ''].some((text) => text.toLowerCase().includes(query))

/**
 * SC-04 Rules tab: rules grouped by engine pass with their plain-language rendering and validation errors. Passes are
 * closed sections (open when they hold an error, or in a small plan), with an index to jump between them and a search.
 */
export function RulesTab({ scope }: { readonly scope: DraftScope }) {
  const api = useApi()
  const toast = useToast()
  const [editing, setEditing] = useState<Rule | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Rule | null>(null)
  const [search, setSearch] = useState('')
  const { version } = scope
  useOpenOnHash()
  const errorsOf = (key: string | null) => version.validation.errors.filter((e) => e.rule_key === key).map((e) => (e.path === '' ? e.message : `${e.path}: ${e.message}`))
  const planErrors = errorsOf(null)
  const query = search.trim().toLowerCase()
  const calendarName = (rule: Rule) => scope.plan.calendars.find((c) => c.id === rule.calendar_id)?.name
  const passes = PASSES.map(({ pass, title }) => ({
    pass, title, headingId: `pass-${pass}`,
    rules: version.rules.filter((r) => r.pass === pass && (query === '' || matches(r, query, calendarName(r)))).sort((a, b) => a.ordinal - b.ordinal || a.rule_key.localeCompare(b.rule_key)),
  })).filter((group) => group.rules.length > 0)
  const errorCount = (rules: readonly Rule[]) => rules.reduce((sum, rule) => sum + errorsOf(rule.rule_key).length, 0)
  const indexItems = useMemo<readonly SectionIndexItem[]>(() => passes.map((group) => {
    const errors = group.rules.reduce((sum, rule) => sum + version.validation.errors.filter((e) => e.rule_key === rule.rule_key).length, 0)
    return { id: group.headingId, label: `${group.title} (${group.rules.length})`, count: errors, tone: 'attention' as const }
  }),
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the rules and their errors, not the identity of the derived arrays
  [version.rules, version.validation.errors, query, scope.plan.calendars])
  function jump(id: string) {
    openTarget(id)?.scrollIntoView({ block: 'start' })
  }
  async function remove(rule: Rule) {
    try {
      await api.delete(`${versionApi(scope.plan.id, version.version)}/rules/${rule.rule_key}`, { headers: ifMatch(version) })
    } catch (error) {
      throw reloadedIfStale(error, scope.reload)
    }
    toast({ message: `Rule ${rule.rule_key} deleted.` })
    setDeleting(null)
    scope.reload()
  }
  return (
    <div className="flex flex-col gap-space-md">
      <div className="flex flex-col sm:flex-row sm:items-end gap-space-sm">
        <div className="flex-1 min-w-0">
          <TextInput label="Find a rule" type="search" icon="search" value={search} placeholder="Key, kind or wording" autoComplete="off"
            helper={query === '' ? undefined : `${countLabel(passes.reduce((sum, group) => sum + group.rules.length, 0), 'rule')} of ${version.rules.length}`}
            onChange={(event) => setSearch(event.target.value)} />
        </div>
        {passes.length > 1 && (
          <div className="sm:hidden">
            <Select label="Jump to pass" value="" placeholder="Choose a pass" options={passes.map((group) => ({ value: group.headingId, label: `${group.title} (${group.rules.length})` }))}
              onChange={(event) => jump(event.target.value)} />
          </div>
        )}
        {scope.canEdit && <Button icon="add" onClick={() => setEditing('new')}>Add rule</Button>}
      </div>
      {planErrors.length > 0 && <Banner tone="danger" title="The plan does not validate"><ul className="list-disc pl-space-md">{planErrors.map((m) => <li key={m}>{m}</li>)}</ul></Banner>}
      {version.rules.length === 0 && <p className={`${CARD} ${NOTE}`}>No rules yet.{scope.canEdit ? ' Add the measures first, then ranks and bonuses.' : ''}</p>}
      {version.rules.length > 0 && passes.length === 0 && (
        <p className={`${CARD} ${NOTE}`}>No rule matches “{search.trim()}”. <button type="button" className="text-primary font-semibold hover:underline" onClick={() => setSearch('')}>Clear the search</button></p>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-[13rem_minmax(0,1fr)] gap-space-md items-start">
        {passes.length > 1 && <div className="max-sm:hidden"><SectionIndex label="Passes of this version" items={indexItems} /></div>}
        <div className={`flex flex-col gap-space-sm min-w-0${passes.length > 1 ? '' : ' lg:col-span-2'}`}>
          {passes.map(({ pass, title, headingId, rules }) => {
            const errors = errorCount(rules)
            return (
              <section key={pass} aria-labelledby={`${headingId}-title`}>
                <Disclosure key={query === '' ? 'all' : 'found'} id={headingId} defaultOpen={errors > 0 || query !== '' || version.rules.length <= OPEN_ALL_UP_TO}
                  summary={(
                    <span className="inline-flex flex-wrap items-center gap-2">
                      <span className={`px-2 py-0.5 rounded bg-surface-container text-secondary ${MONO} font-bold`}>{passBadge(pass)}</span>
                      <h2 id={`${headingId}-title`} className={`${H2} inline`}>{title}</h2>
                    </span>
                  )}
                  meta={<span className="whitespace-nowrap">{countLabel(rules.length, 'rule')}{errors > 0 && <span className="text-error font-semibold">{` · ${countLabel(errors, 'error')}`}</span>}</span>}>
                  <ul className="flex flex-col gap-space-xs">
                    {rules.map((rule) => <RuleItem key={rule.rule_key} rule={rule} scope={scope} errors={errorsOf(rule.rule_key)} onEdit={() => setEditing(rule)} onDelete={() => setDeleting(rule)} />)}
                  </ul>
                </Disclosure>
              </section>
            )
          })}
        </div>
      </div>
      {editing !== null && <RuleDrawer scope={scope} rule={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        title={`Delete rule ${deleting?.rule_key ?? ''}`}
        consequence="The rule is removed from this draft; rules that refer to it show a validation error until you change them."
        confirmLabel="Delete rule"
        destructive
        onConfirm={() => remove(deleting!)}
        onCancel={() => setDeleting(null)}
      />
    </div>
  )
}
