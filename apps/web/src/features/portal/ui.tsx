'use client'

import { useEffect, useId, useState, type ComponentProps, type ReactNode } from 'react'
import { useApi } from '../../components/api-provider'
import { Button } from '../../components/button'
import { FormField, TEXTAREA_CLASS, TOUCH_INPUT_CLASS, type FieldLabelProps } from '../../components/form-field'
import { useSignOut } from '../../components/sign-out-button'
import { useResource, type Query, type Resource } from '../../lib/use-resource'
import { Failure } from './blocks'
import { errorText } from './format'
import { usePortal } from './shell'

// Client islands of the portal: 16 px fields with 44 px targets and sentence-case labels (guidelines §6.9), whole-row
// switches and choices (56 px), failures with Try again, paged lists with Show more, the unread count and native download links.

// 16 px text so phones do not zoom into the field, 44 px tall (guidelines: portal inputs 40/44 px, 16 px).
const PORTAL_TEXTAREA = TEXTAREA_CLASS.replace('font-body-sm text-body-sm', 'font-body-lg text-body-lg')

/** FormField's label is a small uppercase caption; in the portal it reads as a plain 14 px label above the field. */
const FIELD_LABEL = '[&>div>label]:normal-case [&>div>label]:tracking-normal [&>div>label]:font-body-md [&>div>label]:text-body-md [&>div>label]:font-medium [&>div>label]:text-on-surface'

/** The field label with the catalogue's "(optional)" (FormField's own marker is English). */
function useLabel(label: string, optional: boolean | undefined): string {
  const { words } = usePortal()
  return optional === true ? `${label} ${words.t('common.optional')}` : label
}

export type PortalInputProps = FieldLabelProps & Omit<ComponentProps<'input'>, 'id' | 'className'>

export function PortalInput({ label, helper, error, optional, id, ...input }: PortalInputProps) {
  return (
    <div className={FIELD_LABEL}>
      <FormField label={useLabel(label, optional)} helper={helper} error={error} id={id}>
        {(control) => <input {...input} {...control} className={TOUCH_INPUT_CLASS} />}
      </FormField>
    </div>
  )
}

export type PortalTextareaProps = FieldLabelProps & Omit<ComponentProps<'textarea'>, 'id' | 'className'>

export function PortalTextarea({ label, helper, error, optional, id, ...textarea }: PortalTextareaProps) {
  return (
    <div className={FIELD_LABEL}>
      <FormField label={useLabel(label, optional)} helper={helper} error={error} id={id}>
        {(control) => <textarea {...textarea} {...control} className={PORTAL_TEXTAREA} />}
      </FormField>
    </div>
  )
}

export type PortalSelectProps = FieldLabelProps & Omit<ComponentProps<'select'>, 'id' | 'className'> & {
  readonly options: readonly { readonly value: string; readonly label: string }[]
  readonly placeholder?: string
}

export function PortalSelect({ label, helper, error, optional, id, options, placeholder, ...select }: PortalSelectProps) {
  return (
    <div className={FIELD_LABEL}>
      <FormField label={useLabel(label, optional)} helper={helper} error={error} id={id}>
        {(control) => (
          <select {...select} {...control} className={`${TOUCH_INPUT_CLASS} cursor-pointer`}>
            {placeholder !== undefined && <option value="" disabled>{placeholder}</option>}
            {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        )}
      </FormField>
    </div>
  )
}

/** Hides the visible label of the shared SegmentedControl (kept for assistive technology): the options say it already. */
export function HiddenLabel({ children }: { readonly children: ReactNode }) {
  return <div className="[&>div>span:first-child]:sr-only">{children}</div>
}

const CHOICE = 'accent-primary h-6 w-6 shrink-0 cursor-pointer disabled:cursor-not-allowed'
const ROW_LOOK = 'flex items-start gap-space-sm min-h-14 px-space-sm py-space-sm rounded-lg cursor-pointer transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary'

/** A radio inside a 56 px row: the whole row is the target and the 24 px control sits inside it. */
export function RadioRow({ label, helper, lang, ...input }: Omit<ComponentProps<'input'>, 'type' | 'className' | 'children'> & {
  readonly label: ReactNode
  readonly helper?: ReactNode
}) {
  return (
    <label lang={lang} className={`${ROW_LOOK} ${input.checked ? 'bg-surface-container-low' : 'hover:bg-surface-container-low'}`}>
      <input {...input} type="radio" className={`${CHOICE} mt-px`} />
      <span className="flex flex-col min-w-0">
        <span className="font-body-lg text-body-lg font-medium text-on-surface">{label}</span>
        {helper !== undefined && <span className="font-caption text-caption text-on-surface-variant">{helper}</span>}
      </span>
    </label>
  )
}

/** A checkbox inside a 56 px row (24 px control), with its error line under the label. */
export function CheckRow({ label, error, id, ...input }: Omit<ComponentProps<'input'>, 'type' | 'className' | 'children'> & {
  readonly label: ReactNode
  readonly error?: string | null
}) {
  const generated = useId()
  const controlId = id ?? generated
  const errorId = `${controlId}-error`
  const invalid = error !== undefined && error !== null
  return (
    <div className="flex flex-col gap-space-xs">
      <label className={`${ROW_LOOK} ${invalid ? 'bg-error-container/30' : 'hover:bg-surface-container-low'}`}>
        <input {...input} id={controlId} type="checkbox" className={`${CHOICE} mt-px`} aria-invalid={invalid ? true : undefined} aria-describedby={invalid ? errorId : undefined} />
        <span className="font-body-lg text-body-lg text-on-surface">{label}</span>
      </label>
      {invalid && <p id={errorId} className="px-space-sm font-caption text-caption text-error">{error}</p>}
    </div>
  )
}

/**
 * sc_38 toggle row with the whole row as the 56 px target: label and description left, track and "On"/"Off" right.
 * Only for settings that apply immediately. A locked row shows why it cannot be turned off.
 */
export function SwitchRow({ label, description, checked, onChange, locked }: {
  readonly label: string
  readonly description?: string
  readonly checked: boolean
  readonly onChange: (checked: boolean) => void
  readonly locked?: string
}) {
  const id = useId()
  const { t } = usePortal().words
  const note = locked ?? description
  return (
    <label className={`flex items-center justify-between gap-space-md min-h-14 px-space-md py-space-sm ${locked === undefined ? 'cursor-pointer hover:bg-surface-container-low' : 'cursor-not-allowed'} has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-primary`}>
      <span className="flex flex-col min-w-0">
        <span id={`${id}-label`} className="font-body-lg text-body-lg text-on-surface font-semibold">{label}</span>
        {note !== undefined && <span id={`${id}-note`} className="font-caption text-caption text-on-surface-variant">{note}</span>}
      </span>
      <span className={`relative inline-flex items-center gap-space-xs shrink-0 ${locked === undefined ? '' : 'opacity-60'}`}>
        <input type="checkbox" role="switch" className="sr-only peer" checked={checked} disabled={locked !== undefined}
          aria-labelledby={`${id}-label`} aria-describedby={note === undefined ? undefined : `${id}-note`} onChange={(event) => onChange(event.target.checked)} />
        <span aria-hidden="true" className="relative w-11 h-6 bg-surface-container-highest rounded-full peer-checked:bg-primary-container peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-surface after:rounded-full after:h-5 after:w-5 motion-safe:after:transition-all peer-checked:after:translate-x-full" />
        <span aria-hidden="true" className="w-7 font-caption text-caption text-on-surface-variant">{checked ? t('common.on') : t('common.off')}</span>
      </span>
    </label>
  )
}

/** A failed read in a client island, with Try again (a 44 px button). */
export function PortalFailure({ error, onRetry, section = false }: { readonly error: unknown; readonly onRetry: () => void; readonly section?: boolean }) {
  const { t } = usePortal().words
  return <Failure error={error} t={t} section={section} retry={<Button size="lg" variant={section ? 'secondary' : 'primary'} onClick={onRetry}>{t('common.try_again')}</Button>} />
}

export interface ShownList<R> {
  readonly first: Resource<unknown>
  /** First page plus every page added by Show more; null until the first page is in. */
  readonly rows: readonly R[] | null
  readonly hasMore: boolean
  readonly busy: boolean
  readonly moreError: unknown
  readonly showMore: () => void
}

const cursorOf = (meta: Readonly<Record<string, unknown>>): string | null => (typeof meta.next_cursor === 'string' ? meta.next_cursor : null)

/**
 * A cursor-paged list shown `limit` rows at a time with "Show more" (appends the next page). `rowsOf` picks the rows
 * from an answer whose data is not the list itself. Path or query changes start over.
 */
export function useShownList<D, R = D extends readonly (infer E)[] ? E : never>(
  path: string | null, query: Query, limit: number, rowsOf: (data: D) => readonly R[] = (data) => data as unknown as readonly R[],
): ShownList<R> & { readonly data: D | null } {
  const api = useApi()
  const first = useResource<D>(path, { ...query, limit })
  const key = `${path}?${JSON.stringify(query ?? {})}`
  const [more, setMore] = useState<{ readonly key: string; readonly rows: readonly R[]; readonly next: string | null } | null>(null)
  const [busy, setBusy] = useState(false)
  const [moreError, setMoreError] = useState<unknown>(null)
  useEffect(() => {
    setMore(null)
    setMoreError(null)
  }, [key, first.data])
  const added = more?.key === key ? more : null
  const next = added === null ? cursorOf(first.meta) : added.next
  async function showMore() {
    if (path === null || next === null) return
    setBusy(true)
    setMoreError(null)
    try {
      const answer = await api.get<D>(path, { query: { ...query, limit, cursor: next } })
      setMore({ key, rows: [...(added?.rows ?? []), ...rowsOf(answer.data)], next: cursorOf(answer.meta) })
    } catch (error) {
      setMoreError(error)
    } finally {
      setBusy(false)
    }
  }
  return {
    first, data: first.data, busy, moreError, showMore,
    rows: first.data === null ? null : [...rowsOf(first.data), ...(added?.rows ?? [])],
    hasMore: next !== null,
  }
}

/**
 * The Show more control under a list, with its own error line; `label` names what is shown ("Show more customers"). A
 * polite status says how many rows were added, so the change is not silent for a screen reader.
 */
export function ShowMore({ list, label, count }: {
  readonly list: Pick<ShownList<unknown>, 'hasMore' | 'busy' | 'moreError' | 'showMore'>
  readonly label: string
  /** The number of rows shown now (announced when it grows). */
  readonly count?: number
}) {
  const { t } = usePortal().words
  const [announce, setAnnounce] = useState('')
  const [shown, setShown] = useState(count)
  useEffect(() => {
    if (count === undefined || shown === undefined || count <= shown) {
      setShown(count)
      return
    }
    setAnnounce(t('common.more_shown', { count: count - shown }))
    setShown(count)
  }, [count, shown, t])
  return (
    <div className="flex flex-col items-stretch gap-space-xs">
      <p role="status" className="sr-only">{announce}</p>
      {list.moreError !== null && <p role="alert" className="font-body-md text-body-md text-error">{errorText(list.moreError, t)}</p>}
      {list.hasMore && <Button size="lg" loading={list.busy} onClick={list.showMore} aria-label={label}>{t('common.show_more')}</Button>}
    </div>
  )
}

/** The unread count of the inbox as a row value ("3 unread"); nothing when there is none. */
export function UnreadValue() {
  const { unread, words: { t } } = usePortal()
  if (unread === null || unread === 0) return null
  return <span className="font-body-md text-body-md text-primary font-semibold shrink-0">{t('notifications.unread', { count: unread })}</span>
}

/** sc_38 sign-out: ends the session and opens the portal sign-in of this company. Not destructive, so not red. */
export function PortalSignOut() {
  const { me, words } = usePortal()
  const { busy, error, signOut } = useSignOut('portal', me.tenant?.slug ?? null)
  return (
    <div className="flex flex-col gap-space-xs items-start">
      <Button size="lg" variant="tertiary" icon="logout" loading={busy} onClick={signOut}>{words.t('more.sign_out')}</Button>
      {error !== null && <p role="alert" className="font-body-md text-body-md text-error">{words.t('more.sign_out_failed')}</p>}
    </div>
  )
}
