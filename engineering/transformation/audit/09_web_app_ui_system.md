# 09 Audit: web application and UI system

Audited 2026-11-30, branch `claude/great-maxwell-qfh04p`, read-only. Requirements: `engineering/transformation/MASTER_PROMPT.md` (§1-§20). Existing-system sources read: `engineering/PROJECT_ENGINEERING_CONTEXT.md`, `engineering/MASTER_PROJECT_MEMORY.md`, `engineering/context/UI_UX.md`, `engineering/DESIGN_IMPLEMENTATION_GUIDELINES.md`, `engineering/STITCH_DESIGN_INVENTORY.md`, `engineering/DESIGN_COVERAGE_AND_GAP_REPORT.md`, `testing/UI_TESTING_REPORT.md`, `engineering/BUG_REGISTER.md`, and the code under `apps/web/` plus the API files that feed navigation (`apps/api/src/modules/iam/me-routes.ts`, `apps/api/src/lib/locale.ts`).
Method limits: no `node_modules` and no `.next` in this checkout, so nothing was built, typechecked or run. Test counts below are static greps or quotes from repo records; every such figure is labelled. Labels used: PROPOSED DEFAULT (configurable), NEEDS COUNSEL, UNVERIFIED.

---

## 1 Purpose and maturity

**What it is.** One Next.js app (`apps/web/package.json`: `next` 16.4.6, `react` 19.3.1, `tailwindcss` 3.4.19, `firebase` 12.19.0 for optional sign-in, `qrcode-generator` 2.0.4, `material-symbols` 0.48.3, `@fontsource-variable/inter` + `jetbrains-mono`) serving four surfaces, each with its own realm and shell:

| Surface | Route group | Realm | Shell | Designed for | Rendering |
|---|---|---|---|---|---|
| Staff application | `app/(staff)/` | `tenant` | `components/app-shell.tsx` `AppShell realm="tenant"` | desktop >= 1024 (UI_UX §7) | client components, data via `useResource` |
| Vendor console | `app/(vendor)/vendor/` | `vendor` | same `AppShell realm="vendor"` with fixed `VENDOR_SECTIONS` | desktop only | client |
| Distributor portal | `app/(portal)/portal/` | `portal` | `features/portal/shell.tsx` `PortalShell` | phone 360 first, slow line | **server components** (D-BM-12) + small client islands |
| Auth and public cards | `app/(card)/`, `app/(card-wide)/` | none | `components/card-layout.tsx` `CardLayout` | phone | client forms |

**Maturity.** Production-grade for the compensation back-office it was built for, not for the new business model. Evidence: all MVP-A and MVP-B screens that have a route are built to Stitch drawings (`engineering/STITCH_DESIGN_INVENTORY.md` §2), three browser QA rounds per increment (`testing/UI_TESTING_REPORT.md`), Impeccable audit scores 14/16-equivalent in B-MKT round 3, WCAG-oriented scripted passes with zero issues, CSP with per-request nonce (`apps/web/src/proxy.ts`, `lib/csp.ts`). It has **no** public marketplace, no member sales/CRM/learning/resource screens, no product/service/subscription admin, no public landing page, no Bengali, no PWA manifest or service worker (greps below). Every screen is a *compliance/compensation* screen; the UI vocabulary is "statement, run, ledger, guardrail, case".

**Size facts (verified by file listing).**
- `find apps/web/src/app -name page.tsx`: 76 pages = 46 staff + 15 portal + 6 vendor + 8 card + 1 card-wide.
- `apps/web/src/components/`: 46 files (36 components, 10 test files). `apps/web/src/features/`: 21 feature folders (admin, auth, cases, data, genealogy, guardrails, integrations, ledger, markets, migration, orders, overview, payouts, people, periods, plans, portal, privacy, qualification, tax, views). `apps/web/src/lib/`: 19 files.
- 200 files in `apps/web/src` start with `'use client'` (grep); 12 of 24 `features/portal/*.tsx` are client files, the rest render on the server.
- `app/layout.tsx` calls `await connection()` in the root layout: **every route, including sign-in, is rendered per request** (no static or ISR page exists; relevant for a public marketplace, see §7).
- Root metadata is `robots: { index: false, follow: false }`, title "Staff application" (`app/layout.tsx`).

---

## 2 Inventory

### 2.1 Route inventory per group (all under `apps/web/src/app/`)

Staff `(staff)` (46 pages). Navigation entries are server-generated from permissions in `apps/api/src/modules/iam/me-routes.ts` `TENANT_NAVIGATION` (key, path, `anyOf` permissions). A page whose path is not under an entry the user holds renders `NotAvailable` (`app-shell.tsx`: `current === undefined ? <NotAvailable />`).

| Nav key / permission (anyOf) | Routes | Stitch |
|---|---|---|
| `overview` / `dashboard.exec` | `/overview` | SC-35 |
| `compliance` / `compliance.read` | `/compliance`, `/compliance/snapshots`, `/compliance/snapshots/[id]`, `.../rows`, `/compliance/mappings` | SC-46, 10, 26, 25 |
| `guardrails` / `guardrail.read` | `/compliance/guardrails` | SC-11 |
| `imports` / `import.manage`; `migration` / `migration.manage`, `migration.signoff` | `/imports`, `/imports/new`, `/imports/[id]`, `/imports/mappings`, `/imports/migration`, `/imports/migration/[id]` | SC-24, 25, 16 |
| `periods` / `period.read`; `late` / `late.manage` | `/periods`, `/periods/[id]/runs/[runId]/review`, `/periods/late` | SC-01, 02, 32 |
| `plans` / `plan.read` | `/plans`, `/plans/[id]/versions/[v]`, `.../caps`, `.../change`, `.../simulations/[simId]` | SC-04, 05, 44, 42 |
| `people` / `participant.read`; `genealogy` / `genealogy.read` (all markets) | `/people`, `/people/[id]`, `/people/[id]/qualification`, `/genealogy` | SC-09, 43, 07 (+ `/people` has no drawing) |
| `cases` / eight `case.*.read`, `privacy.manage`, `case.grievance.read`, `register.read` | `/cases`, `/cases/[id]`, `/cases/duplicates`, `/cases/genealogy/new`, `/cases/registers` | SC-06, 08 |
| `orders` / `order.read`, `product.manage` | `/orders`, `/orders/[id]` | SC-31 |
| `ledger` / `ledger.read`; `tax` / `tax.read` | `/ledger`, `/tax` | SC-33, 12 |
| `payouts`, `reconciliation` / `payout.read` | `/payouts`, `/payouts/[batchId]`, `/payouts/reconciliation` | SC-03, 34 |
| `privacy` / `privacy.manage` | `/privacy`, `/privacy/[id]` | SC-15 |
| `settings` / five perms; `users`, `vendor_access`, `audit`, `markets`, `integrations` | `/settings`, `/settings/users`, `/settings/vendor-access`, `/settings/audit`, `/settings/markets`, `/settings/markets/[id]`, `/settings/integrations` | SC-29, 28, 14, 30, 17, 13 |

Portal `(portal)` (15 pages; nav from `portalNavigation()` in `me-routes.ts`: Home, Earnings, Rank, Team **or** Customers, More):
`/portal` (SC-37), `/portal/earnings`, `/portal/earnings/[runId]`, `.../lines/[lineId]`, `.../lines/[lineId]/dispute` (SC-18), `/portal/rank` (SC-19), `/portal/team` (SC-20), `/portal/customers`, `/portal/customers/[id]` (SC-21), `/portal/more`, `/portal/more/payment-details` (SC-22), `/portal/more/notifications` (SC-38), `/portal/more/language`, `/portal/more/my-data`, `/portal/more/tax-statements`.
Portal reads only `/v1/me*` endpoints (grep of `features/portal` + `app`: `/v1/me`, `/me/statements`, `/me/rank`, `/me/team`, `/me/customers`, `/me/bank-details`, `/me/tax-profile`, `/me/tax-forms`, `/me/notifications(+read-all, preferences)`, `/me/disputes`, `/me/privacy-requests`, `/me/locale`).

Vendor `(vendor)` (6): `/vendor`, `/vendor/tenants/[id]`, `/vendor/provisioning/new`, `/vendor/support-sessions`, `/vendor/users`, `/vendor/audit`.
Card `(card)` (8): `/` (`HomeRedirect`: role-home redirect, **not a landing page**), `/signin`, `/signin/vendor`, `/signin/mfa`, `/signin/enrol`, `/invitation`, `/portal/signin`, `/portal/signin/code`.
Card-wide `(card-wide)` (1): `/privacy-request` (SC-41, public, unauthenticated).
Other: `app/not-found.tsx`, `app/fonts.ts` (`next/font/local`), `app/favicon.ico`. There is no `public/` directory, no `manifest`, no `robots`/`sitemap` route (ls, grep: zero hits for `serviceWorker`, `manifest`, `navigator.share`, `whatsapp`, `wa.me`).

### 2.2 Shell, navigation, mobile behaviour

| Item | Real behaviour | Source |
|---|---|---|
| Staff header | fixed `h-12`; tenant legal name as text (no logo); avatar initials; roles; sign-out. No search, bell, glossary, tenant/market switcher (no API route, guidelines §6.4) | `app-shell.tsx` `TopBar` |
| Staff sidebar | width 208 px at >= 1280 (`xl:w-52`), 56 px icon rail with tooltips at 1024-1279 (`lg:w-14`), overlay opened by a "Menu" button below 1024. Items = `me.navigation` + client icon map `NAV_ICONS` (unknown key = no icon) | `app-shell.tsx` `SidebarNav`, `NAV_ICONS` |
| Staff bottom nav | **none**. No tab bar for staff or vendor | grep |
| Staff below 1024 | operable by scrolling only; UI_UX §7 promises a "works best on a larger screen" notice and three phone-designed tasks (SC-02 commit, SC-03 batch approval, SC-14 decision). grep `works best on a larger screen` in `apps/web/src`: **zero hits** (notice not implemented, UNVERIFIED whether the three tasks reflow) | `UI_UX.md` §7 |
| Vendor sidebar | fixed four sections, desktop only | `VENDOR_SECTIONS` |
| Portal shell | fixed top bar `h-16` (`pt-safe`), tenant name + section title, bell with unread dot, avatar. **Bottom nav < 768 px** (`md:hidden fixed bottom-0`, `h-16`, 5 items, labels always shown, 56 px min target, `pb-safe`); **top-bar nav >= 768 px**; content column `sm:max-w-[600px] md:max-w-[720px]`, `lg:has-[[data-side-panel]]:max-w-[1104px]`; skip link; focus moved to `<main>` on route change; links `prefetch={false}` (BUG-132) | `features/portal/shell.tsx` |
| Portal nav source | server: `portalNavigation()` returns `home, earnings, rank, team|customers, more` with English labels; the web ignores the API label and uses catalogue key `nav.<key>` (`navLabel` -> `knownMessage`), icon from client map `NAV_ICONS` (`home, earnings, rank, customers, team, more`; unknown key = `circle`). Test `i18n.test.ts` asserts every API portal nav key has `nav.*` words | `me-routes.ts` lines 70-80; `shell.tsx` |
| Bottom nav is portal-only and inline | it is not an extracted component; staff cannot reuse it without refactor | `shell.tsx` `ShellLayout` |
| Bottom sheet | `BottomSheet` inside `features/portal/statement-sheet.tsx` (< 1024 modal sheet via `useModalDialog`, >= 1024 a 360 px side panel). Not in `components/` | file header |

### 2.3 Component catalogue (`apps/web/src/components/`)

AppShell (`app-shell.tsx`), CardLayout, PageHeader, Button/LinkButton/`FOCUS_RING` (`button.tsx`), FormField/TextInput/Select/`TEXTAREA_CLASS` (`form-field.tsx`), FileDropZone, CodeInput, Modal (+`useModalDialog`; native `<dialog>`), StepUpModal/PasswordStepUpModal (lazy-loaded by `api-provider.tsx` to protect the bundle), Drawer, Popover, DataTable (+PaginationBar, `bare`, `stackOnPhone`), FiltersBar, Tabs, StatusBadge, Banner, ErrorSummary, KpiCard, FigureCard, Charts (line, paired bar, Sparkline, MeterBar as SVG, CSP-safe), ApprovalBar, RequestCard, Stepper, SegmentedControl, Switch, Avatar (initials only), Toast, `states.tsx` (Empty/Loading/Error/NotAvailable), SupportFrame, SecretText (copy-to-clipboard with status), QrCode (inline SVG from `qrcode-generator`), RowMenu, Icon (Material Symbols Outlined, local), SignOutButton, TotpSteps. Feature-level reusable blocks: `features/admin/form-dialog.tsx` (`FormDialog`, `summaryOf`), `features/admin/resource.ts` (`usePagedList` cursor paging), `features/admin/ui.tsx`, `features/views/{list-tools,saved-views}.tsx` (saved views, column chooser, list export), portal blocks `features/portal/{blocks,ui}.tsx` (`CARD`, `LINK_CARD`, `PAGE_TITLE`, `ShowMore`, `PortalSelect`).
Catalogue rule: new component needs a job no existing one does (UI_UX §8 governance). Components use semantic tokens only.

### 2.4 Design tokens and styling

- `apps/web/tailwind.config.ts`: Tailwind 3.4 `theme.extend` with 47 Material-style colour roles (`primary #003883`, `primary-container #1e4fa3`, `tertiary` greens, `error`, `surface-*`), spacing keys `space-xxs..2xl`, `gutter`, `margin`, `margin-mobile`, radii (`DEFAULT 2px, lg 4px, xl 8px, full 12px`: `rounded-full` is **not** a circle), 13 type roles (`display`, `title-lg`, `body-md`, `data-mono-*`...), fonts Inter + JetBrains Mono through CSS variables `--font-inter`, `--font-jetbrains-mono`. `darkMode: 'class'` is declared but unused: light only (`styles/globals.css` `color-scheme: light`, guidelines §6.5, UI_UX §1.3).
- `design/stitch/tailwind-theme.json` is canonical; `apps/web/src/styles/theme.test.ts` asserts equality and WCAG contrast of 14 text pairs. `styles/globals.css` (18 lines) = Tailwind layers, `.pt-safe`, `.pb-safe`. Old per-feature CSS files are gone.
- Design system doc: `design/stitch/stitch_complete_ui_screen_design/ledger_integrity/DESIGN.md` (265 lines). Brand: placeholder "AuditLedger" never ships; product name undecided (O-01/OQ-23); no logo, no tenant branding implemented (UI_UX §1.4).
- Fonts: local Latin-subset variable woff2 only (`app/fonts.ts`, `inter-latin-wght-normal.woff2`). **No Bengali glyph coverage.** Icons: Material Symbols Outlined variable woff2 (~3.9 MB per BUG-132 record), imported globally in `app/layout.tsx`.
- Visual rules that constrain a sales-oriented UI (UI_UX §0): no imagery, no gradients, no illustrations on work screens, no celebratory animation, no countdowns or urgency styling, one primary action per view, negative amounts use primary text colour + minus sign (not red), no word "wallet".

### 2.5 Data fetching

| Surface | Mechanism | Detail |
|---|---|---|
| Staff, vendor | Browser -> same-origin `/v1/*` -> Next rewrite to API | `next.config.ts` `rewrites: /v1/:path* -> ${API_URL ?? http://127.0.0.1:4000}/v1/:path*`; comment: rewrites are resolved at **build time** (API_URL must be set before `next build`). Session cookie HttpOnly SameSite=Strict, first-party because of the rewrite |
| Client calls | `lib/api.ts` `createApiClient`: envelope `{data, meta}` / `{error}`, `ApiError`, `Idempotency-Key` via `newIdempotencyKey()`, CSRF header `X-Requested-With: fetch` on non-safe methods, `credentials: same-origin`, support-session header | `components/api-provider.tsx`: 401/MFA codes -> `leavePage` redirects; `STEP_UP_REQUIRED` -> lazy `StepUpModal` (TOTP) or portal password re-auth, action retried with the same key |
| Reads in pages | `lib/use-resource.ts` `useResource(path, query, pollWhile)` (abort on change, stale answer ignored, optional 3 s poll `POLL_INTERVAL_MS`), `features/admin/resource.ts` `usePagedList` (cursor pages) | all staff pages load after hydration: HTML shell + client fetch |
| Identity | `GET /v1/me` once in `lib/session.tsx` `useMe` -> `SessionContext`; `lib/me.ts` `shellRedirect`, `homePath` (first navigation entry) | MFA pending -> `/signin/enrol` or `/signin/mfa` before any page |
| Portal | Server components call the API directly with `fetch(API_URL + path)` forwarding `cookie`, `user-agent`, `accept-language`, `x-forwarded-for`, `cache: 'no-store'` | `features/portal/i18n/server.ts` `serverGet`, `serverList`, `settle`, request-cached `readMe`/`portalSession` (401 -> `/portal/signin`; staff session -> `/`; MFA pending -> `/signin/mfa`). `API_URL` is read at **runtime** here, at **build** time in `next.config.ts` (two settings, same variable) |
| Page gate | `proxy.ts` only sets CSP (fresh nonce per request, Firebase sources on auth pages only) and the `x-nmp-surface: portal` header; **no auth check in the proxy**. Staff gating = client `AppShell`; portal gating = server layout | `proxy.ts`, `lib/navigation.ts` `realmOf` |
| Headers | `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer`; CSP: `img-src 'self' blob: data:`, `connect-src 'self'` (+Firebase), `font-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, no `frame-src` except Firebase | `next.config.ts`, `lib/csp.ts` |

### 2.6 i18n

- Only the **portal** is localised: `features/portal/i18n/{en,de}.ts` (en 613 lines, de 599 lines of key/value), `index.ts` (`SUPPORTED_LOCALES = ['en','de']`, `negotiate()`, `translator()`, `_one/_other` plurals via `Intl.PluralRules`), `server.ts` (`documentLang`, `portalTitle`), `translate.ts`. Mirror of `apps/api/src/lib/locale.ts` `SUPPORTED_LOCALES` (equality tested in `i18n.test.ts`).
- Staff, vendor and card pages: English only, strings inline in TSX (`app-shell.tsx` "Skip to main content", "Menu", "Loading your workspace"...). Root `<html lang>` is `en` off the portal surface (`documentLang`).
- **Bengali / `bn`: not supported.** grep `\bbn\b|bengali|bangla` over `apps` and `packages` ts/tsx/sql: one hit, `packages/db/test/bmkt-guards.test.ts:406` where `'BN'` is a market code (Brunei), not a language. What would have to change (all verified): `SUPPORTED_LOCALES` in both `apps/web/.../i18n/index.ts` and `apps/api/src/lib/locale.ts` (equality test), a `bn.ts` catalogue typed `Catalogue` with every `en` key and identical placeholders (release check in `i18n.test.ts`), API mail catalogue (`apps/api/src/modules/dist/mail-catalogue.ts`, referenced by `dist/templates.test.ts`), `LOCALE_LABELS`, and a Bengali-script font subset (only Latin is loaded; guidelines §3 says add scripts "only when FR-DIST-007 requires them"). DB already permits it: `user_account_locale` CHECK `^[a-z]{2}$` in `packages/db/migrations/0702_bmkt_registers_locale.sql` (and `notification_locale_check`). Market gate: `apps/api/src/modules/ten/checklist.ts` item `portal_languages` is `missing` while a market lists a language tag outside `SUPPORTED_LOCALES` (so a Bangladesh market with `bn` blocks go-live until the catalogue exists). Money/number formatting: `features/portal/format.ts` `formatMoney` uses `Intl.NumberFormat(locale)`; Intl `bn` defaults to Bengali digits, a product decision to make (UNVERIFIED how `currencyDigits('BDT')` behaves; BDT is ISO 4217 so Intl knows it). Plan decision DEC-20 (Bangladesh) is in §8.
- Typography tolerance: UI_UX §6.8 requires 40 % longer strings and CSS logical properties; Bengali is LTR.

### 2.7 Test layout

| Layer | What exists | Where |
|---|---|---|
| Web unit/component | Vitest 3 (root `package.json`), root config `vitest.config.ts` includes `apps/web/src/**/*.test.{ts,tsx}`; node env unless the file starts with `// @vitest-environment jsdom` (71 web test files use jsdom); `@testing-library/react` 16.3.3 + `user-event`; helpers `src/test/{render.tsx,fetch.ts,dom.ts}` (`renderWithProviders` with a fetch mock) | `apps/web/src` |
| Counts (static) | 87 web test files: components 10, features 68, lib 5, root 3 (`proxy.test.ts`, `refused-content.test.ts`, `statement-budget.test.ts`), styles 1. Grep of `it(/test(/it.each(` call sites: features 749, components 78, lib 40, root 5 = 872 (it.each expands further). **Not executed here.** Recorded runs: MVP-A web only 38 files / 262 tests (`testing/UI_TESTING_REPORT.md` Final status, 2026-11-12); whole repo at B-MKT: 257 files, 5602 passed, 0 failed/skipped (`MASTER_PROJECT_MEMORY.md` B-MKT, includes web) | |
| Static guards | `refused-content.test.ts` (TS-67 web part): fails if any non-test `.ts/.tsx/.css` under `apps/web/src` contains `wallet` (case-insensitive); `i18n.test.ts` release check; `theme.test.ts`; `lib/csp.test.ts`; `lib/navigation.test.ts` | |
| Budget | `scripts/statement-budget.mjs` (TS-30/NFR-PERF-06): fetches a portal page with a session cookie, sums gzip/br bytes of document + scripts + stylesheets + modulepreload (fonts and `nomodule` excluded), exit 1 above `150 * 1024`; self-tested by `src/statement-budget.test.ts` | |
| Playwright | `@playwright/test` 1.62.1 is a root devDependency but **no `*.spec.ts` exists** (find). Browser QA was run with Playwright MCP by agents, results written to `testing/UI_TESTING_REPORT.md`; the only checked-in Playwright code is the visual harness `testing/visual/{compare,render-references,stitch,fidelity}.ts` (self-tested by `testing/vitest.config.ts`) | |
| Visual regression | Fidelity harness compares computed styles and screenshots of the app against Stitch renders at 1440/1280/768/390; screens in `testing/visual/screens.json` (3 keys: properties, landmarks, screens); 74 result JSON files in `testing/visual/results/`; report `testing/VISUAL_REGRESSION_REPORT.md`. Pixel mismatch is informational (1.4-11.1 %), findings graded high/medium/info | |
| A11y | Impeccable audit (audit mode) + scripted DOM pass (one `main`, one `h1`, no heading skip, no unnamed control, no unlabelled field, no duplicate id, no overflow) in each QA round. No `axe`/`jest-axe` dependency (grep: zero). VoiceOver not executed (B-MKT round 2). TS-54 (full WCAG scan + screen reader) not shown as run | `testing/UI_TESTING_REPORT.md` |

### 2.8 Stitch screens (47 ids, 48 files in `design/stitch/stitch_complete_ui_screen_design/`)

Shell variants: staff S1-S8 are desktop-only drawings with a fixed 208/288 px sidebar and no menu, drawer or collapsed state; portal P1/P2 are phone-only drawings with bottom nav (no `sm:/md:/lg:` classes); card C1 (`STITCH_DESIGN_INVENTORY.md` §1).

| Class | Screens | Built? | Fit for a mobile-first sales member |
|---|---|---|---|
| Portal phone (mobile-first, member-facing) | SC-18 statements/line explanation, SC-19 rank, SC-20 team, SC-21 customers, SC-22 bank/tax profile, SC-37 home, SC-38 notifications/profile | all built (B5/B-MKT) | **Right fit** as patterns (cards, 44 px targets, bottom sheet, server-rendered). Content is compensation-statement oriented (SC-37 home = latest statement net, no targets or counts by rule) |
| Auth/public card | SC-27 sign-in/2FA, SC-41 public privacy request, SC-40 public earnings disclosure | SC-27, SC-41 built; SC-40 **Pending** (V1) | Right fit (phone cards). SC-40 is the only drawn public prospect-facing page |
| Staff analytic/operational (desktop only; tables, KPI strips, run reviews, drawers) | SC-01 periods/runs, 02 run review (+ commit modal), 03 payout batches, 04 plan versions, 05 caps/pools, 06 cases, 07 genealogy explorer, 08 genealogy change/duplicates, 09 participant record, 10 compliance reports, 11 guardrails, 12 tax, 13 integrations, 15 privacy requests, 16 migration, 17 market launch, 24 imports, 25 mapping, 26 drill-down, 28 users/roles, 29 tenant settings, 30 audit log, 31 orders explorer, 32 late queue, 33 ledger, 34 payout reconciliation, 35 executive overview, 42 simulations/goldens, 43 qualification, 44 plan change, 46 compliance overview | built except none pending in this list | **Wrong fit for a mobile-first sales member**: admin or compliance analyst tasks, dense tables, multi-column inspectors, step-up approval flows. Reusable only as *admin* patterns (§6) |
| Staff pending | SC-23 earnings disclosure builder, SC-36 global search, SC-45 integrity signals, SC-47 licence/diagnostics (self-hosted) | **Pending** (no route) | SC-36 search could host a catalogue search later; the others are compliance/licensing, not member-facing |
| Vendor | SC-39 vendor operations console | built (in the vendor shell, not the drawn tenant shell) | Platform operator only |

Counts: 7 portal + 3 auth/public + 37 staff/vendor = 47. Several portal-class drawings contain member-growth content that rules forbid (BR-HON-01): SC-20 portraits/leg counts/Export, SC-21 growth deltas, SC-37 activity snapshot, SC-19 streak/next-rank (all "not rendered (must not)" per inventory §2). No Stitch drawing exists for: marketplace, product page, cart/checkout, sales center, CRM pipeline, learning center, resource library, subscription/product admin, member dashboard with sales metrics.
Other routes with no Stitch design: `/people` list, `/settings/markets`, `/vendor/users`, `/vendor/audit`, `/invitation`, `/portal/more/tax-statements` (guidelines §9, `MASTER_PROJECT_MEMORY.md` Design implementation status).

---

## 3 How it works (real flows)

**3.1 Staff page load.** Browser requests `/overview` -> `proxy.ts` sets CSP nonce -> root layout (`await connection()`) renders `<html lang="en">` with `ToastProvider` + `ApiProvider` -> `(staff)/layout.tsx` `AppShell realm="tenant"` -> `useMe()` calls `GET /v1/me` -> `shellRedirect` sends pending-MFA users to `/signin/enrol|mfa?next=...`, other-realm users to their home -> sidebar built from `me.navigation`, `activeEntry(pathname, entries)` picks the longest matching path; unmatched path = "Not found or not available to you" -> page component (`'use client'` feature) calls `useResource('/v1/...')`. Pages never hide data client-side; the server omits fields (UI_UX §0).

**3.2 Staff sign-in.** `/signin?tenant=<slug>` (`features/auth/sign-in-form.tsx`) -> `POST /v1/auth/...` -> `afterSignInPath(nextStep, target)` -> MFA (TOTP) -> `HomeRedirect` at `/` -> `homePath(me)` = first navigation entry. `safeNext()` blocks open redirects. Firebase sign-in is optional (`FIREBASE_AUTH_DOMAIN`, CSP widened only on auth pages).

**3.3 Mutations.** A `FormDialog` (`features/admin/form-dialog.tsx`) creates one `newIdempotencyKey()` per user action, posts, maps `VALIDATION_FAILED` issues to field ids in an `ErrorSummary`. A sensitive route answers `STEP_UP_REQUIRED`; `ApiProvider` hides open dialogs, shows one `StepUpModal`, retries with the same key, restores dialogs and focus (BUG-045 fix).

**3.4 Portal page load.** `/portal/earnings` -> `proxy.ts` marks surface `portal` -> root layout `documentLang()` reads `/v1/me` (request-cached) -> `(portal)/layout.tsx` `portalSession()` + unread count -> `PortalShell` receives `me`, `locale`, **only the effective locale's catalogue** (so page scripts do not carry both) -> page (server component) fetches statements through `serverGet`, renders complete HTML; client islands only for sheets, filters, forms. No JS = net, gross, withholding still readable (B-MKT W-B-MKT-6 note).

**3.5 Portal language.** Effective locale = user setting -> market-offered -> Accept-Language (`negotiate`) -> `en`; `offered = market languages ∩ SUPPORTED_LOCALES` (`apps/api/src/lib/locale.ts` `offeredLocales`); choose at `/portal/more/language` (`PUT /v1/me/locale`).

**3.6 Mobile behaviour summary.** Portal: bottom nav + 600/720 px column + bottom sheet + 44 px targets + reflow at 320. Staff: hamburger overlay below 1024; tables scroll; no card reflow generically (`DataTable stackOnPhone` exists as a prop, used on selected tables).

---

## 4 Test coverage and known open bugs

**Coverage.** Every built screen has a feature-level jsdom test with a fetch mock (e.g. `features/portal/{self-service,statements,team-rank}.test.tsx`, `features/periods/{periods,review,close}.test.tsx`). Per-feature static `it(` counts: admin 131, portal 77, data 62, cases 55, auth 52, plans 44, markets 42, periods 41, people 41, integrations 41, payouts 26, orders 22, tax 20, ledger 19, migration 15, views 14, privacy 12, genealogy 12, overview 10, guardrails 7, qualification 6. Weakest: guardrails, qualification, genealogy, overview (<= 12). No end-to-end spec files in the repo; browser workflows are agent-run logs (`testing/UI_TESTING_REPORT.md`, rounds per increment B1-B-MKT; W-B-MKT-1..7 pass, W-B-MKT-0 partial). UNVERIFIED in this audit: current pass/fail (cannot run).

**Open web-relevant bugs** (`engineering/BUG_REGISTER.md`, state as of B-MKT round 3, 2026-11-20):

| Bug | Sev | Summary |
|---|---|---|
| **BUG-132** | MEDIUM | Portal low-bandwidth budget. `statement-budget.mjs` on the German Oct statement: **FAIL 179.3 KB > 150 KB** (document 21.3, CSS 9.4, JS 148.6 = react-dom 70.1 + Next runtime 45.4 + 33.1 other); was 225.6 KB (CDP measure) / 195.8 KB earlier. CDP 1.6 Mbit/s 300 ms cold: 185.7 KB excl. fonts; fonts 4.0 MB, 3.9 MB of it Material Symbols woff2 (fonts exempt by PLAN). Content visible at 0.36 s (passes). Register says the framework floor alone exceeds budget; **owner decision pending** (raise budget, drop React/Next on the statement route, or other). Mitigations already in code: `prefetch={false}` on portal links, step-up dialogs lazy-loaded, one catalogue per page, no prefetch fetch |
| BUG-131 | MEDIUM | SC-02 run review: analyst gets no "Withheld" KPI/tab because `features/periods/review-page.tsx:87` gates on `can('tax.read')` (web part open after round 3) |
| BUG-139 | LOW | grievance register CSV `state approved`, empty `escalated` (API, CPL) |
| BUG-141 | LOW | duplicate `bank_detail.changed` mail; German "von keinem" literal |
| BUG-142 | LOW | German `tax_form.available` mail says "Bescheinigung" (forbidden claim wording) |
| BUG-023, 025-029, 045-048 | LOW | MVP-A copy/accessibility leftovers (focus to body after dialog trigger removed, stacked step-up dialog, etc.) |

**Accessibility record.** Impeccable scores 12 -> 14 -> 15/16 (MVP-A), 14/16-equivalent B-MKT; two `side-tab` `border-l-4` detector warnings (`banner.tsx`, `error-summary.tsx`, `cases/case-detail.tsx:298`, `portal/notifications.tsx:88`) accepted as Stitch anatomy. Dark theme, RTL, 40 % string growth: not executed. BUG-028 focus loss open. Charts: palette not CVD-checked (O-10) so chart use is formally blocked until verified.

---

## 5 What works / what is incomplete

**Works (verified by code read + QA records).**
- Server-driven navigation: items absent (not disabled) per permission and market scope; reusable for any new role.
- Portal shell: bottom nav on phone, top bar on tablet+, server-rendered, locale-aware, safe-area handling, skip link, `aria-current`, focus management.
- Component set and CSP-safe patterns (no inline `style`, SVG meters, no `onclick`, no external images/fonts/scripts).
- Idempotent mutation helper, step-up flow, cursor-paged lists, saved views, CSV export of lists, file upload (evidence) with `FileDropZone`.
- Design tokens tested against the Stitch canon; WCAG contrast of 14 pairs unit-tested.
- Auth, MFA, invitation, public privacy form.

**Incomplete or absent (relative to what a sales product needs).**
- No public landing/marketing page, no robots/sitemap/OG metadata, `noindex` root (so no SEO surface). `/` is only a redirect.
- No catalogue/marketplace, product page, plan comparison, checkout, order tracking, inquiry/quotation form, subscription views (zero routes; API has none either: `engineering/transformation/audit/05_orders_imports_integrations.md` states SKU is only a volume key).
- No share UI: no copy-link control for referral links (`SecretText` copies TOTP secrets only), no WhatsApp/Facebook share, no `navigator.share`, no QR for links (QrCode exists as a component).
- No PWA manifest or service worker, although X-15 and UI_UX §7 call for an "installable web app" and an offline last-statement (`UI_UX.md` §4.4 "service worker keeps last viewed"): grep zero. UNVERIFIED whether any build step adds them.
- Staff phone notice and phone reflow of staff pages (UI_UX §7) not found in code.
- Pending Stitch screens SC-23, 36, 40, 45, 47 (no routes).
- Portal translated, staff not; one language pair only.
- Brand/logo/tenant branding: none (OQ-23).
- BUG-132 unresolved.
- Impeccable has no `PRODUCT.md`/`DESIGN.md` for `apps/web` ("NO_PRODUCT_MD", incumbent code is authority).

---

## 6 What the new business model can reuse unchanged

| Need (master prompt §) | Reusable asset | Reuse level |
|---|---|---|
| Bottom navigation, mobile member app shell (§14) | `PortalShell`: fixed top bar, `md:hidden` bottom nav (5 items, labels, 44-56 px targets, safe-area), top bar >= 768, centred column, skip link, focus-on-route-change | **As is** for <= 5 items; nav comes from the API `portalNavigation()` plus keys in `NAV_ICONS` and `nav.*` catalogue keys. Master-prompt nav has 9 entries: needs a 5-slot bar + More (the portal already uses More for overflow) |
| Member dashboard redesign (§5C) | `PortalHome` pattern (server component, `CARD`, `LinkButton`, KPI-like tiles, `EmptyState`, alerts capped with "see all"), `KpiCard`, `StatusBadge`, `formatMoney` (BigInt-safe minor units) | **Pattern reusable**; contents must be new (no sales, customer, subscription, referral data endpoints). Hard rules restrict what may appear (§8) |
| Sales center / share links (§6) | `QrCode` (SVG), `SecretText` (clipboard + status), `LinkButton`, bottom sheet, `Switch` | Components reusable; share/WhatsApp/copy-link UI is new work |
| CRM pipeline for members (§8) | `features/portal/customers.tsx` (cards, chips, sort, `ShowMore`), `DataTable stackOnPhone`, `Tabs`, `SegmentedControl`, `FormField`, `FormDialog`, `Stepper` | List/detail and form patterns reusable; a Kanban/pipeline view does not exist (new component; X-13 forbids "CRM pipelines" as native) |
| Learning center (§10) | `Tabs`, cards, `states`, progress as `MeterBar` (SVG, CSP-safe), `Stepper`, `FileDropZone` (admin upload) | Layout primitives only. No media player, no quiz, no certificate; CSP `frame-src`/`img-src`/`media-src` need review for embedded video (see §9) |
| Resource library (§11) | `FileDropZone`, `DataTable`, `FiltersBar`, `download-link.tsx` (portal download), `SecretText` copy | Admin upload + member download patterns reusable; storage/API absent |
| Public marketplace (§4) | `CardLayout` (public card pattern), `PageHeader`, `Button`, `Tabs`, `StatusBadge`, tokens, fonts, `FormField` for inquiry | **Tokens and primitives only.** No public layout, no static rendering, no image support under current CSP/rules; needs a new route group (e.g. `(public)`) |
| Admin product/service/subscription management (§13) | Staff shell + `NAV_ICONS`; `DataTable`, `FiltersBar`, `Drawer`, `FormDialog`, `usePagedList`, saved views, list export, `ApprovalBar`, versioned-object pattern from `features/plans` (list -> version page -> governance bar), `features/integrations` tabs, `features/admin/settings` | **Best reuse area.** Needs API nav entry in `TENANT_NAVIGATION`, permission strings, new routes under an existing or new nav path |
| Subscription status views | `StatusBadge` state map, `features/payouts` batch pages (state timeline + KPI cards), `features/periods` Stepper | Patterns |
| Notifications / alerts (§4 renewal reminders) | Portal inbox (`/portal/more/notifications`, `/v1/me/notifications`, unread dot in the shell), preferences UI | Reusable for renewal/commission notices if the API emits them |
| i18n (Bengali) | catalogue mechanism, `translator`, `negotiate`, plural support, release-check tests | Mechanism reusable; **bn catalogue + font + API mirror new** |
| Auth/registration (§5A) | `features/auth/*`, `invitation-form.tsx`, `safeNext`, MFA | Sign-in reusable; self-service registration with referral code does not exist (UI_UX: `/invitation` only). `/join/<code>` route absent (grep `referral_code|/join/` zero, per `04_participants_genealogy_portal_crm.md`) |
| Admin approvals (§7 commission policies) | `ApprovalBar`, `RequestCard`, `StepUpModal`, SoD UI patterns | Reusable |

Hosting verdict (how much of the existing UI can host each new area):

| New area | Host in existing UI? | Verdict |
|---|---|---|
| Public marketplace | No existing public surface; `(card)` layouts are 480 px auth cards; root `noindex`; every page dynamic; CSP blocks external images | New route group + SEO + static/ISR + image/CSP decisions. Reuse tokens/components only |
| Member dashboard redesign | Yes: portal home + shell | Replace `PortalHome` content; the shell stays |
| Sales center | Partially: new pages under `(portal)`; primitives exist | New feature folder; new nav item |
| CRM pipeline | Partially: customers list pattern exists but is read-only order-derived (`/v1/me/customers`) | New pages + new data model; pipeline view is new |
| Learning center | Layout only | New pages; media/CSP and certificate wording issues (§8) |
| Resource library | Layout + upload components | New pages; storage/API absent |
| Admin product/service/subscription mgmt | Yes: staff shell, tables, drawers, form dialogs, versioned-object pattern | Add nav entries and routes; strong fit |
| Bottom navigation | Yes (portal), not extracted; staff has none | Extract or extend `PortalShell`; keep <= 5 slots |

---

## 7 Gaps against the master prompt

| Req | Status | Note |
|---|---|---|
| §14 member nav (Dashboard, Marketplace, My Sales, My Customers, My Network, Earnings & Wallet, Learning, Resources, Profile) | **absent** | Portal has Home, Earnings, Rank, Team/Customers, More. "My Customers" ~ `/portal/customers` (order-derived), "My Network" ~ `/portal/team` (policy-limited), profile ~ More. Six items missing |
| §14 admin nav (Overview, Products, Services, Orders, Subscriptions, Members, Customers, Network, Commissions, Wallet & Withdrawals, Marketing Resources, Reports, System Settings) | **partial** | Staff nav has Overview, Orders, People ("Members"), Genealogy ("Network"), Payouts/Ledger (finance), Settings. Missing: Products, Services, Subscriptions, Customers, Marketing Resources, Reports (nav keys `TENANT_NAVIGATION` has no `reports`) |
| §14 mobile-first, bottom nav, avoid complex tables on mobile | **partial** | Portal yes; staff is desktop-first with hamburger overlay; no phone notice or reflow verified |
| §14 design system, reusable components | exists | 36 component files + tokens; no marketing/commerce components (product card, price plan, comparison table, hero, testimonial, FAQ accordion, gallery, video, rating) |
| §14 accessible typography, consistent colours | exists | tested; Bengali typography absent |
| §4 marketplace (list, detail, compare plans, images, FAQ, testimonials, purchase/inquiry) | **absent** | no route, no component, no API; UI_UX §0 forbids imagery |
| §4 purchase workflow, order tracking, subscription management views | **absent** | none; checkout also conflicts with X-16 (§8) |
| §5A registration with `company.com/join/CODE`, auto-captured referral code | **absent** | `/invitation` is token-based onboarding; no `/join`, no referral-code table (audit 04) |
| §5B guided onboarding, tooltips, walkthroughs | **absent** | only TOTP enrolment steps (`totp-steps.tsx`); no tooltip/walkthrough component |
| §5C dashboard metrics (earnings, balance, sales, customers, referrals, subscriptions, pending commissions) | **partial** | home shows latest committed statement net, payout state, alerts. "Portal shows committed data only" (UI_UX §0) so "pending commissions" conflicts. No sales/customer/referral data |
| §6 referral links, product links, WhatsApp/Facebook share, copy-link, landing pages, lead/sales tracking | **absent** | no UI, no API, no `navigator.share` |
| §8 CRM pipeline, reminders, notes, communication history | **absent** | `/portal/customers` is a read-only list of serviced buyers (header of `customers.tsx`: "No earnings per customer... no exports") |
| §9 network list + tree, performance, active/inactive | **partial** | `/portal/team` (list drill-in, per-level totals, visibility policy) and staff `/genealogy` tree. No active/inactive, growth, team sales/commission (BR-HON-01 forbids growth/leaderboards) |
| §10 learning center (video, quizzes, progress, certificates, paths) | **absent** | no route, no component |
| §11 resource center | **absent** | no route; `FileDropZone` only used for imports/evidence |
| §12 wallet screens | **partial/conflicts** | Portal earnings, statements, payment details exist; no "wallet" naming allowed (§8). Withdrawal request UI absent (payouts are batch-driven by staff; member cannot request) UNVERIFIED against API |
| §13 admin products/services/subscriptions/members/sales/finance/analytics | **partial** | Members (people), finance (ledger, payouts, tax), cases exist; products/services/subscriptions/sales/revenue analytics (MRR/ARR/retention) absent; `/overview` is compliance-oriented KPIs |
| §15 safeguards visible in UI (disclosures, refund policy, no income claims) | **partial** | disclosure link slot (BR-HON-02) not built (SC-40 pending); static-copy guard tests exist for "wallet" and certification wording |
| §16 automated tests | exists | 87 web test files (static); no e2e specs |
| §18 human-like QA journeys | **partial** | agent-run Playwright MCP rounds exist per increment; none for the §18 journeys (they depend on features that do not exist) |
| i18n Bengali (target market §15 Bangladesh) | **absent** | §2.6 |
| Low-bandwidth public/member pages | **partial** | portal server-rendered, budget script exists, BUG-132 fails the 150 KB budget |
| Installable/offline web app (UI_UX §4.4, X-15) | **absent** | no manifest or service worker |

---

## 8 Conflicts with existing hard rules

| Master prompt ask | Rule | Source | Why it conflicts / how to proceed |
|---|---|---|---|
| §12 "Enhance the wallet", §14 nav "Earnings & Wallet" | X-03 no wallets, stored value, e-pins, crypto; use "earnings balance owed by the tenant", derived from ledger. UI rule: word "wallet" never used | `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md` X-03, K-7; `UI_UX.md` §0 | **Hard test**: `apps/web/src/refused-content.test.ts` fails the build if any non-test file under `apps/web/src` contains `wallet`. Use "Earnings balance" in labels and keep "wallet" out of every file (nav keys, routes, CSS, comments). K-7 notes DEC-03 "Provisional (counsel Q-2)" but engineering treats it as hard; only the founder can relax it |
| §6, §14 conversion-focused pages, urgency/CTAs, §4 images, testimonials, "no clutter" with product imagery | UI_UX §0: no imagery, no gradients, no illustrations, no urgency styling/countdowns/celebration; BR-HON-01; one primary action per view | `UI_UX.md` §0; guidelines §6.8 | A marketplace needs product images and conversion styling. A scoped exception for the public marketplace group needs a founder/design decision recorded as a DEC; member work screens can stay under the rule. Proposed: PROPOSED DEFAULT (configurable) apply UI_UX §0 imagery rule to staff/portal work screens only, marketplace gets images from same-origin assets |
| §5C, §9, §14 "performance bonuses", "network growth", "team sales", leaderboards-like "network performance" | X-01 / BR-HON-01: no recruit leaderboards, recruit counts as rankings, targets dashboards, growth deltas, streaks, next-rank prompts, income projections, "earn up to" | DECISIONS X-01, K-4; guidelines §6.8; TS-53 scans statement/rank pages | Dashboard "network performance" and "team sales" may show real sales volumes only; no rankings, growth deltas, recruit counts as achievement. FR-DIST-009 leader dashboard is V1 and also bounded by X-01 |
| §5C "pending commissions" | UI_UX §0: portal shows committed data only; open periods show status, never an estimate | `UI_UX.md` §0 | A pending/estimated commission figure is an estimate. Needs a rule decision: show state only ("pending: run not committed"), or a founder-approved exception |
| §8 CRM pipeline, §10 learning center, §4 storefront/checkout | X-13 no native storefront, inventory, LMS, marketing automation, CRM pipelines, GL: integrate or drop; X-16 no customer accounts/storefront screens, only two public customer-facing pages; X-17 no recruiting tools | `DECISIONS_AND_OPEN_QUESTIONS.md` X-13, X-16; DEC-01, DEC-06, DEC-13 | The new business model is the reverse of these refusals. Requires explicit founder reversal of DEC-01/06/13 (it is a business-model change, not a UI change) and an update of X-13/X-16 and `refused-content`-style guards before building. NEEDS COUNSEL is not the right label: this is a product-scope decision |
| §6 landing pages, public pages | X-16: public surface = SC-40 earnings disclosure + SC-41 privacy request only | same | Public marketplace = third and further public page types |
| §10 "completion certificates" | `features/portal/i18n/i18n.test.ts` fails if any catalogue value matches `/filed\|certified\|certificate\|zertifiziert\|bescheinigung/i` (tax-statement wording rule, PLAN §5) | test source | Any learning-certificate string in the portal catalogue fails the test; change the test to scope to `tax_forms.*`/`tax.*` keys first (code change, record as DEC) |
| §14 admin "tenant branding", product name | OQ-23 brand undecided; UI_UX §1.4 tenant branding rules; no logo allowed (`guidelines §4`) | `UI_UX.md` §1.4 | Needs a brand decision before marketplace work |
| §14 "bottom navigation" | X-15 no native mobile app; responsive installable web app | X-15, DEC-12 | No conflict; web bottom nav is allowed. UI_UX §4.4 caps bottom bar at 5 items, labels always visible |
| Dark/other themes | light only by decision | guidelines §6.5 | none required |
| §15 target market Bangladesh | X-20 / DEC-20: do not sell to Bangladeshi MLM operators; tenants cannot select Bangladesh for multi-level plans; Bangladesh single-level affiliate pack only after counsel (AQ-13) | `DECISIONS_AND_OPEN_QUESTIONS.md` X-20, DEC-20 | Adding `bn` UI language is technically independent of market gating, but a Bangladesh-facing multi-level network UI is blocked by DEC-20. NEEDS COUNSEL (AQ-13; master prompt §15 itself requires Bangladesh law review) |
| Controls need API routes | guidelines §6.4: a control with no API route is not rendered | `DESIGN_IMPLEMENTATION_GUIDELINES.md` §6.4 | New screens must ship only with their API routes; no "coming soon" |
| Navigation rule | items the user cannot use are absent, not disabled; server generates nav | `UI_UX.md` §0 | New nav entries must be added in `me-routes.ts` with permission strings; staff pages not under an entry render NotAvailable |
| Portal client code must not import staff features or the catalogue index (bundle budget) | `MASTER_PROJECT_MEMORY.md` B-MKT contracts | Adding commerce/learning widgets to portal client bundles worsens BUG-132 |
| Stitch precedence | Stitch = visual source of truth; product rules win over drawings | guidelines §1 | New screens have no Stitch drawing: guidelines §9 "screens without a Stitch design" governs; DESIGN.md update needed for new semantic colours |

---

## 9 Risks and constraints for extending this area

1. **Bundle budget (BUG-132).** The portal framework floor (react-dom 70.1 KB + Next runtime 45.4 KB gz) already exceeds 150 KB on its own. Any new member page, charts, video, rich editor or share SDK makes it worse; the budget applies to statement pages only (script measures one page), but "usable on 1.6 Mbit/s" is the stated mobile promise. Needs the owner decision recorded in the register before adding member features; keep new member pages server-rendered, lazy-load islands, no third-party scripts (CSP `script-src` is nonce + `strict-dynamic`).
2. **Every route is dynamic** (`await connection()` in root layout) and root metadata is `noindex`. A public marketplace needing SEO, caching, OG tags and fast first paint needs a separate root/route group that is statically rendered or ISR and indexable; changing the root layout affects all four surfaces (nonce depends on per-request rendering: `proxy.ts` comment).
3. **CSP and headers block typical marketplace content:** `img-src 'self' blob: data:` (no remote product images or avatars), no `media-src`/`frame-src` (embedded demo video or iframe demo links need new directives; Firebase is the only exception), `connect-src 'self'` (no analytics, no payment SDK XHR to a PSP). `X-Frame-Options: DENY` and `frame-ancestors 'none'` (no embedding marketplace pages elsewhere). Payment redirects to a hosted PSP page work; embedded card fields do not. Any change needs `lib/csp.test.ts` updates and a threat note.
4. **No public data path.** The API's public endpoints are limited; staff and portal calls need a session cookie. A catalogue endpoint without a session, rate limiting, bot protection and a cross-tenant rule (tenant from hostname, X-08: tenant id never from the client) is new API work; web side must resolve tenant from host/slug (`tenantSlug()` in `lib/navigation.ts` only validates a slug).
5. **Staff app is client-rendered and desktop-first.** Admin product/service/subscription screens will inherit that: fine for admins; do not reuse for member screens. Staff pages outside a server-provided navigation entry are NotAvailable: add API navigation first.
6. **Nav model.** Portal bottom bar is capped at 5 (UI_UX §4.4, C-11). The 9-item member nav needs More-style overflow or role-specific bars. Nav labels exist only as catalogue keys; adding a key without `nav.<key>` fails `i18n.test.ts`; client `NAV_ICONS` unknown key shows a `circle`.
7. **i18n debt.** Staff/vendor English strings are inline; localising admin is out of scope today. Bengali portal requires: ~600-key catalogue, API `SUPPORTED_LOCALES` mirror, mail catalogue, font subset, number/digit decision, market checklist, and tests (`i18n.test.ts` fails on missing keys). Machine translation of legal/financial wording is a risk (NEEDS COUNSEL for earnings disclosure and withholding text in `bn`).
8. **Hard-rule tests will fail builds** on legitimate new-model copy: "wallet" (`refused-content.test.ts`), "certificate" (`i18n.test.ts`), projection scanning (`TS-53`, tests in `features/portal/team-rank.test.tsx`, `features/overview/overview.test.tsx`, `features/tax/tax.test.tsx`, `features/data/snapshot-report.test.tsx`). Do not delete guards: change them deliberately with a recorded decision.
9. **Stitch fidelity process.** Guidelines require converting a Stitch screen and passing the fidelity harness (`testing/visual/compare.ts`, high finding = exit 1). New screens have no drawing; there is no design source for marketplace/CRM/learning. The design-system rules (radius quirks `rounded-full` = 12 px, no `9999px`; no new colour tokens without DESIGN.md) will bite when building badges/pills and avatars.
10. **Impeccable and a11y gates.** B-series merges depended on 3 browser rounds + Impeccable + scripted a11y. Without Node/Playwright infra in CI (no e2e spec in repo, no `axe`), new UI quality relies on agent-run QA. No CI config for web audited (UNVERIFIED).
11. **API_URL double configuration.** Rewrite destination fixed at build time, portal server fetch reads env at runtime (`next.config.ts` vs `features/portal/i18n/server.ts`): a mismatch routes browser calls and server calls to different APIs. Document in deploy notes when adding more server-rendered member pages (more server fetches, same env).
12. **Server-side forwarding trust.** Portal server fetch forwards `x-forwarded-for` as received (comment: web reachable only via edge proxy). Public pages calling the API server-side must keep that assumption (Caddy private network per `docker-compose.yml`, UNVERIFIED beyond the comment).
13. **Adjacent static site is out of scope here.** `site/network.phoyev.com/` and `site/phoyev.com/` hold hand-written HTML pages (academy, digital-products, join, partner-plan, FAQ) with a lead form served by `site/leads/server.mjs`; they do not use `apps/web`. Recent commits remove invented claims there (`8a55d7d`, `b2931ad`). Treat as the current public marketing surface; its relationship to the app (separate host, no shared tokens) was not audited (UNVERIFIED).
14. **Data-safety for UI changes (§16).** Portal/staff pages render existing financial and genealogy data; any redesign of dashboard/nav must keep statement, dispute, privacy, bank-detail and tax-statement routes intact (existing members' histories; routes referenced by notification mails: `apps/api/src/modules/dist/mail-catalogue.ts` links, UNVERIFIED which paths). Keep `/portal/*` paths stable or add redirects.
15. **No usability evidence.** OQ-21: no usability testing; persona choices are hypotheses (O-02). Master-prompt claims about "extremely easy to join" have no measurement baseline in this repo.
