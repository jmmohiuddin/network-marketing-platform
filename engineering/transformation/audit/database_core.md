# Audit: Database, migrations and data preservation

Subsystem: `packages/db` (migrations 0001-0705, `migrate.ts`, `pool.ts`, `testing.ts`), `engineering/context/DATABASE.md`, `apps/api/src/seed.ts`, plus the test files that gate new tables.
Date of audit: 2026-11-29. Read-only: no source file changed. Only this file was written.

Conventions
- Evidence is `path:line - fact` (repo-relative). Where I could not confirm something it is marked UNVERIFIED.
- PROPOSED DEFAULT = my proposal, to be stored as configuration and confirmed by the business. No rate, threshold or fee here is a fact.
- COUNSEL-REQUIRED = needs a lawyer or tax adviser. I assert no law from memory.
- CONFLICT = the new vision contradicts a recorded decision (X-xx, DEC-xx, E-ADR-xx); a superseding ADR is needed before building. I do not silently follow either side.
- Abbreviations: **MT** = `packages/db/test/migrations.test.ts`; **ISO** = `packages/db/test/isolation.test.ts`; **EXM** = `apps/api/src/modules/int/export-model.test.ts`; **DOQ** = `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md`.

---

## 1. Bottom line

1. The database layer is the most mature part of the repo: 81 forward-only migration files, 13,055 lines (`packages/db/migrations/`), 113 application tables in `public` + `audit` (sum of the table lists at `MT:8-59`) plus 6 `pgboss` tables (`0008_job_queue.sql:21-85`). Every business table has FORCE RLS, composite tenant keys, minimal column-level grants, and append-only triggers on money and history. A new module can be added safely by copying a short, well-worn recipe (section 5).
2. **There is no product catalogue, subscription, referral code, lead/CRM, learning, marketing-asset, wallet or withdrawal-request table.** `grep -i referral|wallet|subscription|catalog` over `packages/db/migrations` returns only `product_volume_map` (SKU to volume mapping), `pg-boss` `subscription` (a queue table) and comments. Everything the founder lists in (1)-(8) is net-new schema.
3. What exists and maps onto the vision: the member graph (`participant` + `position` + bitemporal `relationship` sponsor/placement), order facts with attribution (`sales_order.attribution_source IN ('link','code','servicing','buyer')`, `order_event` types incl. `refund`, `chargeback`, `renewal_failed`, `cancelled`), a balanced append-only double-entry ledger with idempotency keys, a SoD/approval framework, an audit hash chain, an outbox, notifications, privacy export/erasure, and a market-pack "rules with basis status" pattern that fits configurable commission/compliance defaults.
4. What does NOT fit: the money pipeline is **period-batch** (one `run` per period, one ledger entry per payee per run, payouts as staff-prepared batches). The vision wants **per-transaction** commission records with pending/approved/paid/reversed/cancelled, recurring commission tied to a live subscription, and **member-initiated withdrawal requests**. Section 8 lists these as CONFLICTs with the "never build" register.
5. **Data preservation is structurally strong** (no ON DELETE CASCADE on business tables, no DELETE grant on member/ledger/relationship tables, owner is also blocked by triggers) but **operationally weak**: no pre-migration backup in the deploy path, no down migrations, app-only rollback, out-of-order application allowed, and four "latest definition wins" function families that a careless new migration can silently weaken (section 9).
6. The test suite will fail fast on a new table that lacks RLS, a policy entry, a grant, a seed row, an export-model entry, a market-reference count or a personal-data-map entry (section 4). It will **not** fail when a new table lacks a portal-session (`portal_self` / `portal_hidden`) restrictive policy. That is the main silent gap for a member-facing product (section 4.3).

---

## 2. Table inventory by domain

Source: `MT:8-59` (table lists), `CREATE TABLE` greps over `packages/db/migrations/*.sql`, `DATABASE.md` module codes. Mutability: **A** = append-only (trigger + no UPDATE/DELETE grant), **S** = set-once/closing columns only, **M** = mutable under guard trigger, **D** = derived/rebuildable, **P** = platform table (no `tenant_id`).

| Domain (owner code) | Tables (migration:line of CREATE) | Class / notes |
|---|---|---|
| Tenancy (TEN) | `tenant` 0002:7, `market` 0002:20, `brand` 0100:30, `calendar` 0100:41, `period` 0100:73, `tenant_setting_version` 0002:79, `setting_change_request` 0100:133, `provider_config` 0101:10, `market_checklist_entry` 0101:59, `market_go_live_request` 0101:80 | `tenant_setting_version` A (0002:95); `market`/`calendar`/`period` have DELETE grants but FK `ON DELETE RESTRICT` and `period_delete_guard` (0100:91) |
| Identity (IAM) | `user_account` 0002:36, `role` 0002:98, `role_assignment` 0002:111, `approval` 0002:57, `support_session` 0002:145, `session` 0002:188, `password_credential` 0002:213, `mfa_credential` 0002:219, `login_attempt` 0002:232, `role_grant_request` 0007:23, `user_invitation` 0007:75, `service_account` 0102:4, `api_key` 0102:34, `portal_sign_in_code` 0500:156 | `approval` A (0002:76). `password_credential`/`mfa_credential` have no `tenant_id` (policy by user). `login_attempt` has no grant at all (MT:326-333) |
| Audit (AUD) | `audit.audit_event` 0003:8, `audit.vendor_event` 0003:30, `document` 0004:4 | hash-chained, A (0003:77-84); `document.class` closed list (0004:6) |
| Overlay import/compliance (IMP, CPL) | `import_mapping` 0004:21, `import_batch` 0004:40, `import_row_error` 0004:64, `cpl_fact_participant/order/payout_line` 0004:92/112/135, `compliance_report_snapshot` 0004:156, `compliance_figure` 0004:198, `guardrail_rule` 0101:136 (P), `tax_rule` 0101:155 (P), `guardrail_decision` 0300:279 | MVP-A overlay. `cpl_fact_*` D (GRANT DELETE, 0006:134) |
| Integration (INT) | `outbox_event` 0005:3, `export_job` 0005:70, `idempotency_key` 0005:89, `webhook_endpoint` 0104:6, `webhook_delivery` 0104:26, `data_export` 0602:4, `data_export_file` 0602:63, `saved_view` 0603:4 | `outbox_event` A with dispatch-only updates (0005:20-36) |
| Cases (CAS) | `case_file` 0103:4, `case_event` 0103:59, `case_evidence` 0103:75 | `case_file.type` closed list of 12 (0103:7-8) |
| Participants (PAR) | `participant_type` 0200:86, `participant` 0200:150, `participant_type_assignment` 0200:197, `participant_signal` 0200:231, `agreement_version` 0200:250, `agreement_acceptance` 0200:275, `customer_servicing` 0202:3 | `participant` DELETE blocked, only merge update (0200:180-194) |
| Genealogy (GEN) | `position` 0201:6, `position_status_history` 0201:42, `position_ownership` 0201:64, `relationship` 0201:91, `path_model` 0201:167, `path_node` 0201:177 | `relationship` S (valid_to, superseded_at; 0201:163-164). `path_node` D (rebuilt, DELETE granted) |
| Orders (ORD) | `product_volume_map` 0203:6, `inbound_event` 0203:33, `sales_order` 0203:77, `order_line` 0203:121, `order_event` 0203:142, `late_transaction` 0203:219 | `order_line`, `order_event` A; `sales_order` set-once (period, attribution) 0203:117-118 |
| Plans (PLN) | `plan` 0300:6, `plan_market`, `plan_calendar`, `plan_version` 0300:54, `plan_rule` 0300:191, `plan_transition` 0300:241, `plan_version_filing` 0600:34, `golden_dataset` 0301:264, `simulation` 0301:202 | `plan_rule.kind` closed list of 28 incl. `pay.fast_start`, `count.enrolled` (0300:196-199) |
| Compute (COMP) | `run_snapshot` 0301:5, `run` 0301:35, `result_line` 0301:411, `qualification_state` 0301:448, `sim_result_line` 0301:471, `restatement` 0301:305, `adjustment_origin` 0301:357, `run_settlement` 0401:6, `parallel_run` 0604:183, `parallel_run_difference` 0604:253 | `result_line`, `run_snapshot`, `qualification_state`, `run_settlement` A. `run_one_in_flight` per period (0301:85) |
| Ledger (FIN) | `ledger_account` 0400:5, `journal_entry` 0400:38, `posting` 0400:66, `gl_account_map` 0400:165, `journal_export` 0400:194 | A (0400:100-101 `ledger_immutable`), balanced at commit (0400:106-129) |
| Payouts (PAY) | `bank_detail_request` 0402:35, `bank_detail_version` 0402:58, `payout_batch` 0402:104, `payout_batch_line` 0402:144, `payout_instruction` 0402:157, `sandbox_provider_payment` 0402:336, `payout_exception` 0402:354, `payout_hold` 0402:395, `user_related_participant` 0401:218 | sandbox only: "there is no endpoint column anywhere" (0402:3-4) |
| Tax (TAX) | `tax_profile` 0403:3, `tax_line` 0701:6, `tax_form_generation` 0701:32, `tax_form` 0701:53, `pack_rule` 0700:59 (P) | `tax_line` A; packs immutable (0700:3) |
| Portal / privacy (DIST, PRV) | `notification` 0501:23, `notification_preference` 0501:71, `privacy_request` 0504:7, `privacy_export` 0504:96 | `notification` no DELETE (0501:~55) |
| Migration (MIG) | `migration` 0604:79, `migration_opening_balance` 0604:123, `migration_opening_state` 0604:133 | one-shot opening entry into ledger via `migration_clearing` account (0604:6-20) |
| Infra | `schema_migration` (migrate.ts:73), `pgboss.*` 6 tables (0008:21-85) | `nmp_app` has no privilege on `schema_migration` (MT:326-333); pgboss is outside every RLS/test list |

Not built although the docs list them: `statement` (DATABASE.md:5 catalogue row), V1 tables `credit_type`, `fx_rate`, `integrity_signal`, `license_entitlement`, `update_log` (DATABASE.md:4, 5). `ledger_account.credit_type_id` has no FK yet (0400:13).

---

## 3. RLS, grants and append-only patterns every new table must follow

Evidence
- `packages/db/migrations/0001_foundation.sql:29-35` - `app_tenant_id()` and `app_realm()` read transaction-local GUCs; `''` is treated as unset.
- `0001_foundation.sql:54-61` - `apply_tenant_rls(regclass)`: ENABLE + FORCE RLS and one policy `tenant_isolation` with `USING`/`WITH CHECK (app_realm() = 'tenant' AND tenant_id = app_tenant_id())`. The realm is part of the predicate, so vendor/system transactions never match whatever `app.tenant_id` holds.
- `0001_foundation.sql:9-18, 20-21` - `nmp_app` is created NOLOGIN and refused if superuser/BYPASSRLS/CREATEDB/CREATEROLE; PUBLIC loses `public` schema access. `deploy/db-init.sh:6` gives it LOGIN on a fresh volume.
- `packages/db/src/pool.ts:22` - `NO_CONTEXT` resets `app.realm/tenant_id/user_id/session_id/participant_id` for every transaction; `pool.ts:77-94` `withTenant` (UUID-validated, `set_config(..., true)`), `97-100` `withVendor`, `107-109` `withSystem` (no rows visible; only SECURITY DEFINER functions).
- `0001_foundation.sql:46-49` - `forbid_mutation()` trigger; `0200_b2_participants.sql:42-59` - `set_once_guard(cols...)`: listed columns go NULL to value once, nothing else changes, no DELETE.
- `0002_tenancy_iam.sql:1-5` - a reference between tenant rows is a composite key `(tenant_id, id)` against `UNIQUE (tenant_id, id)`, because "referential checks bypass RLS".
- `0006_row_security_grants.sql:131-138` and `0200_b2_participants.sql:316-320` - grants are explicit and column-level (`GRANT UPDATE (valid_to) ...`); there are no default privileges for `public` (only `pgboss`, 0008:176).
- `0108_b1_review_actor_binding.sql:7-12` `actor_is_acting_user(col)`; `0107_b1_signoff_integrity.sql:25-59` `approval_actor_guard`, `approval_decides`, `pending_request_insert_guard`. Guards are `WHEN (current_user = 'nmp_app')` so the owner (migrations, fixtures) is exempt (0108:1-4).
- `0200_b2_participants.sql:164-165` and 0203:100-102 - actor pair `created_by` (no FK, `DEFAULT app_user_id()`) + `created_by_type` for API-key callers.

Checklist for a new table (derived from the above; every item has a test or precedent)
1. `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`, `tenant_id uuid NOT NULL REFERENCES tenant (id)`, `UNIQUE (tenant_id, id)`, `created_at`, actor columns. (DATABASE.md:21 says UUID v7 generated by the app; the code uses `gen_random_uuid()` - doc drift, see section 9 H18.)
2. Every FK to another tenant table is `(tenant_id, x_id) REFERENCES t (tenant_id, id)`; otherwise list it in `KEYS_WITHOUT_TENANT_ID` (MT:163-172) with a reason.
3. `SELECT apply_tenant_rls('new_table')` in the same migration.
4. Explicit `GRANT SELECT, INSERT [, UPDATE (cols)] ON new_table TO nmp_app`. Money/history tables: no UPDATE/DELETE and a `forbid_mutation()` / `ledger_immutable()` trigger (both layers; owner is blocked by the trigger).
5. State machines: a `BEFORE UPDATE` guard comparing `to_jsonb(NEW) - changing_fields = to_jsonb(OLD) - changing_fields` (pattern at 0200:122-146, 0402 `payout_batch_guard`).
6. Money: `bigint` minor units + `char(3)` currency, rates `numeric(9,6)`; floats fail MT:199-206.
7. Portal-visible or participant-keyed tables: RESTRICTIVE `portal_self` (own rows) or `portal_hidden` (`app_participant_id() IS NULL`) policy, copying 0701:90-97 / 0602:100-103. Add the table to `POLICIES_BEYOND_TENANT_ISOLATION` (MT:101-161).
8. Platform (non-tenant) data: ENABLE + FORCE RLS, policy `platform_read` for realms tenant/vendor/system, `GRANT SELECT` only, immutable trigger (0700:59-100). Required by MT:267-275 (all app tables forced).
9. New SECURITY DEFINER entry points: `SET search_path = pg_catalog, public, pg_temp`, `PERFORM require_system_realm()` for pre-context ones, `REVOKE ALL ... FROM PUBLIC`, then `GRANT EXECUTE ... TO nmp_app` (0006:70-128, 0007:112-135).
10. Staff-actor columns and participant/user FKs must be registered in the privacy map `prv_personal_data_map()` (latest definition 0702:204) or T-B5-35 fails (section 4).

---

## 4. Tests that fail (or do not fail) when a new table lacks policy or registration

### 4.1 Tests that fail
| Test | What fails | Evidence |
|---|---|---|
| MT "create every release A table, the engineering additions and the B1..B-MKT tables" | any table not in the hard-coded name lists | `MT:186-197` (lists `MT:8-59`) |
| MT "every table with a tenant_id column has RLS enabled and forced" | missing ENABLE/FORCE | `MT:238-243` |
| MT "the policy set is exactly tenant isolation on every tenant_id table plus the listed policies" | any extra, widened or dropped policy not in `POLICIES_BEYOND_TENANT_ISOLATION`; also total `pg_policy` count must equal expected | `MT:245-265`, expected list `MT:101-161` |
| MT "every application table has RLS enabled and forced, with or without a tenant_id column" | platform table without RLS | `MT:267-275` |
| MT "every foreign key between tenant-scoped tables carries tenant_id" | single-column FK to a tenant table | `MT:277-289`, exceptions `MT:163-172` |
| MT "market_references counts every table with a foreign key to market" | new FK to `market` not counted by `market_references()` (latest def 0702:278) and `MARKET_REFERENCES` map | `MT:210-222`, `MT:62-70` |
| MT float check | any `real`/`double precision` | `MT:199-206` |
| MT `money_setting_keys` / `approval_setting_keys` pinned lists | new money-affecting settings not added to the SQL functions (0404:231, 0606:13) and test lists | `MT:72-80, 224-235` |
| MT "has INSERT and SELECT but no UPDATE, DELETE or TRUNCATE on %s" | only for tables you add to `INSERT_ONLY_TABLES` (opt-in) | `MT:52-59, 315-324` |
| ISO "the seed leaves a tenant A row and a vendor row in every table the runtime role can read" | table readable by `nmp_app` but absent from `TENANT_ID_TABLES`, or present with no seeded row | `ISO:9-42, 94-114`; seeding in `packages/db/test/seed.ts:55` (`seedTenantRows` writes one row per tenant table as `nmp_app`) |
| ISO cross-tenant/no-context/system/vendor visibility matrix | any tenant leak through the new table | `ISO:116-139` |
| EXM "every tenant table of public and audit is exported or excluded" | new tenant table not in `EXPORTED_TABLES`/`EXCLUDED_TABLES` of `apps/api/src/modules/int/export-model.ts:45,50`; also any `_sealed`/secret-like column must be excluded or declared | `EXM:19-50` |
| Privacy map T-B5-35 | any FK from a new table to `participant` or `user_account` not listed by `prv_personal_data_map()`; each export section must exist | `packages/db/test/b5-guards.test.ts:529-552` |
| API isolation suite (TS-21) | every registered route needs a case in `apps/api/test/isolation/cases.ts`; tenant "canary" ids are harvested from every `tenant_id`+`id` table automatically | `apps/api/test/isolation/isolation.test.ts:19-20`, `seed.ts:757-786` |
| Permission catalogue | base-role SQL migrations must equal `BASE_ROLES` in `apps/api/src/lib/permissions.ts` | `0007_iam_api.sql:5-6`, `0106_b1_base_roles.sql:1-3`, `0703_bmkt_base_roles.sql:2` |

### 4.2 Per-increment guard tests (the template for new modules)
`packages/db/test/b1-guards.test.ts` ... `bmkt-guards.test.ts` (496-770 lines each) hold one file per increment asserting the guards of that increment's tables. A new module should add `<code>-guards.test.ts` in the same style. `packages/db/test/immutability.test.ts` and `references.test.ts` cover the cross-cutting patterns for core tables only.

### 4.3 What does NOT fail (silent gaps)
- A new tenant table with only `tenant_isolation` and no `portal_self`/`portal_hidden`: MT expects exactly `tenant_isolation` for it and passes. Inside a portal (member) transaction `app.realm='tenant'` and `app.participant_id` is set (0500:1-11, `pool.ts:77-94`), so such a table is readable in full for the whole tenant by any member session. Restrictive portal policies exist only on the tables listed at `MT:136-160` (results, settlements, payouts, ledger account/posting, bank, tax, notifications, privacy, cases, own sessions...). **Not covered by any portal policy: `participant`, `position`, `relationship`, `sales_order`, `order_line`, `order_event`, `journal_entry`, `run`, `plan*`.** Whether API code alone protects them is UNVERIFIED (I did not audit `apps/api/src/modules/dist`). For a product where the member is the primary user and the tables hold leads, customers and network data, this must become a mandatory test (PROPOSED: a catalogue test that every tenant table is either in an explicit "staff-only" list or has a portal policy).
- The `INSERT_ONLY_TABLES` list is opt-in: forgetting to list a new append-only table, or granting UPDATE by mistake, is not caught by MT.
- `pgboss` tables are outside every catalogue test (all tests filter to `public`/`audit`).
- Nothing tests that a new table is added to `document_references()` (0200:295-309) when it references `document`; access to downloads follows that function.

---

## 5. Migration conventions and numbering

Runner (`packages/db/src/migrate.ts`)
- `migrate.ts:8` - file name regex `^(\d{4})_[a-z0-9_]+\.sql$`; `:31` duplicate version throws; `:26` files sorted lexicographically (= numeric for 4 digits).
- `migrate.ts:47-63` - each file runs in its own `BEGIN ... COMMIT` and inserts `(version, name, checksum)` into `schema_migration` (`:73-78`); checksum is SHA-256 of the file.
- `migrate.ts:71` - session advisory lock key 4,117,001 serialises concurrent migrators.
- `migrate.ts:84-92` - a pending file is applied whatever its number; an applied file whose checksum differs throws "forward-only". There is **no check that a pending file is newer than the highest applied one**, and no down migration. 0250 relies on this ("may also be applied after them", `0250_firebase_identity.sql:2-3`).
- `migrate.ts:9, 38-45, 72` - `--reset` drops `audit` and `public` only on databases matching `^nmp_`. The staging/production DB is named `nmp` (`docker-compose.yml:18`), so it is protected today; any future DB named `nmp_<something>` would not be.
- `migrate.ts` uses `MIGRATE_DATABASE_URL` (owner), runtime uses `DATABASE_URL` as `nmp_app` (`vitest.config.ts:19 [line UNVERIFIED: file has 18 lines]`, `pool.ts:27`).
- `0008_job_queue.sql:1-6` - pg-boss schema is embedded and owned by the owner; "upgrading pg-boss needs a new migration".

Conventions observed
- One file per concern, header comment names PLAN/decision ids; no `IF NOT EXISTS` on tables; plain `CREATE FUNCTION` for new, `CREATE OR REPLACE` to supersede (list in section 9 H3).
- Role/permission seeds are generated from `apps/api/src/lib/permissions.ts` and pinned by `permissions.test.ts` (0007:5-6, 0106:1-3).
- SoD/guard triggers fire for `current_user = 'nmp_app'`; owner backfills are exempt by design (0108:1-4).
- Editing an applied migration is forbidden; the project edited 0701/0702 in place only "before any shared database applied them" (`engineering/MASTER_PROJECT_MEMORY.md:11`, `engineering/increments/B-MKT/HANDOFF.md:9`).

Numbering
| Range | Status | Evidence |
|---|---|---|
| 0001-0008, 0010-0011, 0020-0022, 0030-0031, 0040-0044 | MVP-A | file list |
| 0100-0109 B1, 0200-0208 + 0250 B2, 0300-0306 B3, 0400-0407/0409/0411-0412 B4 (0408, 0410 unused), 0500-0506/0510-0512 B5, 0600-0606 B6, 0700-0705 B-MKT | built | file list; ranges `engineering/MASTER_PROJECT_MEMORY.md:87` |
| 0706-0799 | free (B-MKT range, "next free 0706", `increments/B-MKT/HANDOFF.md:9`) | |
| 0800-0899 | RESERVED for V1 (`MASTER_PROJECT_MEMORY.md:87`); no V1 migration exists | |
| 0900-9999 | unassigned; the runner accepts any 4 digits | `migrate.ts:8` |

PROPOSED numbering for the transformation (needs owner confirmation and an entry in MASTER memory): keep V1 0800-0899 untouched, and take **0900-0999 for the digital-network modules** (one increment range per module group, same style as B1..B6), so the new work never collides with V1 and sorts after every existing file.

---

## 6. Records that must be preserved (members, network, balances, transaction history)

| Preservation target | Tables (keys) | Protection today (evidence) |
|---|---|---|
| Member identity | `participant` (id, `external_ref`, `contact` jsonb, `enrolled_at`, `status`, `merged_into_id`), `participant_type_assignment`, `agreement_acceptance`, `participant_signal` | no DELETE; update only `status`,`merged_into_id` (0200:180-194, grants 0200:316-319); acceptance A (0200:291) |
| Member login | `user_account` (realm `portal`, `participant_id`), `password_credential`, `mfa_credential`, `session`, `portal_sign_in_code`, `user_invitation` | account pinned to realm/tenant/participant (0500:31-39); one open portal account per participant (0500:25-28) |
| Member "account" in the network | `position` (label, status), `position_status_history` A, `position_ownership` S | `position` DELETE blocked, only status columns change (0201:27-39) |
| Referral/network relationships | `relationship` kind `sponsor`/`placement`, bitemporal (`valid_from/to`, `recorded_at`, `superseded_at`), `path_node`/`path_model` (derived) | set-once close (0201:163-164); single writer `gen_apply_relationship` (0205:157) under per-tenant/kind advisory lock + cycle/overlap/leg guards (0201:130-162); `path_node` can be rebuilt |
| Customer attribution | `customer_servicing` (customer to servicing position, effective dated) | set-once close (0202:23-24) |
| Sales / transaction history | `sales_order` (amount_minor, attribution, period), `order_line` A, `order_event` A (refund/return/chargeback...), `inbound_event` | facts fixed at ingestion (0203:117-118); lines/events A (0203:138-139, 174-175); inbound natural key unique (0203:54-55) |
| Commission history | `run`, `run_snapshot` A, `result_line` A (trace jsonb), `qualification_state` A, `run_settlement` A, `adjustment_origin`, `restatement`, `tax_line` A | `forbid_mutation` triggers (0301, 0401:25-26, 0701:25-26) |
| Wallet-equivalent balances | `ledger_account` A, `journal_entry` A, `posting` A (the only store; balance = sum of postings) | 0400:100-101, balance at commit 0400:106-129, derived by `led_balance` (0404:5-13) |
| Payout history | `payout_batch`, `payout_batch_line`, `payout_instruction`, `sandbox_provider_payment`, `payout_exception`, `payout_hold`, `bank_detail_*` | batch/instruction state guards (0402:~190-330); no DELETE on instruction/batch |
| Audit trail | `audit.audit_event` (per-tenant hash chain), `audit.vendor_event` | chain trigger + no mutation (0003:77-84); `audit.verify_audit_chain` (0003:88-104) |
| Documents | `document` (immutable after upload, 0107) | referenced via `document_references()` |

Erasure is deliberate and narrow: `prv_erase_participant` (latest 0702:310-410) pseudonymises PII (name, contact, email, credentials, sealed bank/tax data) and **retains** `position`, `relationship`, `result_line`, `qualification_state`, `run_snapshot`, `journal_entry`, `posting`, `payout_instruction`, bank fingerprints, `case_file`, `audit` (0702 return value, "retained" array). Erasure is deferred by an in-flight payout, hold or open case (`PV001`, 0504:413). Any new member-data table must declare its erasure behaviour in that function, or erasure leaves PII behind.

Do-not-lose rule for the transformation: **keep `participant.id`, `position.id`, `relationship` rows, `ledger_account`/`posting` rows and `schema_migration` history untouched.** Every new table references them by composite FK; nothing rewrites them. Current data is synthetic only on staging (`deploy/README.md:45`: "no backups of the `pgdata` volume yet. Use synthetic data only."); whether any real member data exists anywhere is UNVERIFIED.

---

## 7. How to add a new module safely (recipe)

1. **Decide the range** (section 5) and write a one-page PLAN in `engineering/increments/<inc>/PLAN.md` as B1..B-MKT did (`engineering/MASTER_PROJECT_MEMORY.md:85-87`).
2. **Schema migration(s)** (new files only, never edit applied ones): tables with composite FKs (0002 header), `apply_tenant_rls`, explicit column grants, guards, platform tables only for shared catalogues.
3. **Shared SQL contracts** in a `*_functions.sql` file as B2..B6 did (0205, 0302, 0404, 0605): one writer function per invariant, `SET search_path = public`, advisory locks per aggregate, idempotency by unique key (pattern `ledger_post`, 0404:61-110).
4. **Pre-context/public entry points** (e.g. registration from a referral link, public product pages) only as SECURITY DEFINER functions in the system realm with exact-match questions (pattern `auth_find_invitation`, 0007:112-124; `privacy_deadline_lookup`, 0504:576). There is no public/anonymous realm: `PLATFORM_READ` allows only tenant/vendor/system (MT:94).
5. **Base roles/permissions**: add permission keys in `apps/api/src/lib/permissions.ts`, generate the `UPDATE role SET permissions ...` migration (pattern: files 0106, 0206, 0304, 0405, 0505, 0606, 0703), keep `permissions.test.ts` green.
6. **Register the tables** in: `MT` lists, `ISO` list, `packages/db/test/seed.ts` (`seedTenantRows`), `export-model.ts`, `prv_personal_data_map()`/`prv_erase_participant()`/`prv_erasure_blockers()` if personal data, `document_references()` if they reference documents, `market_references()` if they reference a market, `notification_template()` and its `topic` CHECK for new notices.
7. **Tests**: `<inc>-guards.test.ts` in `packages/db/test`; API routes need cases in `apps/api/test/isolation/cases.ts`; dev/e2e fixtures through `apps/api/src/seed.ts` (see 7.1).
8. **Backfill** only with owner migrations and only if the migrator role bypasses RLS (H4).
9. Run full suite on a private DB slot (`NMP_TEST_DB=nmp_test_N`, `vitest.config.ts:3-5`).

### 7.1 `apps/api/src/seed.ts`
- Dev/e2e only: refuses production, non-loopback servers and any database outside the local allow-list (`seed.ts:379-415`, header `:1-6`); idempotent (`ON CONFLICT DO NOTHING`).
- Seeds 2 vendor operators, 2 tenants (`acme`, `globex`), 14 staff roles (`seed.ts:23-47`), and on `nmp_e2e` the labelled fixture packs/markets/calendars/periods/participants/bank details (`seed.ts:55-300, 424-445`). Fixture rule rows are labelled "E2E FIXTURE, not a real tax rule" and inserted via the owner connection.
- It seeds **no** catalogue, plan, commission policy, referral code or member funnel. A new module needs its own idempotent fixture function added here for browser tests.
- Production market packs are NOT shipped by migration: "No rows ship here" (0700:3), "No rows ship in B1 (DEC-14, E-ADR-15)" (0101:134-135). Config-as-data is the established convention.

---

## 8. What works, what is incomplete, what is reusable, what conflicts

### 8.1 Works (verified in migrations/tests)
- Tenant isolation at DB level with realm in the predicate and FORCE RLS (0001:54-61; MT:238-289).
- Append-only money: balanced double-entry with deferred constraint trigger, per-key idempotency `UNIQUE (tenant_id, idempotency_key)` (0400:59), origin guard so the runtime role can only post for existing, approved origins (0400:134-162, latest 0605:7).
- Per-aggregate advisory locks: ledger per market (0404:~64), genealogy per tenant/kind (0201:132), audit per tenant (0003:56).
- Bitemporal network with DB-enforced single parent, no cycle, leg uniqueness (0201:121-162).
- SoD/approvals: `approval` with `approver_id <> preparer_id` CHECK (0002:70), approvals bound to objects (`approval_decides`, 0107:36), actor-binding triggers.
- Idempotent ingestion: `inbound_event` natural key (0203:54-55), order `UNIQUE (tenant_id, source_system, source_order_id)` (0203:111), event `UNIQUE (tenant_id, source_system, source_event_id)` (0203:170).
- Return/refund quantity backstop (`order_event_quantity_guard`, 0203:180-216).
- Privacy export/erasure with explicit retained list; full tenant export model.
- Settings as versioned jsonb with approvals on money keys (0002:79-96, 0100:101-130) and `setting_in_force()` (0503:35).

### 8.2 Incomplete / missing for the vision
| Needed by vision | State in DB | Evidence |
|---|---|---|
| Offering catalogue (products, services, plans, features, FAQs, testimonials, demos, sales materials, eligibility) | none; `product_volume_map` is SKU to volumes only, `sku` is free text on lines | 0203:6-29, 0203:126 |
| Subscriptions (status, renewal, expiry, upgrade/downgrade, failed payment) | none; only `order_event.type` values `renewal_failed`, `cancelled` as external events | 0203:148-149 |
| Customer payment / checkout | none. `provider_config.kind` allows `payment` but only as an approval record (funds holder, evidence) - no payment, invoice or PSP-event table | 0101:14, 0101:25-27 |
| Referral code, referral link capture, lead, pipeline, follow-up, notes | none | grep result, section 1 |
| Service quotation, order, delivery team | none | |
| Per-transaction commission with status | none; results are per run, insert-only, no status column | 0301:411-447 |
| Withdrawal request lifecycle | none; payout batches are staff-prepared per committed period (`payout_batch_guard`: draft by acting user, committed period, market provider) and lines = "payee's full payable" | 0402:~190-232, 0402:143 |
| Learning (paths, quizzes, certificates), marketing resources | none; `document.class` closed list `evidence, agreement, tax_form, export, sensitive_id, disclosure` | 0004:6 |
| Sales analytics (MRR/ARR/retention) | none; B6 dashboards read orders only (indexes 0702:~415-418) | |
| Partitioning / retention plan | designed (DATABASE.md:77-92) but not implemented; orders "Not partitioned (D-B2-18)" | 0203:3 |

### 8.3 Reusable for the Digital Products & Services model
| Asset | How to reuse |
|---|---|
| `participant` + `participant_type` (flags `can_earn`, `counts_as_end_customer`, `can_sponsor`, `can_hold_positions`, approval-gated) | Member = participant of an earning type; customer = participant of an end-customer type (`par_create_customer`, 0205:100-121); lead can stay outside `participant` until converted. Add `member_profile`/`referral_code` tables keyed to `(tenant_id, position_id)` |
| `position` + `relationship(kind='sponsor')` + `path_node` | Referral network without schema change; direct referrals = `parent_position_id` rows, full network = ltree prefix queries (0201:189) |
| `sales_order`/`order_line`/`order_event` + `inbound_event` | Product and service sales: `item_class` already has `service` (0203:11, 0203:127); `attribution_source` has `link`/`code`; refunds/chargebacks/cancellations/renewal-failed are event types. Add `offering_id`/`plan_id` as nullable additive columns or a side table; keep `sku` as the join key |
| Ledger (`ledger_post`, `led_balance`, `ledger_account` per payee) | Source of truth for earnings, "available balance" and "pending commissions" as derived reads (X-03 wording: "earnings balance owed by the tenant", DOQ:45) |
| Plan engine (`plan_version`, `plan_rule` kinds `pay.retail_margin`, `pay.percent_of_measure`, `pay.flat`, `pay.one_time`, `pay.percent_by_level`, `pay.generations`; `limit.*`, `cap`) | Per-offering commission policy as versioned, approved, hash-pinned rules (0300:54-100, 196-199). Maps to "direct, referral, team, service, performance bonus" without hard-coded rates (DEC-14, X-11) |
| `pack_rule`/`tax_rule`/`guardrail_rule` pattern (version-in-id, `basis_status` screening/primary_read/counsel_confirmed, immutable, no shipped rows) | Store PROPOSED DEFAULTS for refund windows, earnings disclosure text, cooling-off, eligibility, with legal status labels; matches "never silently invent financial policy" (0700:59-100, 0101:136-153) |
| `case_file` + `approval` | Withdrawal review, refund approval, commission reversal/override, with preparer-not-approver enforced in DB (0204:~40-75, 0002:70) |
| `payout_batch`/`payout_instruction`/`bank_detail_version`/`payout_hold` | Withdrawal processing after the request; cooling-off for bank changes (`cooling_off_until`, 0402:~80) |
| `notification` + `notification_template()` | Renewal reminders, failed payment, commission approved, withdrawal processed (needs new templates/topics, 0701:376-386) |
| `outbox_event`, `webhook_*`, `provider_config(kind='payment'/'messaging')`, `idempotency_key` | Payment/webhook integration backbone, idempotent provider events |
| `data_export`, `saved_view`, `audit.audit_event`, `document` | Admin reports/exports, saved filters, audit trail, uploaded assets (document single-reference rule must be relaxed, see C8) |
| `tenant_setting_version` + money-key approval backstop | Configurable commission defaults with approval; add keys to `money_setting_keys()` (MT:72-80) |
| `idempotency` conventions (unique keys per origin) | Duplicate-purchase/commission safeguards (key = `origin_type:origin_id:event`, as `journal_entry_key_is_origin`, 0604:20-28) |
| Test harness (`resetTestDb`, `createTenant`, `withTenant`, guard-test style) | New journeys J1-J6 DB tests (testing.ts:41-52, 59-68) |

### 8.4 CONFLICTs with the recorded decisions (each needs a superseding ADR before building)
| # | Vision item | Existing decision / schema | Severity | Note |
|---|---|---|---|---|
| C1 | Wallet: available balance, pending commissions, lifetime earnings, withdrawal requests | X-03 "No wallets, stored value, e-pins, crypto; never hold participant funds" (DOQ:45); K-7 ("no balance table that represents stored value", DOQ:392); ledger is "Obligations of the tenant, never funds" (0400:1-2); payouts "no real money moves" (0402:3-4) | high | Compatible reading: derived views over `payee_payable` postings + withdrawal REQUEST table (no stored balance column). Whether the company will hold or merely owe funds is COUNSEL-REQUIRED (DOQ:45 cites DEC-03 "provisional, counsel Q-2") |
| C2 | Storefront, customer registration/login, pay online, subscription management | X-13 "No native storefront ... CRM pipelines ... LMS"; X-16 "No customer accounts / storefront screens" (DOQ:55, 58). Schema: buyers are `participant`s only; portal accounts are invited, never self-registered (`user_invitation`, 0007:75; 0500:20-29); orders arrive through ingestion `source ~ '^(api|connector):'` (0203:36) | high | Build as a new bounded module over the same order facts, or keep the commerce front end external and ingest; either choice needs an ADR |
| C3 | Member CRM (leads, pipeline, follow-ups), LMS, marketing library | X-13; `customer_servicing` is attribution only (0202:3-26) | high | New personal-data tables: must join privacy map, export model, erasure |
| C4 | Per-transaction commission statuses pending/approved/paid/reversed/cancelled, recurring commission only with live subscription | Period-batch model: one `run` in flight per period (0301:85), one entry per payee per run, `result_line` insert-only (0301:439-440), plan rules are period measures; X-24 (nothing overwritten) | high | Option A: derive statuses from run/payout state (no new money table). Option B: new insert-only `commission_entry` + insert-only `commission_status_event`, posted to the ledger with new `event_type`s. B needs `journal_entry` CHECK + origin-guard changes (H2/H3) |
| C5 | Registration with referral code from `company.com/join/CODE`, lead capture before login | No anonymous realm; RLS predicates allow realm tenant/vendor/system only (MT:90-94); tenant resolution only by slug in definer functions (0006:74-87) | medium | Needs a system-realm SECURITY DEFINER registration function; rate limiting and abuse controls are API-side (not audited here) |
| C6 | "Recruitment alone is not product revenue; no recruitment-only commission" | `plan_rule.kind` allows `pay.fast_start`, `count.enrolled`, `volume.enrolled_group` (0300:196-198); `sales_order.item_class` includes `starter_kit` (0203:11); guardrail predicates live in data/API, not schema | medium | DB cannot structurally forbid it. PROPOSED: CHECK/guard that new commission rows must reference a sale `order_line` of an offering with `commissionable = true`; confirm with counsel (COUNSEL-REQUIRED) |
| C7 | Bangladesh target market | X-20 "tenants cannot select Bangladesh for multi-level plans" (DOQ:62). `grep -i bangladesh|'BD'` over `packages/db/migrations` and `packages/db/src` returns nothing: no DB enforcement | medium | A sales-policy decision recorded in docs only; the vision supersedes or narrows it; legal posture COUNSEL-REQUIRED (see `compliance_bangladesh.md`) |
| C8 | Marketing assets / training files shared across many offerings and members | `assert_document_referenceable`: a document "is referenced once, by its uploader" (0200:63-71); closed `document.class` (0004:6); storage is per-tenant `storage_key` | medium | New asset table with its own many-to-many references, or relax the rule per class |
| C9 | Quarterly / annual renewal reminders, recurring commissions | `calendar.cadence IN ('weekly','monthly')` (0100:46) | low | Cadence belongs to commission periods, not subscription terms; new subscription tables carry their own `billing_interval`; no change needed unless commission periods change |
| C10 | "Tree view not the primary dashboard; focus on real sales" | Compatible: reads only. But X-06/X-24 mean the tree is never altered to implement pay rules | none | Listed for completeness |
| C11 | Multi-tenant platform vs single company | Whole model is multi-tenant (vendor realm cannot read business data, X-07). A single company is one tenant with N markets | low | Works as-is; vendor provisioning needs two vendor persons (0043:1-6) |

---

## 9. Backward-compatibility hazards

| ID | Hazard | Evidence | Mitigation (PROPOSED unless noted) |
|---|---|---|---|
| H1 | **No backup before migrate, DB cannot roll back.** `deploy.sh` pulls, runs `migrate`, restarts, health-checks; on failure it restarts the previous app image only. No `pg_dump`/PITR anywhere; README: "no backups of the `pgdata` volume yet" | `deploy/deploy.sh:31-45`; `deploy/README.md:45`; grep for `pg_dump|backup|restore` over `scripts deploy docker-compose.yml Dockerfile package.json` found nothing | Mandatory dump (or snapshot) + restore rehearsal step before any 09xx migration; expand/contract: add columns/tables first, never drop; keep previous app image compatible with the new schema |
| H2 | **Closed CHECK lists on append-only tables** need `ALTER TABLE ... DROP/ADD CONSTRAINT`: `ledger_account.type`, `gl_account_map.account_type`, `journal_entry.event_type/origin_type/origin/human_approval/key_is_origin`, `order_event.type`, `sales_order.attribution_source`, `case_file.type`, `document.class`, `notification.topic`, `result_line.source_kind`, `plan_rule.kind`, `user_account.realm`, `calendar.cadence`, `provider_config.kind` | 0400:9-11, 0400:43-55, 0604:6-28 (the precedent), 0203:89,148, 0103:7-8, 0004:6, 0501:~33, 0301:419-420, 0300:196-199, 0002:39, 0100:46, 0101:14 | Use `ADD CONSTRAINT ... NOT VALID` then `VALIDATE CONSTRAINT` on big tables (full-table scan under lock otherwise); keep old values valid (additive only) |
| H3 | **"Latest definition wins" function families.** Guards are redefined with `CREATE OR REPLACE` in each increment; copying an old body drops later fixes. Current latest: `journal_entry_origin_guard` 0605:7 (0407:40, 0400:134 earlier); `case_file_insert_guard` 0606:108 (0502:23, 0401:204, 0204:13, 0107:103 earlier); `prv_erase_participant` 0702:310 (0606:168, 0511:35, 0506, 0504:455); `prv_personal_data_map` 0702:204; `prv_personal_data` renamed wrapper 0702:264-265; `market_references` 0702:278; `approval_setting_keys` 0606:13; `money_setting_keys` 0404:231; `notification_template` 0701:376; `provider_config_guard` 0402:~12; `staff` actor list in 0606:~90-106 | grep results above | Each new migration touching these must start from the latest body and add a regression test; add a catalogue test per family |
| H4 | **FORCE RLS applies to the table owner unless the owner is superuser/BYPASSRLS.** Data backfills in migrations (e.g. `UPDATE export_job ...` 0400:185, `UPDATE role ...`) work only because `nmp_owner` is the container superuser; with a non-superuser owner (managed Postgres) they update 0 rows silently, or fail `WITH CHECK` | `0001_foundation.sql:54-61`; `docker-compose.yml:16`; owner role privileges UNVERIFIED for any non-compose deployment | Backfill inside `set_config('app.realm','tenant',true)` + per-tenant loop, or verify `rolbypassrls` in a migration pre-check |
| H5 | **Out-of-order application**: a new file numbered below the current max applies on existing DBs after later migrations but on fresh DBs before them | `migrate.ts:84-92`; `0250...:2-3` | New files always take a number above the current max (0900+) |
| H6 | **Edit-in-place precedent** (0701/0702) contradicts the checksum rule once any shared DB applies a file | `MASTER_PROJECT_MEMORY.md:11`; `migrate.ts:89-91` | Freeze: after this transformation starts, never edit 0001-0705 |
| H7 | `--reset` allowed on any `^nmp_` database | `migrate.ts:9, 41` | Tighten allow-list to `nmp_dev`, `nmp_e2e`, `nmp_test*` before introducing real data |
| H8 | **Per-aggregate advisory locks serialise writes**: audit chain per tenant (every audited action of a tenant), ledger per market, genealogy per tenant+kind. Per-sale/per-commission audit and postings would contend | 0003:56, 0404:~64, 0201:132; performance spike notes `MASTER_PROJECT_MEMORY.md:94-98 [line UNVERIFIED: file has 96 lines]` (ledger 1M lines in 300.7 s, 2M end-to-end unmeasured) | Batch commission postings (one entry per payee per batch, as B4 does) or per-payee sub-keys; measure before choosing option B in C4 |
| H9 | **Ledger needs an open period of the market's calendar** (`period_id NOT NULL`; closed period rejects postings). Late/refunded sales in closed periods must flow through `late_transaction`/adjustments, not direct postings | 0400:41, 0605:15-17, 0203:219-251 | Reuse adjustment origins for commission reversals after close |
| H10 | **Money is per-market currency**: `ledger_account` is one per (market, type, payee), in the market's currency (0400:16-34); changing market structure after data exists is blocked by `market_references` | 0105:78, 0702:278; MT:210-222 | Create markets (e.g. one per currency) before data; do not model multi-currency wallets inside one account |
| H11 | **Members are positions, not just participants.** A participant may own several positions; `relationship` joins positions; sales attribute to `attributed_position_id`; payouts go to `participant`. A "member" migration that renumbers either id breaks ledger, relationships, sales and tax FKs | 0201:6-25, 0203:88, 0301:411-420, 0400:20 | Keep ids; new member tables FK to both `(tenant_id, participant_id)` and `(tenant_id, position_id)` |
| H12 | **Self-registered members have no insertion path**: portal accounts exist only as invited accounts of existing participants (`auth_find_invitation`, `user_account_portal_participant` CHECK, `user_account_portal_participant_open`) | 0007:112-124, 0500:20-29 | New definer function creating participant + type assignment + position + sponsor relationship + invited account atomically, idempotent on email+code |
| H13 | **Erasure vs fraud/commission retention**: erasure deferred only by payout/hold/case (0504:413); a new fraud/clawback/commission-dispute state must be added to `prv_erasure_blockers` | 0702:310-410 | Add blockers (open commission dispute, pending withdrawal) when those tables are created |
| H14 | **Portal read gap** (section 4.3): tenant-wide readability of unprotected tables by any member session | `MT:136-160`; `0500_b5_identity.sql:1-11` | Mandatory portal-policy test; `app_participant_id()`-scoped policies on every new member-facing table |
| H15 | **Unpartitioned growth**: `sales_order`, `order_event`, `result_line`, `posting`, `audit_event`, `notification` are plain tables; DATABASE.md plans RANGE partitioning (DATABASE.md:77-92) that was never built; on a partitioned table every PK/UNIQUE must include the partition key (DATABASE.md:92), which conflicts with the `UNIQUE (tenant_id, id)` composite-FK recipe | 0203:3; DATABASE.md:92 | Decide partitioning before volume; do not retrofit onto composite-FK targets |
| H16 | **Doc drift**: DATABASE.md claims 75 tables, UUID v7 app-generated PKs (rule 6), `pg_trgm` "inferred"; reality 113 tables, `gen_random_uuid()` defaults, `pg_trgm` created (0200:7); `statement` and V1 tables absent; "No entity is tagged B-MKT" (DATABASE.md:7) while 4 B-MKT tables exist | DATABASE.md:5-7, 21; 0002:8; MT:51 | Treat migrations as authority; update DATABASE.md as part of the superseding ADR work |
| H17 | **pg-boss embedded in the same DB**; upgrade = new migration; reset rebuilds it; tests ignore it | 0008:1-6 | Keep job queue changes in their own migration |
| H18 | **Privileged-only provisioning**: new tenants need two independent vendor users (BUG-031) - an operational blocker for a single-founder start, not a data risk | 0043:1-6, 0044:1-8 | Plan bootstrap with two operators (seed does this in dev, `seed.ts:23-26`) |

---

## 10. Recommended guardrails for the transformation (PROPOSED)

1. Reserve **0900-0999**; no edits to 0001-0705; every migration additive (expand/contract). Backup + restore rehearsal before each deploy that touches money tables (H1).
2. Introduce the new money/commission concepts as **new insert-only tables referencing existing ledger/orders**, not by mutating `result_line`, `journal_entry` or `posting`. Extend `journal_entry` CHECKs with `NOT VALID` + `VALIDATE` and copy the latest origin guard (H2, H3).
3. All commission rates, thresholds, refund windows, hold periods, eligibility rules as **configuration rows with `basis_status`** (pack_rule/plan_rule/tenant_setting pattern), labelled PROPOSED DEFAULT until business confirms; none hard-coded (X-11, DEC-14).
4. Add the **portal-policy catalogue test** (section 4.3) before adding member-facing tables.
5. Every new table ships with: RLS, grants, guards, MT/ISO/EXM entries, privacy-map entry, guard test file, seed fixture - in the same increment.
6. Write the **superseding ADRs** for C1-C4 before any migration in 09xx; I do not take a side on C1 (wallet semantics) or C2 (customer accounts/payments) here.

---

## 11. Evidence ledger (path:line - fact)

- `packages/db/src/migrate.ts:8` - migration file name regex `^(\d{4})_[a-z0-9_]+\.sql$`.
- `packages/db/src/migrate.ts:9` - `RESETTABLE_DATABASE = /^nmp_/`.
- `packages/db/src/migrate.ts:31` - duplicate version throws.
- `packages/db/src/migrate.ts:47-63` - one transaction per migration, checksum recorded in `schema_migration`.
- `packages/db/src/migrate.ts:71` - `pg_advisory_lock(4117001)` serialises migrators.
- `packages/db/src/migrate.ts:84-92` - applies any unapplied file; changed checksum throws "forward-only"; no ordering check.
- `packages/db/src/pool.ts:22` - `NO_CONTEXT` clears all five `app.*` settings per transaction.
- `packages/db/src/pool.ts:77-94` - `withTenant` validates UUIDs and sets realm `tenant`, tenant, user, session, participant.
- `packages/db/src/pool.ts:97-109` - `withVendor` and `withSystem` realms.
- `packages/db/src/testing.ts:7` - test DB names `nmp_test`, `nmp_test_1..6`, `nmp_e2e` only.
- `packages/db/src/testing.ts:41-52` - `resetTestDb` truncates every `public`/`audit` table except `schema_migration` with `RESTART IDENTITY CASCADE`, after migrating.
- `packages/db/migrations/0001_foundation.sql:9-18` - `nmp_app` must not be superuser/BYPASSRLS/CREATEDB/CREATEROLE.
- `packages/db/migrations/0001_foundation.sql:54-61` - `apply_tenant_rls`.
- `packages/db/migrations/0002_tenancy_iam.sql:1-5` - composite tenant key rule.
- `packages/db/migrations/0002_tenancy_iam.sql:70` - `approval_approver_is_not_preparer`.
- `packages/db/migrations/0003_audit.sql:56` - per-tenant advisory lock in the audit chain trigger.
- `packages/db/migrations/0006_row_security_grants.sql:131-138` - explicit runtime grants by mutability class.
- `packages/db/migrations/0200_b2_participants.sql:150-175` - `participant` (no email/phone/password columns; `contact jsonb`, `external_ref NOT NULL`).
- `packages/db/migrations/0200_b2_participants.sql:63-71` - a document can be referenced once, by its uploader.
- `packages/db/migrations/0201_b2_genealogy.sql:91-124` - bitemporal `relationship`, one open parent per child and kind.
- `packages/db/migrations/0201_b2_genealogy.sql:130-162` - guard: overlap GN002, leg GN003, cycle GN001 under advisory lock.
- `packages/db/migrations/0203_b2_orders.sql:11` and `:127` - `item_class` includes `service`.
- `packages/db/migrations/0203_b2_orders.sql:89` - `attribution_source IN ('link','code','servicing','buyer')`.
- `packages/db/migrations/0203_b2_orders.sql:148-149` - order event types include `renewal_failed`, `cancelled`.
- `packages/db/migrations/0300_b3_plans.sql:196-199` - closed list of plan rule kinds (28).
- `packages/db/migrations/0301_b3_runs.sql:85` - `run_one_in_flight` per period.
- `packages/db/migrations/0400_b4_ledger.sql:1-2` - "Obligations of the tenant, never funds".
- `packages/db/migrations/0400_b4_ledger.sql:100-101` - ledger immutable triggers.
- `packages/db/migrations/0404_b4_functions.sql:5-13` - `led_balance`.
- `packages/db/migrations/0402_b4_payouts.sql:3-4` - "No real money moves ... no endpoint column anywhere".
- `packages/db/migrations/0604_b6_migration.sql:6-28` - precedent for extending ledger CHECK lists in a forward migration.
- `packages/db/migrations/0605_b6_migration_functions.sql:7` - latest `journal_entry_origin_guard`.
- `packages/db/migrations/0606_b6_roles_privacy.sql:108` - latest `case_file_insert_guard`; portal transactions may open only dispute, privacy, bank-detail cases.
- `packages/db/migrations/0702_bmkt_registers_locale.sql:204,278,310` - latest privacy map, market references, erasure.
- `packages/db/migrations/0701_bmkt_tax.sql:90-97` - restrictive `portal_self`/`portal_hidden` recipe.
- `packages/db/test/migrations.test.ts:8-59` - authoritative table lists; `:101-161` policy list; `:163-172` FK exceptions; `:186-197`, `:238-289` coverage tests.
- `packages/db/test/isolation.test.ts:9-42, 94-114` - tenant table list and readable-table equality.
- `packages/db/test/seed.ts:55` - `seedTenantRows` seeds one row in every tenant table as `nmp_app`.
- `packages/db/test/b5-guards.test.ts:529-552` - personal-data map covers every FK to participant and user_account.
- `apps/api/src/modules/int/export-model.test.ts:19-50` - every tenant table exported or excluded.
- `apps/api/test/isolation/isolation.test.ts:19-20` - route-driven isolation suite; `seed.ts:757-786` canaries/fingerprints from catalogue.
- `apps/api/src/seed.ts:1-6, 379-415, 424-445` - dev/e2e-only, idempotent, refuses production and non-local servers.
- `deploy/deploy.sh:31-45` - migrate then restart; rollback of app image only.
- `deploy/README.md:45` - no backups; synthetic data only.
- `engineering/MASTER_PROJECT_MEMORY.md:87` - migration ranges, V1 0800-0899.
- `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:45,55,58,62` - X-03, X-13, X-16, X-20.

UNVERIFIED
- Whether any non-synthetic member data exists in any environment.
- Whether the production migrator role is superuser/BYPASSRLS (H4).
- API-level protection of tables lacking portal policies (section 4.3); not audited here.
- Production Postgres settings (connection limits, partition support, replication).
- Exact line numbers marked "~" are approximate within 5 lines.
