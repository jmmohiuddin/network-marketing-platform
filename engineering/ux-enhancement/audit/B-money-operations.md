# Audit B: money operations (periods, runs, plans, payouts, ledger, tax, guardrails, qualification, overview)

Status: audit only, no application code was changed. Author: area-B audit agent. Date of measurement: 2026-12-01.
Binding inputs read first: `STRATEGY.md`, `AGENT_HARNESS.md`, all shared components, `DESIGN_IMPLEMENTATION_GUIDELINES.md` 6-8.

## 0. How to read this document

### 0.1 Evidence tags (nothing below is claimed without one)

| Tag | Meaning |
|---|---|
| **[R]** | Observed on the REAL database through the running web build (`:3100`). The seed is nearly empty: no plan, no batch, no ledger entry, no run exists, so real pages show only empty states, the periods table and committed periods without runs. |
| **[M]** | Observed in the REAL web build, with `/v1` GET responses replaced by fixtures (Playwright route interception; shapes copied from `features/*/types.ts`). It is real component geometry and behaviour with INVENTED data. Fixture ids are `00000000-...`, so a short id prints as `00000000` in [M] shots: that is a fixture artefact, not a finding. POST/PUT/PATCH/DELETE were never mocked and never sent. |
| **[C]** | Read from source at HEAD (`file:line`). |
| **[A]** | Measured by axe-core 4.10 (`wcag2a, wcag2aa, wcag21aa, wcag22aa, best-practice`) or by DOM geometry (`getBoundingClientRect`). |
| **[T]** | Read from a unit test. |
| **UNVERIFIED** | Not observed in a browser. |

### 0.2 Baseline versus HEAD (important)

The web build on `:3100` is the BASELINE. After it was built, the orchestrator committed `17ca8ba` (shared foundation). Every
screenshot and axe number below is therefore baseline. For shared-component behaviour I read HEAD source and mark each finding
that HEAD already addresses as **[HEAD-fixed, UNVERIFIED in browser]**. Landed in `17ca8ba` (do not re-request):
`DataTable` stacks rows as cards below 640 px by default (first column is the card title, no label) and its scroll box becomes a
named, focusable `role=region` when it overflows (`components/data-table.tsx:76-96,150-152`); `DataTable.empty` takes `description`
and `icon`; `Banner`/`ErrorSummary` lost the one-sided stripe; `PageHeader` `eyebrow` now renders after the h1; sidebar is
grouped (`lib/nav-groups.ts`: Commissions = periods, late, plans, guardrails; Money = payouts, reconciliation, ledger, tax).

### 0.3 Evidence files and tools

Screenshots: `engineering/ux-enhancement/audit/B-evidence/B-*.png` (names are quoted in brackets below, e.g. `[B-periods-real-nl.desktop]`).
Re-run kit: `engineering/ux-enhancement/audit/B-tools/` (`mock.mjs` fixtures + route interception, `shot.mjs`, `measure.mjs`,
`axe-mock.mjs`, `flow-*.mjs`). They read sessions from the QA dir and drive `:3100`.

Roles used: finance@, payout@, planadmin@, analyst@, compliance@, executive@ (permissions read from `GET /v1/me`). Facts that shape
every page: finance has `run.review`+`run.commit` but NOT `run.execute`; the analyst has `run.execute`+`run.review`+`late.manage`
but cannot commit; planadmin/executive/compliance see `/periods` read-only (no action at all); payout has `payout.prepare`, finance has `payout.approve`.

---

## 1. Executive summary

The money area is mechanically sound (one h1 per page, no horizontal page scroll at 390 px, focus is trapped and restored in
dialogs and drawers, validation errors are associated and announced; all [M]/[A]). Its weaknesses are the same as the baseline
document says, but sharper here because these are the "decide" pages:

1. **Work is buried under status.** Distance from page top to the thing the user came for, at 1440 / 390 wide [A, mock data]:
   periods actionable row 995 / 2,392 px; review first table 525 / 1,184; plan version first rule 819 / 1,597; payout batch
   decision facts 190 / 1,642 (with 12 rows; about 6,000 with a real 50-row page); reconciliation exceptions 1,121 / 3,739.
2. **One fact is printed in 3 to 6 places.** Target period state 5x on `/periods`; order sync 4x; plan validation 6x on a version;
   plan gates 3x on the change page, with contradictory labels.
3. **Decision-critical items hide behind tabs.** Blocking exceptions (must be acknowledged to commit) sit on the 3rd tab of the run
   review; the tab badge counts all 4 exceptions, not the 2 that block; "Commit run" is enabled regardless.
4. **KPI cards where there is no number**: caps page (`Ordered`, `Breakage`, `No cap yet`), ledger (`Append-only`), four zero cards on a
   first-use payouts page.
5. **Phones**: periods 4,902 px tall, plan version 5,595 px; pinned approval bar takes 181 px (21 % of the screen) on a plan
   version; `Diagnose` on the late queue changes nothing the user can see.
6. Accessibility: **one class causes all 147 contrast nodes** (`opacity-60` in `StateTimeline`); the focusable-scroll-region
   failures are `DataTable`'s scroller (HEAD-fixed); target size and one `text-outline` use remain.

Redesign direction (all within STRATEGY.md): every page opens with one **status-and-next-action band** (not cards), tabs and
disclosure hold reference detail, repeated chips become one sentence, tables become labelled cards on phones, the primary
decision (commit, approve, schedule, override) sits next to the evidence it needs.

---

## 2. Cross-cutting findings (IDs are referenced by the per-page sections)

| ID | Sev | Finding | Evidence | Impact |
|---|---|---|---|---|
| X1 | P1 | Pages open with state chrome before work (offsets in section 1, item 1). | [A] `measure.mjs`; [B-periods-analyst.desktop], [B-version-draft.mobile] | 1 to 3 extra screens before the first decision control on phones; users learn to scroll blindly. |
| X2 | P1 | Same fact repeated: periods target state x5 (`period-panels.tsx:31-65` StateTimeline, `:74-80` KPI + badge, `:81-90` KPI detail, row badge `periods-page.tsx:214`, `:121-130` Diagnostics badge); sync x4 (KPI, Readiness detail, row chip, Diagnostics blocker); plan validation x6 (`version-page.tsx:97` "n checks open", `:173` banner, `:112` KPI, `rules-tab.tsx:218` line, `:221` banner, inline `:185`, GovernanceBar gate); change-page gates x3 (`change-page.tsx:318,321`, `governance.tsx:233`). | [M] [B-periods-analyst.desktop], [B-version-draft.desktop], [B-change.desktop] | Users cannot tell which copy is authoritative; screen height wasted. |
| X3 | P1 | KPI cards used as labels or zeros: `caps-page.tsx:190-191` ("Precedence: Ordered", "Residue: Breakage" are static strings), `ledger-page.tsx:97-98` ("Entries: Append-only"), `batches-page.tsx:85-91` (four 0 cards on first use [R]). | [R] [B-real-payouts.desktop]; [M] [B-caps.desktop] | Looks like data, is not; first use reads as "something is wrong". |
| X4 | P2 | Pinned `ApprovalBar` is 181 px (21 % of 844) on a plan version at 390, 105 px at 768, 65 px at 1440 because the 7-gate list lives inside it. Pages hand-tune bottom padding (`review-page.tsx:148` `pb-24`, `version-page.tsx:152` `pb-56 md:pb-28`). | [A] `vp.mjs`; [B-version-bar.mobile] | Covers content; phone users lose a fifth of the screen on every scroll position. |
| X5 | P2 | `Tabs` wrap to 2 to 3 rows on phones (review 7 tabs, version 6, tax 5) (`tabs.tsx:52` `flex-wrap`). | [M] [B-version-draft.mobile], [R] tax mobile baseline | Tab strip is 120 px tall and reads as a list, not a switch. |
| X6 | P2 | Hex fragments are used as names: `Payout batch ${shortId(id)}` h1 (`batch-page.tsx:283`), breadcrumb `Run ${shortId}` (`review-page.tsx:151`), `Instruction ${shortId}`, close-dialog links "Open the case 3f9a1c2b" (`close-dialog.tsx:53`). | [C] | Users identify batches by market and period, not by 8 hex characters. |
| X7 | P2 | First-use empty states are one bold sentence ("No payout batch yet.", "No plan yet. Create one to start a first version."). HEAD's `DataTable.empty.description` is not used by any money feature yet. | [R] [B-real-payouts.desktop], [B-real-plans.mobile] | No explanation and no next step (principle 6). |
| X8 | P2 | One failure paints three surfaces on `/payouts`: section ErrorState card + four KPI cards "Could not be loaded: retry above" + table error with a second "Try again". | [M] [B-payouts-error.desktop] | Three retry buttons for one request. |
| X9 | P2 | Market/calendar default is the first returned, which is the draft market AT with no data: `/periods` opens on "AT monthly", `/tax` and `/ledger` open on "Austria (AT)" (`tax-page.tsx:70-76`, `ledger-page.tsx:139-148`). | [R] [B-real-periods-at.desktop], [B-real-tax.desktop], [B-real-ledger.desktop] | Finance lands on an empty market and must switch every visit. |
| X10 | P2 | Primary content set in 11 px: cap and pool plain-language rendering (`caps-page.tsx:82,219` `font-caption text-[11px]`); lifecycle labels `period-panels.tsx:40,50,53`; chips. | [C] | Below the 12 px floor for the sentence that explains a cap. |
| X11 | P2 | Link targets in table cells are 16 px high (inline `a`): 12 axe `target-size` nodes on a batch page, `3` link 8.5 x 16 px in the periods table, "Open the run review" 16 px. | [A] `axe-mock.mjs` | WCAG 2.5.8; mis-taps on phones. |
| X12 | P3 | Duplicated labels: `NL monthly (NL)` tab labels (`periods-page.tsx:194`), plans h1 "Plans" + card h2 "Plans" (`plans-list.tsx:145,149` -> `data/ui.tsx:62`), "Version 3" as eyebrow, breadcrumb and badge. | [R]/[M] | Noise (principle 3). |
| X13 | P1 baseline | Tables clipped sideways at 390 px with the action column off-screen (`/compliance/guardrails`: Outcome, Status and Inspect not visible; `/periods/late`; `/plans`); scrollers not keyboard focusable. | [R] [B-real-guardrails.mobile], [B-real-late.mobile], [B-real-plans.mobile]; [A] | **[HEAD-fixed, UNVERIFIED in browser]** by default stacking + focusable region. Re-verify after the next build. |

---

## 3. `/periods`: periods and runs (heavy page)

**Users and task.** Analyst: find the period that is due, calculate it, open the review. Finance approver: open the calculated run
and commit it. Compliance, executive, plan admin (no run actions): see where each calendar stands. Information needed: *which
period needs action now, what it is waiting for, what blocks it, who did what*. Files: `features/periods/periods-page.tsx` (247 lines),
`period-panels.tsx` (164), `format.ts`.

### 3.1 Problems

| ID | Sev | Problem | Evidence | Impact |
|---|---|---|---|---|
| PER1 | P1 | Actionable rows are buried. The list is newest-first and calendars generate periods ahead (`apps/api .../market-routes.ts:45` `periods_ahead` 1..120). The real NL calendar shows 12 future "Open / Before cut-off / No plan version" rows before the first past period. With data, the target row is at 995 px (1440) and 2,392 px (390). | [R] [B-periods-real-nl.desktop]; [M] [B-periods-analyst.desktop], [B-periods-analyst.mobile]; [A] `measure.mjs` | The user scans 12 to 120 rows of "nothing to do" to find the one row with a button. |
| PER2 | P1 | The calendar switch (`periods-page.tsx:194` `Tabs`) sits below the lifecycle strip, KPI cards and header it controls; default calendar is `calendars[0]` (AT, draft). | [R] [B-real-periods-at.desktop]; [C] `:61-62,92` | NL analyst: 1 extra click every visit; the controls above silently change. |
| PER3 | P1 | State of the target period printed 5 times (see X2). Lifecycle strip alone is 7 cards; at 390 it is 4 rows. | [M] | Redundant; the page "feels" heavy though it has one fact to tell. |
| PER4 | P2 | `StateTimeline` fades future steps with `opacity-60` (`period-panels.tsx:48`): text drops to #939aac on #f9fbff = **2.71:1** (needs 4.5:1). | [A] `axe.mjs`; see 7.1 | Fails WCAG 1.4.3 on every `/periods` view. |
| PER5 | P2 | Repeated chips: "Before cut-off" and "No plan version" on each of the 12 rows (24 chips). Root cause is one fact: the calendar has no plan (`calendar.plan === null`, which the page already says in the eyebrow `periods-page.tsx:179`). | [R] [B-periods-real-nl.desktop] | A single condition rendered per row hides real per-row blockers. |
| PER6 | P2 | Phone: 4,902 px; every row is a 5-line card ("Period - cut-off / State / Gross / Actions"), future rows print `Gross (EUR) —` and an `Actions` label with nothing after it. HEAD drops the first label; the empty `Actions` label still prints (`STACK_CELL`, `data-table.tsx:57`). | [M] [B-periods-analyst.mobile]; [C] | Long page; labels without values. |
| PER7 | P2 | Run diagnostics (run id, hash, orders count) and Blockers live at 1,725 px (1440) / 4,444 px (390): below the table. A reviewer who needs "who prepared this and from which inputs" must scroll past every period. | [A] | Reference detail is correctly secondary, but its placement is by DOM order, not by need. |
| PER8 | P2 | "Calculate <period>" is offered while order sync is Behind (`canCalculate` only excludes structural blockers, `format.ts:87`; test `periods.test.tsx:95-122` expects the server to refuse). The page's own summary says "once its order sync is healthy". Business rule stays; the page should say it next to the button. | [M] [B-periods-sync.desktop] | User clicks, gets a red banner "The calculation was refused". |
| PER9 | P3 | Primary label is long: "Calculate Nov 1, 2026 – Nov 30, 2026" (`periods-page.tsx:139`). | [M] | Wraps on phones. |
| PER10 | P3 | Three entry points to the same review: header "Open review", row "Open review" (x10 on committed/closed rows) and Diagnostics link (`period-panels.tsx:145`, 16 px high). | [M] | Visual repetition: ten identical grey buttons. |
| PER11 | P3 | Below lg the late-pending count is plain text (`periods-page.tsx:210`), the link only exists at lg+. | [M] [B-periods-analyst.tablet] | Tablet users cannot jump to the queue from a row. |
| PER12 | P3 | `eyebrow` carries a warning ("No plan uses this calendar") or the plan name. HEAD renders it after the h1 as a blue mono chip. | [C] | A condition is shown as a decoration. |

### 3.2 Proposed structure (desktop, then 390)

```
PageHeader   h1 "Periods and runs"                         [Late items 3] [primary: Open review | Calculate Nov 2026]
filters      Calendar:  ( NL monthly | DE monthly | AT monthly )   SegmentedControl, remembers last choice
status band  one surface (not cards), the TARGET period only
tabs         Needs attention 2 | Upcoming 12 | History 9
table        only the active tab's rows; Upcoming collapsed to one sentence + "Show periods"
details      Disclosure "Run details" (closed)
```

**Status band** (new `StatusBand` built from existing tokens; no new colours): left, period name + `StatusBadge`; one sentence; right,
the primary action. Under it a `dl` with up to four facts (Order sync, Gross, Late items, Blockers) in one surface (2 x 2 at 390).
It replaces the 7-step strip, the 4 KPI cards and the Diagnostics blockers list. The lifecycle becomes one line of text
("Open > Cut-off > Calculated > Committed > Paid > Closed" with the current step bold; at 390 "Step 4 of 6 - Calculated").
`StateTimeline`'s `aria-current="step"` list and region name "Lifecycle" are kept (tests, see 9).

Band copy (real strings):

| State | Heading | Sentence | Action |
|---|---|---|---|
| Open, before cut-off | `Nov 2026 is open` | `Orders are still arriving. Cut-off is Dec 1, 12:00 AM GMT+1.` | none |
| Ready | `Nov 2026 is ready to calculate` | `Cut-off passed Dec 1, 12:00 AM GMT+1. Order sync is healthy (Shopify EU, last sync Dec 1, 6:00 AM).` | `Calculate Nov 2026` |
| Sync behind | `Nov 2026 cannot be trusted yet` | `Order sync is behind for Shopify EU (last successful sync Nov 29, 8:00 AM). Calculating now may be refused.` | `Calculate Nov 2026` (unchanged behaviour) |
| Calculating | `Calculating Nov 2026` | run progress text (`run.progress`) | none |
| Calculated | `Nov 2026 is calculated` | `Alex Analyst finished the run on Dec 1, 7:30 AM. A second person commits it.` | `Open review` |
| Committed / Paid | `Nov 2026 is committed` / `... is paid` | `Committed Dec 3. Corrections go through a restatement.` | `Open review` |
| No plan | Banner (warning) `No plan covers this calendar` | `Periods of NL monthly cannot be calculated until a plan version is in force.` | `Open plans` (needs `plan.read`) |

**Tabs and rows.** Partition the already-loaded response on the client: *Needs attention* = past cut-off and not closed;
*Upcoming* = `cut_off_passed === false`; *History* = closed. Counts are "on this page" (server paging unchanged; label
`12 on this page` if `meta.next_cursor` is set, UNVERIFIED against a tenant with more than 50 pending periods; the existing shortcut at
`periods-page.tsx:89` has the same limit). Columns: `Period` (name, cut-off beneath), `State`, `Gross (EUR)`, `Late items` (link), actions. Removed:
`Latest run` column (finish time moves under the badge), `Blockers` column (only a per-row chip when it differs from the
calendar-level cause). "Open review" appears as a button only in *Needs attention*; elsewhere the period name is the link and
Replay / Request restatement / Close period stay in `RowMenu` (labels unchanged).
Upcoming default view: `12 upcoming periods. The next cut-off is Jan 1, 2027, 12:00 AM GMT+1.` + `Show periods`.

**Details.** `Disclosure` "Run details" (closed): `Run 3f9a1c2b`, `Acme Core v3`, `Prepared by`, `Inputs known at`, `Orders · events`,
`Inputs hash` (mono, selectable). Blockers other than the calendar-level cause appear in the band sentence, not in a second list.

**At 390 px.** Header: title, full-width Calendar control (SegmentedControl up to 3, `Select` beyond), full-width primary button
(44 px). Band stacked: heading, sentence, button; facts 2 x 2. Tabs: three segments. Rows: 2-line cards, `Nov 2026  [Calculated]` /
`12,845.60 EUR · 3 late` plus action; no empty labels. Target: about 1,300 px page (UNVERIFIED estimate, 10 rows x 72 px + 450 px band) versus 4,902.

**States.** Loading: `LoadingState "Loading periods and runs"` (unchanged) with band skeleton. No calendar: title `No calendar yet`,
description `Periods appear once a market has a calendar. A tenant admin adds calendars in Markets.`, action `Open markets` (only if allowed).
Empty tab: `No finished period yet` / `Committed, paid and closed periods are listed here.` Error: `LoadFailure` (unchanged).
Read-only roles (planadmin, executive, compliance): band shows status, no action; do not render an empty action area.

**Role differences kept.** `write()` gating, `can('late.manage')` link, `can('run.review')` link, `can('period.close')`, `restatement.request` unchanged.

---

## 4. `/periods/[id]/runs/[runId]/review`: run review and commit

**Users.** Finance approver (commit), analyst (request commit), compliance (review). Task: decide whether this run can be committed.
Needs: gross against previous period, blocking exceptions, adjustments, withheld, who prepared it.

### 4.1 Problems

| ID | Sev | Problem | Evidence | Impact |
|---|---|---|---|---|
| REV1 | P1 | Blocking exceptions are on tab 3. Default tab is Variance (`useTabParam(tabs)`, `review-page.tsx:91-100`). The Exceptions badge counts all (4), not blocking (2). The approval bar enables "Commit run" with "0 of 2 acknowledged" visible nowhere outside that tab; the user learns after clicking (ErrorSummary in the dialog). Only the sync exception is duplicated as a page banner (`:168`). | [M] [B-review-finance.desktop], [B-review-exceptions.desktop], [B-commit-dialog-errors.desktop] | The gate that exists for safety is discovered late. |
| REV2 | P2 | Five KPI cards before the tabs; first table at 525 px (1440) / 1,184 px (390). The commit dialog then repeats the same five as tiles (`commit-dialog.tsx:92-101`). | [A]; [M] [B-commit-dialog.desktop] | Same numbers three times. |
| REV3 | P2 | Duplicate surfaces: Adjustments KPI + tab; Withheld KPI + tab; sync banner + exception row. | [C] `:173-199` | |
| REV4 | P2 | Dialog is 620 px high on desktop; at 390 its body scrolls (716 px content in 630 px) behind a footer. | [M] `flow-review.mjs` | Fine technically; heavy for a confirm. |
| REV5 | P3 | Header carries "Export lines CSV" and "Re-run", actions that belong to the Lines tab and to a run menu. Breadcrumb ends in `Run ${shortId}` (hex). | [M] [B-review-finance.desktop] | |
| REV6 | P2 | 7 tabs wrap to 3 rows at 390. | [M] [B-review-finance.mobile] | |

Verified good (keep): focus moves to the ErrorSummary on a refused submit, then Tab visits its links then fields; Escape closes; the
button names amount and object ("Commit run 12,845.60 EUR"); preparer sees "Request commit" and a reason instead of Commit ([M] `flow-review.mjs`, [T] `review.test.tsx:118-143,167`).

### 4.2 Proposed

```
PageHeader   h1 "Run review"   [Calculated]    meta: Nov 1 – Nov 30, 2026 · Acme Core v3 · prepared by Alex Analyst · Dec 1, 7:30 AM
             breadcrumbs unchanged; last crumb "Review" (run id as mono meta, not a crumb)
decision     one surface "Before you commit": totals strip (Gross +943.40 vs previous · Payees 187 · Lines 412 · Adjustments 62.40 · Withheld 963.00)
             + "2 blocking exceptions need your acknowledgement" with the 2 checkboxes inline; information items collapsed ("2 more, no action")
tabs         Exceptions 2 (blocking tone) | Variance | Top movers 20 | Lines | What changed | Adjustments 9 | Withholding
bar          "0 of 2 blocking exceptions acknowledged"   [Commit run 12,845.60 EUR]   (button stays enabled; server decides)
```

- Default tab: Exceptions when `blocking > 0`, else Variance. URL `?tab=` still wins.
- Drop the sync banner when `sync_stale` is in the list; keep its text in the exception row and add the sentence the banner had ("or re-run once the sync recovers") as helper under that row.
- Commit dialog: replace the 5-tile grid with one line `Commit 12,845.60 EUR to 187 payees (412 lines, 963.00 EUR withheld).` Keep the "You did not prepare or request this run" statement, the acknowledgement checkboxes (shared state with the page), the lock paragraph, the amount button, step-up. Dialog height about 480 px (UNVERIFIED estimate).
- Move `Export lines CSV` to the Lines tab toolbar; `Re-run` into a `RowMenu` "More" in the header.
- 390 px: totals strip 2 columns; tabs become a labelled select (shared change S6); bar = status line + 44 px button.
- States unchanged: running Banner, failed Banner, superseded, committed Banner with journal link.

---

## 5. Plans: list, version (dense configuration), caps, change workflow, simulation

### 5.1 `/plans` (list)

Users: plan admin (find the draft), compliance (find what awaits them), finance (find what to schedule).

| ID | Sev | Problem | Evidence |
|---|---|---|---|
| PL1 | P2 | h1 "Plans" is repeated by the card's h2 "Plans" (card inside the page chrome). | [R] [B-real-plans.mobile]; `plans-list.tsx:145,149` -> `data/ui.tsx:57-64` |
| PL2 | P2 | No "needs me" signal: Being authored shows a state chip, not who it waits for. Calendars joined as one string. | [C] `plans-list.tsx:93-118` |
| PL3 | P2 | First use: one bold sentence, no explanation. | [R] |

Proposal: drop the duplicate heading (the `TableSection` keeps controls only); columns `Plan` (name link, markets beneath), `In force` (`Version 2 since Sep 30`), `In progress` (`Version 3 · Draft` with chip), `Next step` (sentence from the version state: `Waiting for compliance approval` when in review, `Ready to schedule` when approved, `Draft` otherwise; gate counts are not in the list payload). Mobile: stacked cards (HEAD default). Empty: title `No plan yet`, description `A plan holds the rules that turn orders into commissions. Create one, add rules, simulate it, then submit it for review.`, action `New plan` (needs `plan.edit`), otherwise `Ask a plan administrator to create the first plan.`

### 5.2 `/plans/[id]/versions/[v]` (the dense page)

Users: plan admin (edit rules, fix validation, simulate, submit), compliance (review, approve), finance (schedule). Task per role differs;
the page serves all three through one ApprovalBar.

| ID | Sev | Problem | Evidence | Impact |
|---|---|---|---|---|
| VER1 | P1 | Length and entry point. 22 rules (fixture) make the page 3,583 px (1440) / 5,595 px (390); first rule at 819 / 1,597 px. | [M] [B-version-draft.desktop], [B-version-draft.mobile]; [A] | A plan admin editing one rule scrolls 1 to 2 screens first, 4 to 6 on a phone. |
| VER2 | P1 | Validation state printed 6 times (see X2). | [M] | |
| VER3 | P2 | Draft-fields form (Crediting event, Placement width, Save) is permanently open above the fold although it is set once (`version-page.tsx:43-78,170`). | [M] | Takes about 120 px on every visit. |
| VER4 | P2 | Rule row 78 px median at 1440 and 118 px at 390 (22 rows measured, `rowh.mjs`): key + kind label, `Edit`, red `Delete` x22, then an "In plain language:" box that repeats its prefix on every row (`rules-tab.tsx:160-194`; destructive tinted Delete `:177`). No search, no pass index, no collapse; 10 pass groups in engine order. | [M] [B-version-draft.desktop] | Dense, visually loud (22 red buttons), hard to scan. |
| VER5 | P2 | Four KPI cards mix unrelated things: rule count, goldens 4/5, guardrail decisions, simulated total (`version-page.tsx:103-121`). The simulated total belongs to Simulations. | [M] | |
| VER6 | P2 | ApprovalBar 181 px at 390 (gates list inside). | [A] [B-version-bar.mobile] | X4 |
| VER7 | P2 | Rule editor: Parameters is a raw JSON textarea by design (`rules-tab.tsx:82-85` "shortcut"); kind select lists 28 kinds in engine order (`format.ts` KIND_LABELS), no grouping; Calendar and Ordinal always shown; Save is at the end of the form, off-screen at 390. | [M] [B-rule-drawer-errors2.desktop] | Dense; fine for experts, intimidating otherwise. |
| VER8 | P3 | `eyebrow="Version 3"` + breadcrumb "Version 3" + state badge. | [M] | |
| VER9 | P3 | Governance bar says "Draft created by another user": the version carries ids only. | [C] `governance.tsx:193`; DATA LIMIT (API) | Not fixable in the web layer. |

Verified good: Add rule drawer: focus goes in, invalid save focuses the ErrorSummary, each invalid field has `aria-describedby`, Escape returns focus to "Add rule", ArrowRight on tabs selects and updates `?tab=` ([M] `flow-rule.mjs`).

**Proposed structure**

```
breadcrumbs  Plans > Acme Core > Version 3
PageHeader   h1 "Acme Core"  [Draft]   meta: Version 3 · NL · NL monthly
             summary (dynamic): "4 checks open before this version can be submitted."  | "All checks pass. Submit it for review."
             actions: [Caps and pools] [Change workflow] [Run simulation (primary)]
band         "Before you submit" (one surface): the 7 gates as one list, each with its count and a link to the tab that fixes it
             Disclosure "Draft fields" -  Effective from · Crediting event [edit] · Placement width [edit] · Engine   (open only if crediting event is missing)
tabs         Rules 22 | Transitions 2 | Guardrails 1 open | Golden datasets 4/5 | Simulations 1 | Compare
rules tab    toolbar: [Find a rule] [All passes v] [Add rule]  +  section index (pass names with counts and error marks)
             Disclosure per pass: "Pass 4 · Bonuses · 5 rules · 1 error"  (open when it has errors or <= 8 rules in total; else closed)
bar          Draft created by another user · Nov 20   |  4 checks open (disclosure)   |  [Submit for review]
```

- One list for gates, with these rows (strings are the existing `GATE_LABELS` plus counts): `Rules valid · 2 errors`, `Golden datasets pass · 1 of 5 fails`,
  `Guardrail decisions resolved · 1 open`, `Extension rules covered · leg_balance has no golden case`, `Crediting event chosen`,
  `Simulated in this form`, `Transitions declared`. It replaces the Facts badge, the warning banner, the three KPI cards and the
  gate row in the bar; the bar keeps only `4 checks open`.
- Rule row (design target about 56 px at 1440, about 80 px at 390): `unilevel` mono + `Percent by level` + `Extension`/calendar chips (kept), the rendering sentence as the row's
  text (the "In plain language:" prefix is removed), `Edit` and a `RowMenu` "More actions for unilevel" holding `Delete rule` (aria-labels
  kept: `Edit rule unilevel`, `Delete rule unilevel`). Inline validation text stays under its rule.
- Pass index: sticky left column at xl (240 px), chip row at md, `Select "Jump to pass"` at 390.
- Rule drawer: groups `Rule` (key, kind grouped as Measures / Ranks and state / Bonuses / Limits / Genealogy), `Parameters`
  (JSON textarea, helper `Amounts are minor units in strings.`, button `Format JSON`: client-side only), `Advanced` Disclosure
  (Reversal policy, Calendar, Ordinal). Sticky footer `Cancel` / `Save rule`.
- Move "Simulated payout total" and its delta into the Simulations tab header.
- 390 px: header = title + badge, meta, three full-width buttons collapse to primary + `RowMenu` "More"; gates become a closed Disclosure
  with `4 checks open`; ApprovalBar <= 88 px (S5). Target first rule at about 700 px (UNVERIFIED estimate).

### 5.3 `/plans/[id]/versions/[v]/caps`

| ID | Sev | Problem | Evidence |
|---|---|---|---|
| CAP1 | P2 | 4 KPI cards, three of them static strings (`Ordered`, `Breakage`, `No cap yet`, `caps-page.tsx:187-192`). | [M] [B-caps.desktop]; [C] |
| CAP2 | P2 | The sentence that says what a cap does is 11 px (`:82,219`). | [C] |
| CAP3 | P3 | Four buttons per cap row (Up, Down, Edit, Delete); Preview column is an empty box until a simulation runs. | [M] |

Proposal: remove the four cards (summary text: `2 caps apply top to bottom, then 1 pool.`); rendering at 14 px as the row's primary line, cap key and method chip as secondary;
`Delete` into the row menu; Preview panel stays at lg+, below at md with `Disclosure "Preview"`. Business logic (chained If-Match writes) untouched [T] `simulation.test.tsx:125,148`.

### 5.4 `/plans/[id]/versions/[v]/change`

| ID | Sev | Problem | Evidence |
|---|---|---|---|
| CHG1 | P1 | The same gates appear three times, with different words: stage cards (`changeSteps`, `change-page.tsx:64-93`), the checklist (`:107-133`) and the bar. In the fixture, stage 2 reads `Simulation: blocked, 1 golden dataset fails` while the checklist's row "Simulation of this exact version" says `OK`. | [M] [B-change.desktop] |
| CHG2 | P2 | Layout order: Stepper, Checklist, Filings (9 columns), Transitions card (a link to a tab that already exists), Notice, Approvals; 2,952 px at 390. | [M] |
| CHG3 | P2 | Filings table: Required, Required by, Status, Reference, Date, Evidence, Recorded, History, Actions. | [C] `:161-196` |

Proposal: one **"Stages"** list built from `governance.items` (7 rows) with the 6 stage names as group headings, so each gate has one label and one state; show the Stepper as a one-line
progress text ("Step 3 of 6 · Compliance review"). Filings table keeps the columns on desktop; below md each market is a card
with `Status`, `Reference · Date`, `Evidence`, and `History` in a Disclosure. Notice and Approvals merge into one card "Notice and approvals".
Transitions card collapses to one line + link. `names` (`RefusalNames`) and the schedule/approve dialogs are untouched.

### 5.5 `/plans/[id]/versions/[v]/simulations/[simId]`

Users: plan admin, analyst. Problems are mild: staff-only Banner + warnings + guardrail Banner + 4 KPIs + 5 tabs (P3); "By bonus" column prints every rule as one caption-size string (`simulation-page.tsx:62`, P3).
Proposal: keep Banner (required by BR-HON-01: "Simulated"); fold the 4 KPI cards into the shared strip (S1); `By bonus` cell shows the 3 largest changes + `+5 more` Disclosure. No behaviour change.

---

## 6. Payouts, reconciliation, ledger, tax, guardrails, qualification, overview, late queue

### 6.1 `/payouts` (batch list)

Users: payout officer (prepare, submit), finance (approve), compliance (read). Needed: what awaits me, what failed.

| ID | Sev | Problem | Evidence |
|---|---|---|---|
| PAY1 | P2 | First use shows four zero cards then a bare "No payout batch yet." | [R] [B-real-payouts.desktop] |
| PAY2 | P2 | "Awaiting approval" is not surfaced: it is a register row; the "Open batch total" card is not a link. | [M] [B-payouts-list.mobile] |
| PAY3 | P2 | Phone: 7 label lines per batch (about 270 px each); KPIs stack 4 x 85 px first. (HEAD changes the title/label; unverified.) | [M] |
| PAY4 | P3 | Provider adapter text uses `text-outline` (#737783 on white = 4.47:1) at `batches-page.tsx:51`. | [A] |
| PAY5 | P2 | One failure, three error surfaces (X8). | [M] [B-payouts-error.desktop] |

Proposal: header `Payout batches`, primary `Prepare batch` (payout.prepare). Under it a **needs-you line** built from the same queries:
`1 batch awaits approval: NL · Oct 2026 · 10,423.10 EUR` + `Review batch`, `6 failed instructions` + `Open reconciliation`.
KPI strip (S1) only when at least one batch exists; first use: `EmptyState icon="payments"` title `No payout batch yet`, description
`Commit a period, then prepare a batch for a market and provider. A second person approves it before anything is sent.`, action `Prepare batch` / (no permission) `Ask a payout officer to prepare the first batch.`
Register columns: `Batch` (`NL · Oct 2026`, id as mono secondary), `Provider`, `Net amount`, `Payees`, `Status` (+ one-line sign-off beneath), and the batch is the link (remove the `Inspect` column).
Errors: one `Banner` with `Try again`; KPI values `—` without per-card text. Prepare dialog: preselect market and provider when exactly one option exists.

### 6.2 `/payouts/[batchId]`

| ID | Sev | Problem | Evidence |
|---|---|---|---|
| BAT1 | P1 | Decision facts (total, included/excluded, providers, SoD) are in a right-hand inspector that falls BELOW the payee list on phones: at 1,642 px with 12 rows (about 120 px per stacked row; 50 rows per page by default, `apps/api lib/pagination.ts:8`, so about 6,000 px). | [M] [A] [B-batch-reviewed.mobile] |
| BAT2 | P2 | SoD note is an amber box with a one-sided accent bar (`batch-page.tsx:90`, Impeccable finding `side-tab`), and the same message again in the approval bar. | [C]; detector |
| BAT3 | P2 | Default tab is Included (up to 176 payees); Exclusions and holds (11), the part an approver must judge, is tab 2. | [M] [B-batch-reviewed.desktop] |
| BAT4 | P3 | h1 is `Payout batch 3f9a1c2b` (X6). Payee links 16 px high. | [A] |

Proposal: h1 `NL payout · Oct 2026` with `Awaiting approval` badge, meta `Batch 3f9a1c2b · Acme Bank SEPA (bank file CSV)`.
Decision band first: `10,423.10 EUR to 176 payees · 11 excluded` + `Prepared by Pat Payout, Nov 20 · Submitted Nov 20`; a `Why 11 payees are excluded` link selects the
Exclusions tab. Tabs: `Exclusions and holds 11` first while the batch is draft or reviewed, `Included 176` first afterwards. Remove the amber box: the
bar already says `You prepared or submitted this batch, so someone else must approve it.` (keep one place). Docked inspector becomes a plain `dl` inside the band (provider, period, prepared, submitted, approved, instruction counts).
390 px: band, tabs (select), stacked rows, bar with `Approve 10,423.10 EUR`. Approve dialog unchanged (it already follows sc_02-modal) [T] `payouts.test.tsx:245-281`.

### 6.3 `/payouts/reconciliation`

| ID | Sev | Problem | Evidence |
|---|---|---|---|
| REC1 | P1 | Exceptions (2 open: the work) are under the instruction list, at 1,121 px (1440) / 3,739 px (390). | [M] [A] [B-recon.mobile] |
| REC2 | P2 | A KPI strip per provider (`reconciliation-page.tsx:46-60`): with 3 providers 12 cards before any row. | [C] |
| REC3 | P2 | State chips are about 20 px tall (`:74`); baseline report counted 12 small targets on this page. | [R] reports; [C] |

Proposal: tabs `Exceptions 2` (default when open > 0) | `Instructions`; providers in one `Table`-like summary (Provider, In transit, Settled, Returned, Open exceptions) instead of repeated strips; state filter as `SegmentedControl`
(All / Pending / ... is 7 options, so `Select "State"` at 390); `Import result file` stays primary. Empty: `No payout provider is recorded yet.` -> description `Record a payout provider in Integrations before reconciling payouts.`

### 6.4 `/ledger`

| ID | Sev | Problem | Evidence |
|---|---|---|---|
| LED1 | P2 | Balance banner + 5 KPI cards + 5 tabs before the journal; banner includes the static label "Entries · Append-only". Journal toolbar has six controls above the table (Saved views, "No saved view yet" text, Sort, Columns, Export CSV, Period, Origin). | [R] [B-real-ledger.desktop]; [C] `ledger-page.tsx:73-104,176-182` |
| LED2 | P2 | Opens on AT (draft market) (X9). | [R] |

Proposal: summary line in the header `Balanced · debits 0.00 EUR = credits 0.00 EUR · 0 journal entries` (error tone and a Banner only when not balanced); five finance figures as one strip (S1); delete the static label;
toolbar: Period + Origin filters visible, `Sort`, `Columns`, `Saved views`, `Export CSV` under one `RowMenu "View"` at lg and below. Tab `Chart of accounts mapping` -> `GL mapping`. Keep `data-testid="invariant"` on the balance heading.

### 6.5 `/tax`

| ID | Sev | Problem | Evidence |
|---|---|---|---|
| TAX1 | P2 | Opens on AT with all zeros; 4 KPI cards, then a 4-step Stepper, then Validate, Generate and export, and a docked, empty "Statement inspector" card taking a third of the width until a payee is inspected (`year-end-tab.tsx:296-298`). | [R] [B-real-tax.desktop] |
| TAX2 | P3 | Market and tax-year selects sit in the header action area. | [R] |

Proposal: default to the last used market, else the first `live` market (S16); inspector becomes a `Drawer` (opens from `Inspect`, URL `?payee=` already exists) so the main column is full width;
Stepper becomes the one-line progress; KPIs strip (S1). `data-testid="inspector"` stays on the drawer panel.

### 6.6 `/compliance/guardrails`

| ID | Sev | Problem | Evidence |
|---|---|---|---|
| GRD1 | P1 baseline | At 390 the table clipped at "Check": Outcome, Status and Inspect not visible. | [R] [B-real-guardrails.mobile]; **[HEAD-fixed, UNVERIFIED]** |
| GRD2 | P2 | Four count cards + four filters (330 px stacked at 390) before the first row; counts duplicate the Outcome filter. | [M] [B-guardrails.mobile] |
| GRD3 | P2 | The actionable text ("Needs an acknowledgement or an override") is column 6 of 7. | [M] [B-guardrails.desktop] |

Proposal: counts become filter chips (`Blocked 1`, `Warned 2`, `Reported 0`, `Overridden 0`) that set `outcome` in the URL; remaining filters (Kind, Market pack, Plan version) behind `Filters (n)` (S9) at 390;
first column = rule + `Needs an override by a compliance officer`; default sort/emphasis: blocked first. `Inspect` opens the existing Drawer (override approval unchanged) [T] `guardrails.test.tsx:70-117`.

### 6.7 `/people/[id]/qualification`

| ID | Sev | Problem | Evidence |
|---|---|---|---|
| QUA1 | P1 | 4 fixed + one column per measure + 5 state columns (14 in the fixture) scroll sideways at 1440 (Banked cut off). At HEAD the same table becomes a 14-line card per period on a phone. | [M] [B-qual.desktop]; [C] `qualification-page.tsx:143-154` |
| QUA2 | P2 | Own header (breadcrumb strip + hero card) instead of `PageHeader`. | [C] `:58-79` |
| QUA3 | P2 | "Latest committed period" tiles repeat the table's first row; measure keys printed as raw rule keys in capitals. | [M] |
| QUA4 | P3 | Primary action is "Open sponsor tree" on a read-only page. | [C] `:77` |

Proposal: `PageHeader` h1 `Rank and qualification`, meta `DE-B · P-2`, breadcrumbs People > DE-B > Qualification; the `Latest committed period` tiles stay (as one strip, S1).
Table columns: `Period`, `Run`, `Paid-as`, `Title`, `Measures` (compact `pv 300,000 · gv 3,100,000` with rule keys as-is, they are plan identifiers) and a `Details` button that opens a `Drawer` with carry, counters, flags, banked, grace used. Compare remains as `Disclosure "Compare periods"`.

### 6.8 `/overview` (executive home)

| ID | Sev | Problem | Evidence |
|---|---|---|---|
| OVR1 | P1 | Default "All markets in scope" shows no KPIs: a partial-data banner, the sentence "Choose a market to see its figures...", then a table (`overview-page.tsx:211-213`). The executive's home page needs a click to show a number. | [M] [B-overview.desktop] |
| OVR2 | P2 | Market and Period selects are in the header action area; Period only appears after a market. | [C] `:181-195` |

Proposal: committed figures only (X-01/X-02 stay respected). Default view: one summary row per market as cards (net sales, commission paid, payout share, active earners, order sync) built from the existing `rows`; when exactly one market is in scope, open directly on its five figures and trend.
Keep definitions popovers. Table remains as the second section; on phones it is stacked cards (HEAD).

### 6.9 `/periods/late` (route is mine, code is `features/orders/late-queue-page.tsx`, owned by area C)

| ID | Sev | Problem | Evidence |
|---|---|---|---|
| LAT1 | P1 | On a phone, `Diagnose` updates a panel at y=1,838 that is below the fold: scroll stays 0 and nothing is announced; focus remains on the button. At 1440 the panel is beside the table (y=336). | [M] `flow-late.mjs`, [B-late-diagnose.mobile] |
| LAT2 | P2 | Two KPI cards before the filters' result; state is a select. | [M] [B-late.mobile] |

Proposal (for area C or the orchestrator, because the file is C's): below lg the diagnostic is a `Drawer` (guidelines section 7 already says docked inspectors become overlay drawers below lg), opened by `Diagnose` and closed with Escape; `Pending 6` / `Decided in 30 days 2` (both counts come from `meta.counts`) as `SegmentedControl` replacing the State select and the two cards.

---

## 7. Accessibility

### 7.1 The 147 low-contrast nodes on `/periods` (exact cause)

- One component and one class: `StateTimeline` in `features/periods/period-panels.tsx:48`, `index > current ? ' opacity-60' : ''` on each future step `<li>`.
- axe: `Element has insufficient color contrast of 2.71 (foreground #939aac, background #f9fbff, 8.3pt/11px)`. The foreground is `text-secondary` (#565e74) blended at 60 %. Offenders per capture: the six step labels `span.text-[11px].font-bold.font-caption.uppercase.text-secondary` + the step detail `span.font-data-mono-sm.text-[11px].text-secondary` = **7 nodes**.
- 147 = 7 nodes x 7 roles that open `/periods` (analyst, finance, support, planadmin, consultant, compliance, executive) x 3 viewports; verified by summing `reports/before-*.json`. With a calculated target (mock) only steps 5 to 7 fade: 3 nodes.
- Fix: delete `opacity-60`; express "not reached" with text and the dot, not alpha (`text-secondary` is about 6.2:1 on `#f9fbff`). In the redesign the strip disappears into one text line.

### 7.2 Focusable scroll regions

- Class: the `DataTable` scroller `div.relative.w-full.overflow-x-auto` (baseline `data-table.tsx`, the `overflow-x-auto` wrapper around the `<table>`; HEAD `:150-152`). axe: `Element should have focusable content` ("scrollable-region-focusable").
- Pages: `/plans` at 390 for six roles (analyst, finance, planadmin, consultant, compliance, executive): an empty table's 5-column header is wider than 390 and the region holds no link; `/compliance/guardrails` 390 x2; `/periods/late` 390 (analyst); `/overview` 768 (executive). Found in mock data too: `/plans/:id/versions/:v/change` 1440 (Filings table with no focusable cell for finance), run review 390 (Variance), simulation 390, qualification 390.
- **[HEAD-fixed, UNVERIFIED in browser]**: `17ca8ba` gives the scroller `tabIndex=0 role=region aria-label={caption}` and a focus ring when `scrollWidth > clientWidth`, and stacks rows below 640 px, so empty and text-only tables no longer overflow at 390. Residual need: re-run `axe-mock.mjs` against the next build; tables that must scroll at 768 (change filings, qualification) should now expose a keyboard-reachable region.

### 7.3 Other findings

| ID | Sev | Item | Evidence |
|---|---|---|---|
| A1 | P2 | `text-outline` (#737783, 4.47:1) used for information text: `batches-page.tsx:51`. Guidelines 6.9 allow outline only for placeholders and icons. | [A] |
| A2 | P2 | Target size: inline links in table cells 16 px high (batch Included tab 12 nodes; periods `3` link 8.5 x 16; "Open the run review" 16). | [A] |
| A3 | P3 | 11 px text for cap renderings and lifecycle labels; 10 px count badge in `Tabs` (`tabs.tsx:75`). | [C] |
| A4 | P2 | Late queue: `Diagnose` has `aria-pressed` but no live announcement and, on phones, no visible change (LAT1). | [M] |
| A5 | P3 | Row checkboxes are 16 x 16 (`late-queue-page.tsx:303,320` `w-4 h-4`); they pass axe (spacing exception) but are below the 24 px target. | [C] |
| ok | - | One h1 on every captured page; badges use icon + text; lifecycle list has sr-only "done/current/not reached"; dialogs trap focus and return it; ErrorSummary takes focus; tabs expose roving tab stops. | [A][M] |

---

## 8. Clicks to complete: the five most common tasks (and scroll cost)

Clicks count pointer actions after the page loads from the sidebar; typing is not counted. "Scroll" = screens of 844 px at 390 px that
must be crossed to reach the control (measured offsets, mock data).

| # | Task (role) | Before | Proposed |
|---|---|---|---|
| 1 | Start calculation of the due period (analyst; NL is the 3rd calendar) | Periods (1) + NL tab (1) + Calculate (1) = **3** clicks; 0 scroll (button in header). The calendar tab is needed on each visit because the page opens on the first calendar [R]. | Periods (1) + Calculate (1) = **2** (calendar remembered per user, S16); 3 if the user changes calendar. |
| 2 | Commit a calculated run with 2 blocking exceptions (finance) | Periods (1) + NL tab (1) + Open review (1) + Exceptions tab (1) + tick 2 (2) + Commit run (1) + confirm (1) + step-up (1) = **9**; or 8 when ticking inside the dialog. | Periods (1) + Review (1) + tick 2 (2) + Commit run (1) + confirm (1) + step-up (1) = **7**, and the exceptions are visible without a tab. |
| 3 | Prepare and submit a payout batch (payout officer) | Payouts (1) + Prepare batch (1) + Market (1) + Provider (1) + Prepare (1) + Submit for approval (1) = **6**. | Same **6**; **4** when the scope has one market and one provider (preselect). |
| 4 | Approve a reviewed batch (finance) | Payouts (1) + Inspect (1) + Approve <amount> (1) + dialog Approve (1) + step-up (1) = **5**; at 390 the exclusions that justify the decision are below about 6,000 px of rows. | **5** clicks, 0 scroll: the decision band shows total and excluded count first. |
| 5 | Change one rule's parameters and submit the version (plan admin) | Plans (1) + plan link (1) + Edit (1) + Save rule (1) + Submit for review (1) = **5** + 1 to 2 screens of scroll at 1440 (first rule at 819 px, the 15th later), 4 to 6 at 390. | **5** clicks + typing in "Find a rule" (or 1 pass-index click), 0 to 1 screen. |
| + | Resolve a payout exception (finance) | Reconciliation (1) + scroll 1.2 (1440) / 4.4 (390) screens + Resolve (1) + Resolve exception (1) = 3 clicks. | 3 clicks, 0 scroll (Exceptions tab is default). |
| + | See a market's headline figures (executive) | Overview opens with no figures; 1 click on Market. | 0 clicks (single market) or per-market cards. |

Honest reading: click counts barely change because the business flow has mandatory steps (second person, step-up). The measurable gains are the
removed calendar/tab detours (1 to 2 clicks), and screens of scrolling to the decision control (0.9 to 5 screens).

---

## 9. Shared change requests (for the orchestrator: `src/components`, `src/lib`)

Already landed in `17ca8ba` and therefore not requested again: default stacking, focusable scroll region, `empty.description/icon`, Banner/ErrorSummary tint, eyebrow after the title, nav groups.

| ID | Request | Why (finding) |
|---|---|---|
| S1 | **`KpiStrip`** (or `KpiCard variant="inline"`): one bordered surface, N metrics (label, value, optional detail/`href`), 4 to 5 across at xl, 2 across at 390, about 56 px per metric, no icon tile. Keep a wrapper with `data-testid="kpis"` whose direct children are `div`s so `[data-testid="kpis"] > div` (used by `testing/visual/screens.json` for SC-01, 02, 03, 11, 12, 33, 34, 35, 42) still resolves. | X1, X3; KPI blocks measured 326 to 588 px (periods, 1440) and 576 to 1,244 px (390). |
| S2 | **`Disclosure`** (details/summary look): `title`, `summary` text, `count`, `defaultOpen`, heading level. Used for Run details, Draft fields, pass groups, Gates, hash. Today `<details>` is hand-styled in `rules-tab.tsx` and `change-page.tsx`. | VER1, PER7, CHG3. |
| S3 | **`SectionIndex`**: anchor list with counts and an error marker; sticky at xl, chip row at md, `Select` below md. | VER1 (10 pass groups). |
| S4 | `Select` accepts grouped options (`<optgroup>`) and a compact inline variant; `TextInput type="search"` with clear button. | VER7 (28 kinds), rule search. |
| S5 | **`ApprovalBar`**: `summary` slot plus collapsible detail below md; max height 88 px at 390; a spacer/CSS variable so pages stop hand-tuning `pb-24`, `pb-56 md:pb-28`. | X4 (181 px at 390). |
| S6 | **`Tabs`** below sm: render a labelled native `select` (or horizontal scroll with selected tab scrolled into view) instead of wrapping; `count` supports a tone (blocking count in error tone) and `countLabel`. | X5, REV1, REV6. |
| S7 | **`PageHeader`**: `meta` line (plain secondary text for object facts); `filters` slot under the title for calendar/market/year selects instead of putting `Select`s into `actions`; secondary actions collapse into `RowMenu` "More" below sm; summary may be omitted. | PER2, LED, TAX2, OVR2; headers are about 300 px (36 %) of a phone screen on `/plans/.../versions/3`. |
| S8 | **`DataTable`**: (a) `max-sm:empty:hidden` on stacked cells so an empty cell prints no label (periods "Actions"); (b) `rowHref` so the whole card is the tap target on phones; (c) minimum 24 px height for links inside cells (`[&_a]:inline-block [&_a]:min-h-6`); (d) per-column `priority: 'secondary'` that folds into "More" within the stacked card (qualification, change filings). | PER6, X11, QUA1. |
| S9 | **`FiltersBar`** collapses to `Filters (n)` below md with chips always visible (already specified in the catalogue, not implemented). | GRD2, LED1. |
| S10 | **`Stepper variant="line"`**: one-line progress (`Step 3 of 6 · Compliance review`), desktop dots optional. | PER3/PER4, CHG1. |
| S11 | **`InspectorPanel`**: docked at lg+, `Drawer` below lg, one API (`open`, `onClose`, `title`). Guidelines section 7 requires this, features each do their own. | LAT1, TAX1, BAT1. |
| S12 | `lib`: `useStickyParam(key)` (per-viewer last market/calendar/tax year in `localStorage`, wrapped in try/catch, used only as the default when the URL has none; never overrides a link). | X9, task 1. |
| S13 | `app-shell.tsx:21`: `late` shares `periods`' icon `history_toggle_off`; give `late` a distinct icon (the Periods header link already uses `pending_actions`). | Two adjacent sidebar entries with identical icons. |
| S14 | `Banner`/`EmptyState`: no change needed; feature code must start passing `description` (item X7). | |

---

## 10. Risks to business behaviour and tests, by change

Unit tests that cover the code (run with `pnpm exec vitest run apps/web/src/features/<dir>`):

| Area | Test files (count of `it`) | Notable assertions that bind markup |
|---|---|---|
| periods | `periods.test.tsx` (15), `review.test.tsx` (21), `close.test.tsx` (5) | `region name /Lifecycle/` with `aria-current="step"` on "Cut-off" (L95); `getByTestId('kpis').textContent` contains "1 blocker"; table `name /Periods of/`; column headers exactly `['Period · cut-off','State','Gross (EUR)','Actions']` below lg (L159); row `rowheader` text contains "Cut-off ..." (L208); links named `1` and `Open review of <name>`; `Calculate <name>` button; More actions menu items and arrow-key focus. |
| plans | `plans.test.tsx` (22), `change.test.tsx` (8), `simulation.test.tsx` (14, incl. caps) | rules grouped by pass with rendering text and validation errors (L128); `Edit rule`/`Delete rule <key>` names; Draft-fields `form aria-label`; ConfirmDialog; caps move buttons `Move <key> up/down`; checklist and filings text; `changeSteps()` unit. |
| payouts | `payouts.test.tsx` (18), `reconciliation.test.tsx` (8) | KPI values and labels, register columns, approve dialog text, SoD names, `Inspect` buttons and URL state `?state=`, `?exceptions=`, `?item=`. |
| ledger / tax | `ledger.test.tsx` (19), `tax.test.tsx` (20) | `data-testid` `kpis`, `invariant`, `ledger-check`, `inspector`, `export-count`; focus moves to the statement inspector heading after Inspect (tax L149). |
| guardrails / qualification / overview | `guardrails.test.tsx` (7), `qualification.test.tsx` (6), `overview.test.tsx` (10) | `kpis`, `metrics`, `compare` test ids; definitions popovers; filters in the URL. |
| shared | `components/data-table.test.tsx`, `modal.test.tsx`, `display.test.tsx`, `interactive.test.tsx` | Changes to `Tabs`, `Stepper`, `KpiCard`, `DataTable` must update these. |
| outside vitest | `testing/visual/screens.json` (visual regression) | Uses `[data-testid="kpis"] > div`, `[data-testid="diagnostics"] h2` (SC-01), `[data-testid="invariant"] h2` (SC-33), `[data-testid="metrics"] > div` (SC-43). A redesign that removes or re-parents them needs the harness updated by the orchestrator. |

Per-change risk:

| Change | Risk | Mitigation |
|---|---|---|
| Replace lifecycle strip/KPI cards with the status band (3) | `periods.test.tsx` L95 and L175 bind to `region /Lifecycle/`, `aria-current=step`, `kpis` text. Business rule `targetPeriod()`, `canCalculate()` must be reused, not reimplemented. | Keep the one-line lifecycle as an `ol` named "Lifecycle" with `aria-current="step"`; keep a `data-testid="kpis"` wrapper (S1) containing "1 blocker" wording or update the test deliberately. |
| Partition periods into tabs (3) | Counts only reflect the loaded page (50); a tenant with more than 50 pending periods is already an open shortcut (`periods-page.tsx:89`). | Label counts "on this page" when `next_cursor` is set; never hide the pager. UNVERIFIED with real volume. |
| Remove Latest run / Blockers columns (3) | Test at L159 and BUG-089/092/094/097/098 comments. | Update the exact-header test intentionally; keep "no raw codes" check. |
| Exceptions-first review, bar status text (4) | Acknowledgement state is shared between tab and dialog (`review-page.tsx:106`); commit gating is server-side. | Do not disable "Commit run" on the client (test L118 clicks through); text only. |
| Trim commit dialog totals (4) | "totals strip" is part of the sc_02-modal anatomy (guidelines 6.6) and `review.test.tsx:294` checks the journal-entry sentence. | Keep one totals line and the journal sentence. |
| Version page: gates list, disclosure, rule rows (5.2) | `plans.test.tsx:128` (groups, rendering, errors), `:220` (acknowledge), `:247` (Approve hidden for submitter), `:292` (delete with If-Match); `aria-label`s on Edit/Delete. | Keep labels exactly; Delete moves into `RowMenu` with the same `ariaLabel`; tests open the menu first. |
| Rules search and pass collapse | Rule keys in collapsed passes disappear from the DOM, which breaks `getByText` in tests. | Render collapsed `Disclosure` content (details keeps it in DOM) or update tests. |
| Change page: merge Stepper and Checklist (5.4) | `change.test.tsx:53` `changeSteps()` and checklist/filings texts (L92). | Keep `changeSteps()`; render it as the single list. |
| Payout needs-you line, register link (6.1) | `payouts.test.tsx:78` KPI values and register columns (`Inspect`). | Keep `Inspect` accessible name on the row link or update tests. |
| Batch decision band (6.2) | `payouts.test.tsx:194` ("sandbox banner", reasons), `:245` approve flow with `Idempotency-Key`. | Only layout and copy move; handlers untouched. |
| Reconciliation tabs (6.3) | `reconciliation.test.tsx:64-110` count both lists on one page. | Keep both queries; render the inactive tab lazily only if tests are updated. |
| Tax inspector as Drawer (6.5) | `tax.test.tsx:149` "moves focus to the statement inspector". | Drawer already focuses its title; keep `data-testid="inspector"`. |
| Qualification header/columns (6.7) | `qualification.test.tsx:70,87` matrix and compare. | Keep matrix as DOM table at lg+ (`Details` drawer adds, does not remove, data). |
| Overview default (6.8) | `overview.test.tsx:67` single-market KPIs; no-snapshot text. | Reuse `Kpis`, `retailShareNote`. |

Nothing here changes an API call, permission check or audit side effect. Must-not-implement content (projections, leaderboards, income claims) is not
introduced: all figures stay committed/simulated as labelled today ("Simulated", BR-HON-01).

---

## 11. Files I expect the implementation to touch

Owned by B (`src/features`, `src/app/(staff)`): `periods/{periods-page,period-panels,review-page,review-tabs,commit-dialog,format}.tsx|ts` (+ tests `periods.test.tsx`, `review.test.tsx`),
`plans/{plans-list,version-page,rules-tab,governance,guardrails-tab,compare-tab,caps-page,caps-forms,change-page,simulation-page,simulations,ui}.tsx` (+ `plans.test.tsx`, `change.test.tsx`, `simulation.test.tsx`),
`payouts/{batches-page,batch-page,batch-tabs,reconciliation-page,ui}.tsx` (+ tests), `ledger/{ledger-page,ledger-tabs,gl-tabs,receivables-tab}.tsx`, `tax/{tax-page,year-end-tab,lines-tab,lists,rules-tab}.tsx`,
`guardrails/guardrails-page.tsx`, `qualification/qualification-page.tsx`, `overview/overview-page.tsx`, route files under `src/app/(staff)` only if titles/Suspense labels change.
Needs a decision from the orchestrator or area C: `features/orders/late-queue-page.tsx` (late queue, LAT1/LAT2) and `features/data/ui.tsx` (`TableSection`, PL1).
Shared (orchestrator): `components/{kpi-card→KpiStrip,disclosure,section-index,approval-bar,tabs,page-header,data-table,filters-bar,stepper,form-field,app-shell}`, `lib/use-sticky-param.ts`, `testing/visual/screens.json` if hooks move.

## 12. UNVERIFIED and limits

- Everything marked [M] is invented data through real components. Real volumes (50 periods, 176 payees, 100+ rules) were extrapolated, not observed.
- Behaviour of `17ca8ba` (stacking, focusable scroller, calmer banners, grouped nav) was read, not seen in a browser: the running build is baseline. Re-run `B-tools/axe-mock.mjs` and `measure.mjs` after the next build.
- The 50-period paging effect on the proposed "Needs attention / Upcoming / History" split needs a tenant with more than 50 pending periods.
- Step-up and TOTP behaviour was not exercised (no write to the shared database; no POST was sent).
- Page-height estimates for the redesign (about 1,300 px periods at 390; about 480 px commit dialog; first rule near 700 px) are design targets, not measurements.
- "Draft created by another user" (VER9) is an API data limit (ids only); not changed by the web layer.
