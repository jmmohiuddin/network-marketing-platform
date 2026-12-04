# 08 - Roadmap, Increments, QA Plan, Documentation Upkeep, Rollout and Rollback

Status: PLAN ONLY. No source code changed by this workflow. Authority: this document and `04`/`09`/`07`/`02b` govern IDs and increment ranges as amended in the final review; `design/00_DESIGN_BRIEF.md` (the brief, 178 lines, sections 1-14) is the originating narrative and its section 14 points at a structured planning output (increment list, ADR texts, OD and CG lists) that is NOT committed to the repo. Where this document says 'the brief' for a range or ID it means that originating output; the committed text is `02b`, `07` s15, `09` and this file.

Reading rules
- IDs: increments `DPS-n` (DPS-0..DPS-14 plus the slices 0-min, 3a/3b, 4a/4b/4c, 5a/5b, 6a/6b, 8a/8b introduced in the final review, and the CANDIDATE `DPS-A` bridge, 1.4b), ADRs `E-ADR-DPS-nn` (01..21, `02b`), open decisions `OD-nn` (01..36) plus `OD-Xn`, compliance gates `CG-nn` (01..22), release gates `G0..G3`, migrations from `0900`. Requirement ids: every `03` row has exactly one owner in `03b_ROW_OWNERSHIP.md` (generated and checked by `tools/gen_row_ownership.py`); the per-card `Requirement ids` lines below are summaries and the generated file governs.
- Evidence: `path:line` = read by me for this document; `(brief)` / `(03)` / `(05)` = taken from the sibling document named; UNVERIFIED = not confirmed in code; COUNSEL-REQUIRED = legal confirmation needed; PROPOSED DEFAULT = configuration, unset until the business confirms. No rate, threshold, window, fee or amount in this document is a business policy. Fixture values named in tests are test-tenant data only.
- Cross-references, not duplication: architecture -> `04_TARGET_ARCHITECTURE.md`; commerce/commission rules -> `05_COMMERCE_SUBSCRIPTION_AND_COMMISSION_SPEC.md`; UX -> `06_UX_IA_ONBOARDING_AND_MOBILE.md`; compliance -> `07_COMPLIANCE_INTEGRITY_AND_DISCLOSURES.md`; decisions and defaults -> `09_OPEN_DECISIONS_AND_DEFAULTS.md`; gap rows -> `03_GAP_ANALYSIS_MATRIX.md` (row ids such as `REG/G5`, `CHK/C-08`).
- "FR ids": the repo's FR ids (122 FRs, `product-documentation/09-governance/traceability-data/spec.json`, per gap note `delivery_strategy.md` D23) are not extended yet. This document uses the stable row ids of `03` (`<AREA>/<note id>`) as the requirement ids. Where `03` does not tag rows to increments, rows are assigned here by area (area-to-increment table in `03` section 3); the row-level split is a task of each increment's `PLAN.md` (see section 4).
- ASSUMPTION A-1: the supplied founder brief lists capabilities (1)-(12) and technical constraints, not a numbered phase list. "Phases 1-10" below are the ten delivery phases derived from those capabilities in dependency order (section 1.1). DECISION REQUESTED (OD-37 in `09`): the founder confirms the real phase list; if it differs, only the phase column changes (traceability matrix `00b` is keyed to the founder's own structure, so the remap is mechanical); increments, IDs and exit criteria do not.

---

## 1. Roadmap

### 1.1 Phases 1-10 mapped to increments

| Phase | Founder capability (item #) | Increment(s) | Ships to members | Gate on exit |
|---|---|---|---|---|
| P1 Foundation and safety net | Technical constraints: stack reuse, RBAC, audit, idempotency, safe migrations with backups, preservation | DPS-0 | Nothing | G0 |
| P2 Member front door | (2) registration with auto-captured referral code, guided onboarding, simple dashboard shell; (11) mobile shell | DPS-1 | Closed by default (registration.mode per market) | none (internal) |
| P3 Catalogue and media | (1) marketplace/catalog, plans, features, FAQs, demos; (8) media store; (10) admin Products/Services | DPS-2 | Staff + staff_only flag | none (internal) |
| P4 Integrity and disclosure spine | (12) integrity and compliance | DPS-3 | Internal controls | none (internal) |
| P5 Sale to recorded commission | (1) purchase workflow; (3) basic Sales Center links; (4) commission system, direct kind; (10) admin Orders/Payments/Refunds | DPS-4 | Staging, synthetic data | G1 |
| P6 Earnings, withdrawals, pilot | (9) wallet and finance (derived); hardening for first real-money pilot | DPS-5, DPS-6 | Real-money pilot, allowlist, manual_bank only | G2 |
| P7 Subscriptions | (1) subscription lifecycle; (4) recurring commission | DPS-7 | Dark after G2 | per-flag |
| P8 Services | (1) inquiry, quotation, order tracking; service commission | DPS-8 | Dark after G2 | per-flag |
| P9 Sales Center, CRM, network | (3) full Sales Center; (5) member CRM; (6) network management | DPS-9 | Dark after G2 | per-flag |
| P10 Learning, resources, analytics, admin completion | (7) learning; (8) resource center; (10) analytics (MRR, ARR, retention) | DPS-10, DPS-11 | Dark after G2 | per-flag |
| Post-roadmap (optional / conditional) | Customer account realm (ADR-gated); per-market launch; legacy member claim if OD-02 says foreign members exist | DPS-12, DPS-13 | Per market | G3 |

Pilot committed scope = DPS-0..DPS-6 (brief section 12). DPS-7..DPS-11 ship dark behind `rol.flags` and may slip without blocking the pilot.

PILOT HONESTY (final review): the pilot validates ONE-TIME and LIFETIME/LICENCE products paid by manual bank transfer, with direct commission only. It does NOT validate subscriptions (J4) or services (J3), so two of the founder's six journeys are untested until after G2, and every pilot sale needs hand provisioning (`manual_provision` is the default delivery method, `04` s10). The founder either accepts that cut explicitly or pulls a minimal pay-link subscription and/or the DPS-8a service path into the pilot (OD-29); the default recorded here is NOT to, and the choice is in the founder list (`00` s2.3). Per-offering delivery method and delivery owner are required before any DPS-2 publish (OD-31).

### 1.2 Scales (relative, not calendar)

| Scale | Size (increment-level) | Meaning |
|---|---|---|
| S | one module, no money path | few weeks of one small team |
| M | two or three modules or one money module | |
| L | multi-module with new money or legal controls | |
| XL | new money path or whole product area with cross-module state machines | |

Team size and capacity are UNKNOWN, so no calendar dates are given. `03` section 3 totals 628-1768 indicative engineer-weeks (assumption bands, cross-area rows double counted), i.e. about 145-408 engineer-months; the earlier 40-60 engineer-months figure is WITHDRAWN (it was a 3-7x outlier of the same bands and is not carried in `00`). The repo's own history is the better calibration: B1-B6 and B-MKT (257 test files, about 5.6k tests) were built in roughly eight days by an agent workflow (`MASTER_PROJECT_MEMORY.md` state dates 2026-11-12 to 2026-11-20 and its 'How increments are built' section), so BUILD capacity is bounded by HUMAN GATES (reviewer != author, two-person approvals, founder sign-off, counsel, providers), not by engineer-months. Two estimates replace the single total, to be produced at DPS-0 exit: (a) build effort per increment calibrated against B1..B-MKT actuals (increment runs, test counts, review rounds), as a RANGE per increment; (b) an elapsed-time critical path of human and external gates (SoD roster OD-X11, counsel, mail/SMS, hosting, pen test, design) with named owners. The named roster (OD-X11) is required before G0.

Risk = delivery and money/legal exposure: H = money moves, legal gate, or irreversible data effect; M = new public surface or isolation-sensitive; L = additive, reversible.

### 1.3 Increment summary

Slices introduced in the final review are shown as sub-rows; each slice is a first-class increment with its own exit tests and merges behind the flag. Sizes are relative (1.2).

| Inc | Title | Phase | Depends on | Migrations | Size | Risk | Flag stage at exit | Sellable pricing models after exit |
|---|---|---|---|---|---|---|---|---|
| DPS-0, tranche 0-min | Decisions, spikes (a),(b),(e),(f), CI required for deploy, baseline, freeze lint, backup-before-migrate with abort and a restore drill, P1-P11 library, security-backlog re-review plan: the SMALL safety net that gates G0 | P1 | none | none | M (about six S/M tasks plus decisions) | M | n/a | none |
| DPS-0, tranche 0-rest | Platform seams and test harnesses, each merged JUST BEFORE the first increment that needs it and BEFORE DPS-1's first new table: isolation harness (0a.7, 0a.8), `tenant_by_host`, `rol` flags, shared limiter, mail adapter, nav `section`, Playwright skeleton; fake provider, boundary skeletons and `platform*` refusal land with DPS-4a | P1 | tranche 0-min | 0900-0909 | M-L | M | n/a (G0 already passed) | none |
| DPS-1 | Member front door (J1) | P2 | DPS-0 (both tranches' seams it uses) | 0910-0919 | L | M | registration closed in every market | none |
| DPS-2 | Catalogue (media store scoped down, 1.4) | P3 | DPS-0, DPS-1 | 0920-0929 | L | M | staff_only | none sold (authoring only) |
| DPS-3a | Minimum legal and money gate: `counsel_confirmed` in DB code, agreements and earnings disclosure, `itg` holds in `pay_payee_blockers` | P4 | DPS-1, DPS-2 | 0930-0934 | M | H | n/a (controls) | none |
| DPS-3b | Detectors v1, `claim_scan`/`approved_claim`, extra case types, recruit-linked predicates | P4 | DPS-3a (built alongside DPS-4/6) | 0935-0939 | M | M | n/a | none |
| DPS-4a | Payments, checkout, sale (no order) | P5 | DPS-0, DPS-2, DPS-3a | 0940-0946 | L | H | staff_only on staging | one-time, lifetime, licence |
| DPS-4b | Release to `ord`, entries, allocation, advisory reconcile | P5 | DPS-4a | 0947-0952 | L | H | staff_only on staging | same |
| DPS-4c | Refunds/reversals, customer refund request, link/share kit, screens (G1) | P5 | DPS-4b | 0953-0959 | L | H | staff_only on staging; G1 | same |
| DPS-5a | Earnings and balance read models, history, member-visible payout status over EXISTING batches | P6 | DPS-4c | 0960-0964 | M | M | staff_only | same |
| DPS-5b | Withdrawal request queue, confirmation, screening (`withdrawals.mode` stays `batch_only`; built after G2 unless OD-29 pulls it in) | P6 | DPS-5a, CG-08 | 0965-0969 | M | H | dark | same |
| DPS-6a | Engineering hardening: security round, load/lock tests, kill switch, reversal and complaint paths | P6 | DPS-5a | 0970-0972 | M | H | n/a | same |
| DPS-6b | External gates: counsel, provider, pen test, production hosting, mail/SMS (start in PARALLEL from DPS-1, 1.5) | P6 | tracks, not code | 0973-0974 | M (calendar-bound) | H | allowlist after G2 | same |
| DPS-7 | Subscriptions and renewals (J4) | P7 | DPS-6 | 0975-0984 | L | H | dark | + subscription, retainer, recurring_package when `subscriptions` flag on |
| DPS-8a | Service inquiry, consultation, staff-created fixed-price service sale (a custom-priced plan through the DPS-4 `chk` path), order status tracking | P8 | DPS-4c, DPS-5a (independent of DPS-7) | 0985-0992 | L | H | dark (OD-29 may pull into pilot) | + project (fixed price) when `services` flag on |
| DPS-8b | Versioned quotations, milestones, delivery-team RLS, retainers (J3 full) | P8 | DPS-8a, DPS-7 | 0993-0999 | L | H | dark | + quotation |
| DPS-9 | Sales Center full, CRM, network, dashboard (J5, J7) | P9 | DPS-6 | 1000-1019 | XL | M | dark | n/a |
| DPS-10 | Learning and marketing resources | P10 | DPS-2, DPS-3a | 1020-1029 | L | M | dark | n/a |
| DPS-11 | Analytics and admin completion (per-metric dependencies, 1.4) | P10 | DPS-6; metrics soft-depend on DPS-7, -8a, -9 | 1030-1039 | M | M | dark | n/a |
| DPS-12 | Customer account realm (optional) | post | DPS-6, DPS-7 | 1040-1049 | L | H (auth-critical CHECKs) | n/a | n/a |
| DPS-13 | Per-market launch, legacy claim (conditional) | post | DPS-6 | 1050-1059 | M-L (unknown) | H | G3 per market | per market |
| DPS-14 | Commission kinds beyond direct: referral L1, team, performance bonus, campaign incentive (`commission_campaign`) | P5/P6 | DPS-4c, DPS-3a; per-market counsel gates | 1060-1069 | L | H | dark, OFF per market until a `counsel_confirmed` pack row names the kind | n/a |
| DPS-A (CANDIDATE) | Thin first value: referral link + lead form + staff-recorded paid sale into the existing sink + existing run/batch + My Sales list (1.4b) | - | DPS-0-min, DPS-3a | none or 0935+ | M | H | allowlist | one-time |

The pilot sellable set is a rule, not a hope: `pricing_model` values are sellable only when their owning flag is on (`05` s2.2 item 9); DPS-4 carries the negative test.

Ranges are the brief's, extended for the slices. Migration file regex allows four digits (`packages/db/src/migrate.ts:8`), so `1000+` is mechanically valid. See I-2 for the ordering hazard between reserved ranges and a "new number must exceed highest on main" lint.

### 1.4 Increment cards

Format: Scope (condensed from the brief; full list there) / Requirement ids / Dependencies and blockers / Exit criteria (testable) / Size, risk, why.

#### DPS-0 Decisions, spikes and safety net (P1, migrations 0900-0909), delivered in two tranches (final review)

The brief calls DPS-0 small; the original scope was 23 numbered tasks in four tracks, many of them seams for later increments that protect nothing yet (the first design pass sized it L). It is therefore delivered as TWO tranches under one increment id:

- TRANCHE 0-MIN (gates G0): `0a.1` CI required for deploy with the existing tests; `0a.2` baseline and ratchet; `0a.3` migration freeze and order lint (including the split of `NOT VALID` and `VALIDATE` into separate files, `04` s12.1); `0a.4`/`0a.6` upgrade-rehearsal option and the P1-P11 invariant library; `0a.5` `deploy/backup.sh` before migrate with abort, and a restore drill on a copy of staging reviewed by someone other than its author; `0a.12` CI time budget and sharding across the six DB slots (new); `0d.1` security-backlog re-review plan (new: re-review SEC-B2/B4/B5/B6/BM fixes and close TK-B6-20 before ANY public route ships; the closure itself gates DPS-1's exit); spikes (a) fulfilled-driven crediting, (b) amount line source, (e) market topology, (f) namespace semantics (new, 2.4) as written pass/fail records; ADR drafts; counsel brief sent; the founder decisions listed under G0 in 1.6.
- TRANCHE 0-REST (no gate; each task merges just before the first increment that consumes it and before DPS-1's first new table): `0a.7` portal-policy catalogue test and `0a.8` generated horizontal sweep (DPS-1 prerequisite), `0a.9` Playwright skeleton, `0b.1` `tenant_by_host`, `0b.2` `rol`, `0b.3` shared limiter, `0b.4` mail adapter, `0b.5` nav `section` (all DPS-1 prerequisites); `0a.10` fake provider, `0a.11` boundary skeletons and `0b.6` `platform*` refusal (land with DPS-4a); spike (c) full-payable payout path runs at DPS-5a/5b entry and spike (d) allocation replay cost at DPS-4b.
- Scope otherwise as before: ADR pack E-ADR-DPS-01..21 (`02b`; approval schedule in 1.6/`09` s6: G0 needs the DPS-1 set 01, 04, 05, 07, 18, 19, the rest before their dependent increment), superseded X rows marked superseded not deleted; counsel brief CR-1..CR-19 sent; legacy site claims takedown plan (founder action).
- Requirement ids: owner `DPS-0` in `03b` (22 rows, e.g. `DLV/D1-D6, D10-D14, D20, D21`; `REG/G1`; `SAL/SC7, SC35`; `DSH/D20`; `CMN/CE-27`; `CHK/C-08` namespace refusal).
- Depends: none. Blockers (founder): OD-27 pilot market, OD-28 sequencing, OD-01, OD-02, OD-03 (posture), OD-20, OD-26 (mandatory pre-deploy backup rule; values later), OD-X11 roster; OD-19 (adapter ships, provider UNSET).
- Exit (G0, light): ADRs 01, 04, 05, 07, 18, 19 approved and recorded; each of spikes (a), (b), (e), (f) has written pass/fail and chosen fallback; CI green on a clean install and required for deploy; 0001-0705 byte-frozen and the lint proven by trial edits; backup runs before migrate and aborts on failure (forced-failure test); restore drill passes P1-P11 on a copy, reviewer != author; upgrade rehearsal green; counsel brief delivered (answers not required); two-person G0 record plus founder approval (`engineering/MASTER_PROJECT_MEMORY.md:62`).
- Size: tranche 0-min M, tranche 0-rest M-L; risk M. No change to existing member, balance or network behaviour.

#### DPS-1 Member front door, J1 (P2, 0910-0919)
- Scope: `reg` (registration_request, e-mail verification, consent_event, `registerMember()` via `enrol()` as system actor, member_profile, onboarding), MEMBER participant type (second-person approved), `ref` codes and `/join/[code]` + `/r/[token]` in a public route group with own CSP/robots and Lax capture cookie, structural guards (same-owner sponsor trigger, e-mail/phone digests, `duplicate_matching` configured, password reset, breached-password check), agreement kinds with self-service acceptance gates, `registration.mode` per market default closed, back-fill run (dormant codes, grandfathered profiles), `bn` locale + font subset, grouped bottom nav and dashboard shell with existing data only, privacy map/export/erasure entries.
- Requirement ids: owner `DPS-1` in `03b` (REG rows except G1, G30, G32, G33; the DSH shell/nav/locale/form/PWA rows D1, D7, D14-D19, D23, D24, D26, D29, D30, D32, D36, D40 (NOT D1-D12: D2-D6, D8-D12 are KPI widgets owned by DPS-4/5/7/9); `DLV/D7`; `INT` IC-18, IC-25, IC-26; `SAL/SC4, SC25, SC30-SC32`).
- AMENDED (final review): (1) first work package `1.0` = the DPS-0 tranche 0-rest prerequisites (`0a.7`, `0a.8`, `0b.1`-`0b.5`, Playwright skeleton) merged BEFORE the first new owner-keyed table; (2) task 1.6 back-fill becomes a LAZY get-or-create of the referral code and profile the first time an existing member opens Share after accepting the agreement; an eager back-fill run is built only if OD-02 says real members exist (staging has no accounts, `deploy/README.md:40,44-45`); (3) after e-mail verification the member is signed in automatically with the single-use verification token (`06` s6.1); onboarding is four critical-path steps plus contextual tips (`06` s7); (4) phone/WhatsApp verification path decided before design (OD-19); (5) design Batch A approved and OD-X6 plus the U1 scoping ADR recorded before the build starts; (6) a lightweight SECURITY ROUND runs at exit, TK-B6-20 and the SEC-B2/B4/B5/B6/BM re-review (`0d.1`) are CLOSED before any public route is exposed; (7) link-preview spike (WhatsApp, Facebook) and the first mobile page-weight measurement with per-class budgets proposed (`06` s9.2, s13.3); (8) the sign-in-code cooldown/caps and the webhook window constants are converted to settings (X-11 exceptions, `02` s3); (9) CG-19 (real transport + shared limiter) must hold before registration is enabled in production.
- Depends: DPS-0. Blockers: OD-23 (registration.mode and company fallback position), OD-19 (verification transport; production verification blocked until real transport exists), OD-02 (back-fill scope), OD-05 (markets).
- Exit: J1 API + Playwright (390 and 768 px, en and bn) per section 3.5; ZERO commission, ledger, order or payout rows created by registration; negatives per J1; registration 404 in every market until counsel and go-live item allow; back-fill idempotent and P1-P11 green after it; existing staff enrolment/invitation tests unchanged and green; horizontal sweep covers new tables and routes.
- Size L, risk M. Reason: new public surface and first new owner-keyed tables; money-inert by construction.

#### DPS-2 Catalogue and media (P3, 0920-0929)
- Scope: `res` media store (disk, Range, sha256, scan state, backup), `cat` tables, admin Products/Services screens, publish workflow (author != publisher, step-up, content-hashed `offering_version`), preflight (volume row written via the existing `ord` writer, refund policy ref, terms text, delivery owner, claim scan, price row; membership/joining-fee offerings refused), eligibility, translations, member marketplace read routes/pages, public catalogue behind flag, `offering.*` permissions and roles, seed of the 12 site offerings as DRAFT names/descriptions/list prices only.
- Requirement ids: owner `DPS-2` in `03b` (all CAT rows, `RES/RC4`, `ADM/AA-03, AA-13`, `SAL/SC8`, `CMN/CE-30`); `DLV/D14` (permissions) is DPS-0.
- AMENDED (final review): (1) the `ord` facade must export `setVolumes`/`listVolumes` (with a scope argument and the existing audit action) because the seam does not exist today (`04` s2.2), and volume rows only change from now on (test); (2) publish preflight adds delivery method + delivery owner for products too, controller/processor and licence/EULA terms reference (OD-31, CG-22) and the sellable-pricing-model rule (`05` s2.2 items 9-10); the exit publishes a service plan as DATA only and DPS-4 asserts checkout refuses it while `services` is off; (3) PROPOSED scope reduction: the full `res` media store (Range, scan state, backup) is built when its first consumer needs it (marketing assets, DPS-10; offering images if the founder wants them in the pilot, OD-X9); the pilot's manual-bank evidence uses the existing `document` class `evidence` upload (`0200_b2_participants.sql:62-70`) with sha256 and reference/statement-line matching; (4) a marketplace browse and compare Playwright spec is part of the exit (390 and 768 px); (5) design Batch B approved before the build; (6) `offering_resource_link` ownership reconciled (`04` s3.2).
- Depends: DPS-0, DPS-1. Blockers: OD-09 (refund policy to publish), OD-04 (hold per offering kind, needed before live sales not before publishing), OD-05.
- Exit: admin creates and publishes a product plus a service plan via two people without developer help; publish refused for each missing precondition; immutable SKU; archive blocks new sales but keeps history; price history never rewritten; permission pin test and role matrix updated; cross-market and cross-role isolation tests; marketplace renders server-side at 390 px within a measured budget (budget UNSET until measured); no price, rate or claim imported from the legacy site as policy.
- Size L, risk M.

#### DPS-3 Integrity and disclosure spine (P4, 0930-0939), split into 3a and 3b (final review)

Why split: detectors, case types and claim scanning only matter once transactions or content exist, while the redefinition of `pay_payee_blockers` (a shared function used by batch selection and the portal, `0503_b5_self_service.sql:78`) carries the risk and must exist before any sale.
- DPS-3a (before DPS-4a; the minimum legal and money gate): `counsel_confirmed` enforced in DB code (`lgl`: `restricted_jurisdiction` incl. currency/language pairing and the unreviewed-market-is-restricted default, `market_legal_review`, DB-enforced go-live `legal_review` item, new `pack_rule` kinds incl. the `kind` CHECK widening, 04 s3.1), agreement kinds with self-service gates, `earnings_disclosure` v1 (text only), `itg` holds wired into `pay_payee_blockers` from its latest body with parity tests (open hold blocks batch selection and the portal statement identically), reason code `pending_reversal` (04 s5.3), guardrail predicates at reported/future `effective_from` with the golden over existing plans.
- DPS-3b (built alongside DPS-4/6 when real signals exist): `itg` detectors v1 (exact-match only), `claim_scan`/`approved_claim`, `integrity_review`/`customer_complaint` case types, wording-test narrowing as scoped allow-lists with an independent reviewer and positive controls, refund-policy/cooling-off authoring tooling (values only after counsel), and the NEW recruit-linked predicates `recruit_window_pay` and `self_purchase_upline_pay` (tests: a new recruit's own purchase earns no one anything; `pay.fast_start` and `pay.matching` refused as DPS commission kinds; `07` s1, `05` s6.2).
- Requirement ids: owner `DPS-3` in `03b` (INT rows except those re-homed, `CMN/CE-21, CE-22`, `SAL/SC23, SC24`, `DSH/D27`, `DLV/D22`).
- Depends: DPS-1, DPS-2. Blockers: CG-02 answers are not required to build, but values and any BD activation wait for counsel; OD-06; OD-27 (a market with no review is restricted).
- Exit: as before (hold parity; release needs a different person plus reason code; guardrail golden, no `GUARDRAIL_OUTSTANDING`; empty pack fails go-live; risk acceptance cannot substitute; settings cannot flip a BD market live; banned-term asset needs written justification; BR-HON-01 bans still fail as intended; Bangladesh-coded AND BDT-currency draft market blocked without `counsel_confirmed`; an unreviewed market cannot go live), plus the 3b predicate tests.
- Size M + M, risk H (3a), M (3b).

#### DPS-4 Walking skeleton, J2 (P5, 0940-0959), three first-class slices (final review)

Five modules and the first customer-money-to-money-owed path under one gate was too much for one card; the earlier 'recommended internal cut' is now binding: each slice merges behind the flag with its OWN exit tests; G1 is recorded after 4c.
- DPS-4a Payments, checkout, sale (no order yet): `pmt` sandbox + `manual_bank` (recursive network guard, `04` s2.1), `chk` checkout/sale/entitlement/receipt/tracking, token pages + e-mail OTP, customer participant at verified payment, sellable-model rule, fake provider (`0a.10`), boundary skeletons (`0a.11`), `platform*` refusal in `apiSourceSystem` (`0b.6`). Exit: checkout_payment state machine tests, negative matrix for payments (declined, timeout, duplicate/out-of-order/replayed webhook, mismatch, late success), subscription/retainer/quotation plan REFUSES checkout (no sale, no entry), `manual_bank` controls (preparer != confirmer, evidence sha256, statement-line match recorded).
- DPS-4b Release to `ord`, entries, allocation, advisory reconcile: release job per `05` s3.3 (one transaction under the per-sale lock, stored `released_at`, `manual_bank` needs a matched statement line, `release_blocked` state), source prefix per spike (f), `cmn` classes (direct kind only), entries created at release, allocation bound to run/calculation with `superseded`, `commission_reconcile` advisory, plan-change helper, spike (d) allocation replay cost and spike (b) as a HARD entry criterion for percentage classes (until it passes only flat per-unit classes). Exit: J2 steps 5-11, crash-injection test between `receive()` and the state flip, refund-between-hold-check-and-receive test, reconcile ties to the minor unit including negative lines, engine goldens byte-identical, no entry without a paid line.
- DPS-4c Refunds, reversals, customer refund request, links/share, screens: full refunds before and after release, partial-amount refund HARD rule (commission-effect decision; test R-7b), outbox order of provider refund then `ord` event with a staff exception queue, chargeback mapping and the chargeback+refund collision rule, customer refund-request action on UX-C01, `pending_reversal` blocker test, `ref` personal/offering links and share kit from APPROVED share text only (OD-30: default a minimal `share_template` approved-text row with author != reviewer and claim scan, owned by DPS-4), `attribution_decision`, `orders.attribution_precedence` set, itg hooks, My Sales (incl. the dated status timeline per sale, OD-32), derived earnings summary, admin Orders/Payments/Refunds, dashboard widgets (sales, pending commissions OFF until OD-32 and the ADR, shortcuts). Exit: J2-A and J2-B complete, reversal-completeness matrix, J7 (Sales Center, 3.5), G1 recorded.
- Scope otherwise unchanged from the brief: customer participant created at verified payment; DPS plan version `crediting=fulfilled` in the test tenant only; `connector`/`api` source per spike (f); itg hooks (self-purchase, shared fingerprint).
- Requirement ids: owner `DPS-4` in `03b` (77 rows: `CHK`, `CMN/CE-01..03, CE-10..20, CE-23, CE-24, CE-28`, `SAL/SC1, SC2, SC6, SC9, SC11-SC15, SC17, SC18, SC20-SC22, SC26-SC28, SC36, SC37`, `DSH` KPI/screen rows D4, D5, D10-D12, D31, D33, D34, D38, `ADM/AA-04, AA-09, AA-12, AA-14`, `WAL/W-02`, `INT/IC-19, IC-20`, `DLV/D17`). `CMN/CE-04, CE-05, CE-08, CE-09` are owned by DPS-14 and `CMN/CE-07` by DPS-8a.
- Depends: DPS-0, DPS-2, DPS-3a. Blockers: OD-01 (topology; spike e), OD-07, OD-08, OD-16, OD-22, OD-30, OD-32; for live sales later OD-03, OD-04, CG-04, CG-10.
- Exit (whole increment): all slice exits; negative matrix; reversal-completeness matrix (each row asserts an entry status event and a ledger-neutral clawback); no commission row without a paid line (DB test); engine goldens byte-identical; replay of pre-existing committed runs unchanged; ledger balanced; P1-P11 green; G1 recorded.
- Size XL as one, L + L + L as slices, risk H. A lightweight security round runs at the exit of 4a (public payment endpoints) before 4b starts.

#### DPS-5 Earnings, withdrawals and finance controls, J6 (P6, 0960-0969), split into 5a and 5b (final review)

Why: the pilot default is `withdrawals.mode = batch_only` and an existing four-eyes admin payout batch already pays the same payees; the request queue's value over a batch for a small allowlist is unproven, one open batch per (tenant, market) bounds the request UX by batch cadence (`04` s5.4), and second-channel confirmation needs the real mail/SMS transport. 
- DPS-5a (in the pilot path): `wal` balance/history/lifetime endpoints and Earnings & Balance screens, member-visible payout status over the existing batches, `balance_reconciliation` job (gross-vs-net definition, `04` s8), derived-balance property test (balance equals postings), `mfs` bank scheme additive and `bank_file_csv` interim rail, admin Balances and liabilities views, notifications; static test that `wal` never writes postings; no stored balance.
- DPS-5b (built after G2 unless OD-29 pulls it in; dark): `withdrawal_request` queue (step-up, second-channel confirmation, per-payee advisory lock, bigint validation, destination post-cooling-off, amount semantic and formula of `04` s5.4, state machine of `04` s13.8 incl. batch-cancelled and instruction-failed paths), payout batch `source=requests` via `selection.ts` `$3` at FULL payable only (spike (c) runs at 5b entry), screening queue, itg automatic holds, `pending_reversal` blocker, payout identity decision per payee (CG-21).
- Requirement ids: owner `DPS-5` in `03b` (WAL rows except `W-02` (DPS-4), `W-17` (DPS-13), `W-30` (DEFERRED), `DSH/D2, D3, D28`, `ADM/AA-10`, `CMN/CE-25, CE-26`, `INT/IC-06`). Partial-line rows W-15, W-22, W-33 are out of scope (`03` s5 item 5); `W-14` = request-driven FULL-payable selection in scope (5b), partial amounts out; `W-30` (remit withheld tax) is EXCLUDED from DPS-5: it needs a new ledger event type which breaks the DPS-0..6 ledger freeze (04 s1.1), so it moves to a post-pilot increment with its own ADR and a P-invariant check, conditional on tax-adviser confirmation.
- Depends: DPS-4c (5a); DPS-5a and CG-08 (5b). Blockers: OD-11, OD-12, OD-13; CG-08 (wallet posture ADR + counsel Q-2/Q-9 before `withdrawals.mode` leaves `batch_only`); OD-19 (second-channel confirmation is blocked in production until real mail/SMS exists); OD-35 (payout identity).
- Exit: 5a: property test balance = postings at every step, no stored balance column, static no-posting test active, refund after payout nets against future commission with no bank debit, member sees payout status. 5b: J6 in full, concurrent duplicate requests cannot exceed withdrawable, held payee cannot request, destination change inside cooling-off blocked, member cancel before batching, returned payment, batch cancelled returns the request to `requested`, refund-after-commit then request is blocked or reduced, no partial lines, no real payout rail.
- Size M + M, risk M (5a) / H (5b).

#### DPS-6 Pilot readiness (P6, 0970-0974), split into 6a and 6b (final review)

The first card was a catch-all whose calendar is driven by external lead times. 
- DPS-6a (engineering, in the code critical path): reversal and complaint paths (`customer_complaint` intake), earnings disclosure publication (two-person), refund-after-payout receivable ADR and disclosure, security round and pen-test retest, load and lock-contention tests, kill-switch drill, sandbox refused in production, reconcile promotion plan (hard gate only after two clean pilot runs via separate ADR), pilot cohort via `rollout_allowlist`, per-market checklists, G-11 revert rehearsal.
- DPS-6b (external gates; STARTS IN PARALLEL FROM DPS-1, not after DPS-5): counsel answers and the pilot-market opinion (CG-20), payout identity/AML (CG-21), provider eligibility, production environment G-PROD (separate compose project/DB/secrets, real mail/SMS, shared limiter, observability, key custody, IdP posture E-ADR-02/TD-01), pen-test vendor selection and booking, PITR/WAL archiving and RPO/RTO (OD-26), legacy-claims takedown and replacement copy. The production environment is created EARLY enough that backup, restore and deploy are rehearsed on production-shaped infrastructure before G2 (the earlier plan first created it in DPS-6).
- Requirement ids: owner `DPS-6` in `03b` (`DLV/D18, D19, D24, D25`, `INT/IC-15, IC-17, IC-24, IC-30`, `CHK/C-25`, `CMN/CE-29`).
- Depends: DPS-5a (6a); tracks, not code (6b). Blockers: counsel (Q-2, Q-9, OQ-27, CR-15, CR-18), OD-03, OD-10, OD-13, OD-21, OD-24, OD-25, OD-27, OD-34, OD-35, AQ-01 evidence only for a live gateway.
- Exit (G2): explicit founder approval (not delegable, `MASTER_PROJECT_MEMORY.md:62`) plus EVERY gate whose 'Blocks' column names G2: CG-04, 05, 06, 07, 08, 09, 10, 11 (pilot data scope), 13, 14, 15, 16, 19, 20, 21, 22 (`07` s15; CG-15 is the approval itself); pen-test findings closed; restore drill current and PITR enabled with a documented post-restore reconciliation; kill switch exercised and proven not to gate webhooks, refunds or reversals; disclosures and refund policy published; legacy site claims replaced and approved; measured baselines recorded and budgets proposed (all unset until approved); a `manual_bank` pilot dry run asserts the matched-statement-line release precondition.
- Size M + M (calendar-bound), risk H. 

#### DPS-7 Subscriptions and renewals, J4 (P7, 0975-0984)
- Scope: `sub` tables and state machine, activation inside the payment transaction, cycle arithmetic in market time zone, renewal checkout from due-scans, expiry/dunning/reminder jobs with injectable clock, recurring commission gating (renewal SKU vs no-commission SKU, `max_cycles` unset = recurring commission refused), `sub_is_live()` predicate shared with dashboard and MRR/ARR inputs, plan change at period end, cancellation, reactivation window, notification topics, admin Subscriptions, customer My subscriptions via token pages, daily `sub.integrity.reconcile`.
- Requirement ids: owner `DPS-7` in `03b` (all SUB rows, `CMN/CE-06`, `DSH/D9`, `ADM/AA-05`, `CHK/C-14`).
- AMENDED (final review): recurring eligibility is evaluated at the RELEASE instant and re-checked inside the release transaction; cap enforced by an advisory lock + counter or deferred unique constraint; a reversed cycle does not free its slot; chargeback on a non-latest cycle is covered; `sub.projection.check` (`05` s4, `04` s8) detects a drifted `paid_through`; tests for each.
- Depends: DPS-6. Blockers: OD-15, CG-12 (consumer-law duties for auto-renewal, cancellation and notice, COUNSEL-REQUIRED), counsel on recurring upline.
- Exit: J4 with fake clock; comp/migration origins earn nothing; cancel-and-resubscribe in window earns no new first-sale commission; midnight renewal-wave load test recorded; recurring enabled only where the pack allows; reconcile finds zero orphan recurring entries.
- Size L, risk H.

#### DPS-8 Services, J3 (P8, 0985-0999), split into 8a and 8b (final review)

Services are half the business; they are not last-and-XL any more. A simple service sale does not need versioned quotations, milestones or delivery-team RLS.
- DPS-8a (right after DPS-4c/5a, INDEPENDENT of DPS-7): `svc` service inquiry (public form + member-submitted referral), per-service intake fields, consultation (`consultation_booking`, `consultation.manage`, UX-C06/UX-A11; needs the real e-mail transport), staff-created fixed-price service sale (a custom-priced plan through the DPS-4 `chk` path, billing item = its own sale/order `svc:<billing_item_id>`), service order status and customer/member tracking, service commission on the net fee after delivery acceptance + refund window (`CMN/CE-07`; `pass_through` class excluded), refund of one unit reverses only that unit, admin Services/Orders screens. Exit: J3-lite (inquiry -> consultation -> staff fixed-price sale -> paid -> order -> delivery acceptance -> commission after hold), tampered price refused, member never sees deliverables or messages, referrer frozen at acceptance. Ships dark; OD-29 may pull it into the pilot.
- DPS-8b (later, only if volume justifies it; needs DPS-7 for retainers): versioned quotations with approval above a configured amount, token page + OTP acceptance, milestones, delivery teams with RESTRICTIVE RLS, retainers as subscription kind `service_retainer`, goodwill adjustment, admin Quotations. Exit: J3 in full (script 3.5), quote terms immutable after acceptance, double acceptance refused, unassigned staff cannot read an order, refund of a milestone reverses only that unit, no escrow, no member quote route.
- Requirement ids: owner `DPS-8a` / `DPS-8b` in `03b` (`SVC` rows split; `CMN/CE-07`, `SAL/SC3`, `CRM/C15` in 8a).
- Depends: DPS-4c, DPS-5a (8a); DPS-8a, DPS-7 (8b). Blockers: OD-04, OD-09, OD-X2; acceptance and refund enforceability COUNSEL-REQUIRED.
- Size L + L, risk H. The earlier XL / 17-table single increment is retired.

#### DPS-9 Sales Center full, member CRM, network, dashboard, J5 (P9, 1000-1019)
- Scope: campaign links, reviewed landing pages, funnel roll-up, staff attribution correction case; `crm` leads, 7-stage pipeline with DB transition trigger, follow-ups, consent, opt-out, conversion job (`crm.customer_contact_access` default hidden); `net` rollups and policy-gated functions, My Network list with optional outline at lg+, per-market `network.member_view`; `mem` dashboard completion.
- Requirement ids: owner `DPS-9` in `03b` (66 rows: CRM and NET rows except `CRM/C15`, `SAL/SC5, SC10, SC16, SC19, SC29, SC33`, `REG/G30`, `ADM/AA-07, AA-08`, `DSH/D6, D8, D13, D35`; the SC rows already built in DPS-4 are NOT re-listed here).
- Depends: DPS-6. Blockers: OD-14 (active definition), OD-18 (prospect controllership, OQ-27 COUNSEL-REQUIRED), E-ADR-DPS-20 and -21 approved (they are not in the DPS-0 range 01..19; see I-7).
- Exit: J5 AND J7 (Sales Center member journey, 3.5): link creation, share URL server-built from the link row, touch counted, sale attributed, funnel shows net sales; landing-page review states; attribution-correction case; dashboard widget acceptance table for this increment (3.5a); contract test that no member network endpoint sorts or exposes a performance rank; CRM cross-member 404, upline sees nothing, duplicate contact leaks no owner, manual Converted refused, lead never alters attribution; rollup rebuild reconciles to control totals; 100k-direct and 1M-position performance measured; privacy export/erasure cover all new tables.
- Size XL, risk M.

#### DPS-10 Learning and marketing resources (P10, 1020-1029)
- Scope: `lrn` paths/courses/versions/quizzes/completions/certificates, `learning_completed()` facade; `res` marketing library with review workflow, default-deny scope, mandatory disclosure footer, withdraw, usage log; video link-out only.
- Requirement ids: owner `DPS-10` in `03b` (LRN rows except L28, RES rows except RC4 (DPS-2) and the dropped RC30-RC33; `ADM/AA-11`).
- Depends: DPS-2, DPS-3a (may start in parallel with DPS-4..6 if staffed; ships dark either way). Blockers: OD-23, OD-24, OD-X8. Learning ships first as versioned lessons plus completion tracking; quizzes and certificates are a later slice (no member exists to need them before then). Note: if OD-30 chooses the resource library for the pilot share text, the approved-text part of DPS-10 is pulled into DPS-4.
- Exit: reviewer != author on every asset and course; withdrawn asset invisible immediately; quiz keys never in any member response; training gate never blocks payout, never retroactive, paid course never a gate; restricted-terms hit blocks approval; media restore drill passed; page weights measured.
- Size L, risk M.

#### DPS-11 Analytics and admin completion (P10, 1030-1039)
- Scope: commerce/subscription/attention dashboards; revenue from payment/sale; MRR/ARR/renewals/retention; refund rate; commission expense accrued vs committed shown separately; referral conversion; sales-by-member behind own permission with audited reads and no rank column; masked audited exports; internal report schedules; admin nav completed to 13 headings.
- Requirement ids: owner `DPS-11` in `03b` (31 rows: `ADM/AA-01, AA-02, AA-15..AA-40` except those re-homed, `DSH/D21, D37`, `SVC/S-26`).
- Depends: DPS-6, and PER METRIC on its data source (final review): revenue and refund rate (`AA-15, AA-16, AA-24, AA-23`) on DPS-4 data; MRR, ARR, renewals, retention (`AA-17..AA-20`) on DPS-7; referral conversions and member/network growth (`AA-22`, `AA-25`) on DPS-9 touches/funnel/leads; service pipeline (`AA-26`, `SVC/S-26`) on DPS-8a. Each AA row is marked 'dark until its source increment ships'; the exit is per metric, never 'reports with no data source'.
- Exit: every figure has definition, as-of and live-vs-committed label; reconciliation card ties revenue to payments and commission to the ledger; 300 ms p95 measured (intent, UNSET budget); no dashboard field name matches the narrowed forbidden list; PII exports masked by default; each metric's test runs against fixtures from its source increment.
- Size M, risk M.

#### DPS-12 Customer account realm (optional, ADR-gated) (post, 1040-1049)
- Scope: only if token pages prove insufficient (OD-17): separate customer realm (NOT VALID then VALIDATE on `user_account`/`session`), new open-session path, `customer_self` RLS, `/v1/c` routes. Portal realm is not reused (`portal-accounts.ts:74` requires `can_earn`).
- Requirement ids: owner `DPS-12` in `03b` is `REG/G32` only; the other rows `03` section 5 item 1 lists (`CHK/C-03`, `SVC/S-10`, `SVC/S-13`, `SUB/S-25`, `DLV/D13`) are owned by DPS-4, DPS-8b, DPS-7 and DPS-0 under the token-page decision and re-open here only if a customer realm is approved.
- Depends: DPS-6, DPS-7. Exit: portal-policy catalogue plus member-vs-customer and customer-vs-member sweeps green BEFORE any customer account exists; customer session cannot reach any `/v1/me` route; e-mail collision never auto-merges; superseding ADR approved (CG-18).
- Size L, risk H (auth-critical CHECKs, `0002:39,193` per brief).

#### DPS-13 Per-market launch and legacy member claim (conditional) (post, 1050-1059)
- Scope: per-market go-live (refund policy, earnings disclosure, claims review, provider eligibility, legal_review `counsel_confirmed`); legacy account-claim flow only if OD-02 confirms foreign members; first real payment adapter only after AQ-01.
- Requirement ids: owner `DPS-13` in `03b` (`DLV/D8, D9, D26`, `INT/IC-23`, `WAL/W-17`; live-gateway CHK work is a sub-item of the first provider adapter).
- Depends: DPS-6. Exit: G3 per market on its own legal_review and pack state; Bangladesh stays draft until counsel confirms CR-1..CR-14 in writing (at minimum CR-1..CR-8, CR-11, CR-12 for any Bangladesh commission or sale; AQ-BD-01..04 are vendor-framed history) and a superseding ADR records the permitted structure; production deploys, pushes and real money movement each need explicit human approval.
- Size M-L (unknown until OD-02), risk H.

#### DPS-14 Commission kinds beyond direct (P5/P6, 1060-1069; final review: these kinds previously had NO owner increment)
- Scope: referral (single level, `pay.override` level 1), team (multi-level, `percent_by_level`/`override`/`generations`), performance bonus (`percent_of_measure` + ladders + `limit.*` + `cap`; period-scope entries) and campaign incentive (`commission_campaign` wrapper compiling to plan versions: `pay.flat`, `pay.one_time`, `pay.pool`; NOT `pay.fast_start`/`pay.matching`), each OFF per market until a `counsel_confirmed` pack row names the kind and depth.
- Requirement ids: `CMN/CE-04, CE-05, CE-08, CE-09` (`03b`).
- Depends: DPS-4c, DPS-3a; per-market CG-20/CG-03 gates. Blockers: OD-06, OD-27.
- Exit tests: period-scope entry allocation for performance bonus; company-cap refusal for campaigns (no cap = cannot activate); referral and team refused without a `counsel_confirmed` pack row (Bangladesh-coded and BDT markets included); `recruit_window_pay` and `self_purchase_upline_pay` predicates still refuse recruit-linked pay; a new recruit's own purchase earns no one anything.
- Size L, risk H; ships dark.

### 1.4a Sellable pricing models per increment (final review)

| After | Sellable (checkout accepts) | Refused at checkout (request-a-quote or 404) |
|---|---|---|
| DPS-4 (pilot) | `one_time`, `lifetime`, `licence` | `subscription`, `retainer`, `recurring_package`, `project`, `quotation` |
| DPS-7 | + `subscription`, `retainer`/`recurring_package` (retainer needs DPS-8b) | `project`, `quotation` |
| DPS-8a | + `project` (staff-created fixed price) | `quotation` |
| DPS-8b | + `quotation` | none |

### 1.4b DPS-A: candidate thin first-value increment (FOUNDER DECISION OD-28; evaluated, not adopted by default)

Question raised in the final review: no value reaches any member or customer until G2, after DPS-0..6. Could a thin vertical slice use the existing money machinery earlier? DPS-A = personal referral link and lead form, a STAFF-RECORDED paid sale posted into the existing sink as a system actor through the same path DPS-4 later uses (the sink already accepts API-key orders with `link`/`code` attribution hints, `apps/api/src/modules/ord/schemas.ts:17`, and Shopify/WooCommerce connector sources, `:11-12`), the existing weekly run and payout batch, and a My Sales list; behind `rol` flags to an allowlist after only the safety-net subset of DPS-0.
- Evaluation (this author's, for the founder): PRO: earlier real-world validation of the referral/commission loop with the least new code; reuses audited, tested money paths. CON: a staff-entered sale is the WEAKEST fraud control (no payment verification by the platform, so FC-03/FC-04 rely wholly on staff process and statement matching); it still moves real money to real members, so the G2-class gates apply anyway (CG-04..CG-16, CG-19..CG-22, founder approval) and counsel opinion CG-20 for the pilot market; it does not exercise registration (J1), checkout, refunds-by-customer or manual_bank two-person release, so DPS-1..4 are not shortened, only their order changes; the `ord` API-key route would need the platform-namespace and refund-semantics decisions of spike (f) first.
- Default recorded: NOT adopted; the sequence stays DPS-0 -> DPS-1 -> ... -> DPS-6. If the founder adopts it, DPS-1 and DPS-2 consume it rather than precede it and the G2 gate list applies to DPS-A in full. Decision needed before the sequence is locked (OD-28).

### 1.5 Dependency graph, critical path, parallel tracks

```
DPS-0 (0-min) ==G0==> DPS-0 (0-rest, just in time) -> DPS-1 -> DPS-2 -> DPS-3a -> DPS-4a -> 4b -> 4c ==G1==> DPS-5a -> DPS-6a ==G2==> DPS-7 -> DPS-8b
        |                                                \          \                                 \
        |                                                 DPS-3b (alongside 4/6)   DPS-5b (after G2)  DPS-8a (after 4c/5a; OD-29 may pull into pilot)
        '-- parallel tracks from DPS-1: DPS-6b (counsel, provider, hosting, pen test, design)
DPS-2 + DPS-3a --> DPS-10 ;  DPS-6 --> DPS-9, DPS-11 (per-metric soft deps on 7, 8a, 9), DPS-12 (needs 7), DPS-13 ;  DPS-4c + DPS-3a --> DPS-14
DPS-A (candidate bridge) would sit after DPS-0-min + DPS-3a if adopted (OD-28)
```

Critical path to the first real-money pilot: DPS-0 (0-min) -> DPS-0 (0-rest) -> DPS-1 -> DPS-2 -> DPS-3a -> DPS-4a/4b/4c -> DPS-5a -> DPS-6a, with DPS-6b running in parallel and usually the longer pole. Candidates for overlap if staffed (each needs the planner's confirmation, NOT assumed): DPS-2 media/catalogue tables with DPS-3a `itg`/`lgl` tables (disjoint modules, both after DPS-1); DPS-10 with DPS-4..6.

Parallel tracks that run beside engineering and often gate it:

| Track | Owner | Items | Gates it blocks |
|---|---|---|---|
| Founder decisions | Founder | G0: OD-27, OD-28, OD-01, OD-02, OD-03 (posture), OD-20, OD-26 (backup rule), OD-X11 roster, OD-37; DPS-1 start: OD-23, OD-05, OD-19, OD-X6, U1 ADR; DPS-2 publish: OD-09, OD-31; DPS-4: OD-07, OD-08, OD-16, OD-22, OD-30, OD-32; DPS-5: OD-11..13; DPS-6: OD-21, OD-24, OD-33, OD-34, OD-35 | G0, G1, G2 |
| Counsel | Founder + counsel | CR-1..CR-19 brief (AQ-BD-01..04, Q-2, Q-9, OQ-27, VAT, consumer, localisation C-BD-1, AML, SaaS data roles, referral disclosure, PILOT-MARKET OPINION CR-18); `counsel_confirmed` pack rows; wording of disclosures | CG-02, 03, 08, 10, 12, 20, 21, 22; G2, G3 |
| Provider and hosting | Founder + ops | AQ-01 (live gateway eligibility), mail/SMS provider (OD-19), off-host backup provider and PITR (OD-26), production hosting (OD-21), pen-test vendor; start vendor selection and hosting from DPS-1 | G2 |
| Content | Business | refund policy, terms, disclosure text, approved catalogue copy and share text, replacement of legacy site claims | CG-05, 06, 07; G2 |
| Design (NEW) | Founder + designer | OD-X6 (who produces Stitch designs or the guideline amendment, decided in DPS-0), U1 scoping ADR; Batch A approved before DPS-1 build, Batch B before DPS-2/4, Batch C before DPS-5 (`06` s20); 'must-not-implement' review per batch | DPS-1, 2, 4, 5 exits |

Lead times for the external tracks are UNKNOWN; this roadmap therefore gives order and gates, not dates. Start the counsel, founder-decision, hosting and design tracks on day one of DPS-0.

### 1.6 Release gates

| Gate | After | Exit conditions (all must hold) | Approver |
|---|---|---|---|
| G0 (light) | DPS-0 tranche 0-min | ADRs 01, 04, 05, 07, 18, 19 approved (the DPS-1 set; the others by their dependent increment, `02b`); spikes (a), (b), (e), (f) recorded; CI required for deploy; backup before migrate proven; restore drill P1-P11 reviewed; counsel brief sent; named SoD roster (OD-X11); OD-27 and OD-28 decided; two-person record | Two named people + founder |
| G1 | DPS-4c | Internal staging, synthetic data, flags staff_only; J2 (A and B) green; reversal matrix green; advisory reconcile in place; engine goldens unchanged | Engineering lead + reviewer |
| G2 | DPS-6 (6a and 6b) | Real-money pilot, allowlist, manual_bank only; EVERY gate whose 'Blocks' column names G2 (`07` s15): CG-04, 05, 06, 07, 08, 09, 10, 11, 13, 14, 15, 16, 19, 20, 21, 22; kill switch exercised; PITR + post-restore reconciliation documented | Founder, explicit, not delegable |
| G3 | DPS-13 | Per-market general launch; market `legal_review = counsel_confirmed`; disclosures; refund policy; claims review; CG-12 where subscriptions are on | Founder + counsel per market |

Gate names are G0..G3 only; 'G-PROD' is a checklist label for the production environment, and the 'Gate 1/2' wording of `gap/delivery_strategy.md` is superseded.

Real money, production deploys, pushes and paid services always need an explicit human instruction (`engineering/MASTER_PROJECT_MEMORY.md:62`); this plan never treats a green test run as that approval.

### 1.7 Decisions needed per increment (details and proposed defaults in `09`; authoritative table with the first gate each decision blocks)

| Needed before | Decision ids |
|---|---|
| G0 | OD-27 (pilot market, currency, cohort residency), OD-28 (sequencing / DPS-A), OD-01 (via spike e), OD-02, OD-03 (posture only; legal confirmation CG-10 before the first real payment), OD-20, OD-26 (mandatory backup rule only), OD-X11 (SoD roster), OD-37 (phase list) |
| DPS-1 start | OD-23, OD-05, OD-19 (provider choice and phone/WhatsApp path before design), OD-X6 (design source) and the U1 scoping ADR, E-ADR-DPS-07 |
| DPS-2 publish of any offering | OD-09, OD-31 (delivery method/owner, SaaS data terms), OD-X3 |
| DPS-4 build | OD-07, OD-08, OD-16, OD-22, OD-30 (share-text source), OD-32 (pending display); spikes (a), (b), (e), (f) results; (d) in 4b |
| DPS-4 live sales (not staging) | OD-03, OD-04, OD-10 (via DPS-6), CG-04, CG-10 |
| DPS-5 leaving `batch_only` | OD-11, OD-12, OD-13, CG-08, CG-09 |
| DPS-7 | OD-15, CG-12 |
| DPS-9 | OD-14, OD-18 |
| G2 | OD-10, OD-13, OD-21, OD-24, OD-25, OD-33, OD-34, OD-35, OD-36, OD-29 (pilot cut line) |

OD-01 and OD-03: the earlier inconsistency (`00` s2.3 said OD-01 'by DPS-4' and OD-03 'by G2' while this section and `09` required both at DPS-0 exit) is resolved here and in `00`: OD-01 is decided at G0 because spike (e) decides it; OD-03 is recorded as a POSTURE at G0 and legally confirmed before the first real payment.

---

## 2. Recommended first increment: DPS-0 (then DPS-1), in detail

### 2.1 Why this order

1. Tests protect nothing until CI runs them: `.github/workflows/deploy.yml:21-30` runs typecheck only, and `deploy/deploy.sh:31-33` migrates the live database with no backup and rolls back only images (`deploy/deploy.sh:34-44`). `deploy/README.md:44-45` states there are no backups and data must be synthetic. Every later increment needs these fixed first.
2. One tenant makes member-vs-member the dominant isolation boundary. The existing portal-session sweep deliberately excludes every `/v1/me` route (`apps/api/test/isolation/isolation.test.ts:419`, `PORTAL_ALLOWED`). The catalogue and horizontal sweeps must exist against the CURRENT schema before any new owner-keyed table ships.
3. Spikes (a)-(e) decide the crediting model, market topology and withdrawal mechanism that DPS-4 and DPS-5 are built on; discovering a failure there is cheap, discovering it after DPS-4 is not.
4. It changes nothing for existing members, balances, networks or ledgers.
5. DPS-1 follows because registration is money-inert, exercises the new isolation tests on real new tables and delivers the first visible value.

What would change this recommendation: OD-02 answered "existing members and balances live in a foreign system" (then add a DPS-13 legacy-claim design spike to DPS-0 so the account-claim risk is known early); a spike failing (re-plan DPS-4 around H2 or a dedicated market before starting DPS-1 breadth).

### 2.2 DPS-0 split (resolves I-1; superseded in part by the two tranches of 1.4)

The brief describes DPS-0 as small; its original scope is ten packages across four tracks (23 numbered tasks). Final-review resolution: one increment id, ONE light gate (G0) after tranche 0-min, and tranche 0-rest merged just in time (task re-homing table below). The three work streams still merge independently:

| Stream | Content | Schema | Merges when |
|---|---|---|---|
| 0a Safety net | CI, baseline, freeze lint, backup, restore drill, upgrade rehearsal, invariants P1-P11, CI budget (0-min); catalogue test, sweep, Playwright skeleton (0-rest, before DPS-1's first table); fake provider, clock, boundary skeletons (0-rest, with DPS-4a) | none (tests, scripts, workflow) | first; nothing else merges until CI is required |
| 0b Platform seams | `tenant_domain`/`tenant_by_host`, `rol` flags, limiter, mail adapter, nav `section`, `platform:` refusal, `rollout.manage` permission | 0900-0909 | after 0a CI and rehearsal exist |
| 0c Decisions and spikes | ADR pack, spikes (a)-(e), counsel brief, founder decisions, claims takedown plan, G0 record | none | starts day one, runs in parallel |

### 2.3 Task breakdown

Verification column = the check that makes the task "done" (definition of done in section 3.11 applies to all). Sizes: S, M, L as in 1.2 but per task.

| ID | Task | Output | Verification | Depends | Size |
|---|---|---|---|---|---|
| 0a.1 | New `ci.yml` on pull_request and push: Node 26, Postgres 16 service with an ICU `en-US` database, root `vitest run`, `node --test site/leads/server.test.mjs`, `pnpm -s typecheck`, `tsc -p apps/web --noEmit`, dependency audit, secret scan; `deploy.yml` `check` job `needs` it; fix the TS2742 errors reported by the audit (UNVERIFIED on CI) | Workflow files; fix commit | A PR with a deliberately failing test is blocked; deploy cannot start without green CI | none | M |
| 0a.2 | Record the real baseline on Node 26 + ICU DB: test files (257 verified by me with `find`), total tests, duration; commit `engineering/increments/DPS-0/BASELINE.json`; add a ratchet script (file count and test count may only rise without a logged exception) | Baseline + script | Script fails when a test file is removed in a trial PR | 0a.1 | S |
| 0a.3 | Migration freeze and order lint: diff against main allows only added files in `packages/db/migrations`; no checksum change for 0001-0705; new numbers strictly above the highest on main; tighten the reset allow-list (`migrate.ts:9` per gap note `delivery_strategy.md` D4) | CI job | Trial edit of 0705 fails; trial out-of-order file fails | 0a.1 | S |
| 0a.4 | `migrate()` `upTo` option and an upgrade-rehearsal test: seed a DB at 0705 with synthetic members, orders, a committed run, ledger and payout rows; apply 0900+; assert P1-P11 (table in 3.9) | Test + option | Rehearsal green; mutation (a migration that updates a posting) turns it red | 0a.1 | M |
| 0a.5 | `deploy/backup.sh` (custom-format dump plus `appdata` and `leadsdata` archives), called by `deploy.sh` before `migrate` and aborting on failure; `deploy/restore-drill.sh` restoring to a scratch DB and running P1-P11; off-host copy hook with provider UNSET (OD-26); drill record template | Scripts + runbook | Drill on a copy of staging passes; reviewer other than the author signs the record; deploy aborts when backup fails (forced failure) | 0a.4 | M |
| 0a.6 | Invariant library P1-P11 as SQL + TS used by 0a.4, 0a.5 and DPS-1 back-fill | Shared module | Same checks produce identical results in rehearsal, drill and back-fill test | 0a.4 | M |
| 0a.7 | `portal-policy-catalogue.test.ts`: every tenant table is on an explicit staff-only list or carries a RESTRICTIVE `portal_self` or `portal_hidden` policy; run against the existing schema and TRIAGE findings (audit `database_core.md` H14 reports `participant`, `position`, `relationship`, `sales_order`, `journal_entry`, `run` lack portal policies, API-level protection UNVERIFIED) into: fix by additive policy migration in 0900-0909, or documented API-only protection with an explicit test | Test + triage list | Test red on a trial table with only `tenant_isolation`; every existing table classified | none | M |
| 0a.8 | Generated horizontal sweep: for every `/v1/me/**` route with an id, member A's session with member B's id returns 404 and leaks no canary; plus the anonymous-route declaration mechanism (`cases.ts` `anonymous`) for new public routes; run on existing routes first, findings to `BUG_REGISTER.md` | Test + route registry hook | New `/v1/me/x/:id` route without a case fails the build | 0a.7 | M |
| 0a.9 | Playwright skeleton: `testing/e2e/playwright.config.ts`, `nmp_e2e` seeded by `apps/api/src/seed.ts`, portal sign-in smoke at 390x844 and 360x640, axe smoke, mail capture from `MAIL_DIR` `.eml` files; `@playwright/test` 1.62.1 is already a root devDependency; browser launch in CI is UNVERIFIED | Config + 2 specs | Nightly job green; a11y violation fails | 0a.1 | M |
| 0a.10 | Test-support: deterministic fake payment provider (signed webhooks, scripted outcomes: success, decline, timeout, duplicate, out-of-order, replay, amount mismatch) and an explicit `as_of` clock helper | `apps/api/test/helpers` additions | Used by a trivial test; refused outside test env (guard test) | none | M |
| 0a.11 | Static boundary tests as skeletons: `wal` and `cmn` never write `posting`/`journal_entry`; `pmt` network only in `pmt/adapters`; `pay/network-guard.test.ts` stays untouched (`apps/api/src/modules/pay/network-guard.test.ts:1-9` verified) | Tests (activate when modules land) | Tests run green on an empty module list and red on a planted violation | none | S |
| 0b.1 | `pub.tenant_domain` + SECURITY DEFINER `tenant_by_host` (exact host, active tenants only; system realm); unknown host uniform; anonymous isolation cases | Migration 09xx + route | Test: host A resolves tenant A only; referral code never selects a tenant; suspended tenant unresolved | 0a.7, 0a.8 | M |
| 0b.2 | `rol`: setting key `rollout.flags` (off/staff_only/allowlist/on, per market, unset = off), `requireFeature` returning 404, `features` map on `GET /v1/me`, `rollout_allowlist`, `backfill_run`, permission `rollout.manage` via the 0106..0703 role-migration recipe plus support-exclusion decision | Migration + code | Flag-off sweep: with all flags off every flagged route is 404; permissions pin test updated | 0a.8 | L |
| 0b.3 | Shared-store rate limiter replacing the in-process limiter (`lib/web-security.ts:43` per audit); default Postgres-backed unless Redis is added to compose and the deploy docs; Redis is installed in the audit container but unused by code (UNVERIFIED for production) | Code + infra note | Two API nodes share one budget (test with two processes) | 0a.1 | M |
| 0b.4 | Real mail adapter behind `sendMail` (SMTP or API; provider UNSET, OD-19); file drop remains the dev/test default | Adapter | Integration test against a local SMTP sink; no secrets in logs | 0a.1 | M |
| 0b.5 | Server-grouped nav: add `section` to the nav entries in `iam/me-routes.ts` (max 5 bottom tabs plus More), old paths and nav keys preserved | Code | Existing shell and i18n release tests unchanged; new grouping test | none | S |
| 0b.6 | `apiSourceSystem` refine extended to refuse `platform:` (`apps/api/src/modules/ord/schemas.ts:11-12` verified: today refuses only `shopify|woocommerce`); test that the API-key route cannot write `platform:dps` | Code + test | Forged `platform:dps` via API key returns 422 | none | S |
| 0c.1 | ADR pack E-ADR-DPS-01..21 drafted (`02b`); the G0 set (01, 04, 05, 07, 18, 19) approved; X and DEC rows marked "superseded by" (not deleted, E-ADR-16); E-ADR-DPS-20 and -21 drafted, approval due before DPS-9 | ADR files + register edits | Founder approval recorded; register diff shows no deleted row | none | M |
| 0c.2 | Spikes (a), (b), (e), (f) per protocol in 2.4 at G0, each with a written record `engineering/increments/DPS-0/SPIKES.md`; (d) at DPS-4b and (c) at DPS-5b entry | Records | Pass/fail and chosen fallback per spike | 0a.10 | L |
| 0c.3 | Counsel brief CR-1..CR-19 compiled and sent; answers tracked as gates per market | Brief + tracker | Sent, dated, owner named | none | M |
| 0c.4 | Founder decisions OD-01, OD-02, OD-03, OD-20; backup schedule OD-26 values | Decision records in `09` | Signed | 0c.2 for OD-01 | S |
| 0c.5 | Legacy `network.phoyev.com` claims takedown plan (estimator, projected rank, stats, testimonials, rates): founder action, replacement copy COUNSEL-REQUIRED | Plan | Owner and date named; takedown executed before any member-facing launch (OD-24) | none | S |
| 0c.6 | G0 record: checklist in 1.6, two-person signature, founder approval | Record | Present | all | S |

Task re-homing (final review; the table above stays the task specification):

| Task | Tranche / first consumer | Note |
|---|---|---|
| 0a.1, 0a.2, 0a.3, 0a.4, 0a.5, 0a.6 | 0-min (G0) | 0a.3 lint also enforces NOT VALID and VALIDATE in separate files |
| 0a.12 (NEW) | 0-min (G0) | PR CI time budget, shard across the six DB slots (`vitest.config.ts` runs one fork, no file parallelism, DB-name guard `nmp_test`..`nmp_test_6`), split fast PR tier from nightly; the suite took 481 s on Node 22 for 257 files and will grow with ~150 new tables' guard suites, sweeps, rehearsal and property tests |
| 0d.1 (NEW) | plan in 0-min; closure gates DPS-1 exit | Re-review the recorded-but-not-re-reviewed security fixes (SEC-B2/B4/B5/B6/BM 'fixed in tree, not re-reviewed', `MASTER_PROJECT_MEMORY.md` B-MKT and B6 blocks) and close TK-B6-20 BEFORE any public route (unauthenticated registration, public token pages, payment webhooks) ships; a lightweight security round also runs at the exit of DPS-1 and DPS-4a; the external pen test stays for G2 |
| 0a.7, 0a.8, 0a.9 | 0-rest, before DPS-1's first new owner-keyed table | |
| 0b.1-0b.5 | 0-rest, before DPS-1 consumes them | 0b.3 DEFAULT is a Postgres-backed shared limiter (zero new infra) unless Redis is added to `docker-compose.yml` and the deploy docs; verified: no Redis in compose or `config.ts`; decision recorded |
| 0a.10, 0a.11, 0b.6 | 0-rest, with DPS-4a | 0a.11: the `pmt` guard must scan RECURSIVELY (the pay guard is non-recursive, `04` s2.1) |
| 0c.1-0c.6 | 0-min | ADR approval limited to the DPS-1 set for G0 |

Parallelism: 0a.1 first; 0a.2-0a.6, 0a.9-0a.11 in parallel after it; 0a.7 and 0a.8 can start immediately (no dependency on CI to write, but cannot be enforced until 0a.1); 0b.* after 0a.7/0a.8 where marked; 0c.* from day one.

Not in DPS-0: any member-facing screen, any new money table, any engine change, any live payment, any change to existing members or balances, back-fill of data (that is DPS-1), real counsel answers.

### 2.4 Spike protocols (each result is a written record; no spike result is assumed)

| Spike | Question | Method | Pass | If fail |
|---|---|---|---|---|
| (a) fulfilled-driven crediting | Does a plan version with `crediting_event = fulfilled` credit `fulfilled_at` into the right period, with byte-identical replay? (`ord/order-checks.ts:55-59` per brief judges) | Golden fixture for one SaaS plan and one service plan; orders with `paid_at` and `fulfilled_at` in different periods; run, commit, replay | `credited_at` = `fulfilled_at`; replay hash identical; no effect on existing committed periods | Option C (H2, credit at paid; needs OD-10 decided) or a small additive engine input behind byte-identical goldens (E-ADR-DPS-10) |
| (b) amount line source (HARD DPS-4 entry criterion for percentage classes) | Can percentage commission be expressed on line amount without engine change, or only on named volumes? The engine snapshot carries tax 0 (`comp/snapshot.ts:211-212`) so `amount_ex_tax` = line amount | Rule on `product_volume_map` named volume carrying minor units vs a primitive reading amount; include a taxed sale, its refund, payment = order = link reconciliation, and `cmn.basis_minor` vs the engine input line byte for byte | Expressible with data only; goldens unchanged; basis equals engine input exactly | Ship only per-unit-volume (flat) classes and refuse percentage classes; volume-as-amount convention, or additive engine input behind goldens |
| (f) platform source namespace and refund semantics | Which `inbound_event.source` prefix gives platform orders STRICT semantics (refund over-quantity refused, `occurred_at` kept in the hash) and a visible health entry? `connector:` sources are clipped and hash-weakened (`ord/event-ingest.ts:88-97`, `ord/inbound.ts:49`) and absent from `int/health.ts:31-37` | Golden: over-quantity platform refund under `api:platform_dps` is refused with `RETURN_EXCEEDS_PURCHASED`; the same under `connector:platform_dps` clips; forged `platform*` source_system via API key refused; health view lists the source | `api:platform_dps` refuses over-quantity refunds and appears in health; forgery refused | Keep `connector:platform_dps` and change `ord` so `fromStore` and the hash exclusion key on a connector registry (golden test) plus a health entry |
| (c) full-payable payout via filter (runs at DPS-5b entry; not needed for G0) | Does a request-driven batch built with the `$3` payee filter (`selection.ts:41-50`) at the full payable pass `payout_batch_line_guard` (0407, 0510), settlement and returned-payment paths? | DB test: batch for selected payees, approve, instruct, settle, return | All guards pass with no change | Keep `withdrawals.mode = batch_only`; request queue deferred; partial lines stay out of scope (separate ADR) |
| (d) allocation replay cost (runs at DPS-4b) | What does mapping result lines to entries cost (`comp/late.ts:175-186`, full-period replay per late group)? | Measure on synthetic periods at several order counts; record growth | Within a budget the engineering lead and founder propose (budget UNSET until then) | Batched or materialised allocation per period; refund-burst throttling |
| (e) market topology | Can the DPS plan live in the existing market with replay byte-identical, or does it need a dedicated market? | Existing market + new plan version at a period boundary; replay all committed periods | Byte-identical replay and no dependency on paid-credited flows | Dedicated market for new offerings with a fresh referral network; copying sponsor edges needs a separate ADR with parallel run, count/hash reconciliation, rollback and founder + counsel sign-off (OD-01) |

### 2.5 DPS-1 task outline (second increment)

| ID | Task | Verification |
|---|---|---|
| 1.1 | Migrations 0910-0919: `registration_request`, `contact_verification*`, `consent_event`, `member_profile`, onboarding tables, `referral_code`, `referral_link`, `referral_touch`, MEMBER type row (second-person), same-owner sponsor trigger, `participant_signal` kinds widened NOT VALID then VALIDATE | Guard tests `reg-guards.test.ts`; catalogue test passes with every new table classified |
| 1.2 | `registerMember()` as one transaction (participant, position, sponsor edge via `enrol()`, portal account, acceptances) | J1 DB assertions; retry safety; concurrent submits produce one member |
| 1.3 | Public routes (`/v1/public/...`), uniform responses, shared limiter, honeypot, per-route CSP and robots | Anonymous-route declarations; enumeration uniformity test; two-node limiter test |
| 1.4 | Web: `/join/[code]`, `/r/[token]`, onboarding, grouped bottom nav, dashboard shell, `bn` catalogue and font subset; Caddy routing fix for static `/join/` (`site/Caddyfile` vs `deploy/README.md:28-36` drift per audit) | Playwright J1 at 390/768 in en and bn; catalogue parity release test |
| 1.5 | Agreement kinds and self-service acceptance gates; `registration.mode` default closed; breached-password check | Gate tests: share link before disclosure refused |
| 1.0 | Prerequisites (tranche 0-rest): catalogue test, horizontal sweep, `tenant_by_host`, `rol`, limiter, mail adapter, nav section, Playwright skeleton; `0d.1` security re-review | Merged before 1.1; catalogue test red on a trial table |
| 1.6 | LAZY get-or-create of `referral_code` and grandfathered `member_profile` the first time an existing member opens Share after accepting the agreement; an eager back-fill run (`rol.backfill_run`, idempotent, resumable, audited, no genealogy writes) only if OD-02 confirms real members | Run twice = same counts; P1-P11 green; merged, pseudonymised, terminated, multi-position edge cases covered |
| 1.7 | Privacy map, export model and erasure blockers for every new table | `b5-guards` privacy-map test and export-model test green |
| 1.8 | Wording-test narrowing ADR (E-ADR-DPS-07) is a precondition: no new UI string containing banned words lands before it | ADR approved; scoped allow-list reviewed by a non-author |

---

## 3. QA plan

### 3.1 Principles

1. Backend first: a feature is not complete until its server-side behaviour is verified at the API and database level (definition of done, 3.11). A screen that renders is not evidence.
2. Money invariants are asserted in every journey and every negative test (3.4).
3. Existing behaviour is protected by running the full existing suite on every PR and by preservation invariants P1-P11 on every migration.
4. Deterministic by construction: injectable clock, fake provider, seeded data; no real network, no real money in any automated test.
5. Tests that encode the old philosophy (wallet word scan, TS-53 regexes) change only through a superseding ADR, are narrowed rather than deleted, and are reviewed by someone other than the author.

### 3.2 Test layers

| # | Layer | Existing base (verified) | New or changed | Runs |
|---|---|---|---|---|
| L1 | Unit / property / golden | Engine, compliance, ledger rules; static no-float/no-Date; goldens (`engineering/context/QA.md`, gap `delivery_strategy.md` D11) | Goldens per offering policy; properties: sum(entries) = result lines, balance = postings after every J6 step, ledger balanced | PR |
| L2 | DB guard | `packages/db/test/*-guards.test.ts`, `migrations.test.ts`, `isolation.test.ts`, `immutability.test.ts` | One `<code>-guards.test.ts` per increment; portal-policy catalogue; pinned policy list; privacy-map and export-model completeness; latest-body diff tests for redefined functions; upgrade rehearsal | PR |
| L3 | API integration | per-module tests with real DB; helpers in `apps/api/test/helpers/index.ts` | Every new route: success, validation, permission, tenant denial, member denial, idempotent replay, audit row, flag-off 404 | PR |
| L4 | Isolation sweeps | TS-21 generated suite; T-B5-40 (`isolation.test.ts:418-439`) | Horizontal member sweep; customer-realm sweeps only if DPS-12; flag-off sweep; anonymous-route declarations | PR |
| L5 | Role matrix and SoD | `apps/api/test/role-matrix.test.ts`, `apps/api/test/authz/role-matrix.test.ts`, `permissions.test.ts` | Rows for each new permission; SoD pairs (policy approver != author, withdrawal screener != batch approver, refund approver != preparer, publish author != publisher) | PR |
| L6 | Journeys J1-J6 (API) | none | Section 3.5; each also with flags off (404) | PR (fast variants) + nightly (full) |
| L7 | Negative matrix | partial per module | Section 3.6 | PR |
| L8 | Browser (Playwright) | `testing/visual` harness with 4 viewports; no Playwright specs | `testing/e2e` J1-J7 at 390x844, 360x640, 768; axe; en/bn parity; a 390x844 J1 smoke on EVERY PR once it exists, the full journeys nightly and pre-release | PR (smoke), nightly and pre-release |
| L9 | Security | Per-increment rounds, SEC register | Section 3.7 | PR (automated) + per increment + pre-G2 pen test |
| L10 | Performance and lock contention | `apps/api/test/bench/*` | Section 3.8 | Nightly baseline, pre-gate |
| L11 | Data preservation | none automated | P1-P11 at rehearsal, back-fill, restore drill | PR (rehearsal), per release (drill) |
| L12 | Regression guard | 257 test files | Ratchet, frozen migrations, golden suite, allowed-change protocol (3.10) | PR |

### 3.3 Environment and runbook

Verified facts (from files read and the audit `site_deploy_testing.md`):
- Root `vitest run` (`package.json` script `test`), single fork, no file parallelism, 30 s timeout (`vitest.config.ts`). Test DB name must be `nmp_test` or `nmp_test_1..6` (`vitest.config.ts:4-5`); `nmp_e2e` is the browser-test DB (`packages/db/src/testing.ts:7`). App role `nmp_app`, URL set in `vitest.config.ts`.
- Authoritative runs: Node 26 (`Dockerfile`/CI) and an ICU `en-US` database; the audit saw failures on Node 22 (4 web Blob tests, cause UNVERIFIED) and on a C-collation DB (one seed-ordering test).
- Tests read `design/stitch/tailwind-theme.json` and `engineering/reference/phase_a/prototype/**`; those folders must not move.
- Docker daemon is absent in the audit container; PostgreSQL 16 binaries exist; Redis is installed but unused by any code; Chrome presence for Playwright is UNVERIFIED.

Runbook (commands from `package.json` and the audit; the `CREATE DATABASE` form is UNVERIFIED and must be checked on first use):

| Step | Command / action | Expect |
|---|---|---|
| 1 | `pnpm install --frozen-lockfile` | lockfile unchanged |
| 2 | Create ICU database for tests, e.g. `CREATE DATABASE nmp_test TEMPLATE template0 LOCALE_PROVIDER icu ICU_LOCALE 'en-US'` (UNVERIFIED form) and the `nmp_app` role per `deploy/db-init.sh` | DB exists |
| 3 | `MIGRATE_DATABASE_URL=postgres://127.0.0.1:5432/nmp_test pnpm db:migrate` (the test helper also migrates, `packages/db/src/testing.ts`) | 0001-0705 then 0900+ apply |
| 4 | `pnpm -s typecheck` and `pnpm exec tsc -p apps/web --noEmit` | clean (TS2742 fix is DPS-0 task 0a.1) |
| 5 | `NMP_TEST_DB=nmp_test_2 pnpm exec vitest run <path>` for one module; `pnpm test` for all | green; record counts against the baseline |
| 6 | `node --test site/leads/server.test.mjs` | 7 pass (audit) |
| 7 | E2E: seed `nmp_e2e`, start API and web, `pnpm exec playwright test` (after 0a.9) | specs green; mail read from `MAIL_DIR` |
| 8 | Upgrade rehearsal and restore drill (after 0a.4, 0a.5) | P1-P11 hold |

Parallel agents or developers each use a distinct `NMP_TEST_DB` slot; never point tests at a database holding real data (`resetTestDb` truncates every table of `nmp_test`, `nmp_test_1..6` and `nmp_e2e` only, `packages/db/src/testing.ts:7,41`; `resetSchemas` in `packages/db/src/migrate.ts:9,37-44` drops the schemas of ANY database matching `^nmp_`; production is `nmp`).

### 3.4 Fixtures, determinism and money invariants

- Fixture values (prices, rates, hold, windows) live in `apps/api/test/fixtures/dps-*.ts`, are labelled test-only, and are never copied into migrations, seeds for non-test tenants, or docs as policy. Journey scripts below use symbols (`PRICE`, `HOLD`, `RATE_FIXTURE`) and compute expected values from the fixture plan.
- Fake payment provider: signs webhooks with a test secret, scripts outcomes, supports replay and out-of-order delivery. `sandbox` adapter must be refused in production by an environment guard test (E-ADR-DPS-08).
- Clock: every time-dependent job accepts `as_of`; tests never sleep.
- Every journey and negative test ends with the invariant checker `assertMoneyInvariants(tenant)`:

| Id | Invariant |
|---|---|
| I-M1 | No `commission_entry` without a paid `order_line` (FK/CHECK) |
| I-M2 | Ledger balanced per entry; `led_balance` per payee equals the sum of postings |
| I-M3 | Sum of allocations per result line equals the line amount; sum of lines equals run gross |
| I-M4 | No UPDATE or DELETE on money, order, ledger or audit rows; reversals are new rows |
| I-M5 | Audit chain verifies for the tenant (`audit.verify_audit_chain`, `0003_audit.sql:88-104` per audit note) |
| I-M6 | Registration, referral, CRM, learning, network and dashboard actions create no `sales_order`, `commission_entry`, `journal_entry`, `posting` or payout rows |
| I-M7 | A replayed webhook or repeated Idempotency-Key creates no second sale, order, entry or request |
| I-M8 | Customer-facing receipts never appear as ledger postings |

### 3.5 Journeys J1-J6 (acceptance scripts)

Common preconditions: fresh tenant (one tenant, one market in the fixture currency), host mapped through `tenant_domain`, test flags on for the journey, mail captured from `MAIL_DIR`, fake provider, fixed `as_of`. Route names are working names from `04`/`05`/`06` and must be confirmed against OpenAPI when built. Each journey is run (a) full path with flags on, (b) flags off: every route 404 and no rows written, (c) in Playwright at 390x844, 360x640 and 768 for the UI steps.

#### J1 New member via referral link (DPS-1)

Fixtures: sponsor member S with an active referral code `CODE_S` (agreements accepted); `registration.mode` open for the market; duplicate matching configured.

| # | Action | Expected (UI / API) | DB assertions |
|---|---|---|---|
| 1 | Visitor opens `/join/CODE_S` | UI: referrer shown per approved display rule; form name, e-mail, phone, password, T&C unticked; no income wording. API: `GET /v1/public/referral/:code` 200 | `referral_touch` row, digest-only (no raw IP/UA); no `participant` row |
| 2 | Visitor opens `/join/UNKNOWN`, a retired code and a self-code | UI: same neutral message for all; form still usable without referrer only if the approved house position exists (OD-23) else refused. API: uniform status/body shape | No touch for unknown; rate-limit counters on shared store |
| 3 | Submit form with all fields, consents, Idempotency-Key | UI: "check your e-mail". API: `POST /v1/public/registrations` 202 uniform | One `registration_request(pending)`; `consent_event` rows with versions; no plaintext password anywhere (scan); no `participant` |
| 4 | Resubmit same e-mail and same key; then a different key | API: same response shape; one request only for same key; uniform for existing member (no existence leak) | Still one request; no second `participant` |
| 5 | Open the captured verification link | UI: success page. API: `POST /v1/public/registrations/:token/verify` | `registerMember()` one tx: `participant`(MEMBER), `position`, `relationship` kind sponsor to S's position, `user_account` realm portal, `agreement_acceptance` with evidence, `member_profile`, onboarding rows; each +1 exactly; `created_by_type` system or service account; token single-use hashed; audit chain verifies |
| 6 | Same link again | API: refused uniformly | No second member |
| 7 | New member signs in, opens dashboard | UI: shell with existing-data widgets only, onboarding step 1 in simple language, en and bn; bottom nav at most 5 tabs plus More. API: `GET /v1/me` has `features` map | None |
| 8 | New member tries to create a share link before accepting disclosure and commission schedule | API: refused with a gate code | No `referral_link` row |
| 9 | Sponsor S opens My Team | UI/API: sees the new member within `genealogy.visibility_policy` (default named_depth 1), no contact data; direct-referral count +1 | None |
| 10 | Assert money inertness | Query counts before/after | I-M6: zero order, entry, journal, posting, payout rows; `ledger_account` for the new member absent or zero-balance |

Negatives (each its own test): invalid/retired/inactive code; self-referral signals; duplicate e-mail creates no second participant; staff e-mail cannot be taken over (`0500:21-25` per audit); duplicate matching hit -> position held and duplicate case; concurrent submits (10 parallel) -> one member; expired request purged by job; registration closed -> 404 for every route; unknown Host header -> uniform not-found; referral code never selects a tenant; two-API-node rate limit; session fixation across register -> login (new session id); password breached -> refused.

#### J2 Product sale and commission attribution (DPS-4), two variants

Fixtures: published offering O (product, plan P1, price row, volume row, refund policy, terms); seller member S with active link; DPS plan version `crediting = fulfilled` and a direct commission policy line (fixture rate); `commissions.eligibility_hold` = `HOLD` fixture; `orders.attribution_precedence` set; customer e-mail E; `as_of` clock.

Variant J2-A (sandbox provider, staging/CI):

| # | Action | Expected (UI / API) | DB assertions |
|---|---|---|---|
| 1 | Customer opens S's offering link `/r/<token>` and the public offering page; compares plans | UI: server-rendered page, price from catalogue, no earnings claims. API: `GET /v1/public/offerings/:slug` | `referral_touch` digest row; no `participant` for customer yet |
| 2 | Select plan, enter e-mail, accept customer terms and refund policy, `POST /v1/public/checkouts` with ids only | UI: summary with server price. API: price taken from published `offering_version`; a tampered client price is ignored | `checkout(created)` + `checkout_line` frozen snapshot; `consent_event` for terms and refund policy |
| 3 | Confirm e-mail by one-time code | UI/API: token page unlocked | OTP hashed, single use |
| 4 | Pay via fake provider session | UI: redirect to hosted session then token return page reading status from DB only | One open `payment_attempt`; `checkout(payment_pending)` |
| 5 | Provider webhook (signed, in window) | API: 200 | `payment_event` insert-only; provider re-query done; exact amount/currency/reference; `payment(verified)`; in ONE tx `sale`, `sale_line`, `entitlement`, `receipt`, customer `participant` (`counts_as_end_customer`), `attribution_decision` recording the winning source; `sale` state `held` (per `05` resolution: no `sales_order` and no `commission_entry` yet; hold shown as a projection) |
| 6 | Customer opens receipt and access page | UI: confirmation, entitlement active | Receipt not in ledger (I-M8) |
| 7 | Replay the same webhook; send it out of order; send a stale one beyond the window | API: no change / refused | I-M7: still one sale; `payment_event` dedup |
| 8 | Seller S opens My Sales and dashboard | UI: sale visible with status "pending - waiting for refund period"; amount of commission NOT shown until a run calculates it; no projection wording. API: `GET /v1/me/sales` | Projection reads `sale_line`; no entry row |
| 9 | Advance clock past `HOLD`; run the release job | API: none | `sales_order`/`order_line` created via `ord receive()` in one transaction under the per-sale lock with `inbound_event.source` = the platform source chosen by spike (f) (default `api:platform_dps`), `source_system = platform:dps`, stored `released_at` reused on retry, `fulfilled_at` = release time; `order_payment_link` row; `commission_entry` (no amount, `order_line_id` set, seller, referrer snapshot, customer, offering/plan, policy version, basis) with status event `pending(awaiting_run)`; servicing set by the existing first-order rule |
| 10 | Staff requests a run for the period; a different person approves per existing run flow | UI: run shows reconcile report (advisory). API: run `calculated` | `result_line` rows; `commission_entry_allocation` rows by largest remainder; I-M3 holds; entry status `pending(awaiting_approval)` |
| 11 | Second person commits the run | UI/API: committed | `led_post_run` entry balanced; entry `approved`; payee payable equals approved allocations (I-M2); engine goldens untouched |
| 12 | Seller views commission breakdown | UI: base, rule text, reason codes, amount after calculation; reference code. API: `GET /v1/me/commissions/:id/breakdown` | Same figures as DB; no other member's identity (explanation rules) |

Variant J2-B (`manual_bank`, the pilot path; DPS-4 and re-run at DPS-6): steps 1-3 as above, then: customer picks bank transfer and receives reference; customer submits evidence (file with sha256) -> `payment(needs_review)`; staff A prepares confirmation, staff B (a different person) confirms against a statement line (reconciliation, not a click); above the configured threshold a second approver is required, threshold unset refuses; DB: evidence document sha256 stored, preparer != confirmer enforced, `payment_reconciliation_item` matched, confirmer limits respected; the sale is not RELEASED until a `payment_reconciliation_item` is matched to a bank-statement line with exact amount, currency and reference (`05` s3.3); then steps 5-12 continue from `payment(verified)`. Extra negatives: same person prepares and confirms -> refused; evidence mismatch amount -> `needs_review`; repeated manual transfers linked to one seller -> `integrity_signal`.

Negative matrix (DPS-4 exit): subscription, retainer or quotation plan refuses checkout (sellable-model rule, 1.4a); partial-amount refund of a released sale without a commission-effect decision refused (R-7b); refund after commit then withdrawal request blocked or reduced (`pending_reversal`); crash between `receive()` and the state flip; refund between hold check and `receive()`; over-quantity platform refund refused with `RETURN_EXCEEDS_PURCHASED`; customer-initiated refund request inside and outside the window, duplicate request, request after release; card declined; provider timeout/unknown outcome; duplicate, out-of-order and replayed webhook; webhook after replay window; amount or currency mismatch; partial payment; late success after expiry (parked, no sale); double purchase (same key, double click, two concurrent checkouts); forged `platform:dps` order via API key refused; self-purchase earns nothing; zero-price or fully discounted order; seller terminated before release; refund before hold (payment refunded, no `ord` touch, `sale_event`); refund after release before commit; refund after commit (late queue, entry `reversed`, `clawback_receivable`, no bank debit); chargeback; replay of the sale webhook after a refund cannot recreate sale or entry; reversal-completeness matrix from `05` section 7.4 (refund before hold, after commit, cancel, chargeback, expiry, failed renewal stub, goodwill) each asserting an entry status event and a ledger-neutral clawback.

#### J3 Service quotation to paid sale (DPS-8b full; DPS-8a runs steps 1, 1b, then a staff-created fixed-price sale replacing steps 2-5)

Fixtures: service offering with plan; delivery team T with one member; approval threshold `QT_APPROVAL` fixture; hold for services = delivery acceptance plus refund window (fixtures).

| # | Action | Expected | DB assertions |
|---|---|---|---|
| 1 | Prospect submits inquiry via member's service link (public form, honeypot, rate limit) | UI: confirmation. API: `POST /v1/public/service-inquiries` | `service_inquiry` + event; attribution touch; no commission artefacts |
| 1b | Staff schedules a consultation (`consultation_booking`); prospect confirms; member attends only with prospect consent | UI: confirmation e-mail (real transport) | `consultation_booking` event; no commission artefacts |
| 2 | Staff creates quotation v1 above `QT_APPROVAL` | UI: requires second approver and step-up | `quotation_version` draft -> in_review; approver != preparer |
| 3 | Approver approves; quote sent | Customer token page shows lines, terms, payment terms | version hash stored; state `sent`; lead (if any) -> Proposal Sent automatically |
| 4 | Customer tampers with price in the accept request | refused | version unchanged |
| 5 | Customer accepts with e-mail OTP | acceptance evidence | `quotation_acceptance`; terms immutable; referrer frozen in `attribution_decision`; second acceptance refused |
| 6 | Deposit billing item paid via provider | payment verified as J2 steps 4-6 | each billing item = its own `sale`/order (`svc:<billing_item_id>`); `service_order` created `in_progress` |
| 7 | Delivery team member updates milestone; unassigned staff opens order | assigned sees; unassigned gets 404 (RESTRICTIVE RLS) | `service_assignment`; member (seller) cannot read deliverables or messages |
| 8 | Customer accepts milestone; final payment | order `completed` | delivery-accepted time recorded |
| 9 | After delivery acceptance plus refund window, release job runs | commission entry only now, on NET fee (pass-through excluded) | `commission_entry` basis excludes `pass_through`; I-M1..M3 |
| 10 | Refund of one milestone | only that unit reversed | entry status event for that unit only |

Negatives: tampered price; double acceptance; unassigned staff; quote expiry; revision creates new version and old cannot be accepted; cancellation pro-rata per setting (unset refuses); no member quote route exists (404); no escrow object exists.

#### J4 Subscription renewal with recurring commission (DPS-7)

Fixtures: subscription plan with renewal SKU volume row and policy line `max_cycles` fixture (second plan with NO recurring policy); fake clock; reminder offsets fixtures (all unset in real config).

| # | Action | Expected | DB assertions |
|---|---|---|---|
| 1 | First cycle paid (as J2) | subscription `active`, cycle 1 paid, entitlement on | `subscription`, `subscription_cycle`(paid), `subscription_event`; first-sale entry per policy |
| 2 | Clock to reminder offset | one reminder e-mail only | `subscription_reminder` unique per cycle/offset |
| 3 | Clock to due; renewal checkout generated; customer pays | cycle 2 paid | order `sub:<id>:2`, ONE order; recurring `commission_entry` only if policy line + renewal-SKU volume + `sub_is_live()` + within `max_cycles` |
| 4 | Next cycle unpaid at due | `past_due`; dunning attempts per setting; no order, no entry | `dunning_attempt`; no `sales_order` for cycle |
| 5 | Dunning exhausted | `suspended` then `expired` after recovery window | entitlement off; `sub_is_live()` false |
| 6 | Payment inside grace on another subscription | back to `active` | continuation, no new first-sale commission |
| 7 | Cancel request | `cancel_requested`, access until `paid_through`, then `cancelled` | no `ord` cancelled event used |
| 8 | Upgrade/downgrade | takes effect at period end | `subscription_change`; proration only if configured |
| 9 | Refund of latest cycle | access revoked; recurring entry reversed through `ord` event with lines | `clawback_receivable` path; entry `reversed` |
| 10 | Daily `sub.integrity.reconcile` | zero orphan recurring entries | job result stored |

Negatives: plan without recurring policy -> no recurring entry; comp/migration/trial origin earns nothing; upline recurring entry impossible while pack row absent; cancel-and-resubscribe inside window earns no new first-sale commission; `renewal_failed` still refused by `ord` (`apps/api/src/modules/ord/event-ingest.ts:139-141` per audit); duplicate renewal webhook; midnight renewal wave (load, 3.8).

#### J5 Network management (DPS-9; direct count already in DPS-1)

Fixtures: member M0 with a two-level downline across three paid sellers, one inactive per the fixture definition (`active member` definition is an unset setting; test uses a fixture value); `named_depth` default 1; restricted market variant with `network.member_view` off.

| # | Action | Expected | DB/contract assertions |
|---|---|---|---|
| 1 | M0 opens My Network list | direct referrals with realised paid sales context, active/inactive per setting, never ranked; sort only by name, joined, status | endpoint exposes no `rank`, `percentile`, `growth` or recruit-count-as-performance field; contract test over OpenAPI |
| 2 | Open level 2 | hidden levels show counts only (named_depth policy) | other members' contact, bank, earnings never present |
| 3 | Team sales and team commissions views | figures from `net` rollups equal ledger/commission facts | rebuild reconciles to control totals; restricted market: team views refused |
| 4 | Optional outline at lg+ | same data as list; phone shows list only | no tree-first dashboard |
| 5 | Cross-member and cross-realm probes | other member's position id -> 404; customer/vendor/API-key sessions refused | horizontal sweep covers new routes |
| 6 | Restricted-market variant | feature off, 404 | flag + `network.member_view` |
| 7 | Scale | list at 100k direct and 1M positions | keyset paging; measured (3.8) |

Negatives: attempt to sort by sales -> refused or ignored (no performance ordering); enrolment-only metric appears nowhere; lead never alters attribution (J5 CRM sub-script: manual Converted refused; upline sees nothing; duplicate contact leaks no owner).

#### J6 Commission to eligible to withdrawal to admin review to processed to ledger (DPS-5b; the balance = postings property test and payout-status steps run in DPS-5a)

Fixtures: member S with approved commission from J2 (committed run), verified bank detail past cooling-off, agreements accepted, `withdrawals.mode = request_queue` for this test tenant only (production stays `batch_only` until CG-08).

| # | Action | Expected | DB assertions |
|---|---|---|---|
| 1 | S opens Earnings & Balance | available = payable minus items blocked by `pay_payee_blockers` minus open requests; pending shown with base and status; lifetime from `run_settlement`; copy has no "wallet" word until the wording ADR changes the scan in the same commit | `GET /v1/me/balance` equals `led_balance` and `payeeBalances`; `balance_reconciliation` job passes |
| 2 | S requests withdrawal (full withdrawable only) with step-up and second-channel confirmation | request `requested` -> `confirmed` | `withdrawal_request`, events; destination pinned to the post-cooling-off `bank_detail` version; bigint validation; per-payee advisory lock |
| 3 | Duplicate submit and 20 concurrent submits | one request; total never exceeds withdrawable | property test; I-M7 |
| 4 | Staff screener reviews | `screening`; screener != batch approver | itg checks run; reason codes on reject/hold |
| 5 | Preparer builds batch `source=requests`; submitter and approver (all distinct) | batch lines = full payable of requested payees only (via `$3` filter) | existing DB triggers untouched; instruction HMAC signed |
| 6 | Dispatch via `bank_file_csv`; settle from result file | request `settled` | ledger entry for payout balanced; `payout_in_transit` cleared; I-M2 |
| 7 | Returned-payment path | request `returned`, payable restored, case opened | ledger reversal entry; balance equals postings |
| 8 | S views history | statuses and member-safe descriptions | no stored balance column anywhere (schema scan); static test: `wal` never writes postings |
| 9 | Refund after payout (J2 variant) | receivable shown with ageing; netted against future commission | `clawback_receivable`, never a bank debit |

Negatives: held payee cannot request; destination change inside cooling-off blocked; unconfirmed request expires; member cancels before batching; request without step-up; request for more than withdrawable; request by a payee with `no_bank_details`/`tax_profile` blocker; screener tries to approve own batch (refused); sandbox adapter in production refused; unauthorised role calls `POST /v1/withdrawals/:id/screen`; second-channel confirmation absent in production environment -> mode cannot leave `batch_only`.

#### J7 Sales Center: create, share, track (DPS-4c basic, DPS-9 full; final review)

Fixtures: member S with agreements and disclosure accepted; offering O published; approved share text for O in `en` and `bn` (OD-30); shared limiter.

| # | Action | Expected | DB/contract assertions |
|---|---|---|---|
| 1 | S creates a personal link and an offering link (and a service link once DPS-8a ships) | Link rows with random tokens, no `position_ref`; invite link absent while `link_policy` is off | `referral_link` rows; no money rows (I-M6) |
| 2 | S opens the ShareSheet, copies, shares to WhatsApp and Facebook | URL built SERVER-SIDE from the link row; share text is the approved version only; disabled states show a plain reason (disclosure not acknowledged, not eligible) | No client-supplied URL accepted; Playwright at 390 px |
| 3 | Visitor opens the link | Touch counted digest-only; preview tags render (link-preview spike) | `referral_touch` |
| 4 | Visitor buys (J2) | Sale attributed to S per `orders.attribution_precedence` | `attribution_decision` evidence |
| 5 | S opens funnel | Clicks, leads (DPS-9), customers, net sales, conversion with the fixed definitions (MR-72) | Funnel equals net of refunds; no peer/upline/rank data |
| 6 | Staff opens attribution correction case (DPS-9) | Two-person; history preserved | `sales_order` set-once columns untouched |
Negatives: forged client URL; share before disclosure acknowledged; ineligible offering; terminated member's link stops crediting while touches keep logging.

### 3.5a Dashboard widget acceptance per increment (final review)

The founder's nine dashboard figures arrive in stages; each stage's widget set is a named test, and 'omitted with a stated reason' is asserted as a POSITIVE test.

| Increment | Widgets present (source, flag) | Omitted with stated reason (asserted) |
|---|---|---|
| DPS-1 | Shell, referrals (direct count), shortcuts to Share/Marketplace | earnings, balance, sales, customers, subscriptions, network performance, pending commissions |
| DPS-4c | Sales, recent transactions, shortcuts, window selector; pending commissions shows the dated status timeline, amount OFF until OD-32 and the ADR | active customers (OD-14 unset), subscriptions sold (DPS-7), network performance (DPS-9) |
| DPS-5a | Earnings (posted entries), available balance (the wallet-area definition verbatim) | as above |
| DPS-7 | Active subscriptions sold (`sub_is_live()`) | |
| DPS-9 | Network performance (realised sales aggregates inside `named_depth`), active customers once OD-14 is set | |

### 3.6 Negative, unauthorised-access and fraud matrix (cross-journey)

| Id | Area | Cases (each asserts I-M1..I-M8 where relevant and writes an audit row) |
|---|---|---|
| N1 | Unauthorised access | Role x route matrix for every new permission; staff without permission 403; member on staff route 401/403/404; staff on member route; vendor realm; API key scopes; support-session exclusions (`SUPPORT_EXCLUDED_PERMISSIONS` for sensitive permissions); IDOR by id on every `/v1/me/**` route; token pages: wrong token, expired token, reused token |
| N2 | Payments | Section J2 matrix plus provider outage during checkout (checkout stays recoverable), refund API failure (stays `approved`, retried idempotently), settlement import mismatch -> exception queue |
| N3 | Refunds and reversals | Before hold, after release, after commit, after payout, partial (amount-only refund on a commissionable line is a blocking exception), chargeback, chargeback reversed; reversal rows are new rows |
| N4 | Duplicates | Same Idempotency-Key, double click, two concurrent checkouts, second active subscription of the same plan (policy configurable) |
| N5 | Cancellation and expiry | Immediate vs end of term; recurring stops; reactivation window |
| N6 | Fraud and integrity | Self-purchase, self-referral, shared device/payment fingerprint, subscribe-cancel loops, recruitment-only commission (guardrail predicates; `enrolment_only_pay` exists at `apps/api/src/modules/cpl/guardrail-checks.ts:43-117` per audit), commission on unpaid or test order, manual adjustment without second person, duplicate sign-up cluster, hold release by the same person who placed it |
| N7 | Compliance gates | Registration closed per market; Bangladesh-coded draft market cannot go live without `counsel_confirmed`; empty pack incomplete; risk acceptance cannot substitute; team/upline/recurring-upline kinds refused without pack row; offering cannot publish without refund policy; banned term blocks asset approval |
| N8 | Flags | Flag off: 404 and no rows; flag on for allowlist only; kill switch stops checkout but webhooks, refunds and reversals still process |

### 3.7 Security tests

| Id | Test | Evidence |
|---|---|---|
| S1 | Webhook signature on raw body, timestamp window from setting, replay, forged provider id | L3 tests with fake provider |
| S2 | SSRF on every new outbound call (adapters, webhooks, link previews) | extend existing guard tests |
| S3 | Upload handling: type sniffing, size, storage path traversal, scan state, serving headers, Range | `res` guard tests |
| S4 | Mass assignment: zod strict objects; client cannot send price, rate, status or owner | per-route test |
| S5 | Enumeration uniformity on public routes (codes, e-mails, tokens): status, body shape, timing within tolerance | public-route suite |
| S6 | Session fixation and cookie flags across register -> login; capture cookie Lax and distinct from the Strict session cookie (E-ADR-DPS-18) | L3/L8 |
| S7 | CSRF and per-route CSP on new POSTs and checkout/return pages | web proxy tests |
| S8 | SQL injection on filters and sort params; column allow-lists | per-list tests |
| S9 | Secrets in logs, receipts, errors; dependency audit and secret scan | CI |
| S10 | Rate limits on shared store across two API nodes | two-process test |
| S11 | TK-B6-20 security re-review backlog closed; external penetration test before G2 | CG-14 |
| S12 | Money-endpoint authorisation: approve own change refused (SoD pairs), step-up required, idempotent | L5 |

### 3.8 Performance and lock-contention tests

All budgets UNSET until baselined and approved. Method: measure first (nightly job writes JSON like `apps/api/test/bench/*.results.json`), then propose budgets. Items: concurrent audited writes in one tenant (audit chain takes a tenant-wide advisory lock per insert, `0003:56` per brief); webhook burst against the market ledger lock; sign-up burst (genealogy lock + read-model rebuild + audit lock); midnight renewal wave; allocation replay cost (spike d); dashboard and network list at the largest expected member count (count UNKNOWN, founder to supply); `net` rollup rebuild at 1M positions; page weights per page class (existing statement page is over its 150 KB budget, 179.3 KB per the audit, BUG-132) measured on throttled mobile; Bengali font weight; 300 ms p95 intent for dashboards, measured, not assumed.

### 3.9 Data-preservation invariants (L11)

Origin: gap note `delivery_strategy.md` section 5.3. Asserted before and after every migration batch, in the CI upgrade rehearsal, after every back-fill run and in every restore drill.

| # | Invariant |
|---|---|
| P1 | `schema_migration` rows 0001-0705 unchanged (version, name, checksum) |
| P2 | Row counts equal for participant, position, relationship, position_ownership, customer_servicing, sales_order, order_line, order_event, run, result_line, journal_entry, posting, ledger_account, payout_batch, payout_instruction, tax_line; audit only grows |
| P3 | `led_balance` per ledger account equal |
| P4 | Per-payee payable, in-transit and receivable equal |
| P5 | `audit.verify_audit_chain` true for every tenant |
| P6 | Replay of one committed run per market reproduces the stored result hash |
| P7 | Genealogy read model rebuild equals stored `path_node` for sampled subtrees |
| P8 | A sample payee's `GET /v1/me/statements` response byte-identical |
| P9 | Existing portal and staff sign-ins work with unchanged credentials, locale, MFA |
| P10 | RLS, policy-list, export-model and privacy-map catalogue tests pass |
| P11 | OpenAPI diff is additive only (no path, field or enum value removed) |

### 3.10 Regression guards for the existing ~5,600 tests

Baseline: `engineering/MASTER_PROJECT_MEMORY.md:13` records 257 files, 5602 passed, 0 failed, 168 s, with `nmp_test_3` reset to 0705 (documentation claim). I verified 257 test files with `find apps packages -name '*.test.ts*'`. The audit measured 5519 tests collected on a scratch copy under Node 22 and a C-collation DB (`audit/site_deploy_testing.md`), so the exact total is not agreed (I-4). DPS-0 task 0a.2 re-establishes the authoritative number on Node 26 and an ICU database; all guards use that recorded baseline.

| Guard | Mechanism |
|---|---|
| G-1 Full suite on every PR | `ci.yml` (0a.1); deploy `needs` it |
| G-2 No silent shrinkage | Ratchet script: test-file count and test count may not fall below baseline; any removal needs a dated entry in a change log with ADR or bug reference and reviewer |
| G-3 No skip/only | Lint rejects `.skip`, `.only`, `.todo` additions in existing files without log entry |
| G-4 Frozen migrations | 0001-0705 byte-frozen (0a.3); upgrade rehearsal (0a.4) |
| G-5 Engine and compliance goldens | Byte-identical for any plan-data change; replay check on pre-existing committed runs after every increment touching `ord`, `cmn`, `comp`, `led` |
| G-6 Structural tests untouched | `pay/network-guard.test.ts`, `packages/engine/test/static.test.ts` (no float/Date), T-B5-40 sweep, TS-21 isolation suite, `permissions.test.ts` pin, policy-list equality, export-model and privacy-map tests: may be extended, never relaxed |
| G-7 Old-philosophy tests | The word scan `apps/web/src/refused-content.test.ts:6-14`, TS-53 regexes (`team-rank.test.tsx:158-161`, `overview.test.tsx:167-168`), `rpt/dashboards.test.ts:84`, `comp/portal.test.ts:63` change ONLY after E-ADR-DPS-07 (and ADR-06 for "wallet"), in the same commit as the narrowed scope, by scoped allow-list of approved catalogue keys/files, reviewer != author. Each narrowed scan keeps a positive control: a banned term in a non-allow-listed file still fails. BR-HON-01 bans on projections, leaderboards, targets, streaks and growth deltas stay |
| G-8 Latest-body diff tests | Every redefined SQL function is copied from its newest body (list in brief section 9) and a test diffs the new body against the old minus the intended change |
| G-9 Backward-compatible API | OpenAPI additive diff (P11); existing `/portal/*` paths and nav keys preserved with redirects (audit `web_ui_system.md` hazard) |
| G-10 Existing flows keep working | Staff enrolment and invitation tests unchanged; existing members never blocked from what they do today (`agreements.reacceptance_blocks` unset) |
| G-11 Revert rehearsal | Before G2, one rehearsal that turns every flag off on a staging copy and re-runs P1-P11 plus the existing suite |

### 3.11 Definition of done

Feature (any ticket):
1. Backend verification record (BVR) in the PR: route(s) and module facade used; authorisation row (permission or member-owner policy); isolation case (tenant and member-vs-member; flag-off 404); input validation and error codes; idempotency where it creates or moves anything; audit row asserted; RLS policy and catalogue entry; privacy-map and export-model entry for personal data; migration is additive with a latest-body diff where a function is redefined.
2. Server-side verification of all money: client never supplies price, rate, status, owner, amount; amounts are bigint minor units; invariants I-M1..I-M8 asserted.
3. UI claims are backed by an API contract test returning the same figure as the database; at least one Playwright spec drives the real API and database (no mocked network, no fixture-only data in a shipped screen).
4. Reviewed by someone who did not write it; for money tables, migration reviewer != author.
5. No existing test removed, skipped or relaxed outside G-7; ratchet green.
6. Documentation updated (section 4) and the increment HANDOFF lists what was verified and what was not.

Increment: all exit criteria of its card met by tests named in its PLAN; P1-P11 green; flag defaults off; restore drill current for any increment with a money-table migration; an unmet or UNVERIFIED item is listed in HANDOFF with an owner, never silently dropped.

Gate: section 1.6.

### 3.12 Test pack by increment (what ships with it)

| Inc | New automated tests |
|---|---|
| DPS-0 | CI, ratchet, freeze/order lint, upgrade rehearsal, restore drill, P1-P11 library, portal-policy catalogue, horizontal sweep, anonymous declarations, flag-off sweep, `tenant_by_host`, limiter two-node, `platform:` refusal, boundary skeletons, Playwright skeleton |
| DPS-1 | `reg-guards`, J1 API and Playwright, enumeration, duplicate and takeover negatives, back-fill idempotency, bn parity, privacy map |
| DPS-2 | `cat-guards`, publish preconditions incl. delivery/data terms, SKU immutability, `ord` facade volume export and 'changes from now' test, role matrix rows, marketplace browse/compare Playwright spec, marketplace budget measurement |
| DPS-3 | `itg-guards`, `lgl-guards`, hold block parity (batch selection vs portal), guardrail golden, BD gate tests, wording narrowing with positive controls |
| DPS-4 | `pmt`/`chk`/`cmn` guards, J2-A and J2-B, J7 (basic), negative and reversal matrices incl. R-7b, `pending_reversal`, crash-injection, sellable-model refusal, namespace forgery and strict refund semantics, property tests, G1 evidence |
| DPS-5 | 5a: `wal-guards`, property balance = postings, no-stored-balance scan, static no-posting test active, gross-vs-net reconcile property test; 5b: J6, concurrency, batch-cancelled and instruction-failed paths |
| DPS-6 | Security round, pen-test retest, load and contention suite, kill-switch drill, G-11 revert rehearsal, J2-B pilot dry run |
| DPS-7 | J4, clock-driven renewal waves, orphan-recurring reconcile |
| DPS-8 | 8a: J3-lite, consultation, fixed-price service sale; 8b: J3 full, RESTRICTIVE RLS delivery-team tests, milestone refund |
| DPS-9 | J5, J7 full, ranking-absence contract test, CRM isolation, rollup rebuild, scale, widget acceptance table |
| DPS-10 | quiz-key leakage, withdrawal visibility, gate-never-blocks-payout |
| DPS-11 | figure definition/as-of tests, reconciliation card ties, forbidden-field scan |
| DPS-12 | customer-realm sweeps first |
| DPS-13 | per-market gate tests, claim-flow takeover tests (if built) |

---

## 4. Documentation upkeep

Rules: documentation changes ship in the same PR as the behaviour; the PR template adds a checklist; stale documents are fixed once, not annotated.

| Trigger | Document | Action |
|---|---|---|
| Every ADR | `engineering/ARCHITECTURE_DECISION_LOG.md`, `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md` | Add E-ADR-DPS-nn; mark X/DEC rows "superseded by" (never delete, E-ADR-16) |
| Every increment start | `engineering/increments/<inc>/PLAN.md` | Scope, row-level requirement ids from `03`, test list, decisions needed, rollback notes |
| Every increment end | `engineering/increments/<inc>/HANDOFF.md` | What was verified (with test names), what was not, open items |
| New requirements | `product-documentation/09-governance/traceability-data/spec.json` -> regenerate `engineering/TRACEABILITY.md` | New FR rows; new TS ids from TS-72 (`engineering/context/QA.md` table ends at TS-71, line 236) |
| Behaviour change | `engineering/context/{DATABASE,API,UI_UX,QA,SECURITY_IAM_TENANCY,MONEY}.md` | Update; fix `DATABASE.md` table-count drift once (docs say 75 tables; audit counts 113) |
| Memory | `engineering/MASTER_PROJECT_MEMORY.md` | One block per increment; update migration-range line (`MASTER_PROJECT_MEMORY.md:87`); keep under its own length rule by compressing old blocks; record test baseline |
| Registers | `BUG_REGISTER.md`, `TECHNICAL_DEBT_REGISTER.md`, `RELEASE_NOTES.md`, `TASK_REGISTRY.md` | Findings from sweeps, shortcuts as TD rows, release notes per gate |
| Ops | `deploy/README.md`, `.env.example`, runbooks | Backup, restore drill, Caddy snippet (stale vs `site/Caddyfile`), production vs staging, flags, kill switches, back-fill |
| Design | `engineering/DESIGN_IMPLEMENTATION_GUIDELINES.md` | Amendment for screens with no Stitch drawing; wording scope after E-ADR-DPS-07 |
| Public/member copy | Claims register | Every published number, testimonial, refund and earnings statement has source, approver and date (X-02); nothing publishes without two-person approval |
| Transformation docs | `engineering/transformation/00..09` | Update status tables when a gate passes; do not duplicate in HANDOFF |

---

## 5. Rollout and rollback plan

### 5.1 Environment ladder

| Env | Data | Purpose | Notes |
|---|---|---|---|
| E0 dev | `nmp_dev`, synthetic | Development | seed refuses production (`apps/api/src/seed.ts` per audit) |
| E1 CI | ephemeral Postgres 16 ICU | Every PR | full suite, rehearsal |
| E2 staging | current VPS stack `nmp`, synthetic only | Internal G1 | `deploy/README.md:44-45`: not production, no backups until 0a.5; must never hold real data |
| E3 production | separate compose project, DB, secrets, hosting (OD-21) | Pilot then general | provisioned EARLY by the DPS-6b track (hosting chosen from DPS-1) so backup, restore, PITR and deploy are rehearsed on production-shaped infrastructure before G2; never the staging database |

### 5.2 Flag ladder

Stages per flag and per market: `off` (default, unset = off) -> `staff_only` -> `allowlist` (pilot cohort, `rollout_allowlist`) -> `on`. Promotion needs: tests green, BVR, owner approval recorded in the setting version (approval-gated setting), and for `allowlist`/`on` the gate in 1.6. Flags gate exposure only. They never gate: ledger writes, webhook ingestion, refunds, reversals, back-fill verification. Kill switch = set the flag to `off`: checkout and new registration stop; in-flight payments are still finalised by webhooks; refunds and reversals continue.

Suggested enable order after G2 (each an independent decision): registration for the pilot cohort -> catalogue -> checkout (manual_bank) -> earnings view -> withdrawals (stays `batch_only` until CG-08) -> later dark features in DPS order of value (founder choice).

### 5.3 Per-release deployment procedure (applies from DPS-0 onward; every deploy needs explicit human approval)

| Step | Action | Abort rule |
|---|---|---|
| 1 | CI green on the merge commit; ratchet and freeze lint pass | any red |
| 2 | Pre-flight: check pending migrations against N/N-1 rule (migration N works with image N-1; no drops or renames for two releases; CHECK widenings NOT VALID then VALIDATE) | violation |
| 3 | `deploy/backup.sh` (database + uploads); verify file written and size > 0 | backup fails -> deploy aborts |
| 4 | Migrate | failure -> stop; images unchanged; fix forward or restore (5.4) |
| 5 | Start new image; health check (existing `/v1/me` returns 401 probe, `deploy/deploy.sh:21-25`, plus an extended smoke: P-subset counts, one authenticated read, webhook endpoint reachable) | unhealthy -> image rollback (existing logic `deploy.sh:34-44`) |
| 6 | Record deployed tag, run P1-P11 subset | mismatch -> treat as incident, flags off |
| 7 | Flag changes are separate approved actions after the deploy | n/a |

Money-table migrations additionally need: restore drill current, reviewer != author, and a statement in the PR of which P-invariants the migration could affect.

### 5.4 Rollback matrix

| Situation | Action | Never |
|---|---|---|
| CI red or review rejects | do not merge | merge with skipped tests |
| Migration fails mid-way | transaction rolls back (per-file transaction in runner); fix forward | edit an applied migration (checksum refusal) |
| New image unhealthy before traffic | automatic image rollback; schema stays (additive, compatible with N-1) | drop columns to "undo" |
| Data fault found BEFORE real traffic | restore from the pre-deploy backup to a scratch DB first, verify P1-P11, then promote | restore over production without a verified copy |
| Defect found AFTER real traffic | set the flag off; fix forward with a new migration; compensating rows, never updates; corrections of money via late queue, adjustments, clawback, write-off case | restore a backup that discards real transactions; edit or delete ledger/order/audit rows |
| Payment provider issue | switch checkout flag off; manual reconciliation queue for in-flight; refunds continue | disable webhooks |
| Commission policy mistake | new policy/plan version effective at the next period boundary with notice; shortening notice is COUNSEL-REQUIRED | retroactive edit |
| Wrong referral attribution | staff attribution correction case (two-person); frozen history preserved | edit `sales_order` (set-once) |
| Back-fill problem | back-fill writes only new rows: mark the run failed, delete nothing existing; rerun after fix (idempotent) | touch genealogy |
| Suspected fraud wave | `itg` holds (hold-for-review), pause withdrawals via mode, never silent block of a customer sale | automatic forfeiture or termination |
| Total environment loss | restore latest backup to new host; run P1-P11; replay last committed run | skip verification |

Data safety summary: existing members, network relationships, wallet-equivalent balances (ledger postings) and transaction histories are never updated or deleted by any DPS migration; the only back-fill is new rows; preservation is proved by P1-P11 at rehearsal, back-fill and drill.

### 5.5 Pilot controls (G2)

- Cohort and exposure by `rollout_allowlist` (members) and per-market flags; cohort size, per-day payment limits and per-confirmer limits are configuration, UNSET until the business approves (PROPOSED DEFAULT: none ships).
- manual_bank only; two-person confirmation; statement reconciliation every business day during the pilot (cadence UNSET).
- Reconcile advisory for the first two pilot runs; promotion to a hard gate by separate ADR after two consecutive clean runs (CG-17).
- Daily integrity review of `itg` signals; weekly commerce/commission/ledger reconciliation card (DPS-11 shape, manual before then).
- Stop conditions (thresholds UNSET, business to set): any I-M violation, any P-invariant mismatch, unexplained payment mismatch, failed restore drill, security finding of high severity, complaint backlog beyond SLA.
- Communications: disclosures, refund policy and complaint route published before the first sale; legacy site claims removed first (OD-24, CG-07).

### 5.6 Monitoring needed before G2 (design only; thresholds UNSET)

Payment verification latency and `needs_review` age; webhook failure and replay counts; held-sale age past the hold; reconcile discrepancies; withdrawal queue age; audit-chain insert latency and lock waits; ledger lock waits; job lag (release, renewal, due-scan, reconciliation); error rates per route; backup age and last drill date; flag state changes. Observability stack is not chosen (TD-04 per audit); selecting it is part of G-PROD.

---

## 6. Open issues and unknowns found while planning

| Id | Issue | Effect | Proposed handling |
|---|---|---|---|
| I-1 | The brief calls DPS-0 "small"; its original scope spans CI, ops, platform seams, spikes, ADRs and counsel brief (23 tasks) | Schedule risk if treated as a one-week task | RESOLVED: two tranches under one increment id (1.4, 2.2): 0-min gates a light G0; 0-rest is just-in-time before DPS-1's first new table |
| I-2 | Reserved per-increment migration ranges (0900-1059) conflict with a lint that requires new numbers above the highest on main, and with the runner applying any unapplied file regardless of number (`migrate.ts:84-92` per gap note H5); building DPS-10 (1020) before DPS-9 (1000) would make DPS-9's files "out of order" | Rejected merges or silent out-of-order apply on existing DBs | Treat ranges as reservations; assign the real number at merge as next free; renumber an unmerged increment's files when build order deviates; lint stays strict. Needs engineering lead confirmation (OD-20) |
| I-3 | Effort: the 40-60 engineer-month figure is WITHDRAWN; `03` gives 628-1768 indicative engineer-weeks (double-counted, assumption bands) | Founder expectations | No dates here; two estimates (build effort calibrated on B1..B-MKT actuals; elapsed critical path of human/external gates) produced at DPS-0 exit (1.2); named roster OD-X11 before G0 |
| I-4 | Test baseline: 5602 passed (MASTER:13) vs 5519 collected in the audit scratch copy | Ratchet needs an agreed number | Task 0a.2 |
| I-5 | Phases 1-10 are not enumerated in the supplied founder text (assumption A-1) | Labels only; the founder-keyed traceability matrix `00b` is phase-independent | Founder confirms the real phase list (OD-37) |
| I-6 | Hold representation during H1: the earlier brief wording showed `pending(hold)` entries while requiring `order_line_id NOT NULL` | J2 step 5/8/9 assertions depend on it | RESOLVED: entries are created at release only; the pre-release record is a projection served by a SECURITY DEFINER function (`05` s7.1; `04` s13.3/13.4 and `03` CE-11/CE-16 rewritten; E-ADR-DPS-09 as amended in `02b`) |
| I-7 | E-ADR-DPS-20 and -21 are in the ADR list but the DPS-0 scope wording says 01..19; CG-01 says 01..21 | Gate ambiguity | RESOLVED: G0 needs the DPS-1 set (01, 04, 05, 07, 18, 19); every other ADR is approved before its dependent increment (`02b` gate column; CG-01 'before any dependent increment'); 20 and 21 before DPS-9 |
| I-8 | Second-channel confirmation, e-mail verification and notifications need a real transport; none exists (`lib/mailer.ts` file drop per audit) and provider is UNSET (OD-19) | J1 and J6 cannot run in production; DPS-5 mode cannot leave `batch_only` | Adapter in 0b.4; provider decision before G2 |
| I-9 | Pilot payment is `manual_bank` (staff-confirmed transfer): the main J2 path of the pilot is operationally heavy and its fraud controls are procedural | Pilot throughput and risk | J2-B is a first-class acceptance script; limits and thresholds unset until business sets them |
| I-10 | DPS-8 depended on DPS-7 only for retainers and shared billing | Order of dark features | RESOLVED structurally: DPS-8a is independent of DPS-7 (1.4); whether it joins the pilot is OD-29 |
| I-11 | Playwright launch, Redis for the shared limiter and the ICU `CREATE DATABASE` form are UNVERIFIED in this environment | CI setup surprises | Verify in 0a.1, 0a.9, 0b.3 |
| I-12 | Real counsel and provider lead times are UNKNOWN | G2 date cannot be estimated | Start tracks on day one; roadmap gives order, not dates |
| I-14 | `connector:` source prefix carries store semantics in `ord` (refund clipping, hash, no health entry) | Weakens the over-refund guard the design relies on | Spike (f); default `api:platform_dps` (`04` s5.2) |
| I-15 | The structured planning output (ADR texts, OD/CG lists, increment list) the design brief s14 points at is not committed | Provenance of IDs | `02b`, `07` s15, `09`, `08` now carry the texts; see `README.md` |
| I-16 | No pilot market is named; Bangladesh needs counsel answers that may take long | The build could finish with no market in which sales can legally open | OD-27 before G0; if Bangladesh, counsel on the critical path with a stop-at-G1 fallback; if another market, defer the `bn` locale/font subset work (`06`) until chosen |
| I-13 | Whether real members or balances exist outside this repo (OD-02) is UNVERIFIED (`deploy/README.md:44-45` says staging is synthetic) | Could add DPS-13 legacy claim and IMP/MIG work earlier | Founder answers OD-02 in DPS-0 |

## 7. Evidence ledger (files read for this document)

| Claim | Evidence |
|---|---|
| CI is typecheck only; deploy depends on it only for typecheck | `.github/workflows/deploy.yml:21-30` |
| Deploy migrates before health check, rolls back images only, no backup | `deploy/deploy.sh:31-44`; `deploy/README.md:44-45` |
| Vitest config: single fork, DB name guard, 30 s timeout | `vitest.config.ts` |
| Test DB guard regex includes `nmp_e2e` | `packages/db/src/testing.ts:7`; `resetTestDb` at :41 |
| Portal-session sweep excludes `/v1/me` | `apps/api/test/isolation/isolation.test.ts:418-439` |
| `apiSourceSystem` refuses only shopify/woocommerce | `apps/api/src/modules/ord/schemas.ts:11-12` |
| Payee filter `$3` in selection | `apps/api/src/modules/pay/selection.ts:41-50` |
| pay/** network guard test | `apps/api/src/modules/pay/network-guard.test.ts` |
| Word "wallet" scan | `apps/web/src/refused-content.test.ts:6-14` |
| Migration file regex four digits | `packages/db/src/migrate.ts:8` |
| 257 test files | `find apps packages -name '*.test.ts*'` |
| Baseline claim, standing instruction, migration bands | `engineering/MASTER_PROJECT_MEMORY.md:13, 62, 87` |
| TS ids end at TS-71 | `engineering/context/QA.md:236` |
| Hold/entry resolution | `05_COMMERCE_SUBSCRIPTION_AND_COMMISSION_SPEC.md:392` |
| Increment, ADR, OD, CG, gate IDs | `design/00_DESIGN_BRIEF.md` and the supplied brief JSON |
| Requirement rows and area-to-increment mapping | `03_GAP_ANALYSIS_MATRIX.md` sections 3, 5, 6 |
| P1-P11, journey seeds, runbook facts | `gap/delivery_strategy.md` sections 2, 5.3, 6; `audit/site_deploy_testing.md` |
