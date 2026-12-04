# Gap analysis: Customer checkout, payments and orders

Area: discover > details > compare plans > select > register/login > pay > confirmation > access > renewal reminders; customer accounts (guest or registered); Bangladesh-suitable payment integration (adapter model); order tracking; payment webhooks; duplicate purchase/idempotency; failed payments; refunds; mapping onto the existing order/ingestion model.

Date 2026-11-29. Read-only analysis; no source changed. Evidence format `path:line`. UNVERIFIED = not confirmed in files read. COUNSEL-REQUIRED = only counsel / tax adviser can settle it. PROPOSED DEFAULT = my proposal, to be stored as approved configuration, needs business confirmation; no number below is a recommendation or a fact. Repo legal research is screening grade (secondary sources, no counsel review): `research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:9`.

Path shorthand: `A/` = `apps/api/src/` (modules cited as `A/modules/<name>/`), `M/` = `packages/db/migrations/`, `RC/` = `research-completion/`.

---

## 1. Verdict

1. **The sink exists, the front door does not.** `ord` is a strong, tested order-fact sink (natural-key dedup, hold queue, immutable facts, refund/chargeback/cancel events with quantity guards, late queue, attribution, outbox). It is fed only by API keys or signed Shopify/WooCommerce webhooks and "never prices, collects or refunds money" (audit `orders_ingestion.md` s1). There is no catalogue, cart, price/tax calculation, payment capture, payment webhook, payment record, invoice, customer login, entitlement, order-tracking or renewal job.
2. **Do not build a parallel order model.** A paid checkout should call `receive()` (exported by `A/modules/ord/index.ts`, same facade the connectors use at `A/modules/int/webhook-inbound.ts:9`) under a new reserved first-party source namespace. `sales_order`/`order_line`/`order_event` stay the single sales-fact ledger the commission engine reads. Pre-payment state (cart, payment attempt, failed payment) lives in NEW tables and never becomes a `sales_order` (sales_order is write-once: `M/0203:117-118`).
3. **The payment-provider decision is the real critical path, not code.** Repo research says mainstream card processors prohibit or restrict MLM merchants (`engineering/reference/phase_a/P2_PAYMENT_PROVIDER_SCREEN.md:15,27-28`: Stripe "Prohibited", PayPal "pre-approval"). For Bangladesh, `RC/72:42-49` found only: bKash Corporate Disbursement (payout, eligibility unknown), SSLCommerz (onboarding page only, no business-type restrictions on the page read), Nagad/BEFTN not read; "No adapter until AQ-BD-01 is answered" (RC/72:70-72). Collection-side APIs of any Bangladesh gateway were NOT researched (UNVERIFIED). A provider research + written-eligibility step (AQ-01, a recorded launch blocker) must precede any adapter code beyond sandbox.
4. **Hard blockers needing superseding ADRs before build:** X-13/DEC-06 (no storefront), X-16/DEC-13 (no customer accounts), X-03/DEC-03 (no funds held; merchant of record), X-20/DEC-20 + Bangladesh legal position (COUNSEL-REQUIRED), and the code-enforced `pay/**` no-network rule (`A/modules/pay/network-guard.test.ts:5-7`). Selling digital products/services to end customers is a different legal question from paying commissions; the referral-commission structure is the separate, larger COUNSEL-REQUIRED item.
5. **Safest sequencing:** (a) ADRs + provider eligibility + merchant-of-record decision; (b) payment domain with sandbox adapter only (mirrors how payouts were built, `A/modules/pay/dispatch.ts:25-28`); (c) platform-source order ingestion + paid-order -> commission fact; (d) real adapter(s) after written eligibility.

---

## 2. What exists (verified) and is reusable

| Asset | Evidence | Reuse for |
|---|---|---|
| `receive()` natural-key pipeline: advisory lock, replay 200 / conflict 409 persisted, hold `UNKNOWN_SKU`/`ORDER_NOT_FOUND`, auto-release, audit | `A/modules/ord/inbound.ts:76-80,103,234-251` (audit), exported `A/modules/ord/index.ts:17-18` | Paid checkout -> order; renewal -> order; refund -> event |
| Immutable `sales_order` (facts fixed), `order_line`, `order_event` (insert-only), `UNIQUE(tenant,source_system,source_order_id)` | `M/0203:77-139,111` | Sales ledger; keep unchanged |
| `inbound_event.source` CHECK `^(api\|connector):...`, `created_by_type IN (user, service_account, system)` | `M/0203:36,48-49` | **Needs widening** for a first-party source; `system` actor already allowed |
| `apiSourceSystem` refuses `shopify:`/`woocommerce:` | `A/modules/ord/schemas.ts:11-12` | Extend to reserve the first-party namespace so API callers cannot forge platform sales |
| Event types refund/return/exchange/chargeback/chargeback_reversed/cancelled; quantity guards in code and DB (OR001) | `A/modules/ord/schemas.ts:52`, `M/0203:148-149,180-216`, `A/modules/ord/event-ingest.ts:88-112` | Customer refunds, cancellations, gateway disputes |
| `renewal_failed` accepted by schema but refused 422 `EVENT_TYPE_NOT_SUPPORTED` | `A/modules/ord/event-ingest.ts:139-142` | To be implemented with subscription area |
| Amount-only refunds carry no volume reversal (blocking review exception) | `A/modules/ord/event-ingest.ts:91`, audit s5 | Platform must always emit refunds with lines |
| Late-transaction queue + adjustment origins + clawback_receivable | `A/modules/ord/late.ts:15-35 [line UNVERIFIED: file has 34 lines]`, `A/modules/comp/late.ts`, `M/0203:219-277` | Refund after commission committed/paid |
| Attribution: buyer-owned position credited to self (`source='buyer'`), servicer, `link`/`code` hints, conflict flag; `orders.attribution_precedence` (no default) | `A/modules/ord/attribution.ts:17-30,65-99`; `A/modules/ten/settings.ts:131-137` | Referral capture at checkout; self-purchase rule |
| `par_create_customer` auto-creates end-customer participant from `external_ref`; `orders.new_buyer_type` setting | `M/0205:100-120`; `A/modules/ord/order-checks.ts:87-107` | Guest and registered customer identity (no new person table) |
| `Idempotency-Key` wrapper + `idempotency_key` table (no purge job found) | `A/lib/idempotency.ts:46-107 [line UNVERIFIED: file has 88 lines]`; `M/0005:89-97` | Checkout, pay, refund endpoints |
| Signed provider webhook with 300 s timestamp window + per-event-id dedup + raw-body parser + sealed secret | `A/modules/int/provider-webhook.ts:9-15,30-60 [line UNVERIFIED: file has 45 lines]` | Template for `/v1/webhooks/payments/:id` (window currently a code constant, see rule R-14) |
| Connector HMAC verify (`signatureValid`, constant-time), `provider_config` sealed secrets, 1 MiB cap | `A/modules/int/webhook-inbound.ts:22-28` | Gateway signature checks |
| `provider_config.kind IN (payout, payment, commerce, messaging)`; payment/payout rows require approval doc + `funds_holder`; `adapter` column limited to `sandbox`/`bank_file_csv` and `kind='payout'` | `M/0101:9-31`, `M/0402:9-12` | Payment-provider eligibility record; **adapter CHECK needs widening for kind payment** |
| `PayoutAdapter {submit, queryStatus}` + sandbox adapter with in-DB `sandbox_provider_payment` | `A/modules/pay/dispatch.ts:25-45` | Shape of `PaymentAdapter` and the sandbox-first approach |
| Outbox + signed outbound webhooks; only `order.ingested` emitted on sales side | `A/modules/int/topics.ts:26`; `A/modules/ord/order-ingest.ts:136` | Add payment/refund/order-status topics |
| pg-boss `defineSystemJob`/tenant jobs | `A/lib/jobs.ts:24-40` | Reminder scan, payment expiry sweep, reconciliation |
| Notification outbox-in-row pattern; 6 topics in CHECK; template map | `M/0501:9-28`; audit `portal_notifications.md` | Order/renewal/failed-payment notices (needs new topics and templates) |
| Public route pattern: `tenant_by_slug` SECURITY DEFINER, rate limit, uniform response | `M/0500:240-250`; `A/modules/prv/portal-routes.ts:100-106` (audit) | Public checkout routes (tenant resolution X-08 clarification) |
| `participant_signal` kinds incl. `payment_fingerprint`, `device_id`; duplicate case | `A/modules/ten/settings.ts` (SIGNAL_KINDS), `A/modules/par/signals.ts` | Fake-sale / duplicate-customer / self-referral signals |
| Staff Orders UI (SC-31: list, inspector, volumes, exceptions, late queue) | `apps/web/src/features/orders/*` | Admin Orders view seed |
| Portal shell, server-driven nav, i18n catalogue framework | audit `web_ui_system.md` | Customer "My purchases" UI |

## 3. Material constraints found in code (affect design)

- **SameSite=Strict session cookie** (`A/lib/session.ts:50-58`): a top-level redirect back from a payment gateway is a cross-site navigation, so the session cookie is NOT sent on the return GET. Return pages must be token-bound (single-use checkout token), not session-bound. UNVERIFIED how the web `/v1` rewrite interacts.
- **CSP**: `form-action 'self'`, `connect-src 'self'`, `frame-src` only Firebase, `img-src 'self' blob: data:` (`apps/web/src/lib/csp.ts:21-34`). Hosted-redirect checkout (server 302 to gateway) works; auto-submitting a POST form to the gateway, an embedded iframe or a client-side SDK would need per-route CSP changes. Prefer server-created hosted sessions only.
- **`pay/**` forbids network access by test** (`A/modules/pay/network-guard.test.ts:5-26`): payment adapters need a new module outside `pay/` with its own egress guard (reuse SSRF guard `A/modules/int/address-guard.ts`), plus an ADR. Do not weaken the existing test.
- **Rate limiter is in-memory per process** (`A/lib/web-security.ts:43`, audit iam): not adequate for public checkout/card-testing defence beyond one node.
- **Mail is a .eml file drop** (`A/lib/mailer.ts:18-30`): order confirmations, verification and renewal reminders cannot reach customers until a real transport exists. No SMS/WhatsApp sender.
- **`order.paid_at`/`fulfilled_at` are accepted but not stored**; only `credited_at` is (audit orders s3). Payment reference not stored. Raw source payload dropped after processing (`A/modules/ord/inbound.ts:186,199`).
- **Closed enums**: `item_class` (product, starter_kit, service, shipping, fee) `M/0203:11,126-127`; `order_event.type` `M/0203:148-149`; `notification.topic` (6 values) `M/0501:28`; `case_file.type`. Widening is safe (NOT VALID + VALIDATE, precedent `M/0604:6-28`), narrowing is not.
- **Currency**: one per market, `CURRENCY_MISMATCH` (`A/modules/ord/order-checks.ts:22-24`); market currency frozen once ledger/batch exists (audit ledger). A BDT market must be created as BDT from the start.
- **Crediting event** is per plan version `paid|fulfilled` (`A/modules/ord/order-checks.ts:46-69`); refused `CREDITING_EVENT_MISSING` if payload lacks the time. A checkout-originated order MUST carry `paid_at` from the verified gateway confirmation.
- **Migration numbers**: next free after 0705; band 0800-0899 reserved for V1; the cross-area proposal is a new range (e.g. 0900+). Applied migrations cannot be edited (checksum refusal).

---

## 4. Requirement classification

Status: exists / enhance / new / drop / conflict. Size: S <1 wk, M 1-3 wk, L 3-8 wk, XL >8 wk (single team, indicative). "ADR" = blocked on a superseding ADR from section 7.

| # | Requirement | Status | Existing assets | Work | Size | Risk |
|---|---|---|---|---|---|---|
| C-01 | Public discovery, offering details, plan comparison pages | new (consumes Catalog area) | Only `product_volume_map` (SKU+volumes, `M/0203:6-24`); public pages limited to sign-in/invitation/portal/privacy (`apps/web/src/app/(card)`, `(card-wide)`); root `connection()` makes all pages dynamic, global noindex (audit web s) | Public read routes `/v1/public/offerings*` (tenant resolved server-side), Next public route group with cacheable/indexable pages, compare-plans UI, i18n incl. Bengali (not present: `SUPPORTED_LOCALES=['en','de']`) | L | ADR (X-13/X-16), SEO/noindex change, claims review of marketing copy (COUNSEL) |
| C-02 | Select plan, server-side price quote (price, discount, tax, currency) | new | Totals only validated, never computed (`A/modules/ord/order-checks.ts:28-31`); `product_volume_map` effective-dating pattern | `checkout` + `checkout_line` created from catalogue prices server-side; client sends offering/plan ids and quantity only; price snapshot frozen on the checkout; discount/coupon only from admin-defined rules; every money value bigint minor (`minorString`) | L | Price tampering if client amounts trusted; tax rules unresearched for BD digital goods (COUNSEL) |
| C-03 | Customer identity: guest or registered; register/login at checkout | conflict | Customer = `participant` of end-customer type (`M/0205:100-120`); portal realm only for `can_earn` (`A/modules/iam/portal-accounts.ts:76`); sign-in code and invitation flows; user_account realm CHECK tenant/portal/vendor (`M/0002:39`); email unique per realm (`M/0500:21-25`) | ADR superseding X-16/DEC-13. Guest = email-verified participant created via `par_create_customer`, no password until upgrade; registered = new `customer` realm or typed portal account (decision in IAM area); widen realm CHECKs NOT VALID+VALIDATE; adopt existing customers (`shopify:123` refs), never duplicate | XL (shared with IAM area) | Account takeover via email collision with staff/member identities (`M/0500:21-25`); portal anti-enumeration design; real mail transport required |
| C-04 | Referral/attribution capture through checkout | enhance | Hints `link`/`code` carry `position_ref`; precedence setting no default; buyer-position credited to self; first order creates servicing (`A/modules/ord/attribution.ts:65-99`) | Persist captured referral (server-set cookie or token + `/join/CODE`-style link resolved by pre-tenant SECURITY DEFINER lookup) on `checkout`; pass as hint at order creation; non-sequential public referral code (position_ref is global-sequential and enumerable, audit participants s1.2); define self-purchase and window rules (R-06, R-07) | M | Attribution drift for recurring credit (servicer re-derived per order, audit orders s11.6); self-referral manipulation |
| C-05 | Payment-provider adapter model | new | `provider_config` kind payment is eligibility only (`M/0101:9-31`, `A/modules/pay/providers.ts:9-11`); sealed secrets `lib/secret-box`; PayoutAdapter pattern; no collection adapter anywhere | New module `pmt` with `PaymentAdapter` (section 5). Ship `sandbox` adapter first; real adapters one per written-eligibility. Widen `provider_config.adapter` CHECK and `provider_config_adapter_payout` (`M/0402:9-12`) for kind payment | XL | AQ-01 launch blocker; mainstream processors ban MLM (P2 screen); network-guard ADR |
| C-06 | Payment initiation: hosted session, redirect, return handling | new | None. SameSite=Strict + CSP constraints (section 3) | `POST /v1/public/checkouts/:id/pay` creates `payment_attempt` and returns the provider's hosted URL; return endpoint is token-bound and read-only (displays status from DB, never trusts return query params); no card data ever touches the platform (PCI SAQ-A-style scope, hosted only; regulator/PCI specifics UNVERIFIED) | L | Return-URL trust; double submit; CSP |
| C-07 | Payment confirmation webhooks | enhance | Signed webhook receiver with timestamp window + event-id dedup (`A/modules/int/provider-webhook.ts`); connector HMAC (`webhook-inbound.ts:22-28`); no timestamp on connector signatures | `POST /v1/webhooks/payments/:providerConfigId`: verify signature, timestamp window, dedup on provider event id (`payment_event` insert-only), then re-query provider (`queryStatus`) before trusting status ("webhook is a hint, API is truth"), verify amount+currency+reference equal the stored checkout, handle out-of-order and duplicate events, answer 200 once persisted | M | Forged/replayed confirmation = fake sale; amount mismatch; late success after expiry |
| C-08 | Paid payment -> order creation through existing ingestion | enhance | `receive()`; `inbound_event` CHECK; `apiSourceSystem` guard; set-once order facts | New first-party source (e.g. `platform:<tenant-scoped>`): widen `inbound_event.source` CHECK, reserve namespace in `apiSourceSystem`, call `receive()` from the payments transaction as `system` actor with `source_order_id = checkout id`, `paid_at` = verified confirmation time, lines mapped plan -> SKU (each sellable plan has a SKU + volume row, else order is held `UNKNOWN_SKU`). Persist `payment_id <-> order_id` link in a NEW side table (do not ALTER write-once `sales_order`) | M | Highest-risk integration point: commission replay hashes read `order_line`/`credited_at` (`A/modules/comp/snapshot.ts:170-215`); do not change meanings |
| C-09 | Duplicate purchase and idempotency | exists + enhance | Idempotency-Key + natural key + advisory locks; concurrent-post test `A/modules/ord/orders.test.ts:160` | Apply `idempotent()` to checkout/pay/refund routes; `UNIQUE(tenant, provider, provider_payment_id)` on `payment`; one open `payment_attempt` per checkout; business rule for repeat purchase of same plan (R-10); webhook dedup; `idempotency_key` retention job (none exists) | S-M | Retention gap; double charge at provider if attempt creation not idempotent at the provider (adapter must pass the key) |
| C-10 | Failed / abandoned / expired payments and retry | new | `renewal_failed` refused; no payment state objects | `payment_attempt.state` (created, redirected, pending, succeeded, failed, expired, cancelled), expiry sweep job, retry creates a NEW attempt on the same checkout; failed attempts never create `sales_order`; customer notice; for renewals, dunning/grace belongs to Subscriptions area but the `renewal_failed` event semantics and commission effect must be defined together (implement event, remove refusal) | M | Counting a failed renewal as a live subscription (recurring-commission integrity) |
| C-11 | Order confirmation, receipt, invoice | new | Notification pattern (`M/0501`), `.eml` drop only; no invoice/receipt model; tax module is payee withholding only | Confirmation page (token) + email + downloadable receipt; `invoice` numbering and VAT lines only after tax adviser confirms; notification topic `order` added to CHECK + templates (en, Bengali) | M | Mail transport blocker; VAT on digital goods unresearched (COUNSEL) |
| C-12 | Access to product / service after payment (entitlement) | new | Nothing | `entitlement` created on verified payment (idempotent), revoked on refund/expiry; SaaS: provisioning hook via outbound signed webhook or per-offering access URL/licence key issuance; service: spawns service order / delivery team task (Services area) | L | Granting access on unverified payment; access after refund |
| C-13 | Order tracking (customer and admin) | new + enhance | Admin orders list/inspector exist but for ingested facts (`apps/web/src/features/orders`); no status timeline | `order_tracking_event` (append-only status timeline: pending_payment, paid, provisioning, delivered/active, refunded, cancelled), customer "My purchases" view, admin Orders screen extended with payment + fulfilment columns; saved views list CHECK needs widening (`M/0603:8`) | M | Portal self-scope RLS on every new per-owner table or leaks (`M/0500:254-289`) |
| C-14 | Renewal reminders | new | pg-boss jobs; notification pattern; no subscription entity, no scheduler | System job scans due renewals/expiries and calls `notify_*`; reminder offsets as setting; channels email now, SMS/WhatsApp only after sender + consent evidence exist (CHECK values only, `M/0501`) | M | Depends on Subscriptions area and mail transport |
| C-15 | Customer refund request and processing | enhance | Order refund/cancel events + late queue exist as inbound facts only (`M/0203:142-175`); `adjustments.policy`, `write_offs.policy` second-approver pattern (`A/modules/ten/settings.ts:211-222`); CAS case framework (fixed case types) | `refund` (request -> decision -> provider refund -> order_event). Staff/system approval with second person above a threshold (reuse approval table `M/0002:70`); refund executed through `PaymentAdapter.refund`, then emits `order_event` type refund WITH lines so volume/commission reverse; after commission committed -> late queue clawback (existing). Policy windows per offering (R-03) | L | Amount-only refund leaves commission unreversed; refund to wrong instrument; double refund |
| C-16 | Chargebacks / disputes from gateway | enhance | `chargeback`, `chargeback_reversed` events with `reverses_source_event_id` (`A/modules/ord/schemas.ts:62,72`) | Map provider dispute notifications to those events; BR-REV-06 (chargeback treated like refund) is only a Candidate (`RC/15:42`) -> confirm | M | Evidence handling deadlines; commission clawback timing |
| C-17 | Payment history, ledger/GL treatment of customer receipts | new + conflict | Ledger is commission obligations only; no revenue/receipts accounts; closed account-type CHECKs (audit ledger L2) | Keep payments in `payment` tables and a reconciliation view; do NOT post customer receipts into the commission ledger (ADR); GL export via separate mapping | M-L | Mixing revenue into obligations ledger breaks B4 invariants; funds-holder question (X-03) |
| C-18 | Settlement and reconciliation with provider | new | Payout reconciliation pattern (`A/modules/pay/settlement.ts`, `reconciliation-routes.ts`) | Import provider settlement file/API, match to `payment`, exceptions queue, unmatched/duplicate/missing-webhook payments | M | Only meaningful with a real adapter |
| C-19 | Fraud and integrity on sales (fake sales, self-purchase, card testing, velocity, duplicate customers) | new | `participant_signal` (payment_fingerprint, device_id); duplicate case; guardrail framework inspects plan graphs, not orders (audit compliance); rate limit in-memory | Pre-payment velocity limits (persistent store), post-payment checks (same payment fingerprint across member+customer, self-purchase flag, buyer in sponsor chain), orders with a flag are held for review before commission eligibility; new guardrail predicates are Compliance area | M-L | False positives block legitimate sales; thresholds unset (X-11) |
| C-20 | Multi-currency / BDT pricing | exists (limited) | One currency per market; `M/0407` freeze | Price per offering-plan-market currency; BDT market created BDT from start; no FX | S | Currency freeze irreversible |
| C-21 | Tax / VAT on customer sales; invoice numbering | new (COUNSEL) | Payee withholding only (`M/0700-0701`); order `tax_minor` supplied by source (`A/modules/ord/schemas.ts:30`); engine line tax 0n | Tax rules as pack data with basis status; compute server-side from approved rule; no rate ships (DEC-14). Bangladesh VAT on digital products/services not researched (audit compliance: UNVERIFIED) | M | COUNSEL-REQUIRED; wrong tax = filing exposure |
| C-22 | Merchant of record / funds holder / settlement account | conflict | `provider_config.funds_holder` required for payment kind (`M/0101:29-31`); X-03/DEC-03 "never hold funds" provisional (counsel Q-2, Q-9) | Decision + ADR: company is merchant of record, funds settle directly to the company's own provider account; platform holds no customer funds and no wallet; record in provider_config | S (decision) | COUNSEL-REQUIRED; sets who bears chargebacks, tax and consumer law |
| C-23 | Admin payments, refunds, orders screens and RBAC | new + enhance | Permissions `order.read`, `product.manage`, `integration.manage` (`A/lib/permissions.ts:26,40-41`); server-driven nav (`A/modules/iam/me-routes.ts:22-60`); catalogue of 80 permissions pinned by test | New permissions + base-role migration (recipe 0106..0703); new nav rows; DataTable/FiltersBar reuse; support-exclusion decision for new permissions (`A/modules/support/sessions.ts:19-38`) | M | Permission catalogue test pinning; role migration |
| C-24 | Public-route security: tenant resolution, anti-enumeration, CSRF, rate limit | enhance | `tenant_by_slug` (`M/0500:240-250`); CSRF header on unsafe methods (`A/lib/web-security.ts:21-40`); T-B5-40 sweep requires anonymous routes declared in `cases.ts` | Host-to-tenant resolver (pre-tenant SECURITY DEFINER, X-08 clarification); anonymous routes use unguessable single-use `checkout_token`, uniform errors, persistent rate limit, honeypot (pattern `site/leads/server.mjs:8-11`); declare in isolation cases | M | Tenant spoofing; enumeration of orders |
| C-25 | Data retention, privacy, evidence | enhance | Privacy map is exhaustive and test-pinned (`M/0702:204`); raw payloads dropped | Add every new customer-keyed table to `prv_personal_data_map`, `prv_erase_participant`, `prv_erasure_blockers` (open refund/dispute blocks erasure); keep payment evidence (provider event bodies, redacted) for dispute window (R-17); full-export model entries (`A/modules/int/export-model.ts`, test T-B6-10) | M | Erasure vs financial retention; PII in ledger rows (must stay out) |
| C-26 | Native card capture / card storage / stored instruments | drop | n/a | Not built; hosted checkout only; no PAN, CVV or tokens stored by the platform | - | Reduces PCI scope |
| C-27 | Pay with earnings balance / wallet / crypto / e-pin at checkout | drop (conflict X-03) | `MONEY` rule: obligations not funds (`M/0400:1-2`) | Not proposed. Members buying for themselves pay like any customer; commission offset against purchase would be stored value (COUNSEL-REQUIRED) | - | Licensing exposure |
| C-28 | Tests for journeys J2, J3 (payment leg), J4 (renewal leg), failures | new | Test harness `resetTestDb/createTenant`, `orders.test.ts`, `events.test.ts`, isolation sweep; no committed Playwright, no journey UI tests (audit site/web) | See section 8 | L | Provider sandbox fidelity |

---

## 5. Proposed payment adapter model (design proposal, needs ADR; nothing decided)

```
module pmt (new, outside pay/; owns payment tables; facade index.ts)
  PaymentAdapter {
    createSession(ctx, {checkoutId, amountMinor, currency, returnToken, idempotencyKey}) -> {providerRef, redirectUrl, expiresAt}
    verifyWebhook(rawBody, headers, secret) -> {eventId, type, providerRef, occurredAt}   // pure, constant-time HMAC, timestamp window
    queryStatus(providerRef) -> {state, amountMinor, currency, paidAt, instrumentFingerprint?}   // source of truth
    refund(ctx, {providerRef, amountMinor, idempotencyKey}) -> {refundRef, state}
    queryRefund(refundRef) -> state
    listSettlements(range) -> rows            // optional, for reconciliation
  }
  adapters: sandbox (in-DB, deterministic, no network)  |  <provider>_hosted (one per written-eligibility record)
  config:   provider_config(kind='payment', adapter, sealed secret, funds_holder, review_due_on)  -> reuse reminders (A/modules/pay/reminders.ts)
```

Rules: (1) the platform never sees card data (hosted session only); (2) status changes only from `queryStatus` or a verified webhook followed by `queryStatus`; (3) amount, currency and reference must equal the stored checkout or the payment is parked as `needs_review`, never auto-fulfilled; (4) order creation and entitlement happen in ONE transaction after `succeeded`, idempotent on `payment_id`; (5) every adapter call carries our idempotency key; (6) ambiguous outcome (timeout) follows the payout precedent: throw, keep `pending`, resolve by `queryStatus` (`A/modules/pay/dispatch.ts:25-28` comment); (7) adapters other than sandbox are disabled until the provider's written eligibility is recorded (BR-PAY-11, `M/0101:29-31`).

Provider candidates, from repo research only (NOT a recommendation, none confirmed): Bangladesh collection - SSLCommerz (onboarding page lists trade licence, TIN, bank details; business-type restrictions not found on page read, RC/72:47); bKash - only Corporate Disbursement researched (payout), collection API not researched; Nagad, BEFTN not read (RC/72:48). Global cards - Stripe prohibits "Multilevel marketing services offering commission or recruitment-based sales"; PayPal needs pre-approval (P2 screen:27-28). First action: a Phase-2-style provider screen for BANGLADESH COLLECTION (gateways, mobile financial services, local cards, bank transfer), asking each in writing about eligibility of a company selling digital products/services through independent referrers (template RC/72:79-83). Also manual fallback: bank-transfer/manual-payment confirmation by staff (no provider approval needed; mirrors `bank_file_csv` being the no-approval fallback, RC/72:70) - recommended as the Phase 1 adapter so launch is not blocked on a gateway.

---

## 6. Mapping onto the existing order model (no parallel model)

| Step | Table / path | Notes |
|---|---|---|
| Select plan | NEW `checkout`, `checkout_line` (price snapshot, referral capture, token) | Mutable until paid; never a `sales_order` |
| Pay | NEW `payment`, `payment_attempt`, `payment_event` | `payment_event` insert-only, dedup key = provider event id |
| Paid | `receive({kind:'order', source:'platform:<ns>', input})` -> `inbound_event` -> `sales_order`/`order_line` | `source_order_id`=checkout id; `paid_at`=verified; SKU per plan; buyer `external_ref` = customer participant ref; attribution hints from checkout. Needs: widen `inbound_event.source` CHECK; reserve namespace; keep `orders.attribution_precedence` set (no default) |
| Link | NEW `order_payment_link(order_id, payment_id)` (insert-only) | Avoids ALTER on write-once `sales_order` |
| Access | NEW `entitlement` | Created after the order is `processed` |
| Refund | NEW `refund` -> `PaymentAdapter.refund` -> `receive({kind:'event', type:'refund', lines})` | Late queue handles committed periods |
| Chargeback | provider dispute -> `event` chargeback / chargeback_reversed | |
| Renewal | Subscriptions area emits one order per paid cycle via the same path; `renewal_failed` implemented | Recurring commission link to original attribution persisted on the subscription (not re-derived) |
| Tracking | NEW `order_tracking_event` | Append-only |

Existing physical-goods connector tenants keep working: first-party namespace is additive; `shopify:`/`woocommerce:` untouched.

---

## 7. Conflicts with the register (each needs a superseding ADR; do not follow either side silently)

| ID | Existing | Conflict with this area | Resolution path |
|---|---|---|---|
| CF-1 | X-13 / DEC-01 / DEC-06 (`engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:55,76,81`): no storefront, commerce integrated not built | First-party catalogue, checkout, tracking | ADR: scope reversal for a single-operator marketplace; alternative recorded in GAP-045 is "integrate first" (`engineering/reference/gap_audit/12_COMMERCE_AND_CUSTOMER_EXPERIENCE_GAP_RESEARCH.md:GAP-045`) - a hybrid (hosted gateway + own order sink) is what is proposed here |
| CF-2 | X-16 / DEC-13 (`:58,88`): customers are not users; WF-05 "Customer account: Not built" | Registered customers, My purchases, renewals | ADR + realm design (IAM area) |
| CF-3 | X-03 / DEC-03 / K-7 (`:45,78,392`): never hold funds | Merchant of record, customer funds in transit, refunds | ADR: funds settle at provider to company account; no stored value; COUNSEL Q-2/Q-9 |
| CF-4 | `pay/**` no-network test (`A/modules/pay/network-guard.test.ts`), "only sandbox adapters" (`A/modules/pay/routes.ts:76` ADAPTER_NOT_AVAILABLE) | Payment adapters require network | New module + ADR; do not edit the existing guard test |
| CF-5 | X-20 / DEC-20; RC/70:15-18,29: licence needed under the 2013 Act, none since 2015; Digital Commerce Guidelines say MLM/Network Businesses "cannot be managed through DC or E-commerce" (secondary summary, guideline PDF not read: RC/70:29); Bangladesh Bank circular Mar 2025 (newspaper, not read: RC/70:31) | A payment gateway flow whose sales feed a referral/team commission network in Bangladesh is the exact pattern the research flags; gateways may refuse the merchant | COUNSEL-REQUIRED (AQ-BD-01..04) before any Bangladesh collection go-live; single-level affiliate-only structure is the only variant the repo even considers (RC/70:18) |
| CF-6 | DEC-14 / X-11: no numeric rate/threshold/window shipped; settings unset refuse the action (`A/modules/ten/settings.ts` header) | Founder wants "sensible defaults" | PROPOSED DEFAULT rows stored unset until business confirms; features refuse with `*_NOT_CONFIGURED` (precedent `RESTOCKING_FEE_EFFECT_NOT_CONFIGURED`, `A/modules/ord/event-ingest.ts:129`) |
| CF-7 | X-24 append-only | Refunds/reversals | Satisfied: new rows only (`order_event`, `refund`); no edits |
| CF-8 | Hard-coded 300 s webhook window `A/modules/int/provider-webhook.ts:9` vs X-11 | New payment webhook must read window from setting | Make it configuration (R-14) |
| CF-9 | ord ingestion refuses sessions, API key only (`A/modules/ord/routes-ingest.ts:21-25`) | First-party order creation by a customer session | Internal facade call to `receive()` from `pmt` with `system` actor; do NOT open `POST /v1/orders` to sessions |
| CF-10 | X-08 never accept tenant id from client | Anonymous public checkout needs tenant | Pre-tenant SECURITY DEFINER lookup by host/slug (pattern `M/0500:240-250`); ADR clarification |
| CF-11 | X-01/BR-HON-01 wording tripwires (`apps/web/src/refused-content.test.ts`, TS-53 regexes) | Mostly dashboards; checkout copy must not say "wallet", "projected" etc. | Keep checkout copy neutral; relax tests only by ADR |
| CF-12 | Raw payload dropped, `paid_at` not stored | Dispute evidence | Store redacted provider event bodies in `payment_event` |

---

## 8. Test plan for this area (journeys and negatives)

- **J2 product sale -> commission attribution:** referral link -> checkout -> sandbox payment success -> `sales_order` with `source='link'`, correct position, `credited_at=paid_at`, held-then-released when SKU row added later; commission appears in next run (existing engine path).
- **J3 service quotation -> paid sale (payment leg):** accepted quote -> checkout of quoted amount (price snapshot from quote, not client) -> paid -> order `item_class='service'` -> service order created.
- **J4 renewal:** paid renewal -> new order via same path; `renewal_failed` -> no order, event recorded, recurring commission not created; refund of renewal -> late/clawback.
- **Payment failures:** declined, abandoned, expired, amount mismatch (parked), currency mismatch, late success after expiry, provider timeout then `queryStatus`.
- **Webhook security:** bad signature, stale timestamp, replay of same event id, out-of-order events, forged amount, webhook for unknown reference.
- **Duplicates:** double-click pay, concurrent checkouts same plan, same Idempotency-Key different body (422 `IDEMPOTENCY_KEY_REUSED`), replayed webhook; one order only (pattern `orders.test.ts:160`).
- **Refunds/cancellation:** full, partial with lines, amount-only refused or flagged, refund after commission committed (late queue), double refund, refund exceeds paid, chargeback and reversal.
- **Access control:** anonymous cannot read another's checkout/order (token), cross-tenant denial, portal/customer self-scope RLS on every new table, staff permission boundaries, T-B5-40 sweep still green.
- **Security/perf:** rate-limit across two API nodes (needs persistent limiter), card-testing velocity, public route latency budget (UNVERIFIED NFR), mobile viewport 390x844 via `testing/visual` harness, SameSite return flow.
- CI today runs typecheck only (audit site/deploy), so these tests need a CI test job before they protect anything.

---

## 9. New tables (names only; snake_case singular; `tenant_id` + FORCE RLS via `apply_tenant_rls`; portal/customer self-scope policy where owner-keyed; composite `(tenant_id,id)` FKs)

Owned by this area: `checkout`, `checkout_line`, `payment`, `payment_attempt`, `payment_event` (insert-only), `order_payment_link` (insert-only), `refund`, `refund_decision`, `entitlement`, `order_tracking_event` (insert-only), `receipt`, `payment_reconciliation_run`, `payment_reconciliation_item`, `customer_consent` (or reuse `agreement_acceptance`, `M/0200:250,275`, preferred).

Dependencies owned by sibling areas (listed so numbering/ownership is coordinated): `offering`, `offering_plan`, `offering_plan_price`, `subscription`, `subscription_cycle`, `dunning_attempt`, `quotation`, `service_order`, `customer_account` (IAM), `commission_policy`, `commission_event`.

Altered (additive, widening only): `inbound_event` (source CHECK), `provider_config` (adapter CHECK, payment kind), `notification` (topic CHECK + templates), `order_line`/`product_volume_map` (`item_class` CHECK if subscription/licence/digital classes are needed), `order_event` (type CHECK only if new types are needed), `saved_view` (list CHECK), `prv_personal_data_map`, API key scope catalogue (`A/modules/iam/api-scopes.ts:10-21`). NOT altered: `sales_order`, `order_line`/`order_event` columns, ledger tables.

## 10. New endpoints (names only; `/v1`; zod; envelope; Idempotency-Key on creating POSTs)

Public (anonymous, tenant resolved server-side, token-bound, rate-limited, declared in isolation cases):
`GET /v1/public/offerings`, `GET /v1/public/offerings/:slug`, `POST /v1/public/checkouts`, `GET /v1/public/checkouts/:token`, `POST /v1/public/checkouts/:token/pay`, `GET /v1/public/checkouts/:token/status`, `POST /v1/public/checkouts/:token/cancel`, `POST /v1/public/referral-captures` (if capture is server-side).

Provider callbacks: `POST /v1/webhooks/payments/:providerConfigId` (signed, raw body).

Customer / member self-scope (realm per ADR): `GET /v1/me/purchases`, `GET /v1/me/purchases/:id`, `POST /v1/me/purchases/:id/refund-requests`, `GET /v1/me/entitlements`, `GET /v1/me/receipts/:id`.

Staff: `GET /v1/payments`, `GET /v1/payments/:id`, `POST /v1/payments/:id/resolve` (review parked payments), `POST /v1/payments/:id/confirm-manual` (manual/bank-transfer adapter, step-up + second person), `GET /v1/refunds`, `POST /v1/refunds` (step-up), `POST /v1/refunds/:id/decide` (SoD), `GET /v1/purchases` (admin Orders view), `GET /v1/purchases/:id`, `POST /v1/purchases/:id/status`, `GET /v1/payment-reconciliation/*`, provider setup under existing `/v1/providers` (add payment adapter + test connection).

Outbox topics (additive; existing payloads unchanged): `payment.succeeded`, `payment.failed`, `refund.completed`, `order.paid`, `order.status_changed`, `entitlement.granted`, `entitlement.revoked`. Close the gap that order events emit no outbox event (`A/modules/ord/order-ingest.ts:136` only).

Permissions (`noun.verb`): `payment.read`, `payment.review`, `payment.manual_confirm`, `refund.request`, `refund.decide`, `purchase.read`, `purchase.manage`, `entitlement.manage`, `payment_provider.manage`. API-key scopes: `checkout:write` (BFF), `payments:read`. Each needs the base-role migration recipe and a support-session exclusion decision.

Settings keys (all no-default, versioned, approved): see section 11.

## 11. Missing business rules (PROPOSED DEFAULT, store as approved configuration; none ships a number)

| ID | Rule | PROPOSED DEFAULT (needs business confirmation) | Configurable via |
|---|---|---|---|
| R-01 | Merchant of record and funds holder | Company is MoR; provider settles to the company's own account; platform holds no customer funds, no stored value, no pay-from-earnings. COUNSEL-REQUIRED | `provider_config.funds_holder` + ADR; refuse live adapter if unset |
| R-02 | Commission crediting event for digital sales | Credit on verified payment (`paid`), commission eligibility opens only after the refund window closes; window length UNSET | plan version crediting event (`plan_crediting_event`) + new `checkout.commission_hold_days` (null = refuse live sales) |
| R-03 | Customer refund/cooling-off window per offering type (subscription, one-time licence, service, custom) | Window configured per offering kind; none shipped. Repo cites a 10-day refund for delayed delivery (RC/10:51, secondary) and a 72-hour complaint response (PD-04:97): COUNSEL to confirm applicability | `refund.policy` setting keyed by offering kind, effective-dated, settings.approve |
| R-04 | Who approves refunds | Auto-approve inside window up to a configured amount; second approver above it; chargebacks always staff | `refund.policy.second_approver_above_minor` (pattern `adjustments.policy`) |
| R-05 | Refund destination | Original payment instrument only; never to another account or as wallet credit | code invariant + provider adapter |
| R-06 | Self-purchase by a member | Recorded as a normal sale; commission on own purchase OFF unless an offering policy enables it; flagged for review | `commission.self_purchase` per offering policy; guardrail predicate (Compliance area) |
| R-07 | Referral capture window and tie-break | First-touch within a window; later touch cannot override an existing servicer; window length UNSET | `checkout.referral_capture_window_days` (null = capture only same session), `orders.attribution_precedence` (existing, no default) |
| R-08 | Guest vs registered | Email-verified identity required before access is granted; guest allowed only for one-time purchases; subscriptions and services require an account | `checkout.guest_allowed_offering_kinds` |
| R-09 | Pending checkout lifetime / payment session expiry | Expire unpaid checkouts and attempts after a configured time; late success after expiry is parked for review, not auto-fulfilled | `checkout.pending_expiry_minutes` (UNSET), `payment.attempt_expiry_minutes` |
| R-10 | Duplicate purchase | Block a second ACTIVE subscription of the same plan for the same customer; warn on repeat one-time purchase inside a window; window UNSET | `checkout.duplicate_purchase_policy` |
| R-11 | Amount/currency mismatch, under/over payment | Exact match required; any mismatch parks the payment `needs_review`, no order, no access | code invariant (tolerance not configurable by default) |
| R-12 | Access grant and revoke | Grant on verified `succeeded`; revoke on refund, chargeback, expiry; grace after failed renewal configurable | `entitlement.grace_days_after_failed_renewal` (UNSET) |
| R-13 | Failed renewal and commission | Failed renewal creates no sale and no recurring commission; recurring commission only with a valid policy AND a live, paid-up subscription | implement `renewal_failed`; guardrail predicate `recurring_without_live_subscription` |
| R-14 | Webhook timestamp tolerance, retry cap, event retention | Window read from setting (existing code constant 300 s `A/modules/int/provider-webhook.ts:9` is a precedent, not a decision) | `payments.webhook_tolerance_seconds`, `payments.event_retention_days` |
| R-15 | Chargeback treatment | Treated like a refund for volume and commission (BR-REV-06 candidate, RC/15:42) | plan `reversalPolicy` + event mapping |
| R-16 | Order status vocabulary and which statuses customers see | Fixed set: pending_payment, paid, provisioning, active/delivered, completed, refunded, cancelled | code enum + i18n |
| R-17 | Evidence retention for payments | Keep redacted provider event bodies for the dispute/legal retention period; period UNSET; erasure blocked while a dispute is open | `privacy.policy` extension, `prv_erasure_blockers` |
| R-18 | Consent records at checkout | Accept terms, refund policy, earnings-disclosure link (if member), marketing consent separate and optional; versioned acceptance with evidence | `agreement_version`/`agreement_acceptance` |
| R-19 | Tax/VAT and invoicing | Tax computed only from an approved, adviser-confirmed rule row; invoice numbering sequence per tenant; BD VAT on digital goods unresearched. COUNSEL-REQUIRED | pack/tax rules with `basis_status` |
| R-20 | Reminder schedule and channels | Offsets and channels configurable; email only until SMS/WhatsApp sender and consent evidence exist | `renewals.reminder_offsets_days` (UNSET), notification preferences |
| R-21 | Velocity and fraud thresholds | Per-IP/per-fingerprint/per-customer attempt limits; values UNSET; breach parks the checkout | `checkout.velocity_policy` |
| R-22 | Manual payment (bank transfer) confirmation | Two-person confirm with evidence document above a threshold; preparer is not approver (X-23) | `payments.manual_confirm_policy` |
| R-23 | Customer claim wording on public pages | No income or guaranteed-return claims; earnings only from real payouts (X-01/X-02); claims catalogue review. COUNSEL-REQUIRED for Bangladesh | content review gate (Compliance area) |

## 12. Open questions for the founder (blocking)

1. Merchant of record and who bears refunds, chargebacks and VAT; which legal entity and bank/provider account receives funds.
2. Launch markets and currencies; Bangladesh first or only? (drives provider list, Bengali locale, data residency C-BD-1 in RC/70:68.)
3. Which gateway(s) and whether manual bank/mobile-money confirmation is acceptable as Phase 1.
4. Do guests exist, or must every customer register?
5. Single-level vs multi-level commission for Bangladesh sales (COUNSEL-REQUIRED); affects whether a gateway will accept the merchant.
6. Customer-facing refund policy per offering type and commission clawback consequences for the selling member.
7. Does the physical-goods/SKU model continue alongside digital (affects `item_class` widening)?
8. Single tenant (company) or multi-tenant? Affects host-to-tenant resolver and every RLS table (UNVERIFIED intent).

## 13. Backward-compatibility checklist for this area

- Never edit migrations 0001-0705; new range after 0705 (propose 0900+, UNVERIFIED allocation); back up (pg_dump) before migrating `sales_order`/`order_*` (deploy has no backup: audit site/deploy).
- Do not ALTER write-once `sales_order`; use side tables. Do not change meaning of `credited_at`, `volumes`, `attributed_position_id` (replay hashes).
- Widen CHECKs only (`NOT VALID` + `VALIDATE`); copy the latest SQL function bodies when redefining shared functions (`notification_template`, `prv_personal_data_map`, `prv_erase_participant`).
- Keep `shopify:`/`woocommerce:` namespaces and existing outbox payloads unchanged; add topics/scopes, never rename.
- Existing customers (`external_ref` like `shopify:123`) are adopted, never duplicated or re-parented.
- Every new per-owner table needs RESTRICTIVE `portal_self`-style policy and an entry in the pinned policy-list test; every new tenant table needs RLS or the migration test fails; every table joins the full-export model (`T-B6-10`) and the privacy map.
- Period close: refunds after close land in an open period via late queue (`M/0601`), never edit.
- No existing member, network relationship, wallet-like balance or transaction history is touched by this area: all additions are new tables plus additive CHECK widening.
