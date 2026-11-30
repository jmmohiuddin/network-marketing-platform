# Audit 05: orders, imports, integrations

Audited 2026-11-30, branch `claude/great-maxwell-qfh04p`, read-only. Requirements source: `engineering/transformation/MASTER_PROMPT.md` (§1-§20). Existing-system sources: `engineering/PROJECT_ENGINEERING_CONTEXT.md`, `engineering/MASTER_PROJECT_MEMORY.md`, `engineering/context/API.md`, `product-documentation/03-trd/05_INTEGRATION_REQUIREMENTS.md`, `engineering/increments/B2/HANDOFF.md`, and the code listed in §2.

Conventions: "UNVERIFIED" = not confirmed in a file. "PROPOSED DEFAULT (configurable)" = a suggestion, not a repo fact. "NEEDS COUNSEL" = legal/regulatory. Tests were NOT run in this audit; test figures come from `MASTER_PROJECT_MEMORY.md` and grep counts of `it(`/`test(` declarations (each-tables undercount).

---

## 1. Purpose and maturity

**What this area is.** Three modules that get commercial facts into the platform and push events out:

| Module | Path | Role |
|---|---|---|
| ORD | `apps/api/src/modules/ord` | Ingests orders and order events (API key only), fixes facts at ingestion (buyer type, purpose, attribution, line volumes, period), holds/rejects what it cannot process, late-transaction queue, product-volume map, order list/export |
| INT | `apps/api/src/modules/int` | Public OpenAPI document, outbound webhooks (outbox -> signed, SSRF-safe delivery), inbound Shopify/WooCommerce webhooks, sync health, sandbox payout-provider webhook, full data export |
| IMP | `apps/api/src/modules/imp` | CSV upload of three back-office files, validation, value mapping, load into `cpl_fact_*` (compliance overlay) and, for `kind=migration`, history for the migration module |
| (support) | `modules/iam/api-keys*.ts`, `api-key-auth.ts`, `api-scopes.ts`; `modules/pay/connectors.ts`; `lib/idempotency.ts`, `lib/outbox.ts` | Service accounts, API keys, scopes, connector rows, HTTP idempotency, outbox |

**Maturity.** Built, tested and browser-checked in increments B1 (2026-11-17), B2 (2026-11-17), B6 (2026-11-20) (`MASTER_PROJECT_MEMORY.md`; `increments/B2/HANDOFF.md` §1). Last recorded full run: 257 files, 5602 passed, 0 failed (B-MKT, before this audit). ORD/IMP/INT own about 180 test declarations in 18 files (§4).

**One-line verdict.** The ingestion pipeline (idempotent, fact-fixing, refund/return/chargeback aware, late-adjustment aware, tenant-isolated, webhook egress hardened) is production-grade and directly reusable as the sales-event spine. It models only physical-style, one-shot orders from an external store. There is NO catalogue, price list, plan, subscription, renewal, checkout or payment concept anywhere in the repo, and the one subscription hook (`renewal_failed`) is deliberately refused.

**Is there ANY catalogue/product/SKU/price/subscription concept? Answer: SKU only, as a volume-lookup key.**

| Concept | Present? | Evidence |
|---|---|---|
| SKU | Yes, as a free string, 1-64 printable chars | `order_line.sku`, `product_volume_map.sku` (`0203_b2_orders.sql`); regex `^[\x21-\x7e]{1,64}$` |
| Product record (name, description, images, category, status) | No | no such table in the 81 migrations (grep of all `CREATE TABLE`); engine passes `category: ''` (`comp/snapshot.ts` `engineOrder`, "rules naming categories are refused by validation (D-B3-18)") |
| Price / price list / plan / billing interval / trial | No | `order_line.amount_minor` is the charged line total only; no unit price column; no `price`, `plan`, `interval`, `trial` in any migration (grep) |
| Subscription / renewal / entitlement | No | grep `subscription\|renewal\|recurring` in `apps/api/src`, `packages/engine/src`, `packages/db/migrations`: only `order_event.type 'renewal_failed'` (CHECK), its zod enum, and its refusal (`ord/event-ingest.ts:140`); `pgboss.subscription` is the job queue |
| Volume map per SKU | Yes | `product_volume_map` (per market, effective-dated, EXCLUDE overlap), `item_class in (product, starter_kit, service, shipping, fee)` |
| Checkout / payment capture | No (by design) | TRD-05 §2.4 "Payment acceptance: out of the platform's flow"; `PROJECT_ENGINEERING_CONTEXT.md` "Storefront, LMS, GL are integrations" |

---

## 2. Inventory

### 2.1 Tables (migrations 0100-0104, 0200-0208, plus later edits)

| Table | Migration | Notes |
|---|---|---|
| `service_account`, `api_key` | `0102_b1_api_keys.sql` | Key = `nmpk_` + token; only SHA-256 stored (`key_hash` UNIQUE); `scopes text[]`, `rate_tier standard|high`, `ip_allow cidr[]`, `expires_at`, `revoked_at`, `rotated_from_id`, `last_used_at`; guard trigger: expiry only moves earlier, revocation final. No market column on `api_key` |
| `webhook_endpoint`, `webhook_delivery` | `0104_b1_webhooks.sql` | Endpoint: `https://` CHECK, sealed secret + previous secret with expiry, `topics text[]`; delivery: one row per attempt, outcome scheduled/delivered/failed/dead/cancelled, error enum (`ADDRESS_BLOCKED`, `DNS_FAILED`, ...), never deleted; SQL `webhook_fan_out`, `webhook_claim_due` (SECURITY DEFINER, system realm) |
| `outbox_event` | `0005_integration.sql` + `0104` (UNIQUE tenant,id) | Insert-only; `outbox_claim`, `outbox_settle` |
| `idempotency_key` | `0005_integration.sql` | PK (tenant, key, route); `request_hash`, stored `response` |
| `provider_config` (commerce connectors) | `0101_b1_launch.sql`, `0204_b2_cases_settings_connectors.sql` | CHECK `kind<>'commerce' OR (provider IN ('shopify','woocommerce') AND market_id NOT NULL AND webhook_secret_sealed NOT NULL AND name NOT NULL)`; `last_ok_at`; function `connector_for_webhook` (`0205`) |
| `product_volume_map` | `0203_b2_orders.sql` (+`0207` `volumes_valid`) | `(tenant, market, sku, item_class, volumes jsonb {measure: "<int string>"}, valid_from/valid_to, reason)`; `valid_to` set once |
| `inbound_event` | `0203`, `0207` (payload only while held), `0401` (`provider:` source), `0604` (`migration:` source) | One row per order/event write: `source` regex `^(api|connector):..` or `provider:<uuid>` or `migration:<uuid>`; `idempotency_key` text; `state held|processed|rejected`; `hold_reason UNKNOWN_SKU|ORDER_NOT_FOUND`; UNIQUE (tenant, source, key) WHERE state IN (held, processed) |
| `sales_order` | `0203` | Facts fixed at ingestion; `period_id`, `attributed_position_id`, `attribution_source` set once (trigger `set_once_guard`); UNIQUE (tenant, source_system, source_order_id); `0702` adds market/credited and amount indexes |
| `order_line` | `0203`, `0207` | Insert-only; UNIQUE (order_id, line_no); no unit price, no tax column |
| `order_event` | `0203`, `0207` | Insert-only; types refund, return, exchange, chargeback, chargeback_reversed, renewal_failed, cancelled; `lines jsonb`, `refund_minor`, `fee_minor`, `equal_value`, `volume_effect jsonb`, `reverses_event_id`; UNIQUE (tenant, source_system, source_event_id); trigger `order_event_quantity_guard` (OR001), `order_event_reversal_guard`, unique reversal index |
| `late_transaction` | `0203`, `0301` (FK to `run`) | pending -> decided -> consumed once; `handling adjust|restatement` |
| `import_mapping`, `import_batch`, `import_row_error` | `0004_import_compliance.sql`, `0604_b6_migration.sql` (`kind overlay|migration`) | Batch states uploaded, rejected, validated, mapped, loaded, superseded |
| `cpl_fact_participant/order/payout_line` | `0004` | Load target of overlay imports; `source import|native` (no `native` writer exists: grep `'native'` in apps/packages finds only the CHECKs) |
| `data_export`, `data_export_file` | `0602_b6_full_export.sql` | Full export, Ed25519 manifest |
| Settings keys (no defaults) | `apps/api/src/modules/ten/settings.ts` | `orders.purpose_required`, `orders.attribution_precedence`, `orders.new_buyer_type`, `orders.restocking_fee_volume_effect`, `integrations.sync_health`; `orders.crediting_event` retired (D-B6-05, now `plan_version.crediting_event`) |

### 2.2 Routes

| Route | File | Auth / permission |
|---|---|---|
| `POST /v1/orders` (API-10) | `ord/routes-ingest.ts` | API key scope `orders:write` only; a session gets `403 API_KEY_REQUIRED`; `Idempotency-Key` required |
| `POST /v1/order-events` (API-11) | same | same |
| `GET /v1/inbound-events`, `POST /v1/inbound-events/:id/retry` | same | `order.read`/`product.manage` for ALL markets; retry = `product.manage` all markets |
| `GET /v1/orders`, `/orders/export`, `/orders/summary`, `/orders/:id` | `ord/routes.ts` | `order.read`, market scope; export capped by `EXPORT_ROW_CAP` (50,000) and audited |
| `GET/POST /v1/product-volumes` | same | read `order.read|product.manage`; write `product.manage`, Idempotency-Key |
| `GET /v1/late-transactions`, `POST .../preview`, `POST .../decisions` | same | `late.manage`, market scope |
| `POST /v1/connectors/:id/webhooks` | `int/webhook-inbound.ts` | Public; HMAC over raw body; 1 MiB limit; `config.signedWebhook` |
| `GET/POST /v1/connectors`, `.../rotate-secret`, `.../withdraw`, `GET /v1/integrations/health` | `int/connector-routes.ts` | `integration.manage` all markets (+ step-up on install/rotate); health: `integration.read|manage` all markets |
| `GET /v1/openapi.json`, `/v1/webhook-topics`, `GET/POST/PATCH /v1/webhook-endpoints[...]`, `.../rotate-secret`, `.../test`, `.../deliveries`, `POST /v1/webhook-deliveries/:id/retry` | `int/routes.ts` | `integration.manage` all markets; step-up on create, rotate, URL change, re-enable |
| `POST /v1/webhooks/providers/:providerConfigId` | `int/provider-webhook.ts` | Sandbox payout events; HMAC over `<event id>.<timestamp>.<body>`, 300 s window (not order related) |
| `/v1/service-accounts`, `/v1/api-keys/options`, `/v1/service-accounts/:id/keys`, `/v1/api-keys/:id/rotate`, `/v1/api-keys/:id/revoke` | `iam/api-keys-routes.ts` | `integration.manage` all markets; step-up to mint/rotate/revoke |
| `POST /v1/imports`, `GET /v1/imports[/:id|/limits|/:id/errors|/:id/source-values]`, `POST /v1/imports/:id/mapping`, `.../load` | `imp/routes-imports.ts` | `import.manage` (+`migration.manage` for kind migration); `Idempotency-Key` on upload |
| `GET/PUT /v1/import-mappings`, `POST .../approve` | `imp/routes-mappings.ts` | `mapping.edit`, `mapping.approve` |
| `POST /v1/exports`, `GET /v1/exports[/:id|/model|/signing-key|/:id/files/:table]` | `int/export-routes.ts` | session `export.full` all markets or key scope `exports:full` |
| `/v1/migrations/*` (consumes loaded migration batches into `sales_order`) | `modules/mig` | `migration.manage`, out of this audit except the order write at `0605_b6_migration_functions.sql` |

### 2.3 Permissions and key scopes

Permissions used: `order.read`, `product.manage` (volume map + held-event retry), `late.manage`, `integration.read`, `integration.manage`, `import.manage`, `mapping.edit`, `mapping.approve`, `export.full`, `migration.manage` (`apps/api/src/lib/permissions.ts`). Scope catalogue (`iam/api-scopes.ts`, `API_SCOPES`): `compliance:read`, `participants:write`, `orders:write` (minter needs `integration.manage` for all markets), `ledger:export`, `exports:full`. Minting any scope needs step-up and all-markets holdings of its `permissions[]` (`assertScopesHeld`).

### 2.4 Jobs

`int.webhooks.dispatch` (cron `* * * * *`, `int/dispatch.ts`), `fullExportJob`, `fullExportScheduleJob` (`int/full-export.ts`). No job for: reconciliation poll, connector backfill, held-event auto-retry (only on arrival of the order, `releaseAwaiting`, or manual retry), `idempotency_key` or `inbound_event` purge (grep `DELETE FROM idempotency_key` finds nothing in apps/packages: UNVERIFIED retention, API.md proposes 35 days).

### 2.5 Screens (apps/web)

| Screen | Route | Files |
|---|---|---|
| SC-31 Orders + exception queue + volumes tab | `/orders`, `/orders/[id]` | `features/orders/{orders-page,exceptions-tab,volumes-tab,order-inspector}.tsx` |
| SC-32 Late-transaction queue | `/periods/late` | `features/orders/late-queue-page.tsx` |
| SC-13 Integrations: Public API keys, Webhook subscriptions, Storefront connectors, Payout providers, Sync health, Exports | `/settings/integrations` | `features/integrations/*` |
| SC-24/25 Imports, mapping editor, batch detail, migration | `/imports`, `/imports/new`, `/imports/[id]`, `/imports/mappings`, `/imports/migration[/id]` | `features/data/*`, `features/migration/*` |
| SC-29 policy fields for orders settings | `/settings` | `features/admin/settings/policy-fields.tsx` |

No member-, customer- or product-facing screen exists in this area.

---

## 3. How it works (the real flows)

### 3.1 How an order enters

Three inbound doors, all inbound-only (nothing in the repo calls a store: `pay/connectors.ts` header comment "Inbound only: nothing here calls a store").

| Door | Entry | Source key stored in `inbound_event.source` | Normalisation |
|---|---|---|---|
| API | `POST /v1/orders`, `/v1/order-events` with `Bearer nmpk_...` | `api:<source_system>` (`routes-ingest.ts`); `source_system` may not start `shopify:` or `woocommerce:` (`apiSourceSystem` refine) | zod `orderBody`/`eventBody` -> `orderInput`/`eventInput` (adds `buyer.auto_create=true`, attribution array) |
| Store connector | `POST /v1/connectors/:id/webhooks` (Shopify `orders/paid|fulfilled|updated|cancelled`, `refunds/create`; Woo `order.created|updated`) | `connector:<provider_config id>`; `source_system = shopify:<id>` / `woocommerce:<id>` | `mapShopify` / `mapWooCommerce` (`int/shopify.ts`, `woocommerce.ts`), shared `int/mapping.ts` |
| CSV | `POST /v1/imports` | not an order write for `kind=overlay`: loads `cpl_fact_*` for compliance reports R1-R5 (`imp/facts.ts`). Only `kind=migration` batches reach `sales_order`, through `mig_apply_batch` (`0605_b6_migration_functions.sql`: one shared `inbound_event` `migration:<id>`, one line `sku 'MIGRATED'`, optional one refund event) into a market still in `draft` | `imp/validate*.ts` |

Both live doors call the same facade: `ord/inbound.ts` `receive(tx, submission, ctx)` (re-exported by `ord/index.ts` as the "Connector facade").

### 3.2 API-10 `receive()` step by step (`ord/inbound.ts`, `order-ingest.ts`, `order-checks.ts`)

1. `idempotent()` (`lib/idempotency.ts`): header `Idempotency-Key` required (400 `IDEMPOTENCY_KEY_REQUIRED`); `idempotency_key` row (tenant, key, route) + SHA-256 of params+body; same key, other body -> `422 IDEMPOTENCY_KEY_REUSED` (API.md specifies 409 `IDEMPOTENCY_CONFLICT`: deviation); replay returns stored response with `Idempotent-Replayed: true`.
2. `receive()`: natural key `order:<source_system>:<source_order_id>` (events: `event:<source_system>:<source_event_id>`); transaction advisory lock on (tenant, source, key); `factsHash` = SHA-256 of canonical JSON minus `paid_at`/`fulfilled_at` (and minus event time for connector events).
3. Existing held/processed row with same hash and same crediting time -> replay (200, `replayed:true`) or another attempt if held; different hash or changed crediting time -> `409 ORDER_CONFLICT` / `EVENT_CONFLICT`, persisted as a `rejected` inbound event + audit `ORDER.CONFLICT`.
4. First attempt runs inside `SAVEPOINT ingest_attempt`; a `Refusal` (409/422) rolls back to the savepoint and is persisted as a `rejected` inbound event (`recordRejected`) with audit `ORDER.REJECTED`; the HTTP response is the stored refusal (so a retry with the same key replays it).
5. `processOrder`: `liveMarket` (code must exist and be `live`, else `422 MARKET_NOT_LIVE`) -> `assertOrderFacts` (currency = market currency `CURRENCY_MISMATCH`; line numbers unique; Σ line amounts = `amount_minor` `TOTALS_MISMATCH`; no timestamp beyond now + `ORDER_FUTURE_TOLERANCE_SECONDS` default 300) -> `creditedAt` (time of the plan version's crediting event; none scheduled -> `CREDITING_EVENT_NOT_CONFIGURED`; time missing -> `CREDITING_EVENT_MISSING`) -> `attributionPrecedence` setting (`ATTRIBUTION_NOT_CONFIGURED`) -> `assertNotIngested` (same `source_system`+id under another source -> `ORDER_CONFLICT`) -> `resolveBuyer` -> `purposeOf` -> `priceLines`.
6. `priceLines`: per SKU the `product_volume_map` row valid at `credited_at`; any SKU unmapped -> NOT a refusal: outcome `held UNKNOWN_SKU` (202, nothing written except a held `inbound_event` holding the payload). Volumes stored = per-unit map value x quantity.
7. Buyer: `participant` by `external_ref`; unknown -> created as a customer of type `orders.new_buyer_type` (setting, must be an active `counts_as_end_customer` type) via SQL `par_create_customer`, audited `PARTICIPANT.ENROLLED`; connectors with a merchant tag (`nmp:<ref>` Shopify customer tag, `_nmp_participant_ref` Woo meta) set `auto_create=false` and refuse unknown refs `BUYER_NOT_FOUND`; guest checkouts refused `BUYER_MISSING`.
8. Purpose (`purposeOf`): buyer type `counts_as_end_customer` -> `customer` (sending `purpose` -> `PURPOSE_INVALID`); others -> given `resale|personal` or `unspecified` (+`purpose_missing` flag if `orders.purpose_required` is true).
9. Insert `sales_order` (`period_id = market_period_at(market, credited_at)`, NULL when the market has several calendars: documented shortcut `0205`), `order_line` rows, then `servicingFromFirstOrder`, `recordLate`, audit `ORDER.INGESTED`, outbox topic `order.ingested` (ids only), response 201 with order facts. After a successful insert `releaseAwaiting` processes events held `ORDER_NOT_FOUND` for this order.

Held rows (`UNKNOWN_SKU`, `ORDER_NOT_FOUND`) are re-processed on the arrival of the order, by re-post, or by `POST /v1/inbound-events/:id/retry`; there is no timer.

### 3.3 Order / line / volume model

- `sales_order`: `source_system`, `source_order_id`, `market_id`, `brand_id`, `buyer_id`, `buyer_type_id` (type at crediting time, BR-ORD-01), `purpose`, `purpose_missing`, `attributed_position_id`, `attribution_source link|code|servicing|buyer`, `attribution_conflict`, `ordered_at`, `credited_at`, `period_id`, `amount_minor`, `tax_minor`, `currency`, `payload_hash`, `inbound_event_id`. Amounts bigint minor units; API strings of at most 18 digits (`minorString`).
- `order_line`: `line_no`, `sku`, `item_class` (copied from the map, not from the caller), `quantity` (1..1,000,000, int), `amount_minor`, `volumes` (jsonb: measure name `^[a-z][a-z0-9_]{0,31}$` -> integer string, line total), `source_line_id`. 1..500 lines per order.
- Volumes: tenant-named measures (e.g. `pv`, `qv`); the engine reads per-unit = line total / quantity (`comp/snapshot.ts` `engineOrder`; `tax` is 0n there, shortcut "no tax column"). Measures are opaque to ORD.
- Engine consumption: `comp/snapshot.ts` `orderInputs` reads orders with `credited_at` in the period of the calendar's market plus their events; `itemClass` excludes (`excludeItemClasses`, `packages/engine/src/primitives/volume.ts:131`); engine `Order` has `purpose`, `buyerTypeCode`, `creditPositionId` (null = company), no recurring/first-order flag (`packages/engine/src/types.ts` `Order`, `OrderLine`).

### 3.4 Attribution rules and precedence (`ord/attribution.ts`)

| Step | Rule |
|---|---|
| 0 | `orders.attribution_precedence` (array of `link`,`code`,`servicing`, no default) must be set |
| 1 | Buyer whose type `can_hold_positions` and who owns an active position at `credited_at` -> credited to own earliest active position, source `buyer`, hints ignored (no self-referral to a third party) |
| 2 | Hints (`attribution[]`, kinds `link`/`code`, value = a `position.position_ref`) resolve only to positions `active` at `credited_at` per `position_status_history`; a pending/suspended/terminated hit is dropped and flags `attribution_conflict`; unknown ref = no hint |
| 3 | Walk the precedence list: `servicing` = `crm_servicer_at(buyer, credited_at)`; `link`/`code` = resolved hint; first non-null wins; none -> `attributed_position_id NULL` (company) |
| 4 | `attribution_conflict=true` when a hint differs from the servicer or was dropped |
| 5 | `servicingFromFirstOrder`: a customer (`counts_as_end_customer`) with no servicer whose first order is attributed to an active position gets that position as servicer (`crm_set_servicer(..., 'first_order')`), audited `SERVICING.CHANGED`; races map to `409 SERVICING_CHANGE_PENDING` |
| Fixed | `attributed_position_id`, `attribution_source`, `period_id` set once; later servicing changes never re-attribute past orders (BR-ATT-02, test T-B2-28) |

There is no referral-code table, click/lead record, cookie or link tracking. A "referral code" is today exactly a `position.position_ref` (default `'P-' || upper(label)`, `gen_create_position` accepts a custom `p_position_ref`, `0205:123`) passed by the caller as a hint. Referral capture on a landing page is the caller's job. (Participant/CRM detail: audit 04.)

### 3.5 Returns, refunds, cancellations (`ord/event-ingest.ts`)

| Item | Behaviour |
|---|---|
| Types accepted | `refund`, `return`, `exchange`, `chargeback`, `chargeback_reversed`, `cancelled`. `renewal_failed` is in the zod enum and the DB CHECK but refused `422 EVENT_TYPE_NOT_SUPPORTED` (`event-ingest.ts:140`); test `ord/events.test.ts:179` pins the refusal |
| Order lookup | by (`source_system`, `source_order_id`) with row lock; order unknown -> held `ORDER_NOT_FOUND`, processed on the order's arrival |
| Lines | event names `line_no` (API) or `source_line_id` (store) + quantity; `return`/`exchange` need lines (`LINES_REQUIRED`); `chargeback`/`cancelled` default to every remaining quantity; connector quantities are clipped to what remains (C-B2-24); returned <= purchased else `422 RETURN_EXCEEDS_PURCHASED` (API check + DB trigger OR001) |
| Volume effect | per line: per-unit volumes x moved quantity x direction (-1 return/refund/chargeback/cancel; +1 `chargeback_reversed`, which negates its chargeback's stored effect exactly; 0 equal-value exchange); stored in `order_event.volume_effect` |
| Restocking fee | `fee_minor>0` needs setting `orders.restocking_fee_volume_effect` (`none|proportional`, no default, else `RESTOCKING_FEE_EFFECT_NOT_CONFIGURED`); proportional = refund/(refund+fee), half-up |
| Amount-only events | `refund` without lines -> empty `volume_effect`; the engine gets no event; run review adds a BLOCKING exception `unreversed_event:<id>` (`comp/review.ts:63`, SEC-B3-8). No check anywhere that `refund_minor` <= order amount or cumulative refunds (event-ingest.ts has none; DB CHECK only `>= 0`) |
| No refund window | no cooling-off/returns-window rule in ORD; events accepted at any time; D-R1/D-R2 left to counsel |
| Period | event `period_id = market_period_at(market, occurred_at)`; against a committed period -> late |
| Connectors | Shopify `refunds/create` -> `return` if any `restock_type=return` else `refund`, `orders/cancelled` -> `cancelled`; Woo `order.updated` status `refunded` -> refund of all remaining lines, `cancelled` -> cancel; Woo partial refunds deferred (HANDOFF §5) |

### 3.6 Crediting event and late transactions

- Crediting event = `plan_version.crediting_event IN ('paid','fulfilled')` (`0300_b3_plans.sql:65`), read by `plan_crediting_event(market, ordered_at)` (`0600_b6_plan_governance.sql`: version in force, else market's earliest version, else NULL). Docs also list "end of cooling-off" (`ENGINE_GENEALOGY.md` D-R1) but the CHECK allows only two values.
- `credited_at` = `paid_at` or `fulfilled_at`. The period is then `market_period_at`. If `committed_periods_overlapping` returns a committed/paid/closed period, a `late_transaction` (`pending`, handling `adjust`) is inserted per such period (`ord/late.ts`), under a shared advisory lock against a concurrent commit. Staff decide `adjust|restatement` on SC-32 (`late.manage`); a run consumes decided items as adjustment origins (`comp_late_catch_up`, `comp/late.ts`, `consumed_by_run_id`). The committed period is never edited (BR-PER-04, MONEY.md I-15).
- Run gate: `comp/preflight.ts` `marketSync` -> `422 SYNC_BEHIND` when a connector/API source of the market is `behind` or `failing`; commit adds exception `sync_stale`.

### 3.7 Duplicate protection (layers)

| Layer | Mechanism | Where |
|---|---|---|
| 1 HTTP key | `Idempotency-Key` + request hash, stored response, scoped (tenant, key, route[, portal user]) | `lib/idempotency.ts`, table `idempotency_key` |
| 2 Natural key | `inbound_event` UNIQUE (tenant, source, key) for held/processed; per-key advisory lock (`lockKey`) | `0203`, `ord/inbound.ts` |
| 3 Domain uniqueness | `sales_order` UNIQUE (tenant, source_system, source_order_id) + cross-source `assertNotIngested`; `order_event` UNIQUE (tenant, source_system, source_event_id); one reversal per chargeback | `0203`, `0207` |
| 4 Serialisation | order row `FOR UPDATE` for events; DB quantity guard takes the same lock | `event-ingest.ts` `lockOrder`, `order_event_quantity_guard` |
| 5 Body drift | payload hash of facts; changed body = persisted 409 conflict (corrections must arrive as events) | `inbound.ts` `factsHash` |
| 6 Immutability | `forbid_mutation` triggers on `order_line`, `order_event`; `sales_order` only 3 once-set columns writable by `nmp_app` | `0203` |
| Tests | TS-15 (duplicate webhook = one order), T-B2-25 (concurrent posts), AC-ORD1-1, AC-22.2 | `ord/orders.test.ts`, `int/connectors.test.ts` |

### 3.8 Webhooks (outbound, FR-INT-001; `int/*`)

- Topics (catalogue `int/topics.ts` `WEBHOOK_TOPICS`, 11): `compliance.snapshot.ready`, `market.went_live`, `case.decided`, `order.ingested`, `genealogy.changed`, `run.committed`, `plan.version.activated`, `payout.batch.approved`, `payout.settled`, `payout.returned`, `period.closed`. Payloads are ids and minimal data, no personal data. There is no order-event, refund, subscription or commission-accrual topic.
- Flow: state change writes `outbox_event` in the same transaction (`lib/outbox.ts` `enqueueOutbox`) -> job `int.webhooks.dispatch` each minute: `outbox_claim(1)` + `webhook_fan_out` (one `webhook_delivery` per active endpoint subscribed and existing when the event was written) -> `webhook_claim_due` (100, lease, `SKIP LOCKED`) -> 4 concurrent attempts.
- Standard Webhooks: headers `webhook-id` (= event id), `webhook-timestamp`, `webhook-signature` = `v1,<base64 HMAC-SHA256(key, "id.timestamp.body")>`; key = base64 part of secret `whsec_<32 random bytes base64>`; two space-separated signatures during the rotation grace window (`signatureHeader`, `transport.ts`). Body `{id, type, occurred_at, tenant, data}`. Secret sealed with `lib/secret-box` context `webhook:<endpoint id>`, shown once.
- Retry: base 60 s doubling to cap 21,600 s, +/-10 % jitter, give up after 72 h -> `dead` + audit `WEBHOOK.DELIVERY_DEAD` (config `WEBHOOK_RETRY_BASE_SECONDS`, `_MAX_SECONDS`, `WEBHOOK_GIVE_UP_HOURS`); manual `POST /v1/webhook-deliveries/:id/retry`; disabling an endpoint cancels scheduled attempts.
- SSRF-safe egress (`int/address-guard.ts`, `transport.ts`): URL must be `https`, no userinfo, port in `WEBHOOK_ALLOWED_PORTS` (default 443), no `localhost`/`.local`/`.internal`/`.localhost`, IP literals checked; at every delivery the host is resolved by c-ares with a 5 s deadline, EVERY address must be public (IANA special-purpose v4/v6 blocklists, IPv4-mapped/NAT64/6to4 judged by the embedded v4, zone ids refused), the socket is pinned to the vetted address (no second lookup), no redirects (3xx = `REDIRECT_REFUSED`), no connection reuse, 10 s total timeout, at most 4 KiB of response read.

### 3.9 Inbound webhooks (connectors)

`POST /v1/connectors/:id/webhooks`: connector looked up by id in the system realm (`connector_for_webhook`), unknown/withdrawn = 404, signature = base64 HMAC-SHA256 of the raw body under the sealed per-connector secret (Shopify `x-shopify-hmac-sha256`, Woo `x-wc-webhook-signature`), constant-time compare, else `401 SIGNATURE_INVALID`. Then run as a system actor inside the connector's tenant. Mapping refusals and ORD refusals are persisted and answered 200 so the store stops retrying; held answers 202. There is no timestamp/replay window on connector webhooks (only natural-key dedupe); the sandbox provider webhook does have one (300 s). Success updates `provider_config.last_ok_at`. Connector secrets are typed by the admin (`pay/connectors.ts`), not issued by the platform.

### 3.10 API keys and scopes

Create service account (`/v1/service-accounts`) -> mint key (`/v1/service-accounts/:id/keys`, step-up, `API_SCOPES` + minter must hold each scope's permissions for ALL markets) -> token shown once (`nmpk_` prefix + 7-char id in `key_prefix`) -> `apiKeyOrSession` (`iam/api-key-auth.ts`): bearer pattern, `auth_find_api_key(sha256)` (revoked/expired/disabled account/archived tenant excluded), IP allow-list, per-key rate limit (standard 120/min, high 1200/min, `429 RATE_LIMITED` + `Retry-After`), scope check (`403 SCOPE_MISSING`), usage stamp at most once a minute. Key caller gets `request.apiKey`, `request.auth` stays null (cannot reach session routes). Rotation with a grace window (`API_KEY_MAX_GRACE_MINUTES` 10,080). A key acts on every market of the tenant: there is no per-key market scope (`api_key` has no market column), unlike API.md §4.3 "key's market scope includes `market`".

### 3.11 Connector framework and health

- Framework = two hard-coded mapping functions (`mapShopify`, `mapWooCommerce`) returning `Mapped` (`order|event|ignored|rejected`), one inbound handler, `provider_config` rows (one recorded connector per provider+market, unique name). No adapter interface for commerce, no pull/backfill/reconciliation poll (deferred "hosted/V1", HANDOFF §5; required by TRD-05 §2.2). Adding a third commerce provider needs a migration (CHECK `provider_config_commerce_connector`) plus a mapping module plus webhook header table in `webhook-inbound.ts`.
- Health (`int/health.ts` `syncHealth`, API-37): per recorded connector and per distinct `api:%` source seen: `last_success_at`, `lag_seconds`, `errors_24h`, `held`, `held_overdue` (>24 h), `last_error`; state = `failing` if the latest inbound event of the source is `rejected` or a held item is over 24 h or lag > `failing_after_minutes`; `behind` if lag > `behind_after_minutes`; `thresholds_not_set` when `integrations.sync_health` is unset (no default). No heartbeat: a quiet source drifts to behind (shortcut comment `health.ts:5`).

### 3.12 CSV import (IMP)

Upload (`POST /v1/imports`, multipart, synchronous, 10 MiB per file default, one concurrent import per API process else `429 IMPORT_BUSY`) of `participants.csv`, `orders.csv`, `payout_lines.csv` for a market and month range: validate whole batch (required columns, types, integers in minor units, pseudonymous ids, orphan references, duplicates, genealogy cycles, forbidden personal-data columns by header words and email-address content sampling `imp/forbidden-columns.ts`) -> any error = batch `rejected`, findings stored (capped), files never stored -> `validated` -> attach an APPROVED value mapping (`mapped`; must cover participant types and starter-kit codes) -> `load` (one transaction, breach contact required, covered older batches `superseded`, facts into `cpl_fact_*`, control totals reconciled, data-quality report). Note API.md API-01 specifies `202` + async job; the build is synchronous `201` (shortcut `imp/import-gate.ts`). Overlay batches feed compliance snapshots only (`cpl`), never `sales_order`.

---

## 4. Test coverage and known open bugs

Test files (grep count of declarations; API tests use a real database with a cross-tenant case): ORD 5 files / 55 (`orders.test.ts` 24, `events.test.ts` 13, `queue.test.ts` 8, `list-export.test.ts` 6, `volumes.test.ts` 4); INT 8 files / 73 (`connectors.test.ts` 17, `full-export.test.ts` 14, `dispatch.test.ts` 11, `webhooks.test.ts` 10, `address-guard.test.ts` 8, `openapi.test.ts` 8, `export-model.test.ts` 3, `transport.test.ts` 2); IMP 5 files / 52 (`validate.test.ts` 15, `imports.test.ts` 13, `load.test.ts` 10, `mappings.test.ts` 9, `migration.test.ts` 5). Plus `iam/api-keys.test.ts`, `lib/idempotency.test.ts`, `packages/db/test/b2-guards.test.ts`. Cross-tenant denial appears in `ord/orders.test.ts` (12 `globex` refs), `int/connectors.test.ts`, `imp/imports.test.ts`. Not exercised in the browser (HANDOFF §4): WooCommerce, connector rotate/withdraw, webhook refunds/cancel, sync behind / held 24 h. Not covered anywhere: subscription flows (nothing exists), connector webhook replay window, load/throughput of ingestion (UNVERIFIED: no ingestion benchmark found; S-1/S-2 spikes cover engine and ledger).

Open items touching this area (sources: `engineering/BUG_REGISTER.md`, `increments/B2/HANDOFF.md` §4, code comments):

| ID | Sev | What |
|---|---|---|
| BUG-081, BUG-082, BUG-075/076 | LOW | SC-31/SC-13 show raw refusal codes and `connector:<uuid>` instead of names |
| BUG-071, BUG-090 | LOW | Late queue / volumes print raw minor units |
| BUG-086 | MEDIUM | `GET /v1/late-transactions` lacked `consumed_by_run_id`; register says "Fixed with regression test (API; not yet verified in browser)" (`BUG_REGISTER.md:90`) |
| OI-4 | - | `crm_set_servicer` unmapped 23514 on the manual servicing route -> 500 (ingestion path is mapped) |
| OI-5 | - | Connector webhook: unknown id 404 vs known id bad signature 401 (existence answer); IP_NOT_ALLOWED before limiter |
| OI-6 | - | `market_period_at` returns NULL for markets with several calendars (ingested order gets `period_id` NULL) |
| OI-7 | - | Volume regex vs bigint range: fixed in ord (`orders.test.ts:408`); DB regex allows 19 digits (UNVERIFIED if closed) |
| SEC-B2-2, SEC-B3-8, SEC-B6-6/7 | MED/LOW | Fixes in tree, "not re-reviewed" per register |
| TK-B6-20 | - | Security backlog re-review still not done (MEMORY B-MKT open) |
| Shortcuts in code | - | `ord/order-ingest.ts:57` same-microsecond double audit; `ord/refusal.ts:15` duplicated SQLSTATE map; `int/health.ts:5` no heartbeat; `imp/import-gate.ts` per-process gate; `imp/findings.ts:23` finding cap; `comp/snapshot.ts` tax 0n and no category |

---

## 5. What works / what is incomplete

**Works (verified by reading code and tests, not by running).**
- Exactly-once order and event ingestion under retries, concurrency and body drift (§3.7), with every refusal persisted and replayable.
- Facts fixed at ingestion; corrections only as events; append-only tables enforced by triggers and grants.
- Return/refund/chargeback/cancel semantics per line with quantity guard, restocking fee setting, exact chargeback re-credit.
- Late transactions routed to adjustments in the open period; period never edited.
- Outbox -> Standard Webhooks delivery with retries, dead letters, rotation grace, SSRF hardening and tests (`address-guard.test.ts`, `dispatch.test.ts`, `webhooks.test.ts`).
- API keys: hashed, scoped, IP-restricted, rate-limited, rotatable, step-up to mint; scope privilege check against minter.
- Shopify and WooCommerce inbound mapping including discounts, tax, hints, refunds, cancellations, tagged buyers.
- CSV overlay import with whole-batch rejection, forbidden-column detection, versioned approved mapping, supersede-not-delete.
- OpenAPI 3.1 document generated from the same zod schemas (`int/openapi.ts`, `GET /v1/openapi.json`).

**Incomplete or deliberately absent.**
- No catalogue, price, plan, subscription, entitlement, checkout, payment, invoice, quotation, service order or fulfilment objects (§1 table).
- Subscription events: `renewal_failed` refused; no renewed, cancelled, expired, paused, upgraded, downgraded events (FR-ORD-006 is V1, "Should", `02_FUNCTIONAL_REQUIREMENTS.md:1323`).
- Connectors: webhook-only; no poll, backfill, reconciliation, third provider (OQ-15); Woo partial refunds; no webhook timestamp window.
- Order list/export is read-only operations tooling (SC-31); no member- or customer-facing order view; customers are participants without accounts (DEC-13).
- Outbound topics: no per-order, per-refund or commission topics.
- Retention/purge of `inbound_event` (rejected rows persist as history, one per conflicting redelivery) and `idempotency_key` not implemented (OQ-32 open).
- Imports are overlay analytics and migration only; no lead/customer/product CSV import path.
- No per-key market scoping; `API.md` §4.3 says the key's market scope must include the order's market.

---

## 6. What the new business model can reuse unchanged

| Asset | Reuse |
|---|---|
| `receive()` facade + `inbound_event` natural-key dedupe + `idempotent()` | Spine for any sale event from a native checkout, reseller, or partner system |
| `sales_order`/`order_line`/`order_event` immutability and fact-fixing | Auditable sales ledger source for commission (§7, §12, §15 "no duplicate transactions") |
| Return/refund/chargeback/cancel machinery with per-line volume reversal | Refund and chargeback commission reversal (§7 "rules must account for refunds, cancellations") |
| Late-transaction queue + adjustment origins | Refund after the commission month closed |
| Attribution engine (buyer-own > hints > servicing, conflict flag, no self-credit to third party) | Selling-member attribution; `link` and `code` hints are the product/personal referral-link hooks (§6) |
| Held queue (`UNKNOWN_SKU`) | Safe handling of a product launched before its volume row exists |
| `product_volume_map` effective-dated per market | Per-SKU commissionable volume per billing cycle (needs richer metadata, §7 of this note) |
| Outbox + Standard Webhooks + SSRF-safe egress | Notifications to the checkout, LMS, CRM, email and SaaS provisioning systems |
| API keys, service accounts, scopes, rate tiers | Credentials for the checkout service, partner apps, product-fulfilment services |
| Idempotent HTTP layer, OpenAPI generation, cursor pagination, envelope | All new endpoints |
| Connector webhook skeleton (raw-body HMAC, system actor, persisted refusals) | Pattern for a payment-gateway or SaaS-billing connector |
| Sync health + run gate | Guard that commissions are not computed over a stalled sales feed |
| Orders list/export, exception queue, SC-32 | Admin "Sales", "Orders", exceptions screens (§13 admin nav) |
| Full export, audit on every ingest | Reporting and compliance evidence |

---

## 7. Gaps against the master prompt

| Requirement (§) | Status | Note |
|---|---|---|
| §3/§4 product and service catalogue (name, category, description, images, features, pricing, plans, benefits, commission, eligibility, materials, FAQ) | absent | Only SKU + volumes. No table, no admin API. "Administrators can add offerings without developer changes" (§3) is true only for volume rows (`POST /v1/product-volumes`), not offerings |
| §3 pricing models (monthly/quarterly/annual, lifetime, one-time licence, custom, retainer, project, quotation) | absent | ORD records an amount per charge; no price or interval; no quotation or project object |
| §4 purchase workflow, payment, confirmation, access to purchased product | absent / conflicts | No checkout, no payment capture, no entitlement; TRD-05 §2.4 puts payment outside the platform |
| §4 subscription management (activation, renewal, expiry, payment history, up/downgrade, cancellation, reminders, failed payment, status) | absent | `renewal_failed` refused; no state machine; no dunning/reminders (messaging only for portal notices, outside this area) |
| §4 "member sees which products customers bought and whether subscriptions are active" | partial | Orders list is staff only; portal "My customers" read-only (audit 04); no subscription status |
| §6 referral links, product-specific links, lead/customer/sales/conversion tracking | partial | `link`/`code` hints carry a `position_ref`; no link registry, product-specific link, click or lead capture, no conversion funnel |
| §7 per-offering commission policy, recurring commission, service commission, bonuses, campaigns | partial | Engine plan rules can key on `itemClass`/`productId` (`excludeItemClasses`, items filters); category rules refused; no recurrence or "eligible underlying subscription" input; recurring policy = rule per renewal-SKU only |
| §7 statuses Pending/Approved/Paid/Reversed/Cancelled | outside area | Run/ledger states exist (audit 02/06); ORD supplies reversal inputs only |
| §7 "do not pay recurring commissions indefinitely without valid policy" | absent | Nothing bounds renewals counted (no cycle number, no max cycles) |
| §8 CRM lead pipeline | absent | X-13 forbids; CSV import forbids names/contact columns (BR-IMP-01) |
| §12 refund adjustments, auditable records | partial | Event + audit trail exists; refund adjustments to commission via late queue/clawback |
| §13 sales, subscriptions, refunds, MRR/ARR, renewals, retention reports | partial / absent | SC-31 summary + export exist (`/v1/orders/summary`, `orderSummary`); no MRR, ARR, retention, renewal reports |
| §15 fake sales, self-referral, duplicate transactions, artificial subscription activity | partial | Duplicate and self-credit controls strong; NO control against zero-amount orders earning volume (no check that volumes > 0 requires amount > 0, UNVERIFIED by test), against same-payment-instrument self-purchase, or refund-after-commission abuse beyond clawback |
| §15 refund policy, earnings disclosure | out of area | NEEDS COUNSEL; no refund-window rule in ORD |
| §16 secure APIs, server-side validation, idempotency, audit, tests | exists | Strong |
| §16 "secure payment integrations" | absent | Only payout sandbox adapters (pay module); no payment-in |
| §18 Journey 2/3/4 (purchase -> attribution -> commission; service quotation; renewal) | partial | Attribution and commission are testable if an external store sends the order; quotation, plan selection, renewal notification and renewal commission policy are not |
| §14 admin nav "Orders", "Subscriptions", "Customers" | partial | Orders exists; Subscriptions and Customers (staff) absent |

---

## 8. Conflicts with existing hard rules

| Rule | Source | Why the transformation conflicts |
|---|---|---|
| X-13, DEC-01, DEC-06, ADR-08 "No native storefront ... CRM pipelines ... LMS ... marketing automation" | `DECISIONS_AND_OPEN_QUESTIONS.md` lines 43-66, 76, 81, 114 | Master §4/§6/§8/§10/§11 require marketplace, checkout, CRM pipeline, LMS and resource center. Commerce is "integrated, not built" (Ingestion API and connectors). Needs a founder-level reversal recorded in `07_OPEN_DECISIONS_AND_CONFLICTS.md` |
| X-16, DEC-13 "No customer accounts / storefront screens; customers are not users" | same | Native purchase, "register/log in", "access purchased product", renewal reminders need customer identities |
| TRD-05 §2.4 "Payment acceptance: out of the platform's flow"; AQ-01 provider eligibility (launch blocker; Stripe prohibits MLM, PayPal needs pre-approval, Indian/Malaysian gateways list MLM as banned/high-risk, `API.md` §6.3) | `05_INTEGRATION_REQUIREMENTS.md` | A native checkout makes the platform (or tenant) a merchant; payment provider eligibility is a launch blocker. NEEDS COUNSEL |
| X-03, DEC-03 "no wallets, e-pins, crypto; never hold funds" | DECISIONS | Master §12 "wallet" and §5 "available balance" must stay a derived "earnings balance owed by the tenant"; a checkout must not hold customer or member funds. Provisional pending counsel Q-2 |
| X-20, DEC-20 "do not sell to Bangladeshi MLM operators; tenants cannot select Bangladesh for multi-level plans" | DECISIONS lines 62, 94; AQ-13 line 190 | Master §15 names Bangladesh law as the target. Market gating in TEN/PAR conflicts directly. NEEDS COUNSEL (AQ-13) |
| X-01, BR-HON-01 "no income projections / potential-earnings" | DECISIONS, `API.md` §2.6 | Product pages showing "sales commission" per offering (§4) to prospects and recruits can read as earnings claims; `API.md` §2.6 forbids any endpoint returning projected earnings. NEEDS COUNSEL; show only rule text, not amounts per sale to non-members |
| X-17, X-01 "no recruiting tools" | DECISIONS | Master §9 network growth, §5 onboarding "build a network" and join links must not become recruiting tooling or recruitment-only commission (also master §15) |
| X-11 / DEC-14 "no numeric rate, threshold or window anywhere; values from settings; tests use labelled fixtures" | DECISIONS | Master §19.15 asks for "sensible configurable defaults" (commission %, recurring months, refund window). The repo rule forbids shipped defaults. Needs a decision: defaults only as labelled seed/template data per tenant, never code or settings defaults |
| X-24, BR-ATT-02, BR-ORD-01, API.md §2.6 "no PUT/PATCH/DELETE on orders, events, ..." | DECISIONS, `API.md` | Subscription state changes (upgrade, downgrade, cancel) must arrive as new events/orders, not edits of an order. A mutable "subscription" object is allowed only as a separate table that never rewrites order facts |
| BR-ORD-04 natural key + changed body = 409 | `ENGINE_GENEALOGY.md:201` | A renewal that reuses the original order id with new amounts or dates is refused; each charge needs its own `source_order_id` |
| BR-ORD-05 run blocked when sales feed behind | `ENGINE_GENEALOGY.md:215` | A new internal source would join this gate (and, with thresholds unset, `failing` on its last refused event) |
| D-R1 crediting event (paid/fulfilled; "end of cooling-off" documented but not storable) | `ENGINE_GENEALOGY.md:699`, `0300_b3_plans.sql:65` | Refund-window-based crediting (digital goods with a statutory cooling-off) is not expressible without a migration. NEEDS COUNSEL |
| BR-REV-09 "never debit a distributor's bank" | MONEY.md | Commission clawback for refunded renewals must stay a receivable netted against future earnings; no card/bank debit of members |
| BR-IMP-01/02 no personal data in overlay imports; pseudonymous ids | `MVP_A_SPEC.md` | Lead/customer CSV import (names, phones, emails) cannot use IMP |
| E-ADR (scope: immutability of `inbound_event.source` regex) | `0203`, `0401`, `0604` | New `source` families (e.g. `checkout:`) need a migration to the CHECK; forward-only migrations (no edit of applied files) |

---

## 9. Risks and constraints for extending this area

**Architecture constraints**
- Migrations are forward-only (`PROJECT_ENGINEERING_CONTEXT.md`); next free number is 0706 (0700-0705 used by B-MKT, `MASTER_PROJECT_MEMORY.md`; V1 range 0800-0899). Several CHECKs must be widened by new migrations: `product_volume_map.item_class`/`order_line.item_class` (5 values), `order_event.type`, `inbound_event_source_check`, `provider_config_commerce_connector` (providers). Two trigger functions (`order_event_quantity_guard`, `order_event_reversal_guard`) hard-code event types.
- Engine pins: `OrderEventType` excludes `renewal_failed` (`packages/engine/src/types.ts`); `comp/snapshot.ts` `ENGINE_EVENT_TYPES` filters; an engine change must stay byte-identical for existing plans (engine versioning, `ENGINE_VERSION 0.2.0` in memory).
- Tenant id only from session or key; internal callers of `receive()` must run inside `runInTenant` with an actor (connector pattern in `webhook-inbound.ts`).
- Money/volume as bigint strings, no floats; `minorString` max 18 digits.

**Behavioural risks if renewals are pushed through the current pipeline**
1. A stream of `renewal_failed` events produces refused (`422`) inbound rows; the source's latest event is `rejected` so health state becomes `failing` and `preflight` raises `SYNC_BEHIND` for the whole market (`int/health.ts` `stateOf`, `comp/preflight.ts` `marketSync`): a failed-payment feed would block commission runs. Same for any 409 `ORDER_CONFLICT`.
2. Every refused redelivery inserts a new `rejected` `inbound_event` row (partial unique index covers held/processed only): unbounded growth under retry storms; no purge job.
3. `cancelled` reverses volume of remaining lines (full clawback of the order); using it for "subscription cancelled, future cycles stop" would reverse already-earned cycles.
4. Amount-only partial refunds (proration, service credit) create a blocking `unreversed_event` review exception on every run until resolved.
5. Zero-amount (trial) or discount-only orders still earn full SKU volume unless the SKU's map row is zero-volume (no cross-check amount vs volume): fake-sale and trial-abuse vector (§15).
6. `period_id` NULL for markets with several calendars; late detection (`committed_periods_overlapping`) still works by time, but `order_event.period_id`/`sales_order.period_id` are not set: reporting by period would miss them.
7. One currency per market and `CURRENCY_MISMATCH`: a global digital catalogue priced in several currencies needs one market per currency (and a plan, calendar, launch checklist per market).
8. Market `live` requires the launch checklist, a scheduled plan version with crediting event, `orders.new_buyer_type`, `orders.attribution_precedence` settings (no defaults): onboarding a new tenant cannot ingest anything until configured (`ATTRIBUTION_NOT_CONFIGURED`, `CREDITING_EVENT_NOT_CONFIGURED`).
9. Connector webhooks: no replay window, no poll; a dropped Shopify/Woo delivery is never repaired; `unknown connector 404 / bad signature 401` leaks connector existence (OI-5).
10. Key blast radius: an `orders:write` key can write orders for every market of the tenant and to any `source_system` outside the `shopify:`/`woocommerce:` prefixes; one leaked key can inject commissionable volume for any attributed position (mitigated by IP allow-list, expiry, rotation, rate limit; not by market or source scoping).
11. Import gate is per process (`MAX_CONCURRENT_IMPORTS = 1`); synchronous parse of 10 MiB holds ~290 MiB: not a path for bulk customer or product loads.
12. `idempotency_key` rows never purged (UNVERIFIED, none found); every checkout request writes one (response bodies include buyer external refs).

**Compliance/legal flags (NEEDS COUNSEL)**: earnings disclosure on product pages; refund and cooling-off periods per market and their link to the crediting event; recurring commission duration and "eligible underlying subscription" policy; Bangladesh gating (X-20/DEC-20); payment-provider acceptance of MLM-adjacent merchants (AQ-01); consumer-protection rules for subscription auto-renewal.

**PROPOSED DEFAULT (configurable)** items are listed in §10, because DEC-14 forbids shipping them as defaults.

---

## 10. What a native checkout + subscription renewal must emit into this pipeline

Assumption: checkout and billing run in the same deployment but as an internal producer, calling `receive()` in-process or `POST /v1/orders` with a service-account key. Everything below is a requirement on the producer or on a new migration. Business values are PROPOSED DEFAULT (configurable) and NEEDS COUNSEL where legal.

### 10.1 Mandatory fields per charge (initial purchase and every renewal)

| Field | Rule in `ord` | What the producer must do |
|---|---|---|
| `source_system` | `^[a-z0-9][a-z0-9_.:-]{0,63}$`, not `shopify:`/`woocommerce:` | Fixed value for the native store, e.g. `native-checkout` (API route) |
| `source_order_id` | unique per tenant+source; changed body = `409 ORDER_CONFLICT` | One id per successful charge: initial = checkout order id; each renewal = invoice or payment id, NEVER the subscription id |
| `market` | must be `live`; `currency` = market currency | Resolve market from the customer's billing country/currency; one market per currency |
| `buyer.external_ref` | participant looked up or auto-created as `orders.new_buyer_type` | Stable customer id; a member buying for self is their own participant ref |
| `attribution` | optional array of 1-2 hints (`link`/`code` + `position_ref`) | Initial purchase: the referral `position_ref` captured at link click. Renewal: send nothing (servicing wins, set by the first attributed order) or resend the original ref; with `[link, ...]` precedence a differing hint raises `attribution_conflict` |
| `ordered_at`, `paid_at`, `fulfilled_at` | none in future beyond 300 s; crediting event decides which one is required | Send `paid_at` = gateway capture time; for `fulfilled` crediting also `fulfilled_at` = access-granted time; webhook retries must repeat the same `paid_at` (re-delivery with changed crediting time = conflict) |
| `amount_minor`, `tax_minor` | Σ lines = amount; tax is an order total, no per-line tax | Net-of-discount charged amount; taxes separate |
| `lines[].sku` | must have a `product_volume_map` row valid at `credited_at` else HELD `UNKNOWN_SKU` | One SKU per product x plan x billing interval x cycle class (e.g. initial vs renewal) with its own volume row; create the row before the first sale |
| `lines[].quantity` | 1..1,000,000 | seats/licences as quantity |
| `lines[].amount_minor` | >= 0 | per-line charged amount |
| `purpose` | omit for customers; `resale|personal` for position holders if `orders.purpose_required` | member buying own subscription = `personal` |
| `Idempotency-Key` | required on the API door; per request UUID | Derive from the payment attempt id so a retried capture cannot create a second order |

### 10.2 Events the producer must be able to emit (and what exists)

| Business event | Existing event type | Works today? |
|---|---|---|
| Full refund of a charge | `refund` with all lines + quantities | Yes (volume reversal per line) |
| Partial/prorated refund, service credit note | `refund` with `refund_minor` and no lines | Accepted but blocks runs via `unreversed_event` review exception |
| Customer cancels before first cycle / order voided | `cancelled` (remaining lines) | Yes, reverses volume of that order |
| Card dispute | `chargeback` / `chargeback_reversed` | Yes |
| Renewal payment failed | `renewal_failed` | No: `422 EVENT_TYPE_NOT_SUPPORTED`; and it degrades sync health |
| Renewal succeeded | new order (own `source_order_id`) | Works as an ordinary order; nothing links it to the subscription |
| Subscription cancelled / expired / paused / resumed / upgraded / downgraded | none | Not representable; must not reuse `cancelled` |
| Trial started / converted | order with `amount 0`? | Possible, but volume credited from SKU map (use zero-volume trial SKU); conversion = ordinary order |
| Service quotation accepted / milestone paid / retainer invoice | none | Each payment can be an order; no quotation or project object; item_class `service` exists but has no behaviour |

### 10.3 Proposed additions (all PROPOSED DEFAULT (configurable); each needs a forward migration, a plan-version engine decision and the counsel flags in §9)

| # | Addition | Why |
|---|---|---|
| A | New tables outside ORD: `offering` (type digital/saas/edtech/service, name, category, status), `offering_plan` (interval, price minor, currency per market, trial days), `subscription` (customer participant, plan, status, period start/end, cancel_at, `external_ref`) | catalogue + subscription state without touching immutable order facts (X-24) |
| B | Columns on `sales_order` or a link table `order_subscription_link` (subscription id, cycle number, `kind initial|renewal|upgrade`) | lets plans pay differently on initial vs renewal and cap recurring cycles (master §7 "not indefinitely"); engine `Order` needs a field exposed to rules |
| C | Widen `item_class` (e.g. `subscription_initial`, `subscription_renewal`, `licence`, `service_project`, `service_retainer`) or add a `category`/`offering_id` into the engine order input | per-offering commission policy (master §7); today `category` is blank and category rules are refused |
| D | Implement event types `renewal_failed`, plus new `subscription_cancelled`, `subscription_expired` as NON-volume-reversing, status-only events routed to `subscription`; never route through the sync-health failure path | FR-ORD-006 (V1) scope |
| E | Split refusal accounting: business-expected refusals from an internal producer must not set the source `failing` | protects run gate (§9 risk 1) |
| F | Per-key `source_system` and market allow-list on `api_key` | shrinks blast radius of the internal producer key (§9 risk 10) |
| G | Check `volume > 0 requires amount > 0` or a plan guardrail; optional minimum paid amount per SKU | fake sale and trial abuse (§15) |
| H | Retention jobs for `idempotency_key` (proposed 35 days, API.md TR-API-13) and rejected `inbound_event` (OQ-32 NEEDS COUNSEL) | checkout volume |
| I | `refund_minor` cap against order amount minus prior refunds; refund window check as a plan/offering setting, no shipped default | master §4 refund policy, §15 |
| J | Outbound topics `order.event_recorded`, `subscription.*` (ids only, no personal data) | notify provisioning/LMS/email |
| K | Heartbeat or explicit "internal source" health exemption for the native producer | avoids drift to `behind` with thresholds set |
| L | Customer identity: either keep customers as `participant` rows (existing) with no login, or reverse DEC-13 explicitly | master §4 "register/log in" |

Defaults that master §19.15 expects to be proposed (recurring-commission cycle cap, refund window days, trial length, grace days for failed payment) are PROPOSED DEFAULT (configurable) and NEEDS COUNSEL; per DEC-14 they must be seeded as labelled tenant template data and not coded as settings defaults.
