'use client'

import { useState, type ReactNode } from 'react'
import { Button } from '../../../components/button'
import { PageHeader } from '../../../components/page-header'
import { StatusLine } from '../../../components/status-line'
import { TabPanel, Tabs } from '../../../components/tabs'
import { countLabel } from '../../../lib/format'
import { isNotAvailable } from '../../../lib/messages'
import { LoadFailure, useTabParam } from '../page-states'
import { useSession } from '../../../lib/session'
import { MARKETS_PATH, type Market } from '../../../lib/markets'
import { useResource } from '../../../lib/use-resource'
import { usePagedList } from '../resource'
import type { GrantRequest, RoleView, UserView } from '../types'
import { ApprovalsTab } from './approvals-tab'
import { InviteDialog } from './invite-dialog'
import { RolesTab } from './roles-tab'
import { lacksApp, NO_FILTERS, type UserFilters } from './user-filters'
import { UsersTable } from './users-table'

const ID_PREFIX = 'users-roles'
// shortcut: one page of up to 200 pending requests feeds the tab count and the "waiting" chips; page further when
// tenants routinely have more open grant requests.
const PENDING_PAGE_SIZE = 200

/** A sentence part that does something (narrows the list, opens a tab): a link-looking button inside the status line. */
function Part({ onClick, children }: { readonly onClick: () => void; readonly children: ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      className="inline-flex items-center min-h-6 font-semibold text-primary underline underline-offset-2 hover:text-primary-container rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
      {children}
    </button>
  )
}

/** SC-28 Users and roles (FR-IAM-003, API-40): users, roles, pending approvals of privileged grants. */
export function UsersPage() {
  const { readOnly } = useSession()
  const users = usePagedList<UserView>('/v1/users')
  const roles = useResource<readonly RoleView[]>('/v1/roles')
  const markets = useResource<readonly Market[]>(MARKETS_PATH)
  const pending = usePagedList<GrantRequest>('/v1/role-grant-requests', { state: 'pending', limit: PENDING_PAGE_SIZE })
  const [inviting, setInviting] = useState(false)
  const [filters, setFilters] = useState<UserFilters>(NO_FILTERS)
  const pendingKnown = !pending.loading && pending.error === null
  const tabs = [
    { id: 'users', label: 'Users' },
    { id: 'roles', label: 'Roles' },
    { id: 'approvals', label: 'Pending approvals', ...(pendingKnown ? { count: pending.rows.length, ...(pending.rows.length > 0 ? { tone: 'attention' as const } : {}) } : {}) },
  ]
  const [tab, selectTab] = useTabParam(tabs)
  const failure = [users.error, roles.error].find(isNotAvailable)
  if (failure !== undefined) return <LoadFailure error={failure} onRetry={users.reload} />
  const refresh = () => {
    users.reload()
    pending.reload()
  }
  const roleRows = roles.data ?? []
  const paged = users.pagination.hasNext || users.pagination.hasPrevious
  const withoutApp = users.rows.filter(lacksApp).length
  const waiting = pendingKnown ? pending.rows.length : 0
  const known = !users.loading && users.error === null
  return (
    <>
      <PageHeader
        title="Users and roles"
        summary="Invite people, give them roles, and decide the grants that need a second admin."
        actions={readOnly ? undefined : <Button variant="primary" icon="person_add" data-testid="primary-action" onClick={() => setInviting(true)}>Invite user</Button>}
      />
      {known && (
        <StatusLine tone={waiting > 0 ? 'attention' : 'neutral'} icon="group">
          {countLabel(users.rows.length, 'user')}{paged && ' on this page'}
          {withoutApp > 0 && <>{' · '}<Part onClick={() => { selectTab('users'); setFilters({ ...NO_FILTERS, noApp: true }) }}>{withoutApp} without an authenticator app</Part></>}
          {waiting > 0 && <>{' · '}<Part onClick={() => selectTab('approvals')}>{countLabel(waiting, 'grant')} waiting for a second admin</Part></>}
        </StatusLine>
      )}
      <div data-testid="card">
        <Tabs label="Users and roles" idPrefix={ID_PREFIX} tabs={tabs} selected={tab} onSelect={selectTab} />
        <TabPanel idPrefix={ID_PREFIX} tabId={tab}>
          {tab === 'users' && <UsersTable users={users} roles={roleRows} markets={markets} pending={pending.rows} onChanged={refresh} listSelector={`#${ID_PREFIX}-panel-users`} filters={filters} onFilters={setFilters} />}
          {tab === 'roles' && <RolesTab roles={roles} users={users.rows} usersPaged={paged} onChanged={roles.reload} />}
          {tab === 'approvals' && <ApprovalsTab requests={pending} roles={roleRows} markets={markets.data ?? []} users={users.rows} onChanged={refresh} listSelector={`#${ID_PREFIX}-panel-approvals`} />}
        </TabPanel>
      </div>
      {inviting && (
        <InviteDialog
          onClose={() => setInviting(false)}
          onInvited={() => {
            setInviting(false)
            users.reload()
          }}
        />
      )}
    </>
  )
}
