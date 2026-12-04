# 00b - Founder traceability matrix (founder sections and sub-items to documents, increments and named tests)

Status: DESIGN ONLY, added in the final review. Why: `00` s2.2 crosswalks only the 12 numbered capabilities and `03` admits its coverage check is by keyword. This matrix is keyed to the founder's OWN structure (capabilities 1-12, technical constraints, test list, navigation lists, analytics list) so a reader can confirm that every named sub-item has a document section, an owner increment, a named acceptance test and an honest status. Row-level ownership of the 541 gap rows is in `03b`; this file does not repeat it.

Status vocabulary: COVERED (designed, owned, tested), PARTIAL (designed; part dark, deferred, or conditional), NOT PLANNED (with the reason), DECISION (needs a founder/counsel decision first). The founder's numbered PHASE list was not supplied; `08` s1.1 uses ten derived phases and OD-37 asks the founder to confirm (this matrix does not depend on it).

Test names: J1..J7 are the journeys of `08` s3.5; Nx = `08` s3.6 matrix rows; Sx = `08` s3.7; Lx = `08` s3.2 layers; 'guard' = the increment's `<code>-guards.test.ts`.

## 1. Capability (1) Marketplace, subscriptions, services

| Founder sub-item | Where designed | Owner increment | Named acceptance test | Status |
|---|---|---|---|---|
| Catalog of digital products (SaaS/EdTech: school mgmt, LMS, CRM, accounting, project mgmt, automation, AI) | `05` s2.1-2.2; `03` CAT | DPS-2 | publish-preflight tests; marketplace Playwright (390/768) | COVERED (12 legacy offerings seed as DRAFT names/prices only) |
| Digital services (marketing, ads, social, web/e-commerce/software dev, SEO, branding, video, automation) | `05` s2.1, s5; `03` SVC | DPS-2 (data), DPS-8a/8b (sale) | J3 / J3-lite | PARTIAL (services dark after G2; OD-29 may pull 8a in) |
| Plans, features, FAQs, testimonials, demos | `05` s2.1; `04` s3 `cat` | DPS-2 | `cat-guards`; claim rules for testimonials (`07` CL-3) | COVERED |
| Sales commission shown, eligibility, sales materials per offering | `05` s2.3, s6; `06` s13.1; `03` CAT/C26, RES | DPS-2 (text hidden until disclosure published), DPS-4c (share text), DPS-10 (materials library) | preflight; share-from-approved-text test | PARTIAL (library dark; commission text hidden by default) |
| Admin adds offerings without developer changes | `05` s2.3; `04` s3.1 (pack-rule caveat) | DPS-2 | 'admin publishes via two people with no code change' (DPS-2 exit) | COVERED (pack rules are migration/owner-written, not admin-editable) |
| Pricing models: monthly/quarterly/annual, lifetime, one-time licence, custom | `05` s2.1 `pricing_model`; `08` s1.4a | DPS-4 (one-time, lifetime, licence); DPS-7 (periodic); DPS-8 (custom) | sellable-model negative test (DPS-4) | PARTIAL (pilot sells one-time/lifetime/licence only) |
| Service pricing: one-time, retainer, project, custom quotation, recurring packages | `05` s5 | DPS-8a (fixed price), DPS-8b (quotation, retainer) | J3, J4 retainer leg | PARTIAL (dark) |
| Discover > details > compare plans > select | `06` s13; `05` s3.2 | DPS-2 (pages), DPS-4a (select) | marketplace Playwright; J2 steps 1-2 | COVERED |
| Register/login at checkout | `05` s3.2; `04` s6 | DPS-4a | J2 step 3 (e-mail OTP token page) | DECISION (no customer account by design, X-16 superseded in part; CONFLICT recorded, E-ADR-DPS-03) |
| Pay > confirmation > access | `05` s3.3-3.4; `04` s10 | DPS-4a/4b | J2-A, J2-B | COVERED (pilot rail = manual bank; access by hand provisioning) |
| Renewal reminders | `05` s4.8 | DPS-7 | J4 step 2 | PARTIAL (dark; offsets UNSET) |
| Service inquiry > quotation > consultation > order tracking | `05` s5; `06` UX-C02/C06 | DPS-8a/8b | J3 (step 1b consultation) | PARTIAL (dark) |
| Subscription activation/renewal/expiry/payment history/upgrade/downgrade/cancel/failed payment/status | `05` s4 | DPS-7 | J4 | PARTIAL (dark) |

## 2. Capability (2) Simplified member experience

| Founder sub-item | Where | Owner | Test | Status |
|---|---|---|---|---|
| Registration: name, e-mail, phone, password, T&C | `06` s6.2 | DPS-1 | J1 steps 3-5 | COVERED (phone verification OFF until a sender exists, OD-19) |
| Referral code auto-captured from `company.com/join/CODE` | `06` s6.1; `04` s5.1 | DPS-1 | J1 steps 1-2 (capture, unknown/retired/self code) | COVERED |
| Guided onboarding in simple language | `06` s7 (4 critical steps + tips) | DPS-1 | J1 step 7; en/bn parity test | COVERED (Bengali money strings COUNSEL-REQUIRED, `07` CL-8) |
| Dashboard: earnings | `06` s8.3 | DPS-5a | widget table `08` s3.5a | COVERED |
| Dashboard: available balance | same | DPS-5a | same; balance = postings | COVERED |
| Dashboard: sales | same | DPS-4c | same | COVERED |
| Dashboard: active customers | same | DPS-9 (needs OD-14) | same ('omitted with reason' asserted) | PARTIAL (omitted until defined) |
| Dashboard: referrals | same | DPS-1 | same | COVERED |
| Dashboard: network performance | same | DPS-9 | same; ranking-absence contract test | PARTIAL (dark) |
| Dashboard: active subscriptions sold | same | DPS-7 | same | PARTIAL (dark) |
| Dashboard: pending commissions | same; `09` OD-32 | DPS-4c (timeline), amount later | same | DECISION (amount display OFF until OD-32 + ADR + counsel) |
| Dashboard: recent transactions; shortcuts | same | DPS-4c | same | COVERED |

## 3. Capability (3) Sales Center

| Founder sub-item | Where | Owner | Test | Status |
|---|---|---|---|---|
| Personal / product / service referral links | `06` s9; `03` SAL | DPS-4c (personal, product), DPS-8a (service) | J7 steps 1-2 | COVERED / PARTIAL for service (dark) |
| Shareable product/service pages; personalised landing pages | `06` s9.4 | DPS-2 (offering pages), DPS-9 (landing pages) | page tests; landing review-state test | PARTIAL (landing pages dark) |
| WhatsApp / Facebook share; copy link | `06` s9.2 | DPS-4c | J7 step 2; link-preview spike | COVERED (URL schemes UNVERIFIED until built) |
| Lead / customer / sales / conversion tracking | `06` s9.1; `03` SAL/SC14-SC19 | DPS-4c (clicks, customers, sales), DPS-9 (leads, funnel) | J7 steps 3-5 | PARTIAL |

## 4. Capability (4) Commission system

| Founder sub-item | Where | Owner | Test | Status |
|---|---|---|---|---|
| Per-offering configurable policy, admin-controlled | `05` s6; E-ADR-DPS-12 | DPS-4b | activation-gate tests; plan-change helper | PARTIAL (rates stay in plan versions, period boundary, 3 people: OD-16) |
| Kind: direct | `05` s6.2 | DPS-4 | J2 | COVERED (default kind; COUNSEL-REQUIRED per market) |
| Kind: referral (single level) | same | DPS-14 | DPS-14 exit tests | PARTIAL (dark, OFF per market) |
| Kind: team | same | DPS-14 | same | PARTIAL (dark, OFF; COUNSEL-REQUIRED) |
| Kind: recurring subscription (valid policy AND live subscription) | `05` s4.5 | DPS-7 | J4 | PARTIAL (dark) |
| Kind: service | `05` s5.4 | DPS-8a | J3-lite step 9 | PARTIAL (dark) |
| Kind: performance bonus; campaign incentives | `05` s6.2 | DPS-14 | DPS-14 exit tests (cap, no recruit-linked pay) | PARTIAL (dark) |
| Record per transaction: selling member, referrer, customer, offering, amount, rules, commission, status, reference | `05` s7.1 | DPS-4b | J2 step 9 DB assertions; held-sale projection from the moment of sale | COVERED |
| Status pending/approved/paid/reversed/cancelled | `05` s7.3; `04` s13.4 | DPS-4b/4c | J2 steps 9-11; reversal matrix | COVERED |
| Refunds, cancellations, failed payments, expirations | `05` s3.6, s7.4 | DPS-4c (refund, cancel), DPS-7 (failed renewal, expiry) | N2, N3, N5 | COVERED / PARTIAL |
| Transparent breakdown for members | `05` s7.5 | DPS-4c | J2 step 12 | COVERED |
| Do not assume one MLM structure for all offerings | `05` s6.1-6.3 | DPS-4b | per-offering binding tests | COVERED |

## 5. Capabilities (5)-(8) CRM, network, learning, resources

| Founder sub-item | Where | Owner | Test | Status |
|---|---|---|---|---|
| CRM leads, customers, pipeline (7 stages), follow-ups, comms history, purchase/subscription info, notes | `06` s10; `03` CRM | DPS-9 | J5 CRM sub-script | PARTIAL (dark; prospect controllership COUNSEL-REQUIRED, OD-18) |
| Network: direct referrals, full network, performance, team sales/commissions, active/inactive, growth | `06` s11; `03` NET | DPS-9 | J5 | PARTIAL (dark; growth OFF for members; ranking banned by design) |
| Network list view + tree view; tree not the primary dashboard | `06` s11 | DPS-9 | J5 step 4 | PARTIAL (outline at lg+ only) |
| Learning: paths, video, written, downloads, progress, quizzes, certificates; beginner/experienced | `06` s12.2; `03` LRN | DPS-10 | quiz-key leakage; gate-never-blocks-payout | PARTIAL (dark; video link-out only; quizzes/certificates later slice) |
| Marketing resources: banners, posts, videos, decks, brochures, pricing docs, demo links, scripts, WhatsApp/email templates; admin uploads per offering | `06` s12.3; `03` RES | DPS-10 | scope default-deny; withdrawn-asset invisible | PARTIAL (dark; approved share text in DPS-4c via OD-30) |

## 6. Capability (9) Wallet and finance

| Founder sub-item | Where | Owner | Test | Status |
|---|---|---|---|---|
| Available balance, pending commissions, lifetime earnings | `04` s5.4; `06` s12.1 | DPS-5a | property test balance = postings | COVERED (labelled Earnings & Balance, OD-12) |
| Withdrawal requests and status | `04` s13.8 | DPS-5b (queue), DPS-5a (status over batches) | J6 | PARTIAL (queue dark after G2 unless OD-29) |
| Transaction / commission / payment history | `06` s12.1 | DPS-5a | history tests | COVERED |
| Refund adjustments | `04` s5.3 | DPS-4c / DPS-5a | refund-after-payout netting test | COVERED |
| Audit trail; permission controls | `04` s7 | each increment | role matrix; audit-row assertions | COVERED |

## 7. Capabilities (10)-(12) Admin, UX, integrity

| Founder sub-item | Where | Owner | Test | Status |
|---|---|---|---|---|
| Admin: products, services, quotations, service orders/delivery teams, members, sales, subscriptions, refunds, commission policies, withdrawals, reports | `06` s4.3, s17; `03` ADM | DPS-2, 4, 5, 7, 8a/8b, 11 | role matrix per permission | COVERED across increments |
| Analytics: revenue | `03` AA-15 | DPS-11 (data from DPS-4) | reconciliation card ties to payments | COVERED |
| Analytics: product/service revenue | AA-16 | DPS-11 | same | COVERED |
| Analytics: MRR, ARR, renewals, retention | AA-17..AA-20 | DPS-11 (data from DPS-7) | per-metric fixtures | PARTIAL (dark until DPS-7) |
| Analytics: member sales performance | AA-21 | DPS-11 | audited reads, no rank column | COVERED (own permission) |
| Analytics: referral conversions | AA-22 | DPS-11 (data from DPS-9) | funnel fixtures | PARTIAL |
| Analytics: commission expense, refund rates | AA-23, AA-24 | DPS-11 | accrued vs committed never summed | COVERED |
| Member nav (9 items: Dashboard, Marketplace, My Sales, My Customers, My Network, Earnings & Wallet, Learning Center, Marketing Resources, Profile & Settings) | `06` s4.2 | DPS-1 (shell), screens per increment | nav grouping test; bottom nav <= 5 tabs + More | COVERED ('Wallet' label replaced by Earnings & Balance) |
| Admin nav (13 headings) | `06` s4.3 | DPS-11 (grows per increment) | nav test | COVERED |
| Simple, modern, professional, conversion-focused, mobile-first | `06` s3, s14 | DPS-1 onward | L8 at 390x844, 360x640, 768; axe | COVERED (design track, `08` s1.5) |
| Safeguards: fake sales, self-referral, duplicate transactions, commission manipulation, referral fraud, unauthorised withdrawals, artificial subscription activity, recruitment-only commission | `07` s9 (FC-01..FC-15) | DPS-3a/3b | N6 | COVERED (recruit-linked kinds via predicates) |
| No guaranteed income claims; transparent earnings disclosures; customer refund policy | `07` s4-s6 | DPS-3a, DPS-4 | claim-scan, disclosure gate tests | COVERED (wording COUNSEL-REQUIRED) |
| Review against Bangladesh law and other target markets | `07` s2-s3, CR-1..CR-19 | DPS-0 (brief), per market | DB gate tests (empty pack, unreviewed market) | DECISION (counsel; India researched at screening grade; pilot market OD-27) |

## 8. Technical constraints and test list

| Founder item | Where | Owner | Test | Status |
|---|---|---|---|---|
| Stay on the existing stack, reuse architecture, modular | `04` s1-s2 | all | boundaries test | COVERED |
| RBAC | `04` s7 | each | role matrix, permissions pin | COVERED |
| Server-side validation of all money | `08` s3.11 | each | I-M1..I-M8 | COVERED |
| Audit logs, idempotency | `04` s5-s8 | each | I-M5, I-M7 | COVERED |
| Secure payment integrations | `04` s9 | DPS-4a, DPS-13 | S1, S2 | COVERED (live gateway only after AQ-01) |
| Safe migrations with backups; do not remove members, network, balances, histories; backward compatible | `04` s11-s12 | DPS-0 | P1-P11 rehearsal, restore drill | COVERED |
| Journeys J1 new member via referral link | `08` s3.5 | DPS-1 | J1 | COVERED |
| J2 product sale and commission attribution | same | DPS-4 | J2-A, J2-B | COVERED |
| J3 service quotation to paid sale | same | DPS-8a/8b | J3 | PARTIAL (dark) |
| J4 subscription renewal with recurring commission | same | DPS-7 | J4 | PARTIAL (dark) |
| J5 network management | same | DPS-9 | J5 | PARTIAL (dark) |
| J6 commission > eligible > withdrawal > admin review > processed > ledger | same | DPS-5b | J6 | PARTIAL (queue dark unless OD-29) |
| Unauthorised access; mobile; payment failures; refunds; duplicate purchases; cancellation; commission reversals; security; performance | `08` s3.6-3.8 | each | N1-N8, S1-S12, `08` s3.8 | COVERED |
| Missing business rules: identify and propose CONFIGURABLE defaults, never silently invent policy | `09` | - | A-07 rule (all UNSET) | COVERED (MR-01..MR-90, OD-01..OD-37) |
