import { describe, expect, it } from 'vitest'
import { assertSeedable } from '../seed.js'
import { credentialLines } from './seed-test-access.js'

const access = { password: 'Example-Password-1', totpSecret: 'JBSWY3DPEHPK3PXP' }

describe('test access kit', () => {
  it('lists every access level with the shared password and authenticator secret', () => {
    const text = credentialLines(access, ['member@acme.example (DE-A: distributor)']).join('\n')
    expect(text).toContain('password (every account): Example-Password-1')
    expect(text).toContain('JBSWY3DPEHPK3PXP')
    expect(text).toContain('/signin/vendor')
    expect(text).toContain('/portal/signin')
    expect(text).toContain('member@acme.example')
    expect(text).toContain('executive@<company>.example')
  })

  it('says so when there are no portal members to sign in', () => {
    expect(credentialLines(access, []).join('\n')).toContain('none (needs the e2e participants')
  })

  it('is allowed only where a fixed password is allowed: development and browser-test databases on this machine', () => {
    const local = { database: 'nmp_e2e', serverAddress: '127.0.0.1' }
    expect(() => assertSeedable('development', local, true, false)).not.toThrow()
    expect(() => assertSeedable('production', local, true, false)).toThrow()
    expect(() => assertSeedable('development', { database: 'nmp_test', serverAddress: '127.0.0.1' }, true, false)).toThrow()
    expect(() => assertSeedable('development', { database: 'nmp_e2e', serverAddress: '10.0.0.5' }, true, false)).toThrow()
    expect(() => assertSeedable('production', { database: 'prod', serverAddress: '10.0.0.5' }, true, true)).toThrow()
  })
})
