# 00 README: entry point for the Digital Network Product & Services transformation

Date: 2026-11-30. Branch: `claude/great-maxwell-qfh04p` (HEAD `2a64a51`). Status: **Draft for founder review. Nothing is decided, built, committed or deployed.**

Read this file first. It summarises documents 01 to 07 and `audit/01..12`; it adds no new evidence. Every number below is copied from the file named next to it. Labels used everywhere: PROPOSED DEFAULT (configurable) = my business-rule proposal, no value ships in code (X-11, DEC-14); NEEDS COUNSEL = legal, tax or regulatory point that no repo document settles; UNVERIFIED = not confirmed in the repo. All legal content in the repo is screening grade (secondary sources, single AI author, no counsel or tax adviser engaged; `07` 0.1, FD-04, FD-05, FD-07).

---

## 1 Executive summary (plain language)

### 1.1 What the platform is today

- A mature, multi-tenant **compensation and compliance back end** sold to a direct-selling company (`01` §1.1; `engineering/PROJECT_ENGINEERING_CONTEXT.md`). Pnpm monorepo: `apps/api` (Fastify), `apps/web` (Next.js), `packages/{db,engine,compliance,spike}` (`01` §2).
- Strong, audited parts: tenant isolation by Postgres row-level security; three login realms (company staff, platform operators, distributors); sponsor and placement network with database-enforced no-cycle rules; exactly-once order ingestion; a deterministic commission engine with period runs, second-person commit and replay; an append-only double-entry ledger; payout batches with separation of duties; privacy requests, hash-chained audit, a distributor portal in English and German (`01` §1.3; `audit/02..09`).
- Size: 81 migrations (head `0705_bmkt_ledger_withheld_tenant.sql`), 257 test files, 5,603 tests (`audit/12` §1, §4.1).
- Only a **staging** stack with synthetic data exists. No real money has ever moved through it (`01` §1.1; `audit/10`; `audit/07` §1). Whether any real legacy members or balances exist is UNVERIFIED (`01` §8.2; `07` D-T-28).

### 1.2 What it is not (verified absences, `01` §1.4)

| Absent today | Consequence for the brief |
|---|---|
| Product and service catalogue, price plans, subscriptions, quotations, invoices | Brief §3, §4 start from zero. A "product" is only a free-text SKU in `product_volume_map` |
| Checkout, payment collection, customer accounts | Brief §4, §6 Journey 2 and 4 start from zero. Orders arrive only from an external store by API key or Shopify/WooCommerce webhook |
| Public pages in the app, public registration, `/join/<code>`, referral links | Brief §5A, §6, Journey 1 start from zero |
| Member CRM, learning centre, resource centre | Brief §8, §10, §11 start from zero |
| Per-offering commission policy, recurring-commission rules | Brief §7 "critical" requirement has no foundation yet |
| Per-sale commission record or status | Commission exists only as lines of a committed period run |
| Member withdrawal request, member balance view | Payouts are staff-prepared batches |
| Backups, restore drill, CI that runs tests, SMTP mail, forgot-password, Bengali locale | Safety and onboarding gaps (`01` §1.4, §8.1) |

Brief coverage (`02` §2, counted from the matrix): 305 requirement bullets; 36 EXISTS, 96 PARTIAL, 73 ABSENT, 100 CONFLICTS-WITH-EXISTING-RULE; 88 % not yet EXISTS. The 100 conflicts sit mostly in brief §3, §4, §10, §11 and are gated by one founder decision (D-01).

### 1.3 Chosen approach (`04` §1.1, "Option S")

- The company becomes **one tenant of its own platform**. New commerce modules (`cat` catalogue, `pmt` payments, `sal` sales, `ref` referral and public area, `sub` subscriptions, `lead`, `lrn`, `res`) are added as **additive tables in migrations 0900-0999** behind module facades. No existing table is altered (`04` §1.2, §13).
- Every sale enters through the **unchanged order-ingestion facade** (`ord` `receive()`); commission truth stays the audited period run with second-person commit and one ledger entry per run. **Zero engine, ledger or money-path CHECK changes** in T0 to T10 (`04` §1.1; `06` §1).
- Per-offering commission behaviour = plan-version rates (three-person governance) plus an immutable, content-hashed `offering_policy_version` for eligibility, recurring caps and refund rules (`04` §7).
- Money is **sandbox and manual-transfer only** until a payment provider confirms eligibility in writing and counsel clears (AQ-01; `04` §9.2). No live gateway is scheduled (T11a is conditional).
- The brief's wording is bent where the repo's rules refuse it (`02` §2.2; `06` §3.1): no "wallet" (relabelled "Earnings & payouts", derived from the ledger); Approved and Paid are period events, not per-transaction; guest checkout and a token order page instead of customer login; completion records instead of certificates; join links ship OFF per market until counsel clears. None of these deviations is accepted by the founder yet.
- Rejected alternatives: new engine primitive `pay.accrued` and a second calculation lane (not designed); native checkout last (R) is kept only as a safe sub-choice (`04` §1.2). The scores behind the choice are my judgement and S and R are "within noise" (`04` §1.2).

### 1.4 What stays, what changes

| Stays unchanged (`04` §2, §3; `01` §6) | Changes or is added |
|---|---|
| Engine `ENGINE_VERSION 0.2.0`, plan versions, period runs, commit, replay, restatement, clawback to receivable | New catalogue, checkout, sales, public area, referral links, subscriptions, services/quotes, lead tracker, resources, learning (new tables 0900-0999; about 70 to 90 new migration files across increments, `06` §2.3) |
| Append-only ledger (`run:<run_id>` entries), payout batches, tax withholding, bank-detail controls | New derived views: `commission_status_v`, member "Earnings & payouts", `payout_request` signal queue (no amount) |
| Tenancy, RLS, realms, MFA, step-up, dual control, hash-chained audit, privacy (PRV) | Public (unauthenticated) surface with its own threat model, limiter and bot control (`04` §11, §16) |
| Participants, sponsor and placement history, customer servicing, orders and refunds | Member navigation per brief §14, server-driven; sell, my customers, network list first and tree second (`05`) |
| All existing members, referral relationships, wallet-equivalent balances, commission histories (compatibility contract `01` §6.5; preservation proof `04` §13.4) | Hard-rule guards (wallet word, certificate wording, projection words) stay; copy is rewritten, tests are weakened only by a recorded decision (E-ADR-16) |
| Never-build rules X-03, X-04, X-05, X-06, X-10, X-11, X-14, X-15, X-17, X-20, X-22, X-23, X-24 (KEEP, `07` A.1) | Rules X-13, DEC-01, DEC-06, X-16, DEC-13 are proposed for a **narrow amendment** (D-01); X-02 optional exception (D-04) |

### 1.5 Biggest risks (`02` §8, `01` §8, `06` §17; likelihood and impact are my judgement, not measured)

| # | Risk | Evidence | Handling |
|---|---|---|---|
| 1 | The brief reverses refused rules; building before D-01 is recorded contradicts the decision log, and copy guards will fail the build on legitimate new wording | `02` §8 #1; E-ADR-16; `01` §8.3 | Nothing is coded before D-01 and D-02 are recorded (`06` §3 row 3) |
| 2 | **Bangladesh legality** (brief §15): repo rules refuse multi-level pay there (X-20, DEC-20); the market gate is designed but not in code (grep finds no "bangladesh" in `apps` or `packages`; `07` A.1 X-20 row); whether selling software and services through a referral network counts as MLM is unresearched (BD-22). NEEDS COUNSEL | `02` §8 #2 | Single-level or direct families only for a Bangladesh market; gate built in T0, enforced before any such market exists |
| 3 | No payment provider has confirmed eligibility (AQ-01); secondary sources say several prohibit MLM-related collection. NEEDS COUNSEL | `02` §8 #3; `04` §9.2 | Sandbox and manual collectors only; no real payment ships without T11a |
| 4 | Expectation gap: the brief shows commission at purchase and per-request withdrawal; the system approves per period with two people and pays in batches. Per-order allocation depends on an unrun spike (V7) | `02` §8 #4; `04` §5.1, §18 | Founder acceptance A1, A2, A6; T0 trace spike; fall back to period-level lines |
| 5 | Unsafe baseline: no backups, deploy migrates on every push to `main`, CI runs typecheck only, 6 TS2742 errors, 5 failing tests here | `01` §8.1 g1, g2; `audit/12` §4 | T0 exits (section 4.3 below) |
| 6 | Unreviewed security fixes: four HIGH (SEC-B4-1 double pay via result file, SEC-B5-1 portal session enrolling own TOTP, SEC-B6-1, SEC-BM-1) plus about 25 MEDIUM/LOW "fixed in tree, not re-reviewed" sit under the payout and portal-auth paths T4 extends | `01` §8.1 g3 | T0 re-review (TK-B6-20) before T4 and before any real money |
| 7 | Public surface inverts the threat model: in-memory limiter, client `X-Forwarded-For` forwarded unchanged (SEC-BM-5), no bot protection, no SMTP, no forgot-password | `02` §8 #6; `01` §8.1 g4, g5 | SEC-BM-5 closed in T0; Postgres limiter, honeypot, SMTP in T3 |
| 8 | No counsel or tax adviser engaged; lead times have no duration in the repo (UNVERIFIED) | `06` §4.3; `07` D-T-17 | Engage at T0 start; T0 to T4 and T6 to T9 are built sandbox-only so they do not wait for counsel |
| 9 | Delivery sizes are judgement from past increments, unvalidated | `06` §2; `04` §17 | Treat all dates as unvalidated until T1 is measured |

### 1.6 Recommended first increment: T0 "Gate and hygiene" (`06` §4.4, §5.1)

- T0 builds **no feature and no money path**. Reasons (each verified): CI does not run the 5,603 tests; the baseline is not green; there is no backup or restore drill; unreviewed HIGH security fixes sit under paths T4 modifies; the client-IP weakness sits under the future public surface; one experiment (the trace spike, `04` V7) can still change the design.
- **T0a (engineering, starts at once):** CI that runs the real suites, fix 6 TS2742 and 5 failing tests without relaxing assertions, migration range and order check, `pg_dump` plus restore drill, preservation proof, security re-review, SEC-BM-5, trace spike, Bangladesh-gate design, Playwright harness. Needs only the founder go and D-02 (`07` D.1).
- **T0b (decisions, in parallel):** record D-01, D-06 and the other `07` D.2 items; open the counsel list. Must finish before T1.
- Then T1 (catalogue and policy; no money, no public surface), T2 (sale spine, sandbox payments), T3 (public area and referral), T4 (member sales, earnings, payouts), RC gate. Order: T0, T1 (with T9a), T2, T3, then T4 and T5a side by side, T6, T7, T8, T5b when counsel clears, T9b, T10, RC (`06` §4.2).
- Size (judgement): about 9.1 B-units for T0-T10 plus 0.3 for RC; first slice critical path about 69 h typical orchestrated run time (about 30 h low, 206 h high), excluding decision and counsel lead time (`06` §4.5; `04` §17). One B-unit = one B3/B5-size increment.

---

## 2 Document map

### 2.1 `engineering/transformation/`

| File | One line |
|---|---|
| `00_README.md` | This file: entry point, decisions, honest status, next step |
| `MASTER_PROMPT.md` | The founder's brief of 2026-11-30, §1-§20, saved as the requirements source (committed in `2a64a51`); not edited |
| `01_PLATFORM_AUDIT.md` | What the platform is and is not, architecture, subsystem maturity, the six brief-§2 questions, security, data to preserve, baseline health, gating bugs; Appendix A refused items, B stale sources |
| `02_GAP_ANALYSIS_AND_REQUIREMENT_COVERAGE.md` | Every brief bullet (305) mapped EXISTS / PARTIAL / ABSENT / CONFLICTS; navigation map; KEEP / MODIFY / REMOVE matrix; decision and counsel index; gaps G1-G16, acceptance items A1-A24; top 10 risks |
| `03_BUSINESS_MODEL_COMMISSIONS_AND_COMPLIANCE.md` | Product and service taxonomy, commission policy catalogue and lifecycle, illustrative worked examples (not defaults), integrity controls, earnings-claim rules, refund policy object, Bangladesh and other-market checklist, counsel document list, missing business rules BM-01..BM-41 with proposed defaults |
| `04_ARCHITECTURE_AND_DATA_MODEL.md` | Chosen architecture (Option S) and rationale, bounded contexts, new tables, sale-to-commission flow, subscription state machine, per-offering policy model, no-wallet decision, payment abstraction and idempotency, permissions, public area threat model, fraud controls, migration plan 0900-0999, decisions D-01..D-16, API outline, increment sequence |
| `05_UX_AND_INFORMATION_ARCHITECTURE.md` | Personas, navigation, design-system reuse, screen inventory (SC-48..SC-104), text wireframes, mobile rules, onboarding script, list-first network view, accessibility, performance budgets, optional Bengali, copy and claims rules, journeys mapped to screens, UX decisions UX-D-01..24 |
| `06_ROADMAP_TEST_STRATEGY_AND_ROLLOUT.md` | Brief §17 phases mapped to increments T0-T11 and RC, dependencies and critical path, increment cards, environment prerequisites, test strategy, the six §18 journeys as browser workflows, security review, performance, mobile matrix, data safety, release and feature flags, definition of done |
| `07_OPEN_DECISIONS_AND_CONFLICTS.md` | Conflict register brief vs repo rules (CF-01..CF-35), decision register D-01..D-16 and D-T-01..D-T-37 with proposed defaults, owners and blocked increments, assumptions, minimal decision set before T0 and T1 (Part D), unverified items |

### 2.2 `engineering/transformation/audit/` (evidence base, read-only; only `12` executed code)

| File | One line |
|---|---|
| `audit/01_db_schema_and_migrations.md` | Schema, RLS, immutability, migration runner (`packages/db`) |
| `audit/02_engine_and_compliance_packages.md` | Commission engine and compliance packages, determinism, scale limits |
| `audit/03_iam_tenancy_security.md` | Realms, sessions, MFA, step-up, dual control, tenancy, security risks |
| `audit/04_participants_genealogy_portal_crm.md` | Participants, sponsor/placement tree, distributor portal, customer servicing |
| `audit/05_orders_imports_integrations.md` | Order and event ingestion, imports, Shopify/WooCommerce connectors, outbound topics |
| `audit/06_plans_runs_commissions_guardrails.md` | Plans, runs, commit, restatement, clawback, compliance guardrails |
| `audit/07_ledger_payouts_tax_wallet.md` | Ledger, payout batches, tax withholding, why "wallet" is refused |
| `audit/08_cases_privacy_reports_migration_audit.md` | Cases, privacy requests, reports, history migration, audit chain, ops, mailer |
| `audit/09_web_app_ui_system.md` | Web app, portal, design system, i18n, size budgets, refused-copy tests |
| `audit/10_marketing_sites_deploy_ci.md` | Static marketing sites, lead file, deploy scripts, CI, staging stack |
| `audit/11_docs_constraints_and_conflicts.md` | Repo rules (X-01..X-24, BR-*, DEC-*, E-ADR-*), Bangladesh research facts BD-01..22, conflicts with the brief |
| `audit/12_baseline_health_and_known_issues.md` | Build and test run in a clean container, reproduction recipe, failing tests, open bugs and security items |

Other repo files these documents rely on (not written by this program): `engineering/PROJECT_ENGINEERING_CONTEXT.md`, `engineering/MASTER_PROJECT_MEMORY.md`, `engineering/ARCHITECTURE_DECISION_LOG.md`, `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md`, `engineering/BUG_REGISTER.md`.

---

## 3 The 10 decisions the founder must make first

IDs and recommendations are copied from `07` (A.4 for D-nn; Part B for D-T-nn; Part D for the ordering). Every recommended answer is a PROPOSED DEFAULT (configurable); legality remains NEEDS COUNSEL. Recorded means one signed row in `engineering/ARCHITECTURE_DECISION_LOG.md` (next free number E-ADR-51; UNVERIFIED that no other branch claims it; `07` 0.4).

| # | ID (from 07) | Decision | Recommended answer (`07`) | Needed by |
|---|---|---|---|---|
| 1 | **D-02** (with the T0 scope acknowledgement, `07` D.1 item 1) | Migration range 0900-0999 with a CI range, duplicate and order check and a freeze rule (a merged migration is immutable; review fixes are new files). Also acknowledge T0 = "gate and hygiene; no feature, no push, no deploy" | Accept 0900-0999 and the freeze rule. `migrate.ts` rejects duplicate versions but not out-of-range or lower-than-highest numbers, so the CI check is still needed | T0 start (T0a needs only this and the go) |
| 2 | **D-01** | Reverse X-13, DEC-01, DEC-06 and X-16 / DEC-13 **narrowly**: native catalogue and public product pages with hosted-redirect checkout (no card data), member lead tracker with a closed stage list (no scoring), learning completion records, resource library, guest checkout and token order page. Inventory, marketing automation, GL, social monitoring stay refused | Record one E-ADR row naming each X number and the narrowed scope; relabel DEC-13 "Amended: no customer accounts, token page and guest checkout only" | T1 (nothing coded before it) |
| 3 | **D-T-01** | Tenancy model: is the company one tenant of its own platform? | (a) one tenant, vendor realm separate, one brand host, one market per currency (also resolves OD-02) | T1 (T0 if the pilot lane D-09a = yes) |
| 4 | **D-T-02** | Named humans: three distinct people for plan versions (`plan.edit` submit, `plan.approve` compliance approver, `plan.activate` finance scheduler) plus distinct commit and payout approvers, all MFA-enrolled; two vendor-realm users separate from them. With two humans no plan version can be activated | (a) at least three company staff plus distinct commit and payout approvers, no shared accounts, founder holds at most one side of any pair; record names and permissions before T1 publishes anything | T1 |
| 5 | **D-T-03** | Launch market, legal entity, currency, brand | Design for Bangladesh as brief §15 states (BDT), direct/single-level only per CF-02, no multi-level plan version in that market; India not started; brand and host chosen with D-05 | T0 gate design; T1 market row |
| 6 | **D-06** | Separation of duties on `POST /v1/product-volumes` (`apps/api/src/modules/ord/routes.ts:109`, permission `product.manage` only): today one person can change commissionable volume | Add SoD in T1, or document `product.manage` as a two-person privileged grant; commission-bearing rows written only by `cat` | T1 |
| 7 | **D-T-06** | Commission base (net of tax and discount, gross, or net of provider fees) | (a) net of tax and discount, before provider fees; tax shown separately; no coupons in v1; no FX; pass-through ad spend outside the commissionable price. Owner: tax adviser, founder, finance | T1 volume derivation |
| 8 | **D-T-07** (with D-T-05 and items N-02, N-03, N-04, N-06) | Recurring-commission duration, renewal rate, pinned vs in-force policy, refund and cancellation block of the policy | (a) recurring OFF; if enabled, both a cycle cap and a month cap mandatory, values unset in code; subscription keeps the policy pinned at creation. Note: `04` §4.3 and §7.4 currently implement the other option (version in force at renewal) and must be edited to match. Legality NEEDS COUNSEL (C-07). Must be decided before T1 freezes the policy content schema (a later field = content v2) | T1 schema; T6 |
| 9 | **D-T-17** (with D-09) | Engage launch-market counsel (Bangladeshi if D-T-03 stays Bangladesh), a tax adviser, and commission the independent review of the single-AI documents (FD-07) | (a) engage at T0 start with all work packages (`07` B.11), because durations are UNVERIFIED. Until opinions arrive: no real money, no public Bangladesh pages, no multi-level rule | T0 start (parallel); gates GL-01..GL-13 |
| 10 | **D-T-29** (with D-T-28 and D-09a) | Production topology and release control; whether any legacy data exists; whether to run the external-store pilot lane | Staging with synthetic data only until backup and restore drill, preservation proof, region decision (D-T-20), real CI and manual approval for migrations at or above 0900 exist; no push or deploy without the founder. D-T-28: state whether real legacy members, sponsor tree or balances exist (UNVERIFIED today; if yes, the preservation scope and migration plan are needed before T1). D-09a: run the pilot lane only if the company already has a store | T0 exit; T1 (T1 deploys only to staging) |

Also required before T1 starts (`07` D.2, not in the ten): D-T-23 (who may sell what; set eligibility per offering; decide the `asset` table placement and `media` schema), D-T-25 (all new strings go through the catalogues from T1; Bengali timing), D-T-30 architect follow-ups that change migrations 0900-0929 (asset table, undefined `inquiry.read`, `inquiry.manage`, `quote.manage`). Needed later (not before T1): D-03, D-04, D-05, D-07, D-08 and D-10..D-16 per the "Needed by" column of `07` A.4 and A.4a; D-T-33 and D-T-34 before T5a; counsel opinions before any real money or real member data.

---

## 4 Honest status

### 4.1 Implemented

**Nothing.** No feature code, migration, test or configuration of the transformation exists. `git status` at the start of this task: `engineering/transformation/01..07` and `engineering/transformation/audit/` are untracked (uncommitted); only `MASTER_PROMPT.md` is committed (HEAD `2a64a51`). No decision of `07` is recorded in `ARCHITECTURE_DECISION_LOG.md` (the highest existing row is E-ADR-50, `07` 0.4). Documents 01-07 were written by reading and grep; I did not re-run any command to write this file.

### 4.2 Verified by running code (all from `audit/12`, executed 2026-11-30 in a clean cloud container: Node v22.23.5, pnpm 9.15.4, PostgreSQL 16; docs and CI say Node 26)

| Step | Result | Wall |
|---|---|---|
| `pnpm install --frozen-lockfile` | OK, +367 packages | 3.9 s |
| `pnpm typecheck` (`tsc -b`) | **FAIL**, exit 2, 6 x TS2742, all in test-support files (`cpl/test-fixtures.ts` x3, `mig/test-support.ts:152`, `ord/test-support.ts:104`, `pln/test-support.ts:217`); root cause not established (Node 22 vs 26 is a hypothesis, UNVERIFIED) | 13.4 s |
| `pnpm exec tsc -p apps/web --noEmit` | OK | under 1 min |
| `vitest run packages/engine packages/compliance` | 21 files, 463 tests pass | 38.5 s |
| Migrate empty DB to head | 81 files applied, head 0705, idempotent | 1.4 s |
| `vitest run packages/db` | 17 files, 342 pass | 28.9 s |
| `vitest run` iam + ord modules | 17 files, 229 pass | 18.3 s |
| **Full suite** | 257 files (253 pass, 4 fail); 5,603 tests: **5,598 pass, 5 fail**, 0 skipped | 5 min 3 s |
| Harness `testing/vitest.config.ts` | 9 pass | 1.3 s |

The 5 failures are deterministic here and environment-dependent as far as observed: `apps/api/src/seed.test.ts:45` (`ORDER BY email` depends on collation; only `C`/`C.utf8` available), and four `expect.any(Blob)` assertions in `tax.test.tsx:184`, `:209`, `views.test.tsx:194`, `exports-tab.test.tsx:95` (jsdom vs Node `Blob`; cause UNVERIFIED). Project's own last record: 5,602 passed, 0 failed (`HO-B-MKT`, per `audit/12` §1).

Also run in the audit set: one 7-test Node suite in `audit/10` (`01` intro). Nothing else was executed.

**Not run:** `next build`, any browser or Playwright workflow, `pnpm seed`, spike suites, bundle-budget script, Docker build, deploy scripts (`audit/12` §4.1). No pass is claimed for any of them. CI (`.github/workflows/deploy.yml`, job `check`) runs only the two typechecks and deploys on push to `main`.

### 4.3 Analysis only (read, not run)

- Everything else: audits 01-11, the 305-bullet coverage matrix, the architecture, data model, state machines, API outline, UX, roadmap, increment sizes, test strategy, workflows, estimates. The scorecard of Option S, B-unit sizes and run-time ranges are judgement (`04` §1.2, §17; `06` §2).
- Design claims never executed: the trace spike V7 (does the stored trace keep per-order parts for allocation), reconciliation of per-sale commission to the run, whether a Bangladesh plan could evade the six-kind gate via `pay.pool` or group volume (`07` Part E), whether same-origin video plays under the current CSP, framework size floor of the portal bundle (04 says about 149 KB, 05 says 115.5 KB), live Caddy routing for `/join/` (`07` Part E).
- Every legal, tax and Bangladesh statement: screening grade, NEEDS COUNSEL. No document here is legal advice.
- Known inconsistencies still open between the documents are listed in `07` Part E and `06` §19, `04` §19, `05` §18 (revision notes). Not resolved here.

---

## 5 How to continue (exact next step)

1. **Founder: answer the 10 rows of section 3**, by replying per row (accept the recommendation, or give another answer). Minimum to start engineering is row 1 (D-02 and the T0 go) because T0a needs no other decision (`07` D.1). Rows 2 to 10 are required before T1.
2. **Start T0a** (engineering half, no founder decision beyond row 1). Create `engineering/increments/T0/PLAN.md` and `HANDOFF.md` (convention `06` §1.2; the folder does not exist yet) and execute `06` §5.1 in this order of exit criteria: (1) `pnpm typecheck` and `tsc -p apps/web --noEmit` exit 0 in CI; (2) full suite in CI with 0 failed and the count recorded (baseline 5,598 of 5,603); (3) restore drill with the preservation check equal before and after; (4) migration range check fails on a seeded bad file; (5) re-review of the SEC rows by someone other than the fixer, any HIGH fail blocks T4; (6) trace spike result with sample sizes; (7) Playwright harness runs. Fix tests without relaxing assertions (E-ADR-16).
3. **In parallel, T0b:** founder signs the D-01 / D-06 / `07` D.2 rows into `engineering/ARCHITECTURE_DECISION_LOG.md` (E-ADR-51 onward); request counsel and tax adviser engagement (D-T-17, work packages `07` B.11); request written provider answers (AQ-01, D-T-04).
4. **Do not start T1** until `07` D.2 items 1 to 10 are recorded and T0a exits. T1 = catalogue and policy, migrations 0900-0929, staff screens, staging with synthetic data only (`06` §5.2).
5. Standing rules: no push, no deploy, no real money without the founder (`engineering/PROJECT_ENGINEERING_CONTEXT.md:56`; `engineering/MASTER_PROJECT_MEMORY.md` line 62); a feature is not complete because its UI exists (brief §18); no completion is claimed without an observed test run (brief §19.15; `06` §16).
6. Suggested review of these documents before relying on them: they are single-AI authored and unreviewed by a human or counsel (`07` 0.1; FD-07). Commission the independent review with D-T-17.
