import { readdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { CATALOGUES } from '.'
import { clientCatalogue, CLIENT_EXCEPTIONS, SERVER_ONLY_PREFIXES } from './client'

// The shell's catalogue leaves out the words only the server uses (they would travel in every page). This reads every
// client module of the portal and fails when one asks for a left-out word: it would show the key instead of a sentence.

const PORTAL = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const KEY_CALL = /\bt\(\s*(['"`])([^'"`]*?)\1|\bt\(\s*`([^`$]*)\$\{/g
const isLeftOut = (key: string) => !CLIENT_EXCEPTIONS.has(key) && SERVER_ONLY_PREFIXES.some((prefix) => key.startsWith(prefix))

function clientModules(): string[] {
  return readdirSync(PORTAL).filter((name) => /\.tsx?$/.test(name) && !/\.test\./.test(name))
    .filter((name) => /^'use client'/.test(readFileSync(resolve(PORTAL, name), 'utf8')))
}

describe('client catalogue', () => {
  it('keeps every word the client modules use, in both languages', () => {
    const modules = clientModules()
    expect(modules).toEqual(expect.arrayContaining(['shell.tsx', 'ui.tsx', 'notifications.tsx', 'payment-details.tsx', 'dispute.tsx']))
    const offenders: string[] = []
    for (const name of modules) {
      for (const match of readFileSync(resolve(PORTAL, name), 'utf8').matchAll(KEY_CALL)) {
        const key = match[2] ?? match[3] ?? ''
        if (key !== '' && isLeftOut(key)) offenders.push(`${name}: ${key}`)
      }
    }
    expect(offenders).toEqual([])
  })

  it('drops the sign-in and server-page words but keeps the step-up password words and the shell’s', () => {
    for (const locale of ['en', 'de'] as const) {
      const words = clientCatalogue(CATALOGUES[locale])
      expect(Object.keys(words).filter((key) => key.startsWith('auth.') || key.startsWith('invitation.')).sort()).toEqual(['auth.password', 'auth.password_required'])
      expect(words['nav.home']).toBeTypeOf('string')
      expect(words['reauth.title']).toBeTypeOf('string')
      expect(words['errors.NETWORK_ERROR']).toBeTypeOf('string')
      expect(words['notice.statement.ready.title']).toBeTypeOf('string')
      expect(words['home.latest']).toBeUndefined()
      expect(Object.keys(words).length).toBeLessThan(Object.keys(CATALOGUES[locale]).length * 0.8)
    }
  })
})
