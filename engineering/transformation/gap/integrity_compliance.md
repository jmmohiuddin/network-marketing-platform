# Gap analysis: Business-model integrity and compliance

Area: safeguards against fake sales, self-referral, duplicate transactions, commission manipulation, referral fraud, unauthorised withdrawals, artificial subscription activity and recruitment-only commission; no guaranteed-income claims; earnings disclosures; customer refund policy; member agreement/T&C; marketing-claims review; Bangladesh and other-market legal review (DEC-20/X-20); fraud signals, holds and cases (cpl/cas reuse).
Method: audit digest, `audit/compliance_bangladesh.md`, `audit/decisions_conflicts.md`, `audit/participants_referral.md`, sibling gap notes (`commission_engine.md`, `wallet_withdrawals.md`, `checkout_payments.md`, `subscriptions.md`, `registration_onboarding.md`, `sales_center.md`, `network_management.md`, `resource_center.md`, `services.md`), re-checked against the code and migrations named below. No source file changed. Evidence is `path:line`; `M/`=`packages/db/migrations/`, `A/`=`apps/api/src/modules/`, `W/`=`apps/web/src/`, `RC/`=`research-completion/`.
Status words: exists / enhance / new / drop / conflict. UNVERIFIED = not confirmed in a file read. COUNSEL-REQUIRED = a legal or tax point; the repo research is screening grade (secondary sources, no counsel review, `RC/70:9`), and nothing here asserts any law as settled. Every default is labelled PROPOSED DEFAULT, is stored as approved configuration (DEC-14/X-11), and needs business confirmation. No rate, threshold, window or fee is proposed as a number anywhere in this note.

## 1. Verdict

1. **The machinery is strong, the content and the transaction-level reach are missing.** Idempotency, SoD, step-up, append-only history, hash-chained audit, hashed duplicate signals, holds, case framework, guardrail framework with override SoD, pack tables with basis status, go-live gate and R1-R5 indicators all exist and are reusable. But every one of them watches plans, participants or payouts. None looks at a sale, a subscription cycle or a referral event, which is where the vision's fraud risks live (`A/modules/cpl/guardrails.ts:32-55` evaluates plan rule graphs only).
2. **Three newly verified facts change the design** (not in the digest):
   - `participant_signal.kind` is CHECK-limited to `identity_ref|payment_fingerprint|address|device_id` (`M/0200:235`, `A/modules/par/schemas.ts:7`). There is no e-mail or phone signal, although `registration_onboarding.md` R6 assumes both. Widening the CHECK is a prerequisite for self-referral detection on self-registration.
   - A buyer whose type can hold positions is credited to their **own** active position (`source 'buyer'`, `A/modules/ord/attribution.ts:68-71`), and `resolveSponsor` never compares the sponsor's owner with the new participant (`A/modules/par/positions.ts:26-44`). A grep of `apps` and `packages` for self-referral finds no code at all. Self-purchase and self-sponsorship are therefore unguarded today.
   - Agreements are a single stream per market: `currentVersion` returns the latest `agreement_version` of the market with no kind (`A/modules/par/agreements.ts:25-30`, `M/0200:250-266`), acceptance is accepted only for that latest version (`:38-40`), is enforced only at enrolment (`assertEnrolmentAcceptance`, `:68-76`) and is recorded only by a staff route (`POST /v1/participants/:id/agreement-acceptances`, `A/modules/par/participant-writes.ts:175`). T&C, earnings disclosure, commission schedule and refund policy cannot coexist as separately versioned, separately accepted documents.
3. **DEC-20/X-20 is a sales-policy decision with no code behind it** (`A/modules/ten/markets.ts:96-100`, `A/modules/ten/market-routes.ts:28`; grep finds Bangladesh only in test/ISO files). The vision changes the question: the company is now the operator, not the vendor (`RC/70:17` reasoning applies directly). Recommended first deliverable for Bangladesh is a counsel brief, not code (section 6).
4. **The structural answer to "recruitment alone is not product revenue" is an invariant, not a report**: no commission row may exist without a paid, non-refunded order line (or paid subscription cycle); registration never creates money; depth and kinds are per market. Guardrail predicates and R3 then monitor it. This is cheap to enforce at the database level in the new commission-entry table (sibling `commission_engine.md`) and impossible to bolt on later.
5. **Build order**: (a) ADRs and counsel brief; (b) structural guards and signal widening; (c) integrity layer (signals, holds, cases) wired to commission eligibility and withdrawal blockers; (d) disclosures, claims scanner and agreement kinds before any member-facing sales content; (e) pack content authored at `screening`. The legal gate (e) is a business gate, not a coding task, and blocks go-live in Bangladesh whatever the code does.

## 2. Existing assets verified in this pass

| Asset | Evidence | Fit |
|---|---|---|
| Hashed duplicate signals, configurable match rule, system-opened duplicate case, hold activation | `A/modules/par/signals.ts` (HMAC-SHA256 per tenant and kind), `participants.duplicate_matching` setting `A/modules/ten/settings.ts:96-108` (no default: unset = no matching, `signals.ts` findDuplicates), `case_file` type `duplicate` system-opened (`M/0502:10-30`) | Base for self-referral and fake-account detection; four kinds only |
| Payout blockers shared by batch selection and portal statement | `pay_payee_blockers` returns no_bank_details, bank_detail_cooling_off, duplicate_case, tax_profile_missing, hold, returned_payment_open (`M/0503:78-116`) | Single choke point for withdrawal integrity holds; copy latest body when extending |
| Holds | `payout_hold` per (participant, market) placed and released by a user with reason (`A/modules/pay/holds.ts:15-50`); system placement impossible (`placed_by` NOT NULL, per wallet note W-20) | Reuse for staff holds; system holds need a separate table |
| Guardrails | 2 predicates only: `enrolment_only_pay`, `starter_kit_volume` (`A/modules/cpl/guardrail-checks.ts:114-117`); unknown predicate evaluates to opaque-warned (`:120-125`); override needs step-up, 20-2000 char reason, SoD (`A/modules/cpl/guardrail-routes.ts:80-131`) | Add predicates; keep fail-safe default |
| Case framework | `CASE_TYPES` closed list of 12 (`A/modules/cas/types.ts:7-10`); system-opened only for duplicate, returned_payment, privacy, bank_detail (`M/0502:14-16`, latest insert guard `M/0606:108` per digest) | New case types need CHECK and guard widening |
| Grievance register | subjects `participant|market`; market subject stores no letter (`A/modules/cpl/grievance-case.ts:49-55`); pack-driven timers (`M/0700:38-42`) | Reuse for member and customer complaints; customer-as-participant subject UNVERIFIED |
| Pack tables | `pack_rule.kind` CHECK = grievance_register, delisted_register, plan_filing, tax_year, tax_id_format (`M/0700:63-64`); params validated by `pack_rule_params_ok` (`M/0700:36-53`); immutable (`forbid_mutation`) | Add kinds by redefining both in a new migration |
| Go-live | `RISK_ACCEPTANCE_REQUIRED` while mandatory rules are at `screening` (`A/modules/ten/go-live.ts:217-220`); `agreement_versions` automatic checklist item (`A/modules/ten/checklist.ts:29`); `pack_rules` complete for an empty pack (`checklist.ts:215`, per audit) | Gate per market; tighten for restricted markets |
| R1-R5 | `packages/compliance/src/r1.ts..r5.ts`; facts only from `imp` (`A/modules/imp/facts.ts:11,25,39`); `purpose` and `source_kind` CHECK-closed (`M/0004:122,144`); R5 bands hard-coded (`packages/compliance/src/r5.ts:8,19-25`) | Evidence basis for disclosure and source-mix monitoring after a native fact writer |
| Statements | `disclosure_url: null` (`A/modules/comp/statements.ts:192`) | Hook already present |
| Refused-content tests | `W/refused-content.test.ts:4-14` (word "wallet"), TS-53 regexes (`W/features/portal/team-rank.test.tsx:158-161`, `overview.test.tsx:167-168`, `A/modules/comp/portal.test.ts:63`) | Honest-copy tripwires; need ADR-scoped rewrite, not deletion |
| Order natural-key dedup, held/reject queue, `renewal_failed` refused | `A/modules/ord/inbound.ts:76-80,103,234-251`; `A/modules/ord/event-ingest.ts:139-142` | Duplicate-transaction base; subscription integrity depends on lifting the refusal (subscriptions area) |
| Related-party declarations (staff) | `A/modules/iam/related-parties.ts:1-4` | Covers staff approvers only, not member self-referral |
| Legacy public claims | `site/network.phoyev.com/index.html:194-251` earnings estimator, `:234` "PROJECTED RANK TIER", `:51,56` 40K+ and $22M+ stats; `partner-plan/index.html:168` "Verified On-Chain"; `success-stories/index.html:127` "Verified Partner #PR-4491" | Live-site liability independent of code; recommend remediation outside this repo's build (section 5) |

## 3. Requirement classification

IDs IC-nn are local to this note. Sizes cover this area only; money-path pieces owned by siblings are referenced, not re-sized.

### 3.1 Fraud and manipulation safeguards

| ID | Requirement | Status | Existing assets (verified) | Work | Size | Risk |
|---|---|---|---|---|---|---|
| IC-01 | Fake sales (staged purchases, unverified payment, member buying for own downline) | new | `participant_signal` payment_fingerprint/device_id; duplicate case; order idempotency; payment verification arrives with checkout | Eligibility rule: commission only on a gateway-verified paid order outside the refund window and with no open integrity signal (sibling `commissions.eligibility_hold`); detectors: same payment fingerprint across member and customer, burst of first purchases per link, repeat payer, refund outlier; signals land in `integrity_signal`, hold in `integrity_hold` | L | High: false positives delay honest members; thresholds unset (X-11) so first release flags only exact-match signals |
| IC-02 | Self-referral and self-purchase manipulation | new | `resolveSponsor` (`A/modules/par/positions.ts:26-44`) has no owner compare; buyer credited to own position (`A/modules/ord/attribution.ts:68-71`); `participants.duplicate_matching` | (a) structural guard: a participant cannot sponsor or place another position of their own (service check plus DB trigger on `relationship`); (b) widen `participant_signal.kind` for `email`, `phone` (digest only); (c) setting `integrity.self_referral_rule`; (d) self-purchase never earns referral, team or recurring commission, and counts as personal use in R2; direct-commission treatment is a business decision (R-I2); (e) outcome is hold for review, never silent block of the sale | M | High: changing attribution of buyer-position changes who is credited (`orders_ingestion` hazard); existing orders untouched, rule applies to new first-party sales only |
| IC-03 | Duplicate transactions and duplicate purchases | exists / enhance | order natural key and `idempotent()` (`A/modules/ord/inbound.ts`, `A/lib/idempotency.ts`), ledger idempotency keys (`M/0400:59`), payout instruction keys | No new mechanism here. Add integrity tests (same Idempotency-Key replay, double webhook, double click, concurrent checkout) and a daily `integrity.duplicates.scan` for payments without one order or two orders for one payment; duplicate-purchase rule (same customer, same offering, live subscription) belongs to checkout/subscriptions | S | Low |
| IC-04 | Commission manipulation (rate edits, manual adjustments, back-dating) | enhance | plan governance with 3 people (`A/modules/pln/lifecycle.ts:99-248` per digest), manual adjustment with preparer != approver and related-party block (`A/modules/iam/related-parties.ts`), period freeze, append-only results | Policy changes: versioned, two-person approval, effective at a future point, never retroactive (sibling `commission_policy_version`); add detector: policy version raising a line outside configured guard, adjustment volume per approver; audit export; no edit path to committed lines (already DB-enforced) | M | Medium: C2 conflict (3-person plan flow vs lighter per-offering approval) is decided in the commission area |
| IC-05 | Referral fraud (fake accounts, rings, sponsor hopping, code stuffing) | enhance | duplicate case, `genealogy_change`/`genealogy_correction` cases with second-person approval (`A/modules/gen/genealogy-cases.ts:146-196`), bitemporal append-only relationships | Detectors in `network` area feed `integrity_signal` (merge `network_integrity_flag` into it, section 4.2); referral-code and `/join` abuse limits live in registration area; sponsor change stays case-only (no self-service) | M | Medium: rate limiter is in-memory (`A/lib/web-security.ts:43`), breaks beyond one API node |
| IC-06 | Unauthorised withdrawals | enhance | `pay_payee_blockers`, bank-detail cooling-off, shared-account review, step-up, SoD batches (`ledger_payouts` audit) | Owned by `wallet_withdrawals.md` (W-20, W-25). This area adds: `integrity_hold` read by `pay_payee_blockers`; hold on any open integrity case; MFA required to withdraw is a new rule, not an existing control (portal MFA optional, `A/modules/iam/mfa.ts:41`) | M | High: shared function used by statement and batch selection |
| IC-07 | Artificial subscription activity (cheap subs to farm recurring commission, churn after cap, same-payer cycling) | new | nothing; `renewal_failed` refused (`A/modules/ord/event-ingest.ts:139-142`) | Structural: recurring commission requires policy in force AND live paid cycle (subscriptions area `sub_recurring_eligible`). Detectors: short-lived subscriptions per link, same payer many subscriptions, refunds right after commission release, upgrade/downgrade cycling. Plus R3 source mix by offering | M | Medium: depends on the subscription model existing; detectors written against its events |
| IC-08 | Recruitment-only commission | enhance | `enrolment_only_pay` predicate (`A/modules/cpl/guardrail-checks.ts:43-100`); R3 `enrolment_order` share; BR-GRD-01/02 (`product-documentation/02-prd/04_BUSINESS_RULES.md:203-204`) | (a) DB invariant on the commission-entry table: set-once `order_line_id` NOT NULL, no commission kind without a paid line; (b) new predicates `commission_without_paid_sale`, `commission_depth_exceeds`, `participant_fee`, `recurring_without_live_subscription` (warned first, `A/modules/cpl/guardrail-checks.ts` CHECKS map); (c) registration, onboarding steps, training completion and rank never create commission; (d) block joining fees and mandatory purchases (BR-GRD-02, MH-REQ-07) | L | High: new guardrail rows re-evaluate existing plan versions (`A/modules/cpl/guardrails.ts:36-44,93-99`, inference); stage at `reported` or future `effective_from` |
| IC-09 | Fraud signals, holds and cases as one layer | new | signals, `payout_hold`, `case_file`, guardrail decisions | Module `itg`: `integrity_signal`, `integrity_signal_event`, `integrity_hold`, `integrity_hold_event`, `integrity_detector_run`; case types `integrity_review`, `customer_complaint` (CHECK and insert-guard widening, copy latest function bodies); review queue and member-facing outcome codes | L | High: sibling flag tables must be merged (section 4.2) or two stores will diverge |
| IC-10 | Integrity monitoring and R1-R5 on the platform's own data | enhance | R1-R5 pure package; snapshots reproducible; native writer unimplemented (`A/modules/imp/facts.ts` only writer) | Implement ADR-15 writer on commit and payment events; add `source_kind` (subscription, service, renewal, referral) and `purpose` values by CHECK widening and method-version bump (`packages/compliance/src/figure.ts:5` pins `cpl-method-1.0.0`; keep old path); move R5 bands to settings | L | High: old snapshots must stay reproducible |

### 3.2 No guaranteed income, disclosures, claims

| ID | Requirement | Status | Existing assets | Work | Size | Risk |
|---|---|---|---|---|---|---|
| IC-11 | No income guarantees or projections in product UI and API | exists / conflict | refused-content tests; `FIGURES_NOTICE` on figures (`A/modules/cpl/snapshot-row.ts:19-21`); BR-HON-01 | Keep. The vision's own rule agrees. Rewrite the wording tests by ADR so that "pending commission", "performance bonus", "network performance", "Earnings & Wallet" are permitted where they are actual ledger values and nothing projective; narrow regexes, never delete | M | Medium: build-failing tests will block legitimate copy until the ADR lands |
| IC-12 | Marketing-claims review and scanner | new | none for data; build-time word scans only; sibling `resource_center.md` RC13 workflow (draft, in_review, approved, withdrawn) | Claims policy as approved setting `claims.policy` (forbidden claim categories and term lists, per locale); `claim_scan` insert-only result per asset version, landing-page text and member greeting; scan runs at submit and publish; scan is advisory input to a human approver, never the only gate (it cannot understand context); approved-claims catalogue (FR-CPL-011) as `approved_claim` rows citing substantiation | L | High: false negatives; Bengali terms need native review; COUNSEL-REQUIRED for term lists |
| IC-13 | Transparent earnings disclosure (publication) | new | R5 includes zero earners (`packages/compliance/src/r5.ts:76`); FR-CPL-009/010/011 unbuilt (`engineering/TRACEABILITY.md:145-147`); `disclosure_url` null | `earnings_disclosure` + versions: content derived from a pinned compliance snapshot, approved by two people, published at a public tenant URL (pre-tenant lookup pattern) and linked from statements, member dashboard, sales pages and marketing assets (BR-HON-02). Blocked until native facts exist (IC-10) for the new model; until then publish only what imported data supports, labelled | L | High: a disclosure is itself a legal statement; COUNSEL-REQUIRED; X-02 |
| IC-14 | Member sees a transparent commission breakdown | exists / enhance | statements and explanations derived from committed lines (`A/modules/comp/statements.ts:50-82`, `explanation.ts`) | Owned by commission area; this note adds only the disclosure link and the "recorded, awaiting approval, not payable" labelling rule | S | Low |
| IC-15 | Legacy site claims remediation | conflict / drop | `site/network.phoyev.com/*` (estimator, projected rank, named testimonials, stats, multi-level plan figures); content deploy is manual scp (site not in `deploy/deploy.sh`) | Not a code build. Recommend the founder takes down or corrects the estimator, "Projected Rank Tier", unverifiable stats and testimonials, "Verified On-Chain" wording and published rates before any public launch; do not reuse as catalogue copy without review (`site_deploy_testing` audit) | S | High if left live: real exposure independent of code (COUNSEL-REQUIRED) |

### 3.3 Customer refund policy and agreements

| ID | Requirement | Status | Existing assets | Work | Size | Risk |
|---|---|---|---|---|---|---|
| IC-16 | Customer refund, cancellation and cooling-off policy per offering type | new | order events refund/return/cancel/chargeback with quantity guards (`M/0203:180-216`), late queue; no customer-facing policy or workflow; only cooling-off in code is bank-detail (`A/modules/ten/settings.ts:195`) | Policy = data: new `pack_rule` kinds `refund_policy` and `cooling_off` (params: offering kind, window unit and length UNSET, conditions) so values carry basis status; an offering cannot be published without a resolved policy; policy text version shown at checkout and accepted (agreement kind `customer_refund_policy`); execution (`refund_request`, approvals) is checkout/subscriptions scope | L | High: COUNSEL-REQUIRED; research cites 10-day refund on delayed delivery and 72-hour complaint response (`RC/10:50-51`, `product-documentation/01-product-definition/04_MARKET_PACKS_INDIA_BANGLADESH.md:97`) but doc 70 never states them and the guideline PDF was not read (`RC/70:29`): UNVERIFIED |
| IC-17 | Customer complaints | new | grievance case with pack timers (`A/modules/cpl/grievance-case.ts`), escalation job (`grievance-escalation.ts:40`) | Case type `customer_complaint` (or grievance with customer subject: UNVERIFIED whether a customer participant is accepted) with timers from the existing `grievance_register` pack rule; public intake via the privacy-form pattern (`prv/portal-routes.ts:100-106`: tenant slug, rate limit, uniform response); complainant not on record keeps the no-letter rule (D-BM-13) | M | Medium |
| IC-18 | Member agreement and T&C (self-registration) | enhance | `agreement_version`/`agreement_acceptance` immutable (`M/0200:250-291`); enrolment check (`A/modules/par/agreements.ts:68-76`); go-live item | Additive nullable `kind` on `agreement_version` (member_terms, earnings_disclosure_ack, commission_schedule, refund_policy, customer_terms, privacy_notice), `currentVersion` per (market, kind), acceptance by the participant (member/customer routes, not only staff), evidence = time, channel, version, IP digest, user-agent digest; gates: member_terms before account activation; earnings_disclosure_ack and commission_schedule before first share link and first withdrawal; re-acceptance on new version with notice; agreement language per locale | M | Medium: immutable table (`forbid_mutation`) allows ADD COLUMN with DEFAULT but no backfill UPDATE; existing rows read as member_terms via default |
| IC-19 | Commission schedule and policy changes disclosed and accepted | new | `plan.activation_notice_days` for plans (`A/modules/ten/settings.ts:90-92`); notifications pattern | Commission policy version publication triggers notice to affected members and acceptance where the member agreement requires it; notice length is a setting (BR-PLN-03 is a legal-notice control; shortening it is COUNSEL-REQUIRED, C11) | M | Medium |
| IC-20 | Customer T&C and privacy notice at checkout | new | agreement tables accept any participant (customers are participants) | Agreement kinds `customer_terms`, `privacy_notice` accepted at checkout, evidence on the order | S | Low |

### 3.4 Legal and market gates

| ID | Requirement | Status | Existing assets | Work | Size | Risk |
|---|---|---|---|---|---|---|
| IC-21 | Bangladesh and other-market legal review as a controlled process | new | research 70/72/75-78 (screening); go-live gate; `licence_evidence` checklist item (`A/modules/ten/checklist.ts:24`) | `market_legal_review` + events (insert-only): status not_started, brief_sent, opinion_received, confirmed, restricted; links counsel opinion document; scope questions CR-1..CR-11 (section 6); new automatic checklist item `legal_review` complete only when status is confirmed for markets flagged restricted | M | High: process gate, not code; nothing here makes Bangladesh lawful |
| IC-22 | Code enforcement of DEC-20/X-20 (market gating) | new | none; market code any ISO country, `market_pack` free text (`A/modules/ten/markets.ts:96-100`, `market-routes.ts:28`) | Market capability set per market (`commission_depth` pack rule kind, allowed commission kinds from commission area `commissions.market_allowed_kinds`); restricted-market flag set by migration for BD; multi-level kinds refuse activation in a restricted market until counsel_confirmed; go-live refuses empty pack and refuses risk acceptance as a substitute for counsel_confirmed in restricted markets | M | High: policy decision (CF-11); needs superseding ADR |
| IC-23 | Author packs: BD offering pack (conditional) and others | new | pack mechanism; India only as fixture (`packages/db/test/fixtures/in-2026-0.ts:1-3`); BD-AFF "not specified for build" | New pack kinds (below) and screening rows for a BD pack with `source_ref` to research 70/72 and `basis_status = screening`; values left unset where the research has none; no row ships active without review | M | Medium: rows are immutable, so errors need new versions |
| IC-24 | Tax on commission (withholding) and on customer sales (VAT-type) | enhance / new | pack-driven withholding, per run, position holders only (`M/0701:164-167`), year-end forms; no BD rows; VAT or digital-services tax unresearched (`audit/compliance_bangladesh.md` 2.2) | BD withholding row at `screening` only after a tax adviser confirms (research value is secondary, `RC/70:49-55`); non-position referrers must be covered (referrer who is not a position holder is skipped silently today); customer-side tax: separate commerce read model | M | High: COUNSEL-REQUIRED (tax adviser); silent skip is a compliance risk |
| IC-25 | Data protection for leads, customers, CRM, localisation | enhance | privacy module, personal-data map, erasure blockers (`M/0702:204,310`); conflict C-BD-1 (`RC/70:62-68`) | Every new integrity table with subject data joins `prv_personal_data_map`, erasure blockers (open integrity case blocks erasure of money-relevant subjects), export model; signals stay digests; evidence never stores raw identifiers | M | High: COUNSEL-REQUIRED (strict vs narrow localisation) |
| IC-26 | Bengali legal text and notices | enhance | locales en/de only (`A/lib/locale.ts:8`); `portal_languages` go-live item fails for `bn` | Dependency on the i18n area; legal documents are per-locale agreement versions; machine translation of legal text is refused | M | Medium |
| IC-27 | Operator positioning and licences (company is the seller) | conflict | DEC-01, CF-2; licence evidence item is a document only | ADR superseding DEC-01 positioning for the single-company deployment; counsel on licences, trade registration, consumer-protection duties as seller; platform makes no legality certification claim (X-10/X-21) | S (doc) | High |

### 3.5 Controls shared with other areas

| ID | Requirement | Status | Assets | Work | Size | Risk |
|---|---|---|---|---|---|---|
| IC-28 | Audit trail for every integrity decision | exists | `recordAudit` same-transaction hash chain (`M/0003`) | Audit signal decisions, holds, releases, policy and claims changes; avoid per-event audit on high-volume signal insertion (tenant-wide chain lock, `M/0003:56`, UNVERIFIED throughput): audit decisions, not detections | S | Medium |
| IC-29 | Regulator and auditor exports | exists / enhance | register CSV export with row cap and audit (`A/modules/cpl/register-routes.ts:51-74`), full signed export | Add integrity register, disclosure history, agreement acceptances, claim scans to the export model (T-B6-10 requires every tenant table classified) | S | Low |
| IC-30 | Journey and abuse tests | new | harness: `resetTestDb`, role matrix, isolation sweep (`site_deploy_testing` audit); no Playwright | Section 8 | M | Medium |

## 4. Design

### 4.1 Threat to control matrix

| Threat | Prevent (structural) | Detect | Respond |
|---|---|---|---|
| Fake sale | commission needs gateway-verified payment and closed refund window; payment fingerprint not shared by buyer and seller | same fingerprint or device across member and customer; burst of first purchases per link; refund right after release | `integrity_hold` on the commission entries of that order; case `integrity_review`; reversal by adjustment, never edit |
| Self-referral / self-purchase | owner-compare trigger on sponsor edge; self-purchase earns no referral/team/recurring commission | signal match between sponsor and new member (identity_ref, payment_fingerprint, address, device_id, plus e-mail and phone digests once added) | hold, case, second-person decision; the sale itself proceeds (no silent block) |
| Duplicate transaction | Idempotency-Key, order natural key, ledger key | payment without order, order without payment, double payment | exception queue (existing `ord` held/rejected pattern) |
| Commission manipulation | versioned policy, two-person approval, no retroactive effect, append-only results, no edit route | policy change outside guard, adjustment volume per approver | reject at approval, restatement case |
| Referral fraud / rings | sponsor changes only by case with evidence and second person | burst sign-ups, shared signals, chains of self-owned positions | hold on activation (`hold_activation`), case |
| Unauthorised withdrawal | step-up, cooling-off on destination, shared-account review, SoD batch | velocity, new-destination-then-withdraw, shared fingerprint | `integrity_hold` read by `pay_payee_blockers` |
| Artificial subscription | recurring commission needs policy in force and live paid cycle | short-lived subs, same payer cycling, upgrade/downgrade loops | commission held, reversed on refund/expiry via late queue |
| Recruitment-only pay | commission row must reference a paid order line (DB); registration, training, rank never create money; no fee to join | `enrolment_only_pay`, R3 source mix, new predicates | plan version blocked or warned at guardrail evaluation |

### 4.2 One integrity store, not four

Sibling notes propose `commission_flag`, `network_integrity_flag`, `withdrawal_flag` and `service_review_flag`; `network_management.md:83` already recommends merging two. Proposal for the reconciliation pass: one module `itg` owns `integrity_signal` (domain column: commission, network, withdrawal, service, subscription, claims) and `integrity_hold`; domain modules call a facade (`raiseSignal`, `placeHold`, `activeHolds`) and never read each other's tables. `pay_payee_blockers`, commission eligibility and service delivery gating read `activeHolds`. Reason for a new hold table: `payout_hold.placed_by` is NOT NULL and actor-guarded, so a system detector cannot place one; a system hold needs actor kind `system` and a release rule (releaser is not the placer, a reason code, step-up for money holds). Trade-off: a shared store couples release semantics across domains; accepted because divergent stores would let a member escape a hold by moving the action to another domain.

Signals carry: rule key, subject type and id, severity, evidence as references and digests only (never raw identifiers), setting versions applied, detector version. Decisions are events. Member-facing outcome shows a reason code and generic text, never the detector or its threshold (anti-gaming).

### 4.3 Detection posture

All thresholds unset by default (X-11). With no thresholds configured, only exact-match structural checks fire (same owner, same digest per `participants.duplicate_matching`). Velocity, burst and outlier detectors are off until the business sets values. Guardrail predicates ship at `reported` outcome first.

## 5. Marketing claims and the legacy site

Scanner rules (configuration, per locale; terms reviewed by counsel): income guarantees, "earn up to", income examples, named earnings testimonials, lifestyle-income imagery, "passive income", "no risk", recruitment-incentive messaging ("build your team" as the lead call to action), unverified superlatives and statistics, legal-status claims ("licensed", "compliant", "verified on-chain") without substantiation, health or outcome claims for services. The scanner flags and routes to a human; approval stays two-person for sales assets (sibling RC13). Commission references in assets stay blocked until an approved disclosure exists (`resource_center.md` M9).
The legacy site is out of this workflow's scope to change. Its claims (section 2 last row) conflict with X-01, X-02, X-11 and the vision; they should not be carried into catalogue copy.

## 6. Bangladesh and other markets: legal posture (documents only)

What the repo research says (all secondary, screening grade): licence required for MLM under a 2013 Act, none issued since 2015, penalties up to 5-10 years' imprisonment plus a fine (`RC/70:26-28`); a 2021 e-commerce guideline reportedly says MLM or network businesses cannot be managed through digital commerce, PDF not read (`RC/70:29`); a 2025 central-bank circular reportedly treats MLM as money-laundering risk, not read (`RC/70:31`); only single-level affiliate is left as an open question for counsel (AQ-BD-01, `RC/70:38`); the BD-AFF pack blueprint blocks any component paying on a recruit's sales (`04_MARKET_PACKS_INDIA_BANGLADESH.md:93`). Market scoring excluded Bangladesh MLM and put single-level affiliate at "Watch" (`RC/75:49-51`).
What changes with the new vision: DEC-20 covered selling a tool to operators. It does not decide whether a company that itself sells digital products and services through independent members, with direct and/or team commission, is inside or outside those rules (audit `compliance_bangladesh.md` section 3). Team and referral-of-referral commission is the structure that the BD-AFF blueprint blocks.
Consequences stated as engineering rules, none a legal conclusion: (1) Bangladesh market defaults to direct commission on the member's own customers only (depth 1), PROPOSED DEFAULT, until counsel_confirmed rows say otherwise; (2) depth, kinds and recurrence are per-market, per-offering configuration, so no code change follows a counsel answer; (3) the platform records basis status and never certifies legality (X-10/X-21); (4) the first deliverable is a counsel brief (CR-1..CR-11 below).

### COUNSEL-REQUIRED register (extends `audit/compliance_bangladesh.md` 8.4)

| Id | Question | Source |
|---|---|---|
| CR-1 | Does a referral network selling digital products and services through independent members, with direct and/or team commission, fall inside "MLM" or "network business" under the 2013 Act and the digital-commerce guidelines? | `RC/70:29,38` |
| CR-2 | Is direct-only (single-level) commission outside the Act (AQ-BD-01)? Does a free referral link or referral reward without commission change that answer? | `RC/70:38` |
| CR-3 | Operator and founder exposure now that the company is the seller (AQ-BD-02, AQ-BD-04) | `RC/70:39-41` |
| CR-4 | Licences or registrations to run a marketplace, sell SaaS and services, collect payments, pay commission | not researched |
| CR-5 | Member earnings balance and withdrawal: e-money or payment-service licensing; who contracts with the payout provider (Q-2, Q-9) | `RESEARCH/51_LEGAL_AND_REGULATORY_RESEARCH (1).md:239,246` |
| CR-6 | Central-bank rules on prepaid, annual and lifetime subscription payments and on member balances | `RC/70:31` |
| CR-7 | Data law: strict vs narrow localisation, NID handling, ordinance vs act (AQ-BD-06) | `RC/70:62-68` |
| CR-8 | Withholding rate, TIN uplift, deposit and return process (AQ-BD-05); VAT or digital-services tax on customer sales; invoicing | `RC/70:49-53`; VAT unresearched |
| CR-9 | Customer refund and cancellation rights; confirm the 72-hour and 10-day rules from primary text | `RC/10:50-51` |
| CR-10 | Earnings-disclosure and marketing-claims standards; use of the word "wallet" | `RESEARCH/51...(1).md:55,172` |
| CR-11 | Provider terms in writing (bKash, Nagad, SSLCommerz, banks) for collection and payout (AQ-01) | `RC/72:32-34,52` |
| CR-12 | Consumer-protection and e-commerce duties of an operator (seller identity display, complaint handling, delivery terms) for each target market | not researched |
| CR-13 | Agreement enforceability: electronic acceptance evidence, language, minors, independent-contractor status of members | not researched |
| CR-14 | Prohibited or restricted business lists of payment providers for MLM-adjacent models (mainstream processors restrict) | `RESEARCH/32` and `RC/72:15-26` per decisions audit; not re-read here |

Other target markets: no research exists in the repo beyond India comparison (`RC/71`, not read here, UNVERIFIED). Each additional market needs its own pack and its own CR list before go-live.

## 7. Proposed additions (names only)

Migration range: a sub-band of the proposed 0900-0999 (allocation across areas UNVERIFIED; 0001-0705 are checksum-locked, `packages/db/src/migrate.ts:84-92`). Additive only, NOT VALID then VALIDATE for widened CHECKs, pre-migration dump (deploy has none, `deploy/deploy.sh:31-45`).

**Tables** (snake_case singular, `tenant_id`, composite `(tenant_id,id)` FKs, `apply_tenant_rls`, insert-only unless stated; each joins export model, personal-data map, erasure blockers; member-visible ones add `portal_self`):
- `integrity_signal`, `integrity_signal_event`, `integrity_hold`, `integrity_hold_event`, `integrity_detector_run`
- `claim_scan` (result per scanned text version; policy lives in setting `claims.policy`)
- `approved_claim` (versioned, substantiation document reference, locale)
- `earnings_disclosure`, `earnings_disclosure_version` (snapshot reference, approvals, publication state)
- `market_legal_review`, `market_legal_review_event`
- Additive column: `agreement_version.kind` (default member terms); optional `agreement_acceptance` evidence keys (no schema change, evidence is jsonb)
- Widened CHECKs: `participant_signal.kind` (+e-mail, +phone), `pack_rule.kind` and `pack_rule_params_ok` (below), `case_file.type` and the system-opened and insert-guard clauses (`integrity_review`, `customer_complaint`), `cpl_fact_*` `purpose` and `source_kind`, saved-view lists
- Functions to redefine from their latest body: `pay_payee_blockers` (`M/0503:78`), `case_file_insert_guard` (latest `M/0606:108` per digest), `pack_rule_params_ok` (`M/0700:36`), `notification_template` (`M/0701:376`)
- New pack rule kinds: `commission_depth`, `refund_policy`, `cooling_off`, `participant_fee_policy`, `claims_policy_ref`, `disclosure_requirement`

**Endpoints** (`/v1`):
- Admin: `GET /v1/integrity/signals`, `GET /v1/integrity/signals/:id`, `POST /v1/integrity/signals/:id/{acknowledge,dismiss,escalate}`, `GET/POST /v1/integrity/holds`, `POST /v1/integrity/holds/:id/release`, `GET /v1/integrity/detector-runs`, `GET /v1/integrity/summary`
- Claims: `POST /v1/claim-scans` (dry run), `GET /v1/claim-scans`, `GET/POST /v1/approved-claims`
- Disclosures: `GET/POST /v1/earnings-disclosures`, `POST /v1/earnings-disclosures/:id/versions`, `POST /v1/earnings-disclosures/:id/versions/:vid/{submit,approve,publish,withdraw}`
- Legal gate: `GET /v1/market-legal-reviews`, `POST /v1/market-legal-reviews/:market_id/events`
- Agreements (extend existing `GET/POST /v1/agreement-versions`, `A/modules/par/agreements.ts:96,106`): `kind` filter and body field
- Member (portal): `GET /v1/me/agreements`, `POST /v1/me/agreements/:id/accept`, `GET /v1/me/integrity-notices`
- Public (pre-tenant, slug pattern, rate-limited, uniform response; declared anonymous in isolation cases): `GET /v1/public/earnings-disclosure`, `GET /v1/public/policies/:kind`, `POST /v1/public/complaints`

**Permissions** (noun.verb, via `renderBaseRoleUpdate`, never rename base roles; `permissions.test.ts` pin): `integrity.read`, `integrity.review`, `integrity.hold`, `integrity.release` (privileged, step-up, not the placer), `claims.manage`, `claims.approve`, `disclosure.manage`, `disclosure.approve` (privileged, step-up, not the author), `legal_review.manage`; reuse `agreement.publish`, `market.signoff`. Support-session exclusion decision for each (`A/modules/support/sessions.ts:19-38`).

**Settings** (typed, approved versions, none shipped, unset = feature refuses or is off): `integrity.policy` (enabled detectors, severities, thresholds, hold-on-signal), `integrity.self_referral_rule`, `integrity.hold_release_policy`, `claims.policy`, `disclosures.policy` (cadence, required before commission references), `agreements.gates` (which kind gates which action), `refund.policy` (shared with checkout area), `integrity.evidence_retention`.

**Jobs (pg-boss):** `itg.detectors.run`, `itg.duplicates.scan`, `itg.signals.age`, `disc.snapshot.refresh`, `legal.review.remind`.

**Web:** staff nav "Integrity" (signals, holds, cases), "Disclosures", "Claims", legal-gate tab in market settings (SC-17 extension); member: agreements to accept (blocking screen with plain language), outcome notices. No Stitch designs exist for these (guidelines forbid new visual language, `DESIGN_IMPLEMENTATION_GUIDELINES.md`): design work or guideline amendment first.

## 8. Missing business rules with PROPOSED DEFAULTS

Every default is configuration, labelled PROPOSED DEFAULT, needs business confirmation; none is a number.

| Id | Rule | PROPOSED DEFAULT | Configured via |
|---|---|---|---|
| R-I1 | What counts as self-referral | same participant or same owner of the sponsor position; plus digest matches on configured signal kinds at the configured `min_matches`; outcome is review hold, never silent block | `integrity.self_referral_rule`, `participants.duplicate_matching` |
| R-I2 | Self-purchase commissionability | earns no referral, team or recurring commission; counts as personal use (R2); direct commission on own purchase is a founder decision, default off | `commissions.self_purchase` (commission area) |
| R-I3 | Commission eligibility trigger | gateway-verified paid order, refund window closed, no open integrity signal or hold; registration and training never earn | `commissions.eligibility_hold`, `integrity.policy` |
| R-I4 | Recruitment is not revenue | platform invariant, not configurable: commission needs a paid order line; a market pack may only make it stricter | DB constraint + guardrail predicates |
| R-I5 | No fee to join, qualify or stay | no joining fee, deposit, mandatory purchase or mandatory subscription; a pack may choose block or warn per market | pack kind `participant_fee_policy`, BR-GRD-02 |
| R-I6 | Commission depth | Bangladesh and any market without a confirmed pack: depth 1 only; other markets: unset, and a multi-level line refuses to activate until set | pack kind `commission_depth`, per-offering policy line |
| R-I7 | Qualification by purchase | none required to qualify, rank or earn; report via R4, warn via guardrail | R4 settings, `integrity.policy` |
| R-I8 | Hold placement and release | detector or staff may place; release by someone other than the placer, with reason code; money holds need step-up | `integrity.hold_release_policy` |
| R-I9 | Detection thresholds | unset; until set only exact structural matches fire | `integrity.policy` |
| R-I10 | Subscription integrity | recurring commission needs policy in force AND live paid cycle; detectors for short-lived or cycling subscriptions off until configured | subscriptions area + `integrity.policy` |
| R-I11 | Fraud consequence | reversal by linked adjustment (never edit); member told reason code and appeal path (grievance); clawback horizon a setting with no default; no automatic forfeiture or termination; any termination is a normal position change with second-person approval | `commissions.clawback_window`, grievance pack rule |
| R-I12 | Review SLAs | integrity reviews and customer complaints use the pack's grievance timers; BD 72-hour figure is secondary and goes in only as a `screening` row | `grievance_register` pack rule |
| R-I13 | Refund, cancellation, cooling-off per offering kind (subscription, lifetime, licence, one-time service, retainer, project, custom) | no default length; an offering cannot be published without a resolved policy and accepted text | pack kinds `refund_policy`, `cooling_off`; `refund.policy` |
| R-I14 | Earnings disclosure | required and published before any commission or earnings reference appears in a sales asset, landing page or dashboard widget; built from actual data including zero earners; cadence unset | `disclosures.policy`, `marketing.allow_commission_references` |
| R-I15 | Claims | block guarantees, "earn up to", income examples, earnings testimonials; flagged text cannot be approved without a written justification from a second person | `claims.policy` |
| R-I16 | Testimonials | real customer, written consent, no earnings content, substantiation on file | `claims.policy`, `approved_claim` |
| R-I17 | Member agreement gates | member terms before activation; disclosure and commission-schedule acknowledgement before first share link and first withdrawal; re-acceptance on a new version | `agreements.gates` |
| R-I18 | Eligibility to sell an offering | per-offering flag (training, KYC); unset means open to all active members | catalogue offering eligibility rule |
| R-I19 | Restricted-market launch | counsel_confirmed required for markets flagged restricted; written risk acceptance cannot substitute; empty pack is incomplete | go-live checklist `legal_review` item |
| R-I20 | Join and share funnels | lead with the offering; no recruitment incentives in copy; referral link is for a product or service page by default | `claims.policy`, sales-center rules |
| R-I21 | Member visibility of integrity outcomes | reason code and generic text only | API contract |
| R-I22 | Override of an integrity decision | second person, step-up, justification 20-2000 characters (same as guardrail override) | existing pattern |
| R-I23 | Evidence retention and erasure | digests and references only; retention unset; open integrity case defers erasure of money-relevant subjects | `integrity.evidence_retention`, `prv_erasure_blockers` |
| R-I24 | Tax on commission for non-position referrers | referrer must have a tax profile before commission is payable; rate row only after tax adviser confirms | `payouts.market_policy`, tax pack |

## 9. Conflicts with the existing register (each needs a superseding ADR or explicit founder waiver)

| Id | Existing position | New vision | Needed |
|---|---|---|---|
| CF-1 | DEC-20/X-20; BD-AFF blocks pay on recruits' sales | team/referral commission, Bangladesh named target | Counsel answer first; ADR; default depth 1 in BD (HIGH) |
| CF-2 | DEC-01 positioning: back end for direct-selling companies | company is operator and seller | ADR; operator exposure review (HIGH) |
| CF-3 | X-03/DEC-03/X-17 no wallets; "wallet" word fails build | "Earnings & Wallet" | ADR on wording and posture; counsel Q-2/Q-9; tests changed in same commit (HIGH) |
| CF-4 | X-13/X-16/DEC-06/DEC-13 no storefront, customer accounts, CRM, LMS | all five required | ADRs; integrity must cover customer-side flows (HIGH) |
| CF-5 | X-17 no recruiting tools; X-01/BR-HON-01 no growth, targets, rankings | referral links, share tools, network performance | ADR scoping "work screens"; rewrite TS-53 regexes narrowly (HIGH) |
| CF-6 | E-ADR-15 packs not active until Confirmed vs risk-acceptance go-live (C-BM-4) | legal review before launch | Decide counsel_confirmed hard gate for restricted markets (MEDIUM) |
| CF-7 | X-02/DEC-05 earnings only from real payouts | dashboard shows pending commissions | Label rule: recorded, awaiting approval, not payable; no projection (MEDIUM) |
| CF-8 | X-24 append-only, X-23 preparer never approver | fraud reversal, holds, auto-release | Reversal always new rows; hold release SoD; no auto-approval (LOW if followed) |
| CF-9 | X-10/X-21 platform does not certify legality | "review against law" | Counsel process; no certification wording in UI (LOW) |
| CF-10 | X-11/DEC-14 no hard-coded values | "sensible defaults" | Defaults live as unset-until-confirmed config; R5 bands move to settings (LOW) |
| CF-11 | Guardrail rows re-evaluate existing plan versions (`A/modules/cpl/guardrails.ts:36-44,93-99`, inference) | new predicates | Roll out at `reported` or future `effective_from`; test on a copy |
| CF-12 | Signals kinds fixed at four; siblings assume e-mail/phone signals | self-registration | CHECK widening; sibling notes to be corrected |
| CF-13 | Tests encode old philosophy (`refused-content.test.ts`, TS-53, `portal.test.ts:63`) | new wording | Rewrite with ADR; never delete to go green |
| CF-14 | Four separate flag tables proposed by siblings | one integrity store | Merge in reconciliation pass |

## 10. Backward compatibility

- Never touch existing participants, positions, relationships, ledger, results, signals, acceptances, pack rows: all append-only or immutable (`forbid_mutation`). Everything here is additive.
- Existing `agreement_version` rows read as the default kind; no backfill UPDATE (blocked by trigger).
- New guardrail rows or predicates must not block existing active plans: stage them reported-only.
- `participant_signal` CHECK widening is safe; existing digests unchanged. New digest kinds are written only for new registrations; existing members have no e-mail/phone digests, so back-detection does not cover them (accept and state).
- Compliance snapshots stay pinned to method 1.0.0; add a new method version beside it.
- `pay_payee_blockers` is shared by the statement page and batch selection: extend, never replace, and test both.
- `case_file` CHECK and insert guard: copy the latest function body, otherwise later guards silently drop.
- Existing members' balances and histories are unaffected; no wallet table is created by this area.

## 11. Tests (real journeys, this area)

- J1: registration with referral link: self-sponsor refused; same-signal sponsor and member produce hold; terms acceptance required before activation; no fee field exists.
- J2: product sale: commission not created before verified payment; held inside refund window; released after; refund before release cancels; refund after commit flows to late queue and clawback.
- J3: service sale from quotation: staged quote-and-pay by related parties flagged; milestone refund reversal.
- J4: subscription: cancelled or failed-payment cycle earns no recurring commission; short-lived cycling flagged; renewal without live subscription refused (invariant).
- J5: network: self-owned chain, burst sign-ups, sponsor change only via case.
- J6: withdrawal: integrity hold blocks batch selection and statement shows blocked; release by the placer refused; disclosure acknowledgement required first.
- Negative: unauthorised access (portal session on every `/v1/integrity/*` and admin route returns 401/403/404 only; T-B5-40 sweep extended), cross-tenant, duplicate Idempotency-Key, concurrent holds, detector re-run idempotency, claim scanner bypass attempts (Unicode look-alikes, Bengali terms, split words), disclosure published without approval, agreement version change mid-flow, refund policy missing at offering publish, restricted market go-live without counsel_confirmed, guardrail rollout does not block existing active plan (golden), migrations on a copy with data preserved (row counts and ledger sums before and after).
- Mobile: agreement acceptance and outcome notices at 390 px; 44 px targets (existing visual harness).
- Performance: detector run on the 100k-position fixture; audit-chain lock contention with per-decision audit only.

## 12. Sequencing and dependencies

1. ADRs (CF-1..CF-5) and counsel brief (CR-1..CR-14). No Bangladesh build before CR-1/CR-2 are answered.
2. Structural guards: self-sponsor trigger, signal kinds, commission-entry invariant (with commission area), agreement `kind`.
3. `itg` module with signals, holds, case types; wire into commission eligibility, withdrawal blockers, service gating.
4. Claims scanner, disclosure publication, agreement gates (before any member-facing sales content ships).
5. Pack kinds, restricted-market gate, BD pack rows at `screening`.
6. Native fact writer and R-reports on the new model; detector tuning with configured thresholds.
Depends on: commission entries and eligibility (commission area), payment verification (checkout), subscription events (subscriptions), referral codes (registration), assets workflow (resource center), Bengali locale (i18n).

## 13. UNVERIFIED and not done

- No tests run; pass counts quoted from engineering records only.
- Primary legal texts not read by the repo or by this note; all legal content is "the repo document says".
- Whether grievance accepts a customer participant as subject; whether any non-`apps`/`packages` rule enforces DEC-20; effort of a "single-level only" predicate (research claims no new mechanism, `RC/70:80`; not true for a per-transaction model, the predicate does not exist).
- Audit-chain throughput under per-event writes; rate-limiter behaviour beyond one node.
- Whether any production member data exists outside this repo (repo is staging/synthetic only, `deploy/README.md:40,45`).
- India and other-market legal content not audited here.
