'use client'

import { FiltersBar, type FilterChip } from '../../../components/filters-bar'
import { Select, TextInput } from '../../../components/form-field'
import type { RoleView, UserView } from '../types'

/** What the Users tab narrows the loaded page to. Kept in the page so the status line can set it. */
export interface UserFilters {
  readonly query: string
  /** A role id, or '' for any. */
  readonly role: string
  /** A user state, or '' for any. */
  readonly state: string
  /** Only users who are not deactivated and have no authenticator app. */
  readonly noApp: boolean
}

export const NO_FILTERS: UserFilters = { query: '', role: '', state: '', noApp: false }

export const isFiltered = (filters: UserFilters): boolean => filters.query.trim() !== '' || filters.role !== '' || filters.state !== '' || filters.noApp

/** A user who is not deactivated and has not set up the authenticator app. */
export const lacksApp = (user: UserView): boolean => user.state !== 'deactivated' && !user.mfa_enrolled

/** The users that pass every filter (the API pages users by cursor and has no filters, so this is the loaded page). */
export function filterUsers(users: readonly UserView[], filters: UserFilters): readonly UserView[] {
  const text = filters.query.trim().toLowerCase()
  return users.filter((user) => (
    (text === '' || `${user.display_name ?? ''} ${user.email}`.toLowerCase().includes(text))
    && (filters.role === '' || user.roles.some((role) => role.role_id === filters.role))
    && (filters.state === '' || user.state === filters.state)
    && (!filters.noApp || lacksApp(user))
  ))
}

const STATE_LABELS: Readonly<Record<string, string>> = { active: 'Active', invited: 'Invited', deactivated: 'Deactivated' }

export interface UserFilterBarProps {
  readonly filters: UserFilters
  readonly onChange: (filters: UserFilters) => void
  readonly roles: readonly RoleView[]
  readonly users: readonly UserView[]
}

/** Search by person, role, state and "no authenticator app" over the users on the page; applied filters are chips. */
export function UserFilterBar({ filters, onChange, roles, users }: UserFilterBarProps) {
  const states = [...new Set(users.map((user) => user.state))].sort()
  const roleName = roles.find((role) => role.id === filters.role)?.name
  const chips: FilterChip[] = [
    ...(filters.query.trim() === '' ? [] : [{ key: 'query', label: `Search: ${filters.query.trim()}`, onRemove: () => onChange({ ...filters, query: '' }) }]),
    ...(filters.role === '' ? [] : [{ key: 'role', label: `Role: ${roleName ?? 'Role'}`, onRemove: () => onChange({ ...filters, role: '' }) }]),
    ...(filters.state === '' ? [] : [{ key: 'state', label: `State: ${STATE_LABELS[filters.state] ?? filters.state}`, onRemove: () => onChange({ ...filters, state: '' }) }]),
    ...(filters.noApp ? [{ key: 'noApp', label: 'Authenticator app: not set up yet', onRemove: () => onChange({ ...filters, noApp: false }) }] : []),
  ]
  return (
    <FiltersBar label="Filter users" chips={chips} onClear={() => onChange(NO_FILTERS)} collapseOnPhone>
      <TextInput label="Search by name or email" type="search" icon="search" value={filters.query} onChange={(event) => onChange({ ...filters, query: event.target.value })} />
      <Select label="Has role" value={filters.role} options={[{ value: '', label: 'Any role' }, ...roles.map((role) => ({ value: role.id, label: role.name }))]} onChange={(event) => onChange({ ...filters, role: event.target.value })} />
      <Select label="State" value={filters.state} options={[{ value: '', label: 'Any state' }, ...states.map((state) => ({ value: state, label: STATE_LABELS[state] ?? state }))]} onChange={(event) => onChange({ ...filters, state: event.target.value })} />
      <Select label="Authenticator app" value={filters.noApp ? 'none' : ''} options={[{ value: '', label: 'Any' }, { value: 'none', label: 'Not set up yet' }]} onChange={(event) => onChange({ ...filters, noApp: event.target.value === 'none' })} />
    </FiltersBar>
  )
}
