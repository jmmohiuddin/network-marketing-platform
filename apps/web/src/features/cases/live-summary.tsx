'use client'

import { useEffect, useRef, type MouseEvent } from 'react'
import type { SummaryItem } from '../../components/error-summary'

function focusField(event: MouseEvent<HTMLAnchorElement>, fieldId: string) {
  const field = document.getElementById(fieldId)
  if (field === null) return
  event.preventDefault()
  field.focus()
}

/**
 * The error summary of a form that corrects itself: the list is recomputed on every change, so a mistake leaves it as
 * soon as it is fixed. Focus moves to it only when `focusKey` changes (a submit), never while someone is typing.
 * Looks and reads like ErrorSummary, which focuses on every new list and so cannot show a live one.
 */
export function LiveSummary({ items, focusKey, title = 'There is a problem' }: { readonly items: readonly SummaryItem[]; readonly focusKey: number; readonly title?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (focusKey > 0) ref.current?.focus()
  }, [focusKey])
  if (items.length === 0) return null
  return (
    <div ref={ref} className="p-space-sm bg-error-container/30 border border-error/40 rounded flex flex-col gap-space-xs focus:outline focus:outline-2 focus:outline-primary" role="alert" tabIndex={-1}>
      <h2 className="font-section-heading text-section-heading text-error">{title}</h2>
      <ul className="list-disc pl-space-md font-body-sm text-body-sm text-on-surface space-y-0.5">
        {items.map((item) => (
          <li key={`${item.fieldId ?? 'form'}:${item.message}`}>
            {item.fieldId === undefined
              ? item.message
              : <a className="text-primary underline" href={`#${item.fieldId}`} onClick={(event) => focusField(event, item.fieldId!)}>{item.message}</a>}
          </li>
        ))}
      </ul>
    </div>
  )
}
