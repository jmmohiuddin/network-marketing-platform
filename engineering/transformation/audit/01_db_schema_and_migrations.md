# Audit 01: database schema and migrations (packages/db)

Audit date 2026-11-30. Branch `claude/great-maxwell-qfh04p`. Read-only audit; nothing was run against a database (test results below are quoted from repo records, not re-run).
Evidence convention: `0NNN` = `packages/db/migrations/0NNN_*.sql`; `mig.test` = `packages/db/test/migrations.test.ts`; `iso.test` = `packages/db/test/isolation.test.ts`; `MPM` = `engineering/MASTER_PROJECT_MEMORY.md`. Business rules are labelled PROPOSED DEFAULT (configurable); legal points NEEDS COUNSEL.

## 1 Purpose and maturity

- Purpose: single PostgreSQL 16 system of record for a multi-tenant compensation-plan back end: tenancy/IAM, audit, imports, genealogy, orders, plan runs, obligations ledger, payouts (sandbox), tax statements, privacy, portal, migration tooling. Stack per `engineering/PROJECT_ENGINEERING_CONTEXT.md` (pg + SQL, no ORM, forward-only SQL migrations).
- Size (verified by grep): 81 migration files (`ls packages/db/migrations | wc -l`), 113 `CREATE TABLE` in schemas `public` + `audit` (matches the 113 names in the `mig.test` table lists + `schema_migration` created by `src/migrate.ts`), 6 `pgboss.*` tables (0008), ~53 distinct SECURITY DEFINER function names in 34 files (grep heuristic, includes redefinitions).
- Maturity: HIGH for what it covers. Every increment B1..B-MKT is recorded as done with db tests (MPM: B-MKT run 257 files / 5602 passed / 0 failed on `nmp_test_3` at 0705; not re-run in this audit). Constraint style is defensive (guards in the database, not only the API).
- Fit to the new model: LOW coverage of commerce. The schema models a commission-calculation back end fed by an external storefront (DEC-06, X-13). No product, plan/price, subscription, lead, lesson, resource, quotation or referral-link table exists (section 2.9).
- `engineering/context/DATABASE.md` (2227 lines) is the original 75-table design brief, NOT the current schema: it lacks `pack_rule`, `portal_sign_in_code`, `data_export`, `saved_view`, `migration_opening_balance`, `parallel_run`, `run_settlement`, `payout_hold`, `session`, `password_credential` (grep of backticked names: 0 hits each) and says PKs are app-generated UUID v7 (DATABASE.md rule 6) while every migration uses `DEFAULT gen_random_uuid()`. The migrations are the source of truth.

## 2 Inventory

### 2.1 Package files (`packages/db`)

| File | Role |
|---|---|
| `src/migrate.ts` | Runner (section 3.1). `--reset` only on DB names `^nmp_` |
| `src/pool.ts` | `getPool` (role nmp_app via `DATABASE_URL`), `withTenant`, `withVendor`, `withSystem`, `TransactionOptions` (repeatable read for full export) |
| `src/testing.ts` | Owner pool, `resetTestDb` (TRUNCATE every table except `schema_migration`), `createTenant`, `createUser`; refuses DBs not matching `^nmp_(test(_[1-6])?\|e2e)$` |
| `src/approvals.ts` | `recordApproval`, `eligibleApprovers` (SoD helper on `approval`) |
| `test/*.test.ts` | 17 files, ~263 `test()` call sites (grep count); `seed.ts` (680 lines) seeds one row per tenant table; `support.ts` helpers; `fixtures/in-2026-0.ts` |
| `vitest.config.ts` (root) | One worker, DB `NMP_TEST_DB` in `nmp_test`, `nmp_test_1..6` |

### 2.2 Tables by domain (113 app tables; migration in brackets)

| Domain | Tables |
|---|---|
| Tenancy / config | `tenant`, `market` (0002); `brand`, `calendar`, `period`, `setting_change_request` (0100); `tenant_setting_version` (0002; jsonb settings versions, insert-only); `market_checklist_entry`, `market_go_live_request`, `provider_config` (0101); `guardrail_rule`, `tax_rule` (0101, platform, no tenant_id); `pack_rule` (0700, platform) |
| IAM / sessions | `user_account`, `role`, `role_assignment`, `session`, `password_credential`, `mfa_credential`, `login_attempt` (0002); `role_grant_request`, `user_invitation` (0007); `service_account`, `api_key` (0102); `support_session` (0002); `portal_sign_in_code` (0500); `user_related_participant` (0401); `user_account.firebase_subject` (0250) |
| Audit | `audit.audit_event` (per-tenant hash chain), `audit.vendor_event` (0003); `approval` (0002) |
| Import / compliance analytics | `document`, `import_mapping`, `import_batch`, `import_row_error`, `cpl_fact_participant`, `cpl_fact_order`, `cpl_fact_payout_line`, `compliance_report_snapshot`, `compliance_figure` (0004) |
| Integration | `outbox_event`, `export_job`, `idempotency_key` (0005); `webhook_endpoint`, `webhook_delivery` (0104); `inbound_event` (0203); `data_export`, `data_export_file` (0602) |
| Cases | `case_file`, `case_event`, `case_evidence` (0103; types extended in 0204, 0401, 0502, 0702) |
| Participants / agreements | `participant_type`, `participant`, `participant_type_assignment`, `participant_signal`, `agreement_version`, `agreement_acceptance` (0200) |
| Genealogy | `position`, `position_status_history`, `position_ownership`, `relationship`, `path_model`, `path_node` (0201); `customer_servicing` (0202) |
| Orders | `product_volume_map`, `sales_order`, `order_line`, `order_event`, `late_transaction` (0203) |
| Plans / runs | `plan`, `plan_market`, `plan_calendar`, `plan_version`, `plan_rule`, `plan_transition`, `guardrail_decision` (0300); `run_snapshot`, `run`, `result_line`, `qualification_state`, `simulation`, `sim_result_line`, `golden_dataset`, `adjustment_origin`, `restatement` (0301); `plan_version_filing` (0600) |
| Ledger | `ledger_account`, `journal_entry`, `posting`, `gl_account_map`, `journal_export` (0400); `run_settlement` (0401) |
| Payouts / bank / tax profile | `bank_detail_request`, `bank_detail_version`, `payout_batch`, `payout_batch_line`, `payout_instruction`, `sandbox_provider_payment`, `payout_exception`, `payout_hold` (0402); `tax_profile` (0403) |
| Tax statements | `tax_line`, `tax_form_generation`, `tax_form` (0701) |
| Portal / privacy | `notification`, `notification_preference` (0501); `privacy_request`, `privacy_export` (0504); `saved_view` (0603) |
| History migration | `migration`, `migration_opening_balance`, `migration_opening_state`, `parallel_run`, `parallel_run_difference` (0604) |
| Job queue | `pgboss.version/queue/schedule/subscription/job/archive` (0008; schema `pgboss`, not covered by the RLS tests) |
| Bookkeeping | `schema_migration` (created by `src/migrate.ts`; nmp_app has no privilege) |

Dropped column: `tax_profile.prior_year_totals` (0701 line 102). No table dropped after creation.

### 2.3 Roles, permissions (data in migrations)

- Base roles are rows in `role` (`tenant_id NULL`, `is_base`): inserted by 0007 (11 roles incl. Tenant admin, Finance approver, Payout officer, Compliance officer, Support agent, DPO, Integration), then OVERWRITTEN whole-array by UPDATE in 0106, 0206, 0304, 0405, 0505, 0606, 0703. Each file says it is generated by `renderBaseRoleUpdate(...)` in `apps/api/src/lib/permissions.ts` and `apps/api/src/lib/permissions.test.ts` fails when file and catalogue differ.
- `product.manage` already exists as a permission (0206 Tenant admin) but gates only order-ingest retry/readers (`apps/api/src/modules/ord/routes-ingest.ts:51,60`), not a catalogue.
- Approval-setting registry functions `money_setting_keys()`, `approval_setting_keys()` (latest 0606) are pinned by `mig.test`.

### 2.4 Request-context functions (0001, 0040, 0200, 0500)

`app_tenant_id()`, `app_realm()`, `app_user_id()` (0040), `app_actor_type()` (0200, default 'system'), `app_participant_id()` (0500). `apply_tenant_rls(regclass)` (0001, REVOKEd from PUBLIC), `forbid_mutation()` (0001), `set_once_guard()` (0200), `ledger_immutable()` (0400), `approval_decides()`, `pending_request_insert_guard()` (0107), `actor_is_acting_user()` (0108).

### 2.5 SECURITY DEFINER inventory (by purpose; migration of latest definition)

| Purpose | Functions |
|---|---|
| Pre-context auth (system realm only, `require_system_realm()`) | `auth_find_user` (0500), `auth_find_session` (0040), `auth_open_session` (0500), `auth_elevate_session` (0500), `auth_reauth_session` (0500), `auth_record_login_attempt`, `auth_count_recent_failures` (0006), `auth_find_invitation` (0042), `auth_find_api_key`, `auth_touch_api_key` (0102), `tenant_by_slug` (0500), `system_tenant_ids` (0007), `revoke_sessions_of_closed_account` (0040) |
| Audit chain | `audit.audit_event_chain`, `audit.vendor_event_chain` (0003; pinned `search_path`, `timezone UTC`) |
| Outbox / webhook / job pollers (cross-tenant) | `outbox_claim`, `outbox_settle` (0005), `webhook_claim_due`, `webhook_fan_out` (0104), `connector_for_webhook` (0205), `pay_provider_for_webhook` (0404) |
| Scheduled scans | `pln_due_activations` (0302), `pay_due_instructions`, `pay_due_provider_reviews` (0404), `dist_due_notifications` (0501), `comp_overdue_disputes` (0502), `int_due_full_exports` (0602), `mig_due_comparisons` (0605), `cpl_grievances_to_escalate` (0702), `gen_stale_models`, `gen_analyze_genealogy` (0303/0205) |
| Sole writers of a table | `tax_generate_forms` (0701; only writer of `tax_form`, `tax_form_generation`), `mig_apply_batch`, `mig_compare` (0605), `par_record_contact_email` (0704) |
| Privacy | `prv_erase_participant` (latest 0702), `prv_correct_participant`, `prv_sign_in_attempts`, `privacy_deadline_lookup` (0504) |
| Vendor second person | `assert_vendor_second_person`, `vendor_users_linked` (0043/0044) |
| Other | `tenant_region_guard` (0004), `pay_payee_blockers`, `pay_shared_fingerprint_count` (0503/0506), `pay_pending_bank_review` (0512), `notification_locale`, `portal_locale` (0702) |

Ledger writers `ledger_post`, `led_post_run`, `period_mark_paid`, `led_balance` live in 0404 (SECURITY INVOKER unless marked; UNVERIFIED which of these is DEFINER).

### 2.6 Jobs touching the schema

pg-boss 10.4 schema v24 installed by migration 0008 (the API runs with `migrate: false`); outbox dispatch via `outbox_claim/outbox_settle`; scan functions in 2.5. Job code lives in `apps/api/src/modules/*` (outside this audit).

### 2.7 Routes / screens

None in this package. API modules that own tables: `apps/api/src/modules/{aud,cas,comp,cpl,crm,dist,gen,iam,imp,int,led,mig,ops,ord,par,pay,pln,prv,rpt,support,tax,ten}` (`ls apps/api/src/modules`).

### 2.8 Data to preserve: where it lives

| Data | Tables (key columns) | Mutability |
|---|---|---|
| Members | `participant` (`external_ref`, `account_type`, `market_id`, `display_name`, `contact` jsonb, `status` active/merged, `pseudonymised_at`, `enrolled_at`); `participant_type` (flags `can_earn`, `counts_as_end_customer`, `can_sponsor`, `can_hold_positions`); `participant_type_assignment`; `position` (`position_ref`, 6-char base36 `label`, `status`); `position_ownership`; `position_status_history`; `user_account` (`participant_id`, realm 'portal') | `participant` only active->merged once (trigger `participant_guard`, 0200); `position` only status/status_from (0201); no DELETE |
| Sponsor / placement | `relationship` (`kind` sponsor/placement, `parent_position_id`, `child_position_id`, `leg`, `valid_from/to`, `recorded_at`, `superseded_at`, `event_type` enrolment/change/correction/rule/migration); `path_node`/`path_model` = derived, rebuildable | `relationship`: only `valid_to`, `superseded_at` set once (`set_once_guard`); cycles GN001, overlap GN002, leg taken GN003 (0201); partial unique `relationship_one_open_parent` |
| Customers | `participant` (customer type), `customer_servicing` (customer -> servicing position, `source`) | closed once via `valid_to` |
| Orders | `sales_order` (`source_system`+`source_order_id` unique, `buyer_id`, `attributed_position_id`, `attribution_source` link/code/servicing/buyer, `amount_minor`, `currency`, `credited_at`, `period_id`), `order_line` (`sku`, `item_class`, `quantity`, `volumes`), `order_event` (refund, return, exchange, chargeback, chargeback_reversed, renewal_failed, cancelled), `inbound_event`, `late_transaction` | facts fixed; only `period_id`, `attributed_position_id`, `attribution_source` set once; lines/events insert-only |
| Commissions | `run` (state machine), `run_snapshot` (gzip input + sha256), `result_line` (`amount_minor <> 0`, `source_kind`, `trace`), `qualification_state`, `adjustment_origin`, `restatement`, `run_settlement` | `result_line`, `run_snapshot`, `qualification_state` insert-only; `run` guarded by `run_guard` (0301); one committed run per period (`run_one_committed`) |
| Ledger balances | `ledger_account` (types incl. `payee_payable`, `clawback_receivable`, `credit_liability`), `journal_entry` (idempotency key unique per tenant), `posting`. NO stored balance column: balance = sum of postings (`led_balance`, 0404) | `ledger_immutable()` trigger on `journal_entry`, `posting`; no UPDATE/DELETE grant; balanced per entry (deferred constraint trigger) |
| Payouts | `payout_batch`, `payout_batch_line`, `payout_instruction`, `sandbox_provider_payment`, `payout_exception`, `payout_hold`, `bank_detail_version` (sealed), `tax_profile` | instruction/payment insert-only per mig.test list |
| Tax | `tax_line`, `tax_form`, `tax_form_generation` | insert-only |
| Audit | `audit.audit_event` (seq + hash chain, `audit.verify_audit_chain`) | insert-only for all roles incl. owner (trigger) |

Staging only: `deploy/README.md` "Not production ... no backups of the `pgdata` volume yet. Use synthetic data only." No evidence in repo of production member data (UNVERIFIED whether any live DB exists outside this repo). Treat the schema, not rows, as the preserved asset, plus any real data the founder later loads.

### 2.9 Product / catalogue / subscription / lead / lesson tables: existence check

Grep of `CREATE TABLE` names for product|catalog|subscr|lead|lesson|course|wallet|commission|referral|invoice|payment|price|plan across `packages/db/migrations`:

| Concept | Exists? | Nearest thing |
|---|---|---|
| Product / service catalogue, prices, plans | NO | `product_volume_map` (0203): per-tenant/market SKU -> `item_class` (product, starter_kit, service, shipping, fee) + `volumes` jsonb, effective-dated; no name, price, description, category |
| Subscription / renewal / recurring billing | NO | `order_event.type = 'renewal_failed'` is in the CHECK but the API refuses it: `apps/api/src/modules/ord/event-ingest.ts:140-141` "Subscription events (renewal_failed) are not supported yet" |
| Lead / prospect / CRM pipeline | NO (and DEC-01/X-13 "CRM pipelines" refused) | `participant_signal` (hashed duplicate signals), `customer_servicing`. Landing-page leads are an append-only JSONL file, `site/leads/server.mjs:92` (`appendFile(leadsFile, ...)`), not in the database |
| Lesson / course / certificate / quiz | NO (X-13 "LMS" refused) | none |
| Marketing resource / asset | NO | `document` (class evidence, agreement, tax_form, export, sensitive_id, disclosure) |
| Referral code / link | NO table | attribution hint by `position_ref` at order ingest (`apps/api/src/modules/ord/attribution.ts:49`), `position.label` (6-char base36, unique per tenant, 0201) |
| Customer payment / invoice | NO | `provider_config.kind` includes 'payment' (0101) as eligibility record only; no collection adapter (payout adapters only 'sandbox','bank_file_csv', 0402) |
| Wallet / stored value | NO, by design (X-03) | balances derived from postings; `ledger_account.credit_type_id` reserved with no table ("V1", 0400 line 14) |
| Quotation / service order | NO | `case_file` types (genealogy_change, genealogy_correction, duplicate, transfer, adjustment, dispute, restatement, returned_payment, write_off, bank_detail, grievance, privacy; per DATABASE.md section 7, extended through 0702) |

## 3 How it works

### 3.1 Migration runner (`src/migrate.ts`)
1. Read `migrations/*.sql`, sort by file name, require `^\d{4}_[a-z0-9_]+\.sql$` and unique 4-digit version.
2. Open a client, take `pg_advisory_lock(4117001)`; with `--reset` drop schemas `audit` and `public` (refused unless DB name matches `^nmp_`; production DB is `nmp`, `docker-compose.yml` db `POSTGRES_DB: nmp`, so reset cannot run there).
3. `CREATE TABLE IF NOT EXISTS schema_migration (version PK, name, checksum sha256, applied_at)`.
4. For each file: version unapplied -> `BEGIN; <file sql>; INSERT schema_migration; COMMIT` (one transaction per file, so no `CREATE INDEX CONCURRENTLY`, no top-level transaction control); applied with a different checksum -> throw "was changed after it was applied; migrations are forward-only". No name comparison, no down migration, no dry run, no ordering check (a lower unapplied version is applied after higher applied ones, which is how 0250 coexists with B3).
5. Deploy: `deploy/deploy.sh` -> `docker compose --profile tools run --rm migrate` (as `nmp_owner`) BEFORE `up -d`; on failed health check only the api/web image tag is rolled back, the schema is not.

### 3.2 Runtime role and request context (`src/pool.ts`)
1. API connects as `nmp_app` (`getPool`, `DATABASE_URL`). 0001 creates it NOLOGIN (`deploy/db-init.sh` creates it with LOGIN first on a fresh volume) and aborts if it is SUPERUSER/BYPASSRLS/CREATEDB/CREATEROLE.
2. `withTenant(ctx, fn)`: UUID-validates tenantId/userId/sessionId/participantId, `BEGIN`, `set_config(name, value, true)` (transaction-local, bound parameters) for `app.realm='tenant'`, `app.tenant_id`, `app.user_id`, `app.session_id`, `app.participant_id`; `withVendor` sets realm 'vendor' only; `withSystem` realm 'system'. Every helper first blanks all five settings (`NO_CONTEXT`).
3. A portal (member) session is still realm 'tenant' with `app.participant_id` set (0500 header); RESTRICTIVE policies narrow it to the participant's own rows.

### 3.3 Tenancy and RLS pattern
- Every tenant table: `tenant_id uuid NOT NULL REFERENCES tenant(id)`, `UNIQUE (tenant_id, id)`, then `SELECT apply_tenant_rls('t')` which does `ENABLE` + `FORCE ROW LEVEL SECURITY` and creates policy `tenant_isolation` with `USING`/`WITH CHECK ((app_realm() = 'tenant') AND tenant_id = app_tenant_id())` (0001). The realm is in the predicate, so a vendor/system transaction carrying a tenant id sees nothing (`iso.test` cases).
- References between tenant rows are composite FKs `(tenant_id, x_id)` because referential checks bypass RLS (header of 0002). `mig.test` lists the only FKs allowed without tenant_id (`KEYS_WITHOUT_TENANT_ID`, 8 names).
- Platform tables without tenant_id (`guardrail_rule`, `tax_rule`, `pack_rule`): policy `platform_read` (realms tenant, vendor, system), SELECT-only grant, `forbid_mutation` trigger.
- Vendor realm reads only `tenant`, `market`, `support_session` plus vendor-owned rows (`iso.test` `VENDOR_READABLE_TENANT_TABLES`).
- Credentials (`password_credential`, `mfa_credential`) have no tenant_id; policy `acting_user` (0040, BUG-002). `login_attempt` has RLS, no policy, no grant: reachable only through `auth_*` functions.
- Grants are explicit per table, minimal, often column-level (`GRANT UPDATE (valid_to) ON ...`); there are no default privileges in `public` (grep `DEFAULT PRIVILEGES` hits only `pgboss`, 0008:176). No TRUNCATE, no DDL for `nmp_app` (`mig.test` "owns no table, sequence, function or schema").

### 3.4 Append-only and immutability mechanisms (layered)
1. Revoked UPDATE/DELETE/TRUNCATE for `nmp_app` (grant omitted).
2. `BEFORE UPDATE OR DELETE` trigger that also binds the owner: `forbid_mutation()` (generic), `ledger_immutable()` (SQLSTATE insufficient_privilege "LEDGER_IMMUTABLE"), `set_once_guard(cols...)` (listed columns NULL -> value once; used by `relationship`, `position_ownership`, `customer_servicing`, `product_volume_map`, `sales_order`), table-specific guards (`position_guard`, `participant_guard`, `run_guard`, `inbound_event_guard`, `late_transaction_guard`, `outbox_event_guard`, `participant_type_guard`).
3. 64 distinct tables carry a `BEFORE UPDATE OR DELETE` trigger (grep of `CREATE TRIGGER`, lower bound: other trigger shapes exist), incl. `approval`, `tenant_setting_version`, `audit.*`, `order_line`, `order_event`, `result_line`, `run_snapshot`, `journal_entry`, `posting`, `tax_line`, `tax_form`.
4. Hash integrity: `run_snapshot_hash_guard` (content sha256 checked on insert, replay detects tamper), `journal_export_guard`, `tax_form_hash`.
5. Balance: statement trigger `posting_balance` + deferred constraint trigger `journal_entry_balanced` (at least 2 postings, debits = credits); `journal_entry_origin_guard` lets `nmp_app` post only for an existing committed run, payout instruction of an approved batch or approved write-off case, with the origin's approval (0400:134-162; trigger `WHEN (current_user = 'nmp_app')`). The migration opening entry (0604 event_type `migration_opening`) is posted by SECURITY DEFINER `mig_apply_batch` (0605:155), which runs as owner and therefore skips every `current_user = 'nmp_app'` guard: a new DEFINER writer must re-implement the guard's checks itself.
6. Audit chain: `audit.audit_event` BEFORE INSERT trigger takes `pg_advisory_xact_lock('audit.audit_event:'||tenant)`, assigns `seq`, `prev_hash`, `hash = sha256(prev || to_jsonb(row))`; callers cannot forge (iso.test "cannot forge"); `audit.verify_audit_chain(tenant)` returns first broken seq. `audit.vendor_event` is a separate single chain (no tenant column). E-ADR-05/06.
7. Separation of duties in SQL: `approval` `CHECK (approver_id <> preparer_id)`; `approval_decides()`; guards that bind `decided_by`/`created_by` to `app_user_id()` when `current_user = 'nmp_app'` (`actor_is_acting_user`); run commit needs approval by neither preparer nor commit requester (0301 `run_guard`).
8. "Every state change writes an audit_event in the same transaction" is an API convention (PROJECT_ENGINEERING_CONTEXT), not a table trigger: UNVERIFIED that every state-changing table has audit coverage; only the chain itself is enforced in SQL.

### 3.5 Migration discipline and edit history
- Forward-only, checksum-locked, one tx per file (3.1). Policy text: `engineering/context/ARCHITECTURE.md` lines 394, 483, 526-527: expand-then-contract, old code must run on new schema, no down-migrations, rollback = redeploy previous image.
- Edit-in-place history: `git log --diff-filter=M -- packages/db/migrations` returns nothing, so no committed migration was ever modified after commit. Before commit, files were edited after first local application: 0600, 0604, 0606 twice (B6 `increments/B6/HANDOFF.md` line 9, "untracked and not shipped"); 0701, 0702 once (`increments/B-MKT/HANDOFF.md` lines 8-9). Consequence recorded in MPM (B6 Open): `nmp_e2e`/`nmp_dev` had applied 0600/0604/0606 before the edits, so `migrate` refuses on checksum and the DB needs `--reset`.
- Corrections are made by a later file, never an edit: 0107/0108/0109 fix B1; 0207 fixes B2; 0303/0305/0306 fix B3; 0406/0407/0409/0411/0412 fix B4; 0506/0510/0511/0512 fix B5; 0705 fixes B-MKT. Pattern for changing an enum: `ALTER TABLE ... DROP CONSTRAINT x_check, ADD CONSTRAINT ...` (0604 lines 6-28 for `ledger_account.type`, `gl_account_map.account_type`, `journal_entry.event_type/origin_type`, `inbound_event.source`, `simulation.kind`; 0702:52 for `notification.locale`); function bodies replaced with `CREATE OR REPLACE FUNCTION` (e.g. `market_references` redefined in 0204, 0303, 0404, 0606, 0702; `prv_erase_participant` in 0504, 0506, 0511, 0606, 0702).
- 0008 begins with `DROP SCHEMA IF EXISTS pgboss CASCADE`: safe only because it runs once; do not reuse that pattern.

### 3.6 Migration number map

| Range | Owner | Used | Unused inside range |
|---|---|---|---|
| 0001-0099 | MVP-A | 0001-0008, 0010, 0011, 0020-0022, 0030, 0031, 0040-0044 | rest |
| 0100-0199 | B1 | 0100-0109 | 0110-0199 |
| 0200-0299 | B2 | 0200-0208, 0250 (Firebase, on main) | 0209-0249, 0251-0299 |
| 0300-0399 | B3 | 0300-0306 | 0307-0399 |
| 0400-0499 | B4 | 0400-0407, 0409, 0411, 0412 | 0408, 0410 (never used), 0413-0499 |
| 0500-0599 | B5 | 0500-0506, 0510-0512 | 0507-0509 (never used), 0513-0599 |
| 0600-0699 | B6 | 0600-0606 | 0607-0699 |
| 0700-0799 | B-MKT | 0700-0705 | 0706-0799 (MPM: "next 0706") |
| 0800-0899 | V1 (reserved, MPM "How increments are built") | none | all. V1 plans 5 tables: `credit_type`, `fx_rate`, `integrity_signal`, `license_entitlement`, `update_log` (DATABASE.md 4) |

- Highest applied-able number today: 0705. Next free anywhere: 0706 (B-MKT range) or any number >= 0800. The runner enforces only "4 digits, unique", NOT the ranges; ranges are a convention in MPM.
- PROPOSED DEFAULT (configurable): the transformation takes sub-blocks of 0800-0899 (for example 0800-0809 catalogue/offers, 0810-0819 subscriptions/orders extension, 0820-0829 commissions, 0830-0839 CRM/leads, 0840-0849 learning/resources, 0850-0859 wallet-statement views, 0860-0869 base roles/permissions), leaving the V1 licence tables to a later range or to renumbering (decision for `07_OPEN_DECISIONS_AND_CONFLICTS.md`). Alternative: 0900-0999 and keep 0800-0899 for V1.

### 3.7 Adding a NEW module's tables safely: checklist and the tests that fail

| Step | Rule | Test / mechanism that fails if broken |
|---|---|---|
| File name | `NNNN_name.sql`, unique version, lowercase | `loadMigrationFiles` throws |
| Idempotent whole-DB run | `migrate(url,{reset:true})` then second run applies nothing | `mig.test` "apply from an empty database and are idempotent" |
| Table list | Every created table appears in the exact list | `mig.test` "create every release A table ..." compares sorted equality with `RELEASE_A_TABLES + ENGINEERING_TABLES + B1..BMKT_TABLES + schema_migration`: a new table FAILS this until a new `<NEW>_TABLES` array is added to the spread |
| tenant_id => policy | `SELECT apply_tenant_rls('t')`; no hand-rolled variant | `mig.test` "every table with a tenant_id column has RLS enabled and forced"; "policy set is exactly tenant isolation on every tenant_id table plus the listed policies" (any extra/changed policy must be added to `POLICIES_BEYOND_TENANT_ISOLATION`); "every application table has RLS enabled and forced, with or without a tenant_id column" |
| Composite FKs | Every FK into a tenant table includes `tenant_id` | `mig.test` "every foreign key between tenant-scoped tables carries tenant_id" (exact list `KEYS_WITHOUT_TENANT_ID`) |
| Insert-only | Omit UPDATE/DELETE grant AND add `forbid_mutation` trigger | `mig.test` `INSERT_ONLY_TABLES` (opt-in list: a forgotten table is NOT detected) |
| No floats | `bigint` minor units + `char(3)` currency | `mig.test` "use no floating point column anywhere" |
| FK to `market` | Add count to `market_references()` via `CREATE OR REPLACE` | `mig.test` `MARKET_REFERENCES` equality both ways |
| Seed row per readable table | Any table with SELECT for `nmp_app` needs a row in `test/seed.ts` and a name in `iso.test` `TENANT_ID_TABLES` | `iso.test` "the seed leaves a tenant A row and a vendor row in every table the runtime role can read" (equality on the readable set) |
| Full export model | New tenant table in `EXPORTED_TABLES` or `EXCLUDED_TABLES`; secret-like columns (`_hash`, `_sealed`, `token`, `secret`, `signature`, `storage`, `content`) named | `apps/api/src/modules/int/export-model.test.ts` |
| API isolation | Routes added to `apps/api/test/isolation/route-registry.ts` / `cases.ts`; module boundaries via `apps/api/test/boundaries.test.ts` | those suites |
| Portal exposure | A table holding one participant's data needs a RESTRICTIVE `portal_self`/`portal_hidden` policy and an entry in the `mig.test` policy list; otherwise a portal session (realm 'tenant' + `app.participant_id`) can read every row of the tenant at DB level. No test forces this; `T-B5-40` (MPM B5) sweeps routes only | RISK, see section 9 |
| Erasure / export | Personal data in a new table must be added to `prv_erase_participant` and the data-subject export (`CREATE OR REPLACE`, latest 0702) | no generic test: UNVERIFIED coverage check |
| New permissions | Add to the catalogue in `apps/api/src/lib/permissions.ts` and generate the next base-role UPDATE migration | `apps/api/src/lib/permissions.test.ts` |
| New enum value | DROP/ADD CHECK constraint in a new migration; update dependent functions/guards | table-specific guard tests (`b*-guards.test.ts`) |

## 4 Test coverage and known open bugs

- DB package tests: `approvals`, `auth`, `b1..b6-guards`, `bmkt-guards`, `case-evidence-race`, `immutability`, `isolation`, `migrations`, `pool`, `references`, `session-integrity`, `support-session` (+ `support.ts`, `seed.ts`). Largest: `bmkt-guards` 770 lines, `b6-guards` 751, `b2-guards` 721.
- What is asserted: RLS enabled+forced on every table; exact policy set; FK tenant coverage; nmp_app has no elevated attribute and owns nothing; insert-only privilege matrix (32 tables); audit chain forgery/tamper detection with a non-UTC session zone; outbox guard; approval self-approval rejection; cross-tenant visibility matrix for 8 contexts; composite FK denial returns the same error for foreign and unknown ids (`references.test.ts`).
- Last recorded totals (not re-run here): MPM B-MKT 257 files / 5602 passed / 0 failed; B6 243/5241; B5 220/4763. Typecheck api+web clean.
- Open items touching this area (from MPM and `engineering/BUG_REGISTER.md`): `nmp_e2e` at 0704, `nmp_dev`/`nmp_test_1`/`nmp_test_4` at 0703, `nmp_test` at 0606 (MPM B-MKT Open); a SEC re-review backlog (TK-B6-20) incl. SEC-BM-1..4 "fixed, not re-reviewed or browser-checked"; "approvals_required not NOT NULL in SQL" (B4 Open); DB 0209 follow-ups (`path_model.valid_until`, case guard vs 'updated' actors) listed in B2 Open: UNVERIFIED whether ever applied (no 0209 file exists); AC-S1-2 2M positions NOT met (engine memory, not DB).
- Gaps in coverage: no test forces a portal policy on a new participant table; `INSERT_ONLY_TABLES` is opt-in; no test that every state change audits; pgboss schema outside RLS tests; no restore test.

## 5 What works / what is incomplete

Works (with evidence): tenant isolation with realm-aware FORCE RLS; 113 tables with composite tenant keys; insert-only ledger/results/audit with owner-proof triggers; hash-chained audit with verifier; bitemporal sponsor/placement with DB-enforced no-cycle, no-overlap, leg uniqueness (per-tenant, per-kind advisory lock); idempotent order ingest (`inbound_event_natural_key`, `sales_order` unique source key); one committed run per period; per-entry balanced journal with idempotency key; sealed bank and tax ids; privacy erasure by pseudonymisation that keeps ledger/runs; settings as versioned jsonb (`tenant_setting_version`), so new configuration keys need no DDL.

Incomplete / absent:
- Backups: none (`deploy/README.md` "no backups of the `pgdata` volume yet"); `deploy.sh` has no `pg_dump`/snapshot step before `migrate`; target posture (WAL archive + daily snapshots, quarterly restore drill, RPO <= 5 min / RTO <= 4 h) is a PROPOSAL in `engineering/context/ARCHITECTURE.md` lines 207, 440, 544-551, 719 (O-7), not implemented.
- Rollback: image only. A failed health check re-ups the previous api/web image against the already-migrated schema (`deploy/deploy.sh` last block). No down migrations by policy.
- Partitioning: none (E-ADR-12, D-B2-18, D-B3-22); volumes unproven beyond S-1/S-2 spike notes.
- Per-transaction commission status (Pending/Approved/Paid/Reversed/Cancelled, master prompt section 7) has no table: commissions exist only as `result_line` rows of a committed run, paid via batch lines/instructions.
- `credit_type`, `fx_rate`, `integrity_signal`, `license_entitlement`, `update_log` (V1) not built; `ledger_account.credit_type_id` has no FK.
- Customer payment collection: no adapter (see 2.9).
- Market gating for Bangladesh multi-level plans (X-20/DEC-20): grep of `packages/db/migrations` and `apps/api/src` finds no 'BD' or Bangladesh gate (only `modules/cpl/measures.ts:47` multilevel measure): UNVERIFIED enforced anywhere.

## 6 What the new business model can reuse unchanged

| Reuse | Why |
|---|---|
| Tenancy + RLS recipe, `withTenant`/`withVendor`/`withSystem`, `apply_tenant_rls`, composite-FK convention | Pattern for every new table; no change needed |
| `participant` + `participant_type` (can_earn / counts_as_end_customer / can_sponsor flags) | Members, customers and affiliates are participants of different types; types are tenant-configured with approval |
| `position`, `relationship` (sponsor + placement, bitemporal), `path_node`, `customer_servicing` | Referral/sponsor attribution and network; no migration needed for list view and tree |
| `sales_order`, `order_line`, `order_event`, `inbound_event`, `product_volume_map` | Sale, refund, chargeback, cancellation facts with idempotent ingest and `attribution_source` link/code; `item_class` already has `service`; `order_event.type` already has `renewal_failed`, `cancelled` |
| `plan`/`plan_version`/`plan_rule`, `run`, `result_line`, `late_transaction`, `restatement`, `adjustment_origin` | Per-plan configurable commission rules, reversal via late/adjust paths; `result_line.reversal_policy` order_line/restatement |
| `ledger_account`, `journal_entry`, `posting`, `gl_account_map`, `journal_export` | Obligations ledger; balance derived from postings (`led_balance`); "earnings balance owed" without stored value (X-03 compliant) |
| `payout_*`, `bank_detail_*`, `payout_hold`, `tax_*`, `provider_config` | Withdrawal flow in sandbox/bank-file form, holds, withholding statements |
| `approval`, `case_file`/`case_event`/`case_evidence`, `setting_change_request`, `tenant_setting_version` | Two-person approvals, disputes, configurable policies without DDL |
| `notification`, `notification_preference`, `portal_sign_in_code`, portal realm | Member portal and mails (`notification.topic` CHECK is statement, payout, dispute, security, privacy, plan_change at 0501:28 and `notification_template` pins the topic per template, so renewal reminders need a new topic and template) |
| `audit.audit_event`, `outbox_event`, `webhook_*`, `api_key`/`service_account`, `idempotency_key`, pg-boss | Audit, events, integrations, jobs |
| `data_export*`, `migration*`, `parallel_run*` | Safe cutover / history import for existing members and commission history |
| `brand_id` on `position` and `sales_order` | Multi-brand dimension already present |
| `market` (+ `pack_rule`, `tax_rule`, `guardrail_rule`) | Country packs and compliance rules (Bangladesh is NEEDS COUNSEL and X-20/DEC-20 gated) |

## 7 Gaps against the master prompt (`engineering/transformation/MASTER_PROMPT.md`)

| Requirement | Status | Note |
|---|---|---|
| section 3/4 product + service catalogue, plans, pricing models (monthly, annual, lifetime, license, custom, retainer, project) | ABSENT | New tables needed: offering, category, price plan, media, FAQ/benefits; `product_volume_map` is a volume map only |
| section 4 purchase flow, order tracking, quotation / inquiry | ABSENT | Orders arrive only by inbound API/connector (`inbound_event`); no customer account (DEC-13, X-16); quotation could reuse `case_file` only after a type change |
| section 4/7 subscription lifecycle, renewal, failed payment, expiry | ABSENT | API refuses subscription events (`event-ingest.ts:140`); `sales_order` has no recurrence/subscription key; need subscription + invoice/payment-attempt tables |
| section 5 registration with auto-captured referral code | PARTIAL | `position.label`/`position_ref` can serve as code (attribution at ingest); no join-link table, no landing capture; public join uses `site/leads` JSONL, not DB |
| section 6 per-product/service referral links, landing pages, conversion tracking | ABSENT | Need link + click/lead/conversion tables |
| section 7 per-offering commission policy; recurring commission with eligibility; status Pending/Approved/Paid/Reversed/Cancelled | PARTIAL | Plans/rules are configurable per plan and market, runs are periodic batches; no per-transaction commission row/status; `result_line.source_kind` is a fixed list (retail_sale, downline_volume, enrolment_order, pool, match, clawback, other); `journal_entry.event_type` fixed list (0604) |
| section 8 member CRM pipeline (New Lead ... Lost) | ABSENT, and conflicts X-13 | Need lead, pipeline stage, follow-up, communication log, notes tables (member-owned, RLS by owner position) |
| section 9 network views, active/inactive, team sales | PARTIAL | Data exists (`relationship`, `path_node`, `sales_order.attributed_position_id`, `position.status`); read models/aggregates not in db package |
| section 10 learning center, section 11 resource center | ABSENT, and conflicts X-13 | `document` classes are fixed (evidence, agreement, tax_form, export, sensitive_id, disclosure); new tables needed |
| section 12 wallet | PARTIAL, constrained by X-03 | Balances derived from `posting`; "pending commissions" = calculated-uncommitted `result_line`; refund adjustments via `adjustment_origin`/`late_transaction`; no stored-value wallet allowed |
| section 13 admin: product, service, subscription, MRR/ARR | ABSENT (data model) | Reports `rpt` exist for compliance dashboards; no MRR/ARR source tables |
| section 15 fraud safeguards (self-referral, duplicates) | PARTIAL | `participant_signal` hashed duplicate signals (0200), `pay_shared_fingerprint_count` (bank fingerprint sharing), idempotent order keys; no self-referral check at order/attribution level in SQL: UNVERIFIED in API |
| section 16 safe migrations and backups | PARTIAL | Checksums and per-file transactions yes; backups no (section 5) |
| section 2/16 preserve members, network, ledger, commissions | MET by design | No DELETE on `participant`, `position`, `relationship`, ledger, results; all new work must be additive |

## 8 Conflicts with existing hard rules

| Rule | Source | Conflict with the transformation brief |
|---|---|---|
| X-03 / DEC-03 / K-7 no wallets, stored value, e-pins, crypto; never hold funds; "earnings balance owed by the tenant" | `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md` lines 45, 78; K-7 line 392 | Brief section 12 "Enhance the wallet ... available balance". Resolve as a derived statement view over `posting`, not a table of value. A `credit_type`/store-credit design would also conflict. NEEDS COUNSEL (Q-2) for any held-funds element |
| X-13 / DEC-01 / DEC-06 no native storefront, inventory, LMS, marketing automation, CRM pipelines | same file lines 55, 76, 81 | Brief sections 4, 8, 10, 11 require marketplace, CRM, LMS, resource centre. Requires an explicit founder amendment of the PRD (E-ADR-16: "Founder changes the PRD") and a new ADR; or integrate external tools |
| X-16 / DEC-13 customers are not users; only two public pages | lines 58, 88 | Brief section 4 customer purchase/registration and subscription access. Customer accounts need a new realm or a participant-linked portal account (today portal realm = member participant, 0500) |
| X-01 / DEC-05 no income projections, no recruit leaderboards; X-17 no recruiting tools | lines 43, 59, 80 | Brief sections 5/9/15 dashboards must show only real earnings; new analytics tables must not store projections or rankings (BR-HON-01) |
| X-02 earnings shown only from real payouts | line 44 | Dashboard "pending commissions" must be labelled as calculated, not paid |
| X-11 / DEC-14 no numeric rate, threshold, window hard-coded | lines 53, 89 | Commission percentages, renewal windows, grace periods must be settings or plan data; CHECKs may bound ranges, not set defaults. Every proposed number in this audit is PROPOSED DEFAULT (configurable) |
| X-20 / DEC-20 no Bangladesh multi-level pack | lines 62, 94 | Brief section 15 targets Bangladesh law. Single-level affiliate pack only after counsel (AQ-13). NEEDS COUNSEL |
| X-05 no tenant-specific code branches; X-24 nothing overwritten | lines 47, 66 | New offering types must be data-driven; corrections as new rows |
| X-23 preparer never approver | line 65 | Commission-policy and withdrawal approvals must reuse `approval` with distinct people |
| E-ADR-12 no partitioning until proven; E-ADR-17 composite FKs + realm in policies; E-ADR-19 added tables list | `ARCHITECTURE_DECISION_LOG.md` | New tables must follow E-ADR-17 |
| BR-LED-02 no human posting route; BR-ORD-04 idempotent orders | DATABASE.md section 2 | Ledger posting for new commission origins requires editing `journal_entry_origin_guard` and the `journal_entry` CHECKs, a high-risk change to an append-only ledger |
| BR-SEC-04 tenant id only from session | PROJECT_ENGINEERING_CONTEXT | Public landing/join endpoints have no session; they must resolve tenant server-side (not from body) |
| Founder brief vs DEC-01 order | MPM "Standing instructions" (founder 2026-11-12: build the whole PRD) | The 2026-11-30 brief supersedes scope only if the founder amends the PRD; record in `07_OPEN_DECISIONS_AND_CONFLICTS.md` |

## 9 Risks and constraints for extending this area

1. Single-tenant intent: one company = one tenant; new commerce tables must live inside the same tenant boundary and RLS recipe. Public (anonymous) pages need a tenant-resolving read path that does not violate BR-SEC-04: design a SECURITY DEFINER, system-realm function (pattern: `tenant_by_slug`, 0500) rather than loosening a policy.
2. Portal over-exposure: a new member- or customer-facing table without RESTRICTIVE `portal_self` is readable in full by any member session at DB level; only the API route guard stands between. Add the policy in the same migration and list it in `mig.test`.
3. Ledger and enum rigidity: new commission kinds (subscription renewal, service sale) touch `result_line.source_kind` CHECK, `journal_entry.event_type/origin_type` CHECKs, `journal_entry_origin_guard`, `ledger_post`, base-role arrays. 0604 shows the precedent but each such change edits guards on append-only tables; needs db tests in the style of `b4-guards`.
4. Data volume of recurring commissions: one `result_line`/posting set per run is fine at plan-run cadence; per-transaction real-time commissions would multiply rows. Tables are unpartitioned (E-ADR-12); `DATABASE.md` section 3 lists the partition plan (not built).
5. Checksum trap: editing any of 0001-0705 breaks every DB that applied it (`migrate` throws). Always add a new file. Dev/e2e DBs that applied pre-edit copies of 0600/0604/0606/0701/0702 need `--reset` (MPM).
6. No down migrations and a rollback that does not roll the schema back: every new migration must be additive (expand-contract); DROP/RENAME only in a later release. `0701` `DROP COLUMN` is the only drop to date.
7. No backup, no restore drill, staging-only deployment: take a verified logical backup (`pg_dump` as `nmp_owner`) and a restore rehearsal before the first migration against any database that holds real members, ledger or sponsor data. PROPOSED DEFAULT (configurable): add the dump step to `deploy/deploy.sh` before `migrate`. Retention, region, and encryption of backups: NEEDS COUNSEL (data residency per market, NFR-PRIV-03).
8. Test fan-out: one new table touches up to 7 files (3.7). Budget for it; the exact-list tests are intentional tripwires, not flakiness.
9. Number-range collision: transformation vs V1 in 0800-0899 (3.6). Decide before the first file is written; the runner will not stop two agents from creating the same number in parallel branches (duplicate version throws only when both files are in one tree).
10. Parallel DB slots: tests share one DB per slot (`nmp_test`, `nmp_test_1..6`), single worker; DB test runs by parallel agents must use distinct `NMP_TEST_DB` values (`vitest.config.ts`).
11. Personal data and legal posture of lead data: the current lead file (`site/leads/server.mjs`) stores e-mail and free text outside the database, without retention or erasure; moving leads into `participant`/new tables brings them under `prv_erase_participant` and the privacy flow. Consent, retention and Bangladesh data-protection duties: NEEDS COUNSEL.
12. Keep DATABASE.md honest: amend it (or replace it with a generated inventory) when new tables land; today it under-reports the schema by 38 tables.
13. `0250_firebase_identity` sits outside the increment sequence (main-branch hotfix numbering). Expect similar out-of-range numbers when parallel branches merge; the runner tolerates out-of-order application, so a merge can silently apply a lower number after a higher one.
