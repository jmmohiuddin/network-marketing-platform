# Gap analysis: Catalog and marketplace

Area: products and services as flexible, admin-managed offerings, plus member (and customer) browsing.
Method: audit notes in `engineering/transformation/audit/` read in full where cited, and the code re-checked at the paths below. Anything not re-read is marked UNVERIFIED. Legal points are COUNSEL-REQUIRED unless the repo's own research document is cited. No rate, fee, threshold or window below is a fact: every value is a PROPOSED DEFAULT held as configuration and needs business confirmation (X-11 / DEC-14).

## 1. Verdict

- There is **no catalog**. The only product data is `product_volume_map`: SKU + `item_class` + named per-unit volumes, effective-dated, per market (`packages/db/migrations/0203_b2_orders.sql:6-29`). No name, price, plan, interval, feature, FAQ, testimonial, demo, eligibility, image or per-offering commission field exists anywhere in migrations or modules.
- Order prices are not computed by the platform: `amount_minor` per line comes from the source and the order total must equal the sum of lines (`apps/api/src/modules/ord/order-checks.ts:28-31`, TOTALS_MISMATCH). A first-party catalog must therefore become the **server-side price source** that a future checkout writes into the existing order pipeline.
- Unknown SKUs hold the whole order (`ord/order-ingest.ts:109`, `UNKNOWN_SKU`). Every sellable plan needs a `product_volume_map` row in force in the selling market, or its orders hold. The catalog has to own that coupling (publish-time check).
- Category-based commission rules are refused by the engine (`packages/engine/src/plan.ts:125` CATEGORIES_UNAVAILABLE; `comp/snapshot.ts:208` sets `category: ''`). Per-offering commission differences must run through **named volumes per SKU**, not categories, until the engine is extended.
- The member portal has no marketplace page. Portal nav is a fixed 5-item list (`apps/api/src/modules/iam/me-routes.ts:69-79`); staff nav has 23 entries, none for catalog (`me-routes.ts:22-59`). The staff `/orders` screen has a Volumes tab (`apps/web/src/features/orders/volumes-tab.tsx`) and is the closest existing admin UI.
- The web app has no public page except sign-in, invitation, portal sign-in and the privacy form (`apps/web/src/app/(card)`: invitation, portal, signin). Root layout is `noindex` (`apps/web/src/app/layout.tsx:15`) and forces dynamic rendering via `connection()` (`layout.tsx:25`). CSP `img-src 'self' blob: data:` (`apps/web/src/lib/csp.ts:17`) blocks external images; no `frame-src` except Firebase.
- Nothing stores uploaded media: `document.class` is a closed list (`evidence, agreement, tax_form, export, sensitive_id, disclosure`, `0004_import_compliance.sql:7`) and a document may be referenced once, by its uploader (`0200_b2_participants.sql:63-72`). The only blob store in code is the disk `FileStore` for import CSVs (`apps/api/src/modules/imp/file-store.ts`). Object storage in deployment: UNVERIFIED (docker-compose declares only `pgdata` and `leadsdata`, `docker-compose.yml:108-111`).
- A seed exists as HTML only: `site/network.phoyev.com/digital-products/index.html` lists 12 offerings (3 SaaS, 3 done-for-you marketing services, 3 website builds, 3 courses) with list prices and a per-item partner payout figure. Treat every figure as unconfirmed data, never as a default (see section 5).
- Reuse is strong for governance, weak for domain: audit hash chain, RBAC recipe, effective-dating GiST pattern, content-hashed versions (`plan_version`), idempotency, settings-as-config, SECURITY DEFINER public lookup (`tenant_by_slug`, `0500_b5_identity.sql:240-250`). The domain tables, admin screens, member pages, media storage and public resolver are all new.

## 2. Requirement classification

Size: S <= 1 week, M 1-3 weeks, L 3-8 weeks, XL > 8 weeks (one engineer, incl. tests). Work depends on ADR-CAT-1 (section 6) being approved.

| # | Requirement | Status | Existing assets (verified) | Work needed | Size | Risk |
|---|---|---|---|---|---|---|
| C1 | Admin adds products and services as data, no developer | new | `product_volume_map` (SKU/volumes only); `POST /v1/product-volumes` perm `product.manage` (`ord/routes.ts:109`); no schema-driven form renderer in web (web audit) | Single `offering` model with `kind` product or service; admin screens `/offerings/products`, `/offerings/services`; offering types and pricing models are data, so a new offering never needs code. A brand-new pricing model type still needs a CHECK widening (stated limit) | L | Medium: scope creep into a CMS; keep fixed fields + bounded text blocks |
| C2 | Name, slug, summary, description, category | new | None. `brand` table is name-only (`0100_b1_structure.sql:29`) and unused except a delete guard | `offering` row + `offering_category` (self-referencing tree). Slug unique per tenant, immutable once published (public link stability) | M | Low |
| C3 | Images and media (logo, gallery) | new | `document` closed class and single-reference (`0004:7`, `0200:63`); CSP blocks external images (`csp.ts:17`) | New `media_asset` table + storage adapter behind an interface (disk first, object store later), same-origin serving, type/size allow-list, sha256, alt text. Extend `img-src` per public route only | L | High: storage choice, backup (none today: `deploy/README.md:45` per deploy audit), malware/size abuse |
| C4 | Archive / unpublish / restore | new | Append-only and set-once patterns (`set_once_guard`, `forbid_mutation`); `market.state` draft/live/suspended is the closest lifecycle precedent (`0002:20-31`) | `state` draft, in_review, published, archived. Never DELETE. Archive hides from browse and blocks new purchase, keeps SKU, history and live subscriptions | S | Low |
| C5 | Features and benefits lists | new | None | `offering_feature` (ordered, translatable) and per-plan inclusion matrix `offering_plan_feature` | M | Low |
| C6 | Product pricing models: monthly, quarterly, annual, lifetime, one-time licence, custom | new | None. `calendar.cadence` weekly/monthly is commission-period cadence, not billing (db audit C9) | `offering_plan.pricing_model` closed CHECK (`subscription`, `lifetime`, `licence`, `one_time`, `custom`); billing interval as data (`interval_unit`, `interval_count`) so monthly, quarterly, annual are values, not enums | M | Medium: billing semantics shared with the subscriptions area |
| C7 | Service pricing models: one-time, retainer, project, custom quotation, recurring package | new | `item_class 'service'` is a label only (`0203:11`) | `pricing_model` values `one_time`, `retainer`, `project`, `quotation`, `recurring_package`. `quotation` plans have no list price and drive an inquiry CTA | M | Medium: quotation workflow is another area |
| C8 | Plans / tiers per offering | new | None | `offering_plan` (sellable unit, own `sku`), stable once an order references it | M | Medium: SKU immutability, volume mapping |
| C9 | Price per market, effective-dated, no history rewrite | new | `product_volume_map` GiST no-overlap + set-once `valid_to` pattern (`0203:19-27`); market currency frozen once ledger rows exist (db audit H10); one currency per market (`ord/order-checks.ts:22-24`) | `offering_plan_price` (plan, market, amount_minor bigint, valid_from/valid_to), same exclusion pattern, written by `offering.manage` with reason. Missing price row in a market = not sold there | M | Medium |
| C10 | Plan comparison data | new | None | Read model: plans x features matrix from C5/C8; compare endpoint | S | Low |
| C11 | Per-offering commission config | enhance | `product_volume_map` named volumes; engine primitives and plan versions (`plan_engine.md`); plan changes need 3 people and period-boundary effective date (`pln/lifecycle.ts:99-248`) | Catalog stores only a **binding** (`offering_commission_binding` -> volume name + policy reference). Policy authoring belongs to the commission area. Publish is blocked if no volume row is in force for plan x market | M here (L in commission area) | High: C2 conflict in plan audit (heavy approval vs admin-controlled policy) |
| C12 | Eligibility to sell (who may sell, per offering) | new | Agreement acceptance (`0200:250,275`), participant type flags, market state check at enrolment (`par/enrolment.ts:31`); learning center does not exist | `offering_eligibility_rule` (kinds: market, agreement_version, participant_type, training_completed, min_tenure) evaluated at read time; no per-member table | M | Medium: training gate depends on the learning area |
| C13 | Sales materials per offering | new | None (no asset tables, db audit) | `offering_resource_link` to the marketing-resource area's assets. Catalog owns the link, not the files | S here | Low |
| C14 | Demo links | new | None | `offering_demo` (https URL, label). Host allow-list setting; open in a new tab, no embed (CSP `frame-src` stays closed) | S | Low |
| C15 | Testimonials | new | Public privacy form pattern only; erasure model via `prv_personal_data_map` (db audit H13) | `offering_testimonial` with consent evidence, reviewer, display-name consent, state; join the privacy map and erasure blockers. No earnings claims (X-02) | M | High: personal data, claims (see rules R9, R10) |
| C16 | FAQs | new | None | `offering_faq` ordered, translatable | S | Low |
| C17 | Purchase / inquiry button | new | None (no checkout; `renewal_failed` refused `ord/event-ingest.ts:139-142`) | Catalog computes a `cta` per plan from `pricing_model`: `buy`, `request_quote`, `book_consultation`, `contact`. The click targets belong to checkout / quotation areas; catalog exposes the contract only | S here | Medium: coupling |
| C18 | Publish workflow and audit | enhance | Approval table + SoD CHECK (`0002:57,70`), `requireStepUp`, hash-chained audit via `recordAudit`, content-hashed immutable `plan_version` (`0300:54`) | `offering.submit` / `offering.publish` with author != publisher; each publish writes an append-only `offering_version` snapshot (content hash) so the exact terms a customer saw can be reproduced | M | Low |
| C19 | Member marketplace browsing (list, filter, search, detail, compare) | new | Portal shell, data-driven nav, `Section`/`LINK_CARD` blocks, show-more list (`apps/web/src/features/portal/shell.tsx`, `blocks.tsx`); portal routes live under `/v1/me/*` and are swept by T-B5-40 (portal audit) | `/v1/me/marketplace*` routes, `/portal/marketplace` pages, nav entry `marketplace` with `nav.*` keys in every catalogue (i18n release test), icon map entry. Server-rendered, no heavy media on first paint | L | Medium: 150 KB budget already unmet (BUG-132) |
| C20 | Public catalog for customers (discover > details > compare) | conflict | Public route pattern with rate limit and uniform response (`prv/portal-routes.ts:100-109`); X-16 allows only two public customer pages | Needs ADR-CAT-1 and a host-to-tenant resolver (no code today; sign-in asks for a typed slug). Public reads go through a SECURITY DEFINER function returning published snapshots only; no anonymous tenant session | L | High: SEO vs `noindex`/dynamic root, CSP, tenant resolution (X-08) |
| C21 | Categories and filters | new | None | `offering_category` + browse filters (kind, category, pricing model, market). Order is manual; no popularity or member-ranking sort (BR-HON-01) | S | Low |
| C22 | Content localisation | enhance | i18n framework en/de only; DB locale columns accept any 2-letter code (`portal` audit) | `offering_translation` rows per locale with fallback to market default; Bengali needs the portal-wide `bn` work (SUPPORTED_LOCALES `apps/api/src/lib/locale.ts:8`, Latin-only fonts) | M here | Medium: depends on platform-wide `bn` |
| C23 | Offering-scoped RBAC (catalog manager vs delivery team) | enhance | 80-permission catalogue pinned by tests (`lib/permissions.ts`), role migration recipe 0106..0703; `role_assignment.brand_ids` unused hook (`0002:117`) | New permissions `offering.read`, `offering.manage`, `offering.publish`; new role(s) added, never rename base roles; decide whether `brand` becomes the offering-line scope (open question OQ-CAT-3) | M | Medium |
| C24 | Seed / bulk load of the first catalog | enhance | `imp` validate/map/load lifecycle (`imp/*`); site page with 12 offerings | One-off authored seed through the admin API as **draft**, never published automatically; optional CSV import later | S | Low |
| C25 | Claims control on catalog copy | new | Refused-content scanners ban words in code, not data (`apps/web/src/refused-content.test.ts:6-14`); `enrolment_only_pay` guardrail covers plan rules only (`cpl/guardrail-checks.ts:43`) | Publish-time check against a configurable restricted-terms list; flags, requires acknowledgement. See rules R10 | M | Medium: false sense of safety; counsel must own the list |
| C26 | Commission display to members on marketplace | conflict | Statement and explanation pages show committed lines only (`comp/statements.ts:1-8`); X-01/BR-HON-01 | Show policy text from the **approved** commission policy version, no projections, no "earn up to", no calculator. Needs ADR wording rule | S | High (compliance) |
| C27 | Refund / terms reference per offering | new | Agreement versions per market (`0200:250`); no customer refund workflow (compliance audit) | `offering.refund_policy_ref` (agreement_version or text block) required before publish | S | Medium: legal content |
| C28 | Delivery data for services (intake form, delivery team) | new | No quotation or service-order objects; no schema-driven form renderer | `offering.intake_schema` (bounded JSON schema) consumed by the quotation area; web needs one dynamic form component | M | Medium |
| C29 | Catalog analytics (views, shares) | drop from this area | none | Belongs to Sales Center / reports; catalog emits no tracking. Avoid per-member view tables here | n/a | n/a |
| C30 | Carry the static site's numeric partner payouts and claims into the catalog as defaults | drop | `site/network.phoyev.com/digital-products/index.html` | Do not import payout figures, bounty or "40% commission" labels as policy. Import names, descriptions and list prices as draft data only | n/a | High if done |

## 3. Proposed new tables (names only; snake_case singular, `tenant_id`, composite tenant FKs, `apply_tenant_rls`, actor columns)

Catalog area:
- `offering` (kind, slug, state, category_id, published_version_id, sort_order, refund_policy_ref, intake_schema)
- `offering_category`
- `offering_plan` (sku, pricing_model, interval_unit, interval_count, state)
- `offering_plan_price` (effective-dated per market, append-only, GiST no-overlap)
- `offering_feature`, `offering_plan_feature`
- `offering_faq`
- `offering_testimonial`
- `offering_demo`
- `offering_media` (join) and `media_asset` (storage metadata)
- `offering_translation`
- `offering_eligibility_rule`
- `offering_commission_binding` (volume name + policy reference, effective-dated)
- `offering_resource_link` (to the marketing-resource area)
- `offering_version` (append-only published snapshot, content hash, jsonb read model)

Shared dependency owned by another area but required here: `tenant_domain` (host -> tenant, verified flag) read through a SECURITY DEFINER function.

Not created: any per-member browsing table. Eligibility is computed on read, so no `portal_self` policy is needed for catalog tables, but unpublished rows need a RESTRICTIVE policy (below).

## 4. Proposed endpoints (names only; `/v1`, envelope, cursor paging, `Idempotency-Key` on creating POSTs)

Staff (realm tenant):
- `GET/POST /v1/offerings`, `GET/PATCH /v1/offerings/:id`
- `POST /v1/offerings/:id/submit`, `/publish` (step-up), `/unpublish`, `/archive`, `/restore`; `GET /v1/offerings/:id/versions`
- `GET/POST /v1/offerings/:id/plans`, `PATCH /v1/offering-plans/:id`, `GET/POST /v1/offering-plans/:id/prices`
- `GET/PUT /v1/offerings/:id/features`, `/faqs`, `/testimonials`, `/demos`, `/translations`, `/eligibility`, `/resources`, `/commission-binding`
- `POST /v1/media-assets`, `GET /v1/media-assets/:id`
- `GET/POST/PATCH /v1/offering-categories`
- `POST /v1/offerings/preflight` (dry run: missing volume row, missing price, missing refund policy, restricted terms)

Member (portal session, `/v1/me/*`):
- `GET /v1/me/marketplace` (filters: kind, category, q), `GET /v1/me/marketplace/:slug`, `GET /v1/me/marketplace/compare`

Public (anonymous, tenant from host, rate limited, uniform responses; declare `anonymous<400` in isolation cases):
- `GET /v1/public/catalog`, `GET /v1/public/catalog/:slug`, `GET /v1/public/media/:id`

Permissions (noun.verb): `offering.read`, `offering.manage`, `offering.publish`. Add nav entries `offerings_products`, `offerings_services` in `TENANT_NAVIGATION` (`me-routes.ts:22`) and a role migration in the 0106..0703 recipe plus the support-session exclusion decision (`support/sessions.ts:19-38`, per admin audit). Keep `product.manage` unchanged: it still guards SKU volume maps.

## 5. Missing business rules (all PROPOSED DEFAULT; none ships as a code constant)

| ID | Rule | PROPOSED DEFAULT | Configured via |
|---|---|---|---|
| R1 | Who publishes | Author is not publisher; step-up on publish | approval-gated tenant setting `catalog.publish_approvals_required` (settings pattern `ten/settings.ts`, approver permission `offering.publish`) |
| R2 | Price change vs live subscribers | Existing subscribers keep contracted price until their next renewal; no retroactive change | setting `catalog.price_change_scope` (`new_purchases_only`, `at_renewal`) |
| R3 | Price-change notice period for live subscriptions | UNSET. A price change on an offering with live subscriptions is refused until set (counsel input; consumer-law basis unresearched in repo) | setting `catalog.price_change_notice_days`, pack rule for market-specific value |
| R4 | Archive semantics | Archive blocks new sales and hides from browse; live subscriptions and history untouched; no delete | structural (CHECK + guard trigger), plus setting `catalog.archive_requires_reason` |
| R5 | SKU rules | System-generated per plan, immutable once an order references it, matches `^[\x21-\x7e]{1,64}$` | structural |
| R6 | Seller eligibility | Active member in a live market with the current agreement accepted. Training or tenure gates only where an offering sets them | per-offering `offering_eligibility_rule` rows; global baseline setting `catalog.seller_baseline` |
| R7 | Buyer eligibility (age, country limits) | UNSET; counsel to specify per market | pack rule kind (extend `pack_rule_params_ok`, per compliance audit) |
| R8 | Commission shown on marketplace | Members see the approved policy text and per-sale rule only. Customers never see commission. No projections, no "earn up to" | setting `catalog.commission_visibility` (`members_policy_text`, `hidden`) |
| R9 | Testimonial rules | Written consent kept as evidence; about product or service use only; no earnings or income statements (X-02); compliance reviewer approves; re-verification period UNSET | setting `catalog.testimonial_reverify_days` (unset), consent as `document` class `evidence` |
| R10 | Restricted claim terms (guaranteed income, risk-free, and similar) | Publish shows a blocking warning for matches; list starts empty and must be authored by counsel/compliance | setting `catalog.restricted_terms`; later a guardrail predicate |
| R11 | Currency and price per market | One price row per plan per market in the market currency; no automatic FX; no row = not sold there | `offering_plan_price` |
| R12 | Tax display (inclusive / exclusive) | UNSET per market. VAT on digital products and services is not researched in the repo (compliance audit); COUNSEL-REQUIRED | pack rule / setting `catalog.price_tax_display` |
| R13 | Demo link hosts | Only https hosts on an allow-list; links open in a new tab, never embedded | setting `catalog.demo_host_allowlist` (starts empty) |
| R14 | Lifetime and licence terms | A `lifetime` or `licence` plan cannot be published without stated terms text (what "lifetime" means, end-of-life handling). Recurring commission never applies to these models | `offering.refund_policy_ref` plus `offering_plan.terms_text` required by publish check |
| R15 | Refund / cancellation reference | An offering cannot be published without a refund policy reference. Window and conditions UNSET (the repo cites a 10-day refund and 72-hour complaint rule only in secondary notes: `research-completion/78_*:36`, UNVERIFIED against primary text) | agreement version per market |
| R16 | Joining fees and starter bundles | No offering may be a membership or joining fee, or a purchase required to become or stay a member or to qualify. Default off | setting `catalog.allow_membership_offerings` = false; later a guardrail predicate (recruitment-versus-sales, R4 qualification-by-purchase in `packages/compliance`) |
| R17 | Self-purchase by a seller | Whether commission is paid on a member's own purchase is a commission-policy rule; catalog flags `self_purchase_commissionable` and defaults it to false | per-offering binding field, policy approved in commission area |
| R18 | Service offering readiness | A service needs a named delivery owner/team, an intake schema and a pricing model before publish | publish preflight |
| R19 | Browse ordering | Manual order and recency only; no best-seller or top-member ranking visible to members | structural (BR-HON-01) |
| R20 | Languages | Default language per market required; other languages optional with fallback | `market.languages` (`0002:20`) and `offering_translation` |
| R21 | Category depth and count | UNSET (no limit proposed) | setting `catalog.category_max_depth` |
| R22 | Market availability | Offering is not sold in a market until explicitly enabled for it | `offering_plan_price` row presence plus market `live` state |

## 6. Conflicts with the existing register (each needs a superseding ADR, not silent drift)

| Item | Conflict | Where recorded | Resolution proposed |
|---|---|---|---|
| X-13 / DEC-01 / DEC-06 (no native storefront; commerce integrated, not built) | New vision builds a first-party catalog and marketplace | `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:55,76,81` | ADR-CAT-1: catalog is a first-party module; commerce execution (payments, subscriptions) decided in its own ADR |
| X-16 / DEC-13 (customers are not users; two public customer pages) | Public catalog pages and customer browse | `DECISIONS...:58,88` | Amend to allow named public routes (catalog list, detail); keep customer login for the customer-account ADR |
| X-01 / BR-HON-01 / X-02 and TS-53 style tests | Marketplace commission display, "featured", "top" lists, testimonials; wording tests scan portal pages for projection, estimate, target, potential, rank, leaderboard (`apps/web/src/features/portal/team-rank.test.tsx:158-161`). Whether new pages fall under those scans: UNVERIFIED | `DECISIONS...:43-44` | Rules R8, R9, R19; narrow the regex deliberately in the same ADR, do not delete it |
| X-12 (no one-time licence / percentage-of-volume pricing) | Offerings include one-time licence and lifetime pricing | `DECISIONS...:55` row X-12 | Clarify in ADR that X-12 constrains the platform vendor's own pricing, not the pricing of offerings the company sells (admin audit makes the same reading) |
| X-17 (no recruiting tools) | Shareable product pages must not double as a join funnel | `DECISIONS...:59` | Keep product and service pages separate from join pages; catalog never shows income potential; recruitment-only commission guarded by R16 and the `enrolment_only_pay` predicate |
| X-20 / DEC-20 (Bangladesh) | A public catalog with member commissions in Bangladesh sits next to the 2013 MLM Act licence rule and the Digital Commerce Guidelines clause that MLM or network businesses cannot be run through e-commerce. The research is screening grade, secondary sources, guideline PDF not read | `research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:15-18,29,38`; AQ-BD-01 | COUNSEL-REQUIRED before any Bangladesh publish. Offering availability per market is the technical lever (R22); no catalog code enforces legality |
| X-11 / DEC-14 (no shipped numbers) | The site seed carries prices and payout figures | site digital-products page | C30: import as unconfirmed draft data only |
| X-08 (tenant never from client) | Public pages need tenant resolution; sign-in and privacy form take a client slug | `0500_b5_identity.sql:240-250`; `prv/portal-routes.ts:104` | Host-to-tenant resolver via SECURITY DEFINER; ADR clarifies X-08 for pre-session routes |
| Market vs offering dimension | Roles, settings and plan are market-scoped; reusing market for product lines would corrupt scoping | iam audit | Separate offering scope; decide on `brand` reuse (OQ-CAT-3) |
| Engine has no category filter | `CATEGORIES_UNAVAILABLE` | `packages/engine/src/plan.ts:125` | Per-offering rates via named volumes now; engine category support is a separate engine change (byte-identical replay constraint) |
| Web delivery constraints | `noindex`, dynamic-only root, CSP img/frame, SameSite=Strict cookie, 150 KB budget unmet | `layout.tsx:15,25`, `csp.ts:17-22`, BUG-132 | Public catalog needs per-route header and caching policy; decide before building C20 |
| Positioning (DEC-01: back end for direct-selling companies) | Company becomes operator and seller | decisions audit CF-2 | Part of ADR-CAT-1; exposure moves from vendor to operator, COUNSEL-REQUIRED |

## 7. Backward-compatibility rules for this area

1. Additive migrations only, in a new range (PROPOSED 0900-0999 across the transformation, per db and portal audits; catalog sub-band to be allocated; 0001-0705 are checksum-locked, `packages/db/src/migrate.ts:84-92`). Back up before migrating (deploy has no backup step; `deploy/deploy.sh:31-45` per deploy audit).
2. Widen, never narrow, `product_volume_map.item_class` and `order_line.item_class` CHECKs (for example add `subscription`, `licence`, `digital`) via NOT VALID then VALIDATE; existing SKU rows and orders stay valid (`0203:11,126-127`).
3. Each `offering_plan.sku` resolves through `product_volume_map`; do not change that table's meaning or the volumes read by the engine (`comp/snapshot.ts:170-215`). Replay of committed periods must stay byte-identical.
4. Price and plan history is append-only; a published snapshot is immutable (`offering_version`).
5. Every new tenant table: `apply_tenant_rls`, composite FKs, add to the full-export model (`int/export-model.ts`, T-B6-10) and, if it holds personal data (testimonials), to the privacy personal-data map and erasure blockers (`0702` functions, latest definition wins).
6. Portal sessions run in the tenant realm and can read any tenant table that lacks a portal policy (db audit H14). Add a RESTRICTIVE policy so a portal session sees only `state = 'published'` offering rows and never draft commission bindings; add the policy to the pinned policy-list test.
7. Public route: no anonymous tenant session. Use a SECURITY DEFINER read of published snapshots, rate limit, uniform 404.
8. Existing portal paths and nav keys stay (`/portal`, `home`, `earnings`, `rank`, `customers`, `team`, `more`); the marketplace is an addition and tests assert nav keys against catalogues.
9. Add permissions in the 0106..0703 recipe, extend `permissions.test.ts` pin, add roles; do not rename base roles.

## 8. Dependencies and sequencing

1. ADR-CAT-1 (first-party catalog, X-13/X-16/X-12/X-08 amendments) and counsel scoping for Bangladesh and refund/claims content.
2. Platform items: host-to-tenant resolver, media storage and backup, `bn` locale, new permissions/roles.
3. Catalog core (C1, C2, C4-C9, C18, C21): staff-only, draft/publish, no public exposure. Can ship first behind `offering.manage`.
4. Member marketplace (C19, C26) once the commission area supplies approved policy text and the portal nav work is done.
5. Public catalog (C20) last; it needs checkout and quotation contracts for the CTA (C17).

Cross-area interfaces (not built here): checkout and subscriptions (consume `offering_plan`, `offering_plan_price`, `cta`), quotation and service orders (consume `intake_schema`), commission policy (owns rates; catalog holds the binding), marketing resources (owns files; catalog holds links), learning center (training gate), wallet/finance (none).

## 9. Test coverage required for this area

- DB tests: RLS on every new table, composite FK rule, no overlap of price rows, immutable snapshot, portal published-only policy, export-model and privacy-map membership, SKU to volume-map coupling at publish.
- API tests: each route with a cross-tenant denial case, unauthorised role, idempotent create, publish SoD (author cannot publish), archive blocks purchase contract, public route anonymous sweep entry, no draft leakage to portal or public.
- Journeys: J2 (product sale and attribution) starts at catalog detail and plan select; J3 starts at a quotation-priced service. Add catalog browse at 390x844 using the existing visual harness (`testing/visual`).
- Compliance: restricted-terms check, testimonial consent required, no commission amounts on public pages.
- Performance: list and detail p95 under realistic catalog size (not measured; UNVERIFIED).

## 10. Open questions for the founder

- OQ-CAT-1: Is the catalog global to the company (one tenant) with per-market availability, or are offerings owned per market?
- OQ-CAT-2: Who is seller of record and who delivers each service (company or independent providers)? Drives eligibility, refund and tax display.
- OQ-CAT-3: Reuse `brand` as the offering-line scope for roles, or add a new `offering_scope`?
- OQ-CAT-4: Which media store (disk volume, object storage) and what backup?
- OQ-CAT-5: Are the 12 offerings on the existing site real, priced, and deliverable today? Their numbers are unconfirmed.
