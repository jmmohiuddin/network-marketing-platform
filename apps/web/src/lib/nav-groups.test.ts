import { describe, expect, it } from 'vitest'
import { groupNavigation, GROUPING_THRESHOLD } from './nav-groups'

const item = (key: string) => ({ key, path: `/${key}`, label: key })
const KEYS = ['overview', 'compliance', 'imports', 'users', 'settings', 'markets', 'people', 'cases', 'orders', 'late', 'periods', 'plans', 'ledger', 'payouts', 'reconciliation', 'privacy']

describe('groupNavigation', () => {
  it('keeps one flat unlabelled list for a short navigation', () => {
    const items = KEYS.slice(0, GROUPING_THRESHOLD - 1).map(item)
    expect(groupNavigation(items)).toEqual([{ id: 'all', label: null, items }])
  })

  it('groups a long navigation by task, in a fixed order, whatever order the server sends', () => {
    const groups = groupNavigation(KEYS.map(item))
    expect(groups.map((group) => group.label)).toEqual([null, 'Commissions', 'Money', 'People and orders', 'Compliance', 'Administration'])
    expect(groups.find((group) => group.id === 'commissions')?.items.map((entry) => entry.key)).toEqual(['periods', 'late', 'plans'])
    expect(groups.find((group) => group.id === 'admin')?.items.map((entry) => entry.key)).toEqual(['settings', 'markets', 'users'])
  })

  it('drops empty sections and never loses or duplicates an entry', () => {
    const items = ['people', 'orders', 'ledger', 'payouts', 'cases', 'settings'].map(item)
    const groups = groupNavigation(items)
    expect(groups.map((group) => group.id)).toEqual(['money', 'people', 'compliance', 'admin'])
    expect(groups.flatMap((group) => group.items).map((entry) => entry.key).sort()).toEqual(items.map((entry) => entry.key).sort())
  })

  it('puts a key it does not know in a trailing unlabelled section', () => {
    const groups = groupNavigation([...KEYS.slice(0, 6).map(item), item('new_page')])
    const last = groups[groups.length - 1]!
    expect(last).toMatchObject({ id: 'more', label: null })
    expect(last.items.map((entry) => entry.key)).toEqual(['new_page'])
  })
})
