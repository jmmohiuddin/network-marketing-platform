# 01 Platform audit: what the existing system actually is

Date: 2026-11-30. Branch: `claude/great-maxwell-qfh04p` (HEAD `2a64a51`). Status: Draft for founder review.

Purpose. Consolidated, evidence-based answer to master prompt section 2 (`MASTER_PROMPT.md`, "audit the existing platform"): what the repository really contains, what works, what is missing, what must be kept intact, and what must be fixed before anything is built on top. It is a synthesis of the twelve audit notes in `audit/` (the evidence base) plus the chosen architecture in `04_ARCHITECTURE_AND_DATA_MODEL.md`. It does not repeat audit detail; it links to it. Nothing here is legal advice. Business rules are labelled "PROPOSED DEFAULT (configurable)"; legal or regulatory points are labelled "NEEDS COUNSEL" unless a repo document already establishes them (then that document is cited).

Sibling documents (referenced by name, not duplicated): `02_GAP_ANALYSIS_AND_REQUIREMENT_COVERAGE`, `03_BUSINESS_MODEL_COMMISSIONS_AND_COMPLIANCE`, `04_ARCHITECTURE_AND_DATA_MODEL`, `05_UX_AND_INFORMATION_ARCHITECTURE`, `06_ROADMAP_TEST_STRATEGY_AND_ROLLOUT`, `07_OPEN_DECISIONS_AND_CONFLICTS`.

Contents: 1 What the platform is and is not; 2 Architecture and stack (2.4 API surface); 3 Subsystem inventory (3.1 dashboards, 3.2 UI/UX assessment, 3.3 registration and membership, 3.4 product management); 4 The six section-2 questions; 5 Security and tenancy posture (5.3 brief section 15 safeguards); 6 Data that must be preserved (6.4 key relationships, 6.5 compatibility contract); 7 Verified baseline health; 8 Open items that gate building; Appendix A hard rules the brief collides with; Appendix B contradictions between sources; Appendix C evidence key.

How evidence was handled. Every claim about the system is inherited from an audit note (A01..A12, key in Appendix C), which cite file paths, symbols, routes, tables and migration numbers. Only A12 executed anything (install, typecheck, migrations, tests); A10 ran one 7-test Node suite; A01-A09, A11 are code and document reading. I re-checked in this pass: 81 migration files ending at `0705_bmkt_ledger_withheld_tenant.sql`; `ENGINE_VERSION = '0.2.0'` at `packages/engine/src/pipeline.ts:13`; API module directory list; `SUPPORT_EXCLUDED_PERMISSIONS` at `apps/api/src/modules/support/sessions.ts:19`. I ran no test or database in this pass; I used `vitest list` (it enumerates tests and runs none) on 2026-11-30 to re-derive per-module test counts and `wc`/`find` for file counts. A review pass on 2026-11-30 then re-checked the claims below against the repo and corrected them in place. Anything an audit could not verify is marked UNVERIFIED here too.

---

## 1 What the platform actually is (and is not)

### 1.1 One-line verdict

A mature, audited, multi-tenant, period-batch compensation and compliance back end for direct-selling companies ("the compensation and compliance back end you can audit", `engineering/PROJECT_ENGINEERING_CONTEXT.md` Product; DEC-01 per A11 section 1). It is not a company's own storefront, not a subscription business, not a CRM or LMS, and no real money has ever moved through it (A07 section 1). Staging only, synthetic data (`deploy/README.md:44-45`, A01 section 2.8, A10 section 1).

### 1.2 Founder's mental model versus the repository

| Founder's mental model ("an MLM company platform") | What the repository does | Evidence |
|---|---|---|
| The company is the platform; members join, sell, recruit | The platform is sold to a company (the tenant). Vendor realm (platform operator) is separate from tenant staff and distributors. Distributors are portal users of a tenant | A03 section 1, 3.7; A11 section 1 (A-01, buyer = tenant) |
| Anyone can register with a referral code | No public enrolment route. Staff or an `participants:write` API key enrol; portal login only by staff invitation (D-B5-05). No referral-code table; `position.position_ref` is the only sponsor handle and is caller-supplied | A03 section 3.4, 7.1; A04 section 3.2, 7.1 |
| Product and service catalogue with prices and plans | None. A "product" is a free-text SKU in `product_volume_map` (per market, effective-dated, volumes jsonb, `item_class`). No name, price, category, interval, trial | A01 section 2.9; A05 section 1 |
| Customers buy and pay on the platform | No checkout, no payment capture, no customer accounts (X-13, X-16, DEC-13). Orders arrive from an external store by API key or Shopify/WooCommerce webhook | A05 section 3.1; A07 section 3.10 |
| Subscriptions, renewals, failed payments | None. `order_event.type 'renewal_failed'` exists in a CHECK but ingestion refuses it with 422 `EVENT_TYPE_NOT_SUPPORTED` (`ord/event-ingest.ts:140`) | A05 section 3.5; A02 section 3.4 |
| Commission calculated per sale, with a status | Commission exists only as `result_line` rows of a committed period run (second-person commit plus step-up). No per-sale commission record, no per-commission status | A06 section 3.3, 7.1; A02 section 7.2 |
| Wallet with balance and withdrawals | Word and concept refused (X-03; the web test suite fails on "wallet": `apps/web/src/refused-content.test.ts`, TS-67; not a build or CI check today, section 7.4). Balance is derived from ledger postings ("earnings balance owed by the tenant"). No member-initiated withdrawal exists; payouts are staff-prepared batches, full payable amount | A07 section 3.7-3.9 |
| Real payouts | Sandbox adapter and a generic bank-file CSV only; static test guarantees no network (`pay/network-guard.test.ts`) | A07 section 1, 3.3 |
| Referral and network tree | Strong: bitemporal sponsor and placement relationships, DB-enforced no-cycle/no-overlap, ltree read model, depth-limited member view | A04 section 3.3, 5.1 |
| Lead tracking, CRM, learning, marketing resources | None built; refused by X-13 (CRM pipelines, LMS, marketing automation). Static `site/` pages and a JSONL lead file exist outside the app | A04 section 3.6; A09 section 7; A10 section 3.1 |
| Bangladesh as a market | No Bangladesh pack, tax rule, provider, language or gate in code. Repo policy DEC-20/X-20 (Provisional): no multi-level plan for Bangladesh; enforcement in code is absent | A11 section 2.5, 4; A01 section 5 |

### 1.3 What it is (verified)

- Tenancy: one tenant per company; Postgres RLS forced on every tenant table; tenant id only from the session (A01 section 3.3; A03 section 3.1).
- Identity: three realms (tenant staff, vendor operators, portal distributors), server-side sessions, argon2id, TOTP MFA, step-up, dual control on privileged grants, tenant-approved read-only vendor support sessions (A03).
- Participants and network: one `participant` table typed by tenant-defined `participant_type` flags; positions; bitemporal sponsor/placement; customer servicing; duplicate signals (A04).
- Sales facts: exactly-once order and event ingestion with attribution, refunds, returns, chargebacks, late-transaction handling (A05).
- Commission: pure deterministic bigint engine, plan versions with three-person governance, period runs, review, second-person commit, replay by hash, restatement, clawback to receivable (A02, A06).
- Money: append-only balanced double-entry obligations ledger, one entry per committed run, payout batches with SoD, sealed bank details, holds, tax withholding and year-end forms (A07).
- Governance: generic case framework, privacy requests with pseudonymising erasure, hash-chained audit, signed full export, history-migration tooling (A08).
- Portal: server-rendered member app (statements, rank, team, customers, bank/tax details, notifications, privacy), en/de (A09).

### 1.4 What it is not (verified absences)

| Absent | Evidence |
|---|---|
| Catalogue, price plans, subscriptions, quotations, entitlements, invoices | A01 section 2.9; A05 section 5 |
| Checkout, payment collection, payment-in adapters, refunds executed by the platform | A07 section 3.10; A05 section 8 (TRD-05 section 2.4) |
| Public pages in the app, public registration, `/join/<code>`, referral links, share UI, PWA manifest/service worker | A03 section 7; A09 section 5; A10 section 9.3 |
| Member CRM (leads, pipeline, notes, reminders), learning centre, resource centre | A04 section 3.6; A09 section 7 |
| Per-offering commission policy, recurring-commission eligibility (cycle, expiry), campaign windows | A02 section 7.1-7.2; A06 section 7.2 |
| Member-initiated withdrawal, member balance view, lifetime earnings view | A07 section 3.7-3.8 |
| SMTP mail (file drop only), SMS/messaging senders, password reset, MFA reset | A08 section 1; A03 section 5 |
| Backups, restore drill, CI test run, production deployment, Bangla locale, MRR/ARR/retention analytics | A01 section 5; A12 section 1; A10 section 5; A09 section 2.6; A08 section 7 |

### 1.5 Consequence for the transformation

The brief (`MASTER_PROMPT.md` sections 1, 3, 4, 6, 8, 10, 11, 12) asks for a company that sells its own products through a network. The repository documents refuse most of that surface (X-13, X-16, X-03; Appendix A). The architecture proposed in `04_ARCHITECTURE_AND_DATA_MODEL.md` (sections 1, 3) resolves it as: the company becomes one tenant of its own platform; commerce modules are added; sales enter only through the unchanged ORD `receive()` facade; commission truth stays the audited period run. Reversing refused items is a founder decision, not a code change: the proposed narrow amendment D-01 is OPEN (`04` section 14; `07_OPEN_DECISIONS_AND_CONFLICTS` A.1, A.4), and X-13/X-16 stay in force until the founder records it per E-ADR-16 (A11 section 1). Decisions D-01..D-16 are listed in `04` section 14 (D-01..D-09a recorded in `07` A.4, D-10..D-16 in `07` A.4a, all OPEN).

---

## 2 Architecture and stack

### 2.1 Stack (all from repo files via A01, A09, A12; versions as read)

| Layer | Fact | Evidence |
|---|---|---|
| Monorepo | pnpm 9.15.4 workspace: `apps/api` (Fastify + zod), `apps/web` (Next.js App Router), `packages/{db,engine,compliance,spike}`; root `tsc -b` graph excludes `apps/web` (separate `tsc -p apps/web`) | A12 section 2.1 |
| Language and runtime | TypeScript strict; `engines.node >=22`; docs and CI say Node 26; audit container ran Node 22.23.5 | A12 sections 2.1, 4.1 |
| Database | PostgreSQL 16 via `pg`, plain SQL, no ORM; extensions ltree, btree_gist, citext, pgcrypto, pg_trgm; 113 app tables in `public` + `audit`; 81 forward-only migrations 0001-0705 | A01 sections 1, 2.2, 3.1 |
| Queue and events | pg-boss 10.4 inside Postgres (schema `pgboss`, 0008); transactional outbox to Standard-Webhooks delivery | A08 section 2.4, 3.7; A05 section 3.8 |
| Redis | Listed in docs; no code uses it (only a comment); rate limiters are in-memory per process | A12 section 4.3; A03 section 5 |
| Web | Next 16.4.6, React 19.3.1, Tailwind 3.4.19 (Stitch tokens), 76 pages (46 staff, 15 portal, 6 vendor, 8 card, 1 card-wide); every route dynamic (`await connection()`); root `noindex` | A09 sections 1, 2.4 |
| Tests | Vitest 3, real Postgres per slot (`nmp_test`, `nmp_test_1..6`), singleFork; 257 files; Playwright dependency present, no e2e spec files (browser QA was agent-run, logs in `testing/UI_TESTING_REPORT.md`) | A12 section 2.2; A09 section 2.7 |
| Deploy | Docker compose staging stack on a shared VPS; GitHub Actions: typecheck only, then GHCR image and SSH forced-command deploy on push to `main`; migrations auto-run before containers swap; rollback re-ups previous app image only | A10 sections 2.3-2.4, 3.5 |
| Static sites | Hand-written Stitch-export HTML under `site/` + about 110-line lead service (`site/leads/server.mjs`, 108 lines) writing JSONL; not part of the app | A10 section 1 |

### 2.2 Layering and boundaries

1. Request path: Caddy -> Next (`/v1/*` rewrite resolved at build time) -> Fastify `apps/api` -> `inTenant`/`inPortal`/`inVendor` -> `withTenant` (`SET LOCAL app.tenant_id`, `app.user_id`, `app.participant_id`) -> Postgres with RLS as backstop (A03 section 3.1; A01 section 3.2; A09 section 2.5).
2. Module convention: `apps/api/src/modules/<m>/{routes,service,index}.ts`; cross-module calls only through `index.ts` facades, enforced by `apps/api/test/boundaries.test.ts` (A03 section 4). Existing modules (verified directory list): `aud cas comp cpl crm dist gen iam imp int led mig ops ord par pay pln prv rpt support tax ten`.
3. Engine contract: `Run = f(snapshot, plan version, settings version, market pack, engine version)`; no clock, no randomness, no I/O; 13 passes; 11 payout primitives; 28 plan rule kinds; `ENGINE_VERSION 0.2.0`; replay by inputs hash then result hash (A02 sections 1, 2.1, 3.5).
4. Money contract: bigint minor units, no floats; rounding once per payout line; one balanced journal entry per committed run, key `run:<run_id>` (A02 section 3.5; A07 section 3.1-3.2).
5. Configuration: tenant settings as versioned jsonb with no shipped defaults (DEC-14, X-11); market-pack rows (`pack_rule`, `tax_rule`, `guardrail_rule`) are migration-written platform data and ship empty except labelled fixtures (A06 section 3.6; A11 section 2.4).
6. Sale-to-commission today (batch): external order -> `receive()` (idempotent, fixes buyer type, attribution, volumes, period) -> wait for period cut-off -> staff requests a run -> engine -> review -> second-person commit -> `led_post_run` -> payout batch -> instruction -> settlement (A06 section 3.2-3.3; A05 section 3.2).

### 2.3 Chosen target shape (pointer only; detail in `04`)

The company becomes one tenant of its own platform, provisioned by the existing two-person OPS flow. New capability is proposed as additive modules and migrations in a reserved range, with no change to existing fact, money or result tables, to engine code, or to the ledger/result CHECKs. Only the guarded touches E1-E5 of `04` section 13.2 are allowed (role rows, `notification.topic` CHECK widening and `notification_template` replacement, facade and selection code). Module names, migration ranges, increment ids (T-ids) and sizing (judgement, unvalidated per `04` section 17) are in `04` sections 1, 3, 13, 17 and `06_ROADMAP_TEST_STRATEGY_AND_ROLLOUT`; they are not restated here.

### 2.4 API surface (all routes under `/v1`; read from audits A03-A08, not re-derived)

| Module | Route families | Guard (permission, realm, key scope) | Notes | Audit |
|---|---|---|---|---|
| IAM sign-in (unauthenticated) | `POST /auth/sessions`, `/auth/vendor-sessions`, `/auth/portal-sessions`, `/auth/portal-codes`, `/auth/firebase-sessions`, `/auth/portal-firebase-sessions`, `/auth/vendor-firebase-sessions`, `GET /auth/firebase-config`, `POST /auth/invitations/accept` | none; per-IP and per-account sign-in rate limit | `/auth/portal-codes` always answers 202 | A03 2.3 |
| IAM accounts and keys | `/auth/sessions/current/{mfa,step-up,reauth}`, `/auth/mfa/totp*`, `GET /me`, `PUT /me/locale`, `/users*`, `/roles*`, `/role-assignments*`, `/role-grant-requests*`, `/users/:id/related-participants*`, `/vendor-users*`, `/service-accounts*`, `/api-keys*`, `/participants/:id/portal-account*`, `/support-sessions*` | tenant realm: `user.manage`, `integration.manage` (all markets, step-up), `participant.manage`; vendor realm for vendor users; `vendor_access.decide` | step-up on privileged grants and key mint/rotate/revoke | A03 2.3 |
| TEN, OPS | `/settings*`, `/setting-change-requests*`, `/markets*`, `/brands`, `/calendars*`, `/markets/:id/{checklist,go-live-requests}`; vendor: `/tenants*` | `settings.manage`/`settings.approve`, `market.manage`, `market.signoff`; tenant provisioning is vendor realm, step-up and second person | company tenant is provisioned here | A03 2.3; A08 2.2 |
| PAR, GEN, CRM | `/participants*` (incl. `POST /participants` enrolment, `/contact-email`, `/type`, `/positions`, `/agreement-acceptances`, `/signals`, `/unmask`), `/participant-types*`, `/agreement-versions`, `/genealogy/{tree,search}`, `/positions/:id*`, `/customers/:id/servicing` | `participant.read`/`manage`/`unmask`, `participant_type.approve`, `agreement.publish`, `genealogy.read`, `servicing.manage`; key scopes `participants:write` | `Idempotency-Key` on enrolment; `unmask` step-up | A04 2.2 |
| ORD, INT, IMP | `POST /orders`, `POST /order-events`, `/inbound-events*`, `GET /orders*`, `/product-volumes`, `/late-transactions*`, `/connectors*`, `/webhook-endpoints*`, `/webhook-topics`, `/imports*`, `/import-mappings*`, `/exports*` | `orders:write` key only for `POST /orders` and `/order-events` (a session gets 403 `API_KEY_REQUIRED`); `order.read`, `product.manage`, `late.manage`, `integration.manage`, `import.manage`, `mapping.*`, `export.full` or key scope `exports:full` | `Idempotency-Key` required on `POST /orders`; connector webhooks are signed | A05 2.2, 2.3 |
| PLN, COMP, CPL | `/plans*` (versions, rules, goldens, submit, decision, schedule, filings), `/periods*`, `/runs*`, `/result-lines/:id/trace`, `/simulations*`, `/restatements*`, `/guardrail-decisions*`, `/compliance/*` | `plan.read/edit/approve/activate/simulate`, `period.read/close`, `run.execute/review/commit` (commit step-up), `trace.read`, `guardrail.read`, `override.approve` | `Run-Request-Id` header required on `POST /periods/:id/runs` | A06 2.3 |
| LED, PAY, TAX | `/ledger/*`, `/payees/:id/balances`, `/provider-configs*`, `/payout-batches*`, `/payout-providers/:id/settlement-reports`, `/payout-reconciliation/*`, `/payout-exceptions*`, `/payees/:id/holds`, `/participants/:id/bank-detail*`, `/tax/*`, `/participants/:id/tax-profile` | `ledger.read/export` (key scope `ledger:export`), `payout.read/prepare/approve/reconcile/hold`, `tax.read/forms/manage` | `Idempotency-Key` on journal export creation | A07 2.3 |
| CAS, PRV, AUD, RPT, MIG | `/cases*`, `/documents*`, `/privacy-requests*`, `/audit-events`, `/audit-chain/verification`, `/audit-exports*`, `/dashboards/{executive,finance,compliance}`, `/saved-views*`, `/migrations*` | per-type case permissions (decision needs step-up), `privacy.manage`, `audit.read` (all markets), `dashboard.exec`, `compliance.read`, `migration.manage` | | A08 2.2 |
| Portal `/me*` (portal realm; participant from the session only) | `/me`, `PUT /me/locale`, `/me/team`, `/me/customers*`, `/me/notifications*`, `/me/notification-preferences`, `/me/statements*`, `/me/statement-lines/:id/explanation`, `/me/rank`, `/me/disputes`, `/me/bank-details`, `/me/tax-profile`, `/me/tax-forms*`, `/me/privacy-requests*` | `requirePortal()`; step-up on bank details and erasure | no `/me/balance`, `/me/payouts` or withdrawal route exists (A07 2.3) | A04 2.2; A06 2.3; A07 2.3; A08 2.2 |

Cross-cutting conventions (verified in A03, A05; sources cited):

- Envelope and paging: `{data, meta}` envelope, cursor pagination (A05 section 6; `04` section 15).
- Auth modes: browser cookie `nmp_session` plus CSRF header `x-requested-with` on POST/PUT/PATCH/DELETE; or `Authorization: Bearer nmpk_...` API key (`apps/api/src/lib/web-security.ts:9`) with scopes `compliance:read`, `participants:write`, `orders:write`, `ledger:export`, `exports:full` (`iam/api-scopes.ts`), IP allow-list and rate tier; minting a scope needs step-up and all-markets `integration.manage` (A03 3.1, 3.6; A05 2.3).
- Idempotency: `Idempotency-Key` unique per (tenant, key, route[, portal user]); replay returns the stored response with `Idempotent-Replayed: true`; same key with another body is 422 `IDEMPOTENCY_KEY_REUSED` (API.md says 409, Appendix B B8) (`lib/idempotency.ts`; A03 3.5; A05 3.2).
- OpenAPI: 3.1 document generated from the zod schemas, `GET /v1/openapi.json` (`int/openapi.ts`; A05 section 5).
- Rate limit: `API_RATE_LIMIT_PER_MINUTE` default 600 (`apps/api/src/config.ts:75`), per key or per IP for anonymous callers (A03 7.3); the sign-in limiter is separate (`web-security.ts`); both are in-memory per process (s3).
- Outbound webhooks: 11 topics in `int/topics.ts` `WEBHOOK_TOPICS`; none for order events, refunds, subscriptions or commission accrual (A05 3.8).

Unauthenticated routes today (complete list per A03 7.3, A05 2.2): the sign-in family and `POST /auth/invitations/accept` (token needed); `GET /auth/firebase-config`; `GET /openapi.json`; `POST /public/privacy-requests` (`prv/portal-routes.ts:102`; rate limited per tenant and e-mail; returns a reference only, 202); signed `POST /connectors/:id/webhooks` (HMAC over the raw body, 1 MiB) and `POST /webhooks/providers/:providerConfigId` (sandbox payout events, HMAC, 300 s window). Everything the brief needs publicly (catalogue, join, referral capture, inquiry) is new and unauthenticated; see 5.2 s3 and `04` section 11.

Route count: UNVERIFIED. A grep of literal registrations (`app.get|post|put|patch|delete('/...`) finds about 300 in 60 non-test files under `apps/api/src` (estimate on 2026-11-30; misses routes registered through helpers). The authoritative list is `routesOf(app)` in `apps/api/test/isolation/route-registry.ts` (an `onRoute` hook used by the generated isolation suite, 4(a) a1), or the `GET /v1/openapi.json` document.

---

## 3 Subsystem inventory with maturity

Maturity scale: HIGH = built, integration-tested against a real database, browser-checked per project records; MEDIUM = built with reduced scope or open items; LOW = stub or dev shim; ABSENT = does not exist. "Fit" = fit to the new model before any work (reuse as is / extend / new). Test counts are static declaration or `vitest list` counts (4(a) states which); the only observed run results are in section 7.1.

| Subsystem | Paths | Maturity (current purpose) | Fit to new model | Audit |
|---|---|---|---|---|
| DB schema, runner, RLS recipe | `packages/db/{migrations,src,test}`; 81 files 0001-0705; `migrate.ts`, `pool.ts`, `testing.ts`, `approvals.ts` | HIGH | Reuse as is; new tables follow the recipe (7-file test fan-out per table) | A01 |
| Engine | `packages/engine/src` (4,494 lines), `test/**` (353 tests in 17 files + 14 JSON fixtures; `packages/compliance` adds 110 tests in 4 files; `vitest list`) | HIGH; scale limit AC-S1-2 (2M positions) not met; 1M at 4 GB | Reuse; direct/team/flat/rank rules fit; recurring, per-offering, campaign windows need data-model work, not engine rewrite (A02 9.4) | A02 |
| Compliance indicators R1-R5 | `packages/compliance/src` (858 lines); `apps/api/src/modules/cpl/{compute,inputs,figures}.ts` | HIGH on imported facts; no live-data bridge (no writer of `source native`) | Reuse; add indicators as pure functions; R4/R5 constants hard-coded (`r5.ts:27`) | A02, A06 |
| IAM, sessions, MFA, API keys | `apps/api/src/modules/iam` (40 files, 28 non-test), `lib/{auth,session,permissions,passwords,totp,secret-box,web-security,idempotency,db}.ts` | HIGH; no password/MFA reset | Reuse; add permissions by the 8-file mechanism | A03 |
| Tenancy and settings | `modules/ten`, `modules/ops`, `modules/support` | HIGH (OPS MEDIUM-HIGH) | Reuse; company = one tenant; every new money write permission goes into `SUPPORT_EXCLUDED_PERMISSIONS` | A03, A08 |
| Participants and agreements | `modules/par`, tables 0200 | HIGH | Reuse; `nmp_app` can only merge a participant once, personal fields change only through owner-run SECURITY DEFINER functions (4(d) d1) | A04 |
| Genealogy | `modules/gen`, tables 0201 (`position`, `relationship`, `path_node`) | HIGH; root subtree page 388 ms > 300 ms target; contention under viral joins unmeasured | Reuse as the referral tree | A04 |
| Customer servicing and portal customers | `modules/crm` (table `customer_servicing`, 0202) | HIGH but read-only; no leads, pipeline, notes | Reuse for attribution; member CRM is new | A04 |
| Notifications | `modules/dist`, tables 0501; closed topic/template lists | MEDIUM (e-mail only; `.eml` file drop) | Extend (topic widening, SMTP) | A08 |
| Orders, ingestion, volumes | `modules/ord`, tables 0203 | HIGH | Reuse unchanged as the only sale entry; `receive()` facade | A05 |
| Product management (volume map only) | `modules/ord` (`GET/POST /v1/product-volumes`), table `product_volume_map` (0203); no catalogue module | MEDIUM: effective-dated volumes for a free-text SKU; no name, price, category, interval, trial; `product.manage` gates volume writes and held-event retry | New: catalogue is new; the volume map stays the commission base (3.4) | A05, A03 |
| Integrations and webhooks | `modules/int` | HIGH (connectors webhook-only, no poll/backfill) | Reuse; add topics | A05 |
| Overlay import | `modules/imp` | HIGH for overlay and migration kinds | Limited use for a native-data tenant | A05 |
| Plans, versions, governance | `modules/pln`, tables 0300, 0600 | HIGH | Reuse; per-offering rates live in plan versions | A06 |
| Runs, commit, late, restatement, close | `modules/comp`, tables 0301, 0601 | HIGH; manual run request; no scheduler | Reuse; commission truth stays here | A06 |
| Guardrails | `modules/cpl/guardrail*.ts`, tables 0101, 0300, 0306 | MEDIUM: two predicates; no rule rows ship | Extend (counsel-confirmed rows only) | A06 |
| Ledger | `modules/led`, tables 0400, 0401, 0404 | HIGH | Reuse unchanged; no per-sale posting | A07 |
| Payouts, bank details, holds | `modules/pay` (22 non-test source files + 10 tests), tables 0402, 0503 | HIGH sandbox/bank-file; no real adapters; no member request | Extend: `payout_request` feeds existing batch | A07 |
| Tax | `modules/tax`, tables 0403, 0701 | HIGH mechanism; no rates ship | Reuse; Bangladesh values NEEDS COUNSEL / tax adviser | A07 |
| Cases | `modules/cas`, tables 0103+ | HIGH; type list closed by DB CHECK | Reuse; avoid new case types (design uses `sale_flag`) | A08 |
| Privacy | `modules/prv`, tables 0504 | HIGH; map is participant-keyed only | Reuse; every new personal-data table must be registered | A08 |
| Audit | `modules/aud`, `lib/audit.ts`, `audit.*` | HIGH; internal tamper evidence only; broken-chain alert reaches no human | Reuse; audit decisions not events | A08 |
| Reporting | `modules/rpt` | MEDIUM: 3 compliance/finance dashboards computed on read | Extend with projections (no MRR/ARR source today) | A08 |
| History migration | `modules/mig`, tables 0604-0605 | MEDIUM: reduced scope D-B6-18 (product confirmation open) | Use only if legacy data exists (UNVERIFIED) | A08 |
| Jobs, outbox, mail, locale | `lib/{jobs,outbox,mailer,exports,locale}.ts` | HIGH (jobs, outbox); LOW (mailer); locale en/de only | Reuse; mail transport and `bn` are new | A08 |
| Staff web app | `apps/web/src/app/(staff)`, `features/*` (21 folders) | HIGH for compensation back office; desktop-first, client-rendered | Admin screens for catalogue, sales, subscriptions reuse patterns | A09 |
| Vendor console | `app/(vendor)/vendor` | HIGH | Operator only | A09 |
| Member portal web | `app/(portal)/portal`, `features/portal` (34 files, 28 non-test) | HIGH, server-rendered; BUG-132 over budget | Shell and bottom nav reuse; contents new | A09 |
| Component library and tokens | `apps/web/src/components` (36), `design/stitch/tailwind-theme.json` | HIGH | Reuse; no commerce components (product card, plan table, FAQ, hero) | A09 |
| Static sites and lead service | `site/{phoyev.com,network.phoyev.com,leads,Caddyfile}` | LOW: mock-ups with invented claims; unlinked JSONL leads | Do not reuse content; lead pattern only as edge | A10 |
| Deploy and CI | `docker-compose.yml`, `Dockerfile`, `deploy/*`, `.github/workflows/deploy.yml` | MEDIUM for staging; no backups; CI = typecheck only | Reuse after T0 gate | A10, A12 |
| Test harness | `vitest.config.ts`, `scripts/heavy.sh`, isolation and role-matrix generators, `testing/visual` | HIGH | Reuse: new routes are forced to register cases | A12 section 6 |
| Spike | `packages/spike`, `engineering/increments/S/SPIKE_REPORT.md` | Disposable | None | A12 |

### 3.1 Dashboards today

Brief section 2 asks for the existing admin dashboard and member dashboard to be understood. Both are built around committed compensation facts, not sales or subscriptions.

Member dashboard: `PortalHome`, screen SC-37 (`apps/web/src/features/portal/home.tsx`, route `/portal`; server-rendered). Source: A09 sections 3, 6, 7; A04 3.5.

| Today shows | Brief 5C item | Status | Note |
|---|---|---|---|
| Identity strip (position ref, market, name); paid-as rank badge | none | present | file comment: no activity snapshot, targets, leg counts or repeat rates (BR-HON-01) |
| Latest committed statement net and payout state | total earnings | partial | one committed period only; statements list is under `/portal/earnings` |
| Alerts (new-bank-detail cooling-off, dispute, plan, tax notices) | none | present | capped with "see all" |
| Links to Rank and to Team or Customers | shortcuts (My Customers, My Network, My Earnings) | partial | two links; no Explore Products, Sell, Share Referral Link |
| (nothing) | available balance | absent | derived balance exists in the ledger (`payee_payable`) but no `/me` route exposes it (A07 2.3, 3.7) |
| (nothing) | total sales, active customers, total referrals, active subscriptions sold, network performance, recent transactions | absent | no sales, customer-count, referral or subscription endpoints exist (A09 6, 7) |
| (nothing) | pending commissions | absent, and in conflict | UI_UX section 0: the portal shows committed data only, open periods show status never an estimate; X-01/BR-HON-01. A "pending" figure needs a recorded decision (D-04) |

Admin dashboards: staff `/overview` (SC-35, permission `dashboard.exec`, `features/overview`) plus three computed-on-read dashboards, `GET /v1/dashboards/{executive,finance,compliance}` (`apps/api/src/modules/rpt/dashboards.ts`). Source: A08 3.4; A09 2.1.

| Dashboard | Figures today | Brief 13 analytics mapping |
|---|---|---|
| Executive (`/overview`) | per market, latest finished period: `net_sales_minor` (orders by `credited_at` minus refunds), `payout_minor`, `payout_share_pct`, `active_earners`, `retail_share_pct` (compliance R1); 12-period trend for one market | total revenue: partial (net sales of ingested orders, no product or service split); commission expenses: partial (`payout_minor`); active earners: present; refund rate, MRR, ARR, renewals, retention, product-wise and service-wise revenue, referral conversions, member sales performance: absent |
| Finance | balances by ledger account type (payables, in transit, receivables, withholding); failed payouts | liabilities: present; financial reports: partial (GL export `ledger.export`) |
| Compliance | outstanding guardrail warnings, open cases by type, overdue cases | none in the brief list; stays as is |

Constraints: every figure has a catalogue entry (`meta.definitions`, `rpt/definitions.ts`); `rpt/dashboards.test.ts:220` fails if a field name matches `projection|potential|estimate|target|rank|leader` (BR-HON-01), which blocks member-ranking analytics as designed; saved views exist only for `orders` and `ledger_entries`; computed per request from the primary (shortcut comment: add a projection when p95 exceeds 300 ms). No `reports` navigation entry exists (3.2).

### 3.2 Existing UI/UX assessment

Source: A09 sections 2.2, 2.4, 2.6, 4, 7, 8; `engineering/context/UI_UX.md` section 0; `apps/api/src/modules/iam/me-routes.ts`.

Member navigation (brief 14, nine items) against `portalNavigation()` (`me-routes.ts:71-80`, five slots: Home, Earnings, Rank, Team or Customers, More):

| Brief item | Today | Status |
|---|---|---|
| Dashboard | Home (SC-37) | partial (3.1) |
| Marketplace | none | absent |
| My Sales | none | absent |
| My Customers | `/portal/customers` (read-only, order-derived); shown only when the member has no downline | conditional |
| My Network | `/portal/team` (policy-limited list); shown only when `can_sponsor && has_downline` | conditional |
| Earnings and Wallet | Earnings (statements, disputes); the word "wallet" is refused (X-03) | partial |
| Learning Center | none | absent |
| Marketing Resources | none | absent |
| Profile and Settings | More (payment details, tax statements, language, my data, notifications) | partial |

A09 section 7 counts six of nine absent; counted by the table above it is four absent and two conditional (the nav shows Team or Customers, one at a time).

Admin navigation (brief 14, thirteen items) against `TENANT_NAVIGATION` (`me-routes.ts`; keys include overview, compliance, imports, migration, users, vendor_access, audit, settings, markets, integrations, people, genealogy, cases, orders, late, periods, plans, guardrails, ledger, tax, payouts, reconciliation, privacy): present or close: Overview, Orders, Members (People), Network (Genealogy), Commissions (Periods and runs, Plans), Wallet and Withdrawals (Payouts, Ledger; naming refused), System Settings. Absent: Products, Services, Subscriptions, Customers, Marketing Resources, Reports (six of thirteen, matching A09 section 7).

Mobile behaviour per shell:

| Shell | Behaviour | Source |
|---|---|---|
| Portal | server-rendered; bottom nav under 768 px (5 items, 56 px targets, safe-area); top-bar nav from 768 px; column 600/720 px; bottom sheet; reflows at 320 px; one catalogue per page | A09 2.2, 3.6 |
| Staff | desktop-first and client-rendered; no bottom nav; hamburger overlay under 1024 px; tables scroll; `DataTable stackOnPhone` used on selected tables only; the "works best on a larger screen" notice promised by UI_UX section 7 has zero hits | A09 2.2, 3.6 |
| Vendor | desktop only | A09 2.2 |

Accessibility evidence and its limits (A09 section 4; B-MKT handoff): Impeccable scores 14/16-equivalent (agent-run); no `axe` dependency, so there is no automated accessibility test in the repo; VoiceOver (TS-54) not exercised; dark theme, RTL and 40 percent string growth not executed; chart palette is not colour-vision checked (O-10), so chart use is formally blocked until verified; BUG-028 focus loss open. WCAG contrast of 14 text pairs is unit-tested (`apps/web/src/styles/theme.test.ts`).

Language and fonts: only the portal is localised (en, de); staff and vendor are English with inline strings. Only a Latin-subset Inter woff2 is loaded, so there is no Bengali glyph coverage; Material Symbols icon font is about 3.9 MB (BUG-132 record). Bangla needs the items in d15.

Visual rules: UI_UX section 0 forbids imagery, gradients and illustrations on work screens, celebratory animation, countdowns and urgency styling, and allows one primary action per view; CSP is `img-src 'self' blob: data:` with no `media-src`/`frame-src` (A09 9.3). The brief (sections 4, 6, 14) asks for product images, conversion-focused pages and illustrated onboarding. This is a hard collision for work screens (Appendix A).

### 3.3 Registration and membership lifecycle today

Sources: A03 3.4; A04 3.2, 3.3, 3.6, 7.1. There is no self-registration; a member comes to exist only through staff or an integration.

1. Enrolment: `POST /v1/participants` by a session with `participant.manage` or an API key with scope `participants:write`, `Idempotency-Key` required (`par/participant-writes.ts:141`; `par/enrolment.ts` `enrol`). One transaction: market must be Live; type active; agreement acceptance checked where the market requires it; sponsor given as `position_ref`; inserts `participant` (no password, no login), type assignment, hashed duplicate signals, position (`gen_create_position`) and sponsor relationship (`gen_apply_relationship('sponsor', ..., 'enrolment')`), optional placement; a customer-type participant with a sponsor gets a `customer_servicing` row. With `participants.duplicate_matching` set to `hold_activation`, a duplicate signal leaves the position `pending`.
2. Contact e-mail: `POST /v1/participants/:id/contact-email` (`participant.manage`, step-up, only while none is on record; SQL `par_record_contact_email`, 0704; BUG-133).
3. Portal invitation: `POST /v1/participants/:id/portal-account` (`iam/portal-accounts.ts`): participant active, not pseudonymised, current type `can_earn`, e-mail on record (`portal_invite_target`, 0500); the inviter must differ from whoever recorded the e-mail (`SOD_SELF_APPROVAL`). Mail is a file drop today (b10).
4. Acceptance and sign-in: the member sets a password through `POST /auth/invitations/accept` (`iam/invitations.ts:144` is the only writer of `password_credential`), then signs in by password, e-mail code or Firebase. TOTP is available; whether every portal account must enrol is UNVERIFIED here. No password reset or change, no MFA reset (b11).
5. Position status: pending, active, suspended, terminated through `gen_set_position_status` (`POST /v1/positions/:id/status`; `participant.manage`, termination needs `participant.terminate`); termination calls `crm_reassign_customers` under setting `customers.reassignment_rule`.
6. Participant status: `active` to `merged` once only for `nmp_app` (6.2).

No membership tier, fee, expiry or renewal object exists (A04 3.2; grep for "membership" in `apps` and `packages` ts and sql finds only code comments about set membership in `packages/engine/src/{expression,plan}.ts`). "Verification" of a member is only mailbox proof at invitation acceptance; no KYC or verification state exists on the account (A03 section 7, UNVERIFIED in `par`).

Gaps against the brief: 5A (name, e-mail, phone, password, referral code auto-captured from `/join/CODE`, terms acceptance, sponsor auto-populated, no jargon): absent (no referral-code entity, no public route; agreement acceptance exists at enrolment); 13 "memberships" and member verification: no object. Design is in `04` sections 4.6, 11 and increments T5a/T5b (`06` sections 5.6, 5.6b).

### 3.4 Product management today

What an administrator can do now: create and list effective-dated volume rows for a free-text SKU per market (`GET/POST /v1/product-volumes`, `product.manage`, `Idempotency-Key`; table `product_volume_map`, `0203_b2_orders.sql`; SKU regex `^[\x21-\x7e]{1,64}$`; overlap excluded by constraint) (A05 2.2). Three facts follow:

- `product.manage` is a misnomer: it gates volume-map writes and held-event retry (A05 2.2, 2.3) and A03 (section 7) records that no Products, Services, Subscriptions or Commissions permissions or roles exist.
- An administrator can introduce a SKU inside an existing offering family without code (one `product_volume_map` row, no plan change); a new commission structure or rate needs a new plan version, and a kind outside the 11 payout primitives needs engine code (A06 7.2).
- The order line stores the SKU as free text with no key to any catalogue (6.4).

New permissions and roles required for the new model are listed in 4(e) e24.

---

## 4 The six section-2 questions

Each row cites the audit that verified it. Decision cells point to `02`, `03`, `07`; no decision is taken here: every "Handling" and "Enhancement" cell is PROPOSED DEFAULT (configurable) pending `07`. T-ids are increments of `04` section 17 as renamed in `06` section 1.2 (T0a/T0b, T5a/T5b); "Brief §" is a section of `MASTER_PROMPT.md`. Impact (tables 4(b) and 4(d)): blocks = the brief section cannot be met or shipped safely without it; degrades = works with a workaround or reduced scope; none = no effect on the new model. Impact ratings are this document's judgement, not audit findings; g-ids and open-item ids refer to section 8.

### 4(a) Features that work (reuse, do not rebuild)

"Works" means "implemented and covered by a suite that passed in the project's own record", not "verified in production". Verification column: OBSERVED = the suite passed in the A12 run of 2026-11-30 (section 7.1: full run 5,598 of 5,603 tests pass); RECORDED = project handoff or browser log, not re-run here; READ-ONLY = code or document reading only. The baseline typecheck fails (6 x TS2742) and no browser, `next build` or deploy run was made (sections 7.1, 7.3). Test counts are static: `vitest list` on 2026-11-30 where marked (enumerates tests, runs none); otherwise the audit's grep of `it()`/`test()` declarations, which under-counts `it.each`.

| # | Feature | Evidence of working | Verification | Audit |
|---|---|---|---|---|
| a1 | Tenant isolation: forced RLS with realm in the predicate, composite tenant FKs, `nmp_app` without BYPASSRLS/DDL, generated isolation suite over every route | `packages/db/test/{migrations,isolation}.test.ts`; passing (342 db tests) | OBSERVED | A01 3.3, 4; A12 4.1 |
| a2 | Staff/vendor/portal sign-in, TOTP, step-up, lockout, dual-control grants, API keys with rotation/scopes/IP allow-list, support sessions | iam + ord suites: 229 tests pass; browser rounds RECORDED | OBSERVED (suites) | A03 sections 3, 5; A12 4.1 |
| a3 | Participant types with approval gate, enrolment in one transaction, duplicate signals (hash only), agreements | `par/*.test.ts` 44 (`vitest list`) | OBSERVED (suite) | A04 3.1-3.2, 5.1 |
| a4 | Bitemporal sponsor/placement with DB-enforced cycle/overlap/leg rules; ltree read model with safe fallback; depth-limited member team view | `gen/*.test.ts` 59 (`vitest list`) | OBSERVED (suite) | A04 3.3, 3.7 |
| a5 | Exactly-once ingestion of orders and events (6 duplicate-protection layers), refund/return/chargeback/cancel volume reversal, late-transaction queue, attribution with conflict flag | `ord/*.test.ts` 55 (`vitest list`); TS-15 RECORDED | OBSERVED (suite) | A05 3.2-3.7 |
| a6 | Deterministic engine: direct, level, generation, override, differential, matching, fast start, flat/one-time, pools, caps, ranks, carry, counters; replay by hash | 353 engine tests in 17 files (`vitest list`; 463 with the 110 compliance tests, section 7.1); 55/55 oracle values RECORDED (A02 5) | OBSERVED (tests); oracle RECORDED | A02 5 |
| a7 | Plan governance (draft to active) with SoD, simulation, goldens, notice, filing, crediting-event gates | `pln/*.test.ts` 61 (`vitest list`) | OBSERVED (suite) | A06 3.1 |
| a8 | Run, review, second-person commit, staleness gates, atomic ledger posting, late clawback and restatement, close | `comp/*.test.ts` 169 (`vitest list`; A06 grep count 151) | OBSERVED (suite) | A06 3.2-3.4 |
| a9 | Append-only balanced ledger, derived balances, GL export; payout cycle in sandbox (selection, SoD approval, signed instructions, reconciliation, returns, holds) | `pay`, `led` suites; B4 browser round RECORDED | OBSERVED (suites); browser RECORDED | A07 3 |
| a10 | Sealed bank/tax details, cooling-off, withholding computed in run and re-checked at commit, frozen year-end forms | `tax/*.test.ts`; money check M-3 RECORDED | OBSERVED (suite); M-3 RECORDED | A07 3.4, 3.6 |
| a11 | Member portal: committed statements with line explanations, disputes with SLA, rank facts, bank and tax self-service, notifications, privacy request/export/erasure | `features/portal/*` 81 tests (`vitest list`; A09 grep count 77); W-B5 browser rounds RECORDED | OBSERVED (suite); browser RECORDED | A09 3, 5; A04 3.5 |
| a12 | Case framework with SoD at DB level, frozen previews, second approval | `cas/*.test.ts` 40 (`vitest list`) | OBSERVED (suite) | A08 3.2 |
| a13 | Hash-chained per-tenant audit with verification job; signed full export; erasure keeps ledger/replay integrity | `aud/audit.test.ts`; B5 browser replay check RECORDED | OBSERVED (suite); browser RECORDED | A08 3.1, 3.3, 3.5 |
| a14 | Outbox to signed webhooks with SSRF-safe egress and retries | `int/*.test.ts` 140 (`vitest list`; A05 grep count 73) | OBSERVED (suite) | A05 3.8 |
| a15 | Server-driven navigation, component set, CSP with nonce, idempotent mutation helper, step-up flow | web tests 87 files; 4 of the 5 baseline failures are web tests (`Blob` matcher, section 7.2) | OBSERVED (suites, 4 failing) | A09 5 |
| a16 | Staging deploy: forced-command SSH, migrate before swap, health poll, app-image rollback, per-service env isolation | `deploy/*`, `.github/workflows/deploy.yml` | READ-ONLY (not exercised) | A10 3.5, 5 |

### 4(b) Incomplete (built but short of its own specification, or deliberately stubbed)

| # | Item | Evidence | Brief § | Impact | Audit |
|---|---|---|---|---|---|
| b1 | Subscription events: `renewal_failed` in DB CHECK and zod enum, refused at ingestion; FR-ORD-006 is V1 with no acceptance criteria | `ord/event-ingest.ts:140` | 4, 7 | blocks (recurring commission, failed payments) | A05 5; A11 5 |
| b2 | `market_period_at` returns NULL for markets with more than one calendar (period unset on order) | `0205_b2_functions.sql:20-25` | 7, 15 | degrades (one market per currency, one calendar each; 8.2 OI-6) | A02 3.2; A05 9 |
| b3 | Amount-only refunds (no lines) produce a blocking `unreversed_event` run exception | `comp/review.ts:63` | 4, 7, 12 | degrades (refund path; see d5) | A05 3.5 |
| b4 | Connectors: webhook only; no poll, backfill, reconciliation, replay window; Woo partial refunds deferred | `int/webhook-inbound.ts` | 4, 16 | degrades (external-store pilot lane only) | A05 3.9, 3.11 |
| b5 | Engine refusals: `profile` requirements and item `categories`; `limit.max_per_order`, banked points, cross-calendar state, binary pairing, provisional runs not built | `plan.ts:115,125`; OPEN-ENG-01 | 7 | degrades (campaign incentives, bonuses; 8.2 OPEN-ENG-01) | A02 3.1, 5; A06 5 |
| b6 | Guardrails: two predicates (`enrolment_only_pay`, `starter_kit_volume`); no `guardrail_rule` row ships; fee/deposit and personal-consumption predicates deferred | `cpl/guardrail-checks.ts` | 15 | blocks (recruitment-only safeguard inactive until counsel-confirmed rows exist; g7, 5.3) | A06 3.6 |
| b7 | R1-R5 read only imported facts; no writer for native facts | `cpl/inputs.ts:63-71` | 15 | degrades (compliance indicators blind to native sales) | A06 3.6; A05 2.1 |
| b8 | Payouts: only `sandbox` and `bank_file_csv`; no mobile-account scheme (`BankDetails` = iban or local); bank-file layout generic; breakage and rounding-residue accounts have no posting rule; dormant balances are a report only | `pay/providers.ts`; `lib/bank-crypto.ts` | 12, 15 | blocks real money only (g9); sandbox and bank file work | A07 5 |
| b9 | Runs are requested and committed manually; no scheduler requests a run at cut-off | `comp/runs.ts` | 7 | degrades (commission status latency) | A06 2.6, 9 |
| b10 | Notifications: e-mail only delivered; `.eml` file drop; SMS/messaging channels have no sender | `lib/mailer.ts`; `dist/deliver.ts:67` | 5A, 5B, 7 | blocks hosted use (g5: no SMTP) | A08 3.7, 5 |
| b11 | Account recovery: no password reset or change; no MFA reset; no breached-password check | `iam/invitations.ts:144` only writer | 5A, 16 | degrades (support burden, s4) | A03 3.4, 5 |
| b12 | Nightly ledger-integrity checks, balance projection, in-transit ageing: specified in MONEY.md, not built | A07 2.6 | 12, 16 | degrades (needed before real money) | A07 1 |
| b13 | Audit broken-chain alert is an `outbox_event` row only (not a webhook topic), so no human is notified | `aud/verify.ts` | 16 | degrades (s9) | A08 3.1 |
| b14 | History migration reduced scope D-B6-18 (no bank/tax profile, placement, rank history, contacts); product confirmation open | B6 handoff | 2 (compatibility), 16 | none unless legacy data exists (6.1, 6.5) | A08 3.6 |
| b15 | Portal: no PWA manifest or service worker; staff phone notice not found; Stitch SC-23, 36, 40, 45, 47 have no route | greps in A09 5 | 14 | degrades | A09 5 |
| b16 | Retention: no purge for `idempotency_key` or rejected `inbound_event` | A05 2.4, 9 | 16 | none (g10 for the rejected-row growth) | A05 |
| b17 | Per-key market and source scoping on `orders:write` keys absent (API.md 4.3 says it should exist) | `api_key` has no market column | 15, 16 | degrades (s8: one leaked key injects commissionable volume) | A05 3.10 |
| b18 | Bangladesh gate (DEC-20/X-20): policy exists, no code enforces it | greps in A01, A02, A03, A11 | 15 | blocks any Bangladesh market (g7) | A11 4 |
| b19 | Engine scale: AC-S1-2 (2M positions) not met; S-2 end-to-end measured only to 100k | `results/s1-bench.json` | 3, 9 | degrades (expected tenant size unconfirmed; 8.2 AC-S1-2) | A02 9.1 |

### 4(c) Unnecessary or low-value for the new model (candidates to demote or leave dormant; nothing here is a deletion proposal, per section 2 "do not blindly replace")

| # | Item | Why it is low-value for the new model | Handling (PROPOSED DEFAULT (configurable)) | Audit |
|---|---|---|---|---|
| c1 | V1 licence tables (`credit_type`, `fx_rate`, `integrity_signal`, `license_entitlement`, `update_log`) | Not built; licence/self-hosting editions are out of the company's scope | Leave unbuilt; keep 0800-0899 reserved | A01 3.6 |
| c2 | Shopify/WooCommerce connectors | If D-01 is approved, native checkout replaces them; they remain useful as the external-store pilot lane | Keep dormant; pilot lane in T0 (zero migrations) | A05 3.1; `04` section 17 |
| c3 | Overlay CSV import (IMP `kind=overlay`) and `cpl_fact_*` | Designed for tenants without native data | Keep; low priority for a native-data tenant | A05 3.12 |
| c4 | Placement tree, legs, placement width, auto-placement | Unilevel/affiliate structures do not need a second tree | Keep dormant; enrolment placement is optional | A04 6 |
| c5 | Rank ladders and the portal Rank page | Master nav (section 14) has no Rank item; rank is plan data | Keep engine support; move the page under More if no rank plan is active | A09 7; A06 3.5 |
| c6 | Vendor provisioning console and multi-tenant machinery | Needed once to provision the company tenant and for operator support | Keep; no new investment | A03 3.7; A08 3.8 |
| c7 | German portal locale (de) | Assumption: target market is Bangladesh-first per MASTER_PROMPT section 15 (UNVERIFIED which other markets), so the `de` catalogue is not needed for it; mechanism is reusable for `bn` | Keep mechanism; no new `de` work | A09 2.6 |
| c8 | Firebase sign-in variants | Optional sign-in method | Keep; do not extend | A03 3.3 |
| c9 | Parallel-run and opening-balance tooling | Only if legacy members/commissions are loaded (UNVERIFIED that any exist) | Keep; use only through IMP migration kind | A08 3.6 |
| c10 | `site/` page content (rates, ranks, estimator, stats, stories, accreditation claims) | Breaches X-01, X-02, X-10, X-11, and the repo's own claim policy (commits `8a55d7d`, `b2931ad`) | Do not reuse content; keep only the deploy and form patterns | A10 5, 9.1 |
| c11 | Stitch screens for compliance-analyst tasks as member UI | Wrong fit for a mobile-first seller; usable only as admin patterns | Reuse patterns for admin only | A09 2.8 |

### 4(d) Need enhancement (exists, must be extended)

What must be enhanced and why; implementation lives in `04` (section shown), not here.

| # | Item | Enhancement needed | Brief § | Impact | Audit |
|---|---|---|---|---|---|
| d1 | Participant creation | A buyer's contact must be stored inside privacy-request coverage. `par_create_customer` takes no name or contact. `nmp_app` can only merge a participant once; personal fields change only through owner-run SECURITY DEFINER functions (`prv_correct_participant`, `prv_erase_participant`, `par_record_contact_email` 0704; guard body `0504_b5_privacy.sql:147`). A new buyer-contact writer must follow that pattern. Design: `04` V9, 13.2 E2 | 4, 6, 8 | blocks (buyer notices, inquiries) | A04 9.4; `04` V9 |
| d2 | Per-offering commission | Rates per product, service and plan must be plan-version data over named volumes (`pln`), and commission-bearing volume rows must be written only under an approved path. Design: `04` section 7 | 7 | blocks | A06 7.2; `04` V3 |
| d3 | Raw volume route and `product.manage` | `POST /v1/product-volumes` needs only `product.manage`, one person, no SoD, yet its rows are the commission base. `product.manage` gates volume-map writes and held-event retry (A05 2.2, 2.3) and A03 (line 201) calls it a misnomer. Treat as privileged or add SoD (decision D-06) | 7, 15 | blocks (D-06) | A03 2.4, 7; A05 2.2; `04` V3 |
| d4 | Attribution | Keep attribution fixed at ingestion (BR-ATT-02; one `sales_order.attributed_position_id`, `0203_b2_orders.sql:88`); the seller and referrer of each sale must be recorded as a snapshot on the new `sale` record. Design: `04` 4.5, section 18 | 6, 7 | degrades | A04 8; `04` section 18 |
| d5 | Refund path | Refund requests need SoD, and a cumulative cap against the order amount (none exists today). Where the refund window is applied is a design choice: `04` V4, 5.4 | 4, 7, 15 | blocks | A05 3.5, 10.3; `04` V4 |
| d6 | Member earnings | A derived "Earnings & payouts" read over `payee_payable`, in-transit, receivable and settled; blockers from `pay_payee_blockers`. No `/me` balance route exists | 5C, 12 | blocks | A07 3.8-3.9 |
| d7 | Payout cadence | Member payout request as a signal into the existing batch flow; `selection.ts` pays the full payable only. Design: `04` 4.7, section 8 | 12 | blocks (NEEDS COUNSEL Q-2/Q-9) | A07 9.6-9.7 |
| d8 | Member portal home and nav | Home content replaced; nav extended beyond the 5-slot bottom bar; keys live in `portalNavigation()`, `NAV_ICONS`, `nav.*` catalogue (3.2) | 5C, 14 | degrades | A09 6, 9.6 |
| d9 | Notifications | New topics and templates need the `notification.topic` CHECK widened and the IMMUTABLE `notification_template` function replaced (`0501:28`; `04` 13.2 E3), plus an SMTP transport | 4, 7 | blocks (g5) | A08 9.8 |
| d10 | Engine-derived explanation text for member breakdown | BUG-090/092/119 (raw minor units, "known at <us>", engine wording) | 5C, 7 | degrades | A02 4.2; A12 4.4.1 |
| d11 | Portal bundle | BUG-132: statement page 179.3 KB vs 150 KB budget; framework floor about 149 KB; owner decision needed | 14 | blocks T4 (g6) | A09 4 |
| d12 | Public rate limiting and proxy trust | Shared (not in-memory) limiter and a trusted client-IP rule (SEC-BM-5; the static lead service takes the leftmost `X-Forwarded-For`, S-6) before any public route | 4, 5A, 6 | blocks (g4, g5) | A03 9.4; A10 4 |
| d13 | Privacy coverage | Every new personal-data table registered in `prv_personal_data_map()`, erase function and export model; generated coverage test | 15, 16 | blocks (every new table) | A08 3.3, 9.6 |
| d14 | Portal RLS | `participant`, `position`, `relationship`, `customer_servicing`, `sales_order` have no `portal_self` policy (route SQL only); new tables get policies by a generated test; existing tables are not widened (s1) | 9, 16 | blocks | A04 3.7, 9.2; A01 3.7 |
| d15 | Locale | Bangla: ~600-key catalogue, API `SUPPORTED_LOCALES` mirror, mail catalogue, font subset, digit decision (3.2) | 14, 15 | degrades (blocks a Bangla-language launch) | A09 2.6 |
| d16 | Analytics | MRR, ARR, renewals, retention, product-wise revenue, refund rate: new projections; no per-member ranking fields (rpt test regex bans them, `rpt/dashboards.test.ts:220`) | 13 | degrades | A08 7, 8 |
| d17 | Compliance indicators | Subscription retention, refund rate, customer purchase share per product as pure functions; live-data bridge for R1-R5 (b7) | 15 | degrades | A02 9.3 |
| d18 | CI and deploy | Real test job, PR trigger, pre-migration dump, manual approval for structural deploys, pinned images | 16 | blocks (g1, g2) | A10 9.4; A12 10 |
| d19 | Documentation | DATABASE.md under-reports the schema by 38 tables; several briefs stale (Appendix B) | 2 | none | A01 1 |
| d20 | Network performance views | `/portal/team` shows policy-limited names and per-level totals (`gen/downline.ts`, `gen/team-routes.ts`, `features/portal/team.tsx`; setting `genealogy.visibility_policy`). The brief asks for team sales, team commissions and active/inactive members: sales volumes per level are possible; active/inactive and growth need a founder decision because X-01 / BR-HON-01 forbid growth deltas and leaderboards. Detail in `05` | 9 | degrades | A04 3.5, 3.7; A09 7, 8 |

### 4(e) Must be introduced (new capability; detail and sequencing in `04`, `06`; requirement coverage in `02`)

"Blocked by" lists the refusing rule or open decision; none of these is permitted until the founder records the decision in `07` (E-ADR-16). D-01 means the proposed narrow amendment of X-13/X-16 (OPEN: `04` section 14, `07` A.1, A.4).

| # | New capability | Brief § | Blocked by (rule / decision) | Where specified |
|---|---|---|---|---|
| e1 | Catalogue: categories, offerings, versions, publication, price plans (billing models), immutable offering policy versions | 4, 7, 13 | X-13, DEC-01/06 (D-01) | `04` 4.2, 7 (module `cat`, T1) |
| e2 | Checkout and payments: `PaymentGateway` port (sandbox and manual first), checkout session, payment, payment event inbox with unique provider event key, refund request/event, token order page | 4, 12 | X-13, X-16/DEC-13 (D-01); AQ-01 provider eligibility; NEEDS COUNSEL (g9) | `04` 4.3, 9 (module `pmt`, T2) |
| e3 | Sale spine: `sale`, `sale_commission` (estimate/final/clawback rows), reconciliation, `sale_flag`, view `commission_status_v`; allocation job from stored trace | 7, 13 | X-24 (statuses derived); X-01/X-02/BR-HON-01 for any pending display (D-04) | `04` 4.5, 5 (module `sal`, T2/T4) |
| e4 | Public area: Host-resolved tenant (`tenant_domain`, `tenant_by_host`), `(public)` route group, referral links, frozen `attribution_capture`, `inquiry` table, bot protection, SMTP | 4, 5A, 6 | X-16/DEC-13, X-13, DEC-01/06 (D-01); X-17 for member-invite links | `04` 4.6, 11 (module `ref`, T3) |
| e5 | Subscriptions: state machine, event log, scheduler, dunning, renewal sales, renewal reminders | 4, 7 | X-13 (D-01); AQ-01 for collection | `04` 4.4, 6 (module `sub`, T6) |
| e6 | Member sales center and earnings screens; `payout_request` | 5C, 6, 12 | X-03/DEC-03/K-7 (no wallet; NEEDS COUNSEL Q-2/Q-9); D-03/D-04; X-01/BR-HON-01 | `04` 4.7, 15 (T4) |
| e7 | Member join with mailbox proof, agreement acceptance, integrity signals (counsel-gated) | 5A | X-17, X-20 (D-05); NEEDS COUNSEL | `04` T5a/T5b (`06` 5.6, 5.6b) |
| e8 | Services: inquiry to quote to milestone orders | 4, 13 | X-13, X-14 (no workflow builder), D-01 | `04` T7 |
| e9 | Analytics projections (definitions first) | 13 | BR-HON-01 (no per-member ranking fields) | `04` T8 |
| e10 | Marketing resources, learning (completion records), member lead tracker (private to owner) | 8, 10, 11 | X-13 (LMS, CRM pipelines, marketing automation), D-01; `i18n.test.ts` "certificate" scan | `04` T9, T10 |
| e11 | Pure `packages/commerce` evaluator with determinism test (estimates for linear rules only) | 7 | X-11 (no shipped rates) | `04` section 7.4 |
| e12 | Safety gate (T0): range/duplicate CI check on migrations, `pg_dump` and restore drill, preservation script, CI running real suites, security repros, Bangladesh market gate design, generated isolation/export/portal-policy/PRV-coverage tests | 16 | none (prerequisite) | `04` sections 13, 17 |
| e13 | Human-like journey specs (Playwright) for section 18 journeys 1-6: none exist | 18 | none | A09 2.7, 7; A12 7 |
| e14 | Claims/copy scanner for member-authored and public content (no detector exists) | 15 | X-10, X-21 | A06 3.6, 7; A10 9.1 |
| e15 | Bangladesh single-level gate and counsel-confirmed guardrail rows | 15 | X-20/DEC-20; NEEDS COUNSEL (AQ-13) | A11 2.5; `04` section 18 |
| e16 | Access to the product or service after purchase (entitlement or provisioning object). The audits record none (A05 sections 1, 5, 7: "no entitlement") and 1.4 lists "entitlements" as absent | 4, 13 ("product access") | X-13 (D-01) | `04` 4.9; detail in `04`/`05` |
| e17 | Guided onboarding, tooltips, short walkthroughs. Only TOTP enrolment steps exist (`totp-steps.tsx`); no tooltip or walkthrough component | 5B | UI_UX section 0 (illustrations, one primary action per view; scoped exception needed, Appendix A) | `05`; A09 7 |
| e18 | Share UI: copy-link, WhatsApp and Facebook sharing, `navigator.share`, QR, personalised sales landing pages, conversion tracking (`QrCode` and `SecretText` components exist; no share UI, A09 5) | 6 | X-16 (public pages), X-17 (recruiting tools, for member-invite links), UI_UX section 0, CSP (no third-party scripts, A09 9.3) | `05` SC-63; A09 5, 7 |
| e19 | Commerce UI components: product card, plan table, comparison, FAQ, testimonial, gallery, video | 4, 14 | UI_UX section 0 (no imagery); X-10/X-21 for testimonials (earnings claims); CSP `img-src`/`media-src` (A09 9.3) | `05`; A09 7 |
| e20 | Campaign incentives and performance bonuses as an object. None exists: a time-boxed campaign is a plan version scheduled at a period boundary (A06 line 180: "no campaign object"); OPEN-ENG-01 (8.2) | 7 | X-11 (no shipped values); plan governance | `04` 7.2; A06 7 |
| e21 | Service delivery-team assignment and order tracking (assignment as data, no workflow builder) | 4, 13 | X-14 | `04` 3.1 (delivery team), T7 |
| e22 | Member CRM beyond a lead tracker: pipeline stages, follow-up reminders, notes, communication history, customer status (today `/portal/customers` is a read-only list, A04 3.6) | 8 | X-13 (CRM pipelines), D-01 | `04` T9/T10; `05` |
| e23 | Network performance views: active versus inactive members, team sales and commissions (see d20) | 9 | X-01/BR-HON-01 (growth, leaderboards); founder decision | `05`; A09 7 |
| e24 | Permissions and roles for catalogue, services, subscriptions, commissions and delivery. None exists (A03 line 201, section 7). Added by the existing mechanism: `PERMISSIONS` entry, `BASE_ROLES`, a role-update migration and `permissions.test.ts` (A03 section 6); every money-moving permission also added to `SUPPORT_EXCLUDED_PERMISSIONS` (`apps/api/src/modules/support/sessions.ts:19`; s7) | 13, 16 | none | `04` 10.2, 10.3, 13.2 E1 |
| e25 | Order-level fraud signals (volume greater than zero requires amount greater than zero; same-instrument self-purchase; refund-after-commission; subscription churn) and a self-referral rule at join (5.3). Any threshold is PROPOSED DEFAULT (configurable); any legal consequence is NEEDS COUNSEL | 15 | X-10; X-11 (no shipped thresholds) | `04` section 12; A05 10.3 item G |

### 4(f) Must be preserved (data and behaviour)

Data classes are in section 6. Behaviours, each protected by an existing test or mechanism that must stay green:

| # | Behaviour | Mechanism / evidence | Audit |
|---|---|---|---|
| f1 | Committed history replays byte-identically; engine goldens unchanged; `ENGINE_VERSION` unchanged unless proven | `replay()`; 55/55 oracle values; static test TS-67 | A02 3.5, 9.3 |
| f2 | Append-only money and facts (`result_line`, `journal_entry`, `posting`, `order_line`, `order_event`, `run_snapshot`, `audit_event`); nothing overwritten (X-24) | `forbid_mutation`, `ledger_immutable`, `set_once_guard`, grants | A01 3.4 |
| f3 | One committed run per period; second-person commit with step-up; preparer never approver (X-23) | `run_guard`, `approval` CHECK | A06 3.2 |
| f4 | One balanced journal entry per run keyed `run:<id>`; ledger writes only through SQL contracts; lock order ledger before audit | `0404`, `ledger.ts` | A07 3.1 |
| f5 | Exactly-once ingestion and body-drift conflict (409) | `inbound_event`, `sales_order` unique keys | A05 3.7 |
| f6 | Tenant id only from the session; RLS forced; vendor never reads business data | `inTenant`, policies | A03 3.1; A01 3.3 |
| f7 | Money as bigint minor units; no floats; no hard-coded rate, threshold or window (X-11, DEC-14) | `mig.test` no-float; engine static test | A01 3.7; A02 3.5 |
| f8 | Migrations forward-only; applied files 0001-0705 never edited (checksum refusal) | `migrate.ts` | A01 3.1, 3.5 |
| f9 | `/v1` envelope, route paths, permission strings, role names, `/portal/*` paths consumed by web, OpenAPI, isolation fixtures and notification mail links: add, never rename | A03 9.12; A09 9.14 | A03, A09 |
| f10 | Refused-content guards: "wallet" (web test suite, TS-67), TS-53 projection/target/estimate/leaderboard words, "certificate/certified" i18n scan; change only by recorded decision | `refused-content.test.ts`, `team-rank.test.tsx`, `i18n.test.ts` | A09 8; A11 4 |
| f11 | Erasure by pseudonymisation that keeps ledger, runs and replay intact | `prv_erase_participant` | A08 3.3 |
| f12 | Portal low-bandwidth posture (server-rendered, one catalogue per page) | `statement-budget.mjs` | A09 9.1 |

---

## 5 Security and tenancy posture

### 5.1 Strengths (verified; sources A01, A03, A08)

| Control | Mechanism |
|---|---|
| Tenant isolation | `apply_tenant_rls()`: ENABLE + FORCE RLS, policy with realm and `tenant_id = app_tenant_id()`; composite FKs; tests fail on any `tenant_id` table without policy, on any extra policy, on FK without tenant (`mig.test`); isolation suite generated from registered routes (2,534 recorded cases) |
| Runtime role | `nmp_app` NOSUPERUSER NOBYPASSRLS, owns nothing, no DDL; 0001 creates it NOLOGIN if absent (`deploy/db-init.sh` pre-creates it with LOGIN on a fresh volume, A01) and aborts if it is SUPERUSER, BYPASSRLS, CREATEDB or CREATEROLE (`0001_foundation.sql:9-18`) |
| Sessions | opaque token, SHA-256 at rest, DB-side creation and elevation, rotation on assurance change, idle 30 min / absolute 720 min, SameSite=Strict, CSRF header, CSP nonce |
| Credentials | argon2id (12-char minimum), TOTP with replay protection and sealed seeds, persisted lockout under advisory lock, generic errors, dummy verify for unknown users |
| Authorisation | 80 permissions (27 privileged), 11 base roles pinned by migration test, market scope, dual control on privileged grants, `approval` CHECK `approver_id <> preparer_id` |
| Vendor access | no standing access; tenant-approved read-only support sessions, scope-excluded money permissions, dual logging, auto-expiry |
| Integrity | hash-chained audit with daily verification; ledger append-only and balanced; run snapshot hash guard; full export signed Ed25519 |
| Data protection | sealed bank/tax/TOTP/privacy details (AES-256-GCM, AAD-bound); fingerprint HMAC; no bank unmask route; masked contact; step-up unmask with audit |
| API ingress | API keys hashed, scoped, IP allow-listed, rate-limited, rotatable; signed webhooks; SSRF-safe egress with pinned vetted address |
| Idempotency | HTTP key plus natural keys plus unique indexes plus advisory locks |

### 5.2 Weaknesses and constraints that matter for the new model

| # | Weakness | Evidence | Matters because |
|---|---|---|---|
| s1 | Members and staff share one tenant after "company = tenant"; tenant RLS does not separate members. Only new tables can carry RESTRICTIVE `portal_self`/`portal_hidden`; `participant`, `position`, `relationship`, `customer_servicing`, `sales_order` have none (route SQL only); the sweep T-B5-40 is named in a comment but no test containing the id was found | A04 3.7, 9.2; A01 3.7 | A route-SQL bug would leak across distributors. Design: member sale views read the new `sale` table; generated policy test (T1) |
| s2 | Realm is a closed enumeration (DB CHECKs, TS `Realm`, navigation, CSP lists); portal accounts require a `can_earn` participant; one open portal account per participant | A03 9.1-9.2 | No buyer login in this design; token status page instead (revisit T11) |
| s3 | Public surface is minimal and unauthenticated writes are new: in-memory per-process limiter, leftmost XFF in the static lead service, `TRUST_PROXY` dependence, no CAPTCHA, `cache-control: no-store` on every API response | A03 5, 9.4; A10 4 (S-6); A12 SEC-BM-5 | Needed before T3 ships (`04` 16.2) |
| s4 | No password reset, MFA reset or breached-password check | A03 5 | First support burden once users grow |
| s5 | Mail is a file drop; no SMTP, bounce or unsubscribe handling | A08 9.7 | Invitations, reminders, quotation receipts cannot work hosted |
| s6 | Vendor roles undefined: any MFA-verified vendor user may provision tenants and request sessions | A03 5 | Operator hygiene |
| s7 | `SUPPORT_EXCLUDED_PERMISSIONS` is an exclusion list: a new money or write permission not added there is requestable by vendors | A03 9.9 | Every new permission must be added consciously |
| s8 | API keys have no market or source scope; one leaked `orders:write` key can inject commissionable volume tenant-wide | A05 9.10 | Internal producer runs in process with no key (`04` 16.2) |
| s9 | Audit tamper evidence is internal: owner compromise can rewrite and re-hash; tail truncation undetected; alert reaches no human | A08 3.1, 9.4 | NEEDS COUNSEL if evidentiary requirements apply |
| s10 | Audit lock contention: every audited write serialises per tenant; 40P01 hazards | A08 9.3 | Audit state changes, never clicks or ticks |
| s11 | `nmp_app` can only merge a participant once; personal fields change only through owner-run SECURITY DEFINER functions (`prv_correct_participant`, `prv_erase_participant`, `par_record_contact_email` 0704; guard `0504_b5_privacy.sql:147`) | A04 9.4 | A new buyer-contact writer must follow that pattern (d1) |
| s12 | New SECURITY DEFINER writers skip `current_user = 'nmp_app'` guards and must re-implement checks (`mig_apply_batch` precedent) | A01 3.4 item 5 | Public-route functions |
| s13 | Unreviewed security fixes under payouts, portal auth, contact data, privacy, migration (section 8.2) | A12 4.4.2 | Gate for T4 and any real money |
| s14 | Static site and lead service: PII in plain root-owned JSONL, no consent, retention, DSR path; `leads` runs as root; floating base images; Tailwind CDN and hot-linked images with `unsafe-inline` CSP | A10 3.2, 5, 9.4 | Not to be extended; replaced by `inquiry` table |
| s15 | Backups none for `pgdata`, `appdata`, `leadsdata` | A01 5; A10 9.4 | Section 6.3 |
| s16 | Legal posture: all repo legal and tax content is screening grade, secondary sources, single AI author, no counsel or tax adviser engaged (FD-07) | A11 1, 9 | Every legal point below is NEEDS COUNSEL |

### 5.3 Brief section 15 safeguards: present versus absent

Severity is this document's rating, not an audit finding. Any threshold or policy choice here is PROPOSED DEFAULT (configurable); any legal consequence is NEEDS COUNSEL.

| Safeguard (brief 15) | Existing control | Gap | Evidence | Severity |
|---|---|---|---|---|
| Fake sales | six duplicate-protection layers on ingestion (`inbound_event`, `sales_order` unique keys, advisory locks); refund/return/chargeback reversal | no check that volume greater than zero requires amount greater than zero (UNVERIFIED by test); no same-payment-instrument self-purchase check; no run-time wash-trade or velocity detector | A05 3.7, section 7 row 15, 10.3 item G; A06 section 5 | HIGH for a native storefront |
| Self-referral manipulation | `buyer` source credits the buyer's own earliest active position and ignores hints, so no third-party self-credit (`ord/attribution.ts`); duplicate signals (`par/signals.ts`); related-party declarations (`iam/related-parties.ts`) | the same rule credits a member's own purchase to that member by design (retail or personal use); whether own-account purchases earn referral commission is a policy decision, not present; no self-referral check at sign-up; no device or IP velocity limit | A05 3.4; A04 section 9; A03 section 7 | HIGH |
| Duplicate transactions | `Idempotency-Key`, natural keys, unique indexes, advisory locks | none found for ingestion; payment-side duplicates are new (`04` 9.3) | A05 3.7 | LOW today |
| Commission manipulation | second-person commit, three-person plan governance, replay by hash, guardrail predicates `enrolment_only_pay` and `starter_kit_volume` | `product.manage` can change commission-bearing volumes with no SoD (d3); no `guardrail_rule` row ships; no run-time detector | A06 3.1, 3.6, section 9; A05 2.2 | HIGH |
| Referral fraud | duplicate signals and duplicate cases | no referral entity; no fraud signals on referral clicks | A03 section 7; A04 7.1 | MEDIUM (new surface) |
| Unauthorized withdrawals | no member-initiated withdrawal exists; sealed bank details, cooling-off, step-up, SoD batch approval, holds | a member request flow is new (d7); SEC-B4-1 (double pay via result file) is unreviewed (g3) | A07 3.4, 3.7; 8.1 g3 | HIGH before real money |
| Artificial subscription activity | none: no subscription entity; `renewal_failed` refused at ingestion | churn, trial abuse and refund-after-commission detection absent; a renewal order would pay like a first sale | A05 section 7; A06 7.2, section 9 | HIGH once subscriptions exist |
| Recruitment-only commission | predicate `enrolment_only_pay`; X-17/BR-GRD-01 | no rows ship; Bangladesh gate (X-20) not enforced in code | A06 3.6; A11 2.5 | HIGH; NEEDS COUNSEL |
| No guaranteed income; transparent earning disclosure | projection/estimate guards (8.3); no-income-claim rules X-01/X-02/X-10 | disclosure-link slot BR-HON-02 (SC-40) not built; no copy scanner for member-authored content (e14) | A09 7 row 15; A10 9.1 | MEDIUM |
| Clear customer refund policy | refund ingestion with volume reversal | no customer-facing refund-policy surface; no cumulative refund cap (d5) | A05 3.5; A09 7 row 15 | MEDIUM; NEEDS COUNSEL (policy wording) |

New controls required are in 4(e) e25 and `04` section 12.

---

## 6 Data that must be preserved

### 6.1 Is there data to preserve?

No evidence of production member data exists in the repo (staging, synthetic data only: `deploy/README.md`; A01 2.8; A10 3.6). UNVERIFIED whether any live database exists elsewhere. The preserved asset today is the schema, the guards and the behaviour; real rows appear only if the founder loads legacy data (through IMP kind `migration` + `mig_apply_batch` + `led_post_migration_opening` with second-person approval, A08 3.6) or once a pilot tenant runs. The protections below must hold from the first real row.

### 6.2 Data classes, location and protection

| Data | Tables (key columns) | Mutability and protection | Audit |
|---|---|---|---|
| Members | `participant` (`external_ref`, `status` active/merged, `contact` jsonb, `pseudonymised_at`), `participant_type` (flags), `participant_type_assignment`, `user_account` (realm portal) | No DELETE; `nmp_app` can only merge a participant once (active to merged); personal fields change only through owner-run SECURITY DEFINER functions (`prv_correct_participant`, `prv_erase_participant`, `par_record_contact_email`, guard `0504_b5_privacy.sql:147`); one type at a time, effective-dated; types decided by a second person | A01 2.8; A04 2.1 |
| Sponsor and placement | `position` (`position_ref`, `label`), `position_ownership`, `position_status_history`, `relationship` (`kind`, valid_from/to, recorded_at/superseded_at), `path_node` (derived, rebuildable) | `relationship` only `valid_to`/`superseded_at` set once; GN001 cycle, GN002 overlap, GN003 leg; changes via approved case; derived paths never authoritative | A01 2.8; A04 3.3 |
| Customers and servicing | `participant` (customer type), `customer_servicing` | One serviced-by at a time; closed once; reassignment rule on termination | A04 2.1, 3.4 |
| Orders | `sales_order`, `order_line`, `order_event`, `inbound_event`, `late_transaction`, `product_volume_map` | Facts fixed at ingestion; three set-once columns; lines/events insert-only; unique source keys | A05 2.1, 3.7 |
| Commission and run history | `run`, `run_snapshot` (gzip + sha256), `result_line` (trace), `qualification_state`, `run_settlement`, `adjustment_origin`, `restatement` | `result_line`, snapshot, state insert-only; `run` guarded; one committed run per period; replay by hash | A01 2.8; A06 2.2 |
| Ledger and balances | `ledger_account`, `journal_entry` (idempotency key), `posting`; no stored balance column (balance = sum of postings, `led_balance`) | `ledger_immutable` trigger binds owner; deferred balance constraint; origin guard; period close blocks posting | A01 2.8; A07 3.1 |
| Payouts | `payout_batch`, `payout_batch_line`, `payout_instruction`, `sandbox_provider_payment`, `payout_exception`, `payout_hold`, `bank_detail_version` (sealed) | Instructions and payments insert-only; one open batch per market | A07 2.2 |
| Tax | `tax_profile` (sealed id), `tax_line`, `tax_form`, `tax_form_generation` | Insert-only; forms written only by `tax_generate_forms` | A07 3.6 |
| Audit | `audit.audit_event` (seq, prev_hash, hash), `audit.vendor_event` | Insert-only for all roles including owner (trigger); chain verifier | A08 3.1 |
| Approvals, cases, settings | `approval`, `case_file/event/evidence`, `tenant_setting_version`, `plan_version` | Insert-only or forward-only guards | A01 3.4 |

Balance note for section 16 of the brief ("do not remove ... wallet balances"; section 12 asks to "enhance the wallet"): no wallet balances exist; the equivalent is `payee_payable`, `clawback_receivable` and the posting history (A07 C-10). Nothing to migrate into a wallet; by rule nothing may be created (section 4(f), `04` section 8).

### 6.3 How preservation is currently enforced, and what is missing

| Layer | Present | Missing |
|---|---|---|
| In-database immutability and guards | Yes (section 6.2) | Opt-in lists: `INSERT_ONLY_TABLES` does not detect a forgotten table; no test that every state change audits (A01 4) |
| Forward-only migrations with checksums | Yes; no committed migration ever modified (`git log --diff-filter=M` empty, A01 3.5) | In-place edits of unshipped 0600/0604/0606/0701/0702 were accepted practice and left dev/e2e DBs unmigratable (A01 3.5); freeze rule needed |
| Replay and hash checks | Yes | None for new tables |
| Erasure keeps financial integrity | Yes | Customers who are not participants are invisible to PRV (A08 9.6) |
| Backups | None (`deploy/README.md:45`; `deploy.sh` has no dump) | `pg_dump` before migrate, off-host copy, retention and region, restore drill, volume snapshots. NEEDS COUNSEL (Bangladesh and other target-market data location, backup region and retention: no repo question exists; AQ-04/AQ-11 concern India only; BR-DAT-09 is the generic "data stays in the configured region" rule) |
| Rollback | Previous app image only; schema not rolled back | Expand-only migrations so previous image runs on new schema (`04` 13.3) |
| Preservation proof | Proposed in `04` 13.4 (counts + id-hash per protected table, ledger sums, audit head, replay hash, goldens) | Script `scripts/preserve-check` does not exist; must pass before and after every migration and in the restore drill |
| Auto-deploy | Push to `main` auto-migrates staging | Manual approval for structural increments; migration range CI check (runner applies any unapplied number, `migrate.ts:79-89`; 0250 precedent) |

### 6.4 Key relationships (who points at whom)

Read from migrations `0200`-`0203`, `0301`, `0400`, `0401`, `0402` (FK lines cited) and audits A01 2.2, A04 2.1, A05 2.1, A06 2.2, A07 2.2. Every FK below is a composite `(tenant_id, id)` reference unless noted.

| From | To | Cardinality | Enforcement | Cite |
|---|---|---|---|---|
| `participant_type_assignment.participant_id` | `participant` (and `participant_type`) | one open type per participant at a time | FK; EXCLUDE overlap; effective-dated | A04 2.1 |
| `position_ownership.position_id`, `.participant_id` | `position`, `participant` | one owner per position over time | FK; EXCLUDE overlap per position (`0201:79-80`) | A04 2.1 |
| `relationship.parent_position_id`, `.child_position_id` | `position` | sponsor and placement edges, bitemporal | FK (`0201:113-114`); trigger `relationship_guard` (GN001 cycle, GN002 overlap, GN003 leg) | A04 2.1 |
| `path_node` | `relationship` | derived read model | rebuildable; never authoritative | A04 2.1 |
| `customer_servicing.customer_id`, `.servicing_position_id` | `participant`, `position` | one servicer per customer at a time (NULL = company) | FK (`0202:20-21`); EXCLUDE overlap | A04 2.1 |
| `user_account.participant_id` (realm portal) | `participant` | one open portal account per participant | FK; unique index | A04 2.1 |
| `sales_order.buyer_id`, `.buyer_type_id`, `.attributed_position_id`, `.period_id`, `.inbound_event_id` | `participant`, `participant_type`, `position`, `period`, `inbound_event` | many orders per buyer; one attributed position per order | FK (`0203:106-110`); set-once trigger on period, position, source | A05 2.1 |
| `order_line.order_id` | `sales_order` | many lines per order | FK (`0203:133`); unique (order, line_no) | A05 2.1 |
| `order_event.order_id`, `.reverses_event_id` | `sales_order`, `order_event` | refunds and reversals as events | FK (`0203:166-168`); insert-only | A05 2.1 |
| `late_transaction.order_id`, `.order_event_id` | `sales_order`, `order_event` | | FK (`0203:241-242`) | A05 2.1 |
| `order_line.sku` | `product_volume_map.sku` | NONE: SKU is free text; volumes are copied onto the line at ingestion | no FK; `product_volume_map` is effective-dated with an overlap EXCLUDE per (market, sku) | A05 3.3 |
| `run.period_id`, `.plan_version_id`, `.snapshot_id` | `period`, `plan_version`, `run_snapshot` | one committed run per period (`period.committed_run_id`) | FK (`0301:73-76`, `:153`); `run_guard` | A06 2.2 |
| `result_line.run_id`, `.payee_position_id`, `.payee_participant_id` | `run`, `position`, `participant` | many lines per run | FK (`0301`, `result_line`); insert-only; no FK to `sales_order` (inputs are in `trace` jsonb) | A06 2.2 |
| `run_settlement.run_id`, `.payee_participant_id` | `run`, `participant` | one settlement per payee per run | FK (`0401:17-18`) | A07 2.2 |
| `journal_entry.origin_type`, `.origin_id` | `run`, `payout_instruction` or `case` | one entry per run, key `run:<run_id>` | NONE (polymorphic): CHECK `journal_entry_origin`, unique `idempotency_key`, index `journal_entry_origin_idx` (`0400`) | A07 2.2, 3.1 |
| `posting.entry_id`, `.account_id` | `journal_entry`, `ledger_account` | postings sum to zero per entry | FK (`0400:76-77`); deferred balance constraint | A07 3.1 |
| `ledger_account.payee_participant_id` | `participant` | payee accounts | FK (`0400:20`) | A07 2.2 |
| `payout_batch.period_id`, `.provider_config_id` | `period`, `provider_config` | one open batch per market | FK (`0402:130-132`) | A07 2.2 |
| `payout_batch_line.batch_id`, `.participant_id`, `.bank_detail_version_id` | `payout_batch`, `participant`, `bank_detail_version` | one line per payee per batch (PK) | FK (`0402:151-153`); no column links a line to a `run`, `result_line` or `journal_entry` (the amount is the payee's payable at selection) | A07 3.3 |
| `payout_instruction.batch_id`, `.payee_participant_id` | `payout_batch`, `participant` | many attempts per line | FK (`0402:180-183`); insert-only | A07 3.3 |

Chain today: `participant -> position (position_ownership) -> relationship (sponsor, placement) -> path_node`; `participant -> customer_servicing -> position`; `inbound_event -> sales_order -> order_line` and `-> order_event`, with `sales_order.attributed_position_id -> position`; `period -> run -> result_line (payee position and participant) -> journal_entry (origin run, no FK) -> posting -> ledger_account`; `payee_payable balance -> payout_batch_line -> payout_instruction -> sandbox_provider_payment`. The new `sale` and `sale_commission` records (`04` 4.5) would hook into `sales_order` and `result_line` by id and by trace; places with no FK today (SKU, journal origin, batch line to run) are where a new reference must be designed rather than assumed.

### 6.5 Compatibility contract (brief section 2: "existing members, referral relationships, financial records and commission histories")

Applies only if legacy data is ever loaded or a pilot tenant has rows (6.1). Each row is a requirement the transformation must meet; the mechanism that already protects it is cited.

| Asset | Contract | Mechanism and source |
|---|---|---|
| Sponsor relationships | Existing `relationship` rows (`kind = 'sponsor'`) keep their meaning and are the referral tree; no existing row is migrated or rewritten. Referral links and codes (new) only resolve to a `position_ref` | `relationship` bitemporal and closed once; `position.position_ref` is the only sponsor handle (A04 3.3, 3.4) |
| Commission history | Committed `run`, `result_line` and `journal_entry` rows are never rewritten and replay by hash under their own plan version and engine version. Offering-specific rules apply only from a new plan version's effective date, to new sales | `forbid_mutation`, `ledger_immutable`, `replay()`; plan versions boundary-effective (A06 2.2; A07 3.1; A02 3.5) |
| Members and identifiers | `participant` and `position` ids, `external_ref` and `position_ref` do not change; no member row is deleted or renumbered | `participant_guard` (merge once; owner-run functions only for personal fields), unique `external_ref`; migrations forward-only (A01 3.1, 3.5; 6.2) |
| Money history | Balances stay derived from `posting` rows; no stored wallet balance is created and nothing is converted; payout and tax history stay insert-only | `led_balance`; X-03; `04` section 8 (A07 3.1, C-10) |
| Proof | Before and after every migration: counts and id-hash per protected table, ledger sums, audit head, replay hash, goldens (script does not exist yet, 6.3) | `04` 13.4 |

Open question: does a legacy database exist (members, referral relationships, commission history)? Owner: founder. UNVERIFIED (section 8.2).

---

## 7 Verified baseline build and test health (audit A12; what was actually run)

Environment: Linux 6.18 VM, 4 vCPU, 16 GB, 0 swap, Node v22.23.5 (project says 26), pnpm 9.15.4, PostgreSQL 16 Debian cluster (collation `C.UTF-8`, locales `C`/`C.utf8`/`POSIX` only), no Redis, no Docker daemon. HEAD `2a64a51`. Working tree: only `engineering/transformation/` untracked (A12 header).

### 7.1 Observed results (2026-11-30)

| Step | Command | Result | Wall |
|---|---|---|---|
| Install | `pnpm install --frozen-lockfile` | OK, 367 packages added | 3.9 s |
| Typecheck | `pnpm typecheck` (`tsc -b`) | FAIL exit 2, 6 x TS2742 in 4 test-support files (`cpl/test-fixtures.ts`, `mig/test-support.ts`, `ord/test-support.ts`, `pln/test-support.ts`) | 13.4 s |
| Web typecheck | `tsc -p apps/web --noEmit` | OK exit 0 | < 1 min |
| Pure suites | engine + compliance | 21 files / 463 tests pass | 38.5 s |
| Migrations from empty | `pnpm --filter @nmp/db migrate` | 81 applied, head 0705 | 1.4 s |
| DB package | `vitest run packages/db` | 17 files / 342 pass | 28.9 s |
| IAM + ORD | `vitest run .../iam .../ord` | 17 files / 229 pass | 18.3 s |
| Full suite | `scripts/heavy.sh vitest run` on `nmp_test` | 257 files: 253 pass, 4 fail; 5,603 tests: 5,598 pass, 5 fail, 0 skipped (99.91 %) | 5 min 3 s |
| Re-run of failing files | 4 files | same 5 fail (deterministic) | about 10 s |
| Harness | `testing/vitest.config.ts` | 9 pass | 1.3 s |
| Site lead service (A10) | `node --test site/leads/server.test.mjs` | 7 of 7 pass | 0.15 s |

Project's own last record (not re-run): 257 files, 5,602 passed, 0 failed, 168 s on an M4 laptop at 0705 (`MASTER_PROJECT_MEMORY.md` B-MKT).

### 7.2 The five failing tests (no production code path)

| Test | Likely cause (A12 4.2) |
|---|---|
| `apps/api/src/seed.test.ts:45` | `ORDER BY email` is collation-dependent; `C` collation sorts `operator2@` before `operator@`; needs a punctuation-insensitive locale (not available here) |
| `apps/web/src/features/tax/tax.test.tsx:184` and `:209`; `features/views/views.test.tsx:194`; `features/integrations/exports-tab.test.tsx:95` | `expect.any(Blob)` versus jsdom/Node `Blob`; Node 22 versus 26 hypothesis, UNVERIFIED |

Documented flakes under full load (not seen): `gen/cases.test.ts`, `gen/positions.test.ts`; B1 role-matrix `beforeAll` timeout.

### 7.3 Not run (no pass is claimed)

`next build`; Playwright and all browser workflows (W-B*-n); `pnpm seed`; spike suites; `statement-budget.mjs`; Docker image build; deploy scripts; Node 26; locale with punctuation-insensitive collation. TS2742 root cause not established (`public-hoist-pattern`, `node-linker=hoisted`, `tsc -b --force` did not clear it); CI would fail at the `check` job if it reproduces on Node 26 (UNVERIFIED).

### 7.4 CI reality

`.github/workflows/deploy.yml` job `check` runs typecheck only; no test, no Postgres service, no migration check, no PR trigger (push to `main` and manual dispatch). The 5,603-test suite has never run in CI (A10 4; A12 1). Coverage not measured against the 80 % target (UNVERIFIED, A12 7). Reproduction recipe for cloud sessions: A12 section 8.

---

## 8 Known open bugs and security items that gate building on top

Register hygiene: `engineering/BUG_REGISTER.md` leading status words lag the handoffs (BUG-128/129 are closed per `HO-B-MKT` (`engineering/increments/B-MKT/HANDOFF.md`) section 1 and BUG-131/142 are fixed in code per its section 7; BUG-025..030, 045..048, 023 read Open but are verified fixed). Use handoffs plus `git log` over register words (A12 4.4). Gate column uses the increment ids of `04` section 17, as renamed in `06` section 1.2 (T0 split into T0a engineering and T0b decisions; T5 split into T5a join and T5b integrity gates).

### 8.1 Hard gates (resolve or record a decision before the named increment)

Increment ids as renamed in `06` section 1.2 (T0a/T0b, T5a/T5b).

| # | Item | State / evidence | Gates | Gating condition (design and sequencing in `06` T0 and `04`) |
|---|---|---|---|---|
| g1 | No backups, no restore drill, deploy migrates without dump | A01 5; A10 9.4 | Any structural migration (T1 onward), anything real | A verified dump, restore drill and preservation proof exist before any structural migration or real data (`04` 13.3-13.4; `06` T0) |
| g2 | CI runs no tests; 6 TS2742 and 5 environment-dependent failures | A12 sections 1, 4 | T0a exit | CI runs the real suites on PR and `main` and the 11 baseline failures are cleared (`06` T0) |
| g3 | Security fix backlog not re-reviewed: SEC-B4-1 (HIGH, double pay via result file), SEC-B5-1 (HIGH, portal e-mail-code session enrolling own TOTP), SEC-B6-1 (HIGH, cutover period; browser-verified 2026-11-20), SEC-BM-1 (HIGH, one Support agent recorded and invited own address); plus about 25 MEDIUM/LOW recorded "Fixed in tree ... not re-reviewed" (31 ids listed here: SEC-B2-1..5, SEC-B3-3..6/-8, SEC-B4-2..7, SEC-B5-2..6, SEC-B6-2..7, SEC-BM-2..4/-7). Counted separately: SEC-B2-1..5 are recorded as fixed (two "in part") in B2 round 3, commit 203f1c1, yet `MASTER_PROJECT_MEMORY.md` says their repros were not re-run; SEC-BM-3 is "Fixed in part"; SEC-BM-7 is "Fixed 2026-11-20" | "Fixed in tree, not re-reviewed" (TK-B6-20, TK-B5-14); no re-review recorded after 2026-11-20 (A12 4.4.2) | T4 (payouts, portal auth, contact data); before any real money | Repros from `BUG_REGISTER` re-run and an independent review recorded (`06` T0) |
| g4 | SEC-BM-5 / `TRUST_PROXY`: web forwards client `x-forwarded-for` unchanged; IP-keyed limiters depend on it | accepted risk (A03 4) | T3 public surface | Client-IP handling fixed and tested before any public route (`04` 16.2) |
| g5 | In-memory rate limiter, no CAPTCHA, no SMTP | A03 5; A08 9.7 | T3, T5a, T5b, T6 | Shared limiter, mail transport (D-08) and bot protection decided before those increments (`04` 16.2) |
| g6 | BUG-132 portal statement 179.3 KB over 150 KB; framework floor about 149 KB; owner decision pending | A09 4 | T4 | Decision D-07 recorded first (`04` section 14) |
| g7 | X-20 / DEC-20: Bangladesh multi-level not allowed; no code enforces it; no pack; counsel unanswered (AQ-13, AQ-BD-01..06) | A11 2.5, 4 | Any Bangladesh market; T5b | Gate designed in T0 and enforced before a Bangladesh market exists; NEEDS COUNSEL (`04` section 18) |
| g8 | Refused-item reversals not yet recorded: X-13, X-16/DEC-13, DEC-01/06; optional exception to X-02/BR-HON-01 for pending display | A11 8.1 (CF-01..CF-24); `04` D-01..D-16 (section 14) | T1 (D-01), T3 (D-05), T4 (D-03/04); D-10..D-16 by their `04` section 14 "Needed by" (D-12 T1; D-10, D-14, D-16 T2; D-13 T3; D-11, D-15 T4) | Recorded in `07_OPEN_DECISIONS_AND_CONFLICTS` per E-ADR-16 before the named increment |
| g9 | Payment provider eligibility unanswered (AQ-01 launch blocker); payout licensing (Q-2, Q-9) | A07 9.1, 9.12; A11 7.2 | Real money; T11 live adapters | Sandbox only until written provider answers and counsel; NEEDS COUNSEL |
| g10 | Internal producer failure coupling: a refused ingest turns the source `failing`, preflight raises `SYNC_BEHIND` for the whole market and blocks commission runs; rejected redeliveries insert unbounded rows | A05 9 items 1-2 | T2 | Refused internal ingests prevented and alerted before T2 (`04` section 9) |
| g11 | Migration discipline: next free number 0706, V1 reserved 0800-0899 by convention only; runner applies any unapplied number silently | A01 3.6 | T0a | A migration range, duplicate and lower-than-highest check runs in CI before any new migration (D-02; `04` 13.1; `06` T0) |

Cross-references to sections 4(b) and 4(d): b6/b18 and 5.3 are gated by g7; b10 by g5; b8 by g9; d3 by D-06; d11 by g6; d12 by g4 and g5; d18 by g1 and g2.

### 8.2 Open defects and limits that affect the new surfaces (non-blocking unless noted)

| ID | Sev | Area | State | Impact on transformation |
|---|---|---|---|---|
| BUG-131 | MEDIUM | web SC-02 analyst "Withheld" KPI was gated on `can('tax.read')`; `periods/review-page.tsx:87` now reads `(can('tax.read') \|\| can('run.review'))` | code fix per handoff section 7, not browser-checked | run review UI will be extended by commission screens |
| BUG-133 | - | CLOSED: no staff path to give a migrated participant a contact e-mail (was MEDIUM) | register: "Verified fixed 2026-11-20 B-MKT round 3" (SC-09 "Record e-mail" dialog, audit `PARTICIPANT.CONTACT_RECORDED`, invitation sent); `engineering/agent-memory/qa/TEST_RESULTS.md` line 142 agrees; SQL `par_record_contact_email` (0704) | notices depend on a recorded contact e-mail; the path now exists (3.3) |
| BUG-090/092/119/093/095-098 | LOW | engine wording and raw minor units reach UI | open or not browser-rechecked | member commission breakdown text |
| BUG-112 | LOW | portal dates use UTC day (API part) | current state UNVERIFIED (A04 4.2) | member-facing dates |
| BUG-141 | LOW | duplicate `bank_detail.changed` mail | open | payout notices |
| BUG-139/142/128/129/081-083/060 | LOW | CSV wording, German wording, register rows | open or stale | none |
| OPEN-ENG-01 | MEDIUM | `limit.max_per_order`, banked points, readable carry | partly resolved in 0.2.0, rest deferred | campaign incentives and bonuses (section 7 of brief) |
| OI-1 (B3) | MEDIUM | restatement origin carried by two runs gave 500 | CLOSED: `originGates` returns 409 `origins_consumed`, test `comp/restatement.test.ts:107` (A06 1); A12 lists it UNVERIFIED | refund/reversal path |
| OI-6 / `market_period_at` | - | NULL period for multi-calendar markets | open shortcut | one market per currency, one calendar each |
| SEC-B4-7 | LOW | second-approver threshold splitting | sources disagree: closed as D-B5-21 (position lock, `comp/adjustment.ts` comment; A08 4; `MPM` B5 carry-over) versus "open, needs a PLAN decision" (A07 4.2); treat as unreviewed | withdrawals and adjustments |
| SEC-B3-7, SEC-BM-5, SEC-BM-6 | LOW | accepted risks (GET sets review gate; forwarded XFF; payee-declared tax profile) | accepted | keep when adding routes |
| AC-S1-2 / S-1 | HIGH (scale) | 2M positions not met; 1M at 4 GB, 1.5M at 7 GB; whole-tenant snapshot per run; late refund replays whole original period | open (TK-B6-14) | per-sale engine runs forbidden; allocation job post-commit; expected tenant size NEEDS PRODUCT confirmation |
| Dev/e2e DB drift | - | per `HO-B-MKT` section 7 (orchestrator after records, 2026-11-20) nmp_dev, nmp_e2e and nmp_test are at 0705; nmp_test_1/4 state not recorded after 0703 (UNVERIFIED); checksum refusals followed in-place edits of unshipped migrations | not reproducible on a fresh DB (A12) | reset before use; freeze edits |
| Shortcuts with comments | - | balances summed per request; dashboards computed on read; in-memory counters; single-process import gate; no heartbeat in sync health | scale limits | many small transactions from product sales; projections (T8) |
| Not exercised in browser | - | cron full export, `period.closed` webhook, grievance escalation, VoiceOver, SEC-BM fixes, W-B-MKT-0 rest | open | repeatable Playwright run is itself a deliverable (e13) |
| Unregistered site/deploy defects S-1..S-8 | LOW-MED | Caddy routing doc vs live, `/signin` link goes to staff sign-in, unnamed consent checkboxes, no mail sender, leftmost XFF, dead policy links, no volume backups | verified in source, live VPS UNVERIFIED | A10 section 4 |
| Open question: does a legacy database exist (members, referral relationships, commission history)? | - | Owner: founder. No evidence in the repo (6.1) | UNVERIFIED | decides whether the compatibility contract (6.5), IMP kind `migration` and the preservation proof apply to real rows |

### 8.3 Hard-rule enforcement already in code (will fail the test suite on legitimate new copy; not CI today, section 7.4)

| Guard | Fails on | File |
|---|---|---|
| TS-67 web | any non-test file under `apps/web/src` containing "wallet" | `apps/web/src/refused-content.test.ts` |
| TS-53 | `project|potential|could earn|estimate|target|streak|leaderboard|rank(ed) among|wallet` in portal, overview, tax, ledger, payout copy and i18n catalogues | `features/portal/team-rank.test.tsx:160-196`, `features/overview/overview.test.tsx:167-170` |
| i18n release check | `certificate|certified|filed|zertifiziert|bescheinigung` in portal catalogues | `features/portal/i18n/i18n.test.ts` |
| rpt regex | `projection|potential|estimate|target|rank|leader` in dashboard fields | `modules/rpt/dashboards.test.ts:220` |
| TS-67 engine | float math, clock, randomness, the word "tenant", non-sibling imports in `packages/engine/src` | `packages/engine/test/static.test.ts` |
| Boundaries | cross-module imports not through `index.ts` | `apps/api/test/boundaries.test.ts` |

Any deliberate change to these guards needs a recorded decision (E-ADR-16, A09 9.8); `04` section 16.2 lists the planned scoped changes (for example labelling certificates as "completion record").

---

## Appendix A: refused or decided items the brief collides with

Full register with both sides cited: A11 section 8.1 (CF-01..CF-24) and section 7.3 (OD-01..OD-03); decisions in `07_OPEN_DECISIONS_AND_CONFLICTS`. Summary only.

| Rule (source `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md`) | Brief section | Treatment in `04` | Nature (A11) |
|---|---|---|---|
| X-13 / DEC-01 / DEC-06: no storefront, LMS, CRM pipelines, marketing automation | 4, 6, 8, 10, 11 | Proposed narrow amendment D-01 (OPEN; X-13/X-16 stay in force until the founder records it per E-ADR-16) | HARD |
| X-16 / DEC-13: no customer accounts; two public pages only | 4, 5A, 6 | Proposed narrow amendment D-01 (OPEN; X-13/X-16 stay in force until the founder records it per E-ADR-16) for public pages and guest checkout; no buyer login (token page) | HARD (DEC-13 Proposed) |
| X-03 / DEC-03 / K-7 / BR-LED-03: no wallet, stored value, held funds | 5C, 12, 14 | Kept. "Earnings & payouts", derived read, `payout_request` signal | HARD (DEC-03 Provisional; counsel Q-2/Q-9) |
| X-01 / BR-HON-01 / X-02 / DEC-05: no projections, no recruit leaderboards, earnings only from real payouts | 5C, 9, 13 | Kept; optional "calculated, not final" display is a setting default off (D-04) | HARD (K-4: only founder relaxes) |
| X-11 / DEC-14: no shipped rates, thresholds, windows | 19.15 | Kept; defaults only as documents/labelled fixtures | HARD |
| X-17 / BR-GRD-01: no recruiting tools; recruit-only pay blocked where market bans | 5A, 9, 15 | Member-invite links OFF by default; guardrail rows counsel-gated | CONDITIONAL; NEEDS COUNSEL |
| X-20 / DEC-20: no Bangladesh multi-level plan | 15 | Gate designed in T0; single-level only pending AQ-BD-01 | LAW + HARD; NEEDS COUNSEL |
| X-23, X-24, X-04: preparer never approver; nothing overwritten; never debit a payee | 7, 12 | Kept; statuses derived; Approved/Paid not transaction-time | HARD |
| X-14: no workflow builder | 3, 13 | Fixed flows; delivery assignment as data | HARD |
| X-10, X-21: indicators not verdicts; do not market income outcomes | 15, 20 | Copy scanner (e14) | HARD |
| UI_UX section 0 (`engineering/context/UI_UX.md`): no imagery, gradients, illustrations, urgency styling on work screens (A09 section 8) | 4, 6, 14 (product images, conversion-focused pages, illustrated onboarding 5B) | HARD for work screens. PROPOSED DEFAULT (configurable): apply only to staff and portal work screens; the marketplace group gets same-origin images; needs a recorded DEC (CSP `img-src` and `lib/csp.test.ts` change with a threat note) | HARD |

## Appendix B: contradictions and stale statements across sources (do not rely on the stale side)

| # | Stale or conflicting statement | Verified state | Source |
|---|---|---|---|
| B1 | B3 handoff/PLAN D-B3-12: "no ledger posting at commit" | `comp/commit.ts` `applyCommit` calls `led_post_run` and `notify_run_statements` in the commit transaction | A06 1 |
| B2 | `MPM`/B3 OI-1 open | Closed (409 `origins_consumed`, test `comp/restatement.test.ts:107`) | A06 1 vs A12 4.4.1 |
| B3 | `BUG_REGISTER` BUG-128/129/131/142 read Open | BUG-128/129 closed per `HO-B-MKT` section 1; BUG-131/142 fixed in code per section 7 | A12 4.4 |
| B4 | `engineering/context/DATABASE.md` as the schema | Original 75-table brief; under-reports by 38 tables; PKs are `gen_random_uuid()`, not UUID v7 | A01 1 |
| B5 | `MONEY.md`: balance projection table, `claw:` keys, 10 account types, bKash disbursement | No projection table; netting inside `led_post_run`; 11 account types (`migration_clearing`, 0604); payee schemes iban or local | A07 1 |
| B6 | `TECHNICAL_DEBT_REGISTER` TD-04 "no CI pipeline" | A pipeline exists; it runs typecheck only | A12 4.4; A10 1 |
| B7 | `lib/outbox.ts` comment "nothing delivers externally" | Delivered since B1 by `int/dispatch.ts` | A08 1 |
| B8 | `API.md`: idempotency conflict 409 `IDEMPOTENCY_CONFLICT`; key market scope; import 202 async | Build: 422 `IDEMPOTENCY_KEY_REUSED`; no key market scope; import synchronous 201 | A05 3.2, 3.10, 3.12 |
| B9 | `X-02` text (earnings only from real payouts) versus `BR-HON-02` (link published disclosure); DEC-05 Provisional versus K-4 "Adopted" | Docs inconsistent; engineering treats both as hard | A07 C-4; A11 8.2 |
| B10 | Node 26 in docs/CI versus Node 22.23.5 in audit container | Four `Blob` failures and TS2742 may depend on it; UNVERIFIED | A12 4.1 |
| B11 | A02, A03, A06-A09 say no tests were run / no `node_modules` | A12 ran install, typecheck, migrations and the suite; A12 is the only run evidence | A12 |
| B12 | `deploy/README.md` Caddy block routes only `/` of network.phoyev.com to the static site; `site/Caddyfile` expects sub-pages and `/api/lead` | Live shared Caddy UNVERIFIED | A10 4 (S-1) |
| B13 | 113 app tables (schema) versus about 95 public tables in the full-export model | Export model excludes credentials, sessions, outbox, idempotency, path cache | A01 1; A08 3.5 |

## Appendix C: evidence key

All files under `engineering/transformation/audit/` (audit date 2026-11-30).

| Key | File | Scope |
|---|---|---|
| A01 | `01_db_schema_and_migrations.md` | `packages/db`, schema, RLS, migration discipline |
| A02 | `02_engine_and_compliance_packages.md` | engine, compliance, per-transaction analysis |
| A03 | `03_iam_tenancy_security.md` | realms, sessions, permissions, public join/buyer/public-page assessments |
| A04 | `04_participants_genealogy_portal_crm.md` | par, gen, crm, dist, portal |
| A05 | `05_orders_imports_integrations.md` | ord, imp, int, native-checkout emission contract (section 10) |
| A06 | `06_plans_runs_commissions_guardrails.md` | pln, comp, cpl, status mapping, per-offering options |
| A07 | `07_ledger_payouts_tax_wallet.md` | led, pay, tax, wallet view, withdrawals |
| A08 | `08_cases_privacy_reports_migration_audit.md` | cas, prv, rpt, mig, aud, ops, jobs, mail |
| A09 | `09_web_app_ui_system.md` | apps/web, design system, i18n |
| A10 | `10_marketing_sites_deploy_ci.md` | `site/`, lead service, deploy, CI |
| A11 | `11_docs_constraints_and_conflicts.md` | X-01..X-24, BR rules, Bangladesh research facts, conflict register |
| A12 | `12_baseline_health_and_known_issues.md` | executed baseline, open registers |

Other inputs read: `MASTER_PROMPT.md`, `04_ARCHITECTURE_AND_DATA_MODEL.md`, `engineering/PROJECT_ENGINEERING_CONTEXT.md`, `engineering/MASTER_PROJECT_MEMORY.md`.
