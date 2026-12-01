# 01 - Platform Audit (existing system, as found)

Status: AUDIT ONLY. No source code changed by this workflow. Audit date 2026-11-29, repo HEAD `b2931ad` (`git log`), working tree clean apart from `engineering/transformation/`.
Siblings (cross-reference, not duplicated here): `00_INDEX_AND_EXECUTIVE_SUMMARY.md`, `02_BUSINESS_MODEL_AND_ADR_CONFLICTS.md`, `03_GAP_ANALYSIS_MATRIX.md`, `04_TARGET_ARCHITECTURE.md`, `05_COMMERCE_SUBSCRIPTION_AND_COMMISSION_SPEC.md`, `06_UX_IA_ONBOARDING_AND_MOBILE.md`, `07_COMPLIANCE_INTEGRITY_AND_DISCLOSURES.md`, `08_ROADMAP_INCREMENTS_AND_QA_PLAN.md`, `09_OPEN_DECISIONS_AND_DEFAULTS.md`. Design basis: `design/00_DESIGN_BRIEF.md`.

## 0. How to read this document

**Evidence tags.** `[V]` = re-read by the author of this document in the code/migrations while writing it (path:line given). `[N]` = carried from a subsystem audit note in `audit/` (the note holds the path:line; not re-read here). `UNVERIFIED` = not confirmed by reading or running. `COUNSEL-REQUIRED` = legal point; this document asserts no law. `PROPOSED DEFAULT` = configuration only, unset until the business confirms. No number in this document is a policy value.

**What was and was not executed.** Nothing was executed for this document. Runnability figures in section 11 are measurements recorded by the site/deploy audit (`audit/site_deploy_testing.md` section 5.3) in a scratch copy; I did not re-run them.

**Detail notes (one per subsystem)**

| Subsystem | Detail note |
|---|---|
| Identity, tenancy, security | `audit/iam_tenancy.md` |
| Participants, genealogy, sponsorship, referral | `audit/participants_referral.md` |
| Orders, products, ingestion | `audit/orders_ingestion.md` |
| Plan engine and commission runs | `audit/plan_engine.md` |
| Ledger, payouts, tax | `audit/ledger_payouts.md` |
| Portal, notifications, privacy | `audit/portal_notifications.md` |
| Compliance, market packs, Bangladesh | `audit/compliance_bangladesh.md` |
| Web app and design system | `audit/web_ui_system.md` |
| Staff admin, reports, ops | `audit/admin_reports_ops.md` |
| Database and migrations | `audit/database_core.md` |
| Sites, deploy, CI, tests | `audit/site_deploy_testing.md` |
| Decision register / never-build conflicts | `audit/decisions_conflicts.md` |
| Gap notes (16 areas: catalog, checkout, subscriptions, services, commission, wallet, CRM, network, sales center, training, resources, registration, dashboard UX, admin analytics, integrity, delivery) | `gap/*.md` |

---

## 1. Verdict (five lines)

1. The existing platform is a **mature, audited, multi-tenant B2B back office for direct-selling compensation**: plan engine, genealogy, order ingestion, obligation ledger, payouts, tax withholding, compliance, staff console and a read-mostly distributor portal. 81 forward-only migrations (0001-0705) `[V]` `ls packages/db/migrations | wc -l`.
2. It is **not a marketplace**. There is no catalogue, checkout, payment capture, subscription, quotation, customer account, public sign-up, referral code, lead/CRM, learning, resource library, member wallet or member withdrawal. Orders enter only from external stores or API keys.
3. Its **money and integrity core is directly reusable and must not be re-implemented**: append-only ledger, deterministic replayable engine, two-person controls, hash-chained audit, RLS, idempotency, late-transaction/clawback machinery, payout batches with four-eyes.
4. It was **deliberately built to refuse** much of what the founder now wants (X-03 wallets, X-13 storefront/LMS/CRM, X-16 customer accounts, X-17 recruiting tools, X-20 Bangladesh MLM, X-01 no projections). These are recorded as CONFLICTs with the superseding ADR that resolves each (section 14); none is silently followed or overridden.
5. **Operational safety is the weakest layer**: CI runs typecheck only, deploy migrates with no backup, rollback restores images not schema, mail is a file drop, rate limiting is per-process, and the repo is staging/synthetic data only `[V]` `.github/workflows/deploy.yml` `check` job; `deploy/README.md:45`.

---

## 2. Architecture and stack

| Aspect | Finding | Evidence |
|---|---|---|
| Repo shape | pnpm TypeScript monorepo: `apps/api` (Fastify), `apps/web` (Next.js), `packages/{db,engine,compliance,spike}`, `site/` (static marketing + lead endpoint), `deploy/`, `engineering/` (memory/docs) | `[N]` site_deploy_testing.md 5.1 |
| Runtime | Node 26 in Dockerfile and CI; `engines.node >=22`; pnpm 9.15.4 | `[V]` `Dockerfile:2`, deploy.yml `node-version: 26`; `[N]` 5.3 |
| Database | PostgreSQL 16; extensions `btree_gist, citext, ltree, pg_trgm, pgcrypto`; pg-boss schema embedded in the same DB; no ORM (SQL migrations + SQL functions) | `[N]` database_core.md; site_deploy_testing.md 5.3 |
| Tenancy model | Row-level: `tenant_id` on every tenant table, `apply_tenant_rls` (ENABLE+FORCE), app role without BYPASSRLS, composite `(tenant_id,id)` FKs, tenant bound from the server-side session only (X-08) | `[N]` database_core.md 3; iam_tenancy.md 4 |
| Realms | `tenant` (staff), `portal` (members, `can_earn` only), `vendor` (platform operators). Realm CHECK on `user_account` and `session` | `[N]` iam_tenancy.md 1; design brief 3.6 |
| Layering | API modules as short facades (3-7 letters: e.g. `comp`, `dist`, `support`; new DPS modules use 3 letters) with a boundary test (`apps/api/test/boundaries.test.ts`); engine is a pure function with static no-float/no-Date/no-random test | `[N]` plan_engine.md 1.10; `[V]` module dir list: aud cas comp cpl crm dist gen iam imp int led mig ops ord par pay pln prv rpt support tax ten |
| Web | Server-rendered Next.js, nonce-based CSP, every page dynamic (`connection()` in root layout), light theme only, Tailwind tokens locked to Stitch theme JSON | `[N]` web_ui_system.md 0, 4, 5 |
| Page inventory | 46 staff pages, 6 vendor pages, 15 portal pages, plus an auth/public "card" group | `[V]` `find apps/web/src/app -name page.tsx` grouped by route group (46/15/6; card group 8+1) |
| Background work | pg-boss jobs in-DB; notifications via outbox-in-the-row; minute cron | `[N]` portal_notifications.md 5 |
| Deploy | GitHub Actions -> GHCR sha tag -> forced-command SSH -> compose pull, migrate, up, poll `/v1/me`, image rollback on failure | `[N]` site_deploy_testing.md 4 |
| Redis | `REDIS_URL` appears in `.env.example` only; no code reads it | `[V]` grep of `apps packages` `*.ts` for `REDIS_URL|ioredis`: no matches |

### 2.1 Dependency rule of thumb for the transformation
Commerce is built **in front of** the existing order sink and as **read models on top of** the ledger; engine, plan versions, ledger event/account types and genealogy tables are unchanged in DPS-0..6 (design brief 1, 3.1-3.2; `04_TARGET_ARCHITECTURE.md`).

---

## 3. Module map (existing) and role in the new model

| Module | What it does today | Evidence | New-model role |
|---|---|---|---|
| `iam` | Sessions, MFA/TOTP, step-up, invitations, portal accounts, API keys/scopes, roles/grants, Firebase as extra login | `[N]` iam_tenancy.md | Extend: self-registration, password reset, agreements self-service, new permissions |
| `ten` | Tenants, markets, settings (versioned, effective-dated, approval; no defaults), go-live checklist (11 items), brands | `[N]` | Reuse: all PROPOSED DEFAULTs live here as approved settings; add `tenant_by_host` |
| `aud` | Hash-chained per-tenant + vendor audit, verify, export | `[N]` 0003 | Reuse unchanged |
| `par` | Participants, types, positions, `enrol()` transaction, agreements, duplicate signals | `[N]` participants_referral.md | Extend: MEMBER type, self-sponsor trigger, signal kinds; staff enrolment unchanged |
| `gen` | Bitemporal sponsor/placement genealogy, downline policy, team views, governed changes | `[N]` | Read/facade only; never written to implement pay rules (X-06) |
| `crm` | Customer servicing (effective-dated servicer), read-only My Customers | `[N]` | Keep; add member lead pipeline beside it |
| `ord` | Order ingestion (`receive()` natural-key pipeline), attribution, events, late queue, `product_volume_map` | `[N]` orders_ingestion.md | The single sink "verified sale -> money owed"; first-party namespace reserved |
| `int` | API-key/webhook inbound (Shopify/WooCommerce HMAC), outbox, signed outbound webhooks, SSRF guard, full export | `[N]` | Reuse patterns for payment webhooks; connectors dormant |
| `imp` / `mig` | CSV import validate/map/load; migration opening balances, parallel run, sign-off | `[N]` | Pattern only; refuses existing participants and PII; not used on existing members |
| `pln` / `comp` | Plan versions (3-person governance), runs, commit (second person), replay, late/clawback, statements, explanations, period close | `[N]` plan_engine.md | Unchanged settlement of record |
| `led` | Obligation ledger (`ledger_post`, `led_balance`, receivables), write-off | `[N]` ledger_payouts.md | Unchanged; wallet view is a read model |
| `pay` | Payout batches/instructions, holds, bank details, sandbox + bank_file_csv adapters, no-network guard | `[N]` | Reuse; withdrawal queue feeds it at full payable |
| `tax` | Pack-driven withholding, tax lines, year-end forms | `[N]` | Reuse; Bangladesh rules unconfirmed |
| `cpl` / `cas` | Guardrails (2 predicates), R1-R5 compliance snapshots, grievance register; case framework | `[N]` compliance_bangladesh.md | Extend predicates/case types; home for integrity reviews |
| `dist` | Notifications (en/de), portal API (`/v1/me/*`) | `[N]` portal_notifications.md | Extend templates/topics; real mail transport needed |
| `prv` | Data-subject requests, export, pseudonymising erasure, personal-data map | `[N]` | Extend map/blockers for every new table |
| `rpt` | Executive/finance/compliance dashboards from committed periods, saved views, exports | `[N]` admin_reports_ops.md | Extend with commerce analytics |
| `ops` / `support` | Vendor console, two-person tenant provisioning, tenant-approved read-only support sessions | `[N]` | Keep for platform operator |

---

## 4. Data model overview

- **Size.** 81 migrations 0001-0705 `[V]`. Table count RECONCILED (final review, verified by `grep -h '^CREATE TABLE' packages/db/migrations/*.sql`: 119 statements): 113 migration-created `public`+`audit` tables + 6 `pgboss` tables; the 114th in the site/deploy note is `schema_migration`, created by the runner (`packages/db/src/migrate.ts:73`, `CREATE TABLE IF NOT EXISTS`), not by a migration. `DATABASE.md` claims 75 tables and UUID v7; migrations are the authority `[N]`.
- **Domains.** Tenancy/IAM; audit; participants/positions/relationships/servicing/signals/agreements; orders/inbound events; plans/runs/results; ledger; payouts/banks/holds; tax; cases; compliance; notifications/privacy; integration/outbox/idempotency. Full inventory: `audit/database_core.md` section 2.
- **Identity of a member today** = `participant` (type flags `can_earn`, `can_sponsor`, `can_hold_positions`, `counts_as_end_customer`; immutable, approval-gated) + `position` (global-sequence `position_ref`, e.g. `P-<base36>`) + `relationship` kind `sponsor` (bitemporal, append-only) + optional portal `user_account`. `[V]` `0205_b2_functions.sql:136-139` (label from `nextval('position_label_seq')`, default ref `'P-' || label`).
- **Money data.** `sales_order` (set-once `period_id`, `attributed_position_id`, `attribution_source` trigger `[V]` `0203_b2_orders.sql:117-118`), `order_line`/`order_event` insert-only, `result_line` per (payee, rule, run), `journal_entry`/`posting` append-only; ledger account types are a closed list of 11 `[V]`: 10 in `0400_b4_ledger.sql:9-11` (`commission_expense, payee_payable, withholding_payable, payout_in_transit, clawback_receivable, rounding_residue, write_off, credit_liability, breakage, settled_clearing`) plus `migration_clearing` added by `0604_b6_migration_schema.sql:6-9`; `journal_entry.event_type` has 7 values (6 in 0400:42-43 plus `migration_opening`, `0604:15-22`) and origin types also gained `migration`. Rule: the NEWEST widening migration defines every closed list; re-check any 'closed list' count against it.
- **Closed CHECK lists** that block extension until widened additively (NOT VALID then VALIDATE, 0604 precedent): `item_class`, `order_event.type`, `ledger_account.type`, `journal_entry` event/origin, `case_file.type`, `document.class`, `notification` topics, `plan_rule.kind`, `user_account.realm`, `provider_config.kind`, `saved_view.list` `[N]` database_core.md 9 H2.
- **What the schema does not have** (all net-new): offering/plan/price/feature/FAQ, payment/refund, subscription/cycle, quotation/service order, referral code/link/touch, registration request, lead/pipeline, commission entry/status, withdrawal request, learning, marketing asset, integrity signal/hold, restricted-jurisdiction/legal review, rollup tables `[N]` database_core.md 8.2.
- **Staging data only.** `deploy/README.md:44-45` says "Not production ... no backups of the pgdata volume ... synthetic data only" `[V]` (line 45 read). Whether real founder members/balances exist elsewhere is **UNVERIFIED** (OD-02).

---

## 5. Authentication, tenancy and RBAC

| Topic | State | Evidence |
|---|---|---|
| Sessions | Opaque token, SHA-256 stored, HttpOnly SameSite=Strict cookie, 720-min hard cap, idle revoke, DB-only open/elevate via SECURITY DEFINER functions | `[N]` iam_tenancy.md 3 |
| MFA / step-up | TOTP with replay protection; mandatory for vendor and flagged roles; step-up 600 s for staff; portal step-up = password re-auth; portal MFA optional | `[N]` |
| Lockout, uniform failures, dummy-hash timing | Present | `[N]` |
| Realms | tenant / portal / vendor; portal accounts cannot hold roles (trigger) | `[N]` 0500:40-48 |
| Self-registration | **None.** `user_account` inserts exist only for staff create, portal invite, vendor, provisioning, seed | `[N]` iam_tenancy.md 1 |
| Portal eligibility | Requires `can_earn`; customers cannot sign in | `[V]` `apps/api/src/modules/iam/portal-accounts.ts:70-76` (`not_can_earn`) |
| Sign-in tenant | Typed company slug in the form; only `tenant_by_slug` SECURITY DEFINER exists for public use; no host-to-tenant resolver | `[V]` `0500_b5_identity.sql:240-250`; `apps/web/src/features/auth/sign-in-form.tsx:21-29` (`'tenant'` field) |
| Permissions | **80** strings in one typed array, pinned by `permissions.test.ts`; 11 base roles; 27 privileged (second admin + step-up) | `[V]` count of `PERMISSIONS` = 80; `[N]` roles/privileged |
| Permission gaps | Nothing for catalogue, quotation, subscription, service order, delivery team, lead/CRM, learning, marketing assets, commission-policy authoring, member withdrawal | `[N]` iam_tenancy.md 5 |
| API keys | Hash-only, scopes (`compliance:read, participants:write, orders:write, ledger:export, exports:full`), IP allow-list, rate tier; bypass sessions | `[N]` |
| Firebase | Additional login for an already existing, password-linked platform account; not a registration source | `[N]` iam_tenancy.md 2 |
| Audit chain | Per-tenant advisory lock on every insert (single-tenant write throughput under burst UNVERIFIED) | `[N]` 0003:56 |

---

## 6. Referral, sponsorship and genealogy

| Question | Finding | Evidence |
|---|---|---|
| Referral codes / join links? | **None.** The only sponsor handle is `position_ref`, supplied by staff session or an `participants:write` key | `[V]` `par/schemas.ts:23-30` (`sponsor: { position_ref }`) |
| Is `position_ref` usable as a public code? | No: default `P-<base36 of a GLOBAL sequential sequence>` is enumerable and embedded in stored ltree paths | `[V]` `0205_b2_functions.sql:136-139`; `[N]` 0200:37-38 |
| Public enrolment? | None. Enrolment is one transaction (`enrol()`), staff/API-key only, Idempotency-Key replay | `[N]` par/enrolment.ts:83-124 |
| Tenant from a join URL? | No resolver; X-08 forbids trusting a client tenant id after sign-in | `[N]` |
| Self-sponsor guard | **Absent**: sponsor resolution checks active + `can_sponsor` but never compares owners | `[N]` par/positions.ts:26-44 |
| Duplicate/fake-account signals | HMAC digests, configurable match rule, system-opened duplicate case, hold-pending-activation; **matching rule is opt-in with no default** | `[N]` par/signals.ts; 0207:30-35 |
| Customers | Participants with `counts_as_end_customer`; effective-dated `customer_servicing`; servicer drives order attribution | `[N]` 0208:213-284; ord/attribution.ts:65-104 |
| Genealogy | Bitemporal append-only `relationship`; DB-enforced single parent, cycle (GN001), overlap (GN002), leg (GN003); as-of and known-at reads; ltree read model; governed changes by case with second person | `[N]` 0201:121-162; gen/genealogy-cases.ts:146-196 |
| Team view | `named_depth` policy (code fallback `SAFE_DEFAULT` named_depth 1 in `gen/downline.ts:7`; the setting itself has NO default and is unset; DPO-approved deeper); 404-not-403 outside downline; no team sales/commissions/active-inactive/growth | `[N]` gen/downline.ts:96 |
| Scale | Tree queries at 1M positions pass at 4 GB (engine-only); 2M NOT met (NFR-PERF-05) | `[N]` B-MKT/HANDOFF.md:7 via plan_engine.md 1.8 |
| Referral as a relationship kind | Not distinct; only `sponsor` and `placement` exist | `[N]` 0201:95,170,180 |

Detail and hazards: `audit/participants_referral.md`.

---

## 7. Commission engine

| Topic | State | Evidence |
|---|---|---|
| Model | Deterministic pure function `run(plan, settings, snapshot)` per weekly/monthly period; replay by input/result hashes; **period-batch, not per-sale** | `[N]` plan_engine.md 0, 1.3 |
| Primitives | 11 payout primitives (`retail_margin, percent_by_level, generations, percent_of_measure, differential, override, matching, fast_start, flat, one_time, pool`) + rank ladders, carry, limits, company caps | `[N]` engine types.ts:142-187 |
| Per-offering policy | **Not expressible.** Category/product filters refused in validation; snapshot sets `category: ''`; profile facts refused | `[V]` `packages/engine/src/plan.ts:115,125`; `apps/api/src/modules/comp/snapshot.ts:208` |
| Per-sale record/status | **None.** `result_line` is one row per payee per rule per run, no order/offering/customer/status columns | `[N]` 0301:411-429 |
| Subscriptions / recurring | None; `renewal_failed` refused | `[V]` `ord/event-ingest.ts:139-142` (`EVENT_TYPE_NOT_SUPPORTED`) |
| Governance | Plan versions need 3 different people, period-boundary effect, notice days, goldens, simulation; run commit by a second person with step-up | `[N]` pln/lifecycle.ts:99-248; 0301:93-147 |
| Refund/chargeback | Same-period reversal in pass 1; post-commit becomes `late_transaction` -> negative adjustment consumed by next run via full-trace replay; shortfall -> `clawback_receivable`, never a bank debit | `[N]` comp/late.ts:189-214; 0404:113-171 |
| Crediting event | `paid` or `fulfilled` is plan-version scoped; order crediting time = that event's time | `[V]` `ord/order-checks.ts:52-59` (`creditingTimeOf`) |
| Guardrails | 2 predicates only (`enrolment_only_pay`, `starter_kit_volume`); no self-referral/fee/depth/recurring predicate; no production rule rows ship | `[N]` cpl/guardrail-checks.ts:114-117 |
| Scale | Engine-only ceilings: 1M positions at 4 GB heap, 1.5M at 7 GB, 2M OOM; end-to-end at 1M NOT run; a 100k end-to-end figure is UNVERIFIED (not stated at the cited line) | `[V]` B-MKT/HANDOFF.md:7 |

Implication carried into the design: "record at sale, settle in batch" (design brief 4); rates stay in plan versions; the engine is not edited in phases 1-6 (E-ADR-DPS-09, -12).

---

## 8. Ledger, payouts and tax

| Topic | State | Evidence |
|---|---|---|
| Ledger | Append-only double-entry obligations ledger for commission only; balanced-entry triggers; no human posting route; idempotency keys pinned to origin; one entry per run (`led_post_run`) | `[N]` 0400:95-129; 0601:133-182 |
| Balances | Always sums of postings (`led_balance`); **no stored balance anywhere** | `[N]` 0404:5-46 |
| Member-initiated withdrawal | **None.** Payouts are staff-prepared market-wide batches; each line is the payee's entire payable | `[V]` `pay/selection.ts:41-50` ($3 payee filter, full `led_balance` payable); `0402_b4_payouts.sql:141` (`payout_batch_one_open` unique per tenant+market while draft/reviewed) |
| Four-eyes | Preparer/submitter/approver distinct (DB triggers), HMAC-signed immutable instructions, returned-payment case | `[N]` 0402; 0407 |
| Adapters | `sandbox` and `bank_file_csv` only; static test forbids network under `pay/`; no bKash/Nagad/BEFTN; bank scheme only `iban`/`local` | `[N]` pay/providers.ts:216; pay/network-guard.test.ts |
| Holds / blockers | `payout_hold` plus `pay_payee_blockers` (bank details, cooling-off, duplicate review, tax profile, hold, returned payment) shared by batch selection and portal statement; payout_hold cannot be system placed | `[N]` 0503:78-116 |
| Tax | Pack-driven withholding at run commit; frozen year-end forms equal ledger withheld sum; no Bangladesh pack rows; `withholding_payable` has no remittance posting | `[N]` 0700/0701/0705 |
| Revenue / receipts / MRR | **Not in the ledger** (by design, X-13: no general ledger) | `[N]` 0400:9-11 |
| Currency | Frozen per market once ledger/batch exists | `[N]` 0407:1-27 |
| Period requirement | Every posting needs an open committed/paid period; on-demand posting hits `NO_COMMITTED_PERIOD` | `[N]` 0601:150,185-195 |
| Wallet wording | Build-failing scan: the word "wallet" in any non-test file under `apps/web/src` | `[V]` `apps/web/src/refused-content.test.ts:6-13` |

---

## 9. Portal, admin and UI

### 9.1 Member portal (`/portal`, 15 pages)
- Today: Home (latest committed statement), Earnings (statements + disputes), Rank, Team or Customers (read-only), Notifications, Bank details (cooling-off), Tax statements, Language, My data. Statements are derived on read from committed lines; open-period numbers are hidden `[N]` portal_notifications.md 2.
- Nav: 5 entries (`home, earnings, rank, team|customers, more`) built server-side `[V]` `iam/me-routes.ts:70-79`. None of the founder's 9 member sections except Profile/Settings (under More) and a partial Earnings exist.
- Isolation: RESTRICTIVE `portal_self` RLS on ~20 tables plus `portal_hidden` on staff-only tables, pinned by an exact policy-list test; T-B5-40 sweeps every **non-`/v1/me`** route with a portal session `[N]`. **Gap:** no test fails when a new table lacks a portal policy, and `/v1/me` routes with ids are not swept member-vs-member `[N]` database_core.md 4.3; design brief 10.
- Mobile: bottom nav, safe-area, 44 px targets `[N]`; 150 KB statement budget **not met** (179.3 KB, BUG-132), checker manual, not in CI `[V]` `MASTER_PROJECT_MEMORY.md:14`.
- Locales: `en`,`de` only `[V]` `apps/api/src/lib/locale.ts:8`, `apps/web/src/features/portal/i18n/index.ts:8`; no Bengali (catalogues, fonts Latin-only `[N]` app/fonts.ts:5).

### 9.2 Staff admin (46 pages)
- Strong: overview/executive dashboards, people, genealogy, cases, orders (ingested), late queue, periods/runs/commit, plans/guardrails, ledger/export, payouts/reconciliation, tax, compliance, settings/markets/integrations/users/audit, privacy, migration/imports. Server-driven permission navigation `[N]` admin_reports_ops.md 3.
- Vs the founder's 13-heading admin nav: ~4 map to existing screens, ~5 partially, **Products, Services, Subscriptions, Marketing Resources have nothing**; Customers weak; no MRR/ARR/retention/refund-rate/referral-conversion analytics; dashboards read committed periods only `[N]`.
- Staff shell has no bottom nav (icon rail/overlay below lg) `[N]`.

### 9.3 UI system
- 36 component files (46 entries in `apps/web/src/components` including 10 `*.test.tsx`; count of exported components not taken) (DataTable with stack-on-phone, KpiCard, charts with table twins, modals, Stepper, FileDropZone, FormDialog + Idempotency-Key + step-up retry); Stitch tokens locked, 4.5:1 contrast tests `[N]` web_ui_system.md 3-4.
- Missing: any public page, `/join`, checkout, share tools (no `navigator.share`, WhatsApp/Facebook links), media/video (CSP `img-src 'self' blob: data:`, `frame-src` Firebase only), PWA manifest/service worker, schema-driven form renderer, status badges for subscription/refund states, Playwright specs and axe automation `[N]`.
- Refusal tests that will fail on vision wording: "wallet" scan `[V]`; TS-53 regexes (project/target/estimate/potential/streak/leaderboard), dashboard FORBIDDEN_FIELDS, `comp/portal.test.ts:63` `[N]`. Narrowing requires E-ADR-DPS-07 **before the first UI increment**.

---

## 10. Integrations, compliance and security

### 10.1 Integrations
| Item | State |
|---|---|
| Inbound | Shopify/WooCommerce HMAC webhooks (no timestamp window, dedup by natural key), `POST /v1/orders` API-key only (sessions refused), CSV import `[N]` |
| Source namespace | `inbound_event.source` CHECK `^(api\|connector):[\x21-\x7e]{1,100}$` `[V]` `0203_b2_orders.sql:36`; `apiSourceSystem` refuses only `shopify:`/`woocommerce:` order source systems `[V]` `ord/schemas.ts:11-12`. A first-party platform namespace therefore needs **no CHECK widening** but needs the API refine extended (E-ADR-DPS-11). CAVEAT (verified in final review): `ord` gives any source starting `connector:` STORE semantics: refund/return quantities are CLIPPED to what remains instead of refused with `RETURN_EXCEEDS_PURCHASED` (`ord/event-ingest.ts:88-97`), `occurred_at` is dropped from the idempotency hash (`ord/inbound.ts:49`), and `int/health.ts:31-37` lists only `provider_config kind='commerce'` connectors and `api:%` sources, so a `connector:platform_dps` source has no health entry. Planning default is therefore `api:platform_dps` (see `04` section 5.2, DPS-0 spike (f)) |
| Outbound | Outbox + signed webhooks, SSRF guard, backoff; only `order.ingested` topic for orders `[N]` |
| Payments | **None.** `provider_config` kind `payment` is an eligibility record only; no gateway adapter/webhook; AQ-01 written provider eligibility open `[N]` |
| Mail | `sendMail` writes `.eml` into `MAIL_DIR`; no SMTP; plain text only `[V]` `apps/api/src/lib/mailer.ts:18-30` |
| SMS/WhatsApp | SMS and a generic `messaging` channel exist as CHECK values (`notification.channel IN ('email','sms','messaging','in_app')`, `0501_b5_notifications.sql:31`; `provider_config kind 'messaging'`, `0101_b1_launch.sql:12`); WhatsApp has NO value or sender anywhere (`grep -ri whatsapp apps packages` returns no hits). WhatsApp SHARE links and templates (06) need no channel; WhatsApp DELIVERY would need a CHECK widening or use of `messaging`, a design decision. No sender or consent exists for any |
| Identity | Firebase optional login `[N]` |
| Leads | `site/leads/server.mjs` appends name, e-mail, company and free-text message to `leads.jsonl` (`server.mjs:1-3`); the join page shows a 'Partner Candidate Intake Form' with only a terms checkbox (`site/network.phoyev.com/join/index.html:166-171,273`); no DB, no consent record, no privacy notice, no referral capture, not backed up `[V]`. This is personal-data collection happening NOW; interim handling is OD-34 (take the form offline or add a notice, retention, access, backup, erasure) and CG-11 |
| Rate limiting | In-memory, per process `[V]` `lib/web-security.ts:43` ("shortcut: in-memory counters"); breaks beyond one API node |

### 10.2 Compliance and the Bangladesh position (repo research only)
- Machinery that works: immutable versioned pack/guardrail/tax rules with `basis_status` (`screening|primary_read|counsel_confirmed`), 11-item go-live checklist with risk acceptance, guardrail overrides with SoD + step-up, R1-R5 indicators (zero earners included), grievance register, agreement versions/acceptances `[N]` compliance_bangladesh.md 4.1.
- **Content is empty:** no pack rows ship; only 2 guardrail predicates; no fee/deposit, depth, self-referral or recurring-without-subscription check; earnings-disclosure publication (FR-CPL-009) and approved-claims catalogue unbuilt; no customer cooling-off/refund workflow `[N]`.
- **DEC-20/X-20 is policy only, not enforced in code.** `[V]` grep for Bangladesh/`BD` over `apps/api/src` and `packages/db/migrations` (`*.ts`,`*.sql`): no match. Market code is any ISO country; `market_pack` is free text `[N]`.
- **go-live gate weakness:** an empty pack counts as `pack_rules` complete; `counsel_confirmed` is never required (acknowledged inconsistency C-BM-4) `[N]` ten/checklist.ts:215.
- What the repo's research says (screening grade, secondary sources, **no counsel review**): MLM licensing under a 2013 Act with none issued since 2015, enforcement activity, a digital-commerce guideline said to bar MLM via e-commerce, a 2025 central-bank circular; single-level affiliate status is an open counsel question (AQ-BD-01) `[N]` research-completion/70:15-31,38,78 as cited in compliance_bangladesh.md 2. **None of this is asserted here as law. Any multi-level or team/recurring-upline commission for Bangladesh is COUNSEL-REQUIRED (AQ-BD-01..04).** Primary texts were not read by the repo or by this audit.
- Positioning shift: the existing register assumed the vendor sells a tool to MLM operators (Q-1 vendor exposure). Running the network as operator and seller of record moves exposure to the operator (COUNSEL-REQUIRED) `[N]` compliance_bangladesh.md CF-2.
- The legacy marketing site publishes an earnings estimator, projected rank, named testimonials, "$22M+/40K+" statistics, numeric commission rates and pools; the platform backs none of it and the register forbids several (X-01, X-02, X-11, X-20). Treated as a liability independent of code; founder takedown = OD-24 / CG-07 `[N]` site_deploy_testing.md 2.2.

### 10.3 Security posture
| Strength | Gap / open |
|---|---|
| RLS everywhere, FORCE, no BYPASSRLS; SECURITY DEFINER session functions; hash-chained audit; two-person controls in DB triggers; CSRF header, nonce CSP, redacted logs; sealed bank/tax data; API-key hashing | No breached-password check; min length 12 for all; no TOTP recovery codes found; portal MFA optional |
| Idempotency-Key on creating POSTs | `idempotency_key` and `outbox_event` have no purge/retention `[N]` |
| Portal self-scope RLS + route sweep | SEC-B1..B-MKT fixes "in tree, not re-reviewed or browser-checked"; **TK-B6-20 security backlog re-review not done** `[V]` `MASTER_PROJECT_MEMORY.md:14,20,26` |
| Webhook HMAC with ±300 s window on payout results | Connector (Shopify/Woo) signatures have no replay window |
| `resetTestDb` TRUNCATEs all tables, guarded by DB name `^nmp_(test(_[1-6])?\|e2e)$` (`packages/db/src/testing.ts:7`) `[V]`; the separate `resetSchemas` in `packages/db/src/migrate.ts:9,37-44` drops the public and audit schemas of ANY database matching `^nmp_`; production is named `nmp` (`docker-compose.yml:36,45`) `[V]` | Any real data in a database named `nmp_*` could be destroyed |
| Audit lock per tenant per insert | Single-tenant throughput under sign-up/webhook bursts UNVERIFIED (DPS-0 / DPS-6 load tests) |

---

## 11. Test status, CI and runnability here

| Item | Finding | Evidence |
|---|---|---|
| Recorded suite | 257 files, 5602 passed, 0 failed (168 s on an M4) at B-MKT; typecheck clean | `[V]` `MASTER_PROJECT_MEMORY.md:13` (author's claim) |
| Measured in this container | 257 files, 5519 collected; first run 5501 pass / 18 fail in 481 s (Node 22) | `[N]` site_deploy_testing.md 5.3; **not re-run here** |
| Failure causes | 13 = scratch copy omitted `design/` and `engineering/reference/` fixtures (tests depend on non-code directories); 1 = C-locale collation in `seed.test.ts` (passes on an ICU en-US DB); 4 = web `Blob` tests on Node 22 (cause UNVERIFIED; repo targets Node 26) | `[N]` |
| Typecheck | 6 TS2742 errors in 4 api test-support files on a fresh install in this container; web clean; a clean CI install likely hits the same (UNVERIFIED on CI) | `[N]` |
| CI | `check` job = typecheck only (`pnpm -s typecheck && pnpm exec tsc -p apps/web --noEmit`); **no vitest, no `site/leads` test, no web build, no migration check, no PR workflow**; `image` needs `check`; deploy needs `image` | `[V]` `.github/workflows/deploy.yml` |
| Browser/E2E | No committed Playwright config/specs, no axe, no mobile-viewport tests; browser rounds were manual (MCP), recorded in HANDOFF docs | `[N]` |
| Journeys J1-J6 | **No committed test exists** (features absent). Reusable bases: cross-tenant isolation, role matrix, boundary test, T-B5-40 sweep, `b*-guards.test.ts`, bench | `[N]` |
| Runnable here? | Yes: PostgreSQL 16 present (cluster stopped by default), `pnpm install --frozen-lockfile` 4.7 s, migrations 0001-0705 apply in 2.5 s, API starts and `GET /v1/me` -> 401, `pnpm seed` creates acme/globex. Redis present but unused. Docker CLI without daemon; Caddy absent; `next build` not attempted | `[N]` 5.3, 5.4 (exact commands there) |
| Authoritative environment | Node 26 + Postgres 16 with ICU en-US collation; keep `design/` and `engineering/reference/` in place | `[N]` |
| Deploy safety | `deploy.sh` migrates then restarts and rolls back images only; no pre-migration `pg_dump`; pgdata and `leadsdata` not backed up | `[V]` grep `backup|pg_dump` in `deploy/deploy.sh` finds nothing; `deploy/README.md:45` |
| Static site routing | README Caddy snippet routes only `/` to the static site and is stale vs `site/Caddyfile`; static `/join/` page collides with the vision's `company.com/join/CODE` (what is live: UNVERIFIED) | `[N]` |

---

## 12. The required answers

### 12.1 What works (keep and build on)

| Area | What works |
|---|---|
| Isolation and security | Realm separation, tenant RLS, portal self-scope RLS, server-side sessions, TOTP + step-up, hash-chained audit, API keys, CSRF/CSP |
| Money integrity | Append-only balanced ledger, idempotent posting, derived balances, deterministic replay, byte-identical goldens, run commit by second person, period close, clawback receivable netting |
| Order intake | Natural-key dedup, hold/retry queue, immutable order facts, effective-dated attribution with conflict flag, refund/chargeback/cancel events with quantity guards, late-transaction queue, outbox |
| Genealogy | Bitemporal sponsor/placement, DB invariants, as-of reads, governed changes, member-safe downline policy |
| Payout controls | Four-eyes batches, signed instructions, bank-detail cooling-off and shared-account review, holds, returned-payment case, bank-file reconciliation |
| Governance | Versioned settings with approval (no defaults), plan governance, guardrail framework, case framework with SoD, agreement versions |
| Privacy | Request intake, export via pinned personal-data map, pseudonymising erasure with blockers |
| Portal mechanics | Server-rendered shell, notification outbox-in-the-row, i18n framework with release tests |
| Delivery spine | GHCR image, forced-command deploy, health-check rollback of images, non-bypass `nmp_app` DB role |

### 12.2 What is incomplete (exists but unfinished or below the bar)

- CI runs typecheck only; the 5.5k tests protect nothing until CI runs them.
- No backup before migrate; no restore drill; no schema rollback.
- Mail is a file drop; no SMS/WhatsApp; rate limiter per process; no breached-password check or recovery codes; portal MFA optional.
- 150 KB statement budget unmet and unmonitored; NFR-PERF-05 (2M positions) unmet.
- Security fixes not re-reviewed (TK-B6-20); several BUGs open (BUG-131/132/139/141/142).
- Compliance content empty; Bangladesh gate policy-only; pack_rules go-live item passes on an empty pack; R1-R5 read only imported facts; earnings-disclosure and claims catalogue unbuilt.
- Duplicate-account matching is opt-in with no default; no self-sponsor guard.
- `customers.reassignment_rule = customer_choice` accepted but implemented as `company`; orders carry `credited_at` only (no `paid_at`/`fulfilled_at`/payment reference persisted); raw source payloads dropped `[N]`.
- Tests encode the old philosophy (wording scans); no Playwright; no J1-J6.
- Migration levels differ across dev DBs; several applied migrations were edited in place before shipping (checksum refusals) `[V]` `MASTER_PROJECT_MEMORY.md:14,20`.

### 12.3 What is unnecessary for the new model (keep dormant or ignore; do NOT delete)

| Item | Why not needed | Treatment |
|---|---|---|
| Shopify/WooCommerce connector mappings | New sales are first-party | Leave dormant; they stay a valid ingestion path for any external feed |
| Rich plan primitives (matching, pools, generations, rank ladders, differential, fast_start) | Pilot default is direct seller-only; team/upline/recurring-upline OFF per market until counsel | Unused in DPS-0..6; remain available as plan data |
| `imp` CSV import and `mig` migration/parallel run for existing participants | They refuse existing participants and PII; no foreign data confirmed | Pattern only; used only if OD-02 shows foreign members (IMP/MIG into a draft market) |
| Compliance fact import (`cpl_fact_*`) and a native fact writer | Deferred from commerce launch (design brief 8) | Untouched; any later writer requires a golden proving `cpl-method-1.0.0` snapshots reproduce byte-identically |
| Per-active-payee vendor pricing (DEC-07) and two-MVP gate (DEC-08) | Business model is operator-sold offerings, not vendor SaaS pricing | Record as superseded by E-ADR-DPS-01; no code effect |
| Firebase sign-in | Not a registration source; adds CSP surface | Keep optional; not on the member front door |
| `site/leads` file-append endpoint and the static estimator/partner-plan content | Replaced by registration/leads; estimator conflicts with X-01 | The static estimator/partner-plan content: takedown is a founder action before any member-facing launch (OD-24). The `site/leads` endpoint is retired only when the member CRM replaces it (DPS-9, consistent with `03` SAL/SC33); until then it is an INTERIM personal-data collection point whose handling (notice or offline, retention, erasure, access, backup, record preservation before takedown) is OD-34 / CG-11 |
| Sandbox payout adapter in production | Dev/staging only | Must be refused in production (tested guard) |

### 12.4 What needs enhancement (existing asset, extended additively)

| Asset | Enhancement | Increment |
|---|---|---|
| `par` / `enrol()` | MEMBER participant type (second-person approved), same-owner sponsor trigger, signal kinds email/phone digest, `duplicate_matching` configured; called as system actor by `registerMember()` | DPS-1 |
| `iam` | Self-service agreement acceptance and gates, password reset, breached-password check, self-registration staging; new permission set via the 0106..0703 role-migration recipe; support-exclusion decision | DPS-1/2 |
| `ten` | `tenant_by_host`; settings registry entries for every PROPOSED DEFAULT; go-live item `legal_review` | DPS-0/3 |
| `ord` | Widen `item_class` (pass_through, subscription, licence, digital); extend `apiSourceSystem` to refuse the platform namespace; platform source caller only `chk`; export `setVolumes`/`listVolumes` on the facade | DPS-0/2/4 |
| `pay` | Redefine `pay_payee_blockers` from the latest body (0503:78) plus integrity holds; selection `$3` used for withdrawal requests at full payable; `mfs` bank scheme (additive) | DPS-3/5 |
| `pln`/`cpl` | New guardrail predicates staged `reported`/future `effective_from`; plan-change helper drafting plan versions | DPS-3/4 |
| `dist` | New notification templates/topics; real mail transport behind `sendMail`; `bn` locale (both `SUPPORTED_LOCALES`, three API catalogue sets, Bengali font) | DPS-0/1 |
| Portal shell | Grouped nav (max 5 bottom tabs + More) from server; sidebar at lg+; checkout-aware layout; new icon/i18n keys | DPS-1 |
| `prv` | Personal-data map, erasure blockers, export model entries for every new table | every increment |
| `rpt` | Commerce analytics from `payment`/`sale`/`subscription_cycle`; commission expense shown accrued vs committed, never summed | DPS-11 |
| `crm` | Member-owned lead pipeline beside the unchanged servicing | DPS-9 |
| Web refusal tests | Scoped allow-lists with independent reviewer (never deleted) | DPS-0 (ADR-07) |
| CI/deploy | Full vitest, Postgres 16 ICU, secret/dependency scan, TS2742 fix, deploy depends on tests; `backup.sh` before migrate; restore drill; upgrade rehearsal | DPS-0 |
| Tests | Portal-policy catalogue test; generated member-vs-member sweep over `/v1/me`; anonymous-route declarations; Playwright 390x844 | DPS-0 |

### 12.5 What must be new (no existing equivalent)

| New module | Purpose | First increment |
|---|---|---|
| `pub` | Host-to-tenant, public tokens, shared-store rate limiter | DPS-0 |
| `rol` | Rollout flags (default off), allowlist, resumable back-fill runs | DPS-0 |
| `reg` | Registration staging, contact verification, consent, member profile, onboarding | DPS-1 |
| `ref` | Random non-enumerable referral codes/links, touches, attribution decisions, landing pages | DPS-1/4/9 |
| `res` | Media store and marketing resource centre (review workflow) | DPS-2/10 |
| `cat` | Offerings, plans, prices, features, FAQs, testimonials, demos, eligibility, publish workflow | DPS-2 |
| `itg` / `lgl` | Single integrity store; restricted jurisdiction, legal review gate, claims, disclosures | DPS-3 |
| `pmt` | PaymentAdapter outside `pay/**`: sandbox, manual_bank, real gateway only after AQ-01 | DPS-4 |
| `chk` | Checkout, sale, entitlement, receipt, eligibility hold; sole caller of `ord receive()` for platform sales | DPS-4 |
| `cmn` | Commission class/policy binding, immutable `commission_entry` facts, allocation, reconcile | DPS-4 |
| `wal` | Earnings & Balance read models, withdrawal request queue | DPS-5 |
| `sub` | Subscription state machine | DPS-7 |
| `svc` | Inquiry, quotation, service order, delivery teams | DPS-8 |
| `net` | Network rollups, policy-gated reads | DPS-9 |
| `lrn` | Learning paths, quizzes, certificates | DPS-10 |
| `mem` | Dashboard composition, no tables | DPS-1 shell, DPS-9 complete |
| Customer pages | Token pages + e-mail OTP (no customer portal realm; DPS-12 only if proven necessary) | DPS-4 |

Table-level and route-level detail: `04_TARGET_ARCHITECTURE.md`, `05_COMMERCE_SUBSCRIPTION_AND_COMMISSION_SPEC.md`; sequencing `08_ROADMAP_INCREMENTS_AND_QA_PLAN.md`.

### 12.6 What must be preserved (non-negotiable; backward compatibility)

| Preserve | Why / how | Evidence |
|---|---|---|
| Every `participant` (never deleted; only merged), `position`, `relationship` (bitemporal), `customer_servicing` | Members and network relationships; new member layer sits on them, never a parallel member table; no genealogy writes in back-fill | `[N]` participants_referral.md 6; 0200:184-186 |
| `sales_order`, `order_line`, `order_event` (set-once/insert-only) | Commission inputs and replay; new columns only additive via side tables (`order_payment_link`) | `[V]` `0203_b2_orders.sql:117-118` |
| `result_line`, `journal_entry`, `posting`, `run_settlement`, payout rows | Wallet balances and transaction histories: **no balance migration; balances remain sums of postings; no opening entries for existing members**; reversals are new rows | `[N]` ledger_payouts.md 6; X-24 |
| Committed runs and their replay | Current engine code replays stored snapshots; any engine change must be byte-identical; hash new input fields only when present | `[N]` plan_engine.md 6; run.ts:519-523 |
| Audit chain | Verifies after every migration/restore | `[N]` 0003 |
| Existing accounts, passwords, locale, sponsors, bank details, tax profiles | Untouched; existing members never blocked from what they do today (`agreements.reacceptance_blocks` unset) | design brief 9 |
| Migrations 0001-0705 | Byte-frozen (checksum refusal); new work 0900+ only, additive, NOT VALID then VALIDATE; migration N compatible with image N-1; "latest definition wins" functions copied from newest body with a diff test (0605, 0601, 0510, 0407, 0506, 0701, 0702, 0606, 0700, 0503) | `[N]` database_core.md 5, 9 H3; design brief 9 |
| Routes and keys | `/portal/*` paths and `nav.*` keys (notification links, tests); `/v1/me/statements*` shapes; webhook payloads; API-key scope names (add, never rename) | `[N]` web_ui_system.md 10 |
| Base roles | Never renamed; add roles via the 0106..0703 recipe | `[N]` |
| Refusal tests | Narrowed by ADR with scoped allow-lists, never deleted; BR-HON-01 projection/leaderboard bans stay | design brief E-ADR-DPS-07 |
| Privacy model | Erasure keeps ledger replay valid; every new table joins privacy map/erasure blockers/export model | `[N]` |
| Deploy invariants | `nmp_app` non-bypass role; provider-checklist items (`payment_provider`) not dropped or repurposed | `[N]` |
| P1-P11 preservation invariants | participant/position/relationship/servicing/user_account counts+hashes; ledger balance per payee; result_line + journal_entry hashes; order counts; audit chain verifies; last committed run replay byte-identical; asserted in restore drill, upgrade rehearsal and after back-fill (numbering defined in `08_ROADMAP_INCREMENTS_AND_QA_PLAN.md`) | design brief 9 |

---

## 13. Vision coverage snapshot (existing platform vs founder requirements)

| # | Capability | State today | Next detail |
|---|---|---|---|
| 1 | Marketplace/catalogue, purchase workflow, services, subscriptions | Absent (only SKU-to-volume map and external order ingestion) | `03`, `05` |
| 2 | Simple member registration, referral capture, onboarding, dashboard | Absent (staff invitation only; portal home is a statement reader) | `06` |
| 3 | Sales Center (links, share, tracking) | Absent | `06`, `05` |
| 4 | Commission system (per offering, status, recurring, reversal) | Engine/clawback strong; no per-offering policy, per-sale status, recurring | `05` |
| 5 | Member CRM and pipeline | Absent (read-only servicing list) | `03`, `06` |
| 6 | Network management (list + tree, performance) | Genealogy and downline list exist; no performance/sales views | `06` |
| 7 | Learning center | Absent | `03` |
| 8 | Marketing resource center | Absent (document class fixed; single-reference rule) | `03` |
| 9 | Wallet and finance (balance, withdrawals, history, audit) | Ledger/payout controls strong; no balance view, no member request | `05`, `04` |
| 10 | Admin (catalogue, orders, subscriptions, policies, withdrawals, analytics) | Partial (4 of 13 nav headings map) | `03` |
| 11 | UI/UX mobile-first | Portal mobile-first shell only; no member nav set; Bengali missing | `06` |
| 12 | Integrity and compliance | Controls partial (SoD, signals, 2 guardrails, hold framework); legal gate policy-only; no content | `07` |

---

## 14. CONFLICT register (existing record vs founder vision; each resolved only by a superseding ADR)

| Existing record | Vision need | Resolution vehicle | Counsel |
|---|---|---|---|
| DEC-01 positioning (vendor back end) | Company operates its own offerings | E-ADR-DPS-01 | COUNSEL-REQUIRED (operator exposure) |
| X-13 / DEC-06 (no storefront/LMS/marketing library) | Native catalogue, checkout, learning-lite, resources | E-ADR-DPS-02 | - |
| X-13 "CRM pipelines" | Member lead pipeline | E-ADR-DPS-20 | OQ-27 prospect controllership COUNSEL-REQUIRED |
| X-16 / DEC-13 (customers are not users) | Customer register/pay/access/renew | E-ADR-DPS-03 (token pages + OTP), E-ADR-DPS-18 (public routes), DPS-12 optional | - |
| X-08 (tenant never from client) vs public join/checkout | Pre-session tenant resolution | E-ADR-DPS-04 (clarification) | - |
| X-17 / PD-01 s9 (no recruiting tools) | Product/service referral links; join links | E-ADR-DPS-05 (invite links OFF per market) | COUNSEL-REQUIRED |
| X-03 / DEC-03 / K-7 (no wallets; "wallet" scan) | Available balance, withdrawal requests | E-ADR-DPS-06 (derived "Earnings & Balance", full payable only) | Q-2/Q-9 COUNSEL-REQUIRED |
| X-01 / BR-HON-01 and TS-53 / FORBIDDEN_FIELDS | Dashboards, network performance | E-ADR-DPS-07, -21 (scoped narrowing; rank/projection bans retained) | - |
| L3 no-network under `pay/**`, sandbox-only adapters | Customer payments, real payouts | E-ADR-DPS-08 (`pmt` outside `pay/**`) | AQ-01, merchant of record (OD-03) COUNSEL-REQUIRED |
| One ledger entry per run (E-ADR-47), batch model | Per-sale commission status | E-ADR-DPS-09, -10 | - |
| Crediting event plan-scoped | Deferred crediting at hold release | E-ADR-DPS-10 (spike-gated; OD-01) | - |
| X-14 no workflow builder; plan governance 3 people + notice | Admin-controlled commission policy | E-ADR-DPS-12 (class binding vs rates) | Shortening notice COUNSEL-REQUIRED |
| X-13 no general ledger | Revenue, MRR, ARR | E-ADR-DPS-13 (read commerce truth) | - |
| `renewal_failed` refused | Subscription failure handling | E-ADR-DPS-14 | CG-12 consumer-law duties COUNSEL-REQUIRED |
| X-20 / DEC-20 (not enforced in code) | Bangladesh as target market | E-ADR-DPS-16 (DB-enforced `counsel_confirmed` gate; BD stays draft) | COUNSEL-REQUIRED: CR-1..CR-14 (AQ-BD-01..04 are vendor-framed history, restated as CR-3/CR-4) |
| X-04 (never debit a bank account) | Refund after payout | E-ADR-DPS-17 (netting only) | Recoverability COUNSEL-REQUIRED (OD-10) |
| Single-company vs multi-tenant | One operator | E-ADR-DPS-01, `04` (one tenant, multi-tenancy retained) | - |
| Delivery safety (no backup, edits in place) | "Safe migrations with backups" | E-ADR-DPS-19 | - |
| Market vs Offering dimension | Offerings as their own scope | `cat` module design (brand_ids unused) | - |

Full classification of X-01..X-24 (14 compatible, 5 reframe, 4 need ADR, 1 legal-block): `audit/decisions_conflicts.md` section 3; narrative in `02_BUSINESS_MODEL_AND_ADR_CONFLICTS.md`.

---

## 15. Unknowns, unverified items and risks to carry forward

| Item | Status | Where resolved |
|---|---|---|
| Existence/location of the founder's real members and balances | UNVERIFIED (repo is synthetic) | OD-02; DPS-13 only if real |
| Engine behaviour for `fulfilled_at`-driven crediting, `amount` line source for percentage commission, allocation replay cost, `payout_batch_line_guard` with full-payable-only via `$3`, market topology | UNVERIFIED | DPS-0 spikes a-e with recorded pass/fail |
| Audit-lock and ledger-lock contention under sign-up/webhook/renewal bursts | UNVERIFIED | DPS-6/7 load tests |
| Whether platform-namespace writes are fully unforgeable via API keys, and which prefix avoids store semantics | Design only; DPS-0 spike (f) + test | DPS-0/4 |
| Real runnability on CI (Node 26, ICU DB, TS2742) | UNVERIFIED on CI | DPS-0 CI workflow |
| Live state of `network.phoyev.com` and Caddy routing | UNVERIFIED | Founder/ops; DPS-1 routing fix |
| Bangladesh law, tax, data localisation, payment rails | Screening-grade secondary research only | Counsel brief CR-1..CR-19 (CG-02) |
| Tax/VAT on digital goods, invoice numbering, withholding for non-position referrers | Not researched in repo | OD-25 (tax adviser) |
| Why 4 web tests fail on Node 22 | UNVERIFIED | Run on Node 26 |
| (resolved) Table count 113 vs 114 | 113 migration tables + `schema_migration` from the runner = 114 | closed |
| Persistence of lost business rules (about 22 original BR rules incl. BR-REV-01/-03..-05) | UNVERIFIED (OQ-22) | Re-derive in `05` |

Missing business rules and their PROPOSED DEFAULTs (hold length, refund/cooling-off, attribution precedence/window, active-member definition, withdrawal policy, dunning, tax) are consolidated in `09_OPEN_DECISIONS_AND_DEFAULTS.md` (OD-01..OD-26); none is set here.

---

## 16. Reading order for decision-makers

1. This document sections 1, 12, 14 (what exists, what must change, what is in conflict).
2. `00_INDEX_AND_EXECUTIVE_SUMMARY.md` and `02_BUSINESS_MODEL_AND_ADR_CONFLICTS.md` (founder decisions).
3. `08_ROADMAP_INCREMENTS_AND_QA_PLAN.md` (DPS-0 first, gate G0) and `09_OPEN_DECISIONS_AND_DEFAULTS.md`.
4. Subsystem notes in `audit/` only where an increment touches that subsystem.
