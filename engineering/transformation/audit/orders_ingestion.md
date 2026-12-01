# Audit: Orders, products and ingestion (ord, int, imp; migrations 0203, 0005, 0020, 0102, 0104)

Scope read: `apps/api/src/modules/{ord,int,imp}`, `packages/db/migrations/{0203,0005,0020,0102,0104}`, plus the callers and settings they depend on (`ten/settings.ts`, `comp/snapshot.ts`, `pay/connectors.ts`, `iam/api-scopes.ts`, `iam/api-key-auth.ts`, `lib/outbox.ts`, `lib/idempotency.ts`). Tests were read by name only; none was run (this workflow changes no code). Evidence format: `path:line - fact`. UNVERIFIED = not confirmed from files read.

## 1. Executive summary

- The subsystem is a **compensation-input ingestion layer**, not a commerce layer. It accepts orders and order events pushed by an authorised API key or a signed Shopify/WooCommerce webhook, freezes their facts (buyer type, purpose, attribution, per-line volumes), detects late items for committed periods, and feeds the plan engine. It never takes a payment, never prices a product, never holds a customer session.
- **There is no product catalog.** The only product data is `product_volume_map`: SKU + item class + named volume measures per unit, effective-dated, per market. No name, price, description, plan, billing interval, feature, FAQ, demo, material or eligibility field exists.
- **There is no checkout, no payment capture, no subscription, no renewal, no customer account.** `renewal_failed` is in the event enum but refused at runtime.
- Orders enter **only** by `POST /v1/orders` (API key with `orders:write`) or the signed connector webhook. Staff sessions are explicitly refused on the write route.
- The ingestion mechanics are strong and reusable: natural-key dedup, advisory-lock serialisation, held/rejected exception queue, immutable facts, bigint-only money, effective-dated attribution, refund/return/chargeback/cancel event model with quantity guards, late-transaction queue, outbox + signed outbound webhooks, hashed API keys with scopes and IP allow-lists, transactional idempotency.
- The model is shaped around **physical-goods direct selling** (SKU, quantity, starter kit, shipping, return, restocking fee, exchange, volumes). The new vision (SaaS subscriptions, service quotations, renewals) needs a new commerce domain in front of this layer. The ingestion layer can stay as the "sales fact" sink that commission calculation reads.

## 2. Product data that exists

| Fact | Evidence |
|---|---|
| Only product table is `product_volume_map`: `sku`, `item_class`, `volumes jsonb`, `valid_from/valid_to`, `reason`, `market_id` | packages/db/migrations/0203_b2_orders.sql:6-24 |
| `item_class` is a closed CHECK: `product, starter_kit, service, shipping, fee` | 0203_b2_orders.sql:11 |
| SKU = 1-64 printable ASCII; no catalog row is required for an order line to carry it, only a volume-map row in force at crediting time | 0203_b2_orders.sql:10; apps/api/src/modules/ord/order-ingest.ts:25-39 |
| `volumes` = object of named measures (e.g. `qv`) as integer minor-unit strings, at most 20 measures, per unit | apps/api/src/modules/ord/routes.ts:21-31 (volumesBody), ord/schemas.ts:5-7 |
| No overlap per (tenant, market, sku): GiST exclusion; rows closed once via `set_once_guard('valid_to')`; a changed row starts from now, after the latest row | 0203_b2_orders.sql:19-27; ord/product-volumes.ts:53-84 |
| Written through `POST /v1/product-volumes` (permission `product.manage`, market scope, idempotent, audited `PRODUCT_VOLUME.SET`) | ord/routes.ts:109-116; ord/product-volumes.ts:287-291 [line UNVERIFIED: file has 85 lines] (recordAudit block) |
| Order line stores `sku`, `item_class`, `quantity`, `amount_minor`, `volumes` (line total = per-unit x quantity), `source_line_id`; insert-only | 0203_b2_orders.sql:121-139; ord/order-ingest.ts:27-39 |
| The price is not in the platform: `amount_minor` per line is supplied by the source; the order total must equal the sum of lines | ord/order-checks.ts:28-31 (TOTALS_MISMATCH) |
| Engine receives `productId = sku`, `itemClass`, quantity, amount, per-unit volumes; `category` is a fixed empty string; per-line tax is 0n | comp/snapshot.ts:204-215 |
| No catalog / checkout / subscription / storefront objects anywhere in migrations or modules (only a refusal string and a Shopify "guest checkout" message match) | grep over packages/db/migrations and apps/api/src; ord/event-ingest.ts:141; int/shopify.ts:48 |
| "Volume" and "point value" are tenant-defined named measures; none ships with a default (DEC-14) | ten/settings.ts:41-43 (no defaults rule); 0203_b2_orders.sql:12 |

Volume of data: UNVERIFIED (no production data in repo). Import size limit is 10 MiB per file (about 200,000 order rows) (imp/options.ts:10-11 comment).

## 3. How orders enter (no checkout)

| Channel | Evidence |
|---|---|
| `POST /v1/orders` and `POST /v1/order-events`: API key only, scope `orders:write`; a signed-in user gets 403 `API_KEY_REQUIRED`, no auth 401 | ord/routes-ingest.ts:21-25, 29, 34-43 |
| `orders:write` scope is minted only by someone holding `integration.manage` for all markets | iam/api-scopes.ts:18 |
| Connector webhook `POST /v1/connectors/:id/webhooks`: public, HMAC-SHA256 over raw body (base64, constant-time compare), 1 MiB cap, no session/CSRF | int/webhook-inbound.ts:16, 22-28, 124-133 |
| Shopify topics ingested: `orders/paid`, `orders/fulfilled`, `orders/updated`, `refunds/create`, `orders/cancelled`; everything else `ignored` | int/shopify.ts:6, 110-123 |
| WooCommerce: `order.created`/`order.updated`; status `processing|completed` = order, `refunded` = full-refund event, `cancelled` = cancel event; partial refunds deferred | int/woocommerce.ts:4-5, 61-76 (mapWooCommerce), 48-59 (mapClosing) |
| Connectors are `provider_config` rows `kind='commerce'`; installed with a tenant-typed webhook secret (sealed), step-up required; inbound only, nothing calls a store | pay/connectors.ts:7-10 (comment), 52-79; int/connector-routes.ts:33-41 |
| CSV file import (`/v1/imports`) does **not** create orders: it validates three CSVs and loads **compliance facts** `cpl_fact_participant/order/payout_line` for the R1-R5 overlay | imp/facts.ts:22-34; imp/vocabulary.ts:2-10; imp/index.ts:8-10 |
| A third order path exists only as a staff-less `migration` import kind into a draft market (history for opening state), not into `sales_order` (sales_order is not referenced by `mig`) | imp/create-batch.ts:27-30; consumer list of `sales_order` (grep) excludes mig |
| `provider_config.kind` already allows `payment` and `messaging`, but only as an "eligibility record" (approval doc, funds holder); no payment adapter, capture or webhook exists for it | packages/db/migrations/0101_b1_launch.sql:9-31; pay/providers.ts:9-11 |
| Public pages for non-staff: only sign-in, invitation, portal, privacy-request | apps/web/src/app/(card), (card-wide) listings; DEC-13 (engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:88) |

Order fields frozen at ingestion: market, buyer, buyer type, purpose, attributed position + source + conflict flag, `ordered_at`, `credited_at`, `period_id`, `amount_minor`, `tax_minor`, `currency`, payload hash, inbound event id (0203_b2_orders.sql:77-113). `paid_at`/`fulfilled_at` are accepted in the payload but **not stored**; only `credited_at` (the time of the plan's crediting event) is (ord/schemas.ts:25-27; order-checks.ts:62-69). Processed inbound rows drop their payload, so the raw source body is not retained (ord/inbound.ts:199, 186).

## 4. Attribution rules and precedence

Order of evaluation in `attribute()` (ord/attribution.ts:65-83):

1. **Buyer is a position holder:** if the buyer type `can_hold_positions` and has an active position at crediting time, the order is credited to the buyer's **own earliest active position**, `source='buyer'`, no conflict (attribution.ts:68-71, 26-32). Hints are ignored.
2. Else look up the **servicer** of the customer at crediting time (`crm_servicer_at`) (attribution.ts:72; migration 0205_b2_functions.sql:80-84).
3. Resolve hints (`link`, `code`; each names a `position_ref`). A hint counts only if that position existed and was `active` at crediting time per `position_status_history`; pending/suspended/terminated positions are **dropped and flagged conflict**; unknown refs are no hint (attribution.ts:35-58).
4. `conflict = dropped hint OR any usable hint differs from the servicer` (attribution.ts:75).
5. Walk the tenant setting `orders.attribution_precedence` (subset/permutation of `link`, `code`, `servicing`); first source that yields a position wins. **No default**: unset refuses every order with 422 `ATTRIBUTION_NOT_CONFIGURED` (attribution.ts:17-24; ten/settings.ts:11-18).
6. No match: `attributed_position_id = NULL`, source NULL (attribution.ts:82), the order is stored uncredited.

Further rules:
- First attributed order of an end customer without any servicer **creates the servicing relationship** (`source='first_order'`) to the attributed position, only if that position is active now (attribution.ts:85-99; order-ingest.ts:120-124). Later orders keep the servicer; differing hints raise `attribution_conflict` (flag filter `GET /v1/orders?flag=attribution_conflict`, ord/views.ts:106).
- Attribution, period and servicing are write-once: `sales_order_facts_fixed` trigger allows UPDATE of only `period_id, attributed_position_id, attribution_source` once (0203_b2_orders.sql:117-118) and the runtime role has exactly that column grant (0203:287). Test: T-B2-28 (ord/orders.test.ts:373).
- Only position holders can be attributed credit; only active positions service customers (0208 per MASTER memory; code: attribution.ts:93-96).
- Connector hint sources: Shopify order note attribute `nmp_ref` = `link`, first discount code = `code`; WooCommerce first coupon code = `code` (int/shopify.ts:77, int/woocommerce.ts:39 via `hints()`; int/mapping.ts:55-60). Buyer identity: Shopify customer tag `nmp:<external_ref>` or `shopify:<customer id>` auto-created; guests refused (shopify.ts:45-50; woocommerce.ts:26-31).
- Auto-created buyers get the type from setting `orders.new_buyer_type` and must be an active end-customer type; a buyer that is a tagged participant is never auto-created (order-checks.ts:87-107; ten/settings.ts:19-26).
- Purpose: end-customer buyers are `customer`; others `resale`/`personal`/`unspecified`, flagged `purpose_missing` if `orders.purpose_required` (order-checks.ts:115-124).
- There is **no concept of a referral link, referral code generator, or lead capture** in this layer: `position_ref` (regex `^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$`, UNIQUE per tenant) doubles as the code (0201 migration line 9, 22 via grep; ord/schemas.ts:16). The store/checkout is expected to stamp it.

## 5. Order events, refunds, returns, late items

| Aspect | Evidence |
|---|---|
| Event types: `refund, return, exchange, chargeback, chargeback_reversed, renewal_failed, cancelled` | 0203_b2_orders.sql:148-149; ord/schemas.ts:52 |
| `renewal_failed` is accepted by the schema but **refused**: "Subscription events ... not supported yet" | ord/event-ingest.ts:139-142 |
| Event is insert-only; `source_event_id` unique per source system (C-B2-6) | 0203_b2_orders.sql:142-175 |
| Quantity guard in DB and API: per line, returned (return, refund w/ lines, chargeback, cancelled, unequal exchange) minus re-credited stays within 0..purchased; `OR001` | 0203_b2_orders.sql:180-216; ord/event-ingest.ts:106-112 |
| Order row `FOR UPDATE` serialises events of one order | ord/event-ingest.ts:35-42; 0203:184 |
| Volume effect = per-unit volumes x moved quantity, sign by type; chargeback reversal re-credits exactly what its chargeback reversed; equal-value exchange has no effect | ord/event-ingest.ts:99-104, 76-82, 120-137 |
| Restocking fee scales the reversal only if tenant setting `orders.restocking_fee_volume_effect` is set (`none`/`proportional`), else 422 | ord/event-ingest.ts:127-132; ten/settings.ts:27-31 |
| Amount-only refunds (no lines) are stored but carry **no volume reversal**; comp treats them as blocking review exceptions | comp/snapshot.ts:218-221 (shortcut comment); event-ingest.ts:91 |
| A store's refund lines are clipped to what remains (store refund may follow a cancellation) | ord/event-ingest.ts:88-97 |
| Event arriving before its order is **held** `ORDER_NOT_FOUND`; released automatically, oldest first, when the order arrives | ord/event-ingest.ts:153; ord/inbound.ts:212-224 |
| Unknown SKU holds the whole order `UNKNOWN_SKU`; retry after a volume row is added (back-dating allowed for a SKU's first row) | ord/order-ingest.ts:109; ord/product-volumes.ts:49-52 comment; test orders.test.ts:236 |
| Late items: an order or event whose order is credited inside a committed/paid/closed period creates one `late_transaction` per such period, default handling `adjust`; periods are never edited | ord/late.ts:15-35 [line UNVERIFIED: file has 34 lines]; 0203_b2_orders.sql:219-251 |
| Late queue: preview totals, decide once (`adjust`/`restatement`) with reason; `consumed` only by a later run | ord/late-queue.ts:77-109; 0203:253-277 |
| Late replays feed adjustment origins into the next run by full-trace replay | comp/late.ts:1-12 |
| No payment-state objects: no `payment`, `invoice`, `refund` entity, only `refund_minor`/`fee_minor` on an event | 0203_b2_orders.sql:152-153 |

## 6. Idempotency, dedup and concurrency

- Two layers: **HTTP `Idempotency-Key`** (required on the ingest routes, stored response replayed, same key different body = 422 `IDEMPOTENCY_KEY_REUSED`) (lib/idempotency.ts:57-107 [line UNVERIFIED: file has 88 lines]; ord/routes-ingest.ts:29-32) and a **natural key** `(source, order:<source_system>:<source_order_id>)` / `event:...` unique among held and processed rows (0203_b2_orders.sql:54-55; ord/inbound.ts:76-80 (naturalKey)).
- Same natural key + same facts hash = replay 200; different facts = 409 `ORDER_CONFLICT` persisted as a `rejected` inbound event; corrections must be events (ord/inbound.ts:234-251).
- Hash excludes `paid_at`/`fulfilled_at` (checked separately against the stored `credited_at`) and, for connector events, `occurred_at` (ord/inbound.ts:41-60 (factsHash 47, creditingTimeChanged 60)).
- Writes of one natural key are serialised by `pg_advisory_xact_lock` (ord/inbound.ts:103). An order also cannot exist under another `source_system` with the same id (order-ingest.ts:42-47) while the DB also enforces `UNIQUE (tenant, source_system, source_order_id)` (0203:111).
- Tests: concurrent posts create one order (orders.test.ts:160), refund racing its order (events.test.ts:119, 143).
- `idempotency_key` table has no TTL/purge job found (grep of DELETE FROM idempotency_key returned nothing). UNVERIFIED that a retention job exists elsewhere.

## 7. API keys, webhooks, outbox

| Component | Evidence |
|---|---|
| `service_account` (one active->disabled transition) owns `api_key` | 0102_b1_api_keys.sql:4-32 |
| Key stores only SHA-256 hash; prefix `nmpk_xxxxxxx`; `scopes text[]`, `rate_tier` (standard/high), `ip_allow cidr[]`, `expires_at`, `revoked_at`, rotation chain | 0102:34-54 |
| Key is immutable except expiry (only earlier), revoke (final), `last_used_at` | 0102:59-71 |
| Lookup is a system-realm SECURITY DEFINER function; checks revoked, expired, service account active, tenant not archived | 0102:81-93 |
| Auth: IP allow-list (per-address failed-lookup limiter), per-key rate limit, scope check, usage stamp max once per minute | iam/api-key-auth.ts:48-69 |
| Scope catalogue (only 5): `compliance:read`, `participants:write`, `orders:write`, `ledger:export`, `exports:full`; minter must hold the matching permissions for all markets | iam/api-scopes.ts:10-21 |
| `outbox_event`: transactional, `seq`, `topic`, `key`, `payload`, dispatch fields only mutable, never deleted; dispatcher via `outbox_claim` / `outbox_settle` | 0005_integration.sql:3-68 |
| Payloads carry ids only, no personal data | lib/outbox.ts:8-10; int/topics.ts:3-6 |
| Outbound topics (11): `compliance.snapshot.ready, market.went_live, case.decided, order.ingested, genealogy.changed, run.committed, plan.version.activated, payout.batch.approved, payout.settled, payout.returned, period.closed` | int/topics.ts:9-62 |
| Only `order.ingested` exists on the sales side; **order events (refund/cancel) and late items emit no outbox event** | grep `enqueueOutbox(` list: ord/order-ingest.ts:136 only |
| `webhook_endpoint` (https only, sealed secret, previous secret with grace, topics, state) and `webhook_delivery` (one row per attempt, settled once) | 0104_b1_webhooks.sql:111-171 [line UNVERIFIED: file has 116 lines] |
| Fan-out is one scheduled attempt per active subscribed endpoint that existed at event time (no backlog replay), idempotent; leased claim for dispatchers | 0104:184-218 |
| Delivery: DNS resolve, every address must be public (SSRF guard), Standard-Webhooks-style signed headers, exponential backoff with +/-10% jitter, give-up window, dead audit | int/dispatch.ts:38-43 (retryDelayMs), 101-109 (judge), 110-138 (attempt: DNS + public-address check + signed headers), 141-164 (record: backoff / dead audit), 184-212 (dispatchWebhooks); int/address-guard.ts |
| Webhook endpoint management needs `integration.manage` for all markets; create/URL change/re-enable need step-up | int/routes.ts:40-42, 58, 77-85 |
| Inbound connector signatures have **no timestamp/replay window** (HMAC over body only); replay is neutralised by the natural-key dedup. The payout provider webhook, by contrast, has a 300 s window | int/webhook-inbound.ts:22-28 vs int/provider-webhook.ts:9-15 |
| Sync health for inbound sources (`healthy/behind/failing/thresholds_not_set`); inbound-only sources have no heartbeat so a quiet store drifts to `behind` (shortcut) | int/health.ts:5-8, 50-55 |
| OpenAPI document of the key-accessible surface at `GET /v1/openapi.json`; order routes included | int/routes.ts:47; int/openapi.ts:108-117 |
| Open item: outbox purge blocked by `webhook_delivery -> outbox_event` FK without ON DELETE | engineering/increments/B1/HANDOFF.md:41 (OI-1) |

## 8. CSV import module (imp)

| Fact | Evidence |
|---|---|
| Three fixed CSVs: participants, orders, payout_lines with fixed required columns (`order_id, month, day, buyer_id, amount_cents, volume_cents, purpose, is_starter_kit, refunded_cents, refund_month`) | imp/vocabulary.ts:2-10 |
| Pseudonymous only: forbidden-column word list + email content sampling; rejects PII/bank columns | imp/forbidden-columns.ts:1-43 |
| Lifecycle `uploaded -> validated | rejected -> mapped -> loaded -> superseded` enforced by DB trigger; only lifecycle columns mutable | packages/db/migrations/0020_import_api.sql:5-32 (guard function and trigger) |
| Load re-reads the stored file, verifies sha256 against the validated bytes, writes facts in one transaction, reconciles control totals, supersedes covered earlier loads | imp/load.ts:70-80 (storedRows), 138-157 (loadBatch) |
| Refuses load without a breach contact; partial period overlap refused | imp/load.ts:142 (breach contact), 89-118 (supersedeCovered) |
| Per-process gate: one validation/load at a time (429 `IMPORT_BUSY`), file parsed in memory | imp/import-gate.ts:4-11 |
| Target tables are the compliance overlay facts, **not** the transactional order tables | imp/facts.ts:22-34 |
| Two kinds: `overlay` and `migration` (migration only into a draft market) | imp/vocabulary.ts:37-39; imp/create-batch.ts:27-30 |

Relevance: useful as a **bulk onboarding pattern** (validate -> map -> load with hashes, control totals, supersession, audit), not as an order importer.

## 9. What works (verified by reading; tests not executed)

- Natural-key dedup + replay + conflict persistence; per-key advisory locks; held/retry/reject exception queue (ord/inbound.ts; orders.test.ts 24 tests, events.test.ts 13, queue.test.ts 8).
- Immutable, bigint-only money and volumes (`minorString` max 18 digits; `toMinor` rejects extra decimals) (ord/schemas.ts:5; int/mapping.ts:33-45).
- Effective-dated attribution with explicit servicer, conflict flags and fixed-at-ingestion facts.
- Full refund/return/exchange/chargeback/cancel semantics with quantity invariants enforced both in code and by DB trigger.
- Late-transaction handling that never edits closed periods.
- API keys, scopes, IP allow-list, rate tiers, signed outbound webhooks with SSRF defence, outbox with exactly-once fan-out.
- Row-level security on every table (`apply_tenant_rls`) and no UPDATE/DELETE grants beyond the lifecycle columns (0203:279-288, 0102:73-77, 0104:173-179).
- Audit on every state change (`ORDER.INGESTED`, `ORDER.HELD`, `ORDER.CONFLICT`, `ORDER_EVENT.RECORDED`, `LATE_TRANSACTION.DECIDED`, `PRODUCT_VOLUME.SET`).

## 10. What is incomplete or absent (for the new model)

| Gap | Evidence |
|---|---|
| No product/service catalog, plans, pricing, features, FAQs, testimonials, demos, sales materials, eligibility, per-offering commission policy | only `product_volume_map` (0203:6-24) |
| No checkout, cart, price calculation, tax calculation, order creation by the platform | order totals are supplied (order-checks.ts:28-31); tax supplied (`tax_minor`, schemas.ts:30) |
| No payment capture, payment intent, gateway adapter, payment webhook, payment history, failed-payment handling | `provider_config.kind='payment'` is eligibility only (0101:9-31); no code beyond record |
| No subscription entity (plan, interval, status, start/end, renewal, upgrade/downgrade, cancel, grace, dunning) | `renewal_failed` refused (event-ingest.ts:140-142); engine has no recurrence concept (grep of packages/engine, pln, comp returned only a comment) |
| No customer accounts/login/registration; customers are `participant` rows of an end-customer type created from an external ref | par_create_customer (0205_b2_functions.sql:100-120); DEC-13 |
| No service quotation / inquiry / consultation / delivery-order tracking | no tables; `item_class='service'` is only a label |
| No invoice or receipt, no customer-facing refund policy workflow; refunds are inbound facts only | 0203_b2_orders.sql:142-175 |
| No public referral link / `/join/CODE` capture, landing pages, lead capture or click tracking | web public routes limited to sign-in, invitation, portal, privacy-request; `position_ref` is the only code |
| No notification of order/commission events beyond `order.ingested` outbound webhook | lib/outbox enqueue list |
| Order events and late items emit no outbound webhook | single enqueue in ord |
| Connector coverage: Shopify and WooCommerce only; WooCommerce partial refunds deferred; Shopify `orders/edited` ignored; guests refused | int/woocommerce.ts:4; int/shopify.ts:4-5, 48 |
| Raw source payloads are not kept after processing (only a hash); debugging/dispute evidence depends on the source system | ord/inbound.ts:186, 199 |
| `paid_at`/`fulfilled_at`/payment reference not persisted on the order (only the chosen `credited_at`) | 0203:77-113 |
| Currency is one per market (`CURRENCY_MISMATCH`); no multi-currency pricing per offering | ord/order-checks.ts:22-24 |
| `market_period_at` returns NULL for markets with several calendars (shortcut) | 0205_b2_functions.sql:20-26 |
| `idempotency_key` and `outbox_event` retention/purge not implemented | grep; B1 OI-1 |
| Import is single-process and in-memory; large exports need a worker | imp/import-gate.ts:4-8 |
| Missing order indexes noted open | MASTER_PROJECT_MEMORY.md B6 "missing order indexes (TK-B6-18)" |

## 11. What is needed to host first-party checkout and subscriptions (design implications, not decisions)

New domain modules in front of the existing sink (names illustrative; each needs an ADR):

1. **Catalog**: offering (product/service), plan/price (interval, amount, currency, trial, lifetime/one-time/custom), features, FAQ, testimonial, demo link, media, eligibility, commission-policy reference, status/versioning. Admin CRUD with RBAC + audit (reuse `product.manage` pattern and effective-dating of `product_volume_map`). Map each sellable plan to a SKU so existing `order_line.sku`/volume map keep working.
2. **Customer identity**: customer accounts separate from distributor logins (new realm, or extend `portal`), reusing `participant` of an end-customer type so attribution/servicing keep working (par_create_customer, 0205:100-120).
3. **Checkout**: server-side price calculation, tax, discount, idempotent order creation that calls the **existing** `processOrder`/`receive()` path with a first-party source (`api:`/`connector:` naming exists; a new source namespace needs the `apiSourceSystem` guard extended, ord/schemas.ts:11-12).
4. **Payments**: gateway adapter(s) for the target markets with signed webhooks (reuse HMAC verify and the 5-minute-window pattern of `provider-webhook.ts:9-15`), payment records, failed-payment handling, refunds initiated by the platform, PCI scope avoided via hosted checkout. Payment provider eligibility record already exists (0101).
5. **Subscriptions**: subscription, billing-cycle and invoice tables; renewal job (pg-boss exists, `lib/jobs.ts` / `defineSystemJob` used by int/dispatch.ts:100+), dunning, upgrade/downgrade proration, cancellation, expiry; emit one `order` (sales fact) per paid renewal so commissions can attach to a valid, live subscription.
6. **Commission link**: the engine's order model has no recurring/subscription notion; attribution is fixed on the first order. A renewal order must be tied to a subscription and to the original attribution (or policy rule) explicitly. Today `crm_servicer_at` re-derives attribution per order, which would silently move recurring credit if a servicer changes.
7. **Service quotations/orders**: quote, accept, deliver, milestone, recurring package; a paid quote becomes an order with `item_class='service'`.
8. **Events**: extend `EVENT_TYPES` and the `order_event` CHECK (0203:148-149), implement `renewal_failed`/cancel semantics, and add outbox topics for sales/subscription lifecycle.
9. **Retention**: store paid_at/fulfilled_at/payment ref and retain source payloads when the platform itself is the source.

## 12. Reusable for the new Digital Product and Services model

| Asset | How to reuse |
|---|---|
| `receive()` natural-key ingestion pipeline (ord/inbound.ts) | Make first-party checkout and every future gateway/ERP submit through it; gives dedup, hold/retry queue, audit, conflict persistence, outbox for free |
| `sales_order` / `order_line` / `order_event` immutables | Keep as the **sales fact ledger** feeding commissions; add new columns (offering_id, plan_id, subscription_id, payment_ref) via additive migration |
| `product_volume_map` effective-dating + GiST no-overlap pattern | Template for price/plan versioning and per-offering commission-policy versioning |
| Attribution engine + precedence setting + conflict flag + servicing | Reuse for customer-to-member linkage; adapt precedence (`link` = referral link at registration time) and persist the winning attribution on the subscription |
| Late-transaction queue | Reuse for refunds/cancellations after commission approval (reversals) |
| Event model with quantity guards | Reuse for refunds/chargebacks; add subscription semantics |
| `idempotency_key` + `idempotent()` wrapper | Reuse for checkout, payment confirmations, withdrawals |
| API keys / scopes / IP allow-list / rate tiers | Reuse for partner and automation integrations; add scopes (e.g. `catalog:read`, `subscriptions:write`) |
| Outbox + signed webhooks + SSRF guard + backoff | Reuse for customer/subscription lifecycle events; add topics |
| Connector webhook receiver + mapping layer | Reuse as the pattern for Stripe/SSLCommerz/bKash-style gateways (UNVERIFIED which gateways the founder will use) |
| `imp` validate/map/load/supersede pattern and `FileStore` | Reuse for bulk catalog, member, and legacy-sales onboarding |
| `provider_config` (kind payment/commerce), sealed secrets (`lib/secret-box`) | Reuse for gateway credentials |
| RLS `apply_tenant_rls`, set-once guard triggers, `recordAudit`, bigint minor-unit rule | Use unchanged for all new tables |
| Web orders feature (SC-31 orders, volumes tab, exceptions tab, late queue) | Staff-side visibility of sales facts; extend into the admin "Orders" view | apps/web/src/features/orders/*

## 13. CONFLICTS with the new vision (need superseding ADR; do not silently follow either side)

| # | Existing position | New vision | Severity |
|---|---|---|---|
| C1 | X-13 / DEC-01 / DEC-06: "No native storefront, inventory, LMS ... Commerce integrated, not built"; ingestion API + connectors only, "no customer-facing commerce screens" (DECISIONS_AND_OPEN_QUESTIONS.md:55, 76, 81) | First-party catalog, comparison, checkout, payment, subscription | high |
| C2 | X-16 / DEC-13: "No customer accounts / storefront screens; only two public customer-facing pages" (:58, :88) | Customer register/login, access, renewals | high |
| C3 | Ingestion routes refuse sessions: "accepts API keys with scope orders:write only" (ord/routes-ingest.ts:21-25) | Platform-originated orders by customers/members | medium |
| C4 | Orders are always third-party facts; the platform never prices, collects or refunds money. Provider kind `payment` is eligibility-only (0101:9-31) | Platform processes payments, failed payments, refunds | high |
| C5 | DEC-14/X-11: no numeric rate/threshold/window shipped; settings have no defaults and unset refuses actions (ten/settings.ts:41-43) | "Propose sensible configurable defaults" | medium; resolve as PROPOSED DEFAULT + confirmation workflow |
| C6 | X-20 / DEC-20: do not sell to Bangladeshi MLM operators; tenants cannot select Bangladesh for multi-level plans (:62, :94). Research: MLM Act 2013 requires a licence; none renewed since 2015; Digital Commerce guidelines say MLM cannot be run through e-commerce (research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:15-29) | Bangladesh distributors, referral network, team commissions | high, COUNSEL-REQUIRED (AQ-BD-01: single-level affiliate may or may not fall outside the Act, 70:38) |
| C7 | X-03 / DEC-03: no wallets or stored value, "earnings balance owed by the tenant" derived from ledger | "Wallet" with available balance and withdrawals (outside this subsystem, listed because order refunds feed it) | high |
| C8 | X-17: no recruiting tools; X-12: no percentage-of-volume pricing | Referral network, team commission, recurring commission | medium, COUNSEL-REQUIRED |
| C9 | Product classes are physical-goods oriented (`starter_kit`, `shipping`, restocking fee, exchange) (0203:11, event-ingest.ts:129-132) | SaaS/EdTech plans, service retainers | medium (schema CHECKs need extension) |
| C10 | `item_class` and event enums are closed CHECK constraints (0203:11, 148-149) | Admin adds offerings without developer changes | medium (offerings must become data, not enum) |
| C11 | Platform tenant model is B2B multi-tenant SaaS for direct-selling companies; the founder now describes a single company operating a marketplace | Single-operator marketplace | medium: UNVERIFIED how the founder intends tenancy; RLS and `tenant_id` everywhere assume tenants |

## 14. Backward-compatibility hazards

| Hazard | Evidence / reason |
|---|---|
| `sales_order` is write-once and `order_line`/`order_event` are insert-only with `forbid_mutation` triggers; no ALTER of semantic columns is safe. New columns must be additive and nullable | 0203:117-118, 138-139, 174-175 |
| `item_class` CHECK in both `product_volume_map` and `order_line`, and `order_event.type` CHECK, need a migration to widen; widening is safe, narrowing is not | 0203:11, 126-127, 148-149 |
| Commission engine reads `order_line.volumes` and `attributed_position_id`, `credited_at`, `purpose`; changing their meaning changes committed-period replays (hash-verified stored inputs, late replays) | comp/snapshot.ts:170-215; comp/late.ts:1-12 |
| `credited_at` semantics depend on the plan version's crediting event (`paid`/`fulfilled`); subscription renewals need a defined crediting event or the order is refused `CREDITING_EVENT_MISSING` | ord/order-checks.ts:46-69 |
| `orders.attribution_precedence` and `orders.new_buyer_type` have no default; every existing tenant has them set or ingestion is refused. New first-party sources must go through the same settings | ord/attribution.ts:18-24; order-checks.ts:96-104 |
| `source_system` namespace: API callers cannot use `shopify:`/`woocommerce:`; any new first-party namespace must be reserved the same way to prevent forgery of platform sales | ord/schemas.ts:11-12 |
| Existing natural keys `(tenant, source_system, source_order_id)` are unique forever; first-party order ids must not collide with imported/connector ones | 0203:111 |
| `inbound_event` unique natural key and held semantics: changing `idempotency_key` format (`order:<sys>:<id>`) would break dedup of historical rows | ord/inbound.ts:76-80; 0203:54-55 |
| Existing participants (customers) were created from `external_ref` strings like `shopify:123`; a new customer-account model must adopt them (do not duplicate), and must not delete or re-parent `participant`, `position`, `relationship` or `customer_servicing` rows | par_create_customer, 0205:100-120; 0202 customer_servicing |
| Servicing is effective-dated and drives attribution of future orders; changing the rule while recurring commissions are live moves credit | attribution.ts:72, 85-99 |
| Ledger/payout/tax tables downstream of runs are append-only and tied to runs; a refund of an already-paid order creates late/adjustment/clawback flows, never edits. A new "reversal" feature must reuse these, not rewrite history | comp/late.ts; 0203 late_transaction guard 255-277; X-24 (DECISIONS:66) |
| Outbound webhook topics are a published catalogue (`/v1/webhook-topics`, OpenAPI); removing or changing payloads breaks tenant integrations | int/topics.ts:9-62; int/openapi.ts |
| API-key scopes `orders:write` / `participants:write` are in minted keys; renaming breaks existing integrations; add scopes instead | iam/api-scopes.ts:10-21 |
| Migrations are forward-only with checksums; editing applied migrations breaks `migrate` (already seen on nmp_dev/nmp_e2e) | MASTER_PROJECT_MEMORY.md B6 "migrate refuses (checksum)"; next free migration numbers 0706+ | engineering/MASTER_PROJECT_MEMORY.md (B-MKT "next 0706") |
| RLS test: any new table with `tenant_id` lacks a policy fails the migration test | engineering/PROJECT_ENGINEERING_CONTEXT.md (Multi-tenancy section) |
| Connector secret/provider rows are tenant data; do not drop `provider_config` kind values used by the checklist (`payment_provider` item) | ten/checklist.ts:25-26 |
| Back-up before any migration touching `sales_order`/`order_*`: tables are unpartitioned (D-B2-18) and large tenants matter (1M-2M position memory limits are an open item) | 0203 header comment; MASTER_PROJECT_MEMORY.md B-MKT "AC-S1-2 2M not met" |

## 15. Compliance and integrity observations specific to this layer

- Fake-sale and duplicate protection that already exists: natural-key + payload hash dedup, per-source namespace guard, order-total equality check, future-timestamp guard (`TIMESTAMP_IN_FUTURE`), hold on unknown SKU, immutability, audit trail. These help integrity (vision item 12) but assume a trusted third-party store as the source of truth.
- Not present: self-referral detection (an attributed position equals the buyer's own position is by design credited to the buyer, `source='buyer'`, attribution.ts:68-71), payment-verified sales gating, "valid live subscription" check, recruitment-only-commission guard (a plan-engine concern outside this subsystem), customer refund policy text, earnings disclosure.
- Legal posture of repo research (not conclusions): Bangladesh multi-level activity is described as licence-gated and effectively closed; any Bangladesh referral/team-commission design is **COUNSEL-REQUIRED** (research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:15-18, 38; 75_MARKET_RESCORE_BANGLADESH_INDIA.md:49-50). Withholding tax on commissions (10% cited from a secondary source) must not ship without a Bangladeshi tax adviser (70:49, 55). Refund/cooling-off and buy-back rules for India are open questions AQ-12 (DECISIONS:189).

## 16. Open questions for the founder (business rules missing)

1. Tenancy: is the new product one operator (the founder's company) or still multi-tenant for several companies? (Affects every RLS table.)
2. Which payment gateways and markets at launch (Bangladesh, India, others)? UNVERIFIED in repo.
3. Who is merchant of record for customer payments and who holds funds before commission payout? (Interacts with X-03/DEC-03.)
4. Crediting event for subscriptions: first successful payment only, or every successful renewal, and after what refund window? (PROPOSED DEFAULT: credit only after payment success and a configurable hold period; value requires business confirmation.)
5. Refund and cancellation policy per offering (customer side) and how it reverses commission (PROPOSED DEFAULT: reversal of pending commission, adjustment of approved/paid via late/adjustment queue; windows configurable).
6. Is recurring commission paid to the original selling member only, or also up the referral chain; at what depth? (Single-level vs multi-level is the central legal question; COUNSEL-REQUIRED.)
7. Currency strategy: one per market (current) vs multi-currency offerings.
8. Whether existing physical-goods tenants and the SKU/volume model continue alongside the digital model (affects whether `item_class` widens or a parallel table is added).
