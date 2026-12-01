# Area E audit: the distributor portal (`/portal/**`)

Status: audit only, no application code changed. Author: area-E agent. Date of runs: 2026-12-01.
Baseline measured: the running production build of the BASELINE code (web `:3100`, API `:4000`). Source read from the working tree
(the orchestrator was editing shared components while I read, and committed 17ca8ba during my run; the portal markup I describe is the baseline build, the shared components are as read at the time, see the note under §9).

Evidence labels used below: **OBSERVED** (I ran it and saw it), **CODE** (read in source, not exercised), **UNVERIFIED** (could not be
checked here; a real device or a missing data state is needed). Screenshots are in `E-evidence/shots/` (names quoted in brackets),
scripts in `E-evidence/tools/`, raw metrics in `E-evidence/reports/`.

---

## 0. How I got a portal session (reusable) and what data exists

No portal session existed. It was created only through the app and API (no SQL):

1. Staff session `support@acme.example` (already in `$QA/state/`). `admin@acme.example` gets `403 PERMISSION_DENIED` on this route: it lacks
   `participant.manage`. The inviter must also not be the staff user who recorded the member's contact e-mail (two-person rule,
   `422 SOD_SELF_APPROVAL`); `support@` was accepted for DE-A.
2. Invite participant **DE-A** (`f0777b87-7b08-49ef-9b11-2797095f2e8f`, market DE, position P-1, contact `de-a@example.test`):
   `node $QA/api.mjs support@acme.example POST /v1/participants/f0777b87-7b08-49ef-9b11-2797095f2e8f/portal-account '{}'`
   gives `201 {"state":"invited"}`. (Eligibility: active, `can_earn`, a contact e-mail on record. Participants are listed by
   `GET /v1/participants`; only DE-A, DE-B, DE-C, DE-K exist for staff `support`/`admin`.)
3. The job writes the invitation mail within about a second to `/home/user/network-marketing-platform/var/mail/<ms>-<uuid>.eml`
   (`MAIL_DIR=../../var/mail` relative to `apps/api`). **The files use CRLF line endings**: a parser splitting on `\n\n` finds no body.
   The mail contains `http://127.0.0.1:3100/invitation?tenant=acme&realm=portal#token=<43 chars>`.
4. Accept it: `POST /v1/auth/invitations/accept {"token":"<token>","password":"E2e-Local-Only-Pa55"}` (headers
   `content-type: application/json`, `x-requested-with: fetch`) gives `204`.
5. Sign in: `cd $QA && node portal-login.mjs acme de-a@example.test E2e-Local-Only-Pa55` writes **`$QA/state/portal-member.json`**
   (Playwright storage state; the cookie `nmp_session` lives 12 h and works on any `127.0.0.1` port). Without the password argument the
   script does the e-mail-code flow: `POST /v1/auth/portal-codes {tenant,email}` gives `202`, mail "Your sign-in code is 463329." (6 digits, valid
   10 min, one new code per 60 s per account, 20 per day), then `POST /v1/auth/portal-sessions {tenant,email,code}`. I proved the code
   flow once by hand (`201`). A portal session needs no MFA here (`mfa.required=false`).
6. Side effects to know: DE-A now has an **active portal account** with that password. I saved DE-A's locale `de` and then `en` while testing the
   language page (before, nothing was saved and the locale came from `Accept-Language`). I toggled the e-mail preference "Statements" off and on again.

**Data limits.** The seeded database has **no committed statement, rank period, customer, notice or tax form for any portal member**: the 10 periods in
state `committed` have `committed_run_id = null`, there is no plan version, DE-A's tax profile is empty. Producing a real run needs a plan, orders, a calculation
and a two-person commit, which is far too invasive for an audit. Therefore:

* **Real data (:3100)**: every portal page at 4 viewports in its empty state, plus real Team, Language switch and notification-preference toggle.
* **Synthetic fixtures** (`tools/portal-fixtures.mjs`, shapes from `features/portal/types.ts`): a second Next server on `:3101` whose server-side
  API calls go through a mock (`tools/portal-mock.mjs`, `:4100`, everything not fixtured is forwarded to the real API), and Playwright routes for the
  browser's own `/v1` calls. Scenarios: `rich` (3 statements, 2 disputes, rank with requirements, 3 customers, notices, tax form), `blocked` (payout paused
  by cooling-off and missing tax profile), `down` (503/500). **Every screenshot named `fx-*`, `de-*` and the flows `flow-*` uses fixture data**, never real amounts.
  Writes in those flows (dispute, bank, privacy, reauth) are answered by the mock and change nothing.

What was exercised: 11 real pages x 4 viewports (390x844, 360x780, 768x1024, 1440x900), 13 fixture pages x 4 viewports, German at 390 and 360, an axe pass
(wcag2a/aa/21aa/22aa/best-practice) on all, target-size scan, keyboard tab order, dialog semantics, focus after actions, slow-line and missing-font simulations,
transfer-budget script, `vitest run apps/web/src/features/portal` (6 files, **81 tests green** at baseline).
Not possible here: a screen reader, a real phone (safe-area insets, on-screen keyboard, iOS Safari download of CSV), terminated-account state with data (CODE only).

---

## 1. Verdict

The portal is mechanically sound: **no horizontal overflow at 360/390/768/1440, no axe violations on all 11 real pages, no console errors, one `h1` per page,
44 px primary targets, complete en/de parity (release test), per-section failure isolation, idempotent forms, correct dialog semantics**. X-01 and X-02
are respected (no projection, target, streak or ranking content). I found **no P0**.

What is weak is not polish but whether it answers the member's three questions fast: *what did I earn, when is it paid, what do I need to do*, and whether it
works on the member's real network and phone. Three things dominate:

1. **Cost and feedback on slow lines** (E-01, E-02, E-03): a 4.0 MB icon font that blocks and then shows raw icon names; the page weight is above its own budget;
   a tap on a tab gives no sign of life for as long as the server takes.
2. **"What do I need to do" is hidden** (E-04, E-05): payout blockers, the payout date and the destination account are known on Home but only shown deeper; three notices
   tell the member to "contact the company at once" and the portal has no contact path at all.
3. **The statement is a stack of equal-weight cards with nested tiles, nine font sizes and unlabeled lines** (E-06, E-07): the money is right but not scannable.

---

## 2. Findings (severity: P0 blocks a task or harms; P1 hurts the main tasks or breaks a stated rule on the main surface; P2 real friction or rule drift; P3 polish)

| ID | Sev | Finding | Evidence |
|---|---|---|---|
| E-01 | P1 | **4.0 MB icon font, `font-display: block`, loaded on every page.** `material-symbols-outlined.woff2` is 4,011,996 bytes (full font; transformation doc 06 §16.1 lists "is it a subset" as UNVERIFIED: it is not). The portal and the shared components it uses name about 45 distinct icons (static scan). Under CDP throttling to 1.6 Mbit/s / 150 ms it was still `loading` at 1 s and `loaded` by 21 s. With the font blocked, the icons render as raw words ("military_tech", "notifications", "receipt_long", "account_tree") that overlap text and the bottom nav. The transfer-budget script excludes fonts, so the budget does not see it. | OBSERVED `flow-icon-font-missing.360.png`; `.next/static/media`; built CSS |
| E-02 | P1 | **The portal exceeds its own 150 KB transfer budget (NFR-PERF-06) on every page I measured**: `/portal` 169.0 KB, `/portal/earnings` 168.3, statement 174.9, team 179.1, notifications 176.8, payment details 203.0 (gzip, fonts excluded, `apps/web/scripts/statement-budget.mjs`, production build). Two shared chunks are 70.1 KB and 45.4 KB. Doc 06 §16.2 records 179.3 KB for the statement. Not fixable inside area E; the redesign must add no client script. | OBSERVED, script output |
| E-03 | P1 | **No feedback while a page loads.** There is no `loading.tsx` or `error.tsx` anywhere under `src/app`, and the shell links use `prefetch={false}` (deliberate for bytes). With the server answering in 3 s, 1.2 s after tapping Earnings the screen was still Home, Home still marked current, no busy state, no progress. On a slow line members tap twice or leave. An unexpected render error would fall to Next's default error page outside the portal shell. | OBSERVED (`tools/portal-pending.mjs`); CODE |
| E-04 | P1 | **No way to reach the company.** The catalogue tells the member "If you did not ask for this, contact the company at once" (bank details changed) and "A payout hold is in place", but the portal has no contact, help or support entry, and `GET /v1/me` returns the tenant only as slug and legal name. A security notice that cannot be acted on. Needs a product/API answer (see §8, Q1). | CODE (`en.ts` lines 93, 449, 454; `me-routes.ts`) |
| E-05 | P1 | **Home does not say when it is paid, to where, or what to do.** The payout badge is a bare "Payout on its way"; the date and the account are only in the statement. Payout blockers (missing tax profile, no bank details, hold, returned payment) appear only inside the statement; Home shows the bank cooling-off and three notice types. In the `blocked` scenario Home shows a neutral "Not paid out yet" while the reason sits one tap away. Home already fetches the full statement (for "paid as"), so `payout.instructions` and `payout.blockers` are in hand: no extra API call. | OBSERVED `fx-home-payout-blocked.390.png`; CODE `home.tsx` |
| E-06 | P1 | **Statement is hard to scan.** At 390 it is 1,380 px (1.6 screens) with nine computed font sizes (11, 12, 13, 14, 16, 18, 20, 24, 32). The net amount appears twice within 400 px (hero and a blue total bar). The CSV button and a "Committed / Final figures" card sit above the money. Lines show only an amount and a repeated "How calculated ⓘ" link (three identical links under one bonus), so the member cannot tell lines apart except by opening each. Amounts of lines are 12 px mono, the smallest text on the page. | OBSERVED `fx-statement-top.390.png`, `fx-statement-lines.390.png` |
| E-07 | P2 | **Craft-floor and strategy rules broken in portal markup**: (a) eyebrow/uppercase labels above content: "NET AMOUNT · period", "HOW THIS LINE WAS CALCULATED", "COMMITTED", "TAX YEAR 2025", `LIST_TITLE` ("STATEMENTS", "NOTICES"), and every form label (`LABEL_CLASS` is uppercase, 12 px); (b) one-sided accent on rounded boxes: Home `Alert` strip, inbox unread `border-l-4`, and in the baseline build the shared `Banner` `border-l-4` (since removed at HEAD); (c) nested cards: `Section` > tile, bonus tile > line list, Team `Section` > `LINK_CARD`, disputes `Section` > tiles; (d) danger red used for non-destructive actions: "Dispute this line" and a full-width red "Sign out". | OBSERVED `fx-earnings.390.png`, `fx-line-sheet.390.png`, `fx-notifications.390.png`, `real-more.390.png`; CODE |
| E-08 | P2 | **Focus is lost after actions.** After closing the line sheet focus goes to `<main>`, not the "How calculated" link that opened it (the shell effect focuses `main` on every pathname change, including the sheet's own route, so the dialog hook captured `main` as the opener). After "Mark read" and after a dispute is sent, focus falls to `<body>` (the control unmounts). After every route change focus goes to `<main>`, so a screen reader is not told the page. | OBSERVED (`tools/portal-flows.mjs`): `sheet.afterEscape`, `dispute.sent`, `notif.markOne` |
| E-09 | P2 | **Contrast: `text-outline` (#737783 on white = 4.47:1) is used for information text** ("Serviced by P-1" on every customer card, the inbox "Read" label); axe `color-contrast` serious on `/portal/customers` (3 nodes) and `/portal/more/notifications` (1). Guidelines §6.9 allow `text-outline` only for placeholders and icons. | OBSERVED (axe), `portal-axe.mjs` |
| E-10 | P2 | **Target sizes below the portal's 44 px**: failure "Try again" is 74x32 (`Failure` retry uses the default 32 px button) on Home, Earnings, Notifications, Customers; the notification `Switch` control is 72x24 with a 20 px text label; language radios 20x20 and privacy radios 16x16 (their label rows are 44 and 66 px high, so the effective area is fine, the visible control is not); **the erasure acknowledgement checkbox is 16x16 with a label 272x18 px, the weakest target in the portal** (below 24 px, so a WCAG 2.5.8 spacing exception is the only thing keeping axe quiet: axe did not flag it). | OBSERVED (`under44` in reports) |
| E-11 | P2 | **First-run Home wastes the first screen.** The empty state uses `p-16` (64 px) padding, about 220 px of a 716 px content area, and gives no next step, although a new member's most useful action is completing payment and tax details (DE-A has no tax profile: its first payout would be blocked). The two module cards carry three-line descriptions ("Your paid-as rank and titles per committed period, and what your rank requires") that push content down. | OBSERVED `real-home-empty.390.png` |
| E-12 | P2 | **Home alerts cannot be cleared.** They are the unread notices of three templates (up to 7); a notice stays until marked read in the inbox, two taps away. | CODE `home.tsx`; OBSERVED `fx-home.390.png` |
| E-13 | P2 | **Copy and i18n.** Jargon: "committed", "Final figures", "paid-as", "Gross − withheld − recovered + adjustments = net", "Recovered from what you owed", "base 4,600.00 volume · rate 5 %", "Rounded half up: 600.004 to 600.00", lower-case fragment "answer overdue" glued with " · ". Plan keys are not translated: German shows "Unilevel", "Fast start", and "Gedeckeltes persönliches Volumen bonus" (English word appended, BUG-119 shortcut in `format.ts`). "Reklamation" is consumer-goods wording for a commission dispute (needs native/legal confirmation). The notifications switcher label "Show" is the Customers string reused. "rate 5 %" breaks across lines at 360. | OBSERVED `de-statement.360.png`, `fx-line-sheet.360-scrolled.png`; CODE |
| E-14 | P2 | **Payment details takes 6 taps** (More, Payment details, Change bank details, Continue, Save, password confirm). The extra step asks IBAN or local number although the market's account type is almost always IBAN; "Recorded: Dec 1, 2026, 7:06 PM" shows time noise; the primary and secondary buttons have equal visual weight; tax profile, history and bank sit in one scroll. The step-up prompt reappears for a second change inside the 10-minute window (CODE: `useReauth().confirm()` always opens the modal; API enforces `assertStepUp` default window: UNVERIFIED exact length). | OBSERVED `flow-bank-step1.390.png`; CODE |
| E-15 | P2 | **"Notifications and profile" is three jobs** (inbox, e-mail channels, profile incl. two-step and sign-out) under one title reached from the bell; "Sign out" exists in More and in the Profile tab; the switches save silently (no "Saved", only an alert on failure). | OBSERVED `fx-notifications.390.png`, `flow-channels.390.png` |
| E-16 | P2 | **My data**: the request form precedes the member's existing requests (a returning member wants status or the download); the erasure warning is three dense paragraphs in a banner; the acknowledgement checkbox is 16 px. | OBSERVED `flow-erasure.390.png` |
| E-17 | P2 | **Statement with zero earnings still shows a full reconciliation of zeros** (gross 0, adjustments 0, withheld 0, net 0). Zero must stay visible (X-02) but needs one sentence, not four rows. | OBSERVED `fx-statement-zero.390.png` |
| E-18 | P2 | **Typography floor too low on a phone**: `StatusBadge` text is 11 px; captions and mono data are 12 px; line amounts are 12 px. For the key facts this is the smallest text on screen. | OBSERVED (`fontSizes` in reports) |
| E-19 | P3 | **Tablet header loses its labels**: at 768 the left block is `md:hidden lg:flex`, so company name and section title vanish and the top bar floats right. The line explanation is a full-width bottom sheet at 768 (a side panel only from 1024): acceptable, noted. | OBSERVED `real-home-empty.768.png`, `flow-explain-sheet.768.png` |
| E-20 | P3 | **Safe areas**: vertical insets are handled (`pt-safe` on the header, `pb-safe` on the nav, matching `calc()` on `main`, `viewportFit: cover` in the root layout). Horizontal insets are not (fixed `px-margin-mobile`, landscape notch); the toast uses `max-sm:bottom-20` which ignores the bottom inset; the sheet uses `max-h-[80vh]` (not `dvh`). I cannot emulate `env(safe-area-inset-*)` headless. | CODE; **UNVERIFIED on device** |
| E-21 | P3 | **Header avatar looks tappable and is inert** (aria-hidden initials). The section label repeats the `h1` on top-level pages ("Earnings" twice). On first load focus lands on `<main>`, so the skip link is already behind the user. | OBSERVED `fx-earnings.390.png`; `home.initialFocus` |
| E-22 | P3 | **Rank**: "Not met" uses the danger tone (red) for a maintenance requirement, which reads as a penalty; the plan-change notice shows a clock time ("Jan 1, 2027, 1:00 AM"). Requirements as measured/required are the product's decision (D-B5-09) and stay; never add "x to go". | OBSERVED `fx-rank.390.png` |
| E-23 | P3 | **Forms have no sticky primary** (guidelines §7 say "sticky full-width primary" on phones). The dispute button is in flow below a 5-row textarea; with the on-screen keyboard it may be hidden. The fixed bottom nav and the keyboard interplay is untested. | CODE; **UNVERIFIED on device** |
| E-24 | P3 | **Tax statements are CSV only** ("no PDF downloads" in code comment); a member filing taxes will want a PDF: product question, not UX. "Show more" lists do not announce how many rows were added. | CODE |

**Working and to keep** (do not "fix"): server-rendered core with `settle()` per section; the catalogue is handed from the server (one locale per page, BUG-132); `Failure` on a section
never blanks the page; `Idempotency-Key` renewed per changed payload; language switch is instant (observed ~1 s to German, `html lang`, title and status all update);
dialog semantics (`aria-modal`, label, Escape, focus to close button); `aria-current` on nav; icons `aria-hidden`; tab order is logical; bank step-up is a real modal for a protected action.

---

## 3. Redesign principles for the portal (apply to every page)

1. **Answer first.** Every top-level page opens with the answer (amount, state, date), then the one thing to do, then detail.
2. **One primary action per screen, in the lower half where a thumb is.** Secondary actions are text or quiet buttons; red only for destructive.
3. **No cards in cards.** A page is a sequence of sections; a section is one card; rows inside are divided list rows, whole row is the link, at least 56 px tall for money rows, 48 px otherwise.
4. **Four type sizes on mobile**: amount (display), row title / section heading (18), text (16), meta (12, never for the fact itself). Money in Inter with `tabular-nums`. No new fonts or sizes.
5. **Plain words** with the exact term kept once where it matters (see §5 copy). Dates as day only unless time matters; period as month name when it is a calendar month.
6. **Server-rendered, no new client script.** Islands only where interaction exists today. Any new island needs a bundle check.
7. **State by text + icon, never colour alone** (already true).
8. Sentence-case labels; no uppercase eyebrow, no side-stripe, no nested card.

---

## 4. Page-by-page redesign (390 px structure; 360 must hold; ≥768 centres the same column, ≥1024 side panel for the line)

Shared grid: 16 px gutters, `max-w-[600px]` (sm) / `720` (md), 24 px between sections, 16 px inside rows.

### 4.1 Shell (sc_37 header + sc_18 bottom nav): keep, plus five changes

* Keep fixed header 64 px + bottom nav 64 px with five labelled tabs, `aria-current`, `prefetch={false}`, safe-area padding.
* **Pending state on navigation** (E-03): `useLinkStatus` on each nav link (dim + small spinner icon) and a `loading.tsx` per route (skeleton of the page's top block, `aria-busy`), plus an `error.tsx` under `app/(portal)/portal/` that renders `Failure` with Try again inside the shell.
* **Header text**: top-level pages show only the company name (one line, 16 px semibold); sub-pages keep back arrow + section label. At `md` show the company name again. Drop the inert avatar below `md` (frees width for long German titles); at `md+` keep it as a labelled link to More or remove.
* **Focus**: after route change focus the page `h1` (`tabIndex=-1`), not `main` (E-08/E-21); when a sheet opens do not steal focus.
* **Safe areas**: add left/right inset padding to header, main and nav (`px-safe` utility, shared request S6); toast above nav including inset.
* Bottom nav keeps its five server-given entries. Whether Rank stays a tab is an IA question tied to doc 06 §4.2 (Rank is "more" group, "fate is U6"); not changed here.

### 4.2 Home `/portal`

Hierarchy for "what did I earn / when is it paid / what do I do": **latest net, its payout line, then things that need me, then records.**

```
[Acme Direct Ltd]                                        (bell)
Welcome back, Dana                       h1, one line, no card
+--------------------------------------------------------+
| Latest statement · October 2026                         |  h2, sentence case
| €1,396.00                                               |  display 32, tabular
| (clock) On its way to account ••3000                     |  payout line: state word + icon + date + account
| Final · committed 3 Nov                                 |  meta 12
| [ View statement ]                                      |  primary, 44, full width  (data-testid primary-action)
+--------------------------------------------------------+
Needs your attention                                       h2, only when something needs it (max 3 rows)
 Add your tax profile                                      row title
 Your payout waits until the company has it.               text
 [ Add tax profile > ]                                     44 px link
 ...
Your records                                               h2
 Rank        Paid as Silver                            >    56 px rows, one line each, no description
 Team        Positions you sponsor                     >
```

* **Payout line** states (all from `statement.payout`, already fetched): settled → "Paid on 6 Oct to account ••3000" (success); in transit → "On its way to account ••3000"; blockers → "Payout paused" + reason sentence from `blocker.*` and an attention row with the action; none and net ≤ 0 → "No payout due"; returned/failed → danger text + attention row; mixed → "Several payouts, see the statement". No expected pay date is ever shown (the API has none; X-01).
* **Attention rows** (max 3, then "See all in your inbox"): payout blockers `tax_profile_missing` → Payment details; `no_bank_details` → Payment details; `bank_detail_cooling_off` (existing alert, now deduplicated with the unread `bank_detail.changed` notice); `hold` and `returned_payment_open` (informational until E-04 gives a contact); an open dispute whose answer is overdue → the dispute (this one needs one more server read, `GET /v1/me/disputes?limit=50`, in the same `Promise.all`, as the statement page already does; skip it if Home latency matters); unread `dispute.updated`, `plan.change_scheduled`, `tax_form.available`, and security notices (`bank_detail.changed`, `tax_profile.changed`, `payout.held`, `payout.returned`). A notice-backed row has "Mark as read" (option O-1, a small island; check bundle) so Home can clear; otherwise rows clear when the cause or the notice is resolved.
* **Greeting** is the `h1` without a surrounding card; the identity chip "P-1 • DE • EUR" moves to More › Notifications › Account (needed only with several positions), "Paid as Silver" moves into the Rank row.
* **States**: *first run* (no statement): compact card (`p-space-md`, not `p-16`): "No statement yet", "Your first statement appears here once a period is finalised. Until then, check that your payment details are complete." and one action "Check payment details"; attention rows still appear. *Statement read fails*: section `Failure` with a 44 px "Try again", the rest of Home still renders (as today). *Terminated*: closed notice first, then the latest statement; records hidden (as today). *Loading*: `loading.tsx` skeleton of the money card.
* **Targets**: all rows and links 44-56 px. **A11y**: one `h1`; money card `section` labelled by its `h2`; payout line is text (not only colour); attention list is a `ul` with the action link named "Add tax profile".

### 4.3 Earnings `/portal/earnings`

```
Earnings                                                   h1
Disputes in progress          (only if undecided ones)     h2
 €300.00 · October 2026        Under review                >    row; line: "The company’s answer was due 29 Nov."
Statements                                                 h2
 October 2026                              €1,396.00        >    one card, divided rows, 64 px
  On its way
 September 2026                              €876.30        >
  Paid
 August 2026                                   €0.00        >
  No payout due
[ Show more statements ]                                   link-button (server link, works without script)
Earlier disputes (2)          <details>, closed             decided ones: upheld / not upheld
```

* One card for all statements, rows separated by hairlines (no card per row). Amount right-aligned, bold; status below as quiet text + icon. The list API gives only `payout_state`, so the date appears only for the latest statement (Home, statement), not per row (would be N+1 reads).
* Period label helper `periodLabel()` in `format.ts`: "October 2026" / "Oktober 2026" when the period is a whole calendar month in the market zone, else the existing range.
* Disputes: undecided first and shown above statements (they are what needs the member); decided ones collapse under a server-rendered `<details>` (no script). Each row shows the line's amount (already in the API as `amount_minor`, not shown today) and the soft sentence "The company’s answer was due 29 Nov." instead of "answer overdue".
* **States**: empty ("No statement yet" compact + same next-step), failure per section with 44 px Try again, zero amounts shown as €0.00 with "No payout due". **A11y**: list is `ul`; each row one link whose name is "October 2026, €1,396.00, On its way".

### 4.4 Statement `/portal/earnings/[runId]` (+ `/lines/[lineId]`)

```
< back
Statement October 2026                       h1 (month, one line; wraps to 2 at 360 in German: allowed)
Final figures · committed 3 Nov 2026 · P-1   meta, no card
+------------------------------------------------+
| Net amount                                      |
| €1,396.00                                       |   the only large number
| (clock) On its way to account ••3000            |   same payout line as Home (+ blockers as rows with actions)
+------------------------------------------------+
How the net amount adds up                       h2
 Gross earnings                       €1,450.00      dl rows, 48 px
 Adjustments                             +€15.00
 Tax withheld (2 %)                      −€29.00       note: "Below threshold" etc.
 Offset against what you owed            −€40.00
 ----------------------------------------------
 Net amount                            €1,396.00      total row = bold + top rule (no blue bar)
Your earnings                      Paid as Silver    h2
 Tap an amount to see how it was calculated.         hint 12/14, once
 Unilevel                              €1,100.00      group row (not a tile)
  €600.00                                        >    whole row is the link, 48 px
  €300.00   (!) Dispute under review             >
  €200.00   (v) Dispute upheld                   >
 Fast start                              €200.00
  €200.00                                        >
 Capped personal volume bonus            €150.00
  €150.00 · Late order of an earlier period      >
[ Download CSV ]                                 secondary, at the end
```

* Removes: the "Committed / Final figures" card (becomes the meta line), the duplicate coloured net bar, the formula caption, the top CSV button, repeated "How calculated ⓘ" links, inner tiles. The `Row` and `Section` blocks stay (testids `reconciliation`, `withholding` kept).
* **Zero statement** (E-17): hero €0.00 and one sentence, "No earnings in this period." with the payout line "No payout due"; reconciliation hidden when every figure is zero.
* **Line explanation sheet** (phone, <1024) and side panel (≥1024): drop the eyebrow; title = rule name (18), **amount 24 px** under it, then the API text, `Period` / `Rank used` as `dl`, **Where it comes from** (levels: "Level 1 · 3 sources · base 4,600.00 volume · rate 5 %", rate with a no-break space, amount right-aligned on the same baseline), **How it was worked out** (steps; rounding: "Rounded to the currency’s smallest unit: 600.004 to 600.00."). The action "Dispute this line" becomes a **secondary** button with the sentence "The company checks the calculation and answers in writing." (E-07d). Sheet `max-h-[85dvh]`; close button 44 px; on close, `returnFocusTo` the originating line link (E-08).
* **A11y**: line link accessible name "Unilevel, €600.00: how calculated" (exists); sheet is `dialog[aria-modal]` labelled "Line explanation"; heading order h1 > h2 > (sheet) h2 > h3.
* **States**: statement 404 → existing "Not found or not available to you"; payout blockers each a row with the action link (Payment details); dispute states not loadable → existing section failure.

### 4.5 Dispute `/portal/earnings/[runId]/lines/[lineId]/dispute`

* One card: line summary row (rule, **amount**, period) then the form; no second card. Label in sentence case "What is wrong with this line?", counter "0 / 2,000". Primary "Send dispute" at the end; the form is a candidate for the sticky action bar (S5, needs a device test with the keyboard).
* **After sending**: focus moves to the confirmation heading; banner "Your dispute was sent to the company. It answers by 29 Dec." (or the no-deadline sentence); link "Back to the statement" (not the line: the line sheet is not what the member needs next).
* **Errors**: empty message focuses the textarea (today only `aria-invalid` + text); refusals (`DISPUTE_OPEN`, `DISPUTE_WINDOW_CLOSED`) stay by code in a banner; keep `Idempotency-Key`.

### 4.6 Rank `/portal/rank`

* Keep the dark hero (the one primary-coloured surface): "Paid as Silver", period, highest title, grace used. Remove nested tiles: requirements and history are divided rows inside one card each.
* Requirements: row text + quiet status ("Met", "Not met this period", "Not measured here") with neutral tone for not met; measured/required stay as the caption (decision D-B5-09). Never add progress bars, gaps or "next rank".
* Position switch with several positions: a segmented control of links (works without script; a select when there are more than four positions) instead of a card of buttons. Plan-change banner shows the date only. Empty: compact "No committed period yet".

### 4.7 Team `/portal/team` and Customers `/portal/customers`

* **Team**: header row "You: Dana (P-1) Active", then **People you sponsor** as divided rows in one card (name, ref, status, level), then **Deeper levels** rows ("Level 2 · 1 person (totals only)"). The 3-line visibility policy becomes a `<details>` "Who can I see?" and search sits below the list, opened by a "Search your team" row (client island already). Position select becomes a segmented control (a select when there are more than four positions). Breadcrumb (touch) kept for drill-in.
* **Customers**: segmented control `Current | Past` (exclusive), "Repeat buyers" as a separate toggle chip (it is not a peer of the first two), sort as an inline "Sort: Name" select row. Card rows: name + "Repeat buyer" badge; meta "Last order Nov 14, 2026 · 6 orders"; reassigned notice as one caption; masked contact line. No tiles. "Serviced by P-1" only when the member has several positions, in `text-on-surface-variant` (E-09).
* States kept: closed-account notice, loading label, empty, per-list failure with 44 px retry, `ShowMore` with a status announcement of the new count (E-24).

### 4.8 More `/portal/more`

```
More                                          h1
Money                                          h2
 Payment details                          >
 Tax statements                           >    only when a form exists (as today)
Your account                                   h2
 Notifications                  3 unread  >    value from the layout's unread count where cheap
 Language                      English    >    value = me.locale endonym
 My data                                  >
Your records                                   h2     (Customers appears here when Team holds its tab)
 Customers                                >
[ Sign out ]                                    tertiary text button, 44 px, not red-filled
```

Rows 56 px, whole row a link. Sign-out is an ordinary text action with a leading icon; it is not destructive.

### 4.9 Payment details `/portal/more/payment-details`

```
Payment details                               h1
[banner: cooling-off / review]                 (existing, keep behaviour)
Payout account
 Account ••3000       (v) Ready for payouts   |  (clock) Waiting period until 4 Dec
 Added 1 Dec 2026
 [ Change bank details ]                       primary
 You will be asked for your password before the change is saved.
Tax profile
 DE · Individual · Tax id ••••4321 · valid from 2 Sep 2026
 [ Change tax profile ]                        secondary
Earlier versions  >                           <details>, closed
```

* **Change flow = one form**: Account holder, IBAN (spaces ignored), optional BIC; link "Use a local account number instead" swaps to account number and bank code. Save asks for the password (step-up modal, existing), then toast. 5 taps instead of 6, and no format step.
* Step-up reuse inside the window (S: security review): remember the last successful confirmation for 9 minutes client-side and skip the modal; on `STEP_UP_REQUIRED` re-prompt and retry. **Not recommended** unless the security owner agrees; default stays "always ask".
* Keep: masking, `BANK_DETAILS_INVALID` inline errors, `SHARED_ACCOUNT` review banner, cooling-off banner with the amount that waits, `Idempotency-Key`. Date only (no time) for "Added".

### 4.10 Notifications `/portal/more/notifications`

* `h1` "Notifications" (profile moves out of the title). Switcher (touch segmented control, label hidden for sighted users, kept for AT): **Inbox (n) | Email | Account**. Default Inbox.
* Inbox row: unread = bold title + a small filled dot (no left stripe), time meta, text, link, and "Mark read" as a 44 px text button at the end. After marking, focus moves to the next row's title (E-08). "Mark all read" disabled when nothing is unread.
* Email: switch rows are 56 px, the whole row toggles; a polite "Saved" status after each change; locked rows keep the reason text. Account: identity, two-step status, member reference, sign-out (as in More).

### 4.11 My data, Language, Tax statements

* **My data**: "Your requests" first when any exist (state, due date, Download for fulfilled access/portability), then "Make a request" with the four choices as 56 px radio rows (24 px control inside a 56 px row). Erasure: the three paragraphs sit in a `<details>` "What erasure does" inside the warning; the acknowledgement is a 24 px checkbox in a 48 px row; password step-up stays.
* **Language**: radio rows 56 px; **apply on selection** with the existing `PUT /v1/me/locale`, status "Saved. The portal now uses Deutsch." (3 taps instead of 4). Decision needed (Q5): if Product wants an explicit Save, keep the button.
* **Tax statements**: drop the eyebrow ("TAX YEAR 2025") and use the year as the card's `h2`; CSV button stays; PDF is a product question (Q3).

---

## 5. Microcopy (new or changed only). German uses formal "Sie", as the catalogue does

Avoids the refused words of TS-53 (project, potential, estimate, target, streak, leaderboard, wallet; Prognose, Ziel, Rangliste ...). New keys go to both `en.ts` and `de.ts` (the i18n release test enforces parity and placeholders).

| Key (proposed) | en | de |
|---|---|---|
| `home.latest` | Latest statement · {period} | Letzte Abrechnung · {period} |
| `home.view_statement` | View statement | Abrechnung ansehen |
| `home.payout.settled` | Paid on {date} to account {masked} | Ausgezahlt am {date} auf Konto {masked} |
| `home.payout.in_transit` | On its way to account {masked} | Unterwegs auf Konto {masked} |
| `home.payout.paused` | Payout paused | Auszahlung pausiert |
| `home.attention` | Needs your attention | Bitte prüfen Sie |
| `home.empty_text` | Your first statement appears here once a period is finalised. Until then, check that your payment details are complete. | Ihre erste Abrechnung erscheint hier, sobald ein Zeitraum abgeschlossen ist. Bis dahin können Sie prüfen, ob Ihre Zahlungsdaten vollständig sind. |
| `home.check_payment` | Check payment details | Zahlungsdaten prüfen |
| `attention.tax_profile.title` / `.text` | Add your tax profile / Your payout waits until the company has your tax profile. | Steuerprofil ergänzen / Ihre Auszahlung wartet, bis dem Unternehmen Ihr Steuerprofil vorliegt. |
| `attention.bank.title` / `.text` | Add your bank details / We cannot pay you until your bank details are on file. | Bankdaten ergänzen / Ohne hinterlegte Bankdaten können wir nicht auszahlen. |
| `attention.dispute_late.title` / `.text` | The company’s answer is late / You asked about {amount} on {date}. The answer was due {due}. | Die Antwort des Unternehmens verzögert sich / Sie haben {amount} am {date} beanstandet. Die Antwort war bis {due} fällig. |
| `earnings.open_disputes` | Disputes in progress | Offene Beanstandungen |
| `earnings.earlier_disputes` | Earlier disputes ({count}) | Frühere Beanstandungen ({count}) |
| `earnings.answer_late` | The company’s answer was due {at} | Die Antwort des Unternehmens war bis {at} fällig |
| `statement.final_line` | Final figures · committed {at} | Endgültige Zahlen · festgeschrieben am {at} |
| `statement.lines_hint` | Tap an amount to see how it was calculated. | Tippen Sie auf einen Betrag, um die Berechnung zu sehen. |
| `statement.recovered` (changed) | Offset against what you owed | Mit Ihrem offenen Betrag verrechnet (unchanged) |
| `statement.zero` | No earnings in this period. | In diesem Zeitraum gab es keine Provisionen. |
| `statement.formula` | (remove) | (remove) |
| `explanation.rounded` (changed) | Rounded to the currency’s smallest unit: {before} to {after}. | Auf die kleinste Währungseinheit gerundet: {before} auf {after}. |
| `dispute.help` | The company checks the calculation and answers in writing. You get a notice when it does. | Das Unternehmen prüft die Berechnung und antwortet schriftlich. Sie erhalten dazu eine Mitteilung. |
| `dispute.back` (changed) | Back to the statement | Zurück zur Abrechnung |
| German term (all `dispute.*`, `earnings.disputes`, `notice.dispute.*`) | unchanged "dispute" | "Reklamation" → "Beanstandung" (verb "beanstanden"); **needs native and legal confirmation, UNVERIFIED** |
| `more.group.money` / `.account` | Money / Your account | Geld / Ihr Konto |
| `payment.title` (changed) | Payment details | Zahlungsdaten |
| `payment.ready` / `payment.waiting_until` | Ready for payouts / Waiting period until {date} | Bereit für Auszahlungen / Wartezeit bis {date} |
| `payment.use_local` / `payment.use_iban` | Use a local account number instead / Use an IBAN instead | Stattdessen Kontonummer und Bankleitzahl verwenden / Stattdessen IBAN verwenden |
| `notifications.title` (changed) | Notifications | Mitteilungen |
| `notifications.channels` / `.profile` (changed) | Email / Account | E-Mail / Konto |
| `notifications.saved` | Saved | Gespeichert |
| `my_data.erasure_summary` | What erasure does | Was das Löschen bewirkt |
| `rank.not_met` (changed) | Not met this period | In diesem Zeitraum nicht erfüllt |
| `language.saved` (changed) | Saved. The portal now uses {language}. | Gespeichert. Das Portal verwendet jetzt {language}. |

Plan rule names (`unilevel`, `fast_start`, `capped_pv_bonus`) stay a data problem (BUG-119): the plan needs distributor-facing display names per locale; until then German keeps mixing languages (E-13). Not solvable in the portal alone.

---

## 6. States, targets and accessibility (summary per page)

| Page | Loading | Empty | Error | Zero / edge | Touch targets | A11y notes |
|---|---|---|---|---|---|---|
| Home | `loading.tsx` skeleton of money card | compact first-run + next step | section `Failure`, 44 px retry | net 0 → "No payout due"; many alerts → 3 + link | rows 44-56, CTA 44 | one h1; payout line text+icon; attention `ul` |
| Earnings | skeleton rows | compact "No statement yet" | per-section `Failure` | €0.00 rows, decided disputes in `details` | rows 64 | each row one named link |
| Statement | skeleton | n/a | page `Failure` + retry link | zero → one sentence; blockers as action rows | line rows 48+, CSV 44 | sheet `dialog`, focus returns to line link |
| Dispute | existing `LoadingState` | n/a | refusal banner by code | window closed, already open | textarea 44+, button 44 | focus to error field / to confirmation heading |
| Rank / Team / Customers | existing `LoadingState` | compact | `PortalFailure` 44 px | terminated → closed notice | rows 56 | `details` for policy, announcements for "Show more" |
| More / Payment / Notifications / My data / Language / Tax | existing | existing | existing + 44 px retry | cooling-off, review, locked topics | switch row 56, radios 24 px in 56 px rows | polite "Saved" status; focus after Mark read |

---

## 7. Common tasks: taps to complete, before and proposed

Counted from the bottom-nav or Home, "tap" = a tap or the primary submit; typing not counted.

| Task | Before | Proposed | How |
|---|---|---|---|
| See what I earned last period | 0 (Home, when a statement exists) | 0 | unchanged, larger and clearer |
| See when it is paid and to which account | 1 (Home gives only a bare state; date/account in the statement) | **0** | payout line on Home from data already read |
| See why my payout is paused and what to do | 1 to read, then 1-2 to act (blocker text only inside statement) | **0 to read, 1 to act** | attention rows on Home |
| Understand one amount ("how calculated") | 2 (Home, statement, line) | 2 | rows are the link (bigger target, labelled) |
| Dispute a line | 4 (Home > statement > line > Dispute > Send) | 4, but with focus and copy fixed; **3** if the form later moves into the sheet (not proposed now) | secondary CTA + help text |
| Change bank details | 6 (More > Payment details > Change > Continue > Save > password) | **5** (4 via a Home attention row) | drop the format step, one form |
| Change language | 4 (More > Language > option > Save) | **3** (apply on selection) | Q5 |
| Turn a notification e-mail off | 3 via the bell (bell > Channels > switch), 4 via More | 3 / 4 (count unchanged; bigger target and a "Saved" confirmation) | whole-row switch |
| Request a copy of my data | 4 (More > My data > choose > Send) | 4 | requests list first, same count |
| Download that copy later | 3 (More > My data > Download) | 3 | unchanged |
| Open a statement from Earnings | 2 (tab, row) | 2 | unchanged |

---

## 8. Open questions (product, not UX)

* **Q1** What is the member's contact path to the company (e-mail, phone, ticket)? Needed for E-04; today there is nothing in `/v1/me`.
* **Q2** An expected payout date is not in any portal API; Home can only say state and, once settled, the date. Is that acceptable (X-01 forbids promising a date anyway)?
* **Q3** Tax statements: PDF in addition to CSV?
* **Q4** German term for "dispute" ("Beanstandung" vs "Einspruch" vs "Reklamation"): legal/native review.
* **Q5** Language: apply on selection or keep the explicit Save?
* **Q6** Keep Rank as a bottom tab? Tied to doc 06 §4.2 (U6).

---

## 9. Shared change requests (for the orchestrator; area E does not edit these)

| # | File | Wanted behaviour | Why |
|---|---|---|---|
| S1 | `app/layout.tsx` (+ `package.json` asset), `styles/globals.css` | Replace the full Material Symbols font (4.0 MB) with a subset of the glyphs actually used (about 45 names across portal and shared components, plus staff features: run a repo-wide scan) or an SVG sprite; `font-display: swap` (or `optional`) and give `Icon` a fixed box (`w-[1em] h-[1em] overflow-hidden inline-block`) so ligature text can never spill. Add fonts to `statement-budget.mjs` (or report them separately). | E-01 |
| S2 | `components/status-badge.tsx` | Text 12 px minimum (today `text-[11px]`); optional `quiet` variant (no fill, icon + text) for list rows; keep tones and icons. | E-18, E-06 |
| S3 | `components/banner.tsx` | **Done at HEAD** (commit 17ca8ba "calmer banners": no `border-l-4` any more; the baseline build I captured still has it). Remaining: confirm portal pages look right with the new banner (erasure warning, dispute and payment banners) and offer a `title` as `h2` option. | E-07b |
| S4 | `components/states.tsx` | `EmptyState` compact size (`p-space-md`, no 64 px padding) and an `action` that is a 44 px link-button; `ErrorState` is English-only, keep portal's `Failure`. | E-11, E-10 |
| S5 | `components/button.tsx` / new `StickyActionBar` | A sticky-bottom action wrapper that sits above the bottom nav and the keyboard (`position: sticky` + `dvh`/`visualViewport`), for dispute and payment forms. Device test required. | E-23 |
| S6 | `styles/globals.css` | `.px-safe` (left/right `env(safe-area-inset-*)`), and toast offset `bottom-[calc(5rem+env(safe-area-inset-bottom))]` on phones in `toast.tsx`. | E-20 |
| S7 | `components/switch.tsx` | Whole row is the 56 px target (label + control), control keeps 44x24 track; keep `role=switch`, description association and the `stateLabels` prop. | E-10 |
| S8 | `components/form-field.tsx` | `LABEL_CLASS` plain variant for touch fields (sentence case, 14 px, `text-on-surface`), `Checkbox`/`RadioGroup` `touch` option (24 px control in a 48-56 px row). The portal wrappers `PortalInput/Textarea/Select` would pass it. | E-07a, E-10, E-16 |
| S9 | `components/segmented-control.tsx` | `labelHidden` (visually hidden, still `aria-labelledby`), optional per-option count. | E-13 ("Show") |
| S10 | `testing/visual/screens.json` | Portal landmark selectors (`main section h2.text-section-heading`, `[data-testid="card"] > li > a`, `main li h2`) will change with the redesign; re-point them (the harness is informational on pixels but exits 1 on missing landmarks). | risk |
| S11 | `apps/web/scripts/statement-budget.mjs` | Run it in CI for the portal page classes after the redesign (doc 06 §16.2 rule 6). | E-02 |

Everything else in §4 is inside area E's own files.

**Overlap with the working tree.** While I wrote this the orchestrator was already changing shared components (uncommitted `git diff` at the end of my run): a new `components/disclosure.tsx` (native `<details>`, 44 px summary), `CHOICE_CLASS` raised from 16 to 20 px, `SegmentedControl` documented for 2 to 5 options, `LoadingState` with a `plain` prop, max-sm 44 px fields in `form-field.tsx`. So: wherever §4 says `<details>` (earlier disputes, policy, erasure text, earlier versions) use `Disclosure`; S8 is half-done (20 px choice controls still sit in 44-66 px label rows only if the row is the label: the checkbox row is not, see E-10); S9 still needs `labelHidden`; S3 landed in commit 17ca8ba; S1, S2, S4 (compact empty state), S5, S6, S7 are untouched as far as I can see. Re-read these files before acting on the requests.

---

## 10. Files area E expects to touch

`src/features/portal/`: `shell.tsx` (nav pending state, focus, header text, safe area), `blocks.tsx` (`Failure` 44 px retry, row/list primitives replacing nested tiles), `ui.tsx`, `format.ts` (`periodLabel`, payout-line helper, rule-name fallback), `home.tsx`, `earnings.tsx`, `statement.tsx`, `statement-sheet.tsx` (focus return, `dvh`), `dispute.tsx`, `rank.tsx`, `team.tsx`, `customers.tsx`, `more.tsx`, `payment-details.tsx`, `notifications.tsx`, `my-data.tsx`, `language.tsx`, `tax-statements.tsx`, `reauth.tsx` (unchanged unless Q-security allows window reuse), `i18n/en.ts`, `i18n/de.ts`.
New small server components under `features/portal/` (for example `attention.tsx`, `payout-line.tsx`). `src/app/(portal)/portal/**/loading.tsx` (new, one per route group) and `src/app/(portal)/portal/error.tsx` (new, client).
Tests to update: `statements.test.tsx` (Home money card, alerts, statement structure, sheet), `self-service.test.tsx` (payment flow, language, notifications switcher, My data), `team-rank.test.tsx` (Team/Customers structure; TS-53 scan stays), `format.test.ts` (new helpers).
Stable hooks to keep: `data-testid` `app-header`, `card` (first card in main), `primary-action`, `reconciliation`, `withholding`; landmark names "Portal sections", "Your records", "Breadcrumb"; the import-graph guard in `statement-bundle.test.ts` (shell code must not import catalogues or staff features).

---

## 11. Risks and test plan

| Risk | Mitigation / test |
|---|---|
| New client script breaks the budget (already over, E-02) | Server components only; measure with `statement-budget.mjs` per page before/after; `statement-bundle.test.ts` stays green; any island (Mark as read, `useLinkStatus`) measured separately |
| Home shows more payout facts than today: wrong or stale state | Reuse the exact `statement.payout` the statement page renders; add tests for each payout state x blocker; no date unless `terminal_at` exists |
| Month label wrong for non-calendar periods | `periodLabel` falls back to the existing range; test with 28-day and 4-4-5 periods and a DST month in `Europe/Berlin` |
| Removing uppercase labels / side stripes breaks `testing/visual` selectors | S10; keep `data-testid` hooks |
| German legal wording | Q4 before changing `dispute.*` de strings; keep the en/de parity test |
| Apply-on-select language may switch someone into a language they cannot read | endonym labels stay and the list order does not change; Q5 |
| Skipping step-up inside the window is a security decision | default stays "always ask"; if adopted, always retry on `STEP_UP_REQUIRED` and add a test |
| Sticky bar / hiding the nav while typing behaves differently on iOS and Android | device test (real iPhone and Android) before shipping; **UNVERIFIED now** |
| TS-53 refused words in new copy | new strings pass the existing scan (`team-rank.test.tsx` lists en and de words) |

Verification plan per changed page: `pnpm exec vitest run apps/web/src/features/portal`; `pnpm exec tsc -p apps/web --noEmit`; Impeccable detector on the portal dirs (baseline run: **`[]`, no findings**, so the E-07 items come from code and screenshots, not from the detector; keep it at zero); screenshots at 390, 360, 768, 1440, en and de, `real` and `fx` (reuse `tools/`); axe at all four; target scan with `under44` empty except the documented controls; the budget script; the slow-line test (`portal-nofont.mjs` and `portal-pending.mjs`); keyboard pass (tab order, sheet close returns focus, focus after Mark read and after dispute); a screen-reader pass on Home, a statement and Dispute (**UNVERIFIED so far, no screen reader here**; doc 06 §15 says TS-54 is still open).

---

## 12. What to reuse when the Bengali, sales-focused member experience is built (doc 06; not designed here)

* **Server-rendered pages with `settle()` per section and `Failure`/`Section` blocks**: a failed widget never blanks the page (dashboard principle in doc 06 §8.1).
* **One catalogue per request handed from the server** (BUG-132) plus `translate()` with `_one/_other` plurals and `Intl` formatting; adding `bn` is a catalogue and a font, not a new mechanism. The key-parity release test is the guardrail. The plan-key translation gap (E-13) must be solved before `bn` or every rule name will be English.
* **The "Needs your attention" strip (max 3 rows, one action each)** from §4.2 is exactly the dashboard's first block in doc 06 §8.2 (ATTENTION); build it as one shared server component fed by owner modules.
* **Hero amount + payout line + whole-row link lists** are the Earnings & Balance blocks (doc 06 §12.1); keep money as `tabular-nums` Inter and the per-currency/"as of" labelling.
* **Dialog hook with `returnFocusTo`**, the line sheet and the step-up modal: the doc 06 "BottomSheet (general)" and ShareSheet should come from here, with the focus fixes of E-08 first.
* **`Idempotency-Key` renewed on payload change**, visible pending state, safe retry: doc 06 M9. Add `useLinkStatus` pending state (E-03) as the default for every nav link.
* **Hard prerequisites for a Bengali font**: fix E-01 (icon font) and E-02 (budget) first; a Bengali subset, `font-display: swap`, load only for `bn` users, line height and button wrapping per doc 06 M14.
* **Rules that carry over unchanged**: five labelled tabs, 44 px targets, no projections or leaderboards, light theme, status by text + icon.

---

## 13. Appendix: reproduction and evidence index

Run from `$QA` (`/tmp/claude-0/-home-user-network-marketing-platform/0917efa7-2fb2-5eb7-a234-0684ca6d4858/scratchpad/qa`); copies of the scripts are in `E-evidence/tools/`.

* Capture (real, empty states): `PHASE=real node portal-capture.mjs real-empty /portal /portal/earnings /portal/rank /portal/team /portal/customers /portal/more /portal/more/payment-details /portal/more/notifications /portal/more/language /portal/more/my-data /portal/more/tax-statements` (env `BASE`, `VPS=m390,m360,t768,d1440`, `LOCALE=de`).
* Fixture server: `node portal-mock.mjs &` then `cd apps/web && API_URL=http://127.0.0.1:4100 NODE_ENV=production node node_modules/next/dist/bin/next start -p 3101 &`; switch scenario with `curl 'http://127.0.0.1:4100/__scenario?name=rich|blocked|down&nav=keep|customers'`; capture with `BASE=http://127.0.0.1:3101 SCENARIO=rich ROUTES=$PWD/portal-install.mjs PHASE=fx-rich node portal-capture.mjs …`. (Both processes were stopped when the audit finished.)
* Flows: `SCENARIO=rich node portal-flows.mjs` (tab order, sheet, dispute, bank, privacy, notifications), `node portal-real-flows.mjs` (REAL language switch and preference toggle, restores both), `portal-pending.mjs` (tap feedback with a 3 s server), `portal-nofont.mjs` / `portal-nofont2.mjs` (throttled line, font missing), `portal-axe.mjs` (violation detail), `portal-slices.mjs` (scroll slices).
* Budget: `NMP_BUDGET_COOKIE='nmp_session=<value>' node apps/web/scripts/statement-budget.mjs http://127.0.0.1:3100 /portal`.
* Reports: `E-evidence/reports/portal-e-*.json` (per page and viewport: status, h1, overflow, header/nav height, under-44 and under-24 targets, font sizes, axe).

Key screenshots (all 390 unless noted): real `real-home-empty.{390,360,768,1440}`, `real-team`, `real-more`, `real-payment-details`, `real-my-data`, `real-language`; fixture `fx-home`, `fx-home-payout-blocked`, `fx-earnings`, `fx-statement-top`, `fx-statement-lines`, `fx-line-sheet`, `fx-dispute`, `fx-rank`, `fx-customers`, `fx-notifications`, `fx-payment-details`, `fx-tax-statements`, `fx-earnings-failure`; German (360) `de-home`, `de-statement`, `de-more`, `de-my-data`; flows `flow-icon-font-missing` (360), `flow-channels`, `flow-erasure`, `flow-bank-step1`, `flow-bank-stepup`, `flow-dispute-error`, `flow-dispute-sent`, `flow-explain-sheet` (768), `flow-explain-sidepanel` (1440), `flow-language-after-save`.

**UNVERIFIED list**: safe-area behaviour on a notched phone and in landscape; on-screen keyboard with the fixed bottom nav and the dispute textarea; iOS Safari CSV download; screen-reader output (VoiceOver/TalkBack); a terminated participant with data; a real committed run (all money pages used fixtures); exact length of the portal step-up window; German legal term; `useLinkStatus` on the installed Next 16.4.6 not tried; "unread" count refresh after Mark read (fixture count is static).
