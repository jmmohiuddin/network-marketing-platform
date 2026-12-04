// The words the portal's client scripts need. The layout hands the shell one catalogue per request, and it travels in
// every page's HTML: the server-only prefixes below (pages rendered on the server, and the portal sign-in, which reads
// its own words) stay out of it, so a page does not carry words that only the server uses (NFR-PERF-06, BUG-132).
// A client module that uses one of these prefixes would show the key instead of the sentence: client.test.ts reads every
// client module and fails then.
import type { Catalogue } from '.'

/** Prefixes of keys only server-rendered pages and the sign-in pages use. */
export const SERVER_ONLY_PREFIXES: readonly string[] = [
  'auth.', 'invitation.', 'home.', 'attention.', 'earnings.', 'statement.', 'explanation.', 'tax_forms.', 'rank.', 'more.group.', 'dispute.state.',
]

/** Keys under those prefixes that client scripts do use (the step-up prompt's password words, the position label, a due date). */
export const CLIENT_EXCEPTIONS: ReadonlySet<string> = new Set(['auth.password', 'auth.password_required', 'rank.position', 'earnings.answer_due'])

/** The catalogue without the server-only words. */
export function clientCatalogue(catalogue: Catalogue): Readonly<Record<string, string>> {
  return Object.fromEntries(
    Object.entries(catalogue).filter(([key]) => CLIENT_EXCEPTIONS.has(key) || !SERVER_ONLY_PREFIXES.some((prefix) => key.startsWith(prefix))),
  )
}
