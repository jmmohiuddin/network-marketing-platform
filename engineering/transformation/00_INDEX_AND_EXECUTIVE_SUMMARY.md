# 00 - Index and Executive Summary: Digital Network Product and Services (DPS) transformation

Status: DESIGN ONLY. No source code, migration, deploy file or existing engineering doc was changed. All transformation documents live in `engineering/transformation/`. This version incorporates the FINAL REVIEW pass (provenance, verified code corrections, compliance and financial-safety gaps, coverage and feasibility fixes); `README.md` explains provenance and how to re-run the checks.
Audience: founder (sections 2-4), then engineering lead, counsel, finance/ops (section 1 tells each where to go).

Evidence tags used everywhere in this doc set:

| Tag | Meaning |
|---|---|
| `path:line` | Fact verified in a file that was read. |
| UNVERIFIED | Not confirmed in code or documents. Never treat as fact. |
| COUNSEL-REQUIRED | Legal position needs written confirmation from counsel (or tax adviser). Nothing here asserts any law as settled. |
| PROPOSED DEFAULT | A suggested configurable value or rule, stored as data, unset until the business approves it. No rate, threshold, window or fee in this set is policy. |
| CONFLICT | The vision contradicts a recorded decision (X-nn / DEC-nn / E-ADR-nn); needs a superseding ADR, not silent drift. |

---

## 1. Document set index and reading order

### 1.1 Index

| File | Purpose | Written from |
|---|---|---|
| `README.md` | Provenance (what is and is not committed), conventions, how to run the two checks (`tools/check_citations.py`, `tools/gen_row_ownership.py`) | final review |
| `00_INDEX_AND_EXECUTIVE_SUMMARY.md` (this file) | Index, founder summary, decisions needed, what is not being done, glossary, ID schemes | design brief + audit + gap |
| `00b_FOUNDER_TRACEABILITY.md` | Founder sections and sub-items mapped to doc section, owner increment, named acceptance test and status | final review |
| `01_PLATFORM_AUDIT.md` | What the existing platform really does, per subsystem, with `path:line` evidence | `audit/*.md` (12 notes) |
| `02_BUSINESS_MODEL_AND_ADR_CONFLICTS.md` | Vision vs the never-build register (X-01..X-24, DEC-xx); each conflict and its superseding ADR (E-ADR-DPS-01..21) | `audit/decisions_conflicts.md` |
| `02b_ADR_PACK_DRAFT.md` | The ADR decision texts E-ADR-DPS-01..21 (PROPOSED, not approved) plus final-review amendments R-1..R-10 | reconstructed from the originating planning output |
| `03_GAP_ANALYSIS_MATRIX.md` | Vision requirement by requirement: exists / enhance / new, size, risk | `gap/*.md` (16 notes) |
| `03b_ROW_OWNERSHIP.md` | GENERATED: every one of the 541 `03` rows with exactly one owner increment | `tools/gen_row_ownership.py` |
| `04_TARGET_ARCHITECTURE.md` | Chosen architecture, modules, tables, state machines, tenancy, data preservation | `design/00_DESIGN_BRIEF.md` |
| `05_COMMERCE_SUBSCRIPTION_AND_COMMISSION_SPEC.md` | Catalogue, checkout, payments, subscriptions, services, commission policy and per-sale record, wallet and withdrawals | brief sections 3-7 |
| `06_UX_IA_ONBOARDING_AND_MOBILE.md` | Member/admin navigation, dashboard, onboarding, Sales Center, mobile-first rules, i18n (Bengali) | `gap/member_dashboard_ux.md`, `registration_onboarding.md`, `sales_center.md`, `web_ui_system.md` |
| `07_COMPLIANCE_INTEGRITY_AND_DISCLOSURES.md` | Integrity controls, legal gating, earnings disclosure, claims, Bangladesh position, counsel brief | `gap/integrity_compliance.md`, `audit/compliance_bangladesh.md` |
| `08_ROADMAP_INCREMENTS_AND_QA_PLAN.md` | DPS-0..DPS-14 (with slices), candidate DPS-A, gates, migrations, rollout, test strategy, journeys J1-J7, preservation invariants P1-P11 | brief sections 9-12, `gap/delivery_strategy.md` |
| `09_OPEN_DECISIONS_AND_DEFAULTS.md` | OD-01..OD-37 plus the OD-X series with owner, PROPOSED DEFAULT, what each blocks; MR-nn missing business rules | brief open decisions + final review |

Evidence base (read-only inputs, not rewritten here):

| Folder | Content |
|---|---|
| `audit/` | 12 subsystem notes: `iam_tenancy`, `participants_referral`, `orders_ingestion`, `plan_engine`, `ledger_payouts`, `portal_notifications`, `compliance_bangladesh`, `web_ui_system`, `admin_reports_ops`, `site_deploy_testing`, `decisions_conflicts`, `database_core` |
| `gap/` | 16 area notes: `catalog`, `checkout_payments`, `subscriptions`, `services`, `commission_engine`, `wallet_withdrawals`, `registration_onboarding`, `sales_center`, `member_crm`, `network_management`, `training_center`, `resource_center`, `member_dashboard_ux`, `admin_analytics`, `integrity_compliance`, `delivery_strategy` |
| `design/00_DESIGN_BRIEF.md` | Synthesis of three architecture proposals and three judge reviews (178 lines, sections 1-14). It is the narrative only: its section 14 points at a structured planning output (increment list, ADR texts, OD and CG lists) that is NOT committed; those registers now live in `02b`, `07` s15, `08`, `09` |
| `tools/` | `check_citations.py` (fails on a cited line beyond the file length), `gen_row_ownership.py` (regenerates and checks `03b`) |

Pre-existing documents these refer to (unchanged): `engineering/MASTER_PROJECT_MEMORY.md`, `engineering/PROJECT_ENGINEERING_CONTEXT.md`, `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md` (X register at lines 43-66), `engineering/ARCHITECTURE_DECISION_LOG.md`, `research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md`, `75_MARKET_RESCORE_BANGLADESH_INDIA.md`, `72_PAYMENT_AND_PAYOUT_PROVIDER_SCREEN_BD_IN.md`.

### 1.2 Reading order

| Reader | Read, in this order | Time-box |
|---|---|---|
| Founder | this file sections 2-4 -> `09` (decisions, s2.3a first) -> `02` (what we are reversing and why) and `02b` (the ADRs you are asked to approve) -> `07` section on Bangladesh and the pilot market -> `00b` (does it cover everything I asked for) | short |
| Counsel / tax adviser | this file section 3 -> `07` -> `02` -> `09` (rows marked COUNSEL-REQUIRED) | medium |
| Engineering lead | `04` -> `05` -> `08` -> `01` -> `03` | long |
| Designer / product | `06` -> `05` sections on checkout and dashboard -> `03` | medium |
| Finance / ops | `05` (payments, wallet, refunds) -> `07` -> `08` (gates G0-G3, backup/restore) | medium |
| Anyone auditing a claim | the `audit/` or `gap/` note named in the `path:line` cell, then the cited source file | - |

---

## 2. Executive summary for founders

### 2.1 What we found

1. **The platform you have is a strong compensation back office, not a marketplace.** It has a deterministic commission engine, an append-only ledger, a bitemporal sponsor tree, four-eyes payouts, hash-chained audit, tenant isolation (RLS) and about 5.5k tests (MASTER_PROJECT_MEMORY.md, B-MKT tests line records 5602 passing; the audit run collected 5519, with 18 failures traced mostly to the audit sandbox, `audit/site_deploy_testing.md`). These are the parts that are hardest to build and they are reusable.
2. **Nearly everything customer- and member-facing in your vision does not exist.** No catalogue, price, checkout, payment capture, subscription, quotation, service order, referral code, `/join/CODE` route, self-registration, lead/CRM, learning, marketing library, member balance screen or withdrawal request. Orders only arrive from an external system via API key or signed Shopify/WooCommerce webhook (`audit/orders_ingestion.md`; `apps/api/src/modules/ord/schemas.ts:9-12`). Member accounts exist only when staff invite an existing earner (`apps/api/src/modules/iam/portal-accounts.ts:72-76`, `not_can_earn` at line 74).
3. **Commission today is a weekly/monthly batch, not per sale.** One result line per payee per rule per period, no order, offering or customer column, no pending/approved/paid status per transaction, and subscriptions are refused (`renewal_failed` returns EVENT_TYPE_NOT_SUPPORTED, `apps/api/src/modules/ord/event-ingest.ts:139-141`; `audit/plan_engine.md`).
4. **Five of your requests collide with decisions the project deliberately recorded.** Wallets (X-03), native storefront/LMS/CRM (X-13), customer accounts (X-16), recruiting tools (X-17) and projection/leaderboard-style displays (X-01), plus the Bangladesh block (X-20/DEC-20). These are honest records of past reasoning, not orders; each needs an explicit superseding ADR (section 3.5). Two are enforced by tests that will fail the build on your wording, e.g. the word "wallet" in web source (`apps/web/src/refused-content.test.ts:6-14`).
5. **Bangladesh is a legal question before it is an engineering one.** Repo research (screening grade, secondary sources, no counsel review) reports a licensing regime for multi-level schemes under a 2013 Act (four licences issued in 2014, none renewed after 2015 and none issued since, secondary source), and e-commerce guidelines that bar MLM-style businesses via digital commerce (`research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:15-18,26-31`; `75_...:49-50`). Whether even a single-level referral commission is outside the Act is an open counsel question (AQ-BD-01, `70:38`). The same question exists for EVERY market: no market is assumed lawful and no pilot market has been named (OD-27, CG-20). Running the network as the operator, rather than selling software to one, moves exposure from vendor to you (`audit/compliance_bangladesh.md`, CF-2). The restriction is policy only today; no code enforces it (`audit/decisions_conflicts.md`). COUNSEL-REQUIRED.
6. **Delivery safety is weaker than the code quality.** CI runs typecheck only, no tests (`.github/workflows/deploy.yml`, `check` job); deploy migrates the live DB with no backup and rolls back only the app image; `deploy/README.md:44-45` states staging, synthetic data, no pgdata backups.
7. **Your existing members and wallet balances are not in this repository.** The repo holds synthetic staging data (`deploy/README.md:44-45`). Whether real members and balances live in another deployment is UNVERIFIED and is the first question we need answered (OD-02).
8. **The site `network.phoyev.com` already publishes things the platform's own rules forbid:** an earnings estimator, "projected rank", named testimonials, headline statistics, numeric commission rates and a wallet/crypto payout description (`audit/site_deploy_testing.md`). The platform backs none of it. This is a liability independent of any code change (OD-24).
9. **Admin-without-developers is achievable for offerings, partly for commission.** Offerings, plans, prices, FAQs, resources and eligibility become data. Commission rates stay in plan versions, which need three different people and take effect at a period boundary after notice (`audit/plan_engine.md`, C2). We chose to keep that control rather than weaken it (E-ADR-DPS-12).
10. **The pilot validates less than the business is.** DPS-0..DPS-6 sells one-time and lifetime/licence products by manual bank transfer with direct commission only. Subscriptions (J4) and services (J3) are untested until after G2 and every pilot sale needs hand provisioning (`04` s10). Nothing reaches a member or customer before G2 (OD-28 evaluates a thin bridge, OD-29 the cut line). Members also see a sale but no commission AMOUNT until a weekly run is calculated and committed after a hold (OD-32).
11. **Money-safety gaps found in review and now designed in:** a refund after run commit could be withdrawn before the reversal reaches the payable (`pending_reversal` blocker); a partial-amount refund of a released sale would leave 100% of the commission (commission-effect decision required); manual-bank sales could release on two staff clicks (a matched statement line is now required); `connector:` order sources get store semantics in `ord` (refund quantities clipped, no health entry), so the platform namespace defaults to `api:platform_dps`; `pay.fast_start` is a recruit-linked bonus that the `enrolment_only_pay` guardrail does not catch.
12. **Provenance:** the ADR texts, OD/CG lists and increment list were never committed; they are now in this folder (`02b`, `07`, `08`, `09`) and the founder approves THOSE (README).

### 2.2 What we recommend

**Chosen architecture: compliance/integrity-first, reuse-maximum.** Build commerce in front of the existing order sink and as read models on top of the ledger. Do not change the engine, plan versions, ledger event types or genealogy tables in phases 1-6.

Money chain (every step an immutable fact; anything not on this chain cannot create money):

`verified payment -> sale -> eligibility hold -> order in existing sink (system actor, source connector:platform_dps) -> immutable commission_entry facts (no amount) -> unchanged weekly run + second-person commit -> allocation + reconcile -> unchanged ledger posting -> derived Earnings & Balance -> withdrawal request (full payable only) -> existing four-eyes payout batches`

Everything else (registration, referral capture, CRM, learning, network views, dashboards) is money-inert by construction.

| Topic | Recommendation | Detail in |
|---|---|---|
| Tenancy | One company = one tenant; multi-tenancy and vendor console retained; one market per currency; BDT market created as BDT before any ledger row (currency freezes once ledger rows exist, `audit/ledger_payouts.md`). No tenant-specific code (X-05). | `04` |
| Offerings | Product and service are data; admin publishes with two people; immutable SKU; archive never deletes. Membership/joining-fee offerings are refused. | `05` |
| Commission | "Record at sale, settle in batch": immutable per-sale record with status events (pending/approved/paid/reversed/cancelled); amounts only from the unchanged engine run; reconcile advisory first, hard gate after two clean pilot runs. Direct seller commission only by default; team/upline/recurring-upline OFF per market until counsel confirms in writing. Recruitment, registration, training and joining never create a commission entry. | `05`, `07` |
| Wallet | Read model labelled "Earnings & Balance"; no stored balance, no stored value, no pay-from-balance. Withdrawal request = "include me in the next batch" at full payable, reviewed and paid through existing four-eyes batches. | `05`, `07` |
| Payments | New module outside the payout code; sandbox then manual bank transfer with two-person confirmation for the pilot; a real gateway only after written provider eligibility and counsel. No card data stored. | `05` |
| Customers | Public token pages + e-mail one-time code. No customer portal accounts until a separate ADR-gated increment (DPS-12). | `04`, `06` |
| Members | Self-registration through `/join/CODE` creating a participant + position + sponsor edge in one transaction; registration closed per market until counsel and go-live allow. | `06` |
| Bangladesh | Market stays draft; an UNREVIEWED market is treated as restricted too (any country, country+currency+language), and the pilot market needs its own written counsel opinion (CG-20). Gate enforced in database code (`counsel_confirmed` row required), not by UI. First Bangladesh deliverable is a counsel brief, not a build. | `07` |
| Preservation | Additive-only migrations from 0900; 0001-0705 frozen; backup before migrate; restore drill asserting P1-P11; no opening entries or rewrites for existing members, sponsor edges, balances or histories. | `04`, `08` |
| Delivery | Build the small DPS-0 safety net first (tranche 0-min, light G0; no member-facing change), then DPS-1; first real-money pilot is DPS-0..DPS-6 with manual bank transfer only and one-time/lifetime products. Subscriptions, services, commission kinds beyond direct, full Sales Center/CRM/network, learning/resources, analytics ship dark after G2 | `08` |

Vision items vs increments (founder numbering from the request):

| Vision item | Where delivered | When |
|---|---|---|
| (1) Marketplace, purchase workflow | DPS-2 catalogue, DPS-4 checkout | pilot |
| (1) Subscriptions | DPS-7 | dark after G2 |
| (1) Services, quotation, consultation, order tracking | DPS-8a (inquiry, consultation, fixed-price sale, tracking), DPS-8b (versioned quotes, milestones, delivery teams); order tracking for products in DPS-4 | dark after G2 (OD-29 may pull 8a in) |
| (2) Registration, onboarding, simple dashboard | DPS-1; dashboard widgets DPS-4/5/7/9 | pilot (shell + sales/earnings), rest dark |
| (3) Sales Center (links, share, tracking) | DPS-4 (personal/offering links, share kit); DPS-9 (campaigns, landing pages, funnel) | split |
| (4) Commission system: direct | DPS-4 | pilot |
| (4) Commission system: referral L1, team, performance bonus, campaign incentive | DPS-14 (per-market counsel gates) | dark |
| (4) Commission system: recurring / service | DPS-7 / DPS-8a | dark |
| (4) Earnings and status display | DPS-4c (timeline), DPS-5a (earnings) | pilot |
| (5) Member CRM | DPS-9 | dark |
| (6) Network management | DPS-9 | dark |
| (7) Learning center | DPS-10 | dark |
| (8) Marketing resources | DPS-10 | dark |
| (9) Wallet and finance | DPS-5a read models and status in the pilot; DPS-5b request queue after G2 | pilot / dark |
| (10) Admin and analytics | per increment; analytics DPS-11 | split |
| (11) UI/UX mobile-first | DPS-1 onward; Playwright at 390x844 from DPS-0 | all |
| (12) Integrity and compliance | DPS-3a/3b (spine), DPS-6a/6b (hardening, external gates), gates CG-01..CG-22 | before pilot |

### 2.3 What we need the founder to decide (priority order)

Full list with owners and defaults: `09_OPEN_DECISIONS_AND_DEFAULTS.md`. Everything below is UNSET until you confirm it; no value is shipped in code.

| # | Decision | Needed by | PROPOSED DEFAULT | Why it matters |
|---|---|---|---|---|
| 1 | OD-27: which market and currency runs the real-money pilot, on what legal basis, and where do the first members and customers live? | G0 | UNSET; no market is assumed lawful. If Bangladesh, counsel is on the critical path with a stop-at-G1 fallback; otherwise defer Bengali/BDT work | Without it engineering can finish with no market in which sales can legally open; also decides the residency declaration |
| 2 | OD-02: where do your existing members and wallet balances live today? | G0 / before DPS-1 scope | Treat repo data as synthetic; if they live elsewhere, import into a draft market with one approved opening entry and a parallel run | Changes the whole migration scenario; legacy account-claim is high-risk COUNSEL-REQUIRED work |
| 3 | Approve the superseding ADRs (`02b`; G0 set E-ADR-DPS-01, 04, 05, 07, 18, 19, the rest before their increment) (reverses parts of X-01, X-03, X-13, X-16, X-17) | G0 | Approve with the narrowings in `02`/`02b`; rows marked superseded, not deleted | Without these the build tests fail on your wording and the history is silently overridden (E-ADR-16 makes the refusals binding) |
| 4 | OD-28 and OD-29: keep the sequence (nothing reaches members before G2) or adopt the thin bridge DPS-A; accept a pilot that excludes subscriptions, services and the withdrawal request queue | G0 / before G1 plan lock | Keep the sequence; accept the pilot cut (one-time/lifetime products, direct commission, batch payouts, hand provisioning) | Two of your six journeys (J3, J4) stay untested until after G2 |
| 5 | OD-05: launch markets and currencies | G0 | One market per currency; BDT created as BDT; Bangladesh market stays draft | Currency cannot change after the first ledger row |
| 6 | OD-03: merchant of record and who holds customer money | posture at G0; legal confirmation before the first real payment (CG-10) | Company is merchant of record, settles to its own provider account, platform holds no funds (COUNSEL-REQUIRED) | Drives payment design and licensing exposure |
| 7 | OD-01: market topology (reuse existing market vs new market for the new offerings) | G0, decided by spike (e) | Reuse only if a spike proves byte-identical replay; else a new market with a fresh referral network (copying sponsor edges is not approved) | May mean the existing network does not carry over to new offerings; accept knowingly |
| 8 | OD-06 and CG-20: which commission kinds per market; a written counsel opinion for the pilot market covering direct commission itself | counsel, before G2 and any policy activation | Direct, seller-only, depth 1 as DEFAULT KIND, not a legal finding; team/upline/recurring-upline OFF | The core of the vision; COUNSEL-REQUIRED in every market, not only Bangladesh |
| 9 | OD-24 and OD-34: legacy-site claims takedown and the legacy leads file (collecting personal data now with no notice) | now / before any member-facing launch | Founder acts now: notice or offline, controls, preserve records per counsel; replacements counsel-reviewed | Existing exposure |
| 10 | OD-16: accept that commission rate changes follow plan-version flow (period boundary, notice, 3 people) | DPS-4 | Yes; a helper reduces friction; shortening notice is COUNSEL-REQUIRED | "Admin-controlled without developers" is true for structure and eligibility, not instant rate edits |
| 11 | OD-12 and OD-32: the word "wallet" in the UI; whether members see an accrued commission amount before a run calculates it | DPS-4c / DPS-5 | "Earnings & Balance"; dated status timeline only, no amount, until the wording ADR and counsel | Legal posture on stored value; the member motivation loop |
| 12 | OD-10: recovery when a refund/chargeback happens after commission was paid | G2 | Net against future commission only, never debit a bank account; disclosed; write-off by two people (recoverability COUNSEL-REQUIRED) | Real money risk |
| 13 | OD-04, OD-09, OD-31: eligibility hold, refund/cooling-off rules, delivery method and SaaS data terms per offering | before first publish / first live sale | UNSET; an offering cannot publish and sales refuse until set | Prevents paying commission on refunded sales; SaaS products may hold student or minors' data |
| 14 | OD-07, OD-08, OD-22, OD-30: attribution precedence, referral window, self-purchase, pilot share-text source | before any live sale | Typed code outranks cookie, existing servicer wins, first-touch, window UNSET; self-purchase earns no referral/team/recurring; minimal approved `share_template` in DPS-4 | Fraud and fairness |
| 15 | OD-33, OD-35, OD-36: existing-member acceptance gate; payout identity/AML/sanctions policy; customer-facing referral disclosure | G2 | As stated in `09` s2.3a; counsel-authored | Real-money compliance |
| 16 | OD-13, OD-19, OD-21, OD-26, OD-X11: pilot payment rail, mail/SMS provider, hosting and identity posture, backup/PITR provider, NAMED roster for the two- and three-person controls | G0 (roster, backup rule) / G2 | Manual bank transfer for pilot; SMTP/API mail behind existing seam; separate production deployment; backup before every deploy mandatory | Operational prerequisites; with fewer people than the design assumes, ask for a superseding decision rather than weaken DB triggers |
| 17 | CG-15: explicit founder approval for real-money pilot, production deploys, pushes, paid services | G2 | Not delegable to an agent or script (MASTER_PROJECT_MEMORY.md:62) | Standing instruction |
| 18 | OD-37: confirm your own phase list (08 uses ten derived phases) | G0 | Confirm | Labels only |

Counsel is asked once, cheaply, before any Bangladesh build: counsel brief CR-1..CR-19 sent at G0 (CG-02; CR-15..CR-19 added in the final review: AML/KYC, SaaS data roles, referral disclosure, the pilot-market opinion, India). Note for counsel: AQ-BD-02 and AQ-BD-04 as worded in `research-completion/70:39-41` concern a software vendor; under the operator model the questions must be restated (see `07`).

### 2.4 What is NOT being done, and why

| Not done | Why | Source |
|---|---|---|
| Change the plan engine, plan versions, ledger event/account types or genealogy tables in phases 1-6 | Replay determinism: committed runs replay with current code over stored inputs; any change must be byte-identical or history breaks | `audit/plan_engine.md` hazards; brief s.1 |
| Per-sale ledger entries or a second commission calculator | Two sources of truth; X-24, E-ADR-47 (one entry per run) | brief E-ADR-DPS-09 |
| A stored wallet balance, stored value, e-pins, crypto, transfers, fees, pay-from-balance, partial-line withdrawals, auto-approved withdrawals | X-03 posture and payout-guard risk; counsel Q-2/Q-9 open; partial lines need a separate ADR that re-tests payout guards (0407, 0510) | brief E-ADR-DPS-06 |
| Real payment gateway or real payout rail (bKash/Nagad/BEFTN) in the pilot | Needs written provider eligibility (AQ-01) and counsel; mainstream processors restrict MLM-like merchants (repo screen) | `research-completion/72`; brief s.5 |
| Customer portal accounts | Widening the auth realm touches auth-critical CHECKs (`0002:39,193`); token pages + OTP meet the journey; DPS-12 only if proven necessary | brief E-ADR-DPS-03 |
| Copy sponsor edges into a new market | Irreversible-looking, history-sensitive; needs separate ADR, parallel run, count/hash reconciliation, rollback, founder + counsel sign-off | brief s.4.1 |
| Bangladesh launch, or any team/upline/recurring-upline commission anywhere | Legal gate (COUNSEL-REQUIRED); enforced in DB code, market stays draft | E-ADR-DPS-16 |
| Recruitment-based pay, joining fees, membership offerings, "join and earn" invite links (OFF per market until counsel) | Vision item 12; BR-GRD-01; X-17 | E-ADR-DPS-05 |
| Income projections, earnings estimator, leaderboards, ranks, streaks, growth deltas, "earn up to" copy | X-01/X-02/BR-HON-01; vision's own no-guaranteed-income rule. We narrow tests (E-ADR-DPS-07), never delete them | E-ADR-DPS-07, -21 |
| Lead scoring, AI prioritisation, bulk messaging, scheduled social posting, PM suite, SCORM/xAPI, gamification, live classes, escrow, card capture | Stay refused (X-13 remainder, X-14, X-22) or out of scope | brief s.13 |
| Importing the legacy site's rates, prices-as-policy or claims | Unverified claims; catalogue seed is DRAFT names/descriptions/list prices only | brief DPS-2 |
| Native compliance-fact writer (`cpl_fact` widening) in the commerce launch | Would change `cpl-method-1.0.0` snapshots; deferred behind a byte-identical golden | brief s.8 |
| Edit any applied migration 0001-0705, or drop/rename in two releases | Checksum-locked forward-only runner; N must work with image N-1 | `packages/db/src/migrate.ts:84-92`; E-ADR-DPS-19 |
| Assert any legality, tax rate, VAT rule, refund window, commission rate or threshold as fact | Not verified; stored as unset configuration | all docs |

### 2.5 Conflicts with the recorded register (each needs a superseding ADR)

Classification of the 24 X rows (`audit/decisions_conflicts.md`): 14 compatible (3 dormant), 5 compatible with reframing, 4 need a superseding ADR (X-03, X-13, X-16, X-17), 1 is a legal block (X-20). Mapping to the ADRs in this set:

| Register item | Vision demand | Superseding / clarifying ADR | Scope of reversal |
|---|---|---|---|
| DEC-01, product definition | Company operates its own offerings | E-ADR-DPS-01 | Positioning only; multi-tenancy capability kept |
| X-13, DEC-06 (storefront, LMS, marketing library) | Catalogue, checkout, learning-lite, resource library | E-ADR-DPS-02 | In part; scheduled posting, bulk messaging, lead scoring, PM suites stay refused |
| X-13, DEC-06 (CRM pipelines) | Member lead pipeline | E-ADR-DPS-20 | In part; lead scoring stays refused; leads are not participants |
| X-16, DEC-13 (customers are not users) | Customer purchase/access/renewal | E-ADR-DPS-03, -18 | In part; token pages and enumerated public routes only |
| X-17, PD-01 s.9 (recruiting tools) | Personal/product/service links | E-ADR-DPS-05 | In part; invite links OFF, recruitment never pays |
| X-03, DEC-03 (no wallets) | Earnings and wallet | E-ADR-DPS-06 | In part; derived balance only; DEC-03 itself is "Provisional (counsel Q-2)" |
| X-01, BR-HON-01 (no projections/leaderboards) | Dashboards, network performance | E-ADR-DPS-07, -21 | Narrowed to scoped allow-lists; projection/leaderboard/target/streak/growth-delta bans retained |
| X-08 (tenant never from client) | Public `/join` and catalogue need a tenant | E-ADR-DPS-04 | Clarification: server-side host lookup; codes never select a tenant |
| X-20, DEC-20 (Bangladesh) | Bangladesh as target | E-ADR-DPS-16 | Adds enforcement; does not assert legality; superseding structure ADR only after counsel |
| L3 (no network under `pay/`) | Payment gateway | E-ADR-DPS-08 | New module with its own guard; `pay` guard untouched |

---

## 3. Delivery overview

### 3.1 Increments (detail: `08`; row-level ownership `03b`)

| ID | Title | Migrations | Depends on | Ships |
|---|---|---|---|---|
| DPS-0 | Decisions, spikes, safety net: tranche 0-min (gates light G0), tranche 0-rest (seams and harnesses just in time) | 0900-0909 | - | pilot path |
| DPS-1 | Member front door (J1) | 0910-0919 | DPS-0 | pilot path |
| DPS-2 | Catalogue (media store scoped down) | 0920-0929 | DPS-0, -1 | pilot path |
| DPS-3a / 3b | Minimum legal and money gate / detectors, claims, recruit-linked predicates | 0930-0939 | DPS-1, -2 | pilot path |
| DPS-4a / 4b / 4c | Payments+checkout+sale / release, entries, reconcile / refunds, share kit, screens (G1) | 0940-0959 | DPS-0, -2, -3a | pilot path (G1) |
| DPS-5a / 5b | Earnings and balance read models and payout status / withdrawal request queue (after G2 unless OD-29) | 0960-0969 | DPS-4c / DPS-5a | 5a pilot, 5b dark |
| DPS-6a / 6b | Engineering hardening / external gates (parallel from DPS-1) | 0970-0974 | DPS-5a / tracks | pilot path (G2) |
| DPS-7 | Subscriptions and renewals (J4) | 0975-0984 | DPS-6 | dark after G2 |
| DPS-8a / 8b | Service inquiry, consultation, fixed-price sale, tracking / versioned quotations, milestones, delivery teams (J3) | 0985-0999 | DPS-4c, -5a / DPS-8a, -7 | dark after G2 (OD-29) |
| DPS-9 | Sales Center full, CRM, network, dashboard (J5, J7) | 1000-1019 | DPS-6 | dark after G2 |
| DPS-10 | Learning centre and marketing resources | 1020-1029 | DPS-2, -3a | dark after G2 |
| DPS-11 | Analytics and admin completion (per-metric source dependencies) | 1030-1039 | DPS-6 (+7, 8a, 9 per metric) | dark after G2 |
| DPS-12 | Customer account realm (optional, ADR-gated) | 1040-1049 | DPS-6, -7 | only if needed |
| DPS-13 | Per-market launch and legacy member claim (if needed) | 1050-1059 | DPS-6 | per market |
| DPS-14 | Commission kinds beyond direct: referral L1, team, performance bonus, campaign (per-market counsel gates) | 1060-1069 | DPS-4c, -3a | dark, OFF per market |
| DPS-A | CANDIDATE thin bridge (staff-recorded sale into the existing sink); NOT adopted by default (OD-28) | - | DPS-0-min, -3a | - |

No effort total is stated. The earlier '40-60 engineer-months' figure is withdrawn (it sat 3-7x below the `03` bands of 628-1768 engineer-weeks and ignored that the repo's own B1..B-MKT history was built in about eight days by an agent workflow, so capacity is bounded by human gates, not engineer-months). Two estimates (calibrated build effort per increment as a range; an elapsed-time critical path of human and external gates with owners) are produced at DPS-0 exit. Pilot scope DPS-0..DPS-6 (with slices 5b and 8a optional per OD-29) is the committed cut line.

### 3.2 First increment: DPS-0 tranche 0-min, then DPS-0 tranche 0-rest and DPS-1

DPS-0 changes nothing for existing members, balances or networks. Its first tranche (0-min) is deliberately small: CI that runs the existing tests and gates deploys; a baseline and ratchet; the migration freeze and order lint; `deploy/backup.sh` before migrate with abort and a restore drill asserting P1-P11; a CI time budget; the security-backlog re-review plan; spikes (a), (b), (e), (f) with written pass/fail and fallback; the ADR drafts and counsel brief; and the founder decisions of s2.3 rows 1-7 and 16. That gates a light G0. The second tranche (0-rest) delivers the portal-policy catalogue test, the generated member-vs-member sweep (closing the largest one-tenant isolation gap before any new table ships), host-to-tenant lookup, rollout flags (all off), the shared limiter and mail adapter, each just before the first increment that needs it.

DPS-1 follows because registration creates no money, exercises the new isolation tests on real tables and delivers the first visible value (J1).

### 3.3 Release gates (the only gate names)

| Gate | After | Meaning |
|---|---|---|
| G0 (light) | DPS-0 tranche 0-min | Go/no-go to build: the DPS-1 ADR set approved, spikes (a), (b), (e), (f) recorded, CI required for deploy, backup proven, restore drill P1-P11 passed, counsel brief sent, SoD roster named, OD-27/OD-28 decided, two-person record, founder approval |
| G1 | DPS-4c | Internal staging, synthetic data, flags staff_only; J2 and reversal matrix green; advisory reconcile in place |
| G2 | DPS-6 | Real-money pilot on allowlist, manual bank transfer only; needs EVERY gate whose 'Blocks' column in `07` s15 names G2 (CG-04, 05, 06, 07, 08, 09, 10, 11, 13, 14, 15, 16, 19, 20, 21, 22) and explicit founder approval (CG-15) |
| G3 | DPS-13 | Per-market general launch; per-market `counsel_confirmed` legal review, disclosures, refund policy, claims review; Bangladesh stays draft until counsel confirms CR-1..CR-14 in writing (at minimum CR-1..CR-8, CR-11, CR-12 for any Bangladesh commission or sale; AQ-BD-01..04 are vendor-framed history and do not by themselves unlock it) and a superseding ADR records the permitted structure |

### 3.4 Compliance gates

CG-01 superseding ADRs approved (before their dependent increment); CG-02 counsel brief sent; CG-03 per-market `counsel_confirmed` enforced in DB code; CG-04 payment provider written eligibility and funds holder recorded; CG-05 earnings disclosure and agreement gates; CG-06 refund policy required to publish; CG-07 claims control and legacy-site takedown; CG-08 wallet/withdrawal posture ADR + counsel Q-2/Q-9; CG-09 refund-after-payout policy ADR; CG-10 merchant of record, VAT, withholding confirmed; CG-11 data protection (privacy map, prospect controllership, localisation); CG-12 consumer-law duties for auto-renewal; CG-13 backup + restore drill passed; CG-14 external pen test and TK-B6-20 closed; CG-15 explicit founder approval; CG-16 integrity structural guards green; CG-17 reconcile promotion rules; CG-18 customer realm preconditions; CG-19 real mail transport and shared limiter; CG-20 pilot-market counsel opinion; CG-21 payout identity/AML/sanctions; CG-22 product delivery model and SaaS data terms. Full wording: `07` s15 (the register), `08`.

### 3.5 Journeys (tests must cover these end to end; detail in `08`)

| Journey | Description | First testable in |
|---|---|---|
| J1 | New member via referral link: capture, register, verify mailbox, sponsor edge, agreements, zero money rows | DPS-1 |
| J7 | Sales Center: create link, share (server-built URL, approved text), track funnel, attributed sale (added in the final review; the founder named J1-J6 only) | DPS-4c basic, DPS-9 full |
| J2 | Product sale and commission attribution: link -> verified payment -> hold -> release -> entry -> run -> allocation -> commit | DPS-4 |
| J3 | Service inquiry, consultation, quotation to paid sale (J3-lite in 8a, full in 8b) | DPS-8a / DPS-8b |
| J4 | Subscription renewal with recurring commission per policy (fake clock) | DPS-7 |
| J5 | Network management (list-first, no ranking) | DPS-9 |
| J6 | Commission -> eligible -> withdrawal -> admin review -> processed -> ledger; balance = postings at every step | DPS-5b (balance property test in 5a) |

### 3.6 Biggest unknowns (honest list)

| Unknown | Status | Resolved by |
|---|---|---|
| Existing members/balances outside this repo | UNVERIFIED | OD-02 (founder) |
| Whether `fulfilled_at` can drive crediting without replay change; whether amount-based line source supports percentage commission; whether partial/full-payable payout via the `$3` payee filter passes the payout guards; allocation replay cost; whether the existing market can host the new plan | UNVERIFIED | DPS-0 spikes (a)-(e), written pass/fail |
| Legality of any commission kind in Bangladesh and of operator-run referral network; payment/wallet licensing posture; consumer, VAT, localisation duties | COUNSEL-REQUIRED | counsel brief CR-1..CR-19 |
| Audit-chain lock and ledger lock throughput under burst | UNVERIFIED (per-insert tenant advisory lock, `0003:56`) | DPS-0 / DPS-6 load tests |
| Production mail/SMS, shared rate-limit store (Redis is installed in the audit environment but unused by code), off-host backup provider, IdP posture | UNVERIFIED / UNSET | OD-19, OD-21, OD-26 |
| Mobile and screen-reader QA of the existing portal; the 150 KB statement budget is already exceeded (179.3 KB, BUG-132) | UNVERIFIED / known gap | DPS-1 onward, budgets set only after measurement |
| Real effort and calendar | UNVERIFIED estimate | DPS-0 output |

---

## 4. Preserved by construction

Never updated or deleted: `participant`, `position`, `relationship`, `customer_servicing`, `sales_order`, `order_line`, `order_event`, `result_line`, `journal_entry`, `posting`, payout rows, audit events. Balances remain sums of postings; no opening entries are created for existing members; existing accounts, passwords, locale, sponsors and bank details are untouched; existing members are never blocked from what they do today. The only back-fill creates new rows: dormant referral codes and grandfathered member profiles, through an idempotent, resumable, audited run (`rol.backfill_run`). Proof: invariants P1-P11 asserted in CI upgrade rehearsal, back-fill run and restore drill (defined in `gap/delivery_strategy.md` section 5.3; plan in `08`).

---

## 5. Glossary

| Term | Meaning in this doc set |
|---|---|
| DPS | Digital Network Product and Services: the transformed business and its increment series |
| Member | A participant of new type MEMBER (can earn, can sponsor, holds a position) with a portal account; an independent distributor |
| Customer | A participant with `counts_as_end_customer`, created at verified payment; no login; uses token pages + e-mail OTP |
| Lead | A member-owned CRM record; NOT a participant; never creates attribution, servicer or commission |
| Participant / position / relationship | Existing identity, per-market seat, and bitemporal sponsor/placement edge (`0200`, `0201`) |
| Offering | A catalogue item of kind product or service; its own dimension (not market, not brand) |
| Plan (offering plan) | A purchasable variant of an offering with immutable SKU and per-market effective-dated price |
| Sale | Fact created at verified payment (commerce truth); distinct from an order in the commission sink |
| Order | Existing `sales_order` row in the commission sink, created only at hold release, immutable |
| Eligibility hold | Setting-controlled wait (refund window / delivery acceptance) between verified payment and release of an order to the sink; value UNSET |
| Commission class / policy | Binding of an offering plan to a named volume and eligibility flags; contains no rates |
| Commission entry | Immutable per-sale record (seller, referrer snapshot, customer, offering, policy version, basis, order line, reference); no amount; status by insert-only events |
| Allocation | Mapping of committed engine result lines back onto entries; the only source of an entry's amount |
| Reconcile | Check that sum(entries) = sum(result lines) = run totals; advisory first, hard gate after two clean pilot runs (CG-17) |
| Late queue | Existing mechanism turning post-commit refunds/chargebacks into negative result lines and clawback receivable |
| Clawback receivable | Existing obligation netted against future commission; never a bank debit (X-04) |
| Earnings & Balance | Derived read model of what the company owes a member (payable minus blocked items and open requests); no stored balance. Not called "wallet" until an ADR changes the scan |
| Withdrawal request | A member's request to be included in the next payout batch at full withdrawable payable; screened, then paid via existing four-eyes batches |
| Hold (integrity) | `itg` record that excludes a payee or commission from payout/eligibility until a different person releases it with a reason code |
| Four-eyes / two-person | Existing rule: preparer, submitter and approver are different people, enforced by DB triggers |
| Step-up | Fresh re-authentication (TOTP within 600 s for staff, password for portal) before sensitive actions |
| Flag (rollout) | `rollout.flags` state off / staff_only / allowlist / on per market; unset = off; never gates ledger writes, webhooks, refunds or reversals |
| Dark | Built and merged but flagged off for members |
| Token page | Public single-use hashed-token page (checkout, quote, renewal, tracking) replacing customer accounts |
| Market | Existing country/currency/calendar scope; one market per currency; currency frozen once ledger rows exist |
| Pack rule | Existing immutable, versioned market rule with `basis_status` (screening / primary_read / counsel_confirmed) |
| `counsel_confirmed` | Pack/legal-review state recorded after written counsel opinion; required in DB code for restricted markets and for any non-direct commission kind |
| Superseding ADR | A new decision record that overrides a prior X/DEC/E-ADR item explicitly; the old row is marked superseded, never deleted |
| Expand/contract | Migration discipline: add first; migration N must work with application image N-1; no drops/renames for two releases |
| P1-P11 | Preservation invariants asserted before/after every shipped migration (section 4) |
| Sink | The existing order-ingestion path (`ord receive()`) |
| Module codes | short facade-only packages (existing modules are 3-7 letters, e.g. `comp`, `dist`, `support`; new DPS modules use 3): `pub` public edge, `rol` rollout, `itg` integrity, `lgl` legal/claims, `reg` registration, `ref` referral, `res` media + resources, `cat` catalogue, `pmt` payments, `chk` checkout/sale, `cmn` commission, `wal` earnings/withdrawals, `sub` subscriptions, `svc` services, `crm` leads, `net` network, `lrn` learning, `mem` dashboard composition, `rpt` reports; existing: `par`, `iam`, `ord`, `pay`, `prv`, `int`, `ten`, `dist`, `led`, `comp`, `pln`, `gen`. Note `wal` is an API module code; the web-source scan bans only the word "wallet" in `apps/web/src` |

---

## 6. ID schemes

| Scheme | Format | Defined in | Notes |
|---|---|---|---|
| Increment | `DPS-0` .. `DPS-14` plus slices (`0-min`/`0-rest`, `3a/3b`, `4a/4b/4c`, `5a/5b`, `6a/6b`, `8a/8b`) and the candidate `DPS-A` | `08`, `03b` | Build order is not numeric for DPS-7..DPS-14 (see dependencies in 3.1) |
| New ADR | `E-ADR-DPS-01` .. `E-ADR-DPS-21`; amendments `R-1`..`R-10` | `02` (ledger), `02b` (texts) | Supersede or clarify existing rows; existing `E-ADR-nn` live in `engineering/ARCHITECTURE_DECISION_LOG.md` |
| Existing decisions | `DEC-nn`, `X-01..X-24`, `E-ADR-nn`, `PD-nn`, `BR-xxx-nn`, `FR-xxx-nnn`, `TS-nn` | `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md`, ADL, TRACEABILITY | Read-only history |
| Open decision | `OD-01` .. `OD-37` and the adopted `OD-X1`..`OD-X11` series | `09` | Owner + PROPOSED DEFAULT + what it blocks |
| Compliance gate | `CG-01` .. `CG-22` | `07` s15 (register), `08` | Preconditions attached to gates; G2 = every gate whose 'Blocks' names G2 |
| Release gate | `G0`, `G1`, `G2`, `G3` | `08` | No other gate names |
| Journey | `J1` .. `J6` (founder), `J7` (added) | `08` | User journeys |
| Preservation invariant | `P1` .. `P11` | `gap/delivery_strategy.md` s.5.3 | Asserted by upgrade rehearsal, back-fill, restore drill |
| Counsel brief item | `CR-1` .. `CR-19` | `07` s2.1 | Sent at G0 (CR-15..CR-19 added in the final review) |
| Legal/open questions (existing) | `AQ-01`, `AQ-BD-01..04`, `Q-1`, `Q-2`, `Q-9`, `OQ-27`, `C-BD-1` | `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md`, `research-completion/70, 75` | AQ-01 = payment/payout providers in writing |
| Migrations | `0900`+ (overflow `1000`+) | `08` | 0001-0705 frozen; band 0800-0899 is reserved by MASTER_PROJECT_MEMORY.md:87 for V1 and unused by this set |
| Backlog/defect (existing) | `TK-Bn-nn`, `BUG-nnn`, `SEC-Bn-n` | `engineering/` registers | E.g. TK-B6-20 security re-review backlog; BUG-132 portal statement budget |
| Gap-note rows | area-local: `C1..`, `D1..`, `G1..`, `N1..`, `R1..`, `RC1..`, `SC1..`, `L1..` | `gap/*.md` | NOT globally unique (`C` is used in both `catalog.md` and `member_crm.md`; `D` in `delivery_strategy.md` and `member_dashboard_ux.md`). Always cite as file + row, e.g. `gap/catalog.md C3` |
| Audit-note findings | `C1..Cn`, `L1..Ln`, `CF-n`, `H1..H18`, `GAP-nnn` | `audit/*.md`, `gap/*.md` | Local to the note; cite with file name |
| Evidence citation | `path:line`; shorthand in notes: `A/` = `apps/api/src/` (API modules are cited `A/modules/<name>/...`; lib is `A/lib/`), `M/` = `packages/db/migrations/`, `W/` = `apps/web/src/`, `E/` = `packages/engine/src/`, `L/` = `apps/api/src/lib/`. ONE meaning per shorthand across all notes (the final review rewrote the modules-relative notes mechanically). A citation carrying `[line UNVERIFIED ...]` pointed past the end of its file and was not re-resolved; `tools/check_citations.py` fails on any other out-of-range line | all | UNVERIFIED if no citation |
| Status tags | UNVERIFIED, COUNSEL-REQUIRED, PROPOSED DEFAULT, CONFLICT | section top | Used verbatim |
| Rollout flags | `rollout.flags` keys per feature and market | `04`, `08` | Unset = off |
| Requirement rows | `AREA/ID` rows of `03`, owner in `03b` | `03`, `03b` | One owner each |
| Founder items | the founder's numbered capabilities (1)-(12), technical constraints, test list | `00b` | Traceability matrix keyed to the founder's own structure |

---

## 7. Inconsistencies noticed in the source set (status after the final review)

1. RESOLVED. ADR count: the DPS-0 scope wording said "E-ADR-DPS-01..19" while CG-01 and the ADR list run to 21. G0 needs the DPS-1 set (01, 04, 05, 07, 18, 19); 20 and 21 are approved before DPS-9; every other ADR before its dependent increment (`02b`).
2. RESOLVED. OD cross-reference drift: all documents use the register; the OD-X series is adopted; OD-27 now means the pilot-market decision (`09` s2.2, s10).
3. RESOLVED. Gate naming: only G0-G3; `G-PROD` is a checklist label; `gap/delivery_strategy.md` 'Gate 1/2' is superseded (`08` s1.6).
4. RESOLVED. AQ-BD framing: AQ-BD-02 and AQ-BD-04 concern a software vendor; the operator model needs the CR series (CR-3/CR-4); every release condition now reads 'counsel confirmation of CR-1..CR-14' (minimum CR-1..CR-8, CR-11, CR-12 for any Bangladesh commission or sale), not 'AQ-BD-01..04 answered'.
5. File count claim: `gap/delivery_strategy.md` could not reproduce a "936-file" repository figure quoted in the brief it was given; do not quote that figure.
6. Two copies of research: `RESEARCH/51` exists as v0.1 and v0.2; cite v0.2 only (`audit/compliance_bangladesh.md`).
7. Test counts: docs record 5602 passing at B-MKT; the audit run collected 5519 in a different Node/DB setup. Use "about 5.5k" until CI (DPS-0) produces an authoritative number.
8. RESOLVED. Table count 113 vs 114: 113 migration-created tables (+6 pgboss) + `schema_migration` created by the runner (`migrate.ts:73`).
9. RESOLVED. 'The brief says' attributions: the brief on disk contains none of the ADR texts, OD/CG lists or increment list; the wording 'DPS-0 ADR pack 01..19' comes from the planning output (now `08` and `02b`).

## 8. How this set was produced

- Evidence rule: every statement about the existing system comes from a file read for the audit/gap notes or re-read for this index; claims quoted from the notes without re-verification should be treated as that note's responsibility (cite the note).
- Re-verified for this index against source: `portal-accounts.ts:72-76` (can_earn required), `ord/schemas.ts:9-12` (API refuses only `shopify:`/`woocommerce:`), `0203_b2_orders.sql:36` (source CHECK), `pay/selection.ts:41-50` (`$3` payee filter), `ord/event-ingest.ts:139-141` (`renewal_failed` refused), `apps/web/src/refused-content.test.ts:4-14` ("wallet" scan), `.github/workflows/deploy.yml` (typecheck-only check job), `deploy/README.md:44-45` (not production, no backups), `MASTER_PROJECT_MEMORY.md:62,87` (stop for real money; migration bands), X register rows (`DECISIONS_AND_OPEN_QUESTIONS.md:43-66`), migrations directory (81 files, highest `0705_bmkt_ledger_withheld_tenant.sql`).
- Not re-run: the test suite, any spike, any load test. No legal source was read beyond what the repo research documents quote; none of it is counsel-reviewed.
- Final review pass: code claims in the review were checked against the files before acceptance (ord source semantics, `int/health.ts`, `provider_config` constraints, `ord` facade exports, ledger widening in 0604, `sessions.ts` line ranges, `resetTestDb`/`resetSchemas`, `fast-start.ts`, `guardrail-checks.ts`, `volume.ts reversedFraction`, `pay/network-guard.test.ts`, `pack_rule` kind CHECK); `tools/check_citations.py` and `tools/gen_row_ownership.py` were run; the fixer's own claims are cited the same way.
