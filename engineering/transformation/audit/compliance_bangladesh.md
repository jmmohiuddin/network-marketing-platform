# Audit: Compliance, market packs and the Bangladesh position

Subsystem: `apps/api/src/modules/{cpl,cas}`, `packages/compliance`, `packages/db/migrations` (pack tables), `apps/api/src/modules/ten` (go-live gate), `apps/api/src/modules/tax` (withholding), research `research-completion/{70,72,75,76,77,78}`, `product-documentation/01-product-definition/04_MARKET_PACKS_INDIA_BANGLADESH.md`, `RESEARCH/51_*`, DEC-20 / X-20.
Date of audit: 2026-11-29. No source file was changed. Read-only audit.

Conventions
- Evidence is `path:line - fact`. Paths are repo-relative.
- UNVERIFIED = not confirmed in a file I read. COUNSEL-REQUIRED = the repo itself says counsel or a tax adviser must confirm, or I judge that only counsel can settle it. I assert no law from memory; every legal statement below is "the repo document says".
- PROPOSED DEFAULT = my proposal, to be stored as configuration, needs business confirmation. No commission rate, threshold or fee below is a fact or a recommendation.
- Research docs 70-78 are explicitly **screening grade**: desk reading of secondary sources, no Bangladeshi counsel or tax adviser has reviewed them (`research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:9`, `product-documentation/01-product-definition/04_MARKET_PACKS_INDIA_BANGLADESH.md:11,22`).

---

## 1. Bottom line

1. The repo's Bangladesh research answers a **different question** from the new vision. It asks "can we sell an MLM back end to *companies* operating in Bangladesh?" (`research-completion/70:2`). The new vision makes the platform company itself the operator of a referral-network selling business. DEC-20's reasoning ("selling a tool for an activity no one is licensed to run", `research-completion/70:17`) therefore moves from vendor exposure to **direct operator exposure**.
2. What the research says about Bangladesh, all secondary and unreviewed by counsel: the 2013 MLM Act needs a licence; four were issued in 2014, none renewed after 2015, none since; 5-10 years' imprisonment and a fine up to Tk 50 lakh for unlicensed operation (`research-completion/70:15,26-28`). The 2021 Digital Commerce guidelines say "MLM or Network Businesses cannot be managed through DC or E-commerce" (`70:29`). A digital-product marketplace with a member referral network is e-commerce. Whether the new model is "MLM" under the Act is **COUNSEL-REQUIRED** (the repo poses the analogous question for single-level affiliate as AQ-BD-01, `70:38`).
3. DEC-20 / X-20 is a **sales-policy decision (provisional)**, not code. A grep of `apps` and `packages` finds no Bangladesh block: market code is any ISO country, `market_pack` is free text (`apps/api/src/modules/ten/markets.ts:96-100`, `apps/api/src/modules/ten/market-routes.ts:28`). The "Market gating" that X-20 cites (`engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:62`) is only the generic "market must be Live" check (`product-documentation/02-prd/02_FUNCTIONAL_REQUIREMENTS.md:882-890`). X-20 enforcement is therefore **UNVERIFIED / not implemented**.
4. No Bangladesh pack data exists anywhere. No pack rows of any market ship in migrations (`packages/db/migrations/0101_b1_launch.sql:135`, `packages/db/migrations/0700_bmkt_packs.sql:2-3`). The India pack exists only as a test fixture (`packages/db/test/fixtures/in-2026-0.ts:1-3`). The Bangladesh conditional pack BD-AFF is "not specified for build" (`product-documentation/01-product-definition/04_MARKET_PACKS_INDIA_BANGLADESH.md:87`; `engineering/context/MONEY.md:446`).
5. The compliance **machinery** is solid and reusable: pack/guardrail/tax rule tables with basis status, go-live gate with written risk acceptance, immutable guardrail decisions with SoD and step-up overrides, grievance register with timers and escalation, R1-R5 pure compliance indicators, withholding and year-end statements. But the **content** the new vision needs is missing: no customer refund/cooling-off workflow, no earnings-disclosure publication, no fee guardrail, no integrity signals, no native facts writer for R1-R5, no bKash/Nagad/SSLCommerz adapter, no payment collection at all, no Bangla locale.
6. Highest-severity conflicts needing a superseding ADR: multi-level network in Bangladesh (DEC-20/X-20, BD-AFF single-level block), wallet/held balance (DEC-03/X-03, plus tests that fail on the word "wallet"), storefront/customer accounts/LMS/CRM (X-13/X-16/DEC-06/DEC-13), recruiting tools and growth wording (X-17, X-01, BR-HON-01). See section 6.

---

## 2. What the repo research says about Bangladesh (documents only)

All rows: secondary sources, screening grade. Verify before reliance.

### 2.1 MLM / direct-selling law and enforcement

| Topic | What the document states | Evidence | Status |
|---|---|---|---|
| Statute and licence | Multilevel Marketing Activities (Control) Act 2013; licence required for any MLM activity | `research-completion/70:25-26` | Secondary; COUNSEL-REQUIRED |
| Penalty | 5-10 years' imprisonment and fine up to Tk 50 lakh for unlicensed operation (two secondary sources) | `research-completion/70:27` | Secondary |
| Licences | Four in 2014, none renewed after 2015, none issued since; ministry: "no legal MLM business in Bangladesh" (news report, 14 May 2022) | `research-completion/70:28` | Newspaper; absence of newer news is "weak evidence" (`70:43`) |
| E-commerce rule | Digital Commerce Operational Guidelines (4 Jul 2021): "MLM or Network Businesses cannot be managed through DC or E-commerce". Guideline PDF not read | `research-completion/70:29` | Secondary |
| Enforcement 2022 | Commerce Ministry ordered six e-commerce MLM sites shut | `research-completion/70:30` | Newspaper |
| Enforcement 2025 | Bangladesh Bank circular 10 Mar 2025 treats MLM, pyramid and Ponzi schemes as money-laundering risks; only licensed institutions may take deposits (Bank Company Act s.31). Circular not read | `research-completion/70:31` | Newspaper |
| Scale of harm | Losses above Tk 220 billion, ~10 million victims reported; figures not audited | `research-completion/70:32` | Newspaper |
| Earlier reading | Same conclusion in the legal screen: "Bangladeshi MLM operators are not a viable customer base ... building for them could expose the founder and the company to legal and reputational harm" | `RESEARCH/51_LEGAL_AND_REGULATORY_RESEARCH (1).md:68` (v0.1 file: `RESEARCH/51_LEGAL_AND_REGULATORY_RESEARCH.md:66`) | [SR, preliminary] |
| Not known | AQ-BD-01 single-level affiliate outside the Act's MLM definition? AQ-BD-02 vendor exposure; AQ-BD-03 any new licensing round or law after 2022; AQ-BD-04 resident founder selling to foreign operators | `research-completion/70:38-41` | COUNSEL-REQUIRED (all four) |
| Q-3 | "Is the Bangladesh position ... current, and are non-MLM direct-selling or affiliate models lawful and in scope?" | `RESEARCH/51 (1).md:240` | COUNSEL-REQUIRED |

Note: `RESEARCH/51_LEGAL_AND_REGULATORY_RESEARCH.md` (v0.1, 182 lines) and `RESEARCH/51_LEGAL_AND_REGULATORY_RESEARCH (1).md` (v0.2, 266 lines) both exist. v0.2 supersedes v0.1 (`RESEARCH/51 (1).md:7`). The Bangladesh content is the same; wallets/payout legality (R-39) exists only in v0.2 (`RESEARCH/51 (1).md:155-198`; v0.1 says R-39 "NOT started", `RESEARCH/51_LEGAL_AND_REGULATORY_RESEARCH.md:9`).

### 2.2 Tax

| Item | Statement | Evidence | Status |
|---|---|---|---|
| Withholding on commission | 10% under s.94 Income Tax Act 2023 (LegalSeba summary) | `research-completion/70:49` | Secondary only; verify against NBR schedule; tax adviser |
| MFS distributor/agent commission | 10% under s.90 item 17 | `research-completion/70:50` | Secondary |
| Non-resident payees | 20% | `research-completion/70:51` | Secondary |
| No-TIN uplift | None found in the one source read | `research-completion/70:52` | Absence in one source |
| Return/statement form, deposit deadlines | Not found; AQ-BD-05 open | `research-completion/70:53` | COUNSEL-REQUIRED (tax adviser) |
| Product consequence | "No rate ships until a Bangladeshi tax adviser confirms it (DEC-14 holds)" | `research-completion/70:55` | Rule |
| Fiscal year | "July-June (to confirm)" | `research-completion/78:40` | To confirm |
| VAT / sales tax on digital products or services, tax on platform fees, tax on service orders | **Not researched.** `grep` for VAT/value added in docs 70, 72, 75, 79 finds nothing | absence in `research-completion/70`, `72`, `75`, `79` | UNVERIFIED; COUNSEL-REQUIRED (tax adviser). Material for the new vision, since the company now sells to customers |

### 2.3 Data protection and hosting

| Item | Statement | Evidence |
|---|---|---|
| Law | Personal Data Protection Ordinance 2025 (No. 61 of 2025), gazetted Nov 2025 | `research-completion/70:62` |
| Strict reading | "Confidential"/"restricted" personal data stored in Bangladesh; 18-month grace to about May 2027 | `research-completion/70:63` |
| Narrow reading | Government statement 25 Oct 2025: no blanket localisation; restriction only for a narrow category (NID, biometrics, voter rolls, date of birth, core banking identifiers) | `research-completion/70:64` |
| Amendment / later law | Amendment Ordinance 2026 No. 23 (5 Feb 2026); one secondary source reports an Act 2026 with fines up to Tk 25-50 lakh, unconfirmed | `research-completion/70:65-66` |
| Conflict C-BD-1 | Strict vs narrow localisation, Ordinance vs Act: open, COUNSEL-REQUIRED (AQ-BD-06) | `research-completion/70:68` |
| Hosting | No AWS, Azure or Google Cloud region found in Bangladesh; strict reading would need a local data centre | `research-completion/78:17` |
| Identity data | TIN; NID is "restricted data" under the narrow reading | `research-completion/78:35` |
| Fines | 1-2% of turnover; 2-5% for significant fiduciaries (Ordinance version) | `research-completion/70:67` |

### 2.4 Payment rails (bKash, Nagad, SSLCommerz, banks)

| Rail | What the documents state | Evidence | Status |
|---|---|---|---|
| bKash corporate disbursement | Offered for payments to employees, distributors' sales officers and "partners"; no API or eligibility terms found | `research-completion/72:32` | "?"; eligibility for commission to non-employees unknown |
| SSLCommerz gateway | Onboarding page lists trade licence, TIN, bank details; no business-type restrictions on the page read | `research-completion/72:33` | "?" |
| Nagad, bank transfer (BEFTN) | "Not read" | `research-completion/72:34` | No research |
| Reading | For MLM "moot"; for single-level affiliate, bKash corporate disbursement is the most likely payout route | `research-completion/72:36` | Hypothesis |
| Consequence | "No adapter until AQ-BD-01 is answered; bKash corporate disbursement is the first candidate" | `research-completion/72:43` | Decision rule |
| Letter to send | bKash: may corporate disbursement pay commission to independent affiliates; API availability; payee KYC | `research-completion/72:52` | Open; no provider has answered in writing (`72:7`) |
| Provider screen, general | No evidence any mainstream provider serves MLM (Bangladesh) | `research-completion/07_PROBLEM_SEVERITY_MATRIX_RECONSTRUCTED.md:84` | Statement P-16 |
| Platform-held balances | Option 3 "platform-operated stored value" = highest exposure, "Not in scope unless a licensed partner or licence is obtained"; Bangladesh Bank licenses PSPs for e-wallets and warns against unauthorised platforms [IP] | `RESEARCH/51 (1).md:172,196` | COUNSEL-REQUIRED (Q-2, Q-9 at `RESEARCH/51 (1).md:239,246`) |
| Bangladesh market size, customers | None lawful; "Unknown; not estimated" | `research-completion/70:72`, `75:19` | -- |

### 2.5 Market score and go-to-market

- Bangladesh-MLM scores 1.45 of 5; Bangladesh single-level affiliate 2.35; India 3.20. Legal viability 1 for MLM operators triggers the "legal gate": excluded whatever the total (`research-completion/75:17,24,34`).
- Recommendation: "Bangladesh MLM: Do not enter"; "single-level affiliate: Watch, ask counsel AQ-BD-01 once, cheaply; no build"; Bangladesh as build location "Neutral to positive" (`research-completion/75:49-51`).
- Go-to-market: "Sales: None to MLM operators ... No go-to-market activity"; affiliate only after AQ-BD-01 (`research-completion/77:51-52`). Avoid "income claims, recruitment-growth messaging, 'MLM software' keyword marketing" (`research-completion/77:43`).
- Local competitor evidence: MLM software openly advertised in Bangladesh including "crypto wallet integration" for Tk 150,000; "The product should not compete in this segment" (`research-completion/73_COMPETITOR_DOCUMENTATION_READS.md:55,58`).
- Bangladesh-specific operational rules cited (secondary): complaint response 72 hours for e-commerce sellers (`research-completion/10_USER_JOURNEY_MAPS_RECONSTRUCTED.md:50`; `04_MARKET_PACKS_INDIA_BANGLADESH.md:97` marks it "Sourced"); refund within 10 days on delayed delivery (`research-completion/10_USER_JOURNEY_MAPS_RECONSTRUCTED.md:51`). **UNVERIFIED in the research core**: doc 70 never states the 72-hour or 10-day rule, and doc 70 says the guideline PDF was not read (`70:29`). Both rules are relevant to the new customer purchase flow.

---

## 3. Why DEC-20 forbids multi-level plans in Bangladesh

Statement of the decision
- DEC-20: "Do not sell to Bangladeshi MLM operators; no Bangladesh MLM pack; single-level affiliate pack only after counsel answers AQ-13. Bangladesh may still host the build team; tenants cannot select Bangladesh for multi-level plans." Status Provisional (counsel AQ-13) (`engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:94`). Full row with rationale and alternatives: "No MLM licence since 2015; 2022 site closures; 2025 central-bank warning (research 70)", alternatives rejected "Serve unlicensed operators; ignore Bangladesh", "Selling for an activity no one is licensed to run exposes the founder and the company" (`product-documentation/09-governance/02_DECISION_LOG.md:37`).
- X-20: "Do not sell to Bangladeshi MLM operators; tenants cannot select Bangladesh for multi-level plans"; enforced by "Market gating (FR-PAR-002, FR-TEN-004)"; release B (`engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:62`). Same line recorded as OQ-37 "Answered provisionally" (`:241`) and as a Hard blocker "Bangladesh pack (B-MKT) | AQ-13, OQ-38 | Hard (no pack)" (`:325`).

Chain of reasoning, as documented
1. A licence is required; none issued since 2015; unlicensed operation criminal (`research-completion/70:15,26-28`).
2. Enforcement is current (2022 closures, 2025 central-bank circular) (`70:16,30-31`).
3. So any Bangladeshi MLM customer is by definition unlicensed; the vendor would be "selling a tool for an activity no one is licensed to run" (`70:17`). Excluded customers include "companies in enforcement proceedings (ask counsel first)" and "plans paying solely on recruitment" (`engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:68`).
4. Scored on the master-plan weights, legal gate fails (score 1) so Bangladesh-MLM is excluded (`research-completion/75:17,34`).
5. What may remain is single-level affiliate, "a question for counsel, not a conclusion" (`70:18`). The pack blueprint for that case: guardrail Blocked for "any component that pays on a participant's recruits' sales or on recruitment" (`04_MARKET_PACKS_INDIA_BANGLADESH.md:93`; `research-completion/70:78`).
6. Founder-access: if the founder is Bangladesh-based, Bangladesh is "the build location, not the market" (`research-completion/70:79`); founder home market is unknown (`RESEARCH/35_OPEN_DECISIONS_FOR_FOUNDERS.md:34`).

What DEC-20 does and does not cover (important for the new vision)
- Covers: vendor selling to third-party MLM operators; tenant market selection.
- Does not decide: a company that itself sells digital products/services through independent members with commission on their own sales (single-level) or team sales (multi-level). That is the AQ-BD-01 question, still open and unanswered (`engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:190`). AQ-BD-01 asks only about "single-level affiliate or reseller commission (no override on recruits' sales)" (`research-completion/70:38`). The new vision's team/referral commission and network tree sit on the **multi-level** side of that line unless the commission design is restricted.
- Not enforced in code (section 4.8).

---

## 4. Compliance subsystem as built

### 4.1 What works (code-verified)

| Capability | Evidence |
|---|---|
| Pack rule tables, versioned by id `<rule>@<effective_from>`, with `basis`, `basis_status` (screening / primary_read / counsel_confirmed), `source_ref`, reviewer, effective dating; platform data, migrations-only | `packages/db/migrations/0101_b1_launch.sql:136-153` (`guardrail_rule`), `:155-176` (`tax_rule`), `packages/db/migrations/0700_bmkt_packs.sql:59-83` (`pack_rule`), `:77-78` one rule per kind in force |
| Pack rows immutable (change = new version) | `packages/db/migrations/0700_bmkt_packs.sql:80-81` (`forbid_mutation` trigger on `pack_rule`); same for `tax_rule` `:125-126` |
| `market_pack_rules(pack, date)` read function; API `GET /v1/market-packs/:pack/rules` with `screening_mandatory` count | `packages/db/migrations/0700_bmkt_packs.sql:129-153 [line UNVERIFIED: file has 151 lines]`; `apps/api/src/modules/cpl/routes.ts:77-85`; `apps/api/src/modules/cpl/pack-rules.ts:197-210 [line UNVERIFIED: file has 35 lines]` |
| Go-live checklist (11 items incl. licence evidence, payout/payment provider eligibility, tax config, agreement versions, data region, plan variant, breach contacts, pack rules, portal languages), second-person sign-off, step-up | `apps/api/src/modules/ten/checklist.ts:22-36`; `apps/api/src/modules/ten/go-live.ts:205-239` |
| Written risk acceptance required to go live while any mandatory pack rule is still `screening` (`RISK_ACCEPTANCE_REQUIRED`) | `apps/api/src/modules/ten/go-live.ts:217-220`; `apps/api/src/modules/ten/checklist.ts:215` |
| Guardrails: evaluation rows insert-only, per plan version and matched content; acknowledgement for warned; override by Compliance officer with step-up, 20-2000 char justification, evidence, SoD vs deciders and rule authors | `apps/api/src/modules/cpl/guardrails.ts:32-55,108-134`; `apps/api/src/modules/cpl/guardrail-routes.ts:15,80-131`; `packages/db/migrations/0300_b3_plans.sql:279-300` |
| Opaque or unknown guardrail predicate fails safe: warned/opaque and routed to compliance review; blocked stays blocked | `apps/api/src/modules/cpl/guardrail-checks.ts:120-125`; `apps/api/src/modules/cpl/guardrails.ts:48-49,105` |
| Predicate `enrolment_only_pay` (BR-GRD-01): a bonus whose base is only enrolment count, via ladder/rank/derived-measure closure; a positive volume threshold does not match | `apps/api/src/modules/cpl/guardrail-checks.ts:43-100` |
| Predicate `starter_kit_volume` (BR-GRD-03): personal volume that credits starter kits unless the item class is excluded | `apps/api/src/modules/cpl/guardrail-checks.ts:102-112` |
| Compliance indicators R1 (customer share of net sales, refunds netted), R2 (personal-use share of multi-level pay), R3 (payout source mix, clawbacks separate), R4 (qualification-by-purchase, thresholds are settings), R5 (earnings distribution over **all** earning-type participants including zero earners) | `packages/compliance/src/r1.ts:12-46`; `r2.ts:1-40`; `r3.ts:57-94 [line UNVERIFIED: file has 65 lines]`; `r5.ts:47-93`; `packages/compliance/src/index.ts:20-36` |
| Thresholds are tenant settings with no default; unset indicator is omitted with a stated reason (E-ADR-11, DEC-14) | `packages/compliance/src/types.ts:66-76`; `apps/api/src/modules/cpl/inputs.ts:19-28`; `engineering/ARCHITECTURE_DECISION_LOG.md:17` |
| Snapshots: population, method version, inputs, hash; drill-down to rows; every figure response carries the "not income projections" notice | `apps/api/src/modules/cpl/snapshot-row.ts:19-21`; `apps/api/src/modules/cpl/compute.ts:1-40`; tests `apps/api/src/modules/cpl/snapshots.test.ts:79`, `drill.test.ts:96`, `public-api.test.ts:88` |
| Pure-package discipline: no floats, clock or randomness, enforced by a static test | `packages/compliance/test/static.test.ts:8-17` |
| Grievance register: case type `grievance` (subjects participant or market; market subjects hold no personal data), deadlines from the pack's `grievance_register` rule (ack hours, resolution days or months), hourly escalation job and mail to approvers, register CSV export with row cap and audit | `apps/api/src/modules/cpl/grievance-case.ts:11-14,49-99`; `apps/api/src/modules/cpl/grievance-escalation.ts:40`; `apps/api/src/modules/cpl/register-routes.ts:51-74`; `packages/db/migrations/0700_bmkt_packs.sql:38-42` |
| Delisted-seller register (pack-driven fields, window) | `apps/api/src/modules/cpl/register-routes.ts:76-108`; `apps/api/src/modules/cpl/registers.ts:219-283 [line UNVERIFIED: file has 170 lines]` |
| Withholding per market: rate, entity-type and residency conditions, threshold bases, missing-ID rate, tax year, TIN format; per-run instructions, tax lines, year-end statements; ambiguous rule match refuses the run (`TX001`) | `packages/db/migrations/0700_bmkt_packs.sql:95-123,43-45`; `packages/db/migrations/0701_bmkt_tax.sql:152-176` |
| Case framework: fixed case types, state machine, evidence, SoD, optional two approvals, immutable history | `apps/api/src/modules/cas/types.ts:7-10,16-27,81-83`; `apps/api/src/modules/cas/two-approvals.test.ts:1-3` |
| Refused-content tests (no wallet / projection / leaderboard wording) in web and API | `apps/web/src/refused-content.test.ts:4-14`; `apps/web/src/features/portal/team-rank.test.tsx:158-161`; `apps/api/src/modules/comp/portal.test.ts:63` |
| Agreement versions and acceptances (T&C capture) | `packages/db/migrations/0200_b2_participants.sql:250,275`; checklist item `agreement_versions` `apps/api/src/modules/ten/checklist.ts:29` |
| Payout side: sandbox and bank-file CSV adapters only; provider eligibility record with `funds_holder`; bank-detail cooling-off (a payout-fraud setting, not a customer right) | `apps/api/src/modules/pay/providers.ts:216`; `apps/api/src/modules/pay/providers.ts:21,40`; `apps/web/src/features/admin/settings/policy-fields.tsx:188-189` |
| Test reports in the records state 5602 tests passed for B-MKT (not re-run here) | `engineering/MASTER_PROJECT_MEMORY.md:13` |

### 4.2 Incomplete, missing or inconsistent

| Gap | Evidence |
|---|---|
| **No pack content ships.** Zero rows of guardrail/tax/pack rules in migrations; only test fixtures and an e2e fixture pack | `packages/db/migrations/0101_b1_launch.sql:135`; `packages/db/migrations/0700_bmkt_packs.sql:2-3`; `apps/api/src/seed.ts:175,195-207`; `packages/db/test/fixtures/in-2026-0.ts:1-3` |
| **No Bangladesh fixture or data at all.** Only a test market coded `BD` for a delisted-register query | `packages/db/test/bmkt-guards.test.ts:676` |
| **Only two guardrail predicates exist** (`enrolment_only_pay`, `starter_kit_volume`). BR-GRD-02 (block participant fees/deposits), BR-GRD-04, any "multi-level component" or "depth" predicate: none | `apps/api/src/modules/cpl/guardrail-checks.ts:114-117`; `product-documentation/02-prd/04_BUSINESS_RULES.md:203-207`. Anything else evaluates as unknown/opaque-warned. No code mentions `joining_fee`/`entry_fee` (grep) |
| **A BD-AFF "single-level only" guardrail cannot be expressed today.** `04_MARKET_PACKS...:93` and `research-completion/70:80` claim "no new mechanism needed", but a predicate for "pays on a recruit's recruits" does not exist; the engine does have `pay.generations`, `pay.override`, `pay.matching`, `pay.percent_by_level` kinds a predicate would key on | `packages/engine/src` rule kinds (grep); `apps/api/src/modules/cpl/guardrail-checks.ts:114-117`. Claim in 70:80 is UNVERIFIED as to effort |
| **Pack gate passes for an empty pack.** `pack_rules` is "complete" unless a mandatory rule is at `screening`; a market whose `market_pack` has zero rules is complete. `primary_read` rules need no acceptance; `counsel_confirmed` is stored but never required by code | `apps/api/src/modules/ten/checklist.ts:215`; `apps/api/src/modules/ten/go-live.ts:215-220` |
| **ADR vs code inconsistency, acknowledged.** E-ADR-15 says a pack cannot be activated until values are Confirmed; code allows go-live on a written risk acceptance (C-BM-4) | `engineering/ARCHITECTURE_DECISION_LOG.md:21`; `engineering/increments/B-MKT/PLAN.md:290`; `apps/api/src/modules/ten/go-live.ts:218-220` |
| `market_pack` is free text with no FK to a catalogue; market code only needs to be an ISO country code | `apps/api/src/modules/ten/market-routes.ts:28`; `apps/api/src/modules/ten/market-validation.ts:13-15`; `packages/db/migrations/0002_tenancy_iam.sql:28` |
| **DEC-20 / X-20 not enforced**: no code references DEC-20, X-20, AQ-13 or blocks country BD / multi-level plans (grep of `apps`, `packages`) | grep: only `packages/db/test/bmkt-guards.test.ts:676` and `apps/api/src/modules/ten/iso4217.ts:5` mention BD/BDT |
| **R1-R5 are wired to imported batches only.** `cpl_fact_*` are written solely by the import module; the planned native writer on `RunCommitted` (ADR-15, "Proposed") has no implementation | `apps/api/src/modules/imp/facts.ts:11,25,39` (only `INSERT INTO cpl_fact_*`); `apps/api/src/modules/cpl/inputs.ts:63-71`; `engineering/context/ARCHITECTURE.md:60,162` |
| Facts vocabulary has no subscription, service, quotation or renewal concept: `purpose` in {customer, personal, resale, enrolment, unknown}; `source_kind` in {retail_sale, downline_volume, enrolment_order, pool, match, clawback, other, unknown} (DB CHECKs) | `packages/db/migrations/0004_import_compliance.sql:122,144-145`; `packages/compliance/src/types.ts:4-14` |
| R5 has hard-coded earning bands (0, 100, 1,000, 10,000 currency units) and assumes 100 minor units per unit; this sits against DEC-14/X-11 "no numeric threshold hard-coded" and is flagged by its own "shortcut" comment | `packages/compliance/src/r5.ts:8,19-25`; `packages/compliance/src/r5.ts:6` (shortcut comment); `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:53` |
| **Earnings disclosure publication not built**: FR-CPL-009 (publication and substantiation) and FR-CPL-011 (approved-claims catalogue, disclosure feed) have status "-"; statements carry `disclosure_url: null`; BR-HON-02 is V1. FR-CPL-010 integrity signals "-" | `engineering/TRACEABILITY.md:145-147`; `apps/api/src/modules/comp/statements.ts:192`; `product-documentation/02-prd/04_BUSINESS_RULES.md:282` |
| **Cooling-off, returns, buy-back for customers or members not built.** CMP-07 is a "Candidate" in research; the only cooling-off in code is the payout bank-detail cooling-off. India buy-back "not verified" | `RESEARCH/51 (1).md:141`; `04_MARKET_PACKS_INDIA_BANGLADESH.md:54`; `research-completion/10_USER_JOURNEY_MAPS_RECONSTRUCTED.md:51`; grep `cooling\|buy-back` in `apps/api/src` returns settings only |
| Refund/return handling exists for **orders feeding commissions** (return events, late adjustments to committed periods, clawback lines), not as a customer-facing refund policy or workflow | `apps/api/src/modules/ord/event-ingest.ts:110`; `apps/api/src/modules/comp/late.ts:1-30`; `RESEARCH/51 (1).md:209` (MH-REQ-05) |
| **No payment collection and no Bangladesh rail.** `ProviderKind = 'payout' \| 'payment'` are eligibility records; adapters are `sandbox` and `bank_file_csv` only; no bKash, Nagad, SSLCommerz, BEFTN code or checkout/charge code (grep) | `apps/api/src/modules/pay/providers.ts:9-11,216`; `apps/api/src/modules/pay/adapters.test.ts:45` ('razorpayx' refused as `ADAPTER_NOT_AVAILABLE`) |
| **Bangla portal not available.** `SUPPORTED_LOCALES = ['en','de']`; a market listing `bn` fails the `portal_languages` go-live item | `apps/api/src/lib/locale.ts:8`; `apps/api/src/modules/ten/checklist.ts:213-214,265` |
| **Data residency is an attestation only** (`data_region` item needs a note); the tenant `region` column is not enforced anywhere I read | `apps/api/src/modules/ten/checklist.ts:30,224`; `packages/db/migrations/0002_tenancy_iam.sql:11` |
| Withholding is matched only to participants whose **type holds positions**; unmatched payees silently get no instruction | `packages/db/migrations/0701_bmkt_tax.sql:164-167` |
| Withholding conditions can list residency countries but not "not in"; a "non-resident 20%" rule (research 70:51) would need an enumerated country list | `packages/db/migrations/0700_bmkt_packs.sql:43-45` (residency = set of 2-letter codes). Inference, UNVERIFIED in a test |
| Guardrail rules at the pack level are evaluated against plan rule graphs, not against orders, subscriptions, or referral events; so fraud patterns (fake sales, self-referral, artificial subscription activity) are outside the guardrail mechanism | `apps/api/src/modules/cpl/guardrails.ts:32-55` |
| Grievance subject types are participant or market; there is no customer subject, and `subjectTypes` is fixed | `apps/api/src/modules/cpl/grievance-case.ts:51` |
| Docs that could drift: two copies of research 51 and multiple copies of other RESEARCH files exist | `RESEARCH/` directory listing |

### 4.3 Guardrail outcome semantics (relevant to "recruitment-only commission")
- Moderate stance: block where a market bans, warn and log, report (DEC-04, `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:79`; `product-documentation/02-prd/04_BUSINESS_RULES.md:318`).
- Rule precedence: platform invariants > market pack > tenant setting > plan version; "A plan cannot relax a market rule" (`product-documentation/02-prd/04_BUSINESS_RULES.md:328`).
- Overridable is a per-rule flag; a non-overridable blocked rule cannot be overridden (`apps/api/src/modules/cpl/guardrail-routes.ts:100-102`).

### 4.4 What the research says the compliance product should include (candidate requirements, none Confirmed)
CMP-01 retail-customer share; CMP-02 flag payout dependence on personal purchases; CMP-03 attribute every payout line to source; CMP-05 earnings-disclosure reports (typical participant, include those who earned little or nothing; FTC guidance read in full) (`RESEARCH/51 (1).md:55,135-139`); CMP-07 cooling-off/returns/buy-back; CMP-09 grievance; CMP-12 licence evidence gating go-live; CMP-14 participant-money guardrails; CMP-16 tenant acceptance policy; MH-REQ-01 ledger = obligations of the tenant, no field or workflow may represent platform-held seller balances; MH-REQ-02 preparer/approver; MH-REQ-05 reversals and clawbacks; MH-REQ-07 block deposits/non-refundable joining fees; MH-REQ-08 no crypto or e-pin payout (`RESEARCH/51 (1).md:135-151,205-214`).

---

## 5. Reusable for the Digital Product & Services model

| Asset | Evidence | How to reuse |
|---|---|---|
| Pack mechanism (`guardrail_rule`, `tax_rule`, `pack_rule`, `market_pack_rules`, basis_status, go-live risk acceptance) | `packages/db/migrations/0700_bmkt_packs.sql:59-153 [line UNVERIFIED: file has 151 lines]`; `apps/api/src/modules/ten/go-live.ts:205-239` | Author a Bangladesh pack (e.g. `BD-DPS`) and offering-type packs as new immutable versions, every row `screening` with `source_ref` to research 70/72. Add pack kinds (refund window, cooling-off, disclosure text, max commission depth) by redefining `pack_rule_params_ok` and the `kind` CHECK in a new migration (`0700_bmkt_packs.sql:35,63-64,75`). Business values remain unset (DEC-14) |
| Guardrail evaluation, acknowledgement, step-up override with SoD | `apps/api/src/modules/cpl/guardrails.ts`, `guardrail-routes.ts:80-131` | Add predicates: `recruitment_only_commission`, `commission_without_sale`, `recurring_without_live_subscription`, `commission_depth_exceeds`, `participant_fee`. The opaque-warn default (`guardrail-checks.ts:123-125`) keeps unknown rules visible |
| R1/R3/R5 | `packages/compliance/src/r1.ts`, `r3.ts`, `r5.ts` | R1 customer share = share of revenue from real customers; R3 source mix = recruitment vs product vs recurring; R5 distribution incl. zero earners = the basis of a truthful earnings disclosure for "no guaranteed income" (`RESEARCH/51 (1).md:55`). Needs a method-version bump and new `source_kind`/`purpose` values (migration on `0004:122,144`) |
| Fact-layer idea (ADR-15) | `engineering/context/ARCHITECTURE.md:60,162` | Implement the native writer so reports run on the platform's own orders, subscriptions and commissions |
| Honesty copy and refused-content scanners | `apps/api/src/modules/cpl/snapshot-row.ts:19-21`; `apps/web/src/refused-content.test.ts` | Convert from "ban the word" to a claims scanner on member-facing marketing and sales materials ("guaranteed income", income examples) |
| Grievance register + case framework + escalation timers | `apps/api/src/modules/cpl/grievance-case.ts`, `grievance-escalation.ts`, `cas/*` | Customer complaints, refund disputes, withdrawal disputes; add case types by migration; reuse SoD and two-approval for withdrawal review (`cas/types.ts:81-83`) |
| Withholding rule engine, TIN format rule, tax year rule, year-end statement | `0700_bmkt_packs.sql:35-52,95-123`; `0701_bmkt_tax.sql` | Express the Bangladesh 10% (research 70:49, **Sourced, To confirm**) as a `screening` tax_rule row, TIN pattern as `tax_id_format`, July-June year as `tax_year` (78:40). Values must be confirmed by a Bangladeshi tax adviser first |
| Agreement versions/acceptance | `0200_b2_participants.sql:250,275` | Member T&C, earnings disclosure and commission schedule acceptance with version |
| Audit-by-construction, idempotency, exports with row cap | `apps/api/src/modules/cpl/register-routes.ts:51-74` | Audit trail for policy changes and compliance exports |
| Provider-eligibility record with `funds_holder` | `apps/api/src/modules/pay/providers.ts:21,40` | Record who holds customer money (operator's merchant account) and payout provider; matches MH-REQ-10 (`RESEARCH/51 (1).md:214`) |
| Settings-as-config pattern with no defaults | `apps/api/src/modules/cpl/inputs.ts:19-28` | Pattern for storing every PROPOSED DEFAULT below as an unset-until-confirmed setting |
| Plan versioning, filing gate bound to content hash | `engineering/MASTER_PROJECT_MEMORY.md:16-19` (B6); `0702_bmkt_registers_locale.sql:185` | Version and approve commission policy changes; "plan_filing" pack kind if a regulator filing is ever required (COUNSEL-REQUIRED) |

---

## 6. CONFLICTS with the new vision (each needs a superseding ADR or an explicit founder waiver)

| ID | Existing position (cite) | New vision | Severity |
|---|---|---|---|
| CF-1 | DEC-20 / X-20 / BD-AFF: no Bangladesh multi-level plans; affiliate only after AQ-13; single-level pack blocks any component paying on recruits' sales (`DECISIONS_AND_OPEN_QUESTIONS.md:62,94`; `04_MARKET_PACKS...:85,93`; `research-completion/75:49-50`) | Team commission, network tree, "referral network"; Bangladesh named as a target market | **HIGH**. Needs counsel answer to a repurposed AQ-BD-01..06 **before** any build for BD |
| CF-2 | DEC-01 + vision line: product is a compensation/compliance back end for direct-selling companies; buyer = company; "not all-in-one network-marketing software" (`DECISIONS_AND_OPEN_QUESTIONS.md:26-28`; PD-01 principles) | The platform owner becomes the operator selling its own offerings via members | **HIGH**. Changes who carries licence/regulatory exposure; AQ-BD-02 (vendor exposure) becomes operator exposure |
| CF-3 | DEC-03 / X-03 / X-17: no wallets, stored value; never hold participant funds; "earnings balance owed by the tenant" instead (`DECISIONS_AND_OPEN_QUESTIONS.md:45,59,78`); Option 3 stored value "Not in scope" (`RESEARCH/51 (1).md:196`); refused-content test fails on "wallet" (`apps/web/src/refused-content.test.ts:6-14`) | "Earnings & Wallet", available balance, withdrawals | **HIGH**. Compatible only if "available balance" is a derived ledger obligation paid out via licensed provider and the word choice is counsel-cleared; Bangladesh Bank PSP licensing on e-wallets [IP] (`RESEARCH/51 (1).md:172`) |
| CF-4 | X-13 / DEC-06 / X-16 / DEC-13: no storefront, LMS, CRM pipelines, marketing automation; customers are not users; only two public customer pages (`DECISIONS_AND_OPEN_QUESTIONS.md:55,58,81`) | Marketplace, customer register/login/pay, member CRM pipeline, learning center, marketing resource center | **HIGH** (scope). Every one of these was rejected as "integrate or drop" |
| CF-5 | X-17 "No recruiting tools"; BR-HON-01/X-01 no leaderboards, targets, streaks, projections; DIST growth/target features never built (`DECISIONS_AND_OPEN_QUESTIONS.md:59,43`; `MASTER_PROJECT_MEMORY.md:74`) | Referral links, landing pages, WhatsApp/Facebook share, "network performance", "growth", team sales | **HIGH/MEDIUM**. Joining links are recruiting tools; network "performance" dashboards approach leaderboards. Vision itself says tree is not primary and "focus on real sales" (compatible) |
| CF-6 | X-02/DEC-05: earnings shown only from real payouts including zero earners; disclosure linked when it exists (`DECISIONS_AND_OPEN_QUESTIONS.md:44`) | Dashboard shows earnings, pending commissions | **MEDIUM**. Compatible if figures are actual ledger values; "pending commissions" and "performance bonus" must not read as projections. Disclosure feature (FR-CPL-009) is not built |
| CF-7 | BD-AFF blocks "any component that pays on recruitment" (`04_MARKET_PACKS...:93`) vs vision's commission kinds "referral" and "team" | Direct, referral, team, recurring, performance, campaign incentives | **HIGH** for BD; **MEDIUM** elsewhere (BR-GRD-01 blocks enrolment-only pay in markets that ban it, `04_BUSINESS_RULES.md:203`) |
| CF-8 | X-12 / DEC-07: no percentage-of-volume pricing (of the software to tenants), no e-wallet/e-pin modules (`research-completion/77:29`) | Per-offering commission policies | **LOW**. X-12 targets vendor pricing; keep distinct from member commission. Written for the tenant model |
| CF-9 | X-10: platform does not certify plan legality; X-21 do not market plan legality (`DECISIONS_AND_OPEN_QUESTIONS.md:52,63`) | "Review commission structure ... against Bangladesh law" | **LOW**. Legal review is a counsel process; the platform must not claim certification |
| CF-10 | X-11/DEC-14: no numeric rate or threshold hard-coded; values only from settings/packs | "Propose sensible configurable defaults" | **LOW**. Compatible only if defaults are stored as `screening` config rows, never in code (and R5 bands are already an offender, `r5.ts:19-25`) |
| CF-11 | E-ADR-15 (not activated until Confirmed) vs implemented risk-acceptance go-live (`ARCHITECTURE_DECISION_LOG.md:21` vs `go-live.ts:218-220`; C-BM-4) | Wants BD law review before launch | **MEDIUM**. Decide whether risk acceptance is acceptable for a BD market where the underlying legality is itself the question; recommend `counsel_confirmed` as a hard gate for BD pack rules (PROPOSED DEFAULT) |
| CF-12 | Locales en/de only; data region attestation only (`locale.ts:8`; `checklist.ts:30`) | Bangla UI, mobile-first, BD data | **MEDIUM** (gap not philosophical conflict) |
| CF-13 | Tax model assumes payees are participants with position-holding types and payouts occur in committed runs (`0701_bmkt_tax.sql:164-167`) | Per-transaction commission with statuses (pending, approved, paid, reversed) | **MEDIUM**. Withholding timing and applicability to non-position referrers must be re-designed and tax-adviser-confirmed |
| CF-14 | Excluded customers: companies in enforcement proceedings, plans paying solely on recruitment (`DECISIONS_AND_OPEN_QUESTIONS.md:68`) | n/a | Informational: the vision's own integrity requirement ("recruitment-only commission" safeguard) matches this exclusion |

---

## 7. Backward-compatibility hazards (existing members, referral relationships, financial records, commission history)

| ID | Hazard | Evidence | Mitigation |
|---|---|---|---|
| H-1 | Pack and guardrail rule rows are immutable and versioned by id; guardrail decisions are insert-only and tied to plan-version rule content hash; **changes are new versions, never edits** | `0700_bmkt_packs.sql:80-81,125-126`; `0300_b3_plans.sql:279-300` | Add rows with new `effective_from`; never edit |
| H-2 | Adding real guardrail rows later re-evaluates every plan version at next evaluation (rules "in force today") and can create blocked/warned outstanding decisions on **existing active plans**; submit gate `GUARDRAIL_OUTSTANDING`. Inference from code, not run | `apps/api/src/modules/cpl/guardrails.ts:36-44`; `guardrails.ts:93-99` | Stage new rules at `reported`, or `effective_from` future, test on a copy; keep existing plans valid |
| H-3 | Market pack can change only while the market is draft and never after a grievance exists; `market_pack` is free text, no catalogue FK | `apps/api/src/modules/ten/markets.ts:132,140-148`; `market-routes.ts:28` | Do not re-point live markets; create a new market/pack for new offerings |
| H-4 | Compliance snapshots are pinned to `METHOD_VERSION = 'cpl-method-1.0.0'`; a changed method makes old snapshots unreproducible (`SnapshotInputError`) | `packages/compliance/src/figure.ts:5`; `apps/api/src/modules/cpl/inputs.ts:128-129` | Keep method 1.0.0 code path for old snapshots or version side by side; new `source_kind`/`purpose` values need a migration of the CHECKs |
| H-5 | `case_file.type` is an enumerated CHECK with system-open restrictions; new case types (refund, quotation, service order, withdrawal review) need migrations touching those CHECKs and triggers | `0103_b1_cases.sql:7-8`; `0401_b4_comp_cas_iam.sql:134,208`; `0502_b5_cases.sql:14,28`; `apps/api/src/modules/cas/types.ts:7-10` | New migration; existing cases stay valid |
| H-6 | Tests encode the old philosophy: any web source with "wallet" fails; TS-53 regexes forbid project/target/streak/leaderboard/rank wording on overview, portal team, payouts, ledger and tax screens; API portal test forbids `projection\|potential\|estimate\|target` fields | `apps/web/src/refused-content.test.ts:6-14`; `apps/web/src/features/portal/team-rank.test.tsx:158-161`; `apps/web/src/features/overview/overview.test.tsx:167-168`; `apps/api/src/modules/comp/portal.test.ts:63` | Supersede via ADR and rewrite tests deliberately; do not delete to make the build green |
| H-7 | R5 bands and 100-minor-unit assumption are in code and affect published distributions; BDT minor unit is 2 so safe for BDT | `packages/compliance/src/r5.ts:8,19-25`; `apps/api/src/modules/ten/iso4217.ts:5` | Move bands to settings in a method bump |
| H-8 | Existing financial records must stay intact; the ledger model is "obligation of the tenant", append-only | `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:66` (X-24); `RESEARCH/51 (1).md:205` (MH-REQ-01) | Wallet UI as a view over the ledger; no new balance table that can diverge |
| H-9 | Withholding instructions are computed per committed run for position-holding participants; changing payee types or per-transaction timing could skip or double-withhold | `0701_bmkt_tax.sql:152-176` | Keep run-based withholding; test equivalence on historical runs before enabling a BD rule |
| H-10 | Erasure is pseudonymisation where ledger retention applies (ADR-13); new customer personal data (NID/TIN, restricted under the narrow PDPO reading) must follow it | `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md` ADR-13 row; `research-completion/70:64`; `78:35` | Reuse the PRV module; treat NID as restricted |
| H-11 | Two research 51 versions and several duplicate RESEARCH copies; a reader may cite the older "R-39 not started" text | `RESEARCH/51_LEGAL_AND_REGULATORY_RESEARCH.md:9` vs `RESEARCH/51 (1).md:9` | Cite v0.2 only |
| H-12 | Existing members' referral relationships (genealogy) are bitemporal and append-only; any new "referral code from /join/CODE" attribution must write relationships through the existing genealogy module, never edit tree structure to implement a pay rule | `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:48,66` (X-06, X-24) | See participants audit (outside this audit's scope, UNVERIFIED here) |

---

## 8. Implications for the new vision

### 8.1 Legal gate first
- No repo document supports building a Bangladesh multi-level referral network. The repo's only Bangladesh-open path is single-level affiliate, and only after counsel answers AQ-BD-01 (`research-completion/70:38`; `75:50`). Recommend the first deliverable for Bangladesh is a counsel brief, not code. COUNSEL-REQUIRED list in 8.4.
- A customer-facing digital marketplace in Bangladesh falls under the Digital Commerce guidelines the research cites (`70:29`). Whether a marketplace operator with a member referral network is caught by "Network Businesses" is COUNSEL-REQUIRED.
- Design so the commission depth is a per-market, per-offering **configuration** (the vision says "do not assume one MLM structure"). A Bangladesh market starts restricted to direct (single-level) sales commission, mirroring BD-AFF (`04_MARKET_PACKS...:93`), until counsel confirms otherwise. Referral commission paid on a recruit's sales is the line the BD-AFF pack blocks.
- Registration must not be a revenue event: BR-GRD-02/MH-REQ-07 block joining fees and deposits where prohibited (`04_BUSINESS_RULES.md:204`; `RESEARCH/51 (1).md:211`). The vision's registration fields include no fee; keep it so. Recruitment alone is not product revenue: BR-GRD-01 plus R3 source mix.

### 8.2 Controls the repo already provides toward vision item (12) (integrity and compliance)

| Vision safeguard | Existing support | Gap |
|---|---|---|
| Recruitment-only commission | `enrolment_only_pay` predicate (`guardrail-checks.ts:43-100`); R3 `enrolment_order` source share (`packages/compliance/src/types.ts:6-14`) | No predicate for per-transaction commission policies; guardrails read plan rules, not offerings |
| Self-referral manipulation | Duplicate-case type, SoD primitives (`cas/types.ts:7-10`) | No self-referral or same-person check on a sale; FR-CPL-010 integrity signals unbuilt (`TRACEABILITY.md:146`) |
| Fake sales / artificial subscription activity | R1 customer share, R2 personal-use share (`r1.ts`, `r2.ts`) | Operate on imported batches only; no subscription facts; no native writer |
| Duplicate transactions, unauthorised withdrawals, manipulation | Idempotency keys, preparer != approver, step-up, append-only audit (`engineering/PROJECT_ENGINEERING_CONTEXT.md:50-54`; X-23) | Reusable as-is; verify in the ledger/payout audit |
| No guaranteed income | `FIGURES_NOTICE`; R5 including zero earners; refused-content tests | No disclosure publication (FR-CPL-009/011 "-") |
| Transparent earnings disclosure | R5, CMP-05 (FTC typical-participant) | No published disclosure; statements `disclosure_url: null` |
| Customer refund policy / cooling-off | None | Missing; BD "10 days refund on delayed delivery" and "72-hour complaint response" are secondary and unverified (`research-completion/10:50-51`) |
| Licence/registration evidence gate | `licence_evidence` checklist item (`checklist.ts:24`) | Evidence document only; no semantic check that a licence exists |

### 8.3 Business rules missing from the repo, with PROPOSED DEFAULTS (all labelled, all configurable, none confirmed)

| # | Missing rule | PROPOSED DEFAULT (store as unset-until-confirmed config row, `basis_status = screening`) | Owner |
|---|---|---|---|
| 1 | Maximum commission depth per market/offering | PROPOSED DEFAULT: direct sale only (depth 1) for Bangladesh, mirroring BD-AFF; multi-level only where an enabled pack allows it. Not a rate | Counsel + founder |
| 2 | Commission eligibility trigger | PROPOSED DEFAULT: commission accrues only on a paid, non-refunded sale to a customer who is not the earner or the earner's household; enrolment alone never earns | Founder |
| 3 | Pending-to-approved release rule | PROPOSED DEFAULT: approve only after the offering's refund/cooling-off window closes; window length is a pack value with no default | Counsel |
| 4 | Recurring commission | PROPOSED DEFAULT: requires both a valid policy row and a live, paid subscription for the period; lapses on cancellation, expiry or failed payment | Founder |
| 5 | Reversal rules for refund, chargeback, cancellation, failed payment | PROPOSED DEFAULT: reverse by a linked adjustment (never edit history), consistent with MH-REQ-05; clawback horizon is a setting with no default | Founder + counsel |
| 6 | Customer refund, cancellation, cooling-off per offering type (SaaS monthly/annual/lifetime/licence, services one-time/retainer/project) | No default value; require a pack rule before an offering can be published | Counsel |
| 7 | Minimum withdrawal, withdrawal hold, bank-detail cooling-off | Existing `payouts.bank_detail_cooling_off_hours` setting (`policy-fields.tsx:188`); others unset | Founder |
| 8 | Member agreement and earnings-disclosure acceptance | Required before first sale link is issued; versioned | Counsel |
| 9 | Eligibility to sell an offering (training completion, KYC) | Per-offering flag, unset | Founder |
| 10 | Withholding on commission, Bangladesh | Research value "10% s.94 (secondary)" is **not** a default; no rate ships until a Bangladeshi tax adviser confirms (`research-completion/70:55`) | Tax adviser |
| 11 | Taxes on customer sales (VAT etc.) and on service invoices | Unresearched (see 2.2) | Tax adviser |
| 12 | Marketing claims policy | Prohibit income guarantees and income examples in sales materials; scanner as in refused-content tests | Counsel |

### 8.4 COUNSEL-REQUIRED register

| Id | Question | Source |
|---|---|---|
| CR-1 | Does a referral network selling digital products/services through independent members, with direct and/or team commission, fall inside "MLM"/"Network Business" under the 2013 Act and the Digital Commerce Guidelines? | `research-completion/70:29,38`; `RESEARCH/51 (1).md:240` |
| CR-2 | Single-level (direct only) commission: outside the Act? (original AQ-BD-01) | `research-completion/70:38` |
| CR-3 | Operator and founder exposure (AQ-BD-02, AQ-BD-04) now that the company is the operator | `research-completion/70:39-41` |
| CR-4 | Any licence or registration needed to operate a marketplace, sell SaaS/services, or pay commissions | not researched; `RESEARCH/51 (1).md:146` (CMP-12 pattern) |
| CR-5 | Holding member earnings balances: PSP/e-money licensing; which party contracts with the payout provider (Q-2, Q-9) | `RESEARCH/51 (1).md:239,246`; `research-completion/72:52` |
| CR-6 | Bangladesh Bank 2025 circular and deposit rules applied to prepaid/lifetime/annual subscription payments and member balances | `research-completion/70:31` (circular not read) |
| CR-7 | Data law: strict vs narrow localisation, NID handling, Ordinance vs Act (AQ-BD-06) | `research-completion/70:62-68` |
| CR-8 | Withholding rate, TIN uplift, return form (AQ-BD-05); VAT/digital services tax | `research-completion/70:49-53` |
| CR-9 | Customer refund and cancellation rights, 72-hour complaint rule and 10-day refund rule: confirm primary text | `research-completion/10:50-51`, `04_MARKET_PACKS...:97` |
| CR-10 | Earnings disclosure and marketing claims, incl. use of "wallet" wording | `RESEARCH/51 (1).md:55,172` |
| CR-11 | Provider terms: bKash, Nagad, SSLCommerz, banks for collection and for commission payout, in writing (AQ-01) | `research-completion/72:32-34,52` |

### 8.5 Journey fit (new tests J1-J6) against this subsystem
- J1 member via referral link: agreement acceptance exists (`0200:250,275`); referral attribution and market gating are outside this audit; market must be Live and Bangla locale not available (`locale.ts:8`).
- J2/J4 sale and recurring commission: guardrails and R-reports not wired to such events (4.2).
- J3 service quotation to paid sale: no quotation/service-order case type (`cas/types.ts:7-10`).
- J5 network management: DEC-20 conflict CF-1, CF-5.
- J6 commission to ledger to withdrawal: CAS two-approval and payout SoD exist; sandbox/bank-file only; no BD rail.
- Security and unauthorised access: RLS, step-up, SoD, audit as in PROJECT_ENGINEERING_CONTEXT (`engineering/PROJECT_ENGINEERING_CONTEXT.md:38-54`).
- Refund/payment failure/duplicate purchase tests: no compliance-side coverage; refund logic only in ord/comp (`ord/event-ingest.ts:110`, `comp/late.ts`).

---

## 9. Evidence index (path:line - fact)

Research and decisions
- `research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:9` - screening grade, no Bangladeshi counsel or tax adviser has reviewed it.
- `research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:15-19` - five-line result (closed in practice; enforcement active; do not target MLM operators; affiliate is a question for counsel; data law open).
- `research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:26-32` - licence, penalty, 4 licences/none since 2015, Digital Commerce guideline, 2022 and 2025 enforcement.
- `research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:38-43` - AQ-BD-01..04 unanswered; no news after 2022 is weak evidence.
- `research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:49-55` - 10% s.94, 10% MFS s.90, 20% non-resident, return form not found, no rate ships until adviser confirms.
- `research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:62-68` - PDPO 2025, strict vs narrow localisation, amendment 2026, conflict C-BD-1.
- `research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:78-81` - implications: no BD MLM pack, affiliate pack blocks multi-level overrides, Bangladesh as build location, payments see 72.
- `research-completion/72_PAYMENT_AND_PAYOUT_PROVIDER_SCREEN_BD_IN.md:32-34,36,43,52` - bKash, SSLCommerz, Nagad/BEFTN not read; no adapter until AQ-BD-01; letter to bKash.
- `research-completion/75_MARKET_RESCORE_BANGLADESH_INDIA.md:17,24,34,49-51` - legal viability 1; totals 1.45/2.35/3.20; legal gate; do not enter/watch/build location.
- `research-completion/76_FEASIBILITY_AND_UNIT_ECONOMICS.md:5-9,60-63 [line UNVERIFIED: file has 62 lines]` - illustrative only; no price/cost evidence; Bangladesh favoured as low-cost build location (`:53`).
- `research-completion/77_PRICING_AND_GO_TO_MARKET_BD_IN.md:29,43,51-53` - no e-wallet/e-pin modules; avoid income claims; Bangladesh sales none to MLM operators.
- `research-completion/78_TECHNOLOGY_AND_REGION_BD_IN.md:17,23,33-40,47` - no hyperscaler region; BD pack technical items (BDT, TIN, NID restricted, 72-hour, bKash file, Bangla, July-June to confirm); OQ-38.
- `product-documentation/01-product-definition/04_MARKET_PACKS_INDIA_BANGLADESH.md:11,22,85,87-98,107,112` - nothing Confirmed; no BD MLM pack; BD-AFF conditional rows; AQ-13; release rule.
- `RESEARCH/51_LEGAL_AND_REGULATORY_RESEARCH (1).md:39,55,60-68,135-151,155-198,205-214,239-240,246` - Bangladesh matrix row, FTC earnings claims, §3.2, CMP-01..17, wallet/payout legality, MH-REQ, Q-2/Q-3/Q-9.
- `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:43-45,52-53,55,58-59,62,66,68,76-81,89,94,148,190,241,325` - X-01..X-24 subset, DEC-01..DEC-06, DEC-14, DEC-20, C-14, AQ-13, OQ-37, hard blocker.
- `product-documentation/09-governance/02_DECISION_LOG.md:37` - DEC-20 full row with rationale.
- `engineering/ARCHITECTURE_DECISION_LOG.md:17,21` - E-ADR-11 thresholds no default; E-ADR-15 packs not activated until Confirmed.
- `engineering/increments/B-MKT/PLAN.md:290` - C-BM-4 conflict between E-ADR-15 and risk-acceptance go-live.
- `engineering/context/MONEY.md:445-446` - Bangladesh pack summary, "not specified for build".
- `research-completion/10_USER_JOURNEY_MAPS_RECONSTRUCTED.md:50-51` - BD 72-hour complaint, 10-day refund notes (Phase 2, from Digital Commerce Guidelines).

Code and migrations
- `apps/api/src/modules/cpl/guardrail-checks.ts:114-127` - two predicates; unknown predicate = opaque warned.
- `apps/api/src/modules/cpl/guardrails.ts:32-55,93-134` - evaluation and acknowledgement logic.
- `apps/api/src/modules/cpl/guardrail-routes.ts:15,80-131` - override with step-up, SoD, justification 20-2000.
- `apps/api/src/modules/cpl/pack-rules.ts:197-210 [line UNVERIFIED: file has 35 lines]` - pack rules read; screening mandatory count.
- `apps/api/src/modules/cpl/routes.ts:77-85,92-154` - pack rule route; snapshot and drill routes.
- `apps/api/src/modules/cpl/grievance-case.ts:11-14,49-99` - grievance case type; subjects participant/market.
- `apps/api/src/modules/cpl/grievance-escalation.ts:40` - hourly escalation job.
- `apps/api/src/modules/cpl/inputs.ts:19-28,63-71,128-129` - settings with no default; facts from `cpl_fact_*`; method version check.
- `apps/api/src/modules/imp/facts.ts:11,25,39` - only writer of `cpl_fact_*`.
- `packages/compliance/src/{types.ts:4-14,66-76; r1.ts; r2.ts; r3.ts; r5.ts:8,19-25; figure.ts:5; index.ts:20-36}` - purposes, source kinds, config, indicators, hard-coded bands, method version.
- `packages/compliance/test/static.test.ts:8-17` - no float/clock/random.
- `apps/api/src/modules/cas/types.ts:7-10,81-83` - fixed case type list; two approvals hook.
- `apps/api/src/modules/ten/checklist.ts:22-36,203-215,224,245,265` - checklist and pack rules status.
- `apps/api/src/modules/ten/go-live.ts:205-239` - risk acceptance gate.
- `apps/api/src/modules/ten/markets.ts:96-100,132,140-148`; `market-routes.ts:28`; `market-validation.ts:13-15` - market creation and pack constraints.
- `apps/api/src/lib/locale.ts:8` - supported locales en, de.
- `apps/api/src/modules/pay/providers.ts:9-11,21,40,216` - provider kinds, funds_holder, adapters.
- `apps/api/src/modules/comp/statements.ts:192` - `disclosure_url: null`.
- `packages/db/migrations/0101_b1_launch.sql:134-176` - `guardrail_rule`, `tax_rule`; no rows ship.
- `packages/db/migrations/0700_bmkt_packs.sql:2-3,35-83,95-153 [line UNVERIFIED: file has 151 lines]` - pack_rule, tax_rule checks, `market_pack_rules`.
- `packages/db/migrations/0701_bmkt_tax.sql:125-176` - tax year bounds, withholding matches/instructions.
- `packages/db/migrations/0004_import_compliance.sql:112-150,156,198` - fact tables, purpose and source_kind CHECKs, snapshots.
- `packages/db/migrations/0103_b1_cases.sql:4-8` - case type CHECK.
- `packages/db/migrations/0300_b3_plans.sql:279-300` - `guardrail_decision`.
- `packages/db/test/fixtures/in-2026-0.ts:1-12` - India pack is a test fixture only.
- `packages/db/test/bmkt-guards.test.ts:676` - only Bangladesh-coded test market.
- `apps/api/src/seed.ts:175-207` - e2e fixture pack, labelled not real.
- `apps/web/src/refused-content.test.ts:4-14`, `apps/web/src/features/portal/team-rank.test.tsx:158-161`, `apps/web/src/features/overview/overview.test.tsx:167-168`, `apps/api/src/modules/comp/portal.test.ts:63` - refused-content tests.
- `engineering/TRACEABILITY.md:19-24,54-56,134-137,145-147` - FR status for CPL/TAX; FR-CPL-009/010/011 unbuilt.
- `engineering/MASTER_PROJECT_MEMORY.md:13-14` - B-MKT records: 5602 tests passed; open BUG-131/132; no real payouts, sandboxes only (`:8`).

## 10. Not read / UNVERIFIED
- Primary legal texts (2013 Act, Digital Commerce Operational Guidelines PDF, Bangladesh Bank circular, Income Tax Act 2023, PDPO). The repo itself did not read them (`research-completion/70:29,31`). I did not either.
- `research-completion/71` (India) and `74` were not audited here; India values appear only as comparison.
- Whether DEC-20 is enforced by a rule outside `apps/` and `packages/` (e.g. deploy config, `site/`) is UNVERIFIED; I searched only `apps`, `packages` and the docs listed.
- Cross-module behaviour (referral attribution, ledger, payouts, orders) is covered by sibling audits in `engineering/transformation/audit/`; not re-verified here.
- I did not run the test suite; pass counts are quoted from the engineering records.
