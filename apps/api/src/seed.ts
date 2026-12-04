// Local development data (nmp_dev) and the browser-test seed (nmp_e2e, `pnpm --filter @nmp/api seed:e2e`): two
// independent vendor operators with MFA (BUG-031: bootstrap users, no inviter, so either can be the other's second
// person) and two tenants with staff (no MFA: their forced enrolment is part of the browser test). nmp_e2e also gets the
// labelled fixture market pack and markets (PLAN B1, B2, B3, B4 and B6 section 6).
// Idempotent: existing rows are kept and their passwords are not changed. Refuses production, any database but the
// local ones, and any database server not on this machine.
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { closePool, withSystem, type Tx } from '@nmp/db'
import { closeOwnerPool, getOwnerPool } from '@nmp/db/testing'
import { pathToFileURL } from 'node:url'
import { loadConfig, type Config } from './config.js'
import { recordAudit, recordVendorAudit } from './lib/audit.js'
import { runInTenant, runInVendor, SYSTEM_ACTOR_ID, type ActorContext } from './lib/db.js'
import { hashPassword } from './lib/passwords.js'
import { bankFingerprint, BankDetails, bankVersionContext, maskAccount } from './lib/bank-crypto.js'
import { BASE_ROLES, isPrivileged, type BaseRoleName } from './lib/permissions.js'
import { seal } from './lib/secret-box.js'
import { generateTotpSecret, totpUri } from './lib/totp.js'
import { recordStructureChange } from './modules/ten/index.js'

const SYSTEM: ActorContext = { actorType: 'system', requestId: 'seed', supportSessionId: null }
const VENDORS = [
  { email: 'operator@vendor.example', name: 'Vendor Operator' },
  { email: 'operator2@vendor.example', name: 'Second Vendor Operator' },
] as const
const TENANTS = [
  { slug: 'acme', legalName: 'Acme Direct Ltd' },
  { slug: 'globex', legalName: 'Globex Wellness Ltd' },
] as const
const STAFF: readonly { local: string; name: string; role: BaseRoleName }[] = [
  { local: 'admin', name: 'Tenant Admin', role: 'Tenant admin' },
  { local: 'admin2', name: 'Second Admin', role: 'Tenant admin' },
  { local: 'compliance', name: 'Compliance Officer', role: 'Compliance officer' },
  { local: 'finance', name: 'Finance Approver', role: 'Finance approver' },
  { local: 'finance2', name: 'Second Finance Approver', role: 'Finance approver' }, // B4 second approvals
  { local: 'analyst', name: 'Commission Analyst', role: 'Commission analyst' },
  { local: 'support', name: 'Support Agent', role: 'Support agent' },
  { local: 'dpo', name: 'Data Protection Officer', role: 'DPO' },
  { local: 'dpo2', name: 'Second Data Protection Officer', role: 'DPO' }, // B5 privacy decisions need a second DPO
  { local: 'planadmin', name: 'Plan Administrator', role: 'Plan administrator' },
  { local: 'payout', name: 'Payout Officer', role: 'Payout officer' },
  // BUG-111: the result file is imported by someone other than the preparer of its batch or bank file (SOD-01).
  { local: 'payout2', name: 'Second Payout Officer', role: 'Payout officer' },
  { local: 'consultant', name: 'Implementation Consultant', role: 'Implementation consultant' },
  { local: 'executive', name: 'Executive Read-only', role: 'Executive read-only' },
]

/** Staging opt-in: both the flag and the environment variable, like create-vendor-user, so a copied command is not enough. */
export const STAGING_FLAG = '--i-understand'
export const STAGING_ENV = 'NMP_ALLOW_STAGING_SEED'
/**
 * Third key, only to give the staging accounts a password the operator chose (SEED_PASSWORD). Every account of the seed
 * then shares it, so use it on a staging server holding synthetic data only, and change the passwords afterwards.
 */
export const STAGING_KNOWN_PASSWORD_ENV = 'NMP_ALLOW_STAGING_KNOWN_PASSWORD'
export const MIN_KNOWN_PASSWORD_LENGTH = 12

// The two admins are the bootstrap grants of provisioning; every other privileged grant needs a second admin's approval.
const needsApproval = (role: BaseRoleName): boolean =>
  role !== 'Tenant admin' && isPrivileged(BASE_ROLES.find((base) => base.name === role)!.permissions)

type Print = (line: string) => void

// Credentials are reachable only by their own user (0040, BUG-002): the seed writes them as that user, then acts as
// the system again.
async function asSelf<T>(tx: Tx, userId: string, write: () => Promise<T>): Promise<T> {
  await tx.query(`SELECT set_config('app.user_id', $1, true)`, [userId])
  const result = await write()
  await tx.query(`SELECT set_config('app.user_id', $1, true)`, [SYSTEM_ACTOR_ID])
  return result
}

async function insertUser(tx: Tx, user: { tenantId: string | null; email: string; name: string; passwordHash: string }) {
  const { rows } = await tx.query<{ id: string }>(
    `INSERT INTO user_account (tenant_id, realm, idp_subject, email, display_name, state, created_by)
     VALUES ($1, $2, $3, $4, $5, 'active', NULL) RETURNING id`,
    [user.tenantId, user.tenantId === null ? 'vendor' : 'tenant', `local:${randomUUID()}`, user.email, user.name],
  )
  const id = rows[0]!.id
  await asSelf(tx, id, () =>
    tx.query('INSERT INTO password_credential (user_id, password_hash) VALUES ($1, $2)', [id, user.passwordHash]),
  )
  return id
}

async function existingUser(tx: Tx, email: string): Promise<string | undefined> {
  const { rows } = await tx.query<{ id: string }>('SELECT id FROM user_account WHERE email = $1', [email])
  return rows[0]?.id
}

/** A vendor operator, MFA enrolled (all vendor staff use MFA, SEC-03). printTotp: print its otpauth URI once. */
async function seedVendor(
  config: Config, vendor: (typeof VENDORS)[number], passwordHash: string, printTotp: boolean, print: Print,
): Promise<boolean> {
  return runInVendor(SYSTEM_ACTOR_ID, SYSTEM, async (tx) => {
    if ((await existingUser(tx, vendor.email)) !== undefined) return false
    const id = await insertUser(tx, { tenantId: null, email: vendor.email, name: vendor.name, passwordHash })
    const secret = generateTotpSecret()
    await asSelf(tx, id, () =>
      tx.query(
        `INSERT INTO mfa_credential (user_id, type, secret_encrypted, confirmed_at) VALUES ($1, 'totp', $2, now())`,
        [id, seal(config.secretKey, secret, id)],
      ),
    )
    await tx.query('UPDATE user_account SET mfa_enrolled = true WHERE id = $1', [id])
    await recordVendorAudit(tx, { action: 'SEED.USER_CREATED', objectType: 'user_account', objectId: id })
    print(`vendor: ${vendor.email}`)
    // Local databases only (assertSeedable): the operator, or the browser test, needs it once for an authenticator.
    if (printTotp) print(`vendor TOTP: ${totpUri(vendor.email, secret)}`)
    return true
  })
}

async function upsertTenant(slug: string, legalName: string): Promise<string> {
  return runInVendor(SYSTEM_ACTOR_ID, SYSTEM, async (tx) => {
    await tx.query(
      `INSERT INTO tenant (legal_name, slug, region, isolation_tier, db_route, state)
       VALUES ($1, $2, 'eu', 'pooled', 'pooled', 'implementation') ON CONFLICT (slug) DO NOTHING`,
      [legalName, slug],
    )
    const { rows } = await tx.query<{ id: string }>('SELECT id FROM tenant WHERE slug = $1', [slug])
    return rows[0]!.id
  })
}

async function grant(tx: Tx, assignmentId: string, userId: string, role: BaseRoleName, approvalId: string | null) {
  await tx.query(
    `INSERT INTO role_assignment (id, tenant_id, user_id, role_id, valid_from, approval_id)
     SELECT $1, app_tenant_id(), $2, r.id, now(), $4 FROM role r WHERE r.tenant_id IS NULL AND r.name = $3`,
    [assignmentId, userId, role, approvalId],
  )
  await recordAudit(tx, {
    action: 'ROLE.GRANTED', objectType: 'role_assignment', objectId: assignmentId, after: { user_id: userId, role, approval_id: approvalId },
  })
}

// Privileged grants carry an approval by the second admin, prepared by the first, as the API would record them;
// the approval is written as its approver (0107: approver_id = app.user_id).
async function grantStaffRoles(tx: Tx, ids: ReadonlyMap<string, string>): Promise<void> {
  for (const member of STAFF) {
    const userId = ids.get(member.local)!
    const assignmentId = randomUUID()
    if (!needsApproval(member.role)) {
      await grant(tx, assignmentId, userId, member.role, null)
      continue
    }
    const approver = ids.get('admin2')!
    const { rows } = await asSelf(tx, approver, () =>
      tx.query<{ id: string }>(
        `INSERT INTO approval (tenant_id, object_type, object_id, preparer_id, approver_id, decision, reason, decided_at)
         VALUES (app_tenant_id(), 'role_assignment', $1, $2, $3, 'approved', 'seed', now()) RETURNING id`,
        [assignmentId, ids.get('admin'), approver],
      ),
    )
    await grant(tx, assignmentId, userId, member.role, rows[0]!.id)
  }
}

async function seedTenant(slug: string, legalName: string, passwordHash: string, print: Print): Promise<boolean> {
  const tenantId = await upsertTenant(slug, legalName)
  return runInTenant({ tenantId, userId: SYSTEM_ACTOR_ID }, SYSTEM, async (tx) => {
    // D-B1-17: a market starts draft and goes live only through its launch checklist.
    await tx.query(
      `INSERT INTO market (tenant_id, code, currency, minor_unit, time_zone, languages, market_pack, state)
       VALUES (app_tenant_id(), 'DEMO', 'GBP', 2, 'Europe/London', '{en}', 'none', 'draft') ON CONFLICT DO NOTHING`,
    )
    if ((await existingUser(tx, `admin@${slug}.example`)) !== undefined) return false
    const ids = new Map<string, string>()
    for (const member of STAFF) {
      const email = `${member.local}@${slug}.example`
      ids.set(member.local, await insertUser(tx, { tenantId, email, name: member.name, passwordHash }))
      print(`${slug}: ${email} (${member.role})`)
    }
    await grantStaffRoles(tx, ids)
    return true
  })
}

const E2E_DATABASE = 'nmp_e2e'
export const E2E_FIXTURE_PACK = 'e2e-fixture'
/** PLAN B-MKT section 6: the labelled tax fixture pack of market AT (withholding, year-end form, registers). */
export const E2E_TAX_PACK = 'e2e-fixture-tax'

/** The owner connection, refused unless it is on the database the app seeds (MIGRATE_DATABASE_URL, .env: nmp_dev). */
async function ownerOn(expectedDatabase: string, what: string) {
  const owner = getOwnerPool()
  const { rows } = await owner.query<{ name: string }>('SELECT current_database() AS name')
  if (rows[0]?.name !== expectedDatabase) {
    throw new Error(`seed refuses the fixture ${what}: the owner connection is on ${rows[0]?.name}, not ${expectedDatabase}`)
  }
  return owner
}

/**
 * PLAN B1 section 6: a labelled fixture market pack for the browser tests (no real pack data ships, DEC-14). Pack
 * rules are platform tables only migrations or the owner write, so this goes through the owner connection. PLAN B3
 * section 6: the guardrail rules carry the checks CPL evaluates (blocked enrolment-only pay, warned starter-kit
 * volume). Idempotent; an older enrolment-only row gets the B3 predicate.
 */
export async function seedFixturePack(expectedDatabase: string): Promise<void> {
  const owner = await ownerOn(expectedDatabase, 'pack')
  await owner.query(
    `INSERT INTO guardrail_rule (id, market_pack, title, outcome, predicate, overridable, mandatory, basis, basis_status,
       source_ref, effective_from)
     VALUES ('e2e-enrolment-only-bonus@2026-01-01', $1, 'E2E FIXTURE — enrolment-only bonus', 'blocked',
       '{"check": "enrolment_only_pay"}', false, true, 'E2E fixture basis, not a real market rule', 'screening',
       'E2E fixture, not a real market rule', '2026-01-01'),
       ('e2e-starter-kit-volume@2026-01-01', $1, 'E2E FIXTURE — starter kit', 'warned', '{"check": "starter_kit_volume"}',
       true, true, 'E2E fixture basis, not a real market rule', 'screening', 'E2E fixture, not a real market rule',
       '2026-01-01')
     ON CONFLICT (id) DO UPDATE SET predicate = EXCLUDED.predicate`,
    [E2E_FIXTURE_PACK],
  )
  await owner.query(
    `INSERT INTO tax_rule (id, market_pack, title, kind, conditions, rate, rounding, mandatory, effective_from, basis,
       basis_status, source_ref)
     VALUES ('e2e-withholding@2026-01-01', $1, 'E2E FIXTURE — withholding', 'withholding', '{}', NULL, 'none', true,
       '2026-01-01', 'E2E fixture basis, not a real tax rule', 'counsel_confirmed', 'E2E fixture')
     ON CONFLICT (id) DO NOTHING`,
    [E2E_FIXTURE_PACK],
  )
  // PLAN B-MKT section 6: pack rows are immutable (forbid_mutation), so these are inserted once and never updated.
  await owner.query(
    `INSERT INTO tax_rule (id, market_pack, title, kind, conditions, rate, threshold_minor, threshold_basis, missing_id_rate, rounding,
       mandatory, effective_from, basis, basis_status, source_ref)
     VALUES ('e2e-tax-withholding@2020-01-01', $1, 'E2E FIXTURE — withholding, not a real tax rule', 'withholding', '{}', 0.020000, 2350,
       'current_year_cumulative', 0.200000, 'half_up', true, '2020-01-01', 'E2E fixture basis, not a real tax rule', 'counsel_confirmed',
       'E2E fixture'),
       ('e2e-tax-form@2020-01-01', $1, 'E2E FIXTURE — annual statement, not a real tax form', 'year_end_form',
       '{"form_type": "FX-ANNUAL", "title": "E2E FIXTURE annual statement", "min_gross_minor": "2000"}', NULL, NULL, NULL, NULL, 'none', true,
       '2020-01-01', 'E2E fixture basis, not a real tax rule', 'counsel_confirmed', 'E2E fixture')
     ON CONFLICT (id) DO NOTHING`,
    [E2E_TAX_PACK],
  )
  // shortcut: the fixture tax year follows the month of the first seed:e2e, reset nmp_e2e to move it
  await owner.query(
    `INSERT INTO pack_rule (id, market_pack, kind, title, params, mandatory, basis, basis_status, source_ref, effective_from)
     SELECT r.id, $1, r.kind, r.title, r.params, true, 'E2E fixture basis, not a real market rule', 'counsel_confirmed', 'E2E fixture',
            '2020-01-01'
     FROM (VALUES
       ('e2e-tax-year@2020-01-01', 'tax_year', 'E2E FIXTURE — tax year',
        jsonb_build_object('start_month', extract(month FROM now() AT TIME ZONE 'Europe/Vienna')::int, 'start_day', 1)),
       ('e2e-tax-id@2020-01-01', 'tax_id_format', 'E2E FIXTURE — tax id format', '{"pattern": "^FX[0-9]{6}$", "label": "FX tax id"}'::jsonb),
       ('e2e-grievance@2020-01-01', 'grievance_register', 'E2E FIXTURE — grievance register',
        '{"ack_hours": 48, "resolution": {"days": 30}, "escalation_lead_hours": 24}'::jsonb),
       ('e2e-delisted@2020-01-01', 'delisted_register', 'E2E FIXTURE — delisted sellers',
        '{"fields": ["external_ref", "display_name", "terminated_on"]}'::jsonb)
     ) AS r (id, kind, title, params)
     ON CONFLICT (id) DO NOTHING`,
    [E2E_TAX_PACK],
  )
}

/**
 * PLAN B2 section 6, E2E FIXTURE: acme's market NL inserted live (the browser tests cannot commit a period, and a launch
 * is covered by B1), with a monthly calendar from 2026-01-01 to twelve months ahead whose periods ending a month or more
 * before this month are committed (late-transaction and correction workflows). Owner connection, like the fixture
 * pack; needs the acme tenant. Idempotent.
 */
export async function seedFixtureMarket(expectedDatabase: string): Promise<void> {
  const owner = await ownerOn(expectedDatabase, 'market')
  await owner.query(
    `INSERT INTO market (tenant_id, code, currency, minor_unit, time_zone, languages, market_pack, state)
     SELECT t.id, 'NL', 'EUR', 2, 'Europe/Amsterdam', '{nl}', $1, 'live' FROM tenant t WHERE t.slug = 'acme'
     ON CONFLICT DO NOTHING`,
    [E2E_FIXTURE_PACK],
  )
  await owner.query(
    `INSERT INTO calendar (tenant_id, market_id, name, cadence, cutoff_time_zone, first_period_start)
     SELECT m.tenant_id, m.id, 'NL monthly', 'monthly', 'Europe/Amsterdam', '2026-01-01'
     FROM market m JOIN tenant t ON t.id = m.tenant_id WHERE t.slug = 'acme' AND m.code = 'NL'
     ON CONFLICT DO NOTHING`,
  )
  await owner.query(
    `INSERT INTO period (tenant_id, calendar_id, starts_at, ends_at, state)
     SELECT c.tenant_id, c.id, s.starts_at, s.ends_at,
            CASE WHEN s.ends_at <= date_trunc('month', now()) - interval '1 month' THEN 'committed' ELSE 'open' END
     FROM calendar c JOIN tenant t ON t.id = c.tenant_id
     CROSS JOIN LATERAL (
       SELECT d AT TIME ZONE c.cutoff_time_zone AS starts_at, (d + interval '1 month') AT TIME ZONE c.cutoff_time_zone AS ends_at
       FROM generate_series(c.first_period_start::timestamp,
                            date_trunc('month', now() AT TIME ZONE c.cutoff_time_zone) + interval '11 months', interval '1 month') AS d
     ) AS s
     WHERE t.slug = 'acme' AND c.name = 'NL monthly'
     ON CONFLICT DO NOTHING`,
  )
}

const FIXTURE_DE = 'E2E FIXTURE'

/** A participant type proposed by admin and approved by admin2, as the API records it (D-B2-09). */
async function approvedType(tx: Tx, ids: { admin: string; admin2: string }, code: string, distributor: boolean): Promise<string> {
  const { rows } = await asSelf(tx, ids.admin, () => tx.query<{ id: string }>(
    `INSERT INTO participant_type (tenant_id, code, name, can_earn, counts_as_end_customer, can_sponsor, can_hold_positions,
       state, reason, requested_by)
     VALUES (app_tenant_id(), $1, $1, $2, NOT $2, $2, $2, 'pending', $3, $4) RETURNING id`,
    [code, distributor, FIXTURE_DE, ids.admin],
  ))
  const typeId = rows[0]!.id
  await asSelf(tx, ids.admin2, async () => {
    const approval = await tx.query<{ id: string }>(
      `INSERT INTO approval (tenant_id, object_type, object_id, preparer_id, approver_id, decision, reason, decided_at)
       VALUES (app_tenant_id(), 'participant_type', $1, $2, $3, 'approved', $4, now()) RETURNING id`,
      [typeId, ids.admin, ids.admin2, FIXTURE_DE],
    )
    await tx.query(
      `UPDATE participant_type SET state = 'active', decided_by = $2, decided_at = now(), approval_id = $3 WHERE id = $1`,
      [typeId, ids.admin2, approval.rows[0]!.id],
    )
  })
  return typeId
}

/** An approved type with this code: the existing one, or a new one. */
async function fixtureType(tx: Tx, ids: { admin: string; admin2: string }, code: string, distributor: boolean): Promise<string> {
  const { rows } = await tx.query<{ id: string }>(`SELECT id FROM participant_type WHERE code = $1 AND state = 'active'`, [code])
  return rows[0]?.id ?? approvedType(tx, ids, code, distributor)
}

/** A participant of the type enrolled at `at`, display name = its reference; contact {email} when given (B4 notices). */
async function fixtureParticipant(
  tx: Tx, ref: string, marketId: string, typeId: string, at: string, email: string | null = null,
): Promise<string> {
  const { rows } = await tx.query<{ id: string }>(
    `INSERT INTO participant (tenant_id, external_ref, account_type, market_id, display_name, enrolled_at, contact)
     VALUES (app_tenant_id(), $1, 'individual', $2, $1, $3, $4) RETURNING id`,
    [ref, marketId, at, email === null ? null : { email }],
  )
  await tx.query(
    `INSERT INTO participant_type_assignment (tenant_id, participant_id, type_id, valid_from) VALUES (app_tenant_id(), $1, $2, $3)`,
    [rows[0]!.id, typeId, at],
  )
  return rows[0]!.id
}

/**
 * PLAN B3 section 6, E2E FIXTURE: acme's market DE (live, owner connection) with a Berlin monthly calendar from three
 * months before this month to three months ahead (all open), approved types FXDIST and FXRETAIL, distributors DE-A <-
 * DE-B <- DE-C (sponsor), customer DE-K serviced by DE-C and SKU FX-1 worth 100.00 pv per unit, written in acme's
 * tenant realm through the shared SQL as the API would. No orders and no plan (the browser workflows make them).
 * Needs the seeded acme staff. Idempotent: skipped once DE-A exists. PLAN B4 section 6: DE-A, DE-B, DE-C carry a contact
 * email, and DE-A a bank-detail version (fixtureBankDetail).
 */
export async function seedFixturePlanMarket(expectedDatabase: string, secretKey: Buffer): Promise<void> {
  const owner = await ownerOn(expectedDatabase, 'plan market')
  await owner.query(
    `INSERT INTO market (tenant_id, code, currency, minor_unit, time_zone, languages, market_pack, state)
     SELECT t.id, 'DE', 'EUR', 2, 'Europe/Berlin', '{en,de}', $1, 'live' FROM tenant t WHERE t.slug = 'acme'
     ON CONFLICT DO NOTHING`,
    [E2E_FIXTURE_PACK],
  )
  // PLAN B-MKT section 6: English stays DE's default, German its second language (an older DE row is brought along).
  await owner.query(`UPDATE market SET languages = '{en,de}' WHERE code = 'DE' AND languages = '{de}'`)
  const { rows } = await owner.query<{ id: string }>(`SELECT id FROM tenant WHERE slug = 'acme'`)
  await runInTenant({ tenantId: rows[0]!.id, userId: SYSTEM_ACTOR_ID }, SYSTEM, async (tx) => {
    if ((await tx.query(`SELECT 1 FROM participant WHERE external_ref = 'DE-A'`)).rowCount !== 0) return
    const staff = await tx.query<{ email: string; id: string }>(
      `SELECT email, id FROM user_account WHERE email IN ('admin@acme.example', 'admin2@acme.example')`,
    )
    const userId = (email: string) => staff.rows.find((row) => row.email === email)!.id
    const ids = { admin: userId('admin@acme.example'), admin2: userId('admin2@acme.example') }
    const { rows: [setup] } = await tx.query<{ market_id: string; calendar_id: string; first_start: string }>(
      `WITH market AS (SELECT id FROM market WHERE code = 'DE'),
            start AS (SELECT (date_trunc('month', now() AT TIME ZONE 'Europe/Berlin') - interval '3 months')::date AS d),
            cal AS (
              INSERT INTO calendar (tenant_id, market_id, name, cadence, cutoff_time_zone, first_period_start)
              SELECT app_tenant_id(), market.id, 'DE monthly', 'monthly', 'Europe/Berlin', start.d FROM market, start
              RETURNING id, market_id, first_period_start)
       SELECT cal.market_id, cal.id AS calendar_id, (cal.first_period_start::timestamp AT TIME ZONE 'Europe/Berlin')::text AS first_start
       FROM cal`,
    )
    await tx.query(
      `INSERT INTO period (tenant_id, calendar_id, starts_at, ends_at)
       SELECT app_tenant_id(), c.id, d AT TIME ZONE c.cutoff_time_zone, (d + interval '1 month') AT TIME ZONE c.cutoff_time_zone
       FROM calendar c
       CROSS JOIN generate_series(c.first_period_start::timestamp, c.first_period_start::timestamp + interval '6 months',
                                  interval '1 month') AS d
       WHERE c.id = $1`,
      [setup!.calendar_id],
    )
    const distributor = await fixtureType(tx, ids, 'FXDIST', true)
    const retail = await fixtureType(tx, ids, 'FXRETAIL', false)
    const at = setup!.first_start
    const position = async (ref: string) => {
      const participant = await fixtureParticipant(tx, ref, setup!.market_id, distributor, at, `${ref.toLowerCase()}@example.test`)
      const created = await tx.query<{ id: string }>(
        `SELECT gen_create_position($1, $2, NULL, NULL, 'active', $3) AS id`, [participant, setup!.market_id, at],
      )
      return created.rows[0]!.id
    }
    const [a, b, c] = [await position('DE-A'), await position('DE-B'), await position('DE-C')]
    for (const [child, parent] of [[b, a], [c, b]]) {
      await tx.query(`SELECT gen_apply_relationship('sponsor', $1, $2, NULL, $3, 'enrolment', NULL, NULL)`, [child, parent, at])
    }
    const customer = await fixtureParticipant(tx, 'DE-K', setup!.market_id, retail, at, 'de-k@example.test') // B5: contact visibility
    await tx.query(`SELECT crm_set_servicer($1, $2, 'enrolment', $3, NULL, NULL)`, [customer, c, at])
    await asSelf(tx, ids.admin, () => tx.query(
      `INSERT INTO product_volume_map (tenant_id, market_id, sku, item_class, volumes, valid_from, reason, created_by)
       VALUES (app_tenant_id(), $1, 'FX-1', 'product', '{"pv": "10000"}', $2, $3, $4)`,
      [setup!.market_id, at, FIXTURE_DE, ids.admin],
    ))
    // BUG-085: runs and simulations of M-3..M-1 need a settings version in force at their end, and settings are only
    // saved from now on: the fixture records its structure (market DE, its calendar) as of the first period start.
    const { rows: [first] } = await tx.query<{ starts_at: Date; covered: boolean }>(
      `SELECT p.starts_at, EXISTS (SELECT 1 FROM tenant_setting_version v WHERE v.effective_from <= p.starts_at) AS covered
       FROM period p WHERE p.calendar_id = $1 ORDER BY p.starts_at LIMIT 1`,
      [setup!.calendar_id],
    )
    if (!first!.covered) await asSelf(tx, ids.admin, () => recordStructureChange(tx, `${FIXTURE_DE}: market DE and its calendar`, first!.starts_at))
  })
  await fixtureBankDetail(owner, secretKey)
}

/**
 * PLAN B4 section 6, E2E FIXTURE: DE-A's bank details (the public example IBAN), sealed and fingerprinted as PAY does, as
 * a migration-created version out of cooling-off from the first DE period. The runtime role creates versions only through
 * an approved case (0402), so this goes through the owner connection. Skipped when DE-A already has a version.
 */
async function fixtureBankDetail(owner: ReturnType<typeof getOwnerPool>, secretKey: Buffer): Promise<void> {
  const { rows: [target] } = await owner.query<{ tenant_id: string; participant_id: string; first_start: Date }>(
    `SELECT p.tenant_id, p.id AS participant_id,
            (SELECT min(d.starts_at) FROM period d JOIN calendar c ON c.id = d.calendar_id WHERE c.tenant_id = p.tenant_id
               AND c.name = 'DE monthly') AS first_start
     FROM participant p JOIN tenant t ON t.id = p.tenant_id
     WHERE t.slug = 'acme' AND p.external_ref = 'DE-A'
       AND NOT EXISTS (SELECT 1 FROM bank_detail_version v WHERE v.tenant_id = p.tenant_id AND v.participant_id = p.id)`,
  )
  if (target === undefined) return
  const details = BankDetails.parse({ scheme: 'iban', account_holder: 'DE-A E2E', iban: 'DE89370400440532013000' })
  const id = randomUUID()
  await owner.query(
    `INSERT INTO bank_detail_version (id, tenant_id, participant_id, scheme, details_sealed, fingerprint, masked, created_via,
       cooling_off_until)
     VALUES ($1, $2, $3, 'iban', $4, $5, $6, 'migration', $7)`,
    [id, target.tenant_id, target.participant_id, seal(secretKey, JSON.stringify(details), bankVersionContext(id)),
      bankFingerprint(secretKey, target.tenant_id, details), maskAccount(details), target.first_start],
  )
}

/**
 * PLAN B6 section 6, E2E FIXTURE: acme's market AT in implementation (draft, owner connection) with a Vienna monthly
 * calendar from three months before this month to three months ahead (all open), and the structure settings version as
 * of its first period (BUG-085). No participants, plans or orders: the migration workflows import them. Idempotent:
 * skipped once the AT calendar exists.
 */
export async function seedFixtureMigrationMarket(expectedDatabase: string): Promise<void> {
  const owner = await ownerOn(expectedDatabase, 'migration market')
  await owner.query(
    `INSERT INTO market (tenant_id, code, currency, minor_unit, time_zone, languages, market_pack, state)
     SELECT t.id, 'AT', 'EUR', 2, 'Europe/Vienna', '{de}', $1, 'draft' FROM tenant t WHERE t.slug = 'acme'
     ON CONFLICT DO NOTHING`,
    [E2E_TAX_PACK],
  )
  // PLAN B-MKT section 6: AT runs on the tax fixture pack (an older AT row on the B6 pack is moved).
  await owner.query(`UPDATE market SET market_pack = $1 WHERE code = 'AT' AND market_pack = $2`, [E2E_TAX_PACK, E2E_FIXTURE_PACK])
  const { rows } = await owner.query<{ id: string }>(`SELECT id FROM tenant WHERE slug = 'acme'`)
  await runInTenant({ tenantId: rows[0]!.id, userId: SYSTEM_ACTOR_ID }, SYSTEM, async (tx) => {
    if ((await tx.query(`SELECT 1 FROM calendar WHERE name = 'AT monthly'`)).rowCount !== 0) return
    const { rows: [calendar] } = await tx.query<{ id: string }>(
      `INSERT INTO calendar (tenant_id, market_id, name, cadence, cutoff_time_zone, first_period_start)
       SELECT app_tenant_id(), m.id, 'AT monthly', 'monthly', 'Europe/Vienna',
              (date_trunc('month', now() AT TIME ZONE 'Europe/Vienna') - interval '3 months')::date
       FROM market m WHERE m.code = 'AT' RETURNING id`,
    )
    await tx.query(
      `INSERT INTO period (tenant_id, calendar_id, starts_at, ends_at)
       SELECT app_tenant_id(), c.id, d AT TIME ZONE c.cutoff_time_zone, (d + interval '1 month') AT TIME ZONE c.cutoff_time_zone
       FROM calendar c
       CROSS JOIN generate_series(c.first_period_start::timestamp, c.first_period_start::timestamp + interval '6 months',
                                  interval '1 month') AS d
       WHERE c.id = $1`,
      [calendar!.id],
    )
    const { rows: [first] } = await tx.query<{ starts_at: Date }>('SELECT min(starts_at) AS starts_at FROM period WHERE calendar_id = $1', [calendar!.id])
    const { rows: [admin] } = await tx.query<{ id: string }>(`SELECT id FROM user_account WHERE email = 'admin@acme.example'`)
    await asSelf(tx, admin!.id, () => recordStructureChange(tx, `${FIXTURE_DE}: market AT and its calendar`, first!.starts_at))
  })
}

/** The three ended AT months M-3, M-2, M-1 as YYYY-MM (the cutover C is M-1). */
export interface MigrationMonths {
  readonly m3: string
  readonly m2: string
  readonly m1: string
}

/**
 * PLAN B6 section 6: the migration workflow's files for market AT (pseudonymous ids, the overlay validator's columns; type
 * code FXDIST, purpose code personal, source kinds as their platform codes). opening_balances.csv sums to 950 (the
 * control_total_minor the workflow sends).
 */
export function migrationFixtureFiles({ m3, m2, m1 }: MigrationMonths): Readonly<Record<string, string>> {
  const participants = (cycle: boolean) =>
    `participant_id,type,enrolled_month,sponsor_id\nAT-A,FXDIST,${m3},${cycle ? 'AT-C' : ''}\nAT-B,FXDIST,${m3},AT-A\nAT-C,FXDIST,${m3},AT-B\n`
  return {
    'participants.csv': participants(false),
    'participants-cycle.csv': participants(true),
    'orders.csv': 'order_id,month,day,buyer_id,amount_cents,volume_cents,purpose,is_starter_kit,refunded_cents,refund_month\n'
      + `AT-O0,${m2},10,AT-A,10000,10000,personal,0,0,\nAT-O1,${m1},5,AT-A,10000,10000,personal,0,0,\n`
      + `AT-O2,${m1},6,AT-B,10000,10000,personal,0,0,\nAT-O3,${m1},7,AT-C,30000,30000,personal,0,0,\n`,
    'payout_lines.csv': 'line_id,month,payee_id,bonus_type,source_kind,source_order_id,amount_cents\n'
      + `L1,${m1},AT-A,unilevel,downline_volume,AT-O2,800\nL2,${m1},AT-A,unilevel,downline_volume,AT-O3,1500\n`
      + `L3,${m1},AT-B,unilevel,downline_volume,AT-O3,2401\nL4,${m1},AT-C,retail,other,,500\n`,
    'opening_balances.csv': 'payee_id,amount_minor\nAT-A,1250\nAT-C,-300\n',
    'opening_state.csv': 'participant_id,item,value\nAT-A,title.main,R1\n',
  }
}

/** Writes the migration files into dir (repo var/e2e/b6-migration/ by default), months from AT's zone now. */
export async function writeMigrationFixtureFiles(
  expectedDatabase: string, dir = new URL('../../../var/e2e/b6-migration/', import.meta.url),
): Promise<void> {
  const owner = await ownerOn(expectedDatabase, 'migration files')
  const { rows: [months] } = await owner.query<MigrationMonths>(
    `SELECT to_char(m - interval '3 months', 'YYYY-MM') AS m3, to_char(m - interval '2 months', 'YYYY-MM') AS m2,
            to_char(m - interval '1 month', 'YYYY-MM') AS m1
     FROM (SELECT date_trunc('month', now() AT TIME ZONE 'Europe/Vienna') AS m) t`,
  )
  await mkdir(dir, { recursive: true })
  for (const [name, content] of Object.entries(migrationFixtureFiles(months!))) await writeFile(new URL(name, dir), content)
}

// The seed creates known staff accounts: only the local databases of PROJECT_ENGINEERING_CONTEXT may get them.
const SEEDABLE_DATABASES: ReadonlySet<string> = new Set(['nmp_dev', 'nmp_test', 'nmp_test_1', 'nmp_test_2', 'nmp_test_3', 'nmp_test_4', 'nmp_test_5', 'nmp_test_6', 'nmp_e2e'])
// A fixed password (SEED_PASSWORD) makes every seeded account known: development and browser-test databases only.
const FIXED_PASSWORD_DATABASES: ReadonlySet<string> = new Set(['nmp_dev', 'nmp_e2e'])

/** The database the seed is connected to: its name and the server's address (null over a Unix socket). */
export interface SeedTarget {
  readonly database: string
  readonly serverAddress: string | null
}

const isLoopback = (address: string | null): boolean =>
  address === null || address === '::1' || /^(::ffff:)?127\./.test(address)

/** One of the local databases of PROJECT_ENGINEERING_CONTEXT, on a server reached over a Unix socket or loopback. */
export const isLocalDatabase = (target: SeedTarget): boolean => isLoopback(target.serverAddress) && SEEDABLE_DATABASES.has(target.database)

/**
 * Throws unless seeding is allowed: never in production, only into a local database on a server reached over a
 * Unix socket or loopback, a fixed password only where listed.
 */
export function assertSeedable(
  env: Config['env'], target: SeedTarget, fixedPassword: boolean, staging = false, knownPasswordAllowed = false,
): void {
  // A staging server (any database, even NODE_ENV=production) gets a random password, so no account is guessable,
  // unless the operator also gave the third key (STAGING_KNOWN_PASSWORD_ENV) to choose the shared password.
  if (staging) {
    if (fixedPassword && !knownPasswordAllowed) {
      throw new Error(`seed refuses SEED_PASSWORD on staging without ${STAGING_KNOWN_PASSWORD_ENV}=yes: the password is generated and printed once`)
    }
    return
  }
  if (env === 'production') throw new Error('seed refuses to run with NODE_ENV=production')
  if (!isLoopback(target.serverAddress)) {
    throw new Error(`seed refuses the database server at ${target.serverAddress}: only a local server (Unix socket or loopback)`)
  }
  const { database } = target
  if (!SEEDABLE_DATABASES.has(database)) {
    throw new Error(`seed refuses database ${database}: only ${[...SEEDABLE_DATABASES].join(', ')}`)
  }
  if (fixedPassword && !FIXED_PASSWORD_DATABASES.has(database)) {
    throw new Error(`seed refuses SEED_PASSWORD for database ${database}: only ${[...FIXED_PASSWORD_DATABASES].join(', ')}`)
  }
}

/**
 * Seeds the database behind DATABASE_URL. password (SEED_PASSWORD) is used for every account created now; without
 * it a random one is generated and printed. The vendor's otpauth URI is printed in development, with a password or on
 * staging (the operator needs it once for an authenticator).
 */
export async function seed(
  config: Config, password: string | undefined, print: Print, staging = false, knownPasswordAllowed = false,
): Promise<void> {
  const { rows } = await withSystem((tx) =>
    tx.query<SeedTarget>('SELECT current_database() AS database, host(inet_server_addr()) AS "serverAddress"'),
  )
  const target = rows[0]!
  assertSeedable(config.env, target, password !== undefined, staging, knownPasswordAllowed)
  if (staging && password !== undefined && password.length < MIN_KNOWN_PASSWORD_LENGTH) {
    throw new Error(`seed refuses a SEED_PASSWORD shorter than ${MIN_KNOWN_PASSWORD_LENGTH} characters on staging`)
  }
  const effective = password ?? randomBytes(18).toString('base64url')
  const passwordHash = await hashPassword(effective)
  const printTotp = config.env === 'development' || password !== undefined || staging
  let created = false
  for (const vendor of VENDORS) created = (await seedVendor(config, vendor, passwordHash, printTotp, print)) || created
  for (const tenant of TENANTS) created = (await seedTenant(tenant.slug, tenant.legalName, passwordHash, print)) || created
  if (target.database === E2E_DATABASE) {
    await seedFixturePack(E2E_DATABASE)
    await seedFixtureMarket(E2E_DATABASE)
    await seedFixturePlanMarket(E2E_DATABASE, config.secretKey)
    await seedFixtureMigrationMarket(E2E_DATABASE)
    await writeMigrationFixtureFiles(E2E_DATABASE)
    print(`market packs: ${E2E_FIXTURE_PACK}, ${E2E_TAX_PACK} (fixtures), acme market NL live with committed past periods (fixture)`)
    print('acme market DE live with DE-A, DE-B, DE-C, DE-K and SKU FX-1, DE-A bank details, no plan yet (fixture)')
    print(`acme market AT in implementation on ${E2E_TAX_PACK}, migration files in var/e2e/b6-migration/ (fixture)`)
  }
  if (created && password === undefined) print(`password of the accounts created now: ${effective}`)
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const print: Print = (line) => process.stdout.write(`${line}\n`)
  const fixedPassword = process.env.SEED_PASSWORD
  const staging = process.argv.includes(STAGING_FLAG) && process.env[STAGING_ENV] === 'yes'
  const knownPasswordAllowed = process.env[STAGING_KNOWN_PASSWORD_ENV] === 'yes'
  seed(loadConfig(process.env), fixedPassword === '' ? undefined : fixedPassword, print, staging, knownPasswordAllowed)
    .catch((error: unknown) => {
      process.stderr.write(`seed failed: ${error instanceof Error ? error.message : String(error)}\n`)
      process.exitCode = 1
    })
    .finally(() => Promise.all([closePool(), closeOwnerPool()]))
}
