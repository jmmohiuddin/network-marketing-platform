'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { Button, LinkButton } from '../../components/button'
import { Disclosure } from '../../components/disclosure'
import { ErrorSummary, type SummaryItem } from '../../components/error-summary'
import { FileDropZone, formatMegabytes } from '../../components/file-drop-zone'
import { RadioGroup, Select } from '../../components/form-field'
import { PageHeader } from '../../components/page-header'
import { useToast } from '../../components/toast'
import { isApiError, newIdempotencyKey } from '../../lib/api'
import { errorMessage, fieldErrors } from '../../lib/messages'
import { MARKETS_PATH, marketName, type Market } from '../../lib/markets'
import { useSession } from '../../lib/session'
import { useResource } from '../../lib/use-resource'
import { MonthField } from './month-field'
import { periodErrors } from './period'
import { uploadForm, type UploadProgress } from './transfer'
import { IMPORT_FILES, type Batch, type ImportFile, type ImportKind } from './types'
import { CODE, NOTE, Panel } from './ui'


const FILE_LABELS: Readonly<Record<ImportFile, string>> = {
  participants: 'Participants file (participants.csv)',
  orders: 'Orders file (orders.csv)',
  payout_lines: 'Payout lines file (payout_lines.csv)',
}

// MVP_A_SPEC 3.1: the published columns of each export file.
const REQUIRED_COLUMNS: Readonly<Record<ImportFile, string>> = {
  participants: 'participant_id, type, enrolled_month, sponsor_id',
  orders: 'order_id, month, day, buyer_id, amount_cents, volume_cents, purpose, is_starter_kit, refunded_cents, refund_month',
  payout_lines: 'line_id, month, payee_id, bonus_type, source_kind, source_order_id, amount_cents',
}

type Field = 'market' | 'period_from' | 'period_to'
type Values = Readonly<Record<Field, string>>
type Files = Readonly<Partial<Record<ImportFile, File>>>
type Errors = Readonly<Partial<Record<Field | ImportFile, string>>>

const fieldId = (name: Field | ImportFile) => `import-${name}`

/** GET /v1/imports/limits: the largest file the API accepts. */
export interface ImportLimits {
  readonly max_file_bytes: number
}

/** Client checks before sending; the server validates everything again. */
export function validateImport(values: Values, files: Files): Errors {
  const missing = IMPORT_FILES.filter((file) => files[file] === undefined)
  return {
    ...(values.market === '' ? { market: 'Choose the market.' } : {}),
    ...periodErrors(values.period_from, values.period_to),
    ...Object.fromEntries(missing.map((file) => [file, `Choose the ${file.replace('_', ' ')} CSV file.`])),
  }
}

/** Server refusals as field errors where they name a field or file, else one summary message. */
function serverErrors(error: unknown): Errors {
  const fields = fieldErrors(error)
  const named = Object.fromEntries((['market', 'period_from', 'period_to'] as const).flatMap((name) => (fields[name] === undefined ? [] : [[name, fields[name]]])))
  if (Object.keys(named).length > 0) return named
  if (isApiError(error, 'MARKET_UNKNOWN')) return { market: errorMessage(error) }
  const details = (isApiError(error) ? error.details : null) as { file?: unknown; files?: unknown } | null
  const file = typeof details?.file === 'string' ? details.file : Array.isArray(details?.files) ? details.files[0] : undefined
  return (IMPORT_FILES as readonly unknown[]).includes(file) ? { [file as ImportFile]: errorMessage(error) } : {}
}

function formOf(values: Values, files: Files, kind: ImportKind): FormData {
  const form = new FormData()
  form.append('kind', kind)
  for (const name of ['market', 'period_from', 'period_to'] as const) form.append(name, values[name].trim())
  // The extension is already checked; some systems label CSV files application/octet-stream, which the API refuses.
  for (const file of IMPORT_FILES) form.append(file, new Blob([files[file]!], { type: 'text/csv' }), `${file}.csv`)
  return form
}

function Progress({ progress }: { readonly progress: UploadProgress }) {
  const done = progress.loaded >= progress.total
  return (
    <div className="p-space-sm bg-surface-container rounded flex flex-col gap-1">
      <progress
        max={progress.total} value={progress.loaded} aria-label="Upload progress"
        className="w-full h-2 rounded overflow-hidden appearance-none bg-surface-container-highest [&::-webkit-progress-bar]:bg-surface-container-highest [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary"
      />
      <p role="status" className="font-data-mono-sm text-data-mono-sm text-on-surface">
        {done
          ? 'Files sent. Checking them against the published format…'
          : `Sending files: ${formatMegabytes(progress.loaded)} of ${formatMegabytes(progress.total)}`}
      </p>
    </div>
  )
}

const KIND_OPTIONS = [
  { value: 'overlay', label: 'Compliance overlay', helper: 'Partner exports of a live market, for the compliance reports.' },
  { value: 'migration', label: 'Migration', helper: 'The legacy history of a market still in implementation, applied once as its starting data.' },
] as const

/** SC-24 upload: three export files, the market and the period range; validated before anything is stored. */
export function NewImportForm() {
  const router = useRouter()
  const toast = useToast()
  const params = useSearchParams()
  const { can } = useSession()
  // D-B6-09: a migration batch needs migration.manage and a market in implementation (draft).
  const mayMigrate = can('migration.manage')
  const [kind, setKind] = useState<ImportKind>(mayMigrate && params.get('kind') === 'migration' ? 'migration' : 'overlay')
  const markets = useResource<readonly Market[]>(MARKETS_PATH)
  const limits = useResource<ImportLimits>('/v1/imports/limits')
  const [values, setValues] = useState<Values>({ market: '', period_from: '', period_to: '' })
  const [files, setFiles] = useState<Files>({})
  const [errors, setErrors] = useState<Errors>({})
  const [summary, setSummary] = useState<readonly SummaryItem[]>([])
  const [progress, setProgress] = useState<UploadProgress | null>(null)
  const [busy, setBusy] = useState(false)
  // One key per upload attempt; a changed form is a different request and gets a new key.
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null)

  // A field's error and its line in the summary go as soon as the field is changed: a message about the old value must not outlive it.
  const clearError = (name: Field | ImportFile) => {
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== name)))
    setSummary((current) => current.filter((item) => item.fieldId !== fieldId(name)))
  }
  const setValue = (name: Field, value: string) => {
    setValues((current) => ({ ...current, [name]: value }))
    clearError(name)
    setIdempotencyKey(null)
  }
  const setFile = (name: ImportFile, chosen: readonly File[]) => {
    setFiles((current) => ({ ...current, [name]: chosen[0] }))
    if (chosen[0] !== undefined) clearError(name)
    setIdempotencyKey(null)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const found = validateImport(values, files)
    setErrors(found)
    if (Object.keys(found).length > 0) {
      setSummary(Object.entries(found).map(([name, message]) => ({ fieldId: fieldId(name as Field), message: message! })))
      return
    }
    const key = idempotencyKey ?? newIdempotencyKey()
    setIdempotencyKey(key)
    setBusy(true)
    setSummary([])
    try {
      const batch = await uploadForm<Batch>('/v1/imports', formOf(values, files, kind), key, setProgress)
      toast({ message: batch.state === 'rejected' ? 'The files were rejected. Nothing was stored.' : 'The files passed validation.', tone: batch.state === 'rejected' ? 'info' : 'success' })
      router.push(`/imports/${batch.id}`)
    } catch (error) {
      const named = serverErrors(error)
      setErrors(named)
      const items = Object.entries(named).map(([name, message]) => ({ fieldId: fieldId(name as Field), message: message! }))
      setSummary(items.length > 0 ? items : [{ message: errorMessage(error) }])
      setProgress(null)
      setBusy(false)
    }
  }

  const month = (name: 'period_from' | 'period_to', label: string) => (
    <MonthField id={fieldId(name)} label={label} value={values[name]} error={errors[name]} disabled={busy} onChange={(value) => setValue(name, value)} />
  )

  return (
    <>
      <PageHeader title="Upload export" summary="Check the three export files of one market and period. Nothing is stored unless they pass." />
      <form className="flex flex-col gap-space-md max-w-3xl" onSubmit={submit} noValidate>
        <ErrorSummary items={summary} />
        <Panel first title="Market and period" icon="calendar_month">
          {mayMigrate && (
            <RadioGroup legend="Kind of import" name="kind" options={KIND_OPTIONS} value={kind} disabled={busy}
              onChange={(value) => { setKind(value as ImportKind); setValue('market', '') }} />
          )}
          {kind === 'migration' && <p className={NOTE}>Only markets still in implementation are listed.</p>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-space-sm">
            <Select
              id={fieldId('market')} label="Market"
              placeholder={markets.loading ? 'Loading markets…' : 'Choose a market'}
              helper={markets.error === null ? undefined : errorMessage(markets.error)}
              options={(markets.data ?? []).filter((market) => kind === 'overlay' || market.state === 'draft').map((market) => ({ value: market.code, label: marketName(market) }))}
              value={values.market} error={errors.market} disabled={busy} onChange={(event) => setValue('market', event.target.value)}
            />
            {month('period_from', 'First month')}
            {month('period_to', 'Last month')}
          </div>
        </Panel>
        <Panel title="Export files" icon="inventory_2" meta={limits.data === null ? undefined : `Up to ${formatMegabytes(limits.data.max_file_bytes)} per file`}>
          <p className={NOTE}>Files with names, contacts, addresses, identity or bank data are rejected. Participant ids must be pseudonymous.</p>
          {IMPORT_FILES.map((file) => (
            <FileDropZone
              key={file} id={fieldId(file)} label={FILE_LABELS[file]} name={file} extensions={['.csv']} maxBytes={limits.data?.max_file_bytes}
              error={errors[file]} disabled={busy} onFiles={(chosen) => setFile(file, chosen)}
            />
          ))}
          <Disclosure summary="Required columns" meta="3 files">
            <ul aria-label="Required columns" className="flex flex-col gap-space-sm">
              {IMPORT_FILES.map((file) => (
                <li key={file} className="flex flex-col gap-0.5">
                  <span className="font-body-sm text-body-sm font-medium text-on-surface">{file}.csv</span>
                  <span className={`${CODE} text-secondary`}>{REQUIRED_COLUMNS[file]}</span>
                </li>
              ))}
            </ul>
          </Disclosure>
        </Panel>
        {progress !== null && <Progress progress={progress} />}
        {/* On a phone the action stays in reach while the files are chosen above it. */}
        <div className="flex items-center justify-end gap-space-xs max-sm:sticky max-sm:bottom-0 max-sm:z-10 max-sm:-mx-space-md max-sm:px-space-md max-sm:py-space-sm max-sm:bg-surface-container-lowest max-sm:border-t max-sm:border-outline-variant">
          <LinkButton href="/imports">Cancel</LinkButton>
          <Button type="submit" variant="primary" icon="cloud_upload" loading={busy} data-testid="primary-action">Upload and validate</Button>
        </div>
      </form>
    </>
  )
}
