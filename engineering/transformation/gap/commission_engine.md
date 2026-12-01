# Gap analysis: Commission engine adaptation

Scope: per-offering commission policy (direct, referral, team, recurring, service, performance bonus, campaign incentive); per-transaction record and status; refund/cancel/failed-payment/expiry; recurring only under policy plus live subscription; transparent breakdown; mapping to runs, ledger, clawback, explanations, period close; event-driven vs batch.
Method: audit digest plus `audit/plan_engine.md` and `audit/ledger_payouts.md`, re-checked against code read for this note. Evidence is `path:line`. `M/`=`packages/db/migrations/`, `A/`=`apps/api/src/modules/`, `E/`=`packages/engine/src/`. No source changed. Legal points are COUNSEL-REQUIRED and only repeat repo research (research-completion/70, 75). Every number-bearing default is UNSET (DEC-14/X-11); defaults below are PROPOSED DEFAULT, structural only, need business confirmation.
Sibling gap notes consulted for interfaces: `catalog.md`, `checkout_payments.md`, `subscriptions.md`, `services.md`, `member_dashboard_ux.md`.

## 1. Verdict

1. The plan engine is the right **settlement of record** and needs **no change** for phase 1. Every vision commission kind except campaign and recurring-duration already has a primitive (`E/plan.ts:21-26`). Offering-level differences work through named per-SKU volumes (`M/0203:6-24`, priced at `A/modules/ord/order-ingest.ts:24-41`), not categories (refused: `E/plan.ts:125`, `A/modules/comp/snapshot.ts:208`).
2. **Event-driven accrual as financial truth does not fit** and should be refused by ADR. Posting needs a committed run (`M/0404:113-169` `led_post_run`, origin guard `M/0605:7`); commit needs a second person (`M/0301:139-145`); rank, caps, pools, limits and withholding are whole-period (`E/pipeline.ts:17-31`); replay is byte-deterministic (`E/run.ts:438-553`).
3. **Recommended shape: "record at sale, settle in batch"** (section 2). An event-driven *recording and gating* layer writes immutable per-transaction `commission_entry` facts and status events; the batch run stays the only calculator, approver and ledger poster; a reconcile step allocates each run line back to entries and proves the totals equal.
4. The real gaps are all **outside the engine**: no per-transaction record (`M/0301:411-429` has no order/offering/customer columns), no line status, no policy object, no subscription/live check, no eligibility hold, no campaign object, no integrity predicates (2 checks only: `A/modules/cpl/guardrail-checks.ts:114-117`).
5. **Admin-controlled policy conflicts with plan governance** (C2): any rate change is a whole plan version, 3 distinct people, period-boundary effective date, notice, simulation, goldens (`A/modules/pln/lifecycle.ts:99-248`). Proposal: split policy into *class membership* (which commission class an offering sits in; lighter, still two-person) and *rates* (stay in plan versions). Rates never live in the policy layer, so there is one source of rate truth.
6. **Highest risks:** Bangladesh multi-level/recurring commission (X-20/DEC-20, COUNSEL-REQUIRED); X-01 wording tripwires on "pending commission"; per-order allocation cost and rounding; hold mechanism needs plan crediting event `fulfilled` for the market.

## 2. Decision: does event-driven accrual fit the batch architecture?

| Concern | Must stay batch (why) | Can be event-driven |
|---|---|---|
| Calculation | `run()` is pure over one period snapshot; rank/qualification, caps (pass 7/8), pools, matching, rounding residue are period-wide (`E/pipeline.ts:17-31`). One run per period (`M/0301:84-85`). | Nothing. Do not call `run()` per order on production data (plan audit 1.8). |
| Approval | Run commit by someone other than preparer and requester (`A/modules/comp/commit.ts:128-132`, X-23). | Per-entry *flagging* before crediting (review queue). |
| Ledger | Only `run_committed`, payout events, write-off post (`M/0400:43-44`); entry key must equal origin-derived key (`M/0407:31`). A per-sale posting would need a new origin type, new CHECKs, a second approval model and would double-count against the run. | None. No per-sale journal entry. |
| Clawback | Late item -> negative `adjustment_origin` consumed by next run (`A/modules/comp/late.ts:189-214`, `M/0302:100-142`). | Recording the *reversal status* when the origin is created or consumed. |
| Recording | - | Entry at payment/credit; status on run calculated, committed, payout settled, refund event, subscription event. Triggers: in-transaction facade calls from checkout/payment, and pg-boss jobs on run state (existing job pattern `A/modules/comp/runs.ts:260-264`). Outbox today carries only `order.ingested` (`A/modules/int/topics.ts:26`); new internal topics needed. |
| Gating | Hold needs deferred crediting (section 5), because credited_at is fixed once ingested: a changed crediting time is `ORDER_CONFLICT` (`A/modules/ord/inbound.ts:60-70`), and `creditedAt` refuses when the time is missing (`A/modules/ord/order-checks.ts:63-69`). | Eligibility timer job decides when the order is submitted to `receive()`. |

Rejected options (record in ADR):
- **A. Per-sale calculation and posting** (true real time): two sources of truth, breaks determinism/SoD, needs ledger origin changes. Refused.
- **B. Provisional amount via `run()` on a one-order snapshot**: snapshot builder loads every position and relationship of the tenant (`A/modules/comp/snapshot.ts:249-286`); direct commission is the only kind knowable per sale (team/performance depend on rank and caps at period end). Allowed only as a narrow, labelled option for direct kinds (R-C17), after X-01 ADR.
- **C. Parallel commission table that computes its own amounts**: duplicates rate math; refused (`decisions_conflicts` hazard: "view over results + payout state + clawback").

Cadence lever (does not need an ADR): shorten pending time with a weekly calendar (`M/0100:46` allows weekly|monthly) and an automatic run *request* job; commit stays human (today no cron starts runs: `A/modules/comp/runs.ts:70`, plan audit 1.3). Daily cadence would widen a CHECK on `calendar.cadence` (UNVERIFIED side effects); not proposed.

## 3. Mapping to existing machinery

### 3.1 Status model (entry status derived from existing facts, never edited)
| Vision status | Source of truth (existing) | Entry event written by | Notes |
|---|---|---|---|
| pending | Sale recorded; sub-reasons: `hold` (refund window/delivery acceptance), `awaiting_run` (order ingested, period open), `awaiting_approval` (run `calculated`) | recording facade; allocation job after run calculate | One member-facing status, three reasons. "Recorded, awaiting approval, not payable" wording (R-C17). |
| approved | Run `committed` + ledger entry `run:<id>` `run_committed` (`M/0404:113-169`) | job `cmn.entries.on_commit` (idempotent) | Approval is per run, not per line. Status view must fall back to run state if the job lags. |
| paid | `payout_instruction.state = settled` for the payee (`M/0402:166-168`) | job on payout settle | Payouts pay the payee's whole `payee_payable`, not per entry (`A/modules/pay/selection.ts` CANDIDATES uses `led_balance`). Per-entry paid = all entries of runs posted before the instruction's cut-off (FIFO); partial withdrawals need an allocation rule from the wallet area (OQ-C5). |
| reversed | Negative `adjustment_origin` (`clawback`/`late_transaction`/`restatement`) consumed by a committed run; remainder to `clawback_receivable` (`M/0404:137-160`) | job on consume | Partial reversal = status `reversed` plus `reversed_minor` < allocated. |
| cancelled | Sale refunded/cancelled before ingestion (no order exists), run discarded, or same-period event reverses 100% (`E/primitives/volume.ts:83-117`) | facade on refund, job on period calculate | Never reaches a ledger posting. |

### 3.2 Commission kind to engine primitive
| Vision kind | Primitive / data | Gap |
|---|---|---|
| Direct | `pay.retail_margin` on a `volume.personal` measure with `orders: 'customer'` (`E/primitives/retail.ts`, `E/types.ts:63`) | None. Note own purchases by a member are not `customer` orders, so retail margin is not paid on self-purchase by construction (attribution `buyer` path `A/modules/ord/attribution.ts:65-70`); a member registering a second "customer" identity is the residual risk (R-C4). |
| Referral (single level, the seller's referrer) | `pay.override` with 1 level or `pay.percent_by_level` level 1 (`E/primitives/override.ts`, `unilevel.ts`) | Per-market allowed-kinds gate; COUNSEL-REQUIRED. |
| Team (multi-level) | `pay.percent_by_level`, `pay.override`, `pay.generations`, `pay.matching` | Exists in engine; must default OFF per market (X-20). |
| Recurring | A renewal order with its own SKU and named volume `recurring`; paid by any pay rule (subscriptions note 4.3-4.5) | Policy fields (cap, recipients), live-subscription gate, `renewal_failed` (`A/modules/ord/event-ingest.ts:139-142`). No engine change. |
| Service | `LineSource amount`/`amount_ex_tax` (`E/primitives/volume.ts:123-131`), `excludeItemClasses` for a `pass_through` class (`E/types.ts:51-54`) | Widen `item_class` CHECK (`M/0203:11,127`), hold until delivery acceptance. |
| Performance bonus | `pay.percent_of_measure` + ladders (`E/primitives/percent-of-measure.ts`, `rank.ts`), `limit.*`, `cap` | Label mapping only. Must be on verified sales volume, never head-count (`enrolment_only_pay` Blocked). |
| Campaign incentive | `pay.flat`, `pay.one_time`, `pay.pool`, `pay.fast_start` (`E/primitives/one-time.ts`, `pools.ts`, `fast-start.ts`) | No campaign object or dates; approximated by a plan version starting and ending on period boundaries (`A/modules/pln/lifecycle.ts:104-110`). |

### 3.3 Required transaction fields to source
| Field | Source today | Gap |
|---|---|---|
| Selling member | `sales_order.attributed_position_id` + `attribution_source` (`M/0203:30-31`), `result_line.payee_position_id` | None. |
| Referrer | Sponsor of the seller position as of credit time (genealogy as-of reads `A/modules/gen/tree-routes.ts:37-83`; engine resolves in-run) | Store a display snapshot on the entry; the engine, not the snapshot, decides payees. |
| Customer | `sales_order.buyer_id` (`M/0203:56`) | Customer accounts (IAM area). |
| Offering | SKU only (`order_line.sku`); no offering id | New `offering` from catalog area; entry stores `offering_id`, `plan_id`, `sku`. |
| Amount | `order_line.amount_minor`, `tax_minor` (note `A/modules/comp/snapshot.ts:211-212` loads tax as 0n) | Entry base = `amount_ex_tax`; tax load into snapshot is an engine-input change (byte-identical hashing rule `E/run.ts:519-523`). Prefer carrying tax-exclusive amount on the order line to avoid touching the snapshot. UNVERIFIED which is cheaper. |
| Rules | `result_line.rule_key`, `trace.planVersionId`, per-source `rate`, `base` (`E/primitives/unilevel.ts:145-198`) | Per-order amounts exist in compact traces for `volume.personal` measures (`unilevel.ts:147,293`: `cites` true when `attribution.compact`); group measures only in full traces (`fullTraceFor`, `E/types.ts:340`). UNVERIFIED that stored compact traces carry `orders` for direct lines; verify before relying. |
| Commission | `result_line.amount_minor` per payee x rule x run | Allocation to orders (largest remainder, ties by order id, MONEY I-11) so Σ entries = line amount. |
| Status | none | `commission_entry_status`. |
| Reference | none | Opaque unique code per entry (do not reuse `position_ref`: global sequence, enumerable `M/0200:37-38`). |

## 4. Proposed design (names only)

### 4.1 Layers
1. **Policy layer (`commission_policy*`)**: governance and binding. A policy version binds an offering (or offering kind, or tenant default) to commission classes. Each class line names: kind, enabled flag, plan volume name and plan `rule_key` it relies on, eligibility flags (self-purchase, requires live subscription, recurring max cycles/months, recipients, hold basis, agreement version required), disclosure text key. **No rates.** Activating a version (a) verifies the plan version in force at the effective date has a rule on that volume name (publish gate, mirrors subscriptions R-S-14), (b) materialises `product_volume_map` rows through the existing writer (`A/modules/ord/product-volumes.ts`), (c) is effective at a period start, never retroactive.
2. **Recording layer (`commission_entry`, `commission_entry_status`)**: immutable facts, written at payment (seller direct/recurring/service placeholder rows) and at reconcile (all engine payees, including uplines and period-scope lines). `order_id` is set once (existing `set_once_guard` pattern, `M/0203:59`) when the order is ingested.
3. **Settlement layer (existing)**: orders -> run -> commit -> ledger -> payout. Unchanged.
4. **Reconcile layer (`cmn.entries.allocate` job)**: after run *calculated*, a read-only replay over the stored snapshot (`A/modules/comp/lines.ts:133-145`, `fullTraceFor` as in `A/modules/comp/late.ts:99-113`) allocates each `result_line` to (order, payee, rule). Control: Σ allocations per line = line amount; Σ lines = `run.totals.gross_minor` (same control as `M/0404:128-136`). Period-scope lines (flat, one_time, pool, rank bonus) get `scope = 'period'` entries. Result stored in `commission_reconcile`; **commit is blocked until the control is `ok`** (new gate in `A/modules/comp/commit.ts:40-111`), which also gives the approver a visible "every payout line is explained by sales" check (integrity requirement 12).

### 4.2 Why hold = deferred crediting (decision needed)
The engine has no per-order eligibility hold; it takes every market order credited in the period (`A/modules/comp/snapshot.ts:181`). Options:
- **H1 (recommended):** submit the order to `receive()` only when commission eligibility is reached (refund window elapsed and, for services, delivery accepted). Plan crediting event = `fulfilled` for the market; first-party `fulfilled_at` = eligibility time (`A/modules/ord/schemas.ts:26-27`). Refunds inside the hold are payment-level only: entry `cancelled`, no clawback needed. Consequence: `sales_order` holds commission-eligible sales only; the member "My Sales" view must read payment/checkout tables for pre-eligibility sales (cross-area decision with checkout and dashboard notes, which currently assume `credited_at = paid_at`). The crediting event is per plan version and one per market over overlapping instants (`A/modules/pln/lifecycle.ts:147-172`): choose it once, preferably a dedicated market for the new business (legacy orders UNVERIFIED).
- **H2:** ingest at `paid_at`, rely on clawback. Simpler, but pays commission that is later recovered only via `clawback_receivable` netting; never a bank debit (X-04, `M/0404:137-160`), so losses are possible. Needs business sign-off.
- Pre-ingestion exclusion (fraud review) is only possible under H1; after ingestion the only tools are a negative adjustment case (`A/modules/comp/adjustment.ts`, SoD) or restatement.

### 4.3 Refund, cancel, chargeback, failed payment, expiry
| Case | Behaviour |
|---|---|
| Refund inside hold (H1) | No order; entry `cancelled` with cause ref. |
| Refund/cancel/chargeback, order in open period | Same-period event reverses volume pro rata in pass 1 (`E/primitives/volume.ts:83-117`); entry allocation shrinks; status `cancelled` if 100%. Events must carry lines (`LINES_REQUIRED`, `A/modules/ord/event-ingest.ts:143-145`); amount-only refunds become blocking review exceptions (`A/modules/comp/review.ts:63`). |
| After commit | Late item -> clawback origin (`reversalPolicy: order_line` mandatory on every offering rule, `E/plan.ts:428-442`) -> next run; entry `reversed` with `reversed_minor`. Receivable if payable insufficient. |
| After payout | Same; `clawback_receivable` netted against future commission; write-off only by case with two-approver threshold (`A/modules/led/write-off.ts`). |
| Partial money refund of a quantity-1 line | Not expressible (reversal is by integer quantity). Goodwill credit = adjustment case (services note R-S14). |
| Failed renewal / payment | No order, no entry, no recurring commission. `renewal_failed` stays refused for external ingestion or becomes an audit-only marker that never calls `recordLate` (subscriptions note 4.4). |
| Subscription expiry/cancel | No further renewal orders, hence no further entries. Past-due is not "live". |
| Chargeback reversed | Existing `chargeback_reversed` credits volume back (`E/primitives/volume.ts:95-100`). |
| Order credited into a closed period | Existing late queue; ledger posting attributes to newest committed/paid period (`M/0601:185-192`), `PERIOD_CLOSED` refusal handled by the existing path. |

### 4.4 Transparent breakdown for members
Reuse `A/modules/comp/explanation.ts` (template over stored compact trace, other members' identities removed, C-B5-15) and `A/modules/comp/statements.ts` (gross, clawback, adjustment, withheld, net from `run_settlement` and `tax_line`). Entry breakdown = base, rule text (`E/plan.ts:722` `renderRule`), rate, caps/limits applied, rounding, allocation share, status history, reason codes for ineligibility ("not commissionable: own purchase"), and the run-level withholding/netting lines. Tax withholding stays per committed run (CF-13), so entries show gross; net exists only at settlement. Team entries show level counts, never other members (visibility policy `A/modules/gen/downline.ts`).

### 4.5 Integrity safeguards (founder item 12)
| Threat | Control (existing -> new) |
|---|---|
| Duplicate transaction | Natural key + advisory lock (`A/modules/ord/inbound.ts:76-80`); `UNIQUE(tenant, source_system, source_order_id)` (`M/0203:111`); new `UNIQUE(entry natural key)` on (sale ref, payee position, rule key, cycle). |
| Fake sale | Payment must be verified (checkout area); eligibility hold; velocity/same payment fingerprint/device flags from `participant_signal` (`A/modules/par/signals.ts`, `M/0207:30-35`); flags land in `commission_flag` and open a CAS case (new case type, CHECK widening `M/0103:7-8`). Under H1 a flagged sale is simply not submitted. |
| Self-referral / related party | Own purchase not a `customer` order (`E/types.ts:63`); per-offering `self_purchase_commissionable` default false; participant signal match between seller and customer holds commission; `limit.max_share_from_purpose` on `personal` (`E/types.ts:168`); staff related-party check covers staff only (`A/modules/iam/related-parties.ts:1-4`), not members: new. |
| Commission manipulation | Plan governance SoD (`M/0300:150-166`); new policy version SoD triggers modelled on `plan_version_guard`; run reconcile control; audit chain; no UPDATE on money tables (X-24). |
| Recruitment-only pay | `enrolment_only_pay` predicate Blocked (`A/modules/cpl/guardrail-checks.ts:43-100`); new predicate `commission_without_paid_sale`; no rule kind keyed on enrolment count in offering policies. No pack rows ship, so Blocked rows must be added per pack (compliance area). |
| Artificial subscription activity | Subscription origin flag (`paid`/`comp`/`migration`), comp/migration never commissionable (subscriptions R-S-22); `recurring_without_live_subscription` predicate (checks plan data only; per-order check is the gate in 4.1). |
| Guardrail rollout hazard | A new predicate re-evaluates on every draft save and can block successors of active plans (`A/modules/pln/lifecycle.ts:188`): introduce as `warned` first. |

## 5. Requirement classification

Sizes: S <1 wk, M 1-3 wk, L 3-8 wk, XL >8 wk (team-equivalent, rough).

| ID | Requirement | Status | Existing assets (verified) | Work | Size | Risk |
|---|---|---|---|---|---|---|
| CE-01 | Per-offering commission policy object, admin-managed | new | `product_volume_map` (`M/0203:6-29`), `A/modules/ord/product-volumes.ts`, perm `product.manage` (`A/lib/permissions.ts:41`), plan version governance as model | `commission_policy`, `_version`, `_line`; SoD triggers; activation materialises volume rows; publish gate vs active plan; plain-language render | L | High: C2, two rate sources if rates leak into policy |
| CE-02 | Admin changes policy without developers | conflict | Plan lifecycle needs 3 people, period-boundary, notice, simulation, goldens (`A/modules/pln/lifecycle.ts:99-248`); X-14 no workflow builder | ADR: class membership (2-person + step-up) vs rates (plan version). Optional later: engine rate-table input (new rule kind, hashed only when present) = XL, deferred | M (ADR + approvals) | High: legal-notice controls (BR-PLN-03), COUNSEL-REQUIRED to shorten |
| CE-03 | Direct commission | exists | `pay.retail_margin`, `orders:'customer'` measure, attribution | Class mapping; widen `item_class` | S | Low |
| CE-04 | Referral commission (seller's referrer, single level) | enhance | `pay.override`/`percent_by_level` L1, sponsor relationships, as-of reads | Allowed-kinds per market; display referrer on entry | M | High: X-20, COUNSEL-REQUIRED |
| CE-05 | Team (multi-level) commission | conflict | `percent_by_level`, `override`, `generations`, `matching` (`E/plan.ts:21-26`) | Default OFF per market; `commission_depth_exceeds` predicate + pack rule `max_commission_depth`; ADR | S code, ADR + counsel | High: X-20/DEC-20; research 70:15-18,38,78 |
| CE-06 | Recurring subscription commission, policy + live subscription, duration cap | new (cross-area) | Renewal as order via `receive()` with renewal SKU; plan rule on `recurring` volume; no subscription entity; `renewal_failed` refused (`A/modules/ord/event-ingest.ts:139-142`) | Policy fields `max_cycles`/`max_months`/recipients; entry per paid cycle; gate `sub_recurring_eligible()` (subscriptions area); `recurring_without_live_subscription` predicate | L | High: C7; Bangladesh residual-income exposure |
| CE-07 | Service commission (one-time, retainer, project, custom quote) | enhance | `LineSource amount`/`amount_ex_tax`, `item_class` service (`M/0203:11`), `excludeItemClasses` | Widen item classes (`pass_through`, `subscription`, `licence`, `digital`); basis = net fee; milestone as own order; hold until delivery acceptance | M | Medium |
| CE-08 | Performance bonus | exists | `pay.percent_of_measure`, ladders, `limit.*`, `cap` (`E/primitives/*`) | Class label; period-scope entries; Blocked recruit-count guard | S-M | Medium: ladders need transitions on plan change (`A/modules/pln/lifecycle.ts:136-137`) |
| CE-09 | Campaign incentives (time-boxed) | new | `pay.flat/one_time/pool/fast_start`; company `cap` pass 8; only plan versions at period boundaries | `commission_campaign` wrapper (start/end, offerings, eligibility, budget label) that *compiles into* a plan version; Warned guardrail if campaign pays on non-sales | M-L | Medium: notice days and period-boundary lead time |
| CE-10 | Per-transaction record: seller, referrer, customer, offering, amount, rules, commission, status, reference | new | Absent in `result_line` (`M/0301:411-429`); order tables; traces | `commission_entry` + `commission_entry_allocation`; opaque reference; RLS, portal_self, privacy map | L | High: new personal data on customer; two-sources-of-truth if amounts not tied to lines |
| CE-11 | Status pending/approved/paid/reversed/cancelled | new | Run/ledger/payout states (section 3.1) | `commission_entry_status` (insert-only) + view `commission_entry_current` with run-state fallback; jobs on commit, payout settle, late consume | M | Medium-High: projection lag, per-entry paid is FIFO |
| CE-12 | Mapping to plan engine runs (reconcile) | new | `A/modules/comp/lines.ts:133-145` replay, `A/modules/comp/late.ts` full-trace replay, `A/modules/comp/commit.ts:40-111` gates | `cmn.entries.allocate`, `commission_reconcile`, commit gate, comp facade exports | L | High: replay cost per run (UNVERIFIED), rounding allocation, determinism (engine untouched) |
| CE-13 | Ledger postings | exists | `led_post_run`, `ledger_post`, `run_committed` (`M/0404:113-169`) | None for commission. No per-sale entry. Wallet-view postings are the wallet area's | S (none) | Medium: temptation to post per sale |
| CE-14 | Refund / cancel / chargeback handling | exists + enhance | Events + quantity guards (`M/0203:180-216`), late queue (`A/modules/ord/late.ts`), clawback (`A/modules/comp/late.ts`), receivable | Entry status mapping; clawback window policy; subscription events; partial-amount rule | M | High: amount-only refunds, X-04 unrecovered receivable |
| CE-15 | Failed payment / expiry | new | `renewal_failed` refused | Define semantics with subscriptions/checkout; no entry for failed cycle | S-M | Medium |
| CE-16 | Eligibility hold (refund window, delivery acceptance) | new | None in engine; crediting time immutable (`A/modules/ord/inbound.ts:60-70`) | Deferred crediting H1: `commission_entry` state `hold`, timer job `cmn.eligibility.release`, plan crediting event `fulfilled`; setting `commissions.eligibility_hold` | M | High: cross-area (checkout R-02, services R-S10), one crediting event per market |
| CE-17 | Transparent member breakdown | enhance | `A/modules/comp/explanation.ts`, `statements.ts`, `renderRule`, `run_settlement`, `tax_line` | `/v1/me/commissions/:id`; reason codes; i18n catalogue keys (en/de/bn) | M | Medium: X-01, TS-53 regexes |
| CE-18 | Period close | exists | `M/0601:56-107,149-195`, `A/modules/comp/close.ts` | Entries follow period state; no entry mutation after close; test only | S | Low |
| CE-19 | Event-driven vs batch | conflict (decision) | Section 2 | ADR "record at sale, settle in batch"; refuse per-sale posting | S (ADR) | High if skipped |
| CE-20 | Pending commission display | conflict | Members see committed periods only (`A/modules/comp/statements.ts:1-8`); X-01/X-02 | Default: entry status and base only, no amount until run calculated; direct-kind provisional amount optional behind ADR | M | High: banned vocabulary tests (`apps/web/src/refused-content.test.ts`, `rpt/dashboards.test.ts:84`) |
| CE-21 | Integrity safeguards | new + enhance | 2 guardrail checks, `participant_signal`, idempotency, SoD, CAS | Predicates (`commission_without_paid_sale`, `recurring_without_live_subscription`, `commission_depth_exceeds`, `self_referral`), `commission_flag`, CAS case type, review queue | L | High: warned-first rollout; compliance area owns predicates |
| CE-22 | Bangladesh and multi-level gating | conflict | X-20 doc-only (no code gate: `A/modules/ten/markets.ts:96-100`); pack tables immutable (`M/0700:59-83`) | `commissions.market_allowed_kinds` + pack rule; `counsel_confirmed` required for any non-direct kind in BD (PROPOSED DEFAULT); superseding ADR | M | High: COUNSEL-REQUIRED (AQ-BD-01..04) |
| CE-23 | Admin commission screens and reports (commission expense, by offering/kind, refund and reversal rates) | new | Server-driven nav (`A/modules/iam/me-routes.ts:22-59`), `rpt` dashboards, saved views, column chooser | Policies, entries, reconcile, review queue screens; report definitions; list names via CHECK widening (`M/0603:8`) | L | Medium |
| CE-24 | Member screens (My Sales commission status, earnings detail) | new | `usePagedList`, `DataTable stackOnPhone`, `StatusBadge` fixed vocabulary (`status-badge.tsx:6-27`) | List + detail; add status vocabulary; server-driven nav | M | Medium |
| CE-25 | Notifications on status change | new | `notify_*` pattern, topic CHECK (6 topics) (`M/0501`, `M/0701:376-386`) | Templates for approved, paid, reversed; topic widening; real mail transport is a blocker (`.eml` drop) | S-M | Medium |
| CE-26 | Withholding tax timing | conflict (CF-13) | Per committed run, position-holding payees (`M/0701:152-176`) | Keep per run; entries show gross; no per-transaction tax | S | Medium: non-position referrers (counsel/tax adviser) |
| CE-27 | Legacy history and balances | exists | `result_line`, statements, ledger append-only (X-24) | No backfill by default; entries only for new-offering sales after cutover; legacy statements unchanged | S | Low |
| CE-28 | Privacy, export, RLS for new tables | new | `prv_personal_data_map` (`M/0702:204`), `prv_erasure_blockers`, `portal_self` pattern (`M/0500:254-289`), `export-model` test | Add all new tables; entries hold no customer PII, only ids; erasure blocked while entries pending | S-M | Medium: pinned tests fail loudly |
| CE-29 | Scale and performance | enhance | Engine 1M at 4 GB; 2M not met (`engineering/increments/B-MKT/HANDOFF.md:7`); full replay per late group (`A/modules/comp/late.ts:175-186`) | Spike: allocation replay cost, per-order trace size; allocate only orders with commissionable lines | M | Medium |
| CE-30 | Commission shown to members on marketplace | conflict | Owned by catalog (C26) | Approved policy text only, no "earn up to" | S here | High: X-01 |

## 6. Proposed new tables, endpoints, permissions, settings, jobs (names only)

Module: new `cmn` (commission policy, entries, reconcile; proposed code, naming UNVERIFIED) owning its tables; reads other modules through facades only (`A/modules/comp/index.ts`, `A/modules/ord/index.ts`); comp gains read-only export for allocation. Migration range: sub-band of the proposed 0900-0999 (allocation across areas UNVERIFIED; 0001-0705 checksum-locked, `packages/db/src/migrate.ts:84-92`). Naming reconciliation: siblings say `commission_event` (checkout, services) and `commission_entry` (dashboard); this note uses `commission_entry` and asks siblings to align.

**Tables** (snake_case singular, `tenant_id`, composite `(tenant_id,id)` FKs, `apply_tenant_rls`, portal_self on entry/status/allocation):
- `commission_policy`, `commission_policy_version`, `commission_policy_line`
- `commission_class` (code, kind, plan volume name, plan rule key mapping; kind labels live here because `result_line.source_kind` is a closed set, `M/0301:366`)
- `commission_entry` (immutable; set-once `order_id`, `order_line_id`)
- `commission_entry_status` (insert-only events with cause refs: payment, order, result_line, adjustment_origin, payout_instruction)
- `commission_entry_allocation` (entry -> `result_line` with `allocated_minor`, largest-remainder)
- `commission_reconcile` (run, controls, state `ok|mismatch`)
- `commission_flag` (insert-only integrity signals; decisions in a CAS case)
- `commission_campaign`
- View `commission_entry_current`
- Widened CHECKs (additive, NOT VALID + VALIDATE): `item_class` (product_volume_map, order_line), `case_file.type`, notification topics, saved-view lists.

**Endpoints** (`/v1`):
- Admin: `GET/POST /commission-policies`, `GET/PATCH /commission-policies/:id`, `POST /commission-policies/:id/versions`, `POST /commission-policies/:id/versions/:vid/{submit,approve,activate,retire}`, `GET .../versions/:vid/render`, `GET /commission-classes`, `GET /commission-entries`, `GET /commission-entries/:id`, `GET /commission-entries/:id/breakdown`, `GET /commission-flags`, `POST /commission-flags/:id/decide`, `GET /commission-reconciliations`, `GET /runs/:id/commission-reconciliation`, `GET/POST /commission-campaigns`, `POST /commission-campaigns/:id/{submit,approve,end}`, `GET /reports/commissions`, `GET /reports/commission-reversals`.
- Member (`/v1/me/`, portal-realm): `GET /me/commissions`, `GET /me/commissions/:id`, `GET /me/commissions/summary`, `GET /me/commission-policies`.
- Internal facade (not routes): `recordEntries`, `releaseEligible`, `allocateRun`, `applyStatus`.

**Permissions** (noun.verb; add via the `renderBaseRoleUpdate` recipe, never rename base roles; pinned by `permissions.test.ts`): `commission_policy.read`, `commission_policy.manage`, `commission_policy.approve` (step-up, not the author), `commission.read`, `commission.review`, `commission_campaign.manage`. Support-session exclusion list must be decided for each (`A/modules/support/sessions.ts:19-38`).

**Jobs (pg-boss):** `cmn.eligibility.release` (timer, idempotent), `cmn.entries.allocate` (after run calculated), `cmn.entries.on_commit`, `cmn.entries.on_payout`, `cmn.entries.on_late_consume`, `cmn.reconcile.verify` (daily control), `comp.run.request.auto` (optional automatic run *request*).

**Settings** (all unset by default, approved versions, no numbers shipped): `commissions.eligibility_hold`, `commissions.market_allowed_kinds`, `commissions.clawback_window`, `commissions.self_purchase`, `commissions.fraud_review_policy`, `commissions.status_visibility`, `commissions.provisional_display`, `commissions.auto_run_request`. Plus per-offering fields inside `commission_policy_line` (still data, effective-dated).

## 7. Missing business rules with PROPOSED DEFAULTS

All PROPOSED DEFAULT, need business confirmation; none contains a number; unset numeric values refuse the feature (DEC-14 pattern, e.g. `SETTING_NOT_CONFIGURED`, `A/modules/pay/selection.ts` `notConfigured`).

| ID | Rule | PROPOSED DEFAULT | Configurable via |
|---|---|---|---|
| R-C1 | What is commissionable | Only a verified-paid sale or paid renewal; never sign-up, free trial, registration, T&C acceptance or recruitment alone | order-build gate + Blocked predicate `commission_without_paid_sale` |
| R-C2 | Eligibility hold (refund window, delivery acceptance) | Commission credited only after the longer of refund window and delivery acceptance; duration unset per offering kind; unset = refuse live sales | `commissions.eligibility_hold` keyed by offering kind |
| R-C3 | Self-purchase | Recorded as a sale, no commission | `self_purchase_commissionable` per policy line (false) |
| R-C4 | Related-party / self-referral | Seller and customer sharing identity, payment or device signal: commission held for review | `participants.duplicate_matching` + `commissions.fraud_review_policy` |
| R-C5 | Which kinds a market allows | Direct only until a market's counsel-confirmed pack row enables more; Bangladesh: nothing beyond direct, and even direct COUNSEL-REQUIRED | `commissions.market_allowed_kinds`, pack rule `max_commission_depth` |
| R-C6 | Depth and recipients | Selling member only; upline kinds off | policy line + pack rule |
| R-C7 | Recurring commission | Only with policy and live, paid-up subscription; cycles/months cap unset (none = no recurring commission); seller only; none for comp/migration/past-due/grace/expired; re-subscribe in recovery window is continuation, not a new first sale | policy line, subscriptions R-S-12..17 |
| R-C8 | Upgrade/downgrade | Upgrade: commission on the added amount from next paid cycle; downgrade: no clawback of past, new cycles at new price | `subscriptions.change_policy`, policy line |
| R-C9 | Commission base | Net of tax, discount and pass-through; percentage classes use `amount_ex_tax`, flat-bounty classes use a fixed per-unit volume | class definition, `excludeItemClasses` |
| R-C10 | Clawback window and unrecovered amounts | Full reversal by quantity on refund/cancel/chargeback; window unset; unrecovered stays `clawback_receivable`, netted against future commission, never a bank debit (X-04) | `commissions.clawback_window`, existing write-off case |
| R-C11 | Failed payment, expiry | No sale, no entry; past-due is not live | subscriptions policies |
| R-C12 | Policy change control | Class membership change: second person + step-up; rate change: plan version (3 people); both effective at a period start, never retroactive; members notified per `plan.activation_notice_days` | policy version SoD, plan lifecycle |
| R-C13 | Seller terminated or suspended | Follow `customers.reassignment_rule` (sponsor/company); no credit if none | existing setting (no default today), subscriptions R-S-16 |
| R-C14 | Performance bonus basis | Verified sales volume only; head-count/enrolment-keyed bonuses blocked | `enrolment_only_pay` Blocked row per pack |
| R-C15 | Campaign incentives | Start/end on period boundaries, tied to paid sales, bounded by a company `cap`; no cap value = cannot activate | `commission_campaign`, plan `cap` |
| R-C16 | Disputes | Dispute before eligibility defers crediting; after crediting resolves through clawback | CAS case type, R-S26 |
| R-C17 | Pending display | Show status and base; amount only once a run has calculated it, labelled "recorded, awaiting approval, not payable"; no projection, no "earn up to", no calculator | `commissions.provisional_display` (off), ADR for X-01 |
| R-C18 | Manual adjustments | Only via existing `adjustment` case with SoD; entries never edited | `adjustments.policy` (exists) |
| R-C19 | Visibility of upline/team entries | Own entries plus level counts; no other member's identity | `genealogy.visibility_policy` (exists) |
| R-C20 | Run cadence and request | Weekly calendar, automatic request, human commit | calendar, `commissions.auto_run_request` |
| R-C21 | Minimum payable, caps, per-member limits | Use existing payout minimum and plan `limit`/`cap` | `payouts.market_policy`, plan rules |
| R-C22 | Fraud velocity thresholds | Thresholds unset; unset means only signal-match flags (R-C4) apply and velocity checks are off; values chosen with the business | `commissions.fraud_review_policy` |
| R-C23 | Currency | One per market; BDT must be the market currency from creation (frozen once ledger exists, `M/0407:1-27`) | market setup |
| R-C24 | Earnings disclosure | Statements link a published disclosure when present; disclosure content COUNSEL-REQUIRED (FR-CPL-009 unbuilt, `disclosure_url` null `A/modules/comp/statements.ts:192`) | compliance area |

## 8. Conflicts with the existing register (superseding ADR or counsel needed)

| Item | Conflict | Treatment |
|---|---|---|
| X-20 / DEC-20 | Team, referral and recurring commission for a Bangladesh network; research 70:15-18,38,78: licence under 2013 Act, none issued since 2015, e-commerce guideline bars MLM via digital commerce (secondary sources, unreviewed). Not code-enforced. | COUNSEL-REQUIRED; default kinds off per market; ADR |
| X-17 / PD-01 | Referral and recurring commission may read as recruiting-linked; recruitment-only pay excluded | Keep Blocked predicates; link every payment to a paid sale |
| X-01 / X-02 / BR-HON-01 | Pending commission, performance bonus and campaign displays; banned vocabulary tests | Status-only default; ADR narrows regex deliberately |
| X-03 / DEC-03 | Wallet, available balance | Derived from `payee_payable`; no second balance table (wallet area) |
| X-13 / X-16 | Native commission on first-party sales requires native checkout and customers | Superseding ADRs owned by catalog/checkout |
| X-11 / DEC-14 | Defaults requested | All values unset, approved settings |
| X-14 | No workflow builder | Fixed approval flows only (policy SoD in code) |
| X-24 | Per-sale statuses vs append-only | Status as new rows, never edits |
| E-ADR-47 | One ledger entry per run | Unchanged; per-sale posting refused |
| X-12 | Percentage pricing | Reads as vendor pricing; clarify in ADR |

## 9. Backward-compatibility rules (must hold)

- Engine untouched in phase 1; if later touched, byte-identical for all stored committed inputs, new inputs hashed only when present (`E/run.ts:519-523`); extend goldens first. Replay uses current code (`A/modules/comp/lines.ts:133-145`).
- Never edit migrations 0001-0705; widen CHECKs only (`source_kind`, `item_class`, `plan_rule.kind` closed lists).
- Existing `result_line`, `journal_entry`, `payee_payable` untouched; wallet/balance views derive from them. Back up and `pg_dump` before migrating (deploy has none: `deploy/deploy.sh:31-45`).
- Every offering rule needs `reversalPolicy: order_line` for automatic clawback (`A/modules/comp/late.ts:145`).
- Do not add a second plan or calendar for digital offerings in a market with legacy orders: every market order is calculated by each plan (`A/modules/comp/snapshot.ts:181`). Use SKU volumes in one plan or a separate market.
- New plan rule on a ladder/one-time key needs transitions or scheduling blocks (`A/modules/pln/lifecycle.ts:136-137`).
- Tests that fail on new tables or words: portal policy-list equality, personal-data map, export model, permissions pin, wallet word scan, TS-53 regexes. Update deliberately in the same change as the ADR.

## 10. Test coverage required (journeys)

- **J2** product sale -> entry pending (hold) -> eligible -> order credited to seller -> run calculated (entry allocation, control ok) -> committed (approved) -> payout settled (paid); breakdown equals statement line.
- **J3** service quote to paid sale: hold until delivery acceptance; pass-through excluded.
- **J4** renewal with recurring commission: live subscription pays; failed/past-due/expired/cap reached pays nothing; comp/migration origin pays nothing.
- **J6** commission -> eligible -> payout -> ledger: Σ entries = lines = `run_settlement.gross`; paid status ties to instruction.
- Negatives: refund in hold, after calc, after commit, after payout (receivable), chargeback and reversal, partial quantity, amount-only refund exception, duplicate submission, self-purchase, related-party, same-signal fake sale, policy change effective-dating, unauthorised member read of another member's entry (portal sweep T-B5-40), cross-tenant, tampering via UPDATE/DELETE, closed period.
- Determinism: golden fixtures unchanged; allocation job idempotent and replay-stable; shuffled-input equality.
- Performance: allocation replay at 10k and 100k orders per period (target UNVERIFIED), commit gate latency.
- Mobile: member commission list/detail at 390 px; no horizontal scroll.

## 11. Open questions (business or counsel)

1. OQ-C1 Hold design H1 (defer crediting) or H2 (credit on paid, claw back)? Affects sales views and the market's plan crediting event.
2. OQ-C2 Which commission kinds are wanted per market at launch; any multi-level in Bangladesh (counsel, AQ-BD-01..04)?
3. OQ-C3 Who may change class membership and with what approval depth; may rate changes ever be lighter than a plan version (COUNSEL-REQUIRED on notice/filing, C11)?
4. OQ-C4 May members see calculated-but-uncommitted amounts at all (X-01/X-02)? Provisional direct amount allowed?
5. OQ-C5 Partial withdrawals: how are entries marked paid (FIFO)? Owned jointly with the wallet/withdrawal area.
6. OQ-C6 Is commission payable on tax-inclusive or exclusive price; on discounted or list price?
7. OQ-C7 Clawback window and who bears unrecovered amounts after payout.
8. OQ-C8 Dedicated market for the digital business, or the legacy markets (UNVERIFIED whether legacy orders exist)?
9. OQ-C9 Sequencing: policy governance and entry recording first; allocation/reconcile next; campaigns last.

## 12. Sequencing

1. ADRs: record-at-sale/settle-in-batch, hold H1/H2, class-vs-rate approval split, X-01 status display, Bangladesh gating. Counsel brief.
2. Migrations: tables, CHECK widenings, RLS, privacy map, permissions/roles.
3. Policy governance + volume materialisation + publish gate.
4. Recording facade + status events + hold timer (needs checkout/subscription facts).
5. Allocate/reconcile job + commit gate + status jobs.
6. Member/admin screens, notifications, reports.
7. Predicates (warned first), campaigns, load test.

UNVERIFIED: tests were not run; stored compact trace `orders` content for direct lines; allocation replay cost; role of legacy markets; sub-band allocation in 0900-0999; module code `cmn`.
