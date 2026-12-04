# Area A audit: settings and administration

Scope: `/settings`, `/settings/users`, `/settings/audit`, `/settings/vendor-access`, `/settings/markets`, `/settings/markets/[id]`,
`/settings/integrations`, and the vendor console (`/vendor`, `/vendor/provisioning/new`, `/vendor/tenants/[id]`,
`/vendor/support-sessions`, `/vendor/users`, `/vendor/audit`).
Status: audit only. No file under `apps/` or `packages/` was changed. Written 2026-12-01.
Binding rules: `engineering/ux-enhancement/STRATEGY.md`. Tags used below: **observed** (seen in a run), **code** (read in source, not
rendered), **UNVERIFIED** (could not be checked in this round).

## 0. Evidence and method

**Two baselines.** The running app on :3100 is a production build of the code *before* the shared commit `17ca8ba`
("grouped navigation, stacked tables by default, focusable scroll regions, calmer banners"). Every screenshot and measurement
below is from that build. Source `HEAD` already contains `17ca8ba`, so some findings are *already fixed in source* and only need
re-checking after a rebuild (marked "fixed in source by 17ca8ba"). I could not rebuild (that would write under `apps/web/.next`).

| What | Where |
|---|---|
| Captures, 3 viewports (1440x900, 768x1024, 390x844), full page, axe 4.10 (wcag2a/aa, 21aa, 22aa, best-practice) | `QA/shots/audit-A/<role>/<slug>.<desktop\|tablet\|mobile>.png`, `QA/reports/audit-A-<role>.json` |
| Flow captures (dialogs, drawers, errors, tabs, filters) | `QA/shots/audit-A-flows/*.png`, logs `log1..4.json`, `probe1..4.json` |
| 22 downscaled evidence images (kept with this file) | `engineering/ux-enhancement/audit/A-evidence/*.jpg` |
| Unit tests run on `HEAD` | `pnpm exec vitest run apps/web/src/features/{admin,markets,integrations}`: 209 pass, **5 fail before any change** (see section 8) |
| Impeccable detector on all area-A dirs | 0 findings (it does not see the `NoticeCard` bar, see X-04) |

`QA` = `/tmp/claude-0/-home-user-network-marketing-platform/0917efa7-2fb2-5eb7-a234-0684ca6d4858/scratchpad/qa`.

Roles captured: `admin@acme.example` (all area pages), `compliance@acme.example` (settings, audit, markets, users, integrations),
`executive@acme.example` (settings, audit), `operator@vendor.example` (all vendor pages). Flows exercised with real clicks and keys on the
live stack, **without submitting any write** (every dialog was cancelled or refused client/server-side). Side effects seen: the provisioning
form, support-session dialog and go-live request were submitted empty or incomplete only, so they were refused.

**Data drift.** Other sessions share the stack: users went 14 to 15, pending grants 0 to 1, audit events 51 to 80 during the audit. Counts in
different screenshots therefore differ; the layout conclusions do not.

**Executive read-only.** Has no area-A page in its navigation. Opening `/settings` or `/settings/audit` shows "Not found or not available to
you" with a "Go to your home page" button. Correct and unchanged by this proposal.

### Measured facts used throughout (observed)

| Fact | Value |
|---|---|
| `/settings` page height | 5,975 px (1440), 6,865 px (768), 10,455 px (390) |
| Setting rows on `/settings` (admin) | 29 rows + 1 breach-contacts card; rows are 78-205 px tall at 1440 = **3,401 px (57 % of the page)**; at 390 they are 153-257 px = 6,087 px (58 %) |
| API `GET /v1/settings` (admin) | 31 keys, **31 unset** (compliance: 15 keys, 15 unset) |
| Distance to rows at 1440 / 390 | Compliance thresholds 973 / 2,130 px; Late-order day 1,412 / 2,829; Payouts section 2,965 / 5,451; Write-off policy 3,828 / 6,992; Versions 5,655 / 9,975 |
| Keyboard stops to reach "Change late-order day" / "Change write-off policy" | 8 / 23 Tab presses |
| Users table width vs viewport | 976 px content in 720 px (768) and 342 px (390); "Deactivate" button at x=914 of a 390 px screen |
| Other clipped tables at 390 (baseline) | audit 925/342, markets 727/342, vendor-access history 452/342, checklist 545/340, vendor tenants 791/342, vendor users 795/342, vendor sessions 521/342, tenant detail 563/342, vendor audit 743/342 |
| axe `scrollable-region-focusable` | `/settings` (participant types, agreement versions), `/settings/vendor-access`, market detail history, vendor tenant detail, vendor support sessions, all at 390 |
| axe `color-contrast`, `target-size`, other rules | none in area A at any viewport |
| Controls below 44 px | 33 of 33 buttons/links in `/settings` main, 65 on users, 54 on audit (all 28 px `sm` buttons) |
| Controls below 24 px (strategy floor) | checklist gate buttons 18 px tall (11 at 1440), breadcrumb links 16 px |
| Permission matrix | 12 columns, 82 rows (80 capabilities), 5,435 px page at 1440 |
| Vendor support-session request | 35 flat area checkboxes |

## 1. Summary

### Top 10 problems

| # | Id | Problem | Sev |
|---|---|---|---|
| 1 | S-01/S-02 | `/settings` is a 6,000 px (phone: 10,455 px) wall of 29 equal cards, 31/31 unset, no index, no filter, no "what still needs setting" | P1 |
| 2 | S-05 | The page never says which of the unset settings **block work** (9: orders, payouts, adjustments, write-offs, go-live) and which only reduce a report | P1 |
| 3 | A-01 | Compliance officers read the audit log with actors shown as "User 301c6cd3": names come only from `GET /v1/users`, which needs `user.manage` (code comment says "shortcut") | P1 |
| 4 | O-04 | Vendor "Request support session" dialog: 35 flat checkboxes, repeated approver boilerplate, no grouping, no presets, no selected count | P2 |
| 5 | C-01 | Market checklist on a phone/tablet: the inspector sits ~1,760 px below the table; selecting an item leaves `scrollY` at 0 (no feedback); at 1440 it is docked only because of a `min-[1440px]` breakpoint | P1 |
| 6 | U-02/U-05 | Users: 4 controls per row (28 px) and a 12 x 82 Yes/No permission matrix that cannot answer "what can role X do" | P2 |
| 7 | S-10 | `runs.exception_thresholds` is returned to admins and read by Periods ("No large-line threshold is set") but Settings has **no row** to set it | P2 |
| 8 | A-02/A-03 | Audit filters need exact action names and full UUIDs; verification shows the same fact four times (3 cards + banner); main task (find an event) is not the primary action | P2 |
| 9 | X-05 | Static notice card + four count cards (mostly 0 or "—") above every working surface; on a 390 px phone the first table row or tab content is below the first screen (users ~1,040 px, integrations ~990 px) | P2 |
| 10 | S-07 | Compliance read-only `/settings`: left 8/12 column is 0 px tall but 781 px wide, so the page opens with a blank half; no "read-only" statement | P2 |

Also material: the shared commit made `DataTable` stack **by default** on phones. In area A that is a regression for the permission matrix
(82 cards of 12 lines each, code) unless the matrix opts out (R-01).

### Proposed structures (one line each)

| Page | Structure |
|---|---|
| `/settings` | Header (no static notice) -> one status line ("27 of 27 not set, 9 block work", with "Show the 9") -> search + "Show" select -> grouped **compact rows** (6 groups, sticky section index at lg+, collapsible groups on phones) -> tabs `Settings / Participant types / Agreement versions / Version history`; one change dialog titled after the setting |
| `/settings/users` | Status line (users, no-app count, waiting grants as links) -> tabs `Users / Roles / Pending approvals` -> search + role/state filters -> 56 px rows, 2 controls per row (`Assign role` + row menu), roles tab as role list + detail with the matrix behind "Compare roles" |
| `/settings/audit` | Header -> single verification line -> filters: Who (select), Action (suggestions), When (presets), more filters -> 5-column table without hash, actor/action click-to-filter; phone cards |
| `/settings/vendor-access` | "Needs your decision" first; one idle line instead of three empty blocks; history below; no numbered headings, no KPI cards |
| `/settings/markets` | Table with a **readiness** column for drafts, one visible action (`Open checklist`), edit/delete in a row menu; Brands and Calendars unchanged apart from stacking |
| `/settings/markets/[id]` | Progress line instead of 4 cards; one "Still missing" list (also the refusal list); missing-first order; inspector as drawer below 1280; touch-sized item buttons |
| `/settings/integrations` | No KPI strip (one alert only when endpoints fail); tabs `API keys / Webhooks / Storefronts / Payout providers / Sync health / Exports`; empty states with an explanation and a button |
| Vendor console | Tenants: "needs attention" first, state tabs, stacked phone rows; Provision: 2-column sections, sticky submit, datalist suggestions; Tenant detail: definition list + markets; Sessions: "Ready to open" strip; request dialog with grouped areas and presets |

### Shared change requests (details in section 7)

R-01 DataTable null-cell skipping + `rowActions` in stacked cards; R-02 `Disclosure` (accordion) and `SectionNav` components;
R-03 `StatusLine` (replace KPI strips that count things); R-04 Breadcrumbs 24 px target and phone back-link; R-05 Modal first-focus and
touch footer; R-06 RowMenu destructive/disabled items and 44 px phone targets; R-07 FiltersBar alignment and phone collapse; R-08 Tabs count
size/tone; R-09 Button primary 44 px at <640 px; R-10 SegmentedControl up to 5 options (or use Select).

### Files expected to touch

All under area A: `features/admin/ui.tsx`, `features/admin/form-dialog.tsx`, `features/admin/settings/*` (page, row, version-dialog, setting-dialog,
threshold-dialogs, change-requests, versions-section, participant-types, agreements, labels), `features/admin/users/*`,
`features/admin/audit/*`, `features/admin/vendor-access/*`, `features/admin/vendor/*`, `features/markets/*` (markets-page, checklist-page,
gate-table, gate-inspector, structure-dialogs), `features/integrations/*` (page, tabs, ui), `app/(staff)/settings/**` (page wrappers),
and their `*.test.tsx`. Full list in section 9.

## 2. Users, tasks, information needed

| Role | Pages | Most important task | Information needed first |
|---|---|---|---|
| Tenant admin | all `/settings/*` | Get the tenant ready and keep it governed: set required settings, add people and roles, decide vendor access, bring markets live | What is **not set and blocks work**; who is waiting for a decision; who has no authenticator app; which market is not ready and why |
| Compliance officer | `/settings` (read), `/settings/audit` (+export), `/settings/markets` (checklists, sign-off) | Investigate who did what; sign off a market | Which thresholds the reports depend on and whether they are set; **who** an actor is; what is missing before sign-off |
| Executive read-only | none | none | n/a |
| Vendor operator | all `/vendor/*` | Provision and approve tenants (two people), get a read-only support session approved and open the tenant app, review the vendor audit | Which tenant waits for a second vendor user; which session is ready to open and how long it lasts; failed background jobs |

## 3. Cross-cutting findings

| Id | Problem | Evidence | Impact | Sev |
|---|---|---|---|---|
| X-01 | Tables clip sideways on tablet and phone; the action columns are unreachable | observed: widths in section 0; `settings_users.tablet.png` (State and Actions off screen), `vendor_audit.mobile.png` (2 of 5 columns); 768 px also clips users, audit, versions, vendor users | Cannot see state or Deactivate/Approve/Reject on a phone | P1 (**fixed in source by 17ca8ba**: `stackOnPhone` default; re-verify, see R-01 and U-05) |
| X-02 | Scrollable table regions not keyboard focusable (WCAG 2.1.1) | observed axe nodes: settings types/agreements, vendor-access history, checklist history, vendor tenant detail markets, vendor sessions (390 px) | Keyboard users cannot scroll them | P1 (**fixed in source by 17ca8ba**: focusable named region) |
| X-03 | Admin pages interleaved with work pages in the sidebar: Compliance, Data imports, **Users, Vendor access, Audit, Settings, Markets, Integrations**, People, Orders | observed `/v1/me` navigation for admin | Slower orientation | P2 (**fixed in source by 17ca8ba**: "Administration" group) |
| X-04 | `NoticeCard` = static explanation above the work on 7 pages, drawn with an absolutely positioned 4 px primary bar on a rounded box (side-tab). Detector misses it (it is a `div`, not a `border-l-*`) | `features/admin/ui.tsx:52`; used in settings, users, vendor-access, markets, vendor tenants/sessions/users and `features/plans/change-page.tsx` (area B imports it); 76 px at 1440, 112-150 px at 390 | Pushes work down; text never changes; repeats header summary ("Each change is a new version" on Settings and Markets) | P2 |
| X-05 | KPI strips of counts (users 4, integrations 4 on **every** tab incl. Exports, audit 3 "—", vendor-access 3 in a 4-column grid, checklist 4) mostly zero and duplicated by tab counts and headings | observed; `integrations-page.tsx:133`, `users-page.tsx:28`, `audit-page.tsx:147`, `vendor-access-page.tsx:68` | On 390 px the working surface starts below the first screen (users first row ~1,040 px, integrations content ~990 px) | P2 |
| X-06 | Version dialog: same title "Save new version with effective date" for 25 settings; first focus lands on the **Close** button (other dialogs focus the first field) | observed `log1.json`; `version-dialog.tsx:101` (no `data-autofocus`); asserted by 5 test files | Unclear what is being edited; screen-reader users start on Close | P2 |
| X-07 | Same fact repeated: checklist banner + refusal list + KPI + red rows; audit verification 4 statements | `checklist-go-live-refused.desktop.png` (same 8 items twice), `audit-verified.desktop.png` | Noise; two lists to keep in sync | P2 |
| X-08 | `display` h1 on only two area pages (Vendor access, Tenants) | `vendor-access-page.tsx:293`, `tenants-page.tsx:94`; observed larger h1 | Inconsistent hierarchy | P3 |
| X-09 | Breadcrumb links 48 x 16 and 47 x 16 px | observed (`probe1.json`); axe `target-size` does not flag (spacing exception) | Below the 24 px floor of STRATEGY section 2.5 | P2 |
| X-10 | "Set up" (green, key icon) and "Not set up" for the authenticator app read like button labels | `users-table.tsx:67-72`, `vendor-users-page.tsx` (`Set up` / `Not set up` text) | Ambiguous: is it done or an action? | P3 |
| X-11 | 10-11 px text in tab counts, badges, table headers | `tabs.tsx:75` (`text-[10px]`), `status-badge.tsx`, `data-table.tsx` header 11 px | Hard to read on phones | P3 |
| X-12 | Empty states are one bold sentence; the action is in the header, not in the empty state | observed integrations ("No service accounts yet. Create one for each system that reads your data through the API.") | No explanation of what the thing is, no button at the point of need | P2 (shared `EmptyState` now takes `description`/`icon`: **use it**) |
| X-13 | Row action clutter at 28 px: users 4/row, markets 3/row (Edit next to destructive Delete), vendor sessions 2/row | observed `users first row buttons` (Revoke 39x28, Related participants 108x28, Assign role 75x28, Deactivate 74x28) | Mis-clicks; unreadable on phones | P2 |

## 4. Page by page

### 4.1 `/settings` (tenant settings)

**User and task.** Tenant admin: see what the tenant must still decide and set it. Compliance officer: read thresholds. Both open this page rarely
and with a question ("what do I still have to set before orders work?", "is the late-order day set?").

**What they need:** a count of what is open and what it blocks; each setting's current value or consequence; a way to reach one setting in two
steps; a safe edit that names the setting and who must approve.

#### Problems

| Id | Problem | Evidence | Impact | Sev |
|---|---|---|---|---|
| S-01 | Page is 5,975 / 6,865 / 10,455 px; rows are 57-58 % of it; six sections + 3 reference tables stacked | observed `settings.desktop.png`, `settings.mobile.png`; distances in section 0 | A setting is 1.6-4.3 screens down on desktop, 3.4-8.3 on a phone; Versions history 9,975 px down | P1 |
| S-02 | No section index, search, filter or summary. Every one of 31 settings is unset on the seeded tenant, so the page is 30 near-identical cards ("title, description, `Not set`, sentence, `Change`") | `setting-row.tsx:39-56`; `settings-page.tsx:176-373`; 26 `Change` buttons, 8-23 Tab stops to reach them | Nothing tells the admin where to start or when they are done | P1 |
| S-05 | Which unset settings **block** work is hidden in the right-hand caption of each card. From the row config: 9 block ("refused", "cannot be ... until set", breach contacts block go-live), 3 are retired, the rest degrade (a report leaves out an indicator, a reminder is not sent, a default applies) | `settings-page.tsx:49-82` (`whenUnset` strings); `settings-page.tsx:228` | The admin cannot prioritise; blocked orders/payouts are found in production | P1 |
| S-03 | Three retired settings are drawn like live ones: chip "Not set" **and** the same "Retired: ..." sentence twice (description and consequence), no Change button. "Clawback default", "Crediting event", "Placement width" | `settings-page.tsx:51,59,195-204`; `settings.desktop.png` rows 2 and "Crediting event" | Contradictory ("Not set" yet "Retired"), 3 dead cards | P2 |
| S-06 | Two edit paths and two dialog families: row `Change` opens either `SettingDialog` ("Change active earner threshold", saves at once) or `VersionDialog` ("Save new version with effective date" with a "Setting" select that repeats the setting). The header primary opens the version dialog **preselected on Rounding mode** (`policyKeys[0]`) and cannot reach thresholds or breach contacts | `settings-page.tsx:142-143,169`; `version-dialog.tsx:101-109`; observed `settings-header-version-dialog.desktop.png` (25 options) | Arbitrary default; two mental models | P2 |
| S-07 | Compliance (read-only) layout: the 8/12 column holds nothing (0 px tall, 781 px wide) so the page opens blank on the left with the privacy card squeezed into 379 px; no "read-only" explanation; 14 rows, 0 `Change` buttons | observed `settings-compliance-readonly-1440.jpg`, `probe2.json` | Looks broken; the reader does not know whom to ask | P2 |
| S-08 | "Changes waiting for approval" is a whole card even when empty ("No change is waiting for approval."); its copy names only Finance and DPO although market sign-off also approves (`plan.filing_requirements`) | `change-requests.tsx:142`; `labels.ts:approvalOf` | 200 px of nothing; incomplete rule | P2 |
| S-09 | Cards inside cards (row `li` inside section card; Banner inside section card) | `setting-row.tsx:39`, `settings-page.tsx:270`; STRATEGY craft floor "no nested cards" | Visual weight, density | P2 |
| S-10 | `runs.exception_thresholds` ({ large_line_minor }, writable with `settings.manage`) has no row. Periods tells the user "No large-line threshold is set, so result lines are not checked for size." | `apps/api/src/modules/ten/settings.ts:178`; `features/periods/format.ts:108`; `grep` finds no web UI for the key | Dead end: the product asks for a value it cannot take. Existing API route, so adding a row is allowed (needs a decision: it is new function) | P2 |
| S-11 | Export schedule exists twice: Settings row "Full data export schedule" ("Manual exports only: run one from Integrations, Exports.", plain text) and Integrations > Exports "Change schedule" | observed both | Two places, no link | P3 |
| S-12 | Reference tables (Participant types, Agreement versions, Versions with 7 columns) take the last 1,000+ px and are the rarest content | `settings.desktop.png`; Versions at y=5,655 | Rare content last is right, but it still lengthens the page; Versions table 831 px wide in 720 px at 768 | P3 |
| S-13 | Effective-from is a bare `datetime-local`; a blank money change gives 3 errors at once ("Choose the rounding mode.", "Enter the date and time the change takes effect.", "Enter the reason for this change.") in a summary **and** inline | observed `settings-rounding-dialog-errors.desktop.png` | Correct but heavy; no hint of the earliest valid date | P3 |

#### Proposed redesign

**Information hierarchy (top to bottom).**
1. `PageHeader` title `Settings`. Summary (replaces the static notice): "The rules your tenant sets for orders, payouts, reports and privacy. Version 2 has been in force since Aug 31, 2026, 10:00 PM."
   Header action: keep **one** primary (`data-testid="primary-action"` is used by tests and the visual harness) but relabel `Change a setting`; it opens the same change dialog **without a preselected setting** and lists **all** changeable settings (including thresholds and breach contacts, which today are unreachable from it).
2. **Status line** (R-03, not cards): `27 of 27 settings are not set. 9 block work until they are set.  [Show the 9]`
   - all set: `Every setting has a value. Version 5 has been in force since Nov 1, 2026.`
   - read-only user: `You can read these settings. A Tenant admin changes them.`
   - waiting changes (replaces the always-present card): `2 changes are waiting for approval.  [Review]`; with 0 nothing is shown.
   Counts use only displayed, changeable settings (30 rows - 3 retired = 27; `runs.exception_thresholds` joins once S-10 is decided).
3. Controls row: `Search settings` (placeholder `Rounding, payout, threshold`) and `Show` select: `All settings (30)`, `Block work if not set (9)`, `Not set (27)`, `Set (0)`, `Waiting for approval (0)`. Both live in the URL (`?q=`, `?show=`), like every filter in the product.
4. **Groups** (each an `h2`, exact current names kept so tests keep working): Money policies, Participants, orders and integrations, Payouts, adjustments and write-offs, Compliance thresholds, Disputes, privacy requests and the portal (absorbs "Privacy and visibility" and "Breach-notification contacts" as rows), Plan filings and data exports. Group header line: name + `4 not set` + one sentence (e.g. Compliance thresholds: `Reports leave out the matching indicator until a value is set.` replacing the in-card Banner).
5. **Retired settings (3)**: one collapsed disclosure at the end of the list: `These now live on the plan version and cannot be changed here.` Rows show the last value if there was one.
6. Tabs below the list or in place of the lower sections: `Settings` (default) / `Participant types` (count of pending proposals) / `Agreement versions` / `Version history`. The `?version=` diff drawer URL opens the Version history tab.

**Compact row (>= md).** 3 columns, 56-72 px:
- col 1: `h3` title (keep; tests query `heading` inside `li`) and, under it, the description (caption, max 2 lines).
- col 2: status or value. Unset + blocks: badge `Required` (warning tone, icon) + the existing consequence sentence ("Orders are refused until set."). Unset + degrades: badge `Not set` + sentence ("Report R4 leaves out the active-earner figures."). Platform default: badge `Platform default` + "Rounds half up (BR-MNY-02)". Set: value in mono + "In force since Aug 31, 2026 (version 2)". Pending change: badge `Waiting for Finance approval`.
- col 3: `Change` (`sm`, keeps `aria-label="Change <title lower-case>"`).
Estimated list height at 1440: 27 rows x ~64 + 6 group headers x ~64 = ~2,100 px (UNVERIFIED estimate), versus 3,401 px of rows today.

**Phones (<640).** Groups are `Disclosure`s (R-02), **collapsed by default**: a first screen of header, status line, search/select and six one-line group headers with their counts (target < 1,000 px before expansion, UNVERIFIED estimate; today 10,455 px). Expanded rows: title + status on two lines, `Change` at 44 px on the right. The collapse is phone-only (`max-lg:` classes, always open from lg), so jsdom tests, which have no CSS, still see every row.
Tablet (768): groups open, rows 2 columns (title/description, status/value; `Change` under the value), a `Jump to section` select replaces the sticky index.
Desktop >= 1024: sticky `On this page` index (R-02 `SectionNav`) in a 200 px left column: group name and `n not set`, `aria-current` follows scroll.

**Change dialog (one family).** Keep `Modal` size `lg` (full-screen sheet on phones already). Title names the setting: `Change rounding mode` (both dialog families). `description` slot: `Now: not set. The platform rule applies: round half up.` Approval banner **before** the fields (`Needs Finance approval. A Finance approver who did not request it must approve the change. Nothing changes until then.`). Remove the `Setting` select when opened from a row; keep it only when opened from the header action, with placeholder `Choose a setting`. First field gets `data-autofocus`. Footer: `Cancel` / `Save change` (no approval) or `Send for approval`. Effective-from helper adds the rule in words: `Not in the past and not in a period whose results are committed. Leave empty to apply now.` (approval keys keep it required). Success toasts unchanged.

**Microcopy changes.**

| Now | Proposed |
|---|---|
| `Save new version with effective date` (header and dialog) | `Change a setting` (header), `Change rounding mode` (dialog) |
| `Every change is a new version` notice card | removed; one sentence in the dialog footer and on the Version history tab: `Every change is saved as a new version with its reason, author and start time.` |
| `Not set` on a retired row + `Retired: ...` twice | group `Retired settings (3)`, one sentence |
| `Platform rule` / `Platform safe default in force` | `Platform default` + the rule in words |
| Changes card: `Money policy changes take effect only after a Finance approver who did not request them approves; downline depth masking after the DPO approves.` | `A change to a money, privacy or plan-filing setting takes effect only after a second person approves it: Finance, the DPO or a market sign-off holder.` |
| `Versions` (h2) | tab `Version history` |

**States.** Loading: skeleton group headers (today the page shows only the header until `view` loads). Error: `LoadFailure` unchanged. Empty search: `No setting matches "bank". Clear the search to see all 30.` Read-only: no `Change`, no primary action, status-line sentence above. Support session read-only: same.

**Removed or merged.** Static notice card; "Changes waiting" card when empty; `Privacy and visibility` card (merged into the disputes/privacy group); per-section Banner for unset thresholds (becomes the group sentence); the three retired rows (collapsed).

**Accessibility.** One `h1`, `h2` per group, `h3` per row (unchanged). Disclosure = `h2 > button[aria-expanded][aria-controls]`; counts live **outside** the `h2` so the heading names stay exactly `Compliance thresholds` etc. Status line is plain text with links, not a live region. `Change` 28 px on desktop (>= 24 px), 44 px on phones. Dialog first focus on the first control.

### 4.2 `/settings/users` (users and roles)

**User and task.** Tenant admin: onboard people with the right role and market scope, see who lacks an authenticator app, decide privileged grants, deactivate leavers.
Needs first: waiting grants (decisions), people without an app, then the list.

#### Problems

| Id | Problem | Evidence | Impact | Sev |
|---|---|---|---|---|
| U-01 | Table clips on phone and tablet; Actions never visible at 768 or 390 | observed 976 px in 720/342; `users-tablet-768.jpg`, `users-mobile-390.jpg` | Cannot assign, revoke or deactivate on a phone | P1 (**fixed in source by 17ca8ba** for 390; cell content still needs design, U-02) |
| U-02 | 4 controls per row (Revoke inline, Related participants, Assign role, Deactivate), 28 px, row 81 px, 15 rows = 1,215 px; no search or filter | observed; `users-table.tsx:144-175`; API `GET /v1/users` takes only `cursor`/`limit`, ordered by email, 50 per page (`apps/api/src/modules/iam/users-routes.ts:23`) | Slow scan; destructive `Deactivate` beside `Assign role` | P2 |
| U-04 | KPI cards: `Users 15` duplicates the list; `Roles 11 / 0 tenant roles, the rest base roles` informs nothing; `Pending grants 1` duplicates the tab count; the one actionable number (`Without authenticator app 4`) is not a link | observed; `users-page.tsx:28-42` | ~100 px (desktop) to ~400 px (phone) before the table | P2 |
| U-05 | Permission matrix tab: 12 columns x 82 rows (80 capabilities x 11 roles = 880 Yes/No cells), 4-line headers ("COMMISSION ANALYST (BASE ROLE)"), page 5,435 px. **Under the new stacked-by-default `DataTable` the matrix would render as 82 cards of 12 lines on a phone** (code: `roles-tab.tsx:166` does not pass `stackOnPhone={false}`) | observed `users-roles-matrix-1440.jpg`; probe `matrix` | Cannot answer "what can this role do?" or "who may do X?" | P2 (regression risk P1 on phones) |
| U-06 | `Deactivate` is offered on the signed-in admin's own row; the dialog opens ("admin@acme.example is signed out at once ...") | observed `users-deactivate-self.desktop.png`; whether the server refuses is UNVERIFIED (not submitted) | Possible self-lockout; copy does not warn | P2 |
| U-07 | `Related participants` means conflict-of-interest declarations ("This user cannot propose or approve manual adjustments for these accounts") but reads as a data link; repeated 15 times | `users-related-drawer.desktop.png` | Unclear purpose | P3 |
| U-08 | Invite then assign takes two dialogs and a hunt for the new row; the invited person shows `No role` with no prompt | `invite-dialog.tsx`, `grant-dialog.tsx`; no row highlight | 4 clicks and a scan for the commonest onboarding | P2 |
| U-09 | Waiting grants live only in a tab count and a KPI; the page opens on `Users` | `users-page.tsx:56` | A decision waits unseen | P2 |
| U-10 | Tab "Role permission matrix" with a count of 11 that counts roles, not matrices | `users-page.tsx:56` | Label and count do not match the content | P3 |

#### Proposed redesign

- Header: `Users and roles`; summary `Invite people, give them roles, and decide the grants that need a second admin.`; primary `Invite user` (keep).
- Status line (R-03): `15 users · 4 without an authenticator app · 1 grant waiting for a second admin` where the 2nd and 3rd parts are controls (filter / switch tab). Remove the static notice and the 4 KPIs; the second-admin rule moves to the Assign role dialog (already has the `Needs a second admin` banner) and the Pending approvals tab intro.
- Tabs: `Users` / `Roles` (rename, count dropped) / `Pending approvals 1` (count shown, attention tone, R-08).
- Users tab filters (client-side over the loaded page; label says `Filtering the 50 users on this page` when `hasNext`): search `Search by name or email`, `Role` select, `State` select, checkbox `No authenticator app`.
- Table (>= sm): `Person` (avatar, name, email) | `Roles` (chips `Role · scope`, revoke as an `x` inside the chip with `aria-label="Revoke Tenant admin from admin@acme.example"`, existing aria-labels kept) | `Sign-in` (`App active · last Dec 1, 6:06 PM` / `No app yet · never signed in`; replaces two columns and the ambiguous `Set up`) | `State` | actions: visible `Assign role` + `RowMenu` (`View audit log`, `Declared accounts`, `Resend invitation` when invited, `Deactivate user` last, destructive). `View audit log` links to the existing `/settings/audit?actor_id=<id>` (shown only when the audit page is in the user's navigation). Own row: no `Deactivate` (see risk) or a disabled item with reason `You cannot deactivate your own account`. **UNVERIFIED** whether the server already refuses; needs a product decision.
- Phones: stacked card = person (title), roles lines, sign-in line, then a full-width action row (`Assign role` 44 px, menu). Needs R-01 (`rowActions`, null-cell skipping).
- Roles tab: master/detail. Left: role list (name, `Base`/`Tenant`, `n users` computed from the loaded users, `n permissions`). Right: permissions **granted** to the selected role, grouped by area prefix, plus `Needs authenticator app` and `Granting needs a second admin`. `Compare all roles` disclosure keeps the matrix (existing behaviour, `stackOnPhone={false}`, sticky first column, group rows by area, role headers without the repeated "(base role)": a `Base` suffix once in a legend). `Create role` stays.
- Invite dialog: add an optional `Role` select and (when chosen) the market scope radio from `GrantDialog`; submit `Send invitation`. Two requests in sequence (`POST /v1/users` then `POST /v1/users/:id/role-assignments`); on failure of the second: toast `Invitation sent. The role could not be assigned: <reason>. Assign it from the list.` Risk in section 8.
- `Related participants` -> `Declared accounts`; drawer title `Declared accounts of Support Agent`; intro sentence as today.
- Pending approvals tab: unchanged cards; default tab stays `Users`, but the status line link opens it.

**Microcopy:** column `Staff member` -> `Person`; `Authenticator app` -> `Sign-in`; `Set up` / `Not set up` -> `App active` / `No app yet`; empty list `No users yet. Invite the people who work with this tenant.` stays.
**States:** loading skeleton rows exist; filtered empty `No user matches. Clear the filters to see all 15.`; read-only: no invite, assign or menu except `View audit log`.

### 4.3 `/settings/audit` (audit log)

**User and task.** Compliance officer (and admin): find the events of one actor, action or object in a time window, then prove the log is intact. Needs first: who did what and when; assurance second.

#### Problems

| Id | Problem | Evidence | Impact | Sev |
|---|---|---|---|---|
| A-01 | Compliance (no `user.manage`) sees actors as `User 301c6cd3`, `User 179d6492`; names are resolved only from `/v1/users` | observed `audit-compliance-1440.jpg`; `audit-page.tsx:29-33,241` | The main reader cannot tell who acted. **Cannot be fixed in the UI**: needs the API to return the actor's name (outside this effort) | P1 |
| A-02 | Filters need an exact action name and full UUIDs for Actor and Object ID; nothing to pick from. Inputs misaligned: `Action`/`Object type` inputs at y=408, `Object ID`/`Actor ID` at y=428 because helper text and `items-end` differ | observed `audit-verified-1440.jpg`; `audit-filters.tsx:110`, `filters-bar.tsx:46`; error text `Enter a full ID, like 0b9e6c1a-...` | Users cannot filter by person without knowing an id | P2 |
| A-03 | Verification: 3 KPI cards (`—`, `—`, `—`) before it is run; after it, the card trio **plus** a success banner say the same thing; its button is the page primary while "find an event" is the main task and `Export events` secondary | observed; `audit-page.tsx:147-176,234` | 4 statements of one fact; wrong emphasis | P2 |
| A-04 | 50 rows x 65 px = 3.3k px; actor and object show a raw type + 8-char id (`user_account 301c6cd3`); chain hash truncated to 12 chars with `...` in the list | observed; `audit-page.tsx:95-113` | Scanning is slow; hash column is unreadable noise | P2 |
| A-05 | At 768/390 the table clips (925 px in 720/342) | observed | Event time/actor/action not all visible | P1 (**fixed in source** by stacking; re-verify) |
| A-06 | Native `datetime-local` pair, no presets; label `Before` vs `From` | observed | Time windows need 12 keystrokes | P3 |

#### Proposed redesign

- Header: summary `Every security- and data-relevant action, append-only and hash-chained.`; actions: `Export events` (if `export` permission, unchanged), `Verify audit chain` as **secondary** (primary is the Search button inside the filter form; the page then has `data-testid="primary-action"` on `Search`).
- Verification line under the header: `Chain not verified in this view. Run the verification to check every event.` -> after: success banner only: `The audit chain is intact. 80 events checked at Dec 1, 2026, 6:23 PM. No event was changed or removed.` (broken/ error banners unchanged). The 3 KPI cards go.
- Filters (URL params unchanged: `actor_id, action, object_type, object_id, from, to`): `Who` select (names of the users the viewer may list; plus `Someone else...` that reveals `Actor ID`); `Action` text with suggestions (datalist of the actions in the loaded page, free text allowed, helper `Exact name, for example USER.INVITED`); `When` select `Any time / Last hour / Last 24 hours / Last 7 days / Choose dates` (presets write `from`); `More filters` disclosure: `Object type`, `Object ID`. Chips and `Clear all filters` unchanged. Fix alignment (R-07).
- Table columns: `Time` (with `#seq` link) | `Who` (name, or `User 301c6cd3` in mono with a `Filter` affordance) | `Action` (chip; clicking applies `?action=`) | `Target` (`user_account 301c6cd3`) ; **hash removed from the list** (stays in the drawer). 5 -> 4 columns at 56 px rows.
- Phones: card = `#75 · Dec 1, 6:22 PM`, actor, action chip, target.
- For `A-01`: show the short id in mono with a `Copy ID` affordance in the drawer (UI-only mitigation) and record the API dependency.

**Microcopy:** `Before` -> `Until`; `Object ID (optional)` stays; empty state `No events match these filters. Clear the filters to see every event.` unchanged.
**Accessibility:** filter form keeps `ErrorSummary` with focus on submit (observed good); presets are a native select.

### 4.4 `/settings/vendor-access`

**User and task.** Tenant admin: decide a vendor staff request for read-only access, end a session, read what was viewed. The decision is the task; the page is idle most of the time.

#### Problems

| Id | Problem | Evidence | Impact | Sev |
|---|---|---|---|---|
| V-01 | Idle state is 1,047 px of: static notice, 3 KPI cards in a 4-column grid (`0`, `0`, `eu`), and three empty-state blocks (220 + 200 + 200 px) | observed `vendor-access-1440.jpg` | An admin sees emptiness, not "nothing to do" | P2 |
| V-02 | Sections numbered `1`, `2`, `3` in boxes although they are parallel, not sequential; h2 in display size; `Your data region: eu` as a KPI | `ui.tsx:81`, `vendor-access-page.tsx:303`; observed | Implied order that does not exist | P3 |
| V-03 | A waiting request is a card below the KPI row and notice; nothing signals it from elsewhere | `vendor-access-page.tsx:300-312` | Decision may wait | P2 |
| V-04 | History table clips on phone and is not keyboard-scrollable | observed axe (390) | Cannot read history on a phone | P1 (**fixed in source**) |

#### Proposed redesign

- Header (default h1 size): `Vendor access`, summary `Vendor staff ask, you decide. Every view in a session is logged.`; action `View audit log` (unchanged logic).
- First block, in this order: **Needs your decision (n)** (the existing `RequestCard`s; Approve primary when exactly one); **Open now (n)** (the existing monitor cards). When both are empty: one line with an icon: `No request is waiting and no vendor session is open. Vendor staff have no access to your data right now.` (one `EmptyState compact`).
- Data region becomes a fact in the status line (`Your data region: EU`), not a card; the static notice is dropped (the sentence is already the page summary).
- `Session history` (plain h2) below, stacked on phones.
- Behaviour that stays: step-up code note, region approval, `unapprovableAreas` banner, `End now` confirmation and focus return to the open-sessions heading (BUG-028 test).

### 4.5 `/settings/markets` (markets, brands, calendars)

**User and task.** Admin/compliance: see which markets are live and which are not ready; add or edit markets, brands, calendars. Needs first: readiness of draft markets.

#### Problems

| Id | Problem | Evidence | Impact | Sev |
|---|---|---|---|---|
| M-01 | Row shows `Launch checklist`, `Edit`, `Delete` (28 px) side by side; readiness is not shown, so the user opens each draft to learn "3 of 11" | observed `markets-1440.jpg`; `markets-page.tsx:60-74` | Destructive action next to Edit; no overview | P2 |
| M-02 | Static notice (76 px) repeats the header; breadcrumb `Settings > Markets` above the h1 | observed | Chrome before content | P3 |
| M-03 | 7-column table clips at 768 (727/720) and 390 | observed | Fixed by stacking | P2 (**fixed in source**) |

#### Proposed redesign

- Remove the notice; summary `Where you sell, under which brands, and the calendars whose periods results are calculated for.` stays; add `Each change is saved as a new settings version with its reason.` to the dialog footers (already asks for a reason).
- Markets table: `Market` (name, code, second line `EUR · Europe/Vienna · de · e2e-fixture-tax`) | `State` | `Launch readiness` (drafts: `3 of 11 ready · 8 missing`; live: `Live`) | actions: link `Open checklist` (live markets: `View checklist`) + `RowMenu` (`Edit market`, `Delete market` for drafts only, destructive, last). Readiness needs `GET /v1/markets/:id/checklist` per draft market (existing route; N small) fetched lazily, row shows `...` while loading (UNVERIFIED cost on tenants with many drafts).
- Brands and Calendars tabs unchanged except row menus and stacking. Tab primary (`Add market` / `Add brand` / `Add calendar`) unchanged.
- Phones: card per market: name + state, readiness, one `Open checklist` button (44 px), menu.

### 4.6 `/settings/markets/[id]` (launch checklist)

**User and task.** Admin (prepares) and compliance officer (signs off): see what is missing, record evidence, request go-live; compliance decides.

#### Problems

| Id | Problem | Evidence | Impact | Sev |
|---|---|---|---|---|
| C-01 | The inspector is docked only at >= 1440 (`min-[1440px]:grid-cols-12`); below that it sits under the table (~1,760 px down at 390). After clicking an item `scrollY` stayed 0 | `checklist-page.tsx:174`; observed `log3.json` ("mobile checklist after item click": 0 -> 0); `checklist-AT-mobile-390.jpg`. Guidelines section 7: docked inspectors become `Drawer`s below lg | Selecting an item appears to do nothing | P1 |
| C-02 | Status columns clipped on phone (Item, Basis visible; Evidence, Status hidden); 545 px in 340 | observed | The point of the page (status) is invisible | P1 (**fixed in source** by stacking; re-verify) |
| C-03 | The same 8 missing items appear in the red banner, in the refusal list after `Request go-live`, in the `Missing 8` card, and as red names with `Missing` chips | observed `checklist-refused-1440.jpg` | Four lists of one fact | P2 |
| C-04 | 4 summary cards (`3 of 11`, `Missing 8`, `Needs risk acceptance 0`, `Market state Draft`) = 2 numbers and a restatement of the header badge; on a live market "9 Missing / Block a go-live request" is shown although "the market is live: its checklist is closed" (seed artefact, UNVERIFIED on real tenants) | observed `settings_markets_f44241fd...desktop.png` | Contradictory on live markets; 320 px of cards on a phone | P2 |
| C-05 | Item buttons are 18 px tall (11 at 1440); category filter wraps | observed `probe1.json` | Below the 24 px floor | P2 |
| C-06 | Items not ordered by need; the first non-complete is selected, but the list is in fixed order | code `checklist-page.tsx:148` | User scans for the missing ones | P3 |
| C-07 | Inspector shows `Evidence for Licence or registration evidence` (title repeated) and two upload affordances (dropzone text and native "Choose File / No file chosen") | observed | Redundant | P3 |

#### Proposed redesign

- Header unchanged (`Launch checklist: Austria (AT)` + state badge, summary, `Request go-live` primary only when allowed). Keep clicking `Request go-live` enabled (the server decides; tests rely on the refusal).
- Replace the 4 cards with one **progress line** (`MeterBar` + text): `3 of 11 items complete · 8 missing · 0 need risk acceptance`. Live market: `This market is live. Items are closed; provider approvals can still be recorded.` (no `Missing` language when `market.state !== 'draft'`).
- One **Still missing (8)** panel (draft only): items as links to their rows. The `CHECKLIST_INCOMPLETE` refusal fills **this same panel** (title `Go-live cannot be requested yet`, each line `item: reason`) instead of adding a second list; focus moves to it. The red `Banner` goes.
- Table: default order missing -> needs risk acceptance -> complete (stable within a status; category filter and `?filter=`, `?item=` unchanged). Columns `Item` (button >= 24 px: `min-h-6 py-1`), `Status`, `Basis or detail`, `Evidence and record`; first two are the phone card title and first line.
- Inspector: docked at >= 1280 (table to 5 columns), a `Drawer` below (URL `?item=` already exists). On select below 1280 the drawer opens; closing returns focus to the item button.
- Microcopy: `Licence or registration evidence` inspector label `Evidence file` (not repeating the title); `Drag and drop a file here, or choose one` stays; hide the native `Choose File` text duplication (the existing control keeps its label).

### 4.7 `/settings/integrations`

**User and task.** Admin: connect systems (API keys, webhooks, storefronts), check sync health, run exports. Needs first: whether anything is failing.

#### Problems

| Id | Problem | Evidence | Impact | Sev |
|---|---|---|---|---|
| I-01 | The 4-card strip (`Usable API keys`, `Service accounts`, `Webhook endpoints`, `Endpoints failing`) shows on **every** tab including Exports and Sync health (which adds its own 4 cards: 8 KPIs) | observed `integrations-exports-1440.jpg`; `integrations-page.tsx:133` | Irrelevant numbers above unrelated tabs | P2 |
| I-02 | Tab counts repeat the cards (`Public API keys 0`, `Service accounts 0`) | observed | Duplication | P3 |
| I-03 | 3-line header summary (170 px at 390) and 4 cards push tabs to y~730 and content to ~990 on a phone | observed `integrations-mobile-390.jpg` | First screen is chrome | P2 |
| I-04 | Empty states: `No service accounts yet. Create one for each system that reads your data through the API.` bold, no explanation, no button | observed | The user does not learn what a service account is | P2 |
| I-05 | Account cards contain an 8-column key table (`Key, Scopes, Rate limit, IP allow-list, Expires, Last used, Status, Actions`) inside a card | `api-keys-tab.tsx:30-60` (UNVERIFIED rendering: no data in the seed) | Card in card; wide | P2 |
| I-06 | Export schedule duplicated with Settings (S-11) | observed | Two homes | P3 |

#### Proposed redesign

- Summary: `API access, webhooks, storefront connectors, payout providers and data exports.`
- Delete the KPI strip. If any endpoint is failing: one `Banner` `2 webhook endpoints are failing. Review them` linking to the Webhooks tab. Sync health keeps its own four counts as a status line (`Healthy 3 · Behind 1 · Failing 0 · Held 2`).
- Tabs: `API keys`, `Webhooks`, `Storefronts`, `Payout providers`, `Sync health`, `Exports` (counts kept where a list has them). **Risk:** `integrations.test.tsx` queries current tab names.
- Primary action per tab unchanged (`Create service account` / `Add webhook endpoint` / `Add connector`; Exports keeps `Run export now` in its panel).
- Empty state example (uses the new `description`/`icon`/`action`): title `No service accounts yet`; description `A service account is one system that reads your data through the API. Each has its own keys, which are shown once.`; action `Create service account`.
- Settings row `Full data export schedule`: consequence text `Manual exports only. Run one from Integrations > Exports.` with `Exports` as a link.

### 4.8 Vendor console

**Users and tasks.** Vendor operator: (1) provision a tenant and have a second vendor user approve it, (2) request a read-only support session and open the tenant app, (3) manage vendor users (two-person invitations), (4) audit. Needs first: what waits for a second person, which session is ready, failing jobs. Note: guidelines section 7 says "Vendor console: desktop only"; STRATEGY principle 5 says phones are a design target. **Decision needed.** Recommendation: not broken on a phone (stacked rows, reachable approve/reject), but optimised for desktop.

#### Problems

| Id | Problem | Evidence | Impact | Sev |
|---|---|---|---|---|
| O-01 | On 390 px: the vendor top bar truncates `Operations cons...` and wraps `Sign out` onto two lines (staff bar at 390 px fits: observed); tables clip (791/342 tenants, 795/342 users, 521/342 sessions, 563/342 tenant markets); `Request session` is off screen | observed `vendor-tenants-mobile-390.jpg` | Approve/Reject and `Request session` invisible on a phone | P1 (tables **fixed in source**; the header wrap is shared shell code, R-09) |
| O-02 | Tenants page has no "needs attention": a tenant in `provisioning` waiting for a second vendor user, or with failed jobs, is found by scanning or by filtering through a state select in an 88 px card (list of 2). Row action is only `Request session` (hidden for provisioning/archived); Approve exists only on the detail page | observed; `tenants-page.tsx:60-115` | The two-person approval is not surfaced | P2 |
| O-03 | Provision form: 15+ text fields in four stacked cards (1,734 px; 2,322 px on phone), submit at the very bottom; region, country, currency, decimals, time zone, languages are free text (an empty submit gave 14 errors); 3-step strip shows static `Step 1 · current step`, `This form` | observed `vendor-provision-1440.jpg`, `log4.json`; `provision-form.tsx:217` | Error-prone, long; submit off screen | P2 |
| O-04 | Request support session: 35 flat checkboxes each with `Approved by: Tenant admin` or a 2-line warning (`No base role can approve this; the tenant needs a role that decides vendor access and holds this area.`) repeated for 10+ areas; no grouping, search, presets or selected count; scrolls inside the 90 vh dialog | observed `vendor-request-session-1440.jpg` (35 labels); `request-session-dialog.tsx:116-124` | Typical 3-6 ticks among 35; the exceptions drown in boilerplate | P2 |
| O-05 | Tenant detail: slug shown as a chip next to the title **and** as the first `Slug` field; tenant card with 6 label/value pairs (`Signed DPA document –`); markets table duplicates the tenant's own Markets page | observed `vendor-tenant-detail-1440.jpg`; `tenant-detail.tsx:128,138-146` | Repetition | P3 (chip now follows the title since 17ca8ba) |
| O-06 | Support sessions: the task "open the tenant app" is a small button in the Actions column of a table of all states; a state select card above | `sessions-page.tsx:37,68`; observed | The ready session is not the first thing seen | P2 |
| O-07 | Vendor users: `Deactivate` on your own row (`Vendor Operator · you`); dialog says "The last active vendor user cannot be deactivated" | observed `log4.json` | Possible lockout (server behaviour for self UNVERIFIED) | P3 |
| O-08 | Vendor audit = same filter problems as A-02; actor names do resolve (vendor users list) | observed | See A-02 | P3 |
| O-09 | Three static notices with near-identical text on Tenants, Sessions, Users | `tenants-page.tsx:98`, `sessions-page.tsx:120`, `vendor-users-page.tsx:142` | Noise | P3 |

#### Proposed redesign

- **Tenants** (`/vendor`): summary `Every tenant with its data region, state and background-job health.` Status line: `2 tenants · 0 waiting for a second vendor user · 0 with failed jobs` (links filter). State filter as tabs/chips (`All 2 · Provisioning 0 · Implementation 2 · Live 0 · Archived 0`; 5 options so R-10 or a `Select`). Columns: `Tenant` (name link, slug secondary) | `Region · tier` (`eu · pooled`) | `State` | `Jobs` (`Healthy` or the failed badge) | `Created` | action by state: provisioning `Review and approve` (link to detail), implementation/live `Request session`. Phones: stacked cards.
- **Provision tenant**: drop the static stepper; one sentence under the summary: `After you create it, another vendor user approves it. It goes live once it has a breach-notification contact.` Section cards stay (Tenant, Markets, First admin, Second admin) but fields in 2 columns from md (page ~1,100 px). `<datalist>` suggestions for currency (ISO 4217 codes), time zone (`Intl.supportedValuesOf('timeZone')`), language; region stays free text (no catalogue exists: code comment). Submit in a sticky bottom bar (`data-testid="primary-action"` kept), `Cancel` beside it.
- **Tenant detail**: no separate eyebrow; one `dl` (Slug, Data region, Isolation tier, Created, Signed DPA document, Background jobs) without a card-in-card; markets as a plain table (stacked on phone); `Show contacts` stays an explicit, logged action with its sentence `Showing the contacts is recorded in your log and in the tenant's audit log.`; header primary by state as today.
- **Support sessions**: top strip `Ready to open (n)`: sessions the viewer may open now (`canOpen`), each `Acme Direct (acme) · ends in 38 min · [Open tenant app]`; below, the all-sessions table with the state filter and the existing `End session`.
- **Request session dialog**: tenant fixed when opened from a row; areas **grouped** (Data and imports, People and orders, Money and tax, Compliance and cases, Settings and access, Reporting), group `Select all`, counter `3 areas selected`; approver note shown **once per group**, and only the exceptions marked per area (`No base role can approve this`); presets as buttons above the groups (examples only if the product defines them: `Import support`, `Payout investigation`; **UNVERIFIED**, needs product input, otherwise omit); duration field shows `Up to {max} minutes` and nothing else. Reason, validation, idempotency unchanged.
- **Vendor users**: stacked rows on phones; `Approve` / `Reject` visible for pending invitations, other actions in a row menu; own row without `Deactivate` or disabled with reason (decision needed).
- **Vendor audit**: same component and filters as A-02/A-03 (it is the same `EventSearch`).

## 5. Accessibility (consolidated)

| Check | Finding | Where | Sev |
|---|---|---|---|
| WCAG 2.1.1 scroll regions | 6 unfocusable scroll regions at 390 | X-02 | P1 (fixed in source) |
| WCAG 1.4.3 contrast | axe: 0 violations in area A at 3 viewports. 10-11 px text in badges, tab counts and table headers is legal but weak | X-11 | P3 |
| WCAG 2.5.8 target size | axe: none (spacing exception). Measured: gate buttons 18 px, breadcrumb links 16 px, all `sm` buttons 28 px. Strategy floor 24 px; primary controls 44 px on phones: not met (32 px `md` primary, 28 px `Change`) | C-05, X-09, S-01 | P2 |
| Dialog focus | Version dialog first focus on `Close` (observed); other dialogs focus first field (observed: Assign role -> `grant-role` select; Add market -> `market-code`) | X-06 | P2 |
| Focus after failed submit | Moves to the `ErrorSummary` (observed on rounding mode, provision tenant; invite shows the summary) | all | pass |
| Focus return | After `Escape` focus returns to the opener (`Change rounding mode`) (observed) | settings | pass |
| Labels / errors | Every field labelled; errors linked from the summary and inline (observed) | forms | pass |
| Headings | One `h1` per page (axe/capture). `h2 > legend` in provisioning is valid. Settings uses `h3` per row (keep) | all | pass |
| Tabs | Roving tab index + arrow keys (shared); tab panel `tabindex=0` | users, markets, integrations | pass |
| Colour only | Missing/Complete/Active all have icon + label (observed) | checklist, tables | pass |
| Disclosure (proposed) | Must be `h2 > button[aria-expanded]`; collapsed content `display:none` on phones only | S-01 | design rule |
| Tables on phones | Stacked rows keep `role` attributes (shared); stacked complex cells (role lists, 4 buttons) UNVERIFIED | U-02 | check after rebuild |

## 6. Clicks to complete: before vs proposed

Counting pointer/keyboard activations; "screens" = viewport heights scrolled; typing counted as fields. Proposed numbers are design targets (UNVERIFIED until built).

| Task | Before | Proposed |
|---|---|---|
| T1 Find what still blocks work and set the first required setting (admin) | Settings nav (1) + scan 29 cards over 6.6 screens (desktop) / 12.4 (phone) with no count or end marker + `Change` (1) + `Save change` (1) = **3 clicks + full scan** | Settings (1) + `Show the 9` (1) + `Change` (1) + `Save change` (1) = **4 clicks, 1 screen, end marker "9 left"**. Direct jump to a known setting: nav + search (type) + `Change` + `Save` = 3 clicks, 0 scrolling (was 3 clicks and 1.6 screens, 3.4 on a phone) |
| T2 Invite a person and give them a role | `Invite user` (1) + email + `Send invitation` (1) + find the row (~1 screen) + `Assign role` (1) + role + scope + `Assign role` (1) = **4 clicks, 3 fields, 1 scan** | `Invite user` (1) + email + role (+ scope) + `Send invitation` (1) = **2 clicks** (two requests; see risks) |
| T3 See what one person did | Audit (1) + type exact action or a full UUID (not shown anywhere on Users) or scan 50 rows (3.7 screens) + `Search` (1) + open event (1) = **3 clicks + UUID or scan** | From Users: `View audit log` in the row menu (2 clicks incl. menu) + open event (1) = **3 clicks, no UUID**. From audit: click an actor name or choose `Who` (1-2) + open event (1) = **2-3 clicks** |
| T4 Decide a vendor access request | Vendor access (1) + `Approve` (1) + minutes / region confirmation + `Confirm` (1) = **3 clicks**; request card ~430 px down | **3 clicks**, request is the first block (~190 px); no empty blocks above it |
| T5 Bring a draft market toward go-live (8 missing items) | Markets (1) + `Launch checklist` (1) + per item: select (1) + record (>= 1) x 8 = **>= 18 clicks**; inspector off screen on a phone | Markets (1) + `Open checklist` (1) + per item: record (>= 1) because the first missing item is open and `Next missing` follows = **~10 clicks** (UNVERIFIED: auto-advance is new behaviour) |
| T6 Vendor: request a support session (3-6 areas) | Sessions (1) + `Request` (1) + tenant + reason + n ticks (n = 3-6) + minutes + `Send` (1) = **5 + n clicks** | Tenants row `Request session` (1) + reason + group/preset (1-2) + `Send` (1) = **3-4 clicks** |

## 7. Shared change requests (`src/components`, `src/lib`)

`17ca8ba` already delivered: grouped sidebar, `DataTable` stacked by default + focusable scroll region + `empty.description/icon`, tinted `Banner`/`ErrorSummary`
without a side bar, `EmptyState` icon/description, chip after the title. Requests below are what is **still missing**.

| Id | Component | Behaviour needed | Reason |
|---|---|---|---|
| R-01 | `DataTable` | (a) In stacked mode do not render a cell whose `cell(row)` is `null`, `false`, `undefined` or `''` (`max-sm:hidden`): today the `data-label` pseudo-element still prints a label with no value (e.g. `ACTIONS:` for deactivated users, vendor tenants outside implementation/live, read-only markets). (b) Optional `rowActions?: (row) => ReactNode`: normal right-aligned cell from `sm`, **full-width action row with >= 44 px buttons** inside the stacked card. (c) Optional per-column `phone?: 'hide' \| 'title' \| 'line'`. (d) Document that grids (permission matrix, version diff tables) must pass `stackOnPhone={false}` | Users (4 actions), vendor tenants/users, markets: stacked cards need a real action row; U-05 regression |
| R-02 | New `Disclosure` and `SectionNav` | `Disclosure`: `h2 > button[aria-expanded][aria-controls]`, optional `defaultOpenFrom="lg"` (collapsed below lg via `max-lg:` classes, always visible from lg), summary slot outside the heading, `id` for deep links. `SectionNav`: `nav aria-label="On this page"`, anchor links with counts, scroll-spy `aria-current`, sticky from lg, `Select` fallback below | Settings groups (S-01), provisioning sections, request-session area groups |
| R-03 | New `StatusLine` | One row of `n label` items, each optionally a link/button, wraps on phones, 44 px targets on phones, `ul` semantics; replaces `KpiCard` strips that merely count things | Users, integrations, audit, vendor access, checklist, settings (X-05) |
| R-04 | `Breadcrumbs` | Link target >= 24 px (`min-h-6 inline-flex items-center`); below `sm` show only `<- Parent` | X-09 |
| R-05 | `Modal` / `useModalDialog` | If no `[data-autofocus]`, focus the first form control (not the Close button) when the dialog contains a form; footer buttons `max-sm:h-11` | X-06; primary controls >= 44 px on phones |
| R-06 | `RowMenu` | Items accept `destructive` and `disabledReason`; 44 px items below `sm`; trigger >= 44 px below `sm` (now 28 px) | U-02, M-01, O-07 |
| R-07 | `FiltersBar` | `items-start` (or bottom-align inputs only) so helper text does not shift controls; `collapsible` prop: `Filters (2)` disclosure below `sm`; native inputs 44 px on phones | A-02 misalignment |
| R-08 | `Tabs` | Count pill 12 px (now 10 px); `tone="attention"` for counts that need action (Pending approvals) | X-11, U-09 |
| R-09 | `Button` / shell | `primary` and `destructive-solid` `max-sm:h-11`; the top bar must not wrap `Sign out` at 390 px (observed on the vendor bar: `min-w-0 truncate` on the brand, `whitespace-nowrap` on sign-out) | O-01, strategy principle 5 |
| R-10 | `SegmentedControl` | Allow 5 options (tenant state filter) or confirm `Select` is the pattern for 5+ | O-02 |

Area-owned (no shared change): `NoticeCard` bar and its removal from pages, `PageHeader display` usage, copy, `Change` dialogs, `StatusBadge` label use (`state="held" label="Required"` gives the warning tone).

## 8. Risks to business behaviour and tests

**Baseline.** On `HEAD`, 5 tests already fail: `money-policies.test.tsx` (3: `sends a money change ... 202`, `approves after step-up`, `lists versions ... Scheduled`),
`b2-settings.test.tsx` (`lets the DPO, not Finance, decide`), `exports-tab.test.tsx` (`opens ?export=`). The first four use fixtures dated before the
container clock (e.g. `money-policies.test.tsx:41` `effective_from: '2026-12-01T00:00:00.000Z'` is now in the past, so `Approve` is hidden and `Scheduled`
is `Earlier version`); that is wall-clock drift, UNVERIFIED by re-running under a fixed clock. The exports failure (Blob download spy) is not date-related as far as I could tell
(UNVERIFIED cause). Do not count these as regressions, and do not "fix" them by deleting assertions.

| Change | Business behaviour at risk | Tests that cover the code | Mitigation |
|---|---|---|---|
| Settings: compact rows, groups, filters, status line | Which keys are shown to whom (`SETTINGS_READERS`, `RETIRED_KEYS`), `unsetThresholdsTitle` export, retired keys never editable | `settings-page.test.tsx` (heading `Late-order day` inside `li`, `Change late-order day`, banner text, read-only, support session), `b2/b4/b5/b6-settings.test.tsx` (`data-testid` `payout-policies`, `portal-policies`, `filing-export-policies`, `visibility-policy`), `money-policies.test.tsx` | Keep `li` + `h3` + `aria-label="Change <title>"` + all test ids; render every group in the DOM (collapse via `max-lg:` classes only); add tests for filter/search, impact classification, retired group, status-line counts |
| Dialog title `Change <setting>` | none (text) | 5 files assert dialog name `Save new version with effective date`: `b4:82`, `money:74,239`, `b5:76`, `b2:100`; `b6:95` asserts the header button is absent for non-writers | Update assertions deliberately; keep `primary-action` hook |
| Header action relabel / no preselection | `If-Match` with `latest_version`, 202 vs 200 handling stay in `VersionDialog.submit` | `money-policies.test.tsx:73` clicks `primary-action` | Keep the testid; adapt test to choose the setting first |
| `Participant types` / `Agreement versions` / `Version history` as tabs | Who sees which section (`participant_type.approve`, `agreement.publish`, `market.manage`, `market.signoff`) | `b2-settings.test.tsx`, `money-policies.test.tsx` (versions, `?version=`), `b5/b6` | Default tab renders policies; tests that look for types/versions set `?tab=`; `?version=` forces the history tab |
| Users: row menu replaces inline buttons | Revoke/Deactivate confirmations, `returnFocusTo={listSelector}` (BUG-028), SoD refusal text | `users-page.test.tsx` lines 99-156 (BUG-028 x3, last-admin refusal), 53-66 | Menu items keep `aria-label`s; update interactions (open menu, then click); keep `listSelector` focus tests |
| Users: filters | List is cursor-paged, API has no filters | `users-page.test.tsx` list test | Client-side only and labelled as "on this page" |
| Invite + assign in one dialog | Two writes, two idempotency keys, step-up not required for tenant invite but required for vendor invite (`endpoint` prop) | `users-page.test.tsx:66,82`, `vendor-console.test.tsx:231` | Sequential; handle partial success explicitly; keep `InviteDialog` default flow for vendor users (no role) |
| Self-deactivate hidden | Server rule UNVERIFIED | `users-page.test.tsx`, `vendor-console.test.tsx:249` (last vendor user refusal) | Needs product decision; keep server check regardless |
| Roles tab master/detail, matrix behind `Compare` | Permission display only | `users-page.test.tsx:176` (matrix rows/columns, role diff) | Keep matrix component unchanged inside the disclosure; `stackOnPhone={false}` |
| Audit: remove KPI cards, filter selects, hash column out of list | Verification call, export row cap, URL filter params, drawer deep link | `audit-page.test.tsx` (126 KPI states, 139 chips, 61/185 filters, 42 actor names BUG-020, 149/160/173 drawer) | URL params unchanged; replace the KPI assertions with the verification-line text; keep `checkDraft` and `filtersFrom` untouched |
| Vendor access: remove KPIs, notice, numbering | Decision rules (region approval, `unapprovableAreas`, countdown), BUG-028 focus return | `vendor-access-page.test.tsx` (162 counts and region, 154 empty states, 140 focus to `#access-open`) | Keep heading ids (`access-open`); rewrite two tests |
| Markets: readiness column | Extra `GET /v1/markets/:id/checklist` per draft | `markets-page.test.tsx:41` (list + link text `Launch checklist of NL`) | Keep aria-labels; mock checklist route in tests |
| Checklist: one missing list, order, drawer inspector | `CHECKLIST_INCOMPLETE` summary links must land on every row (even under a category filter), idempotency of `requestGoLive`, sign-off after step-up | `checklist-page.test.tsx:73,86,100,118,217` (refusal list, banner, BUG-052 inspector from the title, filter reset) | Keep `gate-<item>` ids and `missingItems`; reuse the same list for banner and refusal; add drawer test |
| Integrations: drop KPIs, rename tabs | Counts, `primary-action` per tab, step-up dialogs | `integrations.test.tsx` (KPI testids `kpis`, tab names, `Add connector` primary:461) | Update names and KPI assertions together |
| Vendor: sticky submit, datalists, grouped areas | Provisioning validation (`checkProvisioning`), idempotency key reuse on retry, area -> approver text (BUG-047/048) | `vendor-console.test.tsx:90,130,158,192` | Fields keep ids/labels; datalist is additive; group UI wraps the same checkboxes and `supportScopeLabel` |
| Shared R-01..R-10 | Every consumer of `DataTable`, `Modal`, `Tabs`, `Button` | `data-table.test.tsx`, `modal.test.tsx`, `interactive.test.tsx`, `app-shell.test.tsx`, `form-field.test.tsx`, `display.test.tsx` | Owned by the orchestrator; area A re-runs its suites after each change |
| `NoticeCard` look change | Also used by `features/plans/change-page.tsx` (area B) | none specific | Keep export and props; change look internally; tell area B |
| Visual harness | `[data-testid="card"]` is the first card in `main`, `primary-action`, `app-header`, `app-sidebar` (`testing/visual/README.md`) | `testing/visual/fidelity.test.ts` | Keep a first element with `data-testid="card"` on each page (today the `NoticeCard`/first KPI carries it); keep `primary-action` |

**Other risks.** (1) Stacked tables are not verified in a browser (build not refreshed): complex cells (roles list, buttons) may need `text-left` overrides.
(2) Collapsing groups on phones must not remove content from the DOM, or tests and anchors break. (3) Impact classification (`blocks` vs `reduces`) is a
static annotation of the existing `whenUnset` strings; it must be reviewed with the people who own those rules, not invented. (4) Readiness per market adds requests.
(5) `runs.exception_thresholds` row is new function on an existing route: needs a decision.

## 9. Files expected to touch (all area A)

- `apps/web/src/features/admin/ui.tsx` (`NoticeCard` look, `StatusLine` if built locally, `NumberedHeading` removal from use)
- `apps/web/src/features/admin/form-dialog.tsx` (first focus, touch footer)
- `apps/web/src/features/admin/settings/`: `settings-page.tsx`, `setting-row.tsx`, `setting-dialog.tsx`, `version-dialog.tsx`, `threshold-dialogs.tsx`, `breach-contacts-dialog.tsx`, `change-requests.tsx`, `versions-section.tsx`, `participant-types.tsx`, `agreements.tsx`, `labels.ts`, plus `*.test.tsx` (`settings-page`, `b2`, `b4`, `b5`, `b6`, `money-policies`)
- `apps/web/src/features/admin/users/`: `users-page.tsx`, `users-table.tsx`, `roles-tab.tsx`, `approvals-tab.tsx` (copy only), `invite-dialog.tsx`, `grant-dialog.tsx`, `related-drawer.tsx`, `users-page.test.tsx`
- `apps/web/src/features/admin/audit/`: `audit-page.tsx`, `audit-filters.tsx`, `export-dialog.tsx` (copy), `audit-page.test.tsx`
- `apps/web/src/features/admin/vendor-access/`: `vendor-access-page.tsx`, `decision-dialog.tsx` (copy), `vendor-access-page.test.tsx`
- `apps/web/src/features/admin/vendor/`: `tenants-page.tsx`, `tenant-detail.tsx`, `provision-form.tsx`, `request-session-dialog.tsx`, `sessions-page.tsx`, `vendor-users-page.tsx`, `vendor-console.test.tsx`
- `apps/web/src/features/markets/`: `markets-page.tsx`, `checklist-page.tsx`, `gate-table.tsx`, `gate-inspector.tsx`, `structure-dialogs.tsx`, tests
- `apps/web/src/features/integrations/`: `integrations-page.tsx`, `api-keys-tab.tsx`, `webhooks-tab.tsx`, `connectors-tab.tsx`, `health-tab.tsx`, `ui.tsx`, `integrations.test.tsx`
- `apps/web/src/app/(staff)/settings/**/page.tsx` and `apps/web/src/app/(vendor)/**` only if a page wrapper needs a prop (they are 8-15 line wrappers today)

## 10. Not verified / open questions

- Rebuilt app: everything about `17ca8ba` (stacked tables, nav groups, banners) is read from source, not seen in a browser.
- Whether the server refuses self-deactivation (tenant and vendor users): dialogs were cancelled.
- Whether `GET /v1/audit-events` could carry the actor's display name (needed for A-01) - API out of scope.
- Rendering of integrations key tables, webhook and connector tabs with data (seed has none).
- Settings impact classification (`blocks` / `reduces`) derives from existing strings; no product source reviewed.
- `Export events` is absent for the Tenant admin and present for Compliance (role-based, observed); the proposal keeps this.
- Support-session presets: needs product input.
- Vendor console on phones: strategy says phones are a target; guidelines section 7 says desktop only. Pick one.
- Real tenants may show live markets with a closed checklist differently than the seed (NL: Live with 9 missing).
