# 02 - Business Model and ADR Conflicts (Digital Network Product and Services, "DPS")

Status: DESIGN ONLY. No source code changed. All ADRs below are PROPOSED; none is approved. Approval is a founder act (E-ADR-16 makes the refusal list binding until "Founder changes the PRD", `engineering/ARCHITECTURE_DECISION_LOG.md:22`).
Date: 2026-11-29.

Conventions. `path:line` = read by this author or by the cited audit note. UNVERIFIED = not confirmed in a file. COUNSEL-REQUIRED = only counsel / tax adviser can settle it; this document asserts no law. PROPOSED DEFAULT = a behaviour stored as configuration, unset until the business confirms; **no rate, threshold, window, fee or cap in this document is a fact or a recommendation.** Legal statements are only "the repo research document says" (screening grade, secondary sources, no counsel review: `research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:9`).
IDs (increments DPS-n, ADRs E-ADR-DPS-nn, open decisions OD-nn, compliance gates CG-nn, release gates G0..G3) are those of `design/00_DESIGN_BRIEF.md`. Detail lives elsewhere and is not repeated: architecture `04_TARGET_ARCHITECTURE.md`; commerce/subscription/commission `05_COMMERCE_SUBSCRIPTION_AND_COMMISSION_SPEC.md`; compliance `07_COMPLIANCE_INTEGRITY_AND_DISCLOSURES.md`; roadmap/QA `08_ROADMAP_INCREMENTS_AND_QA_PLAN.md`; decisions and defaults `09_OPEN_DECISIONS_AND_DEFAULTS.md`.

---

## 1. The pivot, stated plainly

| | Before (repo of record) | After (founder vision, this transformation) |
|---|---|---|
| What the company is | Vendor of a "compensation and compliance back end for direct-selling companies" (`engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:26`, DEC-01) | **The operator and seller of record** of its own digital products and services, sold through an independent-member referral network (E-ADR-DPS-01) |
| Who pays the company | Tenant companies (per-active-payee pricing, DEC-07, DOQ:82) | **Customers** buying SaaS/EdTech products and digital services |
| Where commerce happens | Outside. Orders are pushed in by Shopify/WooCommerce connectors or an `orders:write` API key; "commerce integrated, not built" (DEC-06, DOQ:81) | Inside: native catalogue, checkout, payment, subscriptions, quotations (E-ADR-DPS-02, -08). The existing order sink is kept and sits **behind** checkout |
| Who the customer is | A data subject, not a user (DEC-13, DOQ:88) | A buyer with token-bound pages and e-mail one-time code; still no portal account (E-ADR-DPS-03) |
| What a member sees | Read-only statements, rank, team, customers (portal) | Dashboard, marketplace, share tools, own sales, own CRM leads, earnings and balance, learning, resources (`06_UX_IA_ONBOARDING_AND_MOBILE.md`) |
| Legal exposure | "Could the vendor be exposed if a tenant's plan is held unlawful?" (Q-1, DOQ:191) | **Direct operator exposure** for the network itself. The repo has researched only the vendor case. COUNSEL-REQUIRED |

Honest consequences the founder should read before approving anything:

1. **The repo's legal reasoning was written for a different fact pattern.** R70 says selling an MLM engine to Bangladeshi operators would mean "selling a tool for an activity no one is licensed to run" (`research-completion/70_*:17`). Operating the network is the activity itself. No repo document analyses that case; every Bangladesh statement below is a counsel question, not a conclusion.
2. **The old "never build" register does not protect the company any more, and in one respect never did.** DEC-20/X-20 (no Bangladesh MLM) is policy only: a grep of `apps/api/src` and `packages/db/migrations` for Bangladesh / single-level finds nothing, `isCountryCode` accepts any ISO country (`apps/api/src/modules/ten/markets.ts:97`), and no pack row ships (`packages/db/migrations/0101_b1_launch.sql:135`, per audit). E-ADR-DPS-16 moves this into DB code.
3. **Built-in tripwires will fail CI on the vision's own wording** ("Wallet", "target", "estimate", "rank", "leader"): section 7. They are working as designed. They are narrowed by ADR with an independent reviewer, never deleted (E-ADR-DPS-07).
4. **The founder's existing public site already breaches the register** (earnings estimator "PROJECTED RANK TIER" `site/network.phoyev.com/index.html:194-234`, "$22M+" and "40K+" stat tiles `:51-56`, "Verified On-Chain" `partner-plan/index.html:168`, a "70% Rule" `:393`, numeric tiers in `partner-plan/`). That is liability independent of any code change; takedown is a founder action (OD-24, CG-07, DPS-0).
5. **The pilot is narrower than the vision.** Pilot scope is DPS-0..DPS-6 with `manual_bank` only (brief s.12). Subscriptions, services, Sales Center full, CRM, network views, learning, resources, analytics and customer realm ship dark after G2. The founder should not promise members any of those at pilot.
6. **Existing members and balances are not in this repository.** The deploy is staging with synthetic data ("Not production... no backups of the pgdata volume yet. Use synthetic data only", `deploy/README.md:44-45`; "No accounts exist", `:40`). Whether a real member base exists elsewhere is UNVERIFIED (OD-02). Section 9 states what is preserved either way.

---

## 2. The business model

### 2.1 Actors

| Actor | What it is in the platform | What it never is |
|---|---|---|
| **Company (operator)** | One tenant; seller and merchant of record. Merchant-of-record and funds-holder stance is PROPOSED DEFAULT: company settles to its own provider account, platform holds no customer funds (OD-03, COUNSEL-REQUIRED) | A funds holder for members (X-03 stays) |
| **Member** (independent distributor) | `participant` of new type MEMBER (`can_earn`, `can_sponsor`, `can_hold_positions`; type created with second-person approval) + one position per market + sponsor edge created through the existing `enrol()` path + portal account | An employee; a reseller holding stock (digital goods, no inventory); paid for sign-ups; a seller of record (audit M1: PROPOSED DEFAULT, COUNSEL-REQUIRED per country) |
| **Customer** | `participant` with `counts_as_end_customer`, created **only at verified payment**; servicer set by the existing first-order rule; access through token pages + e-mail OTP | A portal user, until the separate ADR-gated DPS-12 |
| **Lead** | Member-owned `crm.lead` row | A participant; never creates attribution, servicer or commission |
| **Staff** | Existing tenant realm and RBAC; new permissions for offerings, quotations, subscriptions, commission policy, withdrawals added by the existing role-migration recipe | Able to approve their own work (X-23) |
| **Delivery team** | Staff group with RESTRICTIVE RLS on assigned service orders | Visible to members |
| **Vendor operator** | Existing vendor realm and time-boxed tenant-approved support sessions, retained (X-07) | Standing access to tenant data |

### 2.2 Two offering families

| | Digital products (SaaS / EdTech) | Digital services |
|---|---|---|
| Examples named by founder | School management, LMS, CRM, accounting, project management, automation, AI | Digital marketing, Facebook/Google ads, social media management, web/e-commerce/software development, SEO, branding, video editing, automation |
| Pricing models required | Monthly, quarterly, annual subscription; lifetime; one-time licence; custom pricing | One-time; retainer; project-based; custom quotation; recurring packages |
| Customer journey | discover > details > compare plans > select > register/login > pay > confirmation > access > renewal reminders | inquiry > consultation (optional, `consultation_booking`, DPS-8) > quotation > accept > pay > order tracking > delivery acceptance |
| Platform objects | `offering` -> `offering_plan` (immutable SKU) -> `offering_plan_price` (per market, effective-dated); `subscription` for recurring (DPS-7) | `service_inquiry` -> `quotation_version` -> `service_order` / milestones / `service_billing_item` (DPS-8) |
| Admin adds without developer | Yes: offerings, plans, prices, features, FAQs, demos are rows; publish needs author != publisher + step-up and a content-hashed `offering_version` (`cat`, DPS-2) | Same; quotations are data |
| Billing unit rule | One paid cycle = one order (`source_order_id` = `sub:<id>:<n>`), because reversal is by integer line quantity (brief s.3.4) | One deposit / milestone / billing item = one order (`svc:<billing_item_id>`) |
| Ships | One-time and lifetime in pilot; subscriptions DPS-7 (dark) | DPS-8 (dark) |

Pricing-model mapping (platform construct, not a price). "Pilot" = DPS-0..DPS-6. The pilot column is this author's reading of the scope cut (brief s.12), to be confirmed in `08_ROADMAP_INCREMENTS_AND_QA_PLAN.md`.

| Founder pricing model | Platform construct | Pilot? | Commission treatment (default, all UNSET until business confirms) |
|---|---|---|---|
| Monthly / quarterly / annual subscription | `subscription` + `subscription_cycle`; one order per paid cycle; cycle arithmetic in market time zone | No (DPS-7, dark) | First cycle: direct policy if bound. Renewals: **only** with policy AND renewal-SKU volume row in force AND live paid subscription AND within cap; cap unset = no recurring commission |
| Lifetime | Single-cycle subscription kind, or one-time sale with entitlement | Yes (single payment) | Treated as one sale |
| One-time licence | One-time sale + entitlement; terms text required to publish | Yes | One sale |
| Custom pricing (product) | Custom quotation path on a product offering (DPS-8 machinery) | No | As quotation |
| Service one-time / project | Quotation -> accepted version -> billing items | No (DPS-8) | Credited on net fee only after delivery acceptance + refund window |
| Service retainer / recurring package | Subscription of kind `service_retainer` | No | As subscription; no commission while unpaid |
| Pass-through costs inside a quote | `pass_through` item class, excluded from commissionable base | No | Never commissionable |

### 2.3 Revenue streams and what is *not* revenue

| Stream | Source of truth | Note |
|---|---|---|
| Product revenue (one-time, lifetime, licence) | `payment` / `sale` | Management analytics, not accounting revenue (E-ADR-DPS-13) |
| Subscription revenue, MRR, ARR, renewals, retention | `subscription_cycle` paid rows, `sub_is_live()` | Same predicate drives access, recurring eligibility and dashboards |
| Service revenue | `service_billing_item` paid via checkout | Per billing item |
| Refund rate | `refund` over `payment` | |
| Commission expense | Shown **accrued vs committed, never summed** | Committed = ledger postings of committed runs |

Not revenue and never creates a commission entry: registration, referral-code capture, onboarding, learning completion, certificates, CRM activity, network growth, sign-up counts, trials, comp or migration origins. There is no membership fee, joining fee, starter pack or "partner licence" offering: `cat` preflight refuses them and CG-06 requires it. BR-GRD-02 (participant fees, `04_BUSINESS_RULES.md:204`) has no predicate today (only `enrolment_only_pay` and `starter_kit_volume` exist, `apps/api/src/modules/cpl/guardrail-checks.ts:114-117`); the DPS-3 predicate `participant_fee` is the structural answer.

### 2.4 How real revenue comes from customer purchases (the only path to money owed)

```
verified payment -> sale -> eligibility hold -> ord order (system actor,
source = platform namespace (prefix decided by spike (f), default `api:platform_dps`; see 04 s5.2), source_system platform:dps)
-> immutable commission_entry facts (no amount; order_line_id NOT NULL)
-> unchanged weekly run + second-person commit -> allocation + reconcile
-> unchanged led_post_run -> derived Earnings & Balance
-> withdrawal request queue (full payable only) -> existing four-eyes payout batches
```

Verified facts behind this chain:
- `inbound_event.source` CHECK is `^(api|connector):[\x21-\x7e]{1,100}$` (`packages/db/migrations/0203_b2_orders.sql:36`), so either prefix needs no CHECK widening. BUT (verified in final review) `ord` gives any `connector:` source store semantics: refund quantities are CLIPPED rather than refused (`ord/event-ingest.ts:88-97`), `occurred_at` is dropped from the idempotency hash (`ord/inbound.ts:49`), and `int/health.ts:31-37` shows no health entry for it. Default is therefore `api:platform_dps` (strict semantics); alternative and golden tests in `04` s5.2.  `apiSourceSystem` refuses only `shopify:`/`woocommerce:` (`apps/api/src/modules/ord/schemas.ts:11-12`), so it must be extended to refuse `platform:` (DPS-0 test: forged `platform:dps` via API key is refused).
- The engine has no recurring or subscription rule kind (`packages/engine/src/plan.ts:21-26`); `renewal_failed` is refused (`apps/api/src/modules/ord/event-ingest.ts:139-141`). Recurring commission is therefore enforced by the subscription predicate and renewal-SKU volume row, not by a new engine primitive in phases 1-6.
- Structural guarantee: no commission row without a paid order line (DB test, DPS-4). Recruitment is not product revenue **by construction**, not by policy text.
- Self-purchase earns no referral, team or recurring commission; direct-on-own-purchase default OFF (OD-22).

### 2.5 Commission model per offering (summary only; spec in 05)

Per-offering policy = binding of a plan to a `commission_class` and a named volume; **no rates in `cmn`**. Rates, caps and ladders live only in plan versions (three-person governance, period-boundary effect, notice). The founder asked for "admin-controlled per-offering policy"; the honest delivery is: class binding, eligibility flags, caps, self-purchase flag, recipients and hold key are admin-controlled with two-person + step-up; **rate changes take effect at a period boundary after notice** (OD-16; shortening notice is COUNSEL-REQUIRED, audit C11).

| Kind the founder named | Default | Gate |
|---|---|---|
| Direct (seller) | DEFAULT kind (depth 1, seller only). NOT a legal finding: no market is assumed lawful | Direct commission is COUNSEL-REQUIRED in EVERY market; G2 is blocked until a written counsel opinion exists for the pilot market (CG-20, OD-27); Bangladesh additionally via OD-06 |
| Referral (L1) | OFF per market | counsel_confirmed pack row |
| Team / upline | OFF per market | counsel_confirmed pack row; in restricted markets also needs `market_legal_review` |
| Recurring subscription | Seller only; unset cap or cycle count = recurring commission REFUSED (not 'unlimited') | Upline recurring OFF and COUNSEL-REQUIRED |
| Service | Net fee, after delivery acceptance + refund window | Window UNSET (OD-04) |
| Performance bonus | Plan version only; real net sales qualifiers only. `pay.fast_start` and `pay.matching` are NOT allowed kinds: `fast_start` pays upline tiers on a new buyer's orders inside a window after enrolment (`packages/engine/src/primitives/fast-start.ts:1-47`), i.e. a recruit-timed bonus that `enrolment_only_pay` explicitly does not match (`cpl/guardrail-checks.ts:41-44`) and the check skips `pay.matching` (`:95`). They stay refused for DPS (recruit-linked, OFF, COUNSEL-REQUIRED) until new predicates exist (DPS-3 exit) | `enrolment_only_pay` guardrail catches only enrolment-only measures; it is NOT a recruitment block by itself |
| Campaign incentive | Compiles into plan versions; mandatory company cap | |

---

## 3. Register X-01..X-24 against the vision

Source: `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:43-66`. Outcomes: **KEPT** (no change to the refusal), **KEPT-CLARIFIED** (stays, scope wording clarified inside the named ADR), **DORMANT** (kept, inert for a single-company deployment), **SUPERSEDED IN PART** (named parts allowed, the rest remains refused), **COUNSEL-BLOCK** (cannot be lifted by an ADR alone). "Verified" = this author read it; "per audit" = taken from `audit/decisions_conflicts.md` or a sibling audit note and not re-read.

Tally: KEPT 12 (X-02, X-04, X-05, X-06, X-07, X-10, X-11, X-14, X-15, X-22, X-23, X-24); DORMANT 2 (X-18, X-19); KEPT-CLARIFIED 4 (X-08, X-09, X-12, X-21); SUPERSEDED IN PART 5 (X-01, X-03, X-13, X-16, X-17); COUNSEL-BLOCK 1 (X-20). This differs slightly from the audit's tally (14/5/4/1) because the brief's E-ADR-DPS-07 treats X-01 as narrowed, and X-02/X-22 are counted as kept.

| ID | Refusal (short) | Enforced today by | Vision need | Outcome | Superseding / clarifying ADR | What is KEPT |
|---|---|---|---|---|---|---|
| X-01 | No income projections, earnings calculators, recruit leaderboards | Tests only (section 7); no projection primitive in `RULE_KINDS` (`packages/engine/src/plan.ts:21-26`, verified) | Dashboard "pending commissions", network performance, performance bonus and campaign screens | **SUPERSEDED IN PART** (wording scope) | E-ADR-DPS-07 (scoped allow-lists, independent reviewer), E-ADR-DPS-21 (network performance) | BR-HON-01 hard bans: projection, leaderboard, target, streak, growth-delta, rank, percentile, recruit count as performance. Network sorts only by name/joined/status. Pending shown as recorded status, never forecast |
| X-02 | Earnings only from real payouts incl. zero earners; link disclosure | R5 includes zero earners (`packages/compliance/src/r5.ts:76`, per audit); publication FR-CPL-009 unbuilt | "Transparent earnings disclosures" | **KEPT** | Built via `lgl` earnings_disclosure (DPS-3, CG-05) | Whole rule. Disclosure published and agreement-gated before first share link and first withdrawal |
| X-03 | No wallets, stored value, e-pins, crypto; never hold funds; "earnings balance owed" | Ledger holds obligations only (`0400_b4_ledger.sql:1-11`, per audit); build-failing word scan `apps/web/src/refused-content.test.ts:6-13` (verified); no member withdrawal exists | "Earnings & Wallet", available balance, withdrawal requests | **SUPERSEDED IN PART** + COUNSEL gate (Q-2, Q-9) | E-ADR-DPS-06 (derived Earnings & Balance + request queue, full payable only); label change only in the same commit as the scan change | No stored value, no balance table, no pay-from-balance, no e-pins, crypto, transfers, fees, partial lines, auto-approval. `withdrawals.mode` stays `batch_only` until counsel answers |
| X-04 | Never debit a distributor's bank account | Negative result nets as `clawback_receivable` (per audit) | Refund/reversal after payout | **KEPT** | E-ADR-DPS-17 reaffirms (receivable netting only) | Whole rule. Recoverability on member exit COUNSEL-REQUIRED (OD-10) |
| X-05 | No tenant-specific code branches | Engine static test `packages/engine/test/static.test.ts` (per audit) | "Admin adds offerings without developer changes" | **KEPT** | E-ADR-DPS-01 (behaviour is data: offerings, policies, flags) | Whole rule |
| X-06 | Never modify tree to implement a pay rule | Bitemporal append-only relationships (`0201_b2_genealogy.sql:89-143`, per audit) | Referral network, tree view | **KEPT** | E-ADR-DPS-10: copying sponsor edges into a new market NOT approved without separate ADR | Tree and rollups are read models via `gen` facade; referral code writes only through `enrol()` |
| X-07 | No standing vendor access to tenant data | Support-session guards (per audit) | Single company; platform operator still exists | **KEPT** | E-ADR-DPS-01 | Vendor realm and tenant-approved read-only sessions |
| X-08 | Never accept tenant id from client | Tenant from session; exception: public privacy form resolves a slug via `tenant_by_slug` (`apps/api/src/modules/prv/portal-routes.ts:102`, per audit) | `/join/CODE`, catalogue and checkout are pre-session | **KEPT-CLARIFIED** | E-ADR-DPS-04 (host-verified `tenant_by_host`, exact host, active tenants only; referral code never selects a tenant), E-ADR-DPS-18 | Authenticated routes never take tenant from client |
| X-09 | No ad-hoc SQL on primary for reporting | Replica is V1, unbuilt | MRR/ARR/retention analytics | **KEPT-CLARIFIED** | E-ADR-DPS-13 (analytics read commerce truth via views / rebuildable derived tables; derived fact tables only if 300 ms p95 breached) | No ad-hoc SQL on primary |
| X-10 | Platform does not certify plan legality | Copy/UI notice | "Review against Bangladesh law" | **KEPT** | E-ADR-DPS-16 states it does not assert legality; `claim_scan` is advisory, two-person human approval is the control | "Indicators, not verdicts" |
| X-11 | No numeric rate/threshold/window hard-coded | Packs ship empty; settings unset for NEW policy. EXISTING EXCEPTIONS (verified; X-11 is NOT held today everywhere): portal sign-in codes TTL 10 min / 5 attempts / 60 s cooldown / 20 codes per day (`iam/sign-in-codes.ts:10-19`, marked shortcut); R5 earnings bands and 100-minor-unit constants (`packages/compliance/src/r5.ts:7-25`); provider webhook window 300 s (`int/provider-webhook.ts:9`); password minimum 12 (`lib/passwords.ts:9`); `genealogy.visibility_policy` code fallback named_depth 1 (`gen/downline.ts:7`, `SAFE_DEFAULT`); see also 06 MR-12 / 09 C-REG-10. DPS-0/1 must convert the sign-in-code cooldown/caps and webhook window to settings because they will govern the new registration and OTP flows | "Sensible configurable defaults" | **KEPT** | Applied by E-ADR-DPS-12 and all OD defaults | Every default PROPOSED DEFAULT, unset; no rate/threshold/window ships in code or migrations |
| X-12 | No %-of-volume pricing; no cheap one-time licence; no white-label edition | Commercial only | Company sells licences; members earn a percentage-type commission | **KEPT-CLARIFIED** | Clarification to be written into E-ADR-DPS-01 (proposal; the brief's ADR text does not yet say it): X-12 governs vendor-to-tenant pricing, not offerings sold or member commission | Vendor pricing stance; no source/white-label edition |
| X-13 | No native storefront, inventory, LMS, marketing automation, CRM pipelines, GL, social monitoring | Absent in code (per audit) | Marketplace, checkout, CRM pipeline, learning, resource library | **SUPERSEDED IN PART** | E-ADR-DPS-02 (catalogue, checkout, tracking, learning-lite, approved resource library), E-ADR-DPS-20 (member lead pipeline), E-ADR-DPS-08 (payments), E-ADR-DPS-13 (analytics) | Still refused: inventory, general ledger (GL **export** stays), social monitoring, marketing automation, scheduled posting, bulk messaging, lead scoring, AI prioritisation, project-management suite |
| X-14 | No workflow builder; fixed approvals | `approval_approver_is_not_preparer` CHECK `0002_tenancy_iam.sql:70` (per audit) | Quotation, refund, withdrawal, policy approvals | **KEPT** | E-ADR-DPS-12 respects it (fixed flows; no admin-built approval chains) | Whole rule |
| X-15 | No native mobile app; responsive web | Web only | "Mobile-first" | **KEPT** | None. Mobile-first **web** with bottom nav | Whole rule. Note: PWA manifest absent today (per audit); a decision for `06_UX_IA_ONBOARDING_AND_MOBILE.md` |
| X-16 | No customer accounts / storefront screens; two public pages | `user_account.realm` CHECK tenant/portal/vendor (`0002_tenancy_iam.sql:39`, verified); portal invite requires `can_earn` (`apps/api/src/modules/iam/portal-accounts.ts:74`, verified) | Customer register/login/pay/access/renew | **SUPERSEDED IN PART** | E-ADR-DPS-03 (token pages + e-mail OTP; no portal account), E-ADR-DPS-18 (enumerated public routes with per-route CSP) | No customer realm and no `can_earn` relaxation until DPS-12 with its own ADR and passing sweep tests (CG-18) |
| X-17 | No recruiting tools; no platform-held value; no %-of-volume pricing | No recruiting feature; enrolment staff-entered (`par/participant-writes.ts:141`, per audit) | Self-registration with referral code; share kit; landing pages | **SUPERSEDED IN PART** | E-ADR-DPS-05 (product/service/campaign links allowed; invite/join-and-earn links OFF per market `link_policy`), E-ADR-DPS-20, E-ADR-DPS-21 | Recruitment never pays (DB invariant); `enrolment_only_pay` stays Blocked; no recruit-prospect type; no sign-up leaderboards or targets |
| X-18 | Licence lapse never blocks calculation/payout | V1, unbuilt | n/a | **DORMANT** | None | Kept inert |
| X-19 | Self-hosted needs no call home | V1, unbuilt | n/a | **DORMANT** | None | Kept inert |
| X-20 | Do not sell to Bangladeshi MLM operators; no Bangladesh multi-level pack | **Policy only, no code** (grep finds nothing; `markets.ts:97`) | Bangladesh is a stated target; referral/team/recurring commission | **COUNSEL-BLOCK** | E-ADR-DPS-16 (restricted-market gating enforced in DB code; supersedes the policy-only enforcement gap, does not assert legality) | Bangladesh market stays draft; default kind = direct seller-only depth 1; team/upline/recurring-upline OFF until `counsel_confirmed` pack row; counsel confirmation of CR-1..CR-14 (at minimum CR-1..CR-8, CR-11, CR-12 for any Bangladesh commission or sale; AQ-BD-02 and AQ-BD-04 are worded for a software vendor and are restated as CR-3/CR-4, so answering AQ-BD-01..04 alone does NOT unlock Bangladesh; AQ-BD-05 tax and AQ-BD-06 data are also in scope); a later superseding ADR must record the permitted structure |
| X-21 | Do not market breadth, AI, plan legality, income | GTM only | Company now sells AI products | **KEPT-CLARIFIED** | Clarification to be written into E-ADR-DPS-01 (proposal): the "AI" clause meant marketing the commission platform; catalogue AI offerings are customer deliverables. Income and legality claims remain banned (CG-07) | No income outcome claims; no "compliant" claims |
| X-22 | AI only summarises diffs; no model writes plans or ledger | No AI code | AI **products** sold | **KEPT** | E-ADR-DPS-02 keeps lead scoring and AI prioritisation refused | No model output writes to plans or ledger |
| X-23 | Preparer is never approver | DB CHECK (per audit) | Withdrawals, refunds, quotations, policies | **KEPT** | Reused by E-ADR-DPS-06, -12, -15 | Whole rule; DB triggers not relaxed |
| X-24 | Nothing overwritten | `forbid_mutation` on ledger/results/order events (per audit) | Reversals, refunds, backward compatibility | **KEPT** | E-ADR-DPS-09, -19 | Reversals are new rows; migrations 0001-0705 frozen, additive 0900+ only |

### 3.1 X-13 broken into its nouns

| Noun | Outcome | ADR / reason |
|---|---|---|
| Storefront / catalogue / checkout | Superseded | E-ADR-DPS-02, -08. Collection rail is separately gated by AQ-01 and counsel (mainstream processors restrict MLM-like merchants, per repo screen P2/R72) |
| Inventory | Not needed | Digital goods |
| LMS | Superseded in part | E-ADR-DPS-02: native-lite (paths, courses, lessons, fixed quiz types, completion certificate); free training only; never blocks payout. SCORM/xAPI, gamification, live classes out of scope |
| Marketing library | Superseded in part | E-ADR-DPS-02: versioned approved assets, author != reviewer, default-deny scope. Not "marketing automation" |
| CRM pipelines | Superseded in part | E-ADR-DPS-20: member-owned leads, 7 fixed stages, system-only Converted; lead scoring refused; prospect controllership OQ-27 COUNSEL-REQUIRED |
| General ledger | Kept refused | GL export stays; commerce truth is separate (E-ADR-DPS-13) |
| Social monitoring | Kept refused | |

---

## 4. DEC items against the vision

Source rows: DOQ:76-96. Founder-decided set is only DEC-01, DEC-02, DEC-17 (principle), DEC-19 (DOQ:97); others are Proposed/Provisional, so superseding them is easier than superseding a founder decision, but E-ADR-16 still requires an explicit amendment.

| DEC | Decision | Status (DOQ) | Outcome | ADR / treatment |
|---|---|---|---|---|
| DEC-01 | Scope: compliance analytics, then engine; storefront/LMS/CRM/GL integrate or drop | Decided (founder) | **SUPERSEDED** (positioning) | E-ADR-DPS-01 (reposition), E-ADR-DPS-02. Only the founder can supersede it |
| DEC-02 | Market-neutral core, rules in market packs | Decided (founder) | **KEPT** | Strengthened: E-ADR-DPS-16 makes per-market legal gates data enforced in DB code |
| DEC-03 | Calculate and instruct; no funds, wallets, e-pins, crypto | Provisional (counsel Q-2) | **SUPERSEDED IN PART** | E-ADR-DPS-06; stays provisional pending counsel |
| DEC-04 | Guardrail stance Moderate | Provisional | **KEPT-CLARIFIED** | Exposure is now direct; stance needs founder + counsel re-decision. Structural guards (DPS-3) replace "warn" for the pay-without-sale case |
| DEC-05 | Honesty policy | Provisional | **KEPT** | E-ADR-DPS-07 narrows wording tests only |
| DEC-06 | Commerce integrated, not built | Provisional | **SUPERSEDED** | E-ADR-DPS-02 |
| DEC-07 | Pricing per active payee | Provisional | **MOOT / SUPERSEDED** | **Gap:** no E-ADR-DPS text names DEC-07. Proposal: add it to E-ADR-DPS-01's superseded list (business is now selling own offerings) |
| DEC-08 | Two MVPs gated, A before B | Provisional | **MOOT** | **Gap:** same. Already bypassed by E-ADR-07/14/20 (`ARCHITECTURE_DECISION_LOG.md:13,20,26`, per audit); add to E-ADR-DPS-01 |
| DEC-09 | Earnings distribution A; publication V1 | Proposed | **KEPT** | Publication built as `lgl` disclosure (DPS-3) |
| DEC-10 | Placement trees in model | Provisional | **KEPT** | Tree view reuse; unilevel, placement unused for members |
| DEC-11 | No workflow builder | Proposed | **KEPT** | = X-14 |
| DEC-12 | No native mobile app | Proposed | **KEPT** | = X-15 |
| DEC-13 | Customers are not users; two public pages | Proposed | **SUPERSEDED IN PART** | E-ADR-DPS-03, -18 |
| DEC-14 | No numeric values defined | Decided (doc rule) | **KEPT** | = X-11 |
| DEC-17 | Two editions from one codebase | Decided (founder) principle | **KEPT-CLARIFIED** | One operating company = one production tenant; multi-tenant capability and vendor realm retained; self-hosted edition is not pursued by this transformation (not decided here) |
| DEC-18 | Licence lapse | Proposed | **DORMANT** | |
| DEC-19 | Phase-2 research on Bangladesh and India | Decided (founder) | **KEPT** | Source of the legal screens cited here |
| DEC-20 | No Bangladeshi MLM; single-level affiliate only after counsel (AQ-13) | Provisional | **COUNSEL-BLOCK** | E-ADR-DPS-16 |
| DEC-21 | India first market pack | Proposed | **UNRESOLVED** | **Gap:** vision reopens launch-market choice (FD-02). No E-ADR-DPS decides markets; OD-05 holds it. India score 3.20 vs Bangladesh MLM 1.45 / affiliate 2.35 (R75:24, per audit) is input, not decision |
| DEC-15, -16 | Not present (numbering gap, DOQ:92) | | n/a | |

### 4.1 Architecture ADR-xx, engineering E-ADR, business rules bearing on the vision

| Item | Outcome | Note |
|---|---|---|
| ADR-01 modular monolith | KEPT | 17 new facade-only modules (`pub rol res cat reg ref pmt sub chk cmn wal itg lgl svc net lrn mem`) |
| ADR-02 regional cells / RLS | KEPT-CLARIFIED | One tenant; do not remove `tenant_id` (audit H13) |
| ADR-03 bitemporal genealogy | KEPT | Existing sponsor edges untouched |
| ADR-05 declarative primitives | KEPT | No new engine primitive in phases 1-6; optional later rate-table kind deferred behind byte-identical goldens (E-ADR-DPS-12) |
| ADR-07 obligations sub-ledger, no GL | KEPT | Revenue does not post to the commission ledger (E-ADR-DPS-13) |
| ADR-08 commerce via ingestion API | SUPERSEDED IN PART | `ord receive()` stays the **only** path from verified sale to money owed; native checkout sits in front (E-ADR-DPS-11) |
| ADR-09 provider adapters, tenant-owned | KEPT-CLARIFIED | Payment adapters live in new `pmt` outside `pay/**` (E-ADR-DPS-08); `pay/network-guard.test.ts` untouched; real gateway only after AQ-01 |
| ADR-13 erasure by pseudonymisation | KEPT | All new tables enter privacy map/export/erasure (CG-11) |
| E-ADR-02 in-app identity, "reverse before production" (`ARCHITECTURE_DECISION_LOG.md:8`) | NEEDS DECISION | Public sign-up makes this a G2 blocker; IdP posture decision in DPS-6 G-PROD (OD-21). No new E-ADR-DPS covers it |
| **E-ADR-16 refusal list stays refused** (`ARCHITECTURE_DECISION_LOG.md:22`) | AMENDED | E-ADR-DPS-01..21 amend it item by item; superseded rows are marked, not deleted (CG-01) |
| E-ADR-47 one journal entry per run | KEPT | E-ADR-DPS-09 reaffirms; per-sale journal entries refused |
| E-ADR-43 order-line clawback | KEPT | Reversal path for refunds/chargebacks after release |
| BR-LED-03 "wallet" wording (`04_BUSINESS_RULES.md:184`) | SUPERSEDED IN PART | With E-ADR-DPS-06 |
| BR-GRD-01 enrolment-only pay | KEPT | Predicate exists; no rows ship; DPS-3 adds rows staged at `reported` / future effective_from |
| BR-GRD-02 participant fees | KEPT, GAP | No predicate today; `participant_fee` added in DPS-3 |
| BR-HON-01 | KEPT (hard) | Narrowed only in wording-test scope |
| BR-HON-02 disclosure linked | KEPT | Built in DPS-3 |
| BR-REV-02 reversal alters closed period | OPEN, COUNSEL-REQUIRED | Mechanism = late queue; policy value (recovery) = OD-10 |
| BR-REV-01, -03..-05 | UNVERIFIED | Lost with original catalogue (OQ-22); subscription-reversal rules may have lived there |

---

## 5. Proposed superseding ADR set (E-ADR-DPS-01..21)

All PROPOSED and NOT approvable yet: the decision text lives in `02b_ADR_PACK_DRAFT.md` (written in the final review pass because the structured planning output that the design brief points at, `design/00_DESIGN_BRIEF.md` s14, is not committed to the repo); this table is the conflict ledger. Amendments from the final review are marked in `02b`. "Gate" = what must be true before the ADR's dependent work.

| ADR | Title | Supersedes / amends | Keeps | Gate before dependent build | First increment |
|---|---|---|---|---|---|
| E-ADR-DPS-01 | Reposition as single-company digital product and services operator (multi-tenant retained) | DEC-01 positioning; product definition in `PROJECT_ENGINEERING_CONTEXT.md`. **Proposed additions:** DEC-07, DEC-08, X-12 and X-21 clarifications (not yet in brief text) | One company = one tenant; no tenant-specific code (X-05); superseded rows marked not deleted | Founder approval; operator exposure COUNSEL-REQUIRED | DPS-0 |
| E-ADR-DPS-02 | Native catalogue, checkout, tracking, learning-lite, resource library | X-13, DEC-06 in part | Scheduled posting, bulk messaging, lead scoring, AI prioritisation, PM suites refused | CG-01 | DPS-2 (cat), DPS-10 (lrn, res) |
| E-ADR-DPS-03 | Customer identity: token pages + e-mail OTP; no portal accounts | X-16, DEC-13 in part | `portal-accounts.ts:74` (`can_earn`) not relaxed | CG-01; customer realm only via DPS-12 + CG-18 | DPS-4 |
| E-ADR-DPS-04 | Host-verified tenant resolution | Clarifies X-08 | Tenant never from client after sign-in; referral code never selects tenant | CG-01 | DPS-0 |
| E-ADR-DPS-05 | Product/service referral links allowed; invite links OFF; recruitment never pays | X-17, PD-01 s9 in part | Commission needs a paid order line (DB invariant). `enrolment_only_pay` catches ONLY enrolment-only measures; recruit-timed or recruit-self-purchase-funded upline pay (`pay.fast_start`, `pay.matching`) is refused by policy and by new predicates (DPS-3 exit), not by that guardrail | counsel per market for invite links | DPS-1 (codes), DPS-4 (links) |
| E-ADR-DPS-06 | Derived Earnings & Balance + withdrawal request queue (full payable only) | X-03, DEC-03 in part | No stored value, pay-from-balance, e-pins, crypto, transfers, fees, partial lines, auto-approval | CG-08: counsel Q-2/Q-9 recorded before `withdrawals.mode` leaves `batch_only`; DPS-0 spike (c) | DPS-5 |
| E-ADR-DPS-07 | Wording-test narrowing with scoped allow-lists | X-01 (scope), BR-LED-03 wording; X-02 unchanged | BR-HON-01 projection / leaderboard / target / streak / growth-delta bans; tests narrowed not deleted | Approved **before the first UI increment**; independent reviewer | DPS-0 / DPS-3 |
| E-ADR-DPS-08 | `pmt` outside `pay/**` | Amends reading of L3/network-guard | `pay/network-guard.test.ts` untouched; hosted only, no PAN | CG-04: provider written eligibility (AQ-01), `funds_holder` recorded | DPS-4 (sandbox + manual_bank) |
| E-ADR-DPS-09 | Record at sale, settle in batch | Reaffirms E-ADR-47, X-24 | One calculator (the weekly run); per-sale journal entries refused | CG-17: reconcile advisory first, hard gate after two clean pilot runs | DPS-4 (AMENDED in final review: entries are created at RELEASE only; allocation runs when a run is CALCULATED with run/calculation binding; see `02b` R-1, R-2) |
| E-ADR-DPS-10 | Deferred crediting H1 and market topology | none | No sponsor-edge copying into a new market without separate ADR | DPS-0 spikes (a), (e); OD-01 | DPS-0 spike, DPS-4 |
| E-ADR-DPS-11 | First-party order namespace | none | Platform source prefix chosen by spike (f) (default `api:platform_dps`, no CHECK widening; `connector:` carries store semantics); `chk` sole `receive()` caller; one billing unit per order | forged-prefix test; over-quantity platform refund refused golden; health-view entry | DPS-0, DPS-4 |
| E-ADR-DPS-12 | Commission policy split: class binding vs rates | Resolves plan-audit C2; respects X-14, X-11 | Rates only in plan versions (3-person, notice); notice shortening COUNSEL-REQUIRED | OD-16 | DPS-4 |
| E-ADR-DPS-13 | Analytics read commerce truth | ADR-AA-1 equivalent | No GL; accrued vs committed never summed | | DPS-11 |
| E-ADR-DPS-14 | Subscription model, `renewal_failed` | none | `renewal_failed` refused in `ord`; cancellation never an `ord` cancelled event | CG-12 consumer-law duties | DPS-7 |
| E-ADR-DPS-15 | Single integrity store `itg` | Replaces proposed sibling flag tables | `payout_hold` unchanged; humans decide, no automatic forfeiture | | DPS-3 |
| E-ADR-DPS-16 | Restricted-market gating enforced in code | X-20, DEC-20 enforcement gap | Does not assert legality; Bangladesh stays draft; empty pack = incomplete; risk acceptance cannot substitute | CG-02, CG-03; counsel brief CR-1..CR-14 | DPS-3 (AMENDED: a market with no `market_legal_review` is treated as restricted until reviewed; G2 additionally needs CG-20 for the pilot market, whichever country it is) |
| E-ADR-DPS-17 | Refund after payout: netting only | Reaffirms X-04 | Never a bank debit | CG-09 before real money; recoverability COUNSEL-REQUIRED | DPS-6 |
| E-ADR-DPS-18 | Allowed public surfaces and per-route CSP | X-16/DEC-13 two-page limit | Lax capture cookie distinct from Strict session cookie | | DPS-1 |
| E-ADR-DPS-19 | Delivery safety rules | none | 0001-0705 frozen, 0900+ additive, NOT VALID then VALIDATE, backup + restore drill, human approval for deploys/real money (CG-13, CG-15) | | DPS-0 |
| E-ADR-DPS-20 | Member-owned lead pipeline | X-13, DEC-06 "CRM pipelines" in part | Lead scoring refused; leads not participants; X-17 respected | OQ-27 COUNSEL-REQUIRED before production lead data (CG-11) | DPS-9 |
| E-ADR-DPS-21 | Network performance views | X-01 and BR-HON-01 performance clause narrowed | No rank, percentile, growth delta, recruit count as performance; `named_depth` unchanged; OFF in restricted markets | | DPS-9 |

Mapping from the earlier audit's draft set (ADR-S1..S8, `audit/decisions_conflicts.md` s.9): S1 -> DPS-01/02/03/08; S2 -> DPS-06; S3 -> DPS-05/20/21; S4 -> DPS-16; S5 -> DPS-09/12; S6 -> DPS-04/18; S7 -> DPS-07; S8 -> DPS-19.

### 5.1 Coverage gaps and inconsistencies found in this pass

| # | Finding | Proposed fix | Owner |
|---|---|---|---|
| 1 | The DPS-0 scope wording (`08` and the originating planning output) says "ADR pack E-ADR-DPS-01..19" but CG-01 and this table run to **-21** (the brief file itself contains none of this wording; it was attributed to it in error) | RESOLVED: G0 needs 01..19; 20 and 21 are approved before DPS-9 (08 I-7) | Roadmap writer |
| 2 | DEC-07, DEC-08, DEC-21 are not covered by any E-ADR-DPS text | Add DEC-07/08 to E-ADR-DPS-01's superseded list; DEC-21 stays open under OD-05 | ADR author |
| 3 | X-12 and X-21 need clarifying sentences that the ADR text lacks (the ADR text was not on disk before `02b`) | Added to E-ADR-DPS-01 in `02b` | ADR author |
| 4 | E-ADR-02 (in-app identity "before any production use") has no E-ADR-DPS | Covered only by OD-21 / DPS-6; promote to an explicit ADR before G2 | Founder + engineering |
| 5 | Some originating prose cited OD-23 for self-purchase and OD-27 for VAT; the register has OD-22 (self-purchase), OD-25 (tax), OD-23 (training gates / registration mode) | RESOLVED: all documents use the register; OD-27 is now the pilot-market decision | `09` carries the register |
| 6 | Supersession of the founder-decided DEC-01 and DEC-02 treatment must be a founder act; an agent or workflow cannot supply it (MASTER_PROJECT_MEMORY.md:62, CG-15) | Founder signs the pack | Founder |

---

## 6. What is not superseded (stays refused, by design)

Stored value or platform-held member funds; spendable on-platform balance; pay-from-earnings; e-pins; crypto balances or payouts; member-to-member transfers; top-ups; withdrawal fees; partial-line withdrawals; withdrawal auto-approval; any income projection, estimator, target, streak, leaderboard, ranking, percentile, growth delta or recruit-count performance; enrolment-based or recruitment-only pay; membership/joining/"partner licence" fees; upline view of downline leads; lead scoring and AI prioritisation; scheduled posting and bulk messaging; escrow; native PM suite; card (PAN) capture or storage; workflow builder; native mobile app; copying genealogy into a new market without a separate ADR; importing the legacy site's rates or claims as policy; Bangladesh team/override/recurring-upline commission before written counsel answers; any real money movement, production deploy or push without explicit human approval (CG-15).

---

## 7. Wording tests the vision will trip (E-ADR-DPS-07 handling)

| Test (read) | Pattern | Vision words that trip it | Handling |
|---|---|---|---|
| `apps/web/src/refused-content.test.ts:6-13` (verified) | `/wallet/i` over every non-test `.ts/.tsx/.css` in `apps/web/src` | "Earnings & Wallet", wallet icon names | Neutral label "Earnings & Balance" until E-ADR-DPS-06; word changes only in the same commit as the scan change |
| `apps/web/src/features/portal/team-rank.test.tsx:158-160` (verified) | `/project\|potential\|could earn\|estimate\|target\|streak\|leaderboard\|rank(ed)? among\|wallet/i` (TS-53) | "project" (project management product copy), "target", "estimate", "potential" | Scoped allow-list for catalogue keys; work screens stay strict |
| `apps/web/src/features/overview/overview.test.tsx:167-168` (verified) | same plus `top earner` | dashboard copy | same |
| `apps/api/src/modules/rpt/dashboards.test.ts:84` (verified) | `FORBIDDEN_FIELDS /projection\|potential\|estimate\|target\|rank\|leader/i` | field names such as "rank", "leader" | Narrow to approved catalogue keys; no dashboard field may match the narrowed list |
| `apps/api/src/modules/comp/portal.test.ts:63` (verified) | `/projection\|potential\|estimate\|target/i` | API fields | same |
| `not.toMatch(/wallet/)` in payouts, ledger, tax, overview, integrations, people tests (per audit; payouts test line 90 read) | `/wallet/` | label | Changed together with the scan, same commit |

Note the substantive trap: "project" appears inside the catalogue itself ("project management" is one of the founder's named products). A literal regex would fail on a legitimate offering name; this is why the narrowing is by approved catalogue keys and files, with an independent reviewer, and why tests are narrowed and never deleted.

---

## 8. Counsel and tax questions this business model depends on (COUNSEL-REQUIRED)

This document records them; it answers none. Detail and brief: `07_COMPLIANCE_INTEGRITY_AND_DISCLOSURES.md` (CG-02, counsel brief CR-1..CR-19).

| Question | Repo anchor | Blocks |
|---|---|---|
| Does a single-level referral commission fall outside the Bangladeshi MLM licence regime? (AQ-BD-01) | R70:38; the same document reports a licence requirement, none renewed after 2015, e-commerce guideline wording barring MLM via e-commerce (R70:26-29, secondary sources, guideline PDF "not read"), a March 2025 central-bank circular (R70:31, not read) | Any Bangladesh commission kind (OD-06), G3 for Bangladesh |
| Operator exposure when the company itself runs the network (vendor case AQ-BD-02 is the only one researched) | R70:39 | E-ADR-DPS-01 |
| Founder exposure (AQ-BD-04) | R70:41 | Founder decision |
| Is a derived "earnings balance" plus company-initiated payout on request a licensable activity? (Q-2, Q-9) | DOQ:192; R51 option 1 "calculate and instruct" is the MVP default, option 3 platform-operated stored value is "Not in scope" (`RESEARCH/51_LEGAL_AND_REGULATORY_RESEARCH (1).md:186-197`) | `withdrawals.mode` leaving `batch_only`, wording "wallet" |
| Merchant of record / funds holder for customer payments | OD-03 | Live payment adapter |
| VAT/digital-services tax, invoice numbering, withholding for non-position referrers | Not researched in repo (UNVERIFIED); OD-25 | G2, G3 |
| Consumer law: refund, cooling-off, auto-renewal, cancellation | OD-09, OD-15, CG-12 | Subscriptions go-live, offering publish |
| Prospect/lead data controllership; data localisation (C-BD-1) | OQ-27, OD-18 | CRM in production |
| Recovery of refund/chargeback after commission paid | OD-10, Q-10 | G2 |
| Shortening commission-change notice | Plan notice rules (audit C11) | Founder's "fast policy change" wish |
| Marketing claims on every member-facing surface and the legacy site | CG-07 | G2 |

---

## 9. What is kept: backward-compatibility commitments

| Preserved | How | Evidence |
|---|---|---|
| Existing members (`participant`), positions, sponsor relationships, customer servicing | Never updated or deleted; new member layer is `participant` + `position` + `relationship`, not a parallel table | audit H11, participant is never deleted (0200 guard, per audit) |
| Wallet-like balances and transaction histories | Balances stay sums of postings (`led_balance`); no stored balance; **no opening entries for existing members** | brief s.9 |
| Orders, results, journal entries, postings, payouts | Insert-only; reversals are new rows | X-24 |
| Committed-period replay | Engine, plan versions, ledger types and genealogy tables unchanged in phases 1-6; goldens byte-identical | brief s.1 |
| Existing members' access today | Never blocked from what they do now (`agreements.reacceptance_blocks` unset); back-fill writes only new rows (dormant `referral_code`, grandfathered `member_profile`) | brief s.9 |
| Schema safety | 0001-0705 frozen; additive 0900+; NOT VALID then VALIDATE; backup before migrate; restore drill asserting invariants P1-P11 (reviewer != author) | E-ADR-DPS-19; today's deploy has no backup (`deploy/README.md:45`) |

If real members and balances exist **outside** this repo (OD-02, UNVERIFIED), they are not touched by any of the above. Their onboarding would be: IMP/MIG into a draft market, balances as one approved `migration_opening` entry with parallel run and second-person sign-off (BR-MIG-01); IMP refuses PII, so a legacy account-claim flow (mailbox proof, no auto-merge) is a separate high-risk COUNSEL-REQUIRED work item scheduled in DPS-13 only if the scenario is real. IMP/MIG is never used on participants that already exist.

---

## 10. Business decisions this model cannot ship without (summary; full text in `09_OPEN_DECISIONS_AND_DEFAULTS.md`)

All values UNSET; none is proposed numerically anywhere.

| OD | Question | PROPOSED DEFAULT (behaviour only) | Blocks |
|---|---|---|---|
| OD-01 | Reuse existing market with a fulfilled-crediting plan version, or new market (no sponsor-edge copying) | Reuse only if DPS-0 spike proves byte-identical replay; else new market with fresh referral network. Founder must accept that tradeoff | DPS-4 |
| OD-02 | Do real members/balances exist outside this repo | UNVERIFIED; treat repo data as synthetic | DPS-1 back-fill scope, DPS-13 |
| OD-03 | Merchant of record / funds holder | Company, own provider account | G2 |
| OD-04 | Eligibility hold length by offering kind | Setting unset; **unset refuses live sales** | DPS-4 live sales |
| OD-05 | Launch markets and currencies | One market per currency; BDT created as BDT; Bangladesh draft | DPS-0 |
| OD-06 | Permitted commission kinds per market | Direct seller-only; others OFF until counsel | DPS-3, G3 |
| OD-09 | Refund / cooling-off by offering kind | Unset; offering cannot publish without a resolved policy | DPS-2, G2 |
| OD-10 | Recovery after payout | Netting only | G2 |
| OD-11, OD-12 | Withdrawal policy; word "wallet" | `batch_only`; "Earnings & Balance" | DPS-5 |
| OD-13 | Pilot payment and payout rail | `manual_bank` two-person; `bank_file_csv` payout | G2 |
| OD-16 | Accept plan-version flow for rate changes | Yes | DPS-4 |
| OD-22 | Self-purchase commission | OFF | DPS-4 |
| OD-24 | Legacy site takedown owner and timing | Founder, before any member-facing launch | G2 |

---

## 11. UNVERIFIED in this document

- Whether any production member or balance data exists outside this repository (OD-02).
- Any Bangladeshi law fact: all come from secondary-source screening notes (R70, R75, R51) that say they were not counsel-reviewed and that the guideline PDF and central-bank circular were not read.
- VAT/consumer/e-commerce duties for digital sales (not researched in repo).
- Spike outcomes: `fulfilled_at` driving crediting, amount line source for percentage commission, partial/full payout guard behaviour, allocation replay cost, market topology (DPS-0).
- BR-REV-01/-03..-05 and about 22 other rules lost with the original catalogue (OQ-22).
- No effort total is asserted (the earlier "40-60 engineer-months" figure is withdrawn; see `08` s1.2).
- Lines marked "per audit" were not re-read by this author.
