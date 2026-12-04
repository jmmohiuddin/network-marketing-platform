'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { FOCUS_RING, LinkButton } from '../../components/button'
import { Icon } from '../../components/icon'
import { useModalDialog } from '../../components/modal'

// The line explanation's frame (client island of the server-rendered statement): a 360 px side panel at ≥ 1024 px and
// before scripts run (inline, first on phones), a modal bottom sheet on phones once scripts run (sc_18). Closing it
// returns focus to the line that opened it (audit E-08): the sheet is told the opener's link.

const WIDE = '(min-width: 1024px)'

/** Whether the viewport is 1024 px or wider (line explanation as a side panel); null until read, false without matchMedia. */
function useWideScreen(): boolean | null {
  const [wide, setWide] = useState<boolean | null>(null)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      setWide(false)
      return
    }
    const query = window.matchMedia(WIDE)
    const update = () => setWide(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return wide
}

/** A selector for the link that opened the explanation (its href is a path of ids only). */
const openerOf = (lineHref: string): string => `a[href="${lineHref}"]`

export function ExplanationFrame({ title, closeLabel, closeHref, lineHref, children }: {
  readonly title: string
  readonly closeLabel: string
  readonly closeHref: string
  /** The path of the line's explanation: the link to it is where focus returns on close. */
  readonly lineHref: string
  readonly children: ReactNode
}) {
  const wide = useWideScreen()
  const router = useRouter()
  if (wide === false) {
    // replace: closing must not leave a history entry that reopens the sheet on Back.
    return <BottomSheet title={title} closeLabel={closeLabel} opener={openerOf(lineHref)} onClose={() => router.replace(closeHref)}>{children}</BottomSheet>
  }
  return (
    <aside data-side-panel aria-label={title} className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm order-first lg:order-none lg:sticky lg:top-20 flex flex-col gap-space-md">
      <ReturnFocus opener={openerOf(lineHref)} />
      {children}
      <LinkButton href={closeHref} replace prefetch={false} size="lg">{closeLabel}</LinkButton>
    </aside>
  )
}

/** When the side panel goes away while focus has nowhere to be, focus returns to the line that opened it. */
function ReturnFocus({ opener }: { readonly opener: string }) {
  useEffect(() => () => {
    const active = document.activeElement
    if (active !== null && active !== document.body && active.isConnected) return
    document.querySelector<HTMLElement>(opener)?.focus({ preventScroll: true })
  }, [opener])
  return null
}

/** sc_18 bottom sheet: modal on phones (focus trapped, Escape and the close button leave). */
function BottomSheet({ title, closeLabel, opener, onClose, children }: {
  readonly title: string
  readonly closeLabel: string
  readonly opener: string
  readonly onClose: () => void
  readonly children: ReactNode
}) {
  const dialog = useModalDialog(true, onClose, opener)
  return (
    <dialog ref={dialog.ref} aria-label={title} aria-modal="true" onKeyDown={dialog.onKeyDown} onCancel={dialog.onCancel}
      className="fixed bottom-0 top-auto left-0 right-0 m-0 w-full max-w-none max-h-[85dvh] overflow-y-auto bg-surface-container-lowest text-on-surface rounded-t-xl shadow-2xl p-space-md backdrop:bg-black/45">
      <div className="w-12 h-1.5 rounded-full bg-outline-variant mx-auto mb-space-sm" aria-hidden="true" />
      <div className="flex justify-end mb-space-sm">
        <button type="button" aria-label={closeLabel} onClick={onClose} data-autofocus
          className={`w-11 h-11 rounded-lg bg-surface-container-low flex items-center justify-center text-on-surface-variant hover:text-on-surface ${FOCUS_RING}`}>
          <Icon name="close" size={20} />
        </button>
      </div>
      {children}
    </dialog>
  )
}
