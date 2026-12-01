# Audit: Decision register and never-build conflicts

Subsystem: decision register (X-01..X-24, DEC-*, ADR-*, E-ADR-*, BR-* honesty/guardrail/reversal rules) read against the new "Digital Network Product and Services company" vision.
Date of audit: 2026-11-29. Read-only: no source file changed.

Conventions
- Evidence is `path:line - fact`. Paths are repo-relative. Abbreviations used only inside this note: **DOQ** = `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md`; **ADL** = `engineering/ARCHITECTURE_DECISION_LOG.md`; **BRU** = `product-documentation/02-prd/04_BUSINESS_RULES.md`; **R70/R72/R75** = `research-completion/70_*, 72_*, 75_*`; **R51** = `RESEARCH/51_LEGAL_AND_REGULATORY_RESEARCH (1).md` (v0.2, 266 lines; supersedes the 182-line v0.1 file).
- Classification vocabulary (as requested): **compatible** | **compatible-with-reframing** | **needs superseding ADR** | **legal-block-counsel**. Where an item has two faces I give a primary class and name the second gate.
- UNVERIFIED = not confirmed in a file I read. COUNSEL-REQUIRED = the repo says counsel/tax adviser must confirm, or only counsel can settle it. I assert no law from memory; every legal statement is "the repo document says". All repo legal research is screening grade, secondary sources, no counsel review (R70:9; `product-documentation/01-product-definition/04_MARKET_PACKS_INDIA_BANGLADESH.md:11,22`).
- PROPOSED DEFAULT = my proposal, stored as configuration, needs business confirmation. No rate, threshold or fee in this note is a fact or a recommendation.

---

## 1. Bottom line

1. The decision register is **not one thing**. Tally of the 24 refusals (table in section 3): **14 compatible** (X-02, X-04, X-05, X-06, X-07, X-10, X-11, X-14, X-15, X-23, X-24 as live invariants; X-18, X-19, X-22 dormant), **5 compatible-with-reframing** (X-01, X-08, X-09, X-12, X-21), **4 need a superseding ADR** (X-03, X-13, X-16, X-17), **1 legal-block-counsel** (X-20). X-03 and X-17 also carry a counsel gate. The four ADR items plus X-20 are where the vision genuinely collides.
2. The register was written for a **vendor selling a back end to direct-selling companies** (DOQ:26 "compensation and compliance back end", DOQ:27 "Buyer = the company; retail customers are data subjects, not users"). The new vision makes the **platform owner the operator and seller of record** of a referral-network selling business. Every refusal justified by "vendor exposure" (DEC-20, DEC-03, Q-1) changes character: exposure moves from a tool vendor to a direct operator. The repo's own text anticipates this: X-20 says "Do not sell to Bangladeshi MLM operators" (DOQ:62); R70:17 says selling the engine would be "selling a tool for an activity no one is licensed to run". Running the activity is a stronger fact pattern, not a weaker one. COUNSEL-REQUIRED.
3. **X-20 / DEC-20 is a sales-policy decision, not code.** No file under `apps/` or `packages/` blocks Bangladesh or multi-level plans per market: market code is any ISO 3166 country (`apps/api/src/modules/ten/markets.ts:97` `isCountryCode`), `market_pack` is free text 1-64 chars (`apps/api/src/modules/ten/market-routes.ts:28`), and no guardrail row of any pack ships (`packages/db/migrations/0101_b1_launch.sql:135` "No rows ship in B1"). Nothing in the platform would stop a Bangladesh multi-level plan today; the only brake is a human policy plus the generic "market must be Live" check (`apps/api/src/modules/par/enrolment.ts:31`). So "the old decision still protects us" is false; superseding it is a governance act, not a code change.
4. **The compliance machinery is real and reusable; the compliance content is empty.** Guardrail/tax/pack tables with basis status (`packages/db/migrations/0101_b1_launch.sql:136-153`), SoD-protected overrides, only two guardrail predicates (`apps/api/src/modules/cpl/guardrail-checks.ts:114-117`: `enrolment_only_pay`, `starter_kit_volume`), R1-R5 indicators. No pack rows, no fee/deposit predicate, no self-referral check for members, no earnings-disclosure publication (V1, unbuilt).
5. **Enforcement of the honesty and no-wallet principles is by tests and wording, not by schema.** The web build fails on the word "wallet" (`apps/web/src/refused-content.test.ts:6-13`), regex tests fail on "project|potential|estimate|target|rank|leaderboard" in portal/dashboards (`apps/web/src/features/portal/team-rank.test.tsx:158-160`, `apps/web/src/features/overview/overview.test.tsx:167-168`, `apps/api/src/modules/rpt/dashboards.test.ts:84`, `apps/api/src/modules/comp/portal.test.ts:63`). The founder's member nav item "Earnings & Wallet" and words like "target" will **fail CI** until a superseding ADR changes these tests. That is a deliberate tripwire working as designed.
6. **The founder's own marketing site already contradicts the register.** `site/network.phoyev.com/partner-plan/index.html` (git-tracked, deployed per `deploy/README.md:17-33`) publishes numeric commission tiers (direct 25-40 percent, team overrides to three levels, global pools), monthly volume thresholds, "Verified On-Chain" ranks, a "70% Rule", and an "Interactive Illustrative Breakdown" that sums a hypothetical monthly income. That is an income illustration (X-01/BR-HON-01 territory) and a numeric-plan publication (DEC-14 spirit; PD-01 §7 "will not claim any income outcome", `product-documentation/01-product-definition/01_PRODUCT_VISION.md:90`). Its join form country list does not include Bangladesh (US, UK, Canada, Australia, Germany, Japan, Singapore, "Other Sovereign Territory" in `site/network.phoyev.com/join/index.html`). COUNSEL-REQUIRED before any further publication.
7. **Backward compatibility is mostly guaranteed by append-only design, with three operational traps**: forward-only checksummed migrations with no pre-migration backup in the deploy path; closed CHECK lists on ledger account types, user realms and order attribution sources; and the fact that the repo is a **staging/synthetic** deployment ("No accounts exist", "no backups of the pgdata volume yet. Use synthetic data only", `deploy/README.md:40,45`). The founder's "existing members, wallet balances, histories" are **not in this repository**; whether a production system exists elsewhere is UNVERIFIED. See section 8.

---

## 2. Method

- Read DOQ, ADL, BRU in full; `product-documentation/01-product-definition/01..04`; `RESEARCH/32`, `RESEARCH/35`; R51 §3.2, §4, §5; R70, R72, R75; `engineering/MASTER_PROJECT_MEMORY.md`, `engineering/PROJECT_ENGINEERING_CONTEXT.md`; `product-documentation/09-governance/02_DECISION_LOG.md` (DEC/ADR ids cross-check).
- Code checked to confirm or refute whether each refusal is enforced: migrations 0002, 0101, 0200, 0201, 0202, 0203, 0300, 0301, 0400, 0402; `apps/api/src/modules/{cpl,ord,par,ten,prv,crm,gen,pay}`; `packages/engine/src/plan.ts`; web refused-content tests; `packages/db/src/migrate.ts`; `deploy/`; `site/`.
- Sibling audits already in `engineering/transformation/audit/` (compliance_bangladesh, ledger_payouts, plan_engine, participants_referral, portal_notifications, orders_ingestion, web_ui_system) reach consistent conclusions on X-20; I did not rely on them for any fact below.

---

## 3. The X-01..X-24 register classified

Source rows: DOQ:43-66. "Enforced by (verified)" = what I confirmed in code/tests, not what the register claims.

| ID | Refusal (DOQ line) | Enforced by (verified) | Class | What the vision needs / gate |
|---|---|---|---|---|
| X-01 | No income projections, earnings calculators, recruit leaderboards in UI or API (DOQ:43; DEC-05, BR-HON-01, FD-09) | Tests only: `apps/web/src/features/portal/team-rank.test.tsx:158-160`, `apps/web/src/features/overview/overview.test.tsx:167-168`, `apps/api/src/modules/rpt/dashboards.test.ts:84`, `apps/api/src/modules/comp/portal.test.ts:63`, `apps/web/src/features/plans/plans.test.tsx:137`. Engine has no projection primitive (RULE_KINDS, `packages/engine/src/plan.ts:21-26`) | **compatible-with-reframing** | The vision itself bans guaranteed-income claims. Reframe: dashboard "pending commissions" is derived from real transactions, not a forecast (keep it so); "network performance / growth" must be real-sales based with no recruit ranking or sign-up targets; per-offering "performance bonus" and "campaign incentive" screens must not show target/streak/rank-among wording that the regex tests forbid unless an ADR narrows them. The static marketing site breaks X-01 today (section 6). |
| X-02 | Earnings shown only from real payouts, incl. zero earners; link disclosure (DOQ:44; BR-HON-02) | R5 counts earners over the full population (`packages/compliance/src/r5.ts:76`); publication FR-CPL-009 is V1 and unbuilt (`engineering/TRACEABILITY.md:145` status "-") | **compatible** | Vision #12 asks for transparent earnings disclosures. Build FR-CPL-009 (V1) rather than invent a new mechanism. |
| X-03 | No wallets, stored value, e-pins, crypto; never hold funds; "earnings balance owed by the tenant" from the ledger (DOQ:45; DEC-03 :78, C-12 :144, K-7 :392, A-02 :253) | Ledger holds obligations only: `packages/db/migrations/0400_b4_ledger.sql:1-2,9-11` (account types `payee_payable`, `payout_in_transit`, `clawback_receivable`...; no stored-value type); web build bans the word (`apps/web/src/refused-content.test.ts:6-13`); engine rejects `pay.wallet` (`packages/engine/test/plan.test.ts:74`); no member-initiated withdrawal exists (grep of `apps/api/src`, `packages/db/migrations`: only connector/type "withdraw" for other objects); payouts are company-side batches (`packages/db/migrations/0402_b4_payouts.sql:104-157`) | **needs superseding ADR** (second gate **legal-block-counsel** for any stored value) | Vision #9 wants "available balance, pending commissions, withdrawal requests/status, refund adjustments". All of that is expressible as a **derived owed-balance + member-raised payout request approved by a second person + instruction from the company's own funds** (R51 §5.4 option 1, the "MVP default"; option 2 provider-hosted is "next step"; **option 3 platform-operated stored value is "Not in scope"**, R51:190-197). That reading needs an ADR that (a) allows the user-facing label, (b) supersedes BR-LED-03 (BRU:184) and TS-67 wording check (`engineering/context/QA.md:232`), (c) adds a request object. Any design where the company holds member money beyond an owed liability, or credits spendable on-platform balance, is COUNSEL-REQUIRED (Q-2/Q-9, DOQ:192; R51:175 "for counsel to confirm"). Crypto/e-pins stay refused (R51 option 4 "Excluded"). |
| X-04 | Never debit a distributor's bank account (DOQ:46; BR-REV-09) | Negative result becomes `clawback_receivable` netted from future pay (`packages/db/migrations/0400_b4_ledger.sql:9-11`; ADL:53 E-ADR-47) | **compatible** | Vision's "refund adjustments" and "reversed commissions" fit receivable netting. Keep. |
| X-05 | No tenant-specific code branches; extensions only as expressions/reviewed modules (DOQ:47; BR-PLN-05) | `packages/engine/test/static.test.ts:42` (TS-67 static purity) | **compatible** | "Admin adds offerings without developer changes" is the same principle: data-driven catalogue and policies. |
| X-06 | Never modify tree structure to implement a pay rule (DOQ:48; BR-GEN-07) | Sponsor/placement rows are bitemporal, supersede-only (`packages/db/migrations/0201_b2_genealogy.sql:89-101,130`) | **compatible** | Tree view is a read model. Referral-link attribution must not rewrite sponsor rows (section 8, H5). |
| X-07 | No standing vendor-staff access to tenant data (DOQ:49; BR-SEC-01) | Support-session guards (ADL:27, E-ADR-21) | **compatible** | If vendor and operator become one company, keep the separation anyway for "unauthorised access" tests. |
| X-08 | Never accept tenant id from the client (DOQ:50; BR-SEC-04) | Tenant from session (`engineering/PROJECT_ENGINEERING_CONTEXT.md:39`). **Existing exception**: public route takes a tenant slug in the body and resolves it with `tenant_by_slug` (`apps/api/src/modules/prv/portal-routes.ts:102-106`) | **compatible-with-reframing** | `company.com/join/CODE`, shareable product pages and checkout are pre-session. Reframe X-08 as "authenticated routes never take tenant from client; public routes resolve tenant from host/slug via one audited SQL function, rate-limited, same answer whether or not a match exists" (the privacy form already does this: `prv/portal-routes.ts:100-105`). Record as an ADR clarification. |
| X-09 | No ad-hoc SQL on primary for reporting (DOQ:51; ADR-11) | Replica is V1, unbuilt (DOQ:117 "Export MVP-B; replica V1") | **compatible-with-reframing** | Vision #10 wants MRR/ARR/retention/refund-rate analytics. Reframe: read models/materialised views refreshed from committed facts, or export; do not query the OLTP ledger ad hoc. |
| X-10 | Platform does not certify plan legality (DOQ:52; PD-01 p9) | Copy/UI; snapshot notice "not income projections" (`apps/api/src/modules/cpl/snapshot-row.ts:21`) | **compatible** | Vision #12 "review against Bangladesh law" is a counsel task; the product must still not say "compliant". |
| X-11 | No numeric rate/threshold/window hard-coded; values from settings/packs (DOQ:53; DEC-14) | Pack rows ship empty (`packages/db/migrations/0101_b1_launch.sql:135`); report thresholds unset = indicator omitted (ADL:17 E-ADR-11) | **compatible** | Matches the founder's "never silently invent financial policy". All defaults below are PROPOSED DEFAULT config keys with no shipped values. |
| X-12 | No % of volume pricing; no cheap one-time licence; no source/white-label edition (DOQ:54; DEC-07) | Commercial only | **compatible-with-reframing** | Concerned vendor-to-tenant pricing. In the new model revenue is the company's own product/service sales; the clause is mostly moot. Do not reuse it to constrain **member commission %** (commission is not platform pricing). Note DEC-07's "active payee" billing metric becomes irrelevant (DEC-07 row below). |
| X-13 | No native storefront, inventory, LMS, marketing automation, CRM pipelines, GL, social monitoring: integrate or drop (DOQ:55; DEC-01, DEC-06, ADR-07/08) | Absent in code: grep of `apps/api/src`, `packages/db/migrations` finds no catalogue, cart, lead, pipeline, course or quiz objects (only "catalogue" in i18n/webhook topics: `apps/api/src/modules/int/topics.ts:82`, `dist/mail-catalogue.ts`). Item class `service` exists in the product-volume map (`packages/db/migrations/0203_b2_orders.sql:11`) | **needs superseding ADR** (sub-items differ, table below) | Vision #1, #5, #7, #8 demand catalogue, checkout, CRM pipeline, LMS and resource library. Founder-decided DEC-01 is the highest-authority item overridden (DOQ:76, 97). |
| X-14 | No workflow builder; fixed approval flows (DOQ:56; DEC-11) | Fixed approvals via `approval` table, preparer != approver CHECK (`packages/db/migrations/0002_tenancy_iam.sql:70`) | **compatible** | Quotation, withdrawal and refund approvals can be fixed flows on the same primitive. |
| X-15 | No native mobile app in MVP; responsive web (DOQ:57; DEC-12) | Web only (`apps/web`) | **compatible** | Vision #11 is mobile-first **web** (bottom nav). No conflict. |
| X-16 | No customer accounts / storefront screens; only two public customer pages (DOQ:58; DEC-13) | Only public customer surface = privacy form SC-41 (`product-documentation/06-wireframes/05_CUSTOMER_WIREFRAMES.md:26`); `user_account.realm` CHECK allows only tenant/portal/vendor (`packages/db/migrations/0002_tenancy_iam.sql:39`); customers are `participant` rows created by order ingestion (`apps/api/src/modules/ord/order-ingest.ts:53`), serviced via `customer_servicing` (`packages/db/migrations/0202_b2_servicing.sql:3`) | **needs superseding ADR** (second gate: COUNSEL-REQUIRED for customer data, refund policy, consent) | Vision #1: discover > register/login > pay > access > renewal reminders, subscription self-service. Wireframes explicitly say "Customer account, order history: Not built"; "Subscription management: Not built, commerce platform holds consent records" (`05_CUSTOMER_WIREFRAMES.md:20-22`). Reuse path exists (customer already a participant; portal realm with RESTRICTIVE self policies, ADL:54 E-ADR-48) but T-B5-40 sweep and portal tests assume earning members, so a customer-facing realm is a deliberate extension. |
| X-17 | No recruiting tools; no platform-held value; no % of volume pricing (long-term exclusions) (DOQ:59; PD-01 §9) | No recruiting feature exists. Enrolment is staff-entered: `POST /v1/participants` in tenant realm (`apps/api/src/modules/par/participant-writes.ts:141`); no public self-registration | **needs superseding ADR** (second gate **legal-block-counsel** in Bangladesh) | Vision #2/#3: self-registration with referral code from a join link, WhatsApp/Facebook share, personalised landing pages. A member **join** link is a recruiting tool by any reading; a **product/service** link is a sales tool. Split: product/service referral links = compatible-with-reframing (attribution `link`/`code` already exists: `packages/db/migrations/0203_b2_orders.sql:89`); join/onboarding funnel = ADR + counsel. Vision's "recruitment alone is not product revenue" is exactly BR-GRD-01 (BRU:203). |
| X-18 | Licence lapse never blocks calculation/payout (DOQ:60; BR-LIC-01) | V1 unbuilt (no `license_entitlement` table; grep) | **compatible** (inert) | Single-company deployment; keep as dormant. |
| X-19 | Self-hosted needs no call home (DOQ:61) | V1 unbuilt | **compatible** (inert) | Same. |
| X-20 | Do not sell to Bangladeshi MLM operators; tenants cannot select Bangladesh for multi-level plans (DOQ:62; DEC-20 :94) | **Not enforced in code** (section 1 item 3). Policy only | **legal-block-counsel** (plus needs superseding ADR to re-decide FD-02) | Vision names Bangladesh law as a target. Repo research (R70, secondary, unreviewed): MLM Act 2013 licence required; four licences in 2014, none renewed after 2015, none since; 5-10 years and fine up to Tk 50 lakh for unlicensed operation (R70:15,26-28); Digital Commerce guidelines: "MLM or Network Businesses cannot be managed through DC or E-commerce" (R70:29); central bank 10 Mar 2025 circular (R70:31). R75:34-39: legal-gate score 1 for BD-MLM, excluded; BD single-level affiliate = "watch", needs AQ-BD-01. A digital marketplace with team overrides in Bangladesh is the exact fact pattern. Do **not** build BD team/override commission until counsel answers AQ-BD-01/02/04 (R70:38-41). Config-level block (below) should ship first. |
| X-21 | Do not market breadth, AI, plan legality, income (DOQ:63; PD-01 §7) | None (GTM) | **compatible-with-reframing** | The company now **sells AI products**; the clause meant "do not market our platform as AI". Restate: no AI claims about the commission platform; AI products are third-party catalogue items. Income-claim ban stays and is already breached by `site/` (section 6). |
| X-22 | AI only summarises diffs/drafts config; no model writes to plans or ledger (DOQ:64; BR-AI-01) | No AI code in repo (FR-AI-001/002 status "-", `engineering/TRACEABILITY.md:157-158`) | **compatible** | Catalogue AI products are customer deliverables, never writers to ledger. |
| X-23 | Preparer is never approver (DOQ:65; BR-ADJ-02) | DB CHECK `approval_approver_is_not_preparer` (`packages/db/migrations/0002_tenancy_iam.sql:70`) | **compatible** | Directly reusable for withdrawal approval, refund approval, quotation discount approval. |
| X-24 | Nothing overwritten: append-only genealogy, money, results (DOQ:66; PD-01 p3) | `forbid_mutation` triggers on `ledger_account` (`0400_b4_ledger.sql:23`), `result_line` (`0301_b3_runs.sql:442`), `journal_export` (`0400:215`), `order_event` insert-only (`0203:135-149`) | **compatible** | This is the backward-compatibility guarantee; see section 8. |

### 3.1 X-13 broken into its seven nouns

| Noun | Class | Reason / gate |
|---|---|---|
| Native storefront / catalogue / checkout | needs superseding ADR | Vision #1. Ingestion API + idempotency (ADR-08, DOQ:116) is reusable as the internal path from native checkout into orders. Payment-collection counterpart: provider eligibility is a **launch blocker** (AQ-01, DOQ:182) and mainstream processors restrict MLM merchants (RESEARCH/32:16: "Stripe prohibits 'multilevel marketing services offering commission or recruitment-based sales'"; R72:15-26 India provider terms). legal-block-counsel for the collection rail. |
| Inventory | compatible | Digital goods; site claims "Zero Stock" (`site/network.phoyev.com/partner-plan/index.html`). Nothing to build. |
| LMS (paths, video, quizzes, certificates) | needs superseding ADR | PD-03 row 17 "Partner" (`product-documentation/01-product-definition/03_PRODUCT_MODULE_ARCHITECTURE.md:139`). Low legal risk; claims in training content are the risk (X-01). Option: embed a partner LMS (compatible) vs native (ADR). |
| Marketing automation | compatible-with-reframing | Vision #8 needs a **resource library** (banners, decks, scripts, templates), not automation. A library with admin upload and per-offering tagging is not what X-13 refused. Approved-claims catalogue was a V1 idea (PD-03:141). |
| CRM pipelines | needs superseding ADR | PD-03 row 5 "Not built in MVP... lead scoring not recommended; contacts and reminders V1" (`03_PRODUCT_MODULE_ARCHITECTURE.md:127`); BR-DAT-08 prospect data private to distributor (BRU:256); controllership OQ-27 COUNSEL-REQUIRED (DOQ:195). Vision's 7-stage pipeline is new; lead scoring stays refused. |
| General ledger | compatible | GL **export** stays (FR-FIN-005); vision needs revenue/receivable accounts added to the sub-ledger, not a GL. |
| Social-media monitoring | compatible | Not in vision. |

---

## 4. Special attention items: detail

### 4.1 X-01 and the honesty rules (BR-HON-01/02)

- BR-HON-01 is **hard**: K-4 resolves a status inconsistency by treating it as hard because only the founder can relax it (DOQ:389). The founder's vision restates it ("no guaranteed income claims"), so no relaxation is needed; the founder did ask for things that sit next to it: "network performance", "growth", "performance bonus", "campaign incentives", tree view.
- What the tests forbid (will fail on the vision's UI copy): `project|potential|could earn|estimate|target|streak|leaderboard|top earner|rank(ed)? among|wallet` (`apps/web/src/features/overview/overview.test.tsx:168`), same set without "top earner/estimate-as-word" in portal (`team-rank.test.tsx:160`), `projection|potential|estimate|target` on API portal fields (`comp/portal.test.ts:63`), `projection|potential|estimate|target|rank|leader` on RPT figure names (`rpt/dashboards.test.ts:84`). Typical vision words that trip them: "target", "estimate", "rank", "leader", "Wallet", "growth target".
- BR-HON-02 (disclosure linked wherever earnings are shown) is V1 and unbuilt (BRU:282; `engineering/TRACEABILITY.md:145`). The vision's "transparent earnings disclosures" requires building FR-CPL-009 before public launch. The static pages already carry per-page "no income is guaranteed" text (`site/network.phoyev.com/index.html`), but there is no published disclosure document generated from real payouts.
- DIST-009 "leader dashboard on customers served" is V1 and gated by BR-HON-01 (`engineering/TRACEABILITY.md:154`); vision's "network performance" should be this, not a recruit leaderboard.
- **Classification: compatible-with-reframing.** Proposed ADR rule: "network performance = sum of attributed sales and net commission by period; no counts of sign-ups are ranked, targeted or celebrated; tree view is read-only and secondary".

### 4.2 X-03 wallet versus the vision

| Vision wording (#9) | Repo reality | Mapping |
|---|---|---|
| Available balance | Derived from postings: `payee_payable` Σ (`0400_b4_ledger.sql:9-11`); DOQ:78 "earnings balance owed by the tenant" | Reuse as is; label change needs ADR |
| Pending commissions | Results exist at run calculated/committed; no real-time per-sale pending state (event-time provisional runs = BR-PER-07, V1 unbuilt, BRU:60) | Gap: needs provisional/event-level accrual |
| Lifetime earnings | Statements derived on read, no table (ADL:54) | Reuse |
| Withdrawal request / status | None. Payout batches are created by staff and approved by a second person (BR-PAY-02, BRU:168) | New request object feeding the existing batch/instruction pipeline; approval SoD reusable |
| Transaction / commission / payment history | Ledger entries, statements, payout instructions | Reuse |
| Refund adjustments | Order-line clawback and receivable (ADL:49-50 E-ADR-43/47) | Reuse |
| Audit trail, permission controls | Hash-chained audit, RBAC | Reuse |

R51:190-197 puts "calculate and instruct" as MVP default and "platform-operated stored value" as not in scope unless a licence or licensed partner. The founder's list contains nothing that **requires** platform-held stored value. The ADR should state explicitly that "wallet" = presentation of an owed obligation, and forbid on-platform spendable balances, transfers between members, top-up, e-pins and crypto (all still refused). Legal confirmation of "owed obligation + payout on request" is COUNSEL-REQUIRED (Q-2, Q-9, OQ-28 dormant balances, DOQ:192,196).

### 4.3 X-13 / X-16 customer and catalogue surface

Reuse inventory and gaps are in section 7. The one structural decision: **who is the merchant of record and legal seller**. The register assumes the commerce platform is (`05_CUSTOMER_WIREFRAMES.md:21`). The vision makes the company the seller. That affects refunds, VAT/sales tax (not researched in repo: no hit for VAT in R70/R72/R75; see compliance_bangladesh sibling note), consumer-protection and e-commerce rules (R70:29 guidelines). COUNSEL-REQUIRED.

### 4.4 X-17 recruiting tools

- Register text is brief: "No recruiting tools; no platform-held value; no percentage-of-volume pricing" (DOQ:59), grounded in PD-01 §9 "Directions the research rules out stay out" (`01_PRODUCT_VISION.md:109 [line UNVERIFIED: file has 108 lines]`). Related: "AI recruiting content", "distributor lead scoring" not recommended (`03_PRODUCT_MODULE_ARCHITECTURE.md:159`); excluded customers "plans paying solely on recruitment" (DOQ:68).
- The vision's recruitment safeguard "recruitment-only commission" prohibited matches BR-GRD-01 and the shipped predicate `enrolment_only_pay` (`apps/api/src/modules/cpl/guardrail-checks.ts:44-100,115`). It is inert until a guardrail row exists (no pack rows ship).
- Self-referral / fake sales: related-party checks cover **staff users and their relatives** only (`apps/api/src/modules/iam/related-parties.ts:1-4`; BR-ADJ-03). Member self-referral, buyer = seller-owned account, duplicate accounts: only `participant` duplicate signals (BR-GEN-09, BRU:43) and `limit.max_share_from_purpose` (`packages/engine/src/plan.ts:24,150`). Vision #12 requires more; see section 9 rules.

### 4.5 X-20 and DEC-20 in the new setting

- DEC-20 status is **Provisional (counsel AQ-13)** (DOQ:94), not founder-decided; the founder-decided set is only DEC-01, DEC-02, DEC-17 principle, DEC-19 (DOQ:97). So the founder can revisit DEC-20 without contradicting a founder decision, but counsel gate remains.
- The register's three Bangladesh facts that bite the vision: licence regime for MLM (R70:26), e-commerce guideline bar (R70:29), payout/money-laundering framing (R70:31). Tax: 10 percent withholding is secondary only and "No rate ships until a Bangladeshi tax adviser confirms it" (R70:49,55).
- DEC-19 scoped phase-2 research to Bangladesh and India (DOQ:93), and DEC-21 recommends India first (DOQ:95; R75:44-51). The vision's market set ("Bangladesh law and other target markets") is not decided: FD-02 open (DOQ:159). Founder access is "unknown and decisive at the margin" (R75:11).
- Build-time guard proposed (config, not code branch): add market-pack guardrail rows `blocked` for any `pay.override`/`pay.generations`/`pay.matching`/`pay.differential`/`pay.percent_by_level` in a pack flagged single-level; requires a new predicate (not present in CHECKS, `guardrail-checks.ts:114-117`). R70:78-80 claims the existing model "can express single-level only as a market-level block; no new mechanism needed"; **that check does not exist in the predicate catalogue** (sibling `plan_engine.md:139` agrees). Needs counsel-confirmed basis row.

### 4.6 BR-GRD, BR-REV, BR-HON items

| Rule | Text (BRU line) | Vision interaction | Class |
|---|---|---|---|
| BR-GRD-01 | Block enrolment-only pay where banned (BRU:203; status C) | Supports vision #12 "recruitment-only commission". Predicate built; no row ships; basis C needs counsel | compatible (needs rows + counsel) |
| BR-GRD-02 | Block participant fees/deposits where prohibited (BRU:204; C) | Vision registration has no fee (site says "no fee to join", commit `8a55d7d` removed fees). **No predicate exists** (CHECKS has two entries). Needed if any "partner licence" or starter purchase is introduced (the site's "Active Partner License" tier label suggests ambiguity) | compatible, gap |
| BR-GRD-03 | Warn: starter kits with commissionable volume; personal-consumption share (BRU:205) | Member buying own digital licence for own use; predicate `starter_kit_volume` exists | compatible-with-reframing (map "starter kit" to "member's own licence purchase") |
| BR-GRD-04 | Report retail-customer share, payout-source mix, distribution (BRU:206) | Vision "focus on real sales". R1-R5 reusable | compatible |
| BR-GRD-05 | Overrides need written justification, visible (BRU:207) | Maintain | compatible |
| BR-REV-02 | Reversal alters closed period or posts adjustment = tenant policy; legally UNRESOLVED (BRU:145; C) | Refund/cancellation/failed payment after commission paid | legal-block-counsel (policy value), mechanism compatible |
| BR-REV-06 | Chargeback = refund (BRU:146) | Customer refunds | compatible |
| BR-REV-07 | Default clawback = order-line clawback vs future earnings; restatement per bonus (BRU:147; D/C) | Recurring and one-time commissions reversal; E-ADR-43 implements (ADL:49) | compatible; counsel on recovery from members |
| BR-REV-08/09 | Write-off with approval; never debit bank (BRU:148-149) | Same | compatible |
| BR-REV-01, -03..-05 | **Not in repo** (original catalogue lost, OQ-22; BRU:24,141) | UNVERIFIED: rules about recurring/subscription reversals may have lived there | UNVERIFIED |
| BR-HON-01 | no projection/calculator/leaderboard (BRU:281) | see 4.1 | compatible-with-reframing |
| BR-HON-02 | disclosure linked (BRU:282) | vision #12 | compatible; build V1 FR-CPL-009 |

BR-HON-03 etc. do not exist (BR-HON has only -01 and -02). BR-REV-02 explicitly "UNRESOLVED legally (D-R2)" and BR-PER-02 "UNRESOLVED: which event (D-R1)" (BRU:55,145): both are exactly the "refund window / crediting event" rules the vision leaves unspecified.

---

## 5. DEC / ADR / E-ADR / BR classification

### 5.1 Product decisions (DEC)

| ID | Status (DOQ) | Class | Note |
|---|---|---|---|
| DEC-01 scope narrow, commerce/LMS/CRM integrate or drop (DOQ:76) | **Decided (founder)** | needs superseding ADR | Founder-authored; the founder can supersede it. This is the root of X-13. |
| DEC-02 market-neutral core + packs (DOQ:77) | Decided (founder) | compatible | Packs carry per-country law. Preserve; BD/IN packs. |
| DEC-03 no funds/wallets (DOQ:78) | Provisional (counsel Q-2) | needs superseding ADR (+ legal-block-counsel) | See 4.2. |
| DEC-04 guardrail Moderate (DOQ:79) | Provisional (FD-06) | compatible-with-reframing | The operator is now the company; exposure Q-1 is direct. Stance needs founder+counsel re-decision. |
| DEC-05 honesty policy (DOQ:80) | Provisional (FD-09) | compatible | Restated by vision. |
| DEC-06 commerce integrated (DOQ:81) | Provisional | needs superseding ADR | Native checkout. |
| DEC-07 pricing per active payee (DOQ:82) | Provisional | needs superseding ADR | Business model changes from SaaS-to-tenants to selling products and services; "active payee" metric (DOQ:292) irrelevant. |
| DEC-08 two MVPs gated (DOQ:83) | Provisional | needs superseding ADR (status) | Already bypassed: E-ADR-07/14/20 (ADL:13,20,26) built MVP-B through B-MKT; V1 range 0800-0899 empty (`engineering/TRACEABILITY.md:87`; last migration 0705). |
| DEC-09 earnings distribution A, publication V1 (DOQ:84) | Proposed | compatible | Publication to be built. |
| DEC-10 placement trees in model (DOQ:85) | Provisional | compatible | Network tree view reuse. |
| DEC-11 no workflow builder (DOQ:86) | Proposed | compatible | |
| DEC-12 no native mobile app (DOQ:87) | Proposed | compatible | |
| DEC-13 customers not users (DOQ:88) | Proposed | needs superseding ADR | X-16. |
| DEC-14 no numeric values in docs (DOQ:89) | Decided as doc rule | compatible | Founder's "never silently invent financial policy". Note K-1: India values appear as Sourced pack data (DOQ:386). |
| DEC-17 two editions (DOQ:91) | Decided (founder) principle | compatible-with-reframing | Single-company deployment; keep one codebase. |
| DEC-18 licence lapse (DOQ:92) | Proposed | compatible (inert) | |
| DEC-19 phase 2 research BD+IN (DOQ:93) | Decided (founder) | compatible | Supplies the legal screens relied on here. |
| DEC-20 no BD MLM (DOQ:94) | Provisional (counsel AQ-13) | legal-block-counsel | 4.5. |
| DEC-21 India first (DOQ:95) | Proposed | needs superseding ADR | Market selection (FD-02) reopened by the vision; India score 3.20 vs BD-MLM 1.45 / BD-affiliate 2.35 (R75:24). |

### 5.2 Architecture decisions (ADR-01..21, DOQ:107-127)

| ID | Class | Note |
|---|---|---|
| ADR-01 modular monolith | compatible | New modules (catalogue, subscriptions, CRM, learning, resources) fit "modules own tables; facades only" (`engineering/PROJECT_ENGINEERING_CONTEXT.md:53`). |
| ADR-02 regional cells, RLS | compatible-with-reframing | Company = one tenant; keep RLS. |
| ADR-03 bitemporal genealogy | compatible | Existing referral relationships preserved (section 8). |
| ADR-04 ltree read model | compatible | Tree view; ADL:38 measured. |
| ADR-05 declarative primitives | compatible | Per-offering policies = plan versions/rules. Primitives for subscription/recurring commission do not exist (RULE_KINDS list, `packages/engine/src/plan.ts:21-26`: no recurring/subscription kind; closest `pay.retail_margin`, `pay.flat`, `pay.one_time`). |
| ADR-06 minor units, one rounding | compatible | |
| ADR-07 obligations sub-ledger, no GL | compatible-with-reframing | Account type list is closed and has no revenue/receivable-from-customer type (`0400_b4_ledger.sql:9-11`). Extending is a migration. |
| ADR-08 commerce via ingestion API | needs superseding ADR | Keep API as internal path; allow native checkout. |
| ADR-09 provider adapters, tenant-owned | compatible-with-reframing + legal-block-counsel | Payout adapters only today (sandbox, bank-file, per ADL:53). Collection adapters new; AQ-01 launch blocker. |
| ADR-10 outbox/idempotency | compatible | Directly needed for "duplicate transactions". |
| ADR-11 reporting off primary | compatible-with-reframing | X-09. |
| ADR-12 vendor access | compatible | |
| ADR-13 erasure by pseudonymisation | compatible | Customer erasure must keep ledger replay hash (MASTER memory B5 "erasure kept the M-3 replay hash"). Counsel per market (DOQ:119). |
| ADR-14 brand/market dims | compatible | Multi-market/brand. |
| ADR-15..21 | compatible | ADR-19 (OIDC) was replaced by in-app identity (E-ADR-02). |

### 5.3 Engineering ADRs that bear on the vision (ADL)

| ID | Class | Note |
|---|---|---|
| E-ADR-02 in-app identity "reverse before any production use" (ADL:8) | needs superseding ADR | Customers + members + public sign-up make this pre-production blocker concrete. |
| E-ADR-07, -14, -20 build order / whole PRD / standing permission (ADL:13,20,26) | n/a (history) | Standing permission was for staging, sandbox, no real payouts (MASTER memory:6). Do not read it as authority to change refusals. |
| E-ADR-10 numeric limits local-only (ADL:16) | compatible | |
| E-ADR-15 pack cannot go live until values Confirmed (ADL:21) | compatible | Reuse for Bangladesh. |
| **E-ADR-16 refusal list X-01..X-24 stays refused ("complete per the PRD" excludes it)** (ADL:22) | **needs superseding ADR** | This is the document that makes the refusals binding on agents; the new ADR must explicitly amend it per item. |
| E-ADR-30 Stitch designs are UI source of truth (ADL:36) | compatible-with-reframing | New nav and screens need new Stitch designs; light theme only. |
| E-ADR-36/47 one journal entry per run (ADL:42,53) | compatible-with-reframing | Commission accrual is per period run, not per sale (see section 7 gap). |
| E-ADR-38 market scope for tenant-wide objects (ADL:44) | compatible | Pattern for per-market offering policy. |
| E-ADR-43 order-line clawback (ADL:49) | compatible | |
| E-ADR-44/45 no per-order limit, no banking built (ADL:50-51) | compatible | Not needed. |
| E-ADR-48 portal realm (ADL:54) | compatible | Reuse for member pages; customer realm decision pending. |
| E-ADR-50 packs migration-only, IN fixture only (ADL:56) | compatible | BD pack would be new rows via migration after counsel. |

### 5.4 Business rules touching the vision (BRU)

| Rule | Class | Note |
|---|---|---|
| BR-GEN-01..12 (BRU:35-46) | compatible | Referral relationships, change windows BR-GEN-05 matter for "referral code captured". |
| BR-PER-02 crediting event, no default (BRU:55) | compatible; **business decision needed** | Vision: renewal and cooling-off. |
| BR-PER-03/04/05 period lifecycle, late adjustments (BRU:56-58) | compatible-with-reframing | Vision wants per-transaction commission status; map statuses (section 7). |
| BR-PER-07 provisional run (BRU:60, V1) | needs build | Source of "pending commissions" in real time. |
| BR-PTY-01/03 types flags, purpose (BRU:102,104) | compatible | member vs customer vs staff via types. |
| BR-ATT-01..04 serviced-by, attribution fixed at ingestion (BRU:112-115) | compatible | One servicer at a time; vision's "customer belongs to selling member" matches. |
| BR-RET-01..03, BR-ORD-04 idempotent orders (BRU:124,135-137) | compatible | Duplicate purchase detection beyond natural key not present. |
| BR-LED-03 no "wallet" word (BRU:184) | needs superseding ADR | With X-03. |
| BR-PAY-02,08,10,11,12 (BRU:168-174) | compatible | BR-PAY-11 provider eligibility is a go-live gate (`apps/api/src/modules/ten/go-live.ts` per ADL:21). legal-block-counsel for collection. |
| BR-ADJ-01..04 (BRU:192-195) | compatible | related-party only for staff. |
| BR-SEC-04 (BRU:242) | compatible-with-reframing | X-08. |
| BR-DAT-08 prospects private (BRU:256), BR-DAT-06 erasure C (BRU:254) | compatible; COUNSEL-REQUIRED | CRM leads. |
| BR-TAX-01..04 (BRU:157-160) | compatible | Withholding on member commission exists as pack-driven. Tax on customer sales not covered (UNVERIFIED). |
| BR-REG-04/05 market gating, agreement acceptance (BRU:283-284) | compatible | T&C acceptance at registration reuses agreement versions (`par/agreements.ts`). |
| BR-LOC-01 locale (BRU:292) | compatible | Bangla needs pack row + catalogue; sibling portal note. |
| BR-MIG-01/02 opening balances once with approval (BRU:293-294) | compatible | Safe route for importing existing members. |
| BR-LIC-*, BR-AI-01 | compatible (inert) | |

---

## 6. Conflicts the vision creates (needing explicit ADR or counsel)

| # | Conflict | Evidence | Severity |
|---|---|---|---|
| C1 | Team/network commission and member recruitment in Bangladesh vs X-20/DEC-20 | DOQ:62,94; R70:15-17,26-31,38-41; R75:17,34-39 | high (legal-block-counsel) |
| C2 | Member "wallet" nav/label and withdrawal requests vs X-03/DEC-03/BR-LED-03 and the build-time ban test | DOQ:45,78; BRU:184; `apps/web/src/refused-content.test.ts:6-13`; R51:190-197 | high |
| C3 | Native catalogue, checkout, customer login, subscription self-service vs X-13/X-16/DEC-01/06/13 | DOQ:55,58,76,81,88; `05_CUSTOMER_WIREFRAMES.md:20-22` | high |
| C4 | CRM pipeline with 7 stages vs X-13 "CRM pipelines" and PD-03 "lead scoring not recommended" | DOQ:55; `03_PRODUCT_MODULE_ARCHITECTURE.md:127`; OQ-27 DOQ:195 | medium |
| C5 | LMS with certificates vs X-13 | DOQ:55; `03_PRODUCT_MODULE_ARCHITECTURE.md:139` | medium (low legal) |
| C6 | Join-link/WhatsApp share/personal landing pages vs X-17 and "recruit leaderboard" ban | DOQ:43,59 | high |
| C7 | Member self-registration (public) vs staff-entered enrolment and X-08 | `par/participant-writes.ts:141`; DOQ:50 | medium |
| C8 | Per-sale pending/approved/paid/reversed/cancelled commission statuses vs period-run model (BR-PER-03) and one-entry-per-run ledger | BRU:56; ADL:53 | high (design) |
| C9 | Recurring commission "only with eligible live subscription" vs no subscription model; renewal_failed refused | `apps/api/src/modules/ord/event-ingest.ts:139-142`; `05_CUSTOMER_WIREFRAMES.md:21` | high |
| C10 | Founder's static partner-plan page publishes numeric rates and an income illustration vs BR-HON-01 / PD-01 §7 / DEC-14 | `site/network.phoyev.com/partner-plan/index.html`; `01_PRODUCT_VISION.md:90` | high (COUNSEL-REQUIRED before reuse) |
| C11 | Product vision documents are the only place the company is described as a vendor; changing operator status changes Q-1 vendor-exposure into direct exposure | DOQ:191 (Q-1, stop trigger 3); `02_PRODUCT_STRATEGY.md:45-50` | high |
| C12 | Pricing/revenue model (DEC-07 per active payee) irrelevant when selling own products | DOQ:82,292 | low |
| C13 | Test-enforced vocabulary ("target", "estimate", "rank", "leader") will fail CI on legitimate vision UI | tests cited in 4.1 | medium (easy once ADR exists) |

---

## 7. What works, what is incomplete, what is reusable

### 7.1 Works (verified in code/migrations)

- Append-only money and results, balanced double-entry, idempotency keys, SoD: `0400_b4_ledger.sql`, `0002_tenancy_iam.sql:70`, `apps/api/src/lib/idempotency.ts:34-57`.
- Bitemporal sponsor/placement relationships with guard trigger: `0201_b2_genealogy.sql:89-143`.
- Guardrail evaluation and decisions: immutable evaluation rows, SoD on override (ADL:53; `apps/api/src/modules/cpl/guardrails.ts`), but zero shipped rows.
- Order ingestion: natural key uniqueness (`0203_b2_orders.sql:54` inbound_event natural-key index), return/refund/chargeback/cancel events (`0203:147-149`), attribution fixed at ingestion (`0203:76,86-90`).
- Portal realm with RESTRICTIVE self policies, team view with depth policy (`apps/api/src/modules/gen/team-routes.ts:14-15,78`), "My customers" with no earnings per customer (`apps/api/src/modules/crm/my-customers.ts:13-15`).
- Withholding/year-end tax via packs; grievance register timers (CPL).
- Public tenant-by-slug pattern (`prv/portal-routes.ts:102-106`).

### 7.2 Incomplete / absent

- V1 band unbuilt: FR-CPL-009 disclosure publication, FR-CRM-003 contacts/reminders, FR-DIST-009, FR-FIN-006 credits, FR-LIC, FR-AI (all status "-": `engineering/TRACEABILITY.md:145,150,154,157-161`). No migrations 0800+.
- No pack rows (guardrail, tax, grievance) ship; India only as test fixture (ADL:56). No Bangladesh anything.
- Subscription lifecycle: `renewal_failed` event type exists in the table CHECK (`0203:148-149`) but ingestion refuses it (`event-ingest.ts:140-142`). No plan/tier/subscription, upgrade/downgrade, expiry, dunning.
- No catalogue, quotation, service order, delivery team, customer realm, lead, pipeline, course, quiz, certificate, resource library, share links, landing pages, public member registration, withdrawal request, self-referral check for members, earnings-disclosure publication.
- Real payouts: sandbox and bank-file only; "no real payouts" is a standing founder condition (MASTER memory:6).
- E-ADR-02 in-app identity must be reversed "before any production use" (ADL:8); deploy is staging (`deploy/README.md:40,45`).

### 7.3 Reusable for the Digital Product and Services model

| Asset | How to reuse |
|---|---|
| `product_volume_map` with item_class incl. `service` (`0203_b2_orders.sql:11`) | Seed per-offering commissionable amount basis; extend rather than replace. |
| Plan versions + guardrail gating + goldens + simulation (E-ADR-46) | Per-offering commission policy as plan versions; admin-controlled; evidence trail. Add subscription-aware primitive (new tier-3 module; ADL:51 pattern). |
| Order events + order-line clawback | Refund/cancel/failed-payment reversal; add subscription events. |
| `approval` + SoD + step-up | Withdrawal approval, refund approval, quotation discount approval (X-14, X-23). |
| `customer_servicing` + attribution `link`/`code` | Customer-to-member ownership and referral attribution. |
| Portal realm + team view + depth policy | Member dashboard, My Network (list + tree); remove nothing. |
| Cases (CAS) incl. disputes | Refund requests, quotation disputes, support. |
| Public slug-resolved route pattern | `/join/CODE`, shareable pages (with rate-limit and uniform response). |
| Audit hash chain, outbox, webhooks, API keys | Audit logs, payment gateway webhooks, idempotency. |
| Market packs + basis status | Per-country guardrails/tax/refund-policy content. |
| Compliance R1-R5 | "Real sales" and retail-customer-share evidence. |
| Agreement versions + acceptance (BR-REG-05) | T&C acceptance at registration; commission agreement/earnings disclosure acceptance. |

---

## 8. Backward-compatibility hazards (existing members, referral relationships, financial records, commission history)

Context first: the repo is staging with synthetic data (`deploy/README.md:40,45`; `engineering/MASTER_PROJECT_MEMORY.md:6` "Sandboxes only; no real payouts"). Founder's "existing members, network relationships, wallet balances, transaction histories" are therefore **either absent from this repo or live in a system I cannot see: UNVERIFIED**. Hazards below apply to whichever dataset is imported.

| # | Hazard | Evidence | Mitigation (design constraint) |
|---|---|---|---|
| H1 | Ledger, results, order events, relationship rows are append-only; no UPDATE/DELETE grants. Existing "wallet balances" cannot be converted in place | `0400_b4_ledger.sql:23-24`; `0301_b3_runs.sql:442`; `0203_b2_orders.sql:135-149`; `engineering/PROJECT_ENGINEERING_CONTEXT.md:51` | Import as **migration opening entries** (BR-MIG-01, BRU:293) with approval; expose new statuses as new rows/views, never mutate history |
| H2 | Migrations are forward-only and checksummed; editing a shipped file makes `migrate` refuse. Several increments edited migrations in place and had to reset dev DBs | `packages/db/src/migrate.ts:79-89`; `engineering/MASTER_PROJECT_MEMORY.md` (B6: "migrate refuses (checksum), reset needed"; B-MKT: "0701/0702 edited in place") | New migrations only (next free after 0705 is 0706; band 0800-0899 reserved, `engineering/TRACEABILITY.md:87`); never edit shipped files |
| H3 | Deploy migrates **before** the health check and rolls back only the image tag, never the schema; no backup of `pgdata` | `deploy/deploy.sh` ("Pulls the image, migrates, restarts, checks health and rolls back to the previous tag"); `deploy/README.md:45` | Expand/contract migrations so previous image still works; mandatory pre-migration dump step before any real data (the founder's "safe migrations with backups" is currently **not** implemented) |
| H4 | Closed CHECK lists: `ledger_account.type` (10 values), `user_account.realm` (tenant/portal/vendor), `order_event.type`, `sales_order.attribution_source`, `participant.state` etc. | `0400_b4_ledger.sql:9-11`; `0002_tenancy_iam.sql:39`; `0203_b2_orders.sql:147-149,89` | Altering a CHECK is a migration on a big table; plan lock behaviour; prefer reusing `portal` realm and adding account types additively |
| H5 | Attribution is set once and sponsor relationships are bitemporal with change windows; "referral code from link" must not retro-edit sponsor or committed periods | `0203_b2_orders.sql:118` (`set_once_guard`); `0201_b2_genealogy.sql:89-143`; BR-GEN-03/05 (BRU:37,39); X-06 | Capture code into sponsor relationship **at enrolment** via the existing approved path; later reassignments are change cases |
| H6 | Committed periods are frozen; new per-offering commission policies cannot reprice history. New plan versions need transition rules, simulation, golden pass, notice period | BR-PER-03 (BRU:56); BR-PLN-01/02/04 (BRU:217-220); ADL:52 | Effective-dated policies only; notice and transitions are configuration, not skipped |
| H7 | Participant type flags are immutable; types change via effective-dated new code; type changes do not re-label past orders | `0200_b2_participants.sql:85-93` comment "Flags never change"; BR-PTY-02 (BRU:103) | Introduce new types (member, customer, lead) rather than altering existing ones |
| H8 | Erasure pseudonymises payee identity but must keep ledger replay hash; new customer/lead personal data must be pseudonymisable without breaking replays | BR-DAT-06 (BRU:254); MASTER memory B5 "erasure kept the M-3 replay hash"; sibling TS-28 test gap (MASTER memory B5 open) | Keep PII out of ledger/result rows; reference by id |
| H9 | Every per-participant table must satisfy portal RESTRICTIVE policies and the T-B5-40 sweep; new member/customer routes fail the sweep otherwise | MASTER memory B5 Contracts (T-B5-40); ADL:54 | Add `portal_self` policy with each new table |
| H10 | Test tripwires (wallet word, projection words) will block CI on vision wording; relaxing them without an ADR would silently drop the honesty guarantee | tests in 4.1 | Narrow regexes by ADR (e.g., allow "Withdraw", forbid "projected"), do not delete tests |
| H11 | Existing commission history is per period run with `result_line` citing orders; there is no per-sale status field. A "commission transaction" table duplicating results would create two sources of truth | `0301_b3_runs.sql:411-442`; ADL:53 | Make the member-facing "commission transaction" a **view over result_line + payout state + clawback lines**, with `pending` = order credited, run not committed |
| H12 | Public marketing numbers (site) and platform policy can diverge; members could rely on published rates | `site/network.phoyev.com/partner-plan/index.html` | Single source: publish only from approved plan versions; remove or counsel-review current page |
| H13 | Single-tenant vs multi-tenant: vision is one company; code and RLS are multi-tenant with pooled/dedicated tiers. Collapsing is unnecessary and dangerous | `0002_tenancy_iam.sql:7-17`; ADR-02 | Keep one tenant row; do not remove `tenant_id` |
| H14 | Existing referral/dedup logic stores only HMAC digests of identity signals; cannot be used to join external member lists without the original keys | ADL:45 (E-ADR-39 "duplicate signals stored only as HMAC digests") | Re-ingest through enrolment path with signals computed again |

---

## 8b. Dependencies the vision does not state (identify, do not invent)

Missing business rules. Each is a **configuration key with no shipped value (DEC-14, X-11)**; "PROPOSED DEFAULT" names a behaviour, not a number, and needs business confirmation. Items marked [C] need counsel/tax adviser.

| # | Missing rule | Existing anchor | PROPOSED DEFAULT (behaviour only) | Gate |
|---|---|---|---|---|
| M1 | Who is seller of record and operator of the referral network (company vs members as resellers) | DEC-13 / wireframes assume commerce platform | Company sells; members are independent referrers paid commission, not resellers | [C] legal characterisation per country |
| M2 | Commission crediting event for digital sales | D-R1/BR-PER-02, no default (BRU:55,315) | Configurable per offering: payment / end of refund window / delivery; **activation refused until set** | founder + [C] |
| M3 | Refund and cooling-off window for customers; commission hold during it | BR-REV-02 C; CMP-07; AQ-12 | Commission stays `pending` until window closes; window length is a per-offering setting | [C] |
| M4 | Recurring commission duration/cap, and what happens on upgrade/downgrade/lapse | none (no primitive) | Policy field with explicit cap or explicit "none"; no recurring commission when subscription not `active` | founder |
| M5 | Team/override commission: which offerings, how many levels, per-country eligibility | existing primitives pay.override/generations/matching | Off by default; enabled per offering **and** per market pack; blocked by guardrail where pack is single-level | founder + [C] (BD) |
| M6 | Service commissions on quotations: commission base (net of delivery cost? discount?) | `item_class='service'` volume map | Base = invoiced amount net of tax, after approved discount; discount above a threshold needs second approver | founder |
| M7 | Performance bonus and campaign incentive eligibility and funding | engine caps, pools | Only on real net sales; no sign-up-count qualifiers; evaluated by `enrolment_only_pay` guardrail | founder + [C] |
| M8 | Self-referral definition and treatment (member buys through own link, related accounts) | BR-ADJ-03 covers staff only; duplicate signals | Detected -> commission held and sent to review case, not auto-paid | founder |
| M9 | Minimum withdrawal, payout cadence, KYC/tax-profile prerequisites, hold after bank-detail change | BR-PAY-08/12, 0402 | Reuse existing hold and cooling-off settings; minimums are config | founder + [C] |
| M10 | Payment-failure grace and dunning schedule; commission treatment of failed renewals | `renewal_failed` refused | Grace length configurable; commission not accrued for a failed renewal | founder |
| M11 | Customer data controllership, consent, retention, marketing consent | OQ-27, CMP-15, BR-DAT-11 | Company controller; leads private to member per BR-DAT-08 | [C] |
| M12 | Tax on sales (VAT/sales tax, digital services) | none; not researched | Tax-exclusive amounts stored; tax lines separate; no rate shipped | [C] tax adviser |
| M13 | Earnings disclosure content, cadence, audience | FR-CPL-009 V1 | Disclosure built only from real payouts incl. zero earners | founder + [C] |
| M14 | Which countries are launch markets; whether Bangladesh is a market at all | FD-02 open | No Bangladesh market `live` until counsel opinion recorded as go-live risk acceptance document | founder + [C] |
| M15 | Whether any "partner licence/fee" exists | BR-GRD-02 predicate absent | None; if introduced, blocked-by-default guardrail | founder + [C] |

---

## 9. Proposed superseding ADR set (titles and scope only)

1. **ADR-S1 Operator model.** Supersedes DEC-01, DEC-06, DEC-13, DEC-07; amends E-ADR-16. Defines company-as-seller, native catalogue/checkout/customer realm, what stays integrated (payment rails, GL).
2. **ADR-S2 Member balance and withdrawals.** Supersedes DEC-03 wording, X-03 label ban, BR-LED-03, TS-67 wording rule; keeps "no stored value, no e-pins, no crypto, no member-to-member transfer". COUNSEL gate Q-2/Q-9.
3. **ADR-S3 Referral and recruitment boundary.** Amends X-17, X-01: allows product/service referral links and an attributed join link under conditions; bans sign-up-count rankings, sign-up targets and recruitment-only pay; ties to BR-GRD-01 predicate and a self-referral check.
4. **ADR-S4 Market gating and Bangladesh.** Re-decides DEC-20/DEC-21/FD-02; adds config-level market flag `single_level_only` and a guardrail predicate; no BD team commission before counsel opinion on AQ-BD-01/02/04.
5. **ADR-S5 Commission transaction model.** Per-sale status vocabulary (pending, approved, paid, reversed, cancelled) as projection of results + payout + clawback; event-level provisional accrual (BR-PER-07); subscription-aware commission primitive.
6. **ADR-S6 Public routes and tenant resolution.** Clarifies X-08/BR-SEC-04 for pre-session surfaces.
7. **ADR-S7 Honesty vocabulary.** Narrows regex tests (X-01 reframing), keeps BR-HON-01 hard; adds disclosure publication gate before public launch.
8. **ADR-S8 Data migration and backup.** Forward-only, expand/contract, mandatory dump, opening-entry import; fixes H2/H3.

## 10. COUNSEL-REQUIRED list (this register)

AQ-BD-01..04 (R70:38-41), AQ-13 (DOQ:190); Q-1 vendor/operator exposure (DOQ:191); Q-2/Q-9 balances and payout contracting (DOQ:192); Q-10/D-R2/D-R3 reversal and recovery (DOQ:193); AQ-01 provider eligibility in writing (DOQ:182; RESEARCH/32:16); AQ-02/03 withholding (DOQ:183; R70:49-55); OQ-27 prospect data (DOQ:195); OQ-28 dormant balances (DOQ:196); ADR-13 erasure per market (DOQ:119); e-commerce/consumer protection and VAT on digital sales (not researched in repo: UNVERIFIED); marketing claims on `site/` (C10).

## 11. UNVERIFIED

- Whether any production dataset (members, balances) exists outside this repo.
- BR-REV-01/-03..-05, BR-RNK-01..04, BR-PAY-01/-03..-05, BR-DAT-01/-02/-04/-05, BR-REG-01..03, BR-TRM, D-R5 and about 22 rules: lost with the original catalogue (OQ-22; BRU:24; DOQ:238). Subscription-related reversal rules may have lived there.
- Whether `tax_rule`/guardrail pack rows exist in any non-fixture database (migrations ship none).
- Content of Bangladesh Digital Commerce guideline PDF and the 10 Mar 2025 central bank circular (R70:29,31 state "not read").
- Whether any counsel or tax adviser has been engaged since the docs were written (FD-04/FD-05 open, DOQ:161-162).
- `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md` is a digest "Draft, not approved" (DOQ:3); the canonical log is `product-documentation/09-governance/02_DECISION_LOG.md`; I cross-checked ids only (DEC-01..14, 17..21 present).

## 12. Evidence index

- Register and decisions: `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:43-66,76-97,107-127,144,150,159-166,182-196,357,382-397`
- Engineering log: `engineering/ARCHITECTURE_DECISION_LOG.md:8,13,16,17,20-22,26,36,42,44,49-56`
- Business rules: `product-documentation/02-prd/04_BUSINESS_RULES.md:24,35-46,55-60,102-115,145-149,168-174,182-184,192-195,203-207,242,254-256,281-284,293-294,315-324`
- Product definition: `product-documentation/01-product-definition/01_PRODUCT_VISION.md:26-27,37,70,90,94-103,109 [line UNVERIFIED: file has 108 lines]`; `02_PRODUCT_STRATEGY.md:45-50,64-74`; `03_PRODUCT_MODULE_ARCHITECTURE.md:127,131,139,141,159`; `04_MARKET_PACKS_INDIA_BANGLADESH.md:22,83-98,110`
- Research: `RESEARCH/32_CRITICAL_FINDINGS_EXECUTIVE_REPORT.md:16,18`; `RESEARCH/35_OPEN_DECISIONS_FOR_FOUNDERS.md:16-24,34`; `RESEARCH/51_LEGAL_AND_REGULATORY_RESEARCH (1).md:163-197`; `research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:9,15-17,26-31,38-41,49-55,78-80`; `75_MARKET_RESCORE_BANGLADESH_INDIA.md:17,24,34-39,44-51`; `72_PAYMENT_AND_PAYOUT_PROVIDER_SCREEN_BD_IN.md:15-26,32-36`
- Code: `packages/db/migrations/0002_tenancy_iam.sql:39,70`; `0101_b1_launch.sql:135-153`; `0200_b2_participants.sql:85-93`; `0201_b2_genealogy.sql:89-143`; `0202_b2_servicing.sql:3`; `0203_b2_orders.sql:11,54,76-90,118,135-149`; `0301_b3_runs.sql:411-442`; `0400_b4_ledger.sql:1-24,215`; `0402_b4_payouts.sql:104-157`; `packages/db/src/migrate.ts:79-89`; `packages/engine/src/plan.ts:21-26,150`; `packages/engine/test/plan.test.ts:74`; `packages/engine/test/static.test.ts:42`; `packages/compliance/src/r5.ts:76`; `apps/api/src/modules/cpl/guardrail-checks.ts:44-100,114-127`; `cpl/guardrails.ts`; `cpl/snapshot-row.ts:21`; `ten/markets.ts:97`; `ten/market-routes.ts:28`; `par/enrolment.ts:31`; `par/participant-writes.ts:141`; `ord/event-ingest.ts:139-142`; `ord/order-ingest.ts:53`; `prv/portal-routes.ts:100-106`; `iam/related-parties.ts:1-4`; `crm/my-customers.ts:13-15`; `gen/team-routes.ts:14-15,78`; `apps/web/src/refused-content.test.ts:6-13`; `apps/web/src/features/portal/team-rank.test.tsx:158-160`; `apps/web/src/features/overview/overview.test.tsx:167-168`; `apps/api/src/modules/rpt/dashboards.test.ts:84`; `apps/api/src/modules/comp/portal.test.ts:63`; `deploy/deploy.sh`; `deploy/README.md:17-33,40,45`; `site/network.phoyev.com/partner-plan/index.html`, `join/index.html`, `index.html`.
