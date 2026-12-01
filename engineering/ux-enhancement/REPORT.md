# UI/UX enhancement: report

Scope: the whole web app (`apps/web`: staff application, operations console, member portal, sign-in and public pages).
Presentation and information architecture only: no change to routes, API calls, permissions, business rules or the
database. Branch `claude/peaceful-hypatia-af094c`. Strategy and rules: `STRATEGY.md`. Per-area audits (with evidence
images): `audit/`. Component catalogue and tokens: `apps/web/DESIGN.md`.

## 1. How it was done

1. **Baseline measured**, not assumed: 11 roles x every page the server offers x 3 viewports (1440x900, 768x1024,
   390x844) = 228 captures with axe-core 4.10 (WCAG 2.0/2.1/2.2 A and AA plus best practices), plus the Impeccable
   detector over the source.
2. **Five specialist audits** (settings/admin/vendor, money and operations, people/data/orders, cases/privacy/sign-in,
   member portal), each exercising the real flows against the running app and writing problems, proposed structure,
   microcopy, clicks-to-complete and risks.
3. **Shared design system first** (one owner), then **five implementations in isolated worktrees** with disjoint file
   ownership, merged one at a time with the full web suite after each merge.
4. **Final verification** on a production build of the merged branch: the same 228 captures, the detector, typecheck,
   unit tests, plus checks added during QA (unresolved icon glyphs).

Skills used: Impeccable (context, craft floor, operate-mode guidance, detector, audit lens) and the redesign-existing-
projects checklist. The two image-generation skills (web and mobile) produce concept images, not code, and this
environment has no image-generation tool, so they could not run; real before/after screenshots replace them.

## 2. Findings that drove the work

The product was already mechanically clean (2 detector findings, no horizontal overflow, no console errors). The real
problems were structure, density and phones:

| Finding | Evidence (baseline) |
|---|---|
| Sidebar: one flat list of up to 16 items, Settings and Audit above People and Orders | compliance role |
| Settings: 29 equal cards, 31 of 31 unset, no index or filter; 5,975 px desktop, **10,455 px on a phone** | `/settings` |
| Tables clipped sideways on phones (`/people` 715 px in a 342 px container) | `/people`, `/imports`, others |
| 23 scrollable regions not keyboard focusable (WCAG 2.1.1); 51 targets under 24 px (2.5.8); 147 low-contrast nodes (1.4.3) | axe |
| Pages open with chrome before the task: `/periods` actionable row at 995 px desktop, 2,392 px phone; `/orders` first row 1,470 px on a phone | measured |
| Same fact printed 4-5 times, repeated chips per row, labels duplicated as their own value (`DE-B / DE-B`, `FXDIST (FXDIST)`) | `/people`, `/periods` |
| Sign-in fields 32 px with 13 px text on phones; "Step 2 / 2" with no step 1; the public privacy form asked for a "company sign-in name"; no recovery wording that is true | auth |
| Portal: 4 MB icon font (about 21 s on a 1.6 Mbit/s link), no loading or error screens, pages over the 150 KB budget | portal |
| Craft-floor bans: eyebrow chip above h1 (12+ call sites), one-sided accent bars, nested cards, KPI-card rows used as labels | detector, code |

## 3. Design-system and architecture changes (`src/components`, `src/lib`, `src/styles`)

- **Navigation**: sidebar grouped by task (Commissions, Money, People and orders, Compliance, Administration) with
  labels at full width and in the phone menu, rules in the icon rail; short navigations stay flat. Pure helper
  `lib/nav-groups` (server still decides which pages exist). Distinct icon for late transactions.
- **DataTable**: stacks as labelled cards below 640 px by default (first column is the card title, blank cells hidden,
  `phone: 'hide' | 'footer'` columns), whole-row links (`rowHref`), focusable named region when it scrolls, 24 px link
  targets, richer empty states.
- **New**: `Disclosure`, `SectionIndex`, `StatusLine`, `KpiStrip`/`KpiStat`, `InspectorPanel`/`InspectorLayout` (docked from
  xl, drawer below), `useMediaQuery`, `readRemembered`/`remember` (last market or calendar), root `error.tsx` and
  `global-error.tsx`.
- **Extended**: `Tabs` (phone select, attention count), `FiltersBar` (collapse on phones), `Stepper` line variant,
  `Select` groups, `ApprovalBar` (compact, summary), `PageHeader` (`meta`, chip after the title), `RowMenu`
  (destructive/disabled, 44 px trigger), `FileDropZone` (multiple), `KpiCard` (link), `Modal` (first field focused),
  `EmptyState` (icon, explanation), `LoadingState` (plain), `useResource.refresh` (reload without flashing).
- **Touch and accessibility defaults**: 44 px inputs and primary buttons with 16 px text on phones, 24 px choice controls,
  `Banner`/`ErrorSummary` with a full tinted border instead of a one-sided bar, selection colour, anchor offset under the
  fixed header, balanced headings, tabular numerals.
- **Icon font**: 4.0 MB to about 214 KB (247 icons, variable axes kept) via `apps/web/scripts/subset-icons.py`; a unit test
  fails if source uses an icon the subset lacks; fixed box and no flex shrinking so a missing glyph can never push
  layout. QA caught and fixed two regressions of this change (CSS order made icons 24 px; flex shrinking clipped
  chevrons) and a bad assumption (the package types omit legacy aliases such as `expand_more`).

## 4. Pages and components improved

Every page of the app was changed; highlights per area (details in `audit/*.md` and the commits):

- **Settings, users, audit, vendor access, markets, integrations, vendor console**: status line ("28 not set, 9 block
  work") with a filter, search, section index, compact rows, groups collapsed on phones, tabs for participant types /
  agreements / version history, one change dialog per setting showing the current value; users with filters, row menu and
  a Compare-roles matrix kept as a grid; audit log with a verification line and usable filters; checklist progress with
  a missing-first list; new row for `runs.exception_thresholds` (all 31 keys now have a row).
- **Periods, run review, plans, payouts, ledger, tax, guardrails, qualification, overview, late queue**: status band with
  the next action first, calendar memory, Needs attention / Upcoming / History, run details in a disclosure, blocking
  exceptions inline before commit, plan "Before you submit" gate list, rule search and pass index, decision band first
  on payout batches, per-market overview cards. All commit and approval safeguards unchanged.
- **People, genealogy, orders, imports, compliance reports**: participant-first rows and whole-row links, 10 record tabs
  to 5 (old `?tab=` links resolve), orders "needs attention" row, filters in a disclosure and a merged Flags cell,
  inspectors as drawers on phones, import wizard with next-step column, errors that clear as fields are fixed, prerequisites
  stated before the confirm dialog.
- **Cases, privacy, sign-in, first run**: live summary and filtering figures, status sentence per viewer, decision
  actions in the header with a recap and a focused reason field, privacy progress line and one next step, public form
  that names the recipient and gives a receipt, 44 px sign-in with show/hide password, first-run path with next-step text.
- **Member portal**: latest net as the one large number with a payout line, "Needs your attention" (max 3), statement
  as a labelled tappable list with the net shown once, localised loading and error screens, spinner on slow navigation,
  focus handling, whole-row switches, language applies on selection, contrast and 44 px targets.

## 5. Measured results (baseline build vs the final production build, same data)

| Check | Before | After |
|---|---|---|
| axe nodes, 228 captures (11 roles x 3 viewports) | color-contrast 147, target-size 51, scrollable-region-focusable 23 | **0** |
| Horizontal overflow (390/768/1440), console errors | 0 / 0 | 0 / 0 |
| Detector findings (`apps/web/src`) | 2 | **0** |
| Unresolved icon text (new check, all captures) | n/a | 0 (after the two fixes above) |
| `/settings` admin, phone / desktop | 10,455 / 5,975 px | **1,108 / 3,218 px** |
| `/settings` compliance, phone | 5,894 px | 1,024 px |
| `/periods` first target row, desktop / phone (mock data) | 995 / 2,392 px | 590 / 849 px |
| `/orders` first row, phone | 1,470 px | 690 px |
| `/cases` first queue row, phone | 1,256 px | 674 px |
| `/people/[id]` phone height | 1,522 px | 903 px |
| Plan version page height, desktop / phone (mock) | 3,583 / 5,595 px | 1,659 / 2,228 px |
| Pinned approval bar, phone | 181 px | 113 px (85 px on case detail) |
| Icon font | 4.0 MB | about 214 KB |
| Web unit tests (apps/web) | 904 pass, 8 fail (912) | **1,083 pass, 4 fail (1,087)** |

Tests: about 175 net tests added (912 to 1,087 in apps/web), none deleted or skipped; four date-dependent tests were repaired in the test
fixtures only. `tsc -p apps/web` is clean. Keyboard passes (focus order, Escape, focus return, menus, drawers,
decision dialog, MFA) were run in a real browser by each area: 12 + 28 + 34 checks in areas C, B and A, plus the D and E
flow runs listed in the commits.

## 6. Issues found during QA and fixed

Icon size cascade (24 px icons everywhere after the font change), icons clipped by flex shrinking at 390 px, legacy
icon aliases missing from the subset, stale checkboxes at 20 px and 16 px targets, unlabelled landmark, skipped
heading level, stale-error summaries on forms, a repainted whole case page on every reload, dev-server origin
(`allowedDevOrigins`) and a generated AGENTS.md.

## 7. Remaining limitations (honest list)

- **Four web tests still fail**: SC-12 tax (2), SC-13 exports, SC-31 saved-views export. They assert `expect.any(Blob)`
  and fail identically on the untouched baseline under Node 22 here (the repo targets Node 26); not verified on Node 26.
- **Dense states are mock data** (route-mocked GETs) where the seed has none: orders, snapshots, plans, batches, statements,
  portal pages. Real data was available only for empty and low-volume states. Screens labelled `mock` in `audit/`.
- **Audit log on phones is taller** (4,532 px to about 7,900 px for 50 events) because its table now stacks as cards
  instead of clipping; a lower default page size on phones would help.
- **Portal bundle budget (150 KB) is still exceeded** (about 171-191 KB gzip per page; the baseline was 169-205 KB).
- **Not verified**: real devices (safe areas, on-screen keyboard, touch), a screen reader, Firebase sign-in UI, real
  German review (91 strings in `de-strings-for-review.md`), step-up flows with a stale window, the public
  `site/` pages (out of scope).
- **Needs a product or API decision** (recorded, not changed): audit actor names for readers without `user.manage`,
  an in-portal contact path, password and authenticator recovery for active users, invite-plus-role in one dialog,
  hiding Deactivate on your own row, payout-hold badges in the participant header.
- **Shared change requests not built**: `ErrorSummary` focus mode, `KpiStrip` props, `PageHeader` filters slot,
  controlled `FileDropZone`, 44 px `Disclosure` summary from 640 px, horizontal safe-area helper, sticky action bar.
- `pnpm typecheck` (tsc -b) still reports six TS2742 errors in `apps/api` test-support files; they predate this work.

## 8. Test access (added on request)

`apps/api/src/scripts/seed-test-access.ts` (`pnpm --filter @nmp/api seed:test-access`) gives every seeded access level
one password and one shared authenticator secret: 2 vendor operators, 14 staff roles in each of 2 tenants, 3 portal
members. It refuses anything but a local `nmp_dev`/`nmp_e2e` database. All 33 sign-ins were verified through the API,
with the second factor, and the 11 staff/vendor sessions again in the browser captures. See `../TEST_ACCESS.md`.

## 9. Before and after

`screenshots/01..08`: navigation, people (desktop and phone), settings (phone and desktop), periods, cases, orders and
the portal home (mock data). Per-area before/after sets and evidence are under `audit/*-evidence/`.
