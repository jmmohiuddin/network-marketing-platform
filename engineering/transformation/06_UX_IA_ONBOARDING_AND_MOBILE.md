# 06 - UX transformation: personas, IA, screens, onboarding, mobile, accessibility, design process

Status: DESIGN ONLY. No source changed. Part of the DPS transformation pack; read with `design/00_DESIGN_BRIEF.md` (the "brief").
Cross-references (not duplicated here): `04_TARGET_ARCHITECTURE.md` (modules, data), `05_COMMERCE_SUBSCRIPTION_AND_COMMISSION_SPEC.md` (checkout, subscriptions, commission, wallet semantics), `07_COMPLIANCE_INTEGRITY_AND_DISCLOSURES.md` (claims, disclosures, legal gates), `08_ROADMAP_INCREMENTS_AND_QA_PLAN.md` (sequencing, test plan), `09_OPEN_DECISIONS_AND_DEFAULTS.md` (decision register), `02_BUSINESS_MODEL_AND_ADR_CONFLICTS.md` (ADR conflicts).

Evidence rules: path:line = read in this pass or cited from an audit/gap note that read it (marked "per audit" when I did not re-read). UNVERIFIED = not confirmed in code. COUNSEL-REQUIRED = legal confirmation needed; I assert no law. PROPOSED DEFAULT = configuration, unset until the business confirms. No numeric rate, threshold, window, fee, length or page-weight budget is proposed anywhere in this document.
IDs used exactly as in the brief: DPS-n, E-ADR-DPS-nn, OD-nn, CG-nn, G0..G3. Screen IDs `UX-xnn` are local to this document (x: P public, M member, C customer token page, A admin, D delivery).

---

## 1. Summary and what needs a decision

1. The member shell is a good base. It is server-rendered, has a fixed top bar and a labelled bottom nav with safe-area insets and 44 px targets, and takes its entries from the server. It was built for exactly five entries and renders every entry the API returns (apps/web/src/features/portal/shell.tsx:99-140; apps/api/src/modules/iam/me-routes.ts:69-79). Nine requested member sections do not fit; the fix is server-side grouping (max 5 tabs + More) and a sidebar variant at lg+, not a new shell.
2. The dashboard, not the plumbing, is what changes. Today `PortalHome` deliberately shows no activity snapshot, targets, or counts (apps/web/src/features/portal/home.tsx:11-14 header comment). Every sales-centred tile depends on data owned by other increments; this document owns composition, order, wording rules and failure behaviour.
3. About 40 new screens have no Stitch design. The guidelines allow building undesigned screens only from the existing catalogue with no new visual language (engineering/DESIGN_IMPLEMENTATION_GUIDELINES.md section 9, lines 360-369). Marketplace, product page, checkout and share sheet are not credible under that rule alone. Section 20 proposes a batch process and flags the founder decision.
4. Four existing build-failing tests and several documented refusals directly collide with requested wording (the word "wallet", "network performance", "rank", "target"). They change only through the ADRs already in the brief (E-ADR-DPS-06, -07), in the same commit, narrowed not deleted.
5. Bengali is not a translation task only: the web font is Latin-only (apps/web/src/app/fonts.ts:1-16), both locale lists are `['en','de']` (apps/web/src/features/portal/i18n/index.ts:8; apps/api/src/lib/locale.ts:8 per audit), and some shared components hard-code English (per web audit).

### 1.1 Decisions and gaps surfaced by this document

| # | Item | Needs | Brief ID / status |
|---|---|---|---|
| U1 | Design scope: which surfaces are "work screens" (austere, no imagery, guideline 6.8) vs "marketplace/public/checkout" (product imagery, plan cards allowed). The guideline forbids gradients/illustrations/photos on work screens (DESIGN_IMPLEMENTATION_GUIDELINES.md:261) and "no new visual language" (:367). | A scoping ADR | NO matching ADR in the brief. E-ADR-DPS-07 (wording scans) and -18 (public surfaces) are adjacent but do not decide visual scope. Recommend the ADR-pack owner folds it into E-ADR-DPS-07 or adds a new ID (not assigned here). |
| U2 | Tree/outline view of the network on lg+ vs the UI rule "trees -> list drill-in, never a drawn tree" (engineering/context/UI_UX.md section 4.4). | Exception recorded | Covered by E-ADR-DPS-21 (list primary, outline lg+ only). |
| U3 | Label "Earnings & Balance" vs founder's "Earnings & Wallet"; build fails on the word "wallet" in any non-test web source (apps/web/src/refused-content.test.ts:6-14). | Wording ADR in the same commit as any scan change | E-ADR-DPS-06; OD-12 (COUNSEL-REQUIRED Q-2). |
| U4 | Widget allow-list and narrowed forbidden-word scans (TS-53 regex, `FORBIDDEN_FIELDS`). | Scoped allow-lists, independent reviewer | E-ADR-DPS-07, approved before the first UI increment (DPS-0 scope). |
| U5 | Bottom-bar choice. Founder lists 9 member sections; I propose Dashboard, Marketplace, My Sales, Earnings & Balance + More. This moves Customers and Team (today possibly in the bar) into More for members who get the new nav. | Founder confirmation | New (not in brief). To be registered in 09 by its owner; no ID assigned here. |
| U6 | Existing "Rank" page (SC-19, real paid-as rank per committed period) has no place in the founder's nav. | Keep under More; confirm | New; see 4.2. |
| U7 | `/join/CODE` is both the registration entry and an "invite link". The brief turns invite/join-and-earn links OFF per market (E-ADR-DPS-05) while DPS-1 builds `/join/[code]` with `registration.mode` default closed. | Clarify that registration.mode (404 when closed) and Sales Center `link_policy` (hides invite-kind links) are two separate switches | Brief ambiguity; flagged for 07/09. |
| U8 | Who produces the Stitch designs for the new screens, and a design-system amendment for imagery on public pages. | Founder | Equivalent of gap note OQ-UX-4; not in the brief's OD list. |
| U9 | Is the 150 KB statement-page budget a real requirement for members' devices and networks? It is not met today (179.3 KB, BUG-132, per audit) and the check script is manual (apps/web/scripts/statement-budget.mjs:11). | Measure first, then set per page class | All budgets UNSET (brief section 10). |
| U10 | Founder's admin nav has no Learning or onboarding-content admin. I place them under Marketing Resources. | Confirm | New. |

---

## 2. Personas

Five personas, as the brief's module model implies. Facts about real users are UNVERIFIED (no research exists in the repo); these are working assumptions to validate in the first pilot.

| Persona | Who (identity in the platform) | Main jobs | Device and context (assumption) | Must be easy | Must never see or be told |
|---|---|---|---|---|---|
| P1 New member | Registrant, then a `participant` of type MEMBER with a sponsor edge and a portal account (reg module; brief 3.6) | Understand what the company sells, accept terms, find the first thing to share, learn how they are paid | Phone, mobile data, possibly shared handset; Bengali or English; low familiarity with back-office vocabulary | Registration in one pass; plain words; one obvious next step | Income examples, "earn up to", team-building pitches (X-01, X-17); any ledger jargon such as `payee_payable` |
| P2 Active seller | Member with sales; may also sponsor | Share offering links, follow up leads, see what sold, what is pending, what can be withdrawn | Phone first, laptop sometimes; daily use | Share in two taps; see sale status and commission status in one place; request payout | Other members' sales or contacts (outside the visibility policy); rankings, streaks, growth deltas (BR-HON-01); upline view of their leads |
| P3 Customer | Buyer. A `participant` with `counts_as_end_customer`, created at verified payment; no portal account (E-ADR-DPS-03; brief 3.6) | Compare plans, pay, get access, track an order, renew, cancel | Phone, arrives from a shared link, may never create a password | Product page to paid confirmation in few steps; clear price and refund policy; status without login via token page + e-mail code | Any commission figure; the member's earnings; other customers |
| P4 Admin / operator | Staff user with RBAC permissions (tenant realm) | Publish offerings and plans, review quotations, confirm manual payments, approve policy changes, screen withdrawals, read reports | Desktop/tablet; phone only for approvals (guideline: SC-02/03/14, DESIGN_IMPLEMENTATION_GUIDELINES.md:275-277) | Add an offering without a developer; see preflight failures; two-person actions with clear "you did not prepare this" | Silent single-person money actions; unlabeled live-vs-committed figures |
| P5 Service delivery | Staff member of a delivery team (svc module; RESTRICTIVE RLS on assignment) | See assigned service orders, milestones, deliverable links, customer acceptance state | Desktop; occasional phone | Their assignments only; milestone status | Orders not assigned to them; commission data; member details beyond need |

Persona-specific rule: P1 and P2 are the same account at different times. Navigation, empty states and copy are driven by state (onboarding incomplete, no sales yet), not by a separate role.

---

## 3. Surface classes and conversion-focused design

"Simple, modern, professional, conversion-focused" collides with the repo's austere, light-only, Stitch-derived system. I resolve it by classifying every screen into one surface class; each class has its own visual latitude. This table is the proposal for U1.

| Class | Examples | Visual latitude (PROPOSED, needs U1 ADR) | Hard limits (existing, retained) |
|---|---|---|---|
| W Work screens | Dashboard, Earnings & Balance, statements, commissions, withdrawals, CRM, network, admin | Austere, existing tokens and components only. Clarity over persuasion. | Guideline 6.8 list stays: no projections, calculators, "earn up to", leaderboards, rankings, next-rank prompts, streaks, growth deltas, targets dashboards, celebration styling, countdowns, urgency animation, gradients/illustrations/photos (DESIGN_IMPLEMENTATION_GUIDELINES.md:261) |
| M In-app marketplace and learning | Marketplace, offering detail (seller view), learning, resources | Product imagery (same-origin only), card grids, plan compare. No decorative illustration. | CSP `img-src 'self' blob: data:`, no embedded video/iframes (apps/web/src/lib/csp.ts:15-26); no commission figures as promises; approved text only |
| P Public / customer pages | `/join/[code]`, `/r/[token]`, public offering page, checkout, token pages | Conversion layout: sticky CTA, plan cards, trust and policy blocks, product imagery same-origin. | Per-route CSP and robots (E-ADR-DPS-18); no income claims; refund policy and terms visible before pay |
| A Admin | All staff screens | Existing staff shell | As W |

What "conversion-focused" means here (measurable, no manipulation):
- Fewer steps and fields; one primary action per screen; a persistent primary CTA on phone; price, taxes (only when adviser-confirmed rows exist, OD-25), refund policy and renewal terms visible before the pay action.
- Recoverable failure: payment declined or timed out returns to the same step with the cart intact (a new attempt, never a duplicate order; brief section 5).
- Allowed persuasion: clear benefits, plan comparison, FAQ, demo link-out, product-use testimonials with consent evidence (catalog R9).
- Refused: countdowns, scarcity or "x people viewing", urgency animation, earning claims, "best seller"/top-member ranking (catalog R19), pre-ticked consents, dark patterns on cancel (CG-12: auto-renew and cancel duties COUNSEL-REQUIRED).

---

## 4. Information architecture and navigation

### 4.1 What exists (verified)

| Fact | Evidence |
|---|---|
| Portal navigation is a fixed list: home, earnings, rank, team (if `can_sponsor && has_downline`) else customers, more | apps/api/src/modules/iam/me-routes.ts:69-79 |
| The portal shell renders every entry the API returns, with icons from a fixed map (`NAV_ICONS`: home, earnings, rank, customers, team, more) and labels from catalogue keys `nav.<key>` | features/portal/shell.tsx:47-49, 99-140; `navLabel` at :51-54 |
| Top bar nav is shown from md (`hidden md:flex`); bottom nav `md:hidden` | shell.tsx:112, 132 |
| Guideline: top bar max 6 items in the same order as the bottom nav; bottom nav max 5 with labels always visible | DESIGN_IMPLEMENTATION_GUIDELINES.md:279; UI_UX.md section 4.4 |
| Staff nav is 23 flat entries filtered by permission; a page outside granted entries renders NotAvailable | me-routes.ts:22-59 (23 keys counted); components/app-shell.tsx:132 per audit |
| Navigation is empty while MFA is pending | `navigationFor`, me-routes.ts (mfaPending) |
| More page: payment details, tax statements (only if any), notifications, language, my data, Customers when Team took its place | features/portal/more.tsx:12-34 |
| Notification templates link to `/portal/earnings/<run>`, `/portal/more/payment-details`, `/portal/more/my-data`, `/portal/earnings#disputes` | apps/web/src/features/portal/format.ts:297-349 per audit |
| `bn` is absent; fonts are Latin-only `inter-latin` / `jetbrains-mono-latin` files | apps/web/src/app/fonts.ts:1-16 |

### 4.2 Member navigation (proposed)

Mechanism (brief DPS-0 "server-grouped nav with section field"): navigation entries gain optional `group` (`primary` | `more`), `order`, and `badge`; the existing fields (`key`, `path`, `label`) are unchanged so old clients and tests still parse entries. Eligibility is decided server-side in `portalNavigation` from profile + market state + rollout flags; the endpoint behind each page re-checks (existing pattern). Grouping and order are PROPOSED DEFAULT, stored as a setting (gap note: `portal.navigation_layout`), never a table.

Backward compatibility rule: with all new rollout flags off, `/v1/me` returns today's five entries unchanged. The new layout is a flag (`rol` flags, brief DPS-0), enabled per market and per allowlist.

| Founder section | Key | Label (en) | Path | Group | Visible when (server) | Built in | Notes |
|---|---|---|---|---|---|---|---|
| Dashboard | `home` (existing) | Dashboard | `/portal` | primary | always | DPS-1 shell; widgets as owners ship | Landing page after sign-in (existing behaviour) |
| Marketplace | `marketplace` | Marketplace | `/portal/marketplace` | primary | member may sell in this market; catalogue flag on | DPS-2 | Read-only catalogue for the seller; share entry points |
| My Sales | `sales` | Sales | `/portal/sales` | primary | sales flag on; member may sell | DPS-4 (list, links), DPS-9 (full Sales Center) | Includes Sales Center at `/portal/sales/center` |
| Earnings & Wallet | `earnings` (existing) | Earnings & Balance | `/portal/earnings` | primary | existing; balance blocks need DPS-5 | DPS-5 | Label per E-ADR-DPS-06; the word "wallet" stays out of web source |
| More | `more` (existing) | More | `/portal/more` | primary (always last) | always | DPS-1 | Grouped list, see below |
| My Customers | `customers` (existing) | Customers | `/portal/customers` | more | existing; leads tab DPS-9 | DPS-4/DPS-9 | Path unchanged |
| My Network | `team` (existing key) | My Network | `/portal/team` | more | `can_sponsor` AND market `network.member_view` not off | DPS-9 | Key/path kept; label change only. Off by default in restricted markets |
| Learning Center | `learning` | Learning | `/portal/learning` | more | learning flag on; market has published content | DPS-10 | |
| Marketing Resources | `resources` | Resources | `/portal/resources` | more | resources flag on; member scope rows exist | DPS-10 | |
| (existing) Rank | `rank` (existing) | Rank | `/portal/rank` | more | existing condition | exists | Real paid-as rank per committed period (features/portal/rank.tsx:11-14). Not in founder's list; kept for back-compat; fate is U6 |
| Profile & Settings | (More page content) | Profile & Settings | `/portal/more` (heading) | n/a | always | DPS-1 | Page heading is "Profile & Settings"; the bar label stays "More" (short) |

More page groups (all server-rendered, `prefetch={false}`):
1. My business: Customers, My Network, Rank.
2. Grow: Learning, Marketing Resources.
3. Profile & Settings: profile (new `/portal/more/profile`: name, language, contact verification state, onboarding checklist link, agreements and consents), payment details, tax statements (existing rule), notifications, language, my data (existing paths, unchanged).
4. Sign out.

Desktop/tablet: md keeps a top bar with the primary entries plus a More menu (rule: <=6 items); lg+ gets a left sidebar variant of the portal shell listing all entries grouped (primary, then More groups), so nine entries never need a nine-item top bar. The sidebar is a variant of the same server-rendered shell, not a second app.

Rules:
- Add keys; never rename or repurpose existing ones (`home`, `earnings`, `rank`, `customers`, `team`, `more`); every new `nav.*` key must exist in every catalogue or the i18n release test fails (per web audit).
- Hidden until eligible and live: an entry whose owner increment is dark does not appear (no "coming soon" tabs).
- No more than five tabs; labels always visible (UI_UX 4.4). Badge counts only for actionable items (unread notices, tasks due), never for performance.
- Active-item logic: nested paths under a hidden-from-bar entry highlight More (existing `activeEntry` fallback, shell.tsx:91-93 per gap note).

### 4.3 Admin navigation (proposed)

Staff nav keeps `TENANT_NAVIGATION` (permission-filtered, `anyOf`) and adds an optional `section` per entry (brief DPS-0). The founder's 13 headings become `section` values; entries stay individually permission-gated, so a user with narrow rights sees few sections. The sidebar groups by section (expandable); this changes `app-shell.tsx`, which has 17 existing test cases (per web audit), so shell tests are updated in the same change. New permissions are owned by the increment that adds the screen (gap notes name candidates such as `offering.read`, `subscription.read`; not restated here, see 05/07).

| Section (founder) | Existing entries (verified keys, me-routes.ts:22-59) | New entries (increment) |
|---|---|---|
| Overview | `overview` (`/overview`) | Commerce dashboards tab (DPS-11) |
| Products | none | `/products` list, `/products/[id]` (plans, prices, features, FAQs, testimonials, demos, eligibility, commission binding, publish workflow) (DPS-2) |
| Services | none | `/services` (service offerings), inquiries, quotations `/quotations`, delivery teams (DPS-8) |
| Orders | `orders` (`/orders`, existing volumes tab and exceptions), `late` (`/periods/late`) is placed under Commissions | `/orders/payments`, `/orders/refunds` (DPS-4); service orders (DPS-8) |
| Subscriptions | none | `/subscriptions` (DPS-7) |
| Members | `people`, `cases` | registration requests (DPS-1), integrity holds queue (DPS-3) |
| Customers | none (customers exist only as servicing rows) | `/customers` (DPS-4; subscription status DPS-7) |
| Network | `genealogy` (key and path kept; label "Network") | rollup views (DPS-9) |
| Commissions | `periods`, `late`, `plans`, `guardrails` | commission policies and entries, plan-change helper, reconcile report (DPS-4) |
| Wallet & Withdrawals (label "Balances & Withdrawals") | `payouts`, `reconciliation`, `ledger`, `tax` | withdrawal request queue, screening, liabilities (DPS-5) |
| Marketing Resources | none | resource library review, onboarding steps, learning content (U10) (DPS-10) |
| Reports | `compliance` | commerce, subscription and attention dashboards, schedules (DPS-11) |
| System Settings | `settings`, `markets`, `users`, `vendor_access`, `audit`, `integrations`, `imports`, `migration`, `privacy` | rollout flags, legal review per market (DPS-0/DPS-3) |

Placement of existing entries into sections is a proposal; no existing path changes. Staff shell gets no bottom nav (staff are desktop/tablet; overlay below lg; guideline section 7). New admin lists likely opened on phones (withdrawal screening, quotation approval) use `DataTable stackOnPhone`.

---

## 5. Screen inventory and route proposals

Route names are proposals. Public routes are anonymous, tenant from host (E-ADR-DPS-04), and must be declared anonymous in the isolation cases; member routes live under `/portal/*` pages backed by `/v1/me/*` APIs (swept by the member-vs-member sweep, brief DPS-0). "Stitch" = whether a Stitch drawing exists: `exists` (an SC file), `adapt` (adapt an existing SC pattern), `none` (no drawing; section 20).

### 5.1 Public (class P)

| ID | Route | Screen | Inc. | Flag | Stitch | Key rules |
|---|---|---|---|---|---|---|
| UX-P01 | `/join/[code]` | Referral landing + registration form (7) | DPS-1 | `registration.mode` (closed = 404) | adapt SC-27 card layout | Code prefilled, editable; "Referred by <first name>" only; no earnings copy |
| UX-P02 | `/r/[token]` | Short-link redirect: records a touch, sets Lax capture cookie, redirects to a server-built target | DPS-4 | referral flag | n/a (no UI) | Target built from the link row, never from a query string |
| UX-P03 | `/join/verify` | E-mail verification result (token in URL fragment, like the invitation link) | DPS-1 | same | adapt invitation page | Uniform outcomes |
| UX-P04 | `/signin` (portal) | Member sign-in without company field | DPS-1 | host resolves tenant | exists SC-27 | Company field hidden when tenant resolved by host |
| UX-P05 | `/portal/signin/reset` and `/reset/[token]` | Password reset | DPS-1 | | adapt | Breached-password check |
| UX-P06 | `/p/[slug]` | Public offering page (product or service) | DPS-2 flag; sale paths DPS-4 | catalogue public flag | none | Section 14 |
| UX-P07 | `/catalogue` | Public catalogue list | DPS-2 | public catalogue flag | none | Indexable only when flagged |
| UX-P08 | `/checkout/[token]` | Checkout (select, details, review, pay) | DPS-4 | commerce flag | none | Section 14.3 |
| UX-P09 | `/checkout/[token]/return` | Payment return/status page, reads DB status only | DPS-4 | | none | SameSite=Strict session cookie does not survive gateway return, so token-bound (brief section 5; session.ts:52-55) |
| UX-P10 | `/earnings-disclosure`, `/refund-policy`, `/terms`, `/privacy-notice` | Published agreement documents per locale | DPS-3 | | exists SC-40 (disclosure, V1 drawing) / adapt | Approved versions only |
| UX-P11 | `/privacy-request` | Existing public privacy form | exists | | exists SC-41 | Unchanged |
| UX-P12 | `/p/[slug]/inquiry` | Service inquiry form | DPS-8 | | none | Honeypot, rate limit, no credential fields |
| UX-P13 | `/c/[landing]` | Reviewed member landing page (fixed bounded blocks) | DPS-9 | | none | No free HTML; claims-checked |

### 5.2 Member (classes W and M)

| ID | Route | Screen | Inc. | Stitch | Notes |
|---|---|---|---|---|---|
| UX-M01 | `/portal` | Dashboard | DPS-1 shell, widgets DPS-4..9 | exists SC-37 (home) + none for new tiles | Section 8 |
| UX-M02 | `/portal/start` | Onboarding checklist | DPS-1 | none | Section 7 |
| UX-M03 | `/portal/marketplace` | Marketplace list (search, category, kind filter) | DPS-2 | none | Section 13 |
| UX-M04 | `/portal/marketplace/[slug]` | Offering detail (seller view): plans, features, FAQs, demo, approved commission policy text, sales materials, Share | DPS-2 | none | Eligibility message when gated |
| UX-M05 | `/portal/marketplace/[slug]/compare` | Plan compare | DPS-2 | none | Stacked cards on phone, table from md |
| UX-M06 | `/portal/sales` | My sales: list with status chips (paid, held, refunded...), filters | DPS-4 | adapt SC-18 list | |
| UX-M07 | `/portal/sales/[saleId]` | Sale detail with commission breakdown (status, base, rule text, reason codes) | DPS-4 | adapt SC-18 explanation sheet | Amount only after calculation |
| UX-M08 | `/portal/sales/center` | Sales Center home: primary link + share sheet, link list, own funnel | DPS-4 basic, DPS-9 full | none | Section 9 |
| UX-M09 | `/portal/sales/center/links/new`, `/links/[id]` | Create/manage link (personal, offering, service, campaign; invite hidden unless allowed) | DPS-4 | none | |
| UX-M10 | `/portal/sales/center/pages`, `/pages/[id]` | Landing page editor and review state | DPS-9 | none | |
| UX-M11 | `/portal/customers` (+ `/[id]`) | Customers (existing) with subscription status | exists; member-facing profile/history owner DPS-9 (`03` CRM/C10, C13); DPS-7 supplies the subscription-history data API only | exists SC-21 | Contact hidden by default (crm.customer_contact_access) |
| UX-M12 | `/portal/customers?tab=leads`, `/portal/leads/[id]` | CRM pipeline and lead detail | DPS-9 | none | Section 10 |
| UX-M13 | `/portal/team` (+ `/[positionRef]`) | My Network list; optional outline lg+ | DPS-9 | exists SC-20 + none for sales columns | Section 11 |
| UX-M14 | `/portal/earnings` | Earnings & Balance overview (balance block above existing statements list) | DPS-5 | exists SC-18 list + none | Section 12 |
| UX-M15 | `/portal/earnings/[runId]` (+ lines, dispute) | Statement, explanation, dispute | exists | exists SC-18 | Untouched |
| UX-M16 | `/portal/earnings/commissions` | Commission entries with status | DPS-4/5 | none | |
| UX-M17 | `/portal/earnings/withdrawals`, `/withdrawals/new` | Withdrawal status and request | DPS-5 | none | `withdrawals.mode` batch_only hides the request action |
| UX-M18 | `/portal/earnings/history` | Transactions (postings, adjustments, clawbacks, member-safe descriptions) | DPS-5 | none | |
| UX-M19 | `/portal/learning` (+ paths, courses, lessons, quiz, certificate) | Learning Center | DPS-10 | none | Section 12.2 |
| UX-M20 | `/portal/resources` (+ `/[assetId]`) | Marketing Resources | DPS-10 | none | Section 12.3 |
| UX-M21 | `/portal/more/*` | More, profile, payment details, notifications, language, my data, tax statements | exists + profile DPS-1 | exists SC-22, SC-38 | Existing paths unchanged |
| UX-M22 | `/portal/more/agreements` | Agreements and consent centre (re-acceptance, withdraw optional consents) | DPS-1 | none | |
| UX-M23 | `/portal/quotes` | Service quotes for my leads (status only; no member quote editing) | DPS-8 | none | Brief: no member quote route for editing; this is read-only status, UNVERIFIED need |

### 5.3 Customer token pages (class P, no account)

| ID | Route | Screen | Inc. |
|---|---|---|---|
| UX-C01 | `/o/[token]` | Order tracking and receipt, PLUS the customer's refund-request action (e-mail OTP; request inside/outside the window, duplicate request and post-release request states; `05` s3.6, `04` s13.10) | DPS-4 (4c) |
| UX-C02 | `/q/[token]` | Quotation view and acceptance (e-mail OTP) | DPS-8 |
| UX-C03 | `/s/[token]` | My subscription: status, payment history, renew, upgrade/downgrade at period end, cancel | DPS-7 |
| UX-C04 | `/r/[renewal-token]`-style renewal pay link (distinct prefix from referral `/r/`; prefix to be fixed in 04) | Renewal checkout | DPS-7 |
| UX-C05 | `/a/[token]` | Access/entitlement page (links to delivered product or service) | DPS-4 |
| UX-C06 | `/c/[token]` (placeholder prefix) | Consultation request/confirmation page for a service inquiry (`consultation_booking`, needs real e-mail transport) | DPS-8a |

Prefixes are placeholders; the pub module (single-use hashed tokens, brief module list) owns the final scheme. One-time tokens must not be reusable across purposes, and the referral prefix must not collide with renewal/tracking prefixes.

### 5.4 Admin (class A)

| ID | Route | Screen | Inc. | Stitch |
|---|---|---|---|---|
| UX-A01 | `/products`, `/products/[id]` | Offering editor with preflight panel (volume row, refund policy, terms, delivery owner, claims scan, price row); publish needs author != publisher + step-up | DPS-2 | none; adapt plans/settings patterns |
| UX-A02 | `/services`, `/quotations`, `/service-orders` | Service offerings, quotation review (second approver above configured amount), service orders and milestones | DPS-8 | none |
| UX-A03 | `/orders/payments`, `/orders/refunds` | Payments (needs_review resolution, manual_bank confirm by a different person with evidence), refunds (approve/execute) | DPS-4 | none; adapt orders inspector |
| UX-A04 | `/subscriptions` | Subscription list/status, review queue | DPS-7 | none |
| UX-A05 | `/commissions/policies`, `/commissions/entries`, `/commissions/reconcile` | Policy binding (not rates; rates live in plan versions), entries, advisory reconcile report | DPS-4 | adapt plans screens |
| UX-A06 | `/payouts/requests` | Withdrawal request screening queue; liabilities view | DPS-5 | adapt payouts |
| UX-A07 | `/people/registrations`, `/integrity` | Held sign-ups, integrity signals and holds | DPS-1/3 | none; adapt duplicate cases |
| UX-A08 | `/resources`, `/onboarding`, `/learning` (staff) | Library review, onboarding step authoring (fixed step kinds, content only), course authoring | DPS-1/10 | none |
| UX-A09 | `/reports` | Commerce analytics with definition and as-of per figure | DPS-11 | exists SC-10 pattern |
| UX-A10 | `/settings/rollout`, `/settings/legal` | Flags per market; market legal review | DPS-0/3 | none |
| UX-A11 | `/service-inquiries/[id]/consultation` | Consultation scheduling for a service inquiry (`consultation_booking`, `consultation.manage`; needs the real e-mail transport) | DPS-8a | none |

Admin forms for offerings need a schema-driven section renderer; today every settings form is hand-coded (per web audit). That is a new component, not a developer-per-offering process. The "admin adds offerings without developer changes" requirement depends on it.

### 5.5 Delivery (class A, restricted)

| ID | Route | Screen | Inc. |
|---|---|---|---|
| UX-D01 | `/service-orders` filtered by assignment | Assigned orders, milestones, deliverable links | DPS-8 |

---

## 6. Registration and referral-link capture flow (J1)

Back-end shape is in the brief (reg, ref modules; `registerMember()` runs `enrol()` as the system actor, creating participant, position, sponsor edge, portal account and acceptances in one transaction; staging in `registration_request`, never in `participant`). This section is the user-facing flow.

### 6.1 Steps

| # | Step | Screen / system action | Rules |
|---|---|---|---|
| 1 | Open link `company.com/join/CODE` (or `/r/TOKEN` for offering links) | Next route resolves tenant by host (`tenant_by_host`); validates the code via a public endpoint | Unknown host: uniform 404. Code never selects a tenant (E-ADR-DPS-04). Registration closed in the market: 404 (DPS-1 exit criteria) |
| 2 | Capture | Code stored in a first-party cookie, `SameSite=Lax`, HttpOnly, Secure, signed; distinct from the Strict session cookie | The session cookie is `SameSite=Strict` (apps/api/src/lib/session.ts:50-55), so a cross-site arrival would not carry it; capture needs its own cookie (E-ADR-DPS-18). Only a digest of the visitor id is stored, no raw IP/UA (brief ref module) |
| 3 | Show form (UX-P01) | Single column, code field prefilled and editable, "Referred by <first name>" with a "not them? change code" control | First name per `genealogy.visibility_policy`; no photo, no contact. Invalid/retired/self code: safe message, re-entry, continue without sponsor only if `registration.mode` allows (R1/R3 in gap note) |
| 4 | Fill fields | Full name, e-mail, phone, password, language, T&C acceptances | See 6.2 |
| 5 | Submit | `POST` public registration; answers identically whether or not the e-mail exists (anti-enumeration) | Idempotency-Key on the submit; double-tap safe; shared-store rate limit per IP, e-mail digest, phone digest, code |
| 6 | "Check your e-mail" page | Explains next step, resend with cooldown, change e-mail | No indication whether the address is known |
| 7 | Verify | Link with fragment token -> account becomes active AND the member is signed in automatically using the single-use verification token (no second password entry; PROPOSED, needs a security review of single-use, short-lived, device-bound session issuance); participant, position, sponsor edge, acceptances, member_profile, consent events created once | A duplicate-signal hit leaves the position pending and opens the duplicate case; member can sign in and do onboarding but cannot sell or earn until cleared |
| 8 | First screen | Land on `/portal/start` (onboarding checklist) with the referrer named; a later sign-in by password follows the normal path | No commission, ledger, order or payout row exists after J1 (exit criterion) |

Channel decision (final review, OD-19): the audience is described as WhatsApp/phone-centric, yet e-mail is the only verification channel and phone verification is OFF; the phone/WhatsApp verification path and sender are decided BEFORE DPS-1 design, not left as a later option, and registration cannot open in production before CG-19 (real transport + shared limiter).

Because the real mail transport does not exist yet (sendMail writes `.eml` files, apps/api/src/lib/mailer.ts:18-30 per audit), step 6-7 cannot work for real users until DPS-0's mail adapter ships. Dependency, not a UX choice.

### 6.2 Form specification (mobile first)

| Field | Control | Rules |
|---|---|---|
| Full name | text, `autocomplete="name"` | Stored as `display_name` (participant has display_name only; split into first/last only if payout or counsel needs it, per gap note G4). Bengali script accepted |
| E-mail | `type=email`, `inputmode=email`, `autocomplete=email`, lowercased | Server-validated; no real-time "already registered" hint |
| Phone | `type=tel`, `inputmode=tel`, `autocomplete=tel`; country calling code from market config | Phone verification is OFF until an SMS/WhatsApp provider and consent record exist; later "required before first withdrawal" (gap R12). Normalisation to E.164 is a prerequisite for matching (gap R-CRM-17) |
| Password | `autocomplete=new-password`, show/hide toggle, strength text, no composition rules | Platform minimum is 12 today (apps/api/src/lib/passwords.ts:9 per audit); breached-password check added; length becomes a setting (OD-level decision, 09) |
| Language | segmented control (English / বাংলা) when the market offers both | Anonymous visitors negotiate from Accept-Language; the choice is stored on the registration and becomes the account locale |
| Terms and privacy | two separate unticked checkboxes with links to the current version in the visitor's language | Each recorded as a versioned `agreement_acceptance` with evidence |
| Earnings disclosure | NOT a registration blocker: shown as a link here; the member may open the Share screen before acknowledging, and only the ACT of copying or sending a link is gated on the acknowledgement (the share screen shows the plain reason and a button to read and acknowledge) | Gate = first share link (CG-05; single gate point, `07` s4.5) |
| Marketing messages | separate, unticked, optional, withdrawable; e-mail and SMS/WhatsApp separate | `consent_event`; never bundled with terms |
| Bot protection | honeypot field plus rate limits; challenge provider only if added, which needs a per-route CSP allowance (csp.ts) | Not a required decision for DPS-1 |

Layout: one column, 16 px side gutters (`px-margin-mobile`), 44 px tall inputs at 16 px text (`TOUCH_INPUT_CLASS`, apps/web/src/components/form-field.tsx:8-9), labels above fields, inline errors under fields plus an error summary at the top (existing ErrorSummary), sticky full-width primary button above the on-screen keyboard, no company/market field (market from host; if the host serves several markets, a plain country picker, UNVERIFIED need). Bottom nav hidden on this route (public layout).

### 6.3 Edge cases to design explicitly

| Case | Behaviour |
|---|---|
| Code missing | Per `registration.mode`: `referral_required` -> explain a code is needed and offer typing one; `referral_or_company` -> proceed under the approved house position (OD-23); closed -> 404 |
| E-mail already belongs to staff, a deactivated account or a participant | Same visible outcome as a new e-mail; the real owner receives an "you already have an account" mail; no second participant, no merge (gap R10) |
| Self-referral (code owner = registrant by signals) | Structural block of same-owner sponsor chain (DB trigger, DPS-1) plus duplicate case hold; message does not reveal the match |
| Verification link expired/reused | Safe page with resend; no detail |
| Link opened on a different device than the form was filled on | Verification works anywhere (token), then sign-in |
| Cookie blocked | Code still carried in the URL path; typed code works |
| Language switched mid-form | Field values kept; legal documents shown in the chosen language |

### 6.4 Acceptance (UI part of J1)

Playwright (to be created; none exists today) at 390x844, 360x640 and 768 in en and bn: valid link -> form with prefilled code and referrer name -> submit -> captured verification mail -> verify -> dashboard/onboarding shown; negatives per gap note section 9. Assert zero commission/ledger/order/payout rows (DPS-1 exit criteria).

---

## 7. Onboarding walkthrough (content outline, English + Bengali)

SIMPLIFIED PATH (final review): the guided onboarding is FOUR steps on the critical path (welcome plus agreements = 1+4, disclosure acknowledgement at first share = 5, first share = 8, how you are paid = 9); every other step below is a dismissible CONTEXTUAL TIP shown on first visit of its surface, never a blocking step and never a checklist gate. The 14-row table is the content inventory (and the per-string review burden), not 14 screens in a row.

Mechanism (gap G17-G19): `/portal/start` is a server-rendered checklist, resumable, skippable except compliance acknowledgements; steps and their translations are data (`onboarding_step`, `onboarding_step_translation`, admin-authored text, fixed step kinds, no flow logic: X-14); progress per member (`member_onboarding_progress`, self-scoped). Per-page hints are dismissible banners/tooltips using existing Banner/Drawer/Stepper components. Experience level (beginner / experienced) is self-declared, only changes the order shown, never gates.

Content rules (apply to every string): plain words, short sentences, no jargon (never `payee_payable`, `volume`, `clawback_receivable`); no income examples, "earn up to", testimonials with earnings, or recruitment-first messaging; commission described only by approved policy text; every claim passes the two-person content review and the restricted-terms check (E-ADR-DPS-07 era rules; claim scan is advisory, human approval is the control). Bengali strings below are DRAFT machine-quality titles for layout and key-parity work; legal and policy texts need human translation review (gap R24), and I could not verify them with a native reviewer (UNVERIFIED).

| # | Step id | Kind | Mandatory | Audience | English title | বাংলা শিরোনাম (draft) | Body outline (content owner supplies approved text) | Primary action |
|---|---|---|---|---|---|---|---|---|
| 1 | welcome | info | no | all | Welcome | স্বাগতম | Who the company is, what is sold (digital products and services), how this app is organised in five lines | Next |
| 2 | language | choice | no | all | Choose your language | ভাষা বেছে নিন | Language switch; saved to profile | Save |
| 3 | referrer | info | no | all | Who referred you | আপনাকে কে রেফার করেছেন | Referrer first name; "wrong person? ask for a correction" opens the existing genealogy case entry (G27); no re-parenting | Continue |
| 4 | agreements | acknowledgement | YES (terms, privacy notice) | all | Read and accept the terms | শর্তাবলি পড়ুন ও গ্রহণ করুন | Current member terms and privacy notice per language; evidence recorded | Accept |
| 5 | disclosure | acknowledgement | YES before the act of copying/sending the first share link (CG-05); Share screen reachable before | all | How earnings work, honestly | আয় কীভাবে হয়, সততার সাথে [COUNSEL-REQUIRED: 'আয়' = income; native-reviewed wording before use, 07 CL-8] | Approved earnings disclosure for the market: earnings depend on real sales; no income is guaranteed; not a calculator | Acknowledge |
| 6 | profile | form | no | all | Tell us about you | আপনার সম্পর্কে জানান | Experience level (beginner/experienced), optional contact preferences | Save |
| 7 | what_to_sell | tour | no | all | See what you can sell | আপনি কী বিক্রি করতে পারবেন দেখুন | Marketplace tour: plans, features, demo links; eligibility notes | Open Marketplace |
| 8 | first_share | tour | no | all | Share your first link | আপনার প্রথম লিংক শেয়ার করুন | Share sheet walkthrough: copy, WhatsApp, Facebook, QR; approved message; customer sees price and refund policy | Open Sales Center |
| 9 | how_paid | info | no | all | How you are paid | আপনি কীভাবে পারিশ্রমিক পান [COUNSEL-REQUIRED: 'পারিশ্রমিক' = remuneration/wage, employment connotation; 07 CL-8] | Commission is recorded per sale with a status; a sale becomes payable only after the company's hold and run approval; refunds can reverse a commission. Text comes from the approved commission schedule; no rates or examples in this outline | Next |
| 10 | customers | tour | no | all | Your customers and leads | আপনার গ্রাহক ও সম্ভাব্য গ্রাহক | Customers list, follow-up reminders, pipeline stages; what is private | Open Customers |
| 11 | balance | info | no | all | Earnings and balance | আয় ও ব্যালান্স [COUNSEL-REQUIRED, 07 CL-8] | Available, pending (recorded, awaiting approval, not payable), history; "as of" time | Open Earnings |
| 12 | withdrawing | info | no | all | Getting paid out | টাকা তোলা (উত্তোলন) | How payout requests work in this market (batch or request mode); payout details are collected at first withdrawal, not now; cooling-off and confirmation steps in plain words | Next |
| 13 | learning | tour | no | beginner first | Start learning | শেখা শুরু করুন | Paths for beginner/experienced; free optional training | Open Learning |
| 14 | network | info | no | members who can sponsor, only where market `network.member_view` allows | Your network (optional) | আপনার নেটওয়ার্ক (ঐচ্ছিক) | What a referred member is; that registrations alone earn nothing; counts only beside real sales | Done |

Required elements per step in the data model: `kind`, `audience`, `mandatory`, `sort_order`, per-locale title/body, optional same-origin image reference, `restricted-terms` check status. Missing translation: fall back to `en` with a visible notice and a logged event (gap G21); release gate requires every public and onboarding key in `en` and `bn` (existing key-parity release test mechanism).

Tooltips and hints: one hint per new surface on first visit (share sheet, pipeline "move to stage", balance "as of"), dismissible, stored in member progress; never blocking; never animated for urgency.

Existing members: onboarding is offered once and never forced (brief: existing members never blocked; `agreements.reacceptance_blocks` unset). A grandfathered `member_profile` is created by the back-fill run; the checklist appears under Profile & Settings, with a dashboard banner only for the mandatory acknowledgements that are new.

---

## 8. Dashboard (UX-M01)

### 8.1 Principles

- One screen, server-rendered, no client fan-out; each widget fetched via `GET /v1/me/dashboard` composition (mem module; per-widget failure isolation and as-of labels, brief). A failed widget shows its own error state with retry and never blanks the page; the existing `settle()` pattern does this per section.
- Every money figure shows definition on tap, currency (one block per market currency, never summed across currencies; market currency is frozen once ledger rows exist), and an "as of <time in market zone>" label. The dashboard computes nothing: it displays reads from owner modules, so it cannot disagree with statements (reconciliation test J6).
- Zero is shown as zero (X-02). An undefined metric (for example "active customers" before OD-14 is answered) is omitted with a stated reason, not guessed.
- Window selector (this month / all time as PROPOSED DEFAULT) as a URL query parameter, so the page stays server-rendered.
- Footer line with the approved earnings-disclosure link (text owned by counsel).

### 8.2 Priority order on a 390 px screen

```
+------------------------------------------+
| top bar: company, "Dashboard", bell, you |
+------------------------------------------+
| ATTENTION (only when something needs     |
| doing): accept updated terms | finish    |
| setup | payout on hold | withdrawal      |
| status. Max 3 rows, each one action.     |
+------------------------------------------+
| SHARE: [ Share my link ]  (primary)      |
|   copy | WhatsApp | Facebook | QR (sheet) |
+------------------------------------------+
| EARNINGS & BALANCE (per market currency) |
|  Available   | Lifetime earnings         |
|  Pending: recorded, awaiting approval,   |
|  not payable   (OFF until E-ADR-DPS-07)  |
|  as of 14:05 BDT                         |
+------------------------------------------+
| SALES   [This month v]  count | net      |
| CUSTOMERS  active* | SUBSCRIPTIONS sold* |
|   (*omitted with reason while unset)     |
+------------------------------------------+
| RECENT TRANSACTIONS (5, "See all")       |
|  sale | commission event | refund | payout|
+------------------------------------------+
| NETWORK (only if market allows):         |
|  direct referrals beside real sales      |
+------------------------------------------+
| shortcuts row: Add lead | Marketplace |  |
| Resources | Learning | Request payout    |
+------------------------------------------+
| footer: earnings depend on real sales;   |
| disclosure link                          |
+------------------------------------------+
| bottom nav: Dashboard Market Sales Earn  |
|             More                         |
+------------------------------------------+
```

Why this order: first anything blocking the member (compliance acknowledgement, hold), then the one action that creates revenue (share), then money, then sales, then history. Network is last and optional so the tree/team never becomes the primary dashboard (founder rule). Wide screens: two columns (money + sales left; share + transactions right); same order in reading flow.

### 8.3 Widget register

| Widget | Source module | Available from | Flag / default | Rules |
|---|---|---|---|---|
| Attention strip | reg, lgl, itg, wal | DPS-1 | on | Actions only; no urgency copy or countdown |
| Share | ref | DPS-4 (personal link) | on when member may share | Needs member terms + disclosure accepted (CG-05); link policy per market |
| Earnings (window, lifetime) | wal / comp statements | DPS-5 | on | Equals statement page figures; neutral labels |
| Available balance | wal (derived; no stored balance) | DPS-5 | label "Earnings & Balance" until wording ADR | Definition verbatim from the wallet spec (05); dashboard never computes its own |
| Pending commissions | cmn | DPS-4 | OFF until E-ADR-DPS-07 and counsel | Status + base always; amount only once a run has calculated it; label "recorded, awaiting approval, not payable"; no projection |
| Sales | chk / ord net of refunds | DPS-4 | on | Definition: paid order line attributed to the member, net of refund/cancel/chargeback; held or unpaid excluded (PROPOSED DEFAULT, R1) |
| Active customers | crm / servicing | DPS-4 count | omitted while OD-14 unset | |
| Active subscriptions sold | sub live predicate | DPS-7 | dark until then | Same predicate as recurring commission eligibility |
| Referrals (direct) | gen via net | DPS-1 count | per market | Only beside real sales context; never ranked or sorted by performance |
| Network performance | net | DPS-9 | OFF in restricted markets (E-ADR-DPS-21, CG-03); COUNSEL-REQUIRED for Bangladesh | Realised paid sales, `named_depth` policy, no rank, no growth delta |
| Recent transactions | chk + cmn + wal | DPS-5 | on | One ordering key; cursor list; stacked cards with 3 key fields |
| Shortcuts | mem (from granted nav entries) | DPS-4 | on | Built from nav entries the server grants; no separate registry |

Before DPS-4 (DPS-1 "dashboard shell with existing data only"): identity strip, latest committed statement net and payout state, alerts, module links (existing `PortalHome`), plus the attention strip and onboarding checklist link.

Forbidden on the dashboard (guideline 6.8 retained): projections, earn-up-to, targets, next-rank prompts, streaks, growth percentages, comparisons with other members, leaderboards, countdowns, celebration confetti on first sale (a first sale is shown as a normal list row).

---

## 9. Sales Center (UX-M08..M10)

Purpose: make sharing effortless and show a member their own funnel. It is informational; it creates no commission rows (brief: ref module is money-inert; emits only a `{link|code, position_ref}` hint to `ord`).

### 9.1 Home

1. Primary link card: member's personal link, large "Share" button (opens ShareSheet), "Copy", QR toggle.
2. My links list: label, kind (personal, offering, service, campaign), channel label, status (active, paused, revoked), own counts. Create new (UX-M09).
3. Own funnel for a selected window: visits, leads, registrations, customers, net sales, each with its definition; owner-only; no comparison, no rank, no "top performer" (SC34 refusal). Registration counts appear only beside sales (BR-GRD-01 spirit).
4. Landing pages (DPS-9): list with states draft, pending review, published, suspended.

### 9.2 ShareSheet component (new)

| Aspect | Spec |
|---|---|
| Entry points | Dashboard Share, product page Share, sale detail, Sales Center, resources |
| Options | Copy link (toast), WhatsApp, Facebook, native Web Share where `navigator.share` exists, QR, e-mail. SMS only when a sender exists. The URL schemes for WhatsApp and Facebook are standard but are not in the repo: verify at build (UNVERIFIED) |
| Message | Approved per-offering, per-locale share text from the resource library (admin-owned); the member may add a bounded personal greeting only; claim text is not editable (resources M7) |
| URL | Built server-side from the link row; attribution lives in the URL path because `Referrer-Policy: no-referrer` is global (apps/web/next.config.ts:20) |
| Form | Bottom sheet on phone (focus trap, Escape/back closes, return focus), popover or modal from md |
| Accessibility | Each target a real button/anchor with a text label; QR has adjacent text link and alt text; no icon-only controls except close |
| Disabled states | Not eligible for this offering (training gate or eligibility rule), agreement not accepted, member held, market link policy off: show a plain reason and the way to fix it, never a hidden button |
| Preview risk | SPIKE in DPS-0/1 (final review): prove WhatsApp and Facebook link previews on an `/r/` and `/p/` test page BEFORE building the share UI. Social previews need per-offering Open Graph tags from the published snapshot with a same-origin image; behaviour of share scrapers with the global `noindex` and `no-referrer` is UNVERIFIED and must be tested before committing |

### 9.3 Link creation

Kind picker (personal / offering / service / campaign); `invite` kind appears only if the market's `link_policy` allows it (E-ADR-DPS-05, U7). Optional label (bounded) and channel (whatsapp, facebook, sms, email, qr, other) so a member can compare their own channels. Service links land on the inquiry page (UX-P12); attribution is frozen at quotation acceptance.

### 9.4 Landing pages (DPS-9)

Fixed bounded blocks only: display name, short intro, selected offerings, contact CTA. No free HTML, no images until the media store exists, claim check against restricted terms, draft -> review -> published -> suspended, member consent to display name. The page never shows earnings, ranks or testimonials with earnings.

---

## 10. CRM board (UX-M12, DPS-9)

Scope (E-ADR-DPS-20): member-owned leads for offering sales; fixed 7 stages; platform sends nothing to leads in v1; no scoring, no recruit-prospect type; prospect data controllership OQ-27 is COUNSEL-REQUIRED before any production lead data (OD-18, CG-11).

| Aspect | Spec |
|---|---|
| Stages | New Lead, Contacted, Interested, Proposal Sent, Negotiation, Converted, Lost (DB transition trigger, insert-only stage events) |
| Phone layout | Stage filter as scrollable chips with counts, list below; each card: name, offering interest, stage badge, next follow-up date, last activity. Move via a "Move to stage" menu (a plain list action), not drag and drop |
| lg+ layout | Optional column board for reading; moves still via the same menu (WCAG 2.5.7 drag alternative; the web audit cites a no-drag-required rule) |
| System-only transitions | Converted is set only by the system from a verified paid order match; the menu does not offer it. Proposal Sent is set automatically when a quotation version is sent (manual set allowed). Lost requires a reason from a tenant list; reopen Lost -> New Lead by owner |
| Lead detail | Contact (the member entered it; visible to the owner), interested offerings, notes, activity log (append-only; correction = new row), follow-ups with due date, consent record, linked quotation/order status, source link and channel |
| Follow-ups | Due list in My Customers; in-app reminders on; e-mail follows the notification preference topic; quiet hours and lead times UNSET |
| Contact actions | Deep links (`tel:`, WhatsApp) open outside the app; the platform sends nothing; no bulk import; caps on new leads per day UNSET |
| Duplicates | Adding a contact that another member already holds returns "already known" with no owner disclosure; no auto-transfer |
| Customer view | Existing My Customers list; contact hidden by default and masked when visible; purchase amounts and payment/failure details hidden; subscription status shown as a state class (R-CRM-08, COUNSEL-REQUIRED) |
| Visibility | Upline sees nothing; staff see aggregates; reading rows needs a masked permission and reveal needs step-up and reason |
| Forbidden | Lead scores, "hot lead" AI ranking, cross-member pipeline comparison, per-lead earnings promises |

---

## 11. Network: list and tree (UX-M13, DPS-9)

Rules (E-ADR-DPS-21; gap network_management R-N1..R-N17): list is the primary view; the tree is never the primary dashboard; focus on real sales.

| Aspect | Spec |
|---|---|
| Default view | "Referred members" list, direct level, as today at `/portal/team` (cursor/keyset paging, `ShowMore`), each row: name per visibility policy, status, joined date, activity flag (only when the definition exists), recorded sales context. No contact data (existing `contact_for_personally_sponsored: false`) |
| Levels beyond policy depth | Counts and aggregates only (existing named_depth behaviour: default 1, deeper only by DPO-approved setting); minimum group size before any aggregate is shown (value UNSET, DPO) |
| Sorting and filtering | Sort only by name, joined date, status. Filter by status and active/inactive once defined. No performance sort, rank, percentile, "top" or comparison field anywhere in routes or payloads (contract test required, DPS-9 exit) |
| Tree view | lg+ only, optional outline, lazy per level, one page of children at a time, same endpoint and policy; phones always get list drill-in with breadcrumbs (UI_UX 4.4). This is the exception recorded by E-ADR-DPS-21 |
| Team figures | "Recorded sales, net of refunds, not a projection" and "earned from my team, by level" only where the commission kinds are enabled for the market (team kinds OFF by default; Bangladesh COUNSEL-REQUIRED, CG-03); each with definition and as-of |
| Terminated or erased | Node stays; erased shown as "Former member"; no re-parenting for pay (X-06) |
| Not offered | Growth charts, new-recruit counts as performance, placement/spillover view, member CSV export of other members, customers of a downline member |
| Empty state | "No referred members yet" with a plain description of how referral links work; no recruitment pitch |
| Admin | Staff Network screen (existing genealogy explorer, as-of/known-at) with rollup columns for operations and integrity review; market-scoped permission |

Active/inactive is omitted until the business defines it (OD-14), and the definition must be sales-based, never enrolment-based.

---

## 12. Earnings & Balance, Learning Center, Resource Center

### 12.1 Earnings & Balance (UX-M14..M18)

Labels: "Earnings & Balance" (E-ADR-DPS-06, OD-12). The word "wallet" appears in no non-test web source until the superseding ADR changes the scan in the same commit.

| Block | Content | Rule |
|---|---|---|
| Balance card | Available (payable minus blocked items and open requests), Pending (recorded, awaiting approval, not payable), Lifetime earnings (settled) | Derived reads only; no stored balance; numbers formatted from minor-unit strings by existing helpers; negatives with a minus sign, not danger colour (guideline 6.7) |
| Statements | Existing list/detail/line explanation/dispute | Unchanged URLs |
| Commissions | Per-sale entries: status (pending, approved, paid, reversed, cancelled), base, rule text, reason code, reference | Amount only once calculated; reversal shown as a new row with reason |
| Withdrawals | Status timeline (requested, confirmed, screening, batched, instructed, settled, returned, cancelled, rejected, held) with member-safe descriptions | Cancel allowed before batching |
| History | Postings, adjustments, clawbacks, refund adjustments | Member-safe wording, no ledger codes |
| Receivable | If a refund after payout created a receivable: amount, ageing, "netted against future commission"; never "debt collection" language | Disclosure text from the member terms (E-ADR-DPS-17; recoverability COUNSEL-REQUIRED) |

Request flow (when `withdrawals.mode = request_queue`, which needs the wallet-posture ADR and counsel answers; default is `batch_only`, where the request button is hidden and the page says payouts run in company batches):
1. Review: shows the full withdrawable amount and the pinned destination (masked) past cooling-off. There is NO amount field: requests are for the full payable only (brief; partial lines out of scope).
2. Re-authenticate (step-up, password for portal) and confirm through a second channel; the second channel is blocked in production until real mail/SMS exists.
3. Submit with an Idempotency-Key; the screen shows status and the next step in plain words.
4. If the destination changed inside cooling-off, or the member is held, explain what is blocking and what to do; never expose hold reasons that are integrity-sensitive (wording from itg reason codes, reviewed by compliance).
Payout destination entry stays at the existing payment details screen (re-auth, cooling-off); identity documents are not collected at sign-up (gap G33).

### 12.2 Learning Center (UX-M19, DPS-10)

- Structure: path -> course -> lesson -> quiz -> certificate. Beginner and experienced paths shown first by self-declared level; experienced members can skip ahead.
- Lessons are text-first with downloads; a video is never the only way to complete a lesson. Video: link-out to allow-listed hosts and short same-origin clips within caps; embeds refused by default (CSP has no `frame-src` beyond auth pages; apps/web/src/lib/csp.ts:15-26). Captions or transcript required to publish a video lesson once the setting is set.
- Progress: own only, per lesson and course; no streaks, no percent-of-members, no ranking, no upline view (R-LRN-16). Completion = required lessons done and required quizzes passed on the version in force.
- Quiz: answer keys never in any member response; options shuffled per attempt; pass mark and max attempts per quiz (no default; a quiz without them cannot publish); an honest note that a quiz does not verify identity.
- Certificate: a record that the member completed named content on a date. Not accreditation, licence or professional qualification; no "on-chain" wording (the static site's wording is not honourable: audit). Public verification off unless the holder enables it.
- Gating: only where an offering's eligibility rule says so; training is free to the member and never blocks payout (R-LRN-03/04); gates are not retroactive. UI shows "Complete X to share this offering" with a link, never a lock icon with no explanation.
- Languages: a course publishes for a market only if all lessons and quizzes exist in each offered language, or are marked fallback with a visible notice.

### 12.3 Marketing Resource Center (UX-M20, DPS-10)

- Browse by offering, kind (banner, post, video link, deck, brochure, pricing doc, demo link, script, WhatsApp template, e-mail template) and language. Card: preview thumbnail (same-origin), title, version, "Share/Copy/Download".
- Only approved versions with a scope row are visible (default deny); withdrawn items disappear immediately and members are notified if they used the item. Member cannot upload or edit approved claim text; only a bounded greeting and fixed merge fields (M7).
- Customer-facing text carries the server-appended disclosure and refund-policy reference (M8). No asset may state or imply income. Recruitment-first collateral is not offered (M16).
- File types: PDF, PNG, JPEG only at first; video upload off; caps unset (M12). Admin uploads per offering; author != reviewer.
- Use log per asset for admins; a member sees only their own usage; no ranking.

---

## 13. Marketplace and product page conversion layout

Two audiences see the same offering data with different frames. Both read the published `offering_version` snapshot (never live drafts).

### 13.1 Member marketplace (UX-M03/M04, class M)

- List: search, category chips, kind filter (Product / Service), cards with name, one-line description, "from <price>" per plan and market currency, eligibility badge. Manual order and recency only; no best-seller or top-member ranking (catalog R19).
- Detail (seller view): customer-facing content first (so members see what customers see), then a Seller panel: approved commission policy text for this offering (policy text only, no projections, "R8" visibility setting), sales materials, share button, eligibility requirements and the member's status against them. Seller panel is hidden for customers and on public pages.
- States: not eligible, not available in this market (no price row = not sold), archived (blocks new sales; existing links fall back to the catalogue home without leaking existence).

### 13.2 Product page (customer-facing, UX-P06, class P)

Phone order (390 px), top to bottom:
1. Product name, one-line value statement, kind badge (Product/Service), "Referred by <first name>" strip when a referral is active, language toggle.
2. Primary CTA zone: price from, billing-period segmented control (monthly / quarterly / annual / lifetime / one-time / custom, only what the offering has), "Choose plan" button. A sticky bottom CTA bar repeats the primary action once the first CTA scrolls out; hidden while the keyboard is open.
3. Plan compare: stacked plan cards on phone (name, price, 3-5 key features, "Select"), side-by-side table from md; "most suitable" markers are admin-authored labels, not behavioural. Service plans show scope and delivery model; custom pricing shows "Request a quotation".
4. What you get: feature list (grouped), delivery/access description for products; deliverables and process for services.
5. Demo: link-out button to an allow-listed host (opens in a new tab; no embed; catalog R13).
6. Testimonials: only about product/service use, with consent evidence and compliance approval; never earnings (X-02). Section omitted when none.
7. FAQ: accordion (native `details`/`summary` or a button-controlled region with `aria-expanded`).
8. Policy block directly above the final CTA: refund and cancellation policy (reference resolved before publish; OD-09), renewal and auto-renew terms for subscriptions (CG-12), lifetime/licence terms text, price and tax statement (only from adviser-confirmed rows, OD-25).
9. Service pages: inquiry form (name, contact, project description) instead of immediate buy where the plan is custom.

Copy rules: benefit-first, plain language, no income promises, no urgency/scarcity, no "guaranteed" results claims for services; claim scan advisory plus two-person approval at publish.

### 13.3 Checkout flow (UX-P08/P09; backend in 05)

Discover -> details -> compare -> select -> register/login -> pay -> confirmation -> access -> renewal reminders (founder flow) maps to:

| Step | Screen | Rules |
|---|---|---|
| Select plan | Product page | Client sends ids only; the server freezes the price (brief section 5) |
| Identify | E-mail + one-time code (token page); phone optional. No password or account (E-ADR-DPS-03). If the e-mail matches an existing participant, nothing merges | The "register/login" step is a code check, not account creation; copy must not promise an "account" |
| Review | Frozen price, plan, billing period, renewal terms, refund policy and customer terms (separate unticked acceptance with evidence), typed referral code field (typed code outranks cookie; shown as "Referred by <first name>" for confirmation, SC36) | Self-referral resolves to company attribution (no message about the match). In every case the buyer sees the customer-facing referral and seller-identity disclosure ('referred by an independent member of <company> who may receive a commission; your contract is with <company>', CR-17, COUNSEL-REQUIRED) and the member's consent to be named governs the 'Referred by <first name>' line |
| Pay | Hosted provider session (no card fields in our DOM; no PAN) or manual bank transfer instructions | CSP changes for a gateway are per route only; sandbox adapter refused in production |
| Waiting | Status page reading DB status only: "payment received, confirming" / "awaiting bank confirmation" (manual_bank) / "needs review" | Never shows "success" before verification; needs_review grants no access |
| Confirmation | Receipt, order reference, access link or next steps, tracking token link, support contact | Receipts are not ledger rows |
| Failure | Declined/timeout: same cart, new attempt; double purchase warning if an active equivalent entitlement exists | Duplicate purchase test in DPS-4 |
| After | Renewal reminders by e-mail (offsets UNSET, OD-15); pay-link renewal | SMS/WhatsApp only after sender and consent exist |

Pilot throughput (final review): the pilot path is e-mail + OTP, terms, bank-transfer instructions, evidence upload and two-person staff confirmation, i.e. hours or days before access; there is no instant mobile payment rail. The pilot states a target time from payment to access and gives the customer a way to follow it (status page, plus an e-mail nudge; SMS/WhatsApp only after sender and consent exist). Page weight: every page is dynamically rendered because the root layout awaits `connection()` (`apps/web/src/app/layout.tsx:25`), the existing statement page already misses its 150 KB budget (179.3 KB, BUG-132), and all budgets are UNSET: measure mobile page weight at DPS-1, set per-page-class budgets enforced in CI (R12), and decide how public pages escape the root-layout `connection()` so they can be cached. A 390x844 J1 smoke runs on every PR once it exists; full journeys stay nightly.

Layout flag: checkout and registration routes hide the bottom nav and use a sticky CTA bar (new layout flag, gap D34). Steps use the existing Stepper.

Customer token pages (UX-C01..C05): one page per purpose; single-use hashed tokens; e-mail OTP to see sensitive detail; no commission or member data; cancel and plan-change flows follow the subscription state machine in 05, visible and reversible where the law requires (COUNSEL-REQUIRED).

---

## 14. Mobile-first rules

These extend the existing portal rules (16 px gutters, bottom nav, sticky primary, 44 px targets; DESIGN_IMPLEMENTATION_GUIDELINES.md:279; UI_UX 4.4 WF-06) to new surfaces. Viewports for acceptance: 390x844, 360x640, 768 and 320 reflow (WCAG reflow), per the brief test strategy and the existing visual harness (testing/visual, four viewports incl. 390x844).

| # | Rule |
|---|---|
| M1 | Bottom nav: at most five tabs + More, labels always visible, safe-area padding, `aria-current`, `prefetch={false}`. Hidden on checkout, registration, quiz-in-progress and full-screen sheets |
| M2 | Primary action in the lower half of the screen; one primary per screen; sticky full-width bar for long forms and product pages, offset above the keyboard |
| M3 | Forms: single column, labels above, 16 px text so iOS does not zoom, 44 px high controls, correct `type`/`inputmode`/`autocomplete` (email, tel, numeric, one-time-code as a single pasteable input), inline errors plus summary, no placeholder-only labels, no multi-pane date pickers where a native input works |
| M4 | Numbers: show currency per market, group digits per locale; Bengali numerals vs Latin digits is an open decision (default to the locale's Intl formatting; BDT formatting UNVERIFIED) |
| M5 | Tables become stacked cards with the three most important fields visible and the rest behind a tap (`DataTable stackOnPhone`); trees become list drill-in; boards become stage chips + list |
| M6 | Share: ShareSheet reachable in one tap from dashboard, product page, sale detail; Web Share first when available, with copy as the universal fallback |
| M7 | Bottom sheets for secondary choices (share, move-to-stage, filters) with focus trap and a visible close; modals only for confirmations; never stack overlays |
| M8 | No hover-only information; tooltips are tap-revealed; no drag-only interactions; gestures never the only path |
| M9 | Network resilience: every mutating action idempotent (Idempotency-Key per attempt), visible pending state, safe retry, no double submit on slow connections; pages usable on mobile data: server-rendered, no client fan-out, few client islands, lazy only where the import-graph guard allows |
| M10 | Images and media: same-origin only, explicit width/height to avoid layout shift, thumbnails not originals on lists, no auto-playing video, no external embeds on work screens |
| M11 | Install: a web manifest and icons only; NO service worker caching of authenticated money pages until reviewed (stale financial data risk, gap D32, R16). DEC-12/X-15 promise installability but nothing exists today (per web audit) |
| M12 | Light theme only (`color-scheme: light`); no `dark:` classes |
| M13 | Language switch reachable on every public page; locale persists to the account; effective locale of existing members never changes when `bn` is added |
| M14 | Bengali typography: line height and font size reviewed with the Bengali font; no truncation of long words with CSS ellipsis on critical labels; buttons allow wrapping to two lines; line breaking and conjunct rendering checked in tests (UNVERIFIED how the font renders in the current components) |
| M15 | Session behaviour: idle timeout 30 min and 720 min DB cap exist (per audit); longer mobile sessions are a documented risk decision in iam, not a UI workaround. Money actions always re-auth regardless |
| M16 | Offline: show an honest "no connection" state; never render cached balances as current |

---

## 15. Accessibility

Target: WCAG 2.2 AA as the PROPOSED working target (the repo cites specific criteria such as 2.5.7 and 1.4.10 in its notes but I found no stated conformance level; UNVERIFIED). Existing practice that carries over (DESIGN_IMPLEMENTATION_GUIDELINES.md section 6.9): semantic landmarks, tables with scope/caption, labels for every input, `aria-describedby`/`aria-invalid`, visible focus, contrast pairs as in tokens (4.5:1 tested in styles/theme.test.ts:31-44 per audit), `aria-current`, `aria-busy`, `role=status` toasts, `role=alert` danger banners, 44 px portal targets, skip link first.

New obligations for the new surfaces:

| Area | Requirement |
|---|---|
| Drag and drop | None required: stage move via menu (WCAG 2.5.7); reorder lists (admin) have up/down buttons |
| Status | Colour never the only signal: every StatusBadge has icon plus text; board stage and subscription state use text labels |
| Charts | Each chart has a table twin (existing ChartCard); funnels are tables or labelled bars, never colour-only |
| Plan compare | A real `table` with row/column headers at md+; stacked definition lists on phone; selected plan announced |
| Accordions | Button with `aria-expanded` and `aria-controls`; keyboard operable |
| Share sheet / bottom sheets | Focus trap, Escape and back button close, focus returns to the trigger, labelled dialog |
| QR | Text link beside every QR; alt text names the destination |
| One-time codes | Single input, `inputmode=numeric`, `autocomplete=one-time-code`; resend with visible countdown that is announced politely and is NOT urgency styling |
| Time-limited steps | OTP and payment windows are explained in text; extension or restart is possible |
| Language | `lang` attribute on the page and on mixed-language fragments; `bn` and `en` document pairs |
| Forms | Error summary links to fields; errors in plain words; no error disclosed only by colour |
| Motion | Respect reduced-motion; no animated urgency (guideline) |
| Zoom/reflow | Works at 200% zoom and 320 px with no horizontal page scroll (existing rule) |
| Media | Captions or transcript for video lessons; downloads have text names, file type and size |
| Verification | Add axe checks (none exist today) in Playwright journeys; run the screen-reader pass that is still open (TS-54, per portal audit); manual keyboard pass per new screen |

---

## 16. Consistency with the design system and bundle budget

### 16.1 Reuse and additions

Keep: Tailwind tokens locked to design/stitch/tailwind-theme.json (47 colours, 13 font families, 13 sizes, 11 spacing, 4 radii; MASTER_PROJECT_MEMORY.md:71), light theme, Material Symbols self-hosted, Inter/JetBrains Mono. No new colours, radii, shadows or type sizes (guideline section 9).

Reuse as-is (verified in apps/web/src/components): AppShell, Button, FormField/TouchInput, Modal/StepUpModal, Drawer, DataTable (stackOnPhone, pagination), FiltersBar, Tabs, SegmentedControl, Stepper, Switch, StatusBadge, Banner, ErrorSummary, KpiCard, FigureCard, charts with table twins, Toast, states (empty, error, NotAvailable), FileDropZone, QrCode, SecretText (copy), Avatar, CodeInput.

New components required (each must get a canonical Stitch source or a recorded gap, guideline section 9/10):

| Component | Used by | Stitch source |
|---|---|---|
| BottomSheet (general) | Share, move-to-stage, filters | none today (only the statement sheet exists) |
| ShareSheet | Sales Center, product page, dashboard | none |
| OfferingCard / ProductCard | Marketplace, public catalogue | none |
| PlanCompare (cards + table) | Product page | none |
| Accordion (FAQ) | Product page, onboarding | none |
| Timeline (status history) | Order tracking, withdrawals, subscriptions | none |
| PipelineChips / StageBoard | CRM | none |
| StickyCtaBar | Checkout, product page, registration | adapt ApprovalBar sticky pattern |
| NavGroup (More groups, sidebar variant) | Member shell | adapt staff SidebarNav (sc_01) |
| SchemaForm (admin offering editor) | Admin | none; new capability |
| LocaleSwitch (pre-login) | Public pages | none |
| WidgetShell (title, as-of, definition popover, error state) | Dashboard | adapt KpiCard |

StatusBadge today maps pending, awaiting_approval, approved, paid, held, failed, rejected, expired, active, accepted and others (apps/web/src/components/status-badge.tsx:6-27) but has no trialing, past_due, suspended, cancelled, reversed, refunded, converted, lost, contacted, needs_review (unknown states render neutral). Add them to the one shared registry with tones; do not invent per-screen badges. Existing icon names must exist in the self-hosted Material Symbols font; whether the font file is a subset is UNVERIFIED, so check every new icon name at build.

### 16.2 Bundle and page-weight budget

Facts: the 150 KB transfer budget applies to the statement page only, is not met (179.3 KB script / 185.7 KB CDP per portal audit), is checked by a manual script (apps/web/scripts/statement-budget.mjs:11) and not in CI; CI runs typecheck only today (`.github/workflows/deploy.yml:21-30` per audit; DPS-0 fixes CI). An import-graph guard (`statement-bundle.test.ts`) forbids staff modules and catalogues in scripts reachable from `shell.tsx`, `statement-sheet.tsx` and `download-link.tsx` (per gap note). Every page renders dynamically because the root layout awaits `connection()` (apps/web/src/app/layout.tsx:25 per audit).

Rules (no numbers):
1. Budgets are set per page class (dashboard, list, detail, form, public product page, checkout, learning lesson) AFTER measuring, stored as configuration read by CI (gap R12 `ui.page_budgets_bytes`), then enforced; until measured they are UNSET and a page cannot claim a budget.
2. Server components by default; client islands only for interaction (share, sheet, form validation, pipeline move). New shell code lands inside the guarded import graph, so the grouped More list and sidebar are server-rendered or lazy.
3. Bengali font is a new weight cost: ship a subset limited to needed glyphs, `font-display: swap`, load only for `bn` users, measure before and after (UNVERIFIED size). Do not hot-link fonts.
4. Charts add client weight; dashboard uses totals per window with tables, not heavy time-series, unless measurement shows room.
5. Public pages: images optimised and sized, no third-party scripts, no tag managers (CSP allows only self + nonce).
6. Extend the isolation and bundle tests to every new route class; wire budget script into CI after DPS-0.

Fidelity checks: reuse `testing/visual` (four viewports) for new screens once Stitch files exist; extend to bn.

---

## 17. Admin UX highlights (detail lives in 05/07)

| Need | UX decision |
|---|---|
| Add offerings without a developer | SchemaForm-based editor; plans nested; preflight panel lists each failing precondition (volume row, refund policy, price row, terms, delivery owner, claim hit) with a link to fix; "Publish" disabled until all pass; author != publisher + step-up; archive never deletes |
| Plan-change helper | Policy change screen drafts a plan version; shows effective date at the next period boundary and notice requirement; founder is told plainly that rate changes take effect after notice (shortening notice is COUNSEL-REQUIRED) |
| Two-person actions | Every dual-control screen shows "You did not prepare this", the other person's name and time, totals strip, and a button naming the object and amount (existing critical-approval anatomy, guideline 6.6) |
| Manual bank confirmation | Evidence upload with hash, statement-line match, confirmer != preparer, per-confirmer limit message |
| Withdrawal screening | Queue with stackOnPhone cards; screener != batch approver enforced and explained |
| Reports | Every figure has definition, as-of, live vs committed label; commission expense shown as accrued vs committed, never summed; no field names matching the forbidden list unless narrowed by E-ADR-DPS-07 (rpt/dashboards.test.ts:84 per audit) |
| Rollout flags | Per market, off/staff_only/allowlist/on; a visible kill switch that never affects ledger writes, webhooks, refunds or reversals |

---

## 18. Journey mapping: what the UI must prove (J1-J6)

| Journey | Screens | UI acceptance (Playwright to be added; none exists today per web audit) |
|---|---|---|
| J1 new member via referral link | UX-P01, P03, P04, M02, M01 | Section 6.4; en and bn; 390/360/768 |
| J2 product sale and commission attribution | UX-M03/M04 (seller), P06, P08, P09, C01, M06/M07, M16, A03 | Link -> product page -> checkout -> verified payment -> sale visible to seller with status; commission status shown as recorded; no amount before calculation; refund shows reversal row |
| J3 service quotation to paid sale | UX-P12, A02, C02, P08, D01 | Inquiry -> quote approved -> accepted with OTP -> deposit paid -> milestone accepted -> final payment |
| J4 renewal | UX-C03/C04, M11, A04 | Fake-clock renewal paid -> one order -> recurring entry; unpaid -> dunning states shown to customer; cancel at period end |
| J5 network management | UX-M13, M12, M01 widgets | Lists sales-centred; hidden levels as counts; no rank field in any payload (contract test); outline only at lg+ |
| J6 financial | UX-M14..M18, A06 | Balance equals postings at every step; request -> screening -> batch -> settle/return reflected in member statuses |

Also required in UI tests: unauthorised access (member on staff route, member on another member's id: 404, customer token misuse), mobile viewports, payment failure screens, duplicate purchase, cancellation, key parity en/bn, axe, budgets.

---

## 19. Risks specific to this area

| Risk | Mitigation |
|---|---|
| Tests encode the old posture and block legitimate wording ("project" in "project management", "rank", "target", "wallet") | Scoped allow-lists with an independent reviewer, approved before the first UI increment (E-ADR-DPS-07); never delete the tests |
| Join/share links read as a recruiting funnel (X-17) and Bangladesh exposure (X-20, AQ-BD-01..04, COUNSEL-REQUIRED) | Registration closed by default; invite links OFF per market; network and team widgets OFF in restricted markets; copy never mentions team building or income |
| Static site and app share the host: `site/Caddyfile` routes `network.phoyev.com` to a static file server (handle @network block), so `/join/` currently serves the static lead form, and deploy/README.md's Caddy snippet is stale vs site/Caddyfile (per audit) | DPS-1 routing fix is a prerequisite for UX-P01 and for share previews; decide URL ownership of `/join/*` and `/r/*` before design handoff |
| Legacy site publishes claims (estimator, projected rank, rates, testimonials) that the new pages must not inherit | Founder takedown (OD-24) before any member-facing launch; page copy only from approved content |
| Dashboard fan-out slows the page and contends on the tenant audit lock if actions are audited per click (brief module notes; 0003:56) | Per-widget isolation, measure before caching, no per-click audit rows |
| No Stitch designs for most new screens | Section 20 batches; fallback rule 9 of the guidelines for gaps. The DESIGN TRACK is now in the roadmap (`08` s1.5): Batch A approval is a DPS-1 exit criterion, Batch B for DPS-2/4, Batch C for DPS-5; OD-X6 and the U1 scoping ADR are DPS-1 start items; the guideline amendment (build from the catalogue) is decided in DPS-0 so the first UI increment cannot stall |
| Bengali and hosting of fonts increase weight and may break layouts built with Latin metrics | Early bn visual pass; font subset; test wrapping |
| Public pages need per-route CSP, caching and robots while the app is `noindex` and dynamic-only; the customer is never told that the referrer may earn a commission (customer-facing referral and seller-identity disclosure, CR-17, COUNSEL-REQUIRED; referred-by first name needs the member's consent to be named) | Public route group with its own headers (E-ADR-DPS-18); SEO indexability only when flagged |

---

## 20. What the Stitch-driven process means for new screens

Current rules (verified): Google Stitch designs in `design/stitch/` are the frontend source of truth (founder, 2026-11-12; MASTER_PROJECT_MEMORY.md:64); product rules and the refusal list win over drawings; Stitch markup is the visual source and is not to be redesigned where a file exists; screens without a Stitch design may only be built from the catalogue with no new visual language, and any missing component is added to the catalogue with a canonical source in the same change (DESIGN_IMPLEMENTATION_GUIDELINES.md:9-12, 360-369). 47 product screens exist (SC-01..SC-47); the new vision adds roughly 40 screens and about a dozen components with no drawing (sections 5 and 16).

Consequences:
1. New screens are not blocked on code but on design: either designs are produced, or the founder accepts building from the catalogue (U8). I recommend producing designs for the highest-impact customer- and member-facing surfaces and using the catalogue fallback for admin screens.
2. Designs are produced in batches ordered by increment so design never blocks the critical path:
   - Batch A (before DPS-1 build): `/join` registration, e-mail verification states, onboarding checklist and hints, grouped member nav (bottom More, sidebar lg+), dashboard shell, agreements centre, language switch.
   - Batch B (before DPS-2/DPS-4): marketplace list/detail, product page, plan compare, checkout and status/return, receipt/tracking, My Sales and sale detail, ShareSheet, Sales Center home, Earnings & Balance overview and commissions.
   - Batch C (before DPS-5): withdrawal request and status, history, receivable.
   - Batch D (dark increments DPS-7..11): subscriptions (customer page), quotation page, CRM board, network list and outline, learning, resources, admin commerce screens, reports.
3. Each screen brief handed to the design tool must include: persona, route, data fields and their API source, every state (loading, empty, zero, error, partial failure, closed/ineligible), mobile and desktop, en and bn text length expectations, and the forbidden-content list (guideline 6.8 plus the vision's no-guaranteed-income rule). Stitch drawings are known to carry must-not-implement content (for example legal-conclusion badges, projections: guideline 6.8, STITCH_DESIGN_INVENTORY.md), so each batch gets a "must-not-implement" review before implementation.
4. Import step per batch: files into `design/stitch/` with the same token set (all existing files share one Tailwind config; any difference is formatting only), add rows to `engineering/STITCH_DESIGN_INVENTORY.md` and `DESIGN_COVERAGE_AND_GAP_REPORT.md`, add components to the guideline section 8 catalogue with canonical source, then implement. How the 2026-11-12 batches were generated is not recorded in the files I read (UNVERIFIED), so the generation procedure itself needs to be written down by whoever runs it.
5. Definition of done per screen follows guideline section 10 plus: four-viewport visual check, en and bn parity, axe pass, budget check (once set), isolation cases for any new route, and the Impeccable audit round used in earlier increments (MASTER_PROJECT_MEMORY.md:78).
6. Process hazard: Stitch is Latin-first; Bengali layouts must be reviewed on rendered pages, not accepted from drawings.
7. Imagery and "conversion" layout on public pages are the part of the system the existing guideline forbids for work screens only; the scoping ADR (U1) must say explicitly that classes P and M may carry product imagery so the design batches are not rejected later at review.
8. Designers must not introduce a customer account shell or "Wallet" labelling; both are gated by ADRs (E-ADR-DPS-03, -06).

---

## 21. Dependencies and sequencing (UX view; roadmap detail in 08)

1. DPS-0 (no member-facing UI): wording-test narrowing ADR approved (E-ADR-DPS-07) at G0; tranche 0-rest delivers `tenant_by_host`, flags and features map, server-grouped nav with `section`/`group`, real mail adapter, CI with Playwright skeleton at 390x844, axe, key-parity and budget script wiring just before DPS-1's first new table; Stitch Batch A designs run in parallel and are an exit criterion of DPS-1 (`08` s1.5 design track).
2. DPS-1: `/join`, registration, verification, onboarding, member nav v2 (flagged), bn catalogue + font subset, dashboard shell.
3. DPS-2: marketplace and offering pages; public catalogue behind flag; media store. Design batch B must exist.
4. DPS-3: disclosure and agreement documents published; claims control in content authoring flows.
5. DPS-4 (G1): checkout, product page conversion layout, My Sales, ShareSheet, derived earnings summary; manual_bank pending states.
6. DPS-5/6: Earnings & Balance, withdrawals (batch_only default), pilot hardening (G2 needs founder approval, CG-15).
7. DPS-7..DPS-11: dark; each ships only with its own journey UI tests.

---

## 22. Open questions to register in 09 (no IDs assigned here)

- Which five items occupy the bottom bar (U5); where Rank lives (U6).
- Does the business accept the design scope split in section 3 (U1), and who produces designs (U8)?
- Bengali numerals vs Latin digits; default language for the first market (OQ-UX-8 in the gap note).
- Is 150 KB (or any figure) a real requirement per page class (U9)?
- PWA: manifest only, with no offline money pages (M11): accepted?
- Existing OD items that gate UX: OD-12 (word "wallet"), OD-14 (active definitions), OD-18 (CRM/prospect data), OD-19 (mail/SMS transport), OD-23 (registration mode, training gates, company position), OD-24 (legacy claims takedown), OD-25 (tax display), OD-09 (refund policy), OD-15 (renewal reminders).
- Counsel items touching UX copy and flows: Bangladesh network/team widgets and Bengali claims (AQ-BD-01..04); cookie/consent notices for visitor tracking; phone verification and SMS/WhatsApp sender rules; auto-renew and cancel duties (CG-12); certificate wording; prospect data (CG-11).

## 23. Evidence index (files read for this document)

design/00_DESIGN_BRIEF.md; gap/member_dashboard_ux.md, registration_onboarding.md, sales_center.md, member_crm.md, network_management.md, training_center.md, resource_center.md, catalog.md, wallet_withdrawals.md (headers, classification and rules sections); apps/api/src/modules/iam/me-routes.ts (lines 20-130); apps/web/src/features/portal/shell.tsx (40-145), more.tsx, home.tsx, team.tsx, rank.tsx (headers); apps/web/src/components/status-badge.tsx, form-field.tsx, icon.tsx; apps/web/src/app/fonts.ts, layout.tsx (metadata), lib/csp.ts, refused-content.test.ts; apps/web/src/features/portal/i18n/index.ts; apps/api/src/lib/session.ts (cookie flags); apps/web/next.config.ts (Referrer-Policy); site/Caddyfile; engineering/DESIGN_IMPLEMENTATION_GUIDELINES.md (sections 1, 2, 6.6-6.9, 7, 8, 9); engineering/context/UI_UX.md (section 4.4-4.7); engineering/MASTER_PROJECT_MEMORY.md (Stitch section). Items marked "per audit" rely on audit/web_ui_system.md and audit/portal_notifications.md without a fresh code read.
