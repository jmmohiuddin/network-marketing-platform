# 04 - Target Architecture: Digital Network Product and Services (DPS)

Status: DESIGN ONLY. No source, migration, deploy file or existing engineering doc was changed.
Authority for IDs (DPS-n, E-ADR-DPS-nn, OD-nn, CG-nn, G0..G3): the registers in this folder (`02b_ADR_PACK_DRAFT.md`, `08`, `09`, `07`) as amended by the final review pass; `design/00_DESIGN_BRIEF.md` is the originating planning narrative only (its section 14 points at a structured planning output that is NOT committed to the repo; see `README.md`). Evidence base: `audit/*.md`, `gap/*.md`. Companion docs (not duplicated here): `05_COMMERCE_SUBSCRIPTION_AND_COMMISSION_SPEC.md` (field-level commerce/commission rules), `06_UX_IA_ONBOARDING_AND_MOBILE.md` (screens, nav), `07_COMPLIANCE_INTEGRITY_AND_DISCLOSURES.md` (legal gating, claims), `08_ROADMAP_INCREMENTS_AND_QA_PLAN.md` (increment exit criteria, tests), `09_OPEN_DECISIONS_AND_DEFAULTS.md` (OD register), `02_BUSINESS_MODEL_AND_ADR_CONFLICTS.md` (the X/DEC conflicts and ADR texts).

Evidence tags: `path:line` = read in this session; UNVERIFIED = not confirmed in code; COUNSEL-REQUIRED = legal position needs written counsel/tax-adviser confirmation (nothing here asserts any law); PROPOSED DEFAULT = configuration, unset until the business approves, never a code constant; CONFLICT = contradicts a recorded decision and needs a superseding ADR. Route paths, permission strings and table names below are PROPOSED designs, not existing code, unless a `path:line` says otherwise.

---

## 1. Architecture in one page

| Principle | Consequence | Anchor |
|---|---|---|
| Build commerce in FRONT of the existing order sink, and read models ON TOP of the ledger | `ord receive()` stays the only path from "verified sale" to "money owed"; engine, plan versions, run/commit and `led_post_run` are not modified in DPS-0..DPS-6 | `ord/index.ts` exports `receive`; `ord/inbound.ts:234`; `led_post_run` 0404:113 |
| Two truths, deliberately separated | Commerce truth = `payment`, `sale`, `subscription_cycle`, `service_billing_item` (revenue, MRR, ARR read these). Commission-fact truth = `sales_order`/`order_line` via `ord`. Joined by insert-only `order_payment_link`; `sales_order` is never altered (set-once columns) | brief 3.3; `0203:118,287` per brief/audit |
| Record at sale, settle in batch | Immutable `commission_entry` facts (no amount) at sale; amounts exist only as allocations of calculated run result lines; unchanged weekly run + second-person commit; unchanged ledger posting | E-ADR-DPS-09 |
| No stored balance | "Earnings & Balance" is a derived read model; `wal`/`cmn` never write postings (static test) | E-ADR-DPS-06; X-24 |
| Money-inert by construction | Registration, referral, CRM, learning, network, dashboards create no order/entry/posting rows. Commission requires a paid order line (DB invariant: `commission_entry.order_line_id` NOT NULL, set-once) | brief 3.1, 4 |
| Data not code | Offerings, plans, prices, policies, flags, thresholds are rows/settings. No numeric rate, window, threshold or fee ships in code or migrations (DEC-14/X-11) | audit/plan_engine.md |
| Additive and reversible | Migrations 0900+ additive only; 0001-0705 frozen; every feature behind `rol` flags (unset = off); backup before migrate | E-ADR-DPS-19 |
| Compliance as enforced code | Restricted-market and non-direct-commission gates enforced in DB functions/triggers (`counsel_confirmed`), not UI or settings | E-ADR-DPS-16 |

### 1.1 What does NOT change in DPS-0..DPS-6

| Area | Frozen element | Why |
|---|---|---|
| Engine | `packages/engine` primitives, passes, hashes, replay; `plan_rule.kind` set | Committed-run replay uses current engine code over stored snapshots; any change must be byte-identical (audit/plan_engine.md, comp/lines.ts:133-145 per audit) |
| Plan governance | plan version states, 3-person activation, notice, period-boundary effect | Rates stay here (E-ADR-DPS-12) |
| Ledger | `ledger_account.type` list (0604), `journal_entry` event/origin types, `ledger_post`, `led_post_run`, `led_balance`; no revenue/receipt posting | 0604:6-25; E-ADR-DPS-13 |
| Genealogy | `participant`, `position`, `relationship`, `customer_servicing`, `path_node` | Append-only, bitemporal; referral = existing sponsor relationship (no new kind) |
| Payout | batch/instruction tables and DB guards (`payout_batch_guard` 0510, `payout_instruction_guard` 0407, `bank_detail` 0506) | Withdrawals feed existing batches |
| Audit/RLS | audit chain, `apply_tenant_rls` | 0003:51-62; 0001:54-61 |

---

## 2. Module map

### 2.1 Existing module conventions this design must obey (verified)

| Rule | Evidence | Design consequence |
|---|---|---|
| A module may import another module only through `modules/<name>/index.ts`; `lib/` never imports a module | `apps/api/test/boundaries.test.ts:25-40` | Every new module is a folder with an `index.ts` facade exporting an `ApiModule` (`ord/index.ts` pattern: `name`, `register(app)`) plus named service functions. Cross-module calls (e.g. `chk -> ord.receive`) go through the facade only |
| Modules are registered in `app.ts` inside `app.register(async scope => module.register(scope))` | `apps/api/src/app.ts:71-72` | New modules are added to `modules/index.ts`; flag checks happen inside route registration, not by omitting modules |
| `pay/**` may not import network modules or call `fetch` | `apps/api/src/modules/pay/network-guard.test.ts:5-18` (verified: it reads only the top level of the `pay` directory, `readdirSync(dir)` filtered to `.ts`, no recursion, and `pay/` has no sub-directories today, so the guarantee holds for top-level files only) | Payment collection lives in a NEW module `pmt` with its own guard; the pay guard test is not touched (E-ADR-DPS-08). The `pmt` guard must scan RECURSIVELY and allow network use only under `pmt/adapters/`, with a planted-violation test (the pay guard is NOT a usable template for recursion) |
| Background work = pg-boss through `defineTenantJob` / `defineSystemJob` (tenant jobs run in `withTenant`; system jobs may carry a UTC cron) | `apps/api/src/lib/jobs.ts:29-52` | All DPS jobs (section 8) use these two definitions; no ad-hoc timers |
| Anonymous routes must be declared in the isolation cases (`anonymous` < 400) or fail the T-B5-40 sweep | `apps/api/test/isolation/isolation.test.ts:419-425` | Every `pub` route declares its anonymity; sweep stays green |

### 2.2 Module table

Layering (no cycles, lowest first): `pub / rol / pmt / res` -> `itg / lgl` -> `cat` -> `sub` -> `ref / reg` -> `chk` -> `cmn` -> `wal / svc / net / lrn / mem` (brief 3.5). `chk` calls `sub.activate/recordCyclePaid`; `sub` never calls `chk` (renewal checkouts are generated by a `chk` job reading `sub.dueCycles`).

| Module | New / extended | Responsibility (one line) | Calls (facade only) | Called by |
|---|---|---|---|---|
| `pub` | new | Host->tenant (`tenant_by_host`), single-use hashed public tokens, shared-store rate limiter, uniform-response + honeypot helpers, anonymous-route declarations. No business logic | `ten` | all public routes |
| `rol` | new | Rollout flags (off/staff_only/allowlist/on, per market, unset = off), `requireFeature` (404), `features` map on `/v1/me`, allowlist, audited resumable back-fill runs. Flags never gate ledger writes, webhooks, refunds, reversals | `ten`, `iam` | every feature module |
| `itg` | new | Single integrity store: signals, holds, detector runs. Read by redefined `pay_payee_blockers` and commission eligibility. Hold-for-review, never silent block of a sale | `par` (signals) | `chk`, `cmn`, `wal`, `ref`, `pay` (via SQL fn) |
| `lgl` | new | `restricted_jurisdiction`, `market_legal_review` (DB-enforced `counsel_confirmed`), claim scan, approved claims, earnings disclosure versions, agreement-kind gates, new `pack_rule` kinds | `ten`, `par` (agreements) | `cat`, `cmn`, `reg`, `res`, `ten` go-live |
| `reg` | new | Registration staging, contact verification, consent events, `registerMember()` (`enrol()` as system actor + portal account + acceptances in one tx), member profile, onboarding | `par`, `iam`, `lgl`, `ref`, `pub` | web `/join`, `/register` |
| `ref` | new | Random non-enumerable referral codes (NOT `position_ref`), personal/offering/service/campaign links, Lax capture cookie, digest-only touches, `attribution_decision` evidence, landing pages. Informational; emits one `{link\|code, position_ref}` hint to unchanged `ord` | `par`, `gen` (read) | `reg`, `chk`, `svc`, `crm` |
| `res` | new | Shared media store (disk adapter, Range streaming, sha256, scan state) and marketing resource centre (versioned assets, author != reviewer, default-deny scope, withdraw). `document` table untouched | `lgl` | `cat`, `lrn`, `ref` |
| `cat` | new | Offerings (product\|service), plans with immutable SKU, per-market effective-dated prices, features/FAQ/testimonials/demos, eligibility rules, commission binding, publish workflow, content-hashed `offering_version` | `lgl`, `res`, `ord` (volume writer: SEAM DOES NOT EXIST TODAY, see below), `ten` | `chk`, `sub`, `svc`, `cmn`, `mem` |
| `pmt` | new | `PaymentAdapter`, sandbox + manual_bank, webhooks, insert-only `payment_event`, refunds, settlement reconciliation. Own network guard | `itg`, `res` (evidence docs) | `chk` |
| `chk` | new | Checkout with server-frozen price snapshot, consent capture, customer participant creation at verified payment, `sale`/`sale_event`, entitlement, receipt, order tracking, eligibility hold + release job. ONLY caller of `ord.receive()` for platform sales | `cat`, `pmt`, `sub`, `ref`, `itg`, `par`, `ord`, `cmn` | web checkout, `svc`, jobs |
| `cmn` | new | Commission class/policy binding (no rates), immutable `commission_entry` + insert-only status, allocation of result lines, reconcile, campaign wrapper compiling to plan versions, plan-change helper. Never calculates, approves or posts | `ord`, `comp` (read results), `pln` (draft helper), `lgl`, `itg` | `chk`, `wal`, `mem` |
| `wal` | new | Earnings & Balance read models; withdrawal request queue feeding existing batches at FULL payable; confirmation, screening, balance reconciliation job | `led` (read), `pay` (selection), `itg`, `cmn` | `mem`, web |
| `sub` | new | Subscription state machine and history only (no money): cycles, events, changes at period end, dunning, reminders, review queue, `sub_is_live()` | `cat` | `chk`, `cmn`, `mem`, `rpt`, `crm` |
| `svc` | new | Inquiry, versioned quotation, token acceptance with OTP evidence, billing items (each its own sale), service order/milestones/deliverable links, delivery teams | `cat`, `chk`, `ref`, `itg` | web, `crm` |
| `crm` | extended | Existing customer servicing kept unchanged; adds member-owned lead pipeline, activities, follow-ups, consent, opt-out, conversion | `ref`, `chk` (conversion read) | web |
| `net` | new | Rebuildable rollups over sponsor tree via `gen` facade; policy-gated SECURITY DEFINER reads; list-first | `gen`, `ord`/`chk` (sales) | `mem`, web |
| `lrn` | new | Native-lite learning: paths, courses, versioned lessons, fixed quiz types with hidden keys, completion, certificate, `learning_completed()` | `res`, `lgl` | `mem`, `cat` (optional gate) |
| `mem` | new, no tables | Member dashboard composition (`GET /v1/me/dashboard`), recent transactions, server-grouped navigation; per-widget failure isolation and as-of labels; no money arithmetic of its own | all owner-module facades | web |
| `rpt` | extended | Commerce analytics on existing registry; commission expense shown accrued vs committed, never summed | `chk`, `sub`, `cmn`, `led` | web admin |
| `par`, `iam`, `ord`, `pay`, `prv`, `int`, `ten`, `dist` | extended (additive) | `par`: self-sponsor trigger, signal kinds, MEMBER type. `iam`: self-service agreements, password reset. `ord`: `item_class` widening, `platform:` refusal. `pay`: `pay_payee_blockers` redefinition, payout source=requests. `prv`: map/erasure/export entries. `int`: topics. `ten`: settings registry, `tenant_by_host`. `dist`: nav grouping, `bn` locale, real mail transport | - | - |
| `led`, `comp`, `pln`, `gen` | read-only / facade use | No writes from DPS modules except through their own existing paths | - | - |

Verified seam gap (final review): the `ord` facade (`apps/api/src/modules/ord/index.ts:13-23`) exports `receive`, `recordRejected`, `payloadHash`, `Refusal`, `creditingEvent`, the input schemas and the list registries; it exports NO volume writer. `setVolumes`/`listVolumes` live in `ord/product-volumes.ts` and are reached only through `POST /v1/product-volumes` (`product.manage`); `apps/api/test/boundaries.test.ts:25-40` forbids another module importing them directly. DPS-2 scope therefore includes: extend the `ord` facade to export `setVolumes`/`listVolumes` (with a scope argument and the existing audit action). Also verified: `setVolumes` refuses back-dated rows for a SKU that already has volumes (`VALID_FROM_INVALID`, `VOLUME_ROW_EXISTS`, `product-volumes.ts:53-84`), so "activation materialises volume rows" only works from now on and after the SKU's latest row; policy activation must be scheduled accordingly (05 section 7, test required).

---

## 3. Table ownership

Rules: (1) each table has exactly one owning module; other modules read via facade or SECURITY DEFINER function. (2) Every table carries `tenant_id`, composite `(tenant_id, id)` unique + composite FKs (test fails otherwise: `migrations.test.ts:277-289` per audit/database_core.md) and `apply_tenant_rls` (0001:54-61). (3) Member- or customer-owned tables additionally carry a RESTRICTIVE portal policy (section 7). (4) Every new table is added in the same migration to `prv_personal_data_map`/erasure blockers (if personal), the full-export model (`int/export-model.ts`; test T-B6-10) and the portal-policy catalogue test.

RLS class key (detailed in section 7): **H** = staff-only, RESTRICTIVE `portal_hidden`; **S** = member-owned, RESTRICTIVE `portal_self`; **F** = no direct runtime access for members/anon, reads only through SECURITY DEFINER function(s); **D** = delivery-team RESTRICTIVE assignment policy; **A** = append-only (`forbid_mutation`, INSERT/SELECT grants only); **C** = catalogue content read-only to members via approved-and-in-scope function.

| Module | Tables (from brief) | RLS class | Notes |
|---|---|---|---|
| `pub` | `tenant_domain` (H), `public_token` (F, A) | H / F | Token stored as hash; single-use; purpose-bound |
| `rol` | `rollout_allowlist` (H), `backfill_run` (H, A) | H | `rollout.flags` live in settings registry (`ten`), not a table |
| `itg` | `integrity_signal`, `integrity_signal_event` (A), `integrity_hold`, `integrity_hold_event` (A), `integrity_detector_run` | H | Members never read signals/holds; they see only the effect (blocked reason code) |
| `lgl` | `restricted_jurisdiction`, `market_legal_review`, `market_legal_review_event` (A), `claim_scan`, `approved_claim`, `earnings_disclosure`, `earnings_disclosure_version` (A) | H (disclosure versions: C for published) | `counsel_confirmed` enforced by function + trigger |
| `reg` | `registration_request` (F), `contact_verification`, `contact_verification_challenge` (F), `consent_event` (A), `member_profile` (S), `onboarding_step` (C), `onboarding_step_translation` (C), `member_onboarding_progress` (S) | mixed | Unverified sign-ups never touch `participant` |
| `ref` | `referral_code` (S owner, F for resolution), `referral_link` (S), `referral_touch` (F, digest only), `attribution_decision` (H, A), `referral_funnel_daily` (S), `landing_page` (S), `landing_page_version` (A), `landing_page_offering` | mixed | Touches store no raw IP/UA; digests only |
| `res` | `media_asset`, `marketing_asset`, `marketing_asset_version` (A), `marketing_asset_review` (A), `marketing_asset_scope`, `marketing_collection`, `marketing_collection_item`, `marketing_asset_use` (S) | H + C | Member sees asset only if approved version AND scope row (default deny) |
| `cat` | `offering`, `offering_category`, `offering_plan`, `offering_plan_price` (A, effective-dated), `offering_feature`, `offering_plan_feature`, `offering_faq`, `offering_testimonial`, `offering_demo`, `offering_media`, `offering_translation`, `offering_eligibility_rule`, `offering_commission_binding`, `offering_version` (A, content-hashed) | H + C | Public/member reads from the latest published `offering_version` snapshot only |
| `pmt` | `payment`, `payment_attempt`, `payment_event` (A), `refund`, `refund_request` (final review: customer-initiated, token page), `refund_decision` (A; carries the commission-effect decision), `payment_reconciliation_run`, `payment_reconciliation_item` | H | Customers see own payment status only via token page (F) |
| `chk` | `checkout`, `checkout_line`, `sale`, `sale_line`, `sale_event` (A), `order_payment_link` (A), `entitlement`, `order_tracking_event` (A), `receipt` | H; seller view via S-style function | Seller sees own sales through a SECURITY DEFINER read of `sale` joined to `attribution_decision`; never customer contact by default |
| `cmn` | `commission_class`, `commission_policy`, `commission_policy_version` (A), `commission_policy_line`, `commission_entry` (A, set-once), `commission_entry_status` (A), `commission_entry_allocation` (A), `commission_reconcile`, `commission_campaign` | H + S view | Entries are created at RELEASE only (E-ADR-DPS-09 as amended, `02b`); `commission_entry` carries explicit set-once NOT NULL `payee_position_id` and `beneficiary_participant_id` (an upline/team/referral payee is not the seller) and the member S policy is on `beneficiary_participant_id`. `customer_participant_id` is NOT in the member-visible projection for a payee who is not the seller (display alias only). Amounts only after allocation. The held-sale view is a SECURITY DEFINER function, see 05 section 7.1 |
| `wal` | `withdrawal_request`, `withdrawal_request_event` (A), `withdrawal_request_fulfilment` (A), `withdrawal_confirmation`, `balance_reconciliation` | S (request/events/confirmation), H (reconciliation) | No balance table (E-ADR-DPS-06) |
| `sub` | `subscription`, `subscription_cycle` (A), `subscription_event` (A), `subscription_change`, `dunning_attempt`, `subscription_reminder`, `subscription_review_item` | H; seller count via function | Customer view by token page (F) |
| `svc` | `service_inquiry`, `service_inquiry_event` (A), `quotation`, `quotation_version` (A), `quotation_line`, `quotation_payment_term`, `quotation_acceptance` (A), `service_order`, `service_order_event` (A), `service_milestone`, `service_billing_item`, `service_change_request`, `service_deliverable`, `delivery_team`, `delivery_team_member`, `service_assignment`, `outbound_message`, `consultation_booking` (final review) | H + D | Delivery staff see only assigned orders; members never see deliverables/messages |
| `crm` (existing) | existing servicing tables unchanged | existing | Existing `/v1/me/customers` behaviour unchanged |
| `crm` (new) | `lead`, `lead_interest`, `lead_stage_event` (A), `lead_consent`, `lead_conversion` (A), `crm_activity`, `crm_followup`, `lead_optout` | S | Cross-member 404; upline sees nothing |
| `net` | `network_position_period`, `network_level_period`, `network_rollup_run` | H; read via F functions | Rebuildable derived tables |
| `lrn` | `learning_course`, `learning_course_version` (A), `learning_course_market`, `learning_lesson`, `learning_lesson_translation`, `learning_path`, `learning_path_item`, `learning_quiz`, `learning_question`, `learning_question_translation`, `learning_question_key` (F: never in any member response), `learning_progress` (S), `learning_completion` (S, A), `learning_quiz_attempt` (S), `learning_certificate` (S), `learning_certificate_event` (A) | mixed | Free training only; never blocks payout |
| `rpt` | `report_schedule`, `report_delivery` | H | Saved-view `list` CHECK widened (0603:8) |

Count: roughly 150 new tables across 20 owners (derived from the brief's `owns_tables`; exact count UNVERIFIED until DPS migrations are written). The existing schema has 113 tenant/audit tables (audit/database_core.md), so this is a large schema expansion: the portal-policy catalogue test (DPS-0) is a hard prerequisite.

### 3.1 Existing tables extended (all additive)

| Table / object | Change | Method | Evidence |
|---|---|---|---|
| `order_line.item_class`, `product_volume_map.item_class` | add `pass_through`, `subscription`, `licence`, `digital` | DROP/ADD CHECK `NOT VALID` then `VALIDATE` | closed set `product,starter_kit,service,shipping,fee` 0203:11,127; precedent 0604:6-25 |
| `participant_signal.kind` | add e-mail and phone digest kinds | same | audit/participants_referral.md; 0207 |
| `case_file.type` | add `integrity_review`, `customer_complaint` (and others by increment) | same; copy latest guard body (0606:108) | audit/database_core.md H3 |
| `notification.topic` / `notification_template()` | new topics/templates | copy latest body (0701:376) | audit/portal_notifications.md |
| `saved_view.list` | add list names | CHECK widening | 0603:8 |
| `provider_config` | payment adapters. VERIFIED CAVEATS (two constraints plus a guard): (1) `provider_config_adapter_payout CHECK (adapter IS NULL OR kind = 'payout')` with `adapter IN ('sandbox','bank_file_csv')`; (2) `provider_config_webhook_secret CHECK (webhook_secret_sealed IS NULL OR kind = 'commerce' OR adapter = 'sandbox')`, so a `kind='payment'` row cannot store a sealed webhook secret, which a real gateway needs for signature verification; (3) trigger `provider_config_guard` allows changes to adapter, secret and review date only while `recorded` (`state`/`withdrawn_*`/`last_ok_at` also listed). `kind='payment'` is in the 0101 eligibility record only (`0101_b1_launch.sql:27-31`) | Widening the adapter list alone is NOT enough. Decision required in DPS-4 (ADR note in E-ADR-DPS-08): either (a) keep `pmt` adapter selection and sealed webhook secrets OUTSIDE `provider_config` (own `pmt` table, `provider_config(kind='payment')` stays the eligibility record only), or (b) replace both constraints AND re-diff `provider_config_guard` from its latest body. Default for planning: (a) | 0402:9-14 |
| `pack_rule.kind` / `pack_rule_params_ok()` | new kinds (refund window, cooling-off, disclosure, max depth, allowed commission kinds). The `kind` column also has a closed CHECK of 5 kinds (`grievance_register`, `delisted_register`, `plan_filing`, `tax_year`, `tax_id_format`) and `pack_rule_params_ok` returns false for unknown kinds | widen the `kind` CHECK (`NOT VALID` in one migration file, `VALIDATE` in a later file, section 12.1) AND redefine the function from its latest body. Pack rows are platform data written by migrations or the owner only (no tenant admin write path, `0700:70-72`), so refund-window and cooling-off rule rows ship through migrations or an owner-run script, not an admin screen: the "admin without a developer" claim does NOT cover pack rules; tenant-level values live in tenant settings and `agreement_version` instead | 0700:35-53,63,70-77 |
| `user_account` | new `MEMBER` participant type (data, second-person approved); NO realm change before DPS-12 | participant-type approval flow | par/participant-types.ts:126-143 (audit) |
| `pay_payee_blockers(uuid,uuid)` | add open `itg` holds | `CREATE OR REPLACE` copying 0503:78 body + diff test | 0503:78-116; used by `pay/selection.ts` and portal statement |
| `participant`/`position` creation | same-owner sponsor trigger on NEW relationship inserts only | trigger; existing rows untouched | audit/participants_referral.md (no self-sponsor guard today) |
| `ord` schemas | `apiSourceSystem` also refuses the platform namespace (see 5.2 for the prefix decision) | code change + test | `ord/schemas.ts:11-12` |
| `ord` facade | export `setVolumes`/`listVolumes` for `cat` (seam missing today, section 2.2) | code change + boundary test | `ord/index.ts:13-23`; `boundaries.test.ts:25-40` |

### 3.2 RLS class assignments for tables not classified in section 3 (final review)

Every new table needs a class BEFORE its migration is written (the failure mode is exactly audit `database_core.md` H14). The portal-policy catalogue test (DPS-0 task 0a.7) is a CI gate that fails on any tenant table missing from the pinned list.

| Table | Class | Owner column / note |
|---|---|---|
| `withdrawal_request_fulfilment` | A + H (links to `payout_instruction`; member sees status only via `wal` function) | canary row in the horizontal sweep |
| `commission_entry_allocation` | A + F (members read their own allocations only through a SECURITY DEFINER function filtering `beneficiary_participant_id = app_participant_id()`) | canary row in the sweep; carries `run_id`, calculation id and a `superseded` status event (05 section 7.2) |
| `commission_reconcile` | H | staff only |
| `subscription_review_item` | H | staff only |
| `order_payment_link` | A + H | spans `chk` (owner) and `ord`; set-once |
| `balance_reconciliation` | H | staff only |
| `sale_line` (held-sale projection) | H; seller view only through a SECURITY DEFINER function filtering seller/payee = `app_participant_id()` | canary: member B's held sale absent for member A |
| `consultation_booking` (new, `svc`, DPS-8) | H + D | delivery-team scope; see 05 s5.1 |
| `refund_request` (new, `pmt`/`chk`, DPS-4c) | H; customer via token page (F) | 05 section 3.6 |
| `share_template` (new, DPS-4, only if OD-30 chooses it) | C (approved version only) | author != reviewer |
| `offering_resource_link` | C | catalogue content; reconcile ownership with `res` in the migration PR |

---

## 4. Tenancy strategy

| Decision | Detail | Anchor |
|---|---|---|
| One operating company = one production tenant (Phoyev) | Provisioned once through the existing two-person vendor flow and the 11-item go-live checklist (`ten/checklist.ts:22-36`). acme/globex stay dev-only | E-ADR-DPS-01 |
| Multi-tenancy capability and vendor realm retained | Vendor realm keeps time-boxed, tenant-approved read-only support sessions. New sensitive permissions are added to `SUPPORT_EXCLUDED_PERMISSIONS` (`support/sessions.ts:19`) | audit/iam_tenancy.md |
| No tenant-specific code | Offerings, policies, flags are data (X-05) | audit/decisions_conflicts.md |
| Host -> tenant, never client -> tenant | `pub.tenant_domain` + SECURITY DEFINER `tenant_by_host(host)` (exact host match, active tenants only), modelled on `tenant_by_slug` (0500:240-250, executable by `nmp_app` only). Referral codes and slugs never select a tenant. Sign-in form hides the company field when the host resolves | E-ADR-DPS-04; X-08 |
| Market = country/currency/regulatory scope; Offering is a separate dimension | `role_assignment.brand_ids` is unused and is NOT repurposed. Offering scope is data on `cat` | audit/iam_tenancy.md |
| One market per currency, created before any ledger row | BDT market created as BDT from day 0; currency freezes once ledger rows/batches exist (0407 per audit/ledger_payouts.md) | OD-05 |
| Market topology | Decided by DPS-0 spikes (OD-01, E-ADR-DPS-10): (A) reuse existing market with a `fulfilled`-crediting DPS plan version only if replay of all committed periods is byte-identical; (B) dedicated market for new offerings with a FRESH referral network; copying sponsor edges is NOT approved without a separate ADR, parallel run, count/hash reconciliation, rollback, founder + counsel sign-off; (C) H2 fallback only with receivable policy (OD-10) decided | brief 4.1; `ord/order-checks.ts:44-58` (`plan_crediting_event`) |
| Member-vs-member is now the primary boundary | Tenant isolation no longer separates users (all members share one tenant). Therefore every owner-keyed table gets a RESTRICTIVE portal policy; members reach other members' data only via SECURITY DEFINER functions that check downline and `genealogy.visibility_policy` (default named_depth 1) | section 7 |
| Per-market behaviour from settings and pack rules | `registration.mode`, allowed commission kinds, `link_policy`, `network.member_view`, refund/cooling-off, disclosure requirement, legal review. Defaults: registration closed, depth-1 seller-only direct, team/upline/recurring-upline OFF | brief 4, 8 |
| Bangladesh | Market stays draft until written counsel confirmation of CR-1..CR-14 (AQ-BD-01..04 are the vendor-framed historical questions) and a superseding ADR; an unreviewed market is restricted too (E-ADR-DPS-16 as amended); `restricted_jurisdiction` + `market_legal_review` enforced in DB code | E-ADR-DPS-16; CG-03; research-completion/70, 75 |

Time zone: cycle arithmetic and "as of" dates use the market time zone (`market` already carries it; `market_period_at` returns NULL for multi-calendar markets, 0205:20-26 per audit/orders_ingestion.md). Design rule: each DPS market has exactly one calendar.

---

## 5. How commerce orders flow into the order / engine / ledger path

### 5.1 End-to-end sequence (sale)

| # | Step | Module | Writes | Idempotency / guard |
|---|---|---|---|---|
| 1 | Visitor lands on `/join/CODE` or `/r/TOKEN`; capture cookie (SameSite=Lax, distinct from the Strict session cookie) | `pub`,`ref` | `referral_touch` (digest only) | rate limit via shared store |
| 2 | Customer opens checkout; client sends ids only; server freezes price from latest published `offering_version` | `chk`,`cat` | `checkout`, `checkout_line` (snapshot) | `Idempotency-Key`; price never read from client |
| 3 | Consent captured (customer terms, refund policy version) | `chk`,`lgl` | `consent_event` | gate: offering cannot be sold without resolved refund policy |
| 4 | Payment attempt opened (one open attempt per checkout) | `pmt` | `payment_attempt` | `UNIQUE(provider, provider_payment_id)`; Idempotency-Key to provider |
| 5 | Provider webhook: raw-body signature + timestamp window (setting) + insert-only `payment_event` dedup + provider re-query + EXACT amount/currency/reference | `pmt` | `payment_event` | mismatch -> `needs_review` (no sale, no access) |
| 6 | ONE transaction on verified payment: `sale`, `sale_line`, customer participant (type with `counts_as_end_customer`), `entitlement`, `receipt`, `order_payment_link` stub, `sale_event` | `chk` | listed | sale natural key `UNIQUE`; replay after refund cannot recreate (test) |
| 7 | Attribution decision recorded (seller, referrer snapshot, evidence) | `ref` | `attribution_decision` (A) | `orders.attribution_precedence` MUST be set (OD-07) before any live sale |
| 8 | Eligibility hold (setting `commissions.eligibility_hold` keyed by offering kind, UNSET: unset refuses live sales); itg checks (self-purchase, shared fingerprint) | `chk`,`itg` | `integrity_signal` if hit | hold-for-review, never silent block of the sale |
| 9 | Release job (hold elapsed, no open itg hold, delivery accepted for services; for `manual_bank` ALSO a matched statement line, 05 section 3.3): in ONE transaction under the per-sale advisory lock: re-read sale state (refunded/cancelled aborts), write `sale_event 'released'` with the chosen `released_at` BEFORE calling `ord.receive()` as system actor with `fulfilled_at` = that stored `released_at`, then write the entries; every retry reuses the stored `released_at` verbatim (a recomputed time against the same natural key is a hard `ORDER_CONFLICT`, `ord/inbound.ts:234-251`). The refund path takes the same lock. A held order (e.g. `UNKNOWN_SKU`) leaves the sale in a visible `release_blocked` state with an alert | `chk` | `inbound_event` (source per 5.2), `sales_order`, `order_line` (immutable) | natural key `order:<source_system>:<source_order_id>`; billing unit rule below; crash-injection test between `receive()` and the state flip |
| 10 | `commission_entry` facts written from the released `order_line` IN THE SAME TRANSACTION as step 9 (no amount; policy line version, basis net of tax/discount/pass-through, `order_line_id` NOT NULL set-once, payee and beneficiary columns). Entries exist from release only; the pre-release state is a projection of `sale`/`sale_event` (05 section 7.1) | `cmn` | `commission_entry`, status `pending(awaiting_run)` | DB test: no entry without a paid line |
| 11 | Weekly/monthly run: unchanged `comp` run; preparer != approver; commit staleness gates unchanged | `comp` | `result_line`, `run_settlement` | unchanged |
| 12 | Allocation job maps result lines to entries (largest remainder). TIMING DECISION (E-ADR-DPS-09 as amended): allocation runs when a run is CALCULATED (so entries can show `awaiting_approval`) and each allocation row carries `run_id` + calculation id; a recalculated or discarded run marks its allocations `superseded` by a new insert-only status row; displayed amounts come only from allocations of the run's CURRENT calculation; `commission_reconcile` proves sum(entries) = sum(lines) = run totals and, for reversals, sum(reversed per run) = sum(negative adjustment lines consumed) | `cmn` | `commission_entry_allocation`, `commission_reconcile` | ADVISORY first; hard gate only after two clean pilot runs via separate ADR (CG-17); `comp/commit.ts` untouched in DPS-4. The earlier wording (allocation after commit) is withdrawn |
| 13 | `led_post_run` posts one entry per run: Dr `commission_expense`, Cr `payee_payable`/`withholding_payable` | `led` (unchanged) | `journal_entry`, `posting` | 0404:113-168 |
| 14 | Entries -> `approved` on commit; `paid` on payout settlement (FIFO derived, disclosed) | `cmn` | status events | insert-only |
| 15 | Earnings & Balance derived; withdrawal request -> existing four-eyes batch | `wal`,`pay` | `withdrawal_request`... | section 5.4 |

### 5.2 Namespace and order identity (verified)

| Item | Value | Evidence |
|---|---|---|
| `inbound_event.source` | DECISION PENDING (spike (f), DPS-0): the existing CHECK `^(api\|connector):[\x21-\x7e]{1,100}$` (0203:36) admits either prefix with NO widening, BUT `ord` gives every source starting `connector:` STORE semantics (verified): (1) `resolveLines(..., fromStore)` CLIPS refund/return quantities to what remains (`Math.min(given.quantity, line.remaining)`, `ord/event-ingest.ts:88-97`) instead of refusing with `RETURN_EXCEEDS_PURCHASED`, weakening the over-refund guard 05 relies on; (2) `factsHash` drops `occurred_at` from the idempotency hash (`inbound.ts:49`); (3) `int/health.ts:31-37` builds source health only from `provider_config kind='commerce'` rows and `api:%` sources, so `connector:platform_dps` has NO health entry and its held/rejected counts are invisible. PROPOSED DEFAULT: `api:platform_dps` (strict semantics; appears in the health view automatically), with `apiSourceSystem` refusing any `source_system` that starts with `platform`. Alternative: keep `connector:platform_dps` and change `ord` so `fromStore` and the hash exclusion key on a connector registry, with a golden test that an over-quantity platform refund is refused, plus a health-view entry. Either way the choice is recorded in E-ADR-DPS-11 and tested | 0203:36; `ord/inbound.ts:49,98`; `ord/event-ingest.ts:88-97`; `int/health.ts:31-37` |
| `source_system` (order field) | `platform:dps` (optionally `platform:dps:<kind>`). NOT the same field as `source` (the brief corrects an earlier conflation) | `ord/schemas.ts:10-12` |
| Forgery guard | Extend `apiSourceSystem` refine to also refuse `^platform` (covers `platform:` and `platform_dps`; the API route builds the source as `api:${source_system}`, `ord/routes-ingest.ts:37,42`); test that an API-key `POST /v1/orders` with `source_system=platform:dps` or `platform_dps` is refused | `ord/schemas.ts:11-12` (currently refuses only `shopify\|woocommerce`) |
| Only caller | `chk` calls `ord.receive` (exported from `ord/index.ts`, `inbound.ts:234`) as system actor; `POST /v1/orders` remains API-key only (sessions refused: `ord/routes-ingest.ts:21-25` per audit) | E-ADR-DPS-11 |
| Billing unit | One paid cycle / deposit / milestone = one order. `source_order_id` = `chk:<sale_id>`, `sub:<subscription_id>:<n>`, `svc:<billing_item_id>`. Reason: refund/return reversal is by integer line quantity | brief 3.4 |
| Crediting | DPS plan version `crediting_event = fulfilled`; `creditedAt` requires `fulfilled_at` in the payload else `CREDITING_EVENT_MISSING` | `ord/order-checks.ts:44-69` |
| Hold (H1) vs credit-at-paid (H2) | H1 primary: order submitted at hold release. H2 rejected as primary because X-04 forbids bank debit so clawback of paid-out members may be unrecoverable | E-ADR-DPS-10, OD-10 |
| `renewal_failed` | Stays refused in `ord` (`event-ingest.ts:139-141`); failure lives in `sub` tables; cancellation never uses the `ord` cancelled event (it reverses all volume) | E-ADR-DPS-14 |

### 5.3 Reversal paths (commission truth follows commerce truth, never the reverse)

| Event | Before hold release | After release, before commit | After commit |
|---|---|---|---|
| Customer refund (full) | `pmt.refund` -> `sale_event` (no entry exists yet; shown as 'cancelled - refunded before eligibility'); `ord` untouched | `ord` refund event WITH lines; same-period volume reversal (engine pass 1) | `ord` event -> late queue -> negative result line -> reduces `payee_payable`, remainder to `clawback_receivable`, netted against future commission; entry `reversed` (audit/plan_engine.md; `comp/late.ts`) |
| Chargeback | maps to `ord` `chargeback` | same | same |
| Cancellation (subscription) | `sub` only; no `ord` event | none | none; future recurring entries not created |
| Failed renewal / expiry | `sub` only | - | no order, no entry |
| Amount-only or partial-amount refund on a commissionable line | blocked: becomes a blocking exception (`assertEventShape` / `comp/snapshot.ts:218-221` per audit). A quantity-1 line reverses 0% or 100% in the engine (`reversedFraction`, `packages/engine/src/primitives/volume.ts:83-117`: `refundMinor` matters only through the restocking-fee share), so a partial-amount refund of a released quantity-1 sale does NOT reduce commission by itself. HARD RULE: such a refund cannot be executed unless the same `refund_decision` carries a commission-effect decision (reverse fully; reverse by a configured proportion through an `adjustment_origin`; or none, with a written reason and a second approver); every partial refund of a seller-linked sale raises an `itg` signal and holds the sale's entries from payout selection until the case is decided (05 section 3.6, test R-7b) | - | - |
| Refund or chargeback AFTER run commit but BEFORE the late item is consumed | - | - | The reversal reaches `payee_payable` only when a later run consumes the late item. In that window the member must not be able to withdraw the reversed money: `pay_payee_blockers` (DPS-3 redefinition) gets a reason `pending_reversal` while any unconsumed `ord` late item or refund/chargeback event exists for the payee's committed entries; at minimum 'withdrawable now' is reduced by the sum of unconsumed reversal estimates. Residual receivable risk is disclosed in the member agreement (OD-10). J6 negative test: refund after commit, then request, expect blocked or reduced |
| Refund after payout | netting only, disclosed, ageing visible, write-off by two-person case; recoverability on member exit COUNSEL-REQUIRED | | E-ADR-DPS-17; OD-10 |

### 5.4 Withdrawal path

`withdrawal_request` is "include me in the next batch" for the FULL withdrawable payable. Withdrawable = `led_balance(payee_payable)` minus items blocked by `pay_payee_blockers`/`itg` holds minus PENDING (unposted) instructions, computed under a per-payee advisory lock with bigint server validation. NOT minus 'in-flight': `payout_instructed` already debits `payee_payable` at instruction time (`pay/ledger.ts:33`, `RULES.instructed`), so subtracting instructed items again would double count (and selection already excludes `in_open_batch` payees, `pay/selection.ts:41-50`). Amount semantic: the member confirms a figure at request time but the batch pays the FULL balance at batch-preparation time; to avoid authorising one amount and being paid another, the request snapshots the confirmed payable and the batch line is refused or re-confirmed when payable at selection differs (any difference), OR the UI states plainly that the amount paid is the balance at batch time (decision recorded with OD-11). The existing selection query already accepts "only these payees" as `$3` (`pay/selection.ts:41-50`), so the request queue supplies `$3`. Constraint verified: ONE open batch per (tenant, market) in states draft/reviewed (`payout_batch_one_open`, 0402:141), so requests accumulate until staff prepare a batch; there is no per-request batch. Partial-amount lines, fees, auto-approval and pay-from-balance are out of scope until a separate ADR re-tests `payout_batch_line_guard` (0407, 0510) and the settlement/returned-payment path (DPS-0 spike c). `withdrawals.mode` defaults `batch_only`; `request_queue` only after the wallet-posture ADR plus counsel Q-2/Q-9 are recorded (CG-08).

---

## 6. API surface by module

Conventions (verified): staff routes under `/v1/<area>` with permission guards; member routes under `/v1/me/*` (portal realm, `app.participant_id` set; `T-B5-40` sweep allow-lists only `/v1/auth/`, `/v1/me`, `/v1/me/`, `/v1/public/privacy-requests`, `isolation.test.ts:419`); public routes under `/v1/public/*`; mutating POSTs take `Idempotency-Key`; CSRF header required on unsafe methods (audit/iam_tenancy.md). Everything below is PROPOSED; flags in brackets are `rol` features (unset = 404).

| Module | Realm | Representative routes | Notes |
|---|---|---|---|
| `pub` | anonymous | `GET /v1/public/tenant` (host -> branding/locales, no tenant id echoed) | rate limited by shared store |
| `reg` | anonymous | `POST /v1/public/registrations`, `POST /v1/public/registrations/:token/verify`, `POST /v1/public/password-reset` | uniform responses, honeypot; `registration.mode` closed => 404; no password in logs |
| `reg` | member | `GET /v1/me/onboarding`, `POST /v1/me/onboarding/steps/:id/complete`, `GET/PUT /v1/me/profile`, `POST /v1/me/agreements/:id/accept` | agreement gates before first share link / first withdrawal |
| `ref` | anonymous | `GET /v1/public/referral/:code` (valid/invalid, uniform), `GET /v1/public/p/:slug` (landing page snapshot) | web `/join/[code]`, `/r/[token]` in a public route group with own CSP/robots |
| `ref` | member | `GET /v1/me/links`, `POST /v1/me/links` (personal/offering/service/campaign), `GET /v1/me/sales-center/summary` | funnel is own-only; no rank |
| `cat` | member | `GET /v1/me/marketplace`, `GET /v1/me/marketplace/offerings/:id`, `.../compare` | reads published `offering_version` only |
| `cat` | anonymous | `GET /v1/public/catalogue*` [public_catalogue] | indexable only when flagged |
| `cat` | staff | `GET/POST /v1/offerings`, `.../plans`, `.../prices`, `POST /v1/offerings/:id/submit`, `/publish`, `/archive` | publish: author != publisher + step-up; preflight refusals enumerated |
| `chk` | anonymous/token | `POST /v1/public/checkouts`, `GET /v1/public/checkouts/:token`, `POST .../pay`, `GET /v1/public/orders/:token` (tracking), `GET /v1/public/receipts/:token` | return page reads DB status only |
| `pmt` | provider | `POST /v1/webhooks/payments/:provider` (raw body) | declared anonymous; signature is the credential |
| `pmt` | staff | `GET /v1/payments`, `POST /v1/payments/:id/confirm` (manual_bank), `POST /v1/refunds`, `POST /v1/refunds/:id/decide`, `GET /v1/payments/reconciliation` | preparer != confirmer; threshold unset => refuse |
| `chk` | member | `GET /v1/me/sales`, `GET /v1/me/sales/:id` | member-owned view; no customer contact by default |
| `cmn` | member | `GET /v1/me/commissions`, `GET /v1/me/commissions/:id/breakdown` | status + base; amount only after calculation |
| `cmn` | staff | `GET/POST /v1/commission/classes`, `/policies`, `POST .../versions/:id/activate`, `GET /v1/commission/reconcile` | activation: second person + step-up, refused unless plan rule + allowed-kind pack row + (restricted => counsel_confirmed) |
| `wal` | member | `GET /v1/me/earnings`, `GET /v1/me/earnings/history`, `POST /v1/me/withdrawals`, `POST /v1/me/withdrawals/:id/confirm`, `POST .../cancel` | step-up + second-channel confirmation |
| `wal` | staff | `GET /v1/withdrawals`, `POST /v1/withdrawals/:id/screen`, `.../reject`, `.../hold`, `GET /v1/liabilities` | screener != batch approver |
| `sub` | staff/token/member | `GET /v1/subscriptions`; `GET /v1/public/subscriptions/:token`, `POST .../cancel`, `POST .../change`; `GET /v1/me/subscriptions-sold` | [subscriptions] |
| `svc` | anonymous/staff | `POST /v1/public/service-inquiries`; `GET/POST /v1/quotations`, `.../versions`, `.../approve`, `.../send`; `GET /v1/public/quotes/:token`, `POST .../accept` (OTP) | [services] no member quote route |
| `svc` | staff | `GET/POST /v1/service-orders`, `.../milestones`, `.../deliverables` | delivery-team scoped |
| `crm` | member | `GET/POST /v1/me/leads`, `PATCH /v1/me/leads/:id/stage`, `/activities`, `/followups`, `POST /v1/me/leads/:id/optout` | [crm_leads]; existing `/v1/me/customers` unchanged |
| `net` | member | `GET /v1/me/network` (list), `GET /v1/me/network/summary`, optional `.../outline` | [network_view]; sort only name/joined/status; contract test: no rank field |
| `lrn` | member/staff | `GET /v1/me/learning`, `POST /v1/me/learning/lessons/:id/complete`, `POST .../quizzes/:id/attempts`, `GET /v1/me/certificates`; staff `GET/POST /v1/learning/*` | quiz keys never in a member response |
| `res` | member/staff | `GET /v1/me/resources`, `POST /v1/me/resources/:id/use`; staff `/v1/resources/*` (upload, review, withdraw) | review: author != reviewer (DB CHECK) |
| `mem` | member | `GET /v1/me/dashboard`, `GET /v1/me/transactions`; `GET /v1/me` gains `features` map and grouped `navigation` | per-widget failure isolation |
| `itg` | staff | `GET /v1/integrity/signals`, `POST /v1/integrity/holds`, `POST /v1/integrity/holds/:id/release` | release by different person + reason code |
| `lgl` | staff | `/v1/legal/markets/:id/review`, `/v1/legal/disclosures`, `/v1/legal/claims` | |
| `rpt` | staff | `GET /v1/reports/commerce`, `/subscriptions`, `/members-sales` (own permission, audited) | no rank column |
| `rol` | staff | `GET/PUT /v1/rollout/flags`, `/allowlist`, `POST /v1/rollout/backfill` | flag changes audited, second person for money-adjacent flags |

Existing routes `/v1/me/statements*`, `/v1/me/team`, `/v1/me/customers`, `/v1/orders*` keep their shapes (backward compatibility; audit/web_ui_system.md hazards).

---

## 7. Permissions, roles, RLS and the portal sweep

### 7.1 Recipe (verified)

New permissions follow the 0106..0703 role-migration recipe: add to the typed catalogue in `apps/api/src/lib/permissions.ts` (pinned by `permissions.test.ts`), add a name-keyed migration UPDATE of base roles, update the role matrix; base roles are NEVER renamed or repurposed (TS-36 per audit/iam_tenancy.md); `RELEASE_A_BASE_ROLES_SEED` is frozen (permissions.ts:251). Privileged permissions require second admin + step-up at grant (`iam/grants.ts`). Each new permission needs a `SUPPORT_EXCLUDED_PERMISSIONS` decision (`support/sessions.ts:19-36` shows the existing pattern: authoring/approving/money stays with the tenant). API-key scopes need a scope->permission mapping or issuance fails (`iam/api-scopes.ts:7-9` per audit).

### 7.2 Proposed permissions (names PROPOSED) - THE single permission register

This table is the one authoritative list. `05` section 9 and the `gap/*.md` notes use other spellings; the mapping below supersedes them and the DPS-0 permissions pin test (`permissions.test.ts`) is generated from this table (one row per permission with owner increment, support-exclusion decision and step-up flag). Owner increment: Catalogue DPS-2; Resource/learning DPS-10 (media DPS-2); Commerce ops DPS-4; Commission policy DPS-4; Subscriptions DPS-7; Services DPS-8; Withdrawals DPS-5; Integrity/legal DPS-3; Network/CRM admin DPS-9; Rollout DPS-0; Reports DPS-11; Consultation and onboarding DPS-8 / DPS-1.

| Group | Permissions | Step-up | Second person | Support-excluded |
|---|---|---|---|---|
| Catalogue | `offering.read`, `offering.manage`, `offering.publish` | publish | author != publisher | manage, publish |
| Marketing/learning content | `resource.read`, `resource.manage`, `resource.review`, `resource.withdraw`, `learning.manage`, `learning.review` | withdraw | author != reviewer | manage, review, withdraw |
| Commerce ops | `order.platform.read`, `payment.read`, `payment.confirm`, `refund.request`, `refund.approve` | confirm, approve | preparer != confirmer; second approver above configured amount (unset refuses) | confirm, approve |
| Commission policy | `commission_policy.read`, `commission_policy.manage`, `commission_policy.activate`, `commission_reconcile.read`, `commission_reconcile.override` | activate, override | activate: second person; override: audited second person | manage, activate, override |
| Subscriptions | `subscription.read`, `subscription.manage` (revoke/reactivate) | manage | - | manage |
| Services | `quotation.manage`, `quotation.approve`, `service_order.read`, `service_order.manage`, `delivery.read` (delivery team scope) | approve | approver above configured amount | approve |
| Withdrawals | `withdrawal.read`, `withdrawal.screen`, `withdrawal.hold` | screen | screener != batch approver | screen, hold |
| Integrity/legal | `integrity.read`, `integrity.hold`, `integrity.release`, `legal.read`, `legal.manage`, `legal.review_confirm` | release, confirm | release by different person; counsel-confirm second person | all manage/release/confirm |
| Network/CRM admin | `network.read`, `lead.admin_read` (case-based, audited) | - | - | lead.admin_read |
| Rollout | `rollout.manage` | yes | yes for money-adjacent flags | yes |
| Consultation / onboarding | `consultation.manage` (DPS-8, delivery-team scope), `onboarding.manage` (DPS-1, content of onboarding steps; author != reviewer) | - | onboarding: author != reviewer | both |
| Reports | `report.commerce`, `report.member_sales` (own permission, audited person-level reads), `report.export_masked` | - | - | member_sales |

Name reconciliation (canonical name on the right; the left spellings are retired): `commission_policy.approve` -> `commission_policy.activate`; `subscription.adjust` / `subscription.approve` -> `subscription.manage` (revoke/reactivate/comp grant; comp grant also needs a second person); `marketing.read|manage|approve` -> `resource.read|manage|review` (+ `resource.withdraw`); `learning.read|publish|grant` -> `learning.manage|review` (grant = `learning.manage` + second person); `withdrawal.review` -> `withdrawal.screen`; `lead.read|reveal` -> `lead.admin_read` (case-based, audited, step-up for reveal). 09 section 10 item 9 is resolved by this table.

### 7.3 Role additions (all NEW roles; none renames a base role)

| Actor | Realm / mechanism | Capability | Not allowed |
|---|---|---|---|
| Member | portal realm; participant of new type MEMBER (can_earn, can_sponsor, can_hold_positions; second-person-approved type); NO role rows (`role_assignment_staff_only` trigger forbids roles on portal accounts, 0500:40-48) | `/v1/me/*` self-scope; downline reads only through definer functions | any staff route; other members' leads, customers, sales |
| Customer | NO account. Token pages + e-mail OTP; participant row with `counts_as_end_customer` created at verified payment. Portal eligibility requires `can_earn` (`portal-accounts.ts:70-76`) and is NOT relaxed | own order/subscription/quote via token | anything under `/v1/me` |
| Sales manager (staff role) | tenant realm | `order.platform.read`, `report.commerce`, `network.read`, `commission_policy.read`, `offering.read` | money approval, policy activation |
| Catalogue manager / Content manager (staff roles) | tenant realm | `offering.manage`, `resource.manage`, `learning.manage` (author side) | publish/review own work |
| Content reviewer / Compliance reviewer | tenant realm | `resource.review`, `offering.publish`, `legal.review_confirm` | authoring the same item |
| Service delivery lead / delivery member | tenant realm + `delivery_team_member` row; RESTRICTIVE assignment RLS | read/update only assigned `service_order`s | other orders, commission data |
| Finance operator | tenant realm | `payment.confirm`, `refund.request`, `withdrawal.screen` | batch approval if also screener |
| Commission policy manager | tenant realm | `commission_policy.manage` | activate own change |
| Rollout operator | tenant realm | `rollout.manage` | - |

Existing base roles keep their meaning (Payout officer, Finance approver, Compliance officer, DPO, etc.); new permissions are added to them only where the same duty already exists (e.g. `withdrawal.read` to Payout officer), by name-keyed migration.

### 7.4 RLS policy classes

| Class | Predicate / mechanism | Applied to | Test |
|---|---|---|---|
| Tenant isolation | `apply_tenant_rls` (ENABLE+FORCE; `app_realm()='tenant' AND tenant_id=app_tenant_id()`) | every table | existing MT list test (audit/database_core.md) |
| `portal_self` (RESTRICTIVE) | `owner_participant_id = app_participant_id()` (pattern 0500:254-289; no-op when `app.participant_id` unset, so staff are unaffected) | member-owned tables (S) | portal-policy catalogue test |
| `portal_hidden` (RESTRICTIVE) | denies any row to a session with `app.participant_id` set | staff-only tables (H) | same |
| Delivery team (D) | RESTRICTIVE: staff user must have a `service_assignment` via `delivery_team_member` | `service_order`, `service_milestone`, `service_deliverable`, `outbound_message` | `svc-guards.test.ts` |
| Definer-only (F) | no runtime SELECT grant; SECURITY DEFINER function checks token/downline/visibility policy | `public_token`, `referral_touch`, `registration_request`, `learning_question_key`, network reads | function tests |
| Append-only (A) | `forbid_mutation` trigger + SELECT/INSERT-only grant | facts and events | existing pattern 0400:95-101, 0203:117-118 |

### 7.5 Portal-sweep implications (must land in DPS-0, before any new table)

| Gap today (verified) | Consequence | Fix |
|---|---|---|
| The T-B5-40 sweep EXCLUDES `/v1/me` routes (`PORTAL_ALLOWED` regex, `isolation.test.ts:419`) | A member-vs-member IDOR on a new `/v1/me/<thing>/:id` route would pass CI | Generated horizontal member-vs-member sweep over every `/v1/me` route with an id; two members, canary rows, expect 404 |
| No test fails when a new table lacks a portal policy (audit/database_core.md H14: `participant`, `position`, `relationship`, `sales_order`, `journal_entry`, `run` have none; protection is route SQL) | ~150 new tables would be readable tenant-wide in any member session if the migration forgets | New portal-policy catalogue test: every tenant table is either on a staff-only list with `portal_hidden` or carries `portal_self`; pinned list like `migrations.test.ts:97-161,245` |
| Anonymous routes must be declared (`cases.ts` `anonymous`) | Public `pub` routes fail the sweep | Anonymous-route declarations for each public route |
| Flag-off behaviour | A flagged-off route must be 404 and not appear in `features` | flag-off sweep |
| Existing tables with route-only protection | Not re-fixed here (out of scope); new member routes must NOT copy route-only protection | Rule in the module template |
| If DPS-12 ever builds a customer realm | Realm CHECKs on `user_account` (0002:39) and `session` (0002:193) widened `NOT VALID` then `VALIDATE`; member-vs-customer sweeps green before any customer account exists (CG-18) | gated |

---

## 8. Background jobs

All via `defineTenantJob` / `defineSystemJob` (`lib/jobs.ts:29-52`); time through an injectable clock (explicit `as_of`) so tests are deterministic. Cadences are UNSET settings (PROPOSED: cron expressions stored as configuration, never code constants); only the intent is fixed here.

| Job | Scope | Module | Purpose | Idempotency |
|---|---|---|---|---|
| `chk.hold.release` | tenant | `chk` | Release sales whose hold elapsed, no open itg hold, delivery accepted (services), matched statement line (manual_bank); call `ord.receive` in the same transaction as the state flip (section 5.1 step 9); raise an `itg` signal when a manual_bank sale ages past a configured period without a match | natural order key; per-sale advisory lock shared with the refund path; stored `released_at` |
| `chk.checkout.expire` | tenant | `chk` | Expire checkouts and attempts | state guard |
| `pmt.attempt.sweep` | tenant | `pmt` | Mark stale `payment_pending` as expired/failed; re-query provider for late success -> `needs_review` | event dedup |
| `pmt.reconcile` | tenant | `pmt` | Statement/settlement import, exception queue | run id unique |
| `cmn.allocate` | tenant | `cmn` | When a run is CALCULATED (not after commit; section 5.1 step 12), allocate result lines to entries; mark allocations of recalculated/discarded runs `superseded` | one allocation per (run, calculation id, entry) |
| `cmn.reconcile` | tenant | `cmn` | Advisory report; later gate | run id |
| `cmn.status.advance` | tenant | `cmn` | hold -> awaiting_run on release | insert-only events |
| `sub.due.scan` / `sub.renewal.generate` | tenant | `sub`,`chk` | Generate renewal checkouts from due cycles | `sub:<id>:<n>` unique |
| `sub.dunning` / `sub.expiry` / `sub.reminders` | tenant | `sub` | Steps, offsets, windows all UNSET settings; e-mail only until consent/sender exist | attempt unique |
| `sub.integrity.reconcile` | tenant | `sub` | Daily: re-verify every recurring entry against a paid live cycle; orphans -> review item | report rows |
| `wal.balance.reconcile` | tenant | `wal` | Per run: sum(allocations) - clawback - adjustment - withheld = sum(`run_settlement.net_payable`); per batch: sum(settled instructions) = provider/bank file totals. 'derived balance = sum(postings)' is a smoke test only (it is tautological when the balance is `led_balance`); the gross-vs-net identity must include negative-gross runs and netting cases (property test) | report rows |
| `sub.projection.check` | tenant | `sub` | Nightly: recompute `paid_through`/state from paid `subscription_cycle` rows and `subscription_event`s and compare to the `subscription` projection; mismatch -> `subscription_review_item` and recurring eligibility blocked for that subscription until resolved | report rows |
| `wal.request.expire` | tenant | `wal` | Expire unconfirmed requests | state guard |
| `itg.detectors` | tenant | `itg` | Exact-match detectors v1 only; flag, never decide | detector run id |
| `ref.touch.purge`, `ref.funnel.rollup` | tenant | `ref` | Retention purge of digests; daily funnel | date key |
| `reg.request.purge` | tenant | `reg` | Expire unverified registrations | state guard |
| `crm.conversion` | tenant | `crm` | Convert lead on verified paid order match (lead token, then e-mail/phone digest; ambiguity -> review case) | `lead_conversion` unique |
| `net.rollup.rebuild` | tenant | `net` | Rebuild rollups; reconcile to control totals | `network_rollup_run` |
| `svc.reminders` / `svc.quote.expire` | tenant | `svc` | Quote expiry, milestone reminders | state guard |
| `rol.backfill.*` | tenant | `rol` | Resumable back-fill (section 11) | `backfill_run` cursor |
| `idempotency.purge`, `outbox.purge` | system/tenant | existing infra | Retention for `idempotency_key` and `outbox_event` (no purge today; outbox purge blocked by `webhook_delivery` FK per audit/orders_ingestion.md) | - |
| `notify.*` | tenant | `dist` | New templates (commission, renewal, order status) via existing `notify_*` + deliver job | existing |

Load note: the audit chain takes a tenant-wide advisory lock per insert (0003:56). Every audited write in a job contends on it. Bulk jobs (renewal wave, reminders) must batch work per transaction and are load-tested in DPS-0/DPS-6 before volumes are assumed.

---

## 9. Payment adapter model

| Aspect | Design |
|---|---|
| Module boundary | `pmt` outside `pay/**`; `pay/network-guard.test.ts` untouched; `pmt` has its own RECURSIVE guard: network imports/`fetch` allowed only under `pmt/adapters/`, planted-violation test (E-ADR-DPS-08; the pay guard is non-recursive, section 2.1) |
| Interface | `PaymentAdapter { createSession, verifyWebhook, queryStatus, refund, listSettlements }`. Hosted sessions only; no PAN or instrument storage; no pay-from-earnings; no crypto/e-pin |
| Adapters, in order | (1) `sandbox`: in-process; refused in production by a tested environment guard. (2) `manual_bank`: evidence document with sha256, statement-line reconciliation, preparer != confirmer, per-confirmer limits, two-person above a configured threshold (unset = refuse), itg signal when one seller's customers repeatedly pay by manual transfer. (3) real gateway only after written provider eligibility (AQ-01), `funds_holder` recorded, Bangladesh collection-gateway research and counsel (mainstream processors restrict MLM-like merchants per repo P2 screen) |
| Provider records | `provider_config(kind='payment')` is an eligibility record requiring approval doc, date, `funds_holder` (`0101:28-31`). It is NOT a drop-in for adapter selection or webhook secrets: `provider_config_webhook_secret` forbids a sealed webhook secret on a non-commerce, non-sandbox row and `provider_config_guard` limits changes to `recorded` rows (section 3.1, `0402:9-14`). Planning default: `pmt` keeps adapter selection and sealed webhook secrets in its own table using the existing secret-box; the eligibility record stays in `provider_config` |
| Session creation | `POST checkout` (ids only) -> `payment_attempt` (one open attempt; `UNIQUE(provider, provider_payment_id)`; provider `Idempotency-Key`) -> hosted URL |
| Return page | token-bound; reads status from the DB only (session cookie is SameSite=Strict, so a gateway return cannot rely on it) |
| Webhook verification | raw body signature; timestamp window from a setting (the 5-minute window in `int/provider-webhook.ts:9-15` is the precedent, value stays a setting); insert-only `payment_event` dedup; provider re-query; exact amount/currency/reference else `needs_review` |
| Payment state | see section 13 (checkout_payment) |
| Refunds | to original instrument only; `refund` -> `refund_decision` (single staff up to a configured amount, second approver above; unset refuses) -> `adapter.refund` -> emit `ord` refund event WITH lines when post-release |
| Chargebacks | mapped to existing `ord` chargeback events |
| Settlement | `listSettlements` import, exception queue, `payment_reconciliation_*` |
| Receipts | never posted to the commission ledger (E-ADR-DPS-13); no revenue GL in `led` |
| Merchant of record | Company, funds settle to the company's provider account, platform holds no customer funds: COUNSEL-REQUIRED (OD-03, CG-10) |
| Tax | VAT/invoice numbering only from adviser-confirmed pack rows with `basis_status` (OD-25); none shipped |
| Payout rail | unchanged: sandbox + `bank_file_csv` interim; an `mfs` bank scheme (bKash/Nagad/BEFTN) needs its own ADR, adapter, provider written eligibility, and an ADR amending the `pay` network guard (E-ADR-DPS-06; CG-04) |

---

## 10. Entitlement provisioning

Entitlement = the platform's record that a customer may use what they bought. The platform does NOT host the customer's SaaS in this design (UNVERIFIED: how each product is actually delivered; the founder must state per offering, see `cat` delivery fields below).

| Offering type | `entitlement` created | Delivery mechanism (adapter-style) | Revoke |
|---|---|---|---|
| SaaS subscription (monthly/quarterly/annual) | at first verified payment, same tx as `subscription` + cycle 1 | per-offering `delivery_method` (data): `manual_provision` (staff task, default), `link` (access URL on token page), `webhook` (outbound signed webhook via existing outbox/`int` topics to the product's own provisioning endpoint) | `sub` state `suspended`/`expired`/`revoked` -> entitlement `revoked` (event) |
| Lifetime / one-time licence | at verified payment; terms text required at publish | same | refund/chargeback within window -> revoked |
| Custom-priced product | via quotation path (section 12 svc) | same | per quotation terms |
| Service (one-time, project, retainer) | NOT an access entitlement: a `service_order` is created on first verified payment; retainer = subscription of kind `service_retainer` | delivery team task | pro-rata per setting (OD-09 policy), billing items closed |

Rules: entitlement rows are insert-only events plus a derived current state; provisioning is idempotent by `(sale_line_id, delivery_method)`; a failed provisioning webhook leaves the sale valid and raises a `subscription_review_item`/staff task (never silently loses access); outbound provisioning payloads carry no member or commission data; `sub_is_live()` is the single predicate used by entitlement checks, recurring-commission eligibility, MRR, dashboard KPI and CRM customer status (brief 6). Customer sees "My subscriptions" via token pages; no account (E-ADR-DPS-03).

---

## 11. Back-fill strategy for existing members and balances

### 11.1 Preserved by construction

| Item | Rule | Evidence |
|---|---|---|
| `participant`, `position`, `relationship`, `customer_servicing` | never updated or deleted by DPS migrations or jobs; no genealogy writes in back-fill | 0200:184-186, 0201:31-33 (audit/participants_referral.md) |
| `sales_order`, `order_line`, `order_event`, `result_line`, `journal_entry`, `posting`, payout rows | append-only; untouched | 0203, 0301:442, 0400:95-101 |
| Balances | remain sums of postings (`led_balance`); NO opening entries and NO balance migration for existing members | audit/ledger_payouts.md |
| Accounts, passwords, locale, sponsors, bank details | untouched | - |
| Existing members' access | never blocked from what they do today (`agreements.reacceptance_blocks` unset) | brief 9 |

### 11.2 What the back-fill run writes (new rows only)

| Run | Writes | Activation |
|---|---|---|
| `backfill.referral_code` | one DORMANT `referral_code` per active `can_sponsor` earner (random, non-enumerable; never `position_ref`, which is a global sequence `P-<base36>`, 0205:136-139 / 0200:37-38) | activates when the member accepts the current agreement version (member_terms + earnings disclosure + commission schedule) |
| `backfill.member_profile` | grandfathered `member_profile` for the same set | immediate, no behaviour change |
| (explicitly NOT done) | customers, orders, subscriptions, commission entries, history rows | entries exist only for new-offering sales after cutover |

Mechanics: `rol.backfill_run` is idempotent (unique `(run_kind, participant_id)`), resumable (cursor), audited, per-tenant loop, runs in bounded batches (audit-lock contention, section 8), dry-run mode reports counts only. Preconditions: backup taken and restore drill current (CG-13). After run: P1-P11 (section 12.3) re-asserted.

### 11.3 If the founder's real members/balances live elsewhere (OD-02, UNVERIFIED)

The repo is staging/synthetic (`deploy/README.md:44-45`). If foreign data exists: IMP/MIG into a DRAFT market; balances as ONE approved `migration_opening` entry with parallel run and second-person sign-off (0604/0605 precedent); IMP/MIG are never used on existing participants (`imp/forbidden-columns.ts`, `mig/migrations.ts:192 [line UNVERIFIED: file has 185 lines]` per audit). IMP refuses PII, so a legacy account-claim flow (mailbox proof, no auto-merge, staff-assisted merge case) is separate high-risk, COUNSEL-REQUIRED work scheduled in DPS-13 only if needed. Static-site catalogue seed (12 offerings): DRAFT names/descriptions/list prices only, never payout figures or claims (CG-07).

---

## 12. Migration approach and rollback

### 12.1 Rules

| Rule | Detail | Evidence |
|---|---|---|
| Numbering | 0900+ additive; bands: DPS-0 0900-0909, DPS-1 0910-0919, DPS-2 0920-0929, DPS-3 0930-0939, DPS-4 0940-0959, DPS-5 0960-0969, DPS-6 0970-0974, DPS-7 0975-0984, DPS-8 0985-0999, then 1000+ | brief; band free vs `MASTER_PROJECT_MEMORY.md:87` (V1 ends 0899), OD-20 to confirm with other planned work |
| Freeze | 0001-0705 byte-frozen; CI diff check permits additions only; CI lint rejects out-of-order numbers (the runner applies any unapplied file regardless of number, `migrate.ts:84-92`) | audit/database_core.md H5, H6 |
| Closed CHECK widening | DROP/ADD CHECK `NOT VALID` in one migration file and `VALIDATE CONSTRAINT` in a SEPARATE later file (0604 precedent for the pattern). The runner executes each file in one transaction, so putting both in one file keeps the ACCESS EXCLUSIVE lock from DROP/ADD through the VALIDATE scan of large append-only tables (`order_line`, `sales_order`, `posting`); the migration lint enforces the split. Widen only; never narrow | 0604:6-25; runner per-file transaction (`migrate.ts`, audit `database_core.md`) |
| "Latest definition wins" functions | redefine only by copying the newest body + diff test: journal origin/balanced (0605), `ledger_post` (0601), `payout_batch_guard` (0510), `payout_instruction_guard` (0407), bank_detail (0506), `notification_template` (0701), prv functions (0702), `case_file` guard (0606), `pack_rule_params_ok` (0700), `pay_payee_blockers` (0503) | audit/database_core.md H3 |
| Expand/contract | migration N compatible with image N-1; no drops/renames for two releases | E-ADR-DPS-19 |
| Review | reviewer != author on any migration touching a money table | brief 9 |
| Every new tenant table | RLS + portal policy + export-model + privacy-map entries in the same migration (tests fail otherwise) | section 3 |
| Seeds | no rate/threshold/window/fee rows; settings absent = feature refuses (`*_NOT_CONFIGURED`) | DEC-14 |
| Flags | all `rol.flags` default off; schema ships ahead of behaviour | brief 9 |

### 12.2 Backup and restore (deploy gap closed in DPS-0)

Today `deploy.sh` runs `migrate` on the live DB and on failure rolls back ONLY the api/web image tag (`deploy/deploy.sh:31-44`); no pgdata backup exists (`deploy/README.md:44-45`). Design: `deploy/backup.sh` (pg_dump) runs BEFORE migrate and aborts the deploy on failure; off-host copy (provider UNSET, OD-26); restore drill to a scratch DB by a reviewer other than the author; CI upgrade rehearsal (seed a 0705 DB -> apply 0900+ -> assert invariants). CORRECTION (verified): `resetTestDb` TRUNCATEs only `nmp_test`, `nmp_test_1..6` and `nmp_e2e` (`packages/db/src/testing.ts:7`, `TEST_DATABASE = /^nmp_(test(_[1-6])?|e2e)$/`); a different function, `resetSchemas` in `packages/db/src/migrate.ts:9,37-44`, drops the public and audit schemas of ANY database matching `^nmp_`. Production is named `nmp` in `docker-compose.yml:36,45`, so it matches neither, but real data must never sit in a database named `nmp_*`. Point-in-time recovery: restore is 'safe pre-traffic only' (12.4). Once real money has moved, a restore would rewind ledger rows while external bank/payout movements persist and ledger and bank diverge, so G2 and CG-13 additionally require continuous WAL archiving / PITR enabled, RPO/RTO approved (OD-26, UNSET today) and a documented post-restore reconciliation of ledger vs payout files vs bank statements. A restore after the first real payout is an INCIDENT, not a rollback.

### 12.3 Preservation invariants (asserted at upgrade rehearsal, back-fill and restore drill)

P1-P11 per the brief: participant/position/relationship/customer_servicing/user_account counts + hashes; ledger balance per payee; `result_line` + `journal_entry` hashes; order counts; audit chain verifies; replay of the last committed run byte-identical. Exact P1-P11 list lives in `08_ROADMAP_INCREMENTS_AND_QA_PLAN.md` (owner of the test plan); this doc only requires that they be asserted at those three points.

### 12.4 Rollback matrix

| Situation | Action | Why |
|---|---|---|
| Image bad, before traffic on new schema | image rollback (existing logic) | migration N compatible with image N-1 |
| Migration failed mid-way | per-file transaction rolls back (`migrate.ts` per-file tx, audit/database_core.md); fix forward | forward-only |
| Feature misbehaves after traffic | turn flag off (kill switch); fix forward | flags never gate ledger writes, webhooks, refunds, reversals |
| Schema defect after traffic | fix-forward migration; NO down migrations | no down migrations exist; money history append-only |
| Data corruption, pre-traffic only | restore from pre-migrate dump | only safe before new rows exist; after the first real payout a restore is an incident handled with PITR plus ledger/bank reconciliation (12.2) |
| Wrong commission / payment | reversal rows (new rows), `ord` events, adjustment origins; never UPDATE | X-24 |
| Policy change wrong | new plan version at next period boundary; committed periods are frozen | audit/plan_engine.md |

---

## 13. State machines

Notation: "actor" = who may trigger; "enforced by" = where the rule lives. "DB trigger" means a transition-validating trigger plus insert-only event table (pattern used by the existing plan-version trigger, 0300). All states/transitions below come from the design brief; numeric windows and thresholds are settings, UNSET.

### 13.1 Offering (`offering_publish`)

| From | To | Actor | Guard | Enforced by |
|---|---|---|---|---|
| draft | in_review | author (`offering.manage`) | preflight: volume row per plan x market written via `ord` writer (`product.manage` path), refund policy ref resolved, terms text (lifetime/licence), delivery owner (services), claim scan clean/acknowledged, price row present; membership/joining-fee offerings REFUSED | `cat` preflight function + DB constraint |
| in_review | published | publisher != author, step-up | content-hashed immutable `offering_version` written | trigger (author != publisher), `offering_version` A |
| in_review | draft | reviewer | reason | event |
| published | archived | `offering.publish` | blocks NEW sales; keeps history and live subscriptions; never delete | trigger |
| any | (new draft of a new version) | author | edit never mutates a published version | immutability |
| Plan/SKU | - | - | SKU immutable once created; price history effective-dated, never rewritten | A tables |

### 13.2 Checkout / payment (`checkout_payment`)

| From | To | Trigger | Guard |
|---|---|---|---|
| created | payment_pending | attempt opened | one open attempt |
| payment_pending | verified | webhook signature + window OK, provider re-query, exact amount/currency/reference | creates sale, entitlement, receipt idempotently |
| payment_pending | needs_review | mismatch, late success after expiry, out of order | no sale, no access |
| payment_pending | expired / failed | sweep / decline | retry = new attempt |
| needs_review | verified / failed | second-person resolution | audited |
| created | cancelled | customer/staff | before attempt succeeds |
| verified | terminal | - | no transition out; reversal via refund |

### 13.3 Sale hold and release (`sale_hold_release`)

| From | To | Trigger | Effect |
|---|---|---|---|
| verified | held | hold setting configured (unset REFUSES live sales) | `sale_event 'held'` only; NO `commission_entry` yet. The member-visible 'pending - waiting for refund period' state is a projection of `sale`/`sale_event` (05 section 7.1, E-ADR-DPS-09 as amended) |
| held | released | hold elapsed, no open itg hold, delivery accepted (services), matched statement line (manual_bank) | ONE transaction under the per-sale lock: stored `released_at`, `ord.receive()` with `fulfilled_at`, `sale_event 'released'`, entries created (5.1 step 9); a held order leaves the sale in `release_blocked` |
| held | refunded_in_window | payment refund (takes the same per-sale lock) | `sale_event` (entry never existed; 'cancelled - refunded before eligibility' is a projection); `ord` untouched |
| released | refunded / chargeback | `ord` events WITH lines | late queue; entry `reversed` |

### 13.4 Commission entry (`commission_entry_status`; founder's pending/approved/paid/reversed/cancelled)

| Status (event) | Meaning | Next | Trigger | Money effect |
|---|---|---|---|---|
| (pre-release: projection only) | sale recorded, eligibility hold running; shown from `sale`/`sale_event`, not from an entry row | entry created at release | release / refund | none |
| pending (awaiting_run) | released to `ord`, not yet in a calculated run | awaiting_approval, cancelled, reversed | run calculated and allocated | none |
| pending (awaiting_approval) | run calculated; amount visible as "recorded, awaiting approval, not payable" | approved, cancelled/reversed | run commit by someone other than preparer | none until commit |
| approved | run committed; obligation posted by `led_post_run` | paid, reversed | payout settlement | `payee_payable` credited (unchanged ledger path) |
| paid | payout settled (FIFO derived, disclosed) | reversed (after payout: receivable netting) | refund/chargeback post-release | clawback via late queue |
| reversed | post-release reversal | terminal | - | negative result line; `clawback_receivable` |
| cancelled | refunded or cancelled after release but before any run commits the entry (same-period reversal); a refund BEFORE release never creates an entry, it is a `sale_event` shown as 'cancelled - refunded before eligibility' in the projection | terminal | - | none |

All transitions are NEW insert-only `commission_entry_status` rows; `commission_entry` itself is set-once. A reversal's per-entry amount is the engine's per-line delta attributed to the reversed order line's entries (non-linear for tiered, ladder, cap, limit, pool and percent-of-measure rules), labelled 'indicative' at entry level; run-level and statement amounts stay authoritative (05 section 7.2). DB invariant: no entry without a paid order line (recruitment, registration, training, comp, migration, trial never create entries). Recurring entries additionally require the three-way gate (plan rule in force AND renewal-SKU volume row AND live paid subscription AND within `max_cycles`/`max_months`; unset = no recurring commission).

### 13.5 Subscription

| From | To | Trigger | Guard |
|---|---|---|---|
| pending | active | verified first payment | one tx with cycle 1, entitlement, order |
| active | past_due | cycle unpaid at due | injectable clock |
| past_due | active | paid in grace | grace setting UNSET |
| past_due | suspended | dunning exhausted | dunning steps UNSET |
| suspended | expired | recovery window end | window UNSET |
| active | cancel_requested | member/customer request | consumer duties COUNSEL-REQUIRED (CG-12) |
| cancel_requested | cancelled | `paid_through` reached | no `ord` cancelled event |
| active / past_due | revoked | refund/chargeback of the LATEST cycle | entitlement revoked; commission reversed. A chargeback arriving later on a NON-latest cycle reverses that cycle's entry and applies the configured subscription effect (state per policy, UNSET); test required (05 section 4.5) |
| expired/suspended | active | reactivation inside recovery window = continuation | no new first-sale commission |
| (lifetime/licence) | single cycle | - | no renewals |

Live predicate `sub_is_live()`: status active (or cancel_requested before paid_through) AND current cycle paid AND now < paid_through AND origin = paid AND no integrity hold. DB trigger enforces transitions; comp/migration origins never earn.

### 13.6 Quotation (`quotation_version`)

| From | To | Actor | Guard |
|---|---|---|---|
| draft | in_review | author | above configured amount (UNSET) requires second approver + step-up |
| in_review | approved | approver != author | audited |
| approved | sent | staff | e-mail with token; for member-referred inquiry, `Proposal Sent` lead stage set automatically |
| sent | accepted | customer | token page + e-mail OTP; terms immutable afterwards; referrer frozen at acceptance (`attribution_decision`); tampered price / double acceptance refused |
| sent | declined / expired / withdrawn | customer / job / staff | - |
| any | new version | author | revision = new `quotation_version` (A) |

### 13.7 Service order

| From | To | Trigger | Guard |
|---|---|---|---|
| created | in_progress | first verified payment (deposit/billing item) | each billing item = its own `chk` sale/order |
| in_progress | awaiting_customer | information requested | - |
| awaiting_customer | in_progress | customer replies | - |
| in_progress | milestone_review | milestone submitted | deliverables = allow-listed links |
| milestone_review | in_progress / completed | customer acceptance sets delivery-accepted time | commission credited on NET FEE only after delivery acceptance + refund window |
| any | on_hold / cancelled | staff | pro-rata per setting; billing items closed; a milestone refund reverses only that unit; no escrow |

### 13.8 Withdrawal request

| From | To | Actor | Guard |
|---|---|---|---|
| requested | confirmed | member via second channel | blocked in production until real mail/SMS transport exists (OD-19) |
| requested / confirmed | cancelled_by_member | member | before batching |
| confirmed | screening | staff | screener != later batch approver |
| screening | rejected / held | staff | reason codes; automatic itg holds (a `payout_hold` cannot be system placed) |
| screening | batched | staff | included in the single open batch via selection `$3` at FULL payable |
| batched | requested | batch cancelled/rejected or the line removed | event with reason code; the one-open-request rule is released; the member is notified |
| batched | instructed | existing payout flow | preparer/submitter/approver distinct (DB triggers untouched) |
| instructed | settled / returned | existing `payout_instruction` states | ledger events by existing functions |
| instructed | failed / cancelled | instruction failed or cancelled; or the pinned destination version was superseded after batching (`pay/instructions.ts:139-147` per audit: instruction fails, amount returns) | request -> `closed` with reason; member notified and may re-request (one-open-request rule released); tests for each path |
| returned | closed | returned payment case opened | payable restored; member may re-request after the case allows |
| requested / confirmed | expired | job | window UNSET |

Request creation guard: withdrawable = payable minus pending (unposted) instructions and blockers incl. `pending_reversal` (5.3, 5.4), under per-payee advisory lock; destination pinned to the post-cooling-off `bank_detail` version; held payee cannot request.

### 13.9 Lead pipeline

| Stage | To | Actor | Guard |
|---|---|---|---|
| New Lead | Contacted, Lost | owner member | forward/backward moves per setting `crm.pipeline_policy` (UNSET); every move = insert-only `lead_stage_event` |
| Contacted | Interested, New Lead, Lost | owner | - |
| Interested | Proposal Sent, Contacted, Lost | owner | - |
| Proposal Sent | Negotiation, Interested, Lost | owner, or SYSTEM when a quotation version is sent | - |
| Negotiation | Converted (system only), Proposal Sent, Lost | owner (not Converted) | - |
| Converted | terminal | SYSTEM ONLY from a verified paid order match (lead token, then e-mail/phone digest; ambiguity -> review case) | DB transition trigger refuses manual Converted; a lead never creates attribution, servicer or commission |
| Lost | New Lead (reopen) | owner | reason required to enter Lost |

### 13.10 Others needed by the design

| Machine | States | Key guard | Source |
|---|---|---|---|
| Refund | requested (by the CUSTOMER via the token-page refund-request action with e-mail OTP, UX-C01, or by staff on the customer's behalf) -> approved -> executed; rejected; exception | single staff up to configured amount, second approver above (unset refuses); amount-only or partial-amount refund of a released sale requires a commission-effect decision in the same `refund_decision` (5.3); outbox: `refund_decision(approved)` writes a durable 'emit ord event' task (idempotent `source_event_id` = refund id) in the same transaction, then the provider refund executes, then the event is emitted; a refused/rejected `ord` event moves the refund to a staff exception queue, never silently ignored; chargeback + refund collision: the second becomes a reconciliation case, not a second reversal; `manual_bank` 'executed' = evidence document + matching statement debit line | brief; review |
| Registration request | pending -> verified -> (registerMember) ; expired; blocked; held_duplicate | mailbox proof; `duplicate_matching` must be configured; one tx creates participant + position + sponsor edge + portal account + acceptances | brief |
| Integrity hold | open -> released; expired | placed by detector or staff; released by a different person with reason code (step-up for money holds); read by `pay_payee_blockers` and `cmn` eligibility | E-ADR-DPS-15 |
| Marketing asset version | draft -> in_review -> approved/rejected; approved -> withdrawn | author != reviewer by DB CHECK; restricted-term hit blocks approval until acknowledged with reason; withdraw immediate (step-up + reason) | brief |
| Market legal review | not_started -> brief_sent -> opinion_received -> counsel_confirmed; restricted | restricted-jurisdiction go-live and any non-direct commission kind require `counsel_confirmed` pack row; empty pack = incomplete; risk acceptance cannot substitute | E-ADR-DPS-16 |

---

## 14. Performance and scaling notes

All figures are UNMEASURED unless a source says otherwise; budgets are UNSET until measured and approved. Do not treat any number below as a commitment.

| Hotspot | Evidence | Risk | Mitigation / DPS-0 measurement |
|---|---|---|---|
| Audit chain: one tenant-wide advisory lock per audited insert | 0003:56 | One tenant = every sale, webhook, registration, renewal and job serialises on one lock | Load test concurrent audited writes before choosing batch sizes; batch jobs; keep high-volume non-audited facts in insert-only event tables rather than audit rows; decide DPS-6 budget from measurement |
| Ledger lock per market (`ledger_post`) and genealogy lock per tenant+kind | audit/database_core.md H8 (0404, 0201:132 per audit; not re-read) | Webhook/sign-up bursts | Commerce writes never touch the ledger (only run commit does); sign-up throughput measured against genealogy lock (DPS-6) |
| Late clawback = full replay of the original period per group | `comp/late.ts:175-186` per audit | Refunds arriving per sale at scale are expensive | DPS-0 spike (d) measures replay cost; group refunds per period; commerce-side refunds before release never reach the engine |
| Engine scale | 2M positions NOT met (OOM at 4 and 7 GB heaps); engine-only ceiling 1M positions at 4 GB heap and 1.5M at 7 GB, 2M OOM; end-to-end at 1M NOT run (`B-MKT/HANDOFF.md:7`); a 100k end-to-end figure is UNVERIFIED (not stated at the cited line) | Large network could break run window | Record as limit; net view uses rollups not engine; `net` performance tested at 100k directs / 1M positions (DPS-9) |
| Snapshot loads every position/relationship of the tenant | `comp/snapshot.ts:249-286` per audit | Bulk referral growth increases run time | Monitor run duration per period; no relationship copy into a new market without ADR |
| Dashboards today computed per request from committed periods | `rpt/dashboards.ts:192-199` per audit | Commerce dashboards over `sale`/`payment` | Derived fact tables ONLY if the 300 ms p95 intent is breached (measured); index design per report; every figure has definition + as-of |
| Web rendering | root layout `await connection()` forces dynamic rendering of every page (`app/layout.tsx:25` per audit) | Marketplace/public catalogue not cacheable | Public route group with per-route cache headers and snapshot reads; page budgets set after measurement; 150 KB statement budget already unmet (179.3 KB, audit/portal_notifications.md) |
| Rate limiter in-memory per process | `lib/web-security.ts:43` per audit | Breaks beyond one API node | Shared-store limiter in `pub` (Redis per brief). Verified: no Redis in `docker-compose.yml` or `config.ts` (grep); a Postgres-backed limiter is the zero-new-infra alternative; choice recorded in DPS-0 |
| Mail | `.eml` file drop (`lib/mailer.ts:18-30` per audit) | Verification mails, OTPs, reminders cannot leave | Real transport behind `sendMail` is a DPS-0/DPS-1 dependency (OD-19) |
| Unpartitioned `sales_order`/`order_line` | D-B2-18 per audit | Growth | Backup before touching; partitioning conflicts with the `UNIQUE(tenant_id,id)` composite-FK recipe (DATABASE.md:77-92 per audit); defer |
| `idempotency_key`, `outbox_event` no purge | audit/orders_ingestion.md | Table growth | retention job (section 8) |
| Media | disk adapter, Range streaming, in backup | Large downloads vs CSP (`img-src 'self' blob: data:`) | Video link-out only; per-route CSP for public pages (E-ADR-DPS-18) |
| pg-boss in same DB | 0008 per audit | Job load shares DB | Separate queues; monitor |
| Test runtime | 257 files in 481 s on Node 22 (audit/site_deploy_testing.md); `vitest.config.ts` runs one fork, no file parallelism, and the DB-name guard pins `nmp_test`/`nmp_test_1..6` | CI time grows with ~150 new tables' guard suites, sweeps, rehearsal, property tests | DPS-0 task 0a.12: set a PR CI time budget, shard across the six DB slots, split a fast PR tier from nightly; keep generated sweeps data-driven |

Tenant-size assumption: single tenant, single digit markets; "largest expected counts" for members, sales per day and renewals are NOT given by the founder (UNVERIFIED) and must be supplied before DPS-6 load tests.

---

## 15. Conflicts, open points and unresolved issues found while writing

| # | Item | Type | Action / owner |
|---|---|---|---|
| 1 | `provider_config.adapter` is constrained to `kind='payout'` and `('sandbox','bank_file_csv')` (0402:9-12), AND `provider_config_webhook_secret` (0402:13-14) forbids a sealed webhook secret on a non-commerce, non-sandbox row, AND `provider_config_guard` limits changes to `recorded` rows. The brief says "adapter CHECK widened additively"; that alone would not allow a payment adapter | VERIFIED correction | DPS-4: keep adapter selection and sealed secrets in `pmt` (default) or replace both constraints and re-diff the guard (E-ADR-DPS-08 note) |
| 2 | Brief names a Redis-backed shared limiter, but no Redis exists in `docker-compose.yml`/`config.ts` | VERIFIED gap | DPS-0 task 0b.3 defaults to a Postgres-backed limiter unless Redis is added to compose and the deploy docs; the decision is recorded |
| 3 | One open payout batch per (tenant, market) (0402:141) means request-queue timing is staff-driven; the "effortless withdrawal" UX is bounded by batch cadence | VERIFIED constraint | Founder expectation in `05`/`06`; per-request batches need a separate ADR |
| 4 | Entitlement/delivery method per product (how a customer actually gets access to each SaaS) is not specified anywhere | UNVERIFIED | Founder to state per offering; section 10 default = `manual_provision` |
| 5 | Existing CI wording tests (`wallet`, TS-53, dashboards `FORBIDDEN_FIELDS`, `comp/portal.test.ts:63`) will fail on new UI wording | CONFLICT | E-ADR-DPS-07 BEFORE any UI increment; scoped allow-lists, not deletion |
| 6 | Expected volumes (members, sales/day, renewals) not provided | UNVERIFIED | Needed for load budgets (DPS-6) |
| 7 | Whether real members/balances exist outside the repo | UNVERIFIED (OD-02) | Founder; changes DPS-13 scope |
| 8 | Bangladesh: no code gate exists today; DEC-20/X-20 is policy only (audit/compliance_bangladesh.md) | COUNSEL-REQUIRED | DPS-3 DB gate; market stays draft; counsel brief at G0 |
| 9 | Exact table counts and the P1-P11 list are not fixed here | UNVERIFIED | Fixed when migrations are written / in `08` |
| 10 | Several security fixes are recorded but not re-reviewed (TK-B6-20) | open | CG-14 before real money |
| 11 | Source prefix `connector:` carries store semantics in `ord` (refund clipping, hash without `occurred_at`, no health entry) | VERIFIED (final review) | Spike (f) in DPS-0; default `api:platform_dps`; E-ADR-DPS-11 (5.2) |
| 12 | `cat` -> `ord` volume writer seam does not exist; `setVolumes` refuses back-dated rows | VERIFIED (final review) | DPS-2 scope (2.2) |
| 13 | Refund of customer money is not atomically tied to a commission effect; refund-after-commit window lets reversed money be withdrawn | DESIGN GAP (final review) | Rules in 5.3; tests R-7b and J6 negative |
| 14 | Allocation timing and entry creation timing were stated two ways | RESOLVED (final review) | 5.1 steps 10 and 12; 13.3/13.4 |
| 15 | `pack_rule` rows are migration/owner-written only | VERIFIED | Refund/cooling-off rule rows are not admin-editable; tenant values live in settings and `agreement_version` (3.1) |
| 16 | `cat` publishes `pricing_model` values (subscription, retainer, project, quotation) that the pilot cannot fulfil | DESIGN GAP (final review) | Sellable-model rule in 05 section 2.2 and DPS-4 negative test |

## 16. Cross-reference

| Topic | Where the detail lives |
|---|---|
| Field-level commerce, subscription, commission policy, wallet rules | `05_COMMERCE_SUBSCRIPTION_AND_COMMISSION_SPEC.md` |
| Screens, nav, onboarding, mobile rules, Bengali | `06_UX_IA_ONBOARDING_AND_MOBILE.md` |
| Integrity controls, claims, disclosures, Bangladesh position, counsel brief | `07_COMPLIANCE_INTEGRITY_AND_DISCLOSURES.md` |
| DPS-0..DPS-14 scope (with slices), exit criteria, gates G0-G3, test plan, P1-P11 | `08_ROADMAP_INCREMENTS_AND_QA_PLAN.md` |
| OD-01..OD-37 plus the OD-X series (formally adopted, `09` section 2.2) and PROPOSED DEFAULTS | `09_OPEN_DECISIONS_AND_DEFAULTS.md` |
| X/DEC conflicts and ADR texts (E-ADR-DPS-01..21) | `02_BUSINESS_MODEL_AND_ADR_CONFLICTS.md` |
| Existing platform facts | `01_PLATFORM_AUDIT.md`, `audit/*.md` |
