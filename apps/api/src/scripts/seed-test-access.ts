// Test access kit: one password and one authenticator secret for EVERY seeded sign-in, so each access level can be tried.
//   SEED_PASSWORD='<12+ characters>' [SEED_TOTP_SECRET=<base32>] pnpm --filter @nmp/api seed:test-access
// Run `pnpm seed` (and, for participants, `seed:e2e`) first: this script only adds to what the seed created.
//
// What it does, idempotently, to the seeded accounts (vendor operators, the staff roles of both tenants) and to three
// portal members of tenant acme: sets the password, enrols the authenticator with the one shared secret (add it to
// an authenticator app once and every account's 6-digit code is the same), and creates the portal accounts.
//
// Guards: development and browser-test databases only (nmp_dev, nmp_e2e), on this machine, never NODE_ENV=production,
// and never on a staging server: a known password there would be guessable (the seed itself refuses it).
import { closePool, type Tx } from '@nmp/db'
import { closeOwnerPool } from '@nmp/db/testing'
import { pathToFileURL } from 'node:url'
import { z } from 'zod'
import { loadConfig, type Config } from '../config.js'
import { recordAudit, recordVendorAudit } from '../lib/audit.js'
import { runInTenant, runInVendor, SYSTEM_ACTOR_ID, type ActorContext } from '../lib/db.js'
import { hashPassword, passwordSchema } from '../lib/passwords.js'
import { seal } from '../lib/secret-box.js'
import { generateTotpSecret, totpUri } from '../lib/totp.js'
import { assertSeedable, type SeedTarget } from '../seed.js'

const SYSTEM: ActorContext = { actorType: 'system', requestId: 'seed-test-access', supportSessionId: null }
const VENDOR_EMAILS = ['operator@vendor.example', 'operator2@vendor.example'] as const
const TENANT_SLUGS = ['acme', 'globex'] as const
/** The local part of every staff account the seed creates (seed.ts STAFF). */
const STAFF_LOCALS = ['admin', 'admin2', 'compliance', 'finance', 'finance2', 'analyst', 'support', 'dpo', 'dpo2', 'planadmin', 'payout', 'payout2', 'consultant', 'executive'] as const
/** Portal members of tenant acme: participant reference -> what it shows (needs the e2e fixture participants). */
const PORTAL_MEMBERS: readonly { readonly ref: string; readonly email: string; readonly note: string }[] = [
  { ref: 'DE-A', email: 'member.de-a@acme.example', note: 'distributor with a position (Team page)' },
  { ref: 'DE-B', email: 'member.de-b@acme.example', note: 'distributor, second member of the same market' },
  { ref: 'DE-K', email: 'member.de-k@acme.example', note: 'retail customer type (Customers page)' },
]

const BASE32 = /^[A-Z2-7]{16,}$/

type Print = (line: string) => void

export interface Access {
  readonly password: string
  readonly totpSecret: string
}

async function asSelf<T>(tx: Tx, userId: string, write: () => Promise<T>): Promise<T> {
  await tx.query(`SELECT set_config('app.user_id', $1, true)`, [userId])
  const result = await write()
  await tx.query(`SELECT set_config('app.user_id', $1, true)`, [SYSTEM_ACTOR_ID])
  return result
}

/** Password and shared authenticator for one existing account of the realm the transaction runs in. */
async function equip(tx: Tx, config: Config, email: string, realm: 'vendor' | 'tenant' | 'portal', access: Access, passwordHash: string): Promise<boolean> {
  const { rows } = await tx.query<{ id: string }>('SELECT id FROM user_account WHERE email = $1 AND realm = $2 AND state <> \'deactivated\'', [email, realm])
  const id = rows[0]?.id
  if (id === undefined) return false
  await asSelf(tx, id, async () => {
    await tx.query(
      `INSERT INTO password_credential (user_id, password_hash) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
      [id, passwordHash],
    )
    if (realm !== 'portal') {
      await tx.query(
        `INSERT INTO mfa_credential (user_id, type, secret_encrypted, confirmed_at) VALUES ($1, 'totp', $2, now())
         ON CONFLICT (user_id, type) DO UPDATE SET secret_encrypted = EXCLUDED.secret_encrypted, confirmed_at = coalesce(mfa_credential.confirmed_at, now()), last_used_step = NULL`,
        [id, seal(config.secretKey, access.totpSecret, id)],
      )
    }
  })
  if (realm !== 'portal') await tx.query('UPDATE user_account SET mfa_enrolled = true WHERE id = $1', [id])
  return true
}

async function tenantId(slug: string): Promise<string | undefined> {
  return runInVendor(SYSTEM_ACTOR_ID, SYSTEM, async (tx) => (await tx.query<{ id: string }>('SELECT id FROM tenant WHERE slug = $1', [slug])).rows[0]?.id)
}

/**
 * The email of an open portal account for the participant with this reference: the existing one (an account's email
 * never changes, only its erasure may), else a new active one. null when the participant does not exist.
 */
async function ensurePortalAccount(tx: Tx, member: (typeof PORTAL_MEMBERS)[number]): Promise<string | null> {
  const participant = (await tx.query<{ id: string }>(`SELECT id FROM participant WHERE external_ref = $1 AND status = 'active' AND pseudonymised_at IS NULL`, [member.ref])).rows[0]
  if (participant === undefined) return null
  const open = (await tx.query<{ email: string; state: string }>(`SELECT email, state FROM user_account WHERE realm = 'portal' AND participant_id = $1 AND state <> 'deactivated'`, [participant.id])).rows[0]
  if (open !== undefined) return open.state === 'active' ? open.email : null
  const { rows } = await tx.query<{ id: string }>(
    `INSERT INTO user_account (tenant_id, realm, participant_id, idp_subject, email, display_name, state, created_by)
     VALUES (app_tenant_id(), 'portal', $1, $2, $3, $4, 'active', NULL) RETURNING id`,
    [participant.id, `local:portal:${member.ref}`, member.email, member.ref],
  )
  await recordAudit(tx, { action: 'SEED.PORTAL_ACCOUNT_CREATED', objectType: 'user_account', objectId: rows[0]!.id })
  return member.email
}

/** Returns the portal member emails that can sign in now (an existing account keeps its own email). */
export async function seedTestAccess(config: Config, access: Access, print: Print): Promise<readonly string[]> {
  const passwordHash = await hashPassword(access.password)
  let accounts = 0
  const missing: string[] = []
  const portal: string[] = []

  await runInVendor(SYSTEM_ACTOR_ID, SYSTEM, async (tx) => {
    for (const email of VENDOR_EMAILS) {
      if (await equip(tx, config, email, 'vendor', access, passwordHash)) accounts += 1
      else missing.push(email)
    }
    await recordVendorAudit(tx, { action: 'SEED.TEST_ACCESS', objectType: 'user_account', objectId: SYSTEM_ACTOR_ID })
  })

  for (const slug of TENANT_SLUGS) {
    const id = await tenantId(slug)
    if (id === undefined) {
      missing.push(`tenant ${slug}`)
      continue
    }
    await runInTenant({ tenantId: id, userId: SYSTEM_ACTOR_ID }, SYSTEM, async (tx) => {
      for (const local of STAFF_LOCALS) {
        const email = `${local}@${slug}.example`
        if (await equip(tx, config, email, 'tenant', access, passwordHash)) accounts += 1
        else missing.push(email)
      }
      if (slug !== 'acme') return
      for (const member of PORTAL_MEMBERS) {
        const email = await ensurePortalAccount(tx, member)
        if (email === null) {
          missing.push(`portal member ${member.ref} (participant not found or account not active: run seed:e2e)`)
          continue
        }
        await equip(tx, config, email, 'portal', access, passwordHash)
        portal.push(`${email} (${member.ref}: ${member.note})`)
        accounts += 1
      }
    })
  }
  print(`${accounts} accounts ready`)
  if (missing.length > 0) print(`not found (seed first): ${missing.join('; ')}`)
  return portal
}

const input = z.object({
  password: passwordSchema,
  totpSecret: z.string().regex(BASE32, 'SEED_TOTP_SECRET must be base32 (A-Z, 2-7), at least 16 characters').optional(),
})

/** The accounts and the secret, as a table for whoever tests. */
export function credentialLines(access: Access, portal: readonly string[]): string[] {
  const lines = [
    `password (every account): ${access.password}`,
    `authenticator secret (every account with a second factor): ${access.totpSecret}`,
    `otpauth URI to scan: ${totpUri('test-access', access.totpSecret)}`,
    '',
    'Operations console (/signin/vendor): operator@vendor.example, operator2@vendor.example',
    `Company sign-in (/signin), company name acme or globex: ${STAFF_LOCALS.map((local) => `${local}@<company>.example`).join(', ')}`,
    `Member portal (/portal/signin), company acme: ${portal.length === 0 ? 'none (needs the e2e participants: seed:e2e)' : portal.join('; ')}`,
  ]
  return lines
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const print: Print = (line) => process.stdout.write(`${line}\n`)
  const run = async () => {
    const parsed = input.parse({ password: process.env.SEED_PASSWORD, totpSecret: process.env.SEED_TOTP_SECRET || undefined })
    const access: Access = { password: parsed.password, totpSecret: parsed.totpSecret ?? generateTotpSecret() }
    const config = loadConfig(process.env)
    const { withSystem } = await import('@nmp/db')
    const { rows } = await withSystem((tx) => tx.query<SeedTarget>('SELECT current_database() AS database, host(inet_server_addr()) AS "serverAddress"'))
    assertSeedable(config.env, rows[0]!, true, false)
    const portal = await seedTestAccess(config, access, print)
    for (const line of credentialLines(access, portal)) print(line)
  }
  run()
    .catch((error: unknown) => {
      process.stderr.write(`seed:test-access failed: ${error instanceof Error ? error.message : String(error)}\n`)
      process.exitCode = 1
    })
    .finally(() => Promise.all([closePool(), closeOwnerPool()]))
}
