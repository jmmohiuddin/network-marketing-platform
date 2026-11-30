# Audit 11: documented product constraints, business rules, legal/market research and conflicts with the master prompt

Date 2026-11-30. Read-only audit. Master prompt = `engineering/transformation/MASTER_PROMPT.md` (§1-§20). Abbreviations: `DOQ` = `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md`; `PRD-04` = `product-documentation/02-prd/04_BUSINESS_RULES.md`; `PD-04` = `product-documentation/01-product-definition/04_MARKET_PACKS_INDIA_BANGLADESH.md`; `R70/R72/R75/R77/R78/R79` = `research-completion/70_*, 72_*, 75_*, 77_*, 78_*, 79_*`; `R51` = `RESEARCH/51_LEGAL_AND_REGULATORY_RESEARCH.md` (v0.1; the "(1)" copy is v0.2 and adds §5 payouts/wallet); `ADL` = `engineering/ARCHITECTURE_DECISION_LOG.md`; `RA` = `engineering/READINESS_ASSESSMENT.md`; `MPM` = `engineering/MASTER_PROJECT_MEMORY.md`. Labels: PROPOSED DEFAULT (configurable) = my proposal, not a repo decision. NEEDS COUNSEL = no repo document establishes it. UNVERIFIED = not confirmed in repo.

## 1. Purpose and maturity

- Purpose: collect every constraint already written down in the repo's product, research and governance documents that limits what the transformation may build or claim, with citations, so later documents do not silently contradict a hard rule.
- The documented product is a B2B back end sold to direct-selling companies ("the compensation and compliance back end you can audit"; `PROJECT_ENGINEERING_CONTEXT.md` Product; DEC-01, PD-01 §1). Buyer = the company; distributors are portal users; retail customers are data subjects, not users (A-01, DEC-13). The master prompt makes the operator itself a seller of digital products/services through a distributor network (§1, §3, §20). That is a positioning change, not a refusal, but FD-01 (positioning) was "chosen 12 Nov 2026 for documentation" and not re-decided (`product-documentation/09-governance/03_OPEN_QUESTIONS.md` FD-01).
- Maturity of the documents: all product docs are v0.1 draft, 2026-11-12, "Draft, not approved", authored by one AI system, never independently reviewed (DOQ header; FD-07 open). Legal and tax content is screening grade only: secondary sources, no counsel, no tax adviser (A-07, DA-14, R70 header "No Bangladeshi counsel or tax adviser has reviewed it"). Only DEC-01, DEC-02, DEC-17 (principle), DEC-19 are "Decided (founder)"; DEC-14 is "Decided as a rule of this documentation" (DOQ §3 last line). DEC-03, DEC-05, DEC-06, DEC-13, DEC-20 are Provisional or Proposed.
- Precedent: an earlier brief listed storefront, LMS, CRM pipeline, marketing, wallet etc.; the repo answered "docs win" (RA §1 "Master-prompt modules the docs exclude (docs win, per the prompt's own rule)"). E-ADR-16 (ADL): "The PRD's refusal list (X-01..X-24) stays refused: it is part of the PRD ... Reverse when: Founder changes the PRD". The 2026-11-30 brief asks for several refused items; whether it counts as "founder changes the PRD" is not recorded (open decision OD-01 below).
- Enforcement is partly in code (section 4), so a refused word or screen fails CI, not only review.

## 2. Inventory

### 2.1 Where the constraints live (paths)
| Source | Content | Status |
|---|---|---|
| `DOQ` §2 (lines 41-66) | Refusal list X-01..X-24 (an engineering-brief numbering; not an ID in product-documentation) | Digest of PD-01/02, GOV-02, PRD-04 |
| `DOQ` §3-§7 | DEC-01..21, ADR-01..21, C-1..C-14, FD-01..10, AQ/Q/OQ registers | Digest of GOV-02/03 |
| `PRD-04` | 119 business rules (D 87, R 14, C 6, S 5, S/C 3, R/C 2, D/C 2); §3 unresolved rules D-R1..D-R6; §4 precedence P > M > T > V | Draft v0.1 |
| `product-documentation/02-prd/07_MVP_AND_PRODUCT_ROADMAP.md` §5 | "Integrate or partner" and "Not recommended" lists | Draft |
| `product-documentation/02-prd/01_MASTER_PRODUCT_REQUIREMENTS_DOCUMENT.md` line 67 | Out of scope: native storefront and checkout; product catalogue beyond a volume map; inventory; LMS and video; marketing automation and social feeds; events; GL/AP; social monitoring; help desk; wallets, e-pins, crypto; income projection; recruit leaderboards; lead scoring; tenant-specific code | Draft |
| `product-documentation/01-product-definition/03_PRODUCT_MODULE_ARCHITECTURE.md` §4 | Fate of the earlier brief's 25 modules (e.g. #5 CRM "Not built in MVP", #9 storefront "Integrate", #16 wallet "not built", #17 LMS "Partner", #19 marketing automation "Not built") | Draft |
| `product-documentation/06-wireframes/01_SCREEN_INVENTORY.md` §1 | Screen categories "deliberately absent": catalogue/checkout/storefront, training, marketing materials ("referral links belong to the commerce front end, the platform records attribution"), CRM pipeline ("pushes toward recruitment (GAP-041)"), customer account/subscription management | Draft |
| `product-documentation/06-wireframes/05_CUSTOMER_WIREFRAMES.md` §1 | Customers are not users; only SC-40/SC-41 public pages | Draft |
| `product-documentation/07-ui-design/04_COMPONENT_LIBRARY.md` §5 (line 168-170), line 66 | "Leaderboard, earnings projection widget, celebration or badge animations, countdown timers, social feed, chat assistant, whole-tree org chart canvas, wallet balance widget"; tree "Never: whole-tree canvas; zoomable org chart as the only view; client-side hiding of fields" | Draft; mirrored `engineering/context/UI_UX.md` line 288 |
| `engineering/context/MONEY.md` I-1..I-17 | Ledger invariants incl. I-1 no wallet, I-7 no human posting, I-8 never debit a payee, I-14 no hard-coded parameter value | Verified digest |
| `engineering/context/ARCHITECTURE.md` TR-CON-01 (line 78), TR-FIN-11 (lines 68, 419) | "Platform never holds, moves or stores participant funds or card data"; no table, field, API or label uses "wallet" | Verified digest |
| `ADL` E-ADR-07, 11, 14, 15, 16, 20 | Build order, no default thresholds, whole PRD, packs "Sourced, not confirmed", refusals stay refused | Engineering decisions |
| Research: `RESEARCH/51`, `/35`, `/13`, `/66`; `research-completion/` 15-R, 70-79; `product-documentation/00-research-synthesis/00_MASTER_RESEARCH_SYNTHESIS.md` §8 | Legal screen, open decisions, plan taxonomy, Bangladesh/India screens | Screening grade |

### 2.2 Never-build list X-01..X-24 (verbatim from `DOQ` §2; basis and enforcer as stated there)
| # | Refusal (verbatim wording) | Basis cited | Enforced by / release |
|---|---|---|---|
| X-01 | No income projections, potential-earnings calculators, or recruit leaderboards anywhere in UI or API | DEC-05, FD-09, BR-HON-01, PD-01 principle 1 | BR-HON-01; FR-CPL-005, FR-DIST-001/003/009; TS-53 scans statement/rank pages. A |
| X-02 | Earnings shown to participants/prospects only from real payouts, including zero earners; link published disclosure when one exists | DEC-05, BR-HON-02, CMP-05 | FR-CPL-005 (A), FR-CPL-009 (V1) |
| X-03 | No wallets, stored value, e-pins, crypto; never hold participant funds. Use "earnings balance owed by the tenant", derived from the ledger | DEC-03, C-12, A-02, MH-REQ | FR-FIN-002; tenant-owned provider accounts (ADR-09). B |
| X-04 | Never initiate a debit from a distributor's bank account | BR-REV-09 | FR-FIN-003 |
| X-05 | No tenant-specific code branches; extensions only as expressions or platform-reviewed modules available to all tenants | BR-PLN-05, ADR-05 | FR-PLN-003 |
| X-06 | Never modify tree structure to implement a pay rule (compression, roll-up, breakaway) | BR-GEN-07, FR-GEN-009 | TS-02 |
| X-07 | No standing vendor-staff access to tenant data | BR-SEC-01, ADR-12, BR-LIC-04 | FR-IAM-005, FR-OPS-001 |
| X-08 | Never accept tenant id from the client | BR-SEC-04 | FR-IAM-001 |
| X-09 | No ad-hoc SQL on the primary for reporting | ADR-11 | Export (B), replica V1 |
| X-10 | Platform does not certify plan legality - "indicators, not verdicts" | PD-01 principle 9; SYN-00 §2.9 | Copy/UI; GTM |
| X-11 | No numeric rate, threshold or window hard-coded anywhere; values come from settings/market packs; tests use labelled fixtures | DEC-14 | Config model; BR-CPL-03 basis status |
| X-12 | No percentage-of-volume pricing; no cheap one-time licence without maintenance; no source-code or white-label resale edition | DEC-07, PD-02 §5, BR-LIC-05 | Commercial |
| X-13 | No native storefront, inventory, LMS, marketing automation, CRM pipelines, general ledger, social-media monitoring - integrate or drop | DEC-01, DEC-06, ADR-07, ADR-08 | Ingestion API + connectors (FR-ORD-001/002); GL export (FR-FIN-005) |
| X-14 | No workflow builder; fixed approval flows with a status component | DEC-11 | UI-04 §3.8 |
| X-15 | No native mobile app in MVP; responsive installable web app | DEC-12 | WF-06, UI-05 |
| X-16 | No customer accounts / storefront screens; only two public customer-facing pages | DEC-13 | WF-05 |
| X-17 | No recruiting tools; no platform-held value; no percentage-of-volume pricing (long-term exclusions) | PD-01 §9 | all |
| X-18 | Licence lapse never blocks calculation, commit, payout, statements or export; only new engine versions, pack updates, support stop | DEC-18, BR-LIC-01 | V1 |
| X-19 | Self-hosted must not require a call home to run (offline signed licence) | BR-LIC-02 | V1 |
| X-20 | Do not sell to Bangladeshi MLM operators; tenants cannot select Bangladesh for multi-level plans | DEC-20 | Market gating (FR-PAR-002, FR-TEN-004). Code enforcement UNVERIFIED (section 5) |
| X-21 | Do not market: breadth, commission accuracy as novelty, AI, plan legality, any income outcome | PD-01 §7 | GTM |
| X-22 | AI limited to summarising deterministic diffs and drafting configuration for human approval; no model output may write to plans or the ledger; AI text mentioning money must cite the lines it summarises | PD-01 §9, BR-AI-01 | FR-AI-001/002 (V1) |
| X-23 | Preparer is never approver (money and rules) | PD-01 principle 6, BR-ADJ-02, BR-PAY-02, BR-SEC-06 | FR-IAM-004, FR-COMP-006, FR-PAY-001, FR-CAS-002 |
| X-24 | Nothing overwritten: genealogy effective-dated & append-only; money/results append-only; corrections are visible adjustments | PD-01 principle 3, ADR-03 | FR-GEN-002, FR-FIN-001 |

Also stated: `PROJECT_ENGINEERING_CONTEXT.md` "Never build" adds "AI recruiting content" and "lead scoring" (PRD-07 §5 "Not recommended": wallets, e-pins, crypto; income projections; recruit leaderboards; AI recruiting content; lead scoring; percentage-of-volume pricing; tenant-specific code). `DOQ` line 68 excludes customers: companies in enforcement proceedings; "proof our plan is legal"; plans paying solely on recruitment; anyone needing platform-held wallets, e-pins or crypto. Note: X-11 text says "hard-coded anywhere"; DEC-14 text says "defined anywhere in these documents" (narrower; K-1 resolves India values as pack data only).

### 2.3 Rules that restrict distributor-facing features or the commission model (`PRD-04`; line numbers from that file)
| Rule | Text (short) | At / status / rel | Why it matters for the new model |
|---|---|---|---|
| BR-HON-01 (281) | "The product contains no income projection, potential-earnings calculator or recruit leaderboard" | P / D / MVP-A; FR-CPL-005, FR-DIST-001/003/009; TS-53. DOQ K-4: engineering treats it as hard; only the founder can relax it | Blocks earnings potential widgets, ranking boards, targets, "network performance" rankings |
| BR-HON-02 (282) | Where earnings are shown to participants or prospects, the published disclosure is linked when one exists | P / D / V1 | Any earnings dashboard needs a disclosure link slot |
| BR-LED-03 (184) | Ledger records obligations of the tenant, never funds held by the platform; "the word wallet is not used for anything the platform records" | P / D / MVP-B; TS-67 | Wallet module, stored value |
| BR-REV-09 (149) | Platform never initiates a debit from a distributor's bank account | P / D | Clawback collection |
| BR-REV-07 (147) | Default clawback = order-line clawback against future earnings; restatement per bonus type | T / D/C | Refund/cancel commission reversal |
| BR-REV-02 (145) | Whether a reversal changes a closed period or posts an adjustment is tenant policy; UNRESOLVED legally (D-R2) | T,M / C | Reversal of Paid commissions |
| BR-REV-06 | A chargeback is treated like a refund for volume and pay | P / D | Failed payments, disputes |
| BR-PER-02 (55) | Transaction assigned to period by crediting event (payment, shipment, end of cooling-off); UNRESOLVED (D-R1); no default shipped | V,M / C | "Commission calculated on payment" is a policy choice with no default |
| BR-PER-03/04 | Periods Open..Closed; frozen at Committed; late transactions post as adjustments in the open period | P / D | Real-time commission per transaction vs period batch |
| BR-PAY-02, BR-ADJ-02, BR-SEC-06 | Preparer and approver differ; evaluated from actor ids | P,T / D | "Approve withdrawal" must be two-person |
| BR-PAY-08, BR-PAY-12 | New bank details need re-auth, notice and cooling-off before first payout; payables below market minimum accumulate; holds are dated events | T,M / D | Withdrawal flow constraints |
| BR-PAY-11 | Providers confirmed eligible for tenant business type in the market before go-live | T,M / R | Payment integration go-live gate |
| BR-GRD-01..05 (203-207) | Blocked: payout whose only trigger is enrolling (where market bans; C). Blocked: fees/deposits from participants where market prohibits (C). Warned+logged: starter kits carrying commissionable volume; personal-consumption share above threshold (D). Reported: retail share, payout-source mix, earnings distribution (D). Overrides need written justification, visible in compliance reports | P,M / C or D / MVP-B (BR-GRD-04 MVP-A) | Membership/joining fees, starter packages, recruitment commissions |
| BR-CMP-03 (original, 15-R) | "No payout lines solely for recruiting" | candidate, subject recovered only | Same |
| BR-PTY-01/03, BR-ORD-01 | Participant types tenant-defined (can earn, counts as end customer, can sponsor); each participant order carries purpose (resale/personal use/unspecified) where market requires (R/C) | T / R | Self-purchase vs customer sale distinction for commission |
| BR-ATT-01..04 | One serviced-by relationship per customer at a time, effective-dated; attribution, buyer type, purpose, volumes fixed at ingestion; reassignment on termination by tenant rule with notice | T,P / D | Customer ownership, referral attribution |
| BR-DAT-03 | Downline visibility = field-by-depth policy enforced server-side; beyond depth only aggregates (FR-DIST-004) | T / D | "View complete network, individual member performance" |
| BR-DAT-08, OQ-27 | Prospect data entered by a distributor private to that distributor; controllership needs counsel; FR-CRM-003 V1/Could | T / D, V1 | Lead/CRM data |
| BR-REG-04, BR-REG-05 | Enrolment and shipping restricted to markets the tenant opened (MARKET_NOT_LIVE); enrolment needs acceptance of agreement version where pack requires (S) | T,M / D, S | Registration flow |
| BR-PLN-02/03/04/05, BR-PLN-06 | No version activated without full-period simulation; filing recorded where market requires (S); notice period before activation; no tenant code branches; golden datasets must reproduce | P,T,M / D | "Dynamic admin-controlled" commission policy must run through plan-version governance (E-ADR-46: submit/approve/schedule, two approvers) |
| BR-TAX-01..04 | Withholding effective-dated, market-scoped; computed after gross before payout; missing tax id uses market higher rate where law sets one; year-end statements per market form; all S/C except 02 | M,P / S/C | Bangladesh withholding line on every commission |
| BR-DAT-06, BR-DAT-07, BR-DAT-09 | Erasure by pseudonymisation (C); breach timelines per market (S); personal data, backups, exports stay in configured region (D/C) | P,M / C,S,D/C | Bangladesh data-localisation open |
| BR-LOC-01 | Distributor-facing text in the market's configured languages, locale-aware formats | M / D | Bangla |
| BR-SEC-03 | Exports and API extraction of personal data limited, logged, attributed | P / D | Member exports |
| BR-MNY-01..05, BR-LED-01/02, BR-IMP-01 | Integer minor units, no floats; balanced append-only ledger; overlay export rejects names/contacts/bank data | P / D | Money correctness |

### 2.4 DEC / E-ADR items that bind the transformation (status as logged)
| ID | Constraint | Status |
|---|---|---|
| DEC-01 / C-1 | Narrow scope; storefront, inventory, LMS, marketing, CRM pipelines, GL integrated or dropped | Decided (founder) |
| DEC-02 | Market-neutral core; tax, guardrail, window, language, form values live in market packs | Decided (founder) |
| DEC-03 / C-12 / K-7 | Calculate and instruct; never hold funds; no wallets, e-pins, crypto; "earnings balance owed by the tenant"; K-7: build with no stored-value balance table at all; only future option is a provider-hosted wallet via licensed partner | Provisional (counsel Q-2) |
| DEC-04 | Guardrail stance Moderate: block where a market bans; warn and log; report | Provisional (FD-06, Q-1) |
| DEC-05 / FD-09 | Honesty policy | Provisional (DOQ) / "Adopted" (K-4 inconsistency) |
| DEC-06 / DEC-13 | Commerce integrated not built; customers are not users | Provisional / Proposed |
| DEC-07 | Pricing per active payee + fixed-scope implementation; never % of volume (platform pricing, not offering prices) | Provisional |
| DEC-11, DEC-12 | No workflow builder; no native mobile app (responsive installable web) | Proposed |
| DEC-14 | "No numeric rate, threshold or window defined anywhere in these documents"; settings and packs carry values; tests use labelled fixtures | Decided as a rule of this documentation |
| DEC-17, DEC-18 | Two editions one codebase; licence lapse never blocks pay | Decided (founder, principle) / Proposed |
| DEC-19 | Phase 2 research scoped to Bangladesh and India; does not decide FD-02 | Decided (founder) |
| DEC-20 | "Do not sell to Bangladeshi MLM operators; no Bangladesh MLM pack; single-level affiliate pack only after counsel answers AQ-13 ... tenants cannot select Bangladesh for multi-level plans" | Provisional (counsel AQ-13) |
| DEC-21 | India recommended first pack, compliance-led | Proposed (FD-02 open) |
| E-ADR-11 | Report thresholds are tenant settings with no default; unset threshold omits the indicator and says so | Engineering |
| E-ADR-15 | Packs built as mechanism + data marked "Sourced, not confirmed" (BR-CPL-03 status S); a pack cannot activate for a live tenant until values are Confirmed | Engineering |
| E-ADR-16 | The X-01..X-24 refusals stay refused | Engineering |
| E-ADR-50 / D-BM | Rates/thresholds only from immutable pack rows (`pack_rule`), no settings; IN-2026.0 only a test fixture; only India drafted (`packages/db/migrations/0700_bmkt_packs.sql` line 3) | Engineering, implemented |

### 2.5 Bangladesh-specific facts documented in the repo (no outside claims added)
Confidence column = as stated in the repo. All are screening grade; none counsel- or adviser-verified.
| ID | Fact | Where (and underlying source) | Stated confidence / status |
|---|---|---|---|
| BD-01 | Multilevel Marketing Activities (Control) Act 2013 requires a licence for any MLM activity | R70 §1 (P2-S01 Accord Chambers Aug 2026; P2-S03 TBS) | "Secondary, consistent across sources" |
| BD-02 | Unlicensed operation: 5-10 years' imprisonment and fine up to Tk 50 lakh. R51 §3.2 says "up to 10 years" and Tk50 lakh [VF, S-032 full read] | R70 §1; R51 §3.2 | "Secondary, two sources" (R70) |
| BD-03 | Four licences issued in 2014; none renewed after 2015; none issued since; ministry: "no legal MLM business in Bangladesh". A 12 Nov 2026 search found no new licences or law after 2022; "Absence of news is weak evidence" | R70 §1, §1.1 (P2-S02 Bangladesh Post 14 May 2022); R51 §3.2 (S-031, S-032) | Newspaper reporting ministry sources |
| BD-04 | Digital Commerce Operational Guidelines (4 Jul 2021): "MLM or Network Businesses cannot be managed through DC or E-commerce"; six e-commerce MLM sites ordered shut (Jul 2022) | R70 §1 (P2-S05 Mahbub & Co.; P2-S03/S04) | "Secondary; guideline PDF not read" |
| BD-05 | Bangladesh Bank circular 10 Mar 2025 treats MLM, pyramid and Ponzi schemes as money-laundering risks; only licensed institutions may take deposits (Bank Company Act s.31); losses reported above Tk 220 billion, ~10 million victims | R70 §1 (P2-S06, S07) | "Newspaper reporting the circular; circular not read"; figures "not audited" |
| BD-06 | Withholding on commission, discount, fees 10% under s.94 Income Tax Act 2023; MFS distributor/agent commission 10% under s.90 item 17; non-resident payees 20%; no-TIN uplift "None found"; return/statement form and deposit deadlines "Not found" (AQ-BD-05) | R70 §2 (P2-S08 LegalSeba); PD-04 §3.2 "Sourced: 10% ... To confirm"; R07-R P-15 | "Secondary only; verify against the NBR schedule". "No rate ships until a Bangladeshi tax adviser confirms it" (DEC-14) |
| BD-07 | Personal Data Protection Ordinance 2025 (No. 61 of 2025) gazetted Nov 2025; fines 1-2% of turnover, 2-5% significant data fiduciaries (Ordinance version) | R70 §3 (P2-S09 bd-scl Apr 2026, P2-S10) | Secondary |
| BD-08 | Localisation: strict reading = "confidential" and "restricted" data stored in Bangladesh, 18-month grace to about May 2027 (P2-S09); narrow reading = government statement 25 Oct 2025, no blanket localisation, restriction for NID, biometrics, voter rolls, date of birth, core banking identifiers, overseas processing allowed (P2-S11). Conflict C-BD-1 / C-14 | R70 §3; DOQ C-14, AQ-13; `product-documentation/00-research-synthesis/00_MASTER_RESEARCH_SYNTHESIS.md` line 248 | "Open; counsel (AQ-BD-06)" |
| BD-09 | Amendment Ordinance 2026, No. 23, promulgated 5 Feb 2026 on data residency; one source reports a replacing Personal Data Protection Act 2026 (Apr 2026), fines Tk 25-50 lakh, Chief Data Officer duty, regulator named inconsistently | R70 §3 (P2-S12 details behind sign-in; P2-S10 Securiti) | "unconfirmed" |
| BD-10 | No AWS, Azure or Google Cloud region found in Bangladesh; if strict localisation applies, a local data centre or provider is needed; self-hosted edition is "the only route" | R78 §1-§2 (P2-S83 "absence in search; verify on provider region pages"); DOQ OQ-19, OQ-38 | Absence of evidence |
| BD-11 | bKash Corporate Disbursement offered for payments to employees, "distributors' sales officers" and "partners"; no API or eligibility terms found | R72 §2 (P2-S46) | "?" (unknown); no provider answered in writing (AQ-01 launch blocker) |
| BD-12 | SSLCommerz onboarding lists trade licence, TIN, bank details; no business-type restriction on the page read. Nagad and BEFTN "Not read" | R72 §2 (P2-S47) | "?" |
| BD-13 | Bangladesh Bank licenses payment service providers for e-wallets and warns against unauthorised online payment platforms | R51 v0.2 ("(1)" copy) §5.2 (S-118 excerpt) | [IP] excerpt; context only |
| BD-14 | Complaint response 72 hours (Digital Commerce Guidelines, for e-commerce sellers); refund within 10 days on delayed delivery | PD-04 §3.2 "Sourced"; R78 §3; `research-completion/10_USER_JOURNEY_MAPS_RECONSTRUCTED.md` §3 J-15/J-17 | Secondary; refund item appears only in 10-R |
| BD-15 | Currency BDT, minor unit poisha (2); fiscal year July-June "(to confirm)" | R78 §3; code table `apps/api/src/modules/ten/iso4217.ts` line 5 `BDT: 2` (verified) | Fiscal year unconfirmed |
| BD-16 | Language Bangla; identity TIN capture; NID = restricted data under the narrow PDPO reading. Bengali font family (Noto Sans) named in `product-documentation/07-ui-design/01_UI_DESIGN_DIRECTION.md` line 67 | R78 §3; PD-04 §3.2 | Plan only; repo locales are `en`, `de` (`apps/api/src/lib/locale.ts` line 8) |
| BD-17 | Market size for lawful direct selling "Unknown; not estimated"; Bangladesh sits in "Other Asia/Pacific" $399M (`RESEARCH/02_MARKET_SIZE_AND_OPPORTUNITY.md` line 66) | R70 §4 | Not reported |
| BD-18 | Local MLM software supply exists (listing: binary/generation/unilevel, "crypto wallet integration", Tk 150,000, Nov 2026); listings do not mention the 2013 Act | `research-completion/73_COMPETITOR_DOCUMENTATION_READS.md` §4 (P2-S67 BDStall) | Vendor listing |
| BD-19 | Market re-score: Bangladesh-MLM 1.45 (legal viability 1, excluded by legal gate); Bangladesh single-level affiliate 2.35; India 3.20. "Bangladesh as build location: neutral to positive" | R75 §1-§4 | Judgement on screening evidence; founder access unscored |
| BD-20 | Single-level affiliate pack BD-AFF "not specified for build": guardrail Blocked for "any component that pays on a participant's recruits' sales or on recruitment"; only if counsel answers AQ-BD-01 favourably | PD-04 §3.2; R70 §5; `MONEY.md` line 445 | Conditional |
| BD-21 | Open counsel questions: AQ-BD-01 single-level outside the 2013 Act; AQ-BD-02 vendor exposure; AQ-BD-03 new licensing round or law after 2022; AQ-BD-04 Bangladeshi founder exposure selling MLM engine abroad; AQ-BD-05 return form and deadlines (tax adviser); AQ-BD-06 localisation | R70 §1.1, §2, §3; DOQ AQ-13 | Open |
| BD-22 | NOT IN REPO (gaps, NEEDS COUNSEL / tax adviser): VAT on digital products, subscriptions and services; legality of selling software/services through a multi-level or referral network (research covers physical-goods MLM and e-commerce affiliate only); consumer-protection and refund duties for digital goods; e-commerce/digital-business registration; cross-border or foreign-currency payment rules; electronic signature validity of member agreements; NBR registration of independent sellers as taxpayers; Bangla-language disclosure duties | grep of `product-documentation/`, `research-completion/`, `RESEARCH/` for VAT and related terms found nothing | Absent |

## 3. How it works (flows of the rule system)
1. Decisions are recorded as DEC/ADR/E-ADR with a status (`DOQ` §0): Decided (founder) = build to it; Provisional = build to it but keep reversible; Proposed = engineering may refine unless scope, money, law or pricing is touched.
2. Business rules carry scope (P platform, T tenant, M market pack, V plan version) and basis status (R read, S screening, D design, C needs counsel). Precedence P > M > T > V (`PRD-04` §4); a plan cannot relax a market rule; guardrail override (BR-GRD-05) is the only controlled exception and is always visible.
3. Any requirement depending on an open item is provisional; documents proceed on a stated working assumption which "is not a decision" (`product-documentation/09-governance/03_OPEN_QUESTIONS.md` reading rule).
4. Values (rates, thresholds, windows) never live in code: they come from tenant settings, plan versions or market `pack_rule` rows with basis status (DEC-14, X-11, MONEY I-14, E-ADR-11, E-ADR-50). Where a rule is open (D-R1 crediting event, K-1) no default ships.
5. Refused content is scanned in CI (section 4); a wording regression fails the build rather than waiting for review.
6. Market gating: a market starts draft and must be Live before enrolment or orders (FR-PAR-002, BR-REG-04, FR-TEN-004, TS-50); guardrails per market pack evaluate plan versions (FR-CPL-007). No guardrail rule row ships; only labelled E2E fixtures (audit 06, section on guardrails; `apps/api/src/seed.ts` per that note).
7. Refusal governance: only the founder changes the PRD (E-ADR-16; BR-HON-01 per K-4). Strategy gates: MVP-B was built ahead of the evidence gate by founder instruction 2026-11-12 (E-ADR-07, E-ADR-14, E-ADR-20) with sandboxes only and no real payouts (`MPM` State).

## 4. Test coverage and known open bugs
- `apps/web/src/refused-content.test.ts` (TS-67 web part): fails if any non-test source file under `apps/web/src` contains the word "wallet" (case-insensitive). A "Wallet" nav label or component in the web app would fail this test.
- TS-53 UI scans: `apps/web/src/features/portal/team-rank.test.tsx` lines 160-196 (regex `/project|potential|could earn|estimate|target|streak|leaderboard|rank(ed)? among|wallet/i`, plus a German list, applied to SC-37, SC-18, SC-19, rendered pages and every i18n catalogue entry); `apps/web/src/features/overview/overview.test.tsx` lines 167-170 (same plus "top earner", for SC-35 and the SC-33 KPI row); `tax.test.tsx` line 284; `ledger.test.tsx` line 127; `payouts.test.tsx` line 90; `reconciliation.test.tsx` line 76; `people.test.tsx` line 182. Words "estimate", "target", "project", "potential" are therefore banned in portal copy; a "pending commissions" label that implied an estimate would trip "estimate" only if worded so.
- `packages/engine/test/static.test.ts` (TS-67 engine part): no float in money paths, no tenant branch, no clock/randomness. `apps/api/test/boundaries.test.ts`: module boundary.
- Guardrails: `apps/api/src/modules/cpl/guardrail-checks.ts` implements BR-GRD-01 (enrolment-only pay, header lines 44-47) and BR-GRD-03 (starter kit volume, line 102) with `guardrail-checks.test.ts`. BR-GRD-02 (fee/deposit) has no check (grep of `guardrail-checks.ts` finds no fee predicate); audit 06 line 111 says fee/deposit, personal-consumption threshold and household rule are deferred. No `INSERT INTO guardrail_rule` in migrations, so an unconfigured pack evaluates nothing.
- DEC-20 / X-20 in code: UNVERIFIED and apparently absent. `grep -i 'bangladesh|bkash'` over `apps` and `packages` finds only `iso4217.ts` (BDT) and a test fixture market code `BD` in `packages/db/test/bmkt-guards.test.ts` (line 676); no rule blocks a tenant from opening a Bangladesh market or a multi-level plan in it.
- Docs evidence quality: calculation values verified (55 of 55, `verify_calculations.py`, DOQ line 272); legal content unverified. Documentation defects recorded in DOQ "Conflicts found" K-1..K-12 (e.g. K-4 honesty-policy status inconsistency, K-7 wallet status, K-10 numbering gaps). About 22 original business rules and D-R5 are lost (OQ-22; `research-completion/15_BUSINESS_RULES_CATALOG_RECONSTRUCTED.md` §3).
- Open code issues relevant here (from `MPM`): AC-S1-2 2M scale not met; BUG-132 portal statement 179.3 KB exceeds the 150 KB NFR-PERF-06 budget (owner decision); product confirmations D-B6-18 and IN pack C-9 pending.

## 5. What works / what is incomplete
Works (documented and, where noted, enforced): refusal list is explicit, numbered, traced to decisions and partly CI-enforced; business rules are catalogued with basis status and release; Bangladesh and India screens exist with source registers (`R79`, grades A-D, "URL to re-locate" rows flagged); decisions carry status; conflict register K-1..K-12 exists in DOQ.
Incomplete or inconsistent:
- No Bangladesh pack exists or is planned for build (PD-04 §3.1; BD-AFF "not specified for build"); no Bangladesh tax, provider, language, grievance or data rule is implemented; no Bangla locale; no enforcement of X-20.
- All legal/tax findings are secondary-source; several primary documents "not read" (Digital Commerce Guidelines PDF, Bangladesh Bank circular, Act text, NBR schedule).
- Original business-rule catalogue lost (about 22 rules, D-R5) so "every business rule" cannot be listed completely; BR-RNK-01..04, BR-REV-01/03..05, BR-PAY-01/03..05, BR-DAT-01/02/04/05, BR-REG-01..03, BR-TRM are subject-only or absent (`PRD-04` line 24).
- DEC-05 status mismatch (K-4); DEC-15/16 and AQ-07..09, OQ-11/14/16 never existed (K-10).
- No documented policy for: subscriptions/recurring commission (FR-ORD-006 is V1 with no acceptance criteria), service quotations, commission per offering, referral link generation, member CRM pipeline, LMS, marketing resource centre, customer payment collection, VAT.

## 6. What the new business model can reuse unchanged
- Honesty/compliance stance as a feature: earnings only from committed payouts incl. zero earners (R5/FR-CPL-005), factual statements (FR-DIST-001/002), retail-customer share (R1), payout-source mix (R3): these satisfy master §15 "transparent earning disclosures" and "no guaranteed income" with no change.
- Guardrails BR-GRD-01/03 and CMP-03 source attribution: already implement master §15 "recruitment-only commission structures" safeguard.
- Customer attribution and servicing relationships (FR-CRM-001/002, BR-ATT-01..04, FR-DIST-005 "My customers") support master §4 "see which products their customers bought" at the attribution level (order recency, repeat indicator).
- Privacy-limited team view with field-by-depth policy (FR-DIST-004, BR-DAT-03) supports §9 list view of network; lazy tree with node panel is allowed (UI_UX SC-07/SC-20); only the whole-tree canvas as sole view is refused.
- Ledger-derived "earnings balance owed by the tenant" (FR-FIN-002), payout batches with two-person approval, reconciliation, bank-detail cooling-off (BR-PAY-02/08/12) support §12 and §15 "unauthorized withdrawals" controls.
- Separation-of-duties, append-only audit, idempotency, integer money rules (X-23, X-24, BR-MNY, BR-LED, MONEY I-2..I-13) satisfy §16 "audit logs; no duplicate transaction processing; server-side validation of financial operations" and §12 "prevent unauthorized wallet modification".
- Market-pack mechanism (`pack_rule`, basis status, filing gate BR-PLN-03, withholding via packs) is the correct vehicle for Bangladesh values if a pack is ever authorised; Bangladesh unit-level facts (BDT, poisha) already in the currency table.
- Rule that values come from settings/packs, not code (DEC-14) matches §3/§7 "configuration is dynamic and admin-controlled".

## 7. Gaps against the master prompt (cite §)
### 7.1 Gap list
| Master prompt | Status in docs | Note |
|---|---|---|
| §1/§3 offerings, pricing models (subscription, lifetime, retainer, quotation) | absent | Catalogue = product-to-volume map only (PD-03 #8, FR-ORD-001); no price, plan or quotation objects (audit 05 line 244) |
| §4 marketplace, purchase workflow, subscription management, order tracking | conflicts | See CF-08, CF-09 |
| §5A registration with referral code from link | partial | Enrolment by API/connector (FR-PAR-002); portal accounts by invitation (E-ADR-48); link capture is a commerce-front-end contract (SCREEN_INVENTORY §1) |
| §5B onboarding/guided walkthrough | absent | Only portal empty states (WF-04) |
| §5C dashboard KPIs | partial/conflicts | CF-05..CF-07 |
| §6 sales centre, landing pages, WhatsApp share, lead tracking | conflicts/absent | CF-08, CF-12, CF-13 |
| §7 per-offering commission policies; recurring; statuses; refunds/cancellations | partial | Engine has direct and multi-level primitives, no offering/cycle concept (audit 06 line 11); CF-16..CF-19 |
| §8 CRM pipeline | conflicts | CF-12 |
| §9 network list and tree | partial | CF-14, CF-15 |
| §10 learning centre | conflicts | CF-10 |
| §11 marketing resource centre | conflicts | CF-11 |
| §12 wallet/withdrawals | conflicts | CF-03, CF-04 |
| §13 admin: products, services, MRR/ARR, retention | absent | No MRR/ARR/retention in docs or `apps/api/src` (grep); RPT dashboards operational only (FR-RPT-001) |
| §14 member nav incl. "Learning Center", "Marketing Resources", "Earnings & Wallet" | conflicts | CF-03, CF-10, CF-11; documented bottom nav is Home, Earnings, Rank, Customers, More (UI_UX line 394) |
| §15 Bangladesh-law review of structures, agreements, subscriptions, payment policies, marketing claims | absent / blocked | Only physical-goods MLM and affiliate screens; no digital-product law; CF-02, BD-22 |
| §15 refund policy, cooling-off | partial | CMP-07, AQ-12 (India); BD refund facts BD-14 secondary |
| §16 secure payment integrations | conflicts | Platform never touches funds or card data (TR-CON-01); payment processing integrate via adapters (MONEY boundaries) |
| §19 "propose configurable defaults" | conflicts | CF-18 |

### 7.2 Open decisions already registered that the transformation depends on
| ID | Open item | Depends because | Blocks (per DOQ §13 / §14) |
|---|---|---|---|
| FD-02 | Launch market, founder's own access scored | Master §15 assumes Bangladesh; docs: BD-MLM 1.45, BD-affiliate 2.35, India 3.20 (R75); open | Every B-MKT item; provider, tax, language work |
| AQ-13 / AQ-BD-01..06 | Is a single-level affiliate programme outside the 2013 Act; vendor exposure; founder exposure; data localisation | Only route for any Bangladesh referral model | DEC-20; any BD pack |
| FD-04 / Q-1 | Counsel engaged; vendor exposure if a plan is held unlawful (stop trigger 3) | Operator now is the company itself | Guardrails; go-live |
| FD-05 / AQ-02..03 | Tax adviser; withholding rates, thresholds, forms | BD 10% (s.94) unconfirmed | FR-TAX-002/003, BR-TAX-01/03/04 |
| AQ-01 | Provider eligibility in writing (>= 2 per market); bKash/SSLCommerz unanswered | Customer payments and payouts | Go-live; stop trigger 1 |
| Q-2 / Q-9 | Licence needed for calculate-and-instruct; who contracts with provider | Wallet/withdrawal design | DEC-03 |
| D-R1 / BR-PER-02 | Crediting event (payment, shipment, end of cooling-off); no default | Commission trigger for digital goods | FR-COMP-001, TS-62 |
| D-R2, D-R3, Q-10 | Reversal of closed period; negative balance recovery | Refund/cancel/failed payment | BR-REV-02/07 |
| FD-06 | Guardrail stance (Moderate assumed) | Fees, starter packages, recruitment commissions | FR-CPL-007 |
| OQ-27 | Controllership of prospect data | Member CRM | FR-CRM-003 |
| OQ-28 | Dormant/unclaimed balances | Wallet-like balances | FR-PAY-007 |
| OQ-03, OQ-21, OQ-31 | Distributor needs, usability, distributor MFA | Member UX transformation | FR-DIST-* |
| OQ-19 / OQ-38 / C-14 | Region; no BD hyperscaler; BD localisation | Hosting for Bangladeshi personal data | Deployment |
| FD-01, FD-03 | Positioning, budget/team/horizon | Operator model vs B2B tool | Business case, roadmap dates |
| FD-07 | Independent review of the (single-AI) docs | Confidence in all legal findings | All |
| CMP-16 | Tenant acceptance policy | Whether the operator model itself is accepted | Sales/onboarding |
| AQ-06, AQ-10..12 | US earnings claims; India items | Only if India is also a target | India pack |
| E-ADR-16 / K-4 / DEC-05 | Whether the 2026-11-30 brief changes the PRD refusals | See OD-01 | CF-01..CF-14 |

### 7.3 New open decisions this audit raises (founder; not decided here)
- OD-01 Does the 2026-11-30 brief amend the PRD refusal list (E-ADR-16)? If yes, which X items, by number. Until then they stand.
- OD-02 Is the operator a tenant of this platform or does the platform become the operator's own system? (affects DEC-01, DEC-13, buyer A-01).
- OD-03 Single-level only for Bangladesh? PROPOSED DEFAULT (configurable): in a Bangladesh market, allow only direct-sale commission (no payment on a referred member's sales) until Bangladeshi counsel answers AQ-BD-01 (NEEDS COUNSEL). This is the repo's own BD-AFF guardrail, not a new rule.

## 8. Conflicts with existing hard rules
Nature key: HARD = refused item or decided rule (needs founder to change PRD, E-ADR-16); LAW = repo documents a legal block; CONDITIONAL = allowed in a reduced or relabelled form; SEQ = not refused but unbuilt or deferred.

### 8.1 CONFLICT REGISTER (master prompt requirement vs existing rule, both sides cited)
| ID | Master prompt side | Existing-rule side | Nature | Proposed resolution (needs founder; PROPOSED DEFAULT (configurable) where labelled) |
|---|---|---|---|---|
| CF-01 | §1/§3/§20 company sells its own digital products/services through a network; "not a developer adding features to an MLM app" | DEC-01 "compliance back end ... Not all-in-one network-marketing software" (DOQ §1.1, C-1); A-01 buyer = tenant company; PD-01 §5 excluded customers; X-17 "No recruiting tools" | HARD (positioning) | Founder reaffirms or amends FD-01/DEC-01 (OD-01, OD-02) |
| CF-02 | §15 "reviewed for applicable Bangladesh law" with §7 "team sales commission", §9 "build a network" (multi-level), §5A members refer members | DEC-20 / X-20 "Do not sell to Bangladeshi MLM operators ... tenants cannot select Bangladesh for multi-level plans"; R70 §0 "Multi-level marketing is closed in practice", BD-01..BD-03 (licence required, none since 2015, 5-10 years); BD-04 e-commerce bar; BD-05 Bangladesh Bank 2025; PD-04 §3.1 "no Bangladesh pack for multi-level plans"; BD-AFF Blocked for pay on recruits' sales (PD-04 §3.2); R75 legal gate excludes BD-MLM | LAW + HARD (provisional DEC-20) | Do not design multi-level overrides for Bangladesh. If Bangladesh is the market: single-level only (OD-03), NEEDS COUNSEL (AQ-BD-01, 02, 03); founder exposure AQ-BD-04. India is the only market the repo scores viable for multi-level (R75) |
| CF-03 | §12 "Enhance the wallet", §5C "available balance", §14 nav "Earnings & Wallet" | X-03, DEC-03, C-12, K-7 (no stored-value table), BR-LED-03 (word "wallet" not used), MONEY I-1, TR-CON-01/TR-FIN-11, UI-04 §5 "wallet balance widget", TS-67 + `apps/web/src/refused-content.test.ts` (build fails on the word) | HARD | Keep "Earnings" screen over ledger-derived "earnings balance owed by the tenant" (FR-FIN-002); available/pending/lifetime as derived sums; no stored balance, no wallet label |
| CF-04 | §12/§5B "withdrawal requests", admin "approve withdrawals", §5 "how to withdraw" | BR-PAY-02 batches with preparer != approver; MONEY I-7 no human posting; I-8 no debit instruction; BR-PAY-08 bank-detail cooling-off; BR-PAY-12 minimum payout accumulate; no member-initiated payout object in PRD (grep "withdraw" PRD/MONEY: none) | HARD/SEQ | Model "request" as a payout-eligibility case feeding the next batch, not a debit of a held balance. Counsel Q-2/Q-9, OQ-28 first |
| CF-05 | §5C dashboard: "network performance", "total referrals", targets; §9 "network growth", "individual member performance"; §20 "build a network, grow the business" | X-01/BR-HON-01 (no projections, no recruit leaderboard); WF-04 SC-37 "No targets, projections or recruit counts"; FR-DIST-003 "does not project income"; FR-DIST-009 leaders see customers served, "No recruit leaderboards" (V1/Could); X-17; BR-DAT-03 aggregates beyond depth; TS-53 regex bans "target", "rank(ed) among", "leaderboard" | HARD | Show customers served, repeat orders, active subscriptions sold (customer-based, FR-DIST-005/009 pattern); drop recruit counts and rankings; team counts only as privacy-limited aggregates |
| CF-06 | §5C "pending commissions", "recent transactions"; §18 J2 commission calculated and visible at purchase | FR-DIST-001 error "Period not yet committed (shows status only, no estimates)"; WF-04 SC-18 "an open period shows status, never an estimate"; BR-PER-03 frozen at Committed; commit needs second person (E-ADR-46); TS-53 regex bans "estimate" | HARD (honesty) / CONDITIONAL | Show only committed lines with payout status; for open-period transactions show order and "awaiting period close" status, no amount. Real-time amounts would be an estimate |
| CF-07 | §5C/§12 "total earnings", "lifetime earnings", "earnings dashboards" | X-02 earnings only from real payouts incl. zero earners; BR-HON-02 disclosure link; FR-CPL-009 V1 | CONDITIONAL | Allowed as sums of committed statement lines (past tense); add disclosure link slot; no comparison to others |
| CF-08 | §4 marketplace, product pages, checkout, pay; §6 storefront, personalised landing pages, conversion tracking; §14 Marketplace nav | X-13, X-16, DEC-06, DEC-13; PRD-01 line 67 "native storefront and checkout" out of scope; SCREEN_INVENTORY §1 "Product catalogue, checkout, storefront, purchase history: Integrate"; WF-05 customer accounts not built; TR-CON-01 no card data | HARD | Storefront/checkout stay outside (commerce platform via ingestion API FR-ORD-001/002); the member "marketplace" can be an attribution-aware catalogue view only if founder amends X-13 (OD-01) |
| CF-09 | §4 subscription activation, renewal, failed-payment handling, upgrade/downgrade, cancellation, renewal reminders | WF-05 "Subscription management: Not built; Commerce platform ... V1 consumes subscription events"; FR-ORD-006 V1/Should, no acceptance criteria; code: only `order_event.type 'renewal_failed'` (audit 05 line 31) | SEQ + HARD (X-16) | Consume subscription events (FR-ORD-006) first; owning the customer billing lifecycle needs X-13/X-16 amendment |
| CF-10 | §10 Learning & training centre (videos, quizzes, certificates, paths); §14 nav | X-13 "No native ... LMS"; PD-03 #17 "Training and LMS: Partner"; SCREEN_INVENTORY "Training: catalogue, course, progress, assessments: Partner"; PRD-01 line 67 | HARD | Integrate an external LMS (link-out/SSO); store only completion facts if needed |
| CF-11 | §11 marketing resource centre (banners, scripts, templates); AI-generated sales content implied | PD-03 #19 "Marketing automation: Not built; approved-claims catalogue and disclosure feed V1"; SCREEN_INVENTORY "Marketing: campaigns, lead forms, materials: Not built"; X-21 no income outcome claims; X-22 / PRD-07 §5 AI recruiting content not recommended; CMP-14 claims | HARD (SEQ for approved-claims catalogue V1: FR-CPL-011) | Treat as asset library with admin-approved claims only, after founder amends X-13; scripts must pass honesty scan |
| CF-12 | §8 CRM: lead management, pipeline stages, follow-ups, notes; §6 lead and conversion tracking | X-13 "CRM pipelines"; PD-03 #5 "Not built in MVP (attribution only) ... lead scoring not recommended"; SCREEN_INVENTORY "CRM dashboard, pipeline, lead directory: Not built ... pushes toward recruitment (GAP-041)"; FR-CRM-003 V1/Could (contacts, reminders) gated by OQ-27 counsel; BR-DAT-08 | HARD / SEQ | Start from FR-CRM-003 (private contacts, reminders); pipeline stages only after founder amends X-13; no lead scoring |
| CF-13 | §5A referral code auto-captured from `company.com/join/PHOENIX123`; §6 personal, product- and service-specific referral links, WhatsApp/Facebook share | SCREEN_INVENTORY: "referral links belong to the commerce front end, the platform records attribution"; FR-CRM-001 attribution from link/code by tenant precedence; FR-PAR-002 enrolment by API/connector only; E-ADR-48 portal accounts by invitation; X-16 two public pages only | CONDITIONAL | Attribution plumbing exists; link generation and public join page are new public surfaces (X-16) and need amendment. Attribution precedence has no default (settings with no default, B2 decisions) |
| CF-14 | §5B/§20 onboarding "how to build a network", §9 "network growth", "active vs inactive members" | X-17 "No recruiting tools"; BR-GRD-01 (recruit-only pay blocked where market bans, C); BR-CMP-03 original; CMP-03; X-06; PD-03 #5 | CONDITIONAL | Master §9/§15 already says focus on real sales; keep onboarding on selling and customers; "active/inactive" as status facts (FR-PAR-005), no growth targets |
| CF-15 | §9 "visual tree view" | UI-04 §5 and `04_COMPONENT_LIBRARY.md` line 66: no whole-tree canvas or org chart as only view; SC-07/SC-20 lazy tree with node panel allowed; BR-DAT-03 depth-limited fields | CONDITIONAL | Lazy, depth-limited tree under the list view (matches §9 "tree is NOT the primary dashboard") |
| CF-16 | §7 recurring subscription commission, service retainers | `RESEARCH/13` §2 row 14 "Recurring ... Brief only [HY]" (no plan source); FR-ORD-006 V1; BR-ORD-03 original subject-only; BR-REV-06 chargeback = refund; engine has no offering/cycle concept (audit 06 line 11); policy must be unpaid indefinitely only with eligible subscription (master) | SEQ | No documented policy exists. Any cap on paid cycles or hold period is PROPOSED DEFAULT (configurable), value left empty (see CF-18); legality NEEDS COUNSEL |
| CF-17 | §7 "dynamic, admin-controlled" per-offering commission config; §3 add offerings "without developer changes" | BR-PLN-05/X-05 no tenant branches (compatible if data); BR-PLN-02 simulation on a full historical period before activation; BR-PLN-04 notice; BR-PLN-03 filing; E-ADR-46 submit/approve/schedule with two approvers; X-14 no workflow builder | CONDITIONAL | Per-offering rules go through plan-version governance (declarative rules, golden datasets); not live edits |
| CF-18 | §19 "propose sensible configurable defaults" for missing financial rules | DEC-14 "No numeric rate, threshold or window ..."; X-11; MONEY I-14; E-ADR-11 unset threshold omits indicator; K-1 India values pack-only, "must not ship until FD-05 ... confirm"; D-R1 "no default value shipped"; PD-04 BD 10% "To confirm" | HARD | Write proposals in docs as "PROPOSED DEFAULT (configurable)" with no seeded numbers; code ships empty config + labelled test fixtures. Seeding any rate/window in a migration violates X-11 |
| CF-19 | §7 commission statuses Pending, Approved, Paid, Reversed, Cancelled per transaction | Documented states are period (Open, Calculating, Calculated, Committed, Paid, Closed; BR-PER-03), payout batch lifecycle, and results append-only (X-24, BR-PER-05, MONEY I-15); reversals are adjustment lines and clawback receivables (BR-REV-07/08), not status flips | CONDITIONAL | Map: Pending = awaiting period commit (no amount), Approved = Committed, Paid = payout settled, Reversed/Cancelled = adjustment or clawback lines; never overwrite |
| CF-20 | §16 "secure payment integrations", §4 customer pays in platform | TR-CON-01 platform never holds/moves/stores funds or card data; BR-PAY-11 provider eligibility before go-live (AQ-01 unanswered; BD-11/12 unknown); R72 §3 "No adapter until AQ-BD-01 is answered" | HARD/SEQ | Payments stay in the commerce platform/provider; adapters sandbox + bank_file_csv only today (MPM B4) |
| CF-21 | §15 safeguards: self-referral, fake sales, artificial subscription activity, auto-blocking | X-10 "indicators, not verdicts"; FR-CPL-010 integrity signals V1/Should "indicators, never findings"; BR-GEN-09 duplicate blocking only where tenant enables; BR-ADJ-03 related-party blocks; FR-PAR-002 household rule check | CONDITIONAL | Signals and review queues, human decision; automatic commission denial must be a tenant-configured guardrail, not a verdict |
| CF-22 | §15 refund policy, marketing-claims review for Bangladesh | CMP-07 cooling-off per market (AQ-12 India only); X-21 no income outcome claims; BD-14 refund/complaint facts secondary; BD-22 digital-goods law absent | SEQ | NEEDS COUNSEL; no policy values in repo |
| CF-23 | §16 "within existing stack"; "do not remove records" | Aligned: X-24, ADR-03, E-ADR-01/03/17; X-15 no native app (§14 mobile-first web is consistent) | none | - |
| CF-24 | §13 pricing of offerings and analytics (MRR, ARR) | DEC-07 / X-12 govern the platform's own pricing, not offerings; no conflict; no MRR/ARR definitions exist | none (gap) | New definitions; honesty scan words must avoid "target", "project" |

### 8.2 Rules that conflict with each other (inherited, affect the transformation)
- K-1 (DEC-14 vs India 2% values in SYN-00/PD-04); same pattern for Bangladesh 10% (BD-06): value is pack data, status S, not shippable (DOQ K-1; PD-04 §3.2).
- K-4 (BR-HON-01 hard vs DEC-05 provisional); K-7 (DEC-03 provisional vs X-03 hard): engineering treats both as hard.
- R51 v0.1 Q-3 asks whether affiliate models are lawful; R70 restates as AQ-BD-01; neither answered.
- Naming: engineering X-IDs do not exist in product-documentation; product docs use "Not recommended" list (PRD-07 §5) and DEC IDs. Cite both when changing a rule.

## 9. Risks and constraints for extending this area
1. Legal: the single largest risk is building multi-level and referral commissions for a Bangladesh market. Repo evidence says licence not obtainable in practice, penalties up to 10 years (BD-01..03); the repo's own acceptance rule excludes plans "paying solely on recruitment" and customers in enforcement. Whether SaaS/service sales through a network are treated as MLM is not researched (BD-22). NEEDS COUNSEL before any build.
2. Provenance: all legal/tax claims are secondary, undated in places ("n.d." sources in R79), written by one AI system, never reviewed (FD-07). Do not quote BD-06 (10%) or BD-08 (localisation) as facts in product or contracts.
3. CI will fail on refused words: "wallet" anywhere in `apps/web/src` non-test code; "estimate", "target", "project", "potential", "streak", "leaderboard" in portal/overview copy and i18n catalogues. New copy for §5C/§12/§14 must be checked against these regexes (`team-rank.test.tsx` line 160, `overview.test.tsx` line 168).
4. Removing a refusal is a founder act with a record (E-ADR-16, K-4); doing it silently inside a feature PR would contradict ADL. Each amendment should name the X number, the DEC it overrides, and re-label statuses.
5. DEC-14/X-11: any "default commission rate", cycle cap, hold period or minimum payout seeded in code or migrations is a violation; defaults belong in documentation labelled PROPOSED DEFAULT (configurable) or in tenant-entered settings.
6. Pack mechanism is migration-only platform data with immutable rows and no BD data; a Bangladesh pack needs counsel confirmation before activation (E-ADR-15, BR-CPL-03) and Bangla locale work (only `en`, `de` exist).
7. Payment dependence: no provider has confirmed eligibility (AQ-01); R72 says bKash eligibility for commission to non-employees is unknown and MLM-adjacent merchants are high risk (R51 v0.2 §5.3 "[IP, weak]"); stop trigger 1 applies.
8. Data law uncertainty (BD-08/09): strict localisation plus no in-country hyperscaler region (BD-10) means a Bangladeshi cell may need a local data centre; ADR-16 (no cloud-specific dependencies) keeps self-hosted possible.
9. Backward compatibility: master §2/§16 (preserve members, referral relationships, ledgers) aligns with X-24, BR-GEN-02/03, BR-LED-02, BR-MIG-01; any transformation migration must stay append-only and market-gated.
10. Documentation debt: about 22 original rules lost (OQ-22); more refusals or rules may exist that cannot be recovered; do not invent replacements (15-R §5).
11. The master prompt itself says deviations go to `07_OPEN_DECISIONS_AND_CONFLICTS.md` (MASTER_PROMPT header); this note's CF and OD rows are input for that file.
