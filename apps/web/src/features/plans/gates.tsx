'use client'

import Link from 'next/link'
import { Disclosure } from '../../components/disclosure'
import { Icon } from '../../components/icon'
import { countLabel } from '../../lib/format'
import { GATE_LABELS, versionPage } from './format'
import type { GateName, VersionView } from './types'

/** Gates the version does not meet yet. */
export const openGates = (version: Pick<VersionView, 'gates'>): readonly GateName[] => (Object.keys(GATE_LABELS) as GateName[]).filter((gate) => !version.gates[gate])

/** "4 checks open" or "All checks pass": the one phrase every place that sums the gates uses. */
export const gateSummary = (version: Pick<VersionView, 'gates'>): string => {
  const open = openGates(version).length
  return open === 0 ? 'All checks pass' : `${countLabel(open, 'check')} open`
}

interface GateRow {
  readonly gate: GateName
  /** What is missing, with its count ("1 of 5 fails"). */
  readonly detail?: string
  /** The tab (or the draft fields) that fixes it. */
  readonly fix: { readonly label: string; readonly tab: string } | 'fields'
}

/** Each of the seven gates with its count and where to fix it, from the version's own data. */
function rowsOf(version: VersionView): readonly GateRow[] {
  const failing = version.goldens.filter((golden) => golden.last_result?.status === 'fail').length
  const notRun = version.goldens.filter((golden) => golden.last_result === null).length
  const goldenDetail = version.goldens.length === 0 ? 'No golden dataset yet'
    : failing > 0 ? `${failing} of ${version.goldens.length} fail${failing === 1 ? 's' : ''}`
      : notRun > 0 ? `${notRun} of ${version.goldens.length} not run yet` : undefined
  const uncovered = version.uncovered_extension_rules
  return [
    { gate: 'validation', detail: version.validation.errors.length === 0 ? undefined : countLabel(version.validation.errors.length, 'error'), fix: { label: 'Rules', tab: 'rules' } },
    { gate: 'crediting_event', fix: 'fields' },
    { gate: 'goldens', detail: goldenDetail, fix: { label: 'Golden datasets', tab: 'goldens' } },
    { gate: 'coverage', detail: uncovered.length === 0 ? undefined : `${uncovered.join(', ')} ${uncovered.length === 1 ? 'has' : 'have'} no golden case`, fix: { label: 'Golden datasets', tab: 'goldens' } },
    { gate: 'guardrails', detail: version.guardrails.outstanding.length === 0 ? undefined : `${version.guardrails.outstanding.length} open`, fix: { label: 'Guardrails', tab: 'guardrails' } },
    { gate: 'simulation', detail: 'Run a simulation of this exact version', fix: { label: 'Simulations', tab: 'simulations' } },
    { gate: 'transitions', detail: version.missing_transitions.length === 0 ? undefined : `Undeclared: ${version.missing_transitions.join(', ')}`, fix: { label: 'Transitions', tab: 'transitions' } },
  ]
}

const TITLES: Readonly<Partial<Record<VersionView['state'], string>>> = { draft: 'Before you submit', in_review: 'Before it is approved', approved: 'Before you schedule' }

/**
 * The version's gates (D-B3-04) as one list, the only one on the page: each with its state, what is missing and a link to
 * where it is fixed. Open while the draft still has checks to clear; a closed disclosure with the summary otherwise.
 */
export function GateList({ version, planId, canEdit }: { readonly version: VersionView; readonly planId: string; readonly canEdit: boolean }) {
  const open = openGates(version)
  const base = versionPage(planId, version.version)
  return (
    <Disclosure id="gates" summary={TITLES[version.state] ?? 'Checks'} meta={gateSummary(version)} defaultOpen={version.state === 'draft' && open.length > 0}>
      <ul aria-label="Checks before submission and scheduling" className="flex flex-col divide-y divide-surface-container">
        {rowsOf(version).map((row) => {
          const met = version.gates[row.gate]
          return (
            <li key={row.gate} className="flex flex-wrap items-center gap-x-space-sm gap-y-space-xxs py-space-xs">
              <Icon name={met ? 'check_circle' : 'cancel'} size={18} className={met ? 'text-tertiary' : 'text-error'} />
              <span className={`font-body-md text-body-md ${met ? 'text-on-surface' : 'text-on-surface font-semibold'}`}>{GATE_LABELS[row.gate]}</span>
              <span className="sr-only">{met ? '(met)' : '(not met)'}</span>
              {!met && row.detail !== undefined && <span className="font-body-sm text-body-sm text-secondary">{row.detail}</span>}
              {!met && (row.fix === 'fields'
                ? canEdit && <a href="#draft-fields" className="ml-auto inline-flex items-center min-h-6 font-body-sm text-body-sm text-primary font-semibold hover:underline">Choose it in the draft fields</a>
                : <Link href={`${base}?tab=${row.fix.tab}`} className="ml-auto inline-flex items-center min-h-6 font-body-sm text-body-sm text-primary font-semibold hover:underline">Open {row.fix.label.toLowerCase()}</Link>)}
            </li>
          )
        })}
      </ul>
    </Disclosure>
  )
}
