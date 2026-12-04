# 07 - Compliance, Integrity and Disclosures (DPS)

Status: DESIGN ONLY. No source code changed. Date: 2026-11-29. Upstream: `design/00_DESIGN_BRIEF.md` (cited BRIEF sN), `gap/integrity_compliance.md` (GAP-IC), `audit/compliance_bangladesh.md`, `audit/decisions_conflicts.md`.
Companions (not duplicated here): 02_BUSINESS_MODEL_AND_ADR_CONFLICTS.md (full ADR text), 04_TARGET_ARCHITECTURE.md (modules, RLS, flags), 05_COMMERCE_SUBSCRIPTION_AND_COMMISSION_SPEC.md (commission entries, checkout, subscription mechanics), 06_UX_IA_ONBOARDING_AND_MOBILE.md (screens and copy placement), 08_ROADMAP_INCREMENTS_AND_QA_PLAN.md (sequencing, test plan), 09_OPEN_DECISIONS_AND_DEFAULTS.md (OD register).

## 0. Conventions and honesty rules

| Label | Meaning |
|---|---|
| VERIFIED | Read in the file named (`path:line`) by this author in this pass, or by the brief's seam ledger (BRIEF s2). |
| UNVERIFIED | Not confirmed in code or text. Needs a DPS-0 spike, a founder answer or counsel. |
| COUNSEL-REQUIRED | A legal or tax point. Nothing in this document is a legal conclusion. The only legal sources in the repo are screening grade: secondary sources, no counsel review (`research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:9`). Primary texts (2013 Act, Digital Commerce Guidelines PDF, Bangladesh Bank circular, Income Tax Act 2023, data-protection ordinance) were not read by the repo (`70:29,31,49,61`). |
| PROPOSED DEFAULT | Stored as approved, versioned configuration (DEC-14/X-11), unset until the business confirms. No rate, threshold, window, fee or cap is asserted anywhere below. |

Local IDs: CR-nn (counsel questions, from GAP-IC s6, registered in the counsel brief of DPS-0), FC-nn (fraud/abuse controls), HD-nn (holds and cooling-offs), RV-nn (reversal cases), TM-nn (threat-model rows). Gate IDs CG-01..CG-22, ADR IDs E-ADR-DPS-nn, open decisions OD-nn, increments DPS-n and release gates G0..G3 are the BRIEF's, used unchanged.

## 1. Summary of positions

1. By DB invariant there is no `commission_entry` without a paid, non-refunded `order_line_id` (set-once, NOT NULL); registration, onboarding, training, rank and referral touches never create money (BRIEF s4, s8). That proves a paid line exists; it does NOT by itself prove pay is not recruit-driven: `pay.fast_start` pays upline tiers on a new buyer's orders inside a window after enrolment (`packages/engine/src/primitives/fast-start.ts:1-47`) and `enrolment_only_pay` explicitly does not match it (`cpl/guardrail-checks.ts:41-44`; it also skips `pay.matching`, `:95`). Recruit-linked bonus kinds are therefore refused by the allowed-kind list and by new predicates (`recruit_window_pay`, `self_purchase_upline_pay`; DPS-3 exit), and guardrails and R1/R3 monitor the rest; they are not the control.
2. The operator risk is new. The existing register (DEC-20/X-20) governs selling a tool to Bangladeshi MLM operators; the vision makes the company itself the seller and network operator (`audit/compliance_bangladesh.md` CF-2; `70:17`). Whether any Bangladesh member commission is lawful is COUNSEL-REQUIRED and unanswered. Bangladesh stays a draft market, enforced in database code, not UI (E-ADR-DPS-16, CG-03).
3. DEC-20/X-20 has no code behind it today: market code accepts any ISO country and `market_pack` is free text (`apps/api/src/modules/ten/markets.ts:96-100`, `market-routes.ts:28` per GAP-IC s1; UNVERIFIED by me beyond the audit). The `pack_rules` go-live item completes for an empty pack and risk acceptance is allowed while rules sit at `screening` (`apps/api/src/modules/ten/checklist.ts:215`, `go-live.ts:217-220`, VERIFIED). Both must be tightened for restricted markets.
4. The integrity machinery that exists watches plans, participants and payouts, not sales or subscription cycles (GAP-IC s1.1). One new store `itg` (signals, holds, detector runs) is wired into commission eligibility and `pay_payee_blockers`; the existing case, guardrail, SoD, step-up, idempotency and audit machinery is reused unchanged.
5. Disclosure and claims controls are launch blockers for any member-facing sales content (CG-05, CG-07), not polish. The legacy site's estimator, projected rank, stats, testimonials and published rates are a liability independent of code (OD-24).

## 2. Legal review checklist (all COUNSEL-REQUIRED)

### 2.1 Bangladesh and cross-market counsel brief (CR-1..CR-14, delivered at G0 with CR-15..CR-19 added in the final review, CG-02)

"Repo says" = what the screening-grade research states, not verified law. "Blocks" = what the answer gates.

| ID | Question for counsel | Repo says / source | Status | Blocks |
|---|---|---|---|---|
| CR-1 | Does a referral network selling digital products and services through independent members, with direct and/or team commission, fall inside "MLM" or "network business" under the 2013 Act and the 2021 digital-commerce guideline? | Licence required; four issued 2014, none renewed after 2015, none since; 5-10 years and fine up to Tk 50 lakh (`70:15,26-28`); guideline reportedly says MLM or network businesses cannot be managed through digital commerce, PDF not read (`70:29`) | Unanswered | Any Bangladesh member commission (CG-03, G3; CG-20 if Bangladesh is the pilot market) |
| CR-2 | Is single-level (direct-only) commission outside the Act (AQ-BD-01)? Does a free referral link, or a referral reward without commission, change the answer? | Open question for counsel (`70:38`); BD-AFF blueprint blocks pay on a recruit's sales (`product-documentation/01-product-definition/04_MARKET_PACKS_INDIA_BANGLADESH.md:93`, cited by GAP-IC, not re-read) | Unanswered | Direct kind in Bangladesh (OD-06) |
| CR-3 | Operator and founder exposure now that the company is seller and network operator (AQ-BD-02, AQ-BD-04 re-posed) | AQ-BD-02/04 were vendor questions (`70:39-41`) | Unanswered, question changed | G2 (via CG-20 for the pilot market), G3, E-ADR-DPS-01 |
| CR-4 | Licences or registrations to run a marketplace, sell SaaS and services, collect payments, pay commission | Not researched | Not researched | G2 (via CG-20), G3 |
| CR-5 | Member earnings balance and withdrawal: e-money or payment-service licensing; who contracts with the payout provider (Q-2, Q-9) | `RESEARCH/51_LEGAL_AND_REGULATORY_RESEARCH (1).md:239,246`; Option 1/2/3 analysis `:190-197`; Bangladesh Bank licenses PSPs for e-wallets `:172` | Open | CG-08 |
| CR-6 | Central-bank rules on prepaid, annual and lifetime subscription payments and on member balances; the 2025 circular treating MLM as an AML risk | `70:31`, circular not read | Open | G2 (via CG-20/CG-21), DPS-7 |
| CR-7 | Data law: strict vs narrow localisation, NID handling, ordinance vs act, controllership of prospect data (AQ-BD-06, C-BD-1, OQ-27) | `70:62-68`; OQ-27 in `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:357` | Open, sources disagree | CG-11 |
| CR-8 | Withholding rate, TIN uplift, deposit and return process (AQ-BD-05); VAT or digital-services tax on customer sales; invoice numbering; withholding on referrers who are not position holders | Withholding 10% (s.94 Income Tax Act 2023), 20% non-resident: secondary only (`70:49-55`); VAT unresearched; withholding matches position-holding payees only (`packages/db/migrations/0701_bmkt_tax.sql:164-167` per audit) | Open | CG-10, OD-25 |
| CR-9 | Customer refund, cancellation and cooling-off rights per offering kind; confirm 72-hour complaint and 10-day refund figures from primary text | Appear in secondary docs (`research-completion/..` PD-04, doc 78, research 10) but not in doc 70 (GAP-IC IC-16); UNVERIFIED | Open | CG-06 |
| CR-10 | Earnings-disclosure and marketing-claims standards; use of the word "wallet"; testimonial rules | `RESEARCH/51...(1).md:55` (FTC typical-participant guidance, US only), `:139` (CMP-05) | Open | CG-05, CG-07 |
| CR-11 | Provider terms in writing (bKash, Nagad, SSLCommerz, banks) for collection and payout (AQ-01) | No provider has answered in writing (`research-completion/72_PAYMENT_AND_PAYOUT_PROVIDER_SCREEN_BD_IN.md:10`); bKash corporate disbursement eligibility `?` (`72:32`) | Open | CG-04 |
| CR-12 | Consumer-protection and e-commerce duties of an operator: seller identity display, complaint handling, delivery terms, digital-content rules, per target market | Not researched | Not researched | G2 (pilot market, via CG-20 and CR-17; real customers pay at G2), G3 (each market) |
| CR-13 | Agreement enforceability: electronic acceptance evidence, language, minors, independent-contractor status, unilateral change of commission terms and notice | Not researched; notice shortening already COUNSEL-REQUIRED (E-ADR-DPS-12) | Not researched | CG-05 |
| CR-14 | Prohibited or restricted business lists of payment providers for MLM-adjacent models | Mainstream processors restrict MLM; India providers name "MLM collection fees" (`72:15-26`) | Open | CG-04 |
| CR-15 | AML, KYC, sanctions and suspicious-activity reporting duties of a company that collects customer money and pays commissions to individuals: payee identity checks, account-holder name match, evidence stage, screening, reporting process. The repo research says a 2025 central-bank circular treats MLM-type schemes as AML risks (`70:31`, circular not read); the design currently DROPS registration identity checks (`03` REG/G33) and relies on bank-detail cooling-off and a tax profile at payout, with no payee/account-holder match, no suspicious-activity process and no sanctions screening | `70:31`; `03` REG/G33; `09` MR-24 | Not researched | G2 (CG-21), G3 |
| CR-16 | Product delivery model and data roles: who operates and delivers each SaaS/EdTech offering (own product vs resold third-party), vendor or reseller agreement, licence/EULA/SLA terms, controller/processor split and data-processing terms for customer data held INSIDE a sold product (school management implies student and possibly minors' data), erasure/export for that data | Not researched; the catalogue (`02` s2.2) lists school management, LMS, CRM, accounting; `05` s2.2 preflight covered only lifetime/licence terms text and refund policy | Not researched | DPS-2 first live publish, G2 (CG-22) |
| CR-17 | Customer-facing referral and seller-identity disclosure: that the referrer is an independent member who may be paid a commission on the purchase, that the contract is with the company, member consent to be named ('referred by <first name>') on an anonymous page, advertising-endorsement and consumer-protection treatment | Not researched; today the customer sees only 'Referred by <first name>' and a refund-policy link (`06` s13.3) | Not researched | G2 (CG-05, CG-06), G3 |
| CR-18 | PILOT-MARKET OPINION (any country, not only Bangladesh): classification of the referral/commission model under direct-selling, MLM, pyramid and business-opportunity law; permitted commission kinds and depth; operator licensing (CR-4); consumer duties (CR-12); data law for the pilot cohort (CR-7). Recorded as `counsel_confirmed` for that market | Only Bangladesh and India have repo research (`70`, `71`, `75`), screening grade, no counsel review | Not started | G2 (CG-20), any commission policy activation |
| CR-19 | India (only if India is chosen as a market, OD-27): see the India block in 2.2 (`71`, `74`, `75`; AQ-IN-01..06) | `71` | Screening only | G3 India |

Only written counsel answers move a row; the platform never records "we think it is fine" as `counsel_confirmed` (X-10/X-21: it certifies no legality).

### 2.2 Per-market review template (every additional market, before its G3)

| Topic | Evidence required to mark complete | Platform control |
|---|---|---|
| Direct-selling / MLM / pyramid / business-opportunity law | Counsel opinion naming permitted commission kinds and depth | `market_legal_review` = counsel_confirmed; recorded as a pack row naming kinds and depth |
| Licence or registration of the operator | Document in `licence_evidence` go-live item (`checklist.ts:24`) | Existing evidence item |
| Entry fee / mandatory purchase / mandatory subscription rules | Counsel + pack rule | `participant_fee_policy` pack kind; offering publish refuses joining-fee offerings (CG-06) |
| Consumer protection, e-commerce, auto-renewal, cancellation | Counsel | `refund_policy`, `cooling_off`, `disclosure_requirement` pack kinds; CG-12 |
| Payment services (collection, payout, balance display) | Written provider eligibility; counsel | `provider_config` eligibility and `funds_holder`; CG-04, CG-08 |
| Tax: customer-side VAT/GST/invoice; commission withholding incl. non-position referrers | Adviser-confirmed rows | Pack rows with basis status; tax profile required before payable (R-I24); CG-10 |
| Data protection, localisation, cross-border, breach contacts | Counsel; `data_region` attestation | Privacy map completeness (CG-11); `data_region` and `breach_contacts` items (`checklist.ts:30,33,38`) |
| Advertising, earnings claims, testimonials | Counsel-authored restricted terms | `claims.policy`, `approved_claim`, disclosure gate (CG-05, CG-07) |
| Language of legal text | Reviewed translation per locale | Per-locale agreement versions; `bn` locale needed to pass `portal_languages` (`checklist.ts:213-214`); machine translation of legal text refused |

India (read in the final review; screening grade, secondary sources, no Indian counsel or chartered accountant has reviewed it; NOT legal advice): `research-completion/71_INDIA_MARKET_LEGAL_TAX_SCREEN.md` summarises direct-selling duties under the Consumer Protection (Direct Selling) Rules 2021 as amended 2023: DPIIT registration of the direct-selling entity, registered office in India, chief compliance and nodal officers, grievance acknowledgement within 48 hours and resolution within one month, NO entry or registration fee, a written agreement with each direct seller plus KYC and an ID card, public registers of sellers and delisted sellers, consumer data stored in India; commission withholding 2% under s.393 above a yearly threshold (secondary); open questions AQ-IN-01..06 (personal-purchase requirement, scope of in-country data, buy-back/cooling-off duties, state reporting formats, GST on commission). Design consequences this set must flag: REG/G33 (no identity/KYC at registration) and open `registration.mode` are MARKET-DEPENDENT, not universal; the `participant_fee_policy` pack kind and the joining-fee refusal map to the 'no entry fee' duty; the grievance register and delisted-seller register exist (`cpl`); in-country data region interacts with OD-21. India is NOT a decided launch market: OD-27 (pilot market) and OD-05 record whether it is in scope; if it is, CR-19 is run as a full per-market review before its G3. All other markets: no research in the repo.

## 3. DEC-20 / X-20 situation and options

### 3.1 Situation (verified facts)

| Fact | Evidence |
|---|---|
| X-20/DEC-20 text: do not sell to Bangladeshi MLM operators; no Bangladesh MLM pack; single-level affiliate pack only after counsel answers AQ-13; status Provisional | `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:62,94` |
| Research recommendation: Bangladesh MLM "do not enter"; affiliate = "watch, ask counsel once, no build"; Bangladesh as build location is neutral to positive | `research-completion/75_MARKET_RESCORE_BANGLADESH_INDIA.md:49-51` |
| Single-level can be expressed as a guardrail block "no new mechanism needed" (research claim) | `70:78-80`. Not true for a per-transaction model: no `single_level_only`/depth predicate exists, only `enrolment_only_pay` and `starter_kit_volume` (`apps/api/src/modules/cpl/guardrail-checks.ts:114-117`, GAP-IC IC-08) |
| No code gate: any country can be a market; a market can go live with an empty pack; risk acceptance covers screening rules | `ten/checklist.ts:215`, `ten/go-live.ts:217-220` |
| New vision conflicts: team/referral/recurring commission, Bangladesh named as a target, company as operator | Task text; `audit/compliance_bangladesh.md` CF-1, CF-2, CF-7 |

### 3.2 Options

| Option | What it means | Upside | Exposure / cost | Needs |
|---|---|---|---|---|
| A. Hold (recommended default, in BRIEF) | Bangladesh market exists only as `draft`; code refuses go-live and any commission policy activation without `counsel_confirmed`; first Bangladesh deliverable is the counsel brief | No additional exposure is created by THIS build; existing exposure from the current public site and from any real network is unassessed (COUNSEL-REQUIRED, OD-24, OD-02); code is ready for any counsel answer | Bangladesh launch waits on counsel and provider letters | E-ADR-DPS-16; CG-02, CG-03 |
| B. Direct-only (depth 1, seller-only commission) after written counsel answer to CR-1/CR-2 | `counsel_confirmed` pack row names `direct` and depth 1; team, upline, recurring-upline stay OFF | The structure the research leaves open for counsel to assess (`70:18`); not a legality judgement | Counsel may still say no; operator exposure CR-3; payout rail unknown (`72:36`) | CR-1..CR-3, CR-11; superseding ADR recording the permitted structure |
| C. Sell without member commission in Bangladesh | Customers buy; members are not paid in that market (referral links off) | Avoids the MLM question for commission; still needs CR-4, CR-8, CR-12 | Removes the founder's core model there | Counsel on whether links without reward are outside the Act (CR-2) |
| D. Operate network elsewhere, Bangladesh = build location only | Markets chosen per counsel-confirmed pack; Bangladesh staff build and support | Matches research stance (`75:51`) | Founder must accept the market choice (OD-05) | OD-05, per-market CR list |
| E. Full vision (team/override/recurring-upline) in Bangladesh | Not offered. The research documents no route to it | None supportable from the repo | Highest; research says closed in practice (`70:15`) | Counsel opinion plus licence-level change; separate ADR; the design brief does not build toward it |

Recommendation: A now; B or C only on a written counsel answer; D is labelled an ASSUMPTION PENDING COUNSEL AND MARKET RESEARCH (the only alternative-market research in the repo, India `71`, `74`, `75`, is screening grade; no market is assumed lawful) and is the placeholder for revenue timing only. This is an engineering posture, not a legal view.

### 3.3 What the ADR must say (E-ADR-DPS-16, with E-ADR-DPS-01)

1. DEC-20/X-20 are marked superseded-in-part, not deleted (CG-01). Replacement rule: "restricted jurisdictions are code-enforced; a restricted market goes live, and any non-direct commission kind activates, only with a `counsel_confirmed` pack row naming permitted kinds and depth."
2. Seed `restricted_jurisdiction` with Bangladesh at `screening`, `source_ref` research-completion/70 and 75.
3. Founder acknowledges that DEC-20's original rationale (vendor exposure) now applies to the company itself.
4. The platform records basis status and never states a market is lawful (X-10/X-21).
5. (Final review) The restricted flag is NOT limited to Bangladesh and NOT keyed on the country code alone. A market with no `market_legal_review` row is treated as RESTRICTED UNTIL REVIEWED (default for an unreviewed market), and the flag attaches to the market's country code, CURRENCY and language pairing: a BDT-currency market, or one offering `bn`, cannot go live (and no commission policy activates in it) without the review, whatever country code it carries. Bangladesh is seeded at `screening`; seeding is not the rule.
6. (Final review) G2 additionally requires CG-20: a written counsel opinion for the PILOT market, whichever country it is (CR-18, covering CR-3, CR-4, CR-6, CR-12 for that market), recorded as `counsel_confirmed` with permitted kinds and depth. Direct commission is the default kind, not a legal finding.

### 3.4 Enforcement design (CG-03; DPS-3)

| Mechanism | Behaviour | Test (must exist) |
|---|---|---|
| `restricted_jurisdiction` | Country codes AND currency/language pairings flagged at market creation/screening; Bangladesh seeded; unreviewed market = restricted until reviewed | Creating a BD-coded market inherits the flag; a BDT-currency market with any country code inherits it; a market with no review cannot go live |
| Residency / eligibility declaration (final review, OD-27) | Registration and checkout carry a residency/eligibility declaration with a refusal path (age/residency rules UNSET, COUNSEL-REQUIRED) and a payout-country check against the market; the pilot market, its currency and the residency of the allowlisted cohort are named decisions (OD-27) and inputs to CR-7. The rule 'no Bangladeshi personal data in production until CR-7 is answered' (8.2 item 5) is enforced by this declaration plus the market gate, or is dropped and routed through CG-11; it must not be left as an unenforced sentence | Declaration refusal test; payout-country mismatch refused; BDT market cannot hold production data without CR-7 |
| `market_legal_review` + insert-only events | not_started, brief_sent, opinion_received, counsel_confirmed, restricted; opinion document linked; confirmation names permitted kinds and depth as a pack row | State machine and set-once guards |
| Go-live item `legal_review` (automatic) | Complete only when counsel_confirmed, for restricted markets; empty pack is incomplete; risk acceptance cannot substitute | Empty pack fails; risk acceptance fails; settings edit cannot flip a BD market live (BRIEF s8) |
| Commission policy activation (`cmn`) | Refused unless plan version in force has a rule on the volume AND the market's allowed-kinds pack row contains the kind AND (restricted market => counsel_confirmed) | Team/upline/recurring-upline refused in a draft BD market |
| Enforcement locus | DB function and trigger on market go-live and on policy activation, not only API checks | Direct SQL insert path cannot bypass |
| `network.member_view` and team widgets | OFF by default in restricted markets (E-ADR-DPS-21) | Flag-off sweep |

Existing markets: the rule applies at the next go-live or activation; it must not retro-block markets already live (BRIEF s9 backward compatibility). UNVERIFIED whether any live market exists outside the staging data.

## 4. Earnings disclosure

### 4.1 Principles

No guaranteed income; no projections, "earn up to", calculators, targets, streaks, ranked leaderboards or growth deltas in any member or public view (X-01, BR-HON-01, retained by E-ADR-DPS-07 and E-ADR-DPS-21). Earnings shown to anyone come from real payout data including zero earners (X-02; `packages/compliance/src/r5.ts:76` counts participants earning more than zero over the whole population). Figures carry a definition and an as-of date; uncommitted amounts are labelled "recorded, awaiting approval, not payable" and show status and base, with an amount only after a run has calculated it (BRIEF s3.7, s4).

### 4.2 Content of the disclosure (per market, per locale, versioned)

| Block | Content | Source of truth |
|---|---|---|
| What commission is paid on | Paid product/service sales only; registration, training, recruitment, joining do not earn; commission kinds actually enabled in this market | Approved commission policy versions + market pack row |
| How and when it becomes payable | Statuses pending / approved / paid / reversed / cancelled; hold windows; weekly run and second-person approval in plain words; withdrawal is "include me in the next batch" for the full payable | `cmn`, plan versions, `wal` |
| What reduces or reverses it | Refunds, chargebacks, cancellations, expiry, failed renewals; receivable netted against future commission; no bank debit | Section 11, ADR-17 |
| Costs and conditions | Any cost to sell (none may be mandatory; fees refused); tax withholding where a pack row exists; payout charges: none (no fees by design) | Pack rows; OD-25 |
| Results statistics | Distribution including zero earners and the share earning nothing, from a pinned compliance snapshot with population, method version, input hash | `earnings_disclosure_version` referencing a snapshot (R5), see 4.4 |
| Source mix | Share of commission from customer sales vs enrolment/personal use (R1-R3) | Snapshot |
| Statement of non-guarantee | PILOT wording is a non-guarantee ONLY ('no income is guaranteed; earnings depend on real sales'), counsel-authored (COUNSEL-REQUIRED, CR-10). Outcome-style statements ('most members earn little or nothing') are allowed ONLY when backed by a pinned snapshot (4.4): at pilot no statistics exist and the cohort is too small for a distribution, so such a sentence would itself be an unsubstantiated claim. No testimonial of earnings | `claims.policy` |
| Complaints path | Grievance/complaint route and timers | Pack `grievance_register` rule |
| Version and effective date | Version id, publication date, previous versions retained | `earnings_disclosure_version` |

### 4.3 Lifecycle

draft -> in review -> approved (author != approver, step-up) -> published (two people) -> withdrawn. Insert-only versions; publication creates a stable public URL. Cadence is `disclosures.policy` (UNSET). Edits are new versions.

### 4.4 Open point: where do disclosure figures come from at pilot? (unresolved)

The brief defers the native `cpl_fact` writer (BRIEF s8 "DEFERRED (must-fix 7)") while also shipping `earnings_disclosure` v1 in DPS-3. R1-R5 read only imported `cpl_fact_*` batches today (`apps/api/src/modules/imp/facts.ts:11,25,39` per audit), and R5 bands and the 100-minor-unit assumption are hard-coded (`r5.ts:7-25`, VERIFIED 7). So there is no built source of figures for the new model at G2.
PROPOSED DEFAULT for the pilot: disclosure v1 is text only (blocks 1-3, 6-9) with no results statistics, plus an explicit statement that statistics are not yet available; no earnings figure may appear in any asset, landing page or dashboard widget until a version with a pinned snapshot is published (R-I14). Reason: a pilot cohort is small enough that a distribution is meaningless and re-identifying; a minimum group size applies to any published figure (same principle as `net`, BRIEF modules). Statistics begin only when a native fact writer (separate ADR and golden proving `cpl-method-1.0.0` snapshots reproduce byte-identically) or an equivalent ledger read model exists. Decision owner: business + counsel. Flagged in section 16.

### 4.5 Placement

| Placement | Rule | Gate |
|---|---|---|
| Registration page and onboarding | Link shown on the registration page and in onboarding; the ACKNOWLEDGEMENT (kind `earnings_disclosure`) is gated at the FIRST SHARE LINK, not at account activation (account activation needs only `member_terms` and `privacy_notice`). This is the single gate point and matches 7.1, `06` s7 step 5 and `09` MR-14 (the earlier 'before the account is activated' wording is withdrawn) | CG-05 |
| Member marketplace and compare views | Commission text appears ONLY after a published disclosure version exists; `catalog.commission_visibility` defaults to `hidden` until then (MR-68, CL-5 extended to the marketplace) | CG-05 |
| First share link and every "share" screen | Disclosure + commission schedule must be accepted before a share link is first issued; short pointer on each share page | CG-05 |
| First withdrawal request | Acceptance gate | CG-05 |
| Earnings, balance, pending-commission and dashboard widgets | Persistent link; statement response `disclosure_url` (currently `null`, `apps/api/src/modules/comp/statements.ts:192`, VERIFIED) populated | CG-05 |
| Member sales pages, marketing assets, landing pages | Mandatory disclosure footer on any asset that mentions commission; commission references blocked in assets until a published disclosure exists (`marketing.allow_commission_references`) | CG-05, CG-07 |
| Public tenant URL | `GET /v1/public/earnings-disclosure`, pre-tenant lookup via `tenant_by_host`, rate-limited, uniform response; declared anonymous | DPS-3 |
| Customer checkout and landing pages | Not an earnings document; customer sees terms and refund policy, not commission figures. NEW (CR-17, COUNSEL-REQUIRED): a customer-facing referral and seller-identity disclosure ('you were referred by an independent member of <company> who may receive a commission on your purchase; your contract is with <company>'), shown at checkout, on landing pages and in shared assets, and logged with the consent evidence; the member consents to being named ('Referred by <first name>' otherwise shows the generic wording) | CG-05, CG-06, CG-07 |

## 5. Claims policy

### 5.1 Rules (configuration `claims.policy`, per locale, counsel-authored lists; starts empty)

| ID | Rule |
|---|---|
| CL-1 | Banned: income guarantees, "earn up to", income examples or calculators, "passive income", "no risk", lifestyle-income imagery, earnings testimonials, projected rank/income, recruitment-incentive messaging as the lead call to action ("build your team", "join and earn"). |
| CL-2 | Banned without substantiation on file: statistics, superlatives, customer counts, payout totals, "licensed/compliant/verified/on-chain" status claims, outcome claims for services (SEO, ads, growth results). |
| CL-3 | Testimonials: real customer, written consent, no earnings content, substantiation in `approved_claim` (R-I16). |
| CL-4 | Referral links lead with an offering, not with joining; join/invite links OFF per market (`link_policy`) until counsel (E-ADR-DPS-05, R-I20). |
| CL-5 | Commission references only after a published disclosure and with the mandatory footer (R-I14). |
| CL-6 | Member-authored text is never uploaded as collateral in v1 (BRIEF s13); personalised greeting text is scanned. |
| CL-7 | Legal-status or certification wording by the platform is refused (X-10, X-21). |
| CL-8 | Bengali money and earnings strings (final review): draft titles in `06` s7 use terms such as 'আয়' (income) for 'How earnings work' and 'Earnings and balance' and 'পারিশ্রমিক' (remuneration/wage) for 'How you are paid', which may carry income or employment connotations that the English wording and the independent-contractor framing avoid. They are machine-quality and not native-reviewed (`06`). Every Bengali money/earnings string is COUNSEL-REQUIRED and native-reviewed before use, and a counsel-reviewed Bengali restricted-terms seed list (income, guaranteed, passive and similar terms, including transliterations) is a required input to CG-07: the Bengali wording test has NO baseline today and `claim_scan` can be evaded by Bengali phrasing. |

### 5.2 Mechanism

1. `claim_scan` (insert-only result per scanned text version) runs at submit and at publish for offering copy, marketing assets, landing pages, greetings. It is advisory: it cannot understand context and can be evaded by transliteration or Bengali phrasing (acknowledged, BRIEF s8).
2. The real control is two-person approval (author != reviewer by DB CHECK for assets). A restricted-term hit blocks approval until a second person acknowledges with a written reason (20-2000 characters, as guardrail override). Test: banned-term asset cannot be approved without justification (DPS-3 exit).
3. Withdrawal of an approved asset is immediate (step-up + reason); visibility requires an approved version AND a scope row (default deny); reinstatement needs a new review.
4. `approved_claim` rows (versioned, substantiation document, locale) are the only way a factual claim appears in copy.
5. Existing build-time wording tests (`apps/web/src/refused-content.test.ts:4-14`, TS-53 regexes in `team-rank.test.tsx:158-161`, `overview.test.tsx:167-168`, `comp/portal.test.ts:63`) are honest-copy tripwires. They must be narrowed by ADR (E-ADR-DPS-07) to approved catalogue keys and files with an independent reviewer, in the same commit as any wording change, never deleted. This ADR is approved before the first UI increment (DPS-0 scope).

### 5.3 Legacy site (OD-24, CG-07)

Not a code change. Founder action before any member-facing launch: remove or correct the earnings estimator, "PROJECTED RANK TIER" (`site/network.phoyev.com/index.html:234`), "40K+" and "$22M+" stats (`:51,:56`), named testimonials and "Verified Partner" ids, "Verified On-Chain" wording (`partner-plan/index.html:168`; the audit log is a Postgres hash chain, `0003_audit.sql`), published multi-level rates, wallet/crypto payout statements. Replacement copy goes through the claims workflow (COUNSEL-REQUIRED). The 12-item digital-products page is seed for DRAFT catalogue names, descriptions and list prices only; no payout figure or claim is imported as policy (BRIEF s9, DPS-2).

## 6. Refund, cancellation and cooling-off policy structure

### 6.1 Structure (all values UNSET until counsel and business confirm; OD-09, OD-04)

| Layer | What it is | Where stored |
|---|---|---|
| Policy rule | Per offering kind: window unit and length, start event (payment, delivery acceptance, activation), conditions, exceptions (digital content already accessed, consumed services), who may approve | New pack rule kinds `refund_policy`, `cooling_off`, with basis status |
| Policy text | Plain-language document per locale, versioned | Agreement kind `refund_policy` (and `customer_terms`) |
| Offering binding | An offering cannot publish without a resolved policy reference, terms text (lifetime/licence), delivery owner (services) and a claims-clean description | `cat` publish preflight (CG-06) |
| Acceptance | Customer accepts terms and refund policy at checkout; evidence (version, time, IP/user-agent digest) stored with the checkout | `consent_event`, checkout |
| Execution | `refund` state machine requested -> approved -> executed -> rejected/exception; single staff up to a configured amount, second approver above; unset threshold refuses | `pmt` (BRIEF state machines) |

### 6.2 Offering kinds to resolve before each can publish

| Kind | Questions the policy must answer |
|---|---|
| Subscription (monthly/quarterly/annual) | Refund of current cycle; pro-rata or none on cancel; cancellation at period end; renewal reminder notice; price-change notice; auto-renew consent (CG-12) |
| Lifetime / one-time licence | Window and start event; effect when licence keys or accounts were used; meaning of "lifetime" in terms text (service life of the product) |
| One-time service / project / custom quote | Deposit refund; milestone refund affects only that unit; refund after delivery acceptance; pass-through costs non-refundable or not |
| Retainer / recurring package | As subscription, plus notice period for ending |
| Training/course | Window after first access |

### 6.3 Rules that apply regardless of values

- Refunds go to the original instrument only; no pay-from-earnings, no stored value (BRIEF s5).
- A refund of a commissionable line must carry its lines; an amount-only refund on a commissionable line is a blocking exception (`ord/event-ingest.ts:143-145` shape check; BRIEF s4). `renewal_failed` stays refused in `ord` (`event-ingest.ts:139-141`, VERIFIED).
- Cancellation never uses the `ord` cancelled event (it reverses all volume); subscription cancel is a `sub` state change (E-ADR-DPS-14).
- Customer cooling-off does not extend a member's earnings hold by itself: the eligibility hold (HD-1) is the release rule; a cooling-off longer than the hold is the sharper case and the reversal path (section 11) covers it.
- The 10-day and 72-hour figures in the repo are secondary and unverified (CR-9). They may enter only as `screening` pack rows.

## 7. Member agreement and T&C

### 7.1 Agreement kinds and gates (E-ADR-DPS-16, IC-18)

Today agreements are a single stream per market: `currentVersion` picks the latest `agreement_version` of the market regardless of kind (`apps/api/src/modules/par/agreements.ts:26-31`), acceptance is accepted only for that version (`:45`), enforced only at enrolment (`:68-76`), recorded by a staff route. So kinds cannot coexist today (VERIFIED). Add a nullable `kind` column with default member terms (immutable rows allow ADD COLUMN with DEFAULT, no backfill UPDATE), `currentVersion` per (market, kind), self-service acceptance routes.

| Kind | Gate (blocks until accepted) | Re-acceptance |
|---|---|---|
| `member_terms` | Account activation | On new version, with notice |
| `privacy_notice` | Registration submit; checkout | On new version |
| `earnings_disclosure` (acknowledgement) | First share link; first withdrawal | On new published version |
| `commission_schedule` | First share link; first withdrawal | On any activated policy change affecting the member, with the notice period from the plan flow (`plan.activation_notice_days`; shortening is COUNSEL-REQUIRED) |
| `refund_policy`, `customer_terms` | Checkout (customers) | Per order evidence |

Existing members: POSITION (final review, OD-33; counsel note COUNSEL-REQUIRED): already-committed payouts under existing staff batches continue unaffected; anything NEW under the DPS policy (the first share link, any commission entry under a DPS policy, any withdrawal request) requires acceptance of the current agreement set. 'What they do today' is defined narrowly as the existing staff-operated batch payouts and portal reads; it does not include the new capabilities. `agreements.reacceptance_blocks` is therefore a decision with an owner (OD-33), not a silent UNSET: otherwise grandfathered members would be paid under the new clawback/netting regime without ever accepting the disclosure or reversal terms.

### 7.2 Topics the member terms must cover (drafting list for counsel; no text proposed)

| # | Topic | Why / control it ties to |
|---|---|---|
| 1 | Independent contractor status; no employment, agency or partnership; no authority to bind the company | CR-13 |
| 2 | No fee, deposit, purchase or subscription is required to join, qualify, rank or earn | R-I5, R-I7, CG-06 |
| 3 | What is commissionable: paid sales only; what is not (registration, recruiting, training, own-purchase default) | R-I2, R-I4 |
| 4 | Commission schedule, its configurability, and change/notice mechanics (period boundary) | E-ADR-DPS-12 |
| 5 | Statuses and timing: hold, approval, payout; weekly run; second-person approval | HD-1, cmn |
| 6 | Reversal, clawback and receivable netting after payout; ageing visible; no bank debit; recoverability on exit | E-ADR-DPS-17, OD-10, CR-5 |
| 7 | Holds and reviews: reason codes only, appeal path; no automatic forfeiture or termination | R-I8, R-I11, R-I21 |
| 8 | Earnings balance is an amount the company owes, not a deposit or stored value; no interest, transfer or conversion (wording COUNSEL-REQUIRED) | E-ADR-DPS-06, CG-08 |
| 9 | Payout terms: bank details, cooling-off on changed details, tax profile and withholding, full-payable-only batches, no fees | pay module |
| 10 | Prohibited conduct: self-referral, fake or staged sales, misleading claims, unsolicited messaging, use of unapproved materials, income promises, recruitment-incentive messaging | Sections 5, 9 |
| 11 | Data duties for customer and prospect data (controllership, purpose limits, deletion, opt-out) | Section 8 |
| 12 | Customer-facing duties: honest representation of refund policy; no promises of delivery or results | CR-12 |
| 13 | Termination, effect on unpaid commission and network position (sponsor edges are history, not deleted) | X-24; genealogy case flow |
| 14 | Grievance and complaint route and timers | Pack `grievance_register` |
| 15 | Governing law, forum, language of the authoritative version, minimum age | CR-13 (all UNVERIFIED) |
| 16 | Electronic acceptance, evidence kept (time, channel, version, IP/user-agent digests) | `consent_event` |
| 17 | Training is free and optional; completion never gates payout | DPS-10 |
| 18 | Changes to terms, notice, and right to exit | CR-13 |

## 8. Data protection and prospect-data controllership

### 8.1 Data classes and posture

| Class | Examples | Posture (PROPOSED DEFAULT unless noted) | Evidence |
|---|---|---|---|
| Member identity and contact | name, e-mail, phone | Company is controller. Pseudonymisation on erasure; ledger rows retained | `participant_pseudonymised` guard; erasure model per audit |
| Customer (participant created at verified payment) | contact, order history | Company controller; contact hidden from members by default (`crm.customer_contact_access`) | BRIEF s3.6 |
| Lead / prospect (member-owned, NOT a participant) | name, contact, interest, notes | Company as controller (BRIEF OD-18 default); platform sends nothing to leads in v1; no bulk import; opt-out recorded. Controllership, member visibility and retention: COUNSEL-REQUIRED (OQ-27, C-BD-1) | E-ADR-DPS-20 |
| Referral touches | cookie capture, link hits | Digest-only (no raw IP/agent); Lax capture cookie distinct from the Strict session cookie (session cookie is `SameSite=Strict`, `apps/api/src/lib/session.ts:50-53`, VERIFIED) | E-ADR-DPS-18 |
| Integrity signals | e-mail, phone, payment, device, address | HMAC digests only, never raw identifiers; evidence stored as references and digests | `participant_signal`, HMAC per tenant and kind (`par/signals.ts` per audit) |
| Payment | provider references, last-four metadata only if provider gives it | No PAN, no stored instruments; hosted pages only | BRIEF s5 |
| Sensitive IDs and bank details | NID/TIN, bank details | Sealed, masked, versioned; NID/TIN restricted under the narrow reading of the data ordinance (`70:63`) | pay bank-detail model |
| Evidence documents | manual bank transfer proof, quotation evidence, complaint attachments | `document` class `evidence`, sha256 stored; referenced once by uploader (`0200_b2_participants.sql:62-70`, VERIFIED); malware scan state needed (none found in `aud/documents.ts`, grep) | TM-07 |
| Learning/marketing usage | progress, asset use log | Minimum necessary; use log keyed to member | `lrn`, `res` |
| Customer data INSIDE a sold SaaS product (final review, CR-16, CG-22) | school management: student and possibly minors' data; CRM and accounting data | NOT covered by the rows above (they cover the platform's own data). The company's role (controller vs processor), data-processing terms, sub-processors, minors' data handling and erasure/export for data held in the sold product are UNRESOLVED and COUNSEL-REQUIRED; the offering publish preflight requires a resolved reference (`05` s2.2 item 10) | OD-31 |
| Legacy lead file (`site/leads/leads.jsonl`, final review) | name, e-mail, company, free-text message collected NOW by the legacy join page | NO privacy notice, no consent record, no retention, no erasure path, no backup (`site/leads/server.mjs:1-3`; `site/network.phoyev.com/join/index.html:166-171,273`). Interim handling is OD-34: take the form offline now or add a notice; set retention and an erasure/access route; restrict file access and back it up; counsel advises on record preservation BEFORE any takedown of the form or site content (OD-24). Replacement by the member CRM is DPS-9 (`03` SAL/SC33) | OD-34, CG-11 |

### 8.2 Required controls (CG-11)

1. Every new table with subject data is in `prv_personal_data_map` and the export model, and its erasure rule is stated; `prv_erasure_blockers` is extended so erasure is deferred, not silently skipped, while the subject has: pending or approved commission entries, a live subscription, an open integrity hold or case, an open withdrawal request, an unpaid receivable, an open quotation or service order. Both functions are redefined from their latest body (`0506_b5_review_fixes.sql:250` for blockers; map at `0702`), with a diff test. Tests fail loudly on a missing table (`b5-privacy.test.ts`, per audit).
2. Full tenant export model classifies every new table (T-B6-10, per audit).
3. Consent and evidence: `consent_event` for cookies/capture where the market requires it (COUNSEL-REQUIRED), marketing opt-outs, lead consent, agreement acceptance evidence.
4. Prospect data: leads are member-owned with `portal_self` RLS, hidden from uplines, never exposed in network views; contact masked; erasure and data-subject request intake reuse the public privacy form pattern (`prv/portal-routes.ts:100-109`, VERIFIED: tenant lookup, rate limit, uniform response).
5. Localisation: Bangladesh data stays UNRESOLVED (strict vs narrow, `70:62-68`); `data_region` is an attestation note only today (per audit). Rule: no Bangladeshi personal data in production until CR-7 is answered or the deployment region question is decided (OD-21). ENFORCEMENT (final review): the residency/eligibility declaration, the market gate on country, currency AND language, and the payout-country check in 3.4; if the founder's own cohort is Bangladeshi the rule cannot hold and the pilot-market decision (OD-27) must be taken first. The answer is an input to CR-7.
6. Legacy account-claim flow (only if OD-02 confirms foreign members): lawful basis, mailbox proof, no auto-merge; separate high-risk item (CG-11).
7. Retention periods for signals, evidence, leads, CRM notes: UNSET (`integrity.evidence_retention`); OQ-32 open.
8. Breach-notification contacts remain a go-live item (`checklist.ts:33`).

## 9. Fraud and abuse controls

Posture: prevent structurally, detect with exact-match rules first, respond by hold for review. No silent block of a customer's sale; no automatic forfeiture or termination (R-I11). All thresholds are unset (X-11); until configured, only exact structural checks fire (R-I9). Member-facing outcomes show a reason code and generic text, never the detector (R-I21).

### 9.1 Verified starting facts

| Fact | Evidence |
|---|---|
| Signal kinds are only identity_ref, payment_fingerprint, address, device_id; there is no e-mail or phone digest | `0200_b2_participants.sql:235`; `apps/api/src/modules/par/schemas.ts:7` |
| `resolveSponsor` never compares the sponsor's owner with the new participant | `par/positions.ts:26-44` |
| A buyer whose type can hold positions is credited to their own active position (source 'buyer') | `ord/attribution.ts:68-71` |
| Duplicate matching is opt-in and unset by default; `hold_activation` holds a new position while a duplicate case is open | `ten/settings.ts:96-108`; `par/participant-writes.ts:78-86` |
| Guardrails evaluate plan rule graphs only; unknown predicates fail safe to opaque-warned | `cpl/guardrail-checks.ts:114-125` (per audit), `:3` |
| `pay_payee_blockers` returns no_bank_details, bank_detail_cooling_off, duplicate_case, tax_profile_missing, hold, returned_payment_open; shared by batch selection and portal statement | `0503_b5_self_service.sql:78-116` |
| `payout_hold.placed_by` is NOT NULL and actor-guarded for the app role, so a system detector cannot place one | `0402_b4_payouts.sql:401,416-417` |
| The only in-memory rate limiter note: counters per process, shared store needed beyond one node | `apps/api/src/lib/web-security.ts:43` (comment) |

### 9.2 Control matrix

| ID | Threat | Structural prevention | Detection (exact-match first) | Response | Gate / test |
|---|---|---|---|---|---|
| FC-01 | Self-referral (own second account, same owner) | DB trigger on new sponsor edges: sponsor and new position cannot share an owner; signal kinds widened to e-mail and phone digests; `participants.duplicate_matching` must be configured before member go-live | Digest matches between sponsor and new member at configured `min_matches`; same payment fingerprint/device/address | `integrity_hold` on activation (`hold_activation`) and on any commission entry; case `integrity_review`; second-person decision | CG-16; J1 negative: self code refused, duplicate e-mail creates no second participant, held duplicate |
| FC-02 | Self-purchase for commission | Self-purchase earns no referral, team or recurring commission; direct-on-own-purchase default OFF (OD-22); counts as personal use in R2 | Buyer == referrer, shared fingerprint | Entry recorded, held or non-commissionable per policy; sale itself proceeds | CG-16; J2 negative |
| FC-03 | Fake or staged sales (unverified payment, related-party payer, seller paying for own downline) | Commission needs a verified payment (re-query, exact amount/currency/reference), released only after the eligibility hold, with no open signal | Same payment fingerprint/device across seller and customer; repeated seller-linked manual transfers; burst of first purchases per link; refund right after release | Hold on that order's entries; case; reversal by new rows | CG-04, CG-16; J2 matrix |
| FC-04 | Manual-bank fraud (forged proof) | `manual_bank`: evidence doc with sha256; statement-line reconciliation, not a staff click, and a MATCHED statement line is a RELEASE PRECONDITION (`05` s3.3: forged proof plus two colluding or deceived staff must not create a commission liability); preparer != confirmer; per-confirmer limit; two-person above threshold (unset = refuse) | `itg` signal on repeated seller-linked manual transfers | Hold; reconciliation exception | CG-04, CG-15; manual_bank tests |
| FC-05 | Duplicate transactions | Idempotency-Key on checkout/pay/refund/withdrawal; UNIQUE natural keys on sale and order (`sub:<id>:<n>`, `svc:<billing_item_id>`); `UNIQUE(provider, provider_payment_id)`; one open attempt per checkout; webhook dedup via insert-only `payment_event` | Payment without order, order without payment, two orders per payment (daily scan) | Exception queue (existing held/rejected pattern `ord/inbound.ts:76-80,103,234-251`) | Replayed webhook after refund cannot recreate a sale or entry (test) |
| FC-06 | Artificial subscription activity (cheap subs, cycling, churn after cap, refund after release) | Recurring commission only with policy AND renewal-SKU volume row AND live paid subscription AND within max cycles (unset cap or cycle count = recurring commission refused); `sub_is_live()` single predicate; comp/migration origins never earn; cancel-and-resubscribe in window earns no new first-sale commission | Short-lived subscriptions per link, same payer many subscriptions, up/downgrade loops, refunds soon after commission release | Hold; daily `sub.integrity.reconcile` reverses orphan recurring entries | DPS-7 exit: zero orphan recurring entries |
| FC-07 | Recruitment-only commission | `commission_entry.order_line_id` set-once NOT NULL; registration, onboarding, training, rank never create entries; joining/qualifying fees and mandatory purchases refused at publish; recruit-linked kinds (`pay.fast_start`, `pay.matching`, any payout keyed to the buyer's enrolment window, upline pay on a downline member's own purchase) are refused by the allowed-kind list and by predicates `recruit_window_pay` / `self_purchase_upline_pay` (DPS-3 exit), because `enrolment_only_pay` does not match them | Guardrail predicates `commission_without_paid_sale`, `recurring_without_live_subscription`, `commission_depth_exceeds`, `participant_fee`, `self_referral` staged at `reported`/future `effective_from`; existing `enrolment_only_pay`; R3 source mix | Plan version warned/blocked at guardrail evaluation; enrolment_only_pay stays Blocked | "No commission row without a paid line" DB test; golden: existing plan versions unaffected, no GUARDRAIL_OUTSTANDING |
| FC-08 | Referral rings, sponsor hopping, code stuffing, bot sign-ups | Random non-enumerable referral codes (not `position_ref`, a global sequence, `0200:37-38` per audit); sponsor change only via genealogy case with evidence and second person; registration rate limits on a shared store; mailbox proof before participant creation; honeypot | Burst sign-ups per code/IP digest, shared signals, chains of self-owned positions | Hold on activation; case | CG-16; rate-limit test across two API nodes |
| FC-09 | Commission manipulation (rate edits, back-dating, manual adjustments) | Rates only in plan versions (3-person flow, period boundary, notice); class bindings two-person + step-up, effective at a period start, never retroactive; no edit route to committed lines; adjustment preparer != approver, related-party block | Policy raising a line outside configured guard; adjustment volume per approver | Reject at approval; restatement case | E-ADR-DPS-12; reconcile advisory then hard (CG-17) |
| FC-10 | Unauthorised withdrawal / account takeover | Step-up, second-channel confirmation (blocked in production until real mail/SMS exists), destination pinned to post-cooling-off bank version, per-payee advisory lock, bigint server validation, screener != batch approver, full payable only | Velocity, new-destination-then-withdraw, shared fingerprint | `itg` hold read by `pay_payee_blockers`; held payee cannot request | CG-08; J6 negatives |
| FC-11 | Refund abuse by seller-linked customers | Refund thresholds and second approver; chargeback mapped to `ord` events | Refund outliers per seller/link | Entry reversal, receivable | DPS-4 reversal matrix |
| FC-12 | Lead/CRM scraping and prospect data misuse | Leads member-owned, `portal_self` RLS, upline sees nothing, no export, duplicate contact leaks no owner | Access pattern signals | Disable member CRM flag; case | DPS-9 exit |
| FC-13 | Claims abuse (misleading copy, unapproved assets) | Section 5 | `claim_scan` on all member-visible text | Withdraw asset; case | CG-07 |
| FC-14 | Training/rank gaming for commission | Training free, never gates payout, never retroactive; rank not an earning trigger | n/a | n/a | DPS-10 exit |
| FC-15 | Payout identity, money-laundering and sanctions exposure (final review) | NOT covered by the controls above; design in 9.4 (COUNSEL-REQUIRED, CR-15) | Payee-to-account-holder name match at screening (MR-58); sanctions screening (UNSET) | Hold the payout pending an identity-evidence decision; escalate per the reporting process (owner UNSET) | CG-21, OD-35 |

### 9.4 Payout identity, AML/KYC and sanctions (final review; COUNSEL-REQUIRED, CR-15, CG-21, OD-35)

Gap: the design DROPS identity checks at registration (`03` REG/G33; `09` MR-24 'training/KYC/tenure only where an offering sets it') and relies on bank-detail cooling-off and a payee tax profile at payout. The repo research reports a 2025 central-bank circular treating MLM-type schemes as AML risks (`70:31`, not read). A company that collects customer money and pays individuals commissions needs, subject to counsel: (1) payee identity evidence at a stage before the FIRST payout (not necessarily at registration), (2) a payee-name to account-holder-name match at screening (MR-58 already compares holder name; make it a required, recorded check), (3) sanctions screening, (4) a suspicious-activity escalation and reporting process with a named owner, (5) retention of that evidence. None is designed or built here; it is a G2 prerequisite (CG-21). Until counsel answers CR-15 the withdrawal and payout screening queue refuses the first payout for a payee with no recorded identity-evidence decision (`SETTING_NOT_CONFIGURED` pattern), and the policy values (what evidence, which stage, which screening) are UNSET. This section is labelled COUNSEL-REQUIRED rather than 'dropped'.

### 9.3 Integrity store (`itg`, E-ADR-DPS-15)

One schema, not four (replaces the siblings' proposed `commission_flag`, `network_integrity_flag`, `withdrawal_flag`, `service_review_flag`). Tables: `integrity_signal`, `integrity_signal_event`, `integrity_hold`, `integrity_hold_event`, `integrity_detector_run` (BRIEF s3.5). Domain modules call a facade (`raiseSignal`, `placeHold`, `activeHolds`) and never read each other's tables. Detectors flag; humans decide. `pay_payee_blockers` is redefined by copying its latest body (`0503:78`, the only definition found by grep) plus open `itg` holds, with a diff test, extend not replace, and a test that batch selection and the portal statement still agree.

## 10. Holds and cooling-off

Distinct mechanisms; confusing them is a defect.

| ID | Mechanism | Purpose | Set by / released by | Status of values |
|---|---|---|---|---|
| HD-1 | Eligibility hold (`commissions.eligibility_hold`, keyed by offering kind) | Between verified payment and the order being submitted to `ord`; covers the refund window and, for services, delivery acceptance | Time + conditions; release job only if no open integrity hold and (services) delivery accepted | UNSET: unset refuses live sales; 10-day/72-hour figures are secondary and COUNSEL-REQUIRED (OD-04) |
| HD-2 | Integrity hold (`itg`) | Stops commission eligibility and/or payout while a signal is reviewed | Detector or staff (`integrity.hold`); released by a DIFFERENT person with a reason code; step-up for money holds (`integrity.release`) | Policy `integrity.hold_release_policy`, no numbers |
| HD-3 | Payout hold (existing `payout_hold`) | Staff hold per payee and market | Staff, with reason; release with reason (`apps/api/src/modules/pay/holds.ts`; `0402:401`) | Existing; unchanged |
| HD-4 | Bank-detail cooling-off (existing) | A changed destination cannot receive money for a period; `pay_payee_blockers` reason `bank_detail_cooling_off` | System on change; step-up and case/self-service flow | Existing setting; value UNSET by design (DEC-14) |
| HD-5 | Customer refund window / cooling-off | Customer right to cancel/refund | Pack rules `refund_policy`, `cooling_off` | UNSET (OD-09) |
| HD-6 | Withdrawal screening | Review of a queued request before batching | Staff screener != batch approver | Flow in `wal` |
| HD-7 | Registration verification | Account exists only after mailbox proof; duplicates held | `registration_request` states | Expiry window UNSET |
| HD-8 | Recovery / reactivation window for subscriptions | Continuation vs new sale | `sub` | UNSET (OD-15) |

Interaction rules: any open HD-2 hold or open integrity case blocks both HD-1 release and payout selection; a hold never deletes or edits an entry (new status event only); a hold never cancels a customer's access or sale; expiry of a hold is an explicit event; the kill switch (flag off) never gates ledger writes, webhooks, refunds or reversals (BRIEF s9).

## 11. Reversal rules

Principle: reversal is always new rows (X-24; journal and results reject UPDATE/DELETE, `0003`/`0400` per audit); the platform never debits a bank account (X-04); reversal of paid commission nets against future commission (E-ADR-DPS-17).

| ID | Event | Mechanism | Entry status event | Ledger effect | Who / approval |
|---|---|---|---|---|---|
| RV-01 | Payment refund or cancel before release (inside hold) | Payment refund to original instrument; `ord` untouched | cancelled | None | Staff per refund approval limits |
| RV-02 | Refund/cancel after release, before the run is calculated or committed | `ord` refund/chargeback event WITH lines; same-period events reverse volume pro rata in pass 1 (`packages/engine/src/volume.ts:83-117` per audit digest, path UNVERIFIED by me) | cancelled or reversed (as defined in `cmn`) | None beyond the run's result | System via event |
| RV-03 | After run commit, before payout | `ord` event with lines -> late queue -> negative result line consumed by the next run (`ord/late.ts`, `comp/late.ts` per audit). Window control (final review): until a later run consumes the late item the reversed money would still sit in `payee_payable`; `pay_payee_blockers` reason `pending_reversal` blocks or reduces 'withdrawable now' (`04` s5.3) | reversed | Reduces payable; remainder becomes `clawback_receivable` | System; late-queue decision once |
| RV-04 | After payout | Same as RV-03; receivable ageing visible to the member | reversed | `clawback_receivable` netted against future commission; no bank debit | Write-off only by two-person `write_off` case |
| RV-05 | Chargeback | Provider event mapped to `ord` chargeback with lines; `chargeback_reversed` mapped back | reversed / re-instated by new row | As RV-03/04 | System |
| RV-06 | Subscription: failed or unpaid cycle | `sub` state change; no order; no commission; `renewal_failed` stays refused in `ord` (`event-ingest.ts:139-141`) | none created | None | System |
| RV-07 | Subscription: refund or chargeback of latest cycle | Subscription revoked; entitlement removed; `ord` reversal with lines for that cycle's order | reversed | As RV-03/04 | Staff refund approval |
| RV-08 | Subscription cancel at period end, expiry | State change only; cancellation never uses the `ord` cancelled event | none | None | Customer / system |
| RV-09 | Service milestone refund or change | Reverses only that billing unit (one paid unit = one order) | reversed for that unit | As RV-03/04 | Staff + second approver above threshold |
| RV-10 | Fraud found | Linked adjustment, never an edit; member sees reason code and appeal path; clawback horizon is a setting with no default (`commissions.clawback_window`, R-I11) | reversed | As RV-03/04 | Integrity case, second person, step-up |
| RV-11 | Goodwill / partial price adjustment | Adjustment path with explicit commissionable-base effect; amount-only refund on a commissionable line is a blocking exception HARD RULE (final review): a partial-amount refund of a released quantity-1 sale cannot execute without a commission-effect decision in the same `refund_decision` (full reversal, proportional reversal by `adjustment_origin`, or none with a written reason and a second approver); `itg` signal raised and the sale's entries held from payout selection until decided (`05` s3.6, test R-7b). Otherwise commission would stay on revenue already returned | per case | Per case | Two-person |
| RV-12 | Seller terminated before release | Entry follows the policy and genealogy rules; no automatic forfeiture | per policy | None until decided | Case; second person |

Completeness test (DPS-4 exit): each row asserts an entry status event and a ledger-neutral clawback; replay of pre-existing committed runs is unchanged; engine goldens byte-identical.

## 12. Case workflow reuse

| Need | Reuse | Change |
|---|---|---|
| Integrity review | Case framework (typed state machine, evidence, SoD, optional two approvals, immutable history; `apps/api/src/modules/cas/types.ts:7-10`) | New type `integrity_review` (user-opened and system-opened) |
| Customer complaint | Grievance register with pack-driven timers and hourly escalation (`cpl/grievance-case.ts`, `grievance-escalation.ts:40` per audit) | New type `customer_complaint`; public intake via the privacy-form pattern; whether the existing grievance subject accepts a customer participant is UNVERIFIED |
| Duplicate / fake account | Existing `duplicate` case (system-opened, `0502:14-16`) | Signals widened; no new case type |
| Sponsor change / correction | `genealogy_change`, `genealogy_correction` (two-person, evidence) | None; no self-service sponsor change |
| Receivable write-off | `write_off` (two approvers above threshold) | None |
| Bank detail / returned payment | Existing | `pay_payee_blockers` extended |
| Guardrail override | Existing override flow (step-up, 20-2000 character reason, SoD) | New predicates |
| Payment mismatch, late success, unmatched statement line | `needs_review` queue in `pmt`, second-person resolution | New, not a case type unless the review proves unwieldy |

Mechanics to respect: `case_file.type` is a closed CHECK with a system-opened constraint and an insert guard that names the system-opened types (`0502_b5_cases.sql:8-32`, VERIFIED). A later body exists (`0606:108` per audit, UNVERIFIED by me). New types must widen CHECK NOT VALID then VALIDATE and redefine the guard by copying the LATEST body, with a diff test, or later guards are silently dropped (BRIEF s9).

## 13. Audit logging

| Rule | Detail |
|---|---|
| Audit decisions, not detections | The audit chain takes a tenant-wide advisory lock on every insert (`packages/db/migrations/0003_audit.sql:56`, VERIFIED), so per-event audit of high-volume signals would serialise writes. Signals live in insert-only `integrity_signal_event`; audit rows are written for decisions: hold placed/released, signal acknowledged/dismissed/escalated, case decisions, overrides, policy activation, legal-review state changes, disclosure publish/withdraw, claim approvals, agreement publication, refund decisions, manual-bank confirmations, withdrawal screening, flag changes, back-fill runs. |
| Same transaction | `recordAudit` in the business transaction (existing pattern). |
| Insert-only history | All new status tables are insert-only with `forbid_mutation` (existing pattern). |
| Person-level reads | Reads of person-level analytics, customer contact unmask and exports are audited reads (existing unmask pattern; `rpt` extension). |
| Support access | Vendor support sessions stay time-boxed read-only and tenant-approved; new sensitive permissions are added to `SUPPORT_EXCLUDED_PERMISSIONS` (`apps/api/src/modules/support/sessions.ts:19`, VERIFIED). |
| Evidence keeping | Acceptance evidence (version, time, channel, IP and user-agent digests); payment events insert-only with raw-body hash; no raw identifiers in evidence. |
| Retention and export | Audit export and the regulator register exports remain; new tables join the export model; retention UNSET (`integrity.evidence_retention`). |
| Load | Audit-lock contention under sign-up, webhook and renewal bursts is UNVERIFIED and a DPS-6/DPS-7 measured test. |

New permissions (via the 0106..0703 role-migration recipe; base roles never renamed; pinned test): `integrity.read`, `integrity.review`, `integrity.hold`, `integrity.release` (privileged, step-up, not the placer), `claims.manage`, `claims.approve`, `disclosure.manage`, `disclosure.approve` (privileged, step-up, not the author), `legal_review.manage`; reuse `agreement.publish`, `market.signoff`. Support-exclusion decision for each.

## 14. Security controls and threat model for new surfaces

### 14.1 Baseline that exists and is reused (VERIFIED unless marked)

Opaque server-side sessions with SHA-256-only storage, HttpOnly SameSite=Strict cookie (`lib/session.ts:50-53`); CSRF header on unsafe methods (`lib/web-security.ts:21`); per-request nonce CSP (`apps/web/src/lib/csp.ts`) with `img-src 'self' blob: data:`, `connect-src 'self'`, no framing, `frame-ancestors 'none'`; Referrer-Policy `no-referrer` (`next.config.ts:20`); argon2id, lockout and uniform sign-in failures; RLS with FORCE and an app role without BYPASSRLS; portal self-scope RESTRICTIVE policies and an exact policy-list test; T-B5-40 sweep that excludes `/v1/me` (BRIEF s10); API keys hash-only with scopes and IP allow-lists; inbound connector webhooks use HMAC and a five-minute timestamp window (`int/provider-webhook.ts:9-15`); outbound webhooks SSRF-guarded (`int/transport.ts` imports a DNS resolver; details not read, UNVERIFIED); idempotency wrapper. Known gaps: in-memory rate limiter (`web-security.ts:43`), mail is a `.eml` file drop (`lib/mailer.ts:18-30`) so e-mail OTP/verification cannot reach real inboxes, no breached-password check, portal MFA optional and portal step-up password-only (audit), TK-B6-20 security backlog not re-reviewed (`MASTER_PROJECT_MEMORY.md`), no committed browser E2E.

### 14.2 Threat model

Assets: money chain integrity, member and customer personal data, tokens, brand/claims. Actors: anonymous internet, malicious member, malicious customer, compromised staff account, malicious payment provider replay, insider.

| ID | Surface | Threats | Controls | Test |
|---|---|---|---|---|
| TM-01 | Public pages: `/join/[code]`, `/r/[token]`, `/p/<slug>`, catalogue, checkout/quote/renewal/tracking token pages, optional certificate verify (E-ADR-DPS-18) | Enumeration of codes/tokens; tenant confusion; scraping; clickjacking; XSS in member-authored text; cache poisoning; SEO of private pages; token leakage via Referer/URL; DoS | `tenant_by_host` SECURITY DEFINER exact host, active tenants only; referral code never selects a tenant; random non-enumerable codes; tokens single-use, hashed, short-lived, bound to checkout; uniform responses and honeypot; shared-store rate limiter; SECURITY DEFINER snapshot reads (no direct table access); per-route CSP, robots, cache headers; member text scanned and escaped, no HTML; `no-referrer` already set; anonymous routes declared in isolation cases | Anonymous-route declarations; unknown host 404; enumeration-uniform responses; two-node rate limit |
| TM-02 | Referral links and capture cookie | Cookie stuffing/forced attribution, self-click farms, link tampering, open redirect, attribution after the fact, cross-site request making a first-party cookie | Capture on first-party navigation only, Lax cookie distinct from the Strict session cookie; digest-only touches; first-touch default (OD-07/OD-08 PROPOSED DEFAULT, UNSET); attribution frozen at checkout/acceptance in `attribution_decision` evidence; `safeNext`-style redirect validation (`apps/web/src/lib/navigation.ts:34-45` per audit); lead never alters attribution; staff attribution correction is a case | Forged/retired/self code; attribution freeze; redirect fuzz |
| TM-03 | Payment webhooks and return pages | Forged webhook, replay, out-of-order, amount tamper, currency mismatch, late success after expiry, timing attacks on signature, SSRF via provider URLs, secret leakage, replay after refund | Raw-body signature verification with constant-time compare; timestamp window from setting (existing pattern five minutes); insert-only `payment_event` dedup; provider re-query; exact amount/currency/reference else `needs_review` (no sale, no access); `UNIQUE(provider, provider_payment_id)`; sealed secrets in `provider_config`; own network guard allowing network only in `pmt/adapters`; sandbox adapter refused in production by tested guard; return page token-bound and reads DB status only (session cookie is Strict); API-key route cannot write `platform:` namespace | Replay, out-of-order, mismatch, late success, replay-after-refund, forged `platform:dps` via API key refused |
| TM-04 | Checkout and prices | Price tampering, coupon/amount injection, double submit, duplicate purchase, IDOR on order ids | Client sends ids only; server freezes price from published `offering_version`; Idempotency-Key; per-customer duplicate-purchase rule; order ids not guessable; owner-keyed RLS | Tampered-price and double-click tests; horizontal sweep |
| TM-05 | Member `/v1/me` APIs | Member-vs-member IDOR; mass assignment; reading downline data beyond policy | Every owner-keyed table gets `apply_tenant_rls`, composite FKs and RESTRICTIVE `portal_self`/`portal_hidden`; generated horizontal sweep over every `/v1/me` route with an id (DPS-0 prerequisite); members reach others only via SECURITY DEFINER functions checking downline and `genealogy.visibility_policy`; strict zod schemas | Portal-policy catalogue test; horizontal sweep; mass-assignment tests |
| TM-06 | Registration | Account enumeration, e-mail takeover of staff identity, bot sign-ups, credential stuffing, weak passwords | Mailbox proof before participant creation; uniform responses; member e-mail cannot collide with or take over a staff account (separate accounts, `0500` uniqueness per audit); rate limits on shared store; breached-password check; password reset; real mail transport before opening | CG-16, J1 negatives; session-fixation test |
| TM-07 | File uploads (media store for resources, evidence documents, quotation attachments) | Malware, polyglot/HTML/SVG XSS, path traversal, oversized files/zip bombs, MIME spoofing, hot-linking, private assets exposed, Range abuse | Disk adapter with generated storage keys, sha256, type allow-list by content sniffing, size caps, scan state (`pending/clean/blocked`), serve same-origin with `Content-Disposition` and `nosniff` (Caddy sets nosniff, `site/Caddyfile:36-38` per audit), no SVG scripts, access via permission-checked route, assets visible only with approved version AND scope row, media in backup and restore drill; existing `document` table untouched (single-reference rule `0200:62-70`) | Upload fuzz, polyglot, traversal, scope-bypass, withdrawn asset invisible immediately |
| TM-08 | Withdrawals and payout | Account takeover then drain, concurrent over-request, destination swap, insider approval | See FC-10; existing four-eyes batch, DB triggers unchanged; kill switch cannot gate ledger writes | Concurrent duplicate requests; property test balance = postings |
| TM-09 | Staff and admin surface (offerings, policies, disclosures, refunds) | Insider publishing misleading copy or changing commission; privilege escalation | Author != publisher/approver via DB checks; step-up for money and publish; privileged grants need second admin; reconcile gate; audit | Role matrix and permission pin tests |
| TM-10 | CRM / lead data | Contact scraping, cross-member leakage, enumeration of "already a lead" | `portal_self`; hidden upline; duplicate contact leaks no owner; no export; masked contact | Cross-member 404 tests |
| TM-11 | Marketing claims surface | Unapproved copy reaching customers; XSS in banners | Section 5; sanitised rendering | Banned-term approval test |
| TM-12 | Operations and supply chain | Migration damage, secret leak, unreviewed dependency, no backup | CI runs full vitest, secret and dependency scan; deploy depends on tests; `deploy/backup.sh` before migrate; restore drill with preservation invariants P1-P11 reviewed by someone other than the author; separate production compose project/DB/secrets (G-PROD) | CG-13, CG-14 |

External penetration test (webhook replay, SSRF, uploads, IDOR, enumeration, session fixation) and closure of TK-B6-20 are required before real money (CG-14).

## 15. Compliance gates (block launch)

The statement column is the wording of the originating planning output (not committed; the design brief carries no CG text), amended where marked in the final review. Release gates: G0 after DPS-0, G1 after DPS-4 (internal staging, synthetic data), G2 after DPS-6 (real-money pilot, allowlist, manual_bank only), G3 per market after DPS-13.

| Gate | Statement (BRIEF) | Blocks | Evidence to pass | Owner |
|---|---|---|---|---|
| CG-01 | Superseding ADRs (E-ADR-DPS-01..21) approved by founder, X/DEC rows marked superseded not deleted, before any dependent increment (E-ADR-16) | Each dependent increment; G0 | Signed ADR pack; register rows marked | Founder + chief architect |
| CG-02 | Counsel brief CR-1..CR-19 sent at G0; answers tracked as gates per market | G0 (sent); answers gate G3 per market | Delivery record; per-question answer log | Founder |
| CG-03 | Per-market `market_legal_review` = counsel_confirmed enforced in DB code for restricted markets and any non-direct commission kind; empty pack incomplete; risk acceptance cannot substitute; Bangladesh stays draft | DPS-3 exit; any non-direct kind; G3 Bangladesh | DB tests listed in 3.4 | Engineering + counsel |
| CG-04 | Payment provider written eligibility (AQ-01) and `funds_holder` recorded before any live adapter; sandbox refused in production | Any live payment adapter; G2 | Provider letter on file; `provider_config` record; guard test | Founder + counsel |
| CG-05 | Earnings disclosure published and agreement gates (member terms and privacy notice before activation; disclosure and commission schedule before first share link and first withdrawal; existing members per 7.1/OD-33) enforced; customer terms, refund policy AND the customer-facing referral/seller-identity disclosure (CR-17) at checkout, landing pages and shared assets; marketplace commission text only after a published disclosure | First share link; first withdrawal; G2 | Published version (two people); gate tests | Business + counsel |
| CG-06 | Resolved refund/cooling-off policy reference required to publish any offering; no membership or joining-fee offerings | Any offering publish; G2 | Preflight tests; counsel-confirmed rule rows | Business + counsel |
| CG-07 | Claims control: counsel-authored restricted terms, two-person approval of all member-facing copy; legacy site claims removed and replacements approved | Member-facing launch; G2 | Terms list in `claims.policy`; asset approval tests; takedown record | Founder + counsel |
| CG-08 | Wallet/withdrawal posture ADR + counsel Q-2/Q-9 recorded before `withdrawals.mode` leaves batch_only; no partial lines, fees, auto-approval | Request-queue mode; G2 | ADR; counsel answer; setting remains batch_only otherwise | Founder + counsel |
| CG-09 | Refund-after-payout receivable policy ADR + member disclosure before real money (includes the refund-after-commit / late-item window, `04` s5.3) | Real money; G2 | ADR-17 approved; disclosure text; OD-10 answer | Founder + counsel |
| CG-10 | Merchant-of-record, VAT/invoice and withholding positions confirmed by counsel/tax adviser before live sales | Live sales; G2 | Written positions; pack rows with basis status | Tax adviser + counsel |
| CG-11 | Data protection: all new tables in privacy map, erasure blockers and export model; prospect controllership OQ-27 and localisation C-BD-1 resolved before lead data in production; legacy account-claim lawful basis if applicable; the LEGACY LEADS FILE has a notice or is offline, with retention, access and erasure handled (OD-34); residency/eligibility declaration in place for the pilot cohort | Each increment's merge (map); lead data in production (DPS-9); any BD personal data; G2 (pilot data scope) | Map/export tests green; counsel answers | DPO + counsel |
| CG-12 | Consumer-law duties for auto-renewal, cancellation and notice confirmed before subscriptions go live | DPS-7 live | Counsel confirmation (CR-6, CR-9, CR-12) | Counsel |
| CG-13 | Backup taken and restore drill passed (P1-P11), reviewer != author, before any money-table migration and before G2; continuous WAL archiving / PITR enabled, RPO/RTO approved (OD-26) and a documented post-restore reconciliation of ledger vs payout files vs bank statements (a restore after the first real payout is an incident, `04` s12.2) | Any money-table migration; G2 | Drill record with reviewer | Engineering lead |
| CG-14 | External penetration test and TK-B6-20 backlog closed before real money | G2 | Report and closure log | Engineering + external tester |
| CG-15 | Explicit founder approval for real-money pilot, production deploys, pushes and paid services (not delegable to agent or script; `engineering/MASTER_PROJECT_MEMORY.md:62`) | G2 and every production action | Recorded founder approval per action | Founder |
| CG-16 | Integrity structural guards green (self-sponsor trigger, no commission without paid line, self-purchase earns nothing, `duplicate_matching` configured) before member go-live | Member go-live; G2 | DB and journey tests; setting version | Engineering |
| CG-17 | Reconcile promotion from advisory to hard commit gate only after two clean pilot runs, with audited second-person override and runbook | Promotion only (not G2) | Two clean run records; ADR; runbook | Chief architect + founder |
| CG-18 | Customer realm (if ever built) only after portal-policy catalogue and member-vs-customer sweeps are green | DPS-12 | Sweeps green; superseding ADR | Chief architect |
| CG-19 | Real mail transport and shared-store rate limiter verified before registration or withdrawal confirmation is enabled in production (proposed in 16.2 item 3, ADOPTED in the final review) | Registration/withdrawal confirmation in production; G2 | Transport integration test; two-node limiter test | Engineering |
| CG-20 | PILOT-MARKET COUNSEL OPINION: a written counsel opinion for the market where the G2 pilot runs (any country), covering direct-selling/MLM/pyramid classification, permitted commission kinds and depth, operator licensing, consumer duties and data law (CR-18; CR-3, CR-4, CR-6, CR-12 as applied to that market), recorded as `counsel_confirmed` on `market_legal_review`. No commission policy activates and G2 cannot pass without it, whichever country; direct commission is a DEFAULT KIND, not a legal finding | G2; ANY commission policy activation | Opinion document linked; `counsel_confirmed` pack row naming kinds and depth; DB gate tests (3.4) | Founder + counsel |
| CG-21 | Payout identity, AML/KYC and sanctions design confirmed by counsel (CR-15; 9.4; OD-35) before the first real payout | G2 | Counsel answer; recorded identity-evidence decision for each payee before first payout | Founder + counsel |
| CG-22 | Product delivery model, vendor/reseller terms, licence/EULA/SLA and controller/processor data terms (CR-16; OD-31) resolved per live offering | First live offering publish; G2 | Preflight resolved reference; counsel note | Founder + counsel |

Gate-to-release mapping (FINAL, one list; the earlier 'per BRIEF' list is withdrawn: the brief text does not carry it): G0 = CG-01, CG-02 (sent), CG-13 (drill) among its listed items; G1 = journey and reversal tests; G2 = EVERY gate whose 'Blocks' column above names G2, i.e. CG-04, 05, 06, 07, 08, 09, 10, 11 (pilot data scope), 13, 14, 15, 16, 19, 20, 21, 22; G3 = per-market CG-03, CG-12 and counsel answers per market. `00` s3.4, `08` s1.6 and the DPS-6 exit use this list. See 08_ROADMAP_INCREMENTS_AND_QA_PLAN.md for increment placement.

## 16. Conflicts needing superseding ADRs, and open issues in this area

### 16.1 Conflicts (explicit; neither side silently followed)

| Existing record | New vision | ADR |
|---|---|---|
| X-20/DEC-20 (do not sell to Bangladeshi MLM operators; no Bangladesh MLM pack) | Company-run network, Bangladesh named | E-ADR-DPS-16 (with -01); counsel first |
| DEC-01 positioning (back end for direct-selling companies) | Company is the operator and seller | E-ADR-DPS-01 |
| X-03/DEC-03/X-17 (no wallets or held value; word "wallet" fails build) | "Earnings & Wallet", withdrawals | E-ADR-DPS-06; wording ADR E-ADR-DPS-07 in same commit as scan change |
| X-13/DEC-06, X-16/DEC-13 (no storefront, LMS, CRM pipelines, customer accounts) | Catalogue, checkout, lead pipeline, token pages | E-ADR-DPS-02, -03, -18, -20 |
| X-17, X-01, BR-HON-01 (no recruiting tools, no growth/targets/rankings) | Share tools, network performance | E-ADR-DPS-05, -07, -21 |
| E-ADR-15 (packs not active until confirmed) vs implemented risk-acceptance go-live (C-BM-4) | Legal review before launch | E-ADR-DPS-16 |
| X-24 / X-23 (append-only, preparer never approver) | Fraud reversal, holds | Respected; no ADR needed if followed |
| X-10/X-21 (no legality certification) | "Review against law" | Counsel process; no certification wording |
| X-11/DEC-14 (no hard-coded values) | "Sensible defaults" | Defaults as unset configuration; R5 bands move to settings |

### 16.2 Unresolved issues noticed (for the index and the open-decisions document)

1. Disclosure figures at pilot (section 4.4): native fact writer deferred, but disclosure v1 and CG-05 are required at G2. Proposed text-only v1; owner business + counsel.
2. RESOLVED: CG-09 (and CG-11, CG-16, CG-19..22) are now in the G2 set; the earlier G2 list omitted them although their own 'Blocks' text said G2 or 'before real money'.
3. RESOLVED: CG-19 (real mail transport and shared-store rate limiter verified before registration or withdrawal confirmation is enabled in production; mail is a `.eml` file drop and the limiter is per process, `lib/mailer.ts:18-30`, `lib/web-security.ts:43`; OD-19) is adopted in section 15.
4. G2 also needs the legacy-site takedown (OD-24) as an evidenced item under CG-07, not only a founder action.
5. Whether a customer participant is an accepted subject of the grievance register, and whether `case_file_insert_guard` has a body later than `0606:108`, are UNVERIFIED.
6. `participants.duplicate_matching` is unset by default; CG-16 requires it configured, which also needs a business decision on which signals and `min_matches`. Existing members will have no e-mail or phone digests, so back-detection does not cover them (state it, do not hide it).
7. No default exists for `orders.attribution_precedence` or the attribution window (OD-07, OD-08); both affect self-referral exposure and must be set before any live sale.
8. Restricted-market rule applies only forward; whether any market is already live outside this repo's staging data is UNVERIFIED (OD-02).
9. India: research read in the final review (2.2, screening grade, CR-19). Other markets: no research in the repo; per-market CR lists are needed before their G3, and whether India or any other market is in scope is OD-27/OD-05.
10. Tests were not run by this author; pass counts quoted anywhere come from engineering records.
