'use client'

import { useEffect, useState } from 'react'
import { FOCUS_RING } from './button'

export interface SectionIndexItem {
  /** The id of the section element on the page (the link target). */
  readonly id: string
  readonly label: string
  /** A count to the right of the label ("3 to set"). */
  readonly count?: number
  /** attention colours the count (something here needs the user). */
  readonly tone?: 'attention'
}

export interface SectionIndexProps {
  /** Names the landmark ("Settings sections"). */
  readonly label: string
  readonly items: readonly SectionIndexItem[]
}

/**
 * In-page index for a long page: a sticky list beside the content from lg, a wrapping row of links under the header
 * on smaller screens. Links are plain anchors (they work without script); the section in view is marked
 * aria-current. Put `scroll-mt` room on the sections: html already offsets anchors for the fixed header.
 */
export function SectionIndex({ label, items }: SectionIndexProps) {
  const [current, setCurrent] = useState<string | null>(items[0]?.id ?? null)
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined
    const visible = new Set<string>()
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) (entry.isIntersecting ? visible.add(entry.target.id) : visible.delete(entry.target.id))
      const first = items.find((item) => visible.has(item.id))
      if (first !== undefined) setCurrent(first.id)
    }, { rootMargin: '-72px 0px -60% 0px' })
    for (const item of items) {
      const section = document.getElementById(item.id)
      if (section !== null) observer.observe(section)
    }
    return () => observer.disconnect()
  }, [items])
  return (
    <nav aria-label={label} className="lg:sticky lg:top-20 lg:self-start">
      <ul className="flex flex-wrap gap-x-space-xs gap-y-space-xxs lg:flex-col lg:flex-nowrap">
        {items.map((item) => {
          const active = item.id === current
          return (
            <li key={item.id}>
              <a href={`#${item.id}`} aria-current={active ? 'location' : undefined}
                className={`inline-flex items-center justify-between gap-space-sm min-h-9 lg:w-full px-space-sm rounded font-body-sm text-body-sm transition-colors ${FOCUS_RING} ${active ? 'bg-primary-fixed text-primary font-semibold' : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'}`}>
                {item.label}
                {item.count !== undefined && item.count > 0 && (
                  <span className={`px-1.5 rounded-full text-[11px] font-semibold ${item.tone === 'attention' ? 'bg-amber-100 text-amber-900' : 'bg-secondary-container text-on-secondary-container'}`}>{item.count}</span>
                )}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
