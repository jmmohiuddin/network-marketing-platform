# Gap analysis: Network management (requirement area 6)

Scope: direct referrals, full network, structure, individual performance, team sales, team commissions, active/inactive, growth; list view and tree view (tree not primary); sales focus; reuse of the genealogy/team module; X-01 leaderboard ban; scalability.
Method: audit notes in `engineering/transformation/audit/` (participants_referral read in full; others via digest) plus code re-read at the paths cited. Evidence form `path:line`. `A/` = `apps/api/src/` (modules cited as `A/modules/<name>/`), `W/` = `apps/web/src/`, `M/` = `packages/db/migrations/`. Not read = UNVERIFIED. Legal points repeat repo research only and are COUNSEL-REQUIRED. Every default is a PROPOSED DEFAULT, held as configuration, needing business confirmation (X-11 / DEC-14). Sizes: S <= 1 wk, M 1-3, L 3-8, XL > 8 (one engineer incl. tests). No source code was changed.

## 1. Verdict

- **The structure half exists and is strong; the performance half does not exist at all.** Sponsor tree is bitemporal, append-only, DB-guarded (`M/0201_b2_genealogy.sql:91-162`), has a member-safe downline view (`A/modules/gen/downline.ts`, `A/modules/gen/team-routes.ts:78`, web `W/features/portal/team.tsx`) and a staff explorer (`W/features/genealogy/*`, nav key `genealogy`, `A/modules/iam/me-routes.ts:38`). That covers direct referrals, tree and list-by-drill-in, as-of history and search within the named depth.
- **No network metric exists.** Nothing reads sales, customers, commissions or activity per position or per downline. The team view returns names, status, enrolment date and per-level counts only (`A/modules/gen/downline.ts:116-123`, `A/modules/gen/downline.ts:61-93`). The web file says in its header "Never volume rankings, head counts per leg, totals of the network or portraits" (`W/features/portal/team.tsx:24`). "Active/inactive" today is only `position.status` (pending/active/suspended/terminated), an administrative state, not a sales state. The only precedent for a sales-based "active" is the staff dashboard "active earners" = payees of a committed run with gross > 0 (`A/modules/rpt/definitions.ts`, `A/modules/rpt/dashboards.ts:45`).
- **The binding constraint is policy, not code.** "Full network", "team sales", "growth" and "network performance" collide with X-01/BR-HON-01 (treated as hard, K-4), X-17, the DPO-approved visibility policy (default `named_depth: 1`, max 20: `A/modules/ten/settings.ts:165-168`, `A/modules/gen/downline.ts:7`), and for Bangladesh X-20/DEC-20 (not code-enforced; COUNSEL-REQUIRED). The vision's own wording ("focus on real sales", "recruitment alone is not product revenue", "tree not primary") is the compatible reading: sales-based, policy-limited, no ranking, no growth deltas.
- **Recommended shape:** a thin new module `net` (rollups, performance reads, integrity scan) on top of GEN, never a second tree. Referral network = existing `relationship.kind='sponsor'` (ADR-NET-1: no new relationship kind; touching the CHECKs at `M/0201:95,170,180` and `A/modules/gen/read-model.ts:3` would affect committed-run replay). Members and customers remain participants (par audit). Performance comes from a derived, rebuildable rollup built from `sales_order`/`order_event`/`path_node`, not from the batch run, so it works per sale and cannot diverge from money (money stays in ledger/commission areas).
- **Biggest risks:** (1) X-01 reading of "performance/growth" (needs ADR-NET-2); (2) privacy of other members' sales numbers (no `portal_self` policy covers position/relationship/sales_order: row isolation is route-SQL only); (3) write serialisation and read-model churn under public sign-ups (per-tenant relationship advisory lock `M/0201:132`, audit lock `M/0003:56`, full rebuild every minute `A/modules/gen/rebuild.ts`); (4) Bangladesh multi-level legality.

## 2. What exists (verified)

| Asset | Evidence | Note |
|---|---|---|
| Sponsor tree, bitemporal, append-only, cycle/overlap/one-parent invariants | `M/0201:91-162`; `A/modules/gen/read-model.ts:6-8` | Reuse as referral tree |
| `path_model`/`path_node` ltree read model with `depth`, `subtree_count`; stale -> recursive CTE fallback bounded by `GENEALOGY_FALLBACK_MAX_DEPTH` | `M/0201:167-198`; `A/modules/gen/read-model.ts:20-62`; `A/modules/gen/downline.ts:30-58` | Never widens access (BR-GEN-12) |
| Staff tree/search/as-of/known-at | `A/modules/gen/tree-routes.ts:80-89`; web `W/features/genealogy/explorer.tsx`, `tree-list.tsx` (direct count + subtree count) | Needs `genealogy.read` for all markets (`tree-routes.ts:27`) |
| Staff downline as a viewer would see it | `GET /v1/positions/:id/downline` `A/modules/gen/position-routes.ts:123`; `downlineView` `position-routes.ts:95` | Shared with portal |
| Member team view: own positions, node drill-in, name/ref search to named depth, hidden levels as counts, audited `GENEALOGY.DOWNLINE_VIEWED` | `A/modules/gen/team-routes.ts:78-103`; tests `A/modules/gen/team.test.ts`, `downline.test.ts` | 404 outside downline (TS-20) |
| Visibility policy `genealogy.visibility_policy {named_depth 1..20, contact_for_personally_sponsored}`, DPO approver, safe default depth 1 / no contact | `A/modules/ten/settings.ts:165-171`; `A/modules/gen/downline.ts:7,116-123` | Field matrix: level 1 no contact unless policy; level >= 2 name/ref/status |
| Nav: Team replaces Customers when `can_sponsor && has_downline` | `A/modules/iam/me-routes.ts:68-79`; `has_downline` `M/0500:220` | 5-item bottom nav |
| Governed sponsor/placement change and correction (case + evidence + second person) | `A/modules/gen/genealogy-cases.ts:146-196` | Anti-manipulation control; keep |
| Duplicate/fake signals (HMAC digests; opt-in matching `participants.duplicate_matching`), positions limit (opt-in plan rule) | `A/modules/par/signals.ts`; `A/modules/ten/settings.ts:96`; `A/modules/par/positions.ts:134-153` | No default: unset = no matching |
| Customer servicing, "My customers" read-only, no earnings per customer | `A/modules/crm/my-customers.ts`; `W/features/portal/customers.tsx:15-17` | Customers are NOT network members |
| Recruitment-only pay guard predicate | `A/modules/cpl/guardrail-checks.ts:43-100` (audit digest) | No rows ship |
| Committed measures per position (group volume as plan defines) | `qualification_state.measures` `M/0301:448-463`; `A/modules/comp/rank.ts:1-50` | No `portal_self` policy on `qualification_state`; rank route filters by owner in SQL |
| Per-level explanation of team commission without identities | `A/modules/comp/explanation.ts:1-8` | Basis for "team commissions by level" |
| Attribution of sales to a position | `sales_order.attributed_position_id`, `credited_at`, index `M/0203:88,115-116` | Input for rollups |

## 3. Requirement classification

Status vocabulary: exists / enhance / new / drop / conflict. Sizes are for this area only; dependencies on sibling areas are named.

| ID | Requirement | Status | Existing assets | Work | Size | Risk |
|---|---|---|---|---|---|---|
| N1 | Direct referrals list | enhance | `/v1/me/team` children at level 1 (`team-routes.ts:78`, `downline.ts:116-123`); web `team.tsx` | Add "Referred members" list view (keyset, filters by status/active, search by name/ref) over the same `downlineView`; add activity flag and sale count per policy; label "referral" in UI only (data stays `sponsor`); keep `/portal/team` and nav key `team` | M | Medium: X-17 reading of recruit lists; pinned tests |
| N2 | Full network (all levels) | enhance + conflict | named depth policy; `hiddenLevels` counts (`downline.ts:61-93`) | "Full network" = named members to `named_depth` + per-level counts and aggregate sales beyond it; no identities past the policy; raising depth stays a DPO-approved setting change. Add min-group-size rule R-N6 so aggregates cannot expose one person | M | High: privacy (BR-DAT-03), `team.tsx:24` bans "totals of the network", COUNSEL-REQUIRED |
| N3 | Network structure view; tree secondary, list primary | enhance | staff `tree-list.tsx`/`explorer.tsx`; member drill-in `team.tsx` (list of children with breadcrumbs) | Keep list/drill-in as default. Optional expandable outline on lg+ for members built on the same endpoint (lazy per level, one page each). No drawn graph on phones. Staff tree already exists | M | Medium: UI_UX 4.4 "never a drawn tree"; ADR-UX-1 (member_dashboard note) |
| N4 | Individual member performance (per referral) | new | `sales_order.attributed_position_id` + `credited_at`; `order_event` refunds; `result_line` (own, portal_self) | `network_position_period` rollup: own paid sales count/net amount, active customers, per position and reporting period; read through a policy-checked function, only for positions within named depth; own performance is owned by the My Sales area and reuses the same rollup | L | High: another member's sales are personal data; X-01 |
| N5 | Team sales (aggregate, all levels) | new | `path_node` subtree; `subtree_count` exists, no sales | Rollup column `team_sales_net_minor` per position/period over all levels (sales credited under the position's subtree as of the order date); per-level aggregate for hidden levels; label "recorded sales, net of refunds, not a projection" | L | High: refunds/late orders must reverse; as-of rule (R-N5); X-01 |
| N6 | Team commissions (what I earned from my team) | enhance | `result_line` rows with `source_kind='downline_volume'/'match'` under `portal_self` (`M/0500:254-257`); per-level aggregates `A/modules/comp/explanation.ts`; commission-entry design in `gap/commission_engine.md` | Network page shows "earned from my team, by level" from the commission area's entries/lines; no new money store. Depends on commission area (team kind default OFF per market, CE-05) | M (S here, rest is commission area) | High: X-20 (Bangladesh), X-02 earnings only from real payouts for uncommitted amounts |
| N7 | Active / inactive classification | new | `position.status` only; "active earner" precedent `A/modules/rpt/dashboards.ts:45` | Business definition R-N3 as approved setting `network.activity_policy`; computed in rollup (flag + `since`); filter in list; staff report of inactive counts. Never enrolment-based | M | Medium: definition missing (no number invented) |
| N8 | Network growth | conflict | as-of tree reads give historical structure (`tree-routes.ts:37-83`) | Member-facing: refused by default (no growth deltas, streaks, rankings, targets). Offer instead plain monthly history of recorded sales and active-customer counts for the member's own business, no percent change, no comparison. Staff: operational counts of new/terminated positions per period from `position_status_history` (staff dashboards may show operational deltas, MASTER_PROJECT_MEMORY.md:74). Needs ADR-NET-2 | M | High: BR-HON-01 treated as hard; TS-53 regex; recruit-count metrics ARE X-01 territory |
| N9 | Search / filter / sort / paging in list view | enhance | name/ref search to named depth by recursive CTE + ILIKE, no index, cap 50 (`team-routes.ts:51-76`, audit 1.10) | Add status/active filter, "joined" and name sort, keyset paging; **no performance sort or rank field on any member route** (hard rule R-N7). Index/trigram or a rollup-side search column for large downlines (extension availability UNVERIFIED) | M | Medium: perf at wide unilevel |
| N10 | Admin "Network" screen | enhance | `/genealogy` explorer (`me-routes.ts:38`), `/people` list, genealogy cases | Rename entry to Network (nav key kept), add performance and activity columns for operations and fraud review, link to integrity flags and genealogy cases; market-scoped permission `network.read` (today `genealogy.read` requires all markets, `tree-routes.ts:27`). Sorting staff lists by performance = ranking: needs ADR-NET-2 decision | M | Medium: dashboards test forbids `rank|leader|target` field names (`A/modules/rpt/dashboards.test.ts:84`) |
| N11 | Sales-focused network; recruitment alone is not revenue | enhance | `enrolment_only_pay` predicate (`cpl/guardrail-checks.ts:43-100`), BR-GRD-01 | Design rules: no widget or API keyed on recruit/enrolment count as performance; referral count only shown next to sales context; no payout or activity from enrolment; integrity checks on network (N16); copy scanned for claims | S | Medium |
| N12 | X-01 leaderboard ban (member and API) | enhance | TS-53 regex `team-rank.test.tsx:158-161`; `refused-content.test.ts`; `FORBIDDEN_FIELDS` `rpt/dashboards.test.ts:84`; `comp/portal.test.ts:63` | Extend all four patterns to the new routes and pages; add contract test "no member list endpoint accepts a sort or returns a field that orders members by performance"; narrow regexes only by ADR (words like "project", "target" are ordinary), never delete | S-M | Medium |
| N13 | Reuse of genealogy/team module | enhance | GEN facade `A/modules/gen/index.ts:22-29` exports only `genModule`, `genCaseTypes`, `REBUILD_JOB_NAME`; `downlineView`, `policyInForce`, `levelsBelow` are module-internal | Add facade exports (`downlineView`, `policyInForce`, `levelsBelow`, `positionsOwnedBy`); new `net` module imports GEN and ORD only through facades (boundary test); no second tree, no copy of visibility logic | S | Low |
| N14 | Referral edge creation at sign-up | new (other area) | `enrol()` writes the sponsor edge (`A/modules/par/positions.ts:168-172`) | Owned by registration/onboarding area (G2, G7). Network area requires: edge always via `enrol()`/cases, never re-pointed (X-06/X-24), actor = system/service account | n/a here | High if bypassed |
| N15 | Sponsor correction / referral change | exists | genealogy cases (`genealogy-cases.ts:146-196`) | Keep as integrity control; member "request correction" entry owned by registration area (G27) | S | Low |
| N16 | Network integrity (self-referral, rings, fake accounts, artificial activity) | new | `resolveSponsor` never compares owners (`A/modules/par/positions.ts:26-44`); cycle trigger GN001; duplicate signals opt-in; positions limit opt-in | (a) hard guard: sponsor position owner must differ from the new position's owner (same participant) and from any owner in its chain within the same participant; (b) `net.integrity.scan` job: shared signals (identity ref, payment fingerprint, device, address) between sponsor and downline, burst sign-ups, sales only between related accounts, same-payer repeat purchases; (c) flags -> CAS case `referral_review` (shared with sales_center) with hold on commission eligibility; (d) default duplicate matching on (R-N10) | L | High: false positives; DB CHECK widening for case type and signal kinds |
| N17 | Scalability of network reads and sign-up bursts | new/enhance | rebuild every minute marks stale per structural write (`M/0201:132`, `0207:141-150`; `A/modules/gen/rebuild.ts`); hidden-level scan per request (`downline.ts:61-63`); spike: 2M positions, root page 388 ms (> 300 ms target), rebuild 38.6 s | Rollup removes per-request subtree scans; cache hidden-level counts in rollup; load tests for wide unilevel (1 sponsor with 100k directs), 1M positions, burst of sign-ups for one tenant (lock contention); consider incremental leaf-add path update (large, only if measured) | L | High: S-1 engine memory and per-tenant locks UNVERIFIED at scale |
| N18 | Privacy, isolation, erasure for network data | enhance | `portal_self` pattern `M/0500:254-289`; no policy on `position`, `relationship`, `sales_order`, `qualification_state`; `prv_personal_data_map`, `prv_erasure_blockers` | New tables: `portal_self` keyed to the position owner and NO direct member-session read of other members' rows; downline metrics only through a SECURITY DEFINER function that checks downline + policy (mirrors `levelsBelow`). Add to personal-data map, erasure blockers, export model, isolation cases | M | High: db audit H13/H14; pinned policy-list test |
| N19 | Multi-level views and team commission per market (Bangladesh gate) | conflict | X-20/DEC-20 are documents only (`ten/markets.ts:97`, no code gate per audit) | Per-market switch `network.member_view` + pack rule; team widgets and levels > 1 default OFF where the market pack is not counsel-confirmed; add guardrail `commission_depth_exceeds`/`single_level_only` (commission/compliance areas) | S-M | High: COUNSEL-REQUIRED (AQ-BD-01..04, `research-completion/70:15-18,38,78`) |
| N20 | Notifications about the network (new referral, first sale) | new | `notify_participant`, 6 topics (`M/0701:376-386`) | Owned by registration G26; network area adds "first recorded sale by a referral" only if R-N6 allows naming; otherwise omit | S | Medium |
| N21 | Terminated / suspended / erased members in the tree | enhance | termination = status only, no relationship change (ENGINE_GENEALOGY BR-GEN-07); rule re-parenting `genealogy-cases`/`positions.ts:284-355 [line UNVERIFIED: file has 218 lines]`; `participant_pseudonymised` | Define display label and counting rules (R-N9); tests; nothing re-parented for pay (X-06) | S | Medium |
| N22 | Placement (binary/matrix) tree exposure | drop (for members) | `placement` kind exists (`M/0201:95`) | Do not expose placement/spillover in member network views; the referral business is unilevel sponsor only; keep dormant | S | Low: spillover pays on others' sales (X-17/X-20) |
| N23 | Member export of downline | drop | `my-customers.ts` header: no exports | No member CSV/export of other members (personal data, recruiting tool). Staff export via existing list-export pattern after widening saved-view CHECK (`M/0603:8`) | S | Low |
| N24 | Mobile-first network UX (list default, 390 px) | enhance | portal shell, `ShowMore`/`useShownList`, 44 px targets (web audit) | Stack cards, link-based "show more", filters as chips; i18n keys in every catalogue (release test), `bn` catalogue is the portal area's; 150 KB budget already missed (BUG-132) | M | Medium |
| N25 | Admin analytics: referral conversion, member sales performance | enhance (other area) | `rpt` dashboards, per-person figures forbidden (`rpt/definitions.ts:5-6`) | Owned by reports area; network area exposes rollup facts only. Per-person ranking needs ADR-NET-2 | n/a | High |
| N26 | Existing members, sponsor edges, balances preserved | enhance | append-only genealogy and ledger (X-24) | Additive migrations only; rollup rebuilt from history; no touch to `relationship`, `position`, `customer_servicing`; backup before migrate (deploy has none, `deploy/deploy.sh:31-45`) | S | High if not rehearsed |

Roll-up (indicative, one team): 5 L (N4, N5, N16, N17 and shared prerequisites), 8 M, rest S; roughly 4 to 6 engineer-months excluding ADR/counsel lead time and sibling-area prerequisites (offerings, subscriptions, commission entries, registration).

## 4. Proposed design (summary of decisions)

1. **One tree.** Referral network = `relationship.kind='sponsor'` + `position`. "Member" = participant of an earning type + position (par audit, hazard 5). Customers stay out of the network list.
2. **Rollup, not a ledger.** `network_position_period` is derived and rebuildable (same discipline as `path_node`, "never a source of truth"), built by job `net.rollup.build` after each committed run and on a schedule from `sales_order` + `order_event` + `path_node`. Control totals: sum of position rows for the tenant equals sales net of events (same control idea as `M/0404:128-136`). Money truth stays ledger/run.
3. **Per-sale freshness without batch coupling.** Rollup reads orders, not runs. Sales credited in an open period are shown as "recorded, not final"; commissions shown only per commission area rules (committed lines, or labelled provisional per its `commissions.provisional_display`).
4. **Visibility = existing policy, extended not bypassed.** Another member's name/status/joined/activity flag within `named_depth`; amounts only as aggregates over at least a minimum group (R-N6); contact never. All reads audited like `GENEALOGY.DOWNLINE_VIEWED`.
5. **No ranking by construction.** Member routes accept only name/joined/status sort; no ordinal, percentile, "top", "compare", delta or streak fields; staff routes follow ADR-NET-2.
6. **Integrity first.** Same-owner sponsor guard is a DB-level check, not UI. Scan job raises flags into the shared `referral_review` case flow; flagged positions are held for commission eligibility (commission area gate).
7. **Market gating.** `network.member_view` per market, default OFF for team widgets; depth > 1 and team commission only where the pack rule is counsel-confirmed (COUNSEL-REQUIRED).

## 5. Proposed new tables (names only; snake_case singular, `tenant_id`, composite `(tenant_id,id)` FKs, `apply_tenant_rls`, new migration range PROPOSED 0900-0999, sub-band to be allocated; 0001-0705 are checksum-locked `packages/db/src/migrate.ts:84-92`)

- `network_position_period` (derived, rebuildable: position, period bucket, own paid sales count and net minor, active customer count, direct referral count, direct active count, team sales net minor, active flag and since, model_version, built_at). `portal_self` by position owner.
- `network_level_period` (derived: position, period, level, member count, sales net minor; serves hidden-level aggregates and replaces the per-request scan at `downline.ts:61-63`).
- `network_rollup_run` (job control: scope, watermark, model_version, control totals, state `ok|mismatch`).
- `network_integrity_flag` (insert-only: subject position, kind `self_owned_chain|shared_signal|burst_signup|related_buyer|repeat_payer`, evidence refs, setting versions; decisions in a CAS case). RECOMMEND merging with `commission_flag` of `gap/commission_engine.md` to keep one store (OQ).
- Additive widenings (NOT VALID then VALIDATE): `case_file.type` (`referral_review`, shared with `gap/sales_center.md`), `participant_signal.kind` (shared with registration), saved-view list CHECK (`network_members`), notification topics if N20 kept.
- No new relationship kind, no member/network master table, no wallet-like table.
- Every table joins `prv_personal_data_map`, `prv_erasure_blockers` where relevant and `int/export-model.ts` (T-B6-10), and the pinned portal policy-list test (`packages/db/test/migrations.test.ts:97-161`).

## 6. Proposed endpoints (names only; `/v1`, envelope, keyset paging; `Idempotency-Key` on creating POSTs)

Member (portal realm, under `/v1/me/`, isolation cases added for T-B5-40):
- keep `GET /v1/me/team` (back-compat, additive fields only)
- `GET /v1/me/network/summary`
- `GET /v1/me/network/members`
- `GET /v1/me/network/members/:position_id`
- `GET /v1/me/network/levels`
- `GET /v1/me/network/team-sales`
- `GET /v1/me/network/team-commissions` (reads commission area)

Staff (tenant realm):
- `GET /v1/network/summary`
- `GET /v1/network/positions/:id/performance`
- `GET /v1/network/inactive`
- `GET /v1/network/integrity-flags`, `POST /v1/network/integrity-flags/:id/decide`
- `GET /v1/network/rollups`, `POST /v1/network/rollups` (rebuild request, idempotent)
- reuse unchanged: `GET /v1/genealogy/tree|search`, `GET /v1/positions/:id/downline`, genealogy cases

Permissions (noun.verb; added with the `renderBaseRoleUpdate` recipe; never rename base roles; pinned by `permissions.test.ts`; support-session exclusion to decide, `A/modules/support/sessions.ts:19-38`): `network.read` (market-scoped), `network.review` (integrity flags, step-up for decisions), `network.manage` (rollup rebuild, settings proposal). Jobs: `net.rollup.build`, `net.integrity.scan`.

Settings (all unset by default, approved versions, no numbers shipped): `network.member_view`, `network.activity_policy`, `network.reporting`, `network.rollup`, `network.min_group_size`, `network.growth_visibility`; reuse `genealogy.visibility_policy`, `participants.duplicate_matching`, `referral.self_referral_rule` (from par/sales areas), `commissions.self_purchase`.

## 7. Missing business rules (all PROPOSED DEFAULT; none ships as a code constant; no numeric value is proposed)

| # | Rule | PROPOSED DEFAULT | Configured via |
|---|---|---|---|
| R-N1 | Which network widgets a market shows to members | List of direct referrals and per-level counts as today; team sales, team commission, activity widgets OFF until enabled | `network.member_view` per market + pack rule with basis_status `screening` |
| R-N2 | How deep members see names | Keep platform safe default depth 1, no contact; deeper = counts and aggregates | `genealogy.visibility_policy` (exists, DPO approval) |
| R-N3 | Definition of "active" member | Position status active AND at least one paid, non-refunded, commissionable sale (own or serviced customer) credited within a trailing window; window length UNSET; never enrolment- or recruit-based | `network.activity_policy` |
| R-N4 | What counts as a "team sale" | Net of refunds/returns/chargebacks/cancellations; excludes own purchases, comp, migration and test orders, and orders held in fraud review; counted at `credited_at` in the market time zone, reporting bucket = calendar month | `network.reporting`; inherits `commissions.self_purchase` |
| R-N5 | Tree state used for rollups | Sponsor tree as of the order's `credited_at`, as known now (corrections via cases flow through a rebuild, like restatements) | `network.rollup` (documented rule; ADR-NET-4) |
| R-N6 | Minimum group size before an aggregate is shown (anti-deanonymisation) | Do not show an aggregate for a level with fewer members than the threshold; threshold UNSET (business/DPO) | `network.min_group_size` (DPO approval) |
| R-N7 | Ordering of member lists | Fixed rule, not a setting: name, joined date, status only; no performance sort, rank, percentile, "top" or comparison field | code rule + tests (X-01) |
| R-N8 | Growth display | OFF for members; staff operational counts only | `network.growth_visibility` (unset = off) |
| R-N9 | Terminated, suspended, erased members in the tree | Node stays (status only, no compression, X-06); erased shown as "Former member"; downline keeps parent unless the plan version has a re-parenting rule (BR-GEN-08) | existing plan rule; label in catalogue |
| R-N10 | Self-referral and ring controls | Block same-owner sponsor chain; duplicate matching ON for identity_ref and payment_fingerprint with hold-pending activation; positions limit set per market | `referral.self_referral_rule`, `participants.duplicate_matching`, `genealogy.positions_limit` |
| R-N11 | Team commission eligibility tied to network state | Payee must be active (R-N3) and not under integrity hold; owned by commission area | commission policy line |
| R-N12 | Rollup freshness and labelling | Rebuilt after every committed run and on a schedule; interval UNSET; page shows "as of" time; open-period figures labelled "recorded, not final" | `network.rollup` |
| R-N13 | Multi-level views/commission for Bangladesh and other markets | Off unless the market pack rule is `counsel_confirmed` (COUNSEL-REQUIRED) | pack rule `network_view` (compliance area proposes `counsel_confirmed` as hard gate) |
| R-N14 | Retention of rollups and flags | Follow ledger/privacy retention; period UNSET | privacy policy (`privacy.policy`) |
| R-N15 | Staff access and unmask | Market-scoped `network.read`; contact unmask only with step-up and audit (exists) | RBAC, existing |
| R-N16 | Contact data of referred members to the sponsor | Hidden (exists `contact_for_personally_sponsored: false`) | `genealogy.visibility_policy` |
| R-N17 | Customers vs members | Network = members only; customers of a downline member are never visible to the upline | design rule + tests |

## 8. Conflicts with the existing register (superseding ADR or counsel needed; do not silently follow either side)

| # | Vision | Existing record | Needed |
|---|---|---|---|
| CN-1 | Network performance, growth, team sales | X-01/BR-HON-01 (treated as hard, K-4: `DECISIONS_AND_OPEN_QUESTIONS.md:43,389`); `W/features/portal/team.tsx:24`; TS-53 regex `team-rank.test.tsx:158-161`; `rpt/dashboards.test.ts:84`; Stitch rule "distributor-facing growth, targets, streaks, rankings are never built" `MASTER_PROJECT_MEMORY.md:74` | ADR-NET-2: allow realised-sales aggregates and own history; keep refusal of projections, rankings, growth deltas, streaks, targets, recruit counts as performance |
| CN-2 | Referral lists and network growth | X-17 "no recruiting tools", PD-01 s9 (`DECISIONS...:59,68`) | Same ADR; split product/service referral from member recruiting; recruitment never pays |
| CN-3 | Team/referral-of-referral commission and multi-level views for Bangladesh | X-20/DEC-20 (`DECISIONS...:62,94`); `research-completion/70:15-18,38,78` (2013 Act licence, none since 2015, AQ-BD-01..04); not code-enforced (UNVERIFIED enforcement) | COUNSEL-REQUIRED; per-market gate R-N13 |
| CN-4 | "Full network" | FR-GEN-006 visibility policy, BR-DAT-03, DPO approval; default depth 1 (`downline.ts:7`); `downline.test.ts:59-75` encodes it | Keep policy; full network as counts/aggregates; tests updated deliberately only if the default changes |
| CN-5 | Tree view | UI_UX 4.4 "trees -> list drill-in, never a drawn tree" | ADR-UX-1 (member_dashboard note): list default, outline on lg+ only |
| CN-6 | Admin rearranging the network | X-06/X-24, BR-GEN-07: tree never modified to implement a pay rule; append-only | Keep case-governed changes only; no drag-and-drop re-parenting |
| CN-7 | Staff ranking of members by sales ("member sales performance" analytics) | X-01 "recruit leaderboards anywhere in UI or API"; `rpt/definitions.ts:5-6` no per-person figures | ADR-NET-2 must say whether staff integrity views may sort by sales (PROPOSED: filter and flag, not rank) |
| CN-8 | Pending team commission shown to members | X-02 earnings only from real payouts (`DECISIONS...:44`) | Decided in commission area (provisional display ADR) |
| CN-9 | Member nav of 9 items | 5-item bottom nav, `portalNavigation` (`me-routes.ts:68-79`), nav keys pinned | Nav area; keep `/portal/team` and key `team` |
| CN-10 | Staff roles scoped per market | `genealogy.read` needs all markets (`tree-routes.ts:27`; `me-routes.ts:38` `allMarkets: true`) | New market-scoped `network.read` |
| CN-11 | Sales rollups from a single-company marketplace | X-08 tenant from session only; no host-to-tenant resolver (registration area G1) | Not a network-area blocker |

## 9. Backward-compatibility rules

- Never edit or delete `participant`, `position`, `relationship`, `position_ownership`, `customer_servicing` rows; all of them are append-only or set-once (par audit hazard 1). Rollups are new, derived and disposable.
- Keep `GET /v1/me/team` shape (additive fields only), URL `/portal/team`, nav key `team`/`customers` swap, and the default `named_depth: 1`. Tests: `team.test.ts`, `downline.test.ts`, `team-rank.test.tsx`.
- Do not add a `referral` relationship kind or re-interpret `sponsor` for committed runs (CHECKs `M/0201:95,170,180`, `A/modules/gen/read-model.ts:3`; replay/restatement).
- Position labels (`P-<base36>`) are global and embedded in ltree paths (`M/0200:37-38`, `0201:183`): never use as referral codes (registration area owns codes).
- Committed periods freeze dates (`A/modules/par/enrolment.ts:44`, `M/0207:26-29`): history cannot be re-dated; rollup rebuilds must not change posted money.
- New per-participant tables need `portal_self` and an entry in the pinned list, or any member session can read them (db audit H14).
- New tables join `prv_personal_data_map`, `prv_erasure_blockers`, export model; pinned tests fail otherwise.
- Migration numbers above 0705; databases sit at different levels; no edits to applied files; backup/dump before migrate (none exists).
- Do not weaken `refused-content.test.ts`, TS-53 or `FORBIDDEN_FIELDS`; narrow only inside ADR-NET-2 in the same change.

## 10. Test coverage required (real journeys first; none of J1-J6 has UI tests today, web audit)

- **J5 network management (primary):** sponsor with 3 levels sees named referrals to policy depth, counts beyond, activity flag, own and team sales net of a later refund; node outside downline is 404 identical to unknown (TS-20); staff sees the same structure with market scope; sponsor change only via case.
- **J1 link to network:** new member via referral code appears as a direct referral once; sponsor edge exactly one; self-referral (same owner) rejected; duplicate-signal match holds activation.
- **J2/J4:** sale and renewal appear in own and team sales; refund, cancellation, failed payment, expiry reverse; control total rollup = orders.
- **J6 interplay:** team commission shown equals committed lines; commission held for a flagged position.
- Isolation: T-B5-40 sweep with new routes, cross-tenant denial, portal cannot read `network_*` rows of others, staff without `network.read` refused, vendor realm cannot read.
- X-01 contract tests: no sort/rank/delta/percentile fields on any member network route; regex scan on pages and catalogues (en, de, bn when added).
- Privacy: erased member display, min group size, contact never exposed, audit of every view, export/erasure map tests.
- Scale: wide unilevel (1 sponsor, 100k directs), 1M-position tree, sign-up burst per tenant (lock contention, `M/0201:132`, `M/0003:56`), stale-model fallback correctness, rebuild time, page p95 targets (UNSET: business NFR).
- Mobile: 390 px list view, link-based show-more, 44 px targets.
- Market gate: Bangladesh-like market with unconfirmed pack shows no team widgets; counsel-confirmed shows them.

## 11. Dependencies, sequencing, open questions

Sequence: (1) ADR-NET-1/2/4 and counsel questions; (2) GEN facade exports and same-owner sponsor guard (S, independent); (3) rollup tables and job (needs offerings/orders from checkout area; can start on existing `sales_order`); (4) member list/summary reads with policy and tests; (5) integrity scan and `referral_review` case (shared with sales_center); (6) staff Network screen; (7) team commissions after commission-entry area; (8) tree outline on lg+; (9) load tests before enabling for large tenants.

Open questions for the founder or counsel:
- OQ-NET-1: May members see another member's sales numbers at all (even directs), or only active/inactive and aggregates? DPO decision.
- OQ-NET-2: Which markets launch with multi-level views; Bangladesh single-level only? (AQ-BD-01, COUNSEL-REQUIRED)
- OQ-NET-3: Rollup tree basis: as of order date, as of period end, or current? (R-N5)
- OQ-NET-4: Definition of "active" and its window (R-N3), and whether inactivity affects commission eligibility.
- OQ-NET-5: Is "growth" needed for members at all, or only staff operational counts?
- OQ-NET-6: Is the staff Network screen allowed to sort by sales (integrity review) or filter only?
- OQ-NET-7: Expected network size and breadth (100k? 1M?) to set scale targets; engine 2M target is not met (`MASTER_PROJECT_MEMORY.md:20`).

## 12. Evidence index (files read)

`engineering/MASTER_PROJECT_MEMORY.md`, `engineering/PROJECT_ENGINEERING_CONTEXT.md`, `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md` (X-01..X-24 rows, K-4), `engineering/transformation/audit/participants_referral.md`, sibling gap notes (`commission_engine.md`, `member_dashboard_ux.md`, `sales_center.md`, `registration_onboarding.md`, grep), `research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md` (lines 18, 38-41, 78-80), `apps/api/src/modules/gen/{downline,team-routes,position-routes,tree-routes,read-model,index}.ts`, `gen/team.test.ts` (test names), `crm/my-customers.ts` (header), `par/positions.ts:20-50`, `comp/{explanation,rank}.ts` (headers), `rpt/{definitions,dashboards}.ts`, `ten/settings.ts:160-262`, `iam/me-routes.ts:22-110`, `apps/web/src/features/portal/{team,rank,customers}.tsx`, `team-rank.test.tsx:150-175`, `apps/web/src/features/genealogy/{downline-view,tree-list,explorer}.tsx`, migrations `0201`, `0203`, `0301:411-470`, `0500:250-300`. Digest-only (not re-read): iam, ledger, compliance, db core, deploy audits.
