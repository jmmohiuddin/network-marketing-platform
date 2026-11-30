# 05 UX and information architecture for the Digital Network Product & Services ecosystem

Date: 2026-11-30. Branch: claude/great-maxwell-qfh04p. Status: Draft for founder review. Requirements source: `engineering/transformation/MASTER_PROMPT.md` (cited as §n). Architecture source: `engineering/transformation/04_ARCHITECTURE_AND_DATA_MODEL.md` (chosen "Option S"; cited as 04 §n). Evidence base: `engineering/transformation/audit/01..12` (cited as "audit NN").

**Purpose.** This document specifies how the transformed product looks and behaves for the people who use it: public visitors and customers, members (independent distributors) and the company's staff. It reconciles the master prompt's navigation and dashboard wishes (§5, §6, §8, §9, §10, §11, §14) with the apps that exist today (`apps/web` route groups `(staff)`, `(portal)`, `(card)`, `(card-wide)`, `(vendor)`), the Stitch design system tokens and components, the hard rules the repo already enforces by tests (BR-HON-01, no "wallet", no income claims), and the data and API surface chosen in 04. It lists every new screen with route, realm, permission, data source and phone behaviour, gives text wireframes for the eight key screens, and states the mobile, accessibility, performance, Bengali and copy rules the build must meet. Where the founder's wishes collide with a hard rule it states the conflict and a proposed resolution; the binding decision is recorded in `07_OPEN_DECISIONS_AND_CONFLICTS.md`. It does not generate images and it changes no code.

Conventions
- "PROPOSED DEFAULT (configurable)" = a design or business proposal that ships as data or a tenant setting, never as a value in code (X-11, DEC-14). "NEEDS COUNSEL" = a legal or regulatory point not established by a repo document. "UNVERIFIED" = I could not confirm it in the repo. All repo legal content is screening grade (04 §18).
- "Exists" = built, with a route in `apps/web/src` today per audit 09/04 (SC-23, 36, 40, 45, 47 have a Stitch drawing and no route: audit 09 §2.8). "Revised" = exists, content changes. "New" = no route today.
- Reference notation: **§n** always means a section of `MASTER_PROMPT.md` (the founder's brief); "section n" or "n.m" means this document; "04 §n" means 04. Gap ids in this document are **UX-G-n** (earlier drafts and 06/07 cite them as "05 G-n"; read those as UX-G-n; they are unrelated to the G1..G15 series of 02).
- Breakpoint key: `bp.*` = UI_UX token names (`bp.xs` 360-599, `bp.sm` 600-1023, `bp.md` 1024-1279, `bp.lg` 1280-1439; `engineering/context/UI_UX.md` lines 148-151). Tailwind classes in code use the Tailwind defaults because `apps/web/tailwind.config.ts` defines no `screens`: `sm:` 640, `md:` 768, `lg:` 1024, `xl:` 1280 (`features/portal/shell.tsx` uses `md:hidden`, `sm:max-w-[600px]`, `lg:`). In this document "md+" means >= 1024 (bp.md, Tailwind `lg:`) unless "Tailwind `md:`" (768) is written; the member bottom bar switches at Tailwind `md:` (768).
- Screen ids continue the repo inventory: SC-01..SC-47 have Stitch drawings and all are built except SC-23, 36, 40, 45, 47 (`engineering/STITCH_DESIGN_INVENTORY.md`, `engineering/context/UI_UX.md` §5, audit 09 §2.8). New screens start at **SC-48** and run to SC-104 with every id assigned (57 new ids; SC-77 is the customer quote page, 7.14). No Stitch drawing exists for any new screen (audit 09 §2.8), so `engineering/DESIGN_IMPLEMENTATION_GUIDELINES.md` §9 ("screens without a Stitch design") governs: build from the catalogue components and tokens, then record a design note.
- Sibling documents (cross-referenced by file name, not duplicated): `01_PLATFORM_AUDIT.md`, `02_GAP_ANALYSIS_AND_REQUIREMENT_COVERAGE.md`, `03_BUSINESS_MODEL_COMMISSIONS_AND_COMPLIANCE.md`, `04_ARCHITECTURE_AND_DATA_MODEL.md`, `05_UX_AND_INFORMATION_ARCHITECTURE.md` (this file), `06_ROADMAP_TEST_STRATEGY_AND_ROLLOUT.md`, `07_OPEN_DECISIONS_AND_CONFLICTS.md`.
- Note on evidence: there is no usability evidence for any persona or flow in this repo (OQ-21, O-02, audit 09 risk 15). Every persona, task ranking and "extremely easy to join" claim below is a hypothesis to test in the T3/T4 browser rounds, not a finding.

Contents: 1 Design position · 2 Constraints · 3 Personas and top tasks · 4 Information architecture (shells, member nav, admin nav, public site map, route stability, glossary) · 5 Design system (tokens, components, state tones) · 6 Screen inventory SC-48..SC-104 (6.5 scope traceability) · 7 Wireframes (7.1 public offering page, 7.2 registration, 7.3 onboarding, 7.4 member dashboard, 7.5 sales center, 7.6 CRM pipeline, 7.7 earnings page, 7.8 admin offering editor, 7.9 learning, 7.10 resources, 7.11 member landing page, 7.12 manual payment, 7.13 links and funnel, 7.14 customer quote page) · 8 Mobile-first rules · 9 Onboarding script structure · 10 Network view · 11 Dashboard metrics versus BR-HON-01 · 12 Accessibility · 13 Performance budgets · 14 Bengali localisation · 15 Copy and claims rules · 16 Journeys to screens · 17 Gaps, decisions, risks, unverified items · 18 Revision of 2026-11-30: dispositions and edits owed.

---

## 1. Design position in twelve lines

1. One member app, not two: the existing portal (`app/(portal)/portal/*`, `PortalShell`) is the member app. It already is phone-first, server-rendered, bilingual (en/de), has a bottom bar below 768 px and a skip link (audit 09 §2.2). Navigation, home, sales, customers, earnings change; the shell, auth, MFA/step-up, notifications and privacy self-service stay.
2. One admin app: the existing staff app. New admin work is catalogue, sales, payments, subscriptions, content and analytics entries added through the server-driven navigation (`TENANT_NAVIGATION`, `apps/api/src/modules/iam/me-routes.ts:22`), not a second admin.
3. One new surface: a public, indexable, statically cached `(public)` route group for visitors and customers (04 §11.1). It has no session, no bottom bar and its own root layout. It reuses tokens and primitives only.
4. The member's day is "share, follow up, get paid". The bottom bar becomes **Home, Sell, Customers, Earnings, More** (04 §8). Network, Rank, Learn, Resources and Leads sit in More and in contextual links. The master's nine entries (§14) are all reachable; only five can be in a bar (UI_UX §4.4, C-11).
5. No "wallet" anywhere (word fails the build, `apps/web/src/refused-content.test.ts`). The money screen is "Earnings & payouts", fed by `GET /v1/me/earnings` (04 §8).
6. Statuses (Pending, Approved, Paid, Reversed, Cancelled) are always the derived `commission_status_v` (04 §5.2) shown as the existing `StatusBadge` (colour + icon + label). Approved and Paid are never real time and the UI says so in plain words.
7. "Pending commission" amounts are off by default and enforced by RLS in the database (04 §4.5, `commerce.member_pending_display`). The home shows a count of sales waiting for period close, not an amount.
8. Network = list first. Tree is a secondary view on tablet and desktop, never the home, never on a phone as a drawn tree (UI_UX §4.4). No per-person performance, no growth deltas, no totals of the network (existing code comment, `features/portal/team.tsx:24`).
9. Public pages sell products to customers. They carry no commission figures and no income claims, and do not present recruiting as a source of revenue (§15, X-01, X-21, 04 §11.1).
10. Every new string goes through a message catalogue from the first commit (public, portal) so Bengali is a translation job and not a refactor (section 14). Offering content needs a locale dimension that 04 does not yet have (gap UX-G-1).
11. Performance: portal pages stay server-rendered; no new client library on a member page without a budget check; the 150 KB figure (NFR-PERF-06, defined for the statement page) is applied to new portal pages as a PROPOSED DEFAULT (configurable), but BUG-132 already fails it on the statement page (179.3 KB) and D-07 decides how (section 13).
12. Copy is checked by the repo's own scanners (`wallet`, TS-53 words, i18n "certificate"); deliberate changes to those tests need a recorded decision (E-ADR-16).

### 1.1 Master §14 principles: mechanism and check

All thresholds are PROPOSED DEFAULT (configurable) test criteria for the browser rounds, never product copy. None is measured today.

| §14 principle | Mechanism in this design | Section | Check (task, threshold) |
|---|---|---|---|
| Minimal cognitive load | one primary action per view; at most 7 cards then "Show more" (`SHOW_FIRST = 7`, `features/portal/blocks.tsx:29`); Home block budget (7.4); onboarding one idea per screen, at most 3 short sentences | 7.3, 7.4, 8.2 | Home: at most 6 blocks above "Show more", at most 1 filled button; onboarding text averages 15 words per sentence or fewer (count by script) |
| Clear navigation | five-item server-driven bar, More in two groups, admin sidebar groups, routes never move | 4 | a tester finds Earnings, Customers and Share from Home in at most 2 taps |
| Consistent design system | tokens and components reused; new components only where no existing one does the job | 5 | no new colour token; theme test passes |
| Simple dashboards | server-rendered tiles with definitions (i); no charts for members | 7.4, 11 | each tile has a definition reachable by tap |
| Understandable finance | five statuses with one-line reason; plain glossary; "Why it is not paid yet" | 4.6, 7.7 | tester states in own words why a sale is not yet paid (5 of 5 testers, PROPOSED) |
| Clear CTAs | one filled primary per view; label names the action; sticky bottom bar on public pages | 7, 8.1 | review checklist |
| Responsive | 360 first, reflow at 320, cards replace tables | 8 | TS-55 viewport matrix |
| Accessible typography | 16 px portal body, 44 px targets, WCAG 2.2 AA | 12 | scripted pass plus manual keyboard and screen-reader pass |
| Consistent colours and spacing | `design/stitch/tailwind-theme.json` tokens, 16 px phone gutter | 5.1 | `theme.test.ts` |
| Reusable components | catalogue rule (5.2), `BottomSheet` and `CopyButton` extracted | 5.2 | review |
| "Modern digital platform, not a traditional MLM site" (§14) | public group sells products to customers with no income or recruiting language; no network words in sign-up or onboarding except the conditional network step; ledger-integrity look kept | 4.4, 7.1, 15 | a first-time visitor to SC-48 or SC-50 can say what the company sells and who sells it after one scroll (5 of 5 testers, PROPOSED); public copy scan passes |

Brand and visual direction (public group and onboarding only): reuse the Stitch tokens (Inter, `primary #003883`, tertiary green), a hero of one heading, one sentence, one primary button and one same-origin product image (R4 exception, UX-D-02); no photographs of people or money. Member work screens keep the existing "ledger integrity" look (R4). The final brand (logo, name, accent) is blocked on OQ-23 / 04 D-05 / 07 D-T-03; until then pages take the tenant name and logo from storefront settings (SC-103) and show the name only.

---

## 2. Constraints that shape every screen

Rules already enforced in the repo, what they do to the new product, and the proposed handling. X-13, X-16/DEC-13 and DEC-01/06 are reversed by 04 D-01 (04 §14); D-03..D-05 are related exceptions (nav label and X-03, optional pending-amount display, imagery and brand; D-02 is the migration range). D-01 is assumed granted for the screens below; none of them may be built before D-01 is recorded.

| # | Rule (source) | Enforcement | Effect on new UX | Proposed handling |
|---|---|---|---|---|
| R1 | BR-HON-01 / X-01: no income projection, potential-earnings calculator, recruit leaderboard, "earn up to", targets, streaks, next-rank prompts (`engineering/context/UI_UX.md` §0) | TS-53 regex on SC-37/18/19/20/21 and on **every** portal catalogue entry: `/project\|potential\|could earn\|estimate\|target\|streak\|leaderboard\|rank(ed)? among\|wallet/i` (`apps/web/src/features/portal/team-rank.test.tsx:160-186`); `rpt/dashboards.test.ts:84,220` regex `projection\|potential\|estimate\|target\|rank\|leader` on dashboard fields | Member dashboard, network, learning, pipeline copy; admin analytics field names (no field containing `rank` or `leader`) | Section 11 (metric by metric), section 15 (word list) |
| R2 | X-02 / BR-HON-02: earnings shown only from real payouts and committed data; disclosure link when one is published | UI_UX §0 "portal shows committed data only"; SC-40 pending (no route) | "Pending commission" tile, "total earnings" | Default: statuses and counts only, amounts when committed; disclosure link slot on every earnings surface; SC-40 built in T4 |
| R3 | X-03 / DEC-03: no wallet, stored value, top-up, transfer | `refused-content.test.ts` (non-test `.ts/.tsx/.css` under `apps/web/src`) | Nav label, route names, type names, comments | "Earnings & payouts"; route `/portal/earnings`; never the word, even in a code comment |
| R4 | UI_UX §0: no imagery, gradients or illustrations on work screens; no urgency styling, countdowns, celebration; one primary action per view; negative amounts in primary text colour with a minus | Convention + Impeccable/browser rounds; not a unit test | Marketplace needs images; onboarding wants illustrations (§5B) | Scoped exception for the public group and the first-run onboarding only (D-05, extended): same-origin images or inline SVG, no photos of people or money, no countdowns, no scarcity (policy of commits `8a55d7d`, `b2931ad`, audit 10 §3.4). Member work screens stay imagery-free except one line icon in empty states |
| R5 | Navigation: items the user cannot use are absent, not disabled; server generates nav; a control without an API route is not rendered (UI_UX §0, guidelines §6.4) | `navigationFor()`, `portalNavigation()`; `i18n.test.ts` fails if an API portal nav key has no `nav.<key>` catalogue words | Every new nav entry needs permission, catalogue key, icon key | Section 4.2/4.3 lists them; ship screen and API together; no "coming soon" |
| R6 | `connection()` in the root layout makes every route dynamic; root metadata `robots: noindex`; CSP `img-src 'self' blob: data:`, `connect-src 'self'`, no `frame-src`/`media-src`; `X-Frame-Options: DENY` (audit 09 §9 items 2-3; 04 V13) | `apps/web/src/app/layout.tsx`, `lib/csp.ts`, `proxy.ts`, `lib/csp.test.ts` | Public pages need static/ISR, indexable, product imagery, outbound demo links | `(public)` group with its own root layout (04 §11.1); images same-origin; demo = outbound link, never an embed; payment = hosted redirect; CSP unchanged for portal/staff |
| R7 | Portal catalogue is the only i18n mechanism; `SUPPORTED_LOCALES = ['en','de']` mirrored in `apps/api/src/lib/locale.ts:8` and `apps/web/src/features/portal/i18n/index.ts:8`, equality tested; staff/vendor/card pages are English only with inline strings | `i18n.test.ts` release check (every `en` key in `de`, same placeholders) | Bengali, public catalogue, new portal strings | Section 14 |
| R8 | Tenant never from the client (X-08/BR-SEC-04); public routes resolve it from Host (`tenant_by_host`, 04 §4.6, §11.2) | design + DEFINER | Public page cannot show "choose your company"; unknown host = generic 404 | Single-company host model; staff sign-in keeps `?tenant=<slug>` |
| R9 | Portal accounts need `can_earn`; no customer realm; customers are credential-less participants (04 §3.1, V17) | `iam/portal-accounts.ts:71-77` | No customer dashboard, no customer login screen | Customer touchpoints = checkout, token order page SC-54, emails |
| R10 | Preparer never approves own object (X-23); money/commerce write permissions in `SUPPORT_EXCLUDED_PERMISSIONS` | `decideWithSod`; `support/sessions.ts:19-38` | Publish, price, policy, refund, manual payment, flag decisions | Reuse `ApprovalBar`/`RequestCard`; the editor says who must approve; no self-approve control rendered |
| R11 | Open bugs touching UX: BUG-132 (portal budget, open); BUG-142 (German mail says "Bescheinigung", conflicts with the i18n certificate scan, open); BUG-141 (duplicate bank-detail mail plus the German "von keinem" literal, open, mail copy only). BUG-028 (focus after dialog): `BUG_REGISTER.md` says "Verified fixed in browser B1 round 1 (2026-11-17)" although audit 09 §4 still lists it open; the fix pattern is `useFocusAfterAction` (`features/integrations/ui.tsx:27`, BUG-057). BUG-131 is a staff run-review bug (SC-02 Withheld row) unrelated to this document | `engineering/BUG_REGISTER.md` | New pages inherit shell focus and budget behaviour | Close BUG-132 decision (D-07) before T4 ships member pages; reuse `useFocusAfterAction` for the share sheet |
| R12 | Brand undecided (OQ-23); tenant branding limited to logo, display name, one accent for portal/statements/mail (UI_UX §1.4) | convention | Public header/footer need a logo and name | Brand decision first (D-05); public pages use tenant branding rules; staff show name only |

### 2.1 Build versus integrate (audit 11 CF-10..CF-13)

Audit 11 resolves four of the brief's modules as "integrate or stay minimal", and the screens below build them natively. Each depends on 04 D-01 (founder amendment reversing X-13 and X-16/DEC-13). If D-01 is refused for a row, the "fallback" column is the design.

| Audit 11 row | Audit's option | What this document builds | Decision it depends on | Fallback if refused |
|---|---|---|---|---|
| CF-10 learning (§10: video, quizzes, certificates, paths); HARD (X-13 "No native LMS", PD-03 #17) | integrate an external LMS by link-out or SSO; store only completion facts | native text-first courses, lessons, progress, optional quiz (SC-73, 74, 102, 7.9) on 04 `lrn` tables | D-01, UX-D-17 | SC-73 lists outbound LMS links; completion facts only |
| CF-11 resources (§11); HARD (SEQ for the approved-claims catalogue, FR-CPL-011) | asset library with admin-approved claims only, scripts pass the honesty scan | SC-75, 76, 101 library with kinds, approval and claims scan (7.10) | D-01, `resource.approve` | none; SC-62 shows only the neutral share text |
| CF-12 CRM (§8, §6 lead tracking); HARD/SEQ (FR-CRM-003 V1/Could, OQ-27 counsel, BR-DAT-08) | start from private contacts and reminders; stages only after X-13 is amended; no lead scoring | SC-67, 68 pipeline with the closed stage list (7.6) | D-01, counsel OQ-27 | private contact list with reminders and notes, no stages |
| CF-13 links and landing (§5A, §6); CONDITIONAL (X-16 two public pages only) | attribution plumbing exists; link generation and a public join page are new public surfaces needing the amendment | SC-48..59 public group, SC-56 `/r`, SC-57/58 `/join`, `/m/<code>` landing (7.11) | D-01 (X-16/DEC-13), counsel | links and attribution only on the external store pilot (04 D-09a) |

Video: stays an outbound https link (R6: CSP has no `media-src` or `frame-src`; 02 G16 records the same constraint; where promo and lesson video is hosted is 07 D-T-35, OPEN). A per-route `media-src` for SC-74 would need a CSP change and a recorded decision; it is not proposed here.

---

## 3. Personas and top tasks

All personas are hypotheses (see conventions). Each task lists the screen that serves it and the success signal that a browser round can check. "Target" here means a test criterion in this document only; it never appears in product copy (R1).

| Persona | Who | Device and context | Top tasks (ordered) | Screens | Check in browser round |
|---|---|---|---|---|---|
| P1 Visitor / prospect customer | Arrived from a member's WhatsApp or Facebook link; may be a small business owner or a school administrator | Phone, mobile data, language per market (UX-D-07), little patience | 1 Understand what the product is and costs. 2 Compare plans. 3 Buy or ask for a quote. 4 Know what happens after paying. | SC-50, 51, 52, 53, 55, 54 | Finds price and billing terms without scrolling past the second screen; completes sandbox purchase in one session |
| P2 Customer (buyer) | Has paid; no account (R9) | Email on phone | 1 See order and access instructions. 2 Cancel or ask for a refund. 3 Know the renewal date. | SC-54, emails | Opens SC-54 from email; cancel request reaches staff |
| P3 New member (beginner) | Joined from an invitation link; first selling attempt; limited tech skill; may not know direct-selling vocabulary | Phone, language per market (UX-D-07; Bangla/English is a hypothesis for a Bangladesh launch) | 1 Join in minutes. 2 Understand business and how earning works, in plain words. 3 Pick one offering. 4 Share one link. | SC-57, 58, 60, 37, 61, 62, 63 | New member creates and shares a first link within one session (3.1); no network-structure words on sign-up or on onboarding steps other than the conditional network step (scope in 4.6; §5A itself says only "no network-structure jargon at sign-up") |
| P4 Active seller | Shares weekly; has customers | Phone first, desktop sometimes | 1 See what sold and whether it was credited. 2 See which customers have an active subscription. 3 Follow up. 4 Share again. 5 Ask for payout. | SC-37, 65, 66, 21, 67, 63, 70, 72 | Finds status and reason of any sale in two taps; knows why an amount is not yet payable |
| P5 Team builder (sponsor with a downline) | Introduced other members | Phone and tablet | 1 See who joined through them (as policy allows). 2 Help them start. 3 Understand team-based pay lines on the statement. | SC-20, 69, 18, 62 | Network list opens in one tap from More; no per-person performance anywhere (R1) |
| P6 Catalogue manager (staff) | Adds and changes offerings, plans, policy | Desktop | 1 Create an offering without a developer (§3). 2 Set plans and prices. 3 Choose the commission family and eligibility. 4 Submit for approval. 5 Retire an offering. | SC-78..83 | Draft to submitted in one sitting; sees who must approve and why publish is blocked |
| P7 Finance approver (staff) | Approves price/policy, refunds, manual payments, payouts | Desktop, sometimes phone | 1 Decide queued approvals. 2 Reconcile commissions to committed runs. 3 Handle payout requests. | SC-82, 86, 87, 89, 90, 98, SC-02/03 (exist) | Approval decisions possible on a 390 px screen for the five approval types (section 8.5) |
| P8 Sales operations / support (staff) | Handles customers, subscriptions, inquiries, quotes | Desktop | 1 Find a sale or customer. 2 Cancel/change a subscription. 3 Answer an inquiry. 4 Turn it into a quote and assign delivery. | SC-84, 91, 92, 93, 94, 95, 96 | Finds a customer's sale from an email address in one search |
| P9 Executive / founder (staff) | Watches the business | Desktop and phone | 1 Revenue, MRR/ARR, refunds, commission expense. 2 Compliance signals. | SC-35 (exists), SC-100 | Figures show definitions (i) and never a per-member ranking |
| P10 Platform operator (vendor realm) | Provisions tenant, registers company host | Desktop | Register `tenant_domain` through OPS flow | SC-104 | Needs second person; no tenant business data visible |

### 3.1 Check definitions

Every check names the task, start screen, success condition and a threshold. All thresholds are PROPOSED DEFAULT (configurable) and are test criteria only (R1: never product copy). Sample = at least 5 test users of the target market per persona, "most" = at least 4 of 5. Roles are staff for P6-P9.

| Persona | Task | Start | Success | Threshold |
|---|---|---|---|---|
| P1 | find price and billing terms | SC-50 opened from a shared link, 390 px | tester states price and billing period aloud | within 60 s; most succeed |
| P1 | buy in sandbox | SC-50 | SC-53 shows paid | within 10 minutes, one session; most succeed |
| P2 | find renewal date and ask to cancel | SC-54 from the order email | cancel request visible to staff | within 3 minutes; most succeed |
| P3 | create and share a first link | SC-57 from an invitation link | link copied or shared from SC-63 | within 15 minutes, one session; most succeed |
| P4 | find the status and reason of any sale | SC-37 | tester reads status and reason | at most 2 taps; most succeed |
| P5 | open the Network list | SC-37 | list of people who joined | 1 tap from More; no per-person performance rendered (scan) |
| P6 | prepare an offering for approval | SC-78 | version submitted, approver named | within 30 minutes by 2 staff testers |
| P7 | decide a queued approval on a phone | SC-82 at 390 px | decision recorded with step-up | at most 3 taps after opening |
| P8 | find a customer's sale from an email address | SC-84 or SC-93 | sale detail open | one search, one screen |
| P9 | read a figure's definition | SC-100 | definition (i) opened | at most 1 tap |

---

## 4. Information architecture

### 4.1 Surfaces and shells (what exists, what changes)

| Surface | Route group (`apps/web/src/app/`) | Realm | Shell | Rendering | Change |
|---|---|---|---|---|---|
| Staff application | `(staff)` (46 pages) | `tenant` | `components/app-shell.tsx` `AppShell realm="tenant"`: header h-12, sidebar 208 px (`xl`), 56 px icon rail (`lg`), overlay below 1024 | client components, `useResource` | Add nav entries and routes; optional sidebar groups (4.3) |
| Distributor portal = member app | `(portal)/portal` (15 pages) | `portal` | `features/portal/shell.tsx` `PortalShell`: top bar h-16, **bottom nav below 768 px** (5 items), top-bar nav from 768 px (Tailwind `md:`), column 600/720 px | server components + small client islands; exceptions: SC-20 and SC-21 are `'use client'` pages (`features/portal/team.tsx:1`, `features/portal/customers.tsx:1`; `useResource`/`useShownList`) | New pages, new nav set, new home content (4.2) |
| Auth and public cards | `(card)` (8), `(card-wide)` (1: `/privacy-request` SC-41) | none | `components/card-layout.tsx` | client forms | Unchanged. `/` stays `HomeRedirect` for the app host |
| Vendor console | `(vendor)/vendor` (6) | `vendor` | `AppShell realm="vendor"`, fixed `VENDOR_SECTIONS` | client | One new section: tenant domains (SC-104) |
| **Public site (new)** | `(public)` with its own root layout | none | new `PublicShell`: header (logo, language), footer (company legal name, Terms, Refunds, Privacy, Earnings disclosure); no bottom bar | static/ISR where possible, `Host`-resolved tenant, nonce CSP kept | New group (04 §11.1) |

`/` question (UNVERIFIED): `/` is the role-home redirect in `(card)` today. On a company host registered in `tenant_domain`, `/` should be the public home (SC-48); on the app host it must stay the redirect. Options: (a) `proxy.ts` rewrite by Host, (b) public home at `/explore`. Proposed: (a), because shared links such as `company.com/join/CODE` imply the company host serves the public site. Needs a spike in T3 (does a host rewrite keep the per-request CSP nonce? `proxy.ts` comment ties the nonce to per-request rendering). Recorded as UX-D-06.

### 4.2 Member navigation reconciled with the master's nine entries

Bottom bar (below 768 px) and top bar (from 768 px, Tailwind `md:`) show the same five entries, generated by `portalNavigation()` (extend `apps/api/src/modules/iam/me-routes.ts:71`; web needs `nav.<key>` catalogue words in `en`/`de` and a `NAV_ICONS` entry in `features/portal/shell.tsx:47`, else the icon falls back to `circle`).

| Bar slot | Key (PROPOSED) | Path | Label (en, plain) | Replaces today | Icon (Material Symbols name, confirm at build) |
|---|---|---|---|---|---|
| 1 | `home` | `/portal` | Home | same | `dashboard` (exists) |
| 2 | `sell` | `/portal/sell` | Sell | Earnings' slot (today slot 2 is Earnings) | `storefront` |
| 3 | `customers` | `/portal/customers` | Customers | Rank's slot (today slot 3 is Rank; Customers moves from slot 4, Team now lives in More) | `group` (exists) |
| 4 | `earnings` | `/portal/earnings` | Earnings | the `team\|customers` slot (Earnings moves from slot 2 to slot 4); page title "Earnings & payouts" | `receipt_long` (exists) |
| 5 | `more` | `/portal/more` | More | same | `more_horiz` (exists) |

Existing rule to change deliberately: today Team replaces Customers in the bar for a sponsor with a downline (`portalNavigation`, `PortalProfile.can_sponsor && has_downline`). Under the new bar Team is a More entry for everyone; the substitution rule is retired (§9 says "the tree is NOT the primary dashboard" and asks for focus on sales; taking Team out of the bar is a design choice, UX-D-01). Rank moves from the bar to More and a link on Earnings; its path `/portal/rank` is unchanged (routes stay stable, 4.5).

Master navigation (§14) to real location:

| Master entry | Where it lives | Route | Release |
|---|---|---|---|
| Dashboard | Home (SC-37 revised) | `/portal` | T4 |
| Marketplace | Sell (SC-61) tab "Offerings" | `/portal/sell` | T4 (data from T1) |
| My Sales | Sell segment "My sales" (a link to `/portal/sales`), Home "All sales" link and the Earnings feed; full list SC-65 | `/portal/sales` | T4 |
| My Customers | Customers (SC-21 revised) | `/portal/customers` | exists, revised T4/T6 |
| My Network | More > Network (SC-20 revised, SC-69 view) | `/portal/team` | exists, revised T4 |
| Earnings & Wallet | Earnings (SC-70) with tabs Overview, Statements (SC-18), Commissions (SC-71), Payouts (SC-72). Label **Earnings & payouts** (04 §8). | `/portal/earnings` | T4 |
| Learning Center | More > Learn (SC-73) + Home "Next step" card (until learning is started) + Sell segment "Tools" link | `/portal/learn` | T9b |
| Marketing Resources | Sell tab "Tools" (SC-75) and More > Resources | `/portal/resources` | T9a |
| Profile & Settings | More (exists): payment details SC-22, notifications SC-38, language, my data | `/portal/more/*` | exists |
| (not in master) Rank | More > Rank (SC-19, exists) | `/portal/rank` | exists |
| (master §8 CRM) Leads | More > Leads (SC-67), contextual from Customers | `/portal/leads` | T10 |

More page content (extends `features/portal/more.tsx`): Network, Rank, Learn, Resources, Leads, Payment details, Tax statements (only when present), Notifications and preferences, Language, My data, Sign out. Group them under two small headings, "Grow" and "Account", to avoid a 12-item list (portal shows at most ~7 items before "Show more", `SHOW_FIRST = 7`, `features/portal/blocks.tsx:29`).

Gating by server (R5): the whole new nav is returned only when the tenant setting `commerce.enabled` is true (04 §13.3 rollback model). When false, `portalNavigation()` returns today's five entries unchanged, so the rollback and the existing members' experience are preserved. Team/Network entry hidden for a member whose market is listed in `plan.single_level_markets` (04 §10.4; 04 §12 Bangladesh row: an allow-list over measures and bonus kinds, so group-volume, pool and cap rules are refused for that market as well as the six multi-level kinds; PROPOSED; NEEDS COUNSEL). Residual gap stated in 04 §12: a pool or cap over personal measures is still allowed by the gate (AQ-BD-01). Any member screen element that shows group volume, level pay or a pool line follows the same switch.

### 4.3 Admin navigation reconciled with the master's thirteen entries

Existing tenant sidebar is a flat list generated from `TENANT_NAVIGATION` (23 entries, `apps/api/src/modules/iam/me-routes.ts:22-60`). Adding the 13 new keys listed below makes 36, so group headings are proposed. `NavigationEntry` is `{key, path, label}` (`me-routes.ts:13`, `apps/web/src/lib/navigation.ts:4`); an optional `group` string is an additive API field (UNVERIFIED that no consumer rejects extra fields; `navigationFor` maps entries by explicit destructuring, so it must be updated). Order inside the array stays the order shown; `homePath` takes the first entry.

| Master admin entry (§14) | Nav key / path / permission (anyOf) | Group | Status | Screens |
|---|---|---|---|---|
| Overview | `overview` `/overview` `dashboard.exec` | Business | exists (SC-35, compliance-oriented KPIs; commerce KPIs added in T8) | SC-35, SC-100 |
| Products | `products` `/catalogue/products` `catalogue.read` | Business | new T1 | SC-78, 80, 81, 82, 83 |
| Services | `services` `/catalogue/services` `catalogue.read` | Business | new T1 (quotes T7) | SC-79, 80, 81, 95, 96 |
| Orders | `orders` `/orders` `order.read` or `product.manage` (exists, SC-31) + `sales` `/sales` `sale.read` | Business | exists + new T2 | SC-31, 84, 85, 86, 87 |
| Subscriptions | `subscriptions` `/subscriptions` `subscription.read` | Business | new T6 | SC-91, 92 |
| Members | `people` `/people` `participant.read` (label "People" today; propose "Members") | Members | exists (SC-09) | SC-09 |
| Customers | `customers` `/customers` `participant.read` or `sale.read` (`anyOf`: the entry shows when any one is held; the API route `GET /v1/customers` uses `requireAnyPermission('participant.read', 'sale.read')`, contact always masked, sale and subscription columns only for holders of `sale.read` or `subscription.read`; no `customer.read` permission: 04 §10.2, closes UX-G-7) | Business | new T2/T6 | SC-93 (detail = SC-09) |
| Network | `genealogy` `/genealogy` `genealogy.read` (label "Genealogy" today; propose "Network") | Members | exists (SC-07) | SC-07, referral links SC-97 |
| Commissions | `commissions` `/commissions` `plan.read` or `catalogue.read`, plus existing `periods`, `plans`, `late` | Money | new T2/T4 | SC-99, SC-01/02, SC-04/05 |
| Wallet & Withdrawals | **"Payouts and requests"**: `payouts` `/payouts` `payout.read` (exists SC-03) + `payout_requests` `/payouts/requests` `payout_request.read`; `payments` `/payments` `payment.read` | Money | exists + new T2/T4 | SC-03, 34, 98, 88, 89, 90 |
| Marketing Resources | `content_resources` `/content/resources` `resource.manage` (+ `content_courses` `/content/courses` `learning.manage`) | Content | new T9 | SC-101, 102 |
| Reports | `analytics` `/analytics` `sales_analytics.read` (+ existing `ledger` and `tax`, moved into this group; `compliance` stays under Plans and compliance) | Reports | new T8 | SC-100 |
| System Settings | `settings` `/settings` (exists) + `storefront` `/settings/storefront` `settings.manage` | System | exists + new | SC-29, SC-103 |
| (not in master) Inquiries | `inquiries` `/inquiries` `inquiry.read` (04 §10.2; events and the audited unmask need `inquiry.manage`; closes UX-G-6) | Business | new T3 | SC-94 |

Groups (PROPOSED): Business (Overview, Products, Services, Sales, Orders, Subscriptions, Customers, Inquiries) · Members (Members, Network, Cases, Privacy requests) · Money (Commissions, Payouts and requests, Payments, Reconciliation) · Plans and compliance (Plans, Periods and runs, Late transactions, Guardrails, Compliance, Data imports, Migration) · Content (Marketing resources, Learning) · Reports (Analytics, Ledger and exports, Tax) · System (Settings, Users and roles, Vendor access, Audit log, Markets, Integrations). Items with no permission for the user are absent; a group with no visible item disappears. The icon rail at 1024-1279 px already shows first letters when no icon is mapped (`SidebarNav`); new `NAV_ICONS` keys (`apps/web/src/components/app-shell.tsx:19`): `products: inventory_2`, `services: design_services`, `sales: point_of_sale`, `subscriptions: autorenew`, `customers: groups`, `commissions: percent`, `payments: credit_card`, `payout_requests: request_quote`, `analytics: monitoring`, `content_resources: folder_open`, `content_courses: school`, `inquiries: inbox`, `storefront: web` (glyph names unverified).

**Ordered sidebar (render order of the `TENANT_NAVIGATION` array, grouped; bold = one of the master's 13 entries, §14).** The master's order interleaves groups (Customers after Members), so the master order is kept inside each group, not across groups. `anyOf` means any one permission shows the entry (`navigationFor`). New keys: 13 (products, services, sales, subscriptions, customers, inquiries, commissions, payout_requests, payments, analytics, content_resources, content_courses, storefront).

| # | Key | Path | Label | anyOf | Group | Status |
|---|---|---|---|---|---|---|
| 1 | **overview** | `/overview` | Overview | `dashboard.exec` | Business | exists |
| 2 | **products** | `/catalogue/products` | Products | `catalogue.read` | Business | new |
| 3 | **services** | `/catalogue/services` | Services | `catalogue.read` | Business | new |
| 4 | **orders** | `/orders` | Orders | `order.read`, `product.manage` | Business | exists |
| 5 | sales | `/sales` | Sales | `sale.read` | Business | new |
| 6 | **subscriptions** | `/subscriptions` | Subscriptions | `subscription.read` | Business | new |
| 7 | **customers** | `/customers` | Customers | `participant.read`, `sale.read` | Business | new |
| 8 | inquiries | `/inquiries` | Inquiries | `inquiry.read` | Business | new |
| 9 | **people** | `/people` | Members (label change from People) | `participant.read` | Members | exists |
| 10 | **genealogy** | `/genealogy` | Network (label change from Genealogy) | `genealogy.read` | Members | exists |
| 11 | cases | `/cases` | Cases | the 11 existing `case.*.read`, `privacy.manage`, `register.read` | Members | exists |
| 12 | privacy | `/privacy` | Privacy requests | `privacy.manage` | Members | exists |
| 13 | **commissions** | `/commissions` | Commissions | `plan.read`, `catalogue.read` | Money | new |
| 14 | **payouts** | `/payouts` | Payouts | `payout.read` | Money | exists (master "Wallet & Withdrawals" = Money group, 4.3 table) |
| 15 | payout_requests | `/payouts/requests` | Payout requests | `payout_request.read` | Money | new |
| 16 | payments | `/payments` | Payments | `payment.read` | Money | new |
| 17 | reconciliation | `/payouts/reconciliation` | Payout reconciliation | `payout.read` | Money | exists |
| 18 | **analytics** | `/analytics` | Reports (entry label "Analytics") | `sales_analytics.read` | Reports | new |
| 19 | ledger | `/ledger` | Ledger and exports | `ledger.read` | Reports | exists |
| 20 | tax | `/tax` | Tax | `tax.read` | Reports | exists |
| 21 | plans | `/plans` | Plans | `plan.read` | Plans and compliance | exists |
| 22 | periods | `/periods` | Periods and runs | `period.read` | Plans and compliance | exists |
| 23 | late | `/periods/late` | Late transactions | `late.manage` | Plans and compliance | exists |
| 24 | guardrails | `/compliance/guardrails` | Guardrails | `guardrail.read` | Plans and compliance | exists |
| 25 | compliance | `/compliance` | Compliance | `compliance.read` | Plans and compliance | exists |
| 26 | imports | `/imports` | Data imports | `import.manage` | Plans and compliance | exists |
| 27 | migration | `/imports/migration` | Migration | `migration.manage`, `migration.signoff` | Plans and compliance | exists |
| 28 | **content_resources** | `/content/resources` | Marketing resources | `resource.manage` | Content | new |
| 29 | content_courses | `/content/courses` | Learning | `learning.manage` | Content | new |
| 30 | **settings** | `/settings` | System settings | `settings.manage`, `settings.approve`, `participant_type.approve`, `privacy.manage`, `agreement.publish` | System | exists |
| 31 | storefront | `/settings/storefront` | Storefront | `settings.manage` | System | new |
| 32 | users | `/settings/users` | Users and roles | `user.manage` | System | exists |
| 33 | vendor_access | `/settings/vendor-access` | Vendor access | `vendor_access.decide` | System | exists |
| 34 | audit | `/settings/audit` | Audit log | `audit.read` | System | exists |
| 35 | markets | `/settings/markets` | Markets | `settings.manage`, `market.manage`, `market.signoff` | System | exists |
| 36 | integrations | `/settings/integrations` | Integrations | `integration.manage`, `integration.read` | System | exists |

The master entry "Wallet & Withdrawals" has no wallet (R3): it maps to #14, 15 and 16 (payouts, payout requests, payments) in the Money group; Commissions (#13) is its own master entry. `homePath` takes the first visible entry, so an Executive still lands on Overview (existing comment, `me-routes.ts:23`). Today's entries keep their current key and path; only labels of #9 and #10 change.

Vendor console: add the company host to the tenant page `/vendor/tenants/[id]` (SC-104), not a new nav entry.

### 4.4 Public site map

| Path | Screen | Notes |
|---|---|---|
| `/` (company host) | SC-48 Home | what the company does in one screen, featured offerings, no income language |
| `/offerings` | SC-49 Catalogue | category filter chips; cards |
| `/offerings/[slug]` | SC-50 Offering page (+ SC-51 plans section) | `Product` JSON-LD for SEO only if counsel clears price display (UNVERIFIED) |
| `/offerings/[slug]/inquiry`, `/inquiry` | SC-55 | quote or call request |
| `/checkout/[session]`, `/checkout/[session]/result` | SC-52, SC-53 | hosted redirect to the payment provider |
| `/order/[token]` | SC-54 | token page, `noindex`, `Referrer-Policy: no-referrer` |
| `/quote/[token]` | SC-77 (7.14) | quote token page (T7): scopes `quote_view` and `quote_accept`, same hardening and generic 404 as the order page (04 §11.4) |
| `/r/[code]` | SC-56 | no UI: records click, sets first-party cookie, redirects |
| `/m/[code]` | SC-50 variant (member landing page, 7.11) | published offering page plus the member's consented `landing_profile` strip; no new screen id (04 §11.3 item 7) |
| `/join/[code]`, `/join/verify` | SC-57, SC-58 | built at T5a, switched OFF until T5b, counsel and the market gate (`commerce.member_invite_enabled`, 04 §10.4); the host and the `/join/` path collision with the static site are 07 D-T-34 (OPEN); codes are random, so the brief's `company.com/join/PHOENIX123` is an illustration, not a vanity code (04 §11.3 item 1) |
| `/portal/signin/reset` (PROPOSED, `(card)` group) | SC-58 reset variant (7.2) | forgot-password: email, 6-digit code, new password; required before T5a ships (04 §16.2, T-ADR-16; 07 D-T-33) |
| `/legal/[doc]` | SC-59 Terms, Refunds, Privacy notice, Cookie notice | content NEEDS COUNSEL; text lives as published `agreement_version`-style data or a storefront setting (UX-D-09) |
| `/earnings-disclosure` | SC-40 (exists as pending) | built in T4; linked from SC-59 and every earnings surface |
| `/privacy-request` | SC-41 (exists) | linked from footer |

The existing static sites (`site/network.phoyev.com`, `site/phoyev.com`) are not reused: they contain an earnings estimator, invented statistics, "not a pyramid scheme" and wallet-like claims that breach X-01, X-02, X-03, X-10 (audit 10 §5; 04 §11.1). Retire or rewrite before any link points to them. Their `/join/` path collides with `/join/[code]` on the same host (audit 10 S-1: live Caddy routing UNVERIFIED).

### 4.5 Route stability (§2, §16: do not break existing members)

Never move or rename: `/portal`, `/portal/earnings` (+ `/[runId]`, `/lines/[lineId]`, `/dispute`), `/portal/rank`, `/portal/team`, `/portal/customers(/[id])`, `/portal/more/*`, `/portal/signin(/code)`. In-app notice cards link into these (`apps/web/src/features/portal/format.ts:342`, `card(..., '/portal/earnings#disputes', 'disputes')`); links inside mails are UNVERIFIED (`apps/api/src/modules/dist/mail-catalogue.ts` contains no `/portal` string; audit 09 risk 14). `/portal/earnings` keeps the statements list as its second tab (SC-18) so in-app notice links such as `/portal/earnings#disputes` still resolve; the new Overview tab is the default tab only when `commerce.enabled`. Staff paths `/orders`, `/people`, `/genealogy`, `/payouts`, `/ledger`, `/overview` stay.

### 4.6 Member-facing glossary (plain words)

Staff glossary is fixed by UI_UX §6.7 (Position, Sponsor, Placement...). Members and customers get a second, plain list. §5A says "no network-structure jargon at sign-up". Design scope (PROPOSED DEFAULT (configurable); the one scope used in 3, 4.6, 9 and 16): internal words do not appear on sign-up (SC-57, 58) or on onboarding screens other than the conditional network step (step 5); the Network page and More use the member-facing words below.

| Internal / staff term | Member-facing word | Customer-facing word | Never use |
|---|---|---|---|
| participant, position | you / your account | - | position, node, leg |
| sponsor (tree parent) | "the person who invited you" (once, in onboarding) | - | upline, sponsor at sign-up |
| downline, team (sponsor tree) | "people who joined through your invitation" / Network | - | downline, genealogy |
| placement | (not shown to members) | - | placement, binary, leg |
| end customer | Customer | you | downline buyer |
| sale (`sale`) | Sale | Order | transaction id as a headline (shown as "Reference") |
| price plan | Plan | Plan | SKU, family |
| commission (`sale_commission`, `result_line`) | Commission | - | bonus pool, volume points (PV/BV) |
| commission status | Pending, Approved, Paid, Reversed, Cancelled (with a one-line reason) | - | "credited" for Pending |
| statement (`/me/statements`) | Statement (exists) | - | payslip |
| earnings balance / payable now | Earnings balance | - | wallet, balance top-up |
| payout request (`payout_request`) | "Ask for payout" | - | withdraw (implies stored value, 04 §8; counsel Q-2) |
| referral link (`referral_link kind=sale`) | Your link | link you were sent | affiliate id |
| member invite link (`kind=member_invite`, OFF) | Invitation link (hidden until UX-D-16 and counsel) | - | recruit, enrol, signup bonus |
| subscription status | Active, Trial, Payment late, Ends on {date}, Cancelled, Expired | same | churn |
| period | Pay period | - | cut-off (staff term) |

---

## 5. Design system: reuse, extend, new

Tokens are canonical in `design/stitch/tailwind-theme.json` with equality and contrast tested in `apps/web/src/styles/theme.test.ts`; Tailwind config in `apps/web/tailwind.config.ts`. Rules that bite new work (audit 09 §2.4, risk 9): radii are `DEFAULT 2px, lg 4px, xl 8px, full 12px` so `rounded-full` is not a circle; no new colour token without a `DESIGN.md` update (`design/stitch/stitch_complete_ui_screen_design/ledger_integrity/DESIGN.md`); light theme only; Inter + JetBrains Mono, Latin subset only.

### 5.1 Tokens

| Token group | Decision |
|---|---|
| Colours (47 roles, primary `#003883`, tertiary green, error) | Reuse unchanged. No new colour for commerce. Status uses the existing tone families (UI_UX §1.5). Tenant accent applies to portal, statements, mail only (UI_UX §1.4); public group may use the tenant accent under the same contrast rule (4.5:1 both ways) |
| Type roles (`display 32/40`, `display-mobile 26/32`, `title-lg-mobile 20/28`, `section-heading 16/24`, `body-lg 16/24`, `body-md 14/20`, `data-mono-*`) | Reuse. Portal body is 16 px. **Extend** with a locale-scoped line-height for `bn` (section 14.4); proposal only, not measured |
| Spacing, grid, breakpoints (`xs 360-599, sm 600-1023, md 1024-1279, lg, xl`; 16 px phone gutter) | Reuse. Names are the UI_UX `bp.*` tokens; the Tailwind classes that implement them differ (breakpoint key in the conventions). Public group uses the same breakpoints; max content width 720 (text) / 1104 (catalogue grid at lg+) |
| Radii, elevation (shadows only for overlays; portal cards use `shadow-sm` today) | Reuse |
| Icons | Portal/staff: Material Symbols Outlined (local variable font, about 3.9 MB, imported in `app/layout.tsx`, BUG-132 note). **Public group must not import it**: use about 12 inline SVG icons (route groups have separate root layouts per 04 §11.1) |
| Dark theme, RTL | Not in scope (UI_UX §1.3, §6.8). Bengali is LTR |

### 5.2 Components: reuse, extend, new

Catalogue rule: a new component needs a job no existing one does, with states, keyboard model, accessible name and content rules (UI_UX §8 governance).

| Need | Existing component (path) | Verdict |
|---|---|---|
| Page title, summary sentence, state chip | `PageHeader`, `StatusBadge` (`components/status-badge.tsx`; `toneOf` map) | Reuse. **Extend the tone map** (below) |
| Buttons, links | `Button`, `LinkButton`, `IconButton`, `FOCUS_RING` | Reuse; one primary per view |
| Cards, link cards, tiles, `ShowMore` | `CARD`, `LINK_CARD`, `TILE`, `SECTION_TITLE`, `ShowMore` (`features/portal/blocks.tsx`, `ui.tsx`) | Reuse as the member card vocabulary |
| Bottom nav, top bar, skip link | `PortalShell` (`features/portal/shell.tsx`), inline, not extracted | Reuse; **extend** only via nav data. Extract only if the public group needs a bottom-less variant (it does not) |
| Bottom sheet | `BottomSheet` inside `features/portal/statement-sheet.tsx` (< 1024 sheet, >= 1024 360 px side panel) | **Extend**: extract to `components/` so Share sheet (SC-63), filters and lead stage change reuse it |
| KPI tile with (i) definition | `KpiCard`, `FigureCard` | Reuse for staff analytics; member home uses `TILE`/`CARD` server-rendered (no client JS) |
| Tabs, segmented control, stepper, switch, popover, drawer, modal, step-up | `Tabs`, `SegmentedControl`, `Stepper`, `Switch`, `Popover`, `Drawer`, `Modal`, `StepUpModal` | Reuse. Tabs state in URL (UI_UX §6.4) |
| Tables | `DataTable` (`stackOnPhone`, `stickyFirstColumn`, `bare`), `FiltersBar`, `PaginationBar`, `usePagedList`, saved views | Reuse for admin; **extend** so `stackOnPhone` is the default for all new staff tables (3 fields per card, rest behind "Details") |
| Forms and errors | `FormField`, `TextInput`, `Select`, `ErrorSummary`, `FormDialog` (`features/admin/form-dialog.tsx`, idempotency key per submit) | Reuse. Public forms use a server-action-free variant (progressive enhancement, no `ApiProvider`) |
| Approval UI | `ApprovalBar`, `RequestCard` | Reuse for SC-82, 86, 89, 90 |
| Copy-to-clipboard with status | three copy helpers exist: `SecretText` (`components/secret-text.tsx`, TOTP secrets) and `useCopy` + `CopyStatusText` (`features/integrations/ui.tsx:83,97`, English-only inline words) | **Extend**: one generic `CopyButton` consolidating them (same live-region status), taking its words from the catalogue so the portal can translate them |
| QR | `QrCode` (inline SVG, `qrcode-generator`) | Reuse, lazy-load inside the share sheet only |
| Upload | `FileDropZone` | Reuse for SC-80 media and SC-101 resources |
| Empty/loading/error/not-available | `states.tsx` | Reuse |
| Charts | `charts.tsx` (SVG, CSP-safe) | Reuse for SC-100; blocked formally until palette CVD-checked (O-10, audit 09 §4) so every chart ships with its data table |
| Meter | `MeterBar` | Reuse for lesson progress |
| **New** Offering card (image, name, price line, chip) | none | New. `Card` pattern + `StatusBadge`-like chip; image optional |
| **New** Price plan card / plan radio group, billing explanation line | none | New. Radiogroup semantics; phone = stacked radio cards, md+ = comparison table |
| **New** Comparison table (accessible `<table>`, md+ only) | `DataTable` is for lists | New, small |
| **New** Accordion (FAQ) | none | New: native `<details>/<summary>` styled, no JS |
| **New** Hero/section blocks (public) | none | New, server components, no client JS |
| **New** Pipeline view (stage chips + list; md+ columns) | none; X-13 refused "CRM pipelines" until D-01 | New (T10) |
| **New** Step progress for onboarding (dots + "Step n of N", N counted from the steps visible to this member) | `Stepper` is for staff wizards | New thin variant, server-rendered |
| **New** Share sheet content (copy, WhatsApp, Facebook, system share, QR) | parts exist | New composition over `BottomSheet` |
| **New** Commission breakdown list (rule label, cycle, amount, status; base and rate text only when `commerce.member_rate_display` is on) | explanation sheet pattern (`statement-sheet.tsx`) | Reuse pattern; new content component |
| **New** Footer legal block (public) | none | New |
| Tooltip | none in catalogue (audit 09 §2.3) | Not built. "Tooltips" (§5B) = tap-to-open `Popover` on an (i) button, same as KPI definitions; never hover-only (UI_UX §7 input modes) |
| Illustration | none | One inline SVG line drawing per onboarding step (R4 exception), 2 KB cap each |

### 5.3 State tone map additions (`TONE_BY_STATE` in `status-badge.tsx`; unmapped states fall back to `neutral`)

| State (source) | Label shown | Tone |
|---|---|---|
| Pending (commission) | Pending | info |
| Approved (commission) | Approved | locked (lock icon) |
| Paid | Paid | success |
| Reversed | Reversed | neutral (never danger red: UI_UX §0 negative amounts rule applies to money; the chip stays neutral with the minus-signed amount beside it) |
| Cancelled | Cancelled | muted |
| `trialing` | Trial | info |
| `past_due` | Payment late | warning |
| `cancel_scheduled` | Ends on {date} | warning |
| `cancelled`, `expired` | Cancelled, Expired | muted (`expired`, `archived` already muted) |
| `awaiting_release`, `awaiting_close`, `in_calculated_run`, `held` (sale sub-states) | "Waiting for refund window", "Waiting for period close", "In calculation", "On review" | info, info, info, warning |
| Offering `published`, `unpublished`, `archived`, `draft`, `submitted` | Published / Unpublished / Archived / Draft / Waiting for approval | success, muted, muted, neutral, info |
| Lead stages (T10) | New Lead ... Lost | neutral (progress is shown by position, not colour); Converted success; Lost muted |
| Payout request `open`, `requested_included`, `cancelled`, `blocked`, `expired` | Requested, In a payout batch, Cancelled, Blocked, Expired | info, info (the batch outcome is shown by the payout state), muted, danger, muted |

Colour is never the only signal; each chip carries icon + label (UI_UX §0).

---

## 6. Screen inventory

Columns: **Realm** = who may reach it. **Perm** = permission or access rule from 04 §10.2/§15 (member screens use `requirePortal` + RLS self scope, no roles, D-B5-02). **Data** = API from 04 §15 (existing routes marked "exists"). **Phone** = behaviour at 360-599 px. "Inc" = increment (04 §17). Existing screens that change are listed with their current id.

### 6.1 Public (realm: none; tenant from Host; all `GET/POST /v1/public/*` rate limited, no PII in errors)

| ID | Screen | Route | Perm | Data | Phone behaviour | Inc | State |
|---|---|---|---|---|---|---|---|
| SC-48 | Public home | `/` on company host | public | `GET /v1/public/offerings` (featured) + tenant storefront copy | one column; hero + 3 value lines + offering cards (stacked) + footer; no bottom bar | T3 | New |
| SC-49 | Offerings catalogue | `/offerings` | public | `GET /v1/public/offerings` (cursor paged) | category chips scroll horizontally; 1 column cards; search = text filter on loaded page only (no new API) | T3 | New |
| SC-50 | Offering page | `/offerings/[slug]` | public | `GET /v1/public/offerings/:slug` (published `offering_version` + active `price_plan`s) | single column in the order: name, summary, price line, sticky bottom "Choose a plan" bar, features, plans (SC-51), how it works, demo link, testimonials, FAQ, About <Company> and help line (from SC-103), policies, footer | T3 | New |
| SC-51 | Plan comparison and choice | section `#plans` of SC-50 | public | same payload | phone: radio cards each with price, billing sentence ("Billed monthly until you cancel"), trial line; "Compare" opens a stacked definition list; md+: comparison `<table>` | T3 | New |
| SC-52 | Checkout | `/checkout/[session]` | public; session via signed `client_token` cookie | `POST /v1/public/checkout-sessions` creates, `GET .../:token` reads; hosted redirect to provider (sandbox/manual only until AQ-01) | name, email, phone (optional), plan summary with tax line, terms checkbox (gap UX-G-5), payment-method list from the configured providers (hidden when only one), one primary button "Pay {amount}"; confirm step before redirect (WCAG 3.3.4); manual-payment variant in 7.12 | T2 (staff-created) / T3 | New |
| SC-53 | Payment result | `/checkout/[session]/result` | public | `GET /v1/public/checkout-sessions/:token` | states: paid, waiting for confirmation, failed, cancelled; no polling, "Check again" button (UI_UX §7 no background polling); email follows | T3 | New |
| SC-54 | Order status (token page) | `/order/[token]` | token hash lookup, expires, revocable | `GET /v1/public/orders/:token`, `POST .../cancel-request`, `POST .../change-request` | reference, what was bought, status, next renewal date, payment history, accepted terms and refund-policy versions, fulfilment state (requested, provisioned, revoked, failed; 04 §4.9, T2) and the access reference only where the company chooses to expose it (the company's own system owns access, 04 D-16 / 07 D-T-21, OPEN: this page shows the recorded state and provisions nothing), service-order stage and milestone list for a service sale (04 §11.4), "Cancel at period end" request, plan-change request, "Ask for a refund" link to SC-59 | T3 (fulfilment state T2, renewals T6) | New |
| SC-55 | Inquiry / quote request | `/inquiry`, `/offerings/[slug]/inquiry` | public, honeypot, limiter | `POST /v1/public/inquiries` | name, email, phone (optional), message, notice + consent checkbox; confirmation shows a reference only | T3 | New |
| SC-56 | Referral redirect | `/r/[code]` | public | `GET /v1/public/referrals/:code` | no UI; 302 to offering or home; sets `nmp_ref` cookie | T3 | New (no screen) |
| SC-57 | Join (registration) | `/join/[code]` | public; built at T5a, OFF until T5b, counsel and market gate (`commerce.member_invite_enabled`) | `GET /v1/public/referrals/:code` (validates link kind `member_invite`), `POST /v1/public/join` | 3 short steps (section 7.2); sponsor card read-only, or an "Invitation code" field when no valid link is present; full-width 44 px fields | T5a | New |
| SC-58 | Verify mailbox, set password | `/join/verify` | public | `POST /v1/public/join` (verify step; `join_application`) | 6-digit code field (paste/auto-fill), then password with show toggle (min 12 characters, `lib/passwords.ts`), or "use email codes instead"; reset variant at `/portal/signin/reset` (PROPOSED; same components, 7.2) | T5a | New |
| SC-59 | Policy pages | `/legal/[doc]` | public | storefront setting / published document (UX-D-09) | plain 720 px text column | T3 | New |
| SC-40 | Earnings disclosure | `/earnings-disclosure` | public | `API-05` (spec) | static 720 column; no call to action to join | T4 | Exists as drawing, **no route** |
| SC-41 | Privacy request | `/privacy-request` | public | `POST /v1/public/privacy-requests` | exists (card-wide) | - | Exists |
| SC-77 | Quote page (token) | `/quote/[token]` | token hash lookup (`order_access_token.quote_id`, scopes `quote_view`, `quote_accept`), expires, revocable; generic 404 for unknown, expired or revoked | `GET /v1/public/quotes/:token`, `POST /v1/public/quotes/:token/accept` (04 §15) | one column: quote reference and version, scope text, milestone list with amounts, expiry, links to terms and refund policy, one primary "Accept quote" that names the version shown; after acceptance the first milestone checkout (SC-52) and then the stage list and milestone invoices (7.14); no commission figure | T7 | New |

### 6.2 Member (realm `portal`; routes are server-rendered unless a client island is named; exceptions: SC-20 and SC-21 are `'use client'` pages today, `features/portal/team.tsx:1` and `customers.tsx:1`, and are exempt from the "0 KB client JS by default" rule in 13.2 until converted to server components in T4, which is a PROPOSED task, not a given)

| ID | Screen | Route | Perm | Data | Phone behaviour | Inc | State |
|---|---|---|---|---|---|---|---|
| SC-60 | Onboarding | `/portal/start`, `/portal/start/[step]` | self | static steps + derived checklist from `GET /v1/me/referral-links`, `GET /v1/me/bank-details`, `GET /v1/me/courses` (T9) | one question or one idea per screen, "Step n of N" (N = visible steps), Back/Next at the bottom, skip allowed | T4 | New |
| SC-37 | Home / dashboard | `/portal` | self | `GET /v1/me/earnings`, `/v1/me/sales`, `/v1/me/customers`, existing statement/alerts | hero card + 4 tiles (one block) + next-step card + recent sales (<= 3) + shortcuts; alerts capped at 2; block budget in 7.4 | T4 | **Revised** (exists) |
| SC-61 | Sell (sales center hub) | `/portal/sell` | self (eligibility server-side, `cat.eligibleOfferings`) | `GET /v1/me/offerings`, `GET /v1/me/referral-links` | segmented control of four links: Offerings / My sales (`/portal/sales`) / My links (`/portal/sell/links`) / Tools (the control scrolls horizontally if the labels do not fit at 360 px); offering cards with "Share" primary on each | T4 | New |
| SC-62 | Offering sales page | `/portal/sell/[slug]` | self, eligible only (404 otherwise: UI_UX §0 "never confirm existence", 04 §10.3 `cat.eligibleOfferings`) | `GET /v1/me/offerings/:slug` (content, plans, `commission_summary` as the "How it pays" text, sales kit links; a rate-bearing rule line only when `commerce.member_rate_display` is on, UX-G-4) | sticky bottom bar "Share this"; sections collapse; plan list as cards | T4 | New |
| SC-63 | Share sheet | overlay on SC-37, 61, 62 | self | `POST /v1/me/referral-links` (idempotent by `Idempotency-Key` only; a stable link per (position, offering) needs UX-G-12) | bottom sheet: link, Copy, WhatsApp, Facebook, "Share..." (system), QR, "Visitors will see: {your name}"; opened from Home it shares the general personal link with a "Choose an offering" switch (7.13) | T4 | New (component) |
| SC-64 | My links | `/portal/sell/links` (tab) | self | `GET/POST /v1/me/referral-links`, `POST .../:id/revoke` | cards: label, offering, status, then Clicks (indicative), Inquiries, Sales, Active subscriptions (each with an (i) definition, 7.13), Copy, Revoke; first card = the general personal link | T4 | New |
| SC-65 | My sales | `/portal/sales` | self (RLS `portal_self` on `sale`) | `GET /v1/me/sales` | cards: reference, offering, customer name, date, amount, status chip; filters sheet (status, period); 25 per page + "Show more" | T4 | New |
| SC-66 | Sale detail and commission breakdown | `/portal/sales/[id]` | self | `GET /v1/me/sales/:id` (facts + `sale_commission` rows, status reason) | stacked blocks: What was sold, Customer, Status with reason, Commission lines (rule label, cycle, amount, status; the basis in words and any rate figure only when `commerce.member_rate_display` is on, 04 §5.6 projection), Reference; breakdown as bottom sheet on tap | T4 | New |
| SC-21 | Customers | `/portal/customers` | self | `GET /v1/me/customers` (+ `subscription_active`) | exists (client-rendered today): stacked cards; add chip "Active subscription" / "Payment late" and purchased offerings line; customer status set in 7.6 | T4/T6 | **Revised** |
| SC-21 | Customer detail | `/portal/customers/[id]` | self | `GET /v1/me/customers/:id` (+ subscriptions sub-resource) | adds Subscriptions section (plan, status, renewal date); contact only if `portal.customer_contact_visible` | T6 | **Revised** |
| SC-67 | Leads pipeline | `/portal/leads` | self | `GET /v1/me/leads` | stage chips row + list; move stage via menu (no drag); reminder due badges | T10 | New |
| SC-68 | Lead detail | `/portal/leads/[id]` | self | `/v1/me/leads/:id`, events | profile, source, interested offering, notes, reminder, history, "Convert to customer" | T10 | New |
| SC-20 | Network (team) | `/portal/team` | self downline, depth by policy | `GET /v1/me/team` (exists) | exists (client-rendered today, `team.tsx:1`): list drill-in, counts per hidden level, policy sentence | T4 | **Revised** (list-first copy, entry moves to More) |
| SC-69 | Network tree view | `/portal/team?view=tree` | self downline | same endpoint | md+ only toggle "List / Tree"; phone shows list drill-in only | T4 | New |
| SC-70 | Earnings overview | `/portal/earnings` (default tab) | self | `GET /v1/me/earnings` | hero "Earnings balance", "Why not paid yet" list, three figures, link to Statements | T4 | New |
| SC-18 | Statements and line explanation | `/portal/earnings/...` | self | exists | exists | - | Exists (tab 2) |
| SC-71 | Commission history | `/portal/earnings/commissions` | self | `GET /v1/me/earnings/feed` | feed cards grouped by month: sale commission lines, adjustments, clawbacks (minus sign), payouts | T4 | New |
| SC-72 | Ask for payout | `/portal/earnings/payout` | self + step-up | `POST/GET /v1/me/payout-requests`, `POST .../:id/cancel`; blockers from `pay_payee_blockers` plus the minimum-payout reason from `payouts.market_policy` (UX-G-11) | one screen: amount owed now (read-only), blockers list, "Ask for payout" (step-up), status of the open request | T4 | New |
| SC-19 | Rank | `/portal/rank` | self | exists | exists, link from Earnings and More | - | Exists |
| SC-73 | Learning center | `/portal/learn` | self | `GET /v1/me/courses` | path choice (Beginner / Experienced, self-chosen, default "Start here"; `course.audience`) and course list (table in 7.9), FAQ area, progress `MeterBar` | T9b | New |
| SC-74 | Course and lesson | `/portal/learn/[courseId]/[lessonId]` | self | `/v1/me/lessons/:id/progress` | text-first lesson; video = outbound link (no embed, R6); "Downloads" block; optional quiz step; "Mark as done"; in-app label "Completion record", certificate option in UX-D-18 (7.9) | T9b | New |
| SC-75 | Resource library | `/portal/resources` | self | `GET /v1/me/resources` | filter by offering and kind (12 kinds, table in 7.10); cards with Copy text / Download / Share per kind; empty state "No resources for this offering yet" | T9a | New |
| SC-76 | Resource detail | `/portal/resources/[id]` | self | `/v1/me/resources/:id` | text templates with Copy; files via authenticated download (`features/portal/download-link.tsx` pattern) | T9a | New |
| SC-22, SC-38, language, my data, tax statements | More pages | `/portal/more/*` | self | exists | exists | - | Exists |

### 6.3 Admin (realm `tenant`; client-rendered with `useResource`; desktop-first; phone-capable set in 8.5)

| ID | Screen | Route | Perm | Data | Inc | State |
|---|---|---|---|---|---|---|
| SC-78 | Products list | `/catalogue/products` | `catalogue.read` | `GET /v1/catalogue/offerings?kind=product` | T1 | New |
| SC-79 | Services list | `/catalogue/services` | `catalogue.read` | same `kind=service` | T1 | New |
| SC-80 | Offering editor (content versions) | `/catalogue/offerings/[id]` | `catalogue.manage` (publish: `catalogue.publish`) | `GET /v1/catalogue/offerings/:id`, `POST .../versions`, `POST .../publication` | T1 | New |
| SC-81 | Price plans and policy | `/catalogue/offerings/[id]/pricing` | `price.manage`, `policy.manage`; decide: `policy.approve` | `GET/POST /v1/catalogue/price-plans`, `.../policy-versions`, `.../decision` | T1 | New |
| SC-82 | Approvals queue (publish, price, policy) | `/catalogue/approvals` | `policy.approve`, `catalogue.publish` | decision routes | T1 | New |
| SC-83 | Categories | `/catalogue/categories` | `catalogue.manage` | `GET/POST /v1/catalogue/categories` | T1 | New |
| SC-84 | Sales | `/sales` | `sale.read` | `GET /v1/sales` | T2 | New |
| SC-85 | Sale detail | `/sales/[id]` | `sale.read` | `GET /v1/sales/:id` (facts, commission rows, derived status, flags, payment, order link SC-31, fulfilment state; `POST /v1/sales/:id/fulfilment` [fulfilment.record], 04 §4.9) | T2 | New |
| SC-86 | Integrity flags | `/sales/flags` | `sale.read`; decide `sale.flag.decide` | `POST /v1/sales/:id/flags/:flagId/decision` | T2 | New |
| SC-87 | Commission reconciliation | `/sales/reconciliation` | `sale.read` | `GET /v1/sales/reconciliation` | T4 | New |
| SC-88 | Payments | `/payments` | `payment.read` | `GET /v1/payments`, `/:id` | T2 | New |
| SC-89 | Manual payments | `/payments/manual` | `payment.manual.record`, `payment.manual.approve` | `POST /v1/payments/manual`, `.../manual-approval` | T2 | New |
| SC-90 | Refund requests | `/payments/refunds` | `refund.request`, `refund.approve` | `POST /v1/payments/:id/refund-requests`, `/v1/refund-requests/:id/decision` | T2 | New |
| SC-91 | Subscriptions | `/subscriptions` | `subscription.read` | `GET /v1/subscriptions` | T6 | New |
| SC-92 | Subscription detail | `/subscriptions/[id]` | `subscription.read`, `.manage` | `/:id`, `/:id/events`, `cancel`, `change-plan` | T6 | New |
| SC-93 | Customers | `/customers` | `participant.read` or `sale.read` (nav `anyOf`) | `GET /v1/customers` (04 §15: read model over end-customer `participant` rows with sale and subscription summaries; contact masked) | T2/T6 | New |
| SC-94 | Inquiries | `/inquiries` | `inquiry.read` (masked list); events and unmask `inquiry.manage` | `GET /v1/inquiries`, `POST /v1/inquiries/:id/events`, `POST /v1/inquiries/:id/unmask` (04 §15); new-inquiry alert is a count badge on the nav entry at T3 (staff users cannot be notification recipients, 04 §19.1 item 17) | T3 | New |
| SC-95 | Quotes and service orders | `/services/quotes` | `quote.manage`; read `inquiry.read`, `delivery.read` | `GET/POST /v1/quotes`, `POST /v1/quotes/:id/versions`, `.../token`, `.../milestones/:milestoneId/invoice`, `.../events` (04 §15); stage from `quote_event` | T7 | New |
| SC-96 | Quote detail and delivery | `/services/quotes/[id]` | `quote.manage`; assign `delivery.assign` | milestones, invoices, the customer link (issue, revoke), one delivery assignee: `POST /v1/quotes/:id/assignments` writes a `service_assignment` row, the latest row is the current assignee (02 A20, X-14: no team or workflow builder) | T7 | New |
| SC-97 | Referral links (admin) | `/referrals` | `referral.manage` | `GET /v1/referral-links`, `POST .../:id/revoke` | T3 | New |
| SC-98 | Payout requests | `/payouts/requests` | `payout_request.read` | `GET /v1/payout-requests` | T4 | New |
| SC-99 | Commission overview | `/commissions` | `plan.read` or `catalogue.read` | families in use, policy in force per plan, active plan version link; read-only summary | T2 | New |
| SC-100 | Sales analytics | `/analytics` | `sales_analytics.read` | `GET /v1/analytics/revenue\|subscriptions\|refunds\|commission-expense` | T8 | New |
| SC-101 | Resources admin | `/content/resources` | `resource.manage`, approve `resource.approve` | `res`; wireframe and fields in 7.10 | T9a | New |
| SC-102 | Courses admin | `/content/courses` | `learning.manage` | `lrn`; fields in 7.9 (course `code`, title, audience, order, one offering; lesson title, Markdown body, video link; quiz deferred) | T9b | New |
| SC-103 | Storefront settings | `/settings/storefront` | `settings.manage` | brand name/logo, "About <Company>" text, support email and phone, public-page switches, policy links, disclosure link, bn availability (fields not in 04, UX-G-15) | T3 | New |
| SC-31, SC-09, SC-07, SC-03, SC-34, SC-33, SC-35, SC-01/02, SC-04/05 | existing | as today | as today | reused as linked from the new screens | - | Exist |

### 6.4 Vendor

| ID | Screen | Route | Perm | Data | Inc | State |
|---|---|---|---|---|---|---|
| SC-104 | Tenant domains (OPS) | section in `/vendor/tenants/[id]` | `domain.manage` (vendor/OPS realm, second person) | `tenant_domain` through OPS routes | T3 | New |

Counts: 57 new screen ids in the range SC-48..SC-104 (13 public: SC-48..59 and SC-77; 17 member SC-60..76; 26 admin SC-78..103; 1 vendor SC-104); every id in the range is assigned (SC-77, unassigned in earlier drafts, is the customer quote page); SC-56 is a redirect with no screen and SC-63 is an overlay. `06_ROADMAP_TEST_STRATEGY_AND_ROLLOUT.md` (Screens row) still counts 56 ids with SC-77 unassigned: edit owed to 06 (57 ids; SC-77 in the T7 screen list). 06 lists SC-63 (minimal) in T3 as well as in T4; this document places the share sheet in T4 (a T3 "copy link" is a plain control, not the sheet) and SC-69 in T4 as a stretch (02 G3). Existing screens that are revised: SC-37, SC-20, SC-21 (list and detail). Existing screens reused unchanged or as tabs: SC-18, SC-19, SC-22, SC-38, SC-41, plus the staff screens named in the last row of 6.3. SC-40 has a Stitch drawing and no route today.


### 6.5 Scope traceability (which brief item or repo rule each screen serves)

A column per screen row was not added to 6.1-6.4; this table gives the same information by group. "Core" = serves a numbered brief item. "Serves §15/§16" = safeguard or audit need. "Optional" = not requested by the brief; cut first if capacity is short.

| Screens | Serves | Class |
|---|---|---|
| SC-48..55, 59 | §3, §4, §6 (discover, compare, buy, inquire, policies) | Core |
| SC-56, SC-97 | §6 links and tracking; revoke serves §15 (referral fraud) | Core / serves §15 (SC-97 optional: revoke can also be done from SC-85) |
| SC-57, 58, 60 | §5A registration, §5B onboarding | Core (counsel-gated) |
| SC-37, 61..66 | §5C, §6 | Core |
| SC-67, 68 | §8 | Core (counsel OQ-27) |
| SC-20, SC-69 | §9 list and "visual tree view" | SC-20 core; SC-69 optional (tree is never primary) |
| SC-70..72, SC-98 | §12 wallet-equivalent, withdrawals | Core |
| SC-73, 74, 102 | §10 | Core (UX-D-17) |
| SC-75, 76, 101 | §11 | Core |
| SC-78..83 | §3, §13 | Core |
| SC-77, SC-84, 85, 88, 91, 92, 93, 94, 95, 96 | §4, §13 (customer quote acceptance and tracking, orders, staff Customers, assign delivery) | Core |
| SC-86, 89, 90 | §15 (fake sales, duplicate transactions), §7 refunds | Serves §15 |
| SC-87 reconciliation | §16 auditable records | Optional |
| SC-99 commission overview | §7, §13 (read-only summary) | Optional |
| SC-100 | §13 analytics | Core |
| SC-103, SC-104 | trust on product pages (§6), host registration (04 §11.2) | Core / platform |
| QR code in SC-63 | none | Optional extra |
| Drag board in SC-67 (md+) | none | Optional extra (Move menu is the requirement) |
| Word-scan "Claims check" in SC-80 | §15 marketing claims | Serves §15 |
| Staff phone approvals (8.5) beyond SC-02/03/14 | §14 mobile | Optional |
| PWA manifest and service worker (8.1) | none in the brief; repo X-15 / UI_UX §4.4 | Optional (UX-D-23) |

---

## 7. Text wireframes

Conventions: phone = 360-599 px, one column. `[ ]` button, `( )` radio, `[x]` checkbox, `<...>` data from the API or tenant content (never a shipped value, X-11), `{...}` formatted value, `(i)` tap-to-open definition (`Popover`), `▸` row opens detail. Sample words are checked against the refused-word list in section 15.2. Amounts are placeholders on purpose: no number in this document is a price, rate or income figure.

### 7.1 SC-50 Public offering page (phone; md+ notes below)

```
+------------------------------------------+
| [logo] <Company name>        [Language v]|  header: no nav bar, no bottom bar
+------------------------------------------+
| < All offerings                          |
| +--------------------------------------+ |
| |  <image, same-origin, alt text>      | |  16:9, lazy except this one
| +--------------------------------------+ |
| SOFTWARE                                 |  category chip
| <Offering name>                          |  h1  display-mobile 26/32
| <One sentence: what it does, who for>    |
|                                          |
| From {price} per month · {tax line}      |  tax_inclusive label from data
| Shared by <Member display name> (i)      |  only when a valid link cookie exists
|                                          |
| What you get                             |  h2
|  - <feature>                             |
|  - <feature>                             |
| Who it is for                            |
|  <benefit sentence>                      |
|                                          |
| Choose a plan                       #plans
| +--------------------------------------+ |
| | (•) Monthly            {price}/month | |  radio card, whole card is tappable
| |     Billed every month until you     | |
| |     cancel. <trial line if any>      | |
| +--------------------------------------+ |
| | ( ) Yearly             {price}/year  | |
| |     Billed once a year until you     | |
| |     cancel.                          | |
| +--------------------------------------+ |
| | ( ) Lifetime        {price} one time | |
| |     One payment. <what lifetime      | |
| |     covers, from policy text>        | |
| +--------------------------------------+ |
| Compare plans  v                         |  phone: definition list; md+: table
|                                          |
| How it works                             |
|  1 Pay on the next page                  |
|  2 You get an email with your order      |
|  3 <access or delivery step, from data>  |
|                                          |
| See it first: [Open demo (new tab) ↗]    |  outbound link, https only
|                                          |
| What customers say                       |  text quotes, first name + role,
|  "<quote>" - <first name>, <role>        |  each with a consent reference
|                                          |
| Questions                                |
|  ▸ <question>                            |  native <details>
|  ▸ <question>                            |
|                                          |
| About <Company>                          |  2-3 sentences from SC-103; who the
|  <who the company is and who sells this> |  company is, answering P1 without
| Need help? <support email> · <phone>     |  the member; mailto:/tel: links
| Refunds and cancelling: how it works ▸   |  link to SC-59
+------------------------------------------+
| [        Buy: Monthly · {price}        ] |  sticky bar, bottom, primary (the one
| You pay on <provider>'s page            |  primary action; services: "Ask for a
+------------------------------------------+  quote"; quote-only plan: no price line)
| Footer: <Company legal name>             |
| Terms · Refunds · Privacy · Earnings     |
| disclosure · Privacy request             |
+------------------------------------------+
```
Behaviour: plan choice is a radiogroup with a visible accessible name per card; selected state shows a border + check, not colour alone. "Shared by" appears only for a valid `nmp_ref` link and shows the owner's display name as stored (privacy: UX-D-10, NEEDS COUNSEL); never the position ref (04 §4.6). Price line from `price_plan.amount_minor`, `currency`, `tax_inclusive`; billing sentence is generated from `billing_model`, `interval_unit`, `interval_count`, `trial_days` so it cannot disagree with the charge (consumer-law wording NEEDS COUNSEL). A `quote` plan has no amount and the sticky bar becomes "Ask for a quote" (SC-55). The page shows no commission, no "earn", no member-join call to action (§15). The sticky-bar line "You pay on <provider>'s page" is generated from the configured collector (provider display name); no "secure", "safe" or badge wording is used (C6; any such wording is NEEDS COUNSEL and would be PROPOSED DEFAULT (configurable) only once the hosted-PSP flow is verified, AQ-01). P1 check: a visitor can say who sells this product after one scroll (3.1). >= 1024 (bp.md, Tailwind `lg:`): two columns, left content (max 720), right sticky card with plan choice and the primary button; comparison table below; footer unchanged. Page is `generateStaticParams`/ISR with revalidation on publication (04 §16.1); `<html lang>` follows locale; images carry alt text from `offering_version.media`.

### 7.2 SC-57/58 Registration through `/join/<code>` (phone; T5a build, ships OFF until T5b, counsel and the market gate)

```
Step 1 of 3                               progress text + 3 dots
+------------------------------------------+
| [logo] <Company name>                    |
| Create your account                      |  h1
| You were invited by <Inviter name>.      |  read-only card; name from the link
| +--------------------------------------+ |  owner; no position reference shown
| | <Inviter name> invited you            | |
| +--------------------------------------+ |
| Full name                                |
| [______________________________]        |  autocomplete=name
| Email                                    |
| [______________________________]        |  inputmode=email, autocomplete=email
| Phone                                    |  required (the brief lists it, §5A);
| [______________________________]        |  inputmode=tel, autocomplete=tel
| Used only to reach you about your account|  not verified; purpose text NEEDS COUNSEL
| [x] I accept the <Terms> and have read   |  links open SC-59; version recorded
|     the <Privacy notice>.                |  via agreement acceptance
| [x] I understand there is no promise of  |  wording from counsel (NEEDS COUNSEL)
|     income. <Earnings disclosure>        |
| [           Continue           ]         |  full width, 44 px
| Already have an account? Sign in         |
+------------------------------------------+

Step 2 of 3
| Check your email                         |
| We sent a 6-digit code to a***@b.com.    |
| [ _ _ _ _ _ _ ]                          |  one-time-code autocomplete, paste works
| [        Confirm        ]                |
| Send a new code (available in {n} s)     |  rate limited server side
| Wrong address? Go back                   |

Step 3 of 3
| Set a password                           |  required by default (the brief lists a
|     [___________________] [Show]         |  password, §5A); min 12 characters
|     At least 12 characters.              |  (lib/passwords.ts), paste allowed
| You can always sign in with an email code|  recovery path: no reset flow exists
| [        Finish and start         ]      |  -> /portal/start (SC-60)
```
Rules: no network words ("position", "sponsor tree", "placement", "upline", "leg") on any step (§5A); the single word "invited" is used. The sponsor is set server-side from the link owner into `enrol()` (04 §11.3 item 6); the form has no sponsor field, so it cannot be altered. A disabled/revoked/unknown code shows a neutral page "This invitation link does not work. Ask the person who sent it for a new one." with no tenant or member existence signal (OI-5). Duplicate-account handling follows `participants.duplicate_matching` (hold on activation) and shows only "We need to check your details. We will email you." Abuse controls (rate limits, honeypot, bot vendor decision D-08) must not rely on a cognitive test (WCAG 3.3.8). Password reset does not exist today (audit 03 §"no reset"; `apps/web/src/app/(card)` holds only `invitation`, `portal/signin` and `signin`): 04 §16.2 (T-ADR-16) requires the forgot-password flow before T5a ships and before any member self-sets a password, and says it is not a T3 gate; 06 §5.14 TF-REF-10 still calls it optional and 07 D-T-33 records the timing conflict (OPEN), so this document assumes required. Reset variant (PROPOSED): a "Forgot password?" link on the sign-in card opens `/portal/signin/reset`, which reuses the SC-58 components (email, 6-digit code, new password) and gives the same neutral answer whether or not the address is known; until it ships the email code is the recovery path. Password versus email codes only is decision UX-D-19; the default follows the brief (password set at join, email code as recovery); the "email codes only" alternative stays available as a tenant option.

No-code rule (PROPOSED DEFAULT (configurable); UX-D-19): `/join` without a valid code shows an "Invitation code" field above Step 1 (a "Have an invitation code?" row). If the tenant has configured a company-default invitation (a house position; not in 04, UX-G-17) the registration uses it and the sponsor card reads "<Company>"; otherwise registration is refused with the neutral invalid-link page. Phone is required, is not verified (the mailbox code is the only verified channel) and is stored hashed in `join_application` (04 §4.8) until activation.

Verification wording (MP §13 "verify"): Step 2 proves control of the mailbox only. The product calls that state "Email confirmed" and never "verified member" or "identity verified" (C6); no identity-document, KYC or selfie screen is designed, and none may be added before counsel states what a market requires and where an identity document may be stored (07 D-T-16, 02 G4; NEEDS COUNSEL; no counsel text exists in the repo). The identity-adjacent controls that exist are the tax profile and the bank-detail cooling-off before a first payout (07 D-T-16). Decision UX-D-25.

### 7.3 SC-60 Onboarding (phone, one step shown)

```
+------------------------------------------+
| [x Close]    Step 4 of {N}      [Skip]   |  header; Close returns to Home
+------------------------------------------+
|        <one inline SVG line drawing>     |  <= 2 KB, decorative, alt=""
|                                          |
| How you earn                             |  h1 (the step heading)
| When a customer buys through your link,  |  max 3 short sentences
| the company calculates your commission   |
| from its plan. You can read the plan    |
| rule for every offering.                 |
|                                          |
| Good to know  (i)                        |  (i) opens a Popover with one fact
|  - Commission is not paid at once. It    |
|    is approved when the pay period       |
|    closes.                               |
|  - Earnings are not guaranteed.          |
|                                          |
| [ Back ]                    [ Next ]     |  Next = the one primary button
+------------------------------------------+
| ( ) ( ) ( ) (•) ( ) ( ) ( ) ( )          |  progress dots, text equivalent above
+------------------------------------------+
```
Final screen (the last step), "Your first action": a checklist derived from data, not stored progress (gap UX-G-2): `[x] Choose language` (setting), `[ ] Pick an offering` (any link created), `[ ] Share your first link` (first `referral_link`), `[ ] Add payment details` (bank-detail exists), `[ ] Start learning` (lesson progress, T9b). Primary button "Pick an offering" -> SC-61. Skipping never blocks the app; Home keeps the "Next step" card until the derived items are done. Script structure (headings) in section 9.

### 7.4 SC-37 Member dashboard (phone; replaces today's net-pay-only home)

```
+------------------------------------------+
| <Company name>                  (bell) A |  top bar h-16, unread dot
+------------------------------------------+
| Hello, <first name>                      |  h1
| <paid-as rank chip, if any>              |  existing SC-37 element, kept
|                                          |
| +--------------------------------------+ |  HERO: single largest element
| | Earnings balance                (i)  | |  GET /v1/me/earnings
| | {amount}                             | |  display 32/40 mono tabular
| | Owed to you by <Company>, not yet    | |
| | paid out.                            | |
| | [Not paid out yet]  or [Payout on its way] | |  payout.state.* words (en.ts:80-86)
| | Earnings & payouts ▸                 | |
| +--------------------------------------+ |
|                                          |
| +-------------+ +-------------+          |  TILE x4 in a 2x2 grid (one block),
| | Sales in    | | Customers   |          |  server-rendered; the period is in
| | {period}    | | with active |          |  the label (i)
| | {n} · {amt} | | plan  {n}   |          |
| +-------------+ +-------------+          |
| +-------------+ +-------------+          |
| | Waiting for | | Subscriptions|         |  Waiting = a COUNT with the next
| | period close| | sold, active |         |  close date; no amount while display
| | {n}         | | {n}          |         |  is off (04 §4.5, default)
| +-------------+ +-------------+          |
|                                          |
| Next step                                |  derived (gap UX-G-2); hidden when done
| +--------------------------------------+ |
| | Share your first link            ▸   | |
| +--------------------------------------+ |
|                                          |
| Recent sales                             |
| +--------------------------------------+ |
| | <Offering> · <Customer first name>   | |  one card per sale, max 3
| | {date} · {amount}   [Approved]       | |  StatusBadge from commission_status_v
| | "Paid out when your pay period      | |  one-line reason from the status
| |  closes" / "Approved in <period>"    | |
| +--------------------------------------+ |
| All sales ▸                              |
|                                          |
| Quick actions                            |
| [ Share a link ]                         |  the one filled button
| Explore offerings ▸   My customers ▸     |  outline link cards, 2 columns,
| My network ▸   My earnings ▸   Learn ▸   |  44 px min
|                                          |
| Alerts (cooling-off, dispute update,     |  existing, capped, "See all in
| plan change notice)                      |  your inbox"
| Earnings disclosure ▸                    |  slot, BR-HON-02, when published
+------------------------------------------+
| Home | Sell | Customers | Earnings | More |  bottom nav, labels always visible
+------------------------------------------+
```
Primary action: "Share a link" (the one filled button per view; the hero link and the five other shortcuts are outline or text links). Home block budget (PROPOSED DEFAULT (configurable), UX-D-20): at most 6 blocks above "Show more" (hero, tile grid, next step, recent sales, shortcuts, alerts and disclosure); alerts capped at 2 plus "See all in your inbox"; blocks beyond the budget go behind `ShowMore`. The six shortcuts merge the brief's "Sell a Product" and "Sell a Service" into "Explore offerings" (kind filter on SC-61) and add "Learn"; this deviation from the seven shortcuts of §5C is UX-D-20. No targets, no "next rank", no recruit counts, no growth delta, no projected amount, no leaderboard (R1). "Customers with active plan" needs a definition, shown in (i): a customer with at least one subscription in `active` or `trialing` (UNVERIFIED that this is the founder's meaning of "active customers"; UX-D-04). "Sales in {period}": {period} is a tenant setting, PROPOSED DEFAULT (configurable): the current calendar month, shown in the tile label (UX-D-22); a lifetime count sits in SC-65. "Subscriptions sold, active" counts `subscription` rows in `active` or `trialing` for the member's own attributed sales (a customer can hold several, so it can exceed the customer count; 04 §4.4 `portal_self` on `subscription`). "Sales in {period}" counts the member's own attributed sales only (RLS `portal_self` on `sale`, 04 §4.5), never team sales. All figures come from server components; with scripts off the page still reads (B-MKT precedent). When `commerce.enabled` is false the page is today's SC-37.

### 7.5 SC-61/62/63 Sales center (phone)

```
Sell                                       SC-61
+------------------------------------------+
| [Offerings][My sales][My links][Tools]   |  four links (each its own route)
+------------------------------------------+
| Filter: [All v] [Products] [Services]    |
| +--------------------------------------+ |
| | [thumb] <Offering name>              | |  offering card
| | <one line>                           | |
| | {price range} · <billing>            | |  from active price plans
| | How it pays ▸     [ Share ]          | |  primary = Share
| +--------------------------------------+ |
| (7 cards, then "Show more")              |
+------------------------------------------+

Offering sales page                        SC-62
| < Sell                                   |
| <Offering name>      [Published]         |
| What it is, in your words (3 lines)      |
| Plans                                    |
|  Monthly  {price}   Yearly  {price} ...  |
| How it pays                         (i)  |  default: `commission_summary`, the approved
|  <approved rule text, no figure>         |  member-only text of this offering version;
|                                          |  no rate, no example amount
|  [only when commerce.member_rate_display |  setting on: one more line from the active
|   is on] <rule line with rate>, plan     |  plan version, with its number and its
|   version v{n}, effective {date}         |  effective date; never an example amount
|  Commission is approved when the pay     |
|  period closes. Earnings are not         |
|  guaranteed. <Earnings disclosure>       |
| Who may buy / eligibility notes          |
| Tools: scripts, banners, WhatsApp text ▸ |  SC-75 filtered to this offering
| Common questions                         |
+------------------------------------------+
| [        Share this offering       ]     |  sticky bottom bar

Share sheet                                SC-63 (BottomSheet)
|  ───                                     |
| Share <Offering name>                    |
| https://<host>/r/<code>      [ Copy ]    |  CopyButton, status "Copied"
| [ WhatsApp ] [ Facebook ] [ Share... ]   |  links to wa.me / facebook sharer,
| [ Show QR code ]                         |  navigator.share when present
| Visitors will see: <Your display name>   |  privacy preview
| Your link is personal. Do not share it   |
| for buying your own orders... (policy)   |  from own_purchase policy text
| Manage links ▸                           |
```
Rules: 04 §11.3 item 1 says only "default one per position, optional per offering", and `referral_link` is UNIQUE (tenant, code) only (04 §4.6), so "the sheet opens with the link already created" needs either a unique index per (owner_position_id, kind, offering_id) over active links, or an upsert in `POST /v1/me/referral-links` (UX-G-12; exact form in 17.1); until then creation is idempotent by `Idempotency-Key` only and the sheet lists the member's existing link for that offering first. WhatsApp and Facebook sharing are plain outbound links (`https://wa.me/?text=<encoded message + link>`, Facebook sharer URL) opened in a new tab or the system share sheet: no SDK, no third-party script, no CSP change (the CSP restricts `connect-src`, `script-src`, not navigation). The suggested WhatsApp text is the admin-approved resource text for that offering (SC-75/T9a; until then a neutral template from the catalogue: "<Offering name>: <one line>. Details: <link>") and passes the claims scan (section 15). Clicks are indicative counts from `referral_click_daily` (no IP or user agent stored, 04 §4.6); conversions are counted from sales with a hint, shown as "Sales from this link". Any resource with an income claim is refused at approval (`resource.approve`, T9a). The default source of the "How it pays" text is `commission_summary`, already returned by `GET /v1/me/offerings/:slug` (04 §15, §4.2): rule text with no rate figure. The rate-bearing rule line (a read-only rendering of the active plan rule through a `cat` facade function) is added to that response only when the tenant setting `commerce.member_rate_display` is on (approved setting, PROPOSED DEFAULT (configurable): off; NEEDS COUNSEL; 04 §10.4, 03 §8.3), and the field is absent, not null, when it is off (gap UX-G-4, narrowed to that field). The statement explanations on SC-18 are unchanged by this setting: committed lines already print the rate (`apps/api/src/modules/comp/explanation.ts` `rate`, `percentText`, `part_rate`); whether those lines should also be hidden when the setting is off is a founder and counsel question (02 G9), not decided here.

### 7.6 SC-67 CRM pipeline (phone; T10, counsel OQ-27)

```
Leads                                      SC-67
+------------------------------------------+
| [ + Add lead ]                           |  primary
| Stage:  (All) (New) (Contacted)          |  chips scroll horizontally; counts
|         (Interested) (Proposal Sent)    |  in the label: "Contacted 4"
|         (Negotiation) (Converted) (Lost) |
| Follow-ups due today  {n}  ▸             |  banner only when n > 0
| +--------------------------------------+ |
| | <Lead name>          [Interested]    | |  card: 3 fields
| | <Offering of interest> · via <source>| |
| | Next follow-up: {date}      [ ⋯ ]    | |  menu: Move to stage..., Add note,
| +--------------------------------------+ |        Set reminder, Open
| (7 cards, "Show more")                   |
+------------------------------------------+
Lead detail                                SC-68
| <Lead name>            [Interested]      |
| Contact: <phone>, <email> (member's own  |  private to the member (BR-DAT-08)
|   leads; hidden from staff except by     |
|   audited unmask)                        |
| Interested in: <offering>  Source: <...> |
| Stage: [ Interested v ]  (Move)          |  Select; never drag-only (WCAG 2.5.7)
| Reminder: {date} [Change]                |
| Notes (newest first)  [ Add note ]       |
| History: stage changes with dates        |
| [ Convert to customer ]                  |  creates customer + servicing link
| Why do I see this? ▸  (retention + who   |  notice text, NEEDS COUNSEL
|  can read it)                            |
```
>= 1024 (bp.md, Tailwind `lg:`): seven columns board (a column per stage, scroll inside), the same cards, the same Move menu; drag may be offered as an extra, never the only way. Stage list is a closed code list (X-14 no workflow builder). Purchase history and subscription info appear on the customer card after conversion (SC-21), not on the lead. Lead scoring is a never-build item (PRD-07 §5); no score, no "hot lead" label.

Add lead (bottom sheet from "+ Add lead"; the fields follow 04 §4.8 `lead`: `source`, `offering_id`, sealed name and contact (at least one of phone or email), `consent_notice_version`, `consent_at`; the Note field writes a `note` event; closes UX-G-16):

```
Add lead
| Name              [______________]       |  required
| Phone or email    [______________]       |  at least one; private to the member
| Where did you meet them?  [ Source v ]   |  closed list below
| Interested in     [ Offering v ]         |  optional
| Note              [______________]       |
| Why we ask  ▸  (notice + retention)      |  NEEDS COUNSEL (OQ-27)
| [          Save lead          ]          |
```

- Lead sources, closed code list (PROPOSED DEFAULT (configurable); labels from the catalogue, X-14 no builder): My link, In person, Phone or WhatsApp, Social media, Event, Other.
- Communication history (§8): entries in SC-68 History are typed: Stage change, Note, Contact (channel: Call, WhatsApp, Meeting, Email, Other; date; one-line summary; added through "Log a contact"), Reminder set. Newest first, dates in text.
- Reminders: one follow-up date per lead (`reminder_set` event, 04 §4.8). Delivery rule (PROPOSED DEFAULT (configurable)): in-app banner on SC-67 and the Home "Next step" card when due. `notification.topic` has no member reminder topic before E3b at T6 and E3b names `subscription` and `sale` as its examples, not a lead reminder (04 §13.2, UX-G-9), so the brief's "follow-up reminders" (§8) are the in-app banner only unless the E3b widening also adds a reminder topic (request to 04, 17.1); no WhatsApp or SMS reminder is designed.
- Customer status on SC-21 (derived from `subscription` and `sale` facts, never typed; 04 §4.8 has no stored `lead.status`; PROPOSED DEFAULT (configurable)): Active, Payment late, Cancelled, Expired, Never bought (a converted lead with no sale yet).
- Customer notes (§8): notes are `note` events on the lead (04 §4.8, 02 G13) and stay on SC-68 after "Convert to customer". A customer who was never a lead has no notes surface in any design (UNVERIFIED that the founder needs one; adding it means an object beyond 04).
- Inquiry to lead: an inquiry arriving through the member's link (`inquiry.link_id`, 04 §4.6) is shown to the member as a count only, never the inquirer's contact (UX-G-3b). It does not create a lead automatically (the inquirer's consent is to the company, OQ-27). Converted: "Convert to customer" is manual (the member knows the person); automatic matching of a first purchase to a lead by contact data would cross the privacy boundary and is not proposed (NEEDS COUNSEL).

### 7.7 SC-70 Earnings & payouts (phone)

```
Earnings & payouts                         SC-70
| [ Overview ][ Statements ][ Commissions ][ Payouts ]   <- Tabs, state in URL
+------------------------------------------+
| Earnings balance                    (i)  |
| {amount}                                 |  led_balance payee_payable (04 §8)
| Owed to you by <Company>.                |
| +--------------------------------------+ |
| | In transit        {amount}  ▸        | |  instructions pending/instructed/accepted
| | Paid to date      {amount}  ▸        | |  settled instructions
| | Owed back         {amount}  (i)      | |  clawback_receivable, minus sign
| | Approved earnings to date {amount}   | |  committed final rows and statements
| +--------------------------------------+ |
| Why it is not paid yet                   |  pay_payee_blockers + minimum (7.7 note)
|  - Payment details are missing ▸         |  each item links to the fix
|  - Below the minimum payout ▸            |  limit wording from market policy
|  - New bank details: cooling-off ends    |
|    {date} ▸                              |
| [        Ask for payout        ]         |  step-up; hidden when blocked
| A payout is sent in the next payout      |  SLA = batch cadence, not instant
| batch, after a second person approves it.|  (X-23)
|                                          |
| Latest activity                          |
|  <sale commission>  +{amount} [Approved] |  feed from /v1/me/earnings/feed
|  <clawback>         -{amount} [Reversed] |  primary text colour + minus sign
|  <payout>           -{amount} [Paid]     |
| All activity ▸   Earnings disclosure ▸   |
+------------------------------------------+
Commissions tab (SC-71): month groups; each row = sale reference, offering,
  status chip + one-line reason; tap opens the breakdown sheet (rule, basis in words,
  amount). Pending rows show NO amount unless commerce.member_pending_display is on;
  then the amount is labelled "Calculated, not final" and is never added to a total.
Payouts tab (SC-72): open request card (status), blockers, history of requests/batches.
```
Blocker sources: `pay_payee_blockers` (`packages/db/migrations/0503_b5_self_service.sql`) returns only the policy-independent reasons no_bank_details, bank_detail_cooling_off, duplicate_case, tax_profile_missing, hold and returned_payment_open. The "Below the minimum payout" reason is computed in `apps/api/src/modules/pay/selection.ts` (`below_minimum`, from `payouts.market_policy`), not by that function, and the web word list (`features/portal/format.ts:151` `BLOCKERS`) lacks `duplicate_case` (it falls back to `blocker.other`). 04 §8 and §17.1 list no API for this: UX-G-11.

Statuses use the 04 §5.2 definitions: **Approved** = after the period's second-person commit; **Paid** = the payout instruction on the statement settled (statement level, not line level, so a line reads "Approved, payout in progress" until then). The tab labels are "Overview, Statements, Commissions, Payouts". No amount-entry field exists: a request is for the full amount payable (04 §8: partial withdrawals deferred). The word "withdraw" is not used (glossary); the label is "Ask for payout". Request-driven payouts need counsel (Q-2, Q-9) before real money.

Team and referral lines (§7 "team and referral commission"): per-sale rows exist only for rules the trace can allocate; team, pool, cap, rank and matching lines, including the referral line under the 04 §14 D-15 default (sponsor-tree reading, one level), appear as period-level statement lines on SC-18 with the per-level explanation, never as a per-order row on SC-71 or SC-66 (07 D-11; 02 A2, founder acceptance not yet recorded). Disclosure (§15 "transparent earning disclosures"): the link slot exists on every earnings surface (C13); the native writer of disclosure facts for a live disclosure is open (03 N-05, 07 D-T-18), so until it exists the slot links only to a disclosure the company has published and never shows a computed figure. Payout rail: the screens assume bank transfer; a Bangladeshi member has no deliverable rail until 07 D-T-15 is decided (02 G11), so SC-72 must not imply delivery for a market with no configured rail and the wording waits for that decision.

### 7.8 SC-80 Admin offering editor (desktop >= 1280; phone shows read-only summary)

```
Products > <Offering name>   [Draft]  Version 4 of 4 (published: v3)
  Prepared by <you> · Approval needed from a different person
+------------------------------------------------------------------------+
| [ Content ][ Pricing and policy ][ Media ][ Eligibility ][ Preview ][ History ] |
+------------------------------------------------------------------------+
| Language: [ EN ][ বাংলা ]   (tabs appear when the market lists bn; UX-G-1)  |
| Kind        (•) Product  ( ) Service          Category [ Software v ]   |
| Name        [_______________________________]                           |
| Slug        [_______________]  public URL: /offerings/<slug>            |
| Summary     [_______________________________] (160 characters)         |
| Description [ rich text: headings, lists, links only ]                  |
| Features    [+ Add]  1 [______]  [Move up][Move down][Remove]            |
| Benefits    [+ Add]                                                      |
| FAQ         [+ Add]  Q [______] A [______]                              |
| Demo link   [https://________________]  opens in a new tab, no embed    |
| Testimonials [+ Add]  quote, first name, role, consent reference (req.)  |
| Claims check: no income or guarantee wording found  [Run check]          |
+------------------------------------------------------------------------+
| Pricing and policy tab                                                   |
| Plans                                                                    |
|  Code  Billing        Amount   Tax incl.  Valid from   Status            |
|  m1    monthly        {amt}    yes        {date}       Active            |
|  y1    yearly         {amt}    yes        {date}       Waiting for appr. |
| [ + Add plan ]  (insert-only: a change adds a new dated row)            |
| Commission policy for plan m1 (version 2, content hash {hash})           |
|  Pays on family   [ <family from active plan v> v ]                      |
|  Commissionable   [x]   Own purchase eligible [ ]                        |
|  Recurring        [ ] off   Max paid cycles [__] (required when on)      |
|  Refund hold days [__]   (needs a plan crediting on fulfilled)           |
|  Campaign         [none v]                                               |
|  Checks: family exists in active plan ✓   hold compatible ✓              |
+------------------------------------------------------------------------+
| Sticky action bar:   [ Save draft ]   [ Preview as customer ]   [ Submit for approval ] |
|  Publishing needs `catalogue.publish` and step-up; the person who         |
|  prepared this version cannot approve it.                                 |
+------------------------------------------------------------------------+
```
Design notes: versioned-object pattern copied from `features/plans` (list -> version page -> governance bar) and `ApprovalBar`; draft autosave (UI_UX §6.1); plan rows and policy versions are insert-only so "edit" creates a new row and the old one is shown as superseded; the controls map to `offering_version` and `price_plan` (04 §4.2) and the policy JSON (04 §7.2), with the fields not drawn in the wireframe listed in the table below, so no required field lacks a control and no control exists without its API route (guidelines §6.4). A "Claims check" runs the same word list as section 15.2 against all text fields before submit and blocks submit on a hit (the check is advisory to the human decision, an indicator not a verdict, X-10). The Preview tab renders SC-50 for customer and SC-62 for members from the draft payload. Phone: the page opens read-only with a pinned approval card for approvers (section 8.5); editing is desktop.

Fields not drawn above and their controls:

| Field (04) | Control |
|---|---|
| `offering.delivery_mode` (access, license, project, retainer) | Select beside Kind on the Content tab, options from the API code list |
| `price_plan.market_id` | Market Select in the plan dialog (preselected when the tenant has one market) |
| `price_plan.sku` | read-only after save, shown in the plan dialog with a note on the `:r` and `:nc` variants (04 §7.1) |
| `billing_model`, `interval_unit`, `interval_count`, `trial_days` | Billing Select; interval fields appear for recurring only; Trial days optional |
| `currency`, `tax_inclusive` | currency read-only from the market; "Tax incl." checkbox (drawn) |
| `valid_to` | "Ends on" date in the plan dialog, set-once |
| `family` | "Pays on family" Select (drawn in the policy block) |
| policy `volume_per_unit` (`from` amount or fixed, `minor`) | "Volume per unit" Select plus amount, policy block |
| policy `first_sale.basis` (full or none) | "First sale pays" Select, policy block |
| policy `repurchase_allowed`, `max_quantity` | checkbox and number, policy block |
| `eligibility` (participant types, agreement version, optional course) | the Eligibility tab: three controls |
| `commission_summary` (member-only text) | Content tab, "How it pays (members only)" textarea, passes the claims check; text only, no figure (04 §4.2: non-numeric), so the check also rejects digits and `%` in this field (PROPOSED) because a rate typed here would bypass `commerce.member_rate_display` |
| `media` | Media tab (`FileDropZone`) |

### 7.9 Learning center (SC-73, SC-74, SC-102)

Master §10 topics mapped to courses (a course `code` is tenant data, none shipped) and learning paths. The path tag is `course.audience` (`beginner`, `experienced`, `all`; 04 §4.8, matching 06 TF-LRN-06 "ordered course list per audience tag"), so a path is a property of a whole course; a lesson-level tag is not designed (UX-G-13 follow-up) and "both" in the table below means `all`. A §10 topic is a course: 04 has no separate category level, so the "Category" grouping of earlier drafts is dropped unless the founder wants nested topics (UX-G-13).

| §10 topic | Course `code` (example; tenant data) | Path (`course.audience`) | Notes |
|---|---|---|---|
| Getting-started guide | `start` | Beginner (default "Start here") | first item of the Beginner path |
| Product knowledge | `products` | both | tagged per offering |
| Service knowledge | `services` | both | tagged per offering |
| Sales training | `selling` | both (advanced modules Experienced) | |
| Digital marketing training | `marketing` | Experienced | |
| Customer communication | `customers` | Beginner | |
| Lead generation | `leads` | Experienced | |
| Closing techniques | `closing` | Experienced | |
| Referral-system tutorials | `links` | Beginner | |
| Commission explanations | `earning` | Beginner | reads plan rule text only, no income examples (C1) |
| FAQ | (FAQ area) | both | accordion at the foot of SC-73, native `<details>` |

Path selection: self-chosen on SC-73 with a segmented control Beginner / Experienced; default Beginner while the onboarding item "Start learning" is open. No placement test and no scoring. The choice lives in the URL; 04 stores no preference (a remembered choice is deliberately not designed).

SC-74 lesson blocks (04 §4.8 `lesson`: `title`, `body_md`, `video_url`, `sort`): heading, Markdown body (rendered without raw HTML), outbound video link (https, opens in a new tab, no embed; hosting is 07 D-T-35, OPEN; 04 stores no caption field), a "Resources for this offering" link to SC-75 (04 `lesson` has no downloads column, so a per-lesson download is a UX-G-13 follow-up), "Mark as done" (a `lesson_progress` fact), next lesson link, and the optional quiz step only if the founder approves quizzes (below).

Quiz step (UX-D-17; PROPOSED; 04 §17 T9 says "no quiz engine at first", so it ships after the first lessons):

- Question types: single choice, multiple choice, true or false. One question per screen, `fieldset` + `legend`, arrow keys in a radio group, live region "Question 2 of 5", focus moves to the question heading on each step, no timer, Back allowed, answers saved per question.
- Pass mark and attempt limit are tenant settings: PROPOSED DEFAULT (configurable): 80 % correct, unlimited retries.
- Feedback after submit: per question right or wrong in text with icon, plus the author's explanation; no colour-only signal, no celebration (R4), no refused words (15.2).
- Result stored as a completion fact: passed, score, attempt count, date. 04 §4.8 designs no quiz, score, attempt or certificate table: quizzes and certificates are deferred with 07 D-T-27, UX-D-17 and UX-D-18, all OPEN, so this quiz step is a design held for that decision and nothing here is scheduled in 06 beyond the one-line TF-LRN-06.
- SC-102 authoring fields (04 §4.8): course (`code`, title, audience, order, one offering or none); lesson (title, Markdown body, video link, order). Quiz fields (question text, type, options, correct option(s), explanation, pass mark, attempt limit) are not in 04 and stay deferred. Publication follows 04: one `learning.manage` action with the claims scanner run first and no second approver (PROPOSED in 04); earlier drafts of this document assumed the two-person SC-80 pattern, and if the founder wants it `course` needs an approval column (UX-G-13).
- If quizzes are deferred, SC-74 ships with "Mark as done" only; UX-D-17 records the deferral with the trigger "T9b exit review".

SC-102 (desktop; draft and claims check as SC-80; publication per 04 §4.8, no second approver, PROPOSED):

```
Learning > <Course title>   [Draft]  Version 1
  Published by a `learning.manage` holder after the claims check (no second approver, PROPOSED)
| Course   Code [____] Title [____________]  Order [__]                     |
|          Audience ( ) Beginner ( ) Experienced ( ) All   Offering [ none v ] |
| Lessons  1 [ Title ]  Body [ Markdown ]  Video link [https://____]        |
|            [Move up][Move down]                                           |
|            (quiz rows appear only if UX-D-17 approves quizzes)            |
| Claims check: no income or guarantee wording found  [Run check]            |
| [ Save draft ]   [ Preview as member ]   [ Submit for approval ]           |
```

Completion certificate (§10, UX-D-18). The portal catalogue test `i18n.test.ts:55-56` is titled "never calls a tax statement filed or certified (PLAN §5)" and fails any catalogue value matching `filed|certified|certificate|zertifiziert|bescheinigung`; it was written for tax statements and also blocks `certificate` on learning keys. Options:
  - **A**: scope the guard to tax and statement keys and allow `certificate` on `learn.*` keys (test change, recorded under E-ADR-16).
  - **B**: keep "Completion record" as the in-app label and offer a downloadable PDF titled "Certificate of completion" generated outside the portal catalogue (its own strings, not under `features/portal/i18n`).
  - Default: **B**, because it delivers the brief item without editing a guard test; the PDF states only member name, course title, completion date and issuing company, and never "accredited", "official" or "verified" (policy of `8a55d7d`, `b2931ad`). Wording NEEDS COUNSEL; a PDF generator is not in 04 (UX-G-13).

### 7.10 Resource center (SC-75, SC-76, SC-101)

Master §11 asset types mapped to storage type and share action. Fields follow 04 §4.8 (closes UX-G-14): `resource.kind` is one of 12 codes (`banner`, `social_post`, `product_video`, `service_promo`, `sales_presentation`, `brochure`, `pricing_document`, `demo_link`, `sales_script`, `whatsapp_message`, `email_template`, `faq`), `resource_version` carries `title`, `locale`, `valid_until`, `body_text`, `asset_id` or `link_url`, and a version is visible to members only after a `resource_event` of type `approved` (approval is publication; `resource.approve`).

| §11 asset | Storage type | Share action on a phone |
|---|---|---|
| Promotional banners | image | Download; `navigator.share` with the file when `navigator.canShare` allows |
| Social posts | text (+ optional image) | Copy; WhatsApp link; Facebook link |
| Product videos | outbound link | Copy link; WhatsApp link (no embed, R6) |
| Service promo content | text or image | as social posts |
| Sales presentations | file | Download; share file when allowed |
| Brochures | file | Download; share file when allowed |
| Pricing documents | file | Download; plan prices only, never commission figures (C3) |
| Demo links | outbound link | Copy; Open |
| Sales scripts | text | Copy |
| WhatsApp messages | text | Copy; `https://wa.me/?text=` link |
| Email templates | text (subject + body) | Copy subject, Copy body; `mailto:` link |
| FAQ | text (question + answer) | Copy |

File limits: T1 assets are images only; T9a widens `asset.kind` to add `file` with `application/pdf` only (04 §4.8), so presentations, brochures and pricing documents are PDF by default and other office formats are not designed. Product and service promo videos are `link_url` only (no embed); where video is hosted is 07 D-T-35 (OPEN).

Admin management per offering (§11): the SC-101 list filters by offering and kind. 04 gives a resource one `offering_id` or none (general); the multi-offering selector drawn below needs either one resource per offering or a join table, a T9a PLAN choice (04 §4.8), and defaults to one offering or General until then.

Share per kind: text = Copy and the WhatsApp deep link; image or PDF = Download plus the system share sheet when available; outbound link = Copy and Open. States: SC-75 empty "No resources yet"; per offering "No resources for this offering yet. The company has not added any."; expired resources are hidden.

SC-101 admin (desktop):

```
Marketing resources > <Title>   [Draft]  Version 2
  Prepared by <you> · Approval needed from a different person (resource.approve)
| Kind        [ WhatsApp message v ]      (12 kinds)                       |
| Offerings   [x] <Offering A>  [ ] <Offering B>  [ ] General (all)       |
| Title       [_______________________________]                           |
| Content     text: [ textarea ]  |  file: [ FileDropZone ]  |  link: [https://______] |
| Language    [ EN v ]        Valid until [date] (optional)               |
| Claims check: no income or guarantee wording found  [Run check]         |  blocks submit on a hit
| Status      Draft > Submitted > Approved or Rejected > Retired           |
| [ Save draft ]   [ Preview as member ]   [ Submit for approval ]        |
```

### 7.11 Member landing page v1 (§6 "personalized sales landing pages")

Data and routes exist in 04: table `landing_profile` (04 §4.6), `/m/<code>` (04 §11.3 item 7), `GET/POST /v1/me/landing-profile` (04 §15), `GET /v1/public/landing/:code`. This section adds the screens.

- Public `/m/[code]`: the published offering page (SC-50) with a strip "Shared by <display name>" and optionally one message chosen from a closed list (`message_code`, set in code; labels from the catalogue). No contact button, no photo (a photo is personal data: PRV registration and consent first; `asset` exists from T1 for catalogue images only, 04 §4.6), no commission or earnings figure, no free text.
- Member side: a card "Your landing page" on SC-64: Display name (member-entered; passes the claims scanner), Message (Select from the closed list), a consent checkbox with the notice text (NEEDS COUNSEL), "Preview", "Withdraw". Publication needs the recorded consent; withdrawal restores the plain page.
- Not in v1 (UX-D-21): member photo, bio, contact buttons, free-text greeting. Trigger to revisit: counsel clearance of a member public profile and a PRV registration of the photo (04 §4.6).

### 7.12 Manual payment variant (SC-52, SC-53, SC-89)

Until AQ-01 clears, adapters are sandbox and manual only (04 §4.3). Provider and method names are data from the configured providers, never shipped in code, and are NEEDS COUNSEL / AQ-01.

```
Pay by bank transfer                       SC-52 variant
| Transfer {amount} to:                    |  instructions from tenant data
|  Account name   <name>                   |  (provider config / SC-103), never in code
|  Account number <number>      [ Copy ]   |
|  Reference      <order reference> [Copy] |  from checkout_session
| Use this reference so we can match your payment.
| Your bank's transfer reference (optional)|
| [______________________________]        |
| [      I have sent the payment      ]    |  primary
```

SC-53 state "Waiting for confirmation": "We will email you at a***@b.com when we have matched your payment. Reference <ref>." plus a "Check again" button. Staff confirm on SC-89 (second person); SC-53 then shows "Payment received" and the order email follows. Method chooser: a radio list "Pay with" built from the configured providers; when only one method exists the chooser is hidden and a line states the method. 04 §4.3 designs the manual collector (the customer pays the company's account and quotes a reference; staff record receipt with an evidence document; a different person approves; only `manual_approved` creates the sale), but `checkout_session.state` is `open|completed|expired|cancelled` and the unique index that stops a double submit covers `state='open'` only, so "I have sent the payment" has no state, no instruction content and no field for the customer's own transfer reference (open, UX-G-18; exact request in 17.1). Live collection (T11a) adds no screen: collector secrets are sealed in `payment_collector` (04 T-ADR-10) and no screen renders them; staff bind a collector through `POST /v1/payment-gateways/:providerConfigId/configure` (UNVERIFIED that the existing Integrations screen can show a provider of kind `payment`).

### 7.13 Links, funnel and the general link (SC-61, SC-63, SC-64)

- General personal link (§6 "personal referral links"): `referral_link kind=sale`, `offering_id` null, landing on SC-48 or SC-49. It is the first card in SC-64 and what the Home "Share a link" tile opens; the sheet carries a "Choose an offering" switch to swap to a product or service link (`offering_id` set).
- Member invite link (`kind=member_invite`, OFF until UX-D-16 and counsel): when on, it appears as "Invitation link" in the SC-20 header and as the second card in SC-64; never on Home, Sell or the public pages.
- Funnel per link (SC-64 card, SC-61 "My links" segment), each column with an (i) definition: **Clicks (indicative)** = visits to `/r/<code>` excluding known preview crawlers (04 §11.3 item 9), not people; **Inquiries** = count of `inquiry` rows captured through this link (never contact data); **Sales** = sales attributed through this link; **Active subscriptions** = subscriptions from those sales in `active` or `trialing`. The Home "Sales in {period}" tile (i) also states "{n} inquiries from your links". No conversion rate and no ranking across members is shown (BR-HON-01); a per-link ratio is not shown because clicks are indicative.

### 7.14 SC-77 Customer quote page (phone; T7; `/quote/<token>`)

MP §4 and §13 services: the customer accepts a quotation and tracks the service order before any sale exists. Data and routes are 04 §4.8 and §15 (`order_access_token.quote_id` with scopes `quote_view` and `quote_accept`, `quote_event`, `GET /v1/public/quotes/:token`, `POST /v1/public/quotes/:token/accept`). The customer has no account (R9).

```
Quote                                      SC-77
+------------------------------------------+
| [logo] <Company name>                    |
| Quote <reference>, version {n}           |  h1; issued {date}, valid until {date}
| <Service name>                           |
| What is included                         |
|  <scope text from the quote version>     |
| Milestones                               |  from `quote_milestone`; amounts are
|  1 <title>   {amount}   <due condition>  |  server data, never typed by the customer
|  2 <title>   {amount}   <due condition>  |
| Total {amount} (tax line per market)     |
| Terms ▸   Refund policy ▸                |  the versions that will be recorded
| [     Accept quote (version {n})     ]   |  primary; confirm step before it is sent
| Questions? <support line from SC-103>    |  no Decline control: 04 has no public
+------------------------------------------+   decline route (R5)

After accepting                            same URL
| Accepted on {date}  [Accepted]           |
| [   Pay milestone 1: {amount}   ]        |  creates the first milestone checkout (SC-52);
|                                          |  contact is collected there, not here
After the first payment
| Stage:  Accepted > In delivery >         |  derived from `quote_event`: in_delivery,
|         Delivered > Closed               |  delivered, closed, cancelled
| 1 <title>  {amount}  [Paid]              |  milestone chips: Paid, Invoiced, Not yet
| 2 <title>  {amount}  [Invoiced]  [ Pay ] |  invoiced; Pay only for an invoiced one
| Order details and receipts ▸             |  SC-54 for each paid milestone
```
Rules:
- Idempotent acceptance: pressing Accept twice records one `accepted` event (UNIQUE `(quote_id, type)` for `accepted` and `declined`, 04 §4.8). The request names the version shown; if staff issued a newer version the answer is 409 and the page says "A newer version of this quote exists. Reload to see it." and shows nothing as accepted.
- Unknown, expired or revoked tokens show the same neutral page as SC-54: "This link does not work. Ask <Company> for a new one." (04 §11.4, generic 404). Expiry is a plain date, never a countdown (C6). The page sends no-referrer, no-store and noindex headers.
- No participant exists for an unpaid quote: the buyer is created at payment success (04 §4.8), so an accepted but unpaid quote leaves no customer record in SC-93.
- The page never shows the delivery assignee (a staff user, `service_assignment`) or another customer's data, and carries no commission figure, no member name and no "shared by" strip.
- "Accept quote" commits the customer: confirm step (WCAG 3.3.4), the acceptance wording and the effect on the customer terms are NEEDS COUNSEL (03 §11, Appendix A: outlines only; no counsel text exists in the repo). Whether acceptance on a token page is wanted at all, or staff record acceptance from the customer's reply, is decision UX-D-26 (default: token page, as 04 §4.8 designs).
- States to design: loading (server-rendered, none), error (neutral page above), a closed or cancelled quote (stage shown, no Pay control), partial payment of milestones (chips above).

---

## 8. Mobile-first rules

### 8.1 Layout and navigation

| Rule | Spec | Source / status |
|---|---|---|
| Design widths | 360 first; reflow at 320; check 360, 390, 768, 1024, 1280, 1440 (TS-55 matrix) | UI_UX §7-8 |
| Member bar | 5 items, labels always visible, bottom bar `md:hidden` (Tailwind `md:` = 768) so it shows below 768; top bar from 768; icon 20 px; target >= 44 px (existing 56 px) | `features/portal/shell.tsx` |
| Bar vs More | Anything beyond five is reached from More, from a Home shortcut or contextually; never a sixth slot, never a hamburger on the portal | UI_UX §4.4, C-11 |
| Public pages | No bottom bar; a sticky bottom action bar with exactly one primary button on SC-50 and SC-52; header holds logo and language only | new |
| Safe areas | `.pt-safe`/`.pb-safe` on bars and sticky bars (exists in `globals.css`) | exists |
| Bottom sheets not drawers | Filters, share, line explanation, stage change use `BottomSheet` (< 1024), side panel >= 1024; <= 80% height; button and swipe close; focus managed | UI_UX §6.4 |
| Primary action reach | in the lower half of the screen (sticky bar or last block); never only top-right on phone | UI_UX §4.4 |
| Pull to refresh, no polling | pages refresh on user action; no timers except the existing portal behaviour; payment result uses a "Check again" button | UI_UX §7 |
| Installable | optional (UX-D-23; not in the brief, repo origin X-15 / UI_UX §4.4). If built: web app manifest and a minimal service worker for `/portal` scope that caches only the static app shell and a generic offline page; it never caches earnings, statements, sales, customer or lead pages (shared phones), the cache is cleared at sign-out, and money actions are never queued offline. If not built, drop it from T4. **Today none exists** (audit 09: grep zero for `manifest`, `serviceWorker`) | UI_UX §4.4, X-15; proposal T4 |

### 8.2 Cards replace tables

Phone rule: no horizontal-scroll table on any member or public page; staff tables reflow too (`DataTable stackOnPhone`, default true for all new tables). Card = title line (the row's link), two or three decisive fields, a status chip, an overflow menu or "Details" for the rest, 44 px targets, 8 px apart, at most seven cards then "Show more" (`SHOW_FIRST`).

| Table-like content | Phone card shows | Behind "Details" | bp.sm (600-1023) | md+ (>= 1024) |
|---|---|---|---|---|
| My sales (SC-65) | offering, customer first name, date; amount + status chip | reference, plan, cycle, commission lines | 2-column cards | table with sticky first column |
| Customers (SC-21) | name, active/late chip, last order date | offerings bought, subscription renewal date, servicing period | 2-column cards | table (exists) |
| Network (SC-20) | name, status chip, joined date | contact (only if policy allows), reference | list | list + node panel |
| Commissions feed (SC-71) | sale reference + offering, status, signed amount | rule and basis (sheet) | list | table |
| Plan comparison (SC-51) | stacked plan cards; "Compare" as definition list | feature-by-plan matrix | cards | `<table>` |
| Admin: sales, payments, subscriptions, inquiries | reference/customer, amount, status chip | all columns | cards | table |
| Pipeline (SC-67) | stage chips + cards | notes, history | cards | 7-column board |

### 8.3 Forms

One question group per screen for members (UI_UX §6.1); labels above; errors under the field and in an `ErrorSummary`; values kept locally on connection loss; correct `inputmode` and `autocomplete` tokens (`email`, `tel`, `name`, `one-time-code`, `new-password`/`current-password`); paste and password managers allowed; no cognitive tests; submit label names the action; money fields show currency once; checkout shows a confirm line before redirect (WCAG 3.3.4); idempotency key per form instance (existing `newIdempotencyKey`) on portal and staff forms, server-derived keys on public forms (04 §9.3).

### 8.4 Effortless sharing (§14)

Share is one tap from Home (shortcut tile), Sell (offering card) and the offering page (sticky bar); the sheet opens with the link already created (idempotent once UX-G-12 is resolved; see 7.5) and Copy focused. No account step, no form. QR code is on demand (lazy import) so the bundle cost is paid only by members who open it.

### 8.5 Staff on phones

UI_UX §7 designs only three phone tasks (SC-02 commit, SC-03 batch approval, SC-14 vendor access decision) and requires the notice "This page works best on a larger screen" for everything else; the notice is **not implemented** (grep zero, audit 09 §2.2). Proposed additions to the phone-designed set, all using `RequestCard` + pinned approval bar + step-up, one decision per screen: publish/price/policy approval (SC-82), refund decision (SC-90), manual payment confirmation (SC-89), integrity flag decision (SC-86), payout request review (SC-98, read-only list plus link to the batch). Everything else stays desktop with the notice.

---

## 9. Onboarding script: structure and headings (simple language)

Format: up to eight screens at `/portal/start/[step]`, 2-4 short sentences each, grade-school words, one inline SVG, one optional (i) fact, Back/Next/Skip. Full wording is written with the founder and counsel after D-01; this is the structure. Every heading below must exist in the `en` catalogue first, then `bn` and `de` (R7). Only step 5 is server-gated (hidden when invitation links are OFF or the market gate disallows multi-level plans, 04 §12); step 6 always shows. The progress counter reads "Step n of N" with N computed from the visible steps (8, or 7 when step 5 is hidden), and the final screen is "the last step", not "step 8".

| Step | Heading (en) | What it must say (facts only) | Claims guard |
|---|---|---|---|
| 1 | Welcome to <Company> | who the company is, in one sentence; what you can do here | no "opportunity", no income words |
| 2 | What we offer | products and services in plain categories; "you sell real products to real customers" | list comes from published offerings (data) |
| 3 | How selling works | your link -> customer buys on the company page -> the company delivers -> you see the sale | no "passive" |
| 4 | How you earn | commission comes from customer purchases under the company's plan; plan rules visible per offering; approved when the pay period closes; not guaranteed | links to earnings disclosure (BR-HON-02) |
| 5 | People who join through your invitation (conditional) | what the network page shows and does not show; you are paid on sales, not on joining; no joining fee | counsel text; hidden until cleared (X-17, X-20) |
| 6 | Your customers | where customers appear; what the company shows you about them; privacy limits | contact visibility per tenant setting |
| 7 | How and when you are paid | earnings balance, payment details, pay periods, "Ask for payout", minimum and holds explained from market policy | no "instant" (a word removed from the static site by `8a55d7d`/`b2931ad`, audit 10 §3.4); cadence words come from market policy data only |
| 8 | Your first action | derived checklist (7.3) and the Share button | none |

Always-visible footer on every step: "Earnings are not guaranteed" and a link to the earnings disclosure when one is published. Walkthrough tooltips = (i) Popovers anchored to Home elements on first visit (hero, Share, Next step); at most three; dismissible; no auto-advance; "seen" kept in localStorage only (per-viewer convenience, never relied on; wrapped in try/catch) while server-side completion is derived (UX-G-2).

### 9.1 Draft copy, illustration briefs and tooltips (PROPOSED en draft; checked by hand against the refused words in 15.2; final wording with the founder and counsel)

Each step is at most 3 short sentences. `<...>` is data. Step 5 is NEEDS COUNSEL in full. Every string must exist in the `en` catalogue before any other locale (R7).

| Step | Draft text (en) | (i) fact | Illustration brief (one inline SVG line drawing, <= 2 KB, decorative) |
|---|---|---|---|
| 1 | "Welcome to <Company>. <Company> offers <category names from published offerings>. You can share them with people who may want them." | none | outline of a shop front |
| 2 | "Here is what you can share today: <offering names>. Each one has a page that explains it to your customer. You do not need to explain the company yourself." | none | three plain product tiles, no logos |
| 3 | "You share your link. Your customer opens a page about the product and buys it. <Company> delivers it and records the sale. You see the sale in your account." | none | four boxes joined by arrows |
| 4 | "When a customer buys through your link, <Company> pays you a commission by the plan's rule. You can read the rule on every offering. A commission is approved when the pay period closes." | "Commission is not paid at once. Earnings are not guaranteed." | a calendar page with a tick |
| 5 (NEEDS COUNSEL) | "If your company allows it, you can invite people to join. The Network page lists the people who joined through your invitation. You are paid on sales of products, not on people joining." | "You do not see how much anyone sells." | two outline figures joined by a line, no money |
| 6 | "People who buy through your link appear under Customers. You see what they bought and whether their plan is active. Contact details show only if your company allows it." | "Why can I not see more? Your company decides what you see." | a list with a person icon |
| 7 | "Your earnings balance is what <Company> owes you. Add your payment details so a payout can be sent. A second person at <Company> approves each payout." | "<minimum and holding rules from market policy>" | a document with a lock |
| 8 | "Pick one offering and share your link. You can come back to this list at any time." | none | a chain link with an arrow |

Illustration rules: no photographs, no money, coins or rising charts (R4, R1). Home tooltips (three `Popover`s on an (i) button, tap to open, anchors named, "seen" kept per 9 above):

| Anchor | Text (en draft) |
|---|---|
| hero "Earnings balance" (i) | "This is what <Company> owes you and has not paid out yet. It is not a bank account." |
| "Share a link" button | "Tap to get your personal link. Send it to a person who may want a product." |
| "Next step" card | "This shows the next thing to do. It goes away when you have done it." |

---

## 10. Network view: list first, tree second (§9, BR-HON-01, portal privacy rules)

### 10.1 What the data and rules allow today

| Fact | Source |
|---|---|
| Member sees the sponsor tree below own position only, named to `named_depth` (setting `genealogy.visibility_policy`, 1..20, safe default 1 while unset) and counts per deeper level; outside the downline the answer is the same 404 as "not found" | `apps/api/src/modules/gen/team-routes.ts:48-99`, `gen/downline.ts:visibleFields`, audit 04 §3.7 |
| Fields per depth: self = all; depth 1 = name, ref, status, `enrolled_on`, masked contact only if `contact_for_personally_sponsored`; depth 2..N = name, ref, status | audit 04 §3.7 |
| Existing page comment: "Never volume rankings, head counts per leg, totals of the network or portraits" | `features/portal/team.tsx:24` |
| TS-53 scans SC-20 and SC-21 (R1 regex) | `team-rank.test.tsx:176-186` |
| Staff tree explorer exists (SC-07) and stays staff-only | audit 09 §2.1 |
| `participant`, `position`, `relationship` have no portal RLS; scoping is route SQL only (audit 04 §3.7) | audit 04 |
| Placement tree is an engine concern and never shown to members: the downline search follows only `relationship.kind = 'sponsor'` | `apps/api/src/modules/gen/team-routes.ts` (search CTE `r.kind = 'sponsor'`), `gen/downline.ts` |

### 10.2 Design

| Master ask (§9) | Design | Rule honoured |
|---|---|---|
| View direct referrals | SC-20 list "People who joined through your invitation": card per person: name, status chip (mapping in 10.3), joined date; sorted by name or join date only | BR-HON-01; sorting by performance refused |
| Complete network | beyond `named_depth`: "Level 3: {n} people" count rows (exists) with the policy sentence "Your company decides how much of your network you can see." | BR-DAT-03; counts only |
| Understand structure | a one-screen explainer (text in 10.3) and a "Who invited you" line | plain glossary (4.6) |
| Individual member performance | **not shown** for downline members. A member's own performance is on Home and My sales | X-01; BR-HON-01 |
| Team sales, team commissions | no team totals on the network page. (UI_UX §5.5 SC-20 spec text allows "n people · volume v (totals only)" beyond the named depth; the built page shows counts only and its header forbids network totals, so adding volume is a deliberate decision, UX-D-05.) Team-based pay appears only as committed statement lines with per-level explanation (SC-18, `comp/explanation.ts`). Default (no exception): the customer-based aggregate block in 10.3; volume totals and recruit counts are the UX-D-05 exceptions, see 11 | `team.tsx:24`; X-02 |
| Active vs inactive | status facts from `position.status` (pending, active, suspended, terminated; `POSITION_STATES`, `features/portal/team.tsx:29`): a status chip and a filter, no activity scoring; mapping in 10.3 | FR-PAR-005; X-10 |
| Network growth | not shown (no deltas, no "new this month" count, no chart) | BR-HON-01, X-17 |
| List view + visual tree, tree not primary | `View: List / Tree` toggle at md+ only, default List; Tree = APG tree widget (arrow keys, expand/collapse), lazy by level, nodes limited to `named_depth`, deeper levels shown as non-expandable count nodes; no canvas, no portraits, no leg bars, no export; keyboard operable and with the same data as the list; phone has no tree (list drill-in, UI_UX §4.4) | UI_UX SC-20; audit 11 line 170 ("lazy tree with node panel allowed; whole-tree canvas as sole view refused") |
| Focus on sales rather than recruiting | page sits under More; Home and Sell never mention joining; public pages never mention it | §9, §15 |

### 10.3 Status mapping, explainer and the customer-based team block

| `position.status` | Chip (en) |
|---|---|
| pending | Not started |
| active | Active |
| suspended | Paused |
| terminated | Ended |

The (i) beside the chips reads: "This shows the status of the person's account, not how much they sell." A "sold in the last {n} days" flag would be a customer-based activity signal; it is not part of the default and needs UX-D-24.

Explainer text (3 sentences, glossary words of 4.6; en draft): "This page lists the people who joined through your invitation. You see the names your company allows you to see, and only a count for people further away. You do not see how much anyone sells."

Customer-based team block (default for the "team sales" and "network performance" asks; basis: audit 11 CF-05 "show customers served, repeat orders, active subscriptions sold (customer-based, FR-DIST-005/009 pattern); drop recruit counts and rankings; team counts only as privacy-limited aggregates", and UI_UX SC-20 "n people · volume v (totals only)"): two aggregate lines in the SC-20 header, "Customers served by your network {n}" and "Active subscriptions in your network {n}". No per-person split, no trend or delta, no ranking, no chart; words checked against TS-53. It needs an aggregate API 04 does not list (UX-G-19), counsel on aggregates beyond the named depth (BR-DAT-03), and it changes the existing page comment that refuses "totals of the network" (`team.tsx:24`), so it is recorded under UX-D-05. A staff-only per-member sales record stays on the SC-09 member tab (11.2). Volume totals and recruit counts remain exceptions.

States to design: stale read model ("Team view is updating after a change. Showing structure as of {time}", UI_UX §6.6), nobody below ("No one has joined through your invitation yet." plus no prompt to recruit), outside downline (generic not found), terminated own position (existing).

Bangladesh and counsel: the entire page, its nav entry, SC-69, the customer-based block above and onboarding step 5 are server-gated by `plan.single_level_markets` (04 §10.4, §12): the gate is an allow-list over measures and bonus kinds, so for a listed market the plan itself cannot carry team volume, level pay or a pool over team measures and the page is absent, not only when the six multi-level kinds are missing. The residual gap (a pool or cap over personal measures is still allowed) is NEEDS COUNSEL (AQ-BD-01). The hide rules in 03 §4.10 must stay equal to this gate (edit owed to 03, 04 §19.2); this document follows 04. Whether any sponsor-based visibility is lawful in a Bangladesh market is NEEDS COUNSEL (X-20/DEC-20, AQ-13).

---

## 11. Dashboard metrics versus BR-HON-01: conflict notes and proposed resolution

Master §5C, §9, §13 ask for figures that collide with BR-HON-01/X-01 ("hard", only the founder can relax it, K-4), X-02/BR-HON-02, X-03, TS-53 and the dashboard field scan. The binding decision is recorded in `07_OPEN_DECISIONS_AND_CONFLICTS.md`; this table is the UX proposal that needs no exception unless marked.

### 11.1 Member dashboard (§5C)

| Master metric | Collision (rule and scanner) | Proposed treatment (default, no exception) | Optional exception (founder decision, counsel) | Data |
|---|---|---|---|---|
| Total earnings | X-02/BR-HON-02: only real payouts and committed data, include zero earners, link disclosure (CF-07 "conditional") | "Approved earnings to date": sum of committed `final` rows/statements, past tense, no comparison, disclosure slot | none needed | `/v1/me/earnings` |
| Available balance | X-03/K-7: "wallet" word fails build; stored value refused | "Earnings balance" = `payee_payable` derived from the obligations ledger; caption "Owed to you by <Company>" | none; wallet semantics stay refused | `led_balance` via DEFINER wrapper (04 §8) |
| Total sales | none (factual) | "Sales in {period}": own attributed sales, count and amount; {period} = tenant setting, PROPOSED DEFAULT (configurable) current calendar month (UX-D-22); lifetime total in the SC-65 header | none | `sale` (`portal_self`) |
| Active customers | none (factual); definition missing | customers with an active or trial subscription, with (i) definition (UX-D-04) | none | `/v1/me/customers` + `subscription_active` |
| Total referrals | BR-HON-01 "recruit counts as rankings"; X-17; CF-05 | **No home tile.** The count lives on the Network page as "{n} people" in the list header; no delta, no ranking, no target | founder may allow a plain count tile; still never ranked or trended | `/v1/me/team` |
| Network performance | BR-HON-01 (no performance ranking), `team.tsx:24` ("totals of the network"), dashboard field scan for the stems `rank` and `leader` | **Replaced** by a "My network" shortcut, Network list facts (10.2) and the customer-based aggregate block (10.3, default, UX-G-19) | optional: aggregate committed team volume per level, totals only, no per-person split, no trend (must change the `team.tsx` refusal and needs a test change recorded under E-ADR-16) | none new |
| Active subscriptions sold | none | "Subscriptions sold, active {n}" tile: count of `subscription` rows in `active` or `trialing` for the member's attributed sales; differs from the customer count when one customer holds several | none | `subscription` via customers |
| Pending commissions | X-02 + UI_UX §0 "open periods show status, never an estimate"; TS-53 bans the word "estimate"; CF-06 hard/conditional | "Waiting for period close {n}" with next close date. **No amount.** DB-enforced: `sale_commission` rows of kind `estimate` are invisible to members unless `commerce.member_pending_display` is on (04 §4.5) | D-04: turn the setting on; UI then shows a second line "Calculated, not final {amount}" excluded from the Earnings balance and from every total, plus disclosure link | `sale`, `sale_commission` via RLS |
| Recent transactions | none; "transaction" word reserved for the sale reference | "Recent sales" feed (<= 3 on Home) with status chip and reason | none | `/v1/me/sales` |
| Performance bonuses / campaign incentives (§7) | X-01 "earn up to"; TS-53 | shown as committed statement lines after the run; a campaign appears as a banner on the offering page ("Campaign <name>, {from} to {to}: <rule sentence>") with no amount example | none | policy `campaign` content (04 §7.2) |
| Shortcuts (Explore Products, Sell a Product, Sell a Service, Share Referral Link, My Customers, My Network, My Earnings) | none | six shortcuts on Home (one filled "Share a link", five outline): "Sell a Product" and "Sell a Service" are one "Explore offerings" with a kind filter, plus "Learn" (UX-D-20) | none | - |
| Rank chip | exists; "next rank" refused | keep the paid-as rank chip (exists), never "next rank" | none | `/v1/me/rank` |

### 11.2 Staff analytics (§13)

| Master metric | Collision | Proposed treatment |
|---|---|---|
| "Member sales performance" | X-01 forbids leaderboards "anywhere in UI or API"; `rpt/dashboards.test.ts` regex bans fields containing `rank`, `leader`, `target`, `estimate`, `potential`, `projection` | per-member sales totals appear on the member record (SC-09 tab) as a record, default sort by name, no rank or "top" column; the dashboard shows a **distribution** (count of members per sales band including zero, bands as tenant data) in the shape of the SC-40 disclosure; API field names avoid the banned stems |
| Referral conversions | none (counts of sales with a link hint over clicks) | clicks are indicative (04 §4.6), conversions from orders with a hint, shown with definitions |
| Commission expense, refund rate, MRR, ARR, retention, renewals, revenue by product/service | no definitions exist (audit 11 CF-24); words "target"/"project" must be avoided in labels | definitions written first (T8) and shown with (i); label "Services revenue", not "project revenue" |
| Network growth | X-17, X-01 | not shown to members; staff may see operational counts only where the API returns them (audit 04: staff deltas allowed only when API returns them) |

Resolution summary for doc 07: (1) accept the default column above (no exception) as the baseline design; (2) D-04 (pending-amount display) stays an explicit, default-off, RLS-enforced switch; (3) the "team sales totals" exception is not required by any journey in §18 and is not recommended before counsel; the customer-based block of 10.3 is the default instead.

---

## 12. Accessibility

Target WCAG 2.2 AA for portal, staff and public pages (NFR-ACC-01, UI_UX §8). Today: scripted DOM passes and Impeccable audits per round, 14 text pairs contrast-tested, no `axe` or `jest-axe` dependency, VoiceOver not executed, TS-54 not shown as run (audit 09 §2.7, §4). New-surface requirements:

| Area | Requirement | Applies to |
|---|---|---|
| Structure | one `main`, one `h1`, no heading skip, landmarks, skip link; `<html lang>` and `lang` on mixed-language parts (en names inside bn pages) | all; public layout must replicate the shell's skip link and focus-to-main on route change |
| Plan selection | radiogroup with group name; each card's accessible name = plan name + price + billing sentence; selected = border + check + `aria-checked`, not colour alone | SC-51, SC-52 |
| Comparison | real `<table>` with `scope`, caption; phone alternative is a definition list with the same data; no information in images | SC-51 |
| Financial submit | review/confirm step before redirect and before payout request; errors in text with a summary; reference shown on completion (WCAG 3.3.4) | SC-52, SC-72, SC-90 |
| Authentication | no cognitive test (3.3.8): bot protection (D-08) must not use image puzzles; one-time-code field accepts paste and autofill; password show toggle; no redundant entry (3.3.7: name/email carried from SC-57 into SC-58) | SC-57, 58, 52 |
| Status | chips carry icon + label; amounts with minus sign; live-region "Copied" status on CopyButton (existing `SecretText` pattern); toasts announced without moving focus (4.1.3) | all |
| Share sheet | focus trapped in `BottomSheet`, Escape/close button, focus returns to the trigger (reuse `useFocusAfterAction`, `features/integrations/ui.tsx:27`; BUG-028 is recorded fixed in `BUG_REGISTER.md` on 2026-11-17 although audit 09 §4 still lists it open); QR has a text alternative containing the link | SC-63 |
| Quiz | `fieldset` + `legend` per question, radios or checkboxes, arrow keys, live region for progress, no timer, feedback in text with icon | SC-74 |
| Pipeline | stage change by Select/menu; drag optional extra (2.5.7); stage counts in chip names | SC-67 |
| Tree | ARIA APG tree pattern, roving tabindex, arrow keys, type-ahead optional; list view equivalent | SC-69 |
| Charts | every chart has a table toggle (exists for SC-35); palette CVD check (O-10) before charts ship | SC-100 |
| Targets and reflow | 44 px targets with 8 px spacing on phone, 24 px with pointer; reflow at 320 without loss; 200% text; text-spacing override; no orientation lock | all member/public pages |
| Motion | no animation beyond 120-200 ms state changes; respects reduced motion; no autoplay media; video is an outbound link with captions required at resource approval | all |
| Time limits | session expiry warns and allows extension (2.2.1); payment sessions show an expiry time in text, never a countdown graphic | SC-52 |
| Forms | labels above, optional marked "(optional)", visible focus not hidden by sticky bars (2.4.11): sticky bottom bars reserve space (`pb-safe` plus bar height) and scroll padding | all |
| Bengali | correct shaping and `lang="bn"`, no letter-spacing on Bengali text, line-height token (14.4), form control fonts inherit | all in bn |
| Tests (proposed) | add `@axe-core/playwright` (or `jest-axe` for jsdom) to the CI that T0 adds; scripted pass + TS-54 manual keyboard and one desktop and one mobile screen reader on SC-37, 50, 52, 57, 61, 70 (the new highest-risk screens); TS-55 viewport matrix on all member screens | T3 onwards |

---

## 13. Performance budgets

### 13.1 Evidence (what is measured today)

| Fact | Source |
|---|---|
| Portal budget gate: `apps/web/scripts/statement-budget.mjs` sums gzip/brotli bytes of document + scripts + stylesheets + modulepreload (fonts and `nomodule` excluded) for **one** portal page and fails above 150 x 1024 bytes; self-tested by `apps/web/src/statement-budget.test.ts` | audit 09 §2.7 |
| BUG-132 (open, MEDIUM): German October statement 179.3 KB > 150 KB: document 21.3, CSS 9.4, JS 148.6 (react-dom 70.1 + Next runtime 45.4 + other 33.1). Framework floor (BUG-132 fix column): react-dom 70.1 + Next runtime 45.4 + 13.2 other runtime + CSS 9.4 = 138 KB before the ~12 KB document and any app code, so 150 KB is not reachable with the App Router under gzip. Three floor figures circulate: 115.5 KB (the two JS parts only), 138 KB (BUG-132) and "about 149 KB" (04 §16.1, D-07); this document uses the BUG-132 definition and asks 04 to align D-07. Owner decision pending (raise budget, drop React/Next on the statement route, other) | `engineering/BUG_REGISTER.md`; audit 09 §4 |
| Fonts exempt by plan: 4.0 MB fonts, 3.9 MB Material Symbols | BUG-132 record |
| Content visible at 0.36 s on the simulated 1.6 Mbit/s, 300 ms RTT line | BUG-132 record |
| Every route is dynamic (`connection()` in root layout); no static page exists | audit 09 §1 |
| Mitigations in code: `prefetch={false}` on portal links, step-up modals lazy-loaded, one catalogue per page, no prefetch fetch | audit 09 §4 |

### 13.2 Budgets for the new surfaces (all PROPOSED DEFAULT (configurable); none is measured; set after D-07)

| Surface / page | Budget | Method |
|---|---|---|
| Portal pages (Home, Sell, My sales, Earnings, Customers, Network, More) | **150 KB** transfer for document + CSS + JS (NFR-PERF-06 is "proposed" and defined for the statement page only, UI_UX line 692; applying 150 KB to the other portal pages is a PROPOSED DEFAULT (configurable)), measured per page by an extended `statement-budget.mjs` that takes a list of paths. **Interim rule until D-07 closes**: a page must not exceed the statement page's current measure by more than 10 KB (so new member pages cannot make BUG-132 worse); the absolute gate takes over when D-07 is decided | CI step with a seeded session cookie; the script exists, the page list does not |
| Portal client JS added by a new page | 0 KB by default (SC-20 and SC-21 are `'use client'` pages today and exempt until converted); islands only for share sheet, copy, forms, pipeline; QR and charts lazy; no third-party script; `prefetch={false}` | review + gate |
| Public offering page (SC-50) | document + CSS + JS <= 150 KB excluding images; above-the-fold image <= 60 KB (AVIF/WebP, width-capped), thumbnails <= 15 KB, lazy below the fold; LCP <= 2.5 s on the 1.6 Mbit/s 300 ms profile; CLS <= 0.1 (image dimensions reserved); INP <= 200 ms | Lighthouse-style run on the profile; same framework floor applies, so SC-50 is a React Server Component with no client island except the plan radio enhancement (works without JS as a `<form>` with radio inputs) |
| Public checkout (SC-52) | no client JS beyond form validation enhancement; hosted redirect; no payment SDK (CSP `connect-src 'self'`, no `frame-src`) | static test |
| TTFB (cached public pages) | p95 < 300 ms (04 §16.1) | measured in T3 shadow |
| Click redirect `/r/<code>` | one indexed lookup + counter upsert, no audit event (04 §16.1) | load test |
| Fonts | Latin subset local (exists); Bengali font loaded only when the effective locale is `bn`, `font-display: swap`, subset to the glyphs used by the catalogue plus offering content (about 2 weights); size is UNVERIFIED and must be measured; fonts remain outside the 150 KB gate but are reported | section 14.4 |
| Icons | public group uses inline SVG (about 12 icons); portal/staff keep Material Symbols; investigate a glyph subset of the 3.9 MB icon font for the portal (BUG-132 follow-up) | T4 task |
| Images in portal | none on member work screens (R4); offering thumbnails on SC-61 use `loading="lazy"` and the same 15 KB cap | review |
| Admin pages | no byte budget (desktop, client-rendered); tables paged at 50, cursor paging (exists) | UI_UX §6.2 |
| Share, copy, WhatsApp | zero bytes of third-party code (plain links) | design |

Server-side budgets (ingest, estimate job, audit lock) are in 04 §16.1 and are not repeated here.

---

## 14. Bengali (bn) localisation (PROPOSED; not required by the brief)

Scope note: only item 1 of 14.3 (catalogue-first strings, no locale-blind hard-coding) is needed whatever the language decision; everything else in this section is conditional on `07_OPEN_DECISIONS_AND_CONFLICTS.md` D-T-25.

### 14.1 Requirement and current state

| Item | Requirement (source) | Today (evidence) |
|---|---|---|
| Interface language | Not required by `MASTER_PROMPT.md`: §15 names Bangladesh law for legal review but no interface language. Bengali is proposed because §15 names Bangladesh; launch language is an open founder decision (02 G8; 07 D-T-25, options: English until T11 / Bengali before the first Bangladeshi user / Bengali first; launch market itself undecided, 07 D-T-03) | Only the portal is localised, `en` and `de`; staff, vendor and card pages are English with inline strings (audit 09 §2.6) |
| Mechanism | catalogue per locale, plural support, release-check tests | `features/portal/i18n/{en,de}.ts` (613 and 599 lines), `negotiate()`, `translator()`; `i18n.test.ts` fails on missing keys or placeholder mismatch |
| API mirror | locales offered per market | `apps/api/src/lib/locale.ts:8` `SUPPORTED_LOCALES = ['en','de']`; `offeredLocales` = market languages intersect supported; equality test with web |
| Market go-live gate | a market listing a language outside `SUPPORTED_LOCALES` cannot go live | `apps/api/src/modules/ten/checklist.ts` item `portal_languages` = `missing` (audit 09 §2.6) |
| Database | accepts any two-letter code | `user_account_locale` and `notification_locale_check` CHECK `^[a-z]{2}$` (`0702_bmkt_registers_locale.sql`) |
| Mail | notification templates per locale | `apps/api/src/modules/dist/mail-catalogue.ts` (en/de only); `.eml` file drop, no SMTP (audit 10) |
| Fonts | Bengali glyph coverage | none (Latin subset only, `app/fonts.ts`) |
| Where `bn` appears | - | one grep hit, `'BN'` = Brunei market code (`bmkt-guards.test.ts:406`) |
| Plan position | 04 puts the Bangla locale in T11 (deferred, evidence-gated: about 600 keys, API mirror, mail catalogue, font subset) | consistent with audit 09 |

### 14.2 Gap analysis for the new product

| Gap | Detail | Needed for |
|---|---|---|
| Public catalogue | public pages have no i18n mechanism; the portal catalogue must not be imported into public bundles (bundle budget) | SC-48..59 |
| Offering content | `offering_version` holds one `name`, `summary`, `description_md`, `features`, `faq` (04 §4.2): no locale. Bengali offerings are impossible without a locale dimension (UX-G-1) | SC-50, 62, 80 |
| Policy and legal texts | terms, refunds, privacy, disclosure per locale: counsel must supply or review; machine translation of legal or financial wording is not acceptable (audit 09 risk 7) | SC-59, 40, 57 |
| Mail | order confirmation, renewal reminders, dunning, payout notices in `bn` | T3, T6 |
| Numbers and money | `formatMoney` uses `Intl.NumberFormat(locale)` (`features/portal/format.ts`); the `bn` locale defaults to Bengali digits. Digit script for money and dates is a product decision (UX-D-08); PROPOSED DEFAULT (configurable): Latin digits for money and references everywhere, locale words and dates in Bengali; amount always with the currency code or symbol and two fraction digits (`currencyDigits` exists, `features/portal/format.ts:16`, Intl-based; `apps/api/src/modules/ten/iso4217.ts:5` lists `BDT: 2`) | all money screens |
| Typography | line-height tokens (20 px for 14 px text) are too tight for Bengali matras and conjuncts | section 14.4 |
| New strings | about 150-250 new keys across public, portal, onboarding (estimate by screen count; UNVERIFIED) on top of 576 existing (`features/portal/i18n/en.ts` has 576 keys in 613 lines; de also 576) | all |
| Staff UI | stays English (staff glossary is technical; localising admin is out of scope today, audit 09 §9 item 7) | - |
| Admin editor | needs per-locale content tabs (SC-80) and a "missing translation" indicator | SC-80 |
| Language switch UX | public: URL prefix `/bn/...` + `hreflang`; member: existing setting `PUT /v1/me/locale` and `/portal/more/language`; visitor choice persists in the URL, not in a cookie (cookie consent unsettled, NEEDS COUNSEL) | SC-48.. |

### 14.3 Proposed approach (decision for 06/07: UX-D-07)

1. **From the first new screen (T1/T3), every user-visible string is a catalogue key** in `en` (public catalogue + portal catalogue). No inline strings in new portal or public components. This is the only way `bn` stays a translation task.
2. If a second content language is chosen, offering content gets a locale dimension in 04 before migrations 0910 (UX-G-1): either a `locale` column on `offering_version` with `UNIQUE (offering_id, version, locale)` or a keyed `content` object; publication approves all locales together.
3. `bn` catalogues ship in this order: (a) public pages + checkout + order emails, (b) portal member screens, (c) onboarding, (d) learning/resources content. Each stage ends with native-speaker review, not machine output.
4. **Option (not a recommendation until D-T-25 is decided): pull the `bn` catalogue forward from T11 to "before the first Bangladesh-market member or customer".** The `portal_languages` checklist item already blocks a Bangladesh market with `bn` until the catalogue exists, so the dependency is real. Cost: about the same as the German catalogue plus new keys, plus font and mail work. If the founder keeps T11, the Bangladesh launch is English-only. The doc 04 sequencing and `06_ROADMAP_TEST_STRATEGY_AND_ROLLOUT.md` must reflect the choice.
5. Tests: extend `i18n.test.ts` for `bn` parity; extend TS-53 word scan with a Bengali refused-word list written with the translator (income promises, "guaranteed", "profit" synonyms) (PROPOSED); a screenshot pass at 360 px with the longest strings.

### 14.4 Typography for Bengali (proposal, not measured)

- Font: a Bengali family with a licence that allows self-hosting (OFL families such as Noto Sans Bengali or Hind Siliguri are candidates; licence and glyph coverage to confirm), self-hosted under `next/font/local` like Inter (CSP `font-src 'self'`).
- Loading: only when the effective locale is `bn`; `font-display: swap`; subset by the catalogue and by `offering_version` characters; report size in the budget run.
- Line height: Bengali body text needs roughly 1.6-1.7 (taller headline and below-baseline marks); add a locale-scoped utility class on `<html lang="bn">` that overrides `lineHeight` of `body-*` roles; headings avoid negative letter-spacing (`display` uses -0.02em, `display-mobile` and `title-lg` -0.015em, `title-md` and `title-lg-mobile` -0.01em, `apps/web/tailwind.config.ts:97-102`; negative tracking harms joined letterforms) so `bn` resets `letter-spacing` to 0.
- 40% growth and long words: buttons never fixed-width; plan cards allow wrapping; bottom-bar labels must fit on one line at 320 px, so the `bn` `nav.*` words are chosen short.
- Mixed script: Latin brand names and references inside Bengali text carry `lang="en"`; direction is LTR for both scripts; numerals per UX-D-08.

---

## 15. Copy and claims rules

### 15.1 Rules (what the product may and may not say)

| # | Rule | Basis | Where checked |
|---|---|---|---|
| C1 | No income promise, guarantee, "earn up to", income example, calculator or illustrative earnings, anywhere (public, member, mail, resources) | §15, X-01, BR-HON-01, X-21; commits `8a55d7d` and `b2931ad` removed fees, tiers, scarcity, guarantee and badge claims from the static site; income-projection patterns (the earnings estimator, invented statistics) remain there (audit 10 §3.4 and §5) | TS-53 scans; resource approval; claims check in SC-80 |
| C2 | Do not present recruitment as a source of product revenue; join and invitation copy never mentions earning from joining; no joining fee wording (the static site's "free to join" is a policy line only after counsel) | §15, X-17, DEC-05 | counsel review of every join and onboarding string |
| C3 | Commission is described as a rule of the plan ("paid when ..."), never as an outcome ("you will earn"). By default the signed-in "How it pays" block carries rule text without any rate figure (the approved `commission_summary`). A rate appears only when the approved tenant setting `commerce.member_rate_display` is on (PROPOSED DEFAULT (configurable): off; NEEDS COUNSEL), as plan data with its effective date and plan version, and never on public pages, in resources or in an example amount | X-01, X-02, X-11, 04 §4.2 and §10.4, 03 §8.3, 02 G9 | public copy scan; PROPOSED test: with the setting off, no response of `GET /v1/me/offerings/:slug`, `GET /v1/me/sales/:id` or `GET /v1/me/earnings/feed` carries a rate field |
| C4 | Statuses use the five words and one-line reasons; "Approved" never implies "paid"; "Pending" never implies "credited" | 04 §5.2, X-02 | review |
| C5 | Say what is not final: "Calculated, not final" for the optional pending amount; "Approved when the pay period closes"; payout "in the next payout batch" | X-23, BR-PER-03 | review |
| C6 | No urgency or scarcity: no countdowns, "only N left", "limited time", "instant", "within N hours" unless it is a real configured policy value; no "verified/accredited/audited" labels; no third-party badges | UI_UX §0, `8a55d7d`, `b2931ad` | review |
| C7 | No legal conclusions: never "not a pyramid scheme", "FTC compliant", "legal in your country" | X-10, X-21 | review; NEEDS COUNSEL |
| C8 | Refund and cancellation wording come from published policy text (counsel), linked from the offering page and the order page; the UI shows policy values (refund window, cooling-off) only from data. No counsel-written text exists in the repo (03 §11 and Appendix A are heading outlines), so SC-59 is empty until counsel texts are published as `agreement_version` rows, and a public go-live without them is blocked | §15, CF-22, NEEDS COUNSEL | SC-59 content |
| C9 | Auto-renewal disclosure on every recurring plan card ("Billed every month until you cancel") derived from plan data; cancellation path stated on the order page | §4, consumer law NEEDS COUNSEL | generated sentence + test |
| C10 | Testimonials are real, consented, attributed (first name + role) and entered by staff with a consent reference; no placeholder people (the static site reused one invented name in three roles, audit 10 §5) | 04 §4.2 | SC-80 required fields |
| C11 | Certificates: the in-app label is "Completion record" because `i18n.test.ts:55-56` (a guard written for tax statements) fails any portal catalogue value with `certificate`, `certified` or `filed`; the brief's completion certificate (§10) is decision UX-D-18 (default: a downloadable PDF generated outside the portal catalogue) | `i18n.test.ts:55-56`; 7.9 | test |
| C12 | Plain words: sentence case, short sentences, no exclamation marks, numbers with units, facts and next step, no blame | UI_UX §6.7 | review |
| C13 | Earnings disclosure link wherever earnings figures are shown, when a disclosure is published (BR-HON-02); until then no link, no placeholder text | BR-HON-02, SC-40 | review |
| C14 | Privacy notice and consent wording at every data capture (checkout, inquiry, join, lead); consent evidence stored (gaps UX-G-5, `inquiry.consent_notice_version`) | BR-DAT-08, OQ-27 | NEEDS COUNSEL |

### 15.2 Refused-word checks that already exist, and collisions with the new product

Scans (all fail the build): `/wallet/i` in any non-test `.ts/.tsx/.css` under `apps/web/src` (`refused-content.test.ts`); `REFUSED = /project|potential|could earn|estimate|target|streak|leaderboard|rank(ed)? among|wallet/i` over SC-37/18/19/20/21 renders and over **every entry of the portal `en` catalogue** (German list `REFUSED_DE` for `de`) (`features/portal/team-rank.test.tsx:160-186`); `/filed|certified|certificate|zertifiziert|bescheinigung/i` over the portal catalogue (`i18n.test.ts:55-56`); `/projection|potential|estimate|target|rank|leader/i` over dashboard fields (`rpt/dashboards.test.ts:84,220`); the overview scan with "top earner" (`overview.test.tsx:167-170`).

| Likely new copy | Collides with | Use instead (en) |
|---|---|---|
| "Service project", "website project", "project-based pricing" (§3) | `project` | "job", "engagement", "one-off job", "milestones" |
| "Estimated commission", "estimate" | `estimate` | "Calculated, not final" |
| "Target audience", "sales target", "monthly target" | `target` | "who it is for"; no goals/targets at all (R1) |
| "Potential customers", "potential" | `potential` | "people interested", "leads" (T10) |
| "Top performers", "ranked among", "leaderboard" | `leaderboard`, `rank(ed) among`, `rank`/`leader` in dashboard fields | never |
| "Wallet", "Earnings & Wallet", component or type names containing it | `wallet` (also in comments) | "Earnings balance", "Earnings & payouts" |
| "Certificate of completion" | `certificate` (portal catalogue) | "Completion record" in the app; the PDF titled "Certificate of completion" only under UX-D-18 option B (outside the catalogue) |
| "Streak", "daily goal" | `streak` | never |
| Public pages (not scanned today) | - | The public catalogue gets the same scan plus the claims list (PROPOSED): a new static test over the public catalogue files and over `offering_version` text on publish (the SC-80 claims check) |

If the founder wants any collision allowed (for example "project" in the portal catalogue for services), the scanner must be scoped deliberately (for example to the keys that are about statements and ranks) with a recorded decision; deleting a guard is not an option (audit 09 risk 8, E-ADR-16). Service content that is tenant data (offering names, FAQ) does not pass through the portal catalogue and is covered by the SC-80 claims check instead.

---

## 16. Journeys (§18) mapped to screens and test hooks

Journeys become Playwright specs as their increment lands (none exist today, audit 09 §2.7). Pass criteria must include backend facts, not only UI (§18: "a feature is not complete because its UI exists").

| Journey | Screens in order | Backend facts the spec must assert | Inc |
|---|---|---|---|
| 1 New member | SC-56 `/r/<code>` -> SC-57 -> SC-58 -> SC-60 -> SC-37 -> SC-61 -> SC-62 -> SC-63 | participant + position + sponsor relationship created by `enrol()`, agreement acceptance recorded, link created, no network jargon in rendered text on SC-57, SC-58 or onboarding screens other than the conditional network step (scope in 4.6); `commerce.member_invite_enabled` OFF refuses the join; the member sets a password and the reset variant works | T5a (switch-on T5b) |
| 2 Product sale | SC-63 (member) -> SC-56 -> SC-50 -> SC-51 -> SC-52 -> SC-53 -> member SC-65/66 and SC-37 | `attribution_capture`, one `sale` per payment, ORD order, `commission_status_v` Pending, member sees status without amount (default), duplicate webhook has no second effect, `fulfilment_event` `requested` recorded and shown on SC-54 (04 §4.9) | T3/T4 |
| 3 Service sale | SC-50 -> SC-55 -> SC-94 -> SC-95/96 -> SC-77 (customer accepts) -> SC-52 (first milestone) -> SC-53 -> SC-77 and SC-54 (tracking) -> SC-52 (later milestone invoices) -> SC-66 | inquiry linked to link attribution (`inquiry.link_id`, copied `attribution_capture` on the quote and each milestone session, 04 §4.6 and §4.8), a quote token with `quote_view` and `quote_accept`, exactly one `accepted` `quote_event` however often Accept is pressed and a 409 on a stale version, no participant until the first payment, each milestone is its own order, `service_assignment` latest row is the one assignee | T7 |
| 4 Renewal | SC-54 -> email -> renewal payment -> SC-92 -> SC-21 detail -> SC-66 | renewal `sale` kind, policy `max_paid_cycles` honoured, failed renewal creates no sale or order | T6 |
| 5 Network | SC-57 (second member) -> SC-20 (sponsor) -> SC-69 | relationship row, visibility policy depth, no per-person performance rendered | T4 (list), T5a (join) |
| 6 Finance | SC-66 -> run commit (SC-02) -> SC-70/71 -> SC-72 -> SC-98 -> SC-03 -> SC-70 | Approved after commit, payout request one open, batch approval by another person, Paid on settle, ledger entry `run:<id>` | T4 |
| Also (§18) | unauthorised access (member route as staff and the reverse, 404 not 403), phone widths, payment failure (SC-53 states), refund (SC-90 -> reversal), duplicate purchase (partial unique index message on SC-52), cancellation (SC-54/92), commission reversal (SC-66 shows Reversed), security | per 06 | per inc |

---

## 17. Requests back to 04, decisions for 07, risks

### 17.1 Gaps this UX design found in `04_ARCHITECTURE_AND_DATA_MODEL.md` (to be resolved before the named migration block)

Status below was re-checked on 2026-11-30 against 04 as revised the same day (04 §19). "RESOLVED" = 04 now states it and nothing more is owed. "OPEN" rows carry the exact edit owed to 04 and 06 (this file may not edit them; they are listed again in section 18). "Block" is the migration block or increment.

| ID | Gap | Why the UX needs it | Proposed fix (PROPOSED) | Block |
|---|---|---|---|---|
| UX-G-1 | `offering_version` has no locale dimension | Bengali offering names, descriptions, FAQ (section 14); needed only if a second content language is chosen (07 D-T-25) | `locale` column in the unique key, or keyed content; publish approves all locales | 0910-0929 |
| UX-G-2 | No onboarding or "first action" state | SC-60 checklist, Home "Next step" | derive from data (links, bank details, lessons); no table; if the founder wants an explicit completion flag, add one small portal_self table | 0900-0909 |
| UX-G-3 | Largely covered by 04: `landing_profile` (04 §4.6), `/m/<code>` (04 §11.3 item 7), `GET/POST /v1/me/landing-profile` (04 §15) give a display name plus one closed-list message with consent | "personalised sales landing pages" (§6) and the "Shared by" strip | v1 = section 7.11 (no new table). Photo, bio and contact buttons need a consented profile design registered with PRV (UX-D-21) | 04 §4.6 (T3) |
| UX-G-3b | RESOLVED in 04 §4.6 and §15: DEFINER function `ref_link_funnel(p_participant, p_link)` and `GET /v1/me/referral-links/:id/funnel` return aggregates only (clicks (indicative), inquiries, checkout sessions started, sales); `inquiry.link_id` and copied `attribution_capture` rows cover quotes and milestones | the member sees "inquiries from your links" (counts only, never inquirer contact), Journey 3 | none; SC-64 and the Home tile read the funnel route (7.13). The earlier request to add counts to `GET /v1/me/referral-links` is superseded | T3/T4 |
| UX-G-4 | NARROWED. `GET /v1/me/offerings/:slug` already includes `commission_summary` (04 §15, §4.2), the default "How it pays" text. Not yet in 04 §15: the rate-bearing rule line that appears only when `commerce.member_rate_display` is on | SC-62 "How it pays" (C3, UX-D-15) | 04 §15 to state: the response always carries `commission_summary`; it carries a `rule` object (rule label, rate as a decimal string, plan version, effective date) only when the setting is on, and omits the key when off. Rendering is the read-only `cat` facade function named in 04 §4.2; UNVERIFIED that `comp/explanation.ts` can render a pre-sale rule sentence (it composes statement lines) | T4 |
| UX-G-5 | PARTLY RESOLVED. `checkout_session` stores `terms_version_id` and `refund_policy_version_id` (04 §4.3); it lists no privacy-notice version and no acceptance time | consumer-law evidence (NEEDS COUNSEL), C14 | 04 §4.3 to add `notice_version` and `terms_accepted_at` to `checkout_session` before its migration 0930 is written (06 §5.3) | 0930-0949 |
| UX-G-6 | RESOLVED in 04 §10.2 and §15: `inquiry.read` (masked list), `inquiry.manage` (events, audited unmask), `quote.manage`, `delivery.assign`, `delivery.read`; roles Sales operations and Delivery manager | SC-94, 95, 96 | none; the Perm columns in 6.3 and the nav entry in 4.3 now use these names. 06 §5.8 still says the quote permission waits for 07 "G-6": edit owed to 06 | 0900-0909 |
| UX-G-7 | RESOLVED in 04 §10.2 and §15: `GET /v1/customers` gated by `requireAnyPermission('participant.read', 'sale.read')`, no `customer.read` permission, contact always masked | SC-93 | none | T2/T6 |
| UX-G-8 | RESOLVED in 04 §4.2 and T-ADR-11: `asset` is in `cat` at T1 (migration 0916), images only; `GET /v1/public/assets/:id` at T3; T9a widens `asset.kind` to `file` (PDF) | SC-50 images, SC-80 media tab | none | 0910-0929 |
| UX-G-9 | RESOLVED by decision in 04 §13.2 and §19.1 item 17: staff cannot be notification recipients (`notification.recipient_participant_id` is NOT NULL and references `participant`, `0501_b5_notifications.sql`), so T3 ships a count badge for new inquiries; E3a (T4) adds a `payout_request.updated` template under the existing `payout` topic; E3b (T6) widens `notification.topic` for subscription and sale | in-app "you have a new sale", request status, lead reminders | accept: no member sale notice before T6 (the Home feed is the discovery path); lead reminders are the in-app banner only unless E3b also adds a reminder topic (request to 04 §13.2) | T6 |
| UX-G-10 | Portal nav is data-driven but `commerce.enabled` gating of nav is not described | rollback preserves today's five-item bar (4.2) | describe in 04 §13.3 that `portalNavigation()` and staff `navigationFor` read the setting | T1 |
| UX-G-11 | `GET /v1/me/earnings` has no minimum-payout reason: `pay_payee_blockers` returns only no_bank_details, bank_detail_cooling_off, duplicate_case, tax_profile_missing, hold, returned_payment_open; `below_minimum` is computed in `pay/selection.ts` from `payouts.market_policy`; the web `BLOCKERS` list (`features/portal/format.ts:151`) also lacks `duplicate_case` | SC-70 and SC-72 "Why it is not paid yet" | return the minimum reason (`minimum_payout_minor`) from the earnings route; add a web blocker word for `duplicate_case` | T4 |
| UX-G-12 | OPEN. `referral_link` is UNIQUE (tenant, code) only (04 §4.6); nothing makes a link unique or idempotent per owner and offering | share sheet "opens with the link already created" (7.5) | 04 §4.6 and 06 §5.4 migration 0951 to add a unique index over active links: `UNIQUE (tenant_id, owner_position_id, kind, coalesce(offering_id, '00000000-0000-0000-0000-000000000000'))`. Two corrections to the form first proposed: (1) `kind` must be in the key, because the general `sale` link and the `member_invite` link both have `offering_id` null; (2) `referral_link` is insert-only and "active" is derived from the latest `referral_link_event` (04 §4.6, §11.3 item 2), so `WHERE active` cannot be written on that table. Either add a set-once `revoked_at` written by the revoke DEFINER function (pattern `set_once_guard`, `0200_b2_participants.sql:42`; a named exception in 04 §13.5) and use `WHERE revoked_at IS NULL`, or keep the table as is and make `POST /v1/me/referral-links` a DEFINER upsert under a per-owner advisory lock that returns the current active link. PROPOSED: the set-once column, because the database then enforces it | 0950-0959 (0951) |
| UX-G-13 | PARTLY RESOLVED. 04 §4.8 itemises `course` (`code`, `title`, `audience` beginner, experienced or all, `sort`, `offering_id` null), `lesson` (`course_id`, `sort`, `title`, `body_md`, `video_url`), `lesson_progress`, `course_completion`. Not in 04 and not designed: lesson-level path tag, topic category, per-lesson downloads, minutes, multi-offering tags, caption field, quiz, score, attempts, certificate PDF | learning paths (§10), quizzes and certificates (7.9) | 7.9 now follows 04 (path = course audience; a topic is a course; no downloads or minutes). Extras are requests only if the founder wants them; quizzes and certificates wait for 07 D-T-27, UX-D-17, UX-D-18 (all OPEN) | T9b |
| UX-G-14 | PARTLY RESOLVED. 04 §4.8 itemises `resource` (`kind`, 12 codes, `offering_id` null) and `resource_version` (`title`, `locale`, `valid_until`, `body_text`, `asset_id`, `link_url`) with `resource_event` Draft, Submitted, Approved or Rejected, Retired. Open: a multi-offering selector (04 leaves one resource per offering or a join table to the T9a PLAN), files are PDF only, video hosting has a decision row now (07 D-T-35, OPEN) | SC-101 and the 12 asset kinds (7.10) | 7.10 follows 04; the T9a PLAN chooses the multi-offering form | T9a |
| UX-G-15 | No storefront fields for "About <Company>", support email and phone | SC-50 trust block, SC-103 (7.1) | add to the storefront settings; counsel on contact wording | T3 |
| UX-G-16 | RESOLVED in 04 §4.8: `lead` (`source`, `offering_id`, sealed `display_name_sealed` and `contact_sealed`, `consent_notice_version`, `consent_at`) and `lead_event` (stage, note, contact, reminder, converted); 04 refuses a stored `lead.status` (7.6 derives customer status). Residual: customer notes exist only as lead `note` events (02 G13), and a lead reminder has no email topic before E3b | lead source, contact log, one reminder date, customer status set (7.6) | none beyond UX-G-9 | T10 |
| UX-G-17 | OPEN. No company-default invitation (house position) in 04: `join_application` carries `link_id` and the sponsor is set server-side from the link owner (04 §4.8, §11.3 item 6) | no-code rule in 7.2 | 04 §10.4 and §4.8, with the T5a migration (06 §5.6: 0957 `join_application`, 0958 enrol wrapper): an approved tenant setting `join.default_position_ref` (a new `join.` namespace: `ten/settings.ts` already holds `participants.*`, `genealogy.*` and `orders.*` families, so a namespace is allowed; added to the `approval_setting_keys()` replacement, E6), `join_application.link_id` nullable with a CHECK tying the no-link path to the setting. PROPOSED DEFAULT (configurable): the setting is absent and registration without a valid code is refused with the neutral page. A house sponsor would receive any sponsor-based pay on every no-code join, so enabling it is NEEDS COUNSEL (X-17, AQ-13) | T5a |
| UX-G-18 | OPEN. Customer-side manual payment (instructions, "I have sent the payment", awaiting confirmation) is not specified: `checkout_session.state` is `open\|completed\|expired\|cancelled` and the double-submit index is `UNIQUE (tenant, client_token, price_plan_id) WHERE state='open'` (04 §4.3) | 7.12 | 04 §4.3 and 06 §5.3 migration 0930 (the table does not exist yet, so no ALTER): add state `awaiting_transfer` (forward-only, `open` to `awaiting_transfer` to `completed` or `expired`), change the unique-index predicate to `state IN ('open', 'awaiting_transfer')` (otherwise a second purchase can start while a transfer is pending), give `awaiting_transfer` its own expiry window (`commerce.manual_payment_sla_days`, named in 06 §18 item 11, not yet in 04 §10.4), add an optional `customer_transfer_ref_sealed` (the customer's own bank reference), and name where the instruction text lives (tenant data on the `manual` collector row or SC-103; never in code). `manual_recorded` still never creates a sale (04 §5.1) | T2/T3 |
| UX-G-19 | OPEN. No aggregate API for "customers served by your network" and "active subscriptions in your network" | 10.3 customer-based team block | 04 §4.5 and §15 and 06 §5.5 (spare migration 0947): a DEFINER function `team_customer_summary(p_participant)` with `assert_participant_scope` (pattern `0503_b5_self_service.sql:44-59`, as `ref_link_funnel`) returning two counts over the member's downline (the member cannot read downline `sale` or `subscription` rows, `portal_self` is on the seller) and a route `GET /v1/me/team/summary` (name PROPOSED). Counts only, no per-person split, hidden for markets in `plan.single_level_markets`; counts beyond `named_depth` need counsel (BR-DAT-03) | T4 |
| UX-G-20 | OPEN. 06 and 04 do not list the customer quote page or a screen for the quote token: 04 §11.4 names `/quote/[token]` and §15 the two public quote routes, 06 §5.8 TF-QUO-02 names "customer acceptance on the token page", but no screen id exists in 06 | Journey 3 (MP §4, §13 services) | 06 Screens row and §5.8: add SC-77 (7.14); 06 counts 56 new ids, now 57 | T7 |

### 17.2 Decisions required (to record in `07_OPEN_DECISIONS_AND_CONFLICTS.md`; ids here are working names; 04's D-01..D-09 are referenced, not renumbered)

| ID | Decision | Default in this document | Needed by |
|---|---|---|---|
| UX-D-01 | Member bar = Home, Sell, Customers, Earnings, More; Team and Rank move to More | as stated | T4 |
| UX-D-02 | Scoped UI exception to UI_UX §0: product images on the public group and one inline line drawing per onboarding step (extends 04 D-05) | same-origin images, no people/money imagery | T3 |
| UX-D-03 | Dashboard metric treatment of section 11 (no exception) | accepted baseline | T4 |
| UX-D-04 | Definition of "active customer" (active or trialing subscription, or paid in current period) | active or trialing subscription | T4 |
| UX-D-05 | Network page: default customer-based aggregate block (10.3, changes the `team.tsx:24` comment); exceptions: team volume totals per level and a recruit-count tile (not recommended) | default block accepted; exceptions refused | T4 |
| UX-D-06 | Public home host rewrite for `/` on registered company hosts; canonical host and `/join/` route ownership (07 D-T-34, OPEN: the static `/join/` page collides with `/join/<code>`) | proxy rewrite by Host (spike); `(public)` group plus a Caddy matcher for `/join/*`, `/r/*`, `/offerings/*` as D-T-34 recommends | T3 |
| UX-D-07 | Bengali timing: 07 D-T-25 (English until T11 / Bengali before the first Bangladeshi user / Bengali first) | catalogue-first strings now (needed whatever the choice); bn timing left to D-T-25 | T1 |
| UX-D-08 | Digit script for money and dates in `bn` | Latin digits, Bengali words | T3 |
| UX-D-09 | Where policy texts (terms, refunds, privacy, cookie notice) live and who publishes them | storefront setting referencing published, versioned documents | T3 |
| UX-D-10 | "Shared by <name>" on landing pages and sponsor name on `/join` | display name as stored; revealed only through a link the member created; preview in the share sheet | T3/T5a (NEEDS COUNSEL) |
| UX-D-11 | Staff phone-capable approvals list (8.5) | five approval types | T2 |
| UX-D-12 | Retire or rewrite the static `site/` pages before any link points to them | retire | T3 |
| UX-D-13 | Whether the guard tests are scoped (for example `project` in services copy) or the copy is rewritten | rewrite copy, keep tests | T1 |
| UX-D-14 | Sidebar groups for staff (additive `group` field) | adopt | T1 |
| UX-D-15 | Whether signed-in members see rate figures or only rule structure in "How it pays" (C3) | rule text without any rate figure by default (the approved `commission_summary`); the rate appears only when the approved tenant setting `commerce.member_rate_display` is on (PROPOSED DEFAULT (configurable): off; NEEDS COUNSEL for Bangladesh and any market with income-claim rules); never an example amount; public pages show neither. Aligned with 04 §4.2 and §10.4, 03 §8.3, 07 D-T-18, X-01, X-02, X-11 and 02 G9 | T4 |
| UX-D-16 | Member invitation link (`kind=member_invite`) visibility, and the general personal link as the Home share target (7.13) | invitation link hidden (OFF) until counsel; general link on | T4/T5a |
| UX-D-17 | Learning: native build versus external LMS (CF-10); quiz step | native text-first lessons; quizzes after the first lessons (7.9); fallback link-out | T9b |
| UX-D-18 | Completion certificate: option A scope the guard to tax keys, option B PDF outside the catalogue | B | T9b |
| UX-D-19 | Registration: password required with email-code recovery (as briefed) versus email codes only; no-code rule | password required, with the forgot-password flow before T5a (04 §16.2; 07 D-T-33 records the timing conflict with 06 TF-REF-10); no-code refuses unless the approved setting `join.default_position_ref` names a company-default invitation (UX-G-17) | T5a |
| UX-D-20 | Home: six shortcuts (merge Sell a Product/Service, add Learn), block budget, one filled button | as 7.4; alternative: restore the brief's seven shortcuts | T4 |
| UX-D-21 | Member landing page scope: v1 per 04 `landing_profile`; photo, bio, contact buttons deferred | v1 only | T3 |
| UX-D-22 | Definitions: {period} of "Sales in {period}" and the subscriptions tile | current calendar month, tenant setting | T4 |
| UX-D-23 | PWA: drop from T4, or app-shell-only cache (8.1) | app-shell-only, or drop | T4 |
| UX-D-24 | Whether a customer-based "sold in the last {n} days" flag may appear on SC-20 | not allowed | T4 |
| UX-D-25 | Member "verified" wording and identity checks (MP §13 "verify"; 07 D-T-16; 02 G4) | the state is "Email confirmed" (mailbox proof only); no identity-document or KYC screen; counsel decides what a market requires | T5a (NEEDS COUNSEL) |
| UX-D-26 | Customer quote acceptance: token page SC-77 versus staff-recorded acceptance only | token page (04 §4.8 designs it); counsel on the acceptance wording | T7 |

Depends on 04 decisions D-01 (storefront/CRM/LMS/resources reversal), D-03 (nav label), D-04 (pending display), D-05 (imagery, brand), D-07 (BUG-132), D-08 (mail, bot protection), D-09 (counsel packages), D-16 (fulfilment owner, SC-54 and SC-85) and on 07 D-T-15 (payout rail), D-T-16 (member verification), D-T-27 (learning scope), D-T-33 (member credential recovery), D-T-34 (canonical host and routes), D-T-35 (video hosting).

### 17.3 Risks

| Risk | Why | Mitigation |
|---|---|---|
| Member bundle regression (BUG-132) | the framework floor is 138 KB of a 150 KB budget (BUG-132 definition); every new island hurts | interim delta gate, zero client JS by default, D-07 early |
| Nav change surprises existing members | bar slots 2, 3 and 4 change | gated by `commerce.enabled`; routes unchanged; release note in the inbox |
| Guard tests block legitimate copy | `project`, `estimate`, `target`, `certificate` (15.2) | rewrite copy; decisions recorded for any scope change |
| Public group + shared host routing | `/` and `/join/` conflicts with the static site and the app root | UX-D-06 spike; 07 D-T-34; Caddy matcher (04 §11.1); retire static pages |
| No usability evidence | all personas are hypotheses | task-based browser rounds with real members of the target market before the T5b switch-on and T6 go-live; do not claim "extremely easy" until measured |
| Bengali late | no bn catalogue until T11 if D-T-25 keeps it | UX-D-07 / 07 D-T-25; catalogue-first discipline now |
| Counsel-gated screens | join, network, payout request, pending amounts, consent wording | each screen is flag-gated and ships OFF until the named counsel item clears (X-17, X-20, Q-2, Q-9, OQ-27) |
| Stitch fidelity process cannot grade new screens | no drawings | guidelines §9 path; add visual baselines after first build; keep tokens and components so fidelity harness still compares shells |

### 17.4 Unverified in this document

- Whether `proxy.ts` can rewrite `/` by Host without losing the CSP nonce; whether the root-layout split (public group with its own root) is accepted by Next 16 for this app (`next` 16.4.6 per audit 09) alongside the root that calls `connection()`.
- Exact Material Symbols glyph names for new nav icons; whether `NavigationEntry.group` is tolerated by every consumer.
- Whether `comp/explanation.ts` can render a pre-sale rule sentence (UX-G-4).
- Bengali font file size and licence; new-key counts.
- Current live Caddy routing for `/join/` and the shared proxy (audit 10 S-1).
- Whether any real members already exist (04 §18 unverified): the revised nav and home affect them only when `commerce.enabled` is on.
- Mail template paths linked from existing notifications (audit 09 risk 14); `dist/mail-catalogue.ts` contains no `/portal` string.
- Quiz, certificate and customer-side manual-payment designs go beyond 04 (UX-G-13, 18); lead and resource fields now follow 04 §4.8; every PROPOSED DEFAULT (configurable) threshold in 3.1 and 1.1 is a test criterion, not a measured value.
- Whether the existing Integrations screen can bind a collector of kind `payment` (7.12); whether the statement explanations on SC-18 should hide rates when `commerce.member_rate_display` is off (7.5).
- Whether the founder needs customer notes for customers who were never leads (7.6); whether acceptance on a token page is wanted (UX-D-26).
- Everything about usability: no user research exists.

---

## 18. Revision of 2026-11-30: dispositions and edits owed

This file was edited in place against two cross-document critic findings and a list of unanswered brief items. Each was checked against the repo and against 02, 03, 04 (as revised the same day, 04 §19), 06 and 07 before editing. This file is the only one this revision may edit, so every change a finding asks of another document is listed in 18.3, not made.

### 18.1 Findings

| # | Finding | Disposition | Where |
|---|---|---|---|
| 1 | Rate shown by default in "How it pays" (C3, UX-D-15, SC-62) against `commerce.member_rate_display` (off, NEEDS COUNSEL) | Confirmed: 04 §4.2 presentation rules and §10.4 (key, off when absent), 03 §8.3 (member row: "off by default"); 05 had 0 mentions of the setting. Applied: C3, UX-D-15, SC-62 (6.2, 7.5 wireframe and rules), plus the same gate on the SC-66 breakdown and the breakdown component (04 §5.6 projection lists no rate), and `commission_summary` in SC-80 (no figures). Added the fact the finding did not name: existing SC-18 statement lines already print the rate for committed lines (`comp/explanation.ts`), so the setting governs the new surfaces only. The request to reference the setting in the 04 §15 response is recorded as an edit owed to 04 (UX-G-4) | 5.2, 6.2, 7.5, 7.8, 15.1 (C3), 17.1, 17.2 |
| 2 | Gaps UX-G-6, 7, 9, 12, 13, 14, 16, 17, 18, 19 still open in 04; "T5" used 12 times | Checked each against 04: UX-G-6, 7, 8, 3b, 16 are RESOLVED in 04; UX-G-9 is resolved by decision (04 §19.1 item 17); UX-G-13, 14 are PARTLY resolved (itemised in 04 §4.8, extras open); UX-G-5 is partly resolved; UX-G-12, 17, 18, 19 are genuinely OPEN. Applied: statuses in 17.1, permission and endpoint names in 4.3 and 6.3, and 7.6, 7.9, 7.10 aligned to 04's fields. All 12 "T5" occurrences became T5a or T5b (06 §5.6, §5.6b). The proposed fixes for UX-G-12, 17 and 18 were corrected before being recorded (see 18.2) | 4.3, 4.4, 6.1, 6.3, 7.2, 7.6, 7.9, 7.10, 16, 17 |

### 18.2 Parts of the corrections not applied or changed

| Part | Reason |
|---|---|
| "Add the column, index, route or permission to 04 §4/§10/§15 and the matching migration to 06" | This revision may edit only this file. The exact edits are listed in 18.3 and in the OPEN rows of 17.1 |
| UX-G-12 index `UNIQUE (tenant_id, owner_position_id, coalesce(offering_id, zero-uuid)) WHERE active` | Two defects: `kind` is missing from the key (the general `sale` link and the `member_invite` link both have `offering_id` null, 04 §4.6), and `referral_link` is insert-only with "active" derived from the latest `referral_link_event`, so `WHERE active` cannot be written. Recorded with `kind` and a set-once `revoked_at` or a DEFINER upsert instead |
| UX-G-18 "`checkout_session.state` gains `awaiting_transfer`" | Accepted, with the consequence added: the double-submit index is `WHERE state='open'` (04 §4.3), so its predicate must also cover `awaiting_transfer` |
| UX-G-17 "setting `join.default_position_ref` or refuse" | Recorded as both options; the default is to refuse (setting absent), because a house sponsor receives sponsor-based pay on every no-code join (NEEDS COUNSEL, X-17, AQ-13) |
| UX-G-6, 7, 9, 16 listed as unresolved | Already resolved in 04 (10.2, 15, 13.2, 4.8). For UX-G-9 the proposed earlier topic cannot work: a staff user cannot be a notification recipient (04 §19.1 item 17); the design is a count badge at T3, E3a at T4, E3b at T6 |

### 18.3 Edits owed to the other documents (not made here)

| Document | Edit |
|---|---|
| 04 | §4.6: unique index per (owner, kind, offering) over active links, with `revoked_at` or an upsert (UX-G-12). §4.3: `checkout_session` state `awaiting_transfer`, the unique-index predicate, an expiry window, `customer_transfer_ref_sealed`, the place of the transfer instructions, and `notice_version` plus `terms_accepted_at` (UX-G-18, UX-G-5). §4.8 and §10.4: `join.default_position_ref`, `join_application.link_id` nullable (UX-G-17). §4.5 and §15: `team_customer_summary()` and `GET /v1/me/team/summary` (UX-G-19). §15: `GET /v1/me/offerings/:slug` carries `rule` only when `commerce.member_rate_display` is on (UX-G-4). §13.2: whether E3b adds a lead-reminder topic. §4.8: a decision on customer notes for customers who were never leads, or a statement that none exist |
| 06 | Screens row: 57 new ids, SC-77 in the T7 list (UX-G-20). §5.4 migration 0951: the link index. §5.3 migration 0930: the `checkout_session` state and predicate. §5.5: spare 0947 for `team_customer_summary()`. §5.6: `join.default_position_ref` and the nullable `link_id`. §5.8 and §5.14: the quote permission names `quote.manage` and `inquiry.*` are decided (UX-G-6); TF-REF-10 forgot-password is required before T5a (04 §16.2) |
| 07 | UX-D-25 (member verified wording, with D-T-16) and UX-D-26 (customer quote acceptance on a token page) as new rows; UX-D-15 default as in 17.2 (07 already carries the setting at row "Member pending display, member rate display" and D-T-18) |
| 02 | G9: default is rule text without a rate; the rate is behind `commerce.member_rate_display`. G15: resolved (04 §10.2) |
| 03 | §4.10 hide rules equal to the 04 §12 allow-list gate, as 04 §19.2 already requires |

### 18.4 Unanswered brief items: where this file now answers them

| Brief item | Answered in this file | Still owed elsewhere |
|---|---|---|
| MP §4, §13 customer quotation acceptance and order tracking | SC-77 and 7.14, Journey 3 (16), SC-95 and SC-96 permissions (6.3) | 06 screen count and T7 list (18.3) |
| MP §4, §13 access to the purchased product or service | SC-54 shows the fulfilment state, SC-85 records it (04 §4.9, T2); the company's own system owns access (D-16 / D-T-21, OPEN) | 06 §5.3 does not schedule `fulfilment_event` (04 §19.2) |
| MP §8 CRM fields | 7.6 aligned to 04 §4.8 `lead` and `lead_event`; reminders are an in-app banner until E3b | customer notes for non-lead customers; reminder email topic |
| MP §10 learning paths | 7.9 follows 04 §4.8 (`course.audience`); quizzes and certificates remain deferred (D-T-27, UX-D-17, UX-D-18) | decision |
| MP §11 resource kinds, admin per offering, videos | 7.10 follows 04 §4.8; per-offering filter on SC-101; video is a link, hosting is D-T-35 | T9a PLAN multi-offering form; D-T-35 |
| MP §13 member "verify" | 7.2: "Email confirmed", no identity or KYC screen (UX-D-25) | counsel (D-T-16) |
| MP §5A join in minutes, `/join/<code>`, password and recovery | 4.4, 7.2, SC-57, SC-58, the reset variant; T5a build, T5b switch-on | D-T-34 (host and path), D-T-33 (recovery timing) |
| MP §7 referral commission, §15 earning disclosures | 7.7: team and referral lines are period-level; disclosure slot without a computed figure | D-15 acceptance A2; N-05 writer (03, 07 D-T-18) |
| MP §12, §16 money in and out | 7.7 and 7.12: no screen implies a payout rail or a live collector; collector secrets are never rendered | D-T-15, T11a, `payment_collector` (04 T-ADR-10) |
| MP §15 agreements, terms, refund policy, claims review, Bangladesh law | C3, C8, 10.3 (gate equals 04 §12 allow-list, residual gap named); SC-59 stays empty until counsel texts exist | counsel; 03 §4.10 edit |
| MP §18 security vulnerabilities (penetration test, TK-B6-20) | none: a test plan and a backlog, not a UX matter | 06 §5.14, §10 |
| MP §13 admin Customers and assigned delivery teams | SC-93 on `GET /v1/customers`; SC-96 shows one assignee per quote (02 A20) | none |

Files read for this document: `engineering/transformation/MASTER_PROMPT.md`, `04_ARCHITECTURE_AND_DATA_MODEL.md`, audit notes 03, 04, 09, 10, 11 (and the headings of others), `engineering/context/UI_UX.md`, `engineering/STITCH_DESIGN_INVENTORY.md`, `apps/api/src/modules/iam/me-routes.ts`, `apps/web/src/components/{app-shell,status-badge}.tsx`, `apps/web/src/features/portal/{shell,more,team,blocks}.tsx`, `apps/web/tailwind.config.ts`, `apps/web/src/features/portal/team-rank.test.tsx`, `apps/web/src/refused-content.test.ts`. For the 2026-11-30 revision also: 02 (G4, G9, G11, G13, G15, G16, A20), 03 (§8.3, §11, Appendix A), 04 as revised (§4.2 to §4.9, §10, §11.3, §11.4, §13.2, §15, §16.2, §19), 06 (§5.3 to §5.8, §18), 07 (D-T-15, D-T-16, D-T-18, D-T-21, D-T-27, D-T-33, D-T-34, D-T-35), `apps/api/src/modules/comp/explanation.ts`, `apps/api/src/modules/ten/settings.ts` and a listing of `apps/web/src/app/(card)`. No code was changed and no test was run.
