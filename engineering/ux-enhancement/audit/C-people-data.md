# Audit C: people-data (people, genealogy, orders, imports, compliance, saved views)

Status: audit only, no application code changed. Author: area C audit agent. Date: 2026-12-01.
Scope: `/people`, `/people/[id]`, `/genealogy`, `/orders`, `/orders/[id]`, `/imports`, `/imports/new`, `/imports/[id]`, `/imports/mappings`, `/imports/migration`, `/imports/migration/[id]`, `/compliance`, `/compliance/snapshots`, `/compliance/snapshots/[id]`, `/compliance/snapshots/[id]/rows`, `/compliance/mappings`, saved views. Code: `apps/web/src/features/{people,genealogy,orders,data,migration,views}/**`.

Severity: P0 blocks a task or risks wrong data/legal exposure; P1 a main task is slowed, blocked on a device class, or a WCAG A/AA failure; P2 clear friction or inconsistency; P3 polish. **No P0 was found.**

---

## 0. Evidence and honesty note

All paths below are under `/tmp/claude-0/-home-user-network-marketing-platform/0917efa7-2fb2-5eb7-a234-0684ca6d4858/scratchpad/qa/` (shortened to `$QA`).

| Kind | What | Where |
|---|---|---|
| LIVE (seed data) | `/people`, every tab of `/people/[id]` (DE-B, DE-K), `/people/[id]/qualification`, `/genealogy` (root, focus P-1 and P-2, as-of date, placement, "view as"), `/orders` (empty), `/compliance` (empty), `/compliance/snapshots` (empty), `/compliance/mappings`, `/imports*`, `/imports/migration` (empty), Enrol dialog, people search and no-match state. Roles: compliance, support, consultant (full runs), admin/analyst/finance/dpo from the baseline reports. | `$QA/shots/c-before/<role>/`, `$QA/shots/c-flow/<role>/`, `$QA/reports/c-before-*.json` |
| LIVE flow (import wizard) | consultant uploads a bad file set (rejected) and a good set (validated), maps 13 codes (draft v1), compliance officer approves v1 (step-up), consultant attaches v1 and tries "Load batch": **refused** with `BREACH_CONTACT_REQUIRED`. | `$QA/shots/c-flow/consultant/01..33*.png`, `$QA/shots/c-flow/compliance/20..23*.png`, scripts `$QA/c/flow-*.mjs` |
| MOCKED | Populated `/people` (25 rows), `/orders` list and inspector (20 rows), `/compliance` overview, `/compliance/snapshots`, snapshot report R1-R5, rows drill-down. The seed has no orders, snapshots or large lists. These screenshots use **fixture JSON injected with Playwright request interception** (shapes from `features/*/types.ts`, values modelled on the test fixtures); no server data. Treat layout, heights and axe counts as real for those components, the numbers as fake. | `$QA/shots/c-mock/compliance/`, fixtures `$QA/c/mocks.mjs` |
| NOT OBSERVED (code only, marked UNVERIFIED below) | `/orders/[id]`, `/imports/migration/[id]` (all steps), exception-queue and product-volumes tabs with data, Set volumes dialog, saved-view dialogs, genealogy trees deeper than 2 levels or wider than 1 child, live keyboard runs (tab order, arrow keys), real figures/rows of a loaded snapshot (load was blocked, see I-1). |

**State I created in the shared E2E database (via the app, as consultant/compliance):** two import batches in market DEMO (draft market), kind overlay: `3d768b59-7933-45e1-981a-eb5975f88af5` (rejected, 5 errors) and `de40c416-66eb-435e-8e91-e9c717d87725` (now `mapped`, mapping v1 attached); mapping version 1 `d514396b-3a36-4515-a9be-7fb5f0a0bbaf` (overlay, approved by the compliance officer). Not loaded; no snapshot exists. No tenant setting was changed. CSVs: `$QA/c/csv/`. Also observed: the genealogy read model went `stale` during the session (other agents' activity), which is why the "tree changed and is being rebuilt" banner appears in some captures.

Baseline numbers measured on the running build (1440x900 / 768x1024 / 390x844): no horizontal overflow on any page of this area, one `h1` everywhere, no console errors. Impeccable `detect --json` on my six feature dirs returned `[]`; the craft-floor bans that exist come from shared components (Banner `border-l-4`, PageHeader `eyebrow`) plus one direct `eyebrow` use (`data/batch-detail.tsx:121`).

---

## 1. Users and what they actually come for

| Role (seed login) | Reaches this area through | Most important task | Information needed first |
|---|---|---|---|
| Support agent (`support@`) | People, Genealogy, Orders | Find one participant, check status/type/positions, enrol, change status or servicer, open a case | Name, status, type, position(s), sponsor, open cases |
| Compliance officer (`compliance@`) | Compliance, People, Genealogy, Orders (no Imports in nav) | See indicator state, approve mappings, create snapshots, check holds/duplicates, drill to rows | What is outdated/failed/awaiting me; the 5 headline figures |
| Commission analyst (`analyst@`) | Compliance, People, Genealogy, Orders | Read-only investigation: why is an order/position/figure what it is | Attribution, purpose, late/conflict flags, sponsor chain |
| Implementation consultant (`consultant@`) | Data imports, Migration | Get a partner export validated, mapped, approved and loaded | Batch state, what blocks the next step, who must act |
| Tenant admin (`admin@`) | Imports, Compliance, People, Orders (People and Orders are the 9th and 10th sidebar item) | Same as consultant plus approving, settings prerequisites | Same |
| Finance approver / DPO | People record (tax, balances, unmask), Migration sign-off | Tax/balance of one payee; sign off a migration | Money tabs, sign-off gate |

The import flow crosses **three sessions and two roles** (consultant maps, someone else approves, consultant loads, compliance creates the snapshot) and **two nav entry points** (`/imports` for the consultant, `/compliance/mappings` for the approver, who has no `/imports` nav item). Nothing in the UI connects the hand-offs (see section 4).

---

## 2. Cross-cutting findings (apply to several pages)

| ID | Finding | Evidence | Impact | Sev |
|---|---|---|---|---|
| X-1 | Tables clip sideways on phones; only 3 tables opt in to `stackOnPhone` (holds, balances, migrations). `/people` is 715 px wide in a 342 px container: Positions, Status, Enrolled are off-screen, Type is cut. `/imports` 841 px, `/compliance/snapshots` 595, `/orders` 651 (mock), `/people/[id]?tab=positions` 705. | `$QA/shots/c-before/compliance/people.mobile.png`; measured `scrollWidth` vs `clientWidth` in `$QA/reports/c-before-*.json`; `components/data-table.tsx:129` | The decisive column is often cut: findings "What to fix" is the last column of the validation-error table (`data/batch-findings.tsx:34`); mapping "Counts as end customer?" select is cut | P1 |
| X-2 | The scroll wrapper of every DataTable is not keyboard focusable (axe `scrollable-region-focusable`). Fires when the region has no focusable child: empty tables, findings table, rows drill-down. | axe: `/orders` mobile, `/compliance/snapshots` mobile, `/imports/3d768b59…` mobile (findings), `/people/[id]/qualification` mobile (live); rows page tablet+mobile (mock). Element: `<div class="relative w-full overflow-x-auto">` `data-table.tsx:129` | WCAG 2.1.1; keyboard users cannot scroll to hidden columns | P1 |
| X-3 | Sub-24 px targets. See section 5 for the exact list. Root causes: breadcrumb links 16 px high (`page-header.tsx:27`), table-cell links 16 px high (mono text links), checkbox/radio `h-4 w-4` (`form-field.tsx:16`), inline "Cases about …" links 20 px. | measured, section 5 | WCAG 2.5.8 | P1 |
| X-4 | On phones the main controls are below the 44 px target of STRATEGY principle 5: inputs 32 px (`INPUT_CLASS h-8`), selects 36 px (`h-9`), buttons `md` 32 px, `sm` 28 px. 21 interactive elements under 44 px on `/orders` at 390, 13 on `/people`, 15 on the mapping editor. | `$QA/reports/c-before-*.json` field `under44` | Mis-taps on filters and row actions | P2 |
| X-5 | "Chrome before content": the object a user came for starts late. First table row at y = 667 (1440x900), 946 (768x1024), **1470 (390x844, 1.7 screens)** on `/orders`; y = 724 on `/genealogy` at 390; record content starts at y = 402 at 390 (tab strip alone is 164 px, 4 rows). | `$QA/c/measure.mjs` output | Principle 1 violated | P1 (orders), P2 (others) |
| X-6 | Duplicated labels: Reference "DE-B" and Name "DE-B" (list, record title, breadcrumb, "Name" fact, "External reference" fact = 5 times); Type "FXDIST (FXDIST)" (list, record summary); "DE-A DE-A" in the genealogy inspector; the same Method/Population/Method version triple on every figure card; the same market/period/mapping/method facts three times on the snapshot page. | screenshots `people.desktop`, `people_<id>.desktop`, `genealogy_root_*`, `$QA/shots/c-mock/compliance/compliance_snapshots_0000…2000.desktop.png`; `people/people-list.tsx:30,32`, `people/format.ts:participantName` | Noise; screen-reader users hear it all | P2 |
| X-7 | Empty states are one sentence at 64 px padding (`states.tsx:7 p-16`) under a still-visible header row and an empty pagination bar; many have no next step for the role that sees them (compliance officer on `/compliance`: "Upload an export to begin" with no action because the action needs `import.manage`). | `compliance_mappings.mobile`, `compliance.mobile`, `imports_migration.desktop`; `data/compliance-overview.tsx:275-278` | Dead ends; ~130 px wasted per empty table | P2 |
| X-8 | Craft-floor bans: `eyebrow` chip with a raw UUID above the h1 on batch detail (`data/batch-detail.tsx:121`, rendered by `page-header.tsx:63-67`); every `Banner` uses a `border-l-4` side stripe (`banner.tsx:26`), 47 `<Banner` uses in this area's feature code, e.g. the permanent "Personal data is refused" banner on `/imports/new`. | screenshots `imports_<id>.desktop` | Strategy section 3 | P2 |
| X-9 | Inspectors are docked columns only at `xl` (1280); below that they stack **after** the list, so a click appears to do nothing. Orders: after clicking an order at 390 the inspector is 2,202 px below the viewport (3,817 px down the page), at 768 it is 2,023 px below; `Link scroll={false}` (`orders/orders-page.tsx:140` and `:228-232`). Genealogy inspector sits under the children list. Guidelines section 7 says inspectors become `Drawer` below lg; they did not. | measured `$QA/c/flow-orders.mjs` (mock): `inspector visible in viewport after click: false` for mobile and tablet, `true` at 1440 | A main task (inspect an order) does not work on phone and tablet | P1 |
| X-10 | Primary next action is not where the user looks: `/imports/new` "Upload and validate" is the last element of the right column (mobile page height 1,954 px); mapping "Save draft" is at y ≈ 1307 of a 1387 px page on phone; the Load blocker appears only inside the confirm dialog. | `c-before/consultant/imports_new.mobile.png`, `…mappings_batch….mobile.png`, `c-flow/consultant/33-batch-loaded.png` | Principle 1 and 6 | P1 |
| X-11 | Sidebar is the server order: for admin People (9th) and Orders (10th) sit under Settings/Markets/Integrations; compliance has People 5th of 15. Client-side grouping is allowed by STRATEGY. | `c-before/admin/people.desktop.png` (baseline) | Frequency/task order | P2 |

---

## 3. Per-page audit and redesign

Conventions: **Problems** have evidence (screenshot name, measured value, file:line), impact and severity. **Redesign** gives hierarchy, disclosure, removed/merged items, microcopy (real strings), 390 px behaviour and states. Proposals never add a control without an existing API route (guidelines 6.4); where a proposal needs an API change it is marked **needs API (out of scope)**.

### 3.1 `/people` (list)

User/task: support/compliance/analyst finds one participant by name or reference, opens the record; support enrols.

Problems
- P-1 (P1) Phone: table clipped; the row link is the 29x16 px reference only; Name/Type/Positions/Status/Enrolled need sideways scroll. `people-list.tsx:24-36`; `people.mobile.png`.
- P-2 (P2) Reference and Name identical ("DE-B" / "DE-B"), Type "FXDIST (FXDIST)", Positions "1 (1 active)", Enrolled "Aug 31, 2026, 10:00 PM" in mono; seven columns where only three differ between rows. `people-list.tsx:27-35`, `people.desktop.png`.
- P-3 (P2) "Status: Active" badge on every row (healthy state repeated, principle 1). `people-list.tsx:34`.
- P-4 (P2) Inconsistent filter model: Market and Type apply on change, search applies on Enter/Search; the 3 controls take 160 px at 390 before the first row (y = 431). `people-list.tsx:89-100`.
- P-5 (P2) Footer pagination bar is always drawn, empty and disabled, with no range text ("0 shown" never set): `people.desktop.png` bottom. No-match state says "No participant matches these filters." with no action. `people-list.tsx:52`.
- P-6 (P3) Header summary explains the table instead of the task: "Participants of your markets: their references, types and positions. Contact details stay masked."

Redesign
- Hierarchy: h1 "People"; summary "Find a participant by name or reference. Contact details stay masked."; primary "Enrol participant" (unchanged, `data-testid="primary-action"`). Search box first and widest; Market and Type selects beside it at md+, behind a "Filters" disclosure (with count) on phones. Keep Enter-to-search and instant selects but label the pair consistently; keep the Search button.
- Columns (md+): **Participant** (name link; reference in mono underneath only when it differs from the name; "Merged" or "Personal data erased" badge inline when applicable), **Type** (name only when `name === code`), **Market**, **Positions** ("1 active", "2 positions, 1 active", "No position"), **Enrolled** (date only: `formatDateIn`, "31 Aug 2026"). Remove the Status column; show a badge only for `merged` (and `pseudonymised_at !== null`, field is already in the response, add it to `ParticipantRow`). Whole row is the link target (needs shared `rowHref`, request S-2).
- 390 px card: line 1 name (semibold, link) + exception badge right; line 2 `DE-B · DE` (mono reference, market); line 3 `FXDIST · 1 active position`; line 4 caption `Enrolled 31 Aug 2026`. Columns that matter: name, reference, type, positions; market merged into line 2; enrolled demoted. 56-64 px cards, full-card tap target.
- States: loading skeleton cards; first use "No participant is enrolled yet." + (support) action "Enrol participant"; no match: "No participant matches “zzz”." + action "Clear search"; hide the pagination bar when there is no previous/next; footer range text "25 shown".

### 3.2 `/people/[id]` (participant record)

User/task: support checks status/type/positions and acts; compliance checks holds/banking; finance reads tax/balances.

Problems
- R-1 (P1) Ten flat tabs: "Overview and identity, Positions, Types history, Customer servicing, Agreements, Cases, Banking, Tax, Holds, Balances" (`participant-record.tsx:27-38`). Desktop one row (44 px); at 390 a 164 px, 4-row block (`measure.mjs`; `people_<id>.mobile.png`). The four money tabs are used by finance/compliance, the rest by support; one list serves nobody.
- R-2 (P2) The same five facts four times: header h1 "DE-B", breadcrumb "DE-B", summary "DE · FXDIST (FXDIST) · enrolled …", then the Overview card repeats Name, External reference, Market, Enrolled, Status (`participant-record.tsx:251-265` vs `:63-74`). The card title "Identity and contact (masked)" holds 10 facts of which 3 are "Not recorded".
- R-3 (P2) Portal access card (5 facts) is always on Overview even when state is "No portal account": three of five rows are "—", "—", "Never", "Not set up" (`portal-access.tsx:139-147`, `people_<id>.desktop.png`).
- R-4 (P2) Header actions are navigation links styled as secondary buttons ("Open in genealogy", "Qualification history") and the only primary, "Start case", exists only for `case.genealogy.create`; a compliance officer sees no primary and no sign of "needs attention" (duplicate review is a chip, active payout hold and cooling-off are invisible unless the Holds/Banking tab is opened).
- R-5 (P2) Empty tabs are large: "Earlier accounts" and "Earlier versions" cards render a header row plus a 64 px-padded "No earlier account." even when there is nothing (`finance-tabs.tsx:99-102, 141-144`); `people_<id>_tab_banking.mobile.png`.
- R-6 (P1, phone) Positions table clipped (Status since cut at "Aug 31,"); Positions tab is the place where "Change status" lives, its Actions column is off-screen. `participant-record.tsx:97-113`; axe `target-size` on the position link 21.6x16.
- R-7 (P2) Cases tab is two links with 20 px height; the tab explains instead of listing counts (`participant-record.tsx:200-220`). axe `target-size` x2.
- R-8 (P3) `SponsorNow` fires one `GET /v1/positions/:id` per position row (N+1, documented shortcut `participant-record.tsx:81`).
- R-9 (P2) No path from a participant to their orders or from a position to attributed orders, although the API supports `buyer_id` and `attributed_position_id` (`apps/api/src/modules/ord/order-list.ts:11-12`).
- R-10 (P2) Enrol dialog is one 19-field modal (3 required, 16 optional): 948 px of form in an 808 px dialog at desktop, 1,482 px at 390 (`flow-people.mjs`; `c-flow/support/40-enrol-dialog.desktop.png`). Errors do work (summary + inline). `people/enrol-dialog.tsx:173-234`.

Redesign
- Header: breadcrumb `People › Ada Lovelace`; h1 = display name, or the reference when no name. Under it one line: `DE-B · Germany · FXDIST · enrolled 31 Aug 2026` (reference shown only if it is not the h1; type name once). State badges only for exceptions: `Merged`, `Duplicate review`, `Personal data erased`, **and, new, `Payout hold` / `Bank account cooling off`** when `payout.hold`/ledger readers are allowed (extra reads of existing GETs; show nothing when healthy). Actions: primary stays `Start case`; secondary `Open in genealogy`; `Qualification history` moves into a "More" menu (`RowMenu`) with "Orders by this buyer" (`/orders?buyer_id=` after the Orders page learns that existing API filter).
- Tabs regrouped to five, **keeping every old id resolvable** (`?tab=tax` and `?tab=balances` are linked from `features/tax` and `features/ledger`):
  1. **Overview**: Identity and contact (facts without the duplicated header facts: Account, Email, Phone, Address) + Portal access collapsed to one line ("No portal account", button "Invite to the portal") that expands to the five facts when the state is not `none`.
  2. **Positions**: Positions owned; "Type history (2)" as a disclosure under it (replaces the Types tab, keeps "Change type").
  3. **Customers** (only when the participant has end-customer servicing or positions that service customers): Servicing and "Customers serviced by these positions". Label: "Servicing".
  4. **Payouts** (only sections the user may read): Banking, Tax, Holds, Balances as four stacked cards with an in-tab section index; "Earlier accounts/versions" as disclosures that are absent when empty.
  5. **Agreements and cases**.
  Legacy ids map client-side: `tax|banking|holds|balances → payouts#section`, `types → positions`, `servicing → customers`, `agreements|cases → history`. The hook `useTabParam` lives in `features/admin/page-states.tsx` (area A), so implement a local resolver in `features/people` rather than editing it.
- 390 px: five tabs wrap to two rows (~84 px, saves 80 px). Positions become cards (position ref + status badge, owned-since, sponsor, button "Change status" 44 px). Facts grid is already 1 column.
- Cases tab: show counts if cheap (`GET /v1/cases?subject_id=` list exists), links 44 px high, text "No open case" otherwise.
- Enrol dialog: keep as Modal (guidelines say sheet on phones) but group optional parts into disclosures that open on demand or on error: "Contact (optional)", "Position and genealogy", "Agreement" (open by default when `acceptance_required`), "Duplicate-check signals". Required three fields + account type always visible. Primary button label unchanged ("Enrol participant").
- Microcopy: `Identity and contact (masked)` → "Identity and contact"; helper "Contact details are masked; use Show contact to reveal." `Not recorded` stays. Portal access state line: "No portal account. Invite to the portal".

### 3.3 `/genealogy`

User/task: find a position; see sponsor chain and direct downline; verify a past date; compliance/support check "view as distributor".

Problems
- G-1 (P1, phone) Four controls (search, tree kind, as-of, known-at) occupy ~350 px at 390; the first tree row is at y = 724 of 844 (`measure.mjs`; `genealogy.mobile.png`). Known-at (bitemporal "recorded") is an expert control shown always. `explorer.tsx:213-234`.
- G-2 (P2) Healthy read-model status is printed as a line ("Read model version 1 is current.", `tree-list.tsx:47`); the stale banner (correct and useful) is 120 px tall at 390.
- G-3 (P1, phone) The inspector stacks under the children list (`explorer.tsx:161-178`): owner, status, parents and "Open participant record" are the first thing a support agent needs and the last thing on the page (page height 1,538 px at 390).
- G-4 (P2) Focus card: blue block with the status badge stretched to a full-width green bar at 390 (flex column, no `self-start`): `explorer.tsx:134-143`; `genealogy_root_cc0fcd14….mobile.png`. Name, reference and "DE-A · DE" repeat the same value.
- G-5 (P2) Row action "Focus" is a 28 px text button at the row's bottom-right (`tree-list.tsx:94`); expand toggle is 24x24 (`tree-list.tsx:72`); the row itself is not the target.
- G-6 (P1, WCAG 1.4.3) `(P-1)` in the breadcrumb is `text-outline` on white = 4.47:1 (axe `color-contrast`, `explorer.tsx:114`); breadcrumb buttons are 18 px high (axe small-target list).
- G-7 (P3, UNVERIFIED visually) Nested levels cost 38 px each at any width (`pl-space-lg` 24 + `ml-3` 12 + 2 border, `tree-list.tsx:97`): at depth 4 the row content has ~190 of 342 px at 390.
- G-8 (P3) Native `mm/dd/yyyy` fields (locale), "Known at (recorded)" label wraps to two lines at xl; the as-of helper "The end of that day, your local time." is correct but shown permanently.

Redesign
- Header: h1 "Genealogy"; summary "Who sponsors whom, now or on a past date."; action "View as distributor" (secondary).
- Controls: row 1 search (full width) + tree kind segmented control. Row 2 a "Dates" disclosure (closed, summary chip "As of 1 Jan 2026" when set, with the existing remove-chip pattern); inside: "As of" and "Known at" with their helpers. Opening the explorer with `?asOf=` expands it. Healthy read model prints nothing; historical read becomes a one-line caption under the chip: "Read from the system of record; subtree counts exist for the current tree only." Stale warning keeps the Banner (shorter text: "The tree changed and is being rebuilt. Counts return in about a minute.").
- Tree rows: whole row is a button "Focus P-2"; the expander is a separate 44 px control on phones; status badge only when not `Active`; "DE-B · P-2 · DE" on one line and "1 direct" as caption; name shown once when `display_name === external_ref`.
- Focused position: replace the blue bar by a flat card (the sc_07 gradient/bar is already flat; remove the bar, keep `data-testid="focus-node"`); status badge `self-start`. Below xl the inspector becomes a **Drawer** opened by a "Position details" button in the focus card (URL `?panel=position`), from xl it stays docked. At 390 the first thing after the controls is the focused card with owner and status.
- Breadcrumbs: on phones collapse middle levels into "…" (already `breadcrumbs_truncated`), targets ≥ 24 px, `text-secondary` for the reference.
- States: empty "No position in this tree at that date." gets action "Clear the date" when `asOf` is set; "view as" empty "No named position below this one for this distributor." unchanged.

### 3.4 `/orders`

User/task: analyst/support/compliance: find orders by buyer, attribution, purpose or date; explain a flag; (product.manage) clear the exception queue and set volumes.

Problems
- O-1 (P1) Content order and height: tabs → 4 KPI cards (all-markets counts) → toolbar (saved views, sort, columns, density, export) → 7-control filter card with its own Apply → table. First row at y = 667 / 946 / **1470** (desktop/tablet/phone). `orders-page.tsx:233-271`; `orders.mobile.png` (empty) and mock `orders.mobile.png`.
- O-2 (P1) Inspector does not work below xl (see X-9): measured 2,202 px (390) and 2,023 px (768) below the viewport after a click.
- O-3 (P2) At 1440 the docked 4/12 column shows "Choose an order to inspect its buyer, attribution, line volumes and events." until a row is chosen, squeezing the table into 8/12: order cell wraps ("Shopify con nector · DE"), dates wrap to 3 lines, rows are 65 px (mock `orders.desktop.png`). `orders-page.tsx:260-269`.
- O-4 (P2) KPI cards are decoration: "Orders 1,284" has no action; "Held in exception queue 3" and "Late items pending 7" are the actionable ones but are not links (Tabs has `count`, unused here); "Purpose missing 41" appears as KPI footer, row badge and a filter option. `orders-page.tsx:110-122`.
- O-5 (P1, WCAG 2.5.8) 21 sub-24 px elements with 20 rows: the "Late orders only" checkbox (16x16) and one 75x16 order link per row; at the 50-row page size that is **51** (50 links + checkbox; extrapolated, the live seed has no orders). `form-field.tsx:16`, `orders-page.tsx:140`.
- O-6 (P1, WCAG 2.1.1) Scrollable region not focusable when empty (axe, live at 390). See X-2.
- O-7 (P2) No way to find an order by number; API filters exist for `buyer_id`, `attributed_position_id`, `period_id` but the UI exposes none of them (`order-list.ts:9-12`). Free-text order search: **needs API (out of scope)**.
- O-8 (P2) Filter requires "Apply filters"; chips appear only after apply; the date inputs are native `mm/dd/yyyy`; "Source system" is a free-text box for a value users cannot know. `orders-page.tsx:246-259`.
- O-9 (P3) `/orders/[id]` (UNVERIFIED visually) is titled "Order" with breadcrumb "Orders › Order" instead of the order number (`order-inspector.tsx:177`); summary repeats the list's boilerplate.
- O-10 (P2) Exception queue (`exceptions-tab.tsx`): columns "Natural key", "Attempts", select "Show: Held / Rejected" for a two-state choice; jargon "Natural key". Volumes tab: its own search form beside a primary button (`volumes-tab.tsx:137-145`). Both UNVERIFIED visually with data.
- O-11 (P3) Money/volume lines in the inspector are fine and exact; "Fixed fact" badge, "Received" block and "Line volumes" are dense but task-relevant (analyst).

Redesign
- Order: header → tabs (`Orders`, `Exception queue 3`, `Product volumes`; count from the summary request lifted to the page) → **one "Needs attention" row** (only non-zero items, each a link: "3 held inbound events: Open the exception queue", "7 late items: Open late transactions" (`/periods/late`, only if `late.manage`), "12 attribution conflicts: Show them" (sets `flag=attribution_conflict`), "41 orders without a purpose: Show them"); at zero: nothing (the 4-card grid goes away: −230 px desktop, −500 px phone). The total count moves to the table caption/footer ("1,284 orders in scope", from `summary.orders`).
- Toolbar: `Saved views` menu (shows the active view name), `Filters (n)` disclosure containing the 7 existing controls and Apply (chips remain visible outside), `Columns`, `Export orders`; Sort stays as a labelled select; Row density hidden on phones.
- Default columns (5): Order (number + "Shopify connector · DE" caption), Buyer, Credited (date + time on 2 lines), Amount, **Flags** (one cell: Late / Purpose missing / Conflict chips; attribution and purpose detail in the inspector). Columns chooser keeps all 14 for power users (saved views keep working, keys unchanged).
- Table full width. Selected order: docked inspector from xl only **when selected** (table shrinks then), **Drawer** below xl (width lg, full-screen on phone) with the same `OrderInspector` inside; opening via `?order=` stays. Row target = whole row (S-2); checkbox 24 px (S-5).
- 390 px card: `#10425` (link) + flag chips; `Grace Hopper · DE-A`; amount right-aligned `157.50 EUR`; caption `Credited 6 Nov 2026 · P-7, referral code`.
- Add UI use of existing filters: `?buyer_id=` (from the participant record) and `?attributed_position_id=` (from the genealogy inspector), shown as chips "Buyer: DE-A ×".
- Exception queue: summary line "Inbound orders and events that could not be recorded yet." Replace the select with a segmented control "Held 3 · Rejected 0"; "Natural key" → "Source reference"; table → cards on phone with the reason first and a 44 px "Retry".
- States: no orders at all "No orders yet. Orders arrive from your connected stores." (+ link "Open integrations" for `integration.read`); no match "No orders match these filters." + action "Clear filters"; KPI error keeps Try again.
- `/orders/[id]`: h1 = the order number (`#10425`), breadcrumb "Orders › #10425", same inspector body.

### 3.5 `/imports` (list)

User/task: consultant/admin see where each batch is and continue it.

Problems
- I-L1 (P1, phone) 841 px table in 342 px; Actions off-screen (`imports.mobile` and baseline); batch cell wraps the title to three lines and breaks the UUID mid-string (`imports-list.tsx:30-33`).
- I-L2 (P2) Column "Rows (participants / orders / lines)" shows "120 / 192 / 209" (opaque), "Order amount (minor units)" "2,610,886" (that is 26,108.86; minor units on a list is not how anyone reads money); two status lines in "Validation" ("0 errors" / "No mapping"). `imports-list.tsx:38-51`.
- I-L3 (P2) No "next step" per batch: Validated → map, Mapped → load, Rejected → see errors; the Actions cell shows "Open mapping" and "View details" for every mappable batch, nothing tells which one matters. `imports-list.tsx:52-60`.
- I-L4 (P3) UUID under every batch name; kind (Overlay/Migration) not shown although the two share the list.

Redesign
- Columns: **Batch** (`DEMO · 2025-01 to 2025-03`, caption `Overlay · uploaded 1 Dec 2026`), **State** (badge), **Next step** (one text link: "Map codes", "Load", "See 5 errors", "View"), **Volume** (`192 orders`, hidden below lg; full counts and control totals on the detail page, money formatted with the market's minor unit and currency). Whole row opens the batch; UUID only on the detail page.
- 390 px card: batch title + badge; caption `Overlay · 192 orders · uploaded 1 Dec 2026`; 44 px next-step button.
- Header: summary "Upload the exports of one market and period, then map, approve and load them." Buttons: `Import mappings` (secondary, renamed from "Mappings"), `Upload export` (primary). State filter stays (select with counts is not available from the API; keep as is).
- Empty: "No imports yet." + body "Upload the participants, orders and payout lines exports of one market to begin." + primary "Upload export"; no-match "No batch is in this state." (existing) with "Show all states".

### 3.6 `/imports/new` (upload)

Problems
- U-1 (P2, **observed**) Stale errors: after a failed empty submit the summary and all red field errors stay after the fields were filled ("Choose the market" under "DEMO", "Choose the participants CSV file" under `participants.csv`). Errors are set only on submit and never cleared on change. `new-import-form.tsx:121-128, 132-137`; `c-flow/consultant/03-new-filled.png`. Screen readers keep `aria-invalid`.
- U-2 (P1) Order and weight: three 150 px drop zones (≈ 460 px) come first, then kind, market, months, then the action at the bottom of the right column; at 390 the page is 1,954 px tall and "Upload and validate" is below everything. The "Required columns" card (3 mono lines) comes after the action although it is needed while choosing files. `new-import-form.tsx:166-206`; `imports_new.mobile.png`.
- U-3 (P2) Permanent info `Banner` "Personal data is refused" (side stripe) above the form: a rule, not a state. `new-import-form.tsx:163-165`.
- U-4 (P3) Kind option text says "Partner exports of a live market", but the Market select offers draft markets for overlay (DEMO accepted by the server: batches `3d768b59…`/`de40c416…` are DEMO, draft). `new-import-form.tsx:97, 187`. Needs a product decision (UNVERIFIED which is intended).
- U-5 (P3) Single-file drop zones only (`file-drop-zone.tsx:51 .slice(0, 1)`); the user has to repeat the choose-file action three times (3 file picks + 3 labels).

Redesign
- Order: (1) Kind (only for `migration.manage`; segmented control, helper under each), (2) Market, First month, Last month in one row at md+, (3) Files: either three compact slots (label, chosen file name or "Choose file", 72 px high; the "Required columns" shown in a `<details>` under each) or one multi-file target that assigns by file name (`participants.csv`, `orders.csv`, `payout_lines.csv`; shared request S-6), (4) action row. On phones the action row is sticky at the bottom (`Upload and validate`, 44 px).
- Replace the banner by one caption under "Export files": "Files with names, contacts, addresses, identity or bank data are rejected. Participant ids must be pseudonymous."
- Clear a field's error when its value changes; clear the summary when all fixed; keep `aria-invalid` accurate.
- Microcopy: page title "Upload exports", summary "Check the three export files of one market and period. Nothing is stored unless they pass." Progress copy is good.

### 3.7 `/imports/[id]` (batch)

Problems
- B-1 (P2) The h1 is preceded by a mono chip with the raw UUID (`eyebrow={batch.id}`, `batch-detail.tsx:121`), a craft-floor ban and noise.
- B-2 (P1) Next step buried: a `validated` batch has no primary action in the header (`batch-detail.tsx:110-116`); the only CTA is the "Open mapping" button inside an info banner in the second column (below the 7-row report on phones, y ≈ 880 of 1,169 at 390). `imports_<id>.mobile.png`.
- B-3 (P2) Validation report is seven stacked FactRows (3 counts + 4 control totals in minor units) plus a "Validation errors 0" row; the one actionable warning ("participant types found: customer, distributor, preferred_customer; confirm in the mapping which are end customers and which can earn (3)") is a small grey bullet under them. `batch-detail.tsx:53-86`.
- B-4 (P1, phone) Rejected batch: the findings table shows "What to fix" (the last column, clipped) and a **Code column that breaks per letter** ("SCHE/MA_M/ISMA/TCH"); three blocks say the same thing (banner "Rejected: nothing was stored", one-row "Validation report", errors table). `batch-findings.tsx:29-35`; `imports_3d768b59….mobile.png`.
- B-5 (P1) The load can be refused for a prerequisite the user cannot see or fix: `BREACH_CONTACT_REQUIRED` "Record at least one breach-notification contact before the first data load." (`apps/api/src/modules/imp/load.ts:142`) appears only as a red banner inside the Load dialog after confirming; the consultant has no Settings access; no link, no hint beforehand. **Observed**: `c-flow/consultant/33-batch-loaded.png`. `batch-detail.tsx:158-167` (ConfirmDialog shows `errorMessage`).
- B-6 (P2) The four-stage process (Upload → Map → Approve → Load) is never drawn; the "Approve" stage is another person's, in another section.

Redesign
- Header: h1 `Import DEMO · 2025-01 to 2025-03` + state badge; **no eyebrow**; the id moves to a small copyable mono caption inside a "Details" disclosure. Summary per state (existing strings stay). One primary action per state: `validated` → "Open mapping" (primary, uses the existing `mappingPath`); `mapped` → "Load batch"; `rejected` → "Upload corrected files"; `loaded` → existing links.
- Under the header a **Stepper** (existing component) with 4 steps: `Upload` done "192 orders, 0 errors" · `Map codes` current/blocked "No approved mapping" · `Approval` "Another user must approve" · `Load`. Derived from batch state plus the approved-mapping lookup `BatchMapping` already makes. At 390 show the current step and "Step 2 of 4", others collapsed.
- Content: **"What to do next"** card first (the Mapping panel content: attach select + buttons, or the "No mapping version is approved yet" explanation with the approver hint "Approved by a user with approval rights who did not save it"). Then "Checks": one line `120 participants · 192 orders · 209 payout lines` and a 2-column `dl` of control totals formatted with the market currency (`26,108.86 GBP`; minor units in the label's `title`), warnings promoted to a list titled "To confirm in the mapping".
- Load dialog: add a plain sentence **before** confirming: "The first load needs a breach-notification contact in Settings. A tenant admin adds it under Settings › Privacy." (link button "Open settings" only for `settings.manage`); map `BREACH_CONTACT_REQUIRED` to the same text if refused.
- Rejected: drop the one-row report; keep the banner; errors as cards on phone with **"What to fix" first**, file/row/column as caption, code as a small mono tag that does not wrap letter by letter (`[overflow-wrap:normal]`). Keep "Upload corrected files" primary.

### 3.8 `/imports/mappings` and `/compliance/mappings`

User/task: consultant maps the batch's partner codes; an approver (compliance/admin) reviews and approves.

Problems
- M-1 (P1) Effort: 13 selects + 3 tab switches + Open mapping + Save draft = **21 interactions** for 3 participant types, 5 purposes, 5 source kinds, 2 kit codes (measured, `flow-map.mjs`). Every select starts at "Not mapped"; the batch's codes (`customer, personal, resale, enrolment, unknown`, `retail_sale, downline_volume, …`) equal the platform vocabulary and could be offered as a one-click match. `data/mapping-form.tsx:144-148, 179-207`.
- M-2 (P1, phone) The table is 655 px in 342 px: the second select ("Counts as end customer?") and sometimes the first ("Not mappe") are cut off (`imports_mappings_batch….mobile.png`); "Save draft" is at the very end (y ≈ 1307). `mapping-form.tsx:39 SELECT_CELL min-w-[11rem]`.
- M-3 (P2) The warning "13 partner codes are not mapped" prints all codes inline in mono and breaks mid-word ("clawbac/k"): `mapping-form.tsx:213-218`; the same information is already in each tab's rows (red codes) and tab counts.
- M-4 (P2) Jargon without help: "Can earn?", "Counts as end customer?", "Partner code", "Rows in batch". The consequence (R1 customer share; who is paid) is not said.
- M-5 (P1) After Save draft nothing says what happens next: no "ask an approver" message for the author unless the author also holds `mapping.approve` (`mapping-editor.tsx:188 ownDraft`), no link back to the batch; the page stays on the last tab with a toast and a panel offering "Save a new version" (version 2) (`c-flow/consultant/15-map-saved-draft.png`). The ApprovalBar at the bottom is shown to a consultant who cannot approve ("Approval by a user with approval rights who did not save it").
- M-6 (P1) Approvers cannot find work: no count, badge, or list anywhere; only path Compliance → "Open reports" → "Import mappings" (3 clicks, `compliance-overview.tsx:265-269`, `snapshots-list.tsx:52`). `/compliance/mappings` is in no nav and has no breadcrumb.
- M-7 (P3) Author/approver shown as "you"/"another user" without `user.manage` (known BUG-029).
- Positive (observed): the approver view is read-only chips and the approval flow is short (Approve → dialog → step-up code → "Version 1 approved.", 3 interactions); the separation-of-duty messaging works.

Redesign
- Header/summary: "Tell the platform what each label in your export means. Saving creates a draft that another person approves." Breadcrumb `Data imports › DEMO · 2025-01 to 2025-03 › Mapping` (or `Compliance › Import mappings` on the compliance route).
- Progress line: `Participant types 0 of 3 · Order purposes 0 of 5 · Payout kinds 0 of 5 · Starter kits ok`, each a tab (count = **remaining** items, warning tone when > 0, "done" when 0) replacing the plain code counts; at 390 the four tabs become a native select "Part of the mapping".
- Add a **"Match identical names"** secondary button above Purposes and Source kinds: fills only the selects where the partner code equals a vocabulary value, leaves the rest "Not mapped", changes nothing until Save draft (client-only, no API). Participant types and starter kits stay deliberate (no auto-fill; they affect who counts as customer/earner). This takes the measured flow from 21 to about 9 interactions.
- Phone: each code is a card: `distributor · 59 rows` then the labelled selects stacked full-width at 44 px ("Can they earn commissions?", "Counts as an end customer?" proposed wording, to be confirmed by the compliance owner; UNVERIFIED legal meaning).
- Unmapped warning: shorter, count only ("13 partner codes are not mapped. Participant types and starter kits must be mapped before the batch can load.") with the codes visible in the rows.
- Sticky save bar (page-level, not the approval bar): "13 of 15 mapped · Save draft". After save: stay on the saved version and show an info `Banner` for everyone who saved it: "Version 1 saved as a draft. Someone with approval rights other than you must approve it, then attach it to the batch." + button "Back to the import batch". Hide the approval bar for users who cannot approve and cannot be told why.
- Approver: a "Mapping versions awaiting approval" row on `/compliance` (section 3.10) linking straight to the draft; breadcrumb on the compliance route.

### 3.9 `/imports/migration` (+ `/[id]`)

Problems (list observed empty; detail UNVERIFIED, code read)
- Mi-1 (P3) h1 "Migrations" and the card title "Migrations" repeat; empty table still draws header and an empty pagination bar (`migrations-list.tsx:128, 136`; `imports_migration.desktop.png`).
- Mi-2 (P2) Action order: primary "New migration" before the prerequisite "Upload migration batch" (secondary). The path is upload → load → start (the empty text says so). `migrations-list.tsx:131-134`.
- Mi-3 (P2, UNVERIFIED visually) Detail: Stepper (5 steps, vertical on phones) + ScopeStrip + KPIs + 8/4 grid where steps 1-2 (upload, apply) are in the **narrow right column** while the stepper reads left to right; a pinned ApprovalBar needs `pb-56 md:pb-28` spacers (`migration-page.tsx:183`, grid `:201-211`).
Redesign: list: one title, "Start a migration" primary shown only when a loaded migration batch exists else "Upload migration batch" primary; empty state with the 3 steps. Detail: show only the **current** step expanded, completed steps as one-line summaries ("Applied 1 Dec 2026, 120 participants"); the sign-off bar stays. Phone: the stepper collapses to "Step 3 of 5: Opening balances".

### 3.10 `/compliance` (overview)

User/task: compliance officer/analyst/exec: "is anything outdated, failed or waiting on me, and what are the five headline numbers?"

Problems
- C-1 (P2) Order: header (Open reports, [Open imports], Create snapshot) → 2 KPI cards with 3-line definition texts → per market: title, info notice banner, data-quality banner, "Indicators not computed" banner, **then** 5 headline cards, trend chart + coverage panel → recent snapshots + data status. Desktop 1,711 px, phone 3,888 px (mock). `compliance-overview.tsx:262-295`; `$QA/shots/c-mock/compliance/compliance.desktop.png`.
- C-2 (P2) Headline cards each carry: report chip, label, value, change line, sparkline (code comment: "decorative"), numerator/denominator box, meter bar, link "Open the rows behind this figure" ×5 (same link text, 18 px high). `compliance-overview.tsx:77-115`.
- C-3 (P2) Three banners stack above the numbers; "Data-quality warnings" count is repeated in the coverage panel; "No snapshot is being computed." as a permanent bullet.
- C-4 (P1, observed live) Empty state for a compliance officer: only "No snapshot yet. Upload an export to begin; once its imports are loaded, create a snapshot." The action exists only for `import.manage` (`compliance-overview.tsx:256, 275-278`) so the role that owns this page has no next step; no mention of who uploads.
- C-5 (P1) No "waiting on you" signal: mapping drafts, outdated/failed snapshots appear inside per-market sections or the data-status panel at the bottom.
- C-6 (P3) Guardrail KPI definition text is the API's long sentence ("Outstanding guardrail decisions of plan versions that are not retired and cover a market in scope.") repeated inside a card.

Redesign
- Hierarchy: h1 "Compliance overview"; summary "Latest indicator figures per market, from its newest snapshot. They describe past periods only."; actions `Open reports`, primary `Create snapshot` (when allowed); drop "Open imports" from the header into the empty state.
- **"Needs attention" row** first (hidden when empty): `1 mapping version awaits approval` (link to the draft, for `mapping.approve`); `Snapshot DE 2024-10 to 2024-12 is outdated: Create a new snapshot`; `Latest NL snapshot failed: The batch has no payout lines for 2025-03`; `3 data-quality notes`; guardrail warnings and overdue cases as two inline chips with counts and links (replaces the two KPI cards; definitions move to a tooltip/popover).
- Market section: title + "Open the full report" link, then the **five headline cards** (report name, figure label, big value, "+3.25 points since 2025-02", link "Rows behind this figure" with an `aria-label` that includes the figure). Remove sparkline, numerator box and meter from the overview (they remain in the report). The info notice becomes a caption under the cards ("Indicator figures describe past periods and are not income projections." keeps the existing legal sentence); data-quality and not-computed banners fold into one disclosure "Data notes (3)". Trend chart and coverage panel move below as a two-column row; "Recent snapshots" only when more than one snapshot exists (the snapshot list has the rest).
- 390 px: needs-attention row, then headline cards one per row (compact), then disclosures.
- Empty state: title "No compliance snapshot yet"; body "A snapshot needs a loaded import for a market: 1 Upload the exports, 2 map and approve the codes, 3 load the batch, 4 create the snapshot."; action by role: `import.manage` → "Upload export"; else text "Ask an implementation consultant or tenant admin to upload the exports." plus (for `mapping.approve`) "Review mappings awaiting approval".

### 3.11 `/compliance/snapshots` (list)

Problems: columns Reports "R1, R2, R3, R4, R5" (identical on every row), Mapping versions, Method version "cpl-method-1.0.0" (identical), Created, Period, Market, State: 7 columns, 595 px at 390 (clipped, empty table not focusable, axe live) `snapshots-list.tsx:28-36`; header has three buttons, one is "Overview" duplicating the breadcrumb (`:53`); empty state is 120 px high with a trailing "0 shown" bar.
Redesign: columns Period (link, whole row) · Market · State · Created; provenance (`Mapping v3 · method 1.0.0 · R1-R5`) as one caption line under Period, so differing rows stand out. Header: remove "Overview"; `Import mappings` secondary; `Create snapshot` primary. 390 px card: `2025-01 to 2025-03` + badge; `Germany (DE) · mapping v3 · created 24 Nov 2026`. Hide the pagination bar when single page; empty state as in 3.10 with the "Create snapshot" action when a loaded batch exists (UNVERIFIED: needs a loaded-batch check; fall back to text).

### 3.12 `/compliance/snapshots/[id]` (report R1-R5)

Problems (mocked, `c-mock/compliance/…2000.desktop|mobile.png`)
- S-1 (P2) The same facts three times: header summary "Method cpl-method-1.0.0 · mapping v3 · 2 loaded batches · created …", ScopeStrip "Market, Period, Mapping, Method", and "Method and inputs" panel (Report, Method version, Mapping versions, Loaded batches, Created). `snapshot-report.tsx:204, 210, 102-124`.
- S-2 (P2) One period of R1 is 2,067 px at 1440 and 3,747 px at 390: warnings banner → tabs → period/compare → "Trend" heading + figure select + chart → "R1 · 2025-03" → breakdown → 5 figure cards. Each card repeats `Population: All orders credited in the month (412)`, `Method: Computed from loaded orders: <key>.`, `Method version cpl-method-1.0.0` (identical text 5×, `snapshot-report.tsx:49-55`) plus the link "Open the rows behind this figure" 227x18 px (axe `target-size` ×5-11).
- S-3 (P1, phone) Five tab names ("R1 Retail-customer share" …) stack as five 30 px rows (150 px) because Tabs wraps (BUG-034); the selected report is hard to see.
- S-4 (P2) Data-quality warnings banner precedes the figures it qualifies; a legal-notice banner repeats on each report.
- S-5 (P3) Title "Snapshot · Germany (DE) · 2025-01 to 2025-03" duplicates the last breadcrumb.

Redesign
- Header: h1 `Germany (DE) · 2025-01 to 2025-03` + state badge; summary "Computed 24 Nov 2026". Remove ScopeStrip. "Method and inputs" becomes one disclosure "Inputs: mapping v3 · method cpl-method-1.0.0 · 2 loaded batches" (docked right at xl, collapsed elsewhere); the not-a-finding sentence stays as a caption under the tabs.
- Warnings: one disclosure "Data-quality notes (3)" under the tabs; `StateBanner` for computing/failed/outdated unchanged.
- Tabs: keep the five names at ≥ md; below md a native select "Report: R1 Retail-customer share" (shared request S-7).
- Figure cards: show Population/Method once per report-period in a "How these figures are computed" disclosure when all figures share the text; per card only value, numerator/denominator and "Rows" link (`aria-label="Rows behind Customer share of net sales"`). Trend chart and "Net sales by buyer" breakdown side by side at xl.
- Keep: exact figures, partial-year badge, R5 population sentence, "View as table", compare mode, no verdict styling.

### 3.13 `/compliance/snapshots/[id]/rows`

Problems: 9-10 column audit grid is 746 px in 310-688 px (axe `scrollable-region-focusable` tablet and phone, mock); 2-column Definition/Method block (~230 px) and a sums banner (110 px desktop, 200 px phone) before the first row; h1 is a 90-character string "R1 Retail-customer share · Customer share of net sales · 2025-01" under a 4-level breadcrumb; breadcrumbs 16 px high. `figure-rows.tsx:186-229`.
Redesign: keep a **dense table** on phones (audit data is wide by nature; cards would be 9 lines × 50 rows): sticky first column, scroll region focusable and labelled ("Numerator rows, scrollable"), visible hint "Scroll sideways for more columns". Merge Definition+Method into one formula strip (`16.61 % = 252,000 ÷ 1,517,950`) and a disclosure "Method and population"; sums result as one line (success caption "Sums match the figure: net sales 1,517,950 minor units"), danger stays a Banner. h1 "Customer share of net sales · 2025-01" (report code as caption). Keep "Export rows (logged)" primary.

### 3.14 Saved views, columns, export (`features/views`)

Problems: `SavedViewsBar` = a "Saved views" menu plus a separate status span ("No saved view yet" / "View: X") (`saved-views.tsx:201-205`), then Sort, Columns, Row density, Export: five controls on one wrapped row (390: three rows). Default view applies silently once (`:155-161`); active state is only the grey text. Menu item labels concatenate state ("Weekly review · default · shared with Support agent"). **Shared with other areas**: `features/views` is imported by `features/cases/registers-page.tsx`, `features/tax/year-end-tab.tsx`, `features/ledger/ledger-tabs.tsx` and `orders` (exports `SavedViewsBar`, `ColumnChooser`, `ListExport`, `csvRowCount`).
Redesign (backward-compatible props): menu button text shows the active view ("View: Weekly review"), no separate status span; an active view appears as a removable chip next to the filter chips; density control becomes optional and is omitted on phones; toolbar goes into the "Filters and view" disclosure at 390. No change to the PUT/POST bodies, `ListName`, `ViewState`.

---

## 4. The import → map → approve → load → snapshot flow, end to end

Observed state machine and hand-offs (`$QA/shots/c-flow/`): 

| # | Who | Where | What happens | Measured/observed problem |
|---|---|---|---|---|
| 1 | consultant | `/imports` → `/imports/new` | upload 3 files, market, 2 months | 9 interactions; stale errors (U-1); page 1,954 px at 390 |
| 2 | consultant | `/imports/<id>` (validated) | read report | next step buried (B-2) |
| 3 | consultant | `/imports/mappings?batch=` | map 13 codes, Save draft | 21 interactions; clipped selects at 390; no next-step message (M-1, M-2, M-5) |
| 4 | **someone else** | **no signal** → Compliance → Open reports → Import mappings | approve v1 | 7 interactions incl. step-up; discoverability (M-6) |
| 5 | consultant | `/imports/<id>` | Attach mapping version, Load batch, confirm | 5 interactions; **refused: breach contact missing, only visible in the dialog** (B-5) |
| 6 | compliance | `/compliance` | create snapshot, read figures | blocked by 5 in this environment, so R1-R5 and rows were mocked |

Total before: **≈ 43 interactions** across three sessions, two roles, two nav areas, with no stepper and no handoff message. Proposed: ≈ 23 (section 6).

Proposed connective tissue (presentation only): the four-step Stepper on the batch page and mapping editor (section 3.7); a role-appropriate next-step message after every state change; "awaiting approval" on `/compliance` and a link in the mapping editor's saved-draft banner; the pre-load prerequisite sentence. Out of scope: notifications (no API), pre-checking the breach contact (consultant cannot read settings).

---

## 5. Accessibility (axe wcag2a/aa/21aa/22aa/best-practice + measured geometry)

Live seed, compliance/consultant, 3 viewports. axe violations in this area are only `scrollable-region-focusable`, `target-size` and one `color-contrast`.

**scrollable-region-focusable** (element: `div.relative.w-full.overflow-x-auto`, `components/data-table.tsx:129`; WCAG 2.1.1)
- `/orders` mobile (empty table, 537 px in 342 px); `/compliance/snapshots` mobile (522/342, empty); `/imports/3d768b59…` mobile (findings table 398/342, no focusable cell); `/people/<id>/qualification` mobile (634/342, area B's page, same component). Baseline also: `/imports` mobile (empty).
- Mock: `/compliance/snapshots/<id>/rows` tablet 746/688 and mobile 746/310.
- Not flagged when rows contain links (e.g. `/people` mobile 683/342 has `focusable: true`), but then columns past the viewport still have no keyboard path to scroll except by tabbing to a link; the real fix is cards (X-1) plus `tabindex="0" role="region" aria-label="<caption>"` on the wrapper (S-1).

**target-size / small targets** (axe node = flagged by axe; "measured" = bounding box under 24 px, stricter)
| Element | Size | Where | axe |
|---|---|---|---|
| `input[type=checkbox]` "Late orders only" | 16x16 | `/orders` all viewports, `form-field.tsx:16 h-4 w-4` | yes (1 live) |
| order-number link `a.font-data-mono-sm.font-bold.text-primary` | 75x16 | `/orders` rows, `orders-page.tsx:140`; 20 in the mock → 21 axe nodes with the checkbox; 50 per page → **51** (extrapolated; the live seed has 0 orders, UNVERIFIED) | yes (mock) |
| position ref link | 21.6x16 | `/people/<id>?tab=positions` | yes |
| "Cases about DE-B", "Cases about position P-2" | 138x20, 189x20 | `?tab=cases`, `participant-record.tsx:211-213` | yes x2 |
| reference link in table | 29x16 (43x16 for longer refs) | `/people` rows (4 live, 25 mock), `people-list.tsx:27` | no (spacing exemption) |
| Breadcrumb links | 40-145 x 16 | every page with breadcrumbs, `page-header.tsx:27` | no |
| "Top level", "DE-A (P-1)" breadcrumb buttons | 76x18, 72x18 | `/genealogy` focus view, `explorer.tsx:104-128` | no |
| "Open participant record" | 141x16 | genealogy inspector, `inspector.tsx:48` | no |
| "Open guardrails" | 101x16 | `/compliance` KPI | no |
| "Open the rows behind this figure" | 227x18 | `/compliance`, snapshot report cards (5-11 axe nodes in mock) | yes (mock) |
| snapshot period link | 130x16 | snapshot list rows | no |

**color-contrast**: `/genealogy?root=<P-2>`: `(P-1)` `text-outline` #737783 on white = 4.47:1 at 12 px (`explorer.tsx:114`); use `text-secondary`.

**Other (code reading, UNVERIFIED by assistive-tech run)**: link text "Open the rows behind this figure" repeats 5-11× on a page (2.4.4 context is an `article`, not a sentence/list item; add `aria-label` naming the figure); `Tabs` panels are `tabIndex=0` (good); `SavedViewsBar` announces via `aria-live` span (keep when merging into the button); Modal/Drawer focus handling is shared and tested; the enrol dialog error summary links to fields (verified live: summary + inline errors present, `aria-describedby` via `FormField`).

Verified OK: one `h1` per page, labelled filter regions, `th scope`, captions, skip link, no overflow-x at 390.

---

## 6. Clicks to complete (before measured or counted from code, vs proposed)

| Task (role) | Before | Proposed |
|---|---|---|
| 1. Find a participant by name and open the record (support) | nav "People" 1 + focus box, type, Search click 1 + click the 29x16 reference link 1 = **3 clicks + typing** | nav 1 + type, Enter + row click 1 = **2 clicks + typing**; whole row/card target |
| 2. Check whether a payee has an active payout hold (compliance) | nav 1, search+Search 1, row link 1, Holds tab 1 = **4** (or 1 via `?tab=holds`) | `Payout hold` badge in the header on arrival = **3** (read from the same GETs the tab uses) |
| 3. Take an export from file to loaded batch (consultant + approver) | measured **≈ 43** interactions: upload 9 (+1 nav), map 21, approve 7, attach+load 5; blocked at load by the missing breach contact (not counted) | ≈ **23**: upload 7 (one multi-file drop), map 9 (Match identical names + 6 participant selects + Save), approve 4 (needs-attention link → Approve → dialog → code), load 3 (batch next-step "Load" → confirm); stepper and next-step messages remove the hand-off guesswork |
| 4. Compare R1 headline with the previous month and open its rows (compliance) | nav Compliance 1 + "Open the rows behind this figure" 1 = **2**; or via Reports: 1 + Open reports + row + tab + link = **5** | **2** (headline first on screen, change line stays); via snapshot page **4** (R-tab select unchanged) |
| 5. Find an order for a buyer and see its attribution (analyst) | not possible by buyer; by date: nav 1, open Filters (always open), set From and To 2 (typing dates), Apply 1, click order 1 = **5**, plus inspector below the fold on phone/tablet | participant record More › "Orders by this buyer" (**3** from search), or Filters disclosure + Apply; inspector visible (Drawer) = **2-3** clicks from the record |

---

## 7. Shared change requests (for the orchestrator; exact behaviour)

| ID | Where | Behaviour wanted | Why | Used by |
|---|---|---|---|---|
| S-1 | `components/data-table.tsx` | Scroll wrapper (`:129`) gets `role="region" aria-label={caption} tabIndex={0}` (focus ring `FOCUS_RING`) when it can scroll, or always when `!stackOnPhone`; when `rows.length === 0 && !loading` do not draw the header row on phones (keep it ≥ md) and omit the empty pagination bar when `!hasPrevious && !hasNext` | X-2, X-7 | all lists |
| S-2 | `data-table.tsx` | (a) `stackOnPhone` default on for tables of ≤ 8 columns; (b) per-column `phone?: 'title' \| 'meta' \| 'hidden'` (first column is the card title, `meta` renders as `label: value`, `hidden` omitted), (c) `rowHref?: (row) => string` making the whole row/card a link via the first-cell link (`after:absolute after:inset-0`) with ≥ 44 px height; (d) `empty` accepts `description?: ReactNode` | X-1, X-3, X-7; /people, /imports, /compliance/snapshots, /orders | A, B, C, D |
| S-3 | `components/page-header.tsx` `Breadcrumbs` | links `inline-flex items-center min-h-6`; add `py-1` | 16 px links on every page (X-3) | all |
| S-4 | `components/states.tsx` | `EmptyState` `plain` variant gets `compact` (py-8) for tables and tabs; keep `p-16` only for page-level empties | X-7 | all |
| S-5 | `components/form-field.tsx` | `CHOICE_CLASS` `h-4 w-4` → `h-6 w-6` (24 px; `accent-primary` scales); below 640 px `INPUT_CLASS`/`SELECT_CLASS`/`Button md` use 44 px (`max-sm:h-11`), `Button sm` `max-sm:h-9`; matches `TOUCH_INPUT_CLASS` | X-3, X-4 | all forms |
| S-6 | `components/file-drop-zone.tsx` | optional `multiple` mode: accepts several files, returns them to `onFiles`; caller assigns by name; per-file status line | U-5 | `/imports/new` only |
| S-7 | `components/tabs.tsx` | optional `collapseBelow="md"`: below md render a labelled native `<select>` with the same ids/counts and the same `onSelect` (keep the tablist for ≥ md) | S-3, R-1, M-progress | record, report, mapping |
| S-8 | `components/kpi-card.tsx` | optional `href` (card or the value becomes a link with 44 px area); in guidelines 8 catalogue but not implemented | O-4 | orders (and others) |
| S-9 | `components/banner.tsx`, `page-header.tsx` | replace `border-l-4` stripe by a full 1 px border + tinted tile; stop rendering `eyebrow` (prop removal is the orchestrator's call; C stops using it) | X-8 | all |
| S-10 | `components/app-shell.tsx` (`sidebarItems`, `:44-47`) | client-side grouping/order of `me.navigation` by key (e.g. work: people, genealogy, orders, cases, periods…; data: imports, compliance; admin: settings…) | X-11 | all roles |
| S-11 | `features/admin/{resource,ui,page-states,form-dialog,format}` (area A) | **no signature change** without notice: C imports `usePagedList`, `tableError`, `MONO`, `NOTE`, `useTabParam`, `LoadFailure`, `FormDialog`, `fromLocalInput`, `isUuid` | coupling | A, C |
| S-12 | Contracts C exports to others | `features/views/*` (cases, tax, ledger), `features/people/{format,ui,url}` (cases, payouts, privacy, portal), `features/orders/format` (periods, plans, qualification, integrations), `features/data/format` (overview) must keep their exports | coupling | B, D, E |

No shared change is needed for: Drawer (exists), RowMenu (exists), Stepper (exists), SegmentedControl (exists), `formatDateIn` (exists).

---

## 8. Risks to business behaviour and tests, per change

Existing unit tests (vitest, `apps/web/src/features/...`):
- people: `people/people.test.tsx` (list+filters in URL, enrol body and validation, record, masked contact, unmask step-up, status/terminate, servicer, cases links, non-UUID ids), `people/finance.test.tsx` (banking, tax, holds, balances, permissions), `people/portal-access.test.tsx`.
- genealogy: `genealogy/explorer.test.tsx` (tree, breadcrumbs, as-of/known-at query, stale banner, search, view-as, UUID guard).
- orders: `orders/orders.test.tsx` (KPIs, table + inspector, retry, volumes, late queue), `orders/refusal-codes.test.ts`; views: `views/views.test.tsx` (default view, save/share/rename/delete, columns, sort, export, ledger views).
- data: `imports-list`, `new-import-form`, `batch-detail`, `mapping-editor`, `mapping-model`, `compliance-overview`, `snapshots-list`, `snapshot-report`, `figure-rows`, `b6-data`, `period-views`, `format` tests; migration: `migration/migration.test.tsx`. Components: `components/{data-table,form-field,interactive,modal,display}.test.tsx`.

| Change | Risk | Tests that cover / must change |
|---|---|---|
| People list columns/card/hide Status | `getByRole('columnheader')`/cell text assertions; hidden Active badge; name-as-link role | `people.test.tsx:79` "lists participants with links and keeps filters in the URL" (update; it asserts the filter chips by name, e.g. `Remove filter: Search: Bea`); keep the Search button, URL keys `q, market, type` |
| Record tab regrouping | **Deep links** `?tab=tax`, `?tab=balances` (tax, ledger features), `?tab=banking/holds` in tests; `data-testid` banking/tax/holds/balances/portal-access/card; permission gating of tabs (`Balances` needs `ledger.read`) | `people.test.tsx:173-363`, `finance.test.tsx` (all tab tests use `?tab=`); add tests for legacy-id resolution and section visibility by permission; unit tests are the only guard for cross-area links |
| New header badges (hold, cooling-off) | Extra GETs (`/payees/:id/holds`, `/bank-details`) for users without those permissions → 403/404 noise; must be permission-gated and silent on failure | new tests; `finance.test.tsx` hold fixtures reusable |
| Portal access collapse | invite idempotency key and polling behaviour must not change | `portal-access.test.tsx` (all 5) |
| Genealogy drawer/inspector, collapsed dates | URL contract `?root&kind&asOf&knownAt&viewer`; `treeQueryOf` unchanged; focus management of Drawer | `explorer.test.tsx` (100% of these); add `?panel=` test |
| Orders: remove KPI grid, Flags merge, Drawer, new filters | `data-testid="kpis"` and `inspector` used by tests; KPI footer text "Purpose missing"; saved views store column keys (14 keys must remain valid); `LIST_PARAMS` default-view logic | `orders.test.tsx:74,97,290`, `views.test.tsx:67-197`; keep `COLUMN_OPTIONS` keys and `viewParams()` mapping; new `buyer_id`/`attributed_position_id` params must also be allowed in saved-view `filters` (API validates through `order-list.ts`; no API change, UNVERIFIED that saved views accept them) |
| Imports list next-step column | Business rule `MAPPABLE` states; money formatting must stay exact (minor units, `minorToDecimal`) | `imports-list.test.tsx` (2), `format.test.ts` |
| Upload form reorder, error clearing | Idempotency key reset logic (`setIdempotencyKey(null)` on change); server-error mapping | `new-import-form.test.tsx` (5), keep field ids `import-*` |
| Batch detail stepper, load pre-text | `ConfirmDialog` consequence strings are asserted; do not alter API call order; `BREACH_CONTACT_REQUIRED` mapping | `batch-detail.test.tsx:51,76` |
| Mapping: "Match identical names", sticky save, copy | Must not auto-fill participant types or kit codes (business meaning); `toMappings`/`unmappedCodes` untouched; If-Match header stays | `mapping-editor.test.tsx`, `mapping-model.test.ts`; add tests for match-names |
| Approver "awaiting approval" on `/compliance` | New GET `/v1/import-mappings` per overview load for `mapping.approve` holders (already used by the editor); separation-of-duty copy | `compliance-overview.test.tsx` fixtures need the extra route (the `fetchRoutes` mock throws on unknown requests) |
| Overview/report figure cards | Exact figures, "Partial year, not publishable", no verdict wording (X-01/X-02 must-not-implement list); `getByRole('article', name)` queries; trend/compare | `snapshot-report.test.tsx` (11), `compliance-overview.test.tsx`, `figure-rows.test.tsx` |
| Migration detail collapsing | Sign-off gates, SoD messages | `migration.test.tsx` (≈ 15) |
| S-1, S-2 DataTable | Every list in the app; `columnheader` roles on phone; sticky column | `data-table.test.tsx`, plus each feature test; run the full web suite |
| S-5 checkbox size | Pure CSS; visual diffs in forms | `form-field.test.tsx` |

Business behaviour that must not change: permission checks (`can(...)`, `readOnly`), idempotency keys, step-up retry, audit-logged exports, masked contact, SoD (author ≠ approver), forbidden-content rules (no projections/leaderboards/verdict badges), tenant market scoping, "no control without an API route".

---

## 9. Implementation order and files expected to touch (area C only)

1. Quick wins (no markup contract change): batch-detail eyebrow removal, upload error clearing, people-list/participantName de-duplication, FocusCard badge `self-start`, `text-secondary` for breadcrumb ref, Cases links height. Files: `data/batch-detail.tsx`, `data/new-import-form.tsx`, `people/people-list.tsx`, `people/format.ts`, `genealogy/explorer.tsx`.
2. Orders (largest effect): `orders/orders-page.tsx`, `orders/order-inspector.tsx`, `orders/exceptions-tab.tsx`, `orders/volumes-tab.tsx`, `views/list-tools.tsx`, `views/saved-views.tsx`.
3. Import wizard: `data/imports-list.tsx`, `data/batch-detail.tsx`, `data/batch-mapping.tsx`, `data/batch-findings.tsx`, `data/mapping-form.tsx`, `data/mapping-editor.tsx`, `data/new-import-form.tsx`, `data/ui.tsx`.
4. Compliance: `data/compliance-overview.tsx`, `data/compliance-kpis.tsx`, `data/snapshots-list.tsx`, `data/snapshot-report.tsx`, `data/figure-rows.tsx`, `data/report-breakdowns.tsx`, `data/period-views.tsx`.
5. People/genealogy: `people/participant-record.tsx`, `people/finance-tabs.tsx`, `people/portal-access.tsx`, `people/enrol-dialog.tsx`, `people/ui.tsx`, `people/url.ts`, `people/types.ts`, `genealogy/{explorer,tree-list,inspector,downline-view}.tsx`.
6. Migration: `migration/migrations-list.tsx`, `migration/migration-page.tsx`.
7. Tests updated alongside each step (never skipped); routes under `src/app/(staff)/**` need no change (all ids/paths preserved).

Gates per STRATEGY section 5: `pnpm exec vitest run apps/web/src/features/{people,genealogy,orders,data,migration,views}` and `pnpm exec tsc -p apps/web --noEmit`, Impeccable detect, fresh screenshots at three viewports for every changed page, plus re-run of `$QA/c/cap.mjs` and `$QA/c/mcap.mjs` (the mocked populated runs) for before/after.

---

## 10. UNVERIFIED list (not observed on this build)

- Real R1-R5 figures and drill-down rows (load blocked; layout from fixtures).
- `/orders/[id]`, exception-queue and product-volumes with data, Set volumes dialog, saved-view dialogs, export dialog.
- `/imports/migration/[id]` at any step.
- Genealogy with more than 2 levels or more than 1 child per level; nesting width cost is computed, not seen.
- Keyboard-only runs (tab order, arrow keys in tabs/segmented control, focus return after dialogs) were not executed; accessibility statements beyond axe and geometry are from code.
- The 51-target count on `/orders` is extrapolated (20 mock rows = 21 nodes; page size 50). `/cases` was not in my area.
- Whether overlay uploads should be limited to live markets (U-4); legal wording of "counts as end customer" (M-4).
- Role views for analyst/admin/finance/dpo were taken from baseline captures (`$QA/shots/before/<role>/`) and permissions (`/v1/me`), not re-captured except compliance, support, consultant.
