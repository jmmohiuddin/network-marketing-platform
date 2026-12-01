'use client'

import { useState } from 'react'
import { Select } from '../../../components/form-field'
import { FormDialog } from '../form-dialog'
import { GROUPS, type RowDef } from './setting-rows'

const SETTING_ID = 'change-setting-choice'

export interface ChooseSettingDialogProps {
  /** The settings this user may change now, in page order. */
  readonly choices: readonly RowDef[]
  readonly onChoose: (setting: RowDef) => void
  readonly onClose: () => void
}

/**
 * The page's "Change a setting" action: which setting, then that setting's own change dialog. Every changeable setting is
 * here, thresholds and breach contacts included; there is no default choice, so nobody changes rounding by accident.
 */
export function ChooseSettingDialog({ choices, onChoose, onClose }: ChooseSettingDialogProps) {
  const [key, setKey] = useState('')
  const [error, setError] = useState<string | null>(null)
  function submit() {
    const chosen = choices.find((choice) => choice.key === key)
    if (chosen === undefined) {
      setError('Choose the setting to change.')
      return { items: [{ fieldId: SETTING_ID, message: 'Choose the setting to change.' }] }
    }
    onChoose(chosen)
    return { items: [] }
  }
  const groups = GROUPS.flatMap((group) => {
    const options = choices.filter((choice) => choice.group === group.id).map((choice) => ({ value: choice.key, label: choice.title }))
    return options.length === 0 ? [] : [{ label: group.title, options }]
  })
  return (
    <FormDialog title="Change a setting" size="md" submitLabel="Continue" onClose={onClose} onSubmit={submit}>
      <Select
        id={SETTING_ID}
        label="Setting"
        placeholder="Choose a setting"
        helper="Each change is saved as a new version with its reason. Money, privacy and plan-filing settings wait for a second person to approve."
        groups={groups}
        value={key}
        error={error}
        data-autofocus
        onChange={(event) => {
          setKey(event.target.value)
          setError(null)
        }}
      />
    </FormDialog>
  )
}
