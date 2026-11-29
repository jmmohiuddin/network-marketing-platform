# Audit: Participants, genealogy, sponsorship and referral

Scope: `apps/api/src/modules/{par,gen,crm}`, migrations 0200, 0201, 0202, 0207, 0208, 0704 (plus 0205/0303/0504/0506 SQL functions they depend on, and `ord/attribution.ts`, `iam/portal-accounts.ts`, `site/leads` where needed to answer the questions).
Method: code and migrations read directly. Evidence format `path:line - fact`. Anything not verified is marked UNVERIFIED. Legal points are COUNSEL-REQUIRED and only repeat what repo research says. No source code was changed.
Paths below are relative to `/home/user/network-marketing-platform/`. `M/` = `packages/db/migrations/`, `A/` = `apps/api/src/` (modules cited as `A/modules/<name>/`).

## 0. Bottom line

The subsystem is a solid, tested, bitemporal **sponsor/placement genealogy plus staff-driven enrolment and customer servicing**, built for a compliance-first back office. It has **no referral code, no join link, no public sign-up, no lead object and no CRM pipeline**. Sponsor capture is a staff or API-key supplied `position_ref`. Reusable as the "referral tree" and "customer ownership" engine for the new model; the front door (public join, referral code capture, customer accounts, CRM, network performance) does not exist and, in several cases, was deliberately rejected by earlier decisions.

## 1. Answers to the audit questions

### 1.1 How is sponsor/referral captured at enrolment?
- `A/modules/par/schemas.ts:26` - `sponsorInput = { position_ref }`; the only sponsor handle is a position reference string.
- `A/modules/par/schemas.ts:10` - `positionRef` regex `^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$`; caller may choose it or accept the default.
- `A/modules/par/schemas.ts:43-62` - enrolment body (`enrolmentBody` starts at :43): `external_ref, market, type_code, account_type, display_name?, contact{email,phone,address}?, enrolled_at?, position_ref?, brand_id?, sponsor?, placement?, agreement?, signals?`. No password, no first/last name split, no referral code, no T&C boolean (T&C = agreement acceptance, see 1.9).
- `A/modules/par/enrolment.ts:96` - `resolveSponsor(tx, body.sponsor.position_ref, at, scope)` then `createPosition` writes the sponsor relationship (`A/modules/par/positions.ts:168-172`: `gen_apply_relationship('sponsor', child, sponsor, NULL, at, 'enrolment', NULL, NULL)`).
- `A/modules/par/positions.ts:26-44` - sponsor must exist, be `active`, and the owner's participant type at that instant must have `can_sponsor`. Cross-market sponsorship allowed (`positions.ts:35`).
- `A/modules/par/enrolment.ts:112-113` - an end-customer type with a sponsor gets `crm_set_servicer(..., 'enrolment')` (the sponsor position becomes the customer's servicer).
- Order-side capture is separate: `A/modules/ord/schemas.ts:18` - `attributionHint = { kind: 'link'|'code', position_ref }`; precedence is tenant setting `orders.attribution_precedence`, no default (`A/modules/ord/attribution.ts:17-23`, `A/modules/ten/settings.ts:131-137`). The links/codes themselves are produced outside the platform (storefront); this repo only receives the `position_ref`.
- Test evidence for staff path: `A/modules/par/enrolment.test.ts:67-107` (distributor under sponsor with leg; customer with sponsor gets servicer; auto placement).

### 1.2 Do referral codes or join links exist?
- No. `grep -ri referral` over `apps/api/src`, `packages/db/migrations`: no hit in source. Only UI label strings in `apps/web/src/features/orders/format.ts:46` ("Referral link", "Referral code") for the order attribution source enum.
- No column for a code on `participant` (`M/0200_b2_participants.sql:150-175`) or `position` (`M/0201_b2_genealogy.sql:6-25`).
- `position_ref` default is `'P-' || upper(label)` where `label = to_base36(nextval('position_label_seq'))` (`M/0205_b2_functions.sql:136-139`); the sequence is **global (not per tenant)**, sequential, max 36^6-1 (`M/0200_b2_participants.sql:37-39`). It is guessable/enumerable and therefore unsuitable as a public referral code; it also leaks volume across tenants.
- `site/network.phoyev.com/join/index.html` exists (static page); its form posts to `site/leads/server.mjs` which only appends a JSON line (`site/leads/server.mjs:92`), fields name/email/company/etc., no sponsor/ref field (`site/leads/server.mjs:12-15`). UNVERIFIED whether the join page carries any ref parameter (not read in full); `site/network.phoyev.com/assets/lead.js:21-31` posts only form fields plus `source`.

### 1.3 Public sign-up or staff enrolment/invitation only?
- Staff / API key only. `A/modules/par/participant-writes.ts:141` `POST /v1/participants` with `participantsWrite` = API key scope `participants:write` OR tenant-realm session with `participant.manage` (`A/modules/par/access.ts:260-265 [line UNVERIFIED: file has 61 lines]`). There is no unauthenticated enrolment route; the portal realm has no write route in par/gen/crm (only `/v1/me/team`, `/v1/me/customers`: `A/modules/gen/team-routes.ts:297 [line UNVERIFIED: file has 104 lines]`, `A/modules/crm/my-customers.ts:277,289 [line UNVERIFIED: file has 150 lines]`).
- Portal account (member login) is a second, staff-run step: `POST /v1/participants/:id/portal-account` (`A/modules/iam/portal-accounts.ts:139`) creates an `invited` portal `user_account`, queues an invitation mail job (`portal-accounts.ts:117-118`), member sets a password via `POST /v1/auth/invitations/accept` (`A/modules/iam/auth-routes.ts:182-187`). Sign-in by password or emailed code (`auth-routes.ts:121,129`).
- Invitation constraints: participant must be active, `can_earn`, have a contact e-mail, not pseudonymised (`portal-accounts.ts:73-78`); the person who recorded/entered the e-mail cannot send the invitation (two-person rule, `portal-accounts.ts:90-100`, error `SOD_SELF_APPROVAL`). Staff records an e-mail only when none exists, with step-up (`M/0704_bmkt_contact_email.sql:289-304 [line UNVERIFIED: file has 22 lines]`; `A/modules/par/participant-writes.ts:156-161`).
- Customers cannot get portal accounts: `assertEligible` rejects `not_can_earn` (`portal-accounts.ts:76`).
- Market must be Live (`A/modules/par/enrolment.ts:27-33`, `A/modules/ten/markets.ts:52-59`); `enrolled_at` not in the future and not before the latest committed period end (`enrolment.ts:35-48`).
- Tenant resolution: tenant id comes only from the session/key (`engineering/PROJECT_ENGINEERING_CONTEXT.md` "Multi-tenancy", X-08). A public `company.com/join/CODE` flow has no tenant context today. Precedent for a pre-tenant lookup: `connector_for_webhook` SECURITY DEFINER (`M/0205_b2_functions.sql:86-95`).

### 1.4 Positions vs participants
| Concept | Evidence |
|---|---|
| Participant = person/entity record (`individual|joint|entity`), `status active|merged`, never deleted | `M/0200:150-175`, guard `0200:180-194` (updated by 0504:147, 0506:19) |
| Type = effective-dated assignment of an admin-defined type with flags `can_earn, counts_as_end_customer, can_sponsor, can_hold_positions`; flags immutable; new type needs a second person's approval + step-up | `0200:86-146,197-228`, `A/modules/par/participant-types.ts:13,126-143` |
| Position = node in the trees; has `status pending|active|suspended|terminated`, `market_id`, `brand_id`, `plan_id` (unused, "arrives in B3") | `M/0201:6-25` |
| Ownership = effective-dated participant-to-position, one owner at a time (EXCLUDE) | `0201:64-87` |
| A participant may hold several positions; limit only via plan structural rule `genealogy.positions_limit` (no default) | `A/modules/par/positions.ts:138-153`, `A/modules/ten/plan-structure.ts:20` |
| Only participants whose type can hold positions get a position at enrolment | `A/modules/par/enrolment.ts:105-107` |
- Relationships hang off **positions**, not participants (`0201:91-117`). So "member" in the new vision maps to participant (type can_earn+can_sponsor+can_hold_positions) plus one position; the position is the unit that is sponsored, earns and services customers.

### 1.5 Placement
- Second tree kind `placement` (binary/matrix legs) in the same bitemporal `relationship` table (`0201:95,98`, `leg` CHECK `0201:110`). Width comes from the plan version, not a setting (`A/modules/par/positions.ts:52-58`, legacy setting retired `A/modules/ten/settings.ts:172-176`).
- Enrolment options: parent only (unilevel), parent+leg, or `auto:true` = breadth-first smallest free leg (`A/modules/par/schemas.ts:146-149 [line UNVERIFIED: file has 92 lines]`, `M/0205:223-249`); a taken leg falls back to auto and is audited (`A/modules/par/positions.ts:81-92,107-120`; test `enrolment.test.ts:191-207`).
- Invariants in DB: one open parent per child/kind (`0201:121-122`), leg uniqueness (`0201:123-124`), cycle/overlap/leg triggers under a per-tenant per-kind advisory lock (`0201:130-162`).
- For a sponsor-only referral product, placement is optional (a participant need not be placed: `placement` is optional, `A/modules/par/positions.ts:173`); no code path requires it.

### 1.6 As-of (bitemporal) queries
- Relationship has valid time (`valid_from/valid_to`) and system time (`recorded_at/superseded_at`) (`M/0201:89-117`). Predicate `validKnownAt` (`A/modules/gen/read-model.ts:6-8`).
- `GET /v1/genealogy/tree?as_of=&known_at=` (`A/modules/gen/tree-routes.ts:17-23,37-41,80-83`): `known_at` needs `as_of` and cannot be in the future; as-of reads bypass the read model and use the system of record (`tree-routes.ts:52-53`). Test: `A/modules/gen/tree.test.ts:100-121`.
- System time is forced to `now()` for the runtime role (`M/0207:120-139`); corrections supersede rather than update (`M/0205:185-198`; `M/0201:163-164` set-once guard).
- Limits: position **ownership** is valid-time only, not as-known (`A/modules/gen/nodes.ts:374-376 [line UNVERIFIED: file has 62 lines]` shortcut comment); position status uses `recorded_at` for as-known (`nodes.ts:379-381 [line UNVERIFIED: file has 62 lines]`). Customer servicing is valid-time only (`M/0202:204-229`, `crm_servicer_at` `M/0205:80-84`).
- Changes: sponsor/placement changes only through CAS cases `genealogy_change` / `genealogy_correction` with evidence + second-person approval (`A/modules/gen/genealogy-cases.ts:146-176,188-196`); optional change window rule (`genealogy-cases.ts:69-84`); corrections cannot be dated in committed periods (`M/0207:26-29`, GN007).

### 1.7 Customers and servicing (CRM)
- A customer is a `participant` whose current type has `counts_as_end_customer` (`M/0205:33-40,100-120`). No login, no portal account (see 1.3).
- `customer_servicing`: effective-dated, one servicer at a time per customer (EXCLUDE), `servicing_position_id NULL` = company, source `enrolment|first_order|manual|reassignment|migration` (`M/0202:204-229`).
- Writers: `crm_set_servicer` (only an **active** position can service; advisory lock per customer) (`M/0208:213-242`); first attributed order sets the servicer if none (`A/modules/ord/attribution.ts:85-104`); manual `PUT /v1/customers/:id/servicing` by staff/API key with `servicing.manage` (`A/modules/crm/servicing.ts:135-144`).
- Order attribution priority: buyer's own active position, else per `orders.attribution_precedence` link/code/servicing; hint differing from servicer sets `attribution_conflict` (`A/modules/ord/attribution.ts:65-82`).
- Reassignment on termination: rule `customers.reassignment_rule {rule: sponsor|company|customer_choice, notice_days 0..90}`, no default; unset blocks termination of a position that services customers (`M/0208:246-284`, `A/modules/ten/settings.ts:110-119`). **Gap:** only `rule = 'sponsor'` sets a target (`M/0208:268-274`); `customer_choice` falls through to company (NULL), i.e. the enum accepts a value that is not implemented.
- Member view: `GET /v1/me/customers`, `/v1/me/customers/:id` - read only; name, since/until, last order, order count, `repeat = order_count >= 2`; contact shown masked and only if `portal.customer_contact_visible` is true (unset = hidden) (`A/modules/crm/my-customers.ts:260-272 [line UNVERIFIED: file has 150 lines]`, `A/modules/ten/settings.ts:256`). Tests: `A/modules/crm/my-customers.test.ts:115-165`.
- Absent: leads, pipeline stages, follow-ups, notes, comms history, subscription info.

### 1.8 Team views
- Staff: `GET /v1/genealogy/tree` (one level of children per page, breadcrumbs max 50, read model or system of record), `GET /v1/genealogy/search`, `GET /v1/positions/:id/downline?viewer=` (`A/modules/gen/tree-routes.ts:80-88`, `A/modules/gen/position-routes.ts:122-131`). Requires `genealogy.read` for all markets (`tree-routes.ts:27`).
- Member: `GET /v1/me/team` (portal realm) = the same downline logic with viewer = one of the member's own positions; node outside own downline = 404 same as unknown (`A/modules/gen/team-routes.ts:297-322 [line UNVERIFIED: file has 104 lines]`; tests `A/modules/gen/team.test.ts:56-130`). Web: `apps/web/src/app/(portal)/portal/team/page.tsx` exists (UI shape UNVERIFIED).
- Visibility policy: `genealogy.visibility_policy {named_depth 1..20, contact_for_personally_sponsored}`, DPO (`privacy.manage`) approves changes; **safe default `named_depth: 1`, contact false** (`A/modules/gen/downline.ts:95-111`, `A/modules/ten/settings.ts:165-172`). Levels beyond named depth appear only as per-level counts (`downline.ts:153-176 [line UNVERIFIED: file has 130 lines]`). Every view is audited `GENEALOGY.DOWNLINE_VIEWED` (`position-routes.ts:112-115`).
- Absent: team sales, team commissions, active/inactive flags, growth, performance (volumes arrive with comp/runs, other subsystems).

### 1.9 Invitation flow and T&C
- Member login invitation: see 1.3. Staff user invitations are separate (`A/modules/iam/users-routes.ts:45`).
- T&C: `agreement_version` per market (uploaded document class `agreement`, `acceptance_required`) and `agreement_acceptance` (immutable, unique per participant+version, `evidence {channel, reference}`) (`M/0200:250-292`). Enrolment into a market whose current version needs acceptance fails 422 `AGREEMENT_ACCEPTANCE_REQUIRED` unless an acceptance of the current version is sent (`A/modules/par/agreements.ts:68-76`; test `enrolment.test.ts:173-189`). Reusable for terms/earnings-disclosure acceptance.

### 1.10 Scale limits of tree queries
Measured (spike, laptop, `engineering/increments/S/SPIKE_REPORT.md`): 2M positions - subtree page p95 2.8 ms except **root page 388 ms** (target 300 ms not met); 100k subtree move 3.4 s; as-of parent p95 1.42 ms; write latency NFR-PERF-02 "not measurable" (SPIKE_REPORT verdict table). 
Code-level limits found:
| Limit | Evidence |
|---|---|
| Read model is **fully rebuilt** (all positions of the tenant/kind) whenever any relationship or position insert marks it stale; job runs every minute | `A/modules/gen/rebuild.ts:225-234,278-306,337 [line UNVERIFIED: file has 144 lines]`; `M/0207:143-150`; `M/0303:26-34` |
| While stale, tree/downline reads fall back to recursive CTEs on `relationship` (correct but slower); fallback walk bounded by `GENEALOGY_FALLBACK_MAX_DEPTH` (default 10,000), denies at the bound | `A/modules/gen/read-model.ts:162-173 [line UNVERIFIED: file has 62 lines]`, `A/modules/gen/downline.ts:119-139 [line UNVERIFIED: file has 130 lines]`, `A/config.ts:93` |
| Root listing in system-of-record mode scans `position` (shortcut comment) | `A/modules/gen/tree.ts:52-58` |
| Hidden-level counts scan the hidden subtree on each request (shortcut: "cache per (model_version, position) when large downlines need it") | `A/modules/gen/downline.ts:150-153 [line UNVERIFIED: file has 130 lines]` |
| Portal team search = recursive CTE to `named_depth` then ILIKE on names (no index) | `A/modules/gen/team-routes.ts:270-291 [line UNVERIFIED: file has 104 lines]` |
| Page size cap `GENEALOGY_PAGE_MAX` 200 | `A/config.ts:94`, `tree-routes.ts:32` |
| All relationship inserts per tenant+kind serialise on one advisory lock; audit chain also takes a per-tenant lock; positions-limit takes a per-participant lock. A burst of public sign-ups for one tenant serialises | `M/0201:132`, `M/0205:165`, `A/modules/par/signals.ts:40-42`, `A/modules/par/positions.ts:143` |
| Each enrolment marks the model stale -> full rebuild within a minute; at 100k positions build 2.97 s, 2M 38.6 s after ANALYZE (spike) | SPIKE_REPORT 2.1; `A/modules/gen/rebuild.ts:251 [line UNVERIFIED: file has 144 lines]` |
| ltree GiST only on 128-level prefix; labels base36 <= 6 chars | `M/0201:189`, `M/0200:20-39` |
| Engine run memory: 750k positions pass, 1M/2M OOM at 4 GB (not this subsystem but consumes its snapshot) | `engineering/MASTER_PROJECT_MEMORY.md` B4/B6 "Open" lines |
A referral network of members selling subscriptions is likely shallow and wide (unilevel); the design handles this. The binding risks are write serialisation per tenant and rebuild churn, not query depth.

## 2. What works (verified by code + tests)
- Atomic enrolment (participant, type, signals, duplicate check, position, sponsor, placement, agreement, servicer, audit) in one transaction with `Idempotency-Key` replay (`A/modules/par/enrolment.ts:83-124`; `A/modules/par/participant-writes.ts:147-152`; test `enrolment.test.ts:68-91`).
- Bitemporal, append-only genealogy with DB-enforced invariants (cycle, overlap, leg, one open parent) and corrections that supersede (`M/0201`, `M/0205:157-219`; test `rebuild.test.ts`, `tree.test.ts`).
- Concurrent leg claims resolved deterministically and audited (`enrolment.test.ts:191-207`).
- Duplicate/fake-account signals: HMAC digests of identity_ref, payment_fingerprint, address, device_id; configurable match rule; match opens a system case and can hold the new position `pending` (`A/modules/par/signals.ts:19-36,75-113`, `A/modules/par/enrolment.ts:103-106`, `M/0207:30-35` PA003). Setting `participants.duplicate_matching` has no default; unset = no matching (`signals.ts:77`).
- Duplicate case outcomes merge/allow/terminate with second-person approval (`A/modules/par/duplicate-case.ts:11-100`).
- Member-safe views: downline policy with DPO approval, 404-not-403 for out-of-downline, audited views (`A/modules/gen/downline.ts`, `position-routes.ts:95-120`).
- Servicing history preserved; reassignment never rewrites history (`M/0207:78-79` comment, `M/0208:275-282`).
- Contact masking, audited unmask with step-up, erasure/pseudonymisation guard (`A/modules/par/participants.ts:107-120`, `M/0504 participant_guard`, `M/0506:19-38`).
- Position lifecycle with history, status-change dating rules, optional plan-driven re-parenting on termination, positions limit, change window (`M/0207:7-43`, `A/modules/gen/positions.ts:284-355 [line UNVERIFIED: file has 218 lines]`).
- API-key enrolment as service account with actor pair (`enrolment.test.ts:209-237`).

## 3. What is incomplete or missing relative to the new vision
| Vision need | State |
|---|---|
| Referral code auto-captured from `company.com/join/CODE` | Missing (no code, no capture, no public route, no tenant resolution for anonymous callers) |
| Registration form: name, email, phone, password, T&C | Missing as one step. Enrolment takes display_name + contact + agreement; password only after staff invitation (two-person) |
| Per-member personal/product/service referral links, landing pages, share, click/lead/conversion tracking | Missing. Only order-time `link|code` hints carrying a `position_ref` (`A/modules/ord/schemas.ts:18`) |
| Leads, pipeline stages, follow-ups, notes, comms history | Missing (no tables). Customers are read-only servicing rows |
| Customer accounts/login/purchase/renewal | Missing; customers have no user account (`A/modules/iam/portal-accounts.ts:76`) |
| Network performance, team sales/commissions, active/inactive, growth | Missing in this subsystem; downline view is names/status/counts only |
| Tree view as secondary, list view | List/drill-down exists (one level per page); no dedicated "tree not primary" issue |
| Self-referral / fake-sale safeguards | Partial: duplicate signals (opt-in), position can_sponsor flag, cycle guard, positions limit (opt-in). No explicit rule that a participant may not sponsor a second position of their own under their first (grep for self-sponsor guard in `A/par`, `A/gen`, `M/02*` found none; `resolveSponsor` never compares owners, `A/modules/par/positions.ts:26-44`) |
| `customer_choice` reassignment | Accepted by schema, implemented as company (`M/0208:268-274`) |
| Referral relationship distinct from sponsor | Only kinds `sponsor`/`placement` (CHECK constraints `M/0201:95,170,180`; `A/modules/gen/read-model.ts:3`) |
| Member onboarding/guided steps, notifications to sponsor of new sign-up | None found in scope |

## 4. Reusable assets for the Digital Product & Services model
| Asset | How to reuse |
|---|---|
| `participant` + `participant_type` (+ approval) | Define new types (e.g. MEMBER can_earn/can_sponsor/can_hold_positions; CUSTOMER counts_as_end_customer; LEAD as a type or new table). Types are config, no code change; each needs second-person approval (`A/modules/par/participant-types.ts:126-143`) |
| `position` + `relationship(kind='sponsor')` | The referral tree: member = participant + one position; sponsor edge = "referred by". Keep unilevel; skip placement |
| `enrol()` transaction | Back end for a public join BFF using an API key scope `participants:write` (`A/modules/par/access.ts:260-265 [line UNVERIFIED: file has 61 lines]`); add a pre-tenant resolver for the join code (pattern: `connector_for_webhook`, `M/0205:86-95`) |
| `agreement_version/acceptance` | T&C, earnings disclosure and refund-policy acceptance with evidence; per market |
| `participant_signal` + duplicate case | Fake-account and referral-fraud detection (device, payment fingerprint, identity ref, address); hold-pending mechanism for suspected duplicates |
| `customer_servicing` + `crm_servicer_at` + order attribution | Customer-to-member ownership with history; commission attribution source (precedence setting, conflict flag) |
| Genealogy change/correction cases | Governed re-attribution of a member's sponsor; keeps audit trail against referral manipulation |
| `/v1/me/team`, `/v1/me/customers`, visibility policy | Member network and customer lists; extend rather than replace; policy value `named_depth` configurable up to 20 with DPO approval |
| Portal account invitation + sign-in (password/code/Firebase) | Member login backbone; extend eligibility for customers only if CONFLICT X-16 is superseded |
| `path_node` read model, paging, as-of | Network list/tree and "as of month-end" reports |
| Settings with no shipped default (DEC-14 pattern) | Matches the brief's "configurable PROPOSED DEFAULT" rule for referral/attribution policy |
| `site/leads` | Only a file-append form capture; a starting point for anonymous lead intake but has no tenant, no ref, no DB (`site/leads/server.mjs:92`) |

## 5. CONFLICTS needing a superseding ADR (not silently resolved)
| # | New vision | Existing record | Severity |
|---|---|---|---|
| C1 | Customers register, log in, buy, renew, get access | X-16 "No customer accounts / storefront screens", DEC-13 "Customers are not users" (`engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:58,88`); portal accounts limited to `can_earn` (`A/modules/iam/portal-accounts.ts:76`) | high |
| C2 | Marketplace/storefront, checkout | X-13, DEC-06 "Commerce integrated, not built" (`DECISIONS...:55,81`) | high |
| C3 | Member CRM with pipeline, follow-ups, notes | X-13 "No ... CRM pipelines" (`DECISIONS...:55`); today only servicing rows | high |
| C4 | Recruitment-driven public join with referral links | X-17 "No recruiting tools" (`DECISIONS...:59`); PD-01 excludes plans paying solely on recruitment (`DECISIONS...:68`) | high |
| C5 | Network performance, team sales, growth for members | X-01 / BR-HON-01 no leaderboards, growth, targets, rankings in distributor UI (`DECISIONS...:43`; `engineering/MASTER_PROJECT_MEMORY.md` Stitch section); default downline depth 1 with DPO approval for more | high |
| C6 | Bangladesh-based network with team commissions | DEC-20/X-20: no Bangladesh MLM pack; tenants cannot select Bangladesh for multi-level plans (`DECISIONS...:62,94`); research says MLM Act 2013 requires licence, none issued since 2015, penalties 5-10 years (`research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:15-18,26-28`). Whether a single-level referral commission is outside the Act is COUNSEL-REQUIRED (`70:38`, AQ-BD-01). grep found no code that gates Bangladesh (UNVERIFIED that X-20 enforcement exists) | high |
| C7 | Wallet, balances, withdrawals (adjacent) | X-03 no wallets; "earnings balance owed by the tenant" only (`DECISIONS...:45`) | high (other subsystem; flagged because member dashboard shows it) |
| C8 | Simple self-service referral re-assignment | Sponsor changes require case + evidence + second person (`A/modules/gen/genealogy-cases.ts:147`); X-06/X-24 tree never altered to implement a pay rule, append-only | medium (integrity feature; keep) |
| C9 | Customer contact visible to member for CRM | Hidden by default; masked when visible; DPO-sensitive (`A/modules/crm/my-customers.ts:269-272 [line UNVERIFIED: file has 150 lines]`) | medium |
| C10 | Tenant resolved from join URL | Tenant id from session only, never from client (X-08) | medium (needs a reviewed pre-tenant lookup) |

## 6. Backward-compatibility hazards
1. **Never rewrite or delete history.** Participants and positions cannot be deleted (`M/0200:184-186`, `M/0201:31-33`); relationship rows change only `valid_to/superseded_at` once (`M/0201:163-164`); ownership, servicing, status history, signals, acceptances are set-once/immutable (`0200:227-228,246-247,267-268,291-292`, `0201:60-61,86-87`, `0202:228-229`). Migrations must add columns/tables only; existing members, sponsor edges and servicing rows must be preserved as-is.
2. **Committed periods freeze dates.** Enrolment, status changes and corrections cannot be dated before the latest committed period end (`A/modules/par/enrolment.ts:44`, `M/0207:26-29`). Backfilling or re-dating existing referral relationships into the new model will be refused for committed periods; historic payouts were calculated from the sponsor tree as it stood.
3. **Sponsor tree feeds the plan engine and past commissions.** Re-interpreting `sponsor` as "referrer", or adding a `referral` kind, touches CHECKs on `relationship`, `path_model`, `path_node` (`M/0201:95,170,180`) and `KINDS` (`A/modules/gen/read-model.ts:3`). Existing sponsor rows must keep their meaning for committed runs (replay/restatement). Do not repoint existing edges to implement new commission rules (X-06).
4. **Servicing drives order attribution.** Changing default servicer or reassignment semantics changes who earns on future orders; history rows are never rewritten (`M/0207:78-79`). The unimplemented `customer_choice` rule currently behaves as company; fixing it changes behaviour for tenants that already set it (UNVERIFIED whether any have).
5. **Participant types are immutable and approval-gated.** Flags cannot be edited, only new codes (`M/0200:84-85,122-146`); the type assignment EXCLUDE forbids overlap (`0200:209-210`). A migration of "distributor" to "member" must be a dated type change with reason (`A/modules/par/participant-writes.ts:44-76`), not an update; `changeType` refuses a type that cannot hold positions while the participant owns open positions (`participant-writes.ts:60-65`).
6. **`external_ref` is unique per tenant, printable ASCII 1..100** (`M/0200:153,173`). A public sign-up needs a generator; imported members keep their existing refs.
7. **Position labels come from a global sequence and appear in stored ltree paths** (`M/0200:37-38`, `M/0201:183`). Do not re-label; do not expose as codes.
8. **Actor pair CHECK**: `created_by_type IN ('user','service_account','system')` (`M/0200:165-166`, same on position/relationship/servicing). A public sign-up actor must be a service account or system; a new actor kind needs a migration touching many tables. Portal transactions currently write as `'user'` (`A/lib/db.ts:126`).
9. **Portal RLS and session sweep.** New per-participant tables must keep portal self policies (MASTER_PROJECT_MEMORY B5 contracts "T-B5-40 sweeps every non-portal route with a portal session"); any new member-facing route must be added deliberately.
10. **Personal data.** Contact is plain jsonb with masking, erasure by pseudonymisation (`M/0200:157,169`, `M/0504 participant_guard`); referral/lead data added for CRM becomes personal data of prospects who never consented - needs privacy design (COUNSEL-REQUIRED per jurisdiction).
11. **Existing tests assume staff-only enrolment and default `named_depth: 1`** (`A/modules/gen/downline.test.ts:59-75`, `A/modules/par/enrolment.test.ts`); changing defaults breaks them intentionally.
12. **Migration state of environments differs** (several DBs at older numbers; in-place edits of 0701/0702 noted in MASTER_PROJECT_MEMORY). Use new numbers only (next free per memory: 0706 for B-MKT range; V1 range 0800-0899). Transformation range allocation is UNVERIFIED.

## 7. Proposed configurable policy items (PROPOSED DEFAULT only; require business confirmation; stored as settings, not code)
| Setting (proposed key) | Purpose | PROPOSED DEFAULT |
|---|---|---|
| `referral.code_policy` | Format/length/charset of member referral codes, regenerate allowed | UNSET (no default invented); recommend non-sequential random, separate from `position_ref` |
| `referral.capture_precedence` | Link vs code vs typed vs servicer when they disagree | reuse `orders.attribution_precedence` semantics; PROPOSED DEFAULT: first-recorded wins, conflicts flagged for review |
| `referral.self_referral_rule` | Block member from sponsoring own second position / same-signal accounts | PROPOSED DEFAULT: block, enable duplicate matching on identity_ref + payment_fingerprint, hold activation on match |
| `referral.attribution_window_days` | Lifetime of a link click before purchase | UNSET; business decision |
| `members.signup_requires_agreement` | T&C/disclosure acceptance at join | PROPOSED DEFAULT: required (reuses `agreement_version.acceptance_required`) |
| `genealogy.visibility_policy.named_depth` | Network depth shown to members | keep platform safe default 1 until DPO approves more |
| `customers.reassignment_rule` | Customer owner when a member terminates | no default exists (DEC-14); implement `customer_choice` before offering it |

## 8. Key files
| Path | Role |
|---|---|
| `A/modules/par/enrolment.ts` | enrolment transaction (sponsor, placement, servicer, duplicates, agreement) |
| `A/modules/par/positions.ts` | sponsor resolution, placement, positions limit |
| `A/modules/par/participant-writes.ts`, `access.ts` | write routes (API key or session) |
| `A/modules/par/signals.ts`, `duplicate-case.ts` | duplicate/fake account detection and review |
| `A/modules/par/agreements.ts` | agreement versions and acceptances |
| `A/modules/gen/tree.ts`, `tree-routes.ts`, `nodes.ts`, `read-model.ts`, `rebuild.ts` | tree reads, as-of, read model |
| `A/modules/gen/downline.ts`, `team-routes.ts`, `position-routes.ts` | downline policy, member team view, status |
| `A/modules/gen/genealogy-cases.ts`, `positions.ts` | governed sponsor/placement change, termination re-parenting |
| `A/modules/crm/servicing.ts`, `my-customers.ts` | servicing API and member customers |
| `A/modules/ord/attribution.ts` | link/code/servicing attribution of orders |
| `A/modules/iam/portal-accounts.ts`, `auth-routes.ts` | member login invitation |
| `M/0200`, `0201`, `0202`, `0205`, `0207`, `0208`, `0303`, `0704` | schema and SQL contracts |
