# Audit: Plan engine and commission runs

Scope: `packages/engine`, `apps/api/src/modules/{pln,comp,cpl}` (guardrails), migrations 0300-0306, 0600, 0601 (plus the ledger, payout, order-ingestion and attribution code they depend on, read only to answer the questions).
Method: code and migrations read directly. Evidence format `path:line - fact`. Anything not verified is marked UNVERIFIED. Legal points are COUNSEL-REQUIRED and only repeat what the repo research says. No source code was changed.
Paths below are relative to `/home/user/network-marketing-platform/`. `E/` = `packages/engine/src/`, `M/` = `packages/db/migrations/`, `A/` = `apps/api/src/` (modules cited as `A/modules/<name>/`).

## 0. Bottom line

The subsystem is a **deterministic, period-batch compensation engine**: a pure TypeScript function `run(plan, settings, snapshot)` calculates every payee's commission for one weekly or monthly period from the orders credited to that period and the as-of sponsor/placement trees. A plan is data (rule rows -> compiled JSON), versioned and approved by three different people, and a run is calculated by a queued job, reviewed, approved by another person and committed as an append-only ledger posting. It is strong on exactly what the new vision lists under integrity: determinism and replay, integer money, audit, separation of duties, refund clawback and period close.

It is **not** a per-sale, real-time, per-offering commission system, and it has **no subscription or recurring-billing concept**. Four structural gaps matter most:
1. Commission is computed **once per (payee, rule) per period**, not per transaction. A "transaction row with selling member, referrer, customer, offering, rule, commission, status" does not exist as a stored record (it is only inside `result_line.trace` JSON).
2. **Offering-level policy** is expressible only through named per-SKU "volumes" and item classes. Plan rules may not filter by category or by product (`CATEGORIES_UNAVAILABLE`), and item classes are a closed set that has no `subscription` or `licence`.
3. **Recurring/subscription commission** has no model: no subscription entity, no "live subscription" check, `renewal_failed` events are refused as unsupported.
4. **Status model** is run-level and ledger-level (calculated -> committed -> payout settled), not line-level pending/approved/paid/reversed/cancelled. Members see only committed periods.

The engine core (pass pipeline, primitives, hash/replay, clawback via adjustments, plan governance) is highly reusable. The cheapest compatible path is to treat each digital product/service sale (and each paid renewal) as an **order** with per-SKU named volumes, keep the engine as the batch settlement of record, and add a thin per-sale commission-event layer around it. That path must not break the determinism contract in section 6.

## 1. Answers to the audit questions

### 1.1 Which primitives exist (retail, unilevel, override, pools, fast-start, rank, matching)?
All of them, as typed rule kinds. Every rate, threshold and window comes from the plan version (no defaults).
- `E/plan.ts:21-26` - `RULE_KINDS`: `volume.personal, volume.group, volume.enrolled_group, count.customers, count.enrolled, measure.derived, ladder, pay.retail_margin, pay.percent_by_level, pay.generations, pay.percent_of_measure, pay.differential, pay.override, pay.matching, pay.fast_start, pay.flat, pay.one_time, pay.pool, limit.max_per_period, limit.max_share_from_purpose, cap, carry, counter, points_factor, customer_roll_up` plus three genealogy structural kinds.
- `E/types.ts:142-161` - the bonus union. Mapping to the vision:

| Vision commission type | Engine primitive | Evidence |
|---|---|---|
| Direct sale commission | `pay.retail_margin`: rate x the payee's own `orders:'customer'` measure | `E/primitives/retail.ts:1-18`; measure kind `E/types.ts:56-64` |
| Referral / team (levels) | `pay.percent_by_level` (levels[], optional dynamic compression), `pay.override` (one rate, N levels, no compression), `pay.generations` (leader-based), `pay.differential` (stairstep by paid-as rank) | `E/primitives/unilevel.ts:312-348`, `override.ts:1-26`, `generations.ts:1-25`, `differential.ts:1-20` |
| Performance bonus / % of group volume by rank | `pay.percent_of_measure` (rate by paid-as rank), rank ladders with windows (period, rolling, per_order), leg rules, grace/maintenance | `E/primitives/percent-of-measure.ts:1-20`, `rank.ts:1-25`, `E/types.ts:99-125` |
| Matching bonus | `pay.matching` (pass 5): rate per generation x pass-4 lines; never on a reversed (raw <= 0) line | `E/primitives/matching.ts:1-41` |
| Pools | `pay.pool` (pass 6): base market total x rate, split by shares / rank_order / first_n with largest remainder | `E/primitives/pools.ts:1-30`, `E/plan.ts:144-146` |
| Fast start / new-member incentive | `pay.fast_start`: per order of a buyer enrolled within a window, tiered by ancestor, per-order cap | `E/primitives/fast-start.ts:1-47` |
| Fixed / one-time bonus | `pay.flat` (every period), `pay.one_time` (once per position ever, keyed by `onceKey`) | `E/primitives/one-time.ts:1-22` |
| Caps and limits | pass 7 per-participant limits (`limit.max_per_period`, `limit.max_share_from_purpose`), pass 8 company caps (proportional / priority / per_person) | `E/types.ts:166-187`, `E/primitives/caps.ts:1-40` |
| Recruitment-only pay detector | CPL guardrail `enrolment_only_pay` (see 1.9) | `A/modules/cpl/guardrail-checks.ts:43-100` |

- Absent from the engine: any time-boxed **campaign** object (a bonus rule has no start/end dates; the only time window is fast-start's `buyerEnrolledWithinUs`, `E/types.ts:156`), any **recurring/subscription** rule, any **service/quotation** rule, any **per-customer lifetime** rule. A campaign can only be approximated as a plan version that starts and ends on period boundaries.
- Pass pipeline is fixed: `E/pipeline.ts:17-31` `PASS_ORDER` = transition(0), lineVolumes(1), volumes(2), qualification(3), individual(4), matching(5), pools(6), constraints(7), caps(8), adjustments(9), rounding(10), settlement(11), totals(12).

### 1.2 Can commission policy differ per product / service / category?
**Partly, indirectly, and not for category.** Policy lives in the plan (per market + calendar), not per offering. Three levers exist:

1. **Named per-SKU volumes (works today).**
   - `M/0203_b2_orders.sql:6-12` - `product_volume_map(market_id, sku, item_class, volumes jsonb, valid_from, valid_to, reason)`, effective-dated with a no-overlap exclusion (`:19-20`).
   - `A/modules/ord/order-ingest.ts:26-41` - an order line is priced from the map in force at crediting time; a SKU with no row makes the order **held** (`missing`). `volumes` are per-unit x quantity and frozen on the order line.
   - `A/modules/ord/routes.ts:109` - `POST /v1/product-volumes` needs permission `product.manage` (no code change, no plan version needed for a new SKU or new volume values).
   - `E/types.ts:49,56-64` - a `volume.personal` measure reads `from:'volume', name` (or `amount`, `amount_ex_tax`) so one SKU can carry e.g. `saas_bv` and `service_bv`, and separate measures + bonuses can pay different rates on each.
   - Limit: a **new volume name** needs a plan rule (`measure` + `pay.*`) in a new plan version, which goes through the full approval chain (1.6). A new SKU that reuses an existing volume name needs no plan change.
2. **Item classes (works, closed set).** `E/types.ts:51-54` `ItemRules.excludeItemClasses`; `M/0203_b2_orders.sql:11,127` item_class CHECK = `product, starter_kit, service, shipping, fee`. No `subscription`, `licence` or `digital` class; adding one is a migration plus an order-schema change.
3. **Category / product filters (NOT available in plan authoring).**
   - `E/plan.ts:125` - `categories: nullable(refuse('CATEGORIES_UNAVAILABLE', 'product categories are not available yet; use null'))`.
   - `A/modules/comp/snapshot.ts:208` - `category: '', // no category column; rules naming categories are refused by validation (D-B3-18)`.
   - `E/types.ts:51-54` engine supports `categories` and `OrderLine.productId`/`category` exist (`E/types.ts:248`), so the engine side is ready; the plan validator, the order schema and the snapshot builder are not.
   - `E/plan.ts:115` - `profile` qualification requirement is also refused (`PROFILE_FACTS_UNAVAILABLE`); `A/modules/comp/snapshot.ts:297` loads participants with `facts: []`.

Plan scoping alternatives and why they do not fit:
- A plan covers markets and calendars: `M/0300_b3_plans.sql:21-40`; a calendar belongs to at most one plan (`:39` `UNIQUE (tenant_id, calendar_id)`).
- A period run takes **every order of the market credited in the period**: `A/modules/comp/snapshot.ts:181` (`o.market_id = $2 AND o.credited_at >= p.starts_at AND o.credited_at < p.ends_at`). There is no order-to-plan routing field. Two plans on two calendars of one market would each calculate the same orders. UNVERIFIED whether any guard prevents double payment; `A/modules/pln/lifecycle.ts:161-171` only guards crediting-event consistency between plans of one market. Do not use "one calendar per offering" as a policy mechanism.
- `plan_rule.calendar_id` scopes a rule to one calendar (`M/0300_b3_plans.sql:206`, `E/plan.ts:404-406`), which is a per-calendar, not per-offering, switch.

### 1.3 Batch period runs vs real-time per-sale commissions
**Batch only.**
- `M/0100_b1_structure.sql:46` - calendar cadence is `weekly` or `monthly` only.
- `A/modules/comp/runs.ts:70-100` - `requestRun(period)` queues one run per period; `A/modules/comp/runs.ts:260-264` job `comp.run.calculate`; `M/0301_b3_runs.sql:84-85` one committed run per period, one in-flight run per period; `:72` one calculated run per period.
- `A/modules/comp/runs.ts:28` - run jobs may take 75 minutes (`LONG_JOB_EXPIRY`); `A/modules/comp/runs.ts:135-145` snapshot built per run.
- No cron starts runs (only disputes and grievance crons exist in COMP/CPL: `A/modules/comp/disputes.ts:178-180`, `A/modules/cpl/grievance-escalation.ts:38-40`); a person requests every run and a different person commits it.
- Members see only **committed** periods: `A/modules/comp/statements.ts:1-8` ("derived on read from one committed run").
- Per-order commission exists only as trace detail: `E/primitives/unilevel.ts:145-198` emits **one `RawLine` per (payee, rule)** with up to `TRACE_SOURCE_LIMIT = 16` sources (`E/pipeline.ts:15`); a full trace per order exists only through `RunOptions.fullTraceFor` (`E/types.ts:340`), used by late adjustments (`A/modules/comp/late.ts:99-113,185`).
- `M/0301_b3_runs.sql:411-429` - `result_line` columns: run, payee position/participant, rule_key, bonus_type, source_kind, pass, amount_minor, currency, reversal_policy, origin, trace jsonb. No order id, customer id, offering id, selling member or referrer column. A "commission transaction" with those fields would be a **new table** fed from trace sources or from a new real-time calculator.
- Also: `result_line.amount_minor <> 0` (`:422`) so zero lines are never stored; `amount` is net of caps/rounding.

Consequence for the new vision: "pending commission on the member dashboard, visible right after a sale" has no source. Options (decision for the founder/architect, not made here): (a) a read-only **provisional** calculator reusing `run()` on a one-order snapshot (labelled estimate, which must obey X-01 "no projections"), or (b) a per-sale commission event table written at order ingestion and **reconciled** to the batch run (the run remains the payable truth).

### 1.4 Mapping to pending / approved / paid / reversed / cancelled
No line-level status exists. The nearest states are on run, period and ledger objects:

| Vision status | Closest existing state | Evidence | Gap |
|---|---|---|---|
| pending | run `queued/running/calculated`; period `calculating/calculated` | `M/0301_b3_runs.sql:44-45`; `M/0601_b6_period_close.sql:64-69` | staff-visible only, per run, not per line; members never see it |
| approved | run `committed` (needs approval by someone who is neither preparer nor commit requester) and ledger posting `run_committed` to `payee_payable` | `M/0301_b3_runs.sql:139-145`; `M/0404_b4_functions.sql:113-171`; `A/modules/comp/commit.ts:128-132` | approval is per run (whole period), not per commission line |
| paid | payout instruction `settled`; period `paid` when all instructions are terminal | `M/0402_b4_payouts.sql:166-168`; `M/0404_b4_functions.sql:173-180` (`period_mark_paid`) | payout is batch-level via providers; sandbox only per founder (`engineering/MASTER_PROJECT_MEMORY.md`) |
| reversed | negative result lines from `adjustment_origin` (`clawback`, `late_transaction`, `restatement`); negative gross first reduces `payee_payable`, remainder booked as `clawback_receivable`; payout `returned` | `M/0301_b3_runs.sql:357-389`; `M/0404_b4_functions.sql:113-171`; `M/0402_b4_payouts.sql:167` | reversal appears **in the next run**, not at refund time |
| cancelled | run `discarded` before commit; payout batch/instruction `cancelled` | `M/0301_b3_runs.sql:111`; `M/0402_b4_payouts.sql:110,167` | no cancelled state for a commission line; a pre-commit cancelled sale just changes the next calculation |

Ledger accounts: `M/0400_b4_ledger.sql:9-10` types `commission_expense, payee_payable, withholding_payable, payout_in_transit, clawback_receivable, rounding_residue, write_off, credit_liability, breakage, settled_clearing`; events `run_committed, payout_instructed, payout_settled, payout_returned, payout_failed, write_off` (`:43-44`). The ledger is "obligations of the tenant, never funds" (`M/0400_b4_ledger.sql:1-2`), consistent with X-03; it is **not** a spendable wallet.

### 1.5 Refund clawback
Two paths, both batch-based and deterministic:
1. **Event inside the same period** - volume is reversed pro rata in pass 1: `E/primitives/volume.ts:83-117` (`reversedFraction`: refund/return/chargeback/cancelled reverse q/quantity; exchange reverses nothing; chargeback_reversed credits back; optional restocking-fee share). The commission is simply never paid on the reversed volume.
2. **Event after the period is committed** - becomes a `late_transaction` and then a **clawback adjustment origin** consumed by the next run:
   - `M/0302_b3_functions.sql:100-142` `comp_late_catch_up` makes pending late items at commit.
   - `A/modules/comp/late.ts:189-214` `consumeLate` replays the original period from its stored, hash-verified input with `fullTraceFor`, computes each payee's share of the order's raw part and writes negative `adjustment_origin` rows (`origin_type 'clawback'`, `source_kind 'clawback'`, `:153-168`).
   - `A/modules/comp/late.ts:145` - only lines whose `reversalPolicy === 'order_line'` are clawed back automatically; `'restatement'` lines need a restatement case (`A/modules/comp/restatement.ts:11-13`, `M/0301_b3_runs.sql:305-353`).
   - `E/run.ts:286-327` settlement: negative gross grows the receivable, positive gross is netted against receivable first (`:297`), never a negative payable (invariant `E/run.ts:324`).
   - Rule validation forces order-line traceability: `E/plan.ts:428-442` (`ORDER_LINE_MEASURE_INVALID`).
   - Receivable gate at commit: `M/0404_b4_functions.sql:137-141` (`LD001`), `A/modules/comp/commit.ts:99-111`.
- Cost hazard: each group of late items re-runs the **entire original period** with full traces (`A/modules/comp/late.ts:175-186`). Fine for weekly/monthly batches; ruinous if refunds arrive per sale at scale.
- Subscription specifics are missing: `M/0203_b2_orders.sql:149` allows `renewal_failed` but `A/modules/ord/event-ingest.ts:140-141` refuses it (`EVENT_TYPE_NOT_SUPPORTED`, "Subscription events (renewal_failed) are not supported yet"); `A/modules/comp/snapshot.ts:219-222` notes amount-only reversals and `renewal_failed` carry no volume reversal. Amount-only refunds raise a blocking review exception (`A/modules/comp/review.ts:63`).
- No cooling-off or refund-window logic: UNVERIFIED anywhere in scope (India buy-back/cooling-off is an open question AQ-12, `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:189`).

### 1.6 Recurring / subscription commissions
**Not modelled.**
- `grep -i subscription|renewal` over `packages/db/migrations` and `apps/api/src` hits only the event enum above and the web label (`apps/web/src/features/orders/format.ts:51`). There is no subscription table, billing schedule, plan tier, status, upgrade/downgrade, trial or expiry.
- Possible reuse path (to be validated): a paid renewal is ingested as a normal **order** (idempotent by `source_system + source_order_id`, `M/0203_b2_orders.sql:111`), credited to the customer's servicer through attribution (`A/modules/ord/attribution.ts:65-79`, `servicingFromFirstOrder` `:85-105`), and paid by `pay.retail_margin` / `pay.percent_by_level` like any sale, each period. This gives "recurring commission" for free but **without** "only with an eligible live subscription": nothing checks that the subscription is active; a customer's order is the only fact.
- A "live subscription" requirement could be added as (i) an order-ingestion gate (refuse commissionable credit when the subscription is not live) or (ii) a new measure source. The `profile` facts hook (`E/plan.ts:115`, `E/types.ts:223`) is the engine's existing extension point but is **disabled** end to end today.
- `pay.one_time` and `pay.fast_start` cover "first sale / first N days" bonuses (`E/primitives/one-time.ts`, `fast-start.ts`) but not "months 2..12".

### 1.7 Plan-version governance and two-person approval (compatibility with admin-controlled dynamic config)
Strict, multi-person, period-aligned. Strong for compliance, slow for "admin adds an offering and its commission without developers".
- Lifecycle `draft -> in_review -> approved -> scheduled -> active -> retired`: `M/0300_b3_plans.sql:59-60`; legal transitions enforced by trigger `plan_version_guard` (`:103-170`, runtime role `nmp_app` only: `:169-170` `WHEN (current_user = 'nmp_app')`).
- Permissions and step-up: submit `plan.edit` (`A/modules/pln/lifecycle.ts:177`), decision `plan.approve` + `requireStepUp()` (`:200`), schedule `plan.activate` + `requireStepUp()` (`:219`). Base role grants: `M/0304_b3_base_roles.sql` (Plan administrator edits; Compliance officer approves; Finance approver activates).
- SoD in the database: approval must be by someone who did not submit (`M/0300_b3_plans.sql:150-156`); activation approval by someone who is neither submitter nor the compliance approver (`:157-166`). API adds "contributors" (rule creators/editors/deleters, transition and golden authors) who may not approve or activate: `A/modules/pln/lifecycle.ts:34-51,206-211,227-232`. Minimum **three distinct people** to change a commission rate.
- Multi-market plans need an approver eligible over every market: `A/modules/cpl/sod.ts:17-35`.
- Content is frozen after draft (`M/0300_b3_plans.sql:127-132`), `compiled` + `content_hash = sha256(compiled)` (`:78-79`), rule/transition/golden writes only while draft (`:174-179,221-239`).
- Gates before schedule: effective time at a period start of every plan calendar (`A/modules/pln/lifecycle.ts:104-110`); not inside a committed period (`:111-116`); after previous version (`:117-121`); notice days setting `plan.activation_notice_days` (`:122-127`); filing status per market (`:128-132`, `M/0600_b6_plan_governance.sql:107-117`); crediting-event consistency (`:133,147-172`); a completed **simulation** of the exact content hash (`:134-135`, `M/0302_b3_functions.sql:62-67`); a **transition** for every state item of the previous version (`:136-137`); **golden datasets** must pass at submit and schedule (`:191-192,225-226`); guardrail decisions acknowledged or overridden (`:188-190`).
- Guardrail override SoD: override by the decision's approver prepared by the evaluator, and never by an author of a matched rule: `M/0300_b3_plans.sql:341-347`, `M/0306_b3_guardrail_author_sod.sql:25-63`.
- Run commit SoD: approval by neither preparer nor commit requester: `M/0301_b3_runs.sql:139-145`, `A/modules/comp/commit.ts:21-38,128-132`.
- Rule authoring is JSON `params` per kind, validated and compiled by the engine on every draft save (`A/modules/pln/content.ts:60-73`, `E/plan.ts:170-` `validateRule`), with a plain-language rendering (`E/plan.ts:722` `renderRule`; `A/modules/pln/content.ts:86-91`). Write routes need `If-Match` (`A/modules/pln/versions.ts:1-3,82-88`). A web editor exists under `apps/web/src/features/plans/`.
- `plan_rule.kind` is a **closed** SQL CHECK list (`M/0300_b3_plans.sql:196-201`); new rule kinds need a migration and an engine change.

Compatibility with "admin-controlled dynamic config":
- Admin-editable without developers: plan rules and rates (as data), SKU volumes (`product.manage`), settings.
- Not compatible as-is with "admin changes a commission policy immediately": any change is a new whole-plan version, reviewed by 2+ other people, effective only at a period boundary after notice, with a simulation and golden check. This is the compliance posture (BR-PLN-01..03, FR-PLN-007, D-B3-04) and is the right control for the new vision's "commission manipulation" safeguard. Per-offering policy changes would therefore each cost a full plan version unless the model separates a **per-offering rate table** (versioned, effective-dated, with its own lighter approval) from the plan structure. That separation does not exist today and is an ADR decision (section 5).
- X-14 "No workflow builder; fixed approval flows" (`engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:56`) means approval depth is code, not configuration.

### 1.8 Performance and scale limits
- Pure engine, S-1 streaming output (`E/run.ts:600-642`, chunks of `OUTPUT_CHUNK_LINES = 10_000` `:564`); `ENGINE_VERSION = '0.2.0'` (`E/pipeline.ts:13`).
- Target NFR-PERF-05: 2M positions in <= 60 min, <= 8 GB (`engineering/context/ARCHITECTURE.md:586`). **Not met at 2M**: `engineering/increments/B-MKT/HANDOFF.md:7` - "2M runs out of memory in every shape at both heaps; 1M at 4 GB heap, 1.5M at 7 GB (random shape)"; `engineering/increments/B6/HANDOFF.md:7` - COMP commit path measured end to end only at 100k (55.2 s, 837 MB). `packages/engine/results/s1-bench.json` has a mixture of older records; trust the HANDOFF statements (the JSON rows for 2M show seconds but carry no OOM flag: UNVERIFIED which build produced them).
- Snapshot builder loads **all** positions and relationships of the tenant (`A/modules/comp/snapshot.ts:249-286`, "Every position and relationship of the tenant"; sponsor chains cross markets) and all orders of the market period (`:174-185`); the full snapshot is stored gzipped per run (`M/0301_b3_runs.sql:5-22`), so storage grows with orders x runs.
- Simulations, parallel runs, replay and restatement still use non-streaming `run()` (`engineering/increments/B6/HANDOFF.md:7`).
- Run is a job with a 75-minute expiry (`A/modules/comp/runs.ts:28`); one run at a time per period and calendar (`M/0301_b3_runs.sql:84-85`, `A/modules/comp/runs.ts:73`).
- Late adjustment cost is a full replay of each original period (1.5).
- Fit for the new vision: a digital-product network with many small orders per period and a modest member count is well inside the measured range. A **per-sale real-time** requirement (thousands of events per minute, each wanting an immediate commission figure) is not what this architecture is built for; do not call `run()` per order on production data.

### 1.9 Guardrails (CPL) relevant to the integrity requirements
- `A/modules/cpl/guardrail-checks.ts:114-117` - only two checks exist: `enrolment_only_pay` (a bonus paid for enrolling without purchase or sales requirement; `:43-100`) and `starter_kit_volume` (personal volume that credits starter kits; `:102-112`). An unknown check name yields an **opaque warned match** routed to compliance review (`:120-127`).
- Evaluation per plan version against `guardrail_rule` rows of the plan markets' packs: `A/modules/cpl/guardrails.ts:32-55`; insert-only decisions (`M/0300_b3_plans.sql:279-313`). Outcomes `blocked | warned | reported` (`M/0101_b1_launch.sql:136-150`). Guardrail rule rows are platform tables written by migrations only (`M/0101_b1_launch.sql:134-135`); **no production rule rows ship** (only E2E fixtures `apps/api/src/seed.ts:198-206`; DEC-14).
- Research says a Bangladesh single-level pack would "block multi-level overrides at configuration" using the existing guardrail model (`research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:78-80`). **That check does not exist in the catalogue** (only the two above); a `single_level_only` predicate would be a new CPL check plus pack rule rows (COUNSEL-REQUIRED for the rule content).
- Self-purchase manipulation: the engine has `limit.max_share_from_purpose` (pass 7) over order purpose `resale|personal|unspecified|customer` (`E/types.ts:17,168`), and a position buying credits itself (`A/modules/ord/attribution.ts:66-70`). No explicit self-referral guard exists in plans or guardrails; it must be configured as a limit plus a CPL check. No duplicate-transaction or fake-sale detector in scope beyond order idempotency (`M/0203_b2_orders.sql:111`) and run-level exceptions (`A/modules/comp/review.ts`: `large_line`, `unreversed_event`, `sync_stale`).

### 1.10 Determinism and replay guarantees that must not be broken
- Engine purity, enforced by a static test over every `src` file: no float math, no `Date`, no randomness, no `Object.keys/values/entries` iteration, no `tenant` string, no imports except siblings and `node:crypto` (`packages/engine/test/static.test.ts:1-50`; `E/types.ts:1-10`). Any engine change must pass it.
- Money: `bigint` minor units, raw scale rational math, one rounding per line, largest-remainder splits (`E/money.ts`; `E/run.ts:116-169`, `E/primitives/caps.ts:1-9`).
- Hashes: `inputsHash` over the canonical RunInput with a compile-time exhaustive field list (`E/run.ts:438-464`, `rowOf` rows `:487-508`, `inputsHash` `:536-553`); `resultHash` over lines, tax lines, state rows and summaries (`E/pipeline.ts:171-180`, `E/run.ts:161-187`). A new input field must be hashed **only when present** so old inputs hash as before (precedent `E/run.ts:519-523`, withholding `threshold`).
- Replay: `E/replay.ts:12-18` compares `inputsHash` first, then `resultHash`; `A/modules/comp/lines.ts:133-145` replays with the **current engine code** over the stored snapshot (`A/modules/comp/snapshot.ts:427`) and the version's stored `compiled` plan (`A/modules/comp/snapshot.ts:37-49`, `A/modules/comp/inputs.ts:26-34`). `run.engine_version` is stored (`M/0301_b3_runs.sql:43`) but replay does not select an older engine: **every engine change must be byte-identical for all stored committed inputs**, as B6/B-MKT did ("byte-identical" goldens, `packages/engine/results/s1-bench.json`, `engineering/increments/B6/HANDOFF.md`).
- Snapshot immutability: `run_snapshot` insert-only with sha256 guard (`M/0301_b3_runs.sql:21-32`); replay survives personal-data erasure (`A/modules/comp/erasure-replay.test.ts:1-10`, TS-28).
- Append-only history: `result_line`, `qualification_state`, `adjustment_origin` (consume-once), `plan_version` (no delete), `guardrail_decision` (`M/0301_b3_runs.sql:442-443,465-466,391-408`; `M/0300_b3_plans.sql:115-117,312-313`). Closed periods never change and refuse new postings (`M/0601_b6_period_close.sql:56-107,149-151`).
- Run input is frozen at `running`; commit re-checks staleness: newer run, plan version change, settings change, late items, origins consumed, withholding changed, receivables moved (`A/modules/comp/commit.ts:40-111`).
- Engine test base: 346 engine tests, 150 comp tests, 58 pln tests, full suite 5,241 passing at B6 (`engineering/increments/B6/HANDOFF.md:11`); fixtures `packages/engine/test/fixtures/*.json` (TS-01..TS-38, G-E2E-01).

## 2. What works (verified by code and tests)
- Complete batch pipeline with 11 payout/limit primitives, ranks with grace and carry, caps, withholding netting, control totals and invariants (`E/pipeline.ts:17-31`, `E/run.ts:200-330`).
- Order-line-level attribution and clawback of refunds/chargebacks/cancellations, also for committed periods (`A/modules/comp/late.ts`; `E/primitives/volume.ts:83-117`).
- Idempotent order ingestion and run requests (`Run-Request-Id`, `A/modules/comp/runs.ts:70-80`; order natural key `M/0203_b2_orders.sql:111`).
- Plan governance: versioning, 3-person SoD, golden datasets, simulations, filing/notice records, effective-dating at period boundaries (1.7).
- Transparency: statements derived from committed lines, member explanation from the stored compact trace with other members' identities removed (`A/modules/comp/explanation.ts:1-8`), plan rendered in plain language (`E/plan.ts:722`).
- Obligation ledger with balanced journal entries, idempotency keys, receivables, and period close with GL export (`M/0404_b4_functions.sql:113-171`, `M/0601_b6_period_close.sql`).
- Scale: 1M positions in the engine on a 4 GB heap, deterministic across shuffled input (`engineering/increments/B-MKT/HANDOFF.md:7`; `packages/engine/results/s1-bench.json`).

## 3. What is incomplete or missing relative to the new vision

| Need | Status | Evidence |
|---|---|---|
| Per-transaction commission record with selling member, referrer, customer, offering, rule, commission, status, reference | Missing (one line per payee per rule per run; no order/offering columns) | `M/0301_b3_runs.sql:411-429`; `E/primitives/unilevel.ts:145-198` |
| Real-time / immediate commission on sale | Missing | 1.3 |
| Line-level pending/approved/paid/reversed/cancelled | Missing (run/ledger states only) | 1.4 |
| Per-offering commission policy | Indirect only (per-SKU named volumes + per-volume plan rules) | 1.2 |
| Category-based policy | Blocked at validation and snapshot | `E/plan.ts:125`; `A/modules/comp/snapshot.ts:208` |
| Subscription entity, renewal, expiry, dunning, upgrade/downgrade | Missing | 1.6; `A/modules/ord/event-ingest.ts:140-141` |
| "Recurring commission only with valid policy AND live subscription" | Missing | 1.6 |
| Service quotation to paid sale, milestone/retainer commissions | Missing (item class `service` exists as a label only) | `M/0203_b2_orders.sql:11` |
| Campaign incentives with start/end | Missing (only plan versions at period boundaries) | `E/types.ts:142-161`; `A/modules/pln/lifecycle.ts:104-110` |
| Referrer vs seller distinction on one sale | Partly: one `creditPositionId` per order; upline via trees | `E/types.ts:259`; `A/modules/ord/attribution.ts:65-79` |
| Participant profile facts (e.g. "active subscriber", "KYC passed") as qualification inputs | Disabled | `E/plan.ts:115`; `A/modules/comp/snapshot.ts:297` |
| `sourceKind` values for subscription / service / digital product | Closed enum | `E/types.ts:20`; `E/plan.ts:119`; `M/0301_b3_runs.sql:420,480`; `M/0301_b3_runs.sql:366-367` |
| Tax on lines | Not in order lines: `taxMinor: 0n` | `A/modules/comp/snapshot.ts:211-212` |
| Single-level-only / anti-pyramid / self-referral guardrail checks | Missing from the catalogue (only 2 checks) | `A/modules/cpl/guardrail-checks.ts:114-117` |
| 2M-position scale | Not met | `engineering/increments/B-MKT/HANDOFF.md:7` |
| Automatic scheduled runs | Missing; manual request + manual commit | `A/modules/comp/runs.ts:70`; `A/modules/comp/commit.ts:114` |

## 4. Reusable assets for the Digital Product & Services model
- Whole engine as the **settlement of record**: pass pipeline, `pay.retail_margin` for direct sale commission, `pay.percent_by_level`/`pay.override` for referral/team commissions, `pay.percent_of_measure` + ladders for performance bonus, `pay.pool`/`pay.flat`/`pay.one_time`/`pay.fast_start` for incentives, `limit.*` and `cap` for commission expense control.
- `product_volume_map` as the offering-to-commission-basis table (effective-dated, audited, `product.manage`). Extend rather than replace.
- Order ingestion with idempotency, held-order queue for unknown SKU, attribution by `link | code | servicing | buyer`, refund/chargeback/cancel events (`A/ord`).
- Adjustment origins, late-transaction replay and restatement cases for refund clawback and corrections (`A/modules/comp/late.ts`, `restatement.ts`).
- Plan governance (versions, SoD, goldens, simulation, notice, filing) as the integrity backbone for "admin-controlled policy" and "commission manipulation" safeguards.
- Obligation ledger and payout pipeline (`M/0400-0402`, `A/modules/led`, `pay`) for wallet-like views (available vs pending) **without** holding funds, subject to ADR on X-03.
- Statement and explanation templates for "transparent breakdown for members" (`A/modules/comp/explanation.ts`, `statements.ts`, `messages.ts` for i18n).
- Replay and golden datasets as the regression harness for every new offering rule (`A/modules/pln/goldens.ts`, `packages/engine/test/fixtures`).
- Guardrail framework (decisions, acknowledgements, overrides, evidence documents, SoD) as the home for new anti-fraud/compliance checks.
- Engine extension points already designed in: `measure.derived` expressions (`E/expression.ts`), `profile` facts, `categories`, `points_factor` (`E/plan.ts:21-26`).

## 5. CONFLICTS needing a superseding ADR (not silently resolved)

| ID | New vision | Existing position | Severity |
|---|---|---|---|
| C1 | Real-time per-sale commission with status per transaction | Engine is period-batch; commission is a run-level result; members see committed periods only (`A/modules/comp/statements.ts:1-8`; E-ADR on batch runs, `M/0301_b3_runs.sql:84-85`) | high |
| C2 | Per-offering configurable policy with admin changes and no developer | Policy changes are whole-plan versions needing 3 people, period-boundary effective date, notice, simulation, goldens (1.7); X-11/DEC-14 also forbids hard-coded rates (consistent) and X-14 forbids a workflow builder | high |
| C3 | Wallet: available balance, pending commissions, withdrawals | X-03 "No wallets, stored value, e-pins, crypto; never hold participant funds. Use 'earnings balance owed by the tenant', derived from the ledger" (`engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:45`); K-7 notes DEC-03 is "Provisional (counsel Q-2)" (`:392`). The ledger already gives owed balances; a **member-initiated withdrawal** flow does not exist (payouts are tenant-initiated batches, `A/modules/pay/batches.ts`). | high |
| C4 | Members refer **customers** who buy digital products; customer purchase workflow | X-13 no native storefront/LMS/CRM pipelines; X-16 no customer accounts; this subsystem only consumes orders sent by an external system | high |
| C5 | Commission on referral network ("team commission") in Bangladesh | X-20 / DEC-20: do not sell to Bangladeshi MLM operators, no Bangladesh MLM pack, single-level affiliate pack only after counsel (AQ-13); research 70 lines 15-18, 38 (`research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md`). The engine's multi-level primitives (`percent_by_level`, `override`, `generations`, `matching`) are exactly what that research would block. COUNSEL-REQUIRED | high |
| C6 | "Recruitment alone is not product revenue", no recruitment-only commission | Consistent with BR-GRD-01 and `enrolment_only_pay` (blocked in fixture); X-17 "no recruiting tools". The new vision's member registration/network growth features need to stay on the right side of this guardrail | medium |
| C7 | Recurring subscription commission | No subscription model; `renewal_failed` explicitly unsupported (`A/modules/ord/event-ingest.ts:140-141`) | high |
| C8 | Service commissions (quotation, retainer, milestone) | Item class `service` is a label; no quotation/service order object; engine pays on volume per order line at credit time (`E/primitives/volume.ts:119-138`) | medium |
| C9 | Incentive/campaign wording ("performance bonus, campaign incentives") vs X-01 no income projections / X-02 earnings only from real payouts | Dashboards must show real committed lines; any "potential earnings" widget is refused (`DECISIONS_AND_OPEN_QUESTIONS.md:43-44`) | medium |
| C10 | No guaranteed-income claims, transparent earnings disclosure | Aligned (X-01, X-02, X-21); CPL disclosure features (FR-CPL-009) are V1 | low |
| C11 | Admin may need to change commission quickly | `plan.activation_notice_days` and period-boundary rule are legal-notice controls (BR-PLN-03, filing); shortening them is a compliance decision, COUNSEL-REQUIRED | medium |

## 6. Backward-compatibility hazards
Existing members, relationships, balances and transaction histories must survive; the following can break them if the subsystem is extended carelessly.
1. **Replay uses current engine code on stored inputs** (1.10). Any change to a pass, rounding path, hash field list or `RunInput` shape that alters output for an old snapshot makes `POST /v1/runs/:id/replay` return `result_differs` and breaks late-adjustment replays (`A/modules/comp/late.ts:175-186`) of committed periods. Add behaviour behind plan data or new rule kinds only; keep the "write only when present" hashing pattern (`E/run.ts:519`); extend the byte-identical golden set before merging.
2. **Closed SQL enums.** `plan_rule.kind` (`M/0300_b3_plans.sql:196-201`), `source_kind` on `result_line`, `sim_result_line`, `adjustment_origin` (`M/0301_b3_runs.sql:366,420,480`), `item_class` (`M/0203_b2_orders.sql:11,127`), ledger account/event types (`M/0400_b4_ledger.sql:9,43`). Widening a CHECK is safe for old rows; **renaming or tightening is not**. The migrations rule applies: migrations are forward-only and the DB layer refuses a migration "changed after it was applied" (`engineering/increments/B6/HANDOFF.md:10`); do not edit 0300-0601 in place.
3. **Append-only financial tables.** `result_line`, `qualification_state`, `journal_entry`/`posting`, `adjustment_origin` (consume once), `plan_version` (no delete) reject UPDATE/DELETE (`M/0301_b3_runs.sql:442,465`, `M/0300_b3_plans.sql:115-117`). Historical commission cannot be re-labelled with the new statuses; add a **projection/status table keyed to result lines** rather than columns on them.
4. **Qualification state and one-time flags** carry across plan versions through mandatory transition rules (`E/primitives/transition.ts:1-40`, `A/modules/pln/lifecycle.ts:136-137`); changing a ladder or `onceKey` without declared transitions blocks scheduling. New offering-specific ladders must declare `carry/map/reset`.
5. **One run per period per calendar, committed once**; a plan version applies to a whole calendar from a period start (`M/0302_b3_functions.sql:7-15`; `M/0301_b3_runs.sql:84`). Switching the platform to a new plan mid-flight needs a version effective at a period boundary, with `committed`/`paid`/`closed` periods untouched (`A/modules/pln/lifecycle.ts:111-116`).
6. **Order crediting event** is a plan-version field (`paid | fulfilled`) and cannot differ between plans for one market over overlapping instants (`A/modules/pln/lifecycle.ts:147-172`); digital-product activation timing (paid vs access granted) must be decided accordingly.
7. **Order-to-calendar coupling**: all market orders in the period are calculated by each plan on that market (1.2). Introducing a second plan/calendar for "digital offerings" in the same market risks double commission on legacy orders. Use SKU-level volumes inside the one plan, or a separate market, not a parallel calendar.
8. **Genealogy snapshot loads the whole tenant tree** (`A/modules/comp/snapshot.ts:249-286`); importing a large new referral network is a scale and period-timing event, and relationships are bitemporal and append-only (X-24).
9. **Ledger balances are obligations, not funds**; a wallet balance view must be derived from `payee_payable`, `clawback_receivable` and payout states (`M/0400_b4_ledger.sql:9-17`) without a second balance table that could diverge (X-03; K-7).
10. **Period close** freezes ledger posting for a period (`M/0601_b6_period_close.sql:56-107,149-151`); new real-time commission events must attribute to the newest committed/paid period (`M/0601_b6_period_close.sql:185-192` `led_attribution_period`) and handle `PERIOD_CLOSED` refusals.
11. **Guardrail rows are platform data written by migrations** (`M/0101_b1_launch.sql:134-135`); new checks need a CPL code change and pack rows, and an evaluation is re-run on every draft save and submit (`A/modules/pln/lifecycle.ts:188`), so a new check can suddenly block existing plan versions' successors. Introduce as `warned` first.
12. **Earlier migrations were edited in place before shipping** (`engineering/increments/B6/HANDOFF.md:10`: nmp_dev and nmp_e2e need a reset); production databases must be migrated only forward from a backup, per the constraints.
13. **Tenant-specific code is forbidden in the engine** (`packages/engine/test/static.test.ts:19`, BR-PLN-05); the digital-products business must be expressed as plan data, never as `if` branches.
14. **Personal data erasure** must keep replay valid (`A/modules/comp/erasure-replay.test.ts`); new commission-event tables holding customer identity must follow the same erase-lock pattern (PRV).

## 7. Proposed configurable policy items (PROPOSED DEFAULT only; require business confirmation; stored as plan/settings data, not code)
No numeric rates, thresholds or windows are proposed here; the engine ships none (DEC-14, X-11).
| Item | Proposal | Where stored |
|---|---|---|
| Commission basis per offering | One named volume per offering family (e.g. `saas_bv`, `service_bv`); one measure and one bonus rule per family; rate values chosen by the business | `product_volume_map.volumes` + plan rules |
| Commissionable events | Only fully paid orders/renewals; never signup or free trial; renewal credited only while subscription is live | order ingestion gate + `orders.crediting_event` |
| Refund/cancellation window | Window length and whether clawback applies to already-paid commission: business and counsel decision | new setting; clawback via existing adjustments |
| Self-purchase and self-referral | Use `limit.max_share_from_purpose` on `personal`, and add a CPL check; limit value = business decision | plan rule + guardrail row (Warned first) |
| Recruitment-only pay | Keep `enrolment_only_pay` as Blocked, non-overridable | guardrail row per pack |
| Single-level programme for markets that require it | New CPL check `single_level_only`; COUNSEL-REQUIRED (research 70 AQ-BD-01) | guardrail row per pack |
| Minimum approval depth for commission-rate changes | Keep current 3-person flow for plan structure; any lighter flow for per-offering rate tables is an ADR | ADR + new approval keys |
| Recurring commission duration | Number of renewals or months paid: business decision | plan rule (new kind) |
| Provisional (pre-commit) commission display | Show as "pending, not yet payable"; computed from committed rules only; no projection | read model, ADR for X-01 |
| Run cadence | Weekly vs monthly per market; automatic request, human commit | calendar + new schedule setting |

## 8. Key files
See the structured `key_files` list returned with this audit; the main ones are `packages/engine/src/{types,pipeline,run,plan}.ts`, `packages/engine/src/primitives/*`, `apps/api/src/modules/pln/{lifecycle,plans,versions,content}.ts`, `apps/api/src/modules/comp/{runs,commit,snapshot,late,statements}.ts`, `apps/api/src/modules/cpl/{guardrails,guardrail-checks,sod}.ts`, migrations 0300-0306, 0600, 0601, 0203, 0400, 0402, 0404.
