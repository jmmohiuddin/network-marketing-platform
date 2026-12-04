'use client'

import { useEffect } from 'react'

/** Opens the <details> a link points at, and the ones it sits in: an anchor to a closed pass or field group must show it. */
export function openTarget(id: string): HTMLElement | null {
  const target = document.getElementById(id)
  for (let node: HTMLElement | null = target; node !== null; node = node.parentElement) {
    if (node instanceof HTMLDetailsElement) node.open = true
  }
  return target
}

/** On load and whenever the hash changes (a SectionIndex link, "Choose it in the draft fields"), open what it names. */
export function useOpenOnHash(): void {
  useEffect(() => {
    const open = () => {
      if (window.location.hash.length > 1) openTarget(decodeURIComponent(window.location.hash.slice(1)))
    }
    open()
    window.addEventListener('hashchange', open)
    return () => window.removeEventListener('hashchange', open)
  }, [])
}
