# Audit 06: plans, runs, commissions and compliance guardrails (PLN, COMP, CPL)

Audit date 2026-11-30. Branch `claude/great-maxwell-qfh04p`. Read-only: nothing was run (no database, no tests); test counts below are grep counts and quotes from repo records. Master prompt = `engineering/transformation/MASTER_PROMPT.md` (cited as §n). Business rules proposed here are labelled PROPOSED DEFAULT (configurable); legal or regulatory points NEEDS COUNSEL unless a repo document already establishes them (then cited). Abbreviations: `MPM` = `engineering/MASTER_PROJECT_MEMORY.md`; `B3H` = `engineering/increments/B3/HANDOFF.md`; `B3P` = `engineering/increments/B3/PLAN.md` (D-B3-nn); `MONEY` = `engineering/context/MONEY.md`; `DOQ` = `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md`; `BUGS` = `engineering/BUG_REGISTER.md`; paths under `apps/api/src/modules/` shortened to `m/`.

## 1 Purpose and maturity

- **Purpose.** Calculates what a tenant owes each participant from sales volume and genealogy, once per period, in a reviewable and replayable batch; then posts it, pays it, and lets it be disputed, restated or closed. PLN = governed plan authoring (`m/pln`), COMP = period/run/commit/late/restatement/adjustment/statements (`m/comp`), CPL = guardrails (`m/cpl/guardrail*.ts`, `sod.ts`) plus the MVP-A compliance indicators R1-R5 (`m/cpl/{compute,inputs,figures,measures,snapshots}.ts`, `packages/compliance`).
- **Not a storefront and not per-transaction.** There is no commission-per-sale record. A sale becomes money only when a period has ended, a run calculated it, a second person committed it, and the ledger posted it (section 3.3). DEC-01/DEC-06/X-13 (`DOQ` lines 55, 76, 81) make commerce an integration, not a feature.
- **Maturity: HIGH for batch compensation, ABSENT for the new model's commerce-linked commissions.** B3 (2026-11-18) built plans/runs/commit/replay/restatement/adjustments/guardrails; B4 added posting at commit; B5 statements/disputes; B6 governance/close; B-MKT withholding (`MPM` lines 11-38). Last recorded full suite (B-MKT): 257 files / 5602 passed / 0 failed on `nmp_test_3` at 0705 (`MPM` line 13); not re-run here.
- **Staleness warnings in the briefs (verified against code).** (a) `B3H` section 3 says "No ledger posting at commit (B4)"; `m/comp/commit.ts` `applyCommit` now calls SQL `led_post_run($1)` and `notify_run_statements($1)` in the commit transaction (D-B4-02/D-B5-14). (b) `B3H` OI-1 (consumed restatement origin gives HTTP 500) is closed: `originGates` in `m/comp/commit.ts` returns 409 RUN_SUPERSEDED `origins_consumed`; regression test `m/comp/restatement.test.ts:107`. (c) `B3H` section 4 SEC-B3-1/-2 are "verified fixed 2026-11-19" in `BUGS` (rows SEC-B3-1, SEC-B3-2).
- **Fit to §7.** The engine already supports direct (`pay.retail_margin`), multi-level (`pay.percent_by_level`, `pay.generations`, `pay.override`, `pay.matching`), flat/one-time, pool, rank-based and capped pay (`packages/engine/src/plan.ts` lines 22-25, `types.ts` lines 144-160). It has no concept of offering, subscription cycle, service fee, commission status per transaction, or live pending amount.

## 2 Inventory

### 2.1 Tables (migration in brackets; all tenant-scoped with FORCE RLS unless noted)

| Group | Tables |
|---|---|
| Plan authoring (0300) | `plan`, `plan_market`, `plan_calendar`, `plan_version` (state `draft/in_review/approved/scheduled/active/retired`, `compiled` jsonb, `content_hash`, `crediting_event paid/fulfilled`, `placement_width`), `plan_rule` (28 kinds, pass `1..8,10,structure`, `reversal_policy order_line/restatement`, `calendar_id`), `plan_transition`, `guardrail_decision` (kind `evaluation/acknowledgement/override`, outcome `blocked/warned/reported`, insert-only) |
| Runs (0301) | `run_snapshot` (gzip canonical JSON + sha256), `run`, `result_line` (insert-only, `amount_minor <> 0`, `origin_type late_transaction/clawback/manual/restatement`, `trace` jsonb), `qualification_state` (insert-only, PK run+position), `simulation` (kind `simulation/restatement_sandbox`), `sim_result_line`, `golden_dataset`, `adjustment_origin`, `restatement` |
| Settlement (0401) | `run_settlement` (per payee gross = netted + withheld + net payable) |
| Governance (0600) | `plan_version_filing` (insert-only per version and market), columns `plan_version.notice_sent_at/notice_recipients` |
| Close (0601) | columns `period.closed_at/closed_by/close_note/close_journal_export_id`; SQL `period_close_blockers`, `period_close` |
| Cutover (0604/0605) | `migration`, `migration_opening_balance`, `migration_opening_state`, `parallel_run` (+`_difference`); SQL `mig_period_blocker` gates preflight and commit of a cutover period |
| Platform rules (0101, 0700) | `guardrail_rule`, `pack_rule` (no tenant_id, SELECT-only, migration-written; "No rows ship in B1", 0101 line 135) |
| Orders feeding runs (0203, see audit 04) | `product_volume_map` (SKU -> `item_class` product/starter_kit/service/shipping/fee + `volumes` jsonb, effective-dated), `sales_order`, `order_line`, `order_event`, `late_transaction` |
| Cases used (0103 + type extensions) | `case_file` states `open/submitted/approved/rejected/withdrawn`; types `restatement`, `adjustment`, `dispute`, `write_off` |
| Downstream of commit | `journal_entry/posting/ledger_account` (0400), `payout_batch` (`draft/reviewed/approved/instructing/partially_settled/settled/failed/cancelled`), `payout_batch_line` (PK batch+participant, one amount per payee), `payout_instruction` (`pending/instructed/accepted/settled/returned/failed/cancelled`) (0402) |

Migrations in scope: 0300 plans, 0301 runs, 0302 SQL contracts (`plan_version_for_period`, `plan_crediting_event`, `plan_rules_in_force`, `pln_due_activations`, ...), 0303 B2 follow-ups, 0304 base roles, 0305 review fixes (rows only while running, origin consumption), 0306 guardrail author SoD (`guardrail_rule_authors`); 0600 governance, 0601 close, 0602 full export, 0603 saved views, 0604/0605 history migration, 0606 roles/privacy. Next free number per `MPM` is 0706 after B-MKT (0700-0705); not verified by directory listing beyond 0606.

### 2.2 State machines that exist (the only statuses in this area)

| Object | States / transitions | Enforced by |
|---|---|---|
| `plan_version` | draft -> in_review (submit) -> approved (decision) or back to draft -> scheduled (schedule) -> active (cron or immediate) -> retired; one authoring version per plan | 0300 `plan_version_guard`; unique index `plan_version_one_authoring`; `m/pln/lifecycle.ts` |
| `period` | open -> calculating -> calculated -> committed -> paid -> closed; also calculating -> open (failed), calculated -> calculating (re-run); closed terminal | `period_state_guard` (0301, extended 0402, 0601); `m/comp/runs.ts`, `commit.ts`, `close.ts`; paid by SQL `period_mark_paid` (0404) |
| `run` | queued -> running -> calculated -> committed; calculated -> discarded (superseded by a re-run); queued/running -> failed | CHECKs + `run_guard` (0301); one calculated run per period (`run_one_calculated` EXCLUDE), one committed (`run_one_committed`), one in flight (`run_one_in_flight`) |
| `simulation` | queued -> running -> completed/failed | 0301 |
| `restatement` | requested -> calculated -> approved -> applied; rejected; withdrawn is reported by reads (row stays calculated) | 0301 guard, D-B3-14 |
| `late_transaction` | pending -> decided -> consumed; `handling adjust/restatement` | 0203 guard; consumed at commit |
| `adjustment_origin` | inserted unconsumed -> `consumed_run_id` set once at commit | 0305 guard |
| `case_file` (adjustment, dispute, restatement, write_off) | open -> submitted -> approved/rejected/withdrawn | 0103 trigger |
| dispute (portal view) | opened / under_review / upheld / not_upheld derived from case state + assignment | `m/comp/disputes.ts` lines 127-129 |
| `payout_instruction` | pending -> instructed -> accepted -> settled; returned, failed, cancelled | 0402 |
| `guardrail_decision` | rows only: evaluation, acknowledgement, override (insert-only; "current" while content hash matches) | 0300, `m/cpl/guardrails.ts` |

### 2.3 Routes (all `/v1`, tenant realm unless noted; guard = permission)

| Area | Routes |
|---|---|
| Plans (`m/pln`) | `GET/POST /plans`, `GET /plans/:id`, `POST /plans/:id/versions`; per version `GET/PATCH`, `GET diff`, `PUT/DELETE rules/:ruleKey`, `PUT/DELETE transitions/:stateItem`, `POST guardrails/evaluate`, `POST guardrail-decisions/:id/acknowledge` (`plan.edit`); goldens `GET/POST/DELETE`, `POST goldens/run`; `POST submit` (`plan.edit`), `POST decision` (`plan.approve` + step-up), `POST schedule` (`plan.activate` + step-up); `GET governance`, `POST filings` (`m/pln/governance.ts`) |
| Periods/runs (`m/comp/routes.ts`) | `GET /periods`, `GET /periods/:id` (`period.read`); `POST /periods/:id/runs` (`run.execute`, header `Run-Request-Id` required); `GET /runs/:id`, `/runs/:id/review` (`run.review`; first read sets `review_opened_at`), `/transitions`, `/lines` (json/csv); `POST /runs/:id/request-commit` (`run.execute`), `POST /runs/:id/commit` (`run.commit` + step-up), `POST /runs/:id/replay` (`run.execute`); `GET /result-lines/:id/trace` (`trace.read`); `GET /positions/:id/qualification` (`participant.read`) |
| Close (`m/comp/close.ts`) | `GET /periods/:id/close-check` (`period.read`), `POST /periods/:id/close` (`period.close` + step-up) |
| Simulations/restatement | `POST/GET /simulations`, `GET /simulations/:id`, `/payees` (`plan.simulate`, `plan.read`); `GET /restatements/:id`, `/lines` (`case.restatement.read`); create/decide via cases API-30 (`restatement.request`, `restatement.approve`) |
| Portal (`m/comp/portal-routes.ts`) | `GET /me/statements`, `/me/statements/:runId`, `/download`, `/me/statement-lines/:id/explanation`, `/me/rank`, `POST/GET /me/disputes` |
| Guardrails (`m/cpl`) | `GET /guardrail-decisions`, `GET /:id` (`guardrail.read`), `POST /guardrail-decisions/:id/override` (`override.approve`); MVP-A: `POST/GET /compliance/snapshots`, `/figures/:figure/rows`, `/market-packs/:pack/rules`; registers (`register.read`, `case.grievance.read`) |

### 2.4 Permissions (`apps/api/src/lib/permissions.ts`)
`plan.read/edit/approve*/activate*/simulate`, `period.read`, `run.execute`, `run.review`, `run.commit*`, `trace.read`, `restatement.request`, `restatement.approve*`, `guardrail.read`, `override.approve*`, `period.close`, `case.adjustment.read/create/approve*`, `case.dispute.read/approve`. (* = privileged, MFA, second admin for grants: lines 107-128.) Base roles: Plan administrator (B3H section 2), Compliance officer (`plan.approve`, `override.approve`, `restatement.request`), Finance approver (`plan.activate`, `run.commit`, `restatement.approve`, `period.close`, `case.adjustment.approve`), Commission analyst (`run.execute`, `case.adjustment.create`, `case.dispute.approve`) (lines 174-212, UNVERIFIED mapping of role name to each line).

### 2.5 Settings read by this area (all no-default, DEC-14)
`plan.activation_notice_days`, `plan.filing_requirements`, `money.rounding_mode` (unset -> half_up, BR-MNY-02), `orders.restocking_fee_volume_effect`, `runs.exception_thresholds.large_line_minor`, `integrations.sync_health`, `adjustments.policy {second_approver_above_minor, new_account_days, related_account_action}` (`m/comp/adjustment.ts`), `disputes.policy {window_days, response_days[market]}` (`m/comp/disputes.ts`), `compliance.*` thresholds for R1-R5 (`m/cpl/inputs.ts` lines 18-30). Retired: `genealogy.placement_width`, `orders.crediting_event`, `money.clawback_policy`.

### 2.6 Jobs
`pln.versions.activate` (system job, every minute, `m/pln/lifecycle.ts:84`), `comp.run.calculate` (`runs.ts:260`, expiry 75 min, retries only transient SQLSTATE 08/40/53/57/58), `comp.simulation.run` (`simulations.ts:170`), overdue-dispute escalation (`disputes.ts:178`), CPL `computeSnapshotJob` (`cpl/compute.ts:136`), grievance escalation (`cpl/grievance-escalation.ts:38`). No scheduled job requests or commits runs.

### 2.7 Screens (`apps/web/src/app/(staff)` and `(portal)`)
`/periods` (SC-01), `/periods/[id]/runs/[runId]/review` (SC-02 + commit dialog), `/periods/late` (SC-32), `/people/[id]/qualification` (SC-43), `/plans`, `/plans/[id]/versions/[v]` (SC-04), `.../caps` (SC-05), `.../change` (SC-44), `.../simulations/[simId]` (SC-42), `/compliance/guardrails` (SC-11), `/compliance/*` (MVP-A snapshots), `/cases/*`, `/ledger`; portal `/portal/earnings[/runId[/lines/lineId[/dispute]]]`, `/portal/rank`. Feature code `apps/web/src/features/{periods,plans,guardrails,qualification,cases,portal}`.

## 3 How it works (the real flows)

### 3.1 Plan -> plan_version -> rules (PLN)
1. `POST /plans` creates a plan with markets and calendars (a calendar belongs to at most one plan, D-B3-03). `POST /plans/:id/versions` opens the one authoring version (draft).
2. `PUT .../rules/:ruleKey` (`plan.edit`, `If-Match` revision, else 412) stores `plan_rule.params` in engine shape. On every write PLN validates with the engine validator, recompiles the whole version into `plan_version.compiled` (jsonb keyed by calendar), evaluates guardrails and stores the decision rows even when the save is refused (D-B3-17).
3. Submit (`lifecycle.ts`): validation clean, `crediting_event` set (no default), every extension rule (`measure.derived`, expression requirements) covered by a golden dataset (EXTENSION_NOT_COVERED), no outstanding guardrail decision (GUARDRAIL_OUTSTANDING), all goldens pass (GOLDEN_FAILED); -> `in_review`, `content_hash = sha256(compiled)` frozen.
4. Decision: `plan.approve` + step-up; approver is not the submitter nor any rule author; for multi-market plans only users holding the permission over every plan market are eligible (`m/cpl/sod.ts` `eligibleOverMarkets`); SoD refusal = 422 SOD_SELF_APPROVAL. `approval` rows carry `CHECK (approver_id <> preparer_id)` (PROJECT_ENGINEERING_CONTEXT). Rejection returns to draft.
5. Schedule: `plan.activate` + step-up; approver differs from submitter, rule authors and the compliance approver (D-B3-04). Gates: `effective_from` at a period boundary of every plan calendar (EFFECTIVE_NOT_AT_BOUNDARY), not in or before a committed period (EFFECTIVE_IN_COMMITTED_PERIOD), notice days if `plan.activation_notice_days` is set (NOTICE_PERIOD_NOT_MET), crediting-event consistency with already ingested orders and other plans (CREDITING_EVENT_CONFLICT), a completed simulation whose `content_hash` equals the version's (BR-PLN-02), goldens re-run, a transition declared for every state item of the previous version (TRANSITION_MISSING), and the market filing gate (422 FILING_STATUS_MISSING, B6). Notice notifications are written in the same transaction (`notify_plan_change`). `effective_from <= now` -> active at once and the previous active -> retired; otherwise scheduled and activated by the cron.
6. An active/retired version is immutable (triggers `plan_rule_guard`, `plan_version_is_draft`; direct write -> 42501). A run uses `plan_version_for_period(period)`; the plan applied to an old period never changes (BR-CMP-01).

### 3.2 Period and run lifecycle (COMP)
1. Calendars are weekly or monthly (0100:46). Periods are TEN rows; COMP owns their state changes (D-B3-01).
2. `POST /periods/:id/runs` (`requestRun`, `runs.ts`): takes the run advisory lock; same `Run-Request-Id` or a queued/running run returns that run (replayed:true); a stuck run without a live pg-boss job is failed first. **Preflight** (`preflight.ts`), first blocker wins: PERIOD_COMMITTED (state committed/paid/closed), BEFORE_CUTOFF (`now() < ends_at`), PLAN_VERSION_MISSING, PRIOR_PERIOD_OPEN (previous period of the calendar must be committed), PRIOR_STATE_MISSING, MIGRATION_NOT_SIGNED_OFF, SYNC_BEHIND (connector/API source behind or failing, D-B3-10), then TAX_RULES_INVALID (`withholdingInstructions`). Then insert `run (queued)`, period -> calculating, enqueue `comp.run.calculate`.
3. Worker, transaction A: loads the **snapshot** (orders of the calendar's market with `credited_at` in `[starts_at, ends_at)`, every event of those orders, genealogy, participant types, history of earlier committed runs, prior qualification state, late adjustment origins, restatement/manual origins, receivables, withholding instructions) and stores it gzip + sha256 in `run_snapshot`; run -> running (D-B3-08, `m/comp/snapshot.ts`). Transaction B: engine `runIncremental` (pure, no clock; `packages/engine`) -> `result_line`, `qualification_state`, `run_settlement`; run -> calculated with `totals.gross_minor` = sum of lines (guard), previous calculated run -> discarded, period -> calculated. Failure -> run failed, period back to calculated if one exists else open.
4. Review: `GET /runs/:id/review` (`run.review`) returns variance vs the previous committed period, top 20 movers, exceptions; the first read in a tenant-realm session outside support sets `review_opened_at/by` (SEC-B3-7 accepted: a GET sets state). Blocking exceptions: `sync_stale`, `large_line:<id>` (only if `runs.exception_thresholds.large_line_minor` set), `unreversed_event:<id>`; info: `warning:*`, `origin_skipped`, `guardrail:*`, `restatement_state:*` (`m/comp/review.ts`).
5. Commit: `POST /runs/:id/request-commit` (`run.execute`) records the requester; `POST /runs/:id/commit` (`run.commit` + step-up): takes the run lock, then the exclusive `periods:<tenant>:<market>` lock, runs staleness gates (409 RUN_SUPERSEDED reasons `newer_run`, `plan_version_changed`, `settings_version_changed`, `late_items_changed`, `origins_consumed`, `adjustments_changed`, `settlement_missing`, `withholding_changed`, `receivables_changed`, `discarded`), MIGRATION gate, REVIEW_NOT_OPENED, EXCEPTIONS_NOT_ACKNOWLEDGED; approver must not be `prepared_by` nor `commit_requested_by` (`approveOrRefuse`, object type `run`). Effects in one transaction: run committed; period committed (+`committed_run_id`); origins consumed; late items decided then consumed; restatements applied; `comp_late_catch_up` turns orders/events of P that arrived after the snapshot into new pending late items; **`led_post_run` posts one balanced journal entry `run:<id>`** (expense, `payee_payable`, withholding, netted clawback receivable); `notify_run_statements`; outbox `run.committed`; audit RUN.COMMITTED.
6. Paid: payout batches (prepared by a payout officer, approved by another person with fresh step-up, `m/pay`) create instructions; `period_mark_paid` flips committed -> paid when the period has at least one instruction and none is pending/instructed/accepted (`period_payouts_terminal`, 0402:447), so **returned or failed instructions also count as terminal**; blockers handle them at close.
7. Close: `GET close-check` lists `period_close_blockers` kinds `late_item_pending`, `payout_exception`, `payout_in_transit`, `restatement_open`, `returned_payment_case`, `payout_batch_open`; `POST close` (`period.close` + step-up) makes the GL journal export, closes, outbox `period.closed`. Nothing posts into a closed period (23514 -> 409 PERIOD_CLOSED).
8. Replay (`POST /runs/:id/replay`): re-runs the stored snapshot with the stored plan and compares `inputs_hash`/`lines_hash`; refuses if `engine_version` differs from the loaded engine (ENGINE_VERSION_UNAVAILABLE). Trace per line: `GET /result-lines/:id/trace` (`?expand=true` replays with full trace).

### 3.3 How a sale becomes a commission today (batch, not per-transaction)
1. External store posts `POST /v1/orders` (API key, idempotent) or a connector delivers it (`m/ord/routes-ingest.ts`). Refunds/returns/chargebacks arrive as `POST /v1/order-events`; `renewal_failed` is refused (`m/ord/event-ingest.ts:140-141`, 422 EVENT_TYPE_NOT_SUPPORTED).
2. Ingestion fixes buyer type, purpose, attribution (credit position) and per-unit **volumes** from `product_volume_map` at the crediting time (never recomputed, BR-ATT-02). `credited_at` = the order's `paid_at` or `fulfilled_at` as set by the plan version's `crediting_event` (`m/ord/order-checks.ts` `creditingEvent`, SQL `plan_crediting_event`). An unpaid order is never credited under `paid`.
3. Nothing happens until the period passes its cut-off and a staff user with `run.execute` requests a run. The engine computes pay from **volume measures, not price**: `volume.personal` reads `order_line.volumes[name]` x quantity (or `amount`/`amount_ex_tax`), excludes `item_class` values, filters `orders: own|customer|all`; `volume.group` walks sponsor/placement trees; bonuses (`pay.*`) apply rates by level/generation/rank; constraints and caps; carry/counters/ranks as state in `qualification_state` (`packages/engine/src/types.ts`).
4. One `result_line` per (payee position, rule) with a trace citing the contributing orders; one per adjustment origin. The commissionable party is the order's credit position (buyer's own position, or the servicing position for end-customer orders) and its ancestors in the trees; there is no "seller" or "referrer" field on a line beyond that (UNVERIFIED for explicit naming in trace JSON; `m/comp/explanation.ts` renders it for members).
5. Members see a statement only for a committed run (`m/comp/statements.ts` lines 134, 143, 245 filter `r.state = 'committed'`); `m/comp/rank.ts` shows one "not final" row from a calculated run but volumes and ranks only, "never money" (header comment).

### 3.4 Adjustments, late items, restatement, clawback, dispute
- **Late item** (`late_transaction`, B2): an order or event whose crediting time is in a committed period is detected at ingestion under the shared periods lock; default `handling = adjust`. The next run of the same calendar consumes it (`m/comp/late.ts`, D-B3-13): amounts come from a full-trace replay of the original period's stored snapshot, not from stored traces. Late order -> origin type `late_transaction` (positive); late refund/return -> origin type `clawback` (negative) = reversed share x the order's part in each `order_line`-policy line of the credit position and every ancestor; chargeback_reversed negates its chargeback; equal-value exchange reverses nothing. Rounding by `money.rounding_mode` through one BigInt helper (`m/comp/rounding.ts`). Lines of rules with `reversal_policy = restatement` get no automatic line.
- **Clawback netting**: a negative payee gross reduces that payee's payable first, remainder becomes `clawback_receivable`; the next run's engine nets positive gross against `led_receivable_balances` (D-B4-07, `runs.ts` `receivablesOf`); receivable changed since the snapshot -> 409 RUN_SUPERSEDED `receivables_changed`; write-off is case type `write_off` (`m/led/write-off.ts`); the platform never debits a bank account (BR-REV-09, MONEY I-8).
- **Manual adjustment** (`m/comp/adjustment.ts`, FR-CAS-002): case type `adjustment` on a payee position, amount != 0, only while the period is open/calculating/calculated (else 409 PERIOD_NOT_OPEN "adjust a later period instead"); requires `adjustments.policy` (422 SETTING_NOT_CONFIGURED); related-party or new-account payee is blocked or needs two approvals (BR-ADJ-03); cumulative amounts per position and period count toward `second_approver_above_minor` (SEC-B4-7). Approval inserts a `manual` origin paid by the next calculation of that period.
- **Restatement** (`m/comp/restatement.ts`, FR-COMP-009): case type `restatement` on a committed period, one open at a time (RESTATEMENT_OPEN), refused while adjust-handled late items of the period are unconsumed (LATE_ITEMS_PENDING). Submit runs a synchronous sandbox simulation; diff = sandbox - (committed lines + consumed origins); approval (`restatement.approve` + step-up, approver not opener/submitter/evidence adder) creates `restatement` origins entering the next run; committed P and `replay(P)` never change. Money only: qualification state is not corrected (D-B3-14, `restatement_state:*` exception).
- **Dispute** (`m/comp/disputes.ts`, FR-CAS-003): opened only by the line's payee from a committed statement line within `disputes.policy.window_days`, trace copied, one open per line (unique index 0502), response due date from `response_days[market]`, overdue job escalates once; upheld -> staff create an adjustment case referencing `dispute_case_id` (`assertUpheldDispute`) or a restatement.

### 3.5 Qualification and rank
Ranks are plan data: `ladder` rules with `requires` (measure thresholds with period/rolling windows, `maxPerLegShare`, qualified legs, rank in another ladder, expression), `maintenance.gracePeriods`, paid-as vs highest title (`types.ts` lines 95-130). State per position per committed run is stored in `qualification_state` (paid-as, titles, grace, counters, carry, one-time flags, banked, measures) and is authoritative only through a committed run; no write route exists (D-B3-19). Reads: `GET /positions/:id/qualification` (staff), `GET /me/rank` (member, facts only: no next rank, targets or streaks, `m/comp/rank.ts` header). `profile` requirements and item `categories` are refused by validation (PROFILE_FACTS_UNAVAILABLE, CATEGORIES_UNAVAILABLE, D-B3-18).

### 3.6 Guardrails (CPL)
1. Two layers. **Plan-time (B)**: `guardrail_rule` rows (platform, per `market_pack`, effective-dated, `outcome` blocked/warned/reported, `overridable`, `basis_status` screening/primary_read/counsel_confirmed) are evaluated by `evaluateGuardrails` (`m/cpl/guardrails.ts`) over the version's rule rows using the predicate catalogue in `m/cpl/guardrail-checks.ts`: `enrolment_only_pay` (BR-GRD-01: a bonus whose base is only enrolment counts, or a flat/one-time pay gated by a rank that needs only enrolment) and `starter_kit_volume` (BR-GRD-03: personal volume that credits `starter_kit`). Unknown checks and expression rules the check cannot see through yield `opaque` -> warned, routed to compliance review. **Indicator-time (A)**: R1 customer share, R2 personal-use share of rewarded volume, R3 payout source mix, R4 qualification-by-purchase, R5 earnings distribution (`packages/compliance/src/r1..r5.ts`), computed by `comp snapshots` from **imported** facts only: `m/cpl/inputs.ts` lines 63-71 read `cpl_fact_participant/order/payout_line` by `batch_id`; I found no code writing those tables from live orders or runs (only `imp`, `mig` read/write them; UNVERIFIED beyond grep).
2. Outcomes: blocked + non-overridable -> the rule save is refused 422 GUARDRAIL_BLOCKED (row still stored); blocked + overridable or warned -> acknowledgement (`plan.edit`) or override (`override.approve` + step-up, justification 20..2000 chars, optional evidence; approver must be neither the evaluation's `decided_by` nor a rule author, 0306); submit is blocked while any current decision is undecided. An evaluation stays current while `guardrail_rules_hash` over the matched rules and their dependencies is unchanged.
3. **No guardrail row ships**: grep of `packages/db/migrations` finds no `INSERT INTO guardrail_rule`; only `apps/api/src/seed.ts:198` inserts labelled E2E fixtures ("not a real market rule"). With no row for a plan's market pack, `evaluateGuardrails` evaluates nothing. Fee/deposit trigger (BR-GRD-02), personal-consumption threshold and household rule are deferred (B3H section 5).
4. No code detects income claims in marketing copy. BR-HON-01 is enforced by absence of projection features plus UI tests (`apps/web/src/features/overview/overview.test.tsx`, `portal/team-rank.test.tsx`, `apps/api/src/modules/comp/portal.test.ts` mention projection scans; TS-53 per `DOQ` line 43).

## 4 Test coverage and known open bugs

- **Counts (grep of `it(`/`test(` calls, not a run):** `m/pln` 4 files / 61, `m/comp` 19 files / 151, `m/cpl` 8 files / 64; engine 328 and db 203 tests per `B3H` section 1. Named tests: TS-10/TS-13 late/clawback (`comp/late.test.ts`), OI-1 (`comp/restatement.test.ts:107`), SoD with custom roles (`pln/lifecycle.test.ts`), guardrail override (`cpl/guardrail-checks.test.ts`, `pln/guardrails.test.ts`), determinism/replay (`comp/runs.test.ts`, `erasure-replay.test.ts`), withholding (`comp/withholding.test.ts`), close (`comp/close.test.ts`), DB guards (`packages/db/test/b3-guards.test.ts`).
- **Browser:** B3 W-B3-1..8 pass in rounds 2-3; not exercised: WooCommerce webhook, duplicate outcomes, SC-05 pools, row Calculate after reseed, support session on B3 pages (`B3H` section 4).
- **Open items relevant to this area (statuses from `BUGS`):**

| ID | Sev | State | Note |
|---|---|---|---|
| S-1 engine memory | HIGH (scale) | open | 500k/2M positions out of memory at 4 GB; 1M engine-only at 7 GB; AC-S1-2 (2M) NOT met (`MPM` lines 14, 20); irrelevant for a small network, relevant if the new model targets scale |
| S-2 | - | open | 100k end-to-end run not re-measured after codec fix (`B3H`); B4 recorded S-2 100k 134.5 s / 917 MB (`MPM` line 31) |
| BUG-090 / 092 | LOW | engine text still shows raw minor units and "known at <us>" | `BUGS` BUG-090 |
| BUG-093 | LOW | SC-02 "What changed" copy wrong on first run | web part open |
| BUG-095..098 | LOW | fixed in code B4, not re-checked in browser | `BUGS` |
| BUG-128 / 129 | LOW | open: notice-period line prints earliest date; `plan.activation_notice_days` cannot be unset once set | SC-44 / PLN gate |
| OPEN-ENG-01 | MEDIUM | `limit.max_per_order` (E-ADR-44) and banked points accrual/redeem (E-ADR-45) not built | product decision |
| SEC re-review | - | SEC-B3-3..6, 8 "fixed in tree, not re-reviewed" per `B3H`; later security rounds exist (TK-B6-20 backlog still not done, `MPM` line 14) | security |
| Not enforced in SQL (by design) | - | rule-author SoD, eligible approvers over all plan markets, commit staleness gates, notice and crediting gates are API-level only (`B3H` OI-5) | architect |

## 5 What works / what is incomplete

**Works (verified by reading code and migrations):**
- Versioned, hash-pinned plans; three-person lifecycle (submitter, compliance approver, activation approver) with step-up and SoD recorded in `approval` rows.
- Deterministic batch engine with replay, stored traces, inputs/lines hashes; exact bigint minor-unit arithmetic; largest-remainder splitting; rounding once per payout line.
- Period/run state machines enforced in SQL triggers, advisory locks serialising run, commit and late detection; idempotent run request.
- Commit needs a second person + step-up + opened review + acknowledged blocking exceptions; commit posts the ledger entry atomically.
- Late orders, refunds, chargebacks, restatement and manual adjustments all become new, append-only lines in a later run; committed periods never change (X-24).
- Member-facing statements derived from committed runs only, with explanations from stored traces; disputes with SLA clock.
- Guardrail evaluation with override SoD; compliance indicators R1-R5 on imported data.

**Incomplete / absent for the new model:**
- No per-offering commission policy, no offering concept in the engine (only `item_class` and named volumes).
- No recurring/subscription commission: no cycle index, no eligibility "underlying subscription active", no renewal event (`renewal_failed` refused), no expiry; no maximum number of paid cycles.
- No service fee/quotation/milestone commission; `item_class 'service'` exists but is only a filter value.
- No real-time or per-transaction commission record; no per-commission status column; no pending view.
- No refund-window hold (a commission becomes payable only after commit, but nothing ties approval to an elapsed refund window).
- Line-level Paid is not representable: `payout_batch_line` is one amount per payee per batch (0402:144-154), netting consumes payable not lines.
- Guardrail catalogue has two checks and no shipped market rows; no live-data bridge for R1-R5; no self-referral, fake-sale, wash-trade or velocity detector in the run/commit path (duplicate-participant signals exist in `par`, outside this area).
- Run requests and commits are manual; no scheduler requests runs on cut-off.
- `profile` facts and product categories refused (D-B3-18); restatement does not correct qualification state; provisional runs FR-COMP-011 (V1) not built; parallel runs only for migration cutover.

## 6 What the new business model can reuse unchanged

| Reuse | Where |
|---|---|
| Plan version lifecycle, hash pinning, notice, filing and crediting gates, SoD approvals for any commission-policy change | `m/pln/*`, 0300, 0600 |
| Batch period/run/review/commit/paid/close pipeline, second-person + step-up commit, staleness gates | `m/comp/{runs,preflight,review,commit,close}.ts`, 0301, 0601 |
| Rule kinds for direct, team, level, generation, rank, flat, one-time, pool, cap, carry, counter | `packages/engine/src/plan.ts`, `types.ts` |
| Order -> volume crediting, `item_class`, effective-dated `product_volume_map` as the bridge between catalogue and engine | 0203, `m/ord/product-volumes.ts` |
| Late/refund/chargeback -> clawback origins, restatement, manual adjustment, write-off, netting against future earnings | `m/comp/{late,restatement,adjustment}.ts`, `m/led/write-off.ts` |
| Append-only ledger posting at commit, derived balances ("earnings balance owed by the tenant"), payout batches with SoD, period paid/closed | 0400/0402/0404, MONEY sections 0, 6 |
| Statements, line explanation from stored trace, dispute case with SLA, escalation job | `m/comp/{statements,explanation,disputes}.ts` |
| Guardrail decision log, acknowledgement/override with rule-author SoD, `guardrail_rule`/`pack_rule` platform tables | `m/cpl/*`, 0101, 0306, 0700 |
| Qualification/rank state and portal rank view (facts only) | `m/comp/{rank,qualification}.ts` |
| Replay and hash verification as the audit/QA tool for any new commission rule | `m/comp/lines.ts`, `packages/engine/src/replay.ts` |

## 7 Gaps against the master prompt

Status: exists / partial / absent / conflicts.

| Req | Status | Finding |
|---|---|---|
| §7 per-offering configurable commission policy | absent | Only one plan per market/calendar applies to all orders; no offering key. See 7.2 |
| §7 direct sales commission | exists | `pay.retail_margin` on a `volume.personal` measure with `orders: customer` |
| §7 referral and team sales commission | exists | `pay.percent_by_level`, `pay.generations`, `pay.override`, `volume.group` over sponsor tree |
| §7 recurring subscription commission | absent | No subscription link or cycle; renewals would be ordinary new orders; `renewal_failed` refused |
| §7 service sales commission | partial | `item_class service` + volumes; no fixed fee, retainer, milestone or quotation link |
| §7 performance bonuses, campaign incentives | partial | ranks, `pay.flat`, `pay.one_time`, `pay.fast_start`, `pay.pool`; a time-boxed campaign = a plan version scheduled at a period boundary (heavy); no campaign object |
| §7 admin-controlled dynamic configuration | partial | Fully data-driven but through a 3-person, boundary-effective plan version workflow with simulation and goldens; fine for policy, too slow for per-product tuning |
| §7 per-transaction facts (seller, referrer, customer, product, amount, rules, commission, status, reference) | partial | Present in traces/snapshots; not as one queryable commission record; no status |
| §7 statuses Pending/Approved/Paid/Reversed/Cancelled | partial | See 7.1 |
| §7 refunds, cancellations | exists | order events + late clawback; pre-commit reversal in inputs |
| §7 failed payments | partial | `crediting_event = paid` means unpaid orders are never credited; failed renewal events unsupported |
| §7 subscription expiry; no indefinite recurring | absent | No eligibility or maximum-cycles control |
| §7 transparent commission breakdown | exists | `GET /me/statement-lines/:id/explanation` from stored trace (per-level aggregates, `m/comp/explanation.ts`) |
| §5C pending commissions, total earnings, recent transactions | partial/conflicts | Totals from committed statements exist; "pending" has no source and collides with X-02/BR-HON-01 (section 8) |
| §12 pending commissions, refund adjustments, commission history | partial | Refund adjustments appear as `clawback` lines in later statements; history = statements per committed run |
| §12 withdrawal requests | absent | Payout batches are staff-prepared (`payout.prepare`) and approved by another person; no member-initiated request (audit 07/pay owns this) |
| §13 commission policies, finance, liabilities | partial | Plans/runs/ledger exist; liabilities = `payee_payable` balances (audit 05) |
| §15 self-referral, fake sales, duplicates, artificial subscription activity | partial | Idempotent ingestion, related-party adjustment blocks, starter-kit guardrail, R1/R2 indicators on imported data; no run-time detector |
| §15 recruitment-only structures | partial | `enrolment_only_pay` check exists but no shipped pack rule enables it; BR-GRD-01 basis status is C (needs counsel, `DOQ` line 357) |
| §15 no guaranteed income promises | partial | BR-HON-01 by absence in UI/API; no copy/claim scanner for member-authored content (new §11 resource center would need one) |
| §15 Bangladesh law review | conflicts | X-20/DEC-20; no enforcement in code (section 8) |
| §16 server-side validation of financial ops, audit logs, no duplicate processing | exists | audit in same transaction; idempotency keys; unique indexes; SoD at DB |
| §18 journeys 2, 4, 6 (sale -> attributed -> commission -> member sees it; renewal; withdrawal) | partial/absent | Journey 2 works only after period end + manual run + commit; journey 4 absent; journey 6 payout is staff-initiated |

### 7.1 Mapping the master prompt's statuses (§7) to existing states

There is no status on a commission. Statuses live on the run, period, ledger and payout, and per-line state is implicit by append-only rows.

| §7 status | Closest existing representation | What is missing |
|---|---|---|
| Pending (sale made, not yet payable) | Before cut-off: order exists, no line. After a run: `result_line` of a run in `calculated` (period `calculated`); also `late_transaction.state pending` and `adjustment_origin` unconsumed. Members cannot see any of these amounts | A per-sale pending record; refund-window hold; a member-safe display of uncommitted amounts (7.3) |
| Approved | `run.state committed` + `approval_id` (second person, step-up) + `period.state committed` + posted `journal_entry` `run:<id>`; `payee_payable` credited | A finer step "eligible after refund window"; a per-line flag. Approval is per run, not per commission |
| Paid | `payout_instruction.state settled` for the payee; `period.state paid` when all instructions are terminal (includes returned/failed); `closed` after close | Per-line paid state (payout is one amount per payee per batch, net of netting and withholding); per-commission payment date |
| Reversed | A later negative `result_line` with `origin_type clawback` (order-line policy) or `restatement`; ledger `clawback_receivable`; write-off case | Link from the original commission to its reversal as one record; reversal before commit is invisible (volume removed from inputs, no line) |
| Cancelled | Order event `cancelled` before commit removes volume in the same run's inputs; a `discarded` run (superseded calculation); case `rejected`/`withdrawn`; instruction `cancelled` | A commission-level Cancelled (nothing is created to cancel); subscription cancellation event; failed-payment event |

### 7.2 Per-offering commission policies: how they could be stored

Facts: pay is a function of one plan version's rules over **named volumes** frozen onto `order_line.volumes` by `product_volume_map` at ingestion; the order has no offering/category field in the engine `Order` (`types.ts` lines 254-262); `ItemRules.categories != null` is refused (D-B3-18); every calendar of a market sees every order of that market (D-B3-05), so two plans cannot partition by product.

| Option | Description | Verdict |
|---|---|---|
| A. Rules per offering family, one plan, named volumes (no code change) | Map each offering family to its own volume name in `product_volume_map` (e.g. `vol_saas`, `vol_service`), one `volume.personal` measure per name (`source {from:'volume', name}`), one bonus rule per measure with its own rates/levels, optional `eligibleIf` rank. New SKU inside an existing family = a `product_volume_map` row (`product.manage`, effective-dated, set-once close), no plan change. New family or rate change = new plan version (draft, simulation, goldens, 3-person approval, boundary-effective, notice). Plan-time guardrails apply | **Recommended first step.** Preserves X-05, replay, DEC-14. Limits: recurring cycles not expressible; rate change latency = next period boundary; volume value must be set to the commissionable base (price ex-tax or a fixed fee) per SKU |
| B. New rule kind inside the plan version (engine 0.3.0) | e.g. `pay.offering_policy`: per offering key {seller rate, referrer levels, fixed fee, max paid cycles, minimum cycle gap, refund-hold}; order line carries a frozen `offering_key`, `cycle_index` and `subscription_ref` set at ingestion like volumes | Needed for recurring and "no indefinite payment" (§7). Needs: engine type + validator + renderer, snapshot field (optional, so old snapshots replay byte-identical; ENGINE_VERSION bump, replay refuses other versions per D-B3-21), ingestion API field, goldens. Policy stays immutable inside `content_hash` |
| C. Mutable `offering_commission_policy` table read at run time | Admin edits live | **Reject.** Breaks replay unless frozen into the snapshot; bypasses plan approval/SoD (X-23) and the notice/filing gates; would be the first tenant-editable money rate outside a plan version |
| D. One plan/calendar per offering | Separate calendars per product | **Reject.** Every calendar of a market takes all orders of the market; double counting unless volume names partition; calendars also need separate state chains and one plan per calendar (`plan_calendar UNIQUE (tenant_id, calendar_id)`) |

PROPOSED DEFAULT (configurable) for the rule-per-offering data model: offering families are tenant data (a code, a volume name, an `item_class`, a policy key); the platform ships no rates (DEC-14); example rates exist only as labelled test fixtures. NEEDS COUNSEL: whether multi-level payout on SaaS/service sales is lawful in the target market and under which structure (see section 8, X-20).

Recurring subscriptions (also PROPOSED DEFAULT, configurable): commission per paid cycle only (a successful renewal order), only while the order's `subscription_ref` is active, up to a plan-defined maximum number of paid cycles, no payment on failed/expired/cancelled cycles, reversal by the existing refund/chargeback path. Needs option B plus ingestion of renewal orders with `cycle_index`; today a renewal order would pay exactly like a first sale because the engine cannot tell them apart.

### 7.3 Real-time "pending commission" display without breaking determinism

Constraints: engine is pure and replayable; a run needs a stored snapshot; preflight refuses runs before cut-off (BEFORE_CUTOFF); simulations require an **ended** period (D-B3-15); members see only committed statements; `rank.ts` shows volumes but "never money".

Design options (all derived, none stored as a commission status):
1. **Derived read model (recommended)**: a staff/member "calculated, not final" figure computed by running the same pure engine on a throw-away snapshot of the open period (orders credited so far, `knownAtUs` = now), never persisted into `run`/`result_line`/ledger, never feeding commit. Determinism holds because it is a pure function of an explicit snapshot (the snapshot hash can be returned with the number); it does not affect period state. Needs: a preview mode of `buildSnapshot` that skips the period-end and chain checks, a size/rate limit (full-network engine run per request does not scale; compute per payee over its own subtree or cache per snapshot hash, TK needed), and permission/self-scope policies as for statements. Cost: S-1 memory profile applies per preview.
2. **Per-order estimate**: for a single order apply the plan rules to that order alone. Not exact for group/generation measures, caps, pools, ranks and rounding (the engine traces show these depend on period totals); would disagree with the run, so label it an estimate or refuse it.
3. **Provisional run (FR-COMP-011, V1, BR-PER-07)**: already specified in `MONEY` section 4.1 (provisional paid, final run posts the difference); not built; needs a new run kind and period semantics.
Presentation rules (PROPOSED DEFAULT, configurable): only for confirmed (paid, not refunded) sales of the member's own credit position and downline per the plan; amounts labelled "calculated, not final, may change on refund or at period close"; no "potential/projected/forecast" wording; shown only as counts of real orders. NEEDS COUNSEL and a founder decision because X-02 and BR-HON-01 restrict earnings shown to participants to real payouts (section 8).

## 8 Conflicts with existing hard rules

| Rule | Source | Conflict with the new brief | Handling |
|---|---|---|---|
| X-02, BR-HON-01, DEC-05 | `DOQ` lines 44, 80, 389 | §5C/§12 "pending commissions", dashboard earnings, §9 network growth and "network performance" shown to members: earnings to participants only from real payouts; no distributor-facing growth, targets, streaks, rankings (`MPM` line 74) | Treat as hard (K-4 says engineering treats BR-HON-01 as hard). Pending display only via 7.3 option 1 with founder written exception; no growth/leaderboard widgets for members. NEEDS COUNSEL |
| X-01 | `DOQ` line 43 | Any "estimated earnings" in sales pages (§6, §11 sales presentations) | Never build; add copy scanner before any member-authored content is allowed |
| X-03, DEC-03, I-1 | `DOQ` line 45, MONEY I-1 | §12 "wallet", "available balance", withdrawals; UI message catalogue must not contain "wallet" (TS-67 build fails) | Use "earnings balance owed by the tenant" derived from postings; payout stays calculate-and-instruct to tenant-owned providers; NEEDS COUNSEL (Q-2) |
| X-23, BR-ADJ-02, FR-IAM-004 | `DOQ` line 65, MONEY section 7 | Any auto-approval of commissions ("Approved" after a refund window, real-time approval) | Approval stays a person (second person + step-up) per commit; an automated eligibility hold is allowed only as data feeding a human commit |
| X-24, MONEY I-15, BR-PER-04/05 | `DOQ` line 66 | §7 statuses Reversed/Cancelled implemented as status updates | `result_line`, `qualification_state`, ledger are insert-only (`forbid_mutation`); reversal = new lines; status must be derived |
| X-05, BR-PLN-05 | `DOQ` line 47 | Per-offering policies | Must be data in plan versions (rules/expressions), never code branches per tenant or offering |
| X-11, DEC-14, I-14 | `DOQ` line 53, MONEY I-14 | §19.15 asks for "sensible configurable defaults" for missing business rules | Defaults may be written in docs and fixtures; platform code and migrations must not ship rates/thresholds/windows. Defaults proposed in this audit are labelled PROPOSED DEFAULT |
| X-13, DEC-01, DEC-06, X-16 | `DOQ` lines 55, 58, 76, 81 | §4 marketplace, checkout, subscription management, §8 CRM pipeline, §10 LMS: "integrate or drop"; no customer accounts/storefront | Outside this area; this area only receives orders and events through the ingestion API. Founder must supersede DEC-01/06 explicitly (founder decision, not a code change) |
| X-17, BR-GRD-01/-02 | `DOQ` lines 59, 357 | §9/§1 network building language; recruitment-linked pay; fee/deposit blocking | Keep `enrolment_only_pay` as blocked-when-pack-enabled; BR-GRD-02 not built; NEEDS COUNSEL |
| X-20, DEC-20 | `DOQ` lines 62, 94 | §15 targets Bangladesh law; repo says "Do not sell to Bangladeshi MLM operators; tenants cannot select Bangladesh for multi-level plans" (DEC-20 Provisional pending counsel AQ-13); MONEY section 11 describes only a conditional single-level BD-AFF pack, "not specified for build" | The gate is **not implemented in code** (grep of `apps/api/src` and migrations finds no Bangladesh market gating). A single-level affiliate structure is the only path the repo contemplates; NEEDS COUNSEL (AQ-13/AQ-BD-01) before any multi-level pay for a Bangladesh tenant |
| X-10, X-21 | `DOQ` lines 52, 63 | §15 "legitimate business" claims | Platform shows indicators, not verdicts; no marketing of plan legality |
| X-06 | `DOQ` line 48 | Placement changes to fit commissions | Compression is calculation-only (TS-02); never edit relationships for pay |
| E-ADR-34/35, S-1 | `ARCHITECTURE_DECISION_LOG.md` lines 40-41 | Real-time per-request calculation | Engine is an in-memory full-period batch (~16 KB/position); per-request full runs would not scale; derive per payee or cache by snapshot hash |
| E-ADR-41/43/44/45 | log lines 47-51 | Offering-aware expressions, per-order limits, banked points | Expressions bounded (64 nodes/depth 16); `limit.max_per_order` and banked accrual deliberately not built (OPEN-ENG-01) |
| D-B3-12 / D-B4-02 | `B3P`, `MPM` line 30 | §7 "transaction reference" per commission | Ledger has one entry per run (`run:<id>`), not per transaction (supersedes E-ADR-36 per-payee entries) |

## 9 Risks and constraints for extending this area

1. **Engine change risk.** Any new rule kind (option B) changes the engine's validation, rendering, compiled JSON and snapshot shape. Old runs must replay byte-identical (`ENGINE_VERSION` check, D-B3-21: one engine version runnable at a time; previous change 0.1 -> 0.2.0 needed a version bump). A second runnable engine version is explicitly deferred ("ship versioned engine packages at the first incompatible release").
2. **Snapshot and ingestion coupling.** Offering key, cycle index and subscription reference must be frozen at ingestion into the order line (BR-ATT-02) and carried in the snapshot; the ingestion API, `order_line` columns/CHECKs, hash canonicalisation and golden fixtures all change together. Migration numbers must follow the repo rule (one range per increment; a new increment needs its own range, `MPM` line 87).
3. **Latency of policy change.** Every rate change is a plan version with simulation, goldens, three persons, step-up, notice (if set) and a period-boundary effective date. Weekly calendars shorten the latency; the preflight chain requires periods committed in order (PRIOR_PERIOD_OPEN), so one stuck period blocks later ones.
4. **Batch rhythm.** Members see money only after commit; a single stalled approver blocks all payees. Auto-requesting runs on cut-off is feasible (system job) but commit must remain human (X-23). Run and commit hold advisory locks (`run:`, `periods:`, `ledger:`); long review windows delay late-item ingestion because commit takes the exclusive periods lock.
5. **Scale.** S-1: 150k positions needs ~2.4 GB; 500k/2M not met. A real-time preview must not call the whole-network engine per request.
6. **Guardrails ship empty.** Without `guardrail_rule` rows per market pack the §15 safeguards are inactive in a fresh deployment; adding rows is a migration by the owner with `basis_status` and counsel confirmation (DEC-14: no unsourced thresholds). Two predicates cover recruitment-only pay and starter-kit volume only; fake sales, self-referral loops, wash purchases, artificial subscription churn and income-claim copy need new checks and a live-data bridge for R1-R5 (today imported facts only).
7. **Refund window vs commit.** The ledger posts at commit and payout can follow immediately; there is no hold until refunds are impossible. Refunds after payout become receivables netted against future earnings and never a bank debit (BR-REV-09); for one-time sales with long refund periods and few future earnings, receivables will age. Window length is NEEDS COUNSEL (cooling-off/buy-back rules, AQ-10/AQ-12, D-R1/D-R2/D-R3, `DOQ` line 357).
8. **Idempotency of ingestion** protects against duplicate transactions at the source key; payment-gateway duplicates with different order ids are not detected in this area.
9. **Tax and withholding** are pack-driven (B-MKT) and block run requests when rules are invalid (TAX_RULES_INVALID); a Bangladesh tenant would need a pack row (no pack ships). NEEDS COUNSEL / tax adviser (FD-05 open).
10. **Documentation drift.** `B3H` and `PLAN` D-B3-12 still state "no ledger posting at commit"; DATABASE.md is a design brief, not the schema (audit 01). Use `m/comp/commit.ts` and the migrations as the source of truth, and fix the briefs when extending.
11. **Test environment.** DB tests need the `nmp_test*` databases at the right migration level; several DBs were recorded at older levels (`MPM` lines 14, 20). Re-run the full suite before relying on any change in this area; this audit did not.
