'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { useApi } from '../../../components/api-provider'
import { useSession } from '../../../lib/session'
import { Avatar } from '../../../components/avatar'
import { Button, IconButton } from '../../../components/button'
import { Icon } from '../../../components/icon'
import { ConfirmDialog } from '../../../components/modal'
import { RowMenu, type RowMenuItem } from '../../../components/row-menu'
import { StatusBadge } from '../../../components/status-badge'
import { DataTable, type DataTableColumn } from '../../../components/data-table'
import { useToast } from '../../../components/toast'
import { countLabel } from '../../../lib/format'
import type { Market } from '../../../lib/markets'
import type { Resource } from '../../../lib/use-resource'
import { formatDateTime, marketScopeLabel } from '../format'
import { tableError, useIdempotencyKey, type PagedList } from '../resource'
import type { GrantRequest, RoleView, UserRole, UserView } from '../types'
import { CHIP, MONO, NOTE } from '../ui'
import { GrantDialog } from './grant-dialog'
import { UserDrawer } from './related-drawer'
import { filterUsers, isFiltered, NO_FILTERS, UserFilterBar, type UserFilters } from './user-filters'

type UserAction =
  | { readonly kind: 'grant'; readonly user: UserView }
  | { readonly kind: 'resend'; readonly user: UserView }
  | { readonly kind: 'deactivate'; readonly user: UserView }
  | { readonly kind: 'revoke'; readonly user: UserView; readonly role: UserRole }

export interface UsersTableProps {
  readonly users: PagedList<UserView>
  readonly roles: readonly RoleView[]
  /** GET /v1/markets: scopes are shown by market code and chosen from this list. */
  readonly markets: Resource<readonly Market[]>
  /** Pending grant requests: shown as pending next to the user they are for. */
  readonly pending: readonly GrantRequest[]
  /** Something changed: reload users and requests. */
  readonly onChanged: () => void
  /** Selector of the users list, focused after an action that removes the opener's row (BUG-028). */
  readonly listSelector: string
  /** What the loaded page is narrowed to, and how it changes (the status line sets one of them). */
  readonly filters: UserFilters
  readonly onFilters: (filters: UserFilters) => void
}

/** sc_28 role chip and its market scope (globe icon), read as "Role · scope". */
function RoleLine({ name, scope }: { readonly name: string; readonly scope: string }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className={CHIP}>{name}</span>
      <span className="sr-only"> · </span>
      <span className="inline-flex items-center gap-1 text-on-surface-variant"><Icon name="public" size={14} className="text-secondary" />{scope}</span>
    </span>
  )
}

/** sc_28 staff member cell: initials avatar, name, email. */
function MemberCell({ user }: { readonly user: UserView }) {
  return (
    <div className="flex items-center gap-space-xs">
      <Avatar name={user.display_name} email={user.email} />
      <div className="flex flex-col min-w-0">
        <span className="font-semibold text-on-surface truncate leading-tight">{user.display_name ?? user.email}</span>
        {user.display_name !== null && <span className="font-caption text-caption text-secondary font-normal truncate">{user.email}</span>}
      </div>
      {/* On a phone the State line is left out of the card: only a state worth noticing is shown, beside the name. */}
      {user.state !== 'active' && <span className="sm:hidden ml-auto"><StatusBadge state={user.state} /></span>}
    </div>
  )
}

/** How the person signs in: the authenticator app state (a statement, never a button label) and the last sign-in. */
function SignInCell({ user }: { readonly user: UserView }) {
  return (
    <div className="flex flex-col items-start gap-0.5">
      {user.mfa_enrolled
        ? <span className="inline-flex items-center gap-1 px-space-xs py-0.5 rounded text-[11px] font-caption font-medium bg-tertiary-fixed text-on-tertiary-fixed"><Icon name="key" size={13} />App active</span>
        : <span className="inline-flex items-center gap-1 px-space-xs py-0.5 rounded text-[11px] font-caption font-medium bg-surface-container-high text-on-surface"><Icon name="key_off" size={13} />No app yet</span>}
      <span className={`${MONO} text-on-surface-variant whitespace-nowrap font-normal`}>{user.last_sign_in_at === null ? 'Never signed in' : `Last ${formatDateTime(user.last_sign_in_at)}`}</span>
    </div>
  )
}

function RolesCell({ user, pending, roleNames, markets, onRevoke }: {
  readonly user: UserView
  readonly pending: readonly GrantRequest[]
  readonly markets: readonly Market[]
  readonly roleNames: ReadonlyMap<string, string>
  /** Absent: read-only (no Revoke). */
  readonly onRevoke?: (role: UserRole) => void
}) {
  const waiting = pending.filter((request) => request.user_id === user.id)
  if (user.roles.length === 0 && waiting.length === 0) return <span className={NOTE}>No role</span>
  return (
    <ul className="flex flex-col gap-space-xs">
      {user.roles.map((role) => (
        <li key={role.assignment_id} className="flex flex-wrap items-center gap-space-xs">
          <RoleLine name={role.name} scope={`${marketScopeLabel(role.market_ids, markets)}${role.valid_to === null ? '' : ` · until ${formatDateTime(role.valid_to)}`}`} />
          {onRevoke !== undefined && <IconButton icon="close" label={`Revoke ${role.name} from ${user.email}`} onClick={() => onRevoke(role)} />}
        </li>
      ))}
      {waiting.map((request) => (
        <li key={request.id} className="flex flex-wrap items-center gap-space-xs">
          <RoleLine name={roleNames.get(request.role_id) ?? 'Role'} scope={marketScopeLabel(request.market_ids, markets)} />
          <StatusBadge state="pending" label="Waiting for a second admin" />
        </li>
      ))}
    </ul>
  )
}

function ResendDialog({ user, onClose, onDone }: { readonly user: UserView; readonly onClose: () => void; readonly onDone: () => void }) {
  const api = useApi()
  const toast = useToast()
  const idempotencyKey = useIdempotencyKey()
  return (
    <ConfirmDialog
      open
      title="Resend invitation"
      consequence={`${user.email} gets a new link by email. The earlier link stops working.`}
      confirmLabel="Resend invitation"
      onCancel={onClose}
      onConfirm={async () => {
        await api.post(`/v1/users/${user.id}/invitation`, undefined, { idempotencyKey })
        toast({ message: `A new invitation was sent to ${user.email}.` })
        onDone()
      }}
    />
  )
}

/** SC-28 users tab: users with roles, market scopes, sign-in state; assign and revoke roles, resend, deactivate. */
export function UsersTable({ users, roles, markets, pending, onChanged, listSelector, filters, onFilters }: UsersTableProps) {
  const { me, readOnly } = useSession()
  const api = useApi()
  const toast = useToast()
  const [action, setAction] = useState<UserAction | null>(null)
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  // The user drawer is kept in the URL as ?user= (UI_UX §4.7).
  const inspected = users.rows.find((user) => user.id === params.get('user'))
  const inspect = (id: string | null) => {
    const next = new URLSearchParams(params)
    if (id === null) next.delete('user')
    else next.set('user', id)
    router.replace(next.size === 0 ? pathname : `${pathname}?${next.toString()}`)
  }
  const roleNames = new Map(roles.map((role) => [role.id, role.name]))
  const close = () => setAction(null)
  const done = () => {
    setAction(null)
    onChanged()
  }
  // The audit log filters by actor (?actor_id=), so one person's events are a step away when the viewer may read it.
  const canReadAudit = me.navigation.some((entry) => entry.path === '/settings/audit')
  const menuOf = (user: UserView): RowMenuItem[] => [
    { label: 'Declared related participants', ariaLabel: `Declared related participants of ${user.email}`, icon: 'family_restroom', onSelect: () => inspect(user.id) },
    ...(canReadAudit ? [{ label: 'View audit log', ariaLabel: `View audit log of ${user.email}`, icon: 'history_edu', onSelect: () => router.push(`/settings/audit?actor_id=${user.id}`) }] : []),
    ...(!readOnly && user.state === 'invited' ? [{ label: 'Resend invitation', ariaLabel: `Resend invitation to ${user.email}`, icon: 'forward_to_inbox', onSelect: () => setAction({ kind: 'resend', user }) }] : []),
    ...(!readOnly && user.state !== 'deactivated' ? [{ label: 'Deactivate', ariaLabel: `Deactivate ${user.email}`, icon: 'person_off', destructive: true, onSelect: () => setAction({ kind: 'deactivate', user }) }] : []),
  ]
  const columns: readonly DataTableColumn<UserView>[] = [
    { key: 'user', header: 'Person', cell: (user) => <MemberCell user={user} /> },
    { key: 'roles', header: 'Roles', cell: (user) => <RolesCell user={user} pending={pending} roleNames={roleNames} markets={markets.data ?? []} onRevoke={readOnly ? undefined : (role) => setAction({ kind: 'revoke', user, role })} /> },
    { key: 'signin', header: 'Sign-in', cell: (user) => <SignInCell user={user} /> },
    { key: 'state', header: 'State', phone: 'hide', cell: (user) => <StatusBadge state={user.state} /> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'end',
      phone: 'footer',
      cell: (user) => (
        <div className="flex items-center justify-end gap-space-xs">
          {!readOnly && user.state !== 'deactivated' && (
            <Button size="sm" aria-label={`Assign role to ${user.email}`} onClick={() => setAction({ kind: 'grant', user })}>Assign role</Button>
          )}
          <RowMenu label={`More actions for ${user.email}`} items={menuOf(user)} />
        </div>
      ),
    },
  ]
  const shown = filterUsers(users.rows, filters)
  const filtered = isFiltered(filters)
  const count = shown.length
  const paged = users.pagination.hasNext || users.pagination.hasPrevious
  const ownDeactivation = action?.kind === 'deactivate' && action.user.id === me.user.id
  return (
    <div className="flex flex-col gap-space-md">
      <UserFilterBar filters={filters} onChange={onFilters} roles={roles} users={users.rows} />
      {paged && <p className={NOTE}>Filtering the {countLabel(users.rows.length, 'user')} on this page. The list is paged: use Next to see more.</p>}
      <DataTable
        caption={users.loading ? 'Users' : `${count} ${count === 1 ? 'user' : 'users'} on this page`}
        columns={columns}
        rows={shown}
        rowKey={(user) => user.id}
        loading={users.loading}
        error={tableError(users)}
        empty={filtered && users.rows.length > 0
          ? { title: 'No user matches these filters', description: `Clear the filters to see all ${countLabel(users.rows.length, 'user')}.`, icon: 'search_off', action: <Button onClick={() => onFilters(NO_FILTERS)}>Clear filters</Button> }
          : { title: 'No users yet', description: 'Invite the people who work with this tenant. They choose a password from the email and have no role until you assign one.', icon: 'group_add' }}
        pagination={users.pagination}
      />
      {inspected !== undefined && <UserDrawer user={inspected} onClose={() => inspect(null)} />}
      {action?.kind === 'grant' && <GrantDialog user={action.user} roles={roles} markets={markets} onClose={close} onGranted={done} />}
      {action?.kind === 'resend' && <ResendDialog user={action.user} onClose={close} onDone={done} />}
      <ConfirmDialog
        open={action?.kind === 'deactivate'}
        title="Deactivate user"
        consequence={action?.kind === 'deactivate'
          ? `${action.user.email} is signed out at once and can no longer sign in. Open invitations stop working. ${ownDeactivation ? 'This is your own account: you lose access. ' : ''}This cannot be undone here.`
          : ''}
        confirmLabel="Deactivate user"
        destructive
        returnFocusTo={listSelector}
        onCancel={close}
        onConfirm={async () => {
          if (action?.kind !== 'deactivate') return
          await api.post(`/v1/users/${action.user.id}/deactivate`)
          toast({ message: `${action.user.email} was deactivated.` })
          done()
        }}
      />
      <ConfirmDialog
        open={action?.kind === 'revoke'}
        title="Revoke role"
        consequence={action?.kind === 'revoke' ? `${action.user.email} loses ${action.role.name} (${marketScopeLabel(action.role.market_ids, markets.data ?? [])}) now.` : ''}
        confirmLabel="Revoke role"
        destructive
        returnFocusTo={listSelector}
        onCancel={close}
        onConfirm={async () => {
          if (action?.kind !== 'revoke') return
          await api.post(`/v1/role-assignments/${action.role.assignment_id}/revoke`)
          toast({ message: `${action.role.name} was revoked from ${action.user.email}.` })
          done()
        }}
      />
    </div>
  )
}
