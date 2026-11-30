# Audit 04: participants, genealogy, distributor portal, customers CRM

Audited 2026-11-30, branch `claude/great-maxwell-qfh04p`, read-only. Requirements source: `engineering/transformation/MASTER_PROMPT.md` (§1-§20). Existing-system sources: `engineering/PROJECT_ENGINEERING_CONTEXT.md`, `engineering/MASTER_PROJECT_MEMORY.md`, `engineering/context/ENGINE_GENEALOGY.md`, `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md` (X-01..X-24, DEC-*), `product-documentation/02-prd/{02_FUNCTIONAL_REQUIREMENTS,04_BUSINESS_RULES}.md`, `engineering/BUG_REGISTER.md`, and the code under the scope paths.

Conventions: "UNVERIFIED" = not confirmed in a file. "PROPOSED DEFAULT (configurable)" = a suggestion, not a repo fact. "NEEDS COUNSEL" = legal/regulatory. Test runs were NOT executed in this audit (read-only); test figures come from `MASTER_PROJECT_MEMORY.md` or grep counts.

---

## 1. Purpose and maturity

**What this area is.** Four modules that together answer "who is in the company, who sponsored whom, who services which customer, and what does a distributor see":

| Module | Path | Role |
|---|---|---|
| PAR (participants) | `apps/api/src/modules/par` | participant records, tenant-defined participant types (approval-gated), enrolment, agreements, duplicate signals and duplicate case |
| GEN (genealogy) | `apps/api/src/modules/gen` | positions, status lifecycle, bitemporal sponsor/placement `relationship`, ltree read model, downline visibility policy, change/correction/transfer case types, portal team view |
| CRM (customer servicing) | `apps/api/src/modules/crm` | one effective-dated "serviced-by" position per end customer; reassignment on termination; portal "My customers" (read only) |
| DIST (notifications) | `apps/api/src/modules/dist` | portal inbox, e-mail preferences, e-mail delivery; written only by SQL `notify_*` functions |

Web: staff `features/people`, `features/genealogy`; distributor portal `features/portal` + `app/(portal)/portal/*`.

**Maturity.** Built and tested, B2 (2026-11-17) and B5 (2026-11-19) increments plus B-MKT localisation (2026-11-20). `MASTER_PROJECT_MEMORY.md` records the last full run as 257 files / 5602 tests passed, 0 failed (B-MKT, before this audit). The area is a **compliance-grade back office for a conventional multi-level company**, not a sales/CRM/onboarding product. It deliberately has no storefront, no customer accounts, no self-registration, no referral codes, no pipeline CRM (X-13, X-16, DEC-13). The master prompt asks for exactly those things, so the data model is reusable but the product surface is mostly absent (section 7).

**Honest one-line verdict.** Genealogy, attribution and privacy plumbing: strong and reusable. Member-facing acquisition, onboarding, sales-tracking and CRM: do not exist.

---

## 2. Inventory

### 2.1 Tables (migrations in `packages/db/migrations/`)

| Table | Migration | Key facts |
|---|---|---|
| `participant_type` | 0200 | tenant-defined `code`; flags `can_earn`, `counts_as_end_customer`, `can_sponsor`, `can_hold_positions`; state `pending/active/rejected/withdrawn`; decided once by a person other than requester with an `approval` row (CHECK `participant_type_decider_is_not_requester`); flags never change (new code instead) |
| `participant` | 0200 | `external_ref` unique per tenant; `account_type` individual/joint/entity; `market_id`; `display_name`; `contact jsonb` (email, phone, address only); `status` active/merged; `merged_into_id`; `pseudonymised_at`; `enrolled_at`; update only by merge (trigger `participant_guard`); DELETE forbidden |
| `participant_type_assignment` | 0200 | effective-dated, EXCLUDE overlap per participant (exactly one type at a time), only active types, closed once |
| `participant_signal` | 0200 | HMAC-SHA256 digests only (identity_ref, payment_fingerprint, address, device_id); no raw values |
| `agreement_version`, `agreement_acceptance` | 0200 | per-market published agreement document; acceptance names the version; both immutable |
| `position` | 0201 | tree node; `position_ref` (unique, `^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$`); `label` base36 from `position_label_seq`; status pending/active/suspended/terminated; only status/status_from mutable |
| `position_status_history` | 0201 | every status change with reason, actor, optional case |
| `position_ownership` | 0201 | participant owns position over `[valid_from, valid_to)`; EXCLUDE overlap per position; closed once |
| `relationship` | 0201 | `kind` sponsor/placement; parent/child position; `leg` (placement only); `valid_from/valid_to` (business time) + `recorded_at/superseded_at` (system time); `event_type` enrolment/change/correction/rule/migration; `case_id`, `rule_id`; trigger `relationship_guard` takes per-tenant per-kind advisory lock and raises GN001 cycle, GN002 overlap, GN003 leg taken; `relationship_closed_once` allows only `valid_to`/`superseded_at` set once; unique partial indexes `relationship_one_open_parent`, `relationship_one_open_leg` |
| `path_model`, `path_node` | 0201 | derived ltree read model (version, stale_since); GiST on `ltree_prefix(path,128)`; never read by the engine |
| `customer_servicing` | 0202 | `customer_id` -> participant, `servicing_position_id` (NULL = company), `source` enrolment/first_order/manual/reassignment/migration, effective-dated, EXCLUDE overlap per customer (BR-ATT-01), closed once |
| `sales_order.attributed_position_id`, `attribution_source` ('link','code','servicing','buyer'), `attribution_conflict` | 0203 | set once at ingestion (BR-ATT-02); owned by ORD, consumed here |
| `user_account` (realm `portal`, `participant_id`), `portal_sign_in_code` | 0500 | portal login linked to exactly one participant; one open portal account per e-mail and per participant |
| `notification`, `notification_preference` | 0501 | in-app + e-mail; topics statement, payout, dispute, security, privacy, plan_change; params = ids/masked values only; `locale` set by trigger (0702) |
| `tenant_setting_version` keys | `ten/settings.ts` | `genealogy.visibility_policy` {named_depth 1..20, contact_for_personally_sponsored} (approver `privacy.manage`); `portal.customer_contact_visible` boolean (approver `privacy.manage`); `customers.reassignment_rule` {rule sponsor/company/customer_choice, notice_days 0..90}; `orders.attribution_precedence` array of link/code/servicing; `participants.duplicate_matching` {signals, min_matches, hold_activation}; `genealogy.positions_limit` (structural rule) |

**Not present (grep, zero hits for `referral_code|referralCode|invite_code|/join/` in `apps` and `packages` ts/tsx/sql):** referral code table, lead table, pipeline stage, follow-up/reminder, note, communication-log, consent flag, lead source, interested-product, customer status, subscription link.

### 2.2 Routes

Staff (realm `tenant`, `requireRealm('tenant')`):

| Route | File | Permission |
|---|---|---|
| `GET /v1/participants`, `GET /v1/participants/:id` | `par/participants.ts` | `participant.read` (market scope) |
| `POST /v1/participants/:id/unmask` | `par/participants.ts:107` | `participant.unmask` + step-up; audits field names only |
| `POST /v1/participants` (enrolment) | `par/participant-writes.ts:141` | session `participant.manage` or API key scope `participants:write`; Idempotency-Key |
| `POST /v1/participants/:id/contact-email` | `participant-writes.ts:157` | `participant.manage` + step-up; session only |
| `POST /v1/participants/:id/type`, `/positions`, `/agreement-acceptances`, `/signals` | `participant-writes.ts:163-186` | `participant.manage` / key |
| `GET/POST /v1/participant-types`, `.../:id/decision`, `.../:id/withdraw` | `par/participant-types.ts` | manage / `participant_type.approve` |
| `GET/POST /v1/agreement-versions` | `par/agreements.ts` | read / `agreement.publish` |
| `GET /v1/genealogy/tree`, `/v1/genealogy/search` | `gen/tree-routes.ts` | `genealogy.read` for all markets; `as_of`, `known_at` (known_at needs as_of, not future) |
| `GET /v1/positions/:id`, `POST /v1/positions/:id/status`, `GET /v1/positions/:id/downline` | `gen/position-routes.ts` | `genealogy.read`/`participant.read`; status needs `participant.manage` or `participant.terminate` (terminate required for termination); no future-dated status |
| `PUT /v1/customers/:id/servicing`, `GET /v1/participants/:id/servicing`, `GET /v1/positions/:id/customers` | `crm/servicing.ts` | `servicing.manage` (key scope too) / `participant.read` |
| `POST/GET /v1/participants/:id/portal-account`, `.../invitation`, `.../deactivate` | `iam/portal-accounts.ts` | `participant.manage`; invitation needs a second person (SOD_SELF_APPROVAL) |

Portal (realm `portal`, `requirePortal()`, participant from the session only):

| Route | File | Notes |
|---|---|---|
| `GET /v1/me` | `iam/me-routes.ts` | navigation keys: home, earnings, rank, team OR customers, more |
| `GET /v1/me/team` | `gen/team-routes.ts:78` | sponsor tree below own position; policy-limited |
| `GET /v1/me/customers`, `GET /v1/me/customers/:id` | `crm/my-customers.ts:111,123` | own servicing rows only; filters state current/past/all, repeat, sort name/last_order |
| `GET /v1/me/notifications`, `POST .../:id/read`, `POST .../read-all`, `GET/PUT /v1/me/notification-preferences` | `dist/routes.ts` | optional topics statement/payout/dispute; mandatory security/privacy/plan_change |
| `POST /v1/auth/portal-sessions`, `/portal-codes`, `/portal-firebase-sessions` | `iam/auth-routes.ts:101-129` | password, e-mail code, Firebase |

Case types mounted through CAS: `genealogy_change`, `genealogy_correction`, `transfer` (`gen/genealogy-cases.ts`, `gen/transfer-case.ts`, exported `genCaseTypes`), `duplicate` (`par/duplicate-case.ts`, `parCaseTypes`). Permissions: `case.genealogy.{read,create,approve}`, `case.duplicate.{read,create,approve}`.

### 2.3 SQL contracts (all in 0205 unless noted)

`par_create_customer` (P2), `gen_create_position` (G1), `gen_apply_relationship` (G2, enrolment/change/correction/rule/migration), `gen_auto_place`, `gen_transfer_ownership` (G4), `gen_set_position_status` (G5; termination calls `crm_reassign_customers`), `crm_set_servicer` (C1, replaced in 0208: only an `active` position may service), `crm_reassign_customers` (C3, replaced in 0208), `crm_servicer_at`, `par_type_at`, `par_display`, `par_search`, `gen_owner_at`, `gen_positions_of`, `gen_stale_models`, `gen_analyze_genealogy`; 0500 `portal_profile`, `portal_invite_target`; 0501 `notify_participant`, `notify_run_statements`, `notify_batch`, `notify_plan_change`, `dist_due_notifications`; 0704 `par_record_contact_email`.

### 2.4 Jobs

| Job | File | Schedule |
|---|---|---|
| `pathsRebuildJob` (`REBUILD_JOB_NAME`) | `gen/rebuild.ts:139` | cron `* * * * *`; rebuilds stale `path_node` versions |
| `dist.notifications.deliver` | `dist/deliver.ts:79` | cron `* * * * *`; e-mail delivery |

### 2.5 Screens

Staff (`apps/web/src/app/(staff)`): `/people`, `/people/[id]` (SC-09: record, enrol dialog `features/people/enrol-dialog.tsx`, portal access `portal-access.tsx`, finance tabs), `/genealogy` (SC-07 explorer `features/genealogy/explorer.tsx`, `tree-list.tsx`, `inspector.tsx`, `downline-view.tsx`), `/cases/genealogy/new`, `/cases/duplicates`, `/cases/[id]` (SC-08, SC-06).

Portal (`apps/web/src/app/(portal)/portal/*`): home `/portal` (SC-37, `features/portal/home.tsx`), `/team` (SC-20, `team.tsx`, client-rendered), `/customers`, `/customers/[id]` (SC-21, `customers.tsx`), `/rank` (SC-19), `/earnings/...` (statements, disputes), `/more` with `payment-details`, `tax-statements`, `notifications`, `language`, `my-data`. Bottom nav (`features/portal/shell.tsx`): Home, Earnings, Rank, Team-or-Customers, More.

---

## 3. How it works (real flows)

### 3.1 Participant model (distributor vs customer)

1. There is **one table** for every person-like thing: `participant`. "Distributor" and "customer" are not columns; they are `participant_type` rows with flags (`engineering/context/ENGINE_GENEALOGY.md` §4, BR-PTY-01).
2. A type is proposed by a tenant admin and **activated only by a different person with an approval row** (trigger `participant_type_guard`, 0200). **No default types ship** (DEC-14). Test seed fixtures use `FXDIST`, `FXRETAIL` (`apps/api/src/seed.ts:376-377`); the codes are fixtures, not product.
3. Type is effective-dated in `participant_type_assignment`, exactly one at a time. Type change = `POST /v1/participants/:id/type` (valid_from now or later, never past; refused with `TYPE_CONFLICTS_WITH_POSITIONS` if the participant still owns positions and the new type cannot hold them). Past orders keep their old type (BR-PTY-02).
4. Only participants whose type has `can_earn` can receive a portal account (`iam/portal-accounts.ts:assertEligible`: not pseudonymised, active, `can_earn`, contact e-mail present). **A customer never logs in** (DEC-13, X-16).
5. A participant is `active` or `merged`; business lifecycle lives on **positions** (D-B2-06).

### 3.2 Enrolment (`par/enrolment.ts:enrol`, one transaction)

1. Caller is staff with `participant.manage` or an API key with `participants:write`. **There is no public or self-service enrolment endpoint** (route list above).
2. Market must be in the caller's scope and Live (`MARKET_NOT_LIVE`).
3. `enrolled_at` defaults now, never future, never inside a committed period (`ENROLLED_AT_IN_COMMITTED_PERIOD`).
4. Type by code must be active; types that cannot hold positions may not send position/placement fields (`TYPE_CANNOT_HOLD_POSITIONS`).
5. Agreement acceptance checked/recorded where the market requires it.
6. Sponsor is given as **`position_ref`** (`resolveSponsor`); it must exist and the sponsor type must be able to sponsor (`SPONSOR_NOT_FOUND`).
7. Inserts participant (no password, no login), type assignment, optional signals (hashed), duplicate check (`participants.duplicate_matching`; with `hold_activation` the new position is created `pending`), creates the position (`gen_create_position`), sponsor relationship (`gen_apply_relationship('sponsor', ..., 'enrolment')`), optional placement (explicit leg or `auto` = `bfs_smallest_leg` through `gen_auto_place`, needs plan-version placement width, else `PLACEMENT_NOT_CONFIGURED`).
8. A customer-type participant enrolled with a sponsor gets a `customer_servicing` row, source `enrolment` (`servicerAtEnrolment`).
9. Audit `PARTICIPANT.ENROLLED`, `POSITION.CREATED`, `GENEALOGY.PLACED`, `SERVICING.CHANGED`.
10. Portal access is a **separate staff action**: record a contact e-mail (step-up) -> invite (a different colleague than the one who recorded the e-mail) -> member signs in by password / e-mail code / Firebase.

### 3.3 Sponsor vs placement, bitemporal genealogy

- Two trees, `kind` sponsor and placement, in one table; each pay rule names its tree (FR-PLN-002). Position, not participant, is the node; ownership is effective-dated.
- **Change** (BR-GEN-03): effective now or later, closes the open row with `valid_to`, inserts a new row; never alters committed periods. **Correction** (BR-GEN-04): keeps the original `valid_from`, marks the old row `superseded_at`, inserts the corrected row; affected committed periods are flagged for the restatement policy. Both only through an approved case (`relationship_case` CHECK) or enrolment or rule.
- Queries: "tree as of D known at T" uses the predicate in ENGINE_GENEALOGY §2.4; `GET /v1/genealogy/tree?as_of=&known_at=`. Read model used only when current and no `as_of/known_at`; otherwise the system of record (`gen/tree-routes.ts:44`).
- Invariants are in the **database**: cycle (GN001), overlap (GN002), leg taken (GN003), per-tree advisory lock `genealogy:<tenant>:<kind>`.
- Termination is a status event only; tree is never edited for pay rules (BR-GEN-07, X-06). Customers of a terminated position move by `customers.reassignment_rule` (C3); rule unset + customers present -> `CR003` refuses.
- Read model: `path_node` (ltree) rebuilt by `pathsRebuildJob` after `stale_since` is set in the writing transaction. Authorisation while stale falls back to a depth-bounded recursive walk on `relationship` and **denies** at the bound (`gen/downline.ts:levelsBelow`, BR-GEN-12).

### 3.4 Attribution and "referral" today

1. The platform has **no referral code or link entity**. The only sponsor handle is `position.position_ref` (and a 6-char base36 `label` for display).
2. Orders arrive from an external commerce system (`ord`, out of scope) carrying optional `attribution` hints of kind `link` or `code`, each naming a `position_ref` (`ord/attribution.ts:hintedPositions`). The tenant must set `orders.attribution_precedence` (no default; `ATTRIBUTION_NOT_CONFIGURED` otherwise).
3. `attribute()`: a buyer who holds an active position is credited to their own earliest active position (source `buyer`); else the first usable source in the precedence among `link`, `code`, `servicing`; a hint that disagrees with the servicer, or names a non-active position, sets `attribution_conflict`. Result is frozen on `sales_order` (set-once trigger).
4. First order of an end customer creates a `customer_servicing` row, source `first_order` (`servicingFromFirstOrder`).
5. Conclusion: "customer-to-distributor attribution" exists and is audited; "referral link/code capture" does not. Capturing a `/join/<code>` link would be entirely new (section 7).

### 3.5 Distributor portal today

| Screen | What it shows | Source |
|---|---|---|
| Home (SC-37) | identity strip (position ref, market, name), paid-as rank badge, latest committed statement net amount + payout state, alerts (cooling-off of new bank details, dispute/plan/tax notices), link to Rank and Team-or-Customers | `portal/home.tsx` (comment: "No activity snapshot, targets, leg counts or repeat rates (BR-HON-01)") |
| Earnings | committed statements, line explanations, disputes, CSV | COMP/PAY (out of scope) |
| Rank (SC-19) | paid-as rank/titles per committed period, requirement vs measured, scheduled plan change | `portal/rank.tsx`; "Never money, streaks, next ranks or named legs" |
| Team (SC-20) | sponsor-tree children of one own position, named to `named_depth` (safe default 1), counts per deeper level, search within named depth, policy sentence | `gen/team-routes.ts`, `portal/team.tsx` |
| Customers (SC-21) | customers serviced now or before, repeat buyer (>= 2 orders), sort by name / last order, last order date, order count, servicing period, masked contact only when `portal.customer_contact_visible` is true (unset = hidden); detail adds last 10 order ids/dates | `crm/my-customers.ts`, `portal/customers.tsx` |
| Notifications | in-app inbox, e-mail preferences (3 optional + 3 mandatory topics) | `dist/routes.ts` |
| More | payment details, tax statements, language (en/de), my data (privacy request/export), sign-out | `portal/more.tsx` |

Notification templates (`dist/mail-catalogue.ts`, 0501): statement.ready, payout.sent/held/returned, bank_detail.changed, tax_profile.changed, dispute.updated, privacy_request.updated, plan.change_scheduled, tax_form.available. **No** template for customer purchase, new referral, sale, renewal, lead, or commission-from-sale.

### 3.6 CRM module (FR-CRM-001/002) - exact contents

- **Is**: an effective-dated relationship table (`customer_servicing`) + a manual change endpoint (`PUT /v1/customers/:id/servicing`, reason required, valid_from not in the past, customer must be an end customer then) + automatic reassignment + a read-only portal list.
- **Is not**: a customer profile. Fields available for a customer are those of `participant`: `external_ref`, `display_name`, `contact` {email, phone, address}, `market_id`, `enrolled_at`, `status`. No lead source, interested products, pipeline stage, status, follow-up, reminder, note, communication history, consent, tags. Purchase history is only `sales_order` rows attributed to the servicing position (last 10 on the detail). Subscription info: none (ORD has `order_event.type` renewal_failed/cancelled per `ENGINE_GENEALOGY.md` §4, but no subscription entity; FR-ORD-006 is V1).
- **Distributor cannot write anything** to the CRM: both `/v1/me/customers*` routes are GET. No lead create, no note, no reminder.
- FR-CRM-003 "Distributor contacts and reminders" is **V1 / Could, no acceptance criteria**, precondition "counsel view on controllership" (PRD §FR-CRM-003, BR-DAT-08). Not built.

### 3.7 Visibility and privacy limits

| Control | Where | Behaviour |
|---|---|---|
| Downline policy | setting `genealogy.visibility_policy`; `gen/downline.ts:visibleFields` | depth 0 self: all fields incl. `external_ref`, `market_code`, masked contact; depth 1: name, ref, status, `enrolled_on`, masked contact only if `contact_for_personally_sponsored`; depth 2..`named_depth`: name, ref, status; beyond: `hidden_levels` counts only. Safe default `named_depth` 1, contact false while unset |
| Outside downline | `team-routes.ts:viewerOf` / `downlineView` | 404 identical to not found (AC-05.2) |
| Customer contact | setting `portal.customer_contact_visible` (approver `privacy.manage`) | unset or false: `contact_masked` omitted from list and detail (`my-customers.ts:contactVisible`); true: masked only (`maskContact` in `lib/contact.ts`), never raw |
| Own customers only | `my-customers.ts:OWN_ROWS` | joins `position_ownership` of the session participant; uplines do not see downline customers; no per-customer earnings |
| Staff unmask | `POST /v1/participants/:id/unmask` | `participant.unmask` + step-up, audit lists field names only |
| Isolation mechanism | RLS | tenant RLS on every table (`apply_tenant_rls`). **`portal_self` RESTRICTIVE policies exist on result/ledger/payout/notification/privacy/case tables (0500, 0501, 0504, 0506) but NOT on `participant`, `position`, `relationship`, `customer_servicing`, `sales_order`** (grep of all 81 migrations: no policy on these). Team and customer scoping is therefore enforced by route SQL only (`OWN_ROWS`, downline functions), backed by the T-B5-40 rule (named in a comment at `apps/api/src/modules/support/routes.ts:39`; no `*.test.ts` containing the id was found by grep, so the automated sweep is UNVERIFIED) |
| BR-HON-01 | `portal/*.tsx` comments; `team-rank.test.tsx:158-160` | TS-53 UI scan refuses `project|potential|could earn|estimate|target|streak|leaderboard|rank(ed) among|wallet` on SC-37/18/19/20/21 |

BR-HON-01 as it applies here (`04_BUSINESS_RULES.md`): "no income projection, potential-earnings calculator or recruit leaderboard"; `MASTER_PROJECT_MEMORY.md` Stitch note: "distributor-facing growth, targets, streaks, rankings are never built (BR-HON-01)". Staff dashboards may show operational deltas only when the API returns them.

---

## 4. Test coverage and known open bugs

### 4.1 Tests (grep counts of `it(`/`test(` calls = lower bound; suites are larger when parameterised)

| Area | Files | Calls | Notes |
|---|---|---|---|
| `par/*.test.ts` | enrolment, participants, participant-types, duplicates | 44 | real DB integration; cross-tenant denial per project rule |
| `gen/*.test.ts` | cases, downline, positions, rebuild, team, tree | 59 | includes stale-model deny, bitemporal AC-01.1, team visibility |
| `crm/*.test.ts` | my-customers, servicing | 14 | |
| `dist/*.test.ts` | notifications, templates | 18 | locale key-parity release check |
| web portal | `features/portal/*.test.ts(x)` (5) | 68 | `team-rank.test.tsx` carries TS-53 content scan |
| web people | 3 files | 40 | |
| web genealogy | `explorer.test.tsx` | 13 (`it(`/`test(` substring) | |

Whole-repo figure at last recorded run (`MASTER_PROJECT_MEMORY.md`, B-MKT): 257 files, 5602 passed. Browser workflows W-B2-*, W-B5-0..10 reported pass except W-B5-4 and W-B5-10 partial. **Not re-run now.**

### 4.2 Known open items touching this area

| ID | Sev | State (BUG_REGISTER / MEMORY) |
|---|---|---|
| BUG-112 | LOW | web part fixed; **API part still reproduces**: Team `enrolled_on` uses the UTC day for a position enrolled 00:00 local (note: `downline.ts:DOWNLINE_SQL` does apply `AT TIME ZONE m.time_zone`, so re-verify before relying on this entry: UNVERIFIED current state) |
| BUG-133 | MEDIUM | fixed (contact e-mail record action, 0704) |
| BUG-136/138 | LOW | German not-found page and measure labels verified fixed 2026-11-20 |
| BUG-141 | LOW | duplicate `bank_detail.changed` e-mail when contact e-mail equals portal e-mail; open |
| SEC-B2-1..5 | MED | "fixed in part": R1 signal oracle only partly closed (`readableDuplicateCase`); SEC-B2-1 documented as fixed in part; fixes unconfirmed |
| SEC-B5-1..6 | HIGH..LOW | fixed in tree, "not re-reviewed or browser-checked" (0511/0512) |
| TS-28 | - | automated replay-after-erasure test missing (B5) |
| Architect items | - | placement re-parenting with legs; opaque `enrolment_only_pay` acknowledgement (B3 open list) |
| Performance | - | root subtree page 388 ms > 300 ms target (spike); NFR-PERF-02 and non-blocking move not measured; 2M positions engine memory not met (AC-S1-2) |
| DB hygiene | - | dev/e2e/test databases sit at differing migration numbers (MEMORY B-MKT "Open"); migrate refuses on edited-in-place checksums |

---

## 5. What works / what is incomplete

### 5.1 Works (verified by reading code and migrations; tests recorded as passing)

- Participant/type/assignment model with approval-gated types, one type at a time, history preserved; merged participants never deleted.
- Enrolment in one transaction with market gating, committed-period guard, agreement check, duplicate signals (hash-only), pending-hold, sponsor + placement + servicing creation, idempotency.
- Bitemporal sponsor/placement with DB-enforced no-cycle, no-overlap, single-open-parent, leg uniqueness; change and correction only through approved cases; transfer of ownership; merge.
- ltree read model with stale-flag and safe fallback; downline policy server-side; hidden levels as counts.
- Customer servicing with one-at-a-time, effective-dated, reassignment on termination by tenant rule, attribution frozen on orders, first-order servicing, conflict flag.
- Portal: invite with two-person rule, three sign-in routes, locale en/de, low-bandwidth server-rendered pages, own-data scoping via session participant, notifications with masked params only.
- Privacy: contact masking, step-up unmask, pseudonymisation on erasure, privacy request/export.

### 5.2 Incomplete or absent relative to a product that people join and sell through

- No public join, no registration form, no password set at enrolment, no referral code/link, no auto-captured sponsor, no onboarding, no walkthroughs (grep: nothing in `apps/web/src/features` or `app/`).
- No product, plan, subscription, or checkout concept in this area; customers cannot sign in; no customer-facing page.
- Portal home has no sales, customer count, referral, subscription, or commission-by-sale widget; no share/copy-link action; no WhatsApp/Facebook share.
- CRM is read-only for distributors; no lead/pipeline/notes/reminders/history.
- Team view is a name list with counts; no per-member sales, commissions, active/inactive, growth (all deliberately excluded, section 8).
- Visual tree exists for staff only (`/genealogy`); distributors get a list. Master wants list default plus optional tree for members; a portal tree view is not built (list matches the "tree is not primary" wish).
- `features/portal/team.tsx` is client-rendered; the rest of the portal is server-rendered (budget note BUG-132: statement 179.3 KB > 150 KB, owner decision pending).
- Notification catalogue has no sales/renewal/lead events; no SMS/WhatsApp channel implemented (`notification.channel` allows sms/messaging but only e-mail and in_app are delivered: `dist/deliver.ts:67` selects only `channel = 'email'` queued rows; no sms/messaging delivery code found).
- `site/network.phoyev.com/join` (outside scope) is a static intake form posting to `site/leads/server.mjs` (`POST /api/lead`, JSON-lines file); it is **not connected** to `participant`, sponsor, or any referral concept.

---

## 6. What the new business model can reuse unchanged

| Asset | Why it fits | Cite |
|---|---|---|
| `participant` + `participant_type` flags | "member", "customer", "affiliate", "team lead" are new type codes with the existing four flags; no schema change; approval workflow already exists | 0200 |
| Position vs participant | one member may own several positions; keeps "member id" separate from "network node" (BR-GEN-01) | 0201 |
| Sponsor tree as the referral tree | "who referred whom" = sponsor relationship; bitemporal history gives auditable, backward-compatible referral relationships (master §2, §16) | `relationship` |
| Placement tree | can stay unused (unilevel/affiliate) without penalty: `placement` is optional in enrolment | `par/schemas.ts:positionBody` |
| `customer_servicing` + `crm_set_servicer` | exactly the "customer belongs to member X" ledger needed for sale attribution and renewals (master §7 "selling member / referring member / customer") | 0202, `crm_*` |
| Order attribution precedence | `link`, `code`, `servicing`, `buyer` sources are already the vocabulary for "referral link / personal link / existing customer" | `ord/attribution.ts` |
| Reassignment rule on termination | handles "member leaves, customers move" and recurring-commission ownership | `customers.reassignment_rule` |
| Duplicate signals + hold-on-activation | self-referral and fake-account detection (master §15) via hashed identity/payment/address/device | `par/signals.ts` |
| Agreements + acceptance | terms acceptance at sign-up (master §5A) | `par/agreements.ts` |
| Case framework types (change/correction/transfer/duplicate) | sponsor correction and dispute flows | `gen/genealogy-cases.ts` |
| Downline visibility policy | privacy-limited team view, 404-as-not-found | `gen/downline.ts` |
| Portal realm: account model, sign-in, MFA/step-up, locale, shell, bottom nav, notifications, privacy self-service | the member app shell and auth already exist; pages can be added under `app/(portal)/portal/*` | `iam`, `features/portal/shell.tsx` |
| Contact masking + unmask audit + pseudonymised erasure | consumer-data hygiene for customers/leads | `lib/contact.ts`, B5 privacy |
| Idempotent API-key participant writes (`participants:write`) | lets a storefront/commerce service create customers and enrolments server-to-server | `par/access.ts` |
| Market gating (Live market) | per-market launch control | `ten` |

---

## 7. Gaps against the master prompt

Status key: exists / partial / absent / conflicts.

| Requirement | Status | Note |
|---|---|---|
| §5A Registration with name, email, phone, password, referral code, terms; auto-captured link `company.com/join/CODE`; sponsor auto-populate | **absent** | No public enrolment route; staff/API-key only (`participant-writes.ts:141`); no password at enrolment; no code entity; sponsor identified by `position_ref` typed by the caller; terms acceptance exists only as staff-recorded `agreement_acceptance`. Needs: public enrolment endpoint (new realm/route class, rate limits, captcha, X-16 exception), referral-code table, link resolver, portal account auto-activation flow |
| §5A "no network-structure jargon at sign-up" | absent | no sign-up UI; staff UI uses "position", "sponsor", "placement" |
| §5B Onboarding (guided, tooltips, walkthroughs) | absent | none in portal |
| §5C Dashboard: earnings, balance, sales, active customers, referrals, network performance, subscriptions sold, pending commissions, recent transactions, shortcuts | **partial / conflicts in part** | Portal home shows latest statement net + alerts + 2 links only (`home.tsx`). Total sales, subscriptions, wallet balance not present; "available balance" collides with X-03; "network performance"/"total referrals" growth collide with BR-HON-01 (section 8) |
| §6 Personal and product-specific referral links, shareable pages, landing pages, WhatsApp/Facebook/copy | **absent** | no link/code/short-URL table, no share UI, no tracking events |
| §6 Lead tracking, customer tracking, sales tracking, conversion tracking | **partial** | customer tracking = `customer_servicing` + orders (read-only list); leads, sales tracking dashboard, conversion funnel absent; no click/visit event store |
| §8 CRM: leads, profiles, contact info, source, interested products, pipeline (New..Lost), follow-ups, communication history, purchase history, subscription info, status, notes | **absent** (contact + purchase history partial) | see 3.6. Needs new tables (lead, lead_stage_event, note, reminder, interaction), distributor-scoped RLS, consent and retention fields (BR-DAT-08, NEEDS COUNSEL) |
| §8 "No external CRM needed" | conflicts | X-13 "no CRM pipelines" (section 8) |
| §9 Direct referrals, complete network, individual performance, team sales, team commissions, active vs inactive, growth | **partial** | direct referrals and downline names: yes (`/v1/me/team`, depth-limited). Complete network beyond `named_depth`: counts only by design. Team sales, team commissions, active/inactive, growth: absent and policy-restricted |
| §9 List view and tree view, tree not primary | partial | portal list exists; staff tree exists (`/genealogy`); no member tree |
| §9 "Focus on sales, not recruiting" | consistent with existing posture | recruit leaderboards/growth banned; supports reframing |
| §14 Member nav: Dashboard, Marketplace, My Sales, My Customers, My Network, Earnings & Wallet, Learning Center, Marketing Resources, Profile & Settings | partial | existing nav = Home, Earnings, Rank, Team/Customers, More (`me-routes.ts:portalNavigation`); Marketplace, My Sales, Learning, Resources absent; Rank exists (no master equivalent) |
| §15 Self-referral / fake-sale / duplicate-account safeguards | **partial** | duplicate signals + hold exist (staff-side, `participants.duplicate_matching`); self-referral rule (buyer == sponsor/servicer) and artificial-subscription detection absent here; `buyer` source gives own-position credit by design |
| §15 No recruitment-only commission | not decidable here | engine area (audit 02) |
| §2/§16 Preserve existing members, referral relationships, histories | exists | append-only genealogy, no participant DELETE, forward-only migrations |

### 7.1 Referral codes: direct answer

No. No table, route, UI, setting or doc defines one (`grep` for `referral_code|referralCode|invite_code|/join/` in `apps`, `packages` = 0 hits; only the UI label strings "Referral link"/"Referral code" in `apps/web/src/features/orders/format.ts:46` as display names for the order attribution sources `link`/`code`, which carry a `position_ref`). Also no Stitch/UI doc mentions member-facing referral links in this area.

### 7.2 Candidate extension points (design hints, all PROPOSED DEFAULT (configurable))

1. `referral_code` table: tenant_id, position_id (or participant_id), code (unique per tenant, case-insensitive), kind (`personal` | `product:<id>` | `service:<id>`), active, created_at; resolution writes an attribution hint `kind 'code'` that already fits `orders.attribution_precedence`.
2. `lead` + `lead_event` tables owned by CRM, RLS scoped to servicing/owning position's participant (`portal_self`-style policy, which this area lacks for participant/customer data today).
3. Public enrolment route as a new auth class distinct from `portal` and `tenant`, calling the existing `enrol()` unchanged; sponsor resolved from `referral_code`.
4. Portal pages added under `app/(portal)/portal/*`, nav keys extended in `iam/me-routes.ts:portalNavigation`.

---

## 8. Conflicts with existing hard rules

| Rule | Source | Why the master prompt conflicts | Handling note |
|---|---|---|---|
| **X-13** "No native storefront, inventory, LMS, marketing automation, CRM pipelines, GL... integrate or drop" (DEC-01, DEC-06, ADR-07/08) | `DECISIONS_AND_OPEN_QUESTIONS.md:55` | §8 pipeline CRM, §10 learning center, §11 resource center, §4 marketplace | Direct conflict; DEC-01 is **Decided (founder)**, so it needs an explicit founder reversal, not a silent build. GAP-11 itself rates "sales-pipeline CRM" as V2 (`engineering/reference/gap_audit/11_CRM_AND_SALES_INTELLIGENCE_GAP_RESEARCH.md`) |
| **X-16 / DEC-13** "No customer accounts / storefront screens; only two public customer-facing pages; customers are data subjects, not users" | `:58`, `:88` | §4/§6 customers register, log in, pay, access purchased product, see order tracking, renew | Direct conflict (DEC-13 status "Proposed", so cheaper to revise than X-13) |
| **X-17** "No recruiting tools" | `:59` | §6 referral links, §5 sign-up via referral, §9 network growth | Tension: a referral link that enrols distributors is a recruiting tool; a product-sale link is not. Separate "customer referral link" from "member invite link" in design; **NEEDS COUNSEL** |
| **X-01 / BR-HON-01 / DEC-05** no income projections, potential-earnings calculators, recruit leaderboards in UI or API | `:43`, BR §BR-HON-01 | §9 "network growth", "individual member performance", "team sales" shown to members; §5C "total referrals", "network performance" | Allowed only as factual counts of real activity; no ranking of members by recruits, no targets/streaks, no "growth" framed as incentive. TS-53 scan regex would fail on "target|estimate|leaderboard|rank(ed) among" words; adjust copy, not the scan |
| **X-02 / BR-HON-02** earnings shown only from real payouts; link published disclosure | `:44` | §5C "pending commissions", "total earnings" | Pending is not payout; show only committed statement values, or label "not final" as Rank page does |
| **X-03 / DEC-03** no wallets, stored value, e-pins, crypto; no held funds; "earnings balance owed by the tenant" derived from the ledger | `:45` | §5C "available balance", §12 "Wallet", §14 "Earnings & Wallet" | Naming and semantics conflict; the ledger-derived balance exists (FIN, other audit), the word "wallet" and any stored-value behaviour do not |
| **X-06 / BR-GEN-07** never modify tree structure to implement a pay rule | `:48` | any master feature that "re-parents" for commission reasons | Keep compression/roll-up in the engine |
| **X-08 / BR-SEC-04** tenant id never from client | `:50` | public join/referral pages are unauthenticated: tenant must come from host/slug mapping, never from the form | Use `tenant_by_slug` (0500) style resolution server-side |
| **X-15** no native mobile app; responsive installable web app | `:57` | §14 mobile-first | Compatible (web only) |
| **X-20 / DEC-20** "Do not sell to Bangladeshi MLM operators; tenants cannot select Bangladesh for multi-level plans" (AQ-13 open) | `:62`, `:94`, `:190` | §15 names Bangladesh law as the target compliance regime; master vision is network marketing | Direct conflict with the founder's market. Code check: no code enforces DEC-20 (grep `'BD'`/`Bangladesh` in `apps/api/src` and `packages/db/migrations` = no hits), so nothing blocks it technically; it is a **policy** conflict. Single-level affiliate pack only after counsel answers AQ-13. **NEEDS COUNSEL** |
| **X-18/X-21/X-10** do not market income outcomes or plan legality | `:63` | §20 "generate sales... grow the business" copy risk | Marketing copy constraint, not a build constraint |
| **X-24 / BR-GEN-02** nothing overwritten; genealogy effective-dated, append-only | `:66` | any "fix my sponsor" feature | Must go through case workflow; no direct edit endpoint should be added |
| **X-23 / BR-SEC-06** preparer never approver | `:65` | referral-code or lead assignment by staff | Reuse SoD primitives when staff assign sponsors |
| **BR-DAT-08** prospect data entered by a distributor is private to that distributor by default; controllership open (counsel) | BR §BR-DAT-08 (V1) | §8 lead management | Required default for any lead table; **NEEDS COUNSEL** on controller/processor, retention, consent for marketing messages |
| **BR-DAT-03** downline visibility = field-by-depth policy on the server | `:253` BR | §9 "complete network" for members | Keep policy; "complete network" = counts beyond named depth |
| **BR-ATT-01** one serviced-by at a time; **BR-ATT-02** attribution fixed at ingestion | BR | §6/§7 "selling member" vs "referring member" | Two roles (seller, referrer) would need an extra attribution field; BR-ATT-02 forbids recomputing |
| **DEC-14 / X-11** no shipped defaults for rates, thresholds | `:53` | §19 "propose configurable defaults" | Defaults go into a document or pack, not shipped constants; this audit's defaults are labelled accordingly |
| DEC-01 "narrow product" | `:76` (Decided, founder) | whole master prompt | The decided scope is a compliance/engine back end; the master prompt is a different product. Treat as a founder-level scope change |

---

## 9. Risks and constraints for extending this area

**Hard constraints from the existing design**

1. Tenant identity only from the session (`inTenant`, `inPortal`; `PROJECT_ENGINEERING_CONTEXT.md` Multi-tenancy). Public sign-up and referral landing need a new, explicit tenant resolution path (host -> tenant), with RLS still applied via `withTenant`.
2. Every new per-participant table must be covered by `portal_self`-style RESTRICTIVE policies, and the T-B5-40 sweep ("every non-portal route with a portal session must refuse", `MASTER_PROJECT_MEMORY.md` B5) must keep passing. Today `participant`, `position`, `relationship`, `customer_servicing`, `sales_order` have **no** portal RLS, so a bug in route SQL (not the database) would leak across distributors. A lead/CRM table added in the same style inherits that weakness unless a policy is added.
3. Genealogy writes must keep going through `gen_apply_relationship` (G2) and cases; the unique partial indexes and advisory lock serialise per (tenant, kind). A viral referral campaign hits the per-tree lock: contention is unmeasured (spike did not measure NFR-PERF-02, wide unilevel).
4. `participant` is immutable except merge; display_name/contact cannot be updated (trigger `participant_guard`). A member self-edit "profile" feature therefore needs a design: either relax the guard (migration, review with privacy counsel) or add a versioned profile table. Contact e-mail has a one-time record function with DPO correction thereafter (`par_record_contact_email`).
5. Participant types: flags never change; 4 flags only. "Customer", "member", "affiliate", "team lead" need new types per tenant through approval, and `can_earn` gates portal access (customers cannot be given a portal account without making them earners). A customer login (master §4) conflicts with `assertEligible`.
6. `customer_servicing` is for end-customer types and active positions only (`CR001`, `CR002`); a lead is not a participant, so leads cannot reuse it. Converting lead to customer = `par_create_customer` (P2) then `crm_set_servicer`.
7. Migration discipline: forward-only; last applied file is `0705_bmkt_ledger_withheld_tenant.sql`; `MASTER_PROJECT_MEMORY.md` says next is 0706 for B-MKT and reserves 0800-0899 for V1 (`How increments are built`); a new increment needs its own range chosen by the owner (PROPOSED DEFAULT (configurable): 0900-0999). Never edit applied migrations (B-MKT notes record checksum refusal after in-place edits).
8. Portal low-bandwidth budget (FR-DIST-007, 150 KB; BUG-132 already over): marketing-rich portal pages (images, videos, share widgets) put NFR-PERF-06 at risk.
9. Locale: supported locales are en/de only (`lib/locale.ts` `SUPPORTED_LOCALES`, web `portal/i18n`); a Bangla locale is not present (`SUPPORTED_LOCALES = ['en','de']`, `lib/locale.ts:8`). `notification.locale` was `CHECK (locale = 'en')` in 0501 and is relaxed to any 2-letter code in 0702 (`notification_locale_check`), so the DB would accept a new locale; catalogues and web i18n would still need adding.
10. Two sign-in secrets paths exist (password/e-mail code/Firebase); a mass self-registration flow needs rate limits and abuse controls beyond `signInRoute`; none ships for registration.

**Business/legal risks (all NEEDS COUNSEL unless a repo document already decides them)**

- Referral and enrolment links combined with recruitment incentives: X-17, DEC-05; Bangladesh X-20/AQ-13 (open). Repo documents establish a **policy** of not selling to Bangladeshi MLM operators (DEC-20, Provisional); legality for a single-level affiliate model is open (AQ-13).
- Lead data controllership and consent (BR-DAT-08, OQ-27 listed as "prospect-data controllership", `DECISIONS_AND_OPEN_QUESTIONS.md`): open.
- Customer contact visibility to distributors: today a tenant boolean needing a DPO approval, default hidden; extending it (e.g. showing phone numbers to the servicing member for follow-up) needs the same approval chain and a purpose limit. PROPOSED DEFAULT (configurable): keep hidden unless the tenant sets it true; unmask only the servicing member's own customers, audited.
- Self-referral manipulation: `buyer` attribution source credits a member's own purchases to themselves by design (retail/personal use); anti-manipulation rules (own-account purchases earning referral commission) are an engine/policy decision, not present here.
- Backward compatibility: any change to attribution semantics (adding "referrer" separate from "servicer") must leave historical `sales_order` attribution and `customer_servicing` rows untouched (BR-ATT-02, X-24).

**Effort pointers (relative, not estimates):** reuse-heavy: referral code + link resolver (small), public enrolment wrapper (medium, security-heavy), portal dashboard widgets (small-medium, constrained by BR-HON-01/X-03 copy), lead/pipeline/notes/reminders (large, new data model + policy + counsel), customer accounts/login (large, reverses DEC-13/X-16).
