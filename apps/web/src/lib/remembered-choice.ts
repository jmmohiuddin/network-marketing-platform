/**
 * The last choice a person made on a page (a market, a calendar), kept in this browser only so the page opens on it
 * next time. Never authoritative: the URL still wins, and a value the page does not offer any more is ignored.
 * Storage can be blocked or full: every access is guarded and failure just means "no memory".
 */
const PREFIX = 'nmp.choice.'

export function readRemembered(key: string, allowed?: readonly string[]): string | null {
  try {
    const value = window.localStorage.getItem(PREFIX + key)
    if (value === null) return null
    return allowed === undefined || allowed.includes(value) ? value : null
  } catch {
    return null
  }
}

export function remember(key: string, value: string): void {
  try {
    window.localStorage.setItem(PREFIX + key, value)
  } catch {
    // no memory is acceptable
  }
}
