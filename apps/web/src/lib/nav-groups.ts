/**
 * Staff sidebar sections. The server decides WHICH pages a user may open and sends them in its own order
 * (GET /v1/me navigation); this file only decides how they are grouped and ordered on screen. It never adds,
 * removes or links to a page, so permissions are untouched. A key the table does not know goes to a trailing
 * unlabelled section, so a new server entry is never hidden.
 */
export interface NavGroup<T extends { readonly key: string }> {
  readonly id: string
  /** Section name; null for the unlabelled first section. */
  readonly label: string | null
  readonly items: readonly T[]
}

const SECTIONS: readonly { readonly id: string; readonly label: string | null; readonly keys: readonly string[] }[] = [
  { id: 'home', label: null, keys: ['overview'] },
  { id: 'commissions', label: 'Commissions', keys: ['periods', 'late', 'plans', 'guardrails'] },
  { id: 'money', label: 'Money', keys: ['payouts', 'reconciliation', 'ledger', 'tax'] },
  { id: 'people', label: 'People and orders', keys: ['people', 'genealogy', 'orders', 'imports', 'migration'] },
  { id: 'compliance', label: 'Compliance', keys: ['compliance', 'cases', 'privacy'] },
  { id: 'admin', label: 'Administration', keys: ['settings', 'markets', 'users', 'vendor_access', 'integrations', 'audit'] },
]

/** Below this many entries one flat list is easier to scan than labelled sections. */
export const GROUPING_THRESHOLD = 6

/** Groups the entries; empty sections are dropped and the entries keep the table's order inside a section. */
export function groupNavigation<T extends { readonly key: string }>(items: readonly T[]): readonly NavGroup<T>[] {
  if (items.length < GROUPING_THRESHOLD) return [{ id: 'all', label: null, items }]
  const known = new Set(SECTIONS.flatMap((section) => section.keys))
  const byKey = new Map(items.map((item) => [item.key, item]))
  const groups: NavGroup<T>[] = SECTIONS.map((section) => ({
    id: section.id,
    label: section.label,
    items: section.keys.flatMap((key) => {
      const item = byKey.get(key)
      return item === undefined ? [] : [item]
    }),
  })).filter((group) => group.items.length > 0)
  const rest = items.filter((item) => !known.has(item.key))
  return rest.length === 0 ? groups : [...groups, { id: 'more', label: null, items: rest }]
}
