# Audit D: cases, privacy, sign-in and error pages

Area D "cases-privacy-auth". Read-only round: no file under `apps/` or `packages/` was changed. Date: 2026-12-01.
Routes: `/cases`, `/cases/[id]`, `/cases/genealogy/new`, `/cases/duplicates`, `/cases/registers`, `/privacy`, `/privacy/[id]`,
`/privacy-request`, `/signin`, `/signin/vendor`, `/signin/mfa`, `/signin/enrol`, `/invitation`, `/portal/signin`,
`/portal/signin/code`, not-found, generic error/loading states.

## 0. What this audit is based on

**Observed (run in a browser against the running baseline build on :3100):** screenshots at 1440, 768 and 390 px of every
route above (signed in as compliance, support, dpo, finance, admin; unauthenticated for the auth pages), axe-core 4.10
(`wcag2a, wcag2aa, wcag21aa, wcag22aa, best-practice`), element-size probes, a keyboard Tab probe, and these flows:
staff sign-in with empty and wrong credentials; invitation link (empty, bad, valid password) then sign-in then optional
authenticator enrolment (wrong code); the forced-enrolment and MFA-verification screens (rendered with `GET /v1/me`
answered by a **mocked** response, because every seeded user is already enrolled); portal sign-in by emailed code (empty,
wrong code, right code from `var/mail`); public privacy request (empty, valid, 2 types); filing a genealogy case with
evidence; submitting it; deciding two cases as compliance (one with a **mocked** first `STEP_UP_REQUIRED` answer, retry real);
recording a privacy identity verification (real step-up) and opening the privacy case; evidence upload (bad type, good file);
403, unknown id, malformed id, 500, offline and slow-network states.

**Baseline caveat.** The server on :3100 is the baseline build. Commit `17ca8ba` (landed 18:21 during this audit:
grouped nav, `DataTable` stacks on phones by default and exposes a focusable scroll region, `Banner`/`ErrorSummary` use a full
tinted border, `PageHeader` chip after the title, `EmptyState` icon + explanation) is **in the source but not in my screenshots**.
Findings below that commit already fixes are marked "landed in 17ca8ba" and are not repeated as requests.

**Not observed (marked UNVERIFIED where used):** Firebase/Google sign-in UI (no `FIREBASE_AUTH_DOMAIN` here; code read only),
real-device behaviour (iOS input zoom, opening an `otpauth://` link), a second DPO deciding a privacy case, an overdue
case caused by real time passing, the Next.js default error page (no `error.tsx` exists; not triggered), session expiry
mid-task.

**State I created in the shared database through the app/API** (other agents will see it): staff user
`ux.firstrun@acme.example` (invited, password set, signed in once, enrolment started not confirmed; a pending role-grant request
for it exists and was **not** approved by me: my attempt to approve it with a second admin account was blocked by the
permission system and I did not retry); cases `468abbe6…` and `f4e40126…` (genealogy, both approved by compliance),
`c87ae16d…` and `4a6f2bcf…` (grievances, acknowledged), `aa2f36f8…` (duplicate review, open, one evidence file);
privacy requests `75E04C81` (access) and `78D09FDF` (correction, identity verified, case `6f437ce0…` open); a portal sign-in as DE-A.

Screenshots: `…/scratchpad/qa/shots/audit-D/` (flows, anonymous pages), `shots/auditD-empty/` and `shots/auditD-data/<role>/`
(captured pages), reports in `reports/auditD-*.json`. Scripts: `…/scratchpad/qa/d/*.mjs`.
Baseline unit tests for my directories: `pnpm exec vitest run apps/web/src/features/{auth,cases,privacy}`: 13 files, 119 tests, green.

## 1. Users, tasks, what they need

| User | Main task here | What they need first | Where they are |
|---|---|---|---|
| Compliance officer | Decide submitted cases (genealogy, duplicates, grievances, bank details) as the second person | "What is waiting for me, what is overdue?" then, per case, "what changes if I approve" | Desktop; phone when a deadline is near |
| Finance approver | Decide adjustments, write-offs, restatements, returned payments | Same, plus amounts | Desktop |
| Support agent | Prepare cases (genealogy change/transfer, duplicate, grievance) from a distributor's request, attach evidence, submit | A form that does not make them learn the data model; knowing the case is complete | Desktop, often mid-call |
| DPO | Answer data-subject requests inside a legal deadline: verify identity, state retention basis, submit; a second DPO decides | "Which request is closest to its deadline, and what is my next step on it?" | Desktop |
| Tenant admin / any new staff member | First sign-in from an invitation, then every working day | To get in quickly, and on day one to understand why a phone app is needed | Desktop for the password, phone for the authenticator |
| Distributor (portal sign-in only) | Sign in by emailed code on a phone | 6 digits in, no password to remember | Phone |
| Member of the public | Make an access/erasure/correction/portability request | To know the request went to the right company and what happens next | Phone or desktop, no account |

Roles seen in the seed (`GET /v1/me`): admin has no `/cases` in its navigation; support's navigation is People, Genealogy, Cases,
Orders, Periods; finance sees 5 case types (restatements, adjustments, write-offs, returned payments, disputes); compliance sees
10 case types (11 tabs with "All cases"); the DPO has "Privacy requests" plus Cases.

## 2. Findings (prioritised)

Severity: P0 blocks the task or exposes harm; P1 slows or misleads the main task or fails a WCAG A/AA criterion; P2 friction,
craft-floor or consistency; P3 polish. No P0 was observed.

### 2.1 Sign-in, first run, public form

| ID | Sev | Where | Evidence | Fix (section 3) |
|---|---|---|---|---|
| A1 | P1 | `/signin`, `/signin/vendor`, `/portal/signin`, `/invitation`, `/privacy-request` on phones | Inputs measured 32 px tall, **13 px** text (`font-body-sm`) on `/signin` and `/portal/signin`; `/invitation` and the public form use the same `TextInput` (code-read, not measured). The code fields on `/signin/mfa` and `/signin/enrol` are already 44 px. The portal's own forms use `TOUCH_INPUT_CLASS` (44 px, 16 px, `portal/ui.tsx:30`) but the portal **sign-in** does not. Below 16 px iOS Safari zooms the page on focus (UNVERIFIED on device). Guideline §6.9 and STRATEGY principle 5 ask for 44 px primary controls | Shared S1 + D2 |
| A2 | P1 | Sign-in error | `INVALID_CREDENTIALS` shows only "The email or password is not correct." No recovery. Locked account shows the API text "Too many failed sign-in attempts. Try again later." with no duration. There is **no password-reset path anywhere**: `reissueInvitation` refuses non-invited users (`USER_NOT_INVITED`, `apps/api/src/modules/iam/users.ts:81`), and grep finds no reset for password or authenticator in `modules/iam`. The spec lists "recover" for SC-27 (`MVP_A_SPEC.md:63`); the gap report says it was never drawn | D2 copy; **API/product gap, not a UI fix** |
| A3 | P1 | First run | See 2.4: five unexplained hops between "Choose your password" and a working session; "Step 2 / 2" is shown on the code page though step 1 never says there is a step 2; on a phone the QR cannot be scanned by the same phone | D2 |
| A4 | P1 | `/privacy-request` | The public form asks "Company: The company's sign-in name, for example acme." A member of the public has no sign-in name. With `?tenant=acme` the field disappears and the page **never names who the request goes to** ("the company"). Verified with `?tenant=acme` at 390 px | D10 |
| A5 | P2 | All 12 `AuthHeader` call sites (sign-in x2 realms, MFA x3, home-redirect, invitation x2, portal sign-in/code x2, public form x2) | Uppercase "eyebrow" with icon above the h1 ("STAFF SIGN-IN", "SECOND FACTOR", "INVITATION", "PRIVACY REQUEST") plus a "Step 2 / 2" chip: craft-floor ban | D2 |
| A6 | P2 | Invitation, sign-in, public form, case forms | Error shown twice: `ErrorSummary` titled "There is a problem" **and** the field message, even for one error. Empty password says "Use at least 12 characters." | D2 |
| A7 | P2 | `/signin` etc. | The card page asks for **Company** on every sign-in (deep link `/cases` -> `/signin?next=%2Fcases` has no tenant; observed). The auth feature stores nothing; `lib/remembered-choice.ts` (guarded `localStorage`, just added to the working tree) is the ready-made helper | D1/D2 |
| A8 | P2 | `/signin/enrol` | Three tinted panels inside the white card (nested cards), step numbers in 24 px badges; "Copy key" is a 36 px button. Failed code gives no hint about clock drift | D2 |
| A9 | P2 | Step-up dialog | "No authenticator app set up yet? **Set one up now**" is shown to every staff user, including those who must already have an app to sign in (the code handles `MFA_ALREADY_ENROLLED` with a notice, so a click is wasted; not clicked). A tinted panel sits inside the dialog | Shared S8 |
| A10 | P3 | Not-found | Signed-out visitors read "your account cannot open it" and "Go to your home page" (leads to sign-in) | D11 |
| A11 | P3 | `/signin/mfa` | "Sign out" is the only way out of the code step: wording is wrong for someone who has not signed in yet ("Use a different account") | D2 |
| A12 | P3 | `LoadingState` in `CardLayout` | A skeleton card inside the auth card (nested card) while the form loads | Shared S9 |

### 2.2 Cases list `/cases` (and registers, duplicates)

| ID | Sev | Evidence | Fix |
|---|---|---|---|
| C1 | P1 | **The page opens with 4 KPI cards that are inert**, then an 11-tab strip, a note, a filter card, and only then the queue (compliance, measured: first row at y=1256 of a 2620 px page at 390 px; y=607 at 1440 px). "Overdue 1" is a number you cannot click; finding it takes the "Overdue only" checkbox. The overdue fact is not on the row either (Due cell shows only a date) | D3 |
| C2 | P1 | Default list is **all states including decided**, newest first; no "needs me" view although the page's job for approvers is the decision queue | D3 |
| C3 | P1 | Target size: axe `target-size` = the **two 16x16 filter checkboxes** ("Assigned to me", "Overdue only") on every load. The strategy's "51" is exactly this: 36 on `/cases` (2 nodes x 3 viewports x 6 roles) + 15 on `/orders`. **With data it grows**: 7 nodes on `/cases` (5 rows: each case-name link is 151x18, below 24), 2 on `/registers`. Reproduced with `axe-page.mjs` | Shared S2, S3 |
| C4 | P2 | 11 tabs, 8 of them "0" (compliance, measured): strip 86 px (two rows) at 1440, **250 px (six rows) at 390** | D3 + S6 |
| C5 | P2 | Static summary lists all case types for every role. Finance (5 types) reads genealogy changes, transfers, privacy requests it cannot open (screenshot `auditD-data/finance/cases.desktop.png`) | D3 |
| C6 | P2 | Empty state says "No cases match these filters" with no filter applied (first use) and has no explanation or next step. Same on `/privacy` | D3 (`EmptyState` icon/description landed in 17ca8ba; copy not used) |
| C7 | P2 | Header actions for compliance: two secondary links and **"Record grievance" as the primary**; compliance's job is deciding. Primary is chosen by create permission, not by task | D3 |
| C8 | P2 | 768 px: 7 columns in 720 px; "Dec 1, 2026, 6:26 PM" wraps to **4 lines**, "By another user" to 2, all rows ~107 px | S3 (nowrap dates) + D3 |
| C9 | P2 | Phone stacked rows list "Assigned —" and "Due —" for every row (landed in 17ca8ba: title row; empty lines remain) | S3 |
| C10 | P3 | Filter bar: the checkboxes sit in the grid with `items-end`, so at 768 "Overdue only" drops under the select unevenly | D3 |
| C11 | P2 | Registers: grievance rows carry a 6-line Deadlines cell including the internal rule id "e2e-grievance@2020-01-01"; table card sits inside a tab card inside the page (nested cards); on phones the `dl` is right-aligned ragged | D7 |
| C12 | P3 | `/cases/duplicates` for compliance shows a one-tab strip ("Duplicate investigation") that only exists to link back | D6 |
| C13 | P2 | Recording a grievance for DE/NL/DEMO: API 422 "The market pack keeps no grievance register for this received date." (reproduced by API calls as support; only AT accepted one). Jargon, no recovery, and the dialog does not say which markets can take one before the form is filled | D3 copy |

### 2.3 Case detail `/cases/[id]` (checked as preparer, decider, grievance, duplicate, privacy)

| ID | Sev | Evidence | Fix |
|---|---|---|---|
| D1 | P1 (phones, tablets) | **Decision-critical content is last when the page is one column.** DOM order is Subject, Evidence, History, then Effect preview and Separation of duties. Measured on a submitted genealogy case at 390 px: proposal at y=251, evidence 579, history 708, **effect preview 1067**, duties 1359 of 1483, so the decider scrolls about 800 px to see what changes. On desktop the effect sits in the right column beside the proposal (both at y=190), so it is a phone/tablet problem | D4 |
| D2 | P1 | The page never says where the case is and what the viewer can do. Support after submit sees only a red "Withdraw"; compliance sees "Assign" as the header action while the real action (Approve/Reject) is in a pinned bar | D4 |
| D3 | P1 | Pinned `ApprovalBar` is **137 px tall at 390** (16% of the screen): preparer line, a "Can decide: Compliance Officer (compliance@acme.example)" row and two buttons. The same "Can decide" sentence is also in the Separation-of-duties card; "Prepared by" is repeated in the card and the history | D4 + S4 |
| D4 | P1 | Destructive **"Withdraw" sits directly next to the primary "Submit for decision"** (open case) and alone in the header of a submitted case (preparer). Mis-tap risk on a phone; withdrawing needs a reason dialog, so no data loss, but it is the wrong place | D4 |
| D5 | P2 | Decision dialog ("Approve this genealogy change") does not restate the subject: on a phone it is a full-screen sheet over the page, so the approver writes the reason without seeing the proposal. Focus lands on the **Close** button, not the reason field (probe: first focus "Close dialog", Tab goes to the textarea) | D4 + S12 |
| D6 | P2 | Step-up: the action dialog is closed and a second dialog opens ("Confirm with your authenticator app"), then the decision completes (verified with a mocked first answer; real step-up also verified on the privacy verification). Two dialogs for one decision; the step-up one takes focus on its code field (verified); after the decision focus ends on `main` | S8 (note) |
| D7 | P2 | Open-case "Add evidence" is a full drop zone (165 px) + note + button even when 1 file is attached; after "Attach evidence" focus falls to `BODY` (verified) because the case reloads and the form remounts | D4 + S5 |
| D8 | P2 | "Subject and proposal" card has a left accent bar (`case-detail.tsx:298`, `border-l-4 border-l-primary`): craft-floor side-tab. Overdue shown three times (banner, header summary, deadline chip) | D4 |
| D9 | P2 | Actor names are "another user" in every row (list "By another user", history, duties). Code comment: case APIs return user ids and non-admins cannot list users (`format.ts:personName`). A decider cannot see who prepared what | **API follow-up** |
| D10 | P2 | Duplicate case page offers "Submit for decision" while "Proposed outcome: Not chosen yet" (the outcome is saved on `/cases/duplicates`). Whether the API then refuses is UNVERIFIED | D6 |
| D11 | P3 | Titles "Genealogy change 468abbe6" (type + id); the subject, the useful part, is in the body. Browser tab title is the generic "Case" for every case | D4 |
| D12 | P3 | `/cases/not-a-uuid` shows "This page could not be loaded: The request is not valid. Try again" (a retry cannot help; privacy detail already guards with `isUuid`) | D11 |
| D13 | P3 | 10-11 px text: evidence meta (`case-detail.tsx:152`), ApprovalBar chip (`approval-bar.tsx:28`) and blocked reason (`:30`) | S4, D4 |

### 2.4 Forms and dialogs (genealogy new, adjustment, grievance, verify identity, privacy submit)

| ID | Sev | Evidence | Fix |
|---|---|---|---|
| F1 | P2 | **Stale errors.** After a failed submit, fixing a field does not clear its error or its entry in the summary. Verified: all four fixed (position, parent, reason, evidence) and "Choose a reason." still showed red beside "Participant request" with the summary listing all four. Errors are recomputed only on submit (`CaseForm.submit`, `genealogy-case-page.prepare`) | D5 |
| F2 | P2 | Pickers need type, **Search**, **Choose** per field (6 actions for two positions). The Search button is 32 px; the result `Choose` is 28 px | D5 |
| F3 | P2 | Form vocabulary is the data model: "EFFECTIVE APPLICATION" (Change/Correction), "TREE", "Position to move", "Proposed parent"; segmented options wrap ("Correction (back-dated)") and the unselected option has no visible container | D5 |
| F4 | P2 | A third nav item "Duplicate investigation" sits on the genealogy form's tab strip: it is another task | D5/D6 |
| F5 | P3 | File error reads "bad.txt is not a .pdf or .png or .jpg or .jpeg file." | S5 |

### 2.5 Privacy

| ID | Sev | Evidence | Fix |
|---|---|---|---|
| P1 | P1 | Answering one request takes **three pages and 15 interactions** (measured, section 5): list, request page (verify), case page (submit with retention basis). The request page's real next step, "Verify identity", is a 28 px `sm` button inside a card header; the header's only action is "Open the case to submit" (secondary). Two references for one request ("Correction request 78D09FDF" vs "Privacy request 6f437ce0"); the case page's subject is the lowercase short id "78d09fdf" | D9 |
| P2 | P2 | List: 4 KPI cards, one reads "Due soon —  No escalation days configured" (a settings gap shown as a metric, jargon "escalation days"); first-use empty state wrong as C6 | D8 |
| P3 | P2 | Detail uses `RecordCard` (icon + heading band) for 4-5 same-size sections (Request, Requester, Corrected values, Identity verification, Export): same-size icon+heading cards; rows "Retention basis: Not given", "Outcome: Not decided" before anything exists; `RecordCard`/`Facts` live in `features/people/ui.tsx` (owner C) | D9 |
| P4 | P3 | `DeadlineText` sets whole sentences in mono ("Set when the identity is verified") | D8 |
| P5 | P2 | Public confirmation: reference in 12 px mono, light green on dark green, no Copy, no next step, does not echo the email address the answer goes to | D10 |
| P6 | P3 | Verify dialog: first option "Identity document attached to the case. Attach the identity document to the case first" sends the DPO away from the dialog | D9 |

### 2.6 Generic states

| ID | Sev | Evidence |
|---|---|---|
| G1 | P2 | No `error.tsx`, `global-error.tsx` or `loading.tsx` anywhere under `apps/web/src/app` (`find`). A render exception would fall to Next's default page. Not triggered here: UNVERIFIED |
| G2 | P3 | Page `<title>`: "Case", "Privacy request" for every detail page |
| G3 | good | 403, unknown id, 500 (with reference), offline ("Cannot reach the service…" + Try again) and slow (skeleton rows) all render sensibly inside the shell; filters survive a failed table load |

## 3. Per-page redesign

Common rules for every page below: no eyebrow, no side-tab bars, no card inside a card, one primary action, 44 px controls
on card pages and phones, errors name the problem and the way out, shortcuts do not change the API calls.

### D1. `/signin`, `/signin/vendor` (staff and vendor sign-in)

Structure, one line: h1, one sentence, 3 fields (company remembered), one button, one help line.

- Remove the eyebrow and the lock icon header. Title **"Sign in"** (vendor: "Sign in to the operations console"); sentence: "Use your work email address and password." With `?tenant=acme`: "Signing in to acme."
- Fields, all 44 px / 16 px: **Company sign-in name** (prefilled from `?tenant`, else from the last company used on this device via `lib/remembered-choice.ts` (guarded `localStorage`; accept only what `tenantSlug()` accepts), per-viewer convenience only; helper "Remembered on this device. Not yours? Edit it."), **Email address**, **Password** with a "Show password" / "Hide password" toggle (`aria-pressed`).
- Autofocus the first empty field (company, else email).
- Errors: one failed attempt = one `Banner` (danger), title "We could not sign you in", body "The email address or password is not correct. Check both and try again." Field-level errors only for empty fields ("Enter your email address, for example name@company.com", "Enter your password"); `ErrorSummary` only when two or more fields fail. Locked: "Too many failed attempts. Wait a few minutes, then try again. If you are still locked out, ask your administrator."
- Help line under the button: "Forgotten your password or locked out? Ask your administrator." (no promise of a reset link: none exists, see A2).
- Signed-out notice: "You were signed out. Sign in again to continue where you were." when `?next` is present.
- 390 px: card has 16 px gutter already; stack is unchanged; no horizontal scroll.
- States: loading ("Signing in…" on the button), network error (existing text is good), Firebase block unchanged (UNVERIFIED), `reason=signed_out`.

### D2. First-run: `/invitation` -> `/signin` -> `/signin/enrol` -> `/signin/mfa`

Structure, one line: one explained path (password, sign in, authenticator, code), each screen saying what it is and what comes next.

1. **Invitation form.** h1 "Choose your password"; sentence "{company} invited you to the staff application. After this you will sign in and, if your role needs it, set up an authenticator app." (company = the `?tenant` slug; no display name is available before sign-in). Fields "New password" (helper "At least 12 characters."), "Repeat the password"; both with the show/hide toggle. Button "Set password". Errors per field, no summary when one error.
2. **Done.** h1 "Password set"; body "Next, sign in with your email address and this password." Button "Continue to sign-in" (existing target keeps `?tenant`).
3. **Signed in, role needs a factor** (`mfa.required && !enrolled`): h1 "Set up your authenticator app"; body "Your role needs a second step when you sign in: a 6-digit code from an app on your phone. It takes about two minutes." A numbered list previews the three steps ("Install an app such as Google Authenticator, Microsoft Authenticator or 1Password", "Add this account: scan the QR code or type the key", "Enter the 6-digit code"). Primary "Start set-up", secondary "Sign out" (forced) or "Not now" (optional, unchanged logic). The click is kept: enrolment still starts on the user's click, so reloads never replace a secret.
4. **Enrolment.** Steps as plain sections separated by hairlines, **not tinted cards**. Phones (coarse pointer): lead with "Open in authenticator app" (a link to the existing `otpauth_uri`; UNVERIFIED on devices) and put the QR under "Scan from another screen"; desktop leads with the QR. Failed code: existing "The code is not valid. Enter the current code from your app."; from the second failure add "Codes change every 30 seconds. If it keeps failing, check that your phone's date and time are set automatically." Success toast: "Authenticator app set up. You will enter a code each time you sign in."
5. **Verify** (`/signin/mfa`): h1 "Enter your 6-digit code"; no chip. Identity as one line: "Signing in as Frida First-Run, Compliance officer" with link "Not you? Use a different account" (the sign-out). Field "Authenticator code", helper "Codes change every 30 seconds.", button "Verify and continue". Autofocus stays.
6. **No role** (`HomeRedirect`): add the account line ("Signed in as Frida First-Run, ux.firstrun@acme.example") and "Ask your administrator to give you a role, and tell them this email address." Button "Sign out".

Phone: single column, 44 px controls; the verify screen fits in 390x844 without scroll (verified for the current layout).
Open question: automatic submit on the sixth digit would save a tap, but each wrong code counts towards the lockout; recommend manual submit until product decides.

### D3. `/cases` (list)

Structure, one line: header with a live summary, an attention strip that doubles as filter, a type select, the queue.

- Header: h1 "Cases"; summary built from the counts already loaded: "2 waiting for a decision, 1 overdue." (finance: only its types). Drop the static paragraph. Actions: only the creating action the role has as primary ("File genealogy case", "New adjustment"); for roles that mostly decide, **no primary**; "Duplicate investigation" and "Registers" stay secondary links.
- Attention strip (replaces the 4 inert `KpiCard`s): three buttons with counts that set the filter, "Waiting for decision 2", "Overdue 1", "Open 1" (`aria-pressed`), plus a plain "Decided in the last 30 days: 2" link-text that sets State to decided. Same `GET /v1/cases/counts`. Needs S7.
- Overdue block: when the overdue count is above 0, show up to 5 overdue rows above the queue ("Overdue: 1") (one extra `GET /v1/cases?overdue=true&limit=5`); a row opens the case.
- Filters in one row: **Type** (select, options "All types", "Genealogy changes (3)", … zero-count types last), **State**, "Assigned to me" (24 px+ checkbox). The 11-tab strip goes away (a Select, so it costs one line on a phone instead of six).
- Default view: for users who can decide any type, State = waiting for decision; others, open. A visible "Show decided" in the State select keeps history reachable.
- Table columns: Case (type, short id, "Assigned to you"), Subject, Reason, Due (text: "Overdue by 2 days" in danger text with the existing blocked badge, "In 3 days", or nothing), State. "Opened by" moves under the case title. Dates `whitespace-nowrap`.
- 390 px: card per case: title (type) + state badge, subject, reason, due line; empty fields not rendered (S3).
- Empty, first use: title "No cases yet", text "A case is a change that needs a second person's approval, for example a sponsor change, a manual adjustment or a privacy request. Cases you open or are asked to decide appear here." with the primary the user is allowed. Empty, filtered: "No cases match these filters" + "Clear filters" button.
- Record grievance dialog: on `REGISTER_NOT_ENABLED` say "Grievances cannot be recorded for {market} on that date: its market pack keeps no grievance register. Choose another market, or ask a compliance officer to check the pack."
- Loading skeleton rows, 500 and offline states stay (verified good).

### D4. `/cases/[id]` (case detail)

Structure, one line: title and status sentence, what changes, evidence, who, history; decision at the top on desktop, pinned and slim on phones.

- Title: "{Type}: {subject}" (genealogy: "Genealogy change: P-3 under P-2"), short id as the `PageHeader` chip after the title, `<title>` includes both.
- **Status sentence** under the title (this replaces the three overdue/prepared/can-decide repeats):
  - open, preparer: "Not submitted yet. Attach the evidence, then submit it for a decision." with a 2-item check (Evidence attached, Proposal complete).
  - submitted, decider: "Waiting for your decision. Prepared by {name} on Dec 1."
  - submitted, preparer or contributor: "Waiting for a Compliance officer. You prepared this case, so you cannot decide it." (reuses `involved` / `firstApprover` logic untouched)
  - overdue: "Overdue since Dec 1."
  - decided: "Approved on Dec 1 by {name}. The change is applied." (names limited by D9/API)
- Actions: header carries the state's action. Decider on desktop: **Approve** (primary) and **Reject** (secondary) in the header **and** the pinned bar only below `lg`; "Assign" becomes a text action in the people line. Preparer: "Submit for decision" primary. **"Withdraw" leaves the button row**: a text button "Withdraw this case" in the people section (same dialog and API).
- Content order (single column on phones, 7/5 on desktop): 1 **What changes** (merge "Subject and proposal" and "Effect preview": current -> proposed, the checks, committed-period warning, amounts) 2 Evidence (list; "Add evidence" is a button that reveals the drop zone, shown open only when none is attached) 3 People and rules (one line: "Opened by {x}, submitted by {y}. Can decide: Compliance officer (…)" the single place for it) 4 History (collapsed `details`, shows the last event; "History (3 events)").
- Remove the accent bar on the proposal card; the overdue banner stays only for submitted+overdue, once (the header chip and summary no longer repeat it).
- Decision dialog: title "Approve: move P-3 under P-2" (generic: "Approve this {type}: {subject}"), the recap line, consequence sentence (existing copy), **Reason** field focused on open, label "Reason", helper "Kept in the case history. Up to 500 characters.", buttons "Cancel" and "Approve change" / "Reject change" (verb + object; dispute and grievance keep their own labels). The dialog's note "You may be asked for a code from your authenticator app" stays.
- Evidence attach: after success keep focus on the evidence heading (or the new file link); do not drop to `BODY`.
- 390 px: pinned bar shows only the two buttons (44 px) and one 12 px line ("Prepared by …" only if the viewer is blocked); it is 64 px instead of 137 px. Content bottom padding follows the bar height.
- Variants: grievance replaces "What changes" with Deadlines (existing card); dispute and privacy keep their effect components; duplicate: the primary stays disabled with the reason "Choose a proposed outcome first" until `payload.proposed_outcome` exists (UNVERIFIED that the API refuses today; the UI rule only mirrors the page that sets it).
- States: loading, 403/unknown id -> `NotAvailable`, malformed id -> `NotAvailable` (UUID guard), 500 -> `ErrorState` with reference.

### D5. `/cases/genealogy/new`

Structure, one line: what, where to, when, why, evidence; errors clear as you fix them.

- Nav strip shows only the two tasks (sponsor and placement change, ownership transfer); "Duplicate investigation" is reached from `/cases`.
- Order and words: "What do you want to do?" radio (not segmented): "Change from a date" / "Correct a past mistake (back-dated)"; "Which tree?" radio "Sponsor tree" / "Placement tree"; "Position to move"; "Move it under" (was "Proposed parent"); "Starts on (UTC date)" for change / "Correct from" for correction; "Reason"; "Statement" optional; "Evidence".
- Search pickers search as you type (250 ms debounce, 2+ characters, Enter still works) and each result row is the choose target (44 px); the Search button stays for pointer users.
- Validation: clear a field's error and its summary line when the field changes; the summary lists only what is still wrong; `aria-invalid` removed with the message.
- Submit "Open genealogy change case" unchanged; after success the case page's status sentence says "Next: submit it for a decision".
- 390 px: one column, radios replace the two-line segmented options.

### D6. `/cases/duplicates`

- Show the strip only when the user has 2 or more links; otherwise nothing (compliance sees none).
- Below `xl`, choosing a review opens the comparison in a `Drawer` (the panel today sits below the queue and a tap gives no sign that anything changed).
- "Determination": the primary "Submit for decision" appears once an outcome is saved (existing), the case page mirrors it (D4).

### D7. `/cases/registers`

- Grievance table, 4 columns on desktop: Grievance (link), Complainant/market, Deadlines (two lines: "Acknowledge by Dec 2 · done Dec 1 (late)", "Resolve by Dec 30 · overdue"), State (existing badge + Overdue). Outcome, escalations and pack rule move to the case page; pack rule id is removed from the table (internal identifier).
- One surface: tabs and filters are not wrapped in a second card; "Export register" joins the header actions.
- 390 px: card = grievance id + state badge, complainant, two deadline lines.

### D8. `/privacy` (list)

- Header summary from loaded data: "2 need identity verification, 0 overdue." Primary "Record a request" stays.
- The 4 KPI cards become an attention strip of filters: "Not verified 2", "Overdue 0", "Due soon" (only when `privacy.policy` has escalation days; otherwise a single line "Set escalation days in settings to see requests that are close to their deadline" for users who can open settings), "All open 2".
- Deadline text in the body font ("Overdue by 3 days", "5 days left", "Starts when identity is verified"); danger/warning keep their icon-less text plus the existing tone.
- Empty first use: "No privacy requests yet" / "Requests arrive from the portal, from the public form and from you. The public form address is {origin}/privacy-request?tenant={slug}." with a "Copy link" button (slug from `me.tenant.slug`). Filtered empty keeps the current words + "Clear filters".
- Row = link target; the same S3 change.

### D9. `/privacy/[id]` (request)

Structure, one line: the request, where it stands, the one next step.

- Top: a 4-step progress line under the title (Verify identity, [Enter corrected values for corrections], State retention basis and submit, Another DPO decides) built from `verified_at`, `case_state` and `outcome`; the current step has the button. Copy: "Next: verify who is asking. The deadline starts when you do."
- "Verify identity" is a normal-size primary in that line (not an `sm` button in a card header). After verification the primary becomes **"Submit for decision"**, opening the same `PrivacySubmitDialog` (PATCH retention basis, then `POST /v1/cases/:id/submit`; the privacy request already carries `case_id`), so the DPO no longer needs the case page for the happy path. "Case record" stays as a text link.
- Sections without icon bands: "Request" (type, channel, received, deadline; requester details inline, with the existing "Reading these details is recorded in the audit log."), "Identity" (only after verification), "Corrected values" (corrections only), "Erasure" / effect preview, "Export". Empty rows (retention basis, outcome) are not rendered until they have a value.
- One reference: use the request reference (78D09FDF) as the id everywhere, show the case id only as "Case record 6f437ce0".
- Verify dialog: method list keeps the API's rules; for "document" the helper becomes "Attach the identity document on the case record first" with the link (as today) but the radio is the last option, not the first.
- Phone: stacked sections; primary full width.

### D10. `/privacy-request` (public form)

Structure, one line: who it goes to, what you ask, who you are, then send; a clear receipt.

- No eyebrow. h1 "Make a privacy request"; sentence "Tell us what you want and how to reach you. The company checks your identity before it answers."
- Recipient: with `?tenant` show "Request to: acme" (read-only text, since no display name is available pre-auth: API follow-up). Without it, the field is "Which company is this for?" with helper "Use the name in the link or letter you were given, for example acme. If you do not have one, ask the company that sent you here."
- Type legend "What would you like to do?" options "Get a copy of my data (access)", "Correct my data", "Erase my data", "Take my data elsewhere (portability)"; the existing helper sentences stay.
- Email helper: "We reply to this address. Check it carefully." Member reference: "Distributor or customer number (optional)".
- Confirmation: h1 "Request received"; the reference at 20 px mono with a "Copy reference" button; "Keep this reference and quote it if you contact the company about this request. The company will check your identity and reply to {email}." No promise of a receipt email (UNVERIFIED that one is sent). The neutral rule stays: the page never says whether the company knows the person.
- Phone: 4 radio rows (about 330 px) then 4 fields; fine at 390 (verified). 44 px controls (S1).
- Open question for legal: add a one-line notice about what the details are used for.

### D11. Not-found, error, loading

- `NotAvailable`: "Page not found" / "This page does not exist, or your account cannot open it. If you followed a link, check that you are signed in with the right account." Button "Go to the home page".
- Malformed id on `/cases/:id` -> same `NotAvailable` (UUID guard like privacy).
- Add `app/error.tsx` + `app/global-error.tsx` (S10): "This page hit a problem" / "Try again. If it keeps happening, tell support this reference: {digest}." buttons "Try again", "Go to the home page".
- Card pages: `LoadingState` without its own card (S9).

## 4. Accessibility problems (WCAG 2.2 AA)

| # | Problem | Evidence | Criterion | Fix |
|---|---|---|---|---|
| 1 | 16x16 checkboxes under 24 px with no spacing | axe `target-size`, 2 nodes per `/cases` load | 2.5.8 | S2 |
| 2 | Table-row links 151x18 and 58x16 | axe with data: 5 nodes `/cases`, 2 `/registers` | 2.5.8 | S3 |
| 3 | Inputs 32 px / 13 px on card pages | probe: `signin-*`, `portal-*` 32 px, 13 px | 2.5.8 (mobile target), iOS zoom | S1 |
| 4 | Stale `aria-invalid` and summary entries after correction | genealogy form screenshot `gen-3-filled` | 3.3.1, 4.1.3 | D5 |
| 5 | Dialog first focus on Close | probe on decision dialog | 2.4.3 (APG dialog: first useful control) | S12 |
| 6 | Focus to `BODY` after "Attach evidence" | probe after attach | 2.4.3 | D4 |
| 7 | `TabPanel` is a Tab stop (`tabIndex=0`) although it contains focusable controls | Tab probe stop 5 on `/cases` | APG tabs | S6 |
| 8 | Row links use the browser default 1 px ring, everything else a 2 px primary ring | probe `outline` values | 2.4.7 (consistency) | S3 |
| 9 | 10-11 px text in ApprovalBar and evidence meta | code lines above | 1.4.4 legibility | S4, D4 |
| 10 | Step-up dialog closes the action dialog and shows a second one (the page behind is not the context the user was writing in) | `decide-after-submit.mobile` | cognitive load | note S8 |
| 11 | Same-page duplication of one fact (three overdue mentions, two "Can decide") | screenshots | 3.2 consistency | D4 |
| 12 | Single-element nav landmark (`Sc08Nav` with one tab) | `/cases/duplicates` | 1.3.1 (noise) | D6 |

Checked and fine: one `h1` per page and `h1 > h2` order on every captured page; axe `color-contrast`, `label`, `aria-*`,
`region`, `landmark` clean on all captured pages; `FormField` links label, helper and error (`aria-describedby`, `aria-invalid`);
`ErrorSummary` takes focus and links to fields; code field allows paste/autofill (`autocomplete=one-time-code`,
non-digits stripped); no paste-blocking on password fields (3.3.8); decision dialog Tab wraps and Escape returns focus to the
opener; `motion-safe` on animations; radio rows have 50 px label hit areas (the 16 px input is not the target).

## 5. Clicks to complete, before and after

"Interactions" = clicks, taps and field entries. Before = counted from the scripted Playwright runs on the baseline (minimal path,
validation detours removed; navigation included); after = estimate from the proposal, not a measurement.

| Task | Before (measured) | After (proposed) |
|---|---|---|
| Sign in with MFA, returning user | `/signin`: company, email, password (3 fields) + Sign in + code + Verify = **6**, 2 page loads | company remembered (`lib/remembered-choice.ts`): **5**; with a password manager filling email and password: 3. Auto-submit on the 6th digit would remove one more (open question) |
| First sign-in from an invitation to a working session | password, repeat, Set password, Go to sign-in, email, password, Sign in, Set up authenticator, code, Confirm = **10**, 4 page loads, plus switching to the phone; 5 unexplained points (no next step stated, step chip without step 1, company asked again, phone cannot scan itself, "No pages" screen without identity) | **10** interactions, same 4 loads, 0 unexplained points; on a phone "Open in authenticator app" removes the cross-device scan |
| Find an overdue case (compliance) | sidebar Cases, tick "Overdue only", open row = **3**; the KPI that shows "1" is inert; the row has no overdue marker | Cases, open the row in the Overdue block = **2** |
| Decide a case (compliance, approve) | Cases, open row, Approve, reason, Approve in dialog = **5**; with step-up +2 (code, "Confirm and continue") = **7** (step-up verified with a mocked first answer); default list shows decided cases too, so with several types add State select = up to 7-9 | Cases (default "Waiting for decision"), open row, Approve, reason, Approve change = **5**; step-up in place of a second dialog: +1 = **6** |
| Answer a privacy request (DPO, correction, to the point of submitting) | Privacy requests, open request, Verify identity, method, search text, Search, Choose, note, Record verification, step-up code, Confirm, Open the case, Submit for decision, retention basis, Submit = **15**, 3 pages | same steps minus the Search click and the case-page hop = **13**, 2 pages (verify and submit on the request page) |
| File a genealogy change (support) | Cases, File genealogy case, position text, Search, Choose, parent text, Search, Choose, reason, statement, evidence file, Open case = **12** (statement optional: 11) | live search removes 2 Search clicks = **10** (9 without the statement) |

## 6. Shared change requests

Already landed in `17ca8ba` and therefore not requested: grouped navigation, `DataTable` phone stacking by default and focusable
scroll region, `Banner`/`ErrorSummary` side bars, `PageHeader` chip placement, `EmptyState` icon/description.

| # | Where | Wanted behaviour | Why (finding) |
|---|---|---|---|
| S1 | `components/form-field.tsx` | `touch` prop on `TextInput`, `Select`, `TextAreaField` (the `TOUCH_INPUT_CLASS` look: 44 px, 16 px text), applied by default inside `CardLayout` through context, so no caller adds a conflicting `h-11` to `h-8` | A1, A4; `portal/ui.tsx` already builds its own |
| S2 | `components/form-field.tsx` `Checkbox`, `RadioGroup` | Input at least 24x24 (`h-6 w-6`) or 20 px with a 24 px hit area; row `min-h-8` and the whole row clickable | C3 (the "51") |
| S3 | `components/data-table.tsx` | (a) `rowHref` or a stretched first-column link (`::after` over the row) so the row is the target (>=44 px) and keeps one focus ring in the shared style; (b) column option `phone: 'hide-empty'` so "—" lines are dropped in stacked cards; (c) date cells `whitespace-nowrap` helper | C3, C8, C9, A8 (focus ring) |
| S4 | `components/approval-bar.tsx` | `compact` below `md` (buttons plus one line); 12 px minimum for the chip and blocked reason; optional `approvers` hidden when the page shows it | D3, D13 |
| S5 | `components/file-drop-zone.tsx` | Wording "Choose a PDF, PNG or JPG file up to 10 MB."; `compact` mode (button + file name) for "Add evidence"; keep focus after choose | D7, F5 |
| S6 | `components/tabs.tsx` | Below `md` render the same tabs as a `Select`; do not make `TabPanel` a Tab stop when its first child is focusable | C4, a11y 7 |
| S7 | `components/kpi-card.tsx` (or a new `StatTile`) | `href` or `onSelect` + `aria-pressed` so a figure can be the filter (the catalogue already lists `href?`) | C1, D8 |
| S8 | `components/step-up-modal.tsx` | Hide "Set one up now" when the user is enrolled (pass `enrolled` from `useMe`); drop the inner tinted panel; if feasible keep the action dialog visible behind instead of closing it | A9, D6 |
| S9 | `components/states.tsx` | `LoadingState plain` (no card) for use inside `CardLayout`; `NotAvailable` wording above | A12, A10 |
| S10 | `app/` root | `error.tsx` and `global-error.tsx` using `ErrorState` (digest as reference, Try again, Home) | G1 |
| S11 | `components/page-header.tsx` | Optional `status` line (sentence) rendered under the title before `summary`, so case pages need no custom block | D2 |
| S12 | `components/modal.tsx` (`useModalDialog`) | When no `[data-autofocus]` exists, focus the first form control before the Close button | D5, a11y 5 |

Note: at the end of this audit the working tree shows uncommitted edits to `approval-bar`, `button`, `data-table`, `file-drop-zone`,
`filters-bar`, `form-field`, `kpi-card`, `modal`, `page-header` (and a new `lib/remembered-choice.ts`). I read these files before those
edits, so S1-S7 and S12 may already be partly done: re-read them before implementing area D and strike what landed.

Cross-owner dependencies (need the orchestrator to arbitrate; D must not edit these):
- `features/portal/i18n/{en,de}.ts` (owner E) holds **all** `auth.*` and `invitation.*` strings D renders (`auth.eyebrow`, `invitation.password_short`, `auth.code_wrong`, …). New copy needs en and de; the two eyebrow keys become unused. Proposal: assign the `auth.*` and `invitation.*` keys to D, or let D add keys and E review.
- `features/admin/form-dialog.tsx` (owner A): `FormDialog` and `TextAreaField` do not forward autofocus; with S12 no change needed, otherwise a prop.
- `features/people/ui.tsx` `RecordCard`/`Facts` (owner C): D9 stops using the icon-band `RecordCard`; if kept shared, C owns its redesign.
- `features/admin/resource.ts` (`usePagedList`) and `features/markets/*` (evidence hooks, `DocumentLink`) are imported by D unchanged.

API/product follow-ups (outside this round, listed so nobody promises them in copy): password reset and authenticator reset for active
users (A2); `display_name` for case actors for non-admins (D9); tenant display name before sign-in for the public form (A4/D10);
a market capability flag for the grievance register (C13); an order or `sort=due` option on `GET /v1/cases` and a counts route for
privacy requests (the KPIs are counted from the first 200 rows, `privacy-list.tsx`).

## 7. Risks to business behaviour and tests

Behaviour that must not change: separation of duties (`contributorsOf`, `involved`, `firstApprover`, the "second approver"
progress line), step-up retry with the same `Idempotency-Key` (`ReasonDialog`, `FormDialog`), one key per identical case body and one
per chosen file (`CaseForm`), create-then-attach evidence order and the "case opened, evidence not attached" recovery banner,
privacy PATCH-then-submit with the retention basis, `ERASURE_DEFERRED` wording, support-session `readOnly` guards on every new
button, audited reads (requester details, export, register export), the public form never revealing whether the company knows the person,
the portal sign-in answering alike for every email, server-decided navigation.

Tests that cover the code (baseline: all green) and what a proposal would deliberately change:

| Area | Test file (tests) | Assertions a proposal touches |
|---|---|---|
| Staff sign-in | `auth/sign-in-form.test.tsx` (9), `firebase-sign-in.test.tsx` (10) | `getByLabelText('Company')`, `role=alert` containing the API sentence (a banner keeps it), summary behaviour for one error |
| MFA | `auth/mfa.test.tsx` (6) | `getByText('Step 2 / 2')` (line 86: removed on purpose), focus on code field (kept), enrol steps, "Not now" |
| Invitation | `auth/invitation-form.test.tsx` (9) | catalogue strings, token from fragment, outcomes |
| Portal sign-in/code | `auth/portal-sign-in.test.tsx` (15) | read-only company, "The email or password is not correct.", step chip text |
| Redirect | `auth/home-redirect.test.tsx` (3) | "No pages…" copy |
| Cases | `cases/cases.test.tsx` (11), `b5-cases.test.tsx` (8), `grievances.test.tsx` (9), `money-cases.test.tsx` (11), `restatement.test.tsx` (5), `sc08.test.tsx` (11) | `testid=kpis` text ("Open3", "Waiting for decision3"), **tab roles and names** ("All cases 6 undecided", `Disputes`, `Privacy requests`, `Restatements`), "Counts on the tabs are undecided cases…", "No cases match these filters", "Record grievance" buttons, genealogy picker and segmented control queries |
| Privacy | `privacy/privacy.test.tsx` (12) | list KPIs, deadline texts, detail actions, public form incl. `TENANT_NOT_FOUND` |
| Shared | `components/{form-field,modal,interactive,display,data-table}.test.tsx` | `display.test.tsx:89` covers the `PageHeader` chip; S1-S12 touch these |

Not covered by any test: `CardLayout`, `NotAvailable` on the card pages, `AuthHeader`, the ApprovalBar on phones, the step-up modal's
content, anything responsive. Add: a render test per auth page for "no eyebrow, one h1", a test that a corrected field loses its
error, one for the status sentence per state and role, one for `UUID` guard, one for the overdue block.

Other risks: the Stitch fidelity harness (`testing/visual`, SC-27, SC-06, SC-15, SC-41 results) will flag the removed eyebrow and chip;
that is a deliberate departure per STRATEGY (structure wins over the drawing) and should be recorded, not "fixed back". Keep
`data-testid` values `primary-action`, `card`, `kpis` (if the strip keeps the id), `add-evidence`, `committed-periods`, `deadlines`,
`investigation`, `approval-progress`, `request-reference`. Replacing 11 tabs by a select changes URL state (`?type=` stays).
Remembering the company stores a tenant slug only through the guarded helper; it degrades silently when storage is blocked.
The one-extra-request overdue block adds a GET per `/cases` view (cheap, same permissions).

## 8. Files I expect to touch (after the shared items land)

`features/auth/{auth-card,sign-in-form,mfa,invitation-form,portal-sign-in,portal-code,home-redirect}.tsx` and their tests (new local
`password-field.tsx`);
`features/cases/{cases-page,case-detail,case-actions,case-form,genealogy-case-page,duplicates-page,registers-page,pickers,grievance,effect-preview,format}.tsx|ts` and
the cases tests; `features/privacy/{privacy-list,privacy-detail,privacy-dialogs,public-request-form,format}.tsx|ts` and `privacy.test.tsx`;
`app/(card)/**`, `app/(card-wide)/**`, `app/not-found.tsx`. New: `features/cases/status-sentence.tsx`, `features/privacy/progress.tsx`.
Not touched: `src/components/**`, `src/lib/**`, `features/portal/**`, `features/admin/**`, `features/people/**`.

## 9. Observations that need a decision, not a design

1. Product: with no password or authenticator reset for active users, should the sign-in page promise any recovery? Copy above does not.
2. Product: may the page remember the company slug on the device? (Convenience only; no personal data.)
3. Legal: add a data-use notice to the public privacy form?
4. Orchestrator: who owns the `auth.*` and `invitation.*` catalogue keys (D or E)?
5. Product: should the attention strip filter by "waiting for a decision" or by "waiting for *me*"? The list rows do not carry contributors, so "me" can only be approximated (`submitted_by`, `opened_by`), which is why the proposal uses the type's decide permission.
