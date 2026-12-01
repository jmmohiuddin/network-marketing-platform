'use client'

import { useState } from 'react'
import { useApi } from '../../../components/api-provider'
import { useSession } from '../../../lib/session'
import { Button, FOCUS_RING } from '../../../components/button'
import { Checkbox, Select, TextInput } from '../../../components/form-field'
import { DataTable, type DataTableColumn } from '../../../components/data-table'
import { Disclosure } from '../../../components/disclosure'
import { Icon } from '../../../components/icon'
import { LoadingState } from '../../../components/states'
import { useToast } from '../../../components/toast'
import { countLabel } from '../../../lib/format'
import { requiredError } from '../../../lib/validation'
import { permissionLabel } from '../format'
import { FormDialog } from '../form-dialog'
import { LoadFailure } from '../page-states'
import type { Resource } from '../../../lib/use-resource'
import { tableError } from '../resource'
import type { RoleView, UserView } from '../types'
import { CHECK_GRID, FIELDSET, LEGEND, NOTE } from '../ui'

const NAME_ID = 'role-name'
const NAME_MAX_LENGTH = 100

/** A row of the permission matrix: what each role column holds for it. */
interface MatrixRow {
  readonly key: string
  readonly label: string
  readonly holds: (role: RoleView) => boolean
}

/** A matrix cell: check or dash icon with the word, so the answer is never colour or shape alone. */
function Holds({ yes }: { readonly yes: boolean }) {
  return yes
    ? <span className="inline-flex items-center gap-1 text-tertiary font-medium"><Icon name="check_circle" size={16} />Yes</span>
    : <span className="inline-flex items-center gap-1 text-secondary"><Icon name="remove" size={16} />No</span>
}

/** Permission matrix (UI-04): capability rows by role columns; extra rows for the MFA and second-admin rules. */
function matrixOf(roles: readonly RoleView[], catalogue: readonly string[]): { columns: DataTableColumn<MatrixRow>[]; rows: MatrixRow[] } {
  const rows: MatrixRow[] = [
    ...catalogue.map((permission) => ({ key: permission, label: permissionLabel(permission), holds: (role: RoleView) => role.permissions.includes(permission) })),
    { key: 'mfa', label: 'Needs authenticator app', holds: (role) => role.mfa_required },
    { key: 'second', label: 'Granting needs a second admin', holds: (role) => role.privileged },
  ]
  const columns: DataTableColumn<MatrixRow>[] = [
    { key: 'capability', header: 'Capability', cell: (row) => row.label },
    ...roles.map((role) => ({
      key: role.id,
      // Base roles are the default and need no suffix; a role made in this tenant says so.
      header: role.is_base ? role.name : `${role.name} (tenant role)`,
      cell: (row: MatrixRow) => <Holds yes={row.holds(role)} />,
    })),
  ]
  return { columns, rows }
}

/** Permissions a new role adds to and removes from the role it starts from (shown before it is created). */
export function permissionDiff(source: readonly string[], chosen: ReadonlySet<string>): { added: string[]; removed: string[] } {
  return { added: [...chosen].filter((permission) => !source.includes(permission)), removed: source.filter((permission) => !chosen.has(permission)) }
}

interface CreateRoleDialogProps {
  readonly roles: readonly RoleView[]
  readonly catalogue: readonly string[]
  readonly onClose: () => void
  readonly onCreated: () => void
}

function RoleDiff({ source, chosen }: { readonly source: RoleView; readonly chosen: ReadonlySet<string> }) {
  const { added, removed } = permissionDiff(source.permissions, chosen)
  const list = (items: readonly string[]) => items.map(permissionLabel).join(', ')
  return (
    <div className={NOTE} role="status">
      {added.length === 0 && removed.length === 0
        ? `Same permissions as ${source.name}.`
        : <>Changes from {source.name}: {added.length > 0 && <>adds {list(added)}. </>}{removed.length > 0 && <>removes {list(removed)}.</>}</>}
    </div>
  )
}

/** SC-28 role editor: a tenant role, optionally starting from another role's permissions (FR-IAM-003 clone). */
function CreateRoleDialog({ roles, catalogue, onClose, onCreated }: CreateRoleDialogProps) {
  const api = useApi()
  const toast = useToast()
  const [name, setName] = useState('')
  const [copyFrom, setCopyFrom] = useState('')
  const [permissions, setPermissions] = useState<ReadonlySet<string>>(new Set())
  const [mfaRequired, setMfaRequired] = useState(false)
  const [nameError, setNameError] = useState<string | null>(null)
  const source = roles.find((role) => role.id === copyFrom)

  function copy(roleId: string) {
    setCopyFrom(roleId)
    const source = roles.find((role) => role.id === roleId)
    if (source !== undefined) setPermissions(new Set(source.permissions))
  }
  function toggle(permission: string, checked: boolean) {
    setPermissions((current) => {
      const next = new Set(current)
      if (checked) next.add(permission)
      else next.delete(permission)
      return next
    })
  }
  function submit(idempotencyKey: string) {
    const found = requiredError('a name for the role', name)
    setNameError(found)
    if (found !== null) return { items: [{ fieldId: NAME_ID, message: found }] }
    const body = { name: name.trim(), permissions: catalogue.filter((permission) => permissions.has(permission)), mfa_required: mfaRequired }
    return {
      items: [],
      fieldIds: { name: NAME_ID },
      send: async () => {
        await api.post('/v1/roles', body, { idempotencyKey })
        toast({ message: `Role ${body.name} created. Assign it from the Users tab.` })
        onCreated()
      },
    }
  }
  return (
    <FormDialog title="Create role" size="lg" submitLabel="Create role" onClose={onClose} onSubmit={submit}>
      <TextInput id={NAME_ID} label="Role name" data-autofocus maxLength={NAME_MAX_LENGTH} value={name} error={nameError} onChange={(event) => setName(event.target.value)} />
      <Select
        label="Start from the permissions of"
        optional
        placeholder="No role"
        value={copyFrom}
        options={roles.map((role) => ({ value: role.id, label: role.name }))}
        onChange={(event) => copy(event.target.value)}
      />
      <fieldset className={FIELDSET}>
        <legend className={LEGEND}>Permissions</legend>
        <div className={CHECK_GRID}>
          {catalogue.map((permission) => (
            <Checkbox
              key={permission}
              label={permissionLabel(permission)}
              checked={permissions.has(permission)}
              onChange={(event) => toggle(permission, event.target.checked)}
            />
          ))}
        </div>
      </fieldset>
      {source !== undefined && <RoleDiff source={source} chosen={permissions} />}
      <Checkbox
        label="Users with this role must use an authenticator app"
        helper="Always required when the role can manage users, settings, vendor access or approvals."
        checked={mfaRequired}
        onChange={(event) => setMfaRequired(event.target.checked)}
      />
      <p className={NOTE}>Creating a role grants nothing. Granting a role with admin or approver permissions needs a second admin.</p>
    </FormDialog>
  )
}

/** The area a permission belongs to, for grouping a role's permissions ("plan.edit" is under Plans). */
const AREAS: Readonly<Record<string, string>> = {
  import: 'Data imports', mapping: 'Data imports', migration: 'Data imports',
  compliance: 'Compliance and audit', snapshot: 'Compliance and audit', audit: 'Compliance and audit', export: 'Compliance and audit', register: 'Compliance and audit',
  user: 'Settings and access', settings: 'Settings and access', vendor_access: 'Settings and access', integration: 'Settings and access', market: 'Settings and access', privacy: 'Settings and access',
  participant: 'People', participant_type: 'People', agreement: 'People', genealogy: 'People', servicing: 'People',
  order: 'Orders', product: 'Orders', late: 'Orders',
  plan: 'Plans', guardrail: 'Plans', override: 'Plans',
  period: 'Periods and runs', run: 'Periods and runs', trace: 'Periods and runs', restatement: 'Periods and runs',
  ledger: 'Money', payout: 'Money', tax: 'Money',
  case: 'Cases', dashboard: 'Reporting',
}
const AREA_ORDER = ['People', 'Orders', 'Data imports', 'Plans', 'Periods and runs', 'Money', 'Cases', 'Compliance and audit', 'Settings and access', 'Reporting', 'Other'] as const

/** A role's permissions grouped by area, in a fixed order; each group lists the permission labels. */
export function groupPermissions(permissions: readonly string[]): { readonly area: string; readonly labels: readonly string[] }[] {
  const byArea = new Map<string, string[]>()
  for (const permission of permissions) {
    const area = AREAS[permission.split('.')[0] ?? ''] ?? 'Other'
    byArea.set(area, [...(byArea.get(area) ?? []), permissionLabel(permission)])
  }
  return AREA_ORDER.flatMap((area) => (byArea.has(area) ? [{ area, labels: (byArea.get(area) ?? []).sort() }] : []))
}

function roleFacts(role: RoleView, users: readonly UserView[], paged: boolean): string {
  const holders = users.filter((user) => user.roles.some((held) => held.role_id === role.id)).length
  return `${role.is_base ? 'Base role' : 'Tenant role'} · ${countLabel(holders, 'user')}${paged ? ' on this page' : ''} · ${countLabel(role.permissions.length, 'permission')}`
}

/** One role: what it holds, grouped by area, and the two rules that come with it. */
function RoleDetail({ role, users, paged }: { readonly role: RoleView; readonly users: readonly UserView[]; readonly paged: boolean }) {
  const groups = groupPermissions(role.permissions)
  return (
    <section aria-labelledby="role-detail-title" className="bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-col gap-space-md min-w-0">
      <div className="flex flex-col gap-0.5">
        <h3 id="role-detail-title" className="font-section-heading text-section-heading text-on-surface">{role.name}</h3>
        <p className={NOTE}>{roleFacts(role, users, paged)}</p>
      </div>
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-space-sm font-body-sm text-body-sm">
        <div className="flex items-center gap-space-xs"><Icon name={role.mfa_required ? 'key' : 'key_off'} size={16} className="text-secondary" /><dt className="sr-only">Authenticator app</dt><dd>{role.mfa_required ? 'Needs an authenticator app' : 'No authenticator app required'}</dd></div>
        <div className="flex items-center gap-space-xs"><Icon name={role.privileged ? 'how_to_reg' : 'person'} size={16} className="text-secondary" /><dt className="sr-only">Second admin</dt><dd>{role.privileged ? 'Granting it needs a second admin' : 'Granting it takes effect at once'}</dd></div>
      </dl>
      {groups.length === 0
        ? <p className={NOTE}>This role holds no permission.</p>
        : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-space-lg gap-y-space-md">
            {groups.map((group) => (
              <div key={group.area} className="flex flex-col gap-1">
                <h4 className="font-caption text-caption text-secondary uppercase tracking-wider font-semibold">{group.area}</h4>
                <ul className="flex flex-col gap-0.5 font-body-sm text-body-sm text-on-surface">
                  {group.labels.map((label) => <li key={label} className="flex items-start gap-space-xs"><Icon name="check" size={14} className="mt-0.5 text-tertiary shrink-0" />{label}</li>)}
                </ul>
              </div>
            ))}
          </div>
        )}
    </section>
  )
}

/** SC-28 roles tab: one role at a time (what it holds), the permission matrix of every role behind "Compare roles", and new tenant roles. */
export function RolesTab({ roles, users = [], usersPaged = false, onChanged }: {
  readonly roles: Resource<readonly RoleView[]>
  /** The loaded users: how many hold each role. */
  readonly users?: readonly UserView[]
  readonly usersPaged?: boolean
  readonly onChanged: () => void
}) {
  const { readOnly } = useSession()
  const [creating, setCreating] = useState(false)
  const [chosen, setChosen] = useState<string | null>(null)
  const catalogue = Array.isArray(roles.meta.permissions) ? roles.meta.permissions.filter((item): item is string => typeof item === 'string') : []
  const rows = roles.data ?? []
  const matrix = matrixOf(rows, catalogue)
  const selected = rows.find((role) => role.id === chosen) ?? rows[0]
  return (
    <div className="flex flex-col gap-space-md">
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <p className={NOTE}>Base roles are the same for every tenant and cannot be changed. Start a tenant role from one to adjust it.</p>
        {!readOnly && roles.data !== null && <Button icon="add" onClick={() => setCreating(true)}>Create role</Button>}
      </div>
      {roles.loading && <LoadingState label="Loading roles" />}
      {roles.error !== null && <LoadFailure error={roles.error} onRetry={roles.reload} section />}
      {selected !== undefined && (
        <div className="grid grid-cols-1 lg:grid-cols-[16rem_minmax(0,1fr)] gap-space-md items-start">
          <div className="lg:hidden">
            <Select label="Role" value={selected.id} options={rows.map((role) => ({ value: role.id, label: `${role.name}${role.is_base ? '' : ' (tenant role)'}` }))} onChange={(event) => setChosen(event.target.value)} />
          </div>
          <nav aria-label="Roles" className="max-lg:hidden">
            <ul className="flex flex-col gap-0.5">
              {rows.map((role) => (
                <li key={role.id}>
                  <button type="button" aria-current={role.id === selected.id ? 'true' : undefined} onClick={() => setChosen(role.id)}
                    className={`w-full text-left px-space-sm py-space-xs rounded flex flex-col ${FOCUS_RING} ${role.id === selected.id ? 'bg-primary-fixed text-primary' : 'hover:bg-surface-container text-on-surface'}`}>
                    <span className="font-body-sm text-body-sm font-semibold">{role.name}</span>
                    <span className="font-caption text-caption text-secondary">{role.is_base ? 'Base role' : 'Tenant role'} · {countLabel(role.permissions.length, 'permission')}</span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <RoleDetail role={selected} users={users} paged={usersPaged} />
        </div>
      )}
      <Disclosure summary="Compare roles" meta={`${rows.length} roles, ${catalogue.length} permissions`}>
        <p className={`${NOTE} pb-space-sm`}>Every permission of every role in one grid. It scrolls sideways; the permission names stay in view.</p>
        <DataTable
          bare
          caption={`Permission matrix: what ${rows.length === 1 ? 'the role' : `each of the ${rows.length} roles`} may do`}
          columns={matrix.columns}
          rows={matrix.rows}
          rowKey={(row) => row.key}
          loading={roles.loading}
          error={tableError(roles)}
          empty={{ title: 'No roles.' }}
          stackOnPhone={false}
          stickyFirstColumn
          density="compact"
        />
      </Disclosure>
      {creating && (
        <CreateRoleDialog
          roles={rows}
          catalogue={catalogue}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false)
            onChanged()
          }}
        />
      )}
    </div>
  )
}
