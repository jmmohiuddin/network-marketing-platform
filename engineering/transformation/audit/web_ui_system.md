# Audit: Web application and design system (apps/web, Tailwind, Stitch DESIGN.md, design guidelines)

Scope: `apps/web` (app routes, components, lib, features), `tailwind.config.ts`, `design/stitch/.../ledger_integrity/DESIGN.md`, `engineering/DESIGN_IMPLEMENTATION_GUIDELINES.md`, plus the API/DB facts the UI depends on (`apps/api/src/modules/iam/me-routes.ts`, `apps/api/src/lib/locale.ts`, migration 0702) and `site/` (public static pages).
Method: code read directly. Evidence format `path:line - fact`. Paths relative to `/home/user/network-marketing-platform/`; `W/` = `apps/web/src/`. Not verified = UNVERIFIED. Legal points = COUNSEL-REQUIRED and only repeat what repo research says. No source file was changed.

## 0. Bottom line

- The web app is a **compliance back-office console plus a read-mostly distributor portal**, built to pixel-fidelity from Stitch designs, **light theme only, English staff UI, en/de portal UI, no public marketing capability, no self-registration, no catalogue, no checkout, no CRM, no LMS, no content library, no share tools**.
- Its **plumbing is strong and reusable**: server-driven navigation + RBAC gating, API client with idempotency/step-up/CSRF, strict CSP with nonces, a ~45-component accessible catalogue, a mobile-first portal shell with a bottom nav, stack-on-phone tables, cursor lists, form dialogs, charts with table twins, and a tested i18n catalogue mechanism.
- It is **governed by explicit refusals** (no wallet, no projections, no gamification, no celebration styling, no images/gradients on work screens, no storefront/LMS/CRM/customer accounts) enforced by **tests that fail the build** (`wallet` word scan; TS-53 UI scan). The new vision directly contradicts these; each is reported as a CONFLICT in section 9 needing a superseding ADR.
- Mobile bottom-nav exists only for the 5-item portal (`W/features/portal/shell.tsx`). The member nav in the vision has 9 items and needs a different pattern (4-5 bottom tabs + "More"), plus new API navigation entries, icon map entries and i18n keys (section 7).

## 1. Route inventory

Counts of `page.tsx` per route group (find, `W/app`): staff 46, portal 15, vendor 6, card 8, card-wide 1 (= 76 pages). Root layout `W/app/layout.tsx`, `W/app/not-found.tsx`.

| Surface | Route group / layout | Routes (path = `W/app/<group>/<path>/page.tsx`) | Shell |
|---|---|---|---|
| Staff (realm `tenant`) | `(staff)` -> `AppShell realm="tenant"` (`W/app/(staff)/layout.tsx:5-7`) | `/overview`, `/compliance` (+`/mappings`, `/snapshots`, `/snapshots/[id]`, `/snapshots/[id]/rows`, `/guardrails`), `/imports` (+`/new`, `/[id]`, `/mappings`, `/migration`, `/migration/[id]`), `/people` (+`/[id]`, `/[id]/qualification`), `/genealogy`, `/cases` (+`/[id]`, `/duplicates`, `/genealogy/new`, `/registers`), `/orders` (+`/[id]`), `/periods` (+`/late`, `/[id]/runs/[runId]/review`), `/plans` (+`/[id]/versions/[v]` + `/caps`, `/change`, `/simulations/[simId]`), `/ledger`, `/tax`, `/payouts` (+`/[batchId]`, `/reconciliation`), `/privacy` (+`/[id]`), `/settings` (+`/users`, `/vendor-access`, `/audit`, `/markets`, `/markets/[id]`, `/integrations`) | Fixed header h-12 + left sidebar |
| Portal (realm `portal`) | `(portal)` -> server layout `PortalShell` (`W/app/(portal)/layout.tsx:12-26`) | `/portal` (home), `/portal/earnings` (+`/[runId]`, `/[runId]/lines/[lineId]`, `.../dispute`), `/portal/rank`, `/portal/team`, `/portal/customers` (+`/[id]`), `/portal/more` (+`/payment-details`, `/tax-statements`, `/notifications`, `/language`, `/my-data`) | Top bar + bottom nav (phone) |
| Vendor console (realm `vendor`) | `(vendor)/vendor` -> `AppShell realm="vendor"` (`W/app/(vendor)/vendor/layout.tsx:5-7`) | `/vendor`, `/vendor/tenants/[id]`, `/vendor/provisioning/new`, `/vendor/support-sessions`, `/vendor/users`, `/vendor/audit` | Same staff shell, fixed 4 sections, "desktop only" (layout comment) |
| Card / auth (unauthenticated) | `(card)` -> `CardLayout` (`W/app/(card)/layout.tsx:5-7`) | `/` (role-home redirect, `W/app/(card)/page.tsx:6-8`), `/signin`, `/signin/vendor`, `/signin/enrol`, `/signin/mfa`, `/invitation`, `/portal/signin`, `/portal/signin/code` | Centred 480 px card |
| Card wide (unauthenticated) | `(card-wide)` -> `CardLayout wide` (`W/app/(card-wide)/layout.tsx:5-7`) | `/privacy-request` (public form, 640 px) | Centred 640 px card |

Facts:
- `W/app/(card)/page.tsx:6-8` - `/` is not a landing page: it renders `HomeRedirect`, which calls `GET /v1/me` and routes to the first navigation entry (`W/features/auth/home-redirect.tsx:1-30`; `W/lib/me.ts:33-37`).
- `W/app/not-found.tsx:17-23` - every unknown URL and every forbidden page renders the same "Not found or not available to you" (anti-enumeration; portal version localised).
- `W/proxy.ts:31-40` - matcher excludes `v1/`, `_next/static`, `_next/image`, favicon; sets per-request CSP nonce (`W/proxy.ts:18-27`).
- `apps/web/next.config.ts:10-12` - `/v1/*` is rewritten to the API origin at build time; session cookie is first-party. Same origin for UI and API.
- No `public/` dir, no `manifest.*`, no service worker, no `robots.*`/`sitemap.*` (find over `apps/web`, none). Hence the "installable web app" promised by DEC-12/X-15 (`engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:57,87`) is **not implemented** (installability UNVERIFIED in browser, but no manifest exists).

## 2. AppShell and navigation structure

### 2.1 Navigation is server-driven (key mechanism for any new menu)
- `apps/api/src/modules/iam/me-routes.ts:22-60` - `TENANT_NAVIGATION`: 23 entries `{key, path, label, anyOf: Permission[]}`; `navigationFor` (`:117-124`) filters by permissions held (and "all markets" scope) and returns `{key,path,label}`. Empty while MFA pending (`:117-118`).
- `me-routes.ts:61` - vendor realm gets a single entry (`/vendor`); the web expands it into four fixed sections (`W/components/app-shell.tsx:37-42`).
- `me-routes.ts:69-79` - `portalNavigation(profile)`: fixed 5 entries: home, earnings, rank, (team XOR customers), more. Team replaces Customers only when `can_sponsor && has_downline`.
- `W/components/app-shell.tsx:19-23` - client icon map keyed by nav key (unknown key = no icon); `:46` staff sidebar built from `me.navigation`.
- `W/components/app-shell.tsx:132` - **a page whose path is not under any server-granted navigation entry renders `NotAvailable`** (`current === undefined`). Every new staff route needs an API navigation entry (or must live under an existing entry path prefix; `activeEntry` = longest-prefix match, `W/lib/navigation.ts:117-122`).
- `W/features/portal/i18n/i18n.test.ts:8-9` (header comment) - release test requires `nav.*` catalogue key for every portal navigation key and `errors.*` for portal error codes. New portal nav keys must be added to both `en` and `de` or the test fails.

### 2.2 Staff / vendor `AppShell` (`W/components/app-shell.tsx`)
- `:152-169` - client component: `useMe()` -> `GET /v1/me`; redirects pending-MFA and wrong-realm users (`W/lib/me.ts:39-42`); wraps in `SessionContext` (`useSession().can(permission)` hides controls; API re-checks, `W/lib/session.tsx:77-85 [line UNVERIFIED: file has 43 lines]`).
- `:83` - fixed header `h-12`; `:126` - fixed sidebar `w-52` at xl, `w-14` icon-rail with tooltips at lg, overlay below lg (opened by Menu button, Escape closes, `:85-88,117-119`). Content offset `lg:pl-14 xl:pl-52` (`:129`).
- `:90` - header brand is the tenant legal name (or "Operations console"); no logo, no tenant branding (card layout comment `W/components/card-layout.tsx:3-7`: "no brand is decided").
- Pages are client-rendered and fetch after hydration with `useResource` (`W/lib/use-resource.ts:34-60`); there is no server rendering for staff pages.
- Vendor support-session frame (`W/components/support-frame.tsx`) wraps the tenant app read-only (`W/components/app-shell.tsx:138`).
- Staff shell is **not phone-first**: below lg the sidebar becomes an overlay and tables scroll sideways unless `stackOnPhone`; the guidelines call staff "desktop/tablet" (`engineering/DESIGN_IMPLEMENTATION_GUIDELINES.md:275`), vendor "desktop only" (`:280`).

### 2.3 Portal shell (`W/features/portal/shell.tsx`) - the only mobile-first shell
- `:99` header `fixed top-0 ... h-16`, safe-area `pt-safe`; back button on depth > 2 (`:56-62,102-106`); notification bell with unread dot (`:116-120`).
- `:112` top-bar nav `hidden md:flex`; `:130-140` **bottom nav `md:hidden fixed bottom-0 ... pb-safe`**, one `Link` per server navigation entry, icon from `NAV_ICONS` (`:47-49`: home, earnings, rank, customers, team, more), label from catalogue `nav.<key>` (`:52-54`), `h-16`, items `min-w-[56px]`; active item via `activeEntry` with "More is current for sections without own entry" rule (`:91-93`).
- `:125-129` - main padding reserves `6rem + safe-area` at the bottom; content `max-w-[600px]` (sm) / `720px` (md) / `1104px` when a `[data-side-panel]` is present (lg).
- `:113-114,133` `entries.map(...)`: the bar renders **every** entry the API returns, so it is only sane at <= 5-6 items.
- `W/app/(portal)/layout.tsx:12-26` - the layout reads `/v1/me` and unread count **on the server** per request (`W/features/portal/i18n/server.ts:101-105,143-165 [line UNVERIFIED: file has 142 lines]`, forwards cookie/UA/language/XFF) and hands them to the shell; most portal pages are React Server Components (`W/features/portal/home.tsx`, `more.tsx`, `earnings.tsx`, `rank.tsx`), client islands for interactive ones (`customers.tsx:1`, `team.tsx:1`, `notifications.tsx:1`).
- `W/features/portal/shell.tsx:103,133` - links use `prefetch={false}` deliberately (1.6 Mbit/s budget, BUG-132; header comment `:18-19`). Transfer budget script `apps/web/scripts/statement-budget.mjs:11` = 150 KB; open BUG-132: statement 179.3 KB (`engineering/MASTER_PROJECT_MEMORY.md:14`).

### 2.4 Mapping of requested navigation to what exists

| Vision member nav | Existing portal item | State |
|---|---|---|
| Dashboard | `/portal` Home = latest committed statement net + alerts + 2 module links (`W/features/portal/home.tsx:13-16,40-70`) | Exists but a different content model (period statements, not live KPIs) |
| Marketplace | none | Missing |
| My Sales | `/portal/earnings` lists committed statements and disputes (`W/features/portal/earnings.tsx:13-16`) | Partial concept (commission statements, not sales) |
| My Customers | `/portal/customers` read-only list of customers serviced, order counts (`W/features/portal/customers.tsx:15-17`) | Read-only view of imported orders; no leads, no pipeline, no notes |
| My Network | `/portal/team` sponsor tree below own position, names limited by visibility policy (`W/features/portal/team.tsx:18-20`) | Exists (list drill-in, not drawn tree) |
| Earnings & Wallet | `/portal/earnings`, `/portal/more/payment-details`, `/portal/more/tax-statements` | Statements/bank details/tax; no balance or withdrawal request |
| Learning Center, Marketing Resources | none | Missing |
| Profile & Settings | `/portal/more/{language,notifications,my-data,payment-details}` | Exists under More |

| Vision admin nav | Existing staff item |
|---|---|
| Overview | `/overview` (executive KPIs) |
| Products, Services, Orders*, Subscriptions, Customers, Marketing Resources | none; `/orders` is ingested external orders (`W/features/orders/types.ts:1-30`) and SKU volumes only (`W/features/orders/volumes-tab.tsx:30`) |
| Members, Network | `/people`, `/genealogy` |
| Commissions, Wallet & Withdrawals | `/periods`, `/plans`, `/payouts`, `/ledger`, `/tax` |
| Reports | `/compliance`, `/overview` |
| System Settings | `/settings/*` |

## 3. Component catalogue (`W/components`, 4,287 lines incl. tests)

Existing (file -> role):
- Shell/layout: `app-shell.tsx`, `card-layout.tsx`, `page-header.tsx` (PageHeader + Breadcrumbs), `support-frame.tsx`, `approval-bar.tsx` (sticky two-person bar).
- Data display: `data-table.tsx` (cursor pagination, loading skeleton, empty/error states, `density`, **`stackOnPhone` cards below 640 px**, `stickyFirstColumn`, `selectedKey`, `bare`; `W/components/data-table.tsx:45`), `kpi-card.tsx`, `figure-card.tsx`, `request-card.tsx`, `status-badge.tsx`, `charts.tsx` (hand-written SVG: `ChartCard` with mandatory "View as table" twin, `LineChart`, `PairedBarChart`, `Sparkline`, `MeterBar`, `niceScale`; `W/components/charts.tsx:105,163,225,277,304`), `stepper.tsx`, `avatar.tsx` (initials only), `qr-code.tsx` (SVG QR generator via `qrcode-generator`).
- Inputs: `form-field.tsx` (FormField, TextInput, Select, Checkbox, RadioGroup; `TOUCH_INPUT_CLASS` h-11 variant `:9`), `file-drop-zone.tsx` (extension allow-list, max bytes; used for CSV imports), `code-input.tsx`, `switch.tsx`, `segmented-control.tsx` (`touch` variant), `filters-bar.tsx` (FiltersBar + FilterChips), `tabs.tsx` (APG keyboard model, state in URL).
- Overlays/feedback: `modal.tsx` (Modal, ConfirmDialog, native `<dialog>`, focus return), `drawer.tsx`, `popover.tsx`, `row-menu.tsx`, `toast.tsx`, `banner.tsx`, `error-summary.tsx`, `states.tsx` (EmptyState, LoadingState, ErrorState, NotAvailable, Skeleton), `step-up-modal.tsx`, `api-provider.tsx`.
- Utility: `icon.tsx` (Material Symbols Outlined, self-hosted, 7 sizes, `:2-3`), `secret-text.tsx` (clipboard copy).
- Hooks/lib: `useResource` (polling option), `useCursorPages`, `usePagedList` (`W/features/admin/resource.ts:20-45`), `useApi`, `FormDialog` with per-attempt Idempotency-Key (`W/features/admin/form-dialog.tsx:35-60`), saved views (`W/features/views/saved-views.tsx`), `format.ts` helpers.
- Portal building blocks (`W/features/portal/blocks.tsx:13-26`): `CARD`, `TILE`, `LINK_CARD`, `Section`, `Failure`, `ClosedNotice`, `MoreLink`; `ui.tsx` (`PortalInput`, `PortalSelect`, `ShowMore`, `useShownList`); `statement-sheet.tsx` (bottom sheet <1024, side panel >=1024; only bottom-sheet implementation, local to the statement).

Missing vs the catalogue promised in `engineering/DESIGN_IMPLEMENTATION_GUIDELINES.md:282-335`: CommandPalette, general BottomSheet, StateTimeline, TraceViewer, MaskedField, Skeleton variants (grep of `W/` finds `BottomSheet`/`CommandPalette` only in `statement-sheet.tsx`).

Not present anywhere in `W/` (grep-verified or by file inventory): product/plan cards, pricing/compare table, rich text/markdown renderer, image gallery or `<img>` usage (CSP-blocked), video/embed player, audio, calendar/date-range picker beyond native inputs, kanban/drag-drop board, file/media library or upload other than CSV import, toast with action, infinite scroll, stacked/area/pie/donut/funnel charts, tree **drawing** (trees are lists with drill-in: `W/features/genealogy/tree-list.tsx`, `W/features/portal/team.tsx`), share/QR-link tools (`navigator.share` absent; only `navigator.clipboard` in `W/components/secret-text.tsx:22` and `W/features/integrations/ui.tsx:87`; no WhatsApp/Facebook URLs, grep `wa.me|whatsapp|facebook` = 0).
- `W/components/status-badge.tsx:6-27` - fixed state vocabulary (open, draft, pending, approved, paid, settled, held, failed, rejected, expired, ended, archived ...). **No** `trialing`, `past_due`, `cancelled`, `reversed`, `refunded`, `converted`, `lost`, `contacted`; unknown state silently renders as neutral (`:37`). Must be extended for subscriptions/commission lifecycle/CRM stages.
- Hard-coded English in shared components: `Previous page`/`Next page` (`W/components/data-table.tsx:66,71`), `Try again`, `Loading rows` (`:97,147`), `NotAvailable`/`ErrorState` strings (`W/components/states.tsx:73-79`), nav/header "Menu"/"Skip to main content" (`W/components/app-shell.tsx:87,122`). Only the portal is localised (portal passes catalogue words in; shared components do not accept words).

### 3.1 Reuse potential by new capability

| New capability | Reusable now | Needs building |
|---|---|---|
| Marketplace / catalogue / compare plans | `LINK_CARD`, `Section`, `Tabs`, `SegmentedControl`, `FilterChips`, `Modal`, `Drawer`, `EmptyState`, `Stepper`; `DataTable stackOnPhone` for plan comparison fallback | Product card, plan comparison matrix (sticky first column exists), FAQ accordion, testimonial block, media (images/video: CSP), pricing formatter with billing-interval text, public (unauthenticated, server-rendered, indexable) layout |
| Checkout / pay / confirmation | `Stepper`, `FormDialog` + idempotency key pattern (`W/features/admin/form-dialog.tsx`), `ErrorSummary`, `Banner`, `useApi` | Payment SDK/redirect handling (CSP `connect-src`/`frame-src` must be widened, section 5.3), customer-facing layout, order/subscription status pages |
| Member dashboard | `KpiCard` (portal tile variant), `Sparkline`, `MeterBar`, `LINK_CARD` shortcuts, `Banner`, `StatusBadge` | KPI set per vision (balance, pending commissions, active subscriptions sold), period selector, time-series KPI endpoint, recent-transactions list as stacked cards |
| Sales Center / links / sharing | `SecretText` copy pattern, `QrCode`, `Button`, `Toast` | Link generator UI, share sheet (Web Share API + WhatsApp/Facebook deep links), per-offering landing pages, conversion tracking views |
| CRM board (pipeline New Lead..Lost) | `Tabs`/`SegmentedControl` for stage filter, `FiltersBar`, `usePagedList`, `DataTable stackOnPhone`, `FormDialog`, `Drawer` (detail), `RowMenu` (move stage), `Switch`, `Toast` | Kanban/column board or stage-grouped list, notes/timeline component, follow-up reminders/calendar, comms history; no drag-drop (guideline wants no drag required, `engineering/context/UI_UX.md:705` WCAG 2.5.7 -> use "Move to stage" menu) |
| Network (list + tree) | Portal `team.tsx` list drill-in with policy text and search; staff `genealogy/explorer.tsx` (sponsor/placement trees, as-of, read-model banner), `Breadcrumbs`, `useShownList` | Performance/active-inactive filters, growth charts (only on admin side per existing rules), a drawn tree view (explicitly refused for phones, `UI_UX.md:394` "never a drawn tree") |
| Learning center | `Stepper`, `MeterBar` (progress), `Tabs`, `Section`, `StatusBadge`, `FileDropZone` (extend to media), `Switch` | Lesson player (video embeds blocked by CSP `frame-src`), quiz component, certificate render/download, progress model; **LMS is X-13 "integrate or drop"** |
| Marketing resource center | `FileDropZone`, `DataTable`, `FilterChips`, `SecretText`/copy, `Button` download pattern `W/features/portal/download-link.tsx` | Asset library UI, image previews (CSP `img-src 'self' blob: data:`), per-offering folders, template copy buttons |
| Wallet / withdrawals | Ledger/payouts staff pages (`W/features/ledger/*`, `W/features/payouts/*`), portal `payment-details.tsx` (bank details with cooling-off), `StepUpModal` (password re-auth on portal) | Balance card, withdrawal-request form/status list, permission controls UI. **Word "wallet" fails the build** (section 9) |
| Admin catalogue CRUD without developers | `FormDialog`, `usePagedList`, `Tabs`, versioned-setting UI patterns (`W/features/admin/settings/*`: setting rows, version dialogs, history) | Schema-driven dynamic form (plans, features, FAQs), media upload, publish/unpublish workflow; today every field is a hand-coded form (no JSON-schema form renderer; `W/features/admin/settings/policy-fields.tsx` is typed per setting) |

## 4. Theming and design system

- **Light only, by decision.** `W/styles/globals.css:1` ("Light theme only"), `:11` `color-scheme: light`; guidelines `§6.5` (`engineering/DESIGN_IMPLEMENTATION_GUIDELINES.md:248-249`): "no `dark:` classes, no theme switch, no `prefers-color-scheme` styles". Enforced by `W/styles/theme.test.ts:40-44`. `tailwind.config.ts:9` keeps `darkMode: 'class'` only because Stitch does; grep `dark:` in `W/` returns no source hit.
- Tokens: `apps/web/tailwind.config.ts:13-61` 47 Material-style colours (primary `#003883`, primary-container `#1e4fa3`, surface `#f8f9ff`, tertiary green, error); asserted equal to `design/stitch/tailwind-theme.json` by `W/styles/theme.test.ts:31-34`, with contrast tests on 14 text pairs (`:23-38`). **Changing a colour requires changing the canonical JSON and the test.**
- Spacing/typography: `tailwind.config.ts:68-110` (space-xxs..2xl, gutter, margin-mobile; Inter + JetBrains Mono; 13 named type styles). Radii deliberately shifted one step (`:62-67`: `rounded-full` = 0.75rem, not a circle) - documented trap (`engineering/STITCH_DESIGN_INVENTORY.md` section 0 item 1; guidelines `§2.4`).
- Fonts: `W/app/fonts.ts:4-16` self-hosted `inter-latin-wght-normal.woff2` and JetBrains Mono latin only; icons `material-symbols/outlined.css` (`W/app/layout.tsx:4`). **No Bengali (or other non-Latin) glyph subset**; Bengali would fall back to `system-ui` (tailwind `sans` stack `tailwind.config.ts:5`).
- Style intent (`design/stitch/.../ledger_integrity/DESIGN.md:151-161,196`): "austere, institutional ... mimics mission-critical financial terminals"; "Decorative abstractions, celebratory banners, gamification badges, and speculative income forecasts are strictly prohibited". Density tuned for staff (32 px rows) with 44 px portal rows (`DESIGN.md:207-209`).
- DESIGN.md prose hexes (e.g. `#F8FAFC`, `#1E4FA3`) differ from the Tailwind tokens actually shipped (`DESIGN.md:169-181` vs `tailwind.config.ts:13-61`); the code uses the token block (`DESIGN.md:3-49`). Documentation inconsistency, harmless but a trap for new design work.
- Tenant branding is designed (accent colour, logo, name for portal/statements/emails; `engineering/context/UI_UX.md:178-188`) but **not implemented** (no branding code; card layout drops the wordmark, `W/components/card-layout.tsx:3-7`).
- Design process constraint: screens are built from named Stitch exports; "no new visual language: no new colours, radii, shadows or type sizes; if a component is missing, add it to §8 with a canonical Stitch source" (`engineering/DESIGN_IMPLEMENTATION_GUIDELINES.md:367-369`). New marketplace/CRM/LMS screens have **no Stitch design** (Stitch inventory lists SC-01..SC-47 compliance screens only).
- Visual QA harness: `testing/visual/*` (pixel + computed-style comparison against Stitch references at 1440/1280/768/390) and UI testing reports `testing/UI_TESTING_REPORT.md` (11 MVP-A screens at the time of that report; later increments by `engineering/MASTER_PROJECT_MEMORY.md:14` browser rounds).

## 5. Responsive behaviour, mobile nav, CSP

### 5.1 Responsive
- Viewport: `W/app/layout.tsx:19` `viewportFit: 'cover'`; safe-area utilities `W/styles/globals.css:14-18`.
- Portal: phone bottom nav; sm centred 600; md top bar + 720; lg optional 1104 side panel (`W/features/portal/shell.tsx:107-129`). Tap targets 44 px (`Button size="lg"`, `W/components/button.tsx:28`, `LINK_CARD` min 44).
- Staff: sidebar 3-state (overlay/rail/full), `DataTable stackOnPhone` only where opted in (`W/components/data-table.tsx:45`; used e.g. `W/features/overview/overview-page.tsx:139`). Guidelines say phone-capable staff screens are SC-02 commit, SC-03 approve, SC-14 decide only (`DESIGN_IMPLEMENTATION_GUIDELINES.md:277`).
- Charts measure their container to keep 11 px text readable on phones (`W/components/charts.tsx:36-55`).

### 5.2 What exists for "mobile-first forms"
- `TOUCH_INPUT_CLASS` (h-11, 16 px text, `W/components/form-field.tsx:9`), `PortalInput`, `autocomplete="one-time-code"` single-input code field (guideline `§6.9`). No numeric keyboard `inputmode` helpers beyond code field, no phone-number input component, no country-code selector, no password-strength or show/hide control (UNVERIFIED beyond `W/features/auth/credentials.ts`).

### 5.3 CSP constraints for new features (`W/lib/csp.ts:9-28`)
- `img-src 'self' blob: data:` (`:17`): **no external or CDN images/product screenshots/avatars/YouTube thumbnails**; uploaded marketing assets would need same-origin serving.
- `connect-src 'self'` (+ Firebase hosts on auth pages only, `:20`): **no browser-side payment SDK / analytics / pixel**; any client-side gateway call must be proxied through `/v1` or CSP widened per page.
- `frame-src` only Firebase on auth pages (`:22`): **no embedded video (YouTube/Vimeo/Loom) or hosted payment iframes**.
- `script-src` nonce + `strict-dynamic` (`:15`); `style-src 'self' 'nonce-...'` (`:16`) and guidelines `§5` forbid `style` attributes: data-driven widths go through SVG (`MeterBar`).
- `frame-ancestors 'none'`, `X-Frame-Options: DENY` (`next.config.ts:18`): cannot be embedded; `Referrer-Policy: no-referrer` (`:20`) means outbound referral attribution from the page itself cannot rely on Referer.
- Root layout `await connection()` (`W/app/layout.tsx:25`) forces **per-request dynamic rendering of every page** (nonce), so there is **no static/ISR/CDN-cacheable page** in the app today. A public marketplace needs a decision (nonce vs static, `style-src` hashes) for performance and SEO.

## 6. Public (unauthenticated) page capability

- Today's public pages: `/signin*`, `/invitation`, `/portal/signin*` (auth), and `/privacy-request` (data-subject request form, `POST /v1/public/privacy-requests`, `W/features/privacy/public-request-form.tsx:46-80`). Only these routes exist without a session (`W/app/(card)`, `W/app/(card-wide)`).
- `W/app/layout.tsx:15` - global `robots: { index: false, follow: false }`; no per-page override, no OpenGraph/JSON-LD, no sitemap (grep `openGraph|generateStaticParams|revalidate` = 0). Public catalogue/landing pages would currently be de-indexed.
- Tenant context for public pages: sign-in and privacy form take a `?tenant=<slug>` query or a typed company field (`W/lib/navigation.ts:65-76`, `W/features/privacy/public-request-form.tsx:19-40`); there is no host-to-tenant resolution. Founder's `company.com/join/CODE` has no route (no `/join`), no referral-code capture, no registration form: portal accounts exist only by **staff invitation** (`/invitation`, `W/features/auth/invitation-form.tsx`; staff "Enrol participant" dialog with sponsor by position ref, `W/features/people/enrol-dialog.tsx:38-39,112-113`; portal account states `none|invited|active|deactivated`, `W/features/people/portal-access.tsx:20-26`). Confirmed by `engineering/transformation/audit/participants_referral.md` sections 1.1-1.3.
- Customer-facing pages: DEC-13 allows exactly two public customer pages (privacy request, earnings disclosure SC-40 V1, not built) and "Customers are not users" (`engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:28,58,88`; `engineering/context/UI_UX.md:426-428`). No customer login, cart, checkout or order tracking exists.
- Separate static marketing sites exist outside the app: `site/network.phoyev.com/{index,digital-products,academy,join,partner-plan,success-stories,faq}/index.html` and `site/phoyev.com/*`, Stitch exports using Tailwind CDN, Google Fonts and `lh3.googleusercontent.com` images under a deliberately looser CSP (`site/Caddyfile:36`), served by Caddy; the only backend is `site/leads/server.mjs` which appends a JSON line per lead (`site/leads/server.mjs:1-2`). The "join" page already carries income-disclaimer copy ("Earnings Not Guaranteed", `site/network.phoyev.com/join/index.html:44,266`). These pages are not part of the Next app, share no components, and hot-link images that the app's own guidelines forbid (`DESIGN_IMPLEMENTATION_GUIDELINES.md:187-189`).

## 7. i18n

- Portal only. `W/features/portal/i18n/index.ts:8` `SUPPORTED_LOCALES = ['en','de']`, mirrored in `apps/api/src/lib/locale.ts:8` and asserted equal by `W/features/portal/i18n/i18n.test.ts` (lines 8-9 header; first test). Catalogues `en.ts` (613 lines) and `de.ts` (599 lines); `{param}` interpolation and `_one/_other` plurals via `Intl.PluralRules` (`W/features/portal/i18n/translate.ts:7-29`); negotiation by Accept-Language (`index.ts:32-41`); per-user stored preference `user_account.locale` (2-letter, portal accounts only; `packages/db/migrations/0702_bmkt_registers_locale.sql:6-8`); locales offered per market from market `languages` (`apps/api/src/lib/locale.ts:25-28`); `<html lang>` follows the portal locale (`W/app/layout.tsx:24-29`); only the one needed catalogue is shipped to the client (`W/features/portal/i18n/translate.ts:1-4` comment).
- **Bengali (`bn`) is absent** from code, catalogues and fonts (grep `bn|bangla|bengali` over apps/packages: only a DB test hit). Adding it needs: web catalogue `bn.ts` complete to the `en` keys, API `SUPPORTED_LOCALES` + `LOCALE_LABELS`, a Bengali font subset (`W/app/fonts.ts:5` is latin only), line-height/size review (Bengali glyph heights), and market `languages` containing `bn`. The DB column already accepts any 2-letter code (`0702...sql:7`), so no migration is required for the column (UNVERIFIED for other tables that restrict locale).
- **Staff UI and all shared components are English with literal strings** (e.g. `W/components/data-table.tsx:66,97,147`; `W/components/states.tsx:73-79`; `W/features/overview/overview-page.tsx:63-69`). `engineering/context/UI_UX.md:676-678` requires externalised strings and logical CSS properties for RTL; neither exists for staff. The new member surfaces (marketplace, CRM, learning, sales center) are portal-realm and therefore can use the portal catalogue mechanism, but every new shared component must accept words.
- Currency/date/number: portal formatting by locale and market zone (`W/features/portal/format.ts`, `l10n`); money from minor-unit strings (`engineering/PROJECT_ENGINEERING_CONTEXT.md` Standards). BDT currency formatting depends on market `currency`/`minor_unit` (UNVERIFIED for a BD market row; research says no Bangladesh MLM pack, section 9).

## 8. Test setup

- Runner: root `vitest.config.ts:8-12` - web tests `apps/web/src/**/*.test.{ts,tsx}` run in node unless the file starts with `// @vitest-environment jsdom`; 87 test files in web, 71 jsdom; single fork, sequential (`:14`). `apps/web/package.json:6-11` has **no `test` script**; tests run from the root (`pnpm vitest run apps/web`, per `DESIGN_IMPLEMENTATION_GUIDELINES.md:375`).
- Helpers: `W/test/render.tsx:9-16` (`renderWithProviders` with real `ApiProvider`/`ToastProvider` and a fetch mock), `W/test/fetch.ts`, `W/test/dom.ts`; Testing Library + user-event.
- What is tested: shell/nav (`W/components/app-shell.test.tsx:39-229`, 17 cases incl. MFA redirects, realm redirects, overlay menu), api client (`W/lib/api.test.ts`), CSP, navigation, proxy, theme tokens + contrast, i18n release check, per-feature page tests (e.g. `W/features/portal/*.test.tsx`), `statement-budget.test.ts`.
- **Build-failing content rules**: `W/refused-content.test.ts:6-14` fails if any non-test web source contains `wallet`; `W/features/portal/team-rank.test.tsx:158-160` (TS-53 UI) rejects `/project|potential|could earn|estimate|target|streak|leaderboard|rank(ed)? among|wallet/i` on SC-37/18/19/20/21 pages. The "project" and "target" tokens would also hit legitimate product copy (e.g. "project management") if reused on those pages.
- Browser/E2E: `@playwright/test` 1.62.1 is a root devDependency (`package.json:19`) but **no `playwright.config` and no committed E2E specs** (find). Browser rounds were run manually through "Playwright MCP" and recorded in `testing/UI_TESTING_REPORT.md` and `engineering/MASTER_PROJECT_MEMORY.md:14`; automated fidelity compare via `testing/visual/compare.ts` (needs a session cookie, `testing/visual/README.md`). No axe/a11y automation (no `axe-core`/`jest-axe`/`vitest-axe` in any package.json or the lockfile). No mobile-viewport tests in unit suite; viewport checks are manual (1440/1280/768/390).
- Test layers needed by the founder's journeys J1-J6 (UI part): none of the journeys exist in the web test suite today; the closest are portal sign-in, statement and dispute flows (`W/features/auth/portal-sign-in.test.tsx`, `W/features/portal/statements.test.tsx`, `self-service.test.tsx`).

## 9. Conflicts with the new vision (each needs a superseding ADR; do not silently follow either side)

| # | Existing rule (evidence) | Vision item | Severity |
|---|---|---|---|
| C1 | X-03 no wallets/stored value; "earnings balance owed by the tenant derived from the ledger" (`engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:45`, K-7 `:392`); build-failing scan `W/refused-content.test.ts:6-14`; TS-53 regex includes `wallet` (`W/features/portal/team-rank.test.tsx:160`) | "Earnings & Wallet", "available balance", wallet/withdrawals UI | high (naming and legal posture; can be met with "Earnings balance"/"Payouts" labels and derived balances, but a stored-value wallet is a counsel question: COUNSEL-REQUIRED) |
| C2 | X-13 no native storefront/LMS/CRM pipelines; DEC-01/DEC-06 "commerce integrated, not built" (`DECISIONS...md:55,76,81`) | Marketplace, checkout, CRM pipeline, LMS, marketing library | high |
| C3 | X-16/DEC-13 no customer accounts, only two public customer pages (`DECISIONS...md:58,88`; `UI_UX.md:426-428`) | Customer registers/logs in, pays, accesses, renews, tracks orders | high |
| C4 | X-01/BR-HON-01 no income projections, calculators, "earn up to", leaderboards (`DECISIONS...md:43`; guideline `§6.8` `DESIGN_IMPLEMENTATION_GUIDELINES.md:261`); TS-53 scans portal pages | Dashboard "network performance", "growth", team rankings, campaign incentives, performance bonus displays, conversion-focused marketing | high (the vision itself also asks for no guaranteed-income claims, which aligns) |
| C5 | Forbidden: celebration styling, countdowns, urgency animation, gradients/illustrations/photos on work screens, growth deltas on distributor pages, targets dashboards (`DESIGN_IMPLEMENTATION_GUIDELINES.md:261`; `DESIGN.md:157`) | "Modern, conversion-focused" UX, growth indicators, "network growth" | medium (marketplace/public pages are not "work screens", but the guideline does not say so; needs explicit scoping) |
| C6 | X-15/DEC-12 "responsive installable web app", no native app (`DECISIONS...md:57,87`) | Mobile-first with bottom nav | none on app type; conflict only in that installability is unbuilt (no manifest) |
| C7 | X-17 "No recruiting tools" and DEC-05 (`DECISIONS...md:59`); portal team view hides downline counts/rankings (`W/features/portal/team.tsx:18-20`) | Network management with performance, team sales, growth, tree view | medium (vision says "focus on real sales", compatible if recruitment metrics stay secondary) |
| C8 | X-20/DEC-20: do not sell to Bangladeshi MLM operators; tenants cannot select Bangladesh for multi-level plans (`DECISIONS...md:62`). Research: Multilevel Marketing Activities (Control) Act 2013 licence requirement, none valid since 2015, 5-10 years' imprisonment and fine; Digital Commerce Guidelines 2021 bar MLM through e-commerce; Bangladesh Bank 2025 circular (`research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:15-18,29-31`); Bangladesh single-level affiliate = "watch", counsel question AQ-BD-01 (`:38,78`; `75_MARKET_RESCORE_BANGLADESH_INDIA.md:49-50`) | A multi-level referral network of independent distributors, Bangladesh as a target market | high, **COUNSEL-REQUIRED** before any Bangladesh launch; secondary-source summaries only, circular and guidelines not read by the research |
| C9 | Light theme only; no dark (`DESIGN_IMPLEMENTATION_GUIDELINES.md:248`) | none stated | none |
| C10 | No design assets for new screens; "no new visual language" (`DESIGN_IMPLEMENTATION_GUIDELINES.md:367-369`) | Entire marketplace/CRM/LMS/sales-center UI | process conflict: new Stitch/Figma designs or a guideline amendment required |
| C11 | Portal data model is committed period statements: home shows "latest committed statement's net" and never open-period numbers (`W/features/portal/home.tsx:13-16`; UI_UX NetPayHero "open period: status only, no number") | Live dashboard: earnings, pending commissions, recent transactions | medium: pending/approved states need a deliberate disclosure rule |
| C12 | Staff UI English-only, portal en/de (`W/features/portal/i18n/index.ts:8`) | Bangladesh/other target markets (Bangla) | medium |
| C13 | Sign-in requires a company (tenant slug) concept; no self-registration; invitation-only portal accounts (`W/lib/navigation.ts:65-76`; `W/features/auth/invitation-form.tsx`) | Registration with name/email/phone/password/referral code/T&C; public `/join/CODE` | high (needs unauthenticated tenant resolution; see participants audit) |

## 10. Backward-compatibility hazards (UI side)

1. **Portal contract with existing members.** `/portal/*` URLs, nav keys (`home, earnings, rank, customers, team, more`) and `nav.*` catalogue keys are tested and linked from notification templates (`W/features/portal/format.ts:297-349` builds hrefs to `/portal/earnings/<run>`, `/portal/more/payment-details`, `/portal/more/my-data`) and potentially from sent e-mails (UNVERIFIED which). Renaming or moving routes breaks stored links; keep old paths (redirects) when introducing the 9-item member nav.
2. **Server-driven nav + test lock.** Changing `portalNavigation` shape breaks `W/features/portal/team-rank.test.tsx`, `W/features/portal/shell` tests and the i18n release test; Home/Earnings/Rank semantics are tied to statements.
3. **Statement/ledger views must keep rendering historical data.** Statement, explanation and dispute pages consume existing `/v1/me/statements*` shapes (`W/features/portal/types.ts:62-139`); commission history from imported/legacy plans must continue to display with the old explanation templates. New commission types must be additive, not a re-keying of `rule_key`/`origin_kind` (`types.ts:76-83`).
4. **Referral relationships are position-based.** Genealogy and portal team use `position_ref` strings and the sponsor tree (`W/features/people/enrol-dialog.tsx:112-113`, `W/features/genealogy/*`); introducing referral codes/join links must map onto existing sponsor relationships, not create a parallel tree. Staff tree explorer's as-of/known-at bitemporal views (`W/features/genealogy/explorer.tsx:45-64`) must remain.
5. **Money display rules.** Money is decimal strings of minor units, never `Number` arithmetic (`DESIGN_IMPLEMENTATION_GUIDELINES.md:256-259`); new dashboards must reuse `marketMoney`/`words.money` and show negatives with minus sign (not danger colour).
6. **Tests that encode refusals** (section 8) will fail on new copy; they must be updated in the same change as the ADR, otherwise CI blocks (or someone weakens them silently, which should be avoided).
7. **Step-up and re-auth.** Sensitive portal writes (bank details, tax profile) rely on password step-up (`W/components/api-provider.tsx:51-113`; guideline `§6.6`). Withdrawal requests must keep this; do not bypass in a faster "mobile" flow.
8. **CSP / nonce / dynamic rendering** (section 5.3): changing to static public pages or widening CSP for payment/video affects every page's security headers (`W/proxy.ts:18-27`); a per-route CSP is possible in `proxy.ts` (it already varies by `isAuthPage`) but untested for catalogue pages.
9. **Same-origin API rewrite fixed at build time** (`apps/web/next.config.ts:5-11`): multi-tenant public hosts or a separate marketplace domain would need rewrites/CORS rethought; session cookie is `SameSite=Strict` HttpOnly (`next.config.ts:3` comment), which breaks cross-site return from external payment gateways landing on an authenticated page (UNVERIFIED cookie flags in API; comment only).
10. **Static `site/` pages** use a different CSP, Tailwind CDN and Stitch-hosted images (`site/Caddyfile:36`); they share nothing with the app and any `/join/CODE` redirect from `site/` to the app crosses origins (`network.phoyev.com` vs app host UNVERIFIED).

## 11. What a bottom-nav mobile shell for the new member experience needs

Existing base: `PortalShell` (section 2.3). Requirements and gaps:

| Need | Existing | Work required |
|---|---|---|
| <= 5 tabs on phone (UI_UX `:394` "<=5, labels always visible"; guideline top bar "<=6 items", `DESIGN_IMPLEMENTATION_GUIDELINES.md:279`) | Bar renders every API entry (`shell.tsx:132-138`) | Group the 9 vision items: e.g. Dashboard, Marketplace, My Sales/Customers, Earnings, More (grouping proposal only; business to confirm); add an `isPrimary`/`group` field to the API navigation entry, or split `portalNavigation` into `primary` and `secondary` lists; "More" must show the rest (pattern exists in `W/features/portal/more.tsx`) |
| Server-side nav authority | `portalNavigation()` (`me-routes.ts:71-79`) | Add entries guarded by **eligibility/permissions** (e.g. member may sell this offering) and market/locale; keep `navigation: []` while MFA pending (`me-routes.ts:117-118`) |
| Icons | Client map `shell.tsx:47-49`, unknown key -> `circle` | Add icons for new keys (marketplace `storefront`, sales `sell`, customers `group`, network `account_tree`, wallet/earnings, learning `school`, resources `folder`, profile `person`); Material Symbols already self-hosted (full font, `W/app/layout.tsx:4`) |
| Labels | `nav.<key>` in en/de (`W/features/portal/i18n/en.ts` lines 6-14) | Add keys + `de` + any new locale; release test enforces |
| Active-state logic | `activeEntry` longest prefix + More fallback (`shell.tsx:91-93`) | Extend for nested sections (marketplace > product > checkout), keep checkout flows hiding the bottom nav (needs a layout flag; absent) |
| Safe areas/keyboard | `pb-safe`, main bottom padding `6rem` (`shell.tsx:125`) | Bottom nav must hide while on-screen keyboard is up in long forms (UNVERIFIED behaviour; not handled in code); sticky primary CTA bars use `ApprovalBar` pattern with `left-0` below lg (`DESIGN_IMPLEMENTATION_GUIDELINES.md:278`) |
| Share action ("effortless share") | none | Web Share API + `wa.me`/Facebook share links + copy-link toast; CSP does not block outbound link navigation but `Referrer-Policy: no-referrer` is global |
| Offline/slow-network | 150 KB transfer budget, `prefetch={false}` (`shell.tsx:18-19`) | Marketplace images are CSP-limited to same-origin; budget must be re-set for catalogue pages (decision, not assumed) |
| Install/PWA | none (no manifest) | Add manifest/icons/service worker if "installable" (DEC-12) is to be real |
| Desktop parity | md+ top bar nav (`shell.tsx:112`) | A 9-item top bar will not fit at md; needs a sidebar variant of the portal shell at lg+ (staff `AppShell` sidebar logic can be factored) |

## 12. What works / what is incomplete (summary)

Works (tested, in tree): staff compliance/plan/period/ledger/payout/tax/privacy/migration consoles; vendor console; portal home, statements with line explanations and disputes, rank, team view, customers (read-only), notifications, bank details with cooling-off, tax statements, language, my-data (access/erasure requests); server-driven RBAC navigation; step-up; CSP with nonces; en/de portal localisation; 87 web test files (`vitest`), theme/contrast and i18n release checks; Stitch fidelity harness.

Incomplete or absent: public marketing/catalogue/landing pages; registration/referral-link capture; customer-facing flows; CRM; LMS; marketing resource library; wallet/withdrawal UI; share tools; sales-tracking dashboards; Bengali; staff-UI localisation; tenant branding; PWA manifest; automated E2E and a11y tests; SC-23/36/40/45/47 and others designed but not built (`engineering/MASTER_PROJECT_MEMORY.md` "Design implementation status": missing SC-12, 16, 35, 36, 44, V1 SC-23, 40, 45, 47 per the pre-B-increment line; later increments built some of these, exact current gap list UNVERIFIED); open web defects BUG-131 (analyst gate on SC-02), BUG-132 (statement 179.3 KB > 150 KB budget), BUG-139/141/142 LOW (`MASTER_PROJECT_MEMORY.md:14`).

## 13. Proposed (configurable) items, labelled PROPOSED DEFAULT, none are facts and all need business confirmation

- PROPOSED DEFAULT: member navigation primary tabs vs "More" grouping stored as server configuration (nav entry `group`/`order`), not hard-coded in the client.
- PROPOSED DEFAULT: marketplace/landing rendering mode (dynamic with nonce vs static with hashed styles) and page transfer budget as configuration/CI check, value to be set by business after measurement (the 150 KB statement budget is not assumed to apply).
- PROPOSED DEFAULT: earnings/commission disclosure wording and "no income guaranteed" footer as admin-managed, per-market, versioned content, not hard-coded copy (the static site already has such copy at `site/network.phoyev.com/join/index.html:44,266`; legal review COUNSEL-REQUIRED).
- PROPOSED DEFAULT: dashboard KPI set (vision list) behind a per-tenant "dashboard widgets" setting so projection-like or ranking widgets can be disabled by compliance.
- PROPOSED DEFAULT: new status vocabulary (subscription: trialing/active/past_due/cancelled/expired; commission: pending/approved/paid/reversed/cancelled; CRM stages) as a shared registry used by `StatusBadge` instead of ad-hoc strings.

## 14. Open questions for the founder/counsel

1. Does "wallet" mean stored value held by the platform (X-03, COUNSEL-REQUIRED) or a derived "earnings balance owed" view? UI wording and the build-failing `wallet` scan depend on the answer.
2. Which realm do customers live in (new `customer` realm vs guest checkout)? Reverses DEC-13/X-16.
3. Is public marketplace content tenant-hosted (per host/domain) or platform-hosted? No host-to-tenant resolution exists.
4. Which markets (language/currency) are in scope for launch, given the Bangladesh position (C8)? Legal screening is COUNSEL-REQUIRED.
5. Who designs new screens (Stitch/Figma) given the "no new visual language" rule?

## 15. Evidence index (path:line - fact)

- `apps/web/tailwind.config.ts:9` - `darkMode: 'class'`; `:13-61` 47 colour tokens; `:62-67` radius shift; `:68-110` spacing and type scale.
- `apps/web/src/styles/globals.css:1,11,14-18` - light theme only comment, `color-scheme: light`, safe-area utilities.
- `apps/web/src/styles/theme.test.ts:31-44` - tokens equal canonical JSON; 4.5:1 contrast tests; no `prefers-color-scheme`.
- `apps/web/src/app/layout.tsx:15` - `robots: noindex,nofollow`; `:19` viewport cover; `:25` `await connection()`.
- `apps/web/src/app/fonts.ts:5,12` - latin-only self-hosted font files.
- `apps/web/src/lib/csp.ts:15-26` - script/style nonce, `img-src 'self' blob: data:`, `connect-src 'self'`, firebase-only `frame-src`, `frame-ancestors 'none'`.
- `apps/web/src/proxy.ts:18-27,31-40` - per-request nonce; matcher.
- `apps/web/next.config.ts:5-12,18-20` - API rewrite at build time; DENY framing; `no-referrer`.
- `apps/web/src/lib/navigation.ts:21,59-63,117-122` - auth prefixes, `realmOf`, `activeEntry`.
- `apps/web/src/lib/me.ts:33-42` - `homePath`, `shellRedirect`.
- `apps/web/src/lib/session.tsx:57-85 [line UNVERIFIED: file has 43 lines]` - `useMe`, `useSession().can`.
- `apps/web/src/lib/api.ts:90-107,170-199` - CSRF header, Idempotency-Key, auth redirects, step-up retry.
- `apps/web/src/lib/use-resource.ts:34-60` - fetch hook with polling.
- `apps/web/src/components/app-shell.tsx:19-23,37-42,83,126,129,132,152-169` - icon map, vendor sections, fixed header/sidebar, NotAvailable gate, shell.
- `apps/web/src/components/card-layout.tsx:3-19` - 480/640 px card, brand intentionally omitted.
- `apps/web/src/components/data-table.tsx:45,66,97,147` - `stackOnPhone`; hard-coded English.
- `apps/web/src/components/status-badge.tsx:6-27,37` - fixed state vocabulary, default neutral.
- `apps/web/src/components/charts.tsx:105,163,225,277,304` - ChartCard (table twin), LineChart, PairedBarChart, Sparkline, MeterBar.
- `apps/web/src/components/states.tsx:73-79` - English NotAvailable.
- `apps/web/src/components/api-provider.tsx:51-113` - step-up, portal password re-auth.
- `apps/web/src/features/portal/shell.tsx:18-19,47-49,91-93,99,112,125-140` - portal shell, bottom nav, icons, no prefetch.
- `apps/web/src/app/(portal)/layout.tsx:12-26` - server-rendered layout reading `/v1/me`.
- `apps/web/src/features/portal/home.tsx:13-16,40-70` - home content rules.
- `apps/web/src/features/portal/customers.tsx:15-17` - read-only customers, no targets/exports.
- `apps/web/src/features/portal/team.tsx:18-20` - team view limits.
- `apps/web/src/features/portal/more.tsx:15-33` - More menu items.
- `apps/web/src/features/portal/i18n/index.ts:8,32-41` and `apps/api/src/lib/locale.ts:8` - en/de only; negotiation.
- `apps/web/src/features/portal/i18n/i18n.test.ts:8-9` - release check on catalogues, nav keys, locales equality.
- `packages/db/migrations/0702_bmkt_registers_locale.sql:6-8` - `user_account.locale` 2-letter, portal realm only.
- `apps/api/src/modules/iam/me-routes.ts:22-60,61,69-79,117-124` - navigation authority.
- `apps/web/src/refused-content.test.ts:6-14` - `wallet` scan fails build.
- `apps/web/src/features/portal/team-rank.test.tsx:158-160` - TS-53 UI forbidden-word regex.
- `apps/web/src/features/orders/types.ts:1-30` - ingested external orders (source system, purpose, attribution `link|code|servicing|buyer`).
- `apps/web/src/features/orders/volumes-tab.tsx:30` - SKU volumes only; no product catalogue/pricing UI.
- `apps/web/src/features/people/enrol-dialog.tsx:38-39,112-113` - staff enrolment with sponsor by position ref.
- `apps/web/src/features/people/portal-access.tsx:20-26` - portal account lifecycle (invitation).
- `apps/web/src/features/privacy/public-request-form.tsx:46-80` - the only public write.
- `apps/web/scripts/statement-budget.mjs:11` - 150 KB transfer budget.
- `vitest.config.ts:8-14` - web tests jsdom opt-in; sequential single fork.
- `apps/web/package.json:6-11` - scripts without `test`.
- `package.json:19` - `@playwright/test` dependency (no config/specs).
- `engineering/DESIGN_IMPLEMENTATION_GUIDELINES.md:187-189,194-199,248-249,261,274-280,282-335,367-369` - images/CSP, light-only, forbidden content, responsive rules, catalogue, no new visual language.
- `design/stitch/stitch_complete_ui_screen_design/ledger_integrity/DESIGN.md:151-161,196,207-209` - style intent and densities.
- `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:43,45,55,57,58,59,62,76,81,87,88,392` - X-01, X-03, X-13, X-15, X-16, X-17, X-20, DEC-01/06/12/13, K-7.
- `engineering/context/UI_UX.md:163-188,394,426-428,676-678,705` - dark deferred, branding, bottom nav <=5, public pages, localisation, WCAG.
- `research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:15-18,29-31,38,78` and `75_MARKET_RESCORE_BANGLADESH_INDIA.md:49-50` - Bangladesh MLM legal screen (secondary sources; COUNSEL-REQUIRED).
- `site/Caddyfile:36`, `site/leads/server.mjs:1-2`, `site/network.phoyev.com/join/index.html:44,266` - static marketing site, lead capture, income disclaimer copy.
- `engineering/transformation/audit/participants_referral.md` sections 1.1-1.3 - no referral code/join link/public sign-up (cross-reference).
