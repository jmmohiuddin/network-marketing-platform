import type { ReactNode } from 'react'

/** sc_27 card title (h1); also used for the outcome screens inside the card. */
export const AUTH_TITLE = 'font-title-lg text-title-lg text-on-surface tracking-tight'
/** sc_27 card text. */
export const AUTH_TEXT = 'font-body-md text-body-md text-on-surface-variant'

export interface AuthHeaderProps {
  readonly title: string
  /** One or two sentences: what this page is for and what comes next. */
  readonly children?: ReactNode
}

/**
 * sc_27 card header: the h1 and one short explanation. The page says what it is in its title; the Stitch eyebrow
 * (an uppercase kicker with an icon above the h1) and the "Step 2 / 2" chip are not drawn (craft floor: no kicker
 * above a heading). A flow that has several steps says what comes next in its own sentence instead.
 */
export function AuthHeader({ title, children }: AuthHeaderProps) {
  return (
    <div className="flex flex-col gap-space-xs">
      <h1 className={AUTH_TITLE}>{title}</h1>
      {children !== undefined && <div className={AUTH_TEXT}>{children}</div>}
    </div>
  )
}

/** sc_27 bottom row of the card: the way back out ("Sign in as a different staff member"). */
export function AuthFooter({ children }: { readonly children: ReactNode }) {
  return <div className="flex items-center justify-between gap-space-sm text-on-surface-variant font-body-sm text-body-sm pt-space-xs">{children}</div>
}
