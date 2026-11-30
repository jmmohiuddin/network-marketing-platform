# 03 Business model, commissions and compliance

Date: 2026-11-30. Branch: claude/great-maxwell-qfh04p. Status: Draft for founder review. Requirements source: `engineering/transformation/MASTER_PROMPT.md` (cited as §n). Architecture source: `engineering/transformation/04_ARCHITECTURE_AND_DATA_MODEL.md` (cited as 04 §n, chosen option "S").

Purpose. This document fixes the money rules of the Digital Network Product & Services ecosystem so that product, engineering, finance and counsel can review them before any code is written: what is sold (product versus service, offerings, plans, prices), how value and money move from customer to member, which commission policy types exist and what each one needs configured, how a commission is born, held, approved, paid, reversed or cancelled, what protects the company against abuse, what may and may not be said about earnings, how customer refunds are configured, and which legal points the repository already documents versus which still need counsel. It contains no legal text, no shipped rate or threshold (DEC-14, X-11), and no claim that any figure is lawful. Every number in a worked example is a fictional round number used to explain arithmetic.

Sibling documents (referenced by name, not duplicated): `01_PLATFORM_AUDIT`, `02_GAP_ANALYSIS_AND_REQUIREMENT_COVERAGE`, `03_BUSINESS_MODEL_COMMISSIONS_AND_COMPLIANCE` (this file), `04_ARCHITECTURE_AND_DATA_MODEL`, `05_UX_AND_INFORMATION_ARCHITECTURE`, `06_ROADMAP_TEST_STRATEGY_AND_ROLLOUT`, `07_OPEN_DECISIONS_AND_CONFLICTS`. Where this file proposes a change to 04, it is listed in section 14 for 07 to record.

Contents: 1 Ground rules and where a value lives; 2 Product and service taxonomy, offering, plan and price model; 3 Member value chain, service path before a sale (3.2a), rails (3.3a) and member financial view with the one label set (3.5); 4 Commission policy catalogue (4.10 Bangladesh profile); 5 Commission lifecycle; 6 Worked numeric examples (illustrative); 7 Integrity controls (7.3 name mapping onto 04 section 12.1; 7.1a native compliance facts); 8 Earnings disclosure and claims rules; 9 Customer refund policy object; 10 Bangladesh and other-market compliance checklist (go-live gates GL-01..GL-13); 11 Documents counsel must produce (heading outlines in Appendix A); 12 Business rules missing from the founder's brief; 13 Verification hooks H1-H23 for 06; 14 Hand-offs to 02, 04, 05, 06, 07 (14.3 brief items checked); Appendix A outline headings for counsel.

## 0 Conventions

| Label | Meaning |
|---|---|
| PROPOSED DEFAULT (configurable) | A business or financial proposal. It ships only as a documented fixture or a tenant-entered setting with no value in code or migrations (DEC-14, X-11; A11 CF-18). "Default" below usually means a mode (off, unset, blocked until set), not a number. |
| NEEDS COUNSEL | A legal, tax or regulatory point not established by a repo document. All repo legal content is screening grade, secondary sources, single-AI authorship, no counsel or tax adviser engaged (FD-07, A11 section 1). |
| UNVERIFIED | Not confirmed in the repo by me or by an audit note. |
| ILLUSTRATIVE | A fictional number used in a worked example (section 6). Never a shipped default, never UI copy. |
| PROPOSED OBJECT | Any table, view, package, setting, route or permission named in this file without an existing repo path or line is a proposal taken from `04_ARCHITECTURE_AND_DATA_MODEL` and does not exist today. Examples: `packages/commerce` (a new package proposed in 04 section 5.1; `packages/` holds only compliance, db, engine, spike), `commission_status_v`, `sale`, `sale_commission`, `sale_flag`, `payout_request`, `cat.*`, the `commerce.*` settings. Objects given with a path or line were read or grepped on 2026-11-30. |
| H1..H23, GL-01..GL-13 | This file's own identifiers: H = verification hooks (section 13), GL = go-live gates (section 10.3). They are deliberately not V and G: 04 section 2 uses V1-V17 for its verification log (cited here as "04 V7") and 02 uses G1-G15 for gaps. |

Evidence keys: A01..A12 = `engineering/transformation/audit/01..12_*.md` (key in `01_PLATFORM_AUDIT.md` Appendix C). DOQ = `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md` (X-01..X-24, DEC-nn, AQ-nn, Q-nn, OQ-nn). PRD-04 = `product-documentation/02-prd/04_BUSINESS_RULES.md` (BR-nnn). MPM = `engineering/MASTER_PROJECT_MEMORY.md`. Paths under `apps/api/src/modules/` are shortened to `m/`; `lib/` means `apps/api/src/lib/`. PD-04 = `product-documentation/01-product-definition/04_MARKET_PACKS_INDIA_BANGLADESH.md`; R51, R70, R72, R75, R78 = `RESEARCH/51_LEGAL_AND_REGULATORY_RESEARCH.md` and `research-completion/70_*, 72_*, 75_*, 78_*` (all screening grade); MONEY = `engineering/context/MONEY.md`. OD-nn = open decisions raised by audit 11 (A11 section 7.3: OD-01 whether the brief amends the PRD refusals, OD-02 operator as tenant or own system, OD-03 single-level only for Bangladesh). They are the audit's questions and proposals, not decisions or rules in any repo document; each use below also cites the repo basis separately. "04 Vn" = 04 section 2 verification-log item; D-nn = 04 section 14 decision (D-01..D-16); N-nn = section 14.1 of this file; C-nn = section 10.4; A02 line numbers refer to `audit/02_engine_and_compliance_packages.md`.

Re-verified for this file (grep or read, 2026-11-30): migrations end at 0705 (`packages/db/migrations/0705_bmkt_ledger_withheld_tenant.sql`); `renewal_failed` refused at `m/ord/event-ingest.ts:140-141`; `plan_version.crediting_event IN ('paid','fulfilled')` at `0300_b3_plans.sql:65`; `guardrail_rule` table `0101_b1_launch.sql:136` with `basis_status IN (screening, primary_read, counsel_confirmed)`; guardrail predicates `enrolment_only_pay`, `starter_kit_volume` at `m/cpl/guardrail-checks.ts:115-116`; participant signal kinds `identity_ref, payment_fingerprint, address, device_id` at `m/par/schemas.ts:7`; agreement acceptance enforced at enrolment only "where the market requires it" (`m/par/agreements.ts` `assertEnrolmentAcceptance`); the engine snapshot passes tax as `0n` so the engine source `amount_ex_tax` equals `amount` (`m/comp/snapshot.ts:211-212`); a market with no matching withholding rule does not refuse a run: the payee gets warning `NO_WITHHOLDING_RULE` and no tax line, and `TAX_RULES_INVALID` (SQLSTATE TX001) fires only for `TAX_RULE_AMBIGUOUS` (more than one rule matches a payee) or `TAX_YEAR_NOT_DEFINED` (a threshold rule without a tax year) (`packages/db/migrations/0701_bmkt_tax.sql:205,215`; `m/comp/snapshot.ts:321-335`; `m/comp/withholding.test.ts:166-188`); "wallet" banned in `apps/web/src` non-test files (`apps/web/src/refused-content.test.ts`); portal copy regex `/project|potential|could earn|estimate|target|streak|leaderboard|rank(ed)? among|wallet/i` (`apps/web/src/features/portal/team-rank.test.tsx:160`; the same regex plus `top earner` at `apps/web/src/features/overview/overview.test.tsx:168`).

---

## 1 Ground rules and where a value lives

### 1.1 Rules this document inherits (not re-argued here)

| Rule | Source | Consequence for money rules |
|---|---|---|
| No numeric rate, threshold or window ships in code, migrations or settings defaults | DEC-14, X-11, MONEY I-14, E-ADR-11 (A11 2.2, 2.4) | Every value below is tenant data. An unset value makes the action that needs it fail 422 `SETTING_NOT_CONFIGURED` (pattern: `m/pay/selection.ts` `marketPolicy`). Examples are labelled ILLUSTRATIVE. |
| Preparer is never approver, for money and rules | X-23, BR-ADJ-02, BR-PAY-02 | Price plans, policy versions, refunds, flag decisions, payouts, commits all need a second person (04 section 10). Nothing is approved by automation. |
| Nothing is overwritten; statuses are derived | X-24, MONEY I-15 | Pending/Approved/Paid/Reversed/Cancelled are derived by view `commission_status_v` (04 section 5.2), never stored as a column that is updated. |
| No wallet, stored value, held funds, escrow, interest, top-up, transfer | X-03, DEC-03 (Provisional, counsel Q-2), K-7, BR-LED-03 | Screen name "Earnings & payouts"; figures are derived from the obligations ledger (04 section 8). |
| No income projection, earnings calculator, recruit leaderboard; earnings shown only from real payouts | X-01, X-02, BR-HON-01, BR-HON-02 | Section 8. Worked examples in section 6 are internal documentation only. |
| Never debit a payee's bank | X-04, BR-REV-09 | Refund after payout becomes a receivable netted against future earnings (section 5.4). |
| Never modify tree structure to implement a pay rule | X-06, BR-GEN-07 | Team commissions are calculated on the existing sponsor tree; no re-parenting for pay. |
| Platform never holds, moves or stores customer funds or card data | TR-CON-01, ADR-09 (A07 3.10; 04 section 9.1) | Customer revenue goes to the company's own merchant account and is outside the ledger; the ledger holds commission obligations only. |
| Recurring commission never indefinite and always tied to an eligible subscription | §7 | Structural, not optional: `max_paid_cycles` is mandatory when recurring is on (04 section 7.2); this file proposes the time cap `max_months` as mandatory too (4.5, BM-04, N-02). |

### 1.2 Four places a value can live (do not mix them)

| Layer | Holds | Change process | Examples (all tenant data) |
|---|---|---|---|
| A. Plan version rules | Rates, levels, generations, ranks, caps, pools, reversal policy per bonus | Plan lifecycle: draft, submit, approve (`plan.approve`, step-up), schedule (`plan.activate`, step-up), effective at a period boundary, simulation on a full period, goldens, optional notice (`plan.activation_notice_days`), optional market filing (A06 3.1). Three people, hash-pinned. | Direct rate, level rates, rank thresholds, bonus amounts, commission budget cap |
| B. Offering policy version | Which volume family a price plan pays on, commissionable or not, first-sale basis, recurring on/off and cycle cap, refund-hold days, campaign volume window, eligibility to sell (04 section 7.2 no longer carries an own-purchase flag: removed per N-12, provisional until D-T-10; 4.1) | Immutable, content-hashed, approved by a second person (`policy.approve`), new version per change (04 sections 4.2, 7.2) | `family`, `recurring.max_paid_cycles`, `refund_hold_days` |
| C. Tenant settings | Operating windows and switches with no default | Versioned settings with approval (`ten/settings.ts`); proposed new keys marked "(new, PROPOSED)" | `payouts.market_policy.minimum_payout_minor`, `payouts.bank_detail_cooling_off_hours`, `commerce.member_pending_display`, `commerce.dunning_policy` |
| D. Market pack rule | Per-market guardrail, tax, filing and form values with basis status | Migration-written immutable rows (`pack_rule` 0700, `guardrail_rule` 0101, `tax_rule` 0101); a pack cannot activate for a live tenant until values are confirmed (E-ADR-15) | Bangladesh withholding, guardrail rows (none ship today) |

"Admins add offerings without developers" (§3) therefore means: a new offering on an existing family needs a catalogue publish with approval only; a new rate structure needs a new plan version (04 section 7.1). This is a deliberate trade for replay safety (A06 7.2, option A recommended; option C "mutable policy table" rejected).

Where the "no developer" boundary falls (§3; 04 section 7.1, D-12; A02 9.3 risk 1; 04 V10):

| Change | Who does it | Path | Latency |
|---|---|---|---|
| New offering, content change, or new price on an existing family | Admin only: `catalogue.manage` drafts, `catalogue.publish` and `policy.approve` by a different person (04 section 10.2) | Catalogue publish with approval; no plan release | On approval, or the price plan's `valid_from` |
| New offering category | Admin only: an `offering_category` row (`catalogue.manage`); 04 defines no approval object for category rows (a founder choice) | Row insert | Immediate |
| New price plan or billing choice for an existing offering | Admin plus second approver (`price.manage`, `policy.approve`; `approval_id` NOT NULL, 04 section 4.2) | New insert-only `price_plan` and `offering_policy_version` rows | On approval; running subscribers keep their price until they change plan (BM-06) |
| New commission rate or rate structure (new family, levels, ranks, caps) built from existing rule kinds | Admin, three-person plan lifecycle (layer A); counsel review where the market pack requires | New plan version, simulation, goldens, optional notice, period boundary | Next period boundary after approval; a weekly calendar shortens the wait (04 section 16) |
| Campaign window on a pre-provisioned extra family | Admin: policy version, with `cat` writing the volume rows | 4.8 option 1 | The window start day, within the limits in 4.8 |
| Campaign that needs a rule the active plan lacks | Admin plus new plan version | 4.8 option 2 | Next period boundary |
| New commission rule kind (a new engine primitive), for example a per-order flat fee or a first-order referral bonus (4.3) | Developer: engine code, `plan.ts` schema, `plan_rule.kind` CHECK migration, goldens, `ENGINE_VERSION` bump; old versions stay replayable (A02 9.3 risk 1) | Code release plus migration | Release cycle |
| New value in a closed list (`delivery_mode` code list in code, `sale_flag.indicator`, signal kinds `m/par/schemas.ts:7`, `order_event.type`) | Developer plus additive migration where the list has a CHECK (04 V10) | Code release | Release cycle |
| New market (country, currency) | Counsel and tax adviser work packages; market, calendar, plan and immutable pack rows by migration; launch checklist (A05 9 item 7; section 10) | Migration plus approvals | Weeks to months; NEEDS COUNSEL |

### 1.3 Facts about the existing money path that bound every rule below

| Fact | Evidence |
|---|---|
| Commission exists only as `result_line` rows of a period run that a second person committed; one balanced journal entry `run:<run_id>` per run | `m/comp/commit.ts` `applyCommit` calls `led_post_run` (`0404_b4_functions.sql:113`); A06 3.2-3.3; A07 3.2 |
| Calendars are weekly or monthly only | `0100_b1_structure.sql:46` (04 V8) |
| Crediting event is paid or fulfilled, one per plan version and market; "end of cooling-off" is documented (D-R1) but not storable | `0300_b3_plans.sql:65`; A05 3.6 |
| One order has one attributed position (set once); the engine pays that position and its ancestors in the trees | `m/ord/attribution.ts`; BR-ATT-02; A06 3.3 point 4 |
| `pay.retail_margin` pays a rate on a `volume.personal` measure restricted to end-customer orders; `pay.flat` pays an amount every period to each eligible earner; `pay.one_time` pays once per position ever | `packages/engine/src/types.ts` BonusRule, MeasureRule |
| An order's per-unit volumes are frozen at ingestion from `product_volume_map` at the crediting time; unknown SKU holds the order; a zero-volume row is the supported way to carry a non-commissionable order | A05 3.2 step 6; 04 section 4.2 (SKU variants `:nc`) |
| The commission base must be a named volume set by catalogue, not engine `amount_ex_tax` | `m/comp/snapshot.ts:211-212` (tax passed as 0n) |
| Refunds, returns, chargebacks, cancellations reverse volume per line; after commit they become late items and clawback origins in the next run; shortfall after clawback becomes a receivable | A05 3.5; A06 3.4; A02 3.4 |
| Payout is one signed amount per payee per batch (the full payable); one open batch per market | `m/pay/selection.ts` `split`; `payout_batch_one_open`, `0402_b4_payouts.sql:141`; A07 3.3 |

---

## 2 Product and service taxonomy, offering, plan and price model

### 2.1 Taxonomy

Two top-level kinds, as in §3. The kind decides defaults for delivery, billing and commission; category names are tenant data (an `offering_category` row), never code.

| Dimension | Digital product (kind `product`) | Digital service (kind `service`) |
|---|---|---|
| What is sold | Access or a licence to software or content that the company already operates | Work performed for a customer (campaign management, build, retainer) |
| `delivery_mode` (04 section 4.2 code list) | `access` (SaaS, LMS seat, subscription software), `license` (one-time or lifetime licence) | `project` (fixed deliverable), `retainer` (ongoing) |
| Typical billing models (section 2.3) | monthly, quarterly, annual subscription; lifetime; one-time licence; custom pricing | one-time; monthly retainer; project-based (milestones); custom quotation; recurring service package |
| Price known before purchase? | Yes (catalogue price) | Often no (quote), sometimes yes (fixed package) |
| Fulfilment evidence | Access granted by the company's own system; the platform records `fulfilment_event` (`requested`, `provisioned`, `revoked`, `failed`) and emits `sale.recorded`, `subscription.*` topics; native provisioning and licence keys are out of scope (04 sections 4.9, 15; decision D-16 / 07 D-T-21 is OPEN, `fulfilment_event` is T2). It never feeds crediting, volume or commission (BM-42) | Milestone accepted or invoice paid; delivery team assigned as data (`service_assignment`, one assignee per quote or sale; 04 sections 3.1, 4.8); no commission effect (BM-21) |
| Cancellation and refund character | Access can be revoked; digital-goods consumer rules NEEDS COUNSEL | Work already done may not be refundable; scope disputes; NEEDS COUNSEL |
| Default commission mode (PROPOSED DEFAULT (configurable)) | Direct sale, plus recurring per cycle only where policy turns it on | Direct sale on each paid milestone or invoice; recurring only for a `retainer` or `recurring` plan through an explicit policy with a cap (BM-03) |

Founder's ten §1 offering lines map as data, not code (all rows are `offering_category` or `offering` rows entered by staff; none ship):

| §1 line | kind | Likely delivery_mode and billing model |
|---|---|---|
| 1 Digital products | product | license, one_time or lifetime |
| 2 Subscription software (SaaS) | product | access, recurring |
| 3 EdTech products | product | access or license; recurring or one_time |
| 4 Digital marketing services | service | retainer or project; quote or milestone |
| 5 Social media management | service | retainer; recurring |
| 6 Facebook, Google and other ad-campaign management | service | retainer; recurring (ad spend and other pass-through media budget are not part of the offering price, BM-41) |
| 7 Website development | service | project; milestone or quote |
| 8 Software development | service | project; milestone or quote |
| 9 Business automation | service | project or retainer |
| 10 Future products and services | either | new category row; new family only if the rate structure differs (section 1.2) |

Member-visible wording. The code value `project` (`delivery_mode`) and the founder's pricing-type name "Project-based" are internal. The portal copy regex (`apps/web/src/features/portal/team-rank.test.tsx:160`; the same regex at `apps/web/src/features/overview/overview.test.tsx:168`) runs over SC-37, SC-18, SC-19, SC-20, SC-21 and, per its own comment, every English and German i18n catalogue entry (`team-rank.test.tsx:193`). It matches "project" and "target", so a member-facing label containing either word fails CI. PROPOSED labels: "fixed deliverable" or "milestone-based" for `project` and `milestone` plans, "monthly service" for `retainer`. Changing the regex needs a recorded decision (E-ADR-16, section 8.4).

### 2.2 Object model (from 04 section 4.2; no new tables here)

```
offering_category (kind product/service)
  offering (slug, kind, category, delivery_mode)
    offering_version (insert-only content: name, summary, description, features, benefits, faq,
                      eligibility, media, demo_url, testimonials with consent reference, content_hash)
    offering_publication (published / unpublished / archived; approval_id required for published)
    price_plan (market, code, billing_model, interval, trial_days, amount_minor, currency,
                tax_inclusive, sku, family, valid_from/valid_to, approval_id; insert-only)
      offering_policy_version (immutable content: family, commissionable, volume_per_unit, first_sale,
                               recurring, refund_hold_days, [no own-purchase flag: removed in 04 per N-12], campaign, eligibility;
                               content_hash, approval_id)
```

§4 offering fields and where they are stored:

| §4 field | Stored in | Notes |
|---|---|---|
| name, category, description, images, features, benefits, FAQ | `offering_version` / `offering_category` | Images are same-origin assets (scoped UI exception D-05). Copy must pass the claims rules of section 8 before publish. |
| pricing, subscription plans | `price_plan` (many per offering) | One row per market and billing choice; effective-dated, insert-only, approved. |
| sales commission | Not on the offering. Rate in the plan version (layer A); eligibility and recurrence in `offering_policy_version` (layer B) | Public pages show no commission figures by default (section 8.3). |
| eligibility requirements | `offering_version.eligibility` (participant type codes, agreement version, optional course completion) | Evaluated server side by `cat.eligibleOfferings(participant)`. A course requirement can only be enforced once `lrn` `course_completion` exists (04 section 4.8, T9, independent of T2-T8); until then eligibility rests on participant type and agreement acceptance (BM-10). Completion is a "completion record", never a certificate (L9; D-T-27) |
| sales materials, demo, testimonials | `res` assets (T9), `demo_url` (https only), testimonials with consent reference | Testimonials must be real and consented, or carry a visible sample notice (A10 9.1 rule 8). |
| purchase or inquiry button | Derived: `quote` billing model shows inquiry, others show checkout | |

### 2.3 Pricing types (§3) as `price_plan` configurations

`billing_model` values: `one_time`, `recurring`, `lifetime`, `retainer`, `milestone`, `quote`; `interval_unit` day/week/month/year (04 section 4.2). Quarterly is `month` x 3; annual is `year` x 1 (or `month` x 12; PROPOSED DEFAULT (configurable): use `year`).

| §3 pricing type | kind | `billing_model` and interval | `amount_minor` | Sale `kind` (04 section 4.5) | Commission-eligible events | Special rules |
|---|---|---|---|---|---|---|
| Monthly subscription | product | `recurring`, month x 1 | fixed | first, then renewal per cycle | First charge; each renewal only if policy recurring is on and cycle within cap | Section 5.5 |
| Quarterly subscription | product | `recurring`, month x 3 | fixed | first, renewal | same | Cap counts cycles, not months (rule BM-04 asks for a time cap too) |
| Annual subscription | product | `recurring`, year x 1 | fixed | first, renewal | same | A 12-cycle cap on an annual plan is 12 years; a time cap is needed (BM-04) |
| Lifetime purchase | product | `lifetime` | fixed | one_time | One sale, one commission; no recurring | Copy must never say "lifetime commission" or "residual" (A10 9.1 rule 9). Entitlement duration is a company promise: NEEDS COUNSEL on what "lifetime" may mean in the terms. |
| One-time licence | product | `one_time` | fixed | one_time | One sale | Licence term and renewal fees are separate price plans. |
| Custom pricing (product) | product | `quote` | null | milestone or one_time per accepted quote | Each paid invoice | Inquiry first; staff create the quote (T7). |
| One-time service | service | `one_time` | fixed | one_time | One sale | |
| Monthly retainer | service | `retainer`, month x 1 | fixed. A quoted retainer is a `quote` plan whose accepted quote creates the invoices: `amount_minor` is null only for `quote` (04 section 4.2) | renewal per month | Per paid month only through an explicit recurring policy with both caps (BM-03, 4.5; conditions E1-E9) | Retainer scope lives in the quote; non-payment pauses delivery (company rule, BM-21). |
| Project-based | service | `milestone` | per milestone | milestone | Each paid milestone invoice is its own order (BR-ORD-04) | Unpaid milestone = no sale, no commission. Member-visible label avoids "project" (wording note under 2.1) |
| Custom quotation (service) | service | `quote` | null until accepted | milestone or one_time | Each paid invoice | Quote validity and revision rules: BM-22 |
| Recurring service package | service | `recurring` (catalogue-priced package that renews) | fixed | first, renewal | as subscription | Distinct from retainer only in that price and scope are fixed in the catalogue (PROPOSED reading; 04 does not separate the two beyond `billing_model`: UNVERIFIED) |

Price object rules (all PROPOSED DEFAULT (configurable) unless cited):

| Rule | Detail |
|---|---|
| One market per currency | Order currency must equal market currency (`CURRENCY_MISMATCH`, A05 3.2 step 5); a multi-currency catalogue needs one market, plan, calendar and launch checklist per currency (A05 9 item 7). |
| Price change | New `price_plan` row with `valid_from`; never an edit. Sales pin the plan and policy version at checkout. Whether existing subscribers keep their price until a plan change or move at next renewal is a missing rule (BM-06). |
| Tax | `tax_inclusive` flag; commission base is net of tax (BM-01). Tax rules for digital goods and services: NEEDS COUNSEL (no repo research, A11 BD-22). |
| Discounts and coupons | No discount object exists in 04 or ORD (ORD takes the charged amount). Treatment is a missing rule (BM-11). |
| Trial | `trial_days` on the plan; no charge, no commissionable sale; conversion charge is the first sale (BM-07). |
| Commission-bearing volume | Written only by `cat` inside an approved publish (04 V3: raw `POST /v1/product-volumes` needs only `product.manage`, so it must be two-person controlled or removed for the company tenant, decision D-06). |

---

## 3 Member value chain

### 3.1 Parties

| Party | System mapping | Earns? | Logs in? |
|---|---|---|---|
| Company | One tenant of its own platform; obligations ledger records what it owes members; revenue stays on its own merchant account | n/a | Staff realm |
| Member (distributor) | `participant` of a tenant-defined `can_earn` type with one position (sponsor tree) and a portal account | Yes, per policy | Portal realm |
| Customer (buyer) | Credential-less `participant` of an end-customer type; status page by hashed expiring token | No | No (until T11) |
| Selling member | The attributed position on the order (link owner or servicer by `orders.attribution_precedence`) | Direct commission | |
| Referring member | Sponsor of the selling member in the sponsor tree (not a second attribution; BR-ATT-02) | Referral and team commission where the market allows | |
| Prospect | Inquirer, not a participant; sealed contact with retention job | No | No |

"Selling member" and "referring member" in §7 resolve as: seller = ORD attributed position (frozen on `sale.link_position_id` and `attributed_position_id`), referrer = sponsor of that position at paid time (frozen on `sale.sponsor_position_id`) (04 sections 4.5, 11.3).

### 3.2 Chain from discovery to renewal (§4, §6, §18 journeys 1-4)

| # | Step | Actor | System object created | Money moves? | Who sees it |
|---|---|---|---|---|---|
| 1 | Member joins (invite link, T5a with links OFF, counsel-gated; public join ships OFF, BM-38) | Prospect | `join_application`, participant, position, agreement acceptance | No (joining is free; BR-GRD-02 unbuilt, section 7) | Member |
| 2 | Member learns and selects an offering | Member | `lesson_progress`, eligibility check | No | Member |
| 3 | Member shares a sale link | Member | `referral_link` (random code, kind `sale`) | No | Member |
| 4 | Customer opens the page | Visitor | `referral_click_daily` counter, signed cookie | No | Member sees click counts only as indicative |
| 5 | Customer compares plans, starts checkout | Visitor | `checkout_session` pinned to price plan and policy version; `attribution_capture` frozen | No | Staff |
| 6 | Customer pays on the company's provider account (or staff record a manual transfer with evidence and second approval) | Customer | `payment`, `payment_event` (verified, de-duplicated) | Yes, customer to company; platform never holds it | Staff; customer via token page |
| 7 | One transaction on success: customer participant, `sale`, policy read, SKU chosen (`<sku>` or `<sku>:nc`), `ord.receive()` | System | `sale` (reference `S-` + 12 base32), `sales_order`, `order_line` | No | Member sees the sale facts (own sales only, masked customer contact) |
| 8 | Estimate for linear rules, if the tenant switched member display on | System | `sale_commission` kind `estimate` | No | Staff always; member only if `commerce.member_pending_display` (default off; what the member sees when it is off: 5.1a) |
| 9 | Period cut-off, run, review, second-person commit | Staff | `run`, `result_line`, one journal entry `run:<id>` | Obligation recorded | Member sees statement after commit |
| 10 | Per-order final records | System job | `sale_commission` kind `final`, `sale_reconciliation` | No | Member |
| 11 | Member requests payout (signal, no amount) | Member | `payout_request` | No | Staff queue |
| 12 | Batch prepared, approved by a different person with step-up, signed, dispatched, reconciled | Staff | `payout_batch`, `payout_instruction`, postings `:instructed`, `:settled` | Company pays member from its own provider account | Member sees state |
| 13 | Renewal due, reminder, charge, or failure and dunning | System | `subscription_event`, new `payment` and `sale` per cycle | Customer to company | Member sees whether the customer's subscription is active |
| 14 | Refund or chargeback | Staff, provider | `refund_request`, `refund_event`, ORD event | Company refunds customer; commission reversed by clawback | Member sees reversal row |

### 3.2a Service path before any sale exists (§4 quotation requests and order tracking, §13 quotations, §18 Journey 3)

Steps 3-8 of the table in 3.2 assume a catalogue price. A quoted service has no sale until the customer pays, so the chain starts earlier. Objects are from 04 sections 4.3, 4.6, 4.8 (T7); none exists today (PROPOSED OBJECT).

| # | Step | Actor | Object | Commission or money effect |
|---|---|---|---|---|
| 1 | Visitor opens a member's service link and submits an inquiry | Visitor | `inquiry`, `attribution_capture` (`inquiry_id`); contact sealed; the inquirer is not a participant | None. Retention of the sealed contact: `commerce.inquiry_retention_days` (BM-34) |
| 2 | Staff contact the inquirer and write a quote with milestones; expiry date mandatory | Staff | `quote`, `quote_milestone` (insert-only versions), `quote_event` `quoted`; attribution copied from the inquiry | None (BM-22) |
| 3 | Staff issue a quote link | Staff | `order_access_token.quote_id`, scopes `quote_view`, `quote_accept`, expiry no later than the quote's | None |
| 4 | Customer opens the quote link | Customer | `GET /v1/public/quotes/:token` | None |
| 5 | Customer accepts the named quote version (refused 409 if a newer version exists) | Customer | `quote_event` `accepted` (unique per quote, so acceptance is idempotent), terms versions accepted, first milestone `checkout_session` with its own `attribution_capture` copied from the inquiry's; amount derived from `quote_milestone`, never from the request | None: acceptance is not a sale and creates no order |
| 6 | Customer pays milestone 1 (company provider or manual transfer with evidence and a different approver) | Customer | `payment`, `sale` kind `milestone`; the buyer participant is created only now (`par_create_customer_with_contact`), so no participant exists for an unpaid quote | First commissionable event: Pending (5.1) |
| 7 | Staff invoice later milestones; each is paid from the same link; the page shows the service-order stage and milestones (order tracking) | Staff, customer | `quote_event` `milestone_invoiced`, one `checkout_session` per milestone | Each paid milestone is its own order (BR-ORD-04); an unpaid milestone gives nothing (6.4) |
| 8 | Delivery assigned and delivered | Staff | `service_assignment` (one assignee), `quote_event` `in_delivery`, `delivered`, `closed` | None: stages and assignment never feed volume or commission (4.6, BM-21) |

Rules that follow (PROPOSED DEFAULT (configurable) unless cited):
- Commission trigger stays a verified or approved payment (5.1). The brief's "customer pays, sale and commission recorded" (Journey 3) is step 6 onward; "commission on delivered milestones" is not expressible (4.6, A02 section 7).
- Attribution is frozen when the inquiry is created and copied to the quote and to each milestone session (04 section 4.8), so a milestone paid weeks later keeps the original seller. The attribution window of BM-26 is measured to the inquiry, not to acceptance or payment. If the attributed position is not active at crediting, ORD drops the hint and flags `attribution_conflict` (E7).
- A declined or expired quote creates a `quote_event` and nothing else: no sale, no commission, no clawback.
- If the founder takes option (c) of 07 D-T-37 (staff record acceptance on the customer's written reply, no customer-facing quote page), PROPOSED: the staff-recorded acceptance needs the written reply as an `evidence` document and a different approver, as for a manual payment (BM-32).
- Status: designed in 04 section 4.8 and scheduled as 06 TF-QUO-01..06 (T7). 06 section 5.8 does not yet list `quote_event`, `service_assignment` or the `quote_id` FK (edit owed to 06 by 04 section 19.2). 07 D-T-37 is still OPEN; 04 implements its option (a). Test: H23.

### 3.3 Money flow (what is and is not on the ledger)

```
Customer --pays--> Company merchant account            (outside the ledger; revenue analytics from payment + sale)
                        |
                        | sale recorded -> order (ORD) -> period run -> second-person commit
                        v
        Obligations ledger: commission_expense / payee_payable / withholding_payable   (one entry per run)
                        |
                        | payout batch approved by a different person, signed instruction
                        v
Company provider account --pays--> Member bank        (instruction settled -> Paid)
Refund after payout: negative line next run -> clawback_receivable netted against future earnings (never a debit)
```

Sources: 04 sections 5.1, 5.3, 8; A07 3.1-3.3.

### 3.3a Real money in and out: rails and what gates them (§12, §16)

| Direction | Rail | State in the design | Gate (10.3) |
|---|---|---|---|
| In (customer to company) | Sandbox collector | Built in T2, simulates success, failure, timeout and chargeback; no real money (04 section 9.2) | none |
| In | Manual transfer with an `evidence` document and a different approver (the sale is created on `manual_approved`; BM-32) | Built in T2; the only real collection path before T11a | GL-01 lists "real money" among what it blocks, and a manual transfer is real money: whether it is held back until GL-01 is met, or allowed earlier with counsel's view, is a founder and counsel decision (C-10, which also covers cross-border or foreign-currency payers) |
| In | One live provider adapter for one market (SSLCommerz or bKash are examples only) | T11a: not scheduled until written provider eligibility exists; sandbox endpoints only; no provider has answered AQ-01; a desk screen reports that some providers prohibit MLM-related collection (04 section 9.2, secondary, unconfirmed) | GL-01, C-10 |
| In | Collector and webhook secrets | `payment_collector` table (migration 0937, 04 T-ADR-10, section 9.7), sealed with `lib/secret-box.ts`. 07 D-T-36 is still OPEN (alternatives: widen the two CHECKs of `0402_b4_payouts.sql:11-12`, or store outside the database) | D-T-36 before T2 |
| Out (company to member) | Sandbox adapter and the generic bank file (`apps/api/src/modules/pay/bank-file.ts`); `BankDetails` has only `iban` and `local` schemes (`apps/api/src/lib/bank-crypto.ts`) | Existing; a signed instruction pinned to the bank-detail version | GL-02, GL-04 |
| Out, Bangladesh member | Mobile-account or BEFTN rail | Not designed: payouts to Bangladesh members are not deliverable end to end (BD-11; 02 G11; 07 D-T-15, default defer to T11) | GL-03, AQ-BD-01 |
| Both | Security review of the money path | Required by the brief (§16, §18 "security vulnerabilities"). Unreviewed backlog TK-B6-20 includes four HIGH items: SEC-B4-1 (double pay via result file), SEC-B5-1, SEC-B6-1, SEC-BM-1 (01 g3; 04 section 16.2); 04 T4 depends on the T0 security review and the SEC-B4-1..6 repros; an external penetration test is not assumed and is a founder decision before any live money (06 section 5.14) | Before any real money (PROPOSED; not one of GL-01..GL-13) |

No real money moves in either direction until the gates in the last column are met; until then every payment is sandbox or manual with evidence, and every payout is sandbox.

### 3.4 What "value" the member gets, in repo-compatible terms

| §20 promise | Repo-compatible delivery | Limit |
|---|---|---|
| Understand the company immediately | Public offering pages and onboarding copy that pass section 8 | No income claims, no "build a network" framing as revenue source (X-17, BR-GRD-01) |
| Choose what to sell | `cat.eligibleOfferings` | Eligibility may need agreement acceptance or a completed course |
| Share a personalised link | `referral_link`, shareable page | Sale links and member-invite links are separate kinds; invite links ship OFF (X-17, 04 section 11.3.6) |
| Track commissions | My Sales, Earnings & payouts | Approved and Paid follow commit and settlement, not transaction time (04 section 18) |
| Build a network | Depth-limited team list (BR-DAT-03) | Counts and names only; no growth targets or ranking of members by recruits (X-01) |

### 3.5 Member financial view (§12 wallet and financial management)

§12 asks for available balance, pending commissions, lifetime earnings, withdrawal requests, transaction history, commission history, payment history, refund adjustments and withdrawal status, with permission controls and protection against unauthorised modification. The repo refuses a wallet (X-03, DEC-03 Provisional with counsel Q-2, K-7, BR-LED-03; `apps/web/src/refused-content.test.ts` fails the build on the word). The brief's "wallet" wording is therefore deliberately replaced by the screen "Earnings & payouts" with figures derived from the obligations ledger (04 section 8; A07 3.8-3.9; A11 CF-03; D-03 in 04 section 14). Every figure below is derived on read; there is no balance column.

**One member-facing label set (decision of this revision; PROPOSED DEFAULT (configurable); 02 section 2.2, 04 section 8, 05 section 11 and 06 W-J6 are to copy it, 14.2).** Before it, the sibling documents used "Owed to you", "Earned so far", "committed earned to date", "payable now" and "Earnings balance" for the same quantities. Labels must pass the portal copy regex of L14 (none contains "wallet", "estimate", "project", "target", "potential" or "streak"). Captions around a label are wording for 05.

| Label (exact) | Quantity | Derivation (no stored balance) | Note |
|---|---|---|---|
| Payable now | Amount the company owes the member in one market | `led_balance(market, participant, 'payee_payable')` through `payeeBalances` `payable_minor` (A07 3.8; 04 section 8) | Includes amounts blocked by holds, cooling-off or the minimum (`pay_payee_blockers` does not subtract; it lists reasons). The screen therefore always shows "Why not paid yet" beside it when a blocker exists, and never says "available funds" or "available balance" (02 R12.1). 02 R5.C.2 words the figure as `payee_payable` minus blockers: one definition is needed, and this file follows 04 section 8 (no subtraction) |
| Approved earnings to date | Sum of the member's committed statements | Sum of `run_settlement` over the member's committed runs; the exact column (`gross_minor` or `net_payable_minor`) is fixed in the T4 PLAN (04 section 8; `0401_b4_comp_cas_iam.sql:16`). `sale_commission` `final` rows are not a valid source (no per-order row for team lines, 04 section 5.1 item 5) | Past tense, no comparison, disclosure link slot (CF-07; L2). Must equal statement totals (H21) |
| Paid so far | Amount the member has actually been paid | Sum of the member's `settled` `payout_instruction` rows | Statement-level (5.1 Paid) |
| To be recovered | Amount the member owes back after refunds | Open `clawback_receivable` (`/ledger/receivables`, A07 3.1); netted against future earnings, never a bank debit (X-04) | Shown only where the member is the payee |
| In transit | Payout sent, not yet settled | Instructions in `pending`, `instructed`, `accepted` (`0402_b4_payouts.sql:167`, 04 section 8) | Already shared by 02 R12.1 and 04 section 8; unchanged |

| §12 item | Derivation (no stored balance) | Source | Status words and limits |
|---|---|---|---|
| Available balance | "Payable now": `led_balance(market, participant, 'payee_payable')` per market via `payeeBalances` `payable_minor`. It includes amounts blocked by holds, cooling-off or the minimum; "why not paid yet" comes from `pay_payee_blockers` | A07 3.8; 04 section 8 (`GET /v1/me/earnings`, new) | One figure per market currency. Never called "available" in copy because blocked amounts are included (label set above) |
| Pending commissions | Sales whose order period has no committed run (5.1 Pending); an amount only when `commerce.member_pending_display` is on (5.1a) | 04 section 5.2 | Never summed into earnings |
| Lifetime earnings | "Approved earnings to date": sum of `run_settlement` over the member's committed runs (statements). `sale_commission` `final` rows are not a valid source: team and other non-allocable lines have no per-order row (04 section 5.1 item 5) | A07 3.8; 04 section 8 | Must equal the statement totals (hook H21) |
| Withdrawal requests | `payout_request`: one open request per participant and market, no amount (the line is the full payable), step-up required | 04 sections 4.7, 8 | A request is a signal to include the payee in the next batch, not an instruction |
| Withdrawal status | Request states requested, included in batch, sent, paid, returned, held (+ reason), mapped from batch and instruction states; `close_reason` `requested_included`, `cancelled`, `blocked`, `expired` | A07 3.9 row 6; 04 section 4.7 | No countdown, no instant promise (L15) |
| Transaction history | Statement lines, payout instructions, returns; each row links to its journal entry origin | A07 3.9 row 4 | Statement-level, not per order |
| Commission history | Statement lines per committed run, plus per-order `final` and `final_clawback` rows for rules the trace can allocate (04 section 5.6; `GET /v1/me/earnings/feed`) | 04 sections 5.1, 5.6 | Team lines are period-level (4.4) |
| Payment history | Two meanings. The member's own payouts: settled `payout_instruction` rows ("Paid so far"). The member's customers' payments: `payment` and `sale` of the member's own sales with masked customer data, and subscription state in My Customers | A07 3.8; 04 sections 4.5, 5.6 | Customer contact masked |
| Refund adjustments | Negative `final_clawback` rows and clawback `result_line`s netted in statements; open `clawback_receivable` shown as "To be recovered" | A07 3.8; 04 section 8 | Shown only where the member is the payee |

Controls (§12 "permission controls; prevent unauthorized modification"):

| Control | Mechanism | Evidence |
|---|---|---|
| No stored or editable balance | Derived on read; any cache is rebuildable and labelled derived; nothing is overwritten (X-24) | 04 section 8; MONEY I-15 |
| Postings only by the ledger functions | Append-only postings through the `led_post_*` SQL functions; no human posting route; origin guards; audit event in the same transaction | 04 section 8 "Unauthorised modification"; `0404_b4_functions.sql:113` |
| Row isolation | `portal_self` row security on the payee; a member never reads another member's `sale` or `sale_commission` | 04 sections 4.5, 5.6; hook H8 |
| Named permissions | Staff: `ledger.read`, `sale.read`, `payout_request.read`, `payout.approve`, step-up on the money ones; all write and money permissions excluded from support sessions | A07 3.8; 04 section 10.2 |
| Step-up and independent approval | Step-up on payout request; a different person approves the batch; related-party and shared-account checks; bank-detail cooling-off | 04 section 8; A07 3.3-3.4 |
| Adjustment of a balance | Only through a run, a clawback or an adjustment that follows `adjustments.policy` with a second approver (X-23, BR-ADJ-02) | A06 2.5 |
| Regression tests | SEC-B4-1..6 repros re-run before the request path ships | 04 T0 |

---

## 4 Commission policy catalogue (§7)

### 4.1 How a policy is assembled

A member-facing "commission policy" for an offering is the combination of: the plan version rules for the family the price plan pays on (layer A), the immutable offering policy version (layer B), the market pack (layer D) and tenant settings (layer C). The catalogue below lists, per type, the engine mechanism, the parameters and where each lives, the guardrails, and the limits. All rate values are tenant data; the "PROPOSED DEFAULT (configurable)" column is a mode.

Common parameters for every type (layer B unless stated):

| Parameter | Type and constraint | PROPOSED DEFAULT (configurable) | Notes |
|---|---|---|---|
| `family` | volume key present in the active or scheduled plan version of the market | none; publish refused if absent (04 section 7.3 rule 1) | One family per price plan |
| `commissionable` | bool | false until set explicitly | A non-commissionable plan sells under SKU `<sku>:nc` |
| `volume_per_unit` | `from: amount` or `from: fixed` with `minor` | `amount`, net of tax and discount (BM-01) | Written to `product_volume_map` by `cat` only |
| Own purchase (no flag) | Fixed rule, not a policy field | PROPOSED DEFAULT (configurable): an order whose buyer holds an active position, or is linked to the seller by an integrity signal, never carries commissionable volume for any family (SKU `<sku>:nc`). It counts as personal use for the R2 indicator and never counts toward qualification (BM-24) | Adopted in 04 (section 7.2 schema without `own_purchase_eligible`; section 7.4 decision-table row 2), provisional until D-T-10 is recorded: a policy flag that made self-purchases commissionable would weaken the §15 safeguard (N-12). `pay.retail_margin` already ignores `own` orders (section 4.2). Open point on the signal-link limb: 7.3 first row |
| `refund_hold_days` | null or int | null (0 days) | Needs `crediting_event = fulfilled` for the whole market, with `fulfilled_at` = paid time + hold (5.3a; 04 section 5.4); NEEDS COUNSEL |
| `eligibility` | participant types, agreement version, optional course | none: nobody may sell until set | |
| Reversal policy per bonus | `order_line` or `restatement` (layer A) | `order_line` for direct and level bonuses; decide per bonus after simulation | `order_line` under-reverses rank-dependent and matching bonuses (TS-10: paid A 80.00, C 16.00; order-line clawback A -50.00, C 0.00 vs restatement A -65.00, C -13.00; `packages/engine/test/fixtures/ts10-refund.json`) |
| Rounding | `money.rounding_mode` (half_up or half_even), once per payout line | half_up | A02 3.5 |

Per-transaction record (§7 asks, for every transaction, for nine items). Where each lives (04 sections 4.5, 5.2, 5.6):

| §7 item | Stored in | Seen by |
|---|---|---|
| Selling member | `sale.attributed_participant_id` and `attributed_position_id` (set once at order ingestion; `sale.link_position_id` at capture; `seller_participant_id` is generated, 04 section 4.5) | The seller (own sales) |
| Referring member | `sale.sponsor_position_id` (snapshot of the link owner's sponsor at paid time through `gen`) | Never as a `sale` row; the referrer sees only own payee rows (4.3) |
| Customer | `sale.buyer_participant_id` | The seller, contact masked |
| Product or service | `sale.price_plan_id` (offering, plan, `sku`); `offering_name` key in `sale_commission.basis` | Seller and payees |
| Purchase amount | `sale.amount_minor`, `tax_minor`, `net_minor` (net is the commission base) | The seller (own sale facts) |
| Applicable rules | `sale_commission.rule_key`, `plan_version_id`, `basis` (`rule_label`, `rate`, `measure_label`, `level`, `cycle_index`) | The payee |
| Commission amount | `sale_commission.amount_minor` (signed; kinds `estimate`, `estimate_void`, `final`, `final_clawback`) | The payee: `final` rows; estimates only when display is on (5.1a) |
| Commission status | `commission_status_v` (derived, 5.1) | The payee |
| Transaction reference | `sale.reference` (`S-` + 12 base32), plus run id once Approved; never the ledger entry id (one entry per run) | Seller and payees |

Coverage by type: direct, recurring and service commission have all nine items per order. Referral, team and performance commission have the payee, rule, amount and status at period level only (4.3, 4.4, 4.7); this is the stated limit against §7 (04 section 18, D-11), with the option in 4.3.

### 4.2 Direct sales commission

| Item | Detail |
|---|---|
| Purpose | Pays the selling member a percentage of the net sale amount of an end customer's purchase. |
| Engine mechanism | `volume.personal` measure (source `volume` named family, `orders: customer`) plus `pay.retail_margin` with `rate` (`packages/engine/src/plan.ts` PARAMS; `types.ts` BonusRule) (A06 section 7 table). One bonus rule per family. |
| Parameters | Layer A: `rate` (decimal string, at most 6 places), `eligibleIf` (optional rank gate), `reversalPolicy`. Layer B: common parameters of 4.1, `first_sale.basis` (`full` or `none`, defined below). |
| `first_sale.basis` | `full`: the first charge (sale kind `first`, `one_time` or `milestone`) carries the commissionable volume. `none`: the first charge ships on `<sku>:nc` and earns nothing; later charges follow their own rows of the 04 decision table (section 7.4: row 3 for `none`; renewals rows 4-5). PROPOSED use of `none`: a set-up or onboarding charge, or a plan where the commission is meant to start at the second charge. Independent of BM-07: a trial earns nothing while `trialing`, and the conversion charge is the first sale and follows `first_sale.basis`. PROPOSED DEFAULT (configurable): `full`. Schema: 04 section 7.2 (`first_sale: { basis }`). |
| Per-transaction record | Estimate row computed by the pure evaluator in `packages/commerce` (a new package proposed in 04 section 5.1; it does not exist today) with engine money math; final row allocated post-commit from the stored trace (04 sections 5.1, 04 V7). Direct lines can be shown per order. All nine §7 items: table at the end of 4.1. |
| Guardrails | R1 customer share, R2 personal-use share (indicators); own purchases excluded by `orders: customer`; `starter_kit_volume` warns if a starter kit carries volume. |
| Limits | A member buying for themselves is not an end customer: no direct commission by construction, and own purchases are `:nc` for every family (4.1, N-12). Existing customer already serviced by another member: attribution follows `orders.attribution_precedence` (no default); one servicer at a time (BR-ATT-01). Rule BM-26 asks the founder to choose. |
| Bangladesh | The only type not excluded by the wording of the BD-AFF guardrail (Blocked for any component that pays on a participant's recruits' sales or on recruitment, PD-04 section 3.2; A11 BD-20); A02 line 265 also lists "direct referral" among single-level rules (see 4.3). Only if counsel clears it (AQ-BD-01). OD-03 (A11 7.3) is the audit's proposal of the same reading, not a repo decision. NEEDS COUNSEL. |

### 4.3 Referral commission

| Item | Detail |
|---|---|
| Purpose | Pays the sponsor of the selling member a share of the selling member's customer sales (§7 "referral commission"). It is level 1 of the sponsor tree, not a second attribution (BR-ATT-02). |
| Engine mechanism | `volume.group` over the sponsor tree plus `pay.percent_by_level` with `levels` list of length 1, or `pay.override` with `levels` 1 (`plan.ts` PARAMS). |
| Parameters | Layer A: `tree` (sponsor), `levels` (one decimal), `compression` (`dynamic` or `none`), `eligibleIf`. Layer B: `family` shared with the direct rule so both pay on the same sale. |
| Per-transaction record | Period-level today: the allocation job marks team lines `not_allocable` and shows statement lines with per-level explanation (`m/comp/explanation.ts`); 04 section 18 and D-11 state the limit, and §7 asks for a per-transaction record, so a choice is needed. (a) PROPOSED restriction on plan authors: the referral rule is `pay.percent_by_level` or `pay.override` with one level, `compression: none` and no `eligibleIf` rank gate. A02 section 9.2 lists exactly these as computable per order (`override` levels; `percent_by_level` without rank or compression). This is a restriction, not a built capability: 04 section 5.1 writes estimates only for `pay.retail_margin` and allocates `final` rows only for `order_line` rules whose orders survive the compact trace (04 V7), so per-order referral rows need the evaluator and allocation job extended (N-10). (b) Until N-10 is decided, PROPOSED DEFAULT (configurable): a referrer sees period-level statement lines only. 04 section 14 now records exactly this as the D-15 default (sponsor-tree reading, one level, period-level statement line, no per-order referral row; no first-order primitive) together with D-11, and 04 section 18 states it as a known limit; 06 T4 is to mark the per-order referral row "not built" (edit owed by 04 section 19.2). Not yet recorded by the founder: acceptance A2 of 02 section 7.2 (per order for own-sale rules; period level for team, pool, cap, rank and matching), to be recorded in 07 B.10, and the D-15 answer itself (07 A.4a, OPEN). |
| Alternative reading | The brief's wording also fits a one-time reward to the member who introduced a non-member customer, on that customer's first order. It is not expressible today: A02 section 7.2 rates referral commission PARTIAL (`pay.fast_start` pays upline tiers on orders of a buyer within an enrolment window; a first order of a non-member customer has no first-order flag and needs a new primitive or order attribute), and 04 D-15 (07 A.4a, OPEN) makes the sponsor-tree reading the default; no first-order primitive is built or scheduled in any increment. It is a new rule kind (developer change, section 1.2 table). PROPOSED DEFAULT (configurable): model referral as the sponsor-tree reading above; build the first-order reading only if the founder asks. It pays the introducing member rather than an upline, which is closer to direct commission (inference); its Bangladesh status is NEEDS COUNSEL. |
| Guardrails | `enrolment_only_pay` blocks a bonus whose base is only enrolment counts (BR-GRD-01); R3 payout source mix; R2. |
| Bangladesh | The sponsor-tree reading pays on a participant's recruits' sales, which the repo's BD-AFF guardrail marks Blocked (PD-04 section 3.2; A11 BD-20); whether "referral" is such pay is itself an interpretation. Disabled for any Bangladesh market until counsel answers AQ-BD-01 (04 section 12 market gate). NEEDS COUNSEL. |

### 4.4 Team sales commission

| Item | Detail |
|---|---|
| Purpose | Pays upline members on downline customer sales across several levels or generations, with rank gates. |
| Engine mechanism | `volume.group` plus `pay.percent_by_level`, `pay.generations`, `pay.override`, `pay.differential`; optionally `pay.matching` on other bonuses; rank gates by `ladder` (A02 2.1). |
| Parameters | Layer A only (rates by level or generation, ranks, `maxPerLegShare`, caps `cap`, `limit.max_per_period`, `limit.max_share_from_purpose`). Layer B contributes only the family. |
| Per-transaction record | None per order (period-level lines; 04 D-11, section 18; founder acceptance A2 of 02 section 7.2 still to be recorded). Members see per-level aggregates (A06 3.4; `comp/explanation.ts`); 06 TF-EARN-15 schedules the period-level team sales and team commission view. |
| Affordability control | A `cap` rule on total commissions as a rate of total net sales with `residue: breakage` (removed amounts are not earned) (`plan.ts` `cap`). Example in 6.3. |
| Guardrails | `enrolment_only_pay` (BR-GRD-01); `starter_kit_volume` (BR-GRD-03); R2 personal-use share; R4 qualification by purchase; R5 earnings distribution. No guardrail row ships, so none of these block until counsel-confirmed rows are written by migration (A06 3.6). |
| Limits | Latency of any rate change is plan-version governance (section 1.2). Compression is calculation-only (X-06). Rank requirements may not use recruit counts as the only trigger (BR-GRD-01). |
| Bangladesh | Not available (X-20, DEC-20; BD-01..BD-05). NEEDS COUNSEL. |

### 4.5 Recurring subscription commission

| Item | Detail |
|---|---|
| Purpose | Pays the selling member on renewal payments of a customer's subscription, for a bounded number of paid cycles, while the subscription is genuinely active. |
| Engine mechanism | None specific. A renewal is an ordinary new order (own `source_order_id` `pay:<payment_id>`, BR-ORD-04) carrying SKU `<sku>:r` (eligible: renewal volume on the policy's recurring family; 04 section 4.2 SKU variants, section 7.4 row 5) or `<sku>:nc` (not eligible). The eligibility decision happens in `pmt` before `ord.receive()` and is frozen into `order_line.volumes`; engine, snapshot and replay hashes are untouched (04 section 7.4). |
| Parameters | Layer B `recurring`: `enabled` (bool), `max_paid_cycles` (int at least 1; mandatory when `enabled`); `max_months` (int at least 1, months from the first sale) also mandatory when `enabled`, the cap being whichever is reached first (BM-04, N-02; adopted in 04 section 7.2, provisional until D-T-07). Layer A: the rate rides the same family as the first sale unless a separate renewal family is configured (see below). Tenant settings: `commerce.dunning_policy` (new, PROPOSED), `customers.reassignment_rule` (existing, `ten/settings.ts:110`). |
| Eligibility at each renewal | All of: section 5.5. |
| Per-transaction record | Estimate and final rows per renewal order, like direct commission. |
| Limits | (a) 04 section 7.2 now carries `recurring.family` and the `<sku>:r` SKU variant, so a renewal can pay a different rate through a second family; without it the renewal rides the first-sale family (item N-03: closed, confirmed in 04 sections 7.2 and 7.4 row 5). (b) 04 section 7.2 now carries `recurring.max_months` next to `max_paid_cycles`, both mandatory when recurring is enabled, with a publish check (04 section 7.3 item 6) (N-02, BM-04): an annual plan with a 12-cycle cap would otherwise run 12 years. (c) Engine `renewal_failed` stays refused and is never sent (it would turn the internal source `failing` and block runs; A05 9 item 1). |
| Guardrails | Artificial-activity indicators (section 7); R3. |
| Enforcement of the limits (PROPOSED) | (1) Publish-time check, 422: every policy version with `recurring.enabled` has both `max_paid_cycles` and `max_months`, and its recurring family exists in the active or scheduled plan (04 section 7.3 style). (2) Nightly invariant: no `sale` of kind `renewal` that is `commissionable` has `cycle_index` above `max_paid_cycles` or falls after `max_months` from the first sale; any hit is an alert, since volume is frozen at ingestion and cannot be fixed afterwards. (3) The raw `POST /v1/product-volumes` route needs only `product.manage` (`apps/api/src/modules/ord/routes.ts:109`, 04 V3): it must not be able to create or change renewal-family volume (`<sku>:r`) without a second-person approval, or be removed for the company tenant (D-06); asserted by a test. (4) A guardrail predicate that blocks a recurring rule without limits (A02 7.2, 9.3 risk 5) is not built and guardrail rows ship empty, so the control is hard validation in code and SQL (04 section 7.3 item 4). Tests: H17. |
| NEEDS COUNSEL | Whether recurring commission on a customer's continuing payments is permissible per market; seller termination during a series. |

### 4.6 Service sales commission

| Item | Detail |
|---|---|
| Purpose | Pays the selling member on service revenue actually paid by the customer. |
| Engine mechanism | Same as direct: each paid invoice (one-time fee, retainer month, accepted milestone) is its own order (BR-ORD-04); `item_class service` exists in `product_volume_map` (`0203_b2_orders.sql`) and may be excluded or included by measures. |
| Parameters | Layer A: family `rate` (a service family separate from product families so the rate is independent). Layer B: `family`, `volume_per_unit` (`amount` for percentage; a fixed volume with a rate gives a fixed fee per unit, an inference not exercised by a golden: UNVERIFIED). |
| Limits | Crediting event is one per plan version and market (paid or fulfilled), so services and products in one market share it; the design pays on paid milestone invoices, not on delivery acceptance (A02 section 7: "commission on delivered milestones" not expressible). No commission on margin after delivery cost (A02). Amount-only partial refunds (credit notes) are not supported in v1 (04 section 9.4). |
| Guardrails | As direct; plus the claims rules of section 8 for service descriptions. |

### 4.7 Performance bonuses

| Item | Detail |
|---|---|
| Purpose | Recognises sustained customer-sale performance with a fixed amount or a rate uplift. |
| Engine mechanism | `ladder` ranks with `requires` (measure thresholds in a period or rolling window, `count.customers`, leg rules) and `pay.flat` (amount every period to each earner at that paid-as rank), `pay.one_time` (once per position ever), `pay.pool` (a rate of a base measure shared among qualifiers; listed under performance bonuses in A02 section 7.2). `pay.fast_start` is not used for performance bonuses: it pays on orders of a newly enrolled buyer, so it is recruitment-adjacent (BR-GRD-01) and is on the multi-level kinds that 04 section 12 blocks for single-level markets. |
| Parameters | Layer A only: thresholds, windows, amounts, `eligibleIf`, `maintenance.gracePeriods`, `limit.max_per_period`. |
| Qualification basis | PROPOSED DEFAULT (configurable): requirements count customer volume and distinct customers (`orders: customer`, `count.customers`), never own purchases and never recruit counts alone. |
| Member view | Rank facts of committed periods only: no next rank, no target, no streak (`m/comp/rank.ts` header; X-01; TS-53 regex bans "target", "streak"). |
| Limits | State (paid-as rank, carry, counters) is authoritative only through a committed run (`qualification_state`, D-B3-19). Restatement does not correct qualification state (D-B3-14). |

### 4.8 Campaign incentives

| Item | Detail |
|---|---|
| Purpose | Time-boxed extra reward on selected offerings (launch, seasonal). |
| Engine mechanism, option 1 (preferred) | A pre-provisioned extra family with its own rule already in the active plan. For each commissionable SKU variant the campaign covers, `cat` writes two `product_volume_map` rows through the `ord` facade: (1) a campaign row valid from the window start, carrying the base volumes plus the extra family's volume; (2) a reversion row valid from the day after the window end that restates the base volumes. The only writer, `setVolumes` (`apps/api/src/modules/ord/product-volumes.ts`), takes `valid_from` only: there is no `valid_to` input. It closes the open row at the new row's start, refuses with 422 `VALID_FROM_INVALID` any `valid_from` that is in the past or not after the SKU's latest row, and with 409 `VOLUME_ROW_EXISTS` a row that starts where one already starts. Orders credited outside the window carry no extra volume (04 section 7.3 item 3; A05 3.2 step 6, map row valid at `credited_at`). |
| Limit of option 1 | While a campaign is scheduled, the latest row of the SKU is the reversion row, so any other volume change for that SKU (a price-plan change on the same SKU, a renewal-family change) is refused with `VALID_FROM_INVALID` until after the reversion start. The campaign rows must be written before the window starts (no backdating). PROPOSED: `cat` publish surfaces this refusal as a clear 422 and N-13 records it for 04. |
| Engine mechanism, option 2 | A new plan version scheduled at a period boundary (heavy: simulation, goldens, three people, notice). Needed when the rate structure does not already exist. |
| Parameters | Layer B `campaign: {family_extra, valid_from, valid_to}` (stored in the policy version; the writer needs the two rows above); Layer A rate for the extra family; optional `cap` and `limit.max_per_period` as a campaign budget. |
| Limits | No live "campaign switch"; the earliest effect is the next period boundary for option 2. Weekly calendar shortens the wait (04 section 16). Behaviour (PROPOSED DEFAULT (configurable), BM-23): the campaign applies only to the price plans whose policy version carries it (listed price plans); the budget is enforced only at the period run by `cap` or `limit.max_per_period` (an order is never refused at order time for an exhausted budget, and an exhausted cap reduces payouts at run time); the extra family never combines with `:nc` volume (campaign rows are written only for commissionable SKU variants, so a non-commissionable sale earns no campaign volume); when a campaign window and a later policy or price change conflict, the volume setter decides (limit of option 1). Tests: H16. |

### 4.9 Policy catalogue summary

| Type | Layer A rule kinds | Layer B | Per-order record | Proposed reading for a Bangladesh market (inference from the BD-AFF wording; NEEDS COUNSEL) |
|---|---|---|---|---|
| Direct | `volume.personal`, `pay.retail_margin` | family, hold | Yes | Only candidate: not excluded by the BD-AFF wording |
| Referral | `volume.group`, `pay.percent_by_level` (1 level) or `pay.override` | family | No (period) unless N-10 | Off by default: the sponsor-tree reading pays on recruits' sales (BD-AFF Blocked). A first-order referral reading is closer to A02 line 265 ("direct referral"): inference, counsel decides |
| Team | `volume.group`, `pay.percent_by_level`, `pay.generations`, `pay.differential`, `pay.matching`, `cap` | family | No | No (X-20, DEC-20; BD-01..BD-05) |
| Recurring | same family or a renewal family | recurring on, both caps | Yes | Inference, not in any repo document: only as recurring direct on own customers, if counsel allows (C-07) |
| Service | service family + `pay.retail_margin` | family, volume basis | Yes | Inference, not in any repo document: as direct, if counsel allows |
| Performance | `ladder`, `pay.flat`, `pay.one_time`, `pay.pool`, `count.customers` | none | No | Inference, not in any repo document: only on own customer sales, no team component |
| Campaign | extra family rule, `cap` | campaign window | Yes (extra volume) | Inference, not in any repo document: as direct only |

### 4.10 Bangladesh market profile if counsel clears only single-level direct commission

The only outcome the repo treats as possible for Bangladesh is a single-level affiliate pack, and only after counsel answers AQ-BD-01 (PD-04 section 3.2; DEC-20). What the member would get in that case (all rows: PROPOSED DEFAULT (configurable) and NEEDS COUNSEL; rows marked inference are not in any repo document):

| Item | Profile | Hidden or refused |
|---|---|---|
| Direct sales commission | Available | none |
| Service sales commission | Available as direct commission on the seller's own customers' paid invoices (inference) | Team and level components |
| Campaign incentives | Available as an extra family on direct volume only (inference) | Campaign on team families |
| Recurring subscription commission | Not available until C-07 clears it; if cleared, direct on own customers only, with both caps (inference) | Policy field `recurring` hidden until cleared |
| Performance bonuses | Own-customer volume and distinct customers only, no team component (inference; 07 D-T-12 records the same default) | Rank gates that count downline or recruits |
| Referral commission | Off (4.3) | Referral rule kinds |
| Team commission | Off (X-20, DEC-20) | `pay.percent_by_level`, `pay.generations`, `pay.override`, `pay.differential`, `pay.matching`, `pay.fast_start`, and every measure or ladder requirement that reaches team volume (next row) |
| Plan-submission gate for a listed market (the hide rules equal this gate) | `plan.single_level_markets` (a tenant setting of market ids, PROPOSED in 04 section 12, not built; T0 designs it, T5b enforces it before any Bangladesh market exists). It is an allow-list, not a deny-list of the six kinds above: a plan version is admitted only if every measure referenced by any bonus, cap, carry or ladder requirement is `volume.personal`, `count.customers` or a `measure.derived` whose expression has no tree `agg` and references only admissible measures; the allowed bonus kinds are `pay.retail_margin`, `pay.percent_of_measure`, `pay.flat`, `pay.one_time` and `pay.pool` only over an admissible base measure; a ladder is admissible only if all its requirements are, transitively through `rank` requirements. Everything else is refused at submission and hidden in staff and member screens: `volume.group`, `volume.enrolled_group`, `count.enrolled`, `maxPerLegShare`, `legs`, `expression` with an `agg`, `pay.fast_start` and any ladder that requires them (04 section 12; 06 TF-GATE-07). Counsel evidence is recorded in the go-live checklist item `licence_evidence` (`0101_b1_launch.sql:64`). Residual gap stated in 04: a `pay.pool` or `cap` over personal measures still redistributes between payees and is allowed by the gate; whether that is acceptable is NEEDS COUNSEL (AQ-BD-01). The gate cannot judge wording | Same list |
| Member screens and links | My Network, team lists and per-level statement explanations hidden for the market (UX decision for 05); member-invite links OFF (BM-38) | Sponsor and downline views |
| Gates beyond commission | Payout rail unsupported (BD-11), tax pack values (BD-06), localisation (BD-08), Digital Commerce guideline on MLM through e-commerce (BD-04) | Any Bangladesh checkout stays closed until GL-03 and the related gates |

---

## 5 Commission lifecycle (§7 statuses)

### 5.1 Status derivation (from 04 section 5.2, with exact triggers)

Statuses are derived per (sale, rule, payee) by `commission_status_v` (a view proposed in 04 section 5.2; it does not exist today). 04 lists the rows in the order Pending, Approved, Paid, Reversed, Cancelled and calls it the priority order, but does not fix the precedence when a row has both Paid and Reversed evidence or only a partial reversal. The truth table below does. 04 section 5.2 has adopted it (N-14), including `reversed_minor` and `net_minor`; hook H7 tests the five predicates, and 06 property test P-9 must assert them too (04 section 5.2 records that edit as owed to 06).

| Status | Trigger (what must be true) | Ledger | Who or what moves it | Member sees |
|---|---|---|---|---|
| Pending | A verified `payment_event` succeeded created a `sale`; estimate or credited order exists; the order's period has no committed run. Sub-states: `awaiting_release` (before `release_at`), `awaiting_close`, `in_calculated_run` (run `calculated`), `flagged` (open `sale_flag` raise without decision; detective only, it does not hold the money, 04 section 5.2, D-14) | none | Automatic | The factual sale (what, which customer, amount, order status). A "calculated, not final" figure only if `commerce.member_pending_display` is on; never summed into earnings. Default off; turning it on needs a recorded founder exception to X-02/BR-HON-01 (decision D-04) and counsel; enforced by RLS on `sale_commission` (04 section 4.5). |
| Approved | A `final` row exists: run `committed`, period committed, journal entry `run:<id>` posted | `run_committed`: net expense, payable | Second person plus step-up (`run.commit`, `m/comp/commit.ts`); never automation (X-23) | Amount, `sale.reference` and run id; the ledger entry id is not a per-transaction reference (one entry per run, D-B3-12). Team lines are period-level. |
| Paid | The payee's `payout_instruction` for the run's market is `settled` and was created at or after the run's commit (truth table below) | `payout_instructed`, `payout_settled` | Provider webhook or result file (sandbox until AQ-01) | Statement-level: every final row of a fully settled statement shows Paid, else "Approved, payout in progress"; a returned or failed instruction reverts the display to Approved by derivation |
| Reversed | A `final` row plus later negative `final_clawback` rows from a clawback `result_line` or restatement that net it to zero (a partial clawback keeps the Approved or Paid word; truth table below) | clawback reduces payable, remainder to `clawback_receivable` | Refund, chargeback or cancel event, then the next run's commit | Original row stays in history; order shows Reversed with the linked negative row |
| Cancelled | Either (a) the sale was voided before `release_at`: derived from the voided sale itself, since no estimate and no order exist, there is no `estimate_void` row; or (b) an estimate exists and `estimate_void` rows fully offset it because the order was fully refunded, cancelled or charged back after ingestion and before its period committed | none (nothing was ever posted) | Refund approval or cancel event | "Cancelled" with reason. A failed or abandoned payment creates no sale and no order (crediting is paid or fulfilled only, `0300_b3_plans.sql:65`): it appears in payment and subscription history, not as a commission status. |

Status words are acceptable under the portal copy regex; "estimate", "target", "project", "potential" are not (`team-rank.test.tsx:160`), so the labelled display uses "calculated, not final".

Truth table and precedence (PROPOSED; first match wins). Facts per (sale, rule, payee): V = the sale was voided before release; E = an `estimate` row exists; EV = `estimate_void` rows offset E; F = a `final` row exists; R = the sum of its `final_clawback` rows (zero or negative); S = a settled `payout_instruction` exists for the payee in the run's market, created at or after the run's commit.

| # | Status | Predicate |
|---|---|---|
| 1 | Cancelled | V, or (no F and EV offsets E in full) |
| 2 | Reversed | F and F + R = 0 (fully clawed back) |
| 3 | Paid | F and S |
| 4 | Approved | F |
| 5 | Pending | otherwise: the sale exists, an estimate or credited order may exist, no F |

- Partial reversal (quantity-based partial refunds, 04 section 9.4): the status stays one of the five words. `commission_status_v` also exposes `reversed_minor` (= -R) and `net_minor` (= F + R). A row with 0 < `reversed_minor` < F keeps its Approved or Paid word with a "reduced by (amount)" note linked to the negative row; it shows Reversed only when net is 0. Before commit a partial refund just lowers the estimate (`estimate_void` for the difference) and the status stays Pending.
- Statement-level Paid to order-level rows: a payout line is the payee's full payable (A07 3.3 item 2), not tied to runs, so predicate S is a time order. A `final` row whose run committed at or before the creation of a settled instruction is Paid; a row of a later run, or a later negative row, shows Approved (or Reversed) until the next settled instruction. Whether `payout_instruction` links to the runs it covers is UNVERIFIED. A returned or failed instruction removes S by derivation.

#### 5.1a What the member sees while `commerce.member_pending_display` is off (default)

| Surface | Content with display off |
|---|---|
| Dashboard "Pending" tile (§5C "pending commissions") | A count of the member's own sales awaiting period close, with a note that the amount is calculated at period close. No figure, no sum; never added to "Payable now" or "Approved earnings to date" (3.5) |
| My Sales row (04 section 5.6) | Sale reference, offering name, date, customer (masked), sale amount, status word with the sub-state in plain words (waiting for period close; in a calculated run; wording by 05). An integrity flag is a staff-side sub-state and is not shown to the seller (PROPOSED). No commission amount |
| After commit | The `final` row appears with amount, rule label and status Approved, then Paid |
| Journey 2 acceptance (§18) | "Member sees the transaction" is met by the sale facts and the Pending status. "Commission calculated" is visible to the member after the run is committed, not at purchase, unless D-04 is accepted. Test H12 asserts exactly this |
| Founder choice D-04 (04 section 14) | Option 1 (PROPOSED DEFAULT (configurable)): off, as above. Option 2: on, with a labelled "calculated, not final" figure for `pay.retail_margin` rules only (04 section 5.1 item 3), enforced by row security on `sale_commission`, never summed into earnings. Option 2 needs a recorded exception to X-02 / BR-HON-01, counsel on C-21, and the shadow-period reconciliation of estimates against committed runs (06) |

### 5.2 Timeline of waits (what makes a commission take time)

| Wait | Length set by | Default | Evidence |
|---|---|---|---|
| W1 refund-window hold | `offering_policy_version.content.refund_hold_days` | 0 (ingest at payment); PROPOSED DEFAULT (configurable); NEEDS COUNSEL. A hold needs crediting `fulfilled` for the market (5.3a) | 04 section 5.4 |
| W2 period close to cut-off | Calendar cadence (`weekly` or `monthly`) | none shipped; weekly is a proposal to cut latency | `0100_b1_structure.sql:46`; preflight `BEFORE_CUTOFF` (A06 3.2) |
| W3 run, review, second-person commit | Staff cadence; no scheduled job requests or commits runs | manual | A06 2.6 (Jobs: "No scheduled job requests or commits runs"); A06 3.2. A06 section 9 item 4 only proposes that requesting could be automated while commit stays human (X-23) |
| W4 plan notice | `plan.activation_notice_days` | unset | `ten/settings.ts:91` |
| W5 payout eligibility | `payouts.market_policy` (`minimum_payout_minor`, `tax_profile_required`); `payouts.bank_detail_cooling_off_hours`; holds; one open batch per market | unset | A07 2.5, 3.3 |
| W6 batch preparation, approval by a different person, dispatch, settlement | Staff cadence; provider | manual | A07 3.3 |
| W7 dispute window | `disputes.policy.window_days` | unset | A06 3.4 |
| W8 receivable netting | Future earnings of the payee | none | A06 3.4 |

### 5.3 Best-case timeline (ILLUSTRATIVE, weekly calendar, no hold, ignores W5 minimum and cooling-off)

| Day | Event | Status |
|---|---|---|
| 0 (Wed) | Customer pays; sale recorded; order ingested | Pending (`awaiting_close`) |
| 4 (Sun) | Period ends | Pending |
| 5 (Mon) | Run requested and calculated | Pending (`in_calculated_run`) |
| 6 (Tue) | Second person commits | Approved |
| 7 (Wed) | Member presses request payout | Approved |
| 8 (Thu) | Batch approved by a different person | Approved, payout in progress |
| 9 (Fri) | Instruction settled | Paid |

With a 7-day hold the order is ingested and credited on Day 7 (5.3a), falls in the next period, and the same chain ends about Day 16. A monthly calendar can add up to a month. The founder should treat "Approved" and "Paid" as period-and-batch states (04 section 18), not instant states.

### 5.3a Hold and crediting rule (which timestamp pmt sends)

PROPOSED DEFAULT (configurable); NEEDS COUNSEL on whether a hold is lawful or required (C-06). The crediting event is one value per plan version and market (`plan_version.crediting_event IN ('paid','fulfilled')`, `0300_b3_plans.sql:65`), so the rule is:

| Case | `pmt` sends to `ord.receive()` | Result |
|---|---|---|
| Market whose plan version uses `fulfilled` (needed for any hold in that market) | `ordered_at` = `paid_at` = the verified payment time; `fulfilled_at` = `sale.release_at` = `paid_at` + `refund_hold_days` (equal to `paid_at` for a 0-day offering) | Credited at `fulfilled_at`: the order falls in the period containing the release time, not the payment time. Offerings with 0 and with N hold days can share the market |
| Market whose plan version uses `paid` | `paid_at` only | Holds are not possible: publish refuses a hold above 0 (422, 04 sections 5.4, 7.3 item 2) |
| Order without the configured crediting instant | none | Refused 422 `CREDITING_EVENT_MISSING` (04 V4); `pmt` pre-validates so ORD never refuses an internal body (a refused producer turns its source `failing` and blocks runs) |

ORD accepts `paid_at` and `fulfilled_at` as optional instants (`apps/api/src/modules/ord/schemas.ts:26-27`). A market that wants any hold must therefore use `fulfilled` for all its offerings. N-09 carries this to 04; hook H20 tests it.

### 5.4 Event handling matrix (refunds, cancellations, failed payments, expiry, chargebacks)

| # | Event | Sale, order, subscription effect | Commission effect | ORD event and ledger | Notes and limits |
|---|---|---|---|---|---|
| 1 | Payment succeeded (first) | `sale` created; order ingested at `release_at` | Pending | `ord.receive()` source `nmp_store`, key `pay:<payment_id>`; no ledger | 04 section 5.1 |
| 2 | Payment failed or checkout abandoned | No sale, no order; checkout expires; status reconciliation by `fetchStatus` | None | None | Appears in payment history only |
| 3 | Duplicate delivery or double click | One `sale` per `payment_id` (unique), one `payment_event` per provider event id | None extra | None extra | Replay returns 200 with no effect (04 section 9.3). Two genuine payments for one plan by one customer: second is flagged for refund (PROPOSED) |
| 4 | Refund before `release_at` | Sale voided locally, no order exists | Pending to Cancelled, derived from the voided sale (no estimate and no order exist, so no `estimate_void` row; those apply only to refunds after ingestion) | No ORD event, no ledger | Hold exists to make this case free |
| 5 | Refund after ingestion, period still open, before commit | ORD refund event lowers line volume | Estimate void or lowered; Cancelled if full | Volume reversed in the run's inputs; nothing was posted | A05 3.5 |
| 6 | Refund after commit, before payout | ORD event creates a `late_transaction` (handling `adjust`); next run carries a negative origin line (`order_line` policy) | Approved to Reversed | Next run's entry reduces payable first (`led_post_run`, `0404:113`) | Rank-dependent and matching bonuses under-reverse unless `restatement` (TS-10) |
| 7 | Refund after payout settled | Same | Paid to Reversed | Remainder becomes `clawback_receivable`, netted against the payee's future earnings; write-off case by `write_offs.policy` | Never a bank debit (X-04). Receivable ageing buckets in `/ledger/receivables` (A07 3.1). Member leaving with a receivable: NEEDS COUNSEL (Q-10) |
| 8 | Amount-only or prorated refund, service credit note | Not supported in v1 | Would raise blocking `unreversed_event:<id>` review exception on every run | `ord` accepts it without lines (A05 3.5) | v1 refunds are whole-line or by quantity (04 section 9.4). PROPOSED DEFAULT: for services, issue a full refund and re-bill the reduced invoice |
| 9 | Chargeback | ORD `chargeback` (all remaining quantity); subscription to `cancelled` | As rows 5-7 by timing | `chargeback_reversed` re-credits exactly the stored effect | BR-REV-06; chargeback fee allocation is a missing rule (BM-18) |
| 10 | Customer cancels a subscription | `cancel_scheduled`, then `cancelled` at period end; no ORD `cancelled` event (it would reverse earned cycles) | Earned cycles stay; future cycles stop | None | 04 section 6 |
| 11 | Renewal payment fails | `past_due`; dunning; grace until `grace_until`; no sale, no order | No commission for that cycle; nothing reversed | No `renewal_failed` is ever sent to ORD | Timers from `commerce.dunning_policy`; illustrative fixture only |
| 12 | Retry succeeds in grace | `active`; renewal sale | Cycle commissionable per policy | New order, key `pay:<payment_id>` | Failed attempts do not consume a cycle index |
| 13 | Grace elapsed | `expired` | Future recurring commission stops; earned cycles not clawed back | None | 04 section 6 |
| 14 | Trial start | `trialing`, no charge, no `payment` | None | None: no sale and no order exist, so nothing is ingested | A sale is "one row per successful charge" (04 section 4.5). 04 section 6 names `:nc` as the SKU if a zero-amount order were ever built, and the `amount > 0` pre-check refuses one |
| 15 | Trial converts | First charge succeeds | First sale, commissionable per policy | Order | Zero-amount orders never earn (`pmt` pre-check, 04 section 12) |
| 16 | Upgrade or downgrade | New `price_plan` applies from the next renewal order; no proration in v1 | Next order's policy applies | Orders never edited (X-24) | Mid-cycle difference is not commissioned (PROPOSED DEFAULT (configurable)); BM-06 |
| 17 | Seller terminated or reassigned mid-series | `customers.reassignment_rule` through ORD attribution at the next renewal | Follows attribution result | Servicing changes never re-attribute past orders (BR-ATT-02) | Who earns after a seller leaves: NEEDS COUNSEL |
| 18 | Member buys for self | Buyer holds an active position: order credited to own position, source `buyer` | No direct commission (`orders: customer` only); R2 personal-use indicator | none | Volume is `:nc` for every family (4.1, N-12) |
| 19 | Sale flagged by an integrity indicator | `sale_flag` raise; Pending sub-state `flagged` | Cannot stop a run by itself | Decision `confirm` leads to a staff-requested refund or cancel through the normal approval; `dismiss` clears | Hold days give the review window (BM-31) |
| 20 | Manual bank-transfer payment | Staff record receipt with evidence; a different staff member approves | As a gateway payment once approved | Same path | Unmatched or wrong-amount transfers: BM-32 |
| 21 | Customer erasure request | Participant pseudonymised; sale, order, ledger kept | Unchanged | Erasure keeps financial and audit rows (A08 3.3) | New tables must be registered with PRV (A08 section 9 item 6) |
| 22 | Policy or price changed after sale | Sale pinned to the plan and policy version at checkout | Unchanged for that sale | none | A renewal takes `subscription.offering_policy_version_id`, pinned when the subscription is created from the first checkout session's version (04 sections 4.4, 7.4; PROPOSED DEFAULT (configurable), T-ADR-12; the renewal `payment` copies it), so a later policy publication changes only new subscriptions. A plan change pins the version in force at the change event. Founder option (D-T-07): "in force when the renewal payment row is created" (`cat.policyAt(price_plan, created_at)`), which makes the column unused (BM-05, N-06) |

### 5.5 Recurring commission: eligibility and duration limits

A renewal order is volume-bearing only if every condition holds at the time of the successful renewal payment (evaluated in `pmt`, frozen in `sale` and `order_line.volumes`; 04 section 7.4). Otherwise it is sent as SKU `<sku>:nc`.

| # | Condition | Source and note |
|---|---|---|
| E1 | Price plan is `commissionable` under the policy version pinned on the subscription (`subscription.offering_policy_version_id`, 04 sections 4.4, 7.4, T-ADR-12; it is the version in force at creation or at the last plan change, unless the founder flips the rule in D-T-07) | 04 sections 4.4, 7.2, 7.4 |
| E2 | Policy `recurring.enabled` is true and `max_paid_cycles` is set (at least 1) | Structural: no indefinite recurring (§7) |
| E3 | `cycle_index <= max_paid_cycles`; `cycle_index` increments only on a paid renewal; failed attempts do not consume it | 04 section 6 |
| E4 | The subscription is `active` (or just reactivated by a paid retry); never `past_due`, `cancel_scheduled` after period end, `cancelled`, `expired`, or `trialing` | Section 5.4 rows 10-15 |
| E5 | The underlying payment is real: verified provider event or approved manual payment, amount above zero, not refunded or charged back | 04 section 12 |
| E6 | The buyer is a genuine end customer: not the seller, not a position holder, and no integrity signal links buyer to seller. A renewal paid by someone who has since become a position holder is an own purchase and is `:nc` (4.1, N-12) | 04 section 7.4 decision-table row 2 |
| E7 | The attributed position is active at crediting time (a non-active hint is dropped and `attribution_conflict` flagged) | `ord/attribution.ts` |
| E8 | The sale is not under an unresolved `sale_flag` decision that staff chose to act on | Section 7 |
| E9 | The market allows the commission type (Bangladesh gate) | 04 section 12 |

Duration limits, proposed (all PROPOSED DEFAULT (configurable); NEEDS COUNSEL on permissibility per market):

| Limit | Mechanism | State |
|---|---|---|
| Maximum paid cycles | `recurring.max_paid_cycles`, mandatory | Specified in 04 |
| Maximum months from first sale | `recurring.max_months` in 04 section 7.2, mandatory alongside `max_paid_cycles`, the cap being whichever is reached first | Adopted in 04, provisional until D-T-07 (BM-04; N-02) so annual and quarterly plans cannot pay for decades; enforcement in 4.5 |
| Refunded cycle consumes its index | A refunded or charged-back cycle keeps its `cycle_index`; the cycle is not re-earned | Proposed (BM-05) to stop refund and re-buy loops |
| Re-subscription after expiry | A new subscription after `expired` or `cancelled` is a new first sale; cycle count restarts only if the gap exceeds a tenant setting, else it continues the prior count | Proposed (BM-05); guards against cancel and resubscribe loops |
| Plan change | Cycle count continues across plan changes within the same offering; which policy's cap then applies to the continued index is UNRESOLVED (04 section 7.4, D-T-07; 07 D-T-07 recommends the first-sale policy's cap, NEEDS COUNSEL C-07) | Proposed (BM-06) |
| What is never clawed back | Earned cycles of a subscription that later expires or is cancelled by the customer | 04 section 6 |

### 5.6 Where each parameter in this section is configured

| Item | Home |
|---|---|
| `refund_hold_days`, recurring switch and cap, campaign window | `offering_policy_version.content` (layer B) |
| Rates, ranks, caps, reversal policy | Plan version (layer A) |
| `commerce.dunning_policy`, `commerce.member_pending_display`, `commerce.enabled`, `commerce.inquiry_retention_days`, `payouts.request_mode` | Tenant settings (new keys PROPOSED in 04; no defaults) |
| `payouts.market_policy`, `payouts.bank_detail_cooling_off_hours`, `payouts.shared_account_threshold`, `payouts.dormant_after_days`, `disputes.policy`, `adjustments.policy`, `write_offs.policy`, `customers.reassignment_rule`, `orders.attribution_precedence`, `orders.restocking_fee_volume_effect`, `money.rounding_mode` | Existing tenant settings (`ten/settings.ts`; A06 2.5, A07 2.5) |
| Withholding, guardrail and filing values | Market pack rows |

---

## 6 Worked numeric examples (all ILLUSTRATIVE: configurable examples, not shipped defaults; DEC-14, X-11)

Conventions: fictional currency CU with two minor digits (1.00 CU = 100 minor). Rates are decimal strings. Tax is shown as zero so the arithmetic is visible; real tax treatment is NEEDS COUNSEL. No withholding is applied; withholding is a market pack value (A07 3.6). The family names are fixtures.

### 6.1 Direct sale of a one-time licence (rate 0.200000 on family `fx_direct`)

Setup: price 100.00 (10,000 minor), net of tax; policy `commissionable: true`, `volume_per_unit.from = amount`, `refund_hold_days = null`. Plan: `pay.retail_margin` rate "0.200000" on a customer-orders measure of family `fx_direct`. Seller member S, end customer C.

| Step | Result |
|---|---|
| Payment succeeded | `sale` S-... amount 10,000; order line volume 10,000; estimate row 2,000 (20.00) = 10,000 x 0.2 |
| Period commit | `final` row 2,000; ledger `run_committed` credits `payee_payable` for S by 2,000 (together with S's other lines) |
| Payout settled | Status Paid (statement level) |

Refund variants for the same sale:

| Variant | When | Outcome |
|---|---|---|
| A | Refund requested before release (hold = 7 days in this variant) | Sale voided locally; Cancelled is derived from the voided sale (no estimate and no order exist, so no `estimate_void`); no ORD event |
| B | Full refund after ingestion, before the run | Line volume reversed to 0, no result line for the sale; estimate_void, Cancelled |
| C | Full refund after commit, S's payable still 2,000 (batch not yet instructed) | Next run carries a clawback origin line -2,000; pass 11 nets it: payable 2,000 to 0; status Reversed |
| D | Full refund after payout settled; S earns 5,000 (50.00) in the next period | Clawback -2,000 nets against 5,000: payable 3,000 (30.00), receivable 0. If S earned nothing, `clawback_receivable` 2,000 remains and nets the next positive earning; never a bank debit |
| E | Amount-only refund of 40.00 without lines | Not supported in v1 (blocks runs with an `unreversed_event` exception); issue a full refund and a new sale if appropriate |

### 6.2 Monthly subscription with a recurring cap (price 30.00, rate 0.200000, `max_paid_cycles` 3)

Policy: `recurring.enabled = true`, `max_paid_cycles = 3` (`max_months`, also mandatory under BM-04, is 6 here and not binding); `recurring.family` is the same family `fx_sub` as the first sale (a different renewal rate needs a second family named in `recurring.family`, 04 section 7.2). Hold 0.

| Cycle | Day | Payment | Sale kind and `cycle_index` | SKU | Commission |
|---|---|---|---|---|---|
| 1 | 0 | succeeded | first, 1 | `<sku>` | 6.00 (3,000 x 0.2 = 600 minor) |
| 2 | 30 | succeeded | renewal, 2 | `<sku>:r` | 6.00 |
| 3 | 60 | failed; subscription `past_due`; dunning | none | none | none |
| 3 | 63 | retry succeeded in grace; subscription `active` | renewal, 3 | `<sku>:r` | 6.00 |
| 4 | 90 | succeeded | renewal, 4 | `<sku>:nc` (4 greater than the cap) | 0.00; sale and revenue still recorded |
| 5 | 120 | failed; grace elapses Day 127 | none | none | none; subscription `expired`; earned cycles not clawed back |

Total commission 18.00 on 4 paid charges (120.00 revenue). Variations: refund of cycle 2 gives a clawback of -6.00 for that sale only and cycle 2 keeps its index (proposed rule BM-05); customer cancels after cycle 2: `cancel_scheduled`, no cycle 3, 12.00 earned stays; chargeback on cycle 3 (after commit): clawback -6.00 and the subscription becomes `cancelled`.

### 6.3 Referral and team on one customer sale (not available in a Bangladesh market; counsel-gated)

Tree: member B (seller) is sponsored by A, who is sponsored by O. Customer sale 100.00 (10,000 minor) credited to B. Rules (illustrative): direct `pay.retail_margin` 0.20 to B; `pay.percent_by_level` levels ["0.050000", "0.020000"] on a group measure of the same family.

| Payee | Rule | Arithmetic | Amount |
|---|---|---|---|
| B | direct | 10,000 x 0.20 | 20.00 |
| A | level 1 | 10,000 x 0.05 | 5.00 |
| O | level 2 | 10,000 x 0.02 | 2.00 |
| Total commission | | | 27.00 = 27 percent of net sale |

The amounts are plain rate x base arithmetic, not engine output. The level semantics (`packages/engine/src/primitives/unilevel.ts`) and the cap's allocation among payees were not executed (UNVERIFIED), so these figures are not a fixture until the plan simulation has been run (hook H22). A and O see a period-level statement line with a per-level explanation, not a per-order row. Affordability guard (layer A `cap`): if total commission may not exceed 0.25 of total net sales in the period with `residue: breakage`, then 27.00 on 100.00 of sales is reduced by 2.00 in total (27.00 less 25.00), and the removed 2.00 is not earned. How the 2.00 is split among payees, and the rounding, depend on the cap method and were not executed. That is a company-level budget control, and the plan simulation must show which payees are reduced.

### 6.4 Service project with three milestones (quote 1,200.00; family `fx_service` rate 0.100000)

| Milestone | Invoice | Payment | Sale kind | Commission |
|---|---|---|---|---|
| 1 | 480.00 (40 percent) | paid Day 0 | milestone | 48.00 |
| 2 | 360.00 (30 percent) | paid Day 20 | milestone | 36.00 |
| 3 | 360.00 (30 percent) | unpaid at project end | none | none (no sale, no order) |

Milestone 2 later refunded in full: clawback -36.00 by the normal path. A 100.00 goodwill credit on milestone 2 is an amount-only refund: not supported in v1; PROPOSED DEFAULT is full refund plus a corrected invoice. Each accepted milestone is its own order (BR-ORD-04, 04 section 4.8).

### 6.5 Performance bonus (ladder rank "fx_active", `pay.flat` 50.00)

Rank requirement (illustrative): customer-order volume at least 500.00 in the period and at least 3 distinct customers (`count.customers` with a per-customer minimum of 20.00). Bonus: `pay.flat` amount 5,000 minor to each member holding the rank.

| Member | Customer volume | Distinct customers | Qualifies | Bonus |
|---|---|---|---|---|
| M | 620.00 | 4 | Yes | 50.00 |
| N | 700.00 | 1 | No (customer count) | 0.00 |
| P | 480.00 | 5 | No (volume) | 0.00 |

Own purchases do not count (`orders: customer`). Members see their paid-as rank fact for committed periods; they are not shown "next rank" or targets (X-01).

### 6.6 Campaign window (extra family `fx_camp`, rule pays 0.050000 on it)

`cat` writes two map rows for the offering's SKU through the volume setter, which has no `valid_to` input (4.8): a campaign row valid from Day 28 with volumes `{fx_direct: 10000, fx_camp: 10000}`, and a reversion row valid from Day 42 restating `{fx_direct: 10000}`; the reversion start closes the campaign row (two weekly periods, Days 28 to 41). A customer order credited on Day 30 earns the extra 5.00 (10,000 x 0.05); an order credited on Day 27, or on Day 42 or later, does not. Both rows must be written before Day 28, and until the reversion row's start no other volume change for this SKU can be scheduled (422 `VALID_FROM_INVALID`). If the extra family rule is not already in the active plan, a new plan version is needed first (section 4.8 option 2).

### 6.7 Allocation of a period line to orders (rounding)

A committed line of 10.00 (1,000 minor) for one payee and rule, with three contributing orders of equal volume, is allocated by largest remainder so the parts sum exactly to the line: 334, 333, 333. Remainder ties break by a stable order key; the exact tie-break for allocation is not fixed in 04 (the engine splits use payee position id ascending, A02 3.5) and must be written into the T4 allocation spec (item for 06). If the stored compact trace lacks `orders` for a rule, the job writes `sale_reconciliation.state = unreconciled` and alerts (04 sections 5.1, 12; the 04 V7 spike in T0).

---

## 7 Integrity controls (§15)

Principle: the platform shows indicators and routes decisions to people; it does not produce verdicts (X-10, FR-CPL-010, A11 CF-21). Automatic denial of a commission is allowed only as a tenant-configured guardrail with a visible override. Controls below map each risk to a technical control and to the existing cpl guardrails.

### 7.1 Existing cpl guardrails and indicators (what is already built)

| Control | Where | What it does | Status |
|---|---|---|---|
| `enrolment_only_pay` (BR-GRD-01) | `m/cpl/guardrail-checks.ts:115` | At plan time: a bonus whose base is only enrolment counts, or flat or one-time pay gated by a rank that needs only enrolment, is blocked where the market pack says so | Mechanism built; no `guardrail_rule` row ships, so nothing evaluates (A06 3.6) |
| `starter_kit_volume` (BR-GRD-03) | `guardrail-checks.ts:116` | Warns and logs when personal volume credits `starter_kit` item class | Same |
| Fee or deposit block (BR-GRD-02, CMP-14) | none | Not built; needs counsel | Join stays free until a check exists |
| Override | `POST /v1/guardrail-decisions/:id/override`, `override.approve`, step-up, justification 20..2000 chars, approver not evaluator nor rule author (`0306`) | Controlled exception, always visible in compliance reports | Built |
| R1 customer share, R2 personal-use share, R3 payout source mix, R4 qualification by purchase (active distributors and late threshold-crossing orders), R5 earnings distribution | `packages/compliance/src/r1..r5.ts`; `m/cpl/compute.ts` | Indicators with drill-down; thresholds are tenant settings `compliance.*` with no default (`m/cpl/inputs.ts:15-27`); unset threshold omits the figure | Built, but fed only by imported `cpl_fact_*`; no live writer exists (A06 3.6; A05 2.1 `source native` has no writer) |
| Duplicate-participant signals | `m/par/signals.ts`; kinds `identity_ref`, `payment_fingerprint`, `address`, `device_id` (`m/par/schemas.ts:7`); `participants.duplicate_matching` | HMAC digests per tenant and kind; matching participants open a `duplicate` case; `hold_activation` | Built for enrolment |
| Related-party blocks, adjustment policy | `adjustments.policy`; `staff_related_users`; `payout_hold` | Related account or new account payee blocked or needs two approvals; holds with independent release | Built |

Gap that this document raises: the company's own sales will not reach R1-R5 unless a native writer feeds `cpl_fact_participant`, `cpl_fact_order`, `cpl_fact_payout_line` from `sale`, `sales_order` and committed runs. 04 plans no such bridge and neither does any other sibling: a grep on 2026-11-30 finds `cpl_fact` nowhere in 04 and 06, 07 D-T-18 and B.14 name N-05 but schedule nothing, and 02 R15.4 lists the disclosure link slot only. Without it the compliance indicators required by section 8 cannot be shown for the company's own network. Item N-05 (section 14); minimal design below.

### 7.1a Minimal design for live compliance facts (N-05; PROPOSED)

§15 asks for transparent earning disclosures and L2 and BM-35 require the disclosure to come from R5 over real facts. R1-R5 read only `cpl_fact_*` rows by input batch (`apps/api/src/modules/cpl/inputs.ts` `loadFacts`: `WHERE batch_id = ANY(...)`), and a native row has `batch_id` NULL by CHECK (`0004_import_compliance.sql:92-150`), so native rows are not read today. This is a build item beyond the brief's §7 and §12; it is scoped here only because the disclosure and the §15 indicators depend on it (§19 items 9-10).

| Item | Design |
|---|---|
| Tables fed | `cpl_fact_participant` (source `native`) from `participant` and position: `type_code`, `counts_as_end_customer`, `can_earn`, `enrolled_month`, `servicing_ref`, `market_id`. `cpl_fact_order` from `sales_order`, `order_line` and `sale`: `order_ref`, `order_date`, `buyer_ref`, `amount_minor`, `volume_minor`, `purpose` (`customer`, or `personal` for own purchases), `is_starter_kit` (false), `refunded_minor`, `refund_month`. `cpl_fact_payout_line` from committed `result_line`s: `bonus_type`, `source_kind` mapped from the rule kind (retail margin to `retail_sale`; level, generation, override and differential rules to `downline_volume`; pool to `pool`; matching to `match`; clawback to `clawback`; the mapping is UNVERIFIED against what R1-R5 expect), `source_order_ref` where the trace has it |
| Cadence | At run commit, by the same post-commit job that writes `final` rows (04 section 5.1 item 5) |
| Reader change | Facts of a batch never change once loaded (BR-IMP-04, migration 0031) and the reader selects by `batch_id`. PROPOSED: a native load writes a synthetic input batch per committed period, or `loadFacts` is extended to read native rows; either is an `inputs.ts` change for 04 to scope |
| Table grants and guards (verified) | `nmp_app` already holds `SELECT, INSERT, DELETE` on the three tables (`0006_row_security_grants.sql:134`) and the tables accept `source = 'native'` with `batch_id` NULL (`0004_import_compliance.sql:92-150`). The immutability guard `cpl_fact_batch_guard` covers only rows with a batch (`0031_cpl_inputs_integrity.sql:97-122`, comment "Native facts (no batch, release B) are not covered here"), so native rows are deletable unless the design adds a guard or an append-only job discipline: a design point for 04, UNVERIFIED |
| Owner and increment (PROPOSED; not yet in any card) | Owner 04. Increment T4, before the T4 earnings screens ship any disclosure link. 04 section 17 T4 scope must add "native `cpl_fact_*` writer (03 section 7.1a)". 06 section 5.5 must add a card, id proposed `TF-EARN-19` (next free after TF-EARN-18): post-commit job writing `cpl_fact_participant`, `cpl_fact_order`, `cpl_fact_payout_line` for a committed period, plus the reader change; its migration (guard and, if a synthetic batch is chosen, the batch function) takes a number from the T4 spare range (0947 is the only T4 spare left: 04 section 4.9 moved 0944 to T2); exit criterion "R1-R5 over native facts of the seeded corpus equal the imported-fact goldens (hook H15) and a re-run of a committed period writes no duplicate rows" |
| Default if the founder or architect declines to schedule it | Fallback below applies and is recorded in 07 D-T-18 as the default: no earnings figure and no disclosure on any surface, R1-R5 reported as unavailable for the company's own network, and GL-07 stays blocked |
| Fallback if not built | Publish no earnings figure and no disclosure to prospects and no aggregate or comparative figure to members (L2, GL-07 scope); the indicators for the company's own network are reported as unavailable. 06 carries this as a condition of GL-07 |


### 7.2 Risk to control map

| Risk (§15) | Technical control (new unless stated) | Anchor | Decision path | Status and gaps |
|---|---|---|---|---|
| Self-referral and own-purchase manipulation | Own purchases are `:nc` for every family (4.1, N-12); `orders: customer` measures ignore own orders; a buyer who holds an active position is credited to own position by ORD. At checkout compare buyer digests with the link owner's signals and raise `sale_flag` `self_purchase` (04 section 12.1). Fallback when no comparable signal exists (manual transfer, provider returns no fingerprint, buyer gave one email): a first sale is flagged for review (`shared_signal_digest` on a device digest, or `velocity_ip_hash`) when link owner and buyer share a device or IP hash captured at checkout (no IP hash is persisted on `sale` or `checkout_session` in 04, so this is UNVERIFIED as buildable beyond the ephemeral `public_rate_bucket`; 04 section 12.1); for a manual payment the second approver must confirm the payer's identity against the link owner's before approving, and the confirmation is recorded in the approval evidence | `m/ord/attribution.ts` step 1; `participant_signal` | Staff decide flag with SoD (`sale.flag.decide`); no automatic effect on volume or commission (D-14 default, 7.3) | Signal kinds today are `identity_ref`, `payment_fingerprint`, `address`, `device_id` (`m/par/schemas.ts:7`); there is no email or phone kind. 04 section 12 offers a new kind or a hashed `buyer_email_hmac` field on `checkout_session`. PROPOSED decision (N-07): add kinds `email_hmac` and `phone_hmac` to `participant_signal` by an additive migration in T2, and use `payment_fingerprint` only where the provider returns one (UNVERIFIED); the fallback above covers the rest. Test H19. |
| Fake or zero-value sales | Reject volume above 0 with amount 0 (ORD has no such check, A05 section 7); trials are `:nc`; manual payments need evidence plus a second approver; the paid amount must equal the derived amount (04 section 9.5); staff-created or imported sales with net at or below `commerce.flag_thresholds.net_floor_minor` are flagged as `zero_value_volume` (04 section 12.1; no default, X-11; unset turns the indicator off and the flag queue says so) | `pmt` pre-check; `approval` CHECK | none (hard validation) | New |
| Duplicate transactions | Unique keys: provider event, `payment_id`, `pay:<payment_id>` order key, renewal key, refund `request_key`; `receive()` natural key; changed body is 409 | 04 section 9.3; A05 3.7 | none | Existing plus new |
| Artificial subscription activity | `sale_flag` indicators (the closed list of 04 section 12.1, thresholds in tenant settings, no default; mapping in 7.3): `refund_loop` (subscribe and refund or cancel loops per payer fingerprint hash); many first sales with one payer or one address; renewals paid from the same instrument as the seller; short-lived subscriptions that end right after the last paid cycle in the cap (`cap_edge_cancel`) | `sale_flag.indicator` | Staff decision; confirmed flag leads to refund or cancel through normal approval | New; `packages/compliance` R5 hard-codes `BANDS`, a known X-11 violation to fix, not copy (04 section 12) |
| Referral and click farming | Postgres-backed velocity counters per IP hash, link and email hash; honeypot; click counts indicative only; conversion counted from orders with a hint | `public_rate_bucket`; `signInRateLimit` pattern | none | New (existing limiter is in memory, `lib/web-security.ts`) |
| Recruitment-only structures | PROPOSED, not built: a plan-authoring policy that no bonus is triggered by enrolment alone. Today the only check is the `enrolment_only_pay` guardrail (`m/cpl/guardrail-checks.ts:115`), which evaluates nothing because no `guardrail_rule` row ships; the engine supports `count.enrolled`, `volume.enrolled_group` and `pay.fast_start` (`packages/engine/src/plan.ts` PARAMS). `enrolment_only_pay` and `starter_kit_volume` guardrail rows requested from counsel; member-invite links ship OFF; copy rules of section 8 | `m/cpl/guardrail-checks.ts`; X-17 | Compliance approver | Mechanism built, rows absent; the authoring policy is Not built (04 section 12 words it as existing: N-11); T0 requests counsel-confirmed rows (04 T0) |
| Unauthorised withdrawals | Step-up on payout request; bank-detail cooling-off (`payouts.bank_detail_cooling_off_hours`), shared-account review (`payouts.shared_account_threshold`), related-party approver exclusion, signed instruction pinned to the bank-detail version, notifications on request and on bank-detail change, holds | `m/pay/*`; A07 3.3-3.4 | Different person approves the batch (`payout.approve`) | Existing; SEC-B4-1..6 repros re-run before T4 (04 T0) |
| Commission manipulation by staff | Policy and price changes are approved immutable versions; commission-bearing `product_volume_map` written only through `cat`; raw volume route two-person controlled (D-06); reconciliation and invariants jobs; audit chain | 04 sections 7.3, 12; `0203` | `policy.approve` | New |
| Refund abuse (buy, earn, refund) | Refund hold days; clawback via `order_line` or `restatement`; receivable netting; indicators `seller_refund_rate` and `refund_loop` (7.3) | A05 3.5; A06 3.4 | Refund approval by a different person | Hold default is 0: the control exists only if the founder sets it (BM-02) |
| Wash purchases by members to qualify | Qualification counts customer volume only; R2 and R4 indicators; `limit.max_share_from_purpose` | Section 4.7; `plan.ts` | Compliance review | Needs R2 and R4 over live facts (N-05) |
| Income claims in member content | Claims scanner before any member-authored or resource content is published; approved-claims catalogue; `resource.approve` second person | Section 8; 04 T9 | Content approver | New; no scanner exists (A06 3.6 point 4) |
| Public abuse of checkout and inquiry | Rate limit, honeypot, generic errors, bot-protection vendor decision, mailbox proof for joins | 04 section 16.2 | none | New; SEC-BM-5 and `TRUST_PROXY` fixed first |
| Integrity of money | Nightly invariants: sum of `final` rows equals `result_line` sum per run and rule; no order without sale or sale without payment; ledger debits equal credits; audit chain verify; alert reaches a real channel | `sale_reconciliation`; existing daily audit job | Finance | New; alert route today ends in an outbox row and a log (A08) |

### 7.3 Name mapping onto the `sale_flag` indicator codes of 04 section 12.1 (decision T-ADR-14)

04 section 12.1 is the one closed list (11 codes, thresholds are tenant settings under `commerce.flag_thresholds` with no default; an unset threshold turns the indicator off and the flag queue says so, X-11). The eight working names this file used before are mapped below; the 03 names are retired. Response rule for every row (D-14 default, X-10): a flag queues a staff decision (`sale.flag.decide`, a different person, `sale_flag` kind `decision` with `approval_id`); it has no automatic effect on volume, on commission, on a payer or on a seller. `confirm` leads to a staff-requested refund or cancellation through the normal approval, which reverses volume (open period) or becomes a clawback (committed period) (04 section 5.2). An open flag does not hold the sale in the next committed run (04 section 5.2 "Flags do not hold money (D-14)"; `payout_hold` is per payee only).

| 03 working name (retired) | 04 section 12.1 code | Signal (see 04 for inputs and threshold keys) | Response (D-14 default) | Where eligibility can change |
|---|---|---|---|---|
| `own_instrument_match` | `self_purchase` (high) | Buyer is the seller, or buyer and seller share a digest of kind `identity_ref`, `payment_fingerprint`, `address` or `device_id` | Queue a staff decision; no automatic effect | Only if the N-12 fixed rule applies: 04 section 7.4 decision-table row 2 sends an order whose buyer holds an active position, or is linked to the seller by an integrity signal, as `:nc` at ingestion (provisional until D-T-10). That is a rule of the table, not a flag outcome. Its signal-link limb turns an indicator into an automatic zero-commission result, while X-10 allows automatic denial only as a tenant-configured guardrail with a visible override; whether that limb ships, or is replaced by flag plus staff decision, goes to D-T-10 and counsel. How a guest buyer is recognised as a position holder is UNVERIFIED (04 section 7.4 row 2) |
| `shared_device_cluster` | `shared_signal_digest` (medium, device digest) and `velocity_ip_hash` (low, IP hash) | Several first sales of one seller share a digest, or checkouts from one IP hash in a window | Queue a staff decision; no automatic effect | Only if D-14 Option A is chosen (open flags become a `comp` run-review item that the preparer must decide before commit; 04 section 14; touches `comp` through a SQL contract and needs an E-row in 04 section 13.2). No IP hash is persisted on `sale` or `checkout_session`, so a long-window IP cluster is UNVERIFIED as buildable (04 section 12.1) |
| `rapid_refund_pattern` | `seller_refund_rate` (medium) | Refund or chargeback rate of one seller's sales above a tenant threshold in a window | Queue a staff decision (review the seller); no automatic action | none |
| `subscribe_cancel_loop` | `refund_loop` (medium) | Subscribe, refund or cancel cycles per payer fingerprint hash in a window | Queue a staff decision; no automatic effect on the payer or on recurring eligibility | Only if D-14 Option A is chosen, and then only by the staff decision on the run-review item; recurring eligibility itself stays E1-E9 of 5.5 |
| `cap_edge_cancel` | `cap_edge_cancel` (low) | Subscriptions cancelled right after the last commissionable cycle, in volume | Informs cap design; no effect on any sale | none |
| `zero_value_volume` | `zero_value_volume` (high) | A staff-created or imported sale with volume above 0 and net at or below `commerce.flag_thresholds.net_floor_minor` (unset turns the indicator off). A checkout payment of amount 0 with volume above 0 never reaches this indicator: it is a hard 422 in the `pmt` pre-check | Queue a staff decision; no automatic effect | none |
| `manual_payment_unmatched` | `manual_payment_unmatched` (medium) | A manual transfer recorded with no matching reference or amount | No sale exists until staff reconcile (a sale is created only from a verified or approved payment, 04 section 4.5), so there is nothing to hold; the flag carries `payment_id` | none |
| `velocity_links` | `velocity_ip_hash` (low) | Click or checkout velocity per IP hash or per link above a threshold | Queue a staff decision. Throttling of public routes is the separate rate limiter (`public_rate_bucket`, 04 section 12 "Referral/click farming"), not a flag outcome; click counts stay indicative only; no commission effect | none |
| (none in 03) | `duplicate_charge` (medium), `amount_mismatch` (high), `illegal_event` (medium) | Duplicate charge within a window; success event amount or currency differing from the derived amount; event rejected by the payment transition table | Queue a staff decision; no automatic effect on commission (the payment-side handling is in 04 sections 9.5 and 9.6) | none |

Two lists no longer coexist: 03 section 7.2 and hooks H14 and H19 now use the 04 codes. Indicator thresholds are tenant data; none ships (X-11).

---

## 8 Earnings disclosure and no-guaranteed-income language rules

Consistent with the claims policy established on the marketing sites by commits `ff0eb74`, `8a55d7d`, `b2931ad` (A10 3.4, 9.1) and with X-01, X-02, X-10, X-11, X-21, BR-HON-01, BR-HON-02. Tags: [R] repo-established, [P] PROPOSED DEFAULT (configurable), [C] NEEDS COUNSEL.

### 8.1 Rules (apply to public pages, member app, resources, emails, scripts, onboarding, statements)

| # | Rule | Tag and source |
|---|---|---|
| L1 | No income projection, earnings estimator, "potential", "illustrative earnings", "you could earn" table, lifestyle imagery implying income, or leaderboard of recruits anywhere | [R] X-01, BR-HON-01; A10 9.1 rule 1 |
| L2 | Any earnings figure shown to prospects or members comes from real payouts, includes low and zero earners, and links the published disclosure; with no published disclosure, show no earnings figures to prospects (a member's own committed statement is the member's record: scope and PROPOSED reading in GL-07, 10.3) | [R] X-02, BR-HON-02; A10 9.1 rule 2 (prospect-facing). Disclosure content and format per market: [C] (AQ-06 for US) |
| L3 | No guarantee of income, results, retention or fee waiver; a disclaimer line is a supplement, never a licence to publish figures | [R] `8a55d7d`, §15; A10 9.1 rule 3 |
| L4 | State that results vary and that commissions require real sales to real customers; no wording that a purchase is required to earn | [R] A10 9.1 rule 12; BR-GRD-03; [C] wording |
| L5 | Recruitment is not presented as a source of product revenue; revenue narrative rests on customer purchases; team-commission copy is secondary and factual | [R] §15, X-17, A10 9.1 rule 9 |
| L6 | Never "lifetime", "residual" or "passive" for commissions unless the configured recurring policy exactly says so, with its cap | [R] A10 9.1 rule 9; §7 |
| L7 | No claim that the plan is legal, compliant or "not a pyramid scheme", no "FTC compliant" | [R] X-10; `8a55d7d`; [C] |
| L8 | No scarcity counters, "instant" activation, SLA or time-bound promises unless operations measure and meet them | [R] `8a55d7d`; A10 9.1 rule 5 |
| L9 | No third-party certification, accreditation, "audited", "verified" or "on-chain" badge without a linked proof; the portal i18n catalogues are scanned for `filed\|certified\|certificate\|zertifiziert\|bescheinigung`, so learning completion is a "completion record" | [R] `b2931ad`; `apps/web/src/features/portal/i18n/i18n.test.ts:55`; 04 section 16.2 |
| L10 | No invented contact, mailbox, chat, address or "we will email you" step the system cannot perform (wire real mail first) | [R] `ff0eb74`; A10 9.1 rule 7 |
| L11 | Testimonials, case studies and metrics are real and consented, or the page shows a visible sample notice | [R] `b2931ad`; A10 9.1 rule 8 |
| L12 | Rates, thresholds, cadence and minimum payout are not hand-typed in copy; if shown, they render from the approved configuration and are omitted when none exists | [R] X-11; [P] A10 9.1 rule 10 |
| L13 | No membership fee, tier price or refund promise in member-facing copy unless the product has it | [R] `8a55d7d`; BR-GRD-02; [C] |
| L14 | Do not use "wallet" in `apps/web/src`; use "Earnings & payouts" and the label set of 3.5 ("Payable now", "Approved earnings to date", "Paid so far", "To be recovered"); avoid "estimate", "target", "project", "potential", "could earn", "streak", "leaderboard", "ranked among". This collides with this file's own vocabulary: member-visible labels must not contain "project" or "target" (the code value `delivery_mode` `project` and the "Project-based" pricing type stay internal; use "fixed deliverable" or "milestone-based", 2.1 wording note). The regex runs over SC-37, SC-18, SC-19, SC-20, SC-21 and every English and German i18n catalogue entry | [R] `refused-content.test.ts`; `team-rank.test.tsx:160`; `apps/web/src/features/overview/overview.test.tsx:168`; changing the regex needs a recorded decision (E-ADR-16) |
| L15 | Withdrawals are requests that feed the next batch; no instant-withdraw promise or countdown | [R] X-23; `apps/web/src/features/payouts/payouts.test.tsx:90` (body text must not match `/wallet\|countdown\|cut-off in/i`; A07 3.9) |

### 8.2 Proposed statements (headings only; wording and whether each is a legal obligation NEEDS COUNSEL)

| Statement | Tag | Where shown | Source of facts |
|---|---|---|---|
| Earnings are not guaranteed; commissions depend on customer purchases | [R] the no-guarantee rule; [C] obligation and wording | Offering "Sell" screen, onboarding, resources | L3, L4 |
| How and when commissions are calculated, approved and paid (period, review, payout) | [P]; [C] | Earnings & payouts help | Section 5 |
| Reversal on refund, cancellation or chargeback, including recovery from future earnings | [P]; [C] | Member agreement, Earnings screen | Section 5.4; BR-REV-07, BR-REV-09 |
| Link to the published earnings disclosure | [R] "linked when one exists" (BR-HON-02) | Every screen that shows earnings figures | BR-HON-02 |
| No joining fee (only while true) | [P] statement; BR-GRD-02 blocks fees but does not require a statement; [C] | Join page | BR-GRD-02 |

### 8.3 What may be shown, by audience

| Audience | May see | May not see |
|---|---|---|
| Public visitor | Offering content, price plans [P]; refund and cancellation terms, customer terms [P] (wording [C]) | No commission figures by default [P]: PROPOSED DEFAULT (configurable) (X-01, X-02, X-11; 04 section 11.1). L12 would allow a rate rendered from approved configuration; 02 G9 (commission-rate display) and A10 9.1 rule 10 are [P] and open. "Earn" language, member stories about earnings, any figure not tied to a published disclosure [R] (L1, L2) |
| Prospect on a join page | What members do, what is sold, agreement headings [P]; disclosure link when one exists [R] (BR-HON-02) | Earnings figures [R] (L1, L2); plan structure marketed as income, recruit-based copy [R] (L5, X-17) |
| Member (portal) | Commission rule text for eligible offerings, rendered from the approved plan, no computed per-sale amounts or calculators [P] (`commerce.member_rate_display`, off by default, 04 section 4.2); own sales and statuses [P]; committed earnings [R] (X-02); a "calculated, not final" figure only if `commerce.member_pending_display` is on [P], which needs D-04 and counsel C-21 [C] (with it off: 5.1a); derived "Payable now", "In transit", "To be recovered", "Paid so far" and "Approved earnings to date" [R] (A07 3.9; labels in 3.5) | Rankings of members, recruit counts as achievements, targets, projections [R] (X-01, BR-HON-01); other members' earnings [P] (row security, H8) |
| Staff | All amounts including estimates, reconciliation rows, flags [P] | none beyond permissions; support sessions never see write permissions [P] (04 section 10.2) |

### 8.4 Enforcement points

| Point | Mechanism | State |
|---|---|---|
| Static tests on copy | `refused-content.test.ts`, `team-rank.test.tsx`, `overview.test.tsx`, i18n tests; changes to these tests need a recorded decision (E-ADR-16) | Existing |
| Claims scanner for member-authored or admin-authored content before publish | New scanner using the L-rules; `resource.approve` second person; applies to offering content and every `resource` kind (the 12 kinds of 04 section 4.8: banners, social posts, videos, sales scripts, WhatsApp messages, email templates, FAQ and the rest), to lesson text and to the title, caption and transcript of any promo or lesson video. The scanner reads text only: a video file or an image is not machine-scanned, so the approver reviews it by eye before `approved`, and L1, L2, L8, L11 apply to what is said or shown in it (PROPOSED). Video hosting (outbound link, same-origin file, or external embed) is 07 D-T-35 (OPEN); the choice changes the CSP and the privacy review, not these rules | New, before T9 (04 T9) |
| Approved-claims catalogue | FR-CPL-011 (release tier V1) | Not built |
| Published earnings disclosure | Built from R5 over live facts (needs the native fact writer designed in 7.1a, N-05); stored as `document.class 'disclosure'` (`0004_import_compliance.sql:7`) | Document class exists; content NEEDS COUNSEL; writer Not built; fallback is no figure (7.1a), carried by GL-07 |
| Retire or rewrite the static partner site | `site/network.phoyev.com` still carries an estimator, invented statistics, "not an MLM" and a crypto-wallet payout promise (A10 sections 5 and 8; `site/network.phoyev.com/digital-products/index.html:591`, "linked bank account or crypto wallet", conflicts with X-03); no link may point to it before rewrite | Open |

---

## 9 Customer refund policy as a configurable object

### 9.1 Why an object

§4 and §15 require "clear customer refund policies". The repo has no policy (CMP-07 candidate, AQ-12 India only, BD-14 secondary; A11 CF-22). 04 holds only `refund_hold_days` in the policy version. This section proposes a `refund` block inside `offering_policy_version.content` (a v2 of the content schema; item N-04) so the policy is immutable, approved by a second person, hash-pinned, and shown to the customer at checkout. No numeric value or lawful stance ships as a default; three structural fields are fixed by 04 section 9.4 and BR-REV-06 (`refund.partial`, `refund.method`, `chargeback.handling`).

### 9.2 Fields (PROPOSED DEFAULT (configurable): every policy field is unset except three structural fields fixed by 04 section 9.4 and BR-REV-06 (`refund.partial`, `refund.method`, `chargeback.handling`); publishing an offering with an unset required field is refused 422)

| Field | Allowed values | Meaning | Default |
|---|---|---|---|
| `refund.mode` | `refundable_within_window`, `refundable_until_use`, `non_refundable_stated`, `quote_terms` | Headline stance shown to the customer. `non_refundable_stated` is selectable only after counsel confirms it is lawful in the market | required, no default, NEEDS COUNSEL |
| `refund.window_days` | integer or null | Days from the window start in which a refund is accepted | unset |
| `refund.window_basis` | `paid_at`, `access_granted`, `delivery_accepted` | What starts the window | unset; NEEDS COUNSEL (D-R1) |
| `refund.applies_to` | subset of `first`, `renewal`, `milestone`, `one_time` | Which charges are covered | unset |
| `refund.conditions` | `none`, `unused_access_only`, `deliverable_not_started` | Usage conditions | unset |
| `refund.partial` | `whole_line_only` | v1 supports whole line or quantity refunds only (04 section 9.4) | `whole_line_only` |
| `refund.method` | `original_method`, `manual_with_evidence` | Gateway refunds go back to the original method; manual transfers are refunded manually with evidence and a second approver | `original_method` |
| `refund.decision_sla_days` | integer or null | Time to decide a request; shown to the customer. BD-14 records a 72-hour complaint response in Digital Commerce Guidelines (secondary, not read in the primary) | unset; NEEDS COUNSEL |
| `cancellation.effect` | `end_of_paid_period`, `immediate_with_refund_rules` | When a subscription stops after the customer cancels | unset |
| `cancellation.auto_renew_notice_days` | integer or null | Reminder before renewal charge (§4 renewal reminders) | unset; NEEDS COUNSEL |
| `chargeback.handling` | `treated_as_refund_cancel` | Fixed by BR-REV-06 | fixed |
| `hold.refund_hold_days` | integer or null | Same as `refund_hold_days` in 04 (commission hold before the order exists); independent of the customer's refund window | null (0 days) |

Consistency rules enforced at publish (422): a hold above 0 requires a plan with `crediting_event = fulfilled` (04 section 5.4); a recurring policy requires `cancellation.effect` and `cancellation.auto_renew_notice_days` set; `refund.window_days` must not be shorter than the hold if the company wants a refunded sale never to reach a period (advisory warning, not a block).

### 9.3 Process (existing and proposed)

| Step | Actor | Control |
|---|---|---|
| Customer asks for a refund or cancellation | Customer, via the token status page cancel request or the inquiry channel; staff may file directly | Token page is read-only status plus cancel request (04 section 15) |
| Request filed | Staff (`refund.request`) | Line level; unique `request_key` per payment; refund total may not exceed paid minus prior refunds (cap check in `pmt`, 04 section 9.4) |
| Decision | A different person (`refund.approve`, step-up); no small-amount shortcut | X-23 |
| Refund executed | Gateway refund with idempotency key, or manual refund with evidence | `PaymentGateway.refund` |
| Commission effect | ORD event after the verified refund event | Section 5.4 rows 4-9 |
| Records | `refund_request`, `refund_event`, audit event | 04 section 4.3 |

### 9.4 Customer-facing record

The checkout pins `offering_policy_version_id` (and therefore the refund block hash) in `checkout_session` and in `sale`. 04 section 9.4 records customer acceptance as `agreement_acceptance` rows for the buyer participant per `agreement_version`, but `agreement_version` has no kind: `agreement_acceptance` is per participant and per market version, and `currentVersion` takes the latest published version of a market regardless of kind (`m/par/agreements.ts` `currentVersion`), so a member agreement and a customer terms document cannot coexist there. Proposal (N-04): record customer terms acceptance (terms version content hash and timestamp) on `checkout_session`, a new table in T2, leaving `agreement_version` for member agreements.

---

## 10 Bangladesh and other-market compliance checklist

Scope: facts the repo already documents (cited, screening grade), then an explicit NEEDS COUNSEL list. I add no outside legal claim. Do not quote BD-06 (withholding rate) or BD-08 (localisation) as facts in product copy or contracts (A11 section 9 item 2). The launch market itself is undecided: FD-02 open; repo scoring puts Bangladesh-MLM 1.45, Bangladesh single-level affiliate 2.35, India 3.20 (A11 BD-19, R75).

### 10.1 Repo-documented Bangladesh facts and what the design does with them

| ID (A11 2.5) | Fact as documented | Repo source | Stated confidence | Design consequence (repo-established unless marked) |
|---|---|---|---|---|
| BD-01 | Multilevel Marketing Activities (Control) Act 2013 requires a licence for any MLM activity | `research-completion/70_*` section 1 | Secondary, consistent | DEC-20/X-20: no multi-level plan for a Bangladesh market; gate designed in T0 (04 section 12) |
| BD-02 | Unlicensed operation: 5-10 years' imprisonment and fine up to Tk 50 lakh (R51 says up to 10 years) | R70 section 1; `RESEARCH/51` section 3.2 | Secondary, two sources | Founder and vendor exposure are counsel questions (AQ-BD-02, AQ-BD-04) |
| BD-03 | Four licences in 2014, none renewed after 2015, none since; ministry: "no legal MLM business"; a 12 Nov 2026 search found no new licence or law after 2022 | R70 section 1.1 | "Absence of news is weak evidence" | A licence is not assumed obtainable |
| BD-04 | Digital Commerce Operational Guidelines (4 Jul 2021): MLM or network businesses cannot be managed through digital commerce or e-commerce; six e-commerce MLM sites ordered shut (Jul 2022) | R70 section 1 | Secondary; guideline PDF not read | An online store plus a referral network is exactly the pattern the repo flags: NEEDS COUNSEL before any Bangladesh checkout is public |
| BD-05 | Bangladesh Bank circular 10 Mar 2025 treats MLM, pyramid and Ponzi schemes as money-laundering risks; only licensed institutions may take deposits | R70 section 1 | Newspaper reporting; circular not read | Joining stays free; no member funds held (X-03) |
| BD-06 | Withholding on commission 10 percent under s.94 Income Tax Act 2023; MFS agent commission 10 percent under s.90; non-resident 20 percent; no-TIN uplift none found; return form and deadlines not found | R70 section 2; PD-04 section 3.2 "Sourced, to confirm" | Secondary only | No rate ships (DEC-14); pack row only after a Bangladeshi tax adviser confirms (AQ-02/03, AQ-BD-05) |
| BD-07 | Personal Data Protection Ordinance 2025 (No. 61 of 2025) gazetted Nov 2025; fines 1-2 percent of turnover (2-5 percent for significant data fiduciaries) | R70 section 3 | Secondary | PRV (access, correction, erasure by pseudonymisation) exists; processor duties AQ-05 |
| BD-08 | Localisation: strict reading says "confidential" and "restricted" data stay in Bangladesh (18-month grace to about May 2027); narrow reading (government statement 25 Oct 2025) says no blanket localisation, restrictions for NID, biometrics and similar | R70 section 3; DOQ C-14, AQ-13 | Open; counsel (AQ-BD-06) | Region decision OQ-19/OQ-38; no BD hyperscaler region found (BD-10); backups and exports follow BR-DAT-09 |
| BD-09 | Amendment Ordinance 2026 (No. 23, 5 Feb 2026) on data residency; one source reports a replacing Act (Apr 2026) | R70 section 3 | Unconfirmed | Same |
| BD-11 | bKash Corporate Disbursement is offered for payments to employees, "distributors' sales officers" and "partners"; no API or eligibility terms found | R72 section 2 | Unknown; no provider has answered in writing (AQ-01 launch blocker) | Payout rail unsupported: `BankDetails` has only `iban` and `local` (`lib/bank-crypto.ts`); deferred to AQ-BD-01 |
| BD-12 | SSLCommerz onboarding lists trade licence, TIN and bank details; no business-type restriction on the page read; Nagad and BEFTN not read | R72 section 2 | Unknown | Live collection adapter sandbox-only until AQ-01 and counsel (04 section 9.2) |
| BD-13 | Bangladesh Bank licenses payment service providers for e-wallets and warns against unauthorised online payment platforms | `RESEARCH/51` v0.2 section 5.2 | Excerpt; context only | Reinforces no stored value |
| BD-14 | Complaint response 72 hours and refund within 10 days on delayed delivery appear for e-commerce sellers | PD-04 section 3.2; R78 section 3 | Secondary; refund item appears only in 10-R | Refund fields in 9.2 are unset; do not hard-code |
| BD-15 | Currency BDT, minor unit poisha (2 digits) | `apps/api/src/modules/ten/iso4217.ts` line 5 (verified); R78 | Verified for the code; fiscal year to confirm | Market currency |
| BD-16 | Language Bangla; TIN capture; NID is restricted data under the narrow reading; Bengali font named in UI direction; repo locales are `en`, `de` only | R78; PD-04; `lib/locale.ts:8` | Plan only | Bangla locale deferred (04 T11); disclosure language duty NEEDS COUNSEL |
| BD-20 | Single-level affiliate pack BD-AFF "not specified for build": guardrail Blocked for any component that pays on a participant's recruits' sales or on recruitment; only if counsel answers AQ-BD-01 favourably | PD-04 section 3.2; R70 section 5; `MONEY.md:445` | Conditional | Single-level only. Which single-level types fit (direct, direct referral, others) is for counsel; the 4.9 reading is inference |
| BD-21 | Open counsel questions: AQ-BD-01 single-level outside the 2013 Act; AQ-BD-02 vendor exposure; AQ-BD-03 new licensing round or law after 2022; AQ-BD-04 Bangladeshi founder exposure; AQ-BD-05 return form and deadlines; AQ-BD-06 localisation | R70; DOQ AQ-13 | Open | All gate the Bangladesh market |
| (code) | X-20 / DEC-20 is not enforced in code: grep finds no Bangladesh gating; only `BDT: 2` and a test fixture market `BD` | A11 section 4; A06 section 8 | Verified | T0 designs the market gate; enforced before a Bangladesh market exists (04 section 12) |

Research limits stated in the repo: all legal and tax content is secondary, undated in places, written by one AI system and never reviewed (FD-07); research covers physical-goods MLM and e-commerce affiliate models only (A11 BD-22 and section 5).

### 10.2 Other-market facts the repo documents

| Market | Documented | Source | Use here |
|---|---|---|---|
| India | Recommended first pack, compliance-led (DEC-21, Proposed, FD-02 open); open items AQ-10 (monthly personal purchase requirement to earn), AQ-11 (in-country storage scope, DPDP interaction), AQ-12 (buy-back and cooling-off, GST on commission, Form 26Q layout); pack mechanism built, IN-2026.0 values exist only as a test fixture and must not ship until a chartered accountant confirms | DOQ section 7; A11 sections 2.4, 8.2; `0700_bmkt_packs.sql:1-4` | R75 scores three options (India 3.20; Bangladesh MLM operators 1.45; Bangladesh single-level affiliate 2.35). Of the two markets it scores, India is the only one not excluded by the legal gate (legal viability 4; "moderate, not strong", viable only for a compliance-led offer); R75 does not rate multi-level pay as such, and no other market is scored (UNVERIFIED); every value is pack data |
| United States | AQ-06 earnings-claim rulemaking status (priority of FR-CPL-009) | DOQ line 186 | Only if the US is a target |
| Any other market | UNVERIFIED: no repo research | | A new pack and counsel work package per market (FD-02) |

### 10.3 Go-live gates (repo-established gates plus gates created by the transformation)

Identifiers are GL-nn, not G-nn: 02 uses G1-G15 for gaps (07 D-T-19 and D-T-24 cite "G7" and "G12"; they should say GL-07 and GL-12 or 02 G12 explicitly).

| # | Gate | Repo basis | Enforced by (today) | Blocks (04 section 17) |
|---|---|---|---|---|
| GL-01 | Written eligibility from at least two payment providers per market for the company's business type | BR-PAY-11, AQ-01 (launch blocker, stop trigger 1) | `provider_config` kind `payment` CHECK requires eligibility evidence fields (`0101_b1_launch.sql:28-30`) | Live adapters (T11); real money |
| GL-02 | Counsel view that calculate-and-instruct and request-driven payout do not need a licence | Q-2, Q-9, OQ-28 (dormant balances) | none | Real payouts; T4 go-live |
| GL-03 | Counsel view on single-level direct commission in Bangladesh | AQ-BD-01, DEC-20 | none in code (T0 gate design) | Any Bangladesh market; T5b |
| GL-04 | Tax adviser confirms withholding, thresholds and forms per market | FD-05, AQ-02/03, BR-TAX-01..04 | None today. `TAX_RULES_INVALID` fires only on ambiguous rules (`TAX_RULE_AMBIGUOUS`) or a threshold rule with no tax year (`TAX_YEAR_NOT_DEFINED`) (`0701_bmkt_tax.sql:205,215`; `m/comp/withholding.test.ts:166-188`). A market with no withholding rule runs with a `NO_WITHHOLDING_RULE` warning and withholds nothing; A07 3.6 item 2 says otherwise and is wrong. The go-live checklist item `tax_configuration` (`0101_b1_launch.sql:64`, `ten/checklist.ts:27`) records evidence; whether it blocks a commit is UNVERIFIED. PROPOSED new check: a T0 gate or checklist rule that fails while a live market has no confirmed (`primary_read` or `counsel_confirmed`) `tax_rule` row | First real commit |
| GL-05 | Counsel-confirmed guardrail rows (`basis_status counsel_confirmed`) written by migration | BR-GRD-01..05, FD-06, Q-1 | `guardrail_rule` empty today | Plan activation in a live market |
| GL-06 | Agreement text and customer terms, member agreement version published per market | CMP-06, BR-REG-05 (`agreement_version.acceptance_required`) | `AGREEMENT_ACCEPTANCE_REQUIRED` at enrolment | T5a join |
| GL-07 | Published earnings disclosure from real payouts incl. zero earners | CMP-05, BR-HON-02 | none; PROPOSED: no earnings figure on any surface without the native fact writer (7.1a, N-05) or a counsel-accepted alternative live source. Scope (PROPOSED reading, NEEDS COUNSEL C-12): the gate covers earnings figures shown to prospects and any aggregate or comparative earnings figure (averages, distributions, other members, team totals); a member's own committed statement and the labels of 3.5 are the member's own record, ship in T4 with the disclosure link slot (BR-HON-02 "linked when one exists"), and are not withheld by this gate. The repo basis for "no figure until a disclosure exists" is the prospect-facing rule A10 9.1 rule 2; X-02 and BR-HON-02 themselves say "link when one exists". The disclosure needs N-05, which is unscheduled today (7.1a) | Any earnings figure on a public surface; any aggregate or comparative earnings figure on a member surface |
| GL-08 | Customer refund, cancellation and auto-renewal terms per market | CMP-07, AQ-12, CF-22 | Publish gate on refund block (proposed, section 9.2) | Publishing an offering |
| GL-09 | Data location, backup region and retention decisions | AQ-04, AQ-11, OQ-19, OQ-32, BR-DAT-09 | none | Any real data |
| GL-10 | Backups, restore drill and preservation proof before any structural migration | MASTER_PROMPT §16; 04 section 13.3 | none today (`deploy/deploy.sh:32` migrates without dump) | T0 exit |
| GL-11 | Provider accounts, mail provider, bot protection | AQ-01, D-08 | none | T3 public area |
| GL-12 | Founder records amendments D-01..D-16 (04 section 14; D-01..D-09a are recorded in 07 A.4 and D-10..D-16 in 07 A.4a, each by its "Needed by" increment) including reversal of X-13, X-16/DEC-13 (D-01) | E-ADR-16; 04 section 14 | none | T1 onward |
| GL-13 | Tenant acceptance policy for the company being its own tenant | CMP-16 (founder decision, DOQ); OD-02 is audit 11's open question (A11 7.3), not a decision | none | Provisioning |

### 10.4 NEEDS COUNSEL list (not established by any repo document unless a repo ID is shown)

| # | Question | Repo ID if any |
|---|---|---|
| C-01 | Whether selling software and services (not physical goods) through a referral or multi-level network is treated as MLM in Bangladesh; whether even single-level commission needs a licence | AQ-BD-01; A11 BD-22 |
| C-02 | Founder and company exposure in Bangladesh and abroad; vendor exposure if a plan is held unlawful | AQ-BD-02, AQ-BD-04, Q-1 (stop trigger 3) |
| C-03 | Whether the Digital Commerce guideline bar on MLM through e-commerce applies to this company's own checkout | BD-04 |
| C-04 | VAT and other indirect tax on digital products, subscriptions and services; invoicing duties; treatment in the commission base | none (A11 BD-22) |
| C-05 | Consumer-protection duties for digital goods and services: refund, cooling-off, auto-renewal disclosure, cancellation, delivery timelines | CMP-07, AQ-12 (India only), BD-14 |
| C-06 | Lawfulness and wording of refund holds, non-refundable terms and "lifetime" access | D-R1, D-R2, D-R3 |
| C-07 | Whether recurring and team commissions are permissible per market, maximum duration, and treatment when a seller leaves | none |
| C-08 | Reversal of a closed period and recovery of negative balances from members, including members who leave | Q-10, D-R2, D-R3 |
| C-09 | Licensing of calculate-and-instruct and of a member-initiated payout request; unclaimed or dormant balances | Q-2, Q-9, OQ-28 |
| C-10 | Payment provider eligibility, merchant terms and cross-border or foreign-currency payment rules | AQ-01, BD-11, BD-12 |
| C-11 | Withholding on commissions, TIN requirements, return forms and deadlines; registration of independent sellers as taxpayers | AQ-02/03, AQ-BD-05, BD-06 |
| C-12 | Earnings disclosure content, format and per-market requirements; income-claim rules for advertising and Bangla-language duty | CMP-05, AQ-06, BD-16 |
| C-13 | Validity of electronic acceptance of member agreements and customer terms | none (A11 BD-22) |
| C-14 | Status of members (independent or otherwise), employment and agency implications, tax registration | none |
| C-15 | Data protection: controllership of prospect and customer data, notices, consent for marketing and cookies, retention periods, breach timelines, localisation | OQ-27, OQ-32, AQ-04, AQ-05, AQ-BD-06, BD-07..BD-10 |
| C-16 | Cookie-based attribution consent and lifetime | none (04 section 11.3) |
| C-17 | Member-invite links and recruitment-adjacent copy permissibility; whether any joining or starter-kit charge is lawful | X-17, BR-GRD-02, CMP-14 |
| C-18 | Personal purchase requirements to earn and personal-consumption thresholds | AQ-10 (India), BR-GRD-03 |
| C-19 | Guardrail rows to ship per market and their outcome (blocked, warned, reported) | FD-06, Q-1 |
| C-20 | Customer-facing and member-facing statements about legality | X-10 |
| C-21 | Whether showing a labelled "calculated, not final" commission figure to members breaches earnings-disclosure rules | D-04; X-02 |
| C-22 | Retention and erasure of inquiry data of non-participants | OQ-32; 04 section 4.6 |
| C-23 | Liability and warranty terms for software and services sold, service-level promises, intellectual property in delivered work | none |
| C-24 | Chargeback and fee allocation between company and member | none |
| C-25 | Member identity verification: whether KYC or identity-document collection is required for members or before payout, what may be stored and where (NID is restricted under the narrow reading), and whether "verified" may appear in member-facing or public copy | D-T-16 (07 WP-9); BD-08, BD-16 |

---

## 11 Documents counsel must produce (§15)

§15 asks only that member agreements, subscriptions, payment policies and marketing claims be reviewed for applicable law. The table lists the documents counsel will have to write or review and the platform behaviours each text must match. The heading outlines (22 member-agreement headings, 16 customer-terms headings, five companion documents) were not requested by the brief; they are kept in Appendix A as a starting point for counsel and may be dropped. All wording is counsel's. No counsel is engaged and none of these documents exists; this project drafts no legal text. The questions behind each document are the work packages of 07 B.11: member agreement WP-1, WP-3, WP-4, WP-5, WP-8, WP-9; customer terms WP-4, WP-6, WP-7; refund and cancellation policy WP-4; earnings disclosure WP-8; privacy and cookie notices WP-7; acceptable promotion policy WP-8. They gate GL-05, GL-06 and GL-08 (publishing offerings, joining), not the sandbox path. Mechanism today: `agreement_version` per market (document uploaded by the acting user, immutable) and `agreement_acceptance` (one per participant per version, immutable); enrolment refuses without acceptance when the current version has `acceptance_required` (`m/par/agreements.ts`; `0200_b2_participants.sql:250-288`).

| Document | Why (brief) | Platform behaviours the text must match | Counsel items |
|---|---|---|---|
| Member agreement | §15 member agreements | Participant type with `can_earn`, one position, acceptance recorded per version; commissions only on real customer sales, rule text rendered from the approved plan and policy; link kinds, cookie, `orders.attribution_precedence`, one servicer at a time, attribution fixed at order time; calculation by period, second-person commit, statement, payout request, batch approval by a different person; minimum payout, bank-detail cooling-off, holds, tax profile, withholding; reversal by `order_line` or `restatement`, receivable netted against future earnings, never a bank debit; recurring policy on or off with both caps; team commissions only where the market allows; integrity indicators, review, hold and reversal; claims rules L1-L15; no fee to join, true only while no fee exists (BR-GRD-02 unbuilt); `customers.reassignment_rule` and who earns on renewals after termination; plan notice, new agreement version, re-acceptance; statement-line dispute window (`disputes.policy`); withholding statements and year-end forms | C-01, C-07, C-08, C-13, C-14, C-17 |
| Customer terms of purchase | §15 payment policies, subscriptions | The company's own merchant account, the platform never holds funds; `price_plan` pinned at checkout, tax inclusion; hosted redirect or manual transfer with evidence; token status page (read-only plus cancel request); provisioning by a subscribed system; interval, auto-renew, reminder notice, cancellation effect; dunning, grace, expiry; the refund block of section 9, whole-line refunds in v1; trials (zero charge, conversion charge); quotation, validity, milestones, acceptance; real contact points only (L10); buyers are participants with PRV rights | C-04, C-05, C-06, C-13, C-15, C-23 |
| Refund and cancellation policy | §15 clear customer refund policies | The per-offering refund block of 9.2, a plain-language summary, how to request | C-05, C-06 |
| Earnings disclosure statement | §15 transparent earning disclosures | Source is real payouts including zero earners, period, distribution, date and version (7.1a) | C-12 |
| Privacy notices; cookie and attribution notice | §15 applicable law | Member, customer, prospect and inquiry data, retention, PRV rights; referral cookie purpose and lifetime | C-15, C-16, C-22 |
| Acceptable promotion policy | §15 marketing claims | Rules L1-L15, approved materials, the claims scanner | C-12, C-20 |

---

## 12 Business rules missing from the founder's brief (each with a proposed configurable default)

All defaults are PROPOSED DEFAULT (configurable) and carry no shipped number (DEC-14). "Home" uses the layers of section 1.2. "Blocks" uses 04 section 17 increments.

| ID | Missing rule | Why it matters | Proposed configurable default | Home | Counsel | Blocks |
|---|---|---|---|---|---|---|
| BM-01 | Commission base | Price, discount, tax and provider fees give different bases; the engine's `amount_ex_tax` is unusable (tax passed as 0n) | Net of tax and discount, before provider fees; derived by `cat` into a named volume | B | C-04 | T1 |
| BM-02 | Refund-window hold | Without a hold, a commission can be committed and paid before a refund | Hold 0 days; tenant may set per offering; needs `fulfilled` crediting for the whole market, with `fulfilled_at` = `paid_at` + hold (5.3a) | B | C-06 | T2 |
| BM-03 | Recurring on or off | §7 forbids indefinite recurring | Off for every offering; on only by explicit policy version | B | C-07 | T6 |
| BM-04 | Duration cap in time as well as cycles | Annual plans make a cycle cap decades long | Cap by cycles and by months from first sale, whichever comes first; both mandatory when recurring is on, with a publish check and a nightly invariant (4.5; schema field adopted in 04 section 7.2, N-02) | B | C-07 | T6 |
| BM-05 | Cycle counting under refunds, resubscription and policy change | Loops reset counts; a changed policy mid-series is unfair or exploitable | Refunded cycle keeps its index; resubscription continues the count unless the gap exceeds a tenant setting; a renewal takes the policy version pinned on the subscription at creation (04 sections 4.4, 7.4, T-ADR-12; member-protective; recommendation of 07 D-T-07). Founder option: "in force when the renewal payment row is created", which removes the pinned column | B, C | C-07 | T6 |
| BM-06 | Plan change and price change for running subscriptions | Upgrade and downgrade timing and commission | New plan from next renewal; no proration; existing subscribers keep their plan and price until they change it; cycle count continues | B | C-05 | T6 |
| BM-07 | Trials | Free trials can be farmed | No commission on trial; conversion charge is the first sale; trial per payer fingerprint once per offering | B, C | C-05 | T6 |
| BM-08 | Own purchase by a member | Self-dealing | Never commissionable: own volume is `:nc` for every family, with no policy flag (4.1, N-12); counts as personal use for R2; never counts toward qualification (BM-24) | `pmt` rule | C-18 | T2 |
| BM-09 | Seller terminated or leaves mid-series | Who earns renewals | Follow `customers.reassignment_rule`; no commission for a terminated position (attribution drops inactive positions) | C | C-07 | T6 |
| BM-10 | Who may sell what | Quality and compliance | Nobody until eligibility is set; eligibility may require agreement acceptance and course completion. A course requirement is selectable only after T9 ships `course_completion` (04 section 4.8); before that the field accepts participant type and agreement only. Learning paths for beginners and experienced members (`course.audience`, 04 section 4.8) are content, not a money rule: no path changes a rate, rank or payout | B | | T1 |
| BM-11 | Discounts, coupons, bundles, partner pricing | No discount object exists | No coupons in v1; a discounted charge commissions on the amount actually charged (net) | A, B | C-04 | T2 |
| BM-12 | Tax in the base and on invoices | VAT and invoicing | Commission on net; tax shown separately; invoicing duties out of scope until counsel | B | C-04 | T2 |
| BM-13 | Currency per market and FX | One market per currency | One market per currency; no FX; members earn in the market currency | C | C-10 | T1 |
| BM-14 | Minimum payout and payout cadence | Small balances and fees | Existing `payouts.market_policy.minimum_payout_minor`; unset blocks batch preparation | C | C-09 | T4 |
| BM-15 | Payout request limits | Abuse of the request signal | One open request per participant and market; step-up; no amount; cancel allowed | C | C-09 | T4 |
| BM-16 | Receivable recovery when a member leaves | Unrecoverable refunds | Receivable stays on the ledger; netted against any future earnings; write-off by case under `write_offs.policy`; never a bank debit | C | C-08 | T4 |
| BM-17 | Dormant balances | Unclaimed money | Report only (existing dormant report); no automatic action | C | C-09 | T4 |
| BM-18 | Chargeback fee allocation | Who bears provider fees | Company bears; no recovery from members | C | C-24 | T2 |
| BM-19 | Customer refund policy per offering | §15 | Section 9 object; publish refused when unset | B | C-05, C-06 | T1 |
| BM-20 | Commission on service credit notes | Amount-only refunds are unsupported | Full refund plus corrected invoice | B | | T7 |
| BM-21 | Service delivery and non-payment | Delivery may stop; commission only on paid | Commission only on paid invoices; delivery pause is a company rule, not a platform feature. Assigning a delivery team (`service_assignment`, one assignee per quote or sale, permission `delivery.assign`; 04 sections 4.8, 10.2) is operational data: it never changes attribution, volume, the sale or its commission, and a reassignment is not an event of any commission rule. Several delivery staff per quote is not designed (02 A20) | | C-23 | T7 |
| BM-22 | Quote validity, revision and acceptance | Disputes over scope | Quote versions are insert-only; acceptance creates milestone invoices; expiry date mandatory | | C-23 | T7 |
| BM-23 | Campaign terms: eligibility, stacking, budget | Campaign cost control | One extra family per campaign; listed price plans only; no stacking beyond the extra family and never on `:nc` volume; budget enforced only at the period run by `cap` or `limit.max_per_period`; window = a campaign row plus a reversion row written by `cat` (the setter has no `valid_to`; while a campaign is scheduled no other volume change for that SKU is accepted, 422 `VALID_FROM_INVALID`; 4.8) | A, B | | T2 |
| BM-24 | Performance bonus basis | Gaming and recruitment pressure | Qualify on customer volume and distinct customers only; exclude own purchases; no recruit counts alone | A | C-18 | T4 |
| BM-25 | Team depth, levels, compression | Cost and legality | Tenant-defined in plan; none in Bangladesh; compression calculation-only (X-06) | A | C-01 | T4 |
| BM-26 | Attribution policy: first touch or last touch, cookie lifetime, customer already served | Disputes among members | `orders.attribution_precedence` (existing, no default); attribution window setting (new, no default); existing servicer keeps credit unless the tenant rule says otherwise. A lead converted through `crm_set_servicer` makes the lead's owner the servicer (04 section 4.8), which then takes part in attribution only as `orders.attribution_precedence` says; a lead record is never an attribution source by itself. Attribution depends on a fixed canonical host and a working `/join/` and `/r/` route: a link printed or shared before 07 D-T-34 is decided can fail to capture attribution, so the host is fixed before the first link is issued | C | C-16 | T3 |
| BM-27 | Customer ownership and reassignment | Who owns a customer | `customers.reassignment_rule` (existing) | C | C-07 | T3 |
| BM-28 | No purchase required to earn; no starter kit carrying volume | BR-GRD-03, §15 | No required purchase; starter kit volume flagged | A, D | C-17, C-18 | T5b |
| BM-29 | What "active member" means | Eligibility to earn and to appear in team counts | Active = position status active; never based on own purchases; no activity quota; the active and inactive counts shown to members use tenant-setting definitions with no default (06 TF-EARN-09, 02 G12) | A | C-18 | T4 |
| BM-30 | Approval cadence | Latency of Approved and Paid | Weekly calendar proposal; run requested by staff after cut-off (no scheduler does it, A06 2.6); second-person commit; no commit-time target or promise is shown to members (L8, L15) | C | | T4 |
| BM-31 | Handling a flagged sale | A flag cannot stop a run by itself | Use hold days for review time; `confirm` leads to a staff-requested refund or cancel; `dismiss` clears | B, C | | T2 |
| BM-32 | Manual payments | Unmatched or duplicate transfers | Evidence required; a different person approves; unmatched transfers stay Pending | C | | T2 |
| BM-33 | Notification rules | Member trust | Hand-off to 05 (no money rule): notify on sale recorded, clawback, payout state; no marketing notices without consent | C | C-15 | T4 |
| BM-34 | Retention of customer and inquiry data | Privacy | `commerce.inquiry_retention_days` and `commerce.lead_retention_days` (new, no default; sealed lead contact, notes and communication history are nulled after it, 04 section 4.8); customers are participants under PRV; a member's lead notes are the member's record and are never commission evidence | C | C-22 | T3, T10 |
| BM-35 | Disclosure publication | Honesty policy | Annual disclosure from R5 over live facts; version and date shown; link slot on every earnings screen | | C-12 | T4 |
| BM-36 | Agreement re-acceptance on change | Binding changes | New `agreement_version` with `acceptance_required`; portal blocks selling until accepted (new check) | C | C-13 | T5a |
| BM-37 | Offsetting purchases against earnings | Not required by the brief (§19 items 9-10) | OUT OF SCOPE. Not built; no netting posting rule exists (A07 3.9 "not allowed" list; A07 C-8). Row kept only because 07 cites the ID | | C-09 | none |
| BM-38 | Member-invite links and public join | Recruitment risk | Ship OFF (`commerce.member_invite_enabled`, 04 T5a): a join that captures a referral code (the brief's `company.com/join/PHOENIX123`, §5A) is built but not enabled; enabling is per market after counsel (T5b). Open before any link is printed or shared: canonical host and `/join/` route ownership (07 D-T-34; the static site's `/join/` page collides with that path) and the member password set and recovery flow (07 D-T-33; 04 T-ADR-16 makes forgot-password required before T5a). Joining stays free; BR-GRD-02 is unbuilt | C | C-17 | T5a |
| BM-39 | Gift, family and household accounts | Duplicate-account abuse | Duplicate signal matching as configured. OUT OF SCOPE here: the household rule is deferred (A06 3.6) and not required by the brief. Row kept only because 07 cites the ID | C | | none |
| BM-40 | Legacy members and history | §2, §16 preservation | Nothing migrated or altered; existing participants stay; new offerings apply from new sales only | | | T0 |
| BM-41 | Ad spend and pass-through costs | Campaign-management services (§1 item 6) may bill media budget to the customer; commission on it would pay on money the company only passes through | Excluded from the commission base: the offering price, and so the commissionable `net_minor`, is the management fee only; pass-through media spend is billed outside the commissionable price plan or at zero volume (`:nc`) | B | C-04 | T7 |
| BM-42 | Access not provisioned, or revoked, after a paid sale (§4 "access the purchased product/service", §13 "product access") | Payment and delivery are separate facts; D-16 (04 section 14, 07 D-T-21) is OPEN | PROPOSED DEFAULT (configurable): `fulfilment_event` (04 section 4.9) is an operational record only. It never feeds crediting (the `fulfilled_at` of 5.3a is `release_at`, paid time plus hold, not a provisioning time; the two names are unrelated), volume or commission. `failed` or a long-`requested` state is a staff queue item (no alert threshold ships, X-11); if access cannot be given, a refund through the normal approval follows (5.4 rows 4-9). `revoked` on expiry, cancellation or refund follows 5.4 rows 10 and 13: future cycles stop, earned cycles are not clawed back. Platform-issued licence keys exist only if the founder chooses a `license_entitlement` table (D-16) | B | C-05, C-23 | T2 |
| BM-43 | Member verification (§13 "Members: verify") | No "verified" state is defined (02 G4, A22; 07 D-T-16) | PROPOSED DEFAULT (configurable): no stored verified state. "Verified" means mailbox proof plus agreement acceptance, each already an event (02 R13.M.3); copy uses the word only with that meaning and never as a third-party badge (L9). Payout eligibility rests on the existing controls: `payouts.market_policy.tax_profile_required`, bank-detail cooling-off, shared-account review, duplicate-case hold. No identity-document or KYC collection until counsel states what is required and where it may be stored (NID is restricted data under the narrow reading, BD-08, BD-16) | C | C-25 | T5a; T4 first payout |
| BM-44 | Collection and payout rail per market and phase (§12, §16 "real money") | Rails decide whether any real money can move | PROPOSED DEFAULT (configurable): sandbox, manual transfer with evidence and second approver, and the generic bank file only; one live adapter per market after GL-01; no Bangladesh payout rail until D-T-15 is answered; collector secrets in `payment_collector` (3.3a) | C | C-09, C-10 | T4, T11a |

---

## 13 Verification hooks for 06 (money rules that need tests)

Each row is an obligation on `06_ROADMAP_TEST_STRATEGY_AND_ROLLOUT`. Existing fixtures are cited; the rest are new. Identifiers are H1..H23 (04 uses V1-V17 for its own verification log; cited here as "04 V7").

| # | Check | Type | Existing anchor |
|---|---|---|---|
| H1 | Sum of per-order `final` rows equals the `result_line` for every direct rule of a committed run (largest remainder, tie-break fixed) | Integration plus property | none; trace spike 04 V7 |
| H2 | Refund after commit and after payout reproduce 6.1 C and D, never a bank debit | Integration | `packages/engine/test/fixtures/ts10-refund.json`, `ts11-netting.json`; `m/comp/late.test.ts` |
| H3 | `renewal_failed` is never sent to ORD and the internal source never turns `failing` | Integration | `m/ord/events.test.ts:179` (refusal pinned); new for `pmt` |
| H4 | Recurring eligibility E1-E9 table-driven, including cap boundary, refund keeps index, resubscription | Unit (pure `packages/commerce`, proposed in 04, does not exist yet) | none |
| H5 | Replay of a committed run is byte-identical after sales with `:nc` and `:nc`-free SKUs | Replay | `packages/engine/src/replay.ts`; D-B3-21 |
| H6 | Policy and price publish needs a second approver; raw volume route cannot change a commission-bearing volume without approval | Integration | `ord/routes.ts:109` (D-06) |
| H7 | `commission_status_v` returns the derivation of 5.1 for every row of 5.4, including the truth-table precedence (Cancelled, Reversed, Paid, Approved, Pending), partial reversal (`reversed_minor`, `net_minor`) and statement-level Paid across several runs | Integration | none |
| H8 | RLS: a member never reads another member's `sale` or `sale_commission`; estimates hidden unless `commerce.member_pending_display`; with it off the dashboard Pending tile shows a count and no figure (5.1a) | Isolation | `0500_b5_identity.sql` pattern |
| H9 | Copy scanners pass on all new member and public copy (L1-L15) | Static | `refused-content.test.ts`; `team-rank.test.tsx:160` |
| H10 | Bangladesh market refuses multi-level rule kinds (T0 gate) and hides the fields of 4.10 | Integration | none (A11 section 4) |
| H11 | Publish refused when refund block or recurring cap is unset | Integration | none |
| H12 | Weekly calendar timeline of 5.3 as a Playwright journey including payout request; journey 2 asserts the sale is visible at purchase and the commission amount only after commit unless D-04 is on | Browser | none; journeys 2, 4, 6 of §18 |
| H13 | Dunning: failed renewal creates no sale and no order; retry in grace creates the renewal sale once | Integration | none |
| H14 | Sale flags: `confirm` produces a refund request needing a different approver | Integration | none |
| H15 | R1-R5 produced from live facts match imported-fact goldens | Golden | `packages/compliance/test/golden.test.ts` |
| H16 | Campaign window (4.8): orders credited before the start, at the start, inside, and at or after the reversion start; a second volume row for the SKU inside the window is refused (`VALID_FROM_INVALID`); a `:nc` sale never earns campaign volume; budget reduces payouts only at the run (`cap`) | Integration | `m/ord/product-volumes.ts` (`setVolumes`); no campaign test exists |
| H17 | Recurring limits (4.5): publish refused without both `max_paid_cycles` and `max_months`; nightly invariant flags a commissionable renewal above either cap; the raw `POST /v1/product-volumes` route cannot create `<sku>:r` volume without a second-person approval | Integration | `ord/routes.ts:109` (D-06); none for the rest |
| H18 | Own purchase (4.1, E6): a buyer who holds an active position, or is linked by a signal, is `:nc` for every family; a renewal after the buyer becomes a member is `:nc` | Unit plus integration | `m/ord/attribution.ts` (source `buyer`); none for the rest |
| H19 | Self-referral signals (7.2 row 1): buyer kinds `email_hmac` and `phone_hmac` match the link owner; with no comparable signal, a shared device digest (`shared_signal_digest`) or IP hash (`velocity_ip_hash`) flags the first sale and the flag has no automatic effect on volume or commission (D-14 default); a manual payment cannot be approved without the payer-identity confirmation | Integration | `m/par/signals.ts` tests for enrolment only |
| H20 | Hold and crediting (5.3a): in a `fulfilled` market `fulfilled_at` = `paid_at` + hold (equal to `paid_at` for 0 days); a hold above 0 on a `paid` plan is refused 422; ORD never refuses an internal body | Integration | `CREDITING_EVENT_MISSING` behaviour (04 V4); none for `pmt` |
| H21 | Member financial view (3.5): "Payable now" equals `led_balance(... 'payee_payable')`, "Approved earnings to date" equals the sum of the member's committed `run_settlement`, "Paid so far" equals the settled instructions, "To be recovered" equals the open `clawback_receivable`, no route or table writes a balance, a member never reads another member's figures | Integration plus isolation | `0503_b5_self_service.sql:44-100` pattern; none for the new route |
| H22 | The 6.3 and 6.6 examples run through plan simulation; the output is kept as fixtures or the numbers are removed from 6.3 and 6.6 | Simulation | `packages/engine/test/fixtures/ts01-unilevel.json` pattern |
| H23 | Service path (3.2a, Journey 3): an inquiry and an accepted quote create no sale, order or participant; acceptance is idempotent and refused 409 against a newer quote version; the first milestone session copies the inquiry's attribution and its amount comes from `quote_milestone`, never the request; the buyer participant exists only after payment success; milestone 1 paid gives the commission of 6.4 (48.00), milestone 3 unpaid gives nothing; a declined or expired quote leaves no commission trace; delivery assignment changes no volume or commission | Integration plus browser | none (04 section 4.8; 06 W-J3 covers the money values, not the quote steps) |

---

## 14 Hand-offs to sibling documents

### 14.1 Proposed changes to `04_ARCHITECTURE_AND_DATA_MODEL` (for 07 to record; none made here; status column text says what 04 has since adopted)

| ID | Proposal | Reason |
|---|---|---|
| N-01 | Decide the default refund-hold mode (0 days versus tenant-set), and whether a hold is lawful (C-06) | Section 5.2, BM-02 |
| N-02 | Adopted in 04 sections 7.2 and 7.3 item 6, provisional until D-T-07 is recorded: add `recurring.max_months` (or an equivalent time cap) to the policy content schema, mandatory with `max_paid_cycles` when recurring is on, plus a publish check (422) and a nightly invariant (4.5) | BM-04 |
| N-03 | CLOSED: 04 section 7.2 carries `recurring.family` (mandatory with both caps when recurring is enabled) and 04 section 7.4 row 5 carries the `<sku>:r` variant; nothing to confirm | Section 4.5 limit |
| N-04 | Policy block adopted in 04 section 7.2, provisional until D-T-05 is recorded: the `refund` and `cancellation` blocks of 9.2 are in the policy content. Still open in 04 section 9.4 (T2 resolves it before the `checkout_session` migration): where customer terms acceptance is recorded, either on `checkout_session` (this file's proposal) or by an additive `kind` column on `agreement_version` with `currentVersion` filtered to the member kind (an E-row in 04 section 13.2) | Section 9.4; `agreement_version` has no kind (`m/par/agreements.ts`) |
| N-05 | Add a native writer for `cpl_fact_participant`, `cpl_fact_order`, `cpl_fact_payout_line` from `sale`, `sales_order` and committed runs, or an alternative live indicator source, so R1-R5 and the earnings disclosure cover the company's own network. Minimal design, reader change, grants and guard finding, increment (T4), proposed card `TF-EARN-19` and fallback: 7.1a. STATUS: OPEN and UNSCHEDULED in 04 section 17 and 06 section 5.5 (the edits are listed in 14.2) | Section 7.1 gap |
| N-06 | Closed in 04, provisional until D-T-07: 04 section 4.4 stores `subscription.offering_policy_version_id` and pins it at creation (T-ADR-12); a plan change pins the version in force at the change event; how the new policy's cap applies to the continued `cycle_index` is UNRESOLVED (04 section 7.4, D-T-07). If the founder answers "in force when the renewal payment row is created", the column is dropped and `cat.policyAt` is used | Section 5.4 row 22, BM-05 |
| N-07 | Decide: add kinds `email_hmac` and `phone_hmac` to `participant_signal` (additive CHECK change in T2; `identity_ref`, `payment_fingerprint`, `address`, `device_id` today) and state the fallback of 7.2 row 1 (device or IP hash flag; payer-identity confirmation for manual payments) | Section 7.2 first row |
| N-08 | Fix the allocation tie-break and the `unreconciled` alert rule in the T4 allocation spec | Section 6.7 |
| N-09 | Note that crediting event is one per plan version and market, so services and products in one market share it; state the hold rule of 5.3a (a market with any hold uses `fulfilled`; `pmt` sends `fulfilled_at` = `paid_at` + hold, equal to `paid_at` for 0-day offerings) | Sections 4.6, 5.3a |
| N-10 | Referral per-order record: extend the estimate evaluator and allocation job to a one-level `pay.percent_by_level` or `pay.override` rule with `compression: none` and no rank gate (A02 9.2), or record that referrers see period-level lines only (D-11); decide D-15 (first-order referral reading) | Section 4.3 |
| N-11 | 04 section 12 ("Recruitment-only commission") says plan authoring forbids pay on enrolment: no code does this today (`enrolment_only_pay` evaluates nothing without guardrail rows); restate it as a proposed authoring policy | Section 7.2 |
| N-12 | Adopted in 04 (flag removed from section 7.2; section 7.4 row 2), provisional until D-T-10 is recorded: an own purchase (buyer holds a position, or is linked by a signal) is always `:nc`. Open: whether the signal-link limb ships as an automatic outcome (7.3 first row, X-10) | Section 4.1 |
| N-13 | Campaign execution: `cat` writes a campaign row and a reversion row per SKU variant (the setter has no `valid_to`); state that a scheduled campaign blocks other volume changes for the SKU until the reversion start, and surface `VALID_FROM_INVALID` as a clear 422 at publish | Section 4.8 |
| N-14 | Adopted in 04 section 5.2 (precedence, `reversed_minor`, `net_minor`, statement-level Paid by time order); 06 P-9 must assert the five predicates (edit owed to 06 by 04 section 19) | Section 5.1 |

### 14.2 Items for the other siblings (edits owed; this file edits none of them)

| Sibling | Item |
|---|---|
| `02_GAP_ANALYSIS_AND_REQUIREMENT_COVERAGE` | §7 statuses map to section 5, the §7 per-transaction record to the table at the end of 4.1, §12 to section 3.5, §15 to sections 7, 8 and 10, §18 journeys to section 13 (hooks H1-H23). Label set of 3.5 in section 2.2 (the "payable now" row) and in R5.C.1, R5.C.2, R12.1 and M4: "Payable now", "Approved earnings to date", "Paid so far", "To be recovered", "In transit"; R5.C.2 subtracts `pay_payee_blockers` from `payee_payable`, but those blockers are reasons, not amounts, and 04 section 8 and 3.5 do not subtract (one definition needed). N-05 (design in 7.1a, proposed card TF-EARN-19) as a coverage gap for §15 "transparent earning disclosures", R15.4. G4 and A22: BM-43 and C-25. G11: 3.3a. G16: claims scanner scope in 8.4. G13 and G15: no money rule (14.3). Bangladesh profile and gate scope in 4.10. This file's gates are GL-01..GL-13 and its hooks H1-H23, so 02's G1-G15 keep their meaning |
| `04_ARCHITECTURE_AND_DATA_MODEL` | N-05: add "native `cpl_fact_*` writer (03 section 7.1a)" to section 17 T4 scope, with the grants and guard finding of 7.1a. Section 8: use the label set of 3.5 ("payable now" becomes "Payable now", "committed earned to date" becomes "Approved earnings to date", "paid to date" becomes "Paid so far", "receivable owed back" becomes "To be recovered"). N-04 residual: customer terms acceptance placement (03 section 9.4 here, 04 section 9.4). 7.3 first row: whether the signal-link limb of decision-table row 2 ships as an automatic outcome (X-10). Plan-change cap rule (04 section 7.4, D-T-07). BM-42 fulfilment and BM-44 rails as written |
| `05_UX_AND_INFORMATION_ARCHITECTURE` | Member copy for status labels (section 5.1), the default-off Pending display (5.1a), "calculated, not final" display, Earnings & payouts figures with the exact label set of 3.5 (replace "Earnings balance", the caption "Owed to you by <Company>" and "Approved earnings to date" defined as final rows in section 11.1; SC-37 widgets in 7.4; SC-70), claims rules L1-L15, proposed statements (8.2), member-visible labels that avoid "project" and "target" (2.1 note, L14), refund policy summary at checkout, screens hidden for a single-level-only Bangladesh market equal to the allow-list gate of 4.10, flag queue wording with no promise of a hold (7.3), notification wording (BM-33), service path screens SC-95 and SC-96 and the quote link page (3.2a) |
| `06_ROADMAP_TEST_STRATEGY_AND_ROLLOUT` | Section 13 test obligations H1-H23; counsel gates GL-01..GL-13 as exit criteria of T0, T3, T4, T5a, T5b, T6 (GL-04 needs a new check, GL-07 carries the no-figure fallback of 7.1a and its scope note). Section 5.5 T4: add card TF-EARN-19 (native fact writer; text in 7.1a), a migration from the T4 spare range (0947 only; 0944 now belongs to T2), and an exit criterion that R1-R5 over native facts equal the imported-fact goldens (H15). Section 5.8 T7: `quote_event`, `service_assignment`, `quote_id` FK, H23. W-J6 (section 8.7) and the Earnings checks of W-J2 step 15: label set of 3.5. Shadow period reconciliation of estimates against committed runs. Money-path security review before any real money (3.3a) |
| `07_OPEN_DECISIONS_AND_CONFLICTS` | N-01..N-14 (status per 14.1); D-01..D-16 from 04 section 14; founder choices on BM-01, BM-02, BM-04, BM-05, BM-06, BM-26, BM-41, BM-42, BM-43, BM-44; counsel packages C-01..C-25 (C-25 new, WP-9); single-level only for Bangladesh (repo basis BD-AFF, PD-04 section 3.2; OD-03 is audit 11's proposal); D-04 with its two options (5.1a); CF-03 and D-03 (the brief's "wallet" is replaced by "Earnings & payouts", 3.5); D-15 (first-order referral reading, 4.3). D-T-18: record N-05 as unscheduled and the default fallback "no earnings figure to prospects, no aggregate or comparative figure to members, GL-07 blocked" (7.1a). D-T-07 and D-T-10 still say 04 implements the other option; 04 now pins the version at subscription creation and has dropped the own-purchase flag. D-T-37: 04 implements option (a). D-T-36: `payment_collector` (3.3a). ID renames to follow: 07 D-T-19 ("G6 of 03 §10.3", "G7"), D-T-24 ("G12") and AS-05 ("V5 of 03 §13") now mean GL-06, GL-07, GL-12 and H5, or must carry an explicit 02 or 03 prefix |

### 14.3 Brief items checked against this file (cross-document review)

Where a brief item has a money, compliance or integrity rule it is answered in this file (column 3); otherwise it belongs to a sibling and no rule is invented here. "OPEN" means the decision row exists and no answer is recorded.

| Brief item | Status in the siblings | Where this file answers, or why it does not |
|---|---|---|
| §4 and §13 customer quotation acceptance and order tracking before a sale | Designed in 04 sections 4.3, 4.8, 15 (T7); 06 TF-QUO-01..06; 07 D-T-37 OPEN | 3.2a service path, H23, BM-21, BM-22 |
| §4 and §13 access to the purchased product or service | `fulfilment_event` in 04 section 4.9 (T2); D-16 / D-T-21 OPEN; named in 02 and 07 (grep 2026-11-30), not yet in 05 or in 06 section 5.3 (edits owed by 04 section 19) | 2.1 row, BM-42: records only, no crediting or commission effect |
| §8 CRM fields, reminders, notes | 04 section 4.8 itemises `lead`, `lead_event`; reminders in-app until E3b; notes on the lead (02 G13, an open gap for a customer who was never a lead) | No money rule. Retention in BM-34; lead is not an attribution source (BM-26) |
| §10 learning paths, quizzes, certificates | `course.audience` in 04 section 4.8; quizzes and certificates deferred, D-T-27 OPEN | BM-10 (course requirement only after T9), L9 ("completion record"); no payout rule |
| §11 resource kinds, per-offering management, videos | Itemised in 04 section 4.8; video hosting D-T-35 OPEN | 8.4 scanner scope (text only; video reviewed by eye) |
| §13 members "verify" | Mailbox proof plus agreement acceptance proposed; D-T-16 OPEN; no counsel engaged | BM-43, C-25 |
| §5A registration, `/join/<code>` link, password and recovery | Public join ships OFF; D-T-33 and D-T-34 OPEN | BM-38, BM-26 (host fixed before any link is issued) |
| §7 referral commission and §15 "transparent earning disclosures" | D-15 default recorded in 04 section 14; A2 not yet recorded; native `cpl_fact_*` writer (N-05) unscheduled | 4.3, 4.4, 7.1a (proposed card TF-EARN-19 and fallback), GL-07 scope |
| §12 and §16 real money in and out | Live collection T11a not scheduled; Bangladesh payout rail D-T-15 (default defer); collector secrets `payment_collector` (T-ADR-10), D-T-36 OPEN | 3.3a, BM-44 |
| §15 agreements, customer terms, refund policy, subscription terms, claims review; Bangladesh gate | Outline headings only (Appendix A); no counsel engaged; gate designed in 04 section 12 as an allow-list | Section 9 (refund object), section 11 (documents and work packages), 4.10 (hide rules equal the gate; residual gap NEEDS COUNSEL). This project drafts no legal text |
| §18 security vulnerabilities | Internal review plan in 06 section 10; TK-B6-20 backlog unreviewed; external penetration test optional (06 section 5.14) | 3.3a last row: security review before any real money (PROPOSED); testing itself belongs to 06 |
| §13 admin "Customers" and "assign delivery teams" | `GET /v1/customers`, no `customer.read` (04 section 10.2); one assignee per quote or sale (02 A20) | BM-21: assignment has no commission effect. No other money rule |

### 14.4 What this document does not claim

No legal conclusion, tax conclusion or rate is asserted. All repo legal content is screening grade (FD-07). No test, database or application was run to write this file; code claims were checked by reading and grep on 2026-11-30, and audit-note claims are inherited with their stated confidence. The engine examples in 6.3 and 6.6 depend on rule behaviour that must be confirmed by plan simulation (H22) before they are quoted to anyone.

---

## Appendix A Outline headings for counsel (not requested by the brief; PROPOSED starting point)

Moved from section 11. Each heading lists the platform fact the eventual text must match, so the document describes behaviour the system really has. All wording is counsel's.

### A.1 Member agreement (22 headings)

| # | Heading | Platform fact the text must match |
|---|---|---|
| 1 | Parties and definitions | Company, member, customer, offering, sale, commission |
| 2 | Eligibility and onboarding | Participant type with `can_earn`; one position; agreement acceptance recorded with version |
| 3 | No fee to join | BR-GRD-02 unbuilt: true only while no fee exists |
| 4 | Status of the member | NEEDS COUNSEL (C-14) |
| 5 | What members may sell | `offering_version.eligibility`; eligibility by type, agreement, optional course |
| 6 | How commissions work | Rule text rendered from approved plan and policy; commissions are for real customer sales |
| 7 | Referral links and attribution | Link kinds, cookie, `orders.attribution_precedence`, one servicer at a time, attribution fixed at order time |
| 8 | Commission calculation, approval and payment timing | Period calendar, second-person commit, statement, request payout, batch approval by a different person |
| 9 | Payment conditions | Minimum payout, bank-detail cooling-off, holds, tax profile, withholding, currency |
| 10 | Refunds, cancellations, chargebacks and recovery | `order_line` or `restatement` reversal, receivable netted against future earnings, never a bank debit |
| 11 | Recurring commissions | Policy on or off, maximum paid cycles, eligibility conditions |
| 12 | Team commissions | Only where the market allows; depth and rank gates in the plan |
| 13 | Integrity rules | Self-referral, fake sales, artificial activity, indicators and staff review, hold and reversal |
| 14 | Conduct and promotion rules | Section 8 rules L1-L15; approved materials; claims scanner |
| 15 | Earnings disclosure | Link to the published disclosure; no guarantees |
| 16 | Customer data and privacy | Member-entered prospect data (OQ-27); customer data controllership; PRV rights |
| 17 | Intellectual property and use of materials | Resource centre terms |
| 18 | Suspension, termination, reassignment of customers | Position status; `customers.reassignment_rule`; who earns on renewals after termination |
| 19 | Changes to the agreement and to commission rules | Plan notice (`plan.activation_notice_days`), new agreement version, re-acceptance |
| 20 | Disputes | Statement-line dispute with response window (`disputes.policy`), complaint handling, governing law (NEEDS COUNSEL) |
| 21 | Taxes | Withholding statements; year-end form availability (A07 3.6) |
| 22 | General provisions | NEEDS COUNSEL |

### A.2 Customer terms of purchase (16 headings)

| # | Heading | Platform fact the text must match |
|---|---|---|
| 1 | Who sells and who is the merchant | Company's own merchant account; platform never holds funds |
| 2 | Offerings, plans and prices | `price_plan` pinned at checkout; tax inclusion |
| 3 | Ordering and payment methods | Hosted redirect; manual transfer with evidence |
| 4 | Order confirmation and status page | Token page; read-only status and cancel request |
| 5 | Access to the product or start of the service | Provisioning by a subscribed system; milestone delivery |
| 6 | Subscriptions, renewals and reminders | Interval, auto-renew, reminder notice, cancellation effect |
| 7 | Failed payments and expiry | Dunning fixture, grace, expiry behaviour |
| 8 | Cancellation | `cancellation.effect` |
| 9 | Refunds | Section 9 fields; whole-line refunds in v1 |
| 10 | Trials | Zero charge; conversion charge |
| 11 | Service engagements | Quotation, validity, milestones, acceptance, scope change |
| 12 | Customer responsibilities and acceptable use | Company rules |
| 13 | Warranty and liability | NEEDS COUNSEL (C-23) |
| 14 | Personal data and privacy | Buyers are participants; PRV rights; retention |
| 15 | Complaints and contact | Real contact points only (L10) |
| 16 | Changes and governing law | NEEDS COUNSEL |

### A.3 Companion documents (headings)

| Document | Headings |
|---|---|
| Earnings disclosure statement | Purpose, source (real payouts), period, distribution including zero earners, how to read, what it is not, date and version |
| Refund and cancellation policy | Per offering block of section 9, plain-language summary, how to request |
| Privacy notices | Member, customer, prospect and inquiry notices (retention, rights, controller) |
| Acceptable promotion policy | Allowed and prohibited claims (section 8), channels, approvals, consequences |
| Cookie and attribution notice | Referral cookie purpose and lifetime |
