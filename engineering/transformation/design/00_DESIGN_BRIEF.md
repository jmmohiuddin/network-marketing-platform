# Digital Network Product and Services (DPS) - Design Brief

Status: DESIGN ONLY. No source code changed. Author: Chief Architect synthesis of three proposals and three judge reviews.
Evidence rule: repo facts cite path:line from files read; "UNVERIFIED" = not confirmed in code; "COUNSEL-REQUIRED" = needs legal confirmation; "PROPOSED DEFAULT" = stored as configuration, unset until the business confirms. No numeric rate, threshold, window or fee is asserted as policy anywhere in this brief.

IDs: increments DPS-n; ADRs E-ADR-DPS-nn; open decisions OD-nn; compliance gates CG-nn; release gates G0..G3; migrations from 0900.

---

## 1. Decision summary

| Topic | Decision |
|---|---|
| Base architecture | COMPLIANCE/INTEGRITY-FIRST (winner, judge 1 and 3), with reuse-maximum discipline grafted in (A) and the dashboard/commerce-truth ideas from DOMAIN-FIRST (B). |
| Core invariant | No money moves unless a chain of immutable verified facts exists: verified payment -> sale -> hold -> `ord` order line -> `commission_entry` -> committed run -> ledger posting -> payout. Everything else (registration, referral, CRM, learning, network, dashboards) is money-inert by construction. |
| What does NOT change in phases 1-6 | Plan engine, plan versions, run/commit, ledger account and event types, genealogy tables, RLS and audit invariants. |
| Tenancy | One operating company = one tenant (multi-tenancy retained), one market per currency, BDT market created as BDT before any ledger row (currency freezes once ledger rows exist, 0407 per proposals). |
| Wallet | Derived read model "Earnings & Balance". No stored balance. Withdrawal = request queue feeding existing admin-run batches at FULL payable only. |
| Customers | Token-bound public pages + e-mail one-time code. No customer portal accounts and no realm change until a separate ADR-gated increment (DPS-12). |
| Bangladesh | Market stays draft. Depth-1 seller-only direct commission is the only kind ever offered by default, and even that is COUNSEL-REQUIRED. Gate enforced in DB code, not UI. |
| First increment to build | DPS-0 (decisions, spikes, safety net) then DPS-1 (J1 front door). See section 11. |

---

## 2. Seam verification ledger (what was read vs taken from notes)

| Claim | Status | Evidence |
|---|---|---|
| `inbound_event.source` CHECK is `^(api\|connector):[\x21-\x7e]{1,100}$` | VERIFIED | packages/db/migrations/0203_b2_orders.sql:36 |
| `apiSourceSystem` refuses only `shopify:`/`woocommerce:` source_system | VERIFIED | apps/api/src/modules/ord/schemas.ts:11-12 |
| `source` (inbound_event) and `source_system` (order field) are different things | VERIFIED (corrects proposal A/C which conflated them) | 0203:36 vs schemas.ts:10-12 |
| Portal account creation requires `can_earn` | VERIFIED | apps/api/src/modules/iam/portal-accounts.ts:70-76 (`not_can_earn`) |
| `selection.ts` takes `$3` "only these payees (NULL = every payee)" and builds from full `led_balance` payable | VERIFIED | apps/api/src/modules/pay/selection.ts:41-50 |
| Migration bands B1..B6 0100-0699, B-MKT 0700-0799, V1 0800-0899; highest file 0705 | VERIFIED | engineering/MASTER_PROJECT_MEMORY.md:87; migrations dir listing. So 0900+ is not reserved elsewhere (resolves judge 2 must-fix). |
| Standing instruction: stop for real money, deploys, pushes, paid services | VERIFIED | MASTER_PROJECT_MEMORY.md:62 |
| `renewal_failed` refused (EVENT_TYPE_NOT_SUPPORTED); crediting from paid_at/fulfilled_at by plan crediting event; sales_order set-once attribution; realm CHECK tenant\|portal\|vendor; audit tenant lock 0003:56; participant_signal kinds; no self-sponsor guard | VERIFIED by at least one judge (ord/event-ingest.ts:139-141, ord/order-checks.ts:55-59, 0203 [line UNVERIFIED: file has 124 lines]:118,287, 0002:39,193, 0003:56) |
| `payout_batch_line_guard` behaviour with partial lines; `amount` line source for percentage commission; fulfilled_at driving credited_at in an engine golden; allocation replay cost (comp/late.ts); audit-lock contention under bursts; Redis availability; real founder members existing outside repo | UNVERIFIED - each is a DPS-0 spike or OD with a recorded pass/fail |

---

## 3. Architecture

### 3.1 Write path (money)
public/member action -> `chk` checkout (server-frozen price; client sends ids only) -> `pmt` payment adapter (verified: re-query, exact amount/currency/reference) -> payment verified -> `sale` fact + entitlement + receipt -> eligibility hold (setting) -> `chk` release job calls `ord receive()` as system actor (reserved first-party namespace) -> `sales_order`/`order_line` (immutable) -> `cmn` writes `commission_entry` facts (no amount) -> weekly run (unchanged engine, unchanged second-person commit) -> allocation of result lines back to entries -> `led_post_run` (unchanged) -> `payee_payable` -> `wal` derives balance and queues withdrawal requests -> existing payout batches (four-eyes) -> ledger payout events.

### 3.2 Read path
Member dashboard, balance, commission breakdown, MRR/ARR, funnel = SQL views or rebuildable derived tables. No second balance table, no revenue posting in the commission ledger, no per-sale journal entry. A static test asserts `wal` and `cmn` never write postings/journal entries.

### 3.3 Two truths, deliberately separated (graft from B)
- Commerce truth: `payment`, `sale`, `subscription_cycle`, `service_billing_item`. Revenue, MRR, ARR, refund rate read these (ADR-13).
- Commission fact truth: `sales_order` via `ord` facade. Under deferred crediting `sales_order` holds only eligible sales, so it is never a revenue source.
- Joined by insert-only `order_payment_link` (never ALTER `sales_order`, set-once columns 0203:118,287).

### 3.4 Source namespace (must-fix 3, resolved)
- `inbound_event.source` = `connector:platform_dps` (matches the existing CHECK; NO CHECK widening needed). `source_system` = `platform:dps` (and `platform:dps:<kind>` if useful).
- Extend `apiSourceSystem` refine to also refuse `platform:` so the API-key route cannot write the reserved namespace; add a test that a forged `platform:dps` order via API key is refused (DPS-0/DPS-4).
- Only `chk` calls `receive()` for first-party sales, as system actor, via facade. `POST /v1/orders` stays API-key only.
- Billing unit rule: one paid cycle / deposit / milestone = one order (`source_order_id` = `sub:<id>:<n>`, `svc:<billing_item_id>`), because reversal is by integer line quantity.

### 3.5 Modules (module = 3-letter facade-only package, boundary test)

New: `pub`, `rol`, `res`, `cat`, `reg`, `ref`, `pmt`, `sub`, `chk`, `cmn`, `wal`, `itg`, `lgl`, `svc`, `net`, `lrn`, `mem` (composition only, no tables).
Extended in place: `par`, `iam`, `ord`, `dist`, `crm`, `pay`, `prv`, `int`, `ten`, `rpt`; `led`, `comp`, `pln`, `gen` read-only/facade.
Layering (no cycles): `pub/rol/pmt/res` bottom; `itg/lgl`; `cat`; `sub`; `ref/reg`; `chk`; `cmn`; `wal/svc/net/lrn/mem`. `chk` calls `sub.activate/recordCyclePaid`; `sub` never calls `chk`; renewal checkouts are generated by a `chk` job reading `sub.dueCycles`.

### 3.6 Members, customers, leads
- Member = participant (new type MEMBER: can_earn, can_sponsor, can_hold_positions; second-person approved) + one position per market + sponsor relationship via `enrol()` (unilevel, placement unused) + portal account.
- Customer = participant with `counts_as_end_customer`, created only at verified payment (participants are never deleted); servicer set by existing first-order rule. Access via token pages and e-mail OTP; NO portal account (portal-accounts.ts:74 would refuse; widening realm touches auth-critical CHECKs 0002:39,193).
- Lead = NOT a participant. Member-owned `crm.lead`, portal_self RLS, fixed 7-stage trigger-guarded pipeline, `Converted` system-only from a verified paid order. A lead never creates attribution, servicer or commission.
- Unverified sign-ups live in `registration_request`, never in `participant`.

### 3.7 Dashboard widget plan (graft from B; every figure carries definition and as-of)

| Founder widget | Source module | Available from | Constraint |
|---|---|---|---|
| Earnings (lifetime/window) | wal/comp statements | DPS-5 | equals statement page; neutral label |
| Available balance | wal | DPS-5 | derived; "Earnings & Balance" until wording ADR |
| Sales | chk/ord net of refunds | DPS-4 | definition versioned |
| Pending commissions | cmn | DPS-4 | status + base; amount only once a run has calculated it; label "recorded, awaiting approval, not payable"; OFF until ADR-07 and counsel |
| Recent transactions | chk + cmn + wal | DPS-5 | one ordering key |
| Active customers | crm/servicing | DPS-4 (count) | definition setting unset -> widget omitted with stated reason |
| Active subscriptions sold | sub live predicate | DPS-7 | same predicate as recurring eligibility |
| Referrals | gen via net | DPS-1 (direct count) | only beside real sales context; never ranked |
| Network performance | net | DPS-9 | realised paid sales, named_depth policy, no ranking/growth delta; OFF in restricted markets |
| Shortcuts / share | mem + ref | DPS-4 | no urgency copy |

---

## 4. Commission model

"Record at sale, settle in batch".
1. SALE: verified payment creates `sale`; released after hold.
2. RECORD: `cmn` writes immutable `commission_entry` (reference code, selling member, referrer snapshot, customer, offering/plan, `order_line_id` NOT NULL set-once, class, policy line version). Status via insert-only events: pending(hold, awaiting_run, awaiting_approval) -> approved -> paid; reversed; cancelled. DB invariant: no commission without a paid order line (recruitment is structurally not revenue).
3. CALCULATE: unchanged pure engine over plan data. Rates, caps, ladders live ONLY in plan versions (3-person governance, period-boundary effect, notice). Direct = retail_margin; single-level referral = override level 1 (OFF default); performance bonus = percent_of_measure + ladders; campaigns compile into plan versions with mandatory company cap.
4. ALLOCATE/RECONCILE: allocation job maps committed result lines to entries (largest remainder). `commission_reconcile` proves sum(entries) = sum(lines) = run totals.
   - STAGED (must-fix 1): ADVISORY (visible to approver, review item) until two consecutive clean pilot runs, then promoted to a hard commit gate via a separate ADR and an audited, second-person override with runbook. `comp/commit.ts` staleness gates are NOT edited in DPS-4.
5. COMMIT/PAY: unchanged second-person commit and `led_post_run`; entries -> approved on commit, paid on payout settlement (FIFO derived, disclosed).
6. REVERSE: before release = payment refund, entry cancelled, `ord` never touched. After release = `ord` refund/chargeback/cancel events WITH lines -> late queue -> negative result line -> reduce payable then `clawback_receivable` netted against future commission, never a bank debit (X-04). Amount-only refunds on commissionable lines are blocking exceptions (assertEventShape, ord/event-ingest.ts:143-145).
7. RECURRING: only with plan version in force AND renewal-SKU volume row in force AND live paid subscription AND within max_cycles/max_months (unset cap = no recurring commission). Seller only. Upline recurring OFF and COUNSEL-REQUIRED.
8. POLICY SPLIT (admin-controlled honestly): `cmn` holds class binding, eligibility flags, caps, self-purchase flag, recipients, hold key (two-person + step-up, effective at period start, never retroactive). Rates change only through plan versions. A "plan change helper" (DPS-4) drafts the plan version from an approved policy change. The founder is told plainly: rate changes take effect at a period boundary after notice; shortening notice is COUNSEL-REQUIRED.
9. Self-purchase: recorded, earns no referral/team/recurring commission; direct-on-own-purchase default OFF (OD-23).
10. Display: members see status, base, rule text, reason codes; amount only after calculation; reuse comp/statements and comp/explanation.

Eligibility hold H1 (deferred crediting): `chk` submits the order to `ord` at hold release with `fulfilled_at` = release time; the DPS plan version uses crediting event `fulfilled`. H2 (credit at paid, rely on clawback) rejected as primary because X-04 forbids bank debit so clawbacks of paid-out members are unrecoverable; H2 is a documented fallback only if the DPS-0 spike fails and requires ADR sign-off with the receivable policy (OD-10) decided.

### 4.1 Market topology (must-fix 2)
Crediting event is plan-version-scoped and orders credit per market, so a `fulfilled` plan cannot coexist with `paid` credit in one market without replay risk. DPS-0 decision procedure (ADR-10):
1. Spike A (preferred): in the existing market, confirm no committed run and no connector order flow depends on crediting=paid for the DPS offerings; activate a new plan version with crediting=fulfilled at a period boundary; golden proves replay of all committed periods is byte-identical. If pass -> reuse market.
2. Option B: a NEW market only for new offerings. Existing members would need positions there; copying sponsor edges is NOT approved by this brief. Any copy requires a separate ADR with parallel run, count+hash reconciliation, rollback steps and founder + counsel sign-off (OD-01). Without that, a new market means a fresh referral network for new offerings only, and the founder must accept that tradeoff.
3. Option C: H2 fallback (above).

---

## 5. Payments

- `pmt` is outside `pay/**` (its no-network test stays untouched; `pmt` gets its own guard permitting network only inside `pmt/adapters`). `PaymentAdapter {createSession, verifyWebhook, queryStatus, refund, listSettlements}`; hosted sessions only, no PAN, no stored instruments, no pay-from-earnings, no crypto/e-pin.
- Adapters in order: (1) sandbox (in-process; refused in production by a tested environment guard); (2) `manual_bank`; (3) real gateway only after written provider eligibility (AQ-01), `provider_config.funds_holder` recorded, a Bangladesh collection-gateway research step and counsel. Mainstream processors restrict MLM-like merchants (repo P2 screen).
- `manual_bank` tightening (must-fix 5): evidence document with sha256, statement-line reconciliation (not a staff click), preparer != confirmer, per-confirmer limits, itg signal when one seller's customers repeatedly pay by manual transfer, two-person confirmation above a configured threshold (unset = refuse).
- Webhook: raw-body signature + timestamp window from setting + insert-only `payment_event` dedup + provider re-query + exact amount/currency/reference match else `needs_review` (no sale, no access). Late success after expiry parked. One open attempt per checkout, `UNIQUE(provider, provider_payment_id)`, Idempotency-Key to provider.
- Return page token-bound (session cookie is SameSite=Strict) reading status from DB only.
- Idempotency and concurrency (must-fix 9): Idempotency-Key with retention job on checkout, pay, refund, withdrawal POSTs; UNIQUE natural key on sale/order (`sub:<id>:<n>`); per-payee advisory lock on withdrawal requests; property test balance = postings after every J6 step; test that a replayed webhook after a refund cannot recreate a sale or entry.
- Receipts never post into the commission ledger (ADR-13). Merchant of record = company (COUNSEL-REQUIRED, OD-03). VAT/invoice rows only from adviser-confirmed pack rules (OD-27).

---

## 6. Subscriptions
States: pending, active, past_due, suspended, cancel_requested, cancelled, expired, revoked (DB transition trigger, insert-only `subscription_event`/`subscription_cycle`). Live = active (or cancel_requested before paid_through) AND current cycle paid AND now < paid_through AND origin = paid AND no integrity hold. `sub_is_live()` is the single predicate for entitlement, recurring commission, MRR, dashboard KPI, CRM status. Cycle math in market time zone; pay-link renewal first; auto-charge only with provider-held mandate after eligibility. Failed cycle = no order, no commission; `renewal_failed` stays refused in `ord`. Cancellation never uses the `ord` cancelled event (reverses all volume). Plan change at period end only. Daily `sub.integrity.reconcile` job re-verifies every recurring entry against its paid live cycle. Reactivation inside recovery window = continuation (no new first-sale commission). Comp/migration origins never earn. Reminder and dunning offsets are unset settings; e-mail only until SMS/WhatsApp sender and consent exist. Auto-renew consent and easy-cancel duties COUNSEL-REQUIRED (CG-12).

## 7. Services (J3)
Inquiry -> versioned quotation (hashed, append-only; second approver above configured amount) -> token page + e-mail OTP acceptance with evidence -> billing items each paid through `chk` (each its own order) -> service order, milestones, deliverables as allow-listed links -> delivery teams with RESTRICTIVE assignment RLS. Pass-through lines excluded from commissionable base (item_class widened, NOT VALID then VALIDATE). Referrer frozen at acceptance (`attribution_decision`). No escrow, no member quote route, no PM suite, no credential intake fields. Commission released only after delivery acceptance + refund window. Retainers = subscriptions of kind service_retainer.

## 8. Integrity, legal, disclosure
- `itg`: single store `integrity_signal`/`integrity_hold` (replaces proposed commission_flag, network_integrity_flag, withdrawal_flag, service_review_flag). `pay_payee_blockers` redefined by copying the latest body (0503:78) plus open holds; diff test. System-placed holds because `payout_hold` cannot be system placed.
- Structural guards: same-owner sponsor DB trigger (new inserts only), `participant_signal.kind` widened to email/phone digests, `participants.duplicate_matching` must be configured before member go-live, self-purchase earns nothing, hold-for-review never silent block of a sale.
- Guardrail predicates (`commission_without_paid_sale`, `recurring_without_live_subscription`, `commission_depth_exceeds`, `participant_fee`, `self_referral`) staged at `reported` / future `effective_from`; golden test proves existing plan versions unaffected.
- `lgl`: `restricted_jurisdiction` (BD seeded at screening, source research-completion/70), `market_legal_review` -> automatic go-live item `legal_review` that is complete ONLY when counsel_confirmed; empty pack = incomplete; risk acceptance cannot substitute for restricted markets. Enforced in DB code (function + trigger on market go-live and on commission_policy activation) and covered by tests (empty pack fails, risk acceptance fails, settings edit cannot flip a BD market live) (must-fix 8). `counsel_confirmed` names the permitted commission kinds and depth for that market, recorded as a pack row.
- Agreement kinds (member_terms, customer_terms, privacy_notice, earnings_disclosure, commission_schedule, refund_policy) per locale with self-service acceptance gates: member terms before activation; disclosure + commission schedule before first share link and first withdrawal; customer terms + refund policy at checkout.
- `claim_scan` (counsel-authored restricted terms, starts empty) is advisory; the two-person human approval is the real control (Bengali/transliteration evasion acknowledged).
- Refund/cooling-off = pack rules + agreement; an offering cannot publish without a resolved refund policy, terms text (lifetime/licence), delivery owner (services), and never as a membership/joining fee.
- DEFERRED (must-fix 7): the native `cpl_fact` writer / compliance-fact widening is removed from the commerce launch. If later taken, it requires a golden that `cpl-method-1.0.0` snapshots reproduce byte-identically.

## 9. Migration, data preservation, rollout

- Never touch: participant, position, relationship, customer_servicing, sales_order, order_line, order_event, result_line, journal_entry, posting, payout rows. Balances remain sums of postings; no opening entries for existing members.
- Freeze 0001-0705 (CI diff check allows only additions). New numbers 0900-0999, overflow 1000+ (band verified free vs MASTER_PROJECT_MEMORY.md:87). CI rejects out-of-order or edited-in-place applied migrations.
- Widen closed CHECKs NOT VALID then VALIDATE (0604 precedent): item_class (pass_through, subscription, licence, digital), participant_signal.kind, case_file.type, notification.topic, saved_view.list, provider_config.adapter, pack_rule.kind. `inbound_event.source` needs NO widening (3.4).
- "Latest definition wins" functions redefined only by copying the newest body with a diff test: journal origin/balanced (0605), ledger guards (0601), payout_batch_guard (0510), payout_instruction_guard (0407), bank_detail (0506), notification_template (0701), prv functions (0702), case_file guard (0606), pack_rule_params_ok (0700), pay_payee_blockers (0503).
- Expand/contract: migration N compatible with image N-1; no drops/renames for two releases; after real traffic fix-forward or flag-off, restore only pre-traffic.
- Backup: `deploy/backup.sh` before migrate (abort on failure), off-host copy (provider UNSET), restore drill to scratch DB asserting P1-P11 (participant/position/relationship/customer_servicing/user_account counts+hashes, ledger balances per payee, result_line + journal_entry hashes, order counts, audit chain verifies, replay of last committed run byte-identical). Drill by a reviewer other than the author before any money-table migration. CI upgrade rehearsal: migrate a seeded 0705 DB through 0900+ and assert P1-P11.
- Back-fill (`rol.backfill_run`, idempotent, resumable, audited): only new rows - dormant `referral_code` and grandfathered `member_profile` for existing active can_sponsor earners. No genealogy writes, no customer/order/subscription/commission back-fill. Existing members are never blocked from what they do today (`agreements.reacceptance_blocks` unset).
- Foreign data: repo data is synthetic (deploy/README.md:44-45). If real members/balances live elsewhere (OD-02): IMP/MIG into a draft market, balances as ONE approved `migration_opening` entry with parallel run; IMP refuses PII so a legacy account-claim flow (mailbox proof, no auto-merge, staff-assisted merge) is separate high-risk work (CG-11, COUNSEL-REQUIRED), scheduled only if the scenario is real.
- Feature flags: `rollout.flags` (off/staff_only/allowlist/on, per market, unset = off); `requireFeature` 404; features map on `/v1/me`; kill switch never gates ledger writes, webhooks, refunds or reversals.

## 10. Tests and gates

Test strategy: CI full vitest (Node 26, Postgres 16 ICU en-US) on every PR, deploy depends on it; portal-policy catalogue test (every tenant table is staff-only-listed or carries portal_self/portal_hidden); generated horizontal member-vs-member sweep over every `/v1/me` route with an id (T-B5-40 excludes `/v1/me`, isolation.test.ts:419); anonymous-route declarations; journey tests J1-J6 at API level with deterministic fake payment provider and explicit `as_of` clock; Playwright at 390x844/360x640 + axe; negative suites (declined, timeout, duplicate/out-of-order/replayed webhook, amount mismatch, late success, double purchase, refund at each stage, cancellation, chargeback, reversal rows as new rows, self-referral, recruitment-only commission); security (webhook replay, SSRF, uploads, IDOR, enumeration, session fixation, TK-B6-20 closure, external pen test before real money); performance and lock contention (audit chain, ledger, genealogy under sign-up and renewal bursts; 300 ms p95 intent; budgets UNSET until measured); engine goldens byte-identical.

Release gates (single table; no other gate names):

| Gate | After | Meaning | Required |
|---|---|---|---|
| G0 | DPS-0 | Go/no-go to build | ADRs approved, spikes recorded with pass/fail and fallback, CI green, restore drill P1-P11, counsel brief sent, two-person record, founder approval |
| G1 | DPS-4 | Internal staging, synthetic data, flags staff_only | J2 green, reversal matrix green, advisory reconcile in place |
| G2 | DPS-6 | Real-money pilot, allowlist, manual_bank only | CG-04/05/06/07/08/10/13/14/15, kill switch exercised, explicit founder approval (not delegable) |
| G3 | DPS-13 | Per-market general launch | per-market legal_review counsel_confirmed, disclosures, refund policy, claims review; Bangladesh draft until AQ-BD-01..04 answered in writing |

## 11. First increment recommendation

Build DPS-0 first; it is small, valuable, low-risk and testable end to end with no member-facing change. It delivers: CI that actually runs the 5.5k tests, backup + restore drill with preservation invariants, migration freeze lint, portal-policy catalogue and horizontal sweep tests on the EXISTING schema, `tenant_by_host`, `rol` flags (all off), the four engine/ord/payout spikes with recorded results, the ADR pack, and the counsel brief. It changes no behaviour for existing members. Next: DPS-1 (J1) because registration creates no money and exercises the new isolation tests on real new tables. The first real-money pilot is DPS-0..DPS-6 with manual_bank only; DPS-7 onward ship dark behind flags and may slip without blocking revenue.

## 12. Scope cut line (must-fix 6)
Committed to pilot: DPS-0..DPS-6. Optional after G2 and shippable dark behind `rol.flags`: DPS-7 subscriptions, DPS-8 services (both recurring/bespoke revenue but not needed for first pilot), DPS-9 Sales Center full/CRM/network/dashboard widgets, DPS-10 learning + marketing resources, DPS-11 analytics, DPS-12 customer realm. Indicative effort 40-60 engineer-months for everything (proposal estimate, not verified); counsel and provider lead time excluded.

## 13. Out of scope / dropped
Card capture/storage, pay-from-earnings, stored value, e-pins, crypto, escrow, native PM suite, lead scoring/AI, bulk contact import, member-uploaded collateral, leaderboards/rankings/streaks/projections, upline view of downline leads, partial-line withdrawals, withdrawal fees, auto-approval of withdrawals, SCORM/xAPI, gamification, live classes, public price estimator, importing the legacy site's rates/claims as policy, copying genealogy into a new market (without separate ADR).

## 14. Open items cross-reference
See structured output: increments, ADRs (E-ADR-DPS-01..), open decisions (OD-01..), compliance gates (CG-01..). Legacy `network.phoyev.com` claims (estimator, projected rank, stats, testimonials, rates) are a liability independent of code; founder takedown tracked in DPS-1 and CG-07 (COUNSEL-REQUIRED review of replacements).
