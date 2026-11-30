# Audit 02: commission engine and compliance packages

Audit date 2026-11-30. Branch `claude/great-maxwell-qfh04p`. Read-only audit; nothing outside this file was changed.
Scope: `packages/engine`, `packages/compliance`, `engineering/context/ENGINE_GENEALOGY.md`, `engineering/context/MONEY.md`, `product-documentation/04-system-design/07_COMPENSATION_ENGINE_DESIGN.md`, and the API modules that drive the engine (`apps/api/src/modules/{comp,pln,ord,cpl,led}`) because the engine cannot be judged without its orchestrator.
Conventions: paths are repo-relative. "UNVERIFIED" = not confirmed from code or a document in this repo. Business rules proposed here are labelled "PROPOSED DEFAULT (configurable)". Legal points are labelled "NEEDS COUNSEL".
Test status caveat: `node_modules` is absent in this checkout, so no test was run for this audit. Test counts below are grep counts; pass/fail figures are the repo's own records (`engineering/MASTER_PROJECT_MEMORY.md`).

---

## 1 Purpose and maturity

**What it is.** A pure, deterministic, period-batch compensation engine plus its orchestration. Contract (`ENGINE_GENEALOGY.md` §6.1, `packages/engine/src/types.ts` header): `Run = f(snapshot, plan version, settings version, market pack, engine version)`; no clock, no randomness, no I/O. `ENGINE_VERSION = '0.2.0'` (`packages/engine/src/pipeline.ts:13`).

**What it is built for.** Multi-level direct-selling plans (sponsor/placement trees, ranks, volumes, caps, pools). It computes ALL payees of ONE calendar period in one run, after the period's cut-off. It is not an event/transaction commission calculator.

**Compliance package.** `packages/compliance` computes indicator reports R1-R5 (customer share, personal-use share, payout mix, activity/late orders, earnings distribution) over imported or native facts. It is an analytics overlay (MVP-A), not a rule gate. Plan-time guardrails live in `apps/api/src/modules/cpl/guardrail-checks.ts`, not in the package.

| Item | Maturity | Evidence |
|---|---|---|
| Engine passes 0-12, 11 payout primitives, rank/ladders, caps, pools, expressions, transitions, replay, incremental stream | Built and tested (engine 0.2.0) | `packages/engine/src/*`, `test/**` |
| Plan lifecycle (draft → in_review → approved → scheduled → active → retired), goldens, simulation, guardrails | Built (B3, B6) | `apps/api/src/modules/pln/*`; `MASTER_PROJECT_MEMORY.md` B3/B6 |
| Run → review → commit → ledger posting; late/refund adjustments; restatement | Built (B3, B4) | `apps/api/src/modules/comp/*` |
| Scale | NOT met: AC-S1-2 (2M positions). 1M passes at 4 GB heap; 1.5M passes at 7 GB (random shape); 2M OOM at 4 GB and 7 GB in all four shapes | `packages/engine/results/s1-bench.json` (`BMKT.verdict`) |
| Compliance R1-R5 | Built, golden vs Python prototype | `packages/compliance/test/golden.test.ts` |
| Subscriptions, per-transaction commission, product catalogue, binary pairing, banked points | ABSENT (see §7) | grep: no `subscription` table; `src` has no pairing |

Overall: mature for the use case it was built for (batch, tree-based, audited). Not shaped for per-offering, per-transaction, subscription-aware commissioning; that is an extension, not a re-use as is.

---

## 2 Inventory

### 2.1 Engine package `packages/engine/src` (4,494 lines)
| File | Role |
|---|---|
| `types.ts` (491) | All contracts: `PlanVersion`, `MeasureRule`, `Requirement`, `BonusRule`, `CapRule`, `Snapshot`, `Order`, `OrderEvent`, `AdjustmentOrigin`, `ResultLine`, `Trace`, `RunOutput` |
| `pipeline.ts` | `PASS_ORDER` (13 passes), `PassOutputs`, `RELEASE_AFTER` (S-1 memory release), `BONUS_PASS`, `RESULT_HASH` doc, `TRACE_SOURCE_LIMIT = 16` |
| `run.ts` (667) | `buildContext`, passes 9-12, `run`, `runIncremental` (generator, `OUTPUT_CHUNK_LINES = 10_000`), `inputsHash` |
| `plan.ts` (726) | `RULE_KINDS`, per-kind param schemas (`PARAMS`), `validateRule`, `validatePlan`, `compilePlan`, `renderRule` (plain-language), `STRUCTURAL_KINDS` |
| `expression.ts` | Tier-2 typed JSON-AST expressions; `EXPRESSION_MAX_NODES = 64`, `EXPRESSION_MAX_DEPTH = 16` |
| `money.ts` | bigint-only money; `RATE_DECIMALS = 6`, `RAW_SCALE = 10^12`, `roundRaw` (half_up, half_even), `largestRemainder`, `assertInt64` |
| `tree.ts` | `buildTree` with the bitemporal as-of predicate, `compareId`, `positionOrder`, `evaluationInstant` |
| `replay.ts` | `replay(input, committed)`: inputs hash first, then result hash |
| `explain.ts`, `compact.ts`, `json.ts`, `errors.ts` | trace to statement text; shared frozen sub-objects (S-1); canonical JSON (`stringifyEngineJson`); `EngineError` |
| `primitives/` | `retail`, `unilevel` (also shared payout helpers), `generations`, `percent-of-measure`, `differential`, `override`, `fast-start`, `one-time` (flat + one_time), `matching`, `pools`, `caps` (constraints + caps), `rank` (ladders, windows, grace, carry, counters), `volume` (pass 1-2), `transition` |

Plan rule kinds (`plan.ts` RULE_KINDS, mirrored in the `plan_rule.kind` CHECK, `packages/db/migrations/0300_b3_plans.sql:191`): `volume.personal`, `volume.group`, `volume.enrolled_group`, `count.customers`, `count.enrolled`, `measure.derived`, `ladder`, `pay.retail_margin`, `pay.percent_by_level`, `pay.generations`, `pay.percent_of_measure`, `pay.differential`, `pay.override`, `pay.matching`, `pay.fast_start`, `pay.flat`, `pay.one_time`, `pay.pool`, `limit.max_per_period`, `limit.max_share_from_purpose`, `cap`, `carry`, `counter`, `points_factor`, `customer_roll_up`, plus structural `genealogy.reparent_on_termination|change_window|positions_limit`. A new kind needs engine code AND a migration (CHECK constraints on `plan_rule.kind` and `pass`).

### 2.2 Compliance package `packages/compliance/src` (858 lines)
`index.ts` `computeReports(facts, config, options)`; `r1.ts` customer share of net sales; `r2.ts` personal-use share of downline-volume pay + payee flag; `r3.ts` payout source mix (month, year); `r4.ts` active distributors and late threshold-crossing orders; `r5.ts` yearly earnings distribution (median, p75, p90, p99, bands); `context.ts`, `figure.ts`, `percent.ts`, `stats.ts`, `validate.ts`, `types.ts` (`ParticipantFact`, `OrderFact`, `PayoutLineFact`, `ComplianceConfig`). Every threshold is a tenant setting with no default (`types.ts` `ComplianceConfig`, E-ADR-11).

### 2.3 Tables (migrations in `packages/db/migrations`)
| Area | Tables | Migration |
|---|---|---|
| Plans | `plan`, `plan_market`, `plan_calendar` (UNIQUE tenant+calendar: one plan per calendar), `plan_version`, `plan_rule`, `plan_transition`, `guardrail_decision` | 0300 |
| Plan governance | `plan_version_filing` | 0600 |
| Calendar | `calendar` (cadence only `weekly`/`monthly`), `period` (6 states) | 0100 |
| Runs | `run_snapshot`, `run`, `simulation`, `golden_dataset`, `restatement`, `adjustment_origin`, `result_line`, `qualification_state`, `sim_result_line` | 0301 |
| Run settlement | `run_settlement` | 0401 |
| Orders | `product_volume_map`, `inbound_event`, `sales_order`, `order_line`, `order_event`, `late_transaction`, `customer_servicing` | 0203, 0202 |
| Ledger | `ledger_account`, `journal_entry`, `posting`, `gl_account_map`, `journal_export` | 0400 |
| Payout | `payout_batch`, `payout_batch_line`, `payout_instruction`, `payout_exception`, `payout_hold` | 0402 |
| Compliance | `cpl_fact_participant`, `cpl_fact_order`, `cpl_fact_payout_line`, `compliance_report_snapshot`, `compliance_figure`, `guardrail_rule`, `tax_rule`, `pack_rule` | 0004, 0101, 0700 |

There is NO product, service, catalogue, customer-account or subscription table. A "product" exists only as a `sku` row in `product_volume_map` (columns `sku`, `item_class IN ('product','starter_kit','service','shipping','fee')`, `volumes jsonb`, effective-dated, 0203:6).

### 2.4 Routes (apps/api, `/v1`) and permissions
| Route | Permission | File |
|---|---|---|
| `GET/POST /plans`, `POST /plans/:id/versions` | `plan.read`, `plan.edit` | `modules/pln/plans.ts:64-124` |
| `PUT/DELETE /plans/:id/versions/:v/rules/:ruleKey`, `PUT/DELETE .../transitions/:stateItem`, `GET .../diff`, `POST .../guardrails/evaluate` | `plan.edit` / `plan.read` | `modules/pln/versions.ts` |
| `POST .../submit` (`plan.edit`), `.../decision` (`plan.approve` + step-up), `.../schedule` (`plan.activate` + step-up), `.../filings` (`plan.approve` + step-up), golden CRUD + `.../golden-datasets/run` (`plan.simulate`) | | `pln/lifecycle.ts`, `governance.ts`, `goldens.ts` |
| `GET /periods`, `GET /periods/:id`, `POST /periods/:id/runs` | `period.read`, `run.execute` | `modules/comp/routes.ts:71-95` |
| `GET /runs/:id`, `/review`, `/transitions`, `/lines` | `run.review` | `comp/routes.ts:95-114` |
| `POST /runs/:id/request-commit` (`run.execute`), `/commit` (`run.commit` + step-up), `/replay` (`run.execute`) | | `comp/routes.ts:124-142` |
| `GET /result-lines/:id/trace` | `trace.read` | `comp/routes.ts:149` |
| `POST/GET /simulations`, `GET /simulations/:id/payees` | `plan.simulate` | `comp/routes.ts:172-192` |
| `GET /restatements/:id`, `/lines` | `case.restatement.read` (request/approve via CAS: `restatement.request|approve`) | `comp/routes.ts:206`, `comp/restatement.ts` |
| `POST /orders`, `/order-events` (API key `orders:write`), `GET/POST /product-volumes` (`product.manage`), `GET/POST /late-transactions...` (`late.manage`) | | `modules/ord/routes*.ts` |
| `GET /periods/:id/close-check`, `POST .../close` | `period.read`, `period.close` | `comp/close.ts:85-91` |
| Portal `GET /me/statements...`, `/me/statement-lines/:id/explanation`, `/me/rank`, `/me/disputes` | portal realm | `comp/portal-routes.ts` |
| `POST/GET /compliance/snapshots`, `.../figures/:figure/rows`, `GET /guardrail-decisions`, `POST .../override` (`override.approve`) | | `modules/cpl/routes.ts`, `guardrail-routes.ts` |
| Ledger reads/exports | `ledger.read`, `ledger.export` | `modules/led/routes.ts` |

### 2.5 Jobs (pg-boss) and screens
Jobs: `comp.run.calculate` (expiry forced to 75 min, `comp/runs.ts:25`), `comp.simulation.run`, `pln.versions.activate`, `cpl.compute-snapshot`, `comp.disputes.overdue`, `cpl.grievances.escalate`.
Screens (web `apps/web/src/app/(staff)`): `plans/`, `plans/[id]/versions/[v]` (+ `caps`, `change`, `simulations/[simId]`), `periods/`, `periods/[id]/runs/[runId]/review`, `periods/late`, `compliance/*` (snapshots, guardrails, mappings), `ledger`. Portal statements/rank in route group `(portal)`.

---

## 3 How it works (real flows)

### 3.1 Plan and rule configuration
1. A tenant has `plan` rows; each has `plan_market` (markets) and `plan_calendar` (calendars). A calendar belongs to at most ONE plan (`UNIQUE (tenant_id, calendar_id)`, 0300:32-39).
2. A `plan_version` starts as an empty draft. Rules are `plan_rule` rows: `rule_key`, `kind`, `params jsonb` (the engine object minus key/kind), `reversal_policy` (bonus rows only), `calendar_id`, `ordinal`. Rows are editable only while the version is draft (`plan_rule_guard`, 0300:221).
3. `PUT .../rules/:ruleKey` runs `validateRule(kind, params)` (strict: unknown fields rejected `FIELD_UNKNOWN`; decimals max 6 places; money as decimal strings of minor units) and `validatePlan` (references exist, no dependency cycles, calendar scope, cap/pool checks). Two kinds are deliberately refused: `requirement.kind = 'profile'` returns `PROFILE_FACTS_UNAVAILABLE`, and `items.categories` non-null returns `CATEGORIES_UNAVAILABLE` (`plan.ts:115, 125`; `comp/snapshot.ts:208` sets `category: ''`).
4. Guardrails evaluate on save (`POST .../guardrails/evaluate`); a blocked rule refuses, a warned rule needs acknowledgement (`guardrail_decision`). Only two predicates exist: `enrolment_only_pay` and `starter_kit_volume` (`cpl/guardrail-checks.ts:114`).
5. Goldens (`golden_dataset`) must reproduce exactly (BR-PLN-06); a simulation on a full historical period is required (BR-PLN-02); transitions must be declared for every state item (FR-PLN-008).
6. Submit (`plan.edit`) → approve (`plan.approve`, step-up, not the preparer) → schedule (`plan.activate`, step-up, effective_from at a period boundary, notice period/filing gates from settings and `plan_version_filing`). `compilePlan` stores one `PlanVersion` per calendar in `plan_version.compiled` with `content_hash = sha256(compiled)` (CHECK `plan_version_submitted`, 0300:54).
7. `plan_version_for_period(period)` picks the version by calendar and `effective_from <= period.starts_at` (`0302_b3_functions.sql:7`). One run = exactly one plan version (BR-CMP-01).

How one commission is configured, concretely (`types.ts` BonusRule): a bonus names its `measure` (a rule of kind `volume.*`), `sourceKind`, `reversalPolicy` (`order_line` | `restatement`), optional `eligibleIf` rank, and kind-specific params (`rate`; `levels[]`; `byRank.rates[]`; `tiers[]` with `perOrderCapMinor`; `amountMinor`). A measure names its `source` (`{from:'volume',name}` | `amount` | `amount_ex_tax`), `items.excludeItemClasses`, and `orders: own|customer|all`. All rates are Decimal strings; there is no shipped default (DEC-14, `types.ts` header).

### 3.2 Ingestion to period
1. `POST /v1/orders` (API key `orders:write`): `ord/order-ingest.ts` looks up each line's SKU in `product_volume_map` at the order instant (`:26-33`); an unknown SKU holds the order. Line `volumes` = per-unit map value × quantity (D-B2-17), fixed at ingestion (BR-VOL-01).
2. Attribution (link, code, servicing, buyer) by tenant precedence `orders.attribution_precedence` (no default; `ord/attribution.ts:17-21`). Buyer type and purpose are fixed on the order.
3. `period_id` is set by `market_period_at(market, credited_at)`, which returns NULL unless the market has exactly one calendar (`0205_b2_functions.sql:20-25`, comment "shortcut: single-calendar markets only"; same function reused in `0605_b6_migration_functions.sql:281`). UNVERIFIED whether any other path assigns periods in multi-calendar markets.
4. An order or event whose period is already committed becomes a `late_transaction` (`adjust` or `restatement`) (`0203_b2_orders.sql:219`).

### 3.3 Run, review, commit
1. `POST /periods/:id/runs` → `requestRun` (`comp/runs.ts`): preflight `assertRunnable` (`preflight.ts:74-90`: `BEFORE_CUTOFF`, `PRIOR_STATE_MISSING`, `SYNC_BEHIND`), run lock `lockRunKey`, plan version and settings version pinned, `run` row `queued`, period `calculating`, job enqueued. Same `Run-Request-Id` returns the same run.
2. Worker `calculateRun`: tx A `prepareRun` builds and stores the snapshot (`comp/snapshot.ts`: ALL positions and relationships of the tenant `genealogy()` `:253`, orders of the period, history, prior state, late/restatement/manual adjustment origins, receivables from `led_receivable_balances`, withholding instructions). Engine runs outside any transaction. Tx B `finishRun` writes lines, state rows and settlement chunk by chunk (`writeRunOutput`, `comp/results.ts`), sets `calculated`, discards an older calculated run.
3. Engine passes (`pipeline.ts` `PASS_ORDER`, SDD-07 order wins over FR-COMP-003, conflict C1): 0 transition, 1 line volumes, 2 position volumes, 3 qualification, 4 individual bonuses, 5 matching, 6 pools, 7 per-participant constraints, 8 caps, 9 adjustments, 10 rounding, 11 netting then withholding, 12 invariants/totals/hash. Inside a pass: plan array order (dependency order), payees by ascending position id.
4. Review (`GET /runs/:id/review`, `comp/review.ts`): exceptions (blocking: `sync_stale`, `large_line` if `runs.exception_thresholds` set; amount-only refunds without lines need a reviewer). `POST request-commit` then `POST commit` by a different user with step-up (`comp/commit.ts`): one transaction flips run/period, consumes origins, calls `led_post_run` (one balanced journal entry per run, key `run:<run_id>`, E-ADR-47), enqueues outbox `run.committed`.
5. Payout (`pay` module, sandbox/bank-file only), period `committed → paid → closed` (`comp/close.ts`, `period.close`).

### 3.4 Refund, cancellation, chargeback (the existing reversal path)
| Case | Mechanism | Evidence |
|---|---|---|
| Event in the SAME period as the order | Engine reduces line volumes in pass 1 by the reversed fraction (restocking-fee share per `settings.restockingFeeAffectsVolume`); no ledger effect | `primitives/volume.ts:100-150` |
| Event after the order's period is committed | `late_transaction`; for bonuses with `reversalPolicy = 'order_line'`, COMP replays the ORIGINAL period from its stored hash-verified input with `fullTraceFor` set to the credit position and all its ancestors, and derives a negative `adjustment_origin` (`origin_type = 'clawback'`) per paid line citing the order | `comp/late.ts:99-185` (E-ADR-43) |
| Bonus with `reversalPolicy = 'restatement'` | Restatement case: sandbox re-run of the period, diff per payee and rule, approved by a second person, becomes `adjustment_origin` rows consumed by the next run | `comp/restatement.ts` (D-B3-14) |
| Shortfall after clawback | Pass 11 nets origin lines against payable; remainder stays `clawback_receivable`; never a negative payable, never a bank debit (BR-REV-09) | `types.ts` `PayeeSettlement`; fixture `test/fixtures/ts11-netting.json` |
| Golden | TS-10: paid A 80.00, C 16.00; order-line clawback A -50.00, C 0.00 (leaves 30.00/16.00 vs true 15.00/3.00); restatement A -65.00, C -13.00 | `test/fixtures/ts10-refund.json` |
| `renewal_failed` | Refused: 422 `EVENT_TYPE_NOT_SUPPORTED` "Subscription events (renewal_failed) are not supported yet" | `ord/event-ingest.ts:140` |

Note: the `order_line` clawback = amount paid on that order's contribution, NOT the amount a restated plan would pay. Rank-dependent and matching bonuses are therefore under-reversed unless set to `restatement` (spec TS-10).

### 3.5 Determinism and money rules (verified in code)
- Money: bigint minor units only; `Raw = minor × 10^12`; rate parts per 10^6; rounding ONCE per payout line in pass 10 (`roundingPass`, `run.ts`); modes `half_up` (platform default), `half_even` (`money.ts:roundRaw`).
- Splits/pools/scaled caps: `largestRemainder` (ties by index = payee position id ascending) (`money.ts`).
- Overflow: `assertInt64` fails the run (FR-COMP-012).
- Static test TS-67 (`packages/engine/test/static.test.ts`) forbids float math, `Date`, `Math.random`, `Object.keys/values/entries`, `for..in`, the substring "tenant" (also inside strings), non-sibling imports (except `node:crypto`) in every `src/*.ts`. Compliance has an analogous static test (`packages/compliance/test/static.test.ts`).
- `RESULT_HASH` = sha256 over ordered lines, tax lines, state rows, volume summaries (spec in `pipeline.ts`); `inputsHash` over canonical input; replay compares inputs hash, then result hash (`replay.ts`). Hashes of 1M-position runs are equal across shuffled inputs (`results/s1-bench.json`, `deterministic: true`).

### 3.6 Compliance flow
Facts (`cpl_fact_*`, imported via IMP or, for release B, native) → `cpl.compute-snapshot` job → `computeReports` → `compliance_report_snapshot` + `compliance_figure` with drill-down rows (`cpl/compute.ts`, `figures.ts`, `drill.ts`). A figure whose threshold setting is unset is listed under `omitted`, never computed from a default.

---

## 4 Test coverage and known open bugs

### 4.1 Coverage
| Layer | Evidence | Count (grep, `test()/it()`; `test.each` counted once) |
|---|---|---|
| Engine unit/golden | `packages/engine/test/**` (money, tree, expression, plan, pipeline, static, payout goldens, qualification goldens, line/position volume, caps, run, state, findings, incremental) | 187 across 20 files |
| Engine fixtures (oracle values from `product-documentation/08-qa/verification/verify_calculations.py`, 55/55) | `test/fixtures/*.json`: TS-01, 02, 06, 07/08, 09, 10, 11, 12, 22, 38, 43/44, 04/05, G-E2E-01, largest-remainder | 14 files |
| Compliance | `packages/compliance/test/*` incl. golden vs Python prototype (`engineering/reference/phase_a/prototype`), edge cases, TS-31, static | 40 |
| API integration (real DB) | `apps/api/src/modules/comp/*.test.ts` (runs, commit, late, restatement, simulations, close, withholding, posting, trace, transitions), `pln/*.test.ts`, `ord/*.test.ts` | counts not taken |
| Recorded full run | 257 files, 5602 passed, 0 failed/skipped, typecheck clean (`MASTER_PROJECT_MEMORY.md`, B-MKT, 2026-11-20); NOT re-run in this audit | |

Not covered by tests (from `engineering/agent-memory/compensation/OPEN_ISSUES.md` and `MASTER_PROJECT_MEMORY.md`): TS-28 automated replay-after-erasure through a real payout batch; S-2 end to end and simulation at 1M+; amount-only refunds and `renewal_failed` volume reversal (explicit shortcut, `comp/snapshot.ts:220`); `order_line.tax` (no column, `amount_ex_tax = amount` shortcut, `snapshot.ts:211`); isolation/role-matrix cases for close-check/close/tax routes; binary pairing (TS-04 is a fixture of `state-primitives.json`, no primitive in `src`).

### 4.2 Known open items (all from repo records; none re-verified by running)
| ID | Item | Source |
|---|---|---|
| AC-S1-2 / TK-B6-14 | 2M positions not met; 1M at 4 GB; 1.5M at 7 GB. Needs traces at chunk exit + columnar input, or architect amends AC-S1-2/E-ADR-35 | `results/s1-bench.json`; `agent-memory/compensation/OPEN_ISSUES.md` |
| S-2 | 100k end to end 134.5 s / 917 MB (B4); 1M end to end and simulation/parallel run at 1M never run | `MASTER_PROJECT_MEMORY.md` B4, B-MKT |
| OPEN-ENG-01 | `limit.max_per_order` and banked points accrue/redeem deferred (E-ADR-44/45); cross-calendar state (BR-PER-01) not built; pass-10 "minimums" undefined | `BUG_REGISTER.md:113`; compensation OPEN_ISSUES |
| BUG-090/092/093/096/119 (LOW) | raw minor units / engine wording reach UI | `BUG_REGISTER.md` |
| BUG-131 (MEDIUM) | run review lacks "Withheld" summary row | `BUG_REGISTER.md:169` |
| TK-B6-20 / SEC re-reviews | security fixes SEC-B2..B6 in tree, not all re-reviewed or browser-checked | `MASTER_PROJECT_MEMORY.md` |
| Readings to confirm with product | demotion straight to qualified rank; leg rule on period window only; carry expiry whole-balance; compression "active" = earner && eligibleIf; withholding on gross - netted PROVISIONAL (tax adviser) | compensation OPEN_ISSUES |
| `market_period_at` | single-calendar shortcut still in force (see §3.2) | `0205_b2_functions.sql:19` |
| R5 constants | `BANDS` (0, 0.01-100, 100.01-1,000, ...) and `MINOR_PER_UNIT = 100n` hard-coded; "prototype's, OQ-A7" | `packages/compliance/src/r5.ts:27`, compensation OPEN_ISSUES T-A10 |

---

## 5 What works / what is incomplete

**Works (verified by reading code and fixtures).**
- Retail margin, unilevel with dynamic compression, generations, percent-of-measure by rank, differential, override, matching (generations, never on reversed bonus), fast start (tiers with per-order cap), flat and one-time (once-only key), pools (shares, rank_order, first_n), per-participant limits, company caps (proportional, priority, per_person, order-structure base), ladders with paid-as vs title, rolling windows, grace, carry, streak counters, transitions with report, points to currency with effective-dated factor, customer roll-up split, tier-2 expressions.
- Full audit chain per line: compact trace → statement explanation (`explain.ts`, `comp/explanation.ts`), full trace by replay, `replay()` hash check, simulation, golden datasets, restatement sandbox.
- Money integrity: bigint end to end, one rounding per line, largest remainder, exact control totals, `gross = net + withheld + netted` per payee (pass 11), balanced ledger entry per run, append-only `result_line` (trigger `result_line_no_mutation`, 0301).
- Concurrency/idempotency: run lock and `Run-Request-Id`; `adjustment_origin` consumed once; `UNIQUE (tenant_id, source_system, source_order_id)` on `sales_order`; `UNIQUE (tenant_id, source_system, source_event_id)` on `order_event`; `result_line_origin_once`.
- Governance: two-person plan activation and run commit with step-up (X-23).

**Incomplete or shortcut.**
- Product dimension is a SKU string only; no catalogue, no category (`CATEGORIES_UNAVAILABLE`), no participant profile facts (`PROFILE_FACTS_UNAVAILABLE`).
- Only `weekly`/`monthly` calendars; runs only after cut-off; no intra-period or provisional runs (V1, FR-COMP-011).
- Subscription events unsupported (see §3.4); `FR-ORD-006` is V1 (`TRACEABILITY.md:149`; `context/API.md` C-15).
- No per-commission status (Pending/Approved/Paid/Reversed/Cancelled): lifecycle is spread across `run.state`, `period.state`, `payout_instruction.state`, ledger entries (§7.2).
- Binary pairing (Could, OQ-13) absent; banked points and `limit.max_per_order` not built.
- Memory ceiling: whole tenant snapshot in one process (§9).
- Compliance R1-R5 have no product/service dimension and treat purpose/source kinds from a fixed enum (`types.ts`); native facts (`batch_id NULL`) are ignored by snapshots (compensation OPEN_ISSUES T-A11).

---

## 6 What the new business model can reuse unchanged

| Reusable | Why / how |
|---|---|
| Entire money layer: `money.ts`, integer minor units, rounding modes, largest remainder, `assertInt64`, TS-67 static guard | Digital products and services are money too; keep rules identical. Keep the static test extended to any new engine file |
| Pass pipeline, `runIncremental`, `inputsHash`/`resultHash`/`replay`, golden/simulation machinery | Any new primitive plugs in as another `PayoutFn` with a `BONUS_PASS` entry and golden fixtures |
| Direct sales commission = `pay.retail_margin` on a `volume.personal` measure with `orders: 'customer'` | Already credits the servicing/attributed position (`primitives/retail.ts`, `ord/attribution.ts`) |
| Team sales commission = `pay.percent_by_level`, `pay.generations`, `pay.override`, `pay.differential`, `pay.percent_of_measure` (all take `measure` + `tree`) | Reusable on any named measure, including per-product-class measures (§7.1) |
| Performance bonuses: `pay.flat`, `pay.one_time`, `pay.pool`, ladders, counters, carry, `pay.percent_of_measure` by rank | Rank-gated bonuses, streak bonuses, once-only awards |
| Caps and per-person limits (`cap`, `limit.*`) | Direct control of "commission expense as share of net sales" per offering group, with residue to breakage |
| Plan versioning, two-person activation, notice, filings, transitions, guardrail framework | Admin-controlled configuration with audit; guardrail catalogue can be extended with new predicates (`cpl/guardrail-checks.ts` `CHECKS`) |
| Run lifecycle, late-transaction and restatement flows, adjustment origins consumed once, receivables netting, no bank debit | Satisfies §7 "refunds, cancellations" for the batch cadence |
| Ledger (`led_post_run`), payouts (sandbox/bank file), tax lines, statements, explanation, disputes, replay-safe erasure | §12 financial records without a wallet |
| `product_volume_map` effective-dated SKU-to-volume mapping and ingestion idempotency | Catalogue linkage point: a new product service can publish SKUs and volumes here |
| Compliance package (pure, deterministic, drill-down, threshold-as-setting) | Keep R1-R5; add indicators (§7.3) |
| Orchestration contracts: `Snapshot`/`RunInput` shapes and the SQL contracts (`led_receivable_balances`, `plan_version_for_period`) | Stable boundary between data and engine |

---

## 7 Gaps against the master prompt

### 7.1 Per-offering commission policy (§7 "Critical", §3, §13)
| Requirement | Status | Detail |
|---|---|---|
| Different structure per product/service category (§7) | PARTIAL, by convention only | Engine has no product dimension in rules. Workable pattern: give each offering class its own named volume in `product_volume_map.volumes` (e.g. `saas_cv`, `service_cv`), one `volume.personal` measure per class (`source: {from:'volume', name}`), and one bonus rule per class/structure. Limits: every new class = new plan version through the full lifecycle (draft, simulation, goldens, two approvers, notice period, period-boundary start), not a catalogue edit; rule count grows linearly; `plan_rule.params` has no reference to SKU or category; `items.excludeItemClasses` can only exclude (`item_class 'service'` exists in the map but cannot be selected in a rule); `categories` refused |
| "Administrators can introduce new offerings without developer changes" (§3, §13) | PARTIAL | New SKU + volumes via `POST /product-volumes` needs no code. A new COMMISSION STRUCTURE for it needs a plan version (config, not code) if the pattern above suffices; a structure outside the 11 payout kinds needs engine code + migration (`plan_rule.kind` CHECK) |
| Rates per product with per-offering policy object (rate, eligibility, expiry, status) | NEEDS NEW PRIMITIVE and/or NEW SERVICE | See §7.2 |
| Multiple plans per market (one per offering) | RISK | `plan_calendar` allows one plan per calendar, and `market_period_at` returns NULL when a market has more than one calendar (`0205_b2_functions.sql:20-25`). Multi-plan via multi-calendar would leave orders without `period_id`: UNVERIFIED workaround. Caps and qualification do not span plans (BR-CMP-01) |

### 7.2 §7 commission type to engine primitive map
| §7 type | Verdict | Primitive / gap |
|---|---|---|
| Direct sales commission | EXISTS | `pay.retail_margin` (`rate` × measure; `eligibleIf` rank optional). Per-offering rate = one measure + one rule per rate. Flat fee per sale (fixed amount per order) NOT available: `pay.flat`/`pay.one_time` pay per period or once ever per position, not per order |
| Referral commission (member who referred a member or a customer) | PARTIAL | `pay.fast_start` pays up to N upline tiers (rate, per-order cap) on orders of a buyer within `buyerEnrolledWithinUs` of enrolment (`primitives/fast-start.ts`). Referral of a non-member customer's FIRST order only: no first-order flag; needs new primitive or order attribute |
| Team sales commission | EXISTS | `pay.percent_by_level`, `pay.generations`, `pay.override`, `pay.differential`, `pay.percent_of_measure` over `volume.group`/`volume.enrolled_group`; `pay.matching` on other payees' pass-4 lines. Depth/levels/rates are params |
| Recurring subscription commission | NEEDS NEW PRIMITIVE + NEW SERVICE | No subscription entity, no cycle number, no start/expiry, no link between a renewal order and its first order. `Order`/`OrderLine` (`types.ts`) carry no subscription fields. Eligibility "only while the customer's subscription is active" and "stop after N cycles / T months" are not expressible. `renewal_failed` refused (`ord/event-ingest.ts:140`). Engine cannot read a subscription status. Fast start's time window is about the buyer's enrolment, not a subscription. A SKU-naming hack (`sku-renewal` with its own volume name) can give a different rate to renewals but cannot expire or verify them |
| Service sales commission | PARTIAL | `item_class 'service'` and `source: {from:'amount'}` allow commission on a custom-quoted amount through a generic SKU. Missing: commission on delivered milestones (crediting event is only `paid` or `fulfilled`, CHECK in `plan_version.crediting_event`; "end of cooling-off" per D-R1 is not a value), quotation/project object, delivery assignment, commission on margin after delivery cost |
| Performance bonuses | EXISTS | `pay.flat`, `pay.one_time`, `pay.pool`, `pay.percent_of_measure` by rank, ladders/counters/carry. Targets are plan config (no shipped numbers, X-11) |
| Campaign incentives | NEEDS NEW PRIMITIVE | No rule-level effective window or per-order date filter: a rule applies for the whole version and a version starts at a period boundary. A time-boxed campaign today = new plan version then a revert version. Needs `activeBetween` on measures/bonuses or an order tag/campaign id on lines, plus guardrail review |
| Per-transaction record: seller, referrer, customer, product, amount, rules applied, amount, status, reference (§7) | NEEDS NEW SERVICE | `result_line` is per (payee position, rule) per period, not per order; the order list lives only in the trace (`orders` cited for `order_line` rules; for group/generation measures only in a full trace, `types.ts` `TraceSource`). No per-order, per-rule commission row exists |
| Statuses Pending, Approved, Paid, Reversed, Cancelled (§7) | NEEDS NEW SERVICE (read model) | Derivable but not stored: calculated run lines = Pending; committed = Approved/payable; `payout_instruction.state = settled` = Paid; clawback `adjustment_origin` lines = Reversed (original line is immutable by trigger); `discarded` run = Cancelled. A status projection per (order, rule, payee) must be added without mutating `result_line` |
| Refund/cancel/failed payment/expiry rules (§7) | PARTIAL | Refund/chargeback: yes (§3.4). Cancellation: `cancelled` event type reduces volume. Failed payment, subscription expiry: absent |
| No indefinite recurring without policy + eligible subscription (§7) | NEEDS NEW PRIMITIVE | Must be enforced as a rule parameter (max cycles/months, mandatory active-subscription predicate), plus a guardrail predicate that blocks a recurring rule without one |
| Transparent breakdown to members (§7) | PARTIAL | Statement explanation from the trace exists (`comp/explanation.ts`, portal route `/me/statement-lines/:id/explanation`, per-level aggregates only, X-01/visibility). Per-order breakdown for the member's own direct sales is available; downline sources reduced by policy |
| Dynamic admin-controlled configuration (§7) | EXISTS for tier-1 | UI `plans/[id]/versions/[v]`; strict schemas; plain-language `renderRule` |

### 7.3 Other master-prompt requirements touching this area
| § | Requirement | Status |
|---|---|---|
| §7/§18 | Real-time commission per transaction ("commission calculated" in Journey 2) | ABSENT. See §9.2 for what it needs |
| §12 | Pending commissions, lifetime earnings, refund adjustments | PARTIAL: ledger/statements have payable, in transit, receivable; "pending commission" before a run commits exists only inside an uncommitted run |
| §15 | Fake sales, self-referral, duplicate transactions, artificial subscription activity, recruitment-only structures | PARTIAL. Duplicate transactions: yes (natural keys). Recruitment-only pay: guardrail `enrolment_only_pay` and `starter_kit_volume` only. Self-referral manipulation, fake/artificial subscription activity, circular referral: no predicate, no engine input (needs order-level fraud signals owned by another service; engine only consumes `purpose` and buyer type). R2 flags personal-use share (setting, no default) |
| §15 | No guaranteed income claims | Not an engine concern; R5 distribution is analytic, X-01/X-02 apply to any UI use |
| §15 | Bangladesh law review | NEEDS COUNSEL; see §8 (X-20/DEC-20) |
| §9 | Team sales/commissions, active vs inactive | Data available: `volumeSummaries` and `qualification_state.measures` per position per run; no live "active vs inactive" query outside runs |
| §13 | MRR, ARR, renewals, retention, refund rate, commission expense, referral conversions | ABSENT in this area: engine/compliance have no subscription or revenue-recognition data; commission expense is derivable from `commission_expense` ledger account (`MONEY.md` §1) |
| §17 phase 7 | "Audit and adapt the existing commission engine" | This audit: adapt via new primitives behind the same pass/hash contract; do not rewrite |
| Compliance package | New indicators for the new model | Needs facts `OrderFact` lacking product class, subscription flag/cycle, refund-after-days; R4 "active" is defined on own-purchase volume (`r4.ts` NOTE) and does not fit a customer-driven model; R5 `BANDS` hard-coded |

PROPOSED DEFAULT (configurable) (none implemented; to be set per offering class by the founder or finance, never shipped as code values, per X-11): recurring commission policy fields `maxCycles`, `maxMonths`, `requireActiveSubscription = true`, `stopOnFailedPayment = true`, `holdUntilRefundWindowEnds = true` with window length as a setting. Rates and windows NEED COUNSEL where tied to consumer-refund or distributor-pay law.

---

## 8 Conflicts with existing hard rules

| Rule | Source | Conflict with master prompt | Resolution direction |
|---|---|---|---|
| X-05, BR-PLN-05 (no tenant-specific code) | `context/DECISIONS_AND_OPEN_QUESTIONS.md:47`; TS-67 static test rejects the string "tenant" in engine `src` | §7 "each offering has its own policy" must be data (plan rules or generic primitives usable by every tenant), not branches per offering or per tenant | Keep policy as data; new primitives generic |
| X-11, DEC-14, I-14 (no hard-coded rate, threshold, window) | `MONEY.md` §0; `types.ts` header | §19 asks for "sensible configurable defaults". Defaults may be proposed in documents or labelled test fixtures only, not shipped in code or seed data | Record as PROPOSED DEFAULT (configurable) in decision doc; implement with no code default; seed only through admin config |
| X-24, I-3, I-15, BR-PER-04/05 (nothing overwritten; adjustments only in the open period) | `MONEY.md`; triggers `result_line_no_mutation`, `order_event_no_mutation` | §7 status "Reversed/Cancelled" must not be an UPDATE of a commission row; closed periods stay closed | Status projection plus append-only reversal lines |
| X-23, I-13 (preparer never approver, step-up) | `comp/commit.ts`; `approval` CHECK | §7 "Approved" at transaction time and real-time payout flow would skip the second-person commit | Needs an ADR: rule-generated approval (precedent: rule id as approver for rule-generated genealogy changes, FR-GEN-009) limited to accrual; payout and commit keep two people. Do not weaken without founder decision |
| X-03, I-1 (no wallet, stored value; "wallet" absent from UI catalogue, build fails TS-67) | `MONEY.md` §0 I-1 | §12 "Wallet" | Label "earnings balance owed by the company"; ledger-derived (`led_*`). NEEDS COUNSEL if funds are ever held (DEC-03, Q-2) |
| X-04, BR-REV-09 (never debit a payee's bank) | `MONEY.md` I-8 | §7 refund handling must create a receivable netted from future earnings only | Keep; communicate in member agreement (NEEDS COUNSEL) |
| X-01, BR-HON-01, X-02 (no projections, no recruit leaderboards; earnings only from real payouts) | `DECISIONS_AND_OPEN_QUESTIONS.md:43-44` | §5C dashboard "network performance", §9 team performance/network growth, §20 "grow the business" | Compensation outputs shown only from committed payouts; no ranking of recruits |
| X-17 (no recruiting tools) and X-06 (never modify tree for pay rules) | `:48, :59` | §9 "build a network" | Network is retained as data; no recruiting tooling; §15 asks the same (sales-driven revenue) |
| X-13, DEC-06, X-16, DEC-13 (commerce integrated, no storefront, customers are not users) | `:55, :58, :81, :88` | §4/§6 marketplace and customer purchase/login | Outside this area. Impact here: orders must reach the engine through the ingestion API (`POST /v1/orders`), consistent with "integration, not build". A built-in storefront needs a founder decision recorded in `07_OPEN_DECISIONS_AND_CONFLICTS.md` |
| X-20, DEC-20 (do not sell to Bangladeshi MLM operators; no multi-level plan for Bangladesh; single-level affiliate pack only after counsel AQ-13) | `:62, :94` | §15 names Bangladesh law first | NEEDS COUNSEL (AQ-13). Engineering consequence: a Bangladesh market may only run single-level rules (retail margin, direct referral); `pay.percent_by_level`/`generations`/`override`/`differential`/`matching` would have to be blocked by a guardrail for that pack. No such pack or block exists (`pack_rule` kinds in `0700_bmkt_packs.sql`: UNVERIFIED for this case) |
| E-ADR-34/35, AC-S1-2 (in-process TypeScript run; 4 GB worker; 2M not met) | `ARCHITECTURE_DECISION_LOG.md:40-41` | None directly; constrains any "whole tenant per transaction" design | See §9 |
| E-ADR-47, MONEY posting rule #1 (one journal entry per run) | `ARCHITECTURE_DECISION_LOG.md:53` | Per-transaction postings would contradict the one-entry-per-run key `run:<run_id>` | Real-time accruals must stay out of the ledger until the run commits, or an ADR must add a separate accrual account family |
| BR-CMP-01 (one run, one plan version) and `plan_calendar` uniqueness | 0300:32-39 | "Own policy per offering" through several plans | Prefer one plan version with per-class measures/rules |
| X-14 (no workflow builder), X-10 (indicators, not verdicts) | `:56, :52` | Admin "campaign" and "approval" screens must be fixed flows; compliance outputs must not claim legality | Observe in any new admin UI |

---

## 9 Risks and constraints for extending this area

### 9.1 S-1 scale limit (verified in `packages/engine/results/s1-bench.json`, `BMKT.verdict`)
- Positions per run: 1,000,000 OK at 4,096 MB heap (all four shapes; wall 134-154 s incl. input generation and shuffled second run; `run1Ms` 58-78 s). 1,500,000 OK at 7,168 MB (random only, peak RSS 6.2 GB). 2,000,000 OOM at 4,096 and 7,168 MB in every shape.
- Cause (verdict `why`): input ~1 KB/position plus pass 3 state/evaluations and pass 4-9 lines with traces ~2.7 KB/position stay resident until line chunks leave; 2M needs about 7.5-8 GB heap. Next steps recorded: traces built at chunk exit (re-run rule per payee range), columnar input.
- Snapshot loads ALL positions and relationships of the tenant (`comp/snapshot.ts:253`), even for single-market runs (sponsor chains cross markets, D-B2-21).
- Effect on the new model: a digital-products distributor base likely sits far below 1M positions, so the batch engine is workable for monthly/weekly runs; but any design that reruns the full engine per transaction, per refund, or per day multiplies this cost by the number of invocations. Late refunds already trigger a full-period replay with full traces per original period (`comp/late.ts:99-185`).
- Not measured: S-2 (DB-to-DB) at 1M, simulation at 1M, parallel run at 1M (`s1-bench.json` `BMKT.notRun`).

### 9.2 What "per-transaction real-time commission" would need versus the batch run
| Aspect | Existing batch model | Needed for per-transaction |
|---|---|---|
| Trigger | Period cut-off passed + sync healthy (`preflight.ts:74-90`); one run per period | On each order/event (webhook/outbox `order.ingested`); no period dependency |
| Input | Whole-tenant snapshot (positions, relationships, orders, prior state) | Targeted read: order lines, credit position, upline chain (sponsor tree) as of the order instant, payee rank/state |
| State dependency | Rank (paid-as) from pass 3 of the SAME run; group volume from the whole period | Rank-gated rules need the payee's rank known in advance: use last committed `qualification_state` (a provisional reading; the engine's own `priorState` is that data). Group-volume and pool/cap/matching bonuses CANNOT be computed per transaction (they need period totals) |
| Output | `result_line` per (payee, rule) after rounding once; settled with netting | Per-order accrual rows (`pending`) keyed `(order_id, rule_key, payee_position)`, idempotent on the ingestion natural key |
| Determinism | Replayable by hash | Accrual must call the same primitive code path (shared function, same `ENGINE_VERSION`, same rounding) and be reconcilable to the batch result: batch run remains the authority; accruals are a projection, superseded at commit |
| Ledger | One balanced entry per run (`run:<id>`) | No ledger posting for accruals (or a separate accrual account family via ADR); commitment only at run commit |
| Approvals | Second person + step-up at commit | Accrual auto-recorded; approval stays at commit/payout (X-23) |
| Refund/chargeback | Late-transaction + full-period replay | Per-order reversal of the accrual row immediately; if already committed, existing late path |
| Scale/latency | Minutes per run (1M: ~60-75 s engine time) | Single-order evaluation must not load the tenant: needs an indexed upline lookup (`path_node` ltree exists for reads, but "never read by the engine", `ENGINE_GENEALOGY.md` §2.2) |
| Primitive coverage | All | Per-order-computable only: `retail_margin`, `fast_start`, `override` (levels), `percent_by_level` (without rank/compression), flat per order (new). Others stay batch-only |
Recommended shape (PROPOSED DEFAULT (configurable) approach, not a decision): keep the batch engine as the authoritative payer; add a commission-accrual service that records per-order, per-rule pending rows using extracted pure functions from `packages/engine/src/primitives`, marks them Approved when a run commits them, and reverses them on refund. Extraction must not change `resultHash` of any existing fixture.

### 9.3 Constraints and risks when extending
| # | Risk | Mitigation |
|---|---|---|
| 1 | Any new `pay.*` kind needs engine code, `plan.ts` schema, `PASSES`/`BONUS_PASS`, migration for `plan_rule.kind` CHECK, goldens, guardrail review, `renderRule` text, and `ENGINE_VERSION` bump; every old version must stay replayable (BR-PLN-06, TS-60 differential) | Add primitives additively; add golden fixtures with hand-verified values; run all existing fixtures byte-identical |
| 2 | Changing a snapshot or `Order` type changes `inputsHash`: stored `run_snapshot` of committed runs must still load (`SnapshotCorrupt` guard) | New fields optional with a null default in the stored-input codec; never reshape existing keys |
| 3 | The TS-67 static test rejects the word "tenant" anywhere in engine `src` (including strings and identifiers) and non-sibling imports | Keep subscription/campaign logic generic; read tenant data only in COMP |
| 4 | Decimal literals are rejected by the static test (`\d+\.\d+`) | Express constants as bigint or strings |
| 5 | Recurring commission without expiry and eligibility would violate §7 and counsel expectations | NEEDS COUNSEL; make policy fields mandatory for any recurring rule and add a guardrail predicate that blocks a recurring rule without them |
| 6 | Per-offering calendars/plans collide with `market_period_at` single-calendar shortcut | Prefer one plan; if multi-plan is required, replace `market_period_at` first (`0205_b2_functions.sql:20`) |
| 7 | `order_line` clawback under-reverses rank-dependent and matching bonuses (TS-10: A keeps 30.00 vs true 15.00) | Choose `reversalPolicy` per bonus; simulate both before activation (spec tenant comparison, SDD-07 §8) |
| 8 | Order lines carry volumes only from `product_volume_map` per SKU (no per-order override); custom-priced services need a generic SKU plus `source: amount` | Keep this: it preserves BR-VOL-01 (volume fixed at ingestion) |
| 9 | Plan edits are slow by design (simulation, goldens, two approvers, notice, period boundary); a commission campaign or new offering rate becomes a governed release | Decide whether offering-level rate tables should live outside plan versions (new, versioned, approved config object read by the engine as input, hash-pinned in the snapshot) rather than as plan rules; an architecture decision for the transformation roadmap |
| 10 | Compliance indicators assume participant-purchase vs end-customer logic from the MLM context (R1, R4); the new model's honest-sales evidence is subscription retention, refund rate and customer purchase share per product | Add R6+ indicators as pure functions; keep `METHOD_VERSION` discipline (`figure.ts`); thresholds as settings only (E-ADR-11) |
| 11 | R5 and any member-facing earnings view can read as an income claim (§15) | Use only real payouts incl. zero earners; link to published disclosure (X-02); NEEDS COUNSEL before any public number |
| 12 | No node_modules: nothing here was executed; claims about runtime behaviour rest on code reading and the repo's own test records | Run `pnpm install` and the engine/compliance suites before building on this audit |
| 13 | Real money: sandbox providers only (no real payout adapters; `bank_file_csv` + sandbox, B4 D-B4 contracts); tax and plan values are configuration; withholding on gross - netted is PROVISIONAL pending tax adviser | NEEDS COUNSEL / tax adviser for the Bangladesh and any other launch market |

### 9.4 Facts to carry into the roadmap
- The engine is reusable infrastructure; the gap is the data model around it (offering, policy, subscription, accrual), not the arithmetic.
- Three genuinely new engine capabilities are implied by the master prompt: (a) subscription-aware recurring eligibility with expiry, (b) per-order accrual evaluation, (c) campaign windows. Everything else in §7 maps to existing primitives or to read models.
- Keep `result_line`, `journal_entry`, `posting`, `order_*` append-only and `ENGINE_VERSION` replayable; those are the "preserve financial records and commission histories" requirement of §2/§16 and they already hold.
