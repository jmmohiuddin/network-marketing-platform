'use client'

import { useLinkStatus } from 'next/link'
import { Icon } from '../../components/icon'

// Portal links do not prefetch (bytes on a slow line, NFR-PERF-06), so a tap would show nothing until the server
// answers (audit E-03). Inside a <Link> these show that the tap was received: a spinner in place of the arrow or icon.

const SPINNER = 'inline-block rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin motion-reduce:border-t-current'

/** The trailing arrow of a list row; a spinner while its page is loading. Render inside a Link. */
export function LinkChevron() {
  const { pending } = useLinkStatus()
  return pending
    ? <span aria-hidden="true" className={`${SPINNER} w-4 h-4 text-primary shrink-0`} />
    : <Icon name="chevron_right" size={20} className="text-secondary group-hover:text-primary shrink-0" />
}

/** The icon of a navigation item; a spinner while its page is loading. Render inside a Link. */
export function PendingIcon({ name }: { readonly name: string }) {
  const { pending } = useLinkStatus()
  return pending ? <span aria-hidden="true" className={`${SPINNER} w-5 h-5`} /> : <Icon name={name} size={20} />
}
