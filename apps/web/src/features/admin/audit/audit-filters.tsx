'use client'

import { useId, useState, type FormEvent } from 'react'
import { Button } from '../../../components/button'
import { ErrorSummary, type SummaryItem } from '../../../components/error-summary'
import { FiltersBar } from '../../../components/filters-bar'
import { Select, TextInput } from '../../../components/form-field'
import { formatDateTime, fromLocalInput, isUuid, toLocalInput } from '../format'

/** FR-AUD-001 search fields (aud/events.ts auditFilterSchema); from inclusive, to exclusive. */
export const FILTER_KEYS = ['actor_id', 'action', 'object_type', 'object_id', 'from', 'to'] as const
export type FilterKey = (typeof FILTER_KEYS)[number]
export type AuditFilters = Readonly<Partial<Record<FilterKey, string>>>

const TEXT_MAX_LENGTH = 100
const CHIP_LABELS: Readonly<Record<FilterKey, string>> = { actor_id: 'Actor', action: 'Action', object_type: 'Object type', object_id: 'Object', from: 'From', to: 'Until' }
const fieldId = (key: FilterKey) => `audit-filter-${key}`
const MINUTE_MS = 60_000

/** A person the viewer may name: the users of the log's realm they may list, and themselves. */
export interface ActorOption {
  readonly id: string
  readonly label: string
}

/** The "When" presets: how far back from now the search starts. */
const WHEN_PRESETS = [
  { value: 'hour', label: 'Last hour', minutes: 60 },
  { value: 'day', label: 'Last 24 hours', minutes: 24 * 60 },
  { value: 'week', label: 'Last 7 days', minutes: 7 * 24 * 60 },
] as const
type When = 'any' | 'custom' | (typeof WHEN_PRESETS)[number]['value']
const OTHER = '__other'

/** The applied filters, read from the URL (the URL always reflects the filter, UX-05 6.3). */
export function filtersFrom(params: { get(name: string): string | null }): AuditFilters {
  return Object.fromEntries(FILTER_KEYS.flatMap((key) => {
    const value = params.get(key)
    return value === null || value === '' ? [] : [[key, value]]
  }))
}

type Draft = Record<FilterKey, string>

function draftOf(filters: AuditFilters): Draft {
  return {
    actor_id: filters.actor_id ?? '',
    action: filters.action ?? '',
    object_type: filters.object_type ?? '',
    object_id: filters.object_id ?? '',
    from: filters.from === undefined ? '' : toLocalInput(filters.from),
    to: filters.to === undefined ? '' : toLocalInput(filters.to),
  }
}

/** Checks a draft and turns it into filters (times as ISO), or lists what to fix. */
export function checkDraft(draft: Draft): { readonly filters: AuditFilters; readonly errors: Partial<Record<FilterKey, string>> } {
  const errors: Partial<Record<FilterKey, string>> = {}
  for (const key of ['actor_id', 'object_id'] as const) {
    if (draft[key] !== '' && !isUuid(draft[key].trim())) errors[key] = 'Enter a full ID, like 0b9e6c1a-1f2d-4c3b-9a8e-7d6c5b4a3f21.'
  }
  const from = fromLocalInput(draft.from)
  const to = fromLocalInput(draft.to)
  if (from !== null && to !== null && from >= to) errors.to = 'The end must be after the start.'
  const text = (key: FilterKey) => (draft[key].trim() === '' ? [] : [[key, draft[key].trim()]])
  const filters = Object.fromEntries([
    ...text('actor_id'), ...text('action'), ...text('object_type'), ...text('object_id'),
    ...(from === null ? [] : [['from', from]]), ...(to === null ? [] : [['to', to]]),
  ]) as AuditFilters
  return { filters, errors }
}

export interface AuditFilterBarProps {
  readonly applied: AuditFilters
  readonly onApply: (filters: AuditFilters) => void
  /** People to choose in "Who"; an actor not among them is entered by ID. */
  readonly people?: readonly ActorOption[]
  /** Action names seen in the events loaded so far, offered while typing the action. */
  readonly actions?: readonly string[]
}

/**
 * SC-30 filter bar: who (a person from the list, or an ID), the action, when (a preset or two dates) and, behind "More
 * filters", the object; applied with Search, the page's primary action; the applied ones are chips to remove one by one.
 */
export function AuditFilterBar({ applied, onApply, people = [], actions = [] }: AuditFilterBarProps) {
  const [draft, setDraft] = useState<Draft>(() => draftOf(applied))
  const [when, setWhen] = useState<When>(() => (applied.from !== undefined || applied.to !== undefined ? 'custom' : 'any'))
  const [who, setWho] = useState<string>(() => (applied.actor_id === undefined || people.some((person) => person.id === applied.actor_id) ? applied.actor_id ?? '' : OTHER))
  const [more, setMore] = useState(() => applied.object_type !== undefined || applied.object_id !== undefined)
  const [errors, setErrors] = useState<Partial<Record<FilterKey, string>>>({})
  const [summary, setSummary] = useState<readonly SummaryItem[]>([])
  const listId = useId()
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const preset = WHEN_PRESETS.find((candidate) => candidate.value === when)
    // A preset starts that long before now and has no end; "any time" clears both.
    const windowed = preset !== undefined ? { ...draft, from: toLocalInput(new Date(Date.now() - preset.minutes * MINUTE_MS).toISOString()), to: '' } : when === 'any' ? { ...draft, from: '', to: '' } : draft
    const checked = checkDraft(windowed)
    setErrors(checked.errors)
    const items = Object.entries(checked.errors).map(([key, message]) => ({ fieldId: fieldId(key as FilterKey), message }))
    setSummary(items)
    if (items.length === 0) onApply(checked.filters)
  }
  function clear() {
    setDraft(draftOf({}))
    setWhen('any')
    setWho('')
    setErrors({})
    setSummary([])
    onApply({})
  }
  const field = (key: FilterKey, label: string, extra: { type?: string; placeholder?: string; list?: string } = {}) => (
    <TextInput
      id={fieldId(key)}
      label={label}
      type={extra.type ?? 'text'}
      placeholder={extra.placeholder}
      list={extra.list}
      maxLength={TEXT_MAX_LENGTH}
      value={draft[key]}
      error={errors[key]}
      onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))}
    />
  )
  const whoValue = who === OTHER && people.some((person) => person.id === draft.actor_id) ? draft.actor_id : who
  const nameOf = (id: string) => people.find((person) => person.id === id)?.label ?? id
  const chips = FILTER_KEYS.flatMap((key) => {
    const value = applied[key]
    if (value === undefined) return []
    const rest = Object.fromEntries(Object.entries(applied).filter(([other]) => other !== key)) as AuditFilters
    const shown = key === 'from' || key === 'to' ? formatDateTime(value) : key === 'actor_id' ? nameOf(value) : value
    return [{ key, label: `${CHIP_LABELS[key]}: ${shown}`, onRemove: () => onApply(rest) }]
  })
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-space-sm">
      <ErrorSummary items={summary} />
      <FiltersBar
        label="Filter audit events"
        chips={chips}
        onClear={clear}
        collapseOnPhone
        // The page's one primary action: finding an event is the task, verifying the chain is the assurance.
        actions={(
          <>
            <Button variant="tertiary" icon="tune" aria-expanded={more} onClick={() => setMore((value) => !value)}>{more ? 'Fewer filters' : 'More filters'}</Button>
            <Button type="submit" variant="primary" icon="search" data-testid="primary-action">Search</Button>
          </>
        )}
      >
        <Select
          id="audit-filter-who"
          label="Who"
          // The names can arrive after the form opened on an ID from the URL: then that person is chosen by name.
          value={whoValue}
          options={[{ value: '', label: 'Anyone' }, ...people.map((person) => ({ value: person.id, label: person.label })), { value: OTHER, label: 'Someone else (enter an ID)' }]}
          onChange={(event) => {
            const next = event.target.value
            setWho(next)
            setDraft((current) => ({ ...current, actor_id: next === OTHER ? (people.some((person) => person.id === current.actor_id) ? '' : current.actor_id) : next }))
          }}
        />
        {field('action', 'Action', { placeholder: 'Exact name, for example USER.INVITED', list: listId })}
        <datalist id={listId}>{actions.map((action) => <option key={action} value={action} />)}</datalist>
        <Select
          id="audit-filter-when"
          label="When"
          value={when}
          options={[{ value: 'any', label: 'Any time' }, ...WHEN_PRESETS.map((preset) => ({ value: preset.value, label: preset.label })), { value: 'custom', label: 'Choose dates' }]}
          onChange={(event) => setWhen(event.target.value as When)}
        />
        {whoValue === OTHER && field('actor_id', 'Actor ID', { placeholder: 'The full ID, from another log entry' })}
        {when === 'custom' && field('from', 'From', { type: 'datetime-local' })}
        {when === 'custom' && field('to', 'Until', { type: 'datetime-local' })}
        {more && field('object_type', 'Object type', { placeholder: 'For example user_account' })}
        {more && field('object_id', 'Object ID')}
      </FiltersBar>
    </form>
  )
}
