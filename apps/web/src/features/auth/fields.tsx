'use client'

import { useId, useState, type ComponentProps } from 'react'
import { FOCUS_RING } from '../../components/button'
import { FormField, TEXTAREA_CLASS, TOUCH_INPUT_CLASS, type FieldLabelProps } from '../../components/form-field'

// The card pages (sign-in, invitation, public form) are used on phones: 44 px tall fields with 16 px text, so the
// browser does not zoom into a field and a thumb hits it (guidelines §6.9). The shared TextInput is the 32 px staff field.

export type TouchInputProps = FieldLabelProps & Omit<ComponentProps<'input'>, 'id' | 'className'>

/** A text, email or search field at touch size, with its label, helper and error. */
export function TouchInput({ label, helper, error, optional, id, ...input }: TouchInputProps) {
  return (
    <FormField label={label} helper={helper} error={error} optional={optional} id={id}>
      {(control) => <input {...input} {...control} className={TOUCH_INPUT_CLASS} />}
    </FormField>
  )
}

export type TouchTextAreaProps = FieldLabelProps & Omit<ComponentProps<'textarea'>, 'id' | 'className'>

/** A multi-line field with 16 px text (no zoom into the field on a phone). */
export function TouchTextArea({ label, helper, error, optional, id, ...textarea }: TouchTextAreaProps) {
  return (
    <FormField label={label} helper={helper} error={error} optional={optional} id={id}>
      {(control) => <textarea {...textarea} {...control} className={`${TEXTAREA_CLASS.replace('font-body-sm text-body-sm', 'font-body-lg text-body-lg')} min-h-24 resize-y`} />}
    </FormField>
  )
}

export interface PasswordFieldWords {
  /** The button's accessible names: "Show password" / "Hide password". */
  readonly show: string
  readonly hide: string
  /** What the button says on screen ("Show" / "Hide"); contained in the accessible name (WCAG 2.5.3). */
  readonly showShort: string
  readonly hideShort: string
}

export const ENGLISH_PASSWORD_WORDS: PasswordFieldWords = { show: 'Show password', hide: 'Hide password', showShort: 'Show', hideShort: 'Hide' }

export type PasswordFieldProps = FieldLabelProps & Omit<ComponentProps<'input'>, 'id' | 'className' | 'type'> & {
  /** The toggle's names in the page's language; English when absent. */
  readonly words?: PasswordFieldWords
}

/**
 * A password field with a "Show password" toggle. Seeing what was typed is the fix for the most common failed sign-in
 * on a phone (a mistyped password) and for choosing a long one. The field stays a password field until asked.
 */
export function PasswordField({ label, helper, error, optional, id, words = ENGLISH_PASSWORD_WORDS, ...input }: PasswordFieldProps) {
  const [shown, setShown] = useState(false)
  const generated = useId()
  const controlId = id ?? generated
  return (
    <FormField label={label} helper={helper} error={error} optional={optional} id={controlId}>
      {(control) => (
        <div className="relative flex items-center w-full">
          <input {...input} {...control} type={shown ? 'text' : 'password'} autoCapitalize="none" spellCheck={false} className={`${TOUCH_INPUT_CLASS} pr-20`} />
          <button type="button" aria-controls={controlId} aria-label={shown ? words.hide : words.show} onClick={() => setShown((value) => !value)}
            className={`absolute right-0 inset-y-0 min-w-16 px-space-sm rounded-r font-body-sm text-body-sm font-semibold text-primary hover:underline ${FOCUS_RING} focus-visible:-outline-offset-2`}>
            {shown ? words.hideShort : words.showShort}
          </button>
        </div>
      )}
    </FormField>
  )
}
