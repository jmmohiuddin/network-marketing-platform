# 05 - Commerce, Subscription and Commission Functional Specification

Status: DESIGN ONLY. No source code changed. Scope: catalogue data model, checkout and order states, subscription lifecycle, service quotation and order flow, commission policy model, commission status to ledger mapping, member breakdown format, worked examples.
Companion documents (not duplicated here): 02_BUSINESS_MODEL_AND_ADR_CONFLICTS.md (ADR text), 03_GAP_ANALYSIS_MATRIX.md, 04_TARGET_ARCHITECTURE.md (module boundaries, RLS, flags), 06_UX_IA_ONBOARDING_AND_MOBILE.md (screens), 07_COMPLIANCE_INTEGRITY_AND_DISCLOSURES.md (claims, itg, legal gates), 08_ROADMAP_INCREMENTS_AND_QA_PLAN.md (test plan, gates), 09_OPEN_DECISIONS_AND_DEFAULTS.md (decision register).
Upstream: design/00_DESIGN_BRIEF.md (cited as BRIEF sN), gap/{catalog,checkout_payments,subscriptions,services,commission_engine}.md (cited as GAP-x).

## 0. Conventions and honesty rules

| Label | Meaning |
|---|---|
| VERIFIED | Read in code by this author; cited `path:line`. |
| UNVERIFIED | Not confirmed in code; needs a DPS-0 spike or a founder answer. |
| COUNSEL-REQUIRED | Legal/tax position that this repo cannot settle; sources are screening-grade (research-completion/70, 75; RESEARCH/51). |
| PROPOSED DEFAULT | Structural or behavioural proposal stored as approved, versioned configuration. Needs business confirmation. |
| UNSET | A configuration key with NO value shipped. An unset numeric/time value REFUSES the dependent action (`SETTING_NOT_CONFIGURED` pattern, apps/api/src/modules/ten/settings.ts:184). |

- No rate, percentage, threshold, window, fee or duration in this document is a policy. Every number in section 11 is ILLUSTRATIVE ARITHMETIC ONLY and is neither proposed nor expected. No document produced from this spec may present it as an earnings expectation.
- All money is integer minor units (strings in APIs, bigint in DB): apps/api/src/modules/ord/schemas.ts:5. No floats, no `Date` arithmetic for money, injectable `as_of` clock for every time-driven rule.
- Defaults that depend on law (refund, cooling-off, auto-renewal, tax, commission depth, Bangladesh) are only structural placeholders; values arrive through pack rules and approved settings after counsel/tax adviser input (BRIEF s8).
- Nothing here commits to Bangladesh being permissible. Team, upline and recurring-upline kinds are OFF per market until a `counsel_confirmed` pack row (CG-03, OD-06).

### 0.1 Code facts this spec relies on (re-verified for this document)

| Fact | Evidence |
|---|---|
| Order payload: `source_system`, `source_order_id`, `market` (code), `purpose` (resale/personal, optional), `ordered_at`, optional `paid_at`/`fulfilled_at`, `currency`, `amount_minor`, `tax_minor`, `lines[{line_no, sku, quantity, amount_minor}]`, buyer `external_ref`, attribution hints (`link`/`code` + `position_ref`, max one per kind) | ord/schemas.ts:20-47 |
| `apiSourceSystem` refuses only `shopify:`/`woocommerce:`; the platform namespace is NOT yet refused (must be extended, DPS-0); the API route builds the source as `api:${source_system}` | ord/schemas.ts:11-12; ord/routes-ingest.ts:37,42 |
| `inbound_event.source` CHECK `^(api\|connector):...` so either prefix needs no widening; BUT `connector:` sources get STORE semantics in `ord`: refund/return quantity is CLIPPED to `remaining` (not refused with `RETURN_EXCEEDS_PURCHASED`) and `occurred_at` is dropped from the idempotency hash; `int/health.ts` has no entry for them. Planning default `api:platform_dps` (04 s5.2, DPS-0 spike (f)) | 0203_b2_orders.sql:36; ord/inbound.ts:49,98; ord/event-ingest.ts:88-97; int/health.ts:31-37 |
| `credited_at` = the time of the plan version's crediting event (`paid` -> `paid_at`, `fulfilled` -> `fulfilled_at`); missing time refuses `CREDITING_EVENT_MISSING`, no plan refuses `CREDITING_EVENT_NOT_CONFIGURED` | ord/order-checks.ts:46-69 |
| Plan activation refuses `CREDITING_EVENT_CONFLICT` if ingested orders in the market were credited under a different event, or another plan on the market has a different event | pln/lifecycle.ts:147-172 |
| `product_volume_map`: per (market, SKU) effective-dated named volumes (jsonb), `item_class` closed to product/starter_kit/service/shipping/fee, GiST no-overlap, `valid_to` set-once | 0203_b2_orders.sql:5-30 |
| Engine receives per-unit volume = line volume / quantity (integer division) | comp/snapshot.ts:214 |
| `volume.personal` source is `volume(name)` or `amount` or `amount_ex_tax`; `items.excludeItemClasses` exists; `categories` refused | engine/plan.ts:120-124 |
| Bonus rules require a `reversalPolicy`; `order_line` makes clawback automatic | engine/plan.ts:372-373, 435 |
| Rule kinds incl. `pay.retail_margin`, `percent_by_level`, `generations`, `percent_of_measure`, `override`, `matching`, `fast_start`, `flat`, `one_time`, `pool`, `limit.*`, `cap` | engine/plan.ts:21-26 |
| `renewal_failed` refused with `EVENT_TYPE_NOT_SUPPORTED`; `LINES_REQUIRED` applies ONLY to return/exchange | ord/event-ingest.ts:140-141, 143-144 |
| A refund (or any event) with no `lines` resolves to NO lines except chargeback/cancelled (= all remaining); amount-only refund carries no volume reversal and becomes a blocking review exception | ord/event-ingest.ts `resolveLines` (~L85-96); comp/snapshot.ts:218-221 |
| Volume reversal is per whole integer quantity of a line (`reversedFraction`: `refundMinor` matters only through the restocking-fee share when `restockingFeeAffectsVolume` is on); a quantity-1 line therefore reverses 0% or 100%; partial-amount refund of a quantity-1 line is inexpressible as a volume reversal | engine/primitives/volume.ts:83-117 |
| Ledger event types (7): `run_committed`, `payout_instructed`, `payout_settled`, `payout_returned`, `payout_failed`, `write_off` (0400) plus `migration_opening` (0604, which also adds the `migration` origin and the `migration_clearing` account type: 11 account types in all) | 0400_b4_ledger.sql:42-43; 0604_b6_migration_schema.sql:6-22 |
| Payout postings: instructed = Dr payee_payable / Cr payout_in_transit; settled = Dr payout_in_transit / Cr settled_clearing; returned and failed reverse to payee_payable; write_off = Dr write_off / Cr clawback_receivable | 0605_b6_migration_functions.sql:96-105 |
| Payout candidate selection takes `$3` = only these payees and uses full `led_balance(..., 'payee_payable')` | pay/selection.ts:41-50 |
| `orders.attribution_precedence` is an array subset of link/code/servicing, no default | ten/settings.ts:131-136 |
| `sales_order` attribution columns are set-once; attribution_source CHECK link/code/servicing/buyer | 0203_b2_orders.sql:89, 118 |

CORRECTION to BRIEF s4 step 6 and s2: the brief cites `assertEventShape` as making amount-only refunds a blocking exception. In code, `LINES_REQUIRED` covers only return/exchange (event-ingest.ts:143-144). A `refund` event without lines silently resolves to zero lines. Therefore `chk` MUST always send explicit `lines` on every refund event it emits, enforced by a facade type (not by the ord guard) and a test (section 8, R-7).

## 1. Architecture recap relevant to this spec (see 04 for detail)

```
verified payment -> sale/sale_line (commerce truth) -> eligibility hold -> [release job] -> ord receive() as system actor
  (platform source, 04 s5.2 / platform:dps) -> sales_order/order_line (immutable) -> commission_entry (fact, no amount)
  -> weekly run (unchanged engine) -> allocation of result_line -> commission_entry_allocation
  -> second-person commit -> led_post_run (unchanged) -> payee_payable -> withdrawal queue -> existing payout batches
```

- Commerce truth (revenue, MRR, ARR, refund rate) = `payment`, `sale`, `subscription_cycle`, `service_billing_item`. Commission fact truth = `sales_order` through the `ord` facade. They are joined by insert-only `order_payment_link`; `sales_order` is never ALTERed (set-once columns, 0203:118).
- `cmn` and `wal` never write postings or journal entries (static test).
- Commission amounts exist ONLY as allocations of calculated result lines. `commission_entry` itself has no amount column.

## 2. Catalogue data model

Module `cat` (new), plus media in `res`. All tables: snake_case singular, `tenant_id`, composite `(tenant_id, id)` FKs, `apply_tenant_rls`, actor columns, privacy-map and export-model entries. Catalogue tables hold no personal data; unpublished rows get a RESTRICTIVE policy so member sessions see published rows only (GAP-catalog s3).

### 2.1 Tables and key columns

| Table | Purpose | Key columns / constraints |
|---|---|---|
| `offering` | One sellable thing (product or service) | `kind` in (`product`,`service`); `slug` unique per tenant; `state` (draft/in_review/published/archived); `category_id`; `published_version_id`; `refund_policy_ref` (agreement version, required to publish); `delivery_owner_team_id` (required for kind=service); `intake_schema` (service intake; field types exclude secrets, R-S20); `self_purchase_commissionable` default false; `sort_order` (manual only) |
| `offering_category` | Grouping for browse | tree; depth setting `catalog.category_max_depth` UNSET |
| `offering_plan` | A purchasable variant | `sku` system-generated, immutable once any order references it, regex `^[\x21-\x7e]{1,64}$` (matches order_line CHECK); `pricing_model` in (`subscription`,`lifetime`,`licence`,`one_time`,`project`,`retainer`,`quotation`,`recurring_package`); `interval_unit`+`interval_count` (null for non-recurring); `term_months` nullable (fixed term vs evergreen); `terms_text` (REQUIRED for lifetime/licence, R14); `renewal_sku` and `no_commission_sku` (see 4.5); `state` |
| `offering_plan_price` | Per-market, effective-dated price | `market_id`, `currency` (= market currency), `amount_minor`, `tax_display` (inclusive/exclusive, UNSET per market), `valid_from`/`valid_to`; GiST no-overlap per (plan, market); append-only (new row closes previous via set-once `valid_to`); no row = not sold in that market (R22); no FX |
| `offering_feature`, `offering_plan_feature` | Feature list and plan-vs-feature matrix for compare | included flag / limit text; ordering |
| `offering_faq` | Q&A | per-locale via translation |
| `offering_testimonial` | Customer statements | consent evidence `document` ref (class `evidence`), about product/service use only, no earnings statements (X-02); compliance reviewer approval; re-verify date UNSET |
| `offering_demo` | Demo links | https only, host allow-list `catalog.demo_host_allowlist` (starts empty); opens in new tab, never embedded |
| `offering_media` + `media_asset` (res) | Images/brochures | sha256, scan state, same-origin Range streaming |
| `offering_translation` | Per-locale name, summary, description, FAQ text | default language per market required (R20); fallback chain |
| `offering_eligibility_rule` | Who may SELL it (seller) and who may BUY it (buyer) | seller: agreements accepted, active member, optional training gate evaluated at read time and snapshotted at sale; buyer: market/age limits per pack rule, UNSET (R7) |
| `offering_commission_binding` | Link to commission policy | `commission_class_id`, named volume, `policy_version_id`, effective-dated; writes `product_volume_map` rows via the existing ord writer at activation (cmn s6) |
| `offering_resource_link` | Links to marketing assets and (if OD-30 chooses it) approved share templates | `res` approved assets only; table listed in 04 s3.2 (owner `cat`, content class C); reconcile with the `res` tables in the DPS-2 migration PR |
| `offering_version` | Content-hashed immutable publish snapshot | jsonb read model of everything a customer/member sees; checkout freezes price from THIS, never from live rows |

### 2.2 Offering lifecycle and publish preflight

`draft -> in_review -> published -> archived` (state machine `offering_publish`, BRIEF s16). Author is not publisher (DB CHECK), step-up on publish (R1). Archive blocks NEW sales and hides from browse; history and live subscriptions untouched; rows are never deleted (R4).

Preflight (`POST /v1/offerings/preflight` dry run, and re-run at publish). Publish is refused unless ALL hold:

1. At least one plan with an in-force price row for at least one `live` market.
2. A `product_volume_map` row exists for every plan SKU x market (and for the renewal SKU and no-commission SKU of recurring plans), written through the ord writer (permission `product.manage`, unchanged).
3. `refund_policy_ref` resolves to an agreement version AND a refund/cooling-off pack rule for that market and offering kind resolves (OD-09). Unresolved = refuse. Values are UNSET until counsel/business supply them.
4. Terms text present for lifetime/licence plans (R14).
5. kind=service: delivery owner team and intake schema present (R18).
6. Claim scan (advisory, counsel-authored term list, starts empty) shows no unacknowledged hits; acknowledgement needs written reason and second reviewer (BRIEF s8).
7. The offering is not a membership, joining or starter-kit fee and gates no qualification: `catalog.allow_membership_offerings` = false; refusal is structural (R16, CG-06).
8. If a commission binding exists: its policy version is `active` or `scheduled` for the market (section 7.3 gate).
9. SELLABLE PRICING MODELS (final review): a `pricing_model` is sellable only when its owning feature flag is on for the market: `subscription`/`retainer`/`recurring_package` need `subscriptions`, `project`/`quotation` need `services`; `lifetime`/`licence`/`one_time` are sellable in the pilot. A plan whose model is not sellable can be authored and published but checkout refuses it (returns request-a-quote or 404); the DPS-2 exit publishes a service plan as DATA only and DPS-4 carries the negative test (a subscription, retainer or quotation plan refuses checkout and creates no sale and no commission entry). Sellable set per increment is listed in `08` s1.4a.
10. Delivery and data terms (final review, OD-31, CG-22): the offering names its DELIVERY MODEL (own product operated by the company / resold or white-labelled third-party product / service delivered by staff), `delivery_method` (`manual_provision` default, `link`, `webhook`; 04 s10), a delivery owner for products as well as services, and the customer-facing licence/EULA/SLA text where the plan has one. For any product that holds customer data (school management implies student and possibly minors' data, CRM, accounting) the preflight requires a resolved controller/processor and data-processing-terms reference (COUNSEL-REQUIRED, CR-16); unresolved = refuse to publish.

Pack-rule note: refund/cooling-off `pack_rule` rows are platform data written by migrations or the owner only (no tenant admin write path, 0700:70-72); "admin adds offerings without a developer" covers offerings, plans, prices and policy bindings, NOT pack rules (04 s3.1).

Price changes: existing subscribers keep contracted price until their next renewal, never retroactive (R2); a change on an offering with live subscriptions is refused until `catalog.price_change_notice_days` is set (R3, COUNSEL-REQUIRED). Price history is never rewritten.

Seed content: the 12 priced items on site/network.phoyev.com/digital-products/index.html may seed DRAFT names, descriptions and list prices ONLY. Their partner-share figures and claims are NOT imported as policy (BRIEF s6/s13; audit site_deploy_testing).

### 2.3 Member and public read model

- Member: `GET /v1/me/marketplace`, `/{slug}`, `/compare` (server-rendered from `offering_version`). Commission shown to members as approved policy text and per-sale rule only (`catalog.commission_visibility`, R8); customers never see commission; browse order manual or recency only, no best-seller or top-seller ranking (R19, BR-HON-01).
- Public (flagged): `GET /v1/public/catalog[/:slug]`, tenant from host (`tenant_by_host`), uniform responses, own CSP/robots (BRIEF s3.4, E-ADR-DPS-18).
- Admin without developer change: offering, plan, price, feature, FAQ, testimonial, demo, translation, eligibility and binding are all data edited through screens (06 for UX); no code constant carries any offering.

## 3. Checkout and order states

### 3.1 Principle
The client sends ids only (plan id, market, quantity, optional referral token, consent ids). `chk` freezes price, currency, tax display, plan SKU, `offering_version_id`, terms/refund agreement versions and the attribution decision into `checkout_line`. Nothing money-related is accepted from the client.

### 3.2 Discover to access (member and customer journey)

| Step | System behaviour |
|---|---|
| Discover / details / compare | Read `offering_version`; no state written except anonymous `referral_touch` (digest only) |
| Select plan | `POST /v1/public/checkouts` (Idempotency-Key): creates `checkout` `created`, token (hashed single-use public token) |
| Register / login | Customers: e-mail one-time code on the token page, no portal account (E-ADR-DPS-03). Member buying: portal session. Guest allowed only for one-time kinds (`checkout.guest_allowed_offering_kinds`, R-08); subscriptions and services need a verified e-mail identity |
| Consent | Customer terms, refund policy (and renewal terms for recurring, R-S-02) accepted with evidence before payment; marketing consent separate and optional |
| Pay | `payment_attempt` opened (one open attempt per checkout), adapter hosted session or manual_bank instructions |
| Confirmation | Token-bound return page reads DB status only (session cookie is SameSite=Strict, so a cookie-bound return is unreliable: lib/session.ts per GAP-subscriptions s3) |
| Access | Entitlement granted after the sale transaction (section 3.4) |
| Renewal reminders | Section 4.8 |

### 3.3 State machines

`checkout_payment` (BRIEF s16; DB-enforced transition trigger, insert-only `payment_event`):

| From | To | Condition |
|---|---|---|
| created | payment_pending | attempt opened |
| payment_pending | verified | signature + timestamp window OK, provider `queryStatus` re-query agrees, exact amount/currency/reference match the frozen checkout |
| payment_pending | needs_review | any mismatch, late success after expiry, out-of-order event; no sale, no access |
| payment_pending | expired / failed | sweep or decline; retry = NEW attempt, never a mutated one |
| needs_review | verified / failed | second-person resolution only |
| verified | (terminal) | one transaction creates `sale`, `sale_line`, `entitlement`, `receipt`, `order_payment_link` stub; idempotent on `payment_id` |

`sale_hold_release` (H1 deferred crediting, E-ADR-DPS-10):

| From | To | Rule |
|---|---|---|
| verified | held | commission-eligibility hold per `commissions.eligibility_hold` keyed by offering kind. UNSET refuses live sales (OD-04) |
| held | released | hold elapsed AND no open `itg` hold AND (services) delivery accepted AND (`manual_bank`) a `payment_reconciliation_item` matched to a bank-statement line with exact amount, currency and reference (a forged proof plus two colluding or deceived staff must not create a commission liability; without the match the sale stays `held` and an `itg` signal is raised after a configured age; manual_bank releases never run on an automatic path; the G2 pilot exit asserts it). ONE transaction under the per-sale advisory lock: re-read sale state (refunded/cancelled aborts); write `sale_event 'released'` carrying `released_at` BEFORE calling `ord receive()` with `paid_at` and `fulfilled_at = released_at` (reused verbatim on every retry: a recomputed time on the same natural key is `ORDER_CONFLICT`, ord/inbound.ts:234-251); write the entries. The refund path takes the same lock and checks sale state. A held order (e.g. `UNKNOWN_SKU`) leaves the sale in a visible `release_blocked` state with an alert. Test: crash injection between `receive()` and the state flip, and a refund arriving between the hold check and `receive()`. DPS plan crediting event = `fulfilled` |
| held | refunded_in_window | payment refund inside hold (takes the per-sale lock): sale marked refunded, `ord` never touched, member-visible record shown as cancelled (a projection, no entry exists) |
| released | refunded / chargeback | emit `ord` refund/chargeback event WITH lines (3.5); late queue handles committed periods |
| any pre-release | cancelled | admin or integrity decision with reason |

Market topology and the `fulfilled` crediting event are decided by the DPS-0 spike and ADR-10 (a plan version can switch crediting only if no already-ingested orders conflict: pln/lifecycle.ts:147-172). This spec is written for either topology.

### 3.4 Order and tracking statuses

Customer-visible fixed vocabulary (R-16; i18n; no free text):

| Customer status | Internal source |
|---|---|
| pending_payment | checkout created/payment_pending |
| paid | sale verified (including held) |
| provisioning | entitlement requested, provisioning not confirmed (`provisioning_failed` is staff-visible only; payment is never rolled back by it) |
| active / delivered | entitlement active, or service order in progress |
| completed | one-time delivered, subscription term ended normally, or service completed |
| refunded | refund executed |
| cancelled | cancelled before payment, or cancellation executed |

`order_tracking_event` is append-only and drives the customer timeline. Staff StatusBadge vocabulary must be extended (apps/web status-badge.tsx has a fixed set; unknown renders neutral, per audit web_ui_system).

### 3.5 What `chk` sends to `ord` (release step)

| Field | Value |
|---|---|
| `source` (inbound_event) | platform source chosen by DPS-0 spike (f), default `api:platform_dps` (no CHECK widening; `connector:` would carry store semantics, 04 s5.2) |
| `source_system` | `platform:dps` (optionally `platform:dps:<kind>`); `apiSourceSystem` extended to refuse `platform*` so API keys cannot forge it |
| `source_order_id` | one billing unit per order: `chk:<sale_id>` (one-time), `sub:<subscription_id>:<cycle_no>` (cycle), `svc:<billing_item_id>` (deposit/milestone/instalment/cycle) |
| `market`, `currency`, `amount_minor`, `tax_minor` | frozen snapshot; `amount_minor` as the engine's `amount`/`amount_ex_tax` source requires (spike b). Verified: the engine snapshot sets tax to 0 (`order_line` has no tax column; `comp/snapshot.ts:211-212`), so `amount_ex_tax` equals the line amount; carrying a tax-exclusive amount on the order line would break payment = sale = order equality (ord checks that the order amount is the sum of lines) and makes taxed refunds ambiguous. Spike (b) is therefore a HARD entry criterion for DPS-4 percentage classes (pass condition: refund of a taxed sale, payment/order/link reconciliation, and `commission_entry.basis_minor` equal to the engine's input line amount byte for byte, asserted in `commission_reconcile`). Until it passes DPS-4 ships only per-unit-volume (flat) classes and refuses percentage classes |
| `lines[]` | one per plan unit (plus `pass_through` lines for services); `sku` = plan SKU, or renewal SKU/no-commission SKU for cycles |
| `paid_at`, `fulfilled_at` | payment verification time; release time (services: >= delivery acceptance) |
| buyer | `external_ref` of the customer participant created at verified payment (participants are never deleted) |
| attribution | one `{kind: link|code, position_ref}` hint from the frozen `attribution_decision`; `orders.attribution_precedence` must be set before any live sale (OD-07; no default today) |
| actor | system; `chk` is the ONLY caller of `receive()` for platform sales; `POST /v1/orders` stays API-key only |

`order_line.item_class` must be widened (additive, NOT VALID then VALIDATE, 0604 precedent) with `subscription`, `licence`, `digital`, `pass_through` on both `product_volume_map` and `order_line` (0203:11,127).

Percentage versus flat commission depends on the volume source: a per-SKU named volume is a FIXED per-unit integer (comp/snapshot.ts:214), so a percentage of price needs a plan rule with `source: amount_ex_tax` (engine/plan.ts:120-124) or a golden-proven alternative. This is DPS-0 spike (b); until it passes, class definitions must declare which of {flat per-unit volume, percentage of amount_ex_tax} they use (section 6.2).

### 3.6 Refunds, chargebacks, duplicates, failures

| Case | Behaviour |
|---|---|
| Refund approval | Single staff up to a configured amount, second approver above; both UNSET refuse (R-04) |
| Refund destination | Original instrument only; never wallet credit, never another account (R-05) |
| Refund before release | Payment-level only; `ord` untouched; no clawback needed |
| Refund requester | The CUSTOMER requests through a token-page refund-request action (UX-C01, e-mail OTP, public route in 04 s6) or staff record it on the customer's behalf; states `requested -> approved -> executed / rejected / exception`. Tests: request inside and outside the window, duplicate request, request after release |
| Refund after release | `chk` emits `refund` event WITH explicit `lines` (never amount-only); `reversalPolicy: order_line` on every offering rule means automatic clawback through the late queue (engine/plan.ts:435). ORDER OF OPERATIONS (outbox): `refund_decision(approved)` writes a durable 'emit ord event' task (idempotent `source_event_id` = refund id) in the same transaction; the provider refund executes; the ord event is emitted; a refused/rejected ord event (e.g. 422 `RETURN_EXCEEDS_PURCHASED` when a chargeback and a refund hit the same unit, ord/event-ingest.ts:100-110) moves the refund to a staff exception queue, never silently ignored. A chargeback + refund collision makes the second one a reconciliation case, not a second reversal. For `manual_bank`, 'executed' = evidence document + a matching statement debit line |
| Refund after commit, before the late item is consumed | The member's 'withdrawable' must not include the reversed money: `pay_payee_blockers` reason `pending_reversal` (04 s5.3); disclosed residual receivable risk (OD-10) |
| Partial-amount refund of a quantity-1 line | Not expressible as volume reversal. HARD RULE (final review): a refund of less than the full commissionable base on a RELEASED sale cannot be executed unless the same `refund_decision` carries a commission-effect decision: reverse fully; reverse by a configured proportion through an `adjustment_origin`; or none with a written reason and a second approver. An `itg` signal is raised on every partial refund of a seller-linked sale and the sale's entries are held from payout selection until the case is decided. Otherwise a seller and a related customer could take a 90% partial refund and keep 100% of the commission. Never an amount-only refund event. Test R-7b: a partial refund without a commission-effect decision is refused |
| Chargeback | Mapped to the existing `chargeback` event; `chargeback_reversed` credits back (volume.ts:95-100) |
| Duplicate purchase | One live subscription per customer per plan; second becomes an upgrade or is refused; repeat one-time purchase warns inside an UNSET window (R-10) |
| Replayed / out-of-order webhook | `payment_event` insert-only dedup + re-query; replay after refund cannot recreate sale or entry (test) |
| Amount/currency mismatch, under/over payment | Exact match only; park `needs_review` (R-11) |
| Late success after expiry | Parked for review, never auto-fulfilled (R-09) |
| Checkout/attempt expiry | `checkout.pending_expiry_minutes`, `payment.attempt_expiry_minutes` UNSET |
| manual_bank | Evidence document sha256, statement-line reconciliation, preparer != confirmer, per-confirmer limit, two-person above threshold (UNSET refuses), `itg` signal on repeated seller-linked manual transfers (R-22) |

Merchant of record, funds holder, VAT/invoice numbering and withholding are not settled here: OD-03, OD-25, CG-10 (COUNSEL-REQUIRED; tax rows only from adviser-confirmed pack rules).

## 4. Subscription lifecycle

Module `sub` (state and history only, no money). Tables: `subscription`, `subscription_cycle`, `subscription_event` (insert-only), `subscription_change`, `dunning_attempt` (insert-only), `subscription_reminder` (unique `(cycle_id, step)`), `subscription_review_item`. The `subscription` row is a guarded current-state projection; history is append-only (X-24 preserved; same technique as `inbound_event_guard`, 0203:55-66). `paid_through` and `state` are derived from paid `subscription_cycle` rows and `subscription_event`s; a nightly job (`sub.projection.check`, 04 s8) recomputes them and compares: a mismatch raises a `subscription_review_item` and blocks recurring-commission eligibility for that subscription until resolved. A trigger test proves a direct UPDATE of `paid_through` outside the guarded function fails.

### 4.1 Subscription states (DB transition trigger)

| From | To | Trigger |
|---|---|---|
| pending | active | verified first payment, in ONE transaction with cycle 1, entitlement, receipt, sale |
| active | past_due | current cycle unpaid at due time |
| past_due | active | cycle paid within grace |
| past_due | suspended | dunning exhausted (access off, recoverable) |
| suspended | active | paid within recovery window (continuation) |
| suspended | expired | recovery window ends (terminal for the term) |
| active | cancel_requested | customer or admin requests cancel at period end |
| cancel_requested | cancelled | `paid_through` reached; entitlement ends then, not at click |
| active / past_due / suspended | revoked | refund or chargeback of the latest cycle (terminal) |

Cycle states: `scheduled`, `due`, `paid`, `failed`, `void`, `refunded`. Lifetime, licence and one-time plans have exactly one cycle and no renewal; they are `active` until revoked (R-S-06).

`origin` in (`paid`, `comp`, `migration`): only `paid` can ever create a commissionable order. Granting `comp` needs `subscription.adjust` plus a second person (R-S-22). Trials and coupons are not in scope; if added later, trial cycles are `comp`.

### 4.2 The single liveness predicate

`sub_is_live(subscription, at)` is true only if ALL: state is `active` or (`cancel_requested` and `at < paid_through`); current cycle is `paid` and its payment verified; `at < paid_through`; `origin = paid`; no open `itg` hold on the subscription or seller. One SQL function, shared by entitlement checks, recurring commission eligibility, MRR, the dashboard "active subscriptions sold" figure and CRM customer status. `past_due`, `suspended`, grace and recovery windows are NOT live for commission purposes (R-S-12).

### 4.3 Cycle arithmetic (PROPOSED DEFAULT, R-S-04/05/08)

- Anchor = activation instant in `market.time_zone`; cycles are `[start, end)`; end-of-month clamps to the last day (a 31st anchor yields the 28th/29th/30th, then returns). Calculated in SQL from `interval_unit`/`interval_count`, never from the UTC cron clock (pg-boss cron is UTC only: lib/jobs.ts:97 per GAP-subscriptions s3).
- Early or late payment: continuous term from the old end if paid within grace, else a new term starting at payment (gap not covered). Configurable `subscriptions.renewal_policy.gap_handling`.
- Renewal price = price snapshotted on the subscription for the current term, not the current list price (R-S-08).

### 4.4 Renewal mechanics

Phase 1 (PROPOSED DEFAULT): pay-link renewal. Job `sub.cycles.generate` (idempotent due-scan, `due <= now()`, no catch-up assumed) inserts the next `subscription_cycle` (unique `(subscription_id, cycle_no)`); `chk` job generates a renewal `checkout` bound to `cycle_id` with a token link that is emailed in reminders. Payment then flows through the same hosted checkout as a first purchase. No stored instruments, no mandate. Phase 2 auto-charge only after provider written eligibility and a provider-held mandate (UNVERIFIED for every Bangladesh gateway); ambiguous outcome keeps `pending` and resolves by `queryStatus`. Auto-renew consent and easy-cancel duties are COUNSEL-REQUIRED (CG-12, OD-15). `enqueue()` cannot pass pg-boss options, so no per-subscription delayed jobs (lib/jobs.ts:70 per GAP-subscriptions s3).

### 4.5 Renewal to sale to commission (the recurring gate)

On verified payment of cycle N, inside one transaction idempotent on `cycle_id`: create `sale` (and later one order `sub:<id>:<n>`, subject to the same hold as any sale, R-S-13). The SKU on the order line is the gate:

| Condition at `paid_at` | SKU used |
|---|---|
| `sub_recurring_eligible(subscription, cycle)` is true AT THE RELEASE INSTANT (not at `paid_at`: under H1 the order is built at release after the hold, so a subscription cancelled, suspended or seller-terminated during the hold must fail; the check is re-run inside the release transaction): subscription live; cycle paid and verified; no refund/chargeback on the cycle; policy version in force with a recurring line for plan x market AND a plan-version rule on the recurring named volume AND `renewal_sku` volume row in force; recurring count within cap; selling position active at release; member agreement accepted | `renewal_sku` (volume row carries the `recurring` named volume) |
| otherwise | `no_commission_sku` (no named volumes, or none attributed) |

A missing volume row holds the order `UNKNOWN_SKU` (fails safe). Defence in depth: (1) the SKU choice at order build; (2) reversal of an eligible cycle through the late queue; (3) daily `sub.integrity.reconcile` re-verifies every recurring entry against its paid live cycle and opens `subscription_review_item` for orphans. The attribution (selling position, `attribution_decision`) is persisted on the subscription at activation so recurring credit does not drift if servicing changes (R-S-16; ord re-derives attribution per order otherwise).

Cap enforcement: 'count within cap' is a read-then-write check and the entry natural key does not enforce it, so two cycles released concurrently (late catch-up payments, batched release job) could both pass at count n-1. The cap is enforced by a per-(subscription, policy line) advisory lock plus a counter row, or a deferred unique constraint on (subscription_id, commissioned_ordinal). A reversed (refunded/charged-back) cycle does NOT free its slot. Chargeback on a NON-latest cycle (chargebacks usually arrive months later): that cycle's entry is reversed and the subscription effect follows the configured policy (state per policy, UNSET); test required. Revocation of the subscription itself remains defined for refund/chargeback of the LATEST cycle.

`renewal_failed` stays refused in `ord` (event-ingest.ts:140-141): a failed cycle has no order, so no entry, no commission, no `recordLate` noise. Failure lives in `subscription_cycle`, `dunning_attempt`, `subscription_event` (E-ADR-DPS-14).

### 4.6 Dunning, grace, expiry (structure only; every offset UNSET)

`subscriptions.dunning_policy` per offering kind is an ordered list of steps. Shape (no values shipped):

```
steps: [ { offset_from_due: <UNSET>, action: remind|retry_link|suspend_access|expire, channel: email } ... ]
grace_access: <UNSET>            # access during past_due
recovery_window: <UNSET>         # suspended -> active allowed until
```

Each retry is a new `payment_attempt`/pay-link. Channel is e-mail only until a real mail transport exists and SMS/WhatsApp have a sender and consent evidence (OD-19). `sub.dunning.advance` writes `dunning_attempt`; `sub.expiry.sweep` expires terms and revokes entitlement. A failed cycle never creates an `ord` order.

### 4.7 Upgrade, downgrade, cancel, reactivate

| Action | PROPOSED DEFAULT (structural) |
|---|---|
| Upgrade / downgrade | `subscriptions.change_policy = at_period_end` for both: recorded as `subscription_change`, effective at next cycle, no money now, no proration, no volume problem (partial credits cannot reverse volume, 0.1). Immediate prorated change is deferred until the volume/proration model is decided (needs integer proration with fixed configured rounding). |
| Commission on upgrade | Commission on the added amount from the next paid cycle; downgrade: no clawback of past cycles; new cycles at new price (R-C8) |
| Customer cancel | `effect` in (`period_end`, `immediate`); stops renewal; access to end of paid time; refund only inside the offering's refund window and only the latest cycle (R-S-19). Cancellation NEVER uses the `ord` `cancelled` event (it reverses all remaining volume: event-ingest.ts, direction/resolveLines) |
| Admin cancel with refund | second approver above a configured amount (UNSET) |
| Reactivation | Inside recovery window = continuation (no new first-sale commission, R-S-17); after it, a new subscription = a new sale |
| Cancel and re-subscribe | Inside window earns no new first-sale commission; velocity signal to `itg` |
| Expiry | Subscription: ends at `paid_through`; lifetime/licence: never expires, revoked only by refund/chargeback/breach (R-S-06) |

### 4.8 Reminders and status tracking

Topic `subscription` (CHECK widening on `notification.topic`, template via `CREATE OR REPLACE notification_template` copying the latest 0701 body) with `subscription_reminder` dedupe; offsets `subscriptions.reminder_schedule` UNSET. Transactional notices are mandatory, marketing separate. Status timeline comes from `subscription_event`. Selling-member visibility of a customer's subscription: offering, status class, next renewal date only; never amounts, failure reasons or contact; hidden until `portal.customer_subscription_visibility` is set (R-S-21; OQ-27 COUNSEL-REQUIRED). Subscription events (`entitlement.granted|extended|suspended|revoked`) go out through the existing signed outbox.

### 4.9 Acceptance checks
J4 with fake clock: renewal paid -> one order -> recurring entry; unpaid -> no order/commission, dunning, suspension, expiry; cancel at period end; refund of latest cycle revokes access and reverses commission; comp/migration earn nothing; cap reached pays nothing; midnight renewal wave measured against the audit lock (0003:56). Full list in 08.

## 5. Service inquiry, quotation and order flow

Module `svc`. Flow: inquiry -> consultation -> versioned quotation -> acceptance -> billing items paid through `chk` -> service order -> milestones/deliverables -> completion. Each step is an append-only event row plus a guarded current-state column.

### 5.1 Inquiry
Public form (honeypot, rate limit, uniform response) or member-submitted referral (`POST /v1/me/service-inquiries`); the member never quotes prices or promises scope and has no quote route (R-S23). `service_inquiry` states: new, qualified, consultation_scheduled, quoted, converted, rejected, expired (purged after an UNSET period). Consultation (final review, founder item 1c): table `consultation_booking` (`svc`, DPS-8; class H + D; fields: inquiry, requested window, scheduled slot, staff assignee, outcome, prospect-consent flag for a member to attend, default = staff only), permission `consultation.manage` (04 s7.2), UX screens (06 UX-C06 request and UX-A11 scheduling), a J3 step between inquiry and quotation, and a dependency on the real e-mail transport (OD-19) for confirmations; staff consult by default and a member may attend only with the prospect's consent (MR-38). A lead never alters attribution or servicer (E-ADR-DPS-20).

### 5.2 Quotation (`quotation_version` state machine, BRIEF s16)

| From | To | Rule |
|---|---|---|
| draft | in_review | above `services.approval_policy` amount (UNSET) a second approver with step-up is required; author is never approver (R-S2) |
| approved | sent | immutable content hash and price snapshot, validity `services.quotation_policy.valid_days` (UNSET refuses to send, R-S1) |
| sent | accepted | token page + e-mail one-time code; terms immutable after; acceptance binds to ONE version hash; double acceptance refused |
| sent | declined / expired / withdrawn | revision = new version n+1, voids n |

Rules: catalogue lines use catalogue prices; custom lines only for plans with `pricing_model = quotation`, each with a generated SKU (R-S3); pass-through costs (ad spend, domains, licences, stock media) are separate lines of class `pass_through`, never commissionable and not reversed with fees (R-S4/S5); scope change needs an addendum version accepted before work or billing changes (R-S15); intake forms cannot collect passwords, API keys or card data (R-S20); gapless human-readable numbering (format UNSET, R-S28). Tax per quotation only from adviser-confirmed rows (R-S17, COUNSEL-REQUIRED).

Payment terms (`quotation_payment_term`): full upfront, deposit plus balance, milestone-linked, instalments, retainer cycles. Percentages/amounts are data on the quote, none shipped as policy (R-S7). Each term becomes a `service_billing_item`, each paid through `chk` as its OWN checkout and its OWN order `svc:<billing_item_id>`.

Referrer, referral code and timestamp are copied onto the accepted quote and used for every billing item of that order; later servicing changes do not move credit unless a governed genealogy case approves it (R-S9, `services.attribution_freeze` default frozen).

### 5.3 Service order (`service_order` states)

`created -> in_progress` on first verified payment (default; `services.quotation_policy.start_on` configurable; starting before payment only by staff override with reason and second approval, R-S6) `-> awaiting_customer -> milestone_review -> in_progress | completed`; any state `-> on_hold | cancelled` with pro-rata per `services.cancellation_policy` (delivered and accepted units, not time; windows UNSET; COUNSEL-REQUIRED, R-S13).

- Milestone acceptance: customer accepts or rejects with reason within `services.milestone_policy.accept_window_days` (UNSET); silence auto-accepts only if `auto_accept` is on (default off); rejection opens a staff review (R-S8). Customer acceptance sets `delivery_accepted_at`, the release condition for service commission.
- Deliverables are allow-listed links or media-store refs; accepted version immutable; members never see deliverables or messages (R-S21, R-S24).
- Delivery teams: RESTRICTIVE assignment RLS; unassigned staff cannot read an order; append-only `service_assignment` (R-S25).
- Retainers/recurring packages are subscriptions of kind `service_retainer` linked to the service order (one renewal engine); recurring commission needs a live, paid-up retainer (R-S12).
- Disputes open a case (new case type via CHECK widening, 0103:7-8) and hold commission on the disputed unit (R-S26). Escrow, a PM suite and credential intake are out of scope.

### 5.4 Commission timing for services
Facts only from `svc`: order, SKU, item class, referrer capture, payment time, `delivery_accepted_at`. Release (4.3/3.3) requires delivery acceptance plus the refund window; basis = net service fee (ex tax, ex `pass_through`). A refunded milestone reverses ONLY that billing unit's order (one billing unit = one order, BRIEF s3.4).

## 6. Commission policy model

Principle (E-ADR-DPS-12, BRIEF s4): the policy layer holds class binding, eligibility flags, caps, recipients and hold keys. It never holds rates. Rates, ladders, depth and notice live only in plan versions (3 different people, period-boundary effect, notice, simulation, goldens: pln/lifecycle.ts:99-248). One source of rate truth. Do not assume one MLM structure for all offerings: each offering binds its own classes, and a market may allow only a subset of kinds.

### 6.1 Tables
`commission_class`, `commission_policy`, `commission_policy_version`, `commission_policy_line`, `offering_commission_binding`, `commission_campaign` (cmn, new). Policy objects have SoD triggers modelled on `plan_version_guard`: author != approver, step-up, effective-dated.

### 6.2 Commission kinds and how each maps to the engine (no engine change in phases 1-6)

| Kind (vision) | Engine primitive (plan data) | Default per market | Gate |
|---|---|---|---|
| direct (seller) | `pay.retail_margin` on a `volume.personal` measure, `orders: 'customer'` | the DEFAULT kind once a policy is active; NOT a legal finding: still COUNSEL-REQUIRED in every market, and no policy activates in a market without a written counsel opinion on file (CG-20) | counsel per market (OD-06, OD-27); self-purchase excluded |
| referral (seller's referrer, single level) | `pay.override` with one level or `pay.percent_by_level` level 1 | OFF | pack `commissions.market_allowed_kinds` + `counsel_confirmed` row; COUNSEL-REQUIRED |
| team (multi-level) | `pay.percent_by_level`, `override`, `generations`, `matching` | OFF | same; pack rule `max_commission_depth`; predicate `commission_depth_exceeds` |
| recurring subscription | a rule on the `recurring` named volume (renewal SKU); any pay rule | OFF until cap set | policy AND renewal-SKU row AND live paid subscription (4.5); seller only; upline recurring OFF |
| service | rule on `amount_ex_tax` with `excludeItemClasses: [pass_through]` | per policy | `item_class` widening; hold until delivery acceptance |
| performance bonus | `pay.percent_of_measure` + ladders + `limit.*` + `cap` | per policy | verified sales volume only. `enrolment_only_pay` (cpl/guardrail-checks.ts:41-44, 95) catches ONLY enrolment-only measures and explicitly does NOT match a positive volume threshold triggered by recruits' purchases; it also skips `pay.matching`. So recruit-linked pay is excluded by the allowed-kind list and by NEW predicates (DPS-3 exit): `recruit_window_pay` (any payout keyed to the buyer's enrolment window) and `self_purchase_upline_pay` (upline pay on a downline member's own purchase), with tests that a new recruit's own purchase earns no one anything |
| campaign incentive | `pay.flat`, `pay.one_time`, `pay.pool` compiled from `commission_campaign` into a plan version (`pay.fast_start` and `pay.matching` REMOVED from the allowed list: `fast_start` pays the upline tiers on every order by a buyer inside a window after that buyer's enrolment, `packages/engine/src/primitives/fast-start.ts:1-47`, i.e. a bonus keyed to recruiting whose qualifying order can be the recruit's own purchase; gated as 'recruit-linked, OFF, COUNSEL-REQUIRED') | per campaign | mandatory company `cap` (rule kind `cap` exists, engine/plan.ts:21-26); no cap value = cannot activate; start/end on period boundaries; paid on sales only |

Recruitment, registration, training, comp, migration and trial NEVER create entries. A structural DB invariant forbids a `commission_entry` without a paid `order_line` (CG-16). Honest statement of what this proves: no entry without a paid line. It does NOT by itself prove that pay is not recruit-driven; that is the job of the allowed-kind list, the predicates above and counsel review.

### 6.3 `commission_policy_line` fields

| Field | Meaning | Default |
|---|---|---|
| `class_id` / `kind` | One of 6.2 | - |
| `rule_key` | Rule in the plan version in force that pays this line | required |
| `volume_name` | Named volume written to `product_volume_map` at activation | required |
| `basis` | `amount_ex_tax` (percentage classes) or `per_unit_volume` (flat bounty classes) | per class; spike (b) |
| `self_purchase` | Pay on a member's own purchase | false (OD-22); never for referral/team/recurring |
| `recipients` | `seller` / `seller_referrer` / `upline_depth_n` | `seller` only |
| `hold_key` | Selects `commissions.eligibility_hold` entry | required |
| `max_cycles` / `max_months` | Recurring cap | UNSET = no recurring commission |
| `requires_live_subscription` | Gate 4.5 | true for recurring |
| `agreement_version_required` | Seller must have accepted commission schedule/earnings disclosure | current |
| `disclosure_text_key` | Member-facing text | required to activate |

### 6.4 Activation gate (preflight; all testable)
A policy version is REFUSED unless: (1) a plan version in force at the effective date has a rule `rule_key` on `volume_name`; (2) the market's allowed-kinds pack rule contains the kind; (3) if the market is in `restricted_jurisdiction`, `market_legal_review = counsel_confirmed` and the pack row names the kind and depth (DB function/trigger, CG-03; empty pack = incomplete; risk acceptance cannot substitute); (4) every offering bound has a refund policy and eligibility hold resolved; (5) for recurring, a cap and renewal-SKU volume rows exist; (6) second person + step-up; (7) effective at a period start, never retroactive; (8) activation writes `product_volume_map` rows through the `ord` facade writer (to be exported in DPS-2; today `setVolumes` is internal to `ord`, 04 s2.2) which only changes a SKU from now on and after its latest row (`VALID_FROM_INVALID`, `VOLUME_ROW_EXISTS`, `ord/product-volumes.ts:53-84`): a back-dated or period-boundary-aligned volume row for a SKU that already has rows is REFUSED, so a policy for a SKU with existing rows activates at the next period boundary after the row's `valid_from`, never earlier (test).

### 6.5 Rate-change workflow ("plan-change helper", DPS-4)
Approved policy or rate change request -> helper drafts a plan version (draft) with the named rules -> existing governance (3 people, notice, golden, simulation, period-boundary). The founder is told plainly: rate changes take effect at a period boundary after notice (`plan.activation_notice_days`); shortening notice is COUNSEL-REQUIRED (OD-16). A later engine rate-table kind is deferred behind byte-identical goldens.

### 6.6 Windows and holds (all UNSET; unset refuses)

| Window | Setting | Default structure |
|---|---|---|
| Eligibility hold (refund window and, for services, delivery acceptance) | `commissions.eligibility_hold` keyed by offering kind | commission credited after the LONGER of refund window and delivery acceptance (R-C2); the 10-day/72-hour figures in repo notes are secondary and COUNSEL-REQUIRED |
| Clawback window | `commissions.clawback_window` | full reversal by integer quantity on refund/cancel/chargeback; unrecovered stays receivable (R-C10) |
| Approval | run commit by a person other than preparer and requester | existing: comp/commit.ts, not relaxed |
| Run cadence | weekly calendar, optional automatic run REQUEST job, human commit (`commissions.auto_run_request`) | R-C20 |
| Fraud velocity | `commissions.fraud_review_policy` | unset = only signal-match flags apply |
| Allowed kinds | `commissions.market_allowed_kinds` | direct seller-only (R-C5/6) |

### 6.7 Commission base (R-C9, OQ-C6)
Net of tax, discount and pass-through. Percentage classes use `amount_ex_tax`; flat classes use a per-unit volume. The order snapshot loads tax as 0 (comp/snapshot.ts:211-212 per GAP-commission s3.3, not re-read here), so the options are (i) a tax-exclusive amount on the order line, which breaks order = sum of lines equality and refund arithmetic, or (ii) per-unit-volume (flat) classes only. Spike (b) is a hard DPS-4 entry criterion for percentage classes (3.5).

## 7. Commission entry, status, and ledger mapping

### 7.1 Entry (immutable fact) - `commission_entry`

| Field | Source |
|---|---|
| `reference` | opaque random unique code, assigned at `sale_line` creation and reused here; never `position_ref` (global enumerable sequence, 0200:37-38) |
| `seller_position_id`, `referrer_snapshot` | attribution decision; referrer is DISPLAY snapshot only, the engine decides payees |
| `payee_position_id`, `beneficiary_participant_id` | NOT NULL, set-once: whose entry this is (an upline/team/referral payee is not the seller). The member S policy and the breakdown route key on `beneficiary_participant_id`; without them an upline entry would be invisible to its payee or visible to the seller |
| `customer_participant_id` | id only, no customer PII on the entry; NOT part of the member-visible projection for a payee who is not the seller (display alias only) |
| `offering_id`, `plan_id`, `sku`, `policy_version_id`, `commission_class_id` | frozen at sale |
| `basis_minor`, `basis_kind` | net of tax/discount/pass-through |
| `order_line_id` | NOT NULL, set-once |
| `cycle_ref` | for recurring: subscription cycle |
| UNIQUE natural key | (sale line, payee position, rule key, cycle) |
| NO amount column | amounts exist only as `commission_entry_allocation` of calculated `result_line` rows |

DECIDED (final review, E-ADR-DPS-09 as amended; `04` s13.3/13.4 and `03` CE-11/CE-16 rewritten to match): the earlier brief wording showed entry status `pending(hold)` and "entry cancelled" for a refund in the hold, while also requiring `order_line_id NOT NULL`. Under H1 the order does not exist during the hold. `cmn` therefore creates entries AT RELEASE ONLY (when the order line exists), preserving the "no commission row without a paid order line" invariant. During the hold the member sees a PROJECTION of `sale`/`sale_line`/`sale_event` with its reserved `reference`, status `pending - waiting for refund period` (per-transaction record from the moment of sale: reference, seller, referrer snapshot, offering, policy text, status), and a refund in the hold appears as `cancelled - refunded before eligibility`, written as a `sale_event`, not a cmn row. The projection is NOT a plain view: `sale_line` is RESTRICTIVE `portal_hidden` (class H) and a view carries no portal-owner predicate, so it is a SECURITY DEFINER function (or a security-invoker view over S-class tables only) that filters on seller/payee = `app_participant_id()` and returns only reference, status, offering display name and date; canary test in the horizontal sweep: member B's held sale is absent for member A. Alternative (rejected here): nullable set-once `order_line_id` with a CHECK that any status beyond `hold` needs it, matching GAP-commission s4.1.

### 7.2 Allocation and reconcile
After a run is `calculated`, job `cmn.entries.allocate` replays the stored snapshot read-only and maps each `result_line` to entries by largest remainder (ties by order-line id, MONEY I-11). Allocation rows carry `run_id` and the calculation id and key 'one allocation per (run, calculation, entry)'; a recalculated or discarded run marks its allocations `superseded` (new insert-only status row) and displayed amounts come only from the run's CURRENT calculation (04 s5.1 step 12). Reversals are NOT pro-rata: a late reversal is the difference between two replays of the original period (`comp/late.ts`), which is non-linear for tiered, ladder, cap, limit, pool and percent-of-measure rules and can exceed or fall short of the reversed entry's allocation or move other entries' amounts. v1 therefore defines an entry-level reversal as the engine's per-line delta attributed to the reversed order line's entries, labels per-entry reversal numbers 'indicative', and keeps run-level and statement amounts authoritative. Negative lines use the same largest-remainder rule with ties by order-line id. `commission_reconcile` adds: sum(reversed per run) = sum(negative adjustment lines consumed). Property tests include a refund that crosses a ladder threshold and +/-1 minor-unit drift across repeated allocation and reversal. Period-scope lines (flat, one_time, pool, rank bonus) get `scope = 'period'` entries. `commission_reconcile` proves sum(allocations per line) = line amount and sum(lines) = run gross (same control as 0404:128-136). ADVISORY (a visible review item for the approver) until two consecutive clean pilot runs; then a hard commit gate by separate ADR with audited second-person override (CG-17). `comp/commit.ts` staleness gates are NOT edited in DPS-4. Allocation replay cost is DPS-0 spike (d).

### 7.3 Status transitions mapped to ledger postings

Status is insert-only `commission_entry_status` events (no updates). Member-facing statuses: pending / approved / paid / reversed / cancelled; `pending` carries a reason: `hold`, `awaiting_run`, `awaiting_approval`.

| Transition | Trigger (existing fact) | Ledger posting | Notes |
|---|---|---|---|
| (none) -> projection 'pending - waiting for refund period' | sale verified | none | projection from `sale`/`sale_event`, no cmn row (7.1) |
| (projection) -> entry created pending/awaiting_run | release job: hold elapsed, no itg hold, delivery accepted (manual_bank: statement line matched); order ingested | none | `ord` order created and entry written in the same transaction; period open |
| awaiting_run -> pending/awaiting_approval | run `calculated`, allocation + reconcile done | none | amount visible now, labelled "calculated, not yet approved, not payable" |
| awaiting_approval -> approved | run `committed` by a second person; job `cmn.entries.on_commit` | `run_committed` via `led_post_run`: Dr commission_expense; Cr payee_payable (net) and withholding_payable; receivable netting (0404:113-169, per audit ledger_payouts) | approval is per run, not per line; view falls back to run state if the job lags |
| approved -> paid | payout instruction `settled` for the payee; job `cmn.entries.on_payout` | `payout_instructed`: Dr payee_payable / Cr payout_in_transit; `payout_settled`: Dr payout_in_transit / Cr settled_clearing (0605:96-105) | payouts pay whole `payee_payable` (or the full withdrawable at request time), not per entry, so "paid" is derived FIFO by run order and DISCLOSED to members |
| paid -> approved (payout returned/failed) | `payout_returned` / `payout_failed` | reverse to payee_payable | entry reverts to approved |
| pre-release -> cancelled | refund/cancel/integrity decision before release | none | never reaches ledger |
| awaiting_run/approval -> cancelled | same-period event reverses 100% (volume.ts:83-117) | none | allocation shrinks to zero |
| any post-commit -> reversed | late item -> negative `adjustment_origin` consumed by a committed run; job `cmn.entries.on_late_consume` | negative line in `run_committed`; remainder booked to `clawback_receivable`; later netted against future gross; `write_off`: Dr write_off / Cr clawback_receivable (0605:104-105) | reversal amount = the engine's per-line delta attributed to the entry ('indicative' at entry level, section 7.2); `reversed_minor <= allocated` holds only for linear rule kinds (retail_margin, flat per unit) and is NOT an invariant otherwise |
| receivable unrecovered | write-off case, two-approver threshold | `write_off` | never a bank debit (X-04); recoverability on member exit COUNSEL-REQUIRED (OD-10, E-ADR-DPS-17) |

Per-entry statuses never edit a money table. Withholding stays per committed run; entries show gross and the net exists only at settlement (CE-26; non-position referrers are a tax-adviser question, OD-25).

### 7.4 Reversal completeness (every row asserts an entry status event and ledger-neutral clawback)

| Event | Entry effect | Ord effect |
|---|---|---|
| Refund inside hold | cancelled (sale_event) | none |
| Refund after release, period open | cancelled or reduced allocation | `refund` event with lines |
| Refund after commit | reversed (late queue) | `refund` event with lines -> late item -> negative line |
| Refund after payout | reversed + receivable | same; netted against future commission |
| Cancellation of service unit | reversed for that unit | refund event with lines for that billing order |
| Chargeback / chargeback reversed | reversed / restored | chargeback / chargeback_reversed events |
| Failed renewal | no entry ever | none (`renewal_failed` stays refused) |
| Subscription expiry/cancel | no further entries | none |
| Goodwill partial credit | per adjustment case | adjustment case with SoD, not an order event |
| Seller terminated before release | follows `customers.reassignment_rule`; no credit if none (R-C13) | per rule |

### 7.5 Transparent breakdown format (member view)

Route `GET /v1/me/commissions/:id` (portal_self; other members' entries 404), list `GET /v1/me/commissions`, summary `/summary`. Reuses comp/explanation.ts (template over stored compact trace, other members' identities removed) and comp/statements.ts. Shape:

```
reference:        CE-8F3K2Q9T            (opaque; not a position ref)
status:           pending | approved | paid | reversed | cancelled
status_reason:    hold | awaiting_run | awaiting_approval | refunded_before_eligibility | self_purchase | ...
sale:             { offering, plan, sale_date, customer: "Customer ...<display alias per visibility policy>" }
basis:            { gross_minor, tax_excluded_minor, discount_minor, pass_through_excluded_minor, commissionable_base_minor }
rule:             { kind, rule_text (renderRule), rate_text (from approved commission schedule), caps_and_limits_applied[] }
amount:           { state: "not_yet_calculated" | "calculated_not_approved" | "approved" | "paid" | "reversed",
                    allocated_minor | null, reversed_minor, rounding_note, allocation_share }
run:              { period, run_ref } | null
timeline:         [ {at, status, reason_code} ... ]          # insert-only events
settlement:       { gross, clawback, adjustment, withheld, net } # only after commit, from run_settlement/tax_line
disclosure_url:   link to the published earnings disclosure (null until published: comp/statements.ts:192)
```

Rules: amount only once a run has calculated it, labelled "recorded / calculated, awaiting approval, not payable"; no projection, "earn up to", calculator or ranking (X-01/X-02, BR-HON-01); team entries show level counts, never other members (genealogy visibility policy). Reason codes for ineligibility are plain language and localised (en, bn, de). Pending display stays OFF until the wording ADR (E-ADR-DPS-07) and counsel (`commissions.provisional_display`).

## 8. Integrity rules binding the above

| ID | Rule | Control |
|---|---|---|
| R-1 | Commission needs a verified paid order line | DB CHECK/FK; no entry without `order_line_id` |
| R-2 | Self-purchase earns no referral/team/recurring; direct-on-own default OFF | `self_purchase` flag; entry recorded with reason code; buyer-type path excludes `customer` measure (attribution.ts buyer path, GAP-commission 3.2) |
| R-3 | Duplicate transaction | natural keys (`UNIQUE(tenant, source_system, source_order_id)` 0203:111, `UNIQUE(provider, provider_payment_id)`, entry natural key), advisory locks, Idempotency-Key |
| R-4 | Fake sale / related party | `itg` signals: shared fingerprint, same payment instrument, same device/e-mail/phone digest between seller and customer -> hold for review (never silent block of a sale); under H1 a flagged sale is simply not released |
| R-5 | Artificial subscription activity | `origin` flag; `sub_is_live`; resubscribe velocity; daily reconcile |
| R-6 | Manual commission edits | none; only existing adjustment case with SoD |
| R-7 | Refund events always carry lines | `chk` facade type + test; amount-only refund on a commissionable line is a blocking exception |
| R-8 | Forged first-party sales | `platform*` refused in `apiSourceSystem`; test that an API key cannot write `platform:dps` or `platform_dps`; platform source has strict (non-store) refund semantics (04 s5.2) |
| R-9 | Recruitment-only / recruit-linked commission | no rule kind keyed on enrolment count in offering policies; `pay.fast_start`/`pay.matching` not allowed kinds; predicates `recruit_window_pay` and `self_purchase_upline_pay` (DPS-3 exit; tests that a new recruit's own purchase earns no one anything); guardrail predicates `commission_without_paid_sale`, `recurring_without_live_subscription`, `commission_depth_exceeds`, `participant_fee`, `self_referral` staged at `reported`/future `effective_from` with a golden proving existing plans unaffected (cpl/guardrails.ts evaluates on every draft save) |
| R-10 | Campaign abuse | company `cap`; sales-linked only; period-boundary dates |

## 9. Configuration register (all UNSET; none ships a value)

| Key | Area | Meaning |
|---|---|---|
| `commissions.eligibility_hold` (by offering kind) | cmn | refund/delivery hold; unset refuses live sales |
| `commissions.market_allowed_kinds` | cmn/lgl | kinds permitted per market |
| `commissions.clawback_window`, `commissions.self_purchase`, `commissions.fraud_review_policy`, `commissions.provisional_display`, `commissions.auto_run_request`, `commissions.status_visibility` | cmn | see 6.6 |
| `orders.attribution_precedence` (EXISTS, no default), `orders.new_buyer_type` (exists) | ord | must be set before any live sale (OD-07) |
| `checkout.pending_expiry_minutes`, `checkout.duplicate_purchase_policy`, `checkout.guest_allowed_offering_kinds`, `checkout.velocity_policy`, `checkout.referral_capture_window_days` (null = same session) | chk | OD-08 first-touch is the PROPOSED DEFAULT policy, window unset |
| `payments.webhook_tolerance_seconds`, `payments.event_retention_days`, `payments.manual_confirm_policy`, `payment.attempt_expiry_minutes` | pmt | 300 s in provider-webhook.ts:9 is a precedent, not a decision |
| `refund.policy` (by offering kind, effective-dated), `refund.policy.second_approver_above_minor` | pmt/chk | OD-09 |
| `subscriptions.renewal_policy` (mode, anchor, gap_handling, price_change_notice_days), `subscriptions.dunning_policy`, `subscriptions.reminder_schedule`, `subscriptions.change_policy`, `subscriptions.cancellation_policy`, `subscriptions.recurring_commission_policy` (hold, cap, orphan_rule), `subscriptions.job_batch_limit` | sub | OD-15 |
| `entitlement.grace_days_after_failed_renewal` | sub/chk | |
| `services.quotation_policy` (valid_days, start_on, numbering), `services.approval_policy`, `services.milestone_policy`, `services.cancellation_policy`, `services.retainer_policy`, `services.inquiry_policy`, `services.integrity_policy`, `services.attribution_freeze` (default frozen), `services.link_allowlist` | svc | |
| `catalog.publish_approvals_required`, `catalog.price_change_scope`, `catalog.price_change_notice_days`, `catalog.commission_visibility`, `catalog.restricted_terms`, `catalog.demo_host_allowlist`, `catalog.allow_membership_offerings` (=false), `catalog.price_tax_display`, `catalog.category_max_depth`, `catalog.testimonial_reverify_days` | cat | |
| `portal.customer_subscription_visibility`, `portal.customer_contact_visible` (exists) | portal | hidden when unset |

New permissions (CANONICAL NAMES ARE THE REGISTER IN `04` s7.2; names below are superseded where they differ, e.g. `commission_policy.approve` = `commission_policy.activate`, `subscription.adjust|approve` = `subscription.manage`; via the 0106..0703 role-migration recipe; base roles never renamed; each needs a support-session exclusion decision, support/sessions.ts:19-38): `offering.read|manage|publish`, `commission_policy.read|manage|approve`, `commission.read|review`, `commission_campaign.manage`, `subscription.read|manage|adjust|approve`, `service_inquiry.read|manage`, `consultation.manage`, `quotation.read|manage|approve`, `service_order.read|manage|cancel`, `delivery.read|manage`, `service_review.decide`, `refund.approve`. Existing `product.manage` unchanged. Details of RBAC pinning live in 04.

## 10. Conflicts, counsel items, unknowns

| Item | Treatment |
|---|---|
| X-03/DEC-03, X-13, X-16/DEC-13, X-17, X-20/DEC-20 | superseding ADRs (E-ADR-DPS-01..06, 16); see 02 |
| Direct, referral, team, recurring commission in ANY market | COUNSEL-REQUIRED per market (CG-20, OD-27); Bangladesh additionally CR-1..CR-14 (AQ-BD-01..04 are vendor-framed and restated as CR-3/CR-4, so they do not by themselves unlock it); market stays draft; code enforcement via `market_legal_review` (CG-03) |
| Member motivation loop (final review) | A member sees a sale but no commission AMOUNT until a weekly run is calculated and committed after the (UNSET) hold, and 'pending commissions' stays OFF until the wording ADR and counsel (MR-51). The governing decision (OD-32) is added to the founder list. Mitigation that needs no amount: every sale shows a DATED status timeline (recorded, hold ends on <date>, in next run, approved, paid). Whether a policy-derived accrued amount labelled 'not payable' may be shown is OD-32. Reusing the batch engine (E-ADR-DPS-09) is what costs this visibility, and the founder trades it knowingly |
| Merchant of record, funds holder, VAT/invoice, withholding, auto-renewal and cancellation duties, refund/cooling-off values, refund-after-payout recovery | COUNSEL-REQUIRED / tax adviser (OD-03, OD-09, OD-10, OD-15, OD-25, CG-10, CG-12) |
| Percentage vs flat volume basis; `fulfilled_at` driving `credited_at` for a SaaS and a service plan; allocation replay cost; payout path with full-payable-only | UNVERIFIED; DPS-0 spikes (a)-(e) with recorded pass/fail and fallback |
| Pending-commission display vs X-01/X-02 wording tests | OFF until ADR-07; amount only after calculation |
| Per-entry "paid" with FIFO | disclosed; revisit only if partial withdrawals ever approved (not in scope) |
| Entry-at-release vs entry-at-sale | DECIDED: entries at release only (7.1; E-ADR-DPS-09 as amended); 04 and 03 aligned |

## 11. Worked examples (ILLUSTRATIVE NUMBERS ONLY)

All figures below are arbitrary arithmetic to show mechanics. They are NOT proposed rates, prices, windows or earnings expectations. "CUR" is a placeholder currency with 2-decimal minor units. "r" is an illustrative rate. "H" is the unset eligibility hold. Dates are relative (T0, T0+H).

### 11.1 J2: direct product sale, full chain
Assumptions: plan price 100000 minor ex-tax (= 1,000.00 CUR), no discount, tax outside the base, direct line on `amount_ex_tax`, illustrative rate R (a test fixture, NOT a policy; the 7.3% implied below is deliberately arbitrary arithmetic), run weekly.

| Time | Event | Result |
|---|---|---|
| T0 | Customer pays; webhook verified, exact match | sale `verified` -> `held`; reference CE-A1 reserved; member sees `pending - waiting for refund period`, amount "not yet calculated" |
| T0+H | Hold elapsed, no itg hold | release job: `ord receive()` order `chk:<sale>` with `fulfilled_at` = release; entry CE-A1 created (basis 100000), `pending/awaiting_run` |
| Run N calculated | Engine computes seller's `pay.retail_margin` line = 7300 (illustrative); allocation to CE-A1 = 7300; reconcile ok | `pending/awaiting_approval`, amount "calculated, not yet approved, not payable" |
| Run N committed (second person) | `led_post_run` | CE-A1 `approved`; Dr commission_expense 7300 / Cr payee_payable 7300 (assuming no withholding) |
| Payout batch instructed then settled | `payout_instructed` / `payout_settled` | CE-A1 `paid` (FIFO derived, disclosed) |

### 11.2 Allocation rounding (largest remainder)
Same seller, three released orders in run N with bases 3333, 3333, 3334 (sum 10000). Illustrative R gives one result line of 730. Exact shares: 243.309, 243.309, 243.382. Floors: 243, 243, 243 = 729; remainder 1 goes to the largest fractional remainder (.382) -> allocations 243, 243, 244, sum 730 = line amount. Equal fractions break ties by order-line id (deterministic, replay-stable).

### 11.3 Refund before release
Same sale as 11.1; customer refunded at T0+x where x < H. Payment refunded to original instrument; sale `refunded_in_window`; `ord` never touched; no cmn entry; member sees CE-A1 `cancelled - refunded before eligibility`. No ledger rows. Replaying the payment webhook cannot recreate the sale.

### 11.4 Refund after commit and after payout (reversal and receivable)
CE-A1 was `paid` (allocation 7300). Refund approved later (refund of the full unit; a partial-amount refund would first need a commission-effect decision, 3.6); `chk` emits `refund` event WITH line 1; committed period -> late item -> negative `adjustment_origin` (-7300). Run N+k consumes it; seller has no other gross: payable 0, so the whole 7300 books to `clawback_receivable`; CE-A1 shows `reversed` (entry-level amount indicative, 7.2), receivable ageing visible. Run N+k+1: seller earns 5000 gross on other sales; 5000 is netted against the receivable (payable 0, receivable 2300). No bank debit. If never recovered: write-off case with two approvers: Dr write_off / Cr clawback_receivable. Recoverability if the member has left: COUNSEL-REQUIRED. The window between commit and consumption of the late item is controlled by `pending_reversal` in `pay_payee_blockers` (04 s5.3).

### 11.5 J4: recurring commission with a cap
Illustrative policy: recurring line with `max_cycles = 3` (cap counts commissioned renewal cycles only; first purchase is a separate direct line). Monthly plan, first sale cycle 1 earns the direct line. Renewal cycles:

| Cycle | Situation at `paid_at` | SKU | Entry |
|---|---|---|---|
| 2 | paid on time, subscription live | renewal SKU | recurring entry 1 of 3 |
| 3 | unpaid at due: `past_due`, dunning | none | no order, no entry |
| 3 (late) | paid inside grace, subscription returns to `active`, live at `paid_at` | renewal SKU | recurring entry 2 of 3 (credited at `paid_at`) |
| 4 | paid on time | renewal SKU | recurring entry 3 of 3 |
| 5 | paid on time, cap reached | no-commission SKU | none |
| 6 | subscription `suspended` then `expired` after dunning | none | none |
Cap counting by commissioned cycles (not calendar cycle number) is a PROPOSED DEFAULT needing business confirmation. Cycle 4 later refunded: its entry is reversed through the late queue and, if the subscription is revoked (latest cycle refund), entitlement ends.

### 11.6 J3: service with pass-through
Quote (illustrative): fee line 200000 minor; pass-through ad spend 50000 minor (class `pass_through`); payment terms: billing item 1 (fee deposit) 100000; billing item 2 (fee balance + pass-through) 150000 (100000 + 50000). Percentages/splits are data on the quote, not policy.

| Step | Result |
|---|---|
| Quote v1 approved, sent, customer verifies by e-mail code, accepts v1 hash | referrer and code frozen on the accepted quote |
| Deposit paid | order `svc:BI-1`, line SKU service fee, commissionable base 100000; service order `in_progress`; sale held |
| Milestone accepted by customer | `delivery_accepted_at` set; hold clock proceeds; after refund window release to `ord` (credited at release) |
| Balance paid | order `svc:BI-2`: fee line 100000 (commissionable), pass-through line 50000 (`excludeItemClasses` -> not in base) |
| Milestone 2 refunded | only order `svc:BI-2` reversed (event with lines); BI-1 unaffected; partial goodwill instead = adjustment case, not an order event |
Commission per unit follows the service line's plan rule; no escrow; the member never sees deliverables or messages.

### 11.7 Self-purchase
A member buys their own plan. Sale and order are recorded (the buyer path attributes as `buyer`, not a `customer` order), `self_purchase = false` -> entry shows `cancelled - own purchase, not commissionable` with a reason code, no allocation. No referral/team/recurring ever on own purchase.

### 11.8 Transparent breakdown rendered (illustrative values)
```
Commission CE-A1 - Pro plan (monthly), sold 12 Mar (illustrative date)
Status: approved
Sale price excluding tax:        1,000.00
Discount / pass-through removed:     0.00
Commissionable base:             1,000.00
Rule: Direct sale commission, rate per your Commission Schedule v3 (link)
Calculated in weekly run 11:      100.00      Rounding: share 100.00, remainder 0
Reversible until:                 period close and refund policy (see policy)
Timeline: sale verified -> refund period -> released -> calculated -> approved
```
Rates in a real screen come from the approved commission schedule, never from this document.

## 12. Acceptance criteria summary (detail in 08)

1. Admin creates a product and a service plan and publishes via two people with no developer; publish refused for each missing precondition in 2.2.
2. J2 end to end on sandbox: link -> verified payment -> hold -> release -> entry -> run calculated -> allocation reconciles to the minor unit -> second person commits -> approved; engine goldens byte-identical.
3. Reversal matrix 7.4 each asserts an entry status event and ledger-neutral clawback; forged `platform:dps` via API key refused; replayed webhook after refund cannot recreate a sale.
4. J4 with fake clock per 4.9 and 11.5; recurring enabled only where the pack allows; upline recurring OFF; reconcile finds zero orphan recurring entries.
5. J3 per 5 and 11.6: quote terms immutable after acceptance; tampered price and double acceptance refused; unassigned staff cannot read the order.
6. No rate, window, threshold or fee ships in code or migrations; every key in section 9 is UNSET and its dependent action refuses.
