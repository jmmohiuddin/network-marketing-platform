# Audit 08: cases, privacy, reporting, migration, audit and ops (CAS, PRV, RPT, MIG, AUD, OPS + lib jobs/outbox/mailer/exports/locale)

Audit date 2026-11-30. Branch `claude/great-maxwell-qfh04p`. Read-only: nothing was run (no database, no tests); test counts are grep counts of `test(`/`it(` and quotes from repo records. Master prompt = `engineering/transformation/MASTER_PROMPT.md` (cited as §n). Business rules proposed here are labelled PROPOSED DEFAULT (configurable); legal or regulatory points NEEDS COUNSEL unless a repo document already establishes them. Abbreviations: `MPM` = `engineering/MASTER_PROJECT_MEMORY.md`; `B5H`/`B6H` = `engineering/increments/B5|B6/HANDOFF.md`; `DOQ` = `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md`; `BUGS` = `engineering/BUG_REGISTER.md`; `m/` = `apps/api/src/modules/`; `lib/` = `apps/api/src/lib/`; `mig/NNNN` = `packages/db/migrations/NNNN_*.sql`.

## 1 Purpose and maturity

| Subsystem | Purpose in the current product | Maturity (for the current direct-selling back end) | Fit to the new digital-products model |
|---|---|---|---|
| AUD + `lib/audit.ts` | Per-tenant hash-chained audit log, search, capped CSV export, daily chain verification, evidence-document upload (`m/aud`) | HIGH, tested (11 + 12 + 4 tests) | Reusable as is |
| CAS | One generic case state machine with evidence, assignment, SoD decision, optional second approval, immutable history (`m/cas`) | HIGH; 12 types registered | Framework reusable; type list is CLOSED by a DB CHECK (section 7) |
| PRV | Data-subject requests (access, correction, erasure, portability) via portal, public form, staff; erasure = pseudonymisation; breach contacts (`m/prv`) | HIGH for participants (distributors/customers as `participant` rows) | Reusable; only knows `participant`-keyed data |
| RPT | Three role dashboards computed on read + saved views of two lists (`m/rpt`) | MEDIUM: 3 dashboards, ~15 figures; plan/ledger-centric | NO subscription, product or cohort metrics |
| MIG | History import apply, opening balances and chain-start state, parallel run vs legacy payouts, sign-off (`m/mig`) | MEDIUM: reduced scope D-B6-18 (B6H section 4, product confirmation open) | Useful for the founder's legacy cutover only if legacy data is a participant/sponsor/order/refund export |
| OPS | Vendor-realm tenant list, two-person provisioning, go-live (`m/ops`) | MEDIUM-HIGH (9 tests) | Out of scope for end users |
| `lib/jobs.ts` | pg-boss wrapper: transactional tenant jobs, cron system jobs | HIGH, small (3 tests) | Reusable for renewal/fraud jobs |
| `lib/outbox.ts` | Durable event row written in the business tx; fan-out to signed webhooks by `m/int/dispatch.ts` | HIGH for webhooks; internal consumers: none | Reusable as event source |
| `lib/mailer.ts` | Writes `.eml` files to `MAIL_DIR`; NO SMTP (`config.ts:77` comment "add an SMTP transport before any hosted deployment"; `.env.example:14`) | LOW: dev stub | Blocks real renewal reminders |
| `lib/exports.ts`, `m/int/full-export.ts` | Row-capped export audit + full signed JSONL export (Ed25519) | HIGH; AC-S1-2 scale limit open | Reusable for founder data portability |
| `lib/locale.ts` | `SUPPORTED_LOCALES = ['en','de']`, Accept-Language negotiation | HIGH; 2 languages only | No `bn` (Bangla) catalogue |

- Overall: the area is an audited, SoD-governed back-office. It is built for compensation-cycle (monthly run) workflows. It has no concept of an offering, a subscription, a customer account, a renewal or a refund case (grep for `subscription|recurring|autoship|renewal` in `mig/*.sql` and `apps/api/src` hits only `mig/0203_b2_orders.sql:149` and `m/ord/event-ingest.ts:140`, see section 5).
- Last recorded full-suite run (B-MKT): 257 files, 5602 passed, 0 failed on `nmp_test_3` at 0705 (`MPM` State section). Not re-run here. Unreviewed fixes: SEC-B5-1..6, SEC-B6-1..7, SEC-BM-1..4 "in tree, not re-reviewed or browser-checked" (`MPM`, `B6H` section 4).
- Staleness: `lib/outbox.ts` doc comment says "In release A nothing delivers these externally"; false since B1 (`m/int/dispatch.ts` `fanOutOutbox`).

## 2 Inventory

### 2.1 Tables (all tenant-scoped with FORCE RLS unless noted)

| Table | Migration | Notes |
|---|---|---|
| `audit.audit_event` | `mig/0003_audit.sql` | seq, prev_hash, hash set by trigger `audit.audit_event_chain` (SECURITY DEFINER, per-tenant advisory lock `audit.audit_event:<tenant>`); UPDATE/DELETE blocked by `audit_event_no_mutation` (`forbid_mutation()`); RLS + insert-only grant (`mig/0006:135-137`) |
| `audit.vendor_event` | `mig/0003`, RLS `mig/0006:48-51` | one global chain (one global advisory lock), vendor realm only |
| `pgboss.*` (job, queue, schedule, version, archive) | `mig/0008_job_queue.sql` | pg-boss 10.4, schema version 24, installed by owner; app runs `migrate:false`; `pgboss.create_queue` SECURITY DEFINER; default `retry_limit 2`, `expire_in 15 minutes`, `keep_until 14 days` |
| `outbox_event` (+`outbox_claim`, `outbox_settle`) | `mig/0001`, `mig/0005`, grants `mig/0006` | topic, key, payload, attempts, dispatched_at, dead, available_at; insert-only for app |
| `export_job` | `mig/0001`/`0400` (`requested_by` nullable) | row-cap export audit record; `destination` = tenant region |
| `case_file`, `case_event`, `case_evidence` | `mig/0103_b1_cases.sql`; extended `0204`, `0401_b4_comp_cas_iam.sql` (first_approval_id, approvals_required, opened_by_kind), `0502_b5_cases.sql`, `0506` guards | `case_file.type` CHECK = 12 literal values (see 3.2); state `open/submitted/approved/rejected/withdrawn`; `case_file_guard` freezes type/subject/opener/market and enforces forward-only states; no DELETE |
| `approval` | `mig/0002_tenancy_iam.sql:57` | insert-only, `CHECK (approver_id <> preparer_id)` |
| `document` | `mig/0001`+`0102/0103` (evidence), class `evidence`/`agreement` | bytes on local disk `UPLOAD_DIR/<tenant>/documents/<id>` (`m/aud/document-store.ts`), PDF/PNG/JPEG by magic bytes only |
| `privacy_request`, `privacy_export` | `mig/0504_b5_privacy.sql` | requester details sealed (`lib/secret-box`, context `privacy_request:<id>`); export = gzip JSON bytea with trigger-computed sha256 |
| `notification`, `notification_preference` | `mig/0501_b5_notifications.sql`; locale `0702` | one row per channel (in_app, email, sms, messaging); delivered-once guard; closed template map in SQL function `notification_template` |
| `data_export`, `data_export_file` | `mig/0602_b6_full_export.sql` | signed full export (INT module owns, listed here by scope) |
| `saved_view` | `mig/0603_b6_saved_views.sql` | per user and list, shareable with a role |
| `migration`, `migration_opening_balance`, `migration_opening_state`, `parallel_run`, `parallel_run_difference` | `mig/0604_b6_migration.sql` | states `draft, applied, opening_submitted, opening_posted, signed_off, cancelled` (`m/mig/access.ts`) |
| Migrations with no table | 0500, 0505, 0506, 0510-0512, 0605, 0606 | identity/portal, base roles, guards, SQL contracts; 0507-0509 unused (`MPM`); next free number is stated as 0706 (`MPM`), 0705 not checked in this audit |

### 2.2 Routes (all `/v1`)

| Module | Routes | Gate |
|---|---|---|
| AUD (`m/aud/routes.ts`) | `GET /audit-events`, `GET /audit-chain/verification`, `POST /audit-exports` (Idempotency-Key), `GET /audit-exports/:id/download`; `GET /vendor-audit-events` | `audit.read` + `requireAllMarkets` (audit events carry no market, BUG-068); export adds `export`; vendor realm for the vendor log |
| AUD docs (`m/aud/routes-documents.ts`) | `GET /documents/limits`, `POST /documents`, `GET /documents/:id`, `GET /documents/:id/content` | tenant realm; readable only by uploader or a reader of a referencing object (`m/aud/documents.ts` `readsAReference`) |
| CAS (`m/cas/routes.ts`, `routes-update.ts`) | `POST /cases`, `GET /cases`, `GET /cases/counts`, `GET /cases/:id`, `PATCH /cases/:id`, `POST /cases/:id/{evidence,assign,submit,decision,withdraw}` | per-type permission triple (read/create/decide); decision needs step-up (`assertStepUp`) |
| PRV staff (`m/prv/staff-routes.ts`) | `GET/POST /privacy-requests`, `GET /privacy-requests/:id`, `POST .../verify`, `PUT .../corrections`, `GET .../export` | `privacy.manage` (market scoped; no-market request = all-market holders, D-B5-23) |
| PRV portal/public (`m/prv/portal-routes.ts`) | `POST/GET /me/privacy-requests`, `GET /me/privacy-requests/:id/export`, `POST /public/privacy-requests` (unauthenticated, rate-limited per tenant+email) | `requirePortal()`; erasure needs step-up; public form returns reference only (202) |
| PRV vendor | `GET /tenants/:id/breach-contacts` | vendor realm; logged in both chains |
| RPT (`m/rpt/routes.ts`) | `GET /dashboards/executive|finance|compliance`, `GET/POST/PUT/DELETE /saved-views` | `dashboard.exec`, `ledger.read`, `compliance.read` (market scope); views: `order.read` or `ledger.read` |
| MIG | `POST/GET /migrations`, `GET /migrations/:id`, `POST .../{apply,cancel}`, `GET .../opening`, `POST .../opening/{submit,decision}`, balances/state CSV PUTs (UNVERIFIED exact paths, `m/mig/opening.ts:262-290`), `POST/GET .../parallel-runs`, `.../differences`, `.../classify`, `.../accept`, `POST .../sign-off` | `migration.manage`, `migration.signoff` (privileged, step-up) |
| OPS (`m/ops/routes.ts`) | `GET /tenants`, `GET /tenants/:id`, `POST /tenants`, `POST /tenants/:id/{approve,go-live}` | vendor realm; approve and go-live need step-up + second person |
| INT full export (adjacent) | `POST/GET /exports`, `GET /exports/model`, `/exports/signing-key`, `/exports/:id`, `/exports/:id/files/:table` | `export.full`, API-key scope `exports:full`, step-up on POST |
| DIST notifications (adjacent) | `GET /me/notifications`, `POST /me/notifications/:id/read`, `/read-all`, `GET/PUT /me/notification-preferences` (`m/dist/routes.ts:43-106`) | portal only |

### 2.3 Permissions and settings

- Permissions (`lib/permissions.ts`): `audit.read`, `export`, `export.full`, `ledger.export`, `privacy.manage` (privileged), `dashboard.exec`, `compliance.read`, `migration.manage`, `migration.signoff` (privileged), `period.close`; case triples: `case.{genealogy,duplicate,adjustment,write_off,bank_detail,grievance}.{read,create,approve}`, `case.restatement.{read,approve}`, `case.returned_payment.{read,create}` (decide = `payout.approve`), `case.dispute.{read,approve}` (no create: portal-opened).
- Tenant settings with NO default (DEC-14), `m/ten/settings.ts`: `disputes.policy` (window_days, response_days per market), `privacy.policy` (response_days, escalate_before_days), `privacy.breach_contacts`, `adjustments.policy`, `write_offs.policy`, `exports.full_schedule`, `portal.customer_contact_visible`. With an unset value the feature degrades to "no deadline" (e.g. `m/comp/disputes.ts` `dueAt`, `m/prv/requests.ts` `setDueAt`).

### 2.4 Jobs (pg-boss; `lib/jobs.ts`)

| Job | Kind / schedule | File |
|---|---|---|
| `aud.verify-chains` | system cron `15 3 * * *` UTC; fans out one `aud.verify-tenant-chain` tenant job per non-archived tenant (`system_tenant_ids()`) | `m/aud/verify.ts` |
| `prv.requests.deadlines` | system cron `0 6 * * *`; escalates once, mails `privacy.manage` holders | `m/prv/jobs.ts` |
| `prv.send-outcome` | tenant job enqueued in the decision tx | `m/prv/jobs.ts` |
| `dist.notifications.deliver` | system cron every minute; claims due `notification` email rows, `FOR UPDATE SKIP LOCKED`, backoff 1 min x 2^(n-1) cap 1 h, `MAX_ATTEMPTS 5` | `m/dist/deliver.ts` |
| `mig.parallel-runs.compare` | system cron every minute | `m/mig/parallel-runs.ts` |
| `int.full-exports.schedule` / `int.full-export.generate` | cron `5 * * * *`; job expiry 4 h | `m/int/full-export.ts` |
| `pay.providers.review_reminders` | cron `0 6 * * *` (template for reminders, section 6) | `m/pay/reminders.ts` |
| `comp.disputes.overdue`, `cpl` grievance escalation (`15 * * * *`), `int` outbox dispatch (every minute), `ops` first-admin invitation, `support` expiry | adjacent | `m/comp/disputes.ts`, `m/cpl/grievance-escalation.ts`, `m/int/dispatch.ts`, `m/ops/first-admin-invitation.ts`, `m/support/expiry.ts` |

### 2.5 Screens (`apps/web/src/app`)

`(staff)/settings/audit` (SC-30, audit log + export), `(staff)/cases` + `cases/[id]` (SC-06), `cases/registers`, `cases/duplicates`, `(staff)/privacy` + `privacy/[id]` (SC-15), `(staff)/overview` (SC-35, executive dashboard), `(staff)/imports/migration` + `[id]` (SC-16), `(vendor)/vendor/audit`, `(card-wide)/privacy-request` (SC-41 public form), portal "My data"; saved-views bar in `apps/web/src/features/views`. SC-36 global search is not built (`MPM`, `B6H` section 5).

## 3 How it works

### 3.1 Audit and tamper evidence (verified in `mig/0003_audit.sql`, `lib/audit.ts`, `m/aud/*`)
1. A business transaction calls `recordAudit(tx, {action, objectType, objectId, before, after, reason})`. Tenant id, actor type, actor id, support session id and request id come from transaction GUCs (`app.actor_type`, `app.user_id`, `app.support_session_id`, `app.request_id`), not from the caller (`lib/audit.ts` `ACTOR_COLUMNS`, test `lib/audit.test.ts:22`). The system actor `00000000-0000-0000-0000-000000000000` is stored as NULL.
2. Trigger `audit.audit_event_chain` takes `pg_advisory_xact_lock(hashtextextended('audit.audit_event:'||tenant,0))`, reads the head, sets `seq = head+1`, `prev_hash = head.hash`, `hash = sha256(coalesce(prev,'') || to_jsonb(NEW) - hash - prev_hash as text)` with timezone pinned to UTC. Per-tenant serialisation: every audited write of one tenant queues on this lock (ordering rules are documented throughout the code, e.g. `m/comp/adjustment.ts` onDecision comment on 40P01 deadlocks).
3. before/after are stored as JSON text refs (`before_ref`, `after_ref` = `{after, reason}`); "ids and small references, never personal data" is a convention, not enforced.
4. Verification: `audit.verify_audit_chain(tenant)` (SECURITY INVOKER) walks all rows and returns the first bad seq; `GET /audit-chain/verification` runs it for the caller's tenant; daily job per tenant; on a break it logs an error and writes outbox `audit.chain.broken` (`m/aud/verify.ts`). `events = 0` means nothing visible, not "proven".
5. What the chain proves and does not: it detects in-place edits and middle deletions/insertions (test `m/aud/audit.test.ts:139` disables the no-mutation trigger as owner, forges seq 2, and sees `first_broken_seq 2`). It does NOT detect deletion of the newest N rows (a shorter valid chain) or a full rewrite by the owner role (trigger can be disabled and hashes recomputed; no keyed MAC, no signing, no external anchor: grep for anchor/WORM/external hash finds nothing). The Ed25519 signing used by full export is separate and covers exports only (`m/int/full-export.ts`).
6. The `audit.chain.broken` alert is an `outbox_event` row only. It is not in `WEBHOOK_TOPICS` (`m/int/topics.ts`, 11 topics, none for audit/iam/support), so no webhook and no mail is sent; only the error log line surfaces it. UNVERIFIED whether a tenant could subscribe an endpoint to an uncatalogued topic.
7. Search `GET /audit-events`: filters actor, action, object, time range; cursor on seq; decoded before/after. Audit events carry no market, so every reader needs `audit.read` for ALL markets.
8. Export `POST /audit-exports` -> `lib/exports.ts recordExport`: refuses in a vendor/support session (403), counts rows, over `config.exportRowCap` writes only `EXPORT.REFUSED` and returns 422 `EXPORT_ROW_CAP_EXCEEDED`; else inserts `export_job` + `EXPORT.CREATED`. Download is by requester only, CSV pinned to `max_seq`, watermark per row, audited `EXPORT.DOWNLOADED`.

### 3.2 Case framework (verified `m/cas/*`, `mig/0103`, `0401`, `0502`)
1. Registry: `modules/index.ts` builds `caseTypes = [...gen, par, comp, led, pay, prv, cpl case types]` and mounts `createCasModule({types})`. A type is a `CaseTypeDefinition` (`m/cas/types.ts`): subjectTypes, reasonCodes, systemReasonCodes, evidenceRequired, permissions {read, create, decide}, zod payload, `resolveSubject`, optional `validateCreate`, `effectPreview`, `dueAt`, `approvalsRequired`, `excludedApprovers`, `evidenceAllowed`, `relatedMarketSql`, `onDecision`.
2. Registered types (12, equal to the DB CHECK in `mig/0103:6-7`): `genealogy_change`, `genealogy_correction`, `transfer` (m/gen); `duplicate` (m/par); `adjustment`, `dispute`, `restatement` (m/comp); `write_off` (m/led); `bank_detail`, `returned_payment` (m/pay); `privacy` (m/prv); `grievance` (m/cpl).
3. Flow: `POST /cases` (create permission over subject's market, reason code from the type list excluding system-only codes, payload zod, `resolveSubject`, `validateCreate`) -> `open`; optional `PATCH` (opener/assignee only), evidence (`document_id` must be one the caller uploaded and nobody referenced yet, `assert_document_referenceable`), `assign` (eligible = holder of decide or create). `submit` (create permission): evidence gate, runs `effectPreview` (frozen into `case_file.effect_preview`), `dueAt`, `approvalsRequired` (1 or 2, PINNED at submit), exclusions pinned in the `submitted` event. `decision` (decide permission + step-up): `recordApproval` (`packages/db/src/approvals.ts`) refuses preparer, contributors (submitter, evidence adders, editors), excluded approvers and the first approver; refusal is committed with audit `APPROVAL.REFUSED` and returned as 422 `SOD_SELF_APPROVAL` with the eligible list.
4. Second approval (D-B4-10): `approvalsRequired` returns 2 when a type's policy escalates. Adjustment: related-party payee, new account, or cumulative amount above `adjustments.policy.second_approver_above_minor` (`m/comp/adjustment.ts assess`); write-off: reasons from `write_offs.policy` (`m/led/write-off.ts`). First approve writes an `approval` row, sets `first_approval_id`, event `first_approved`, stays `submitted`; a different person's second approve (or any reject) decides. Test `m/cas/two-approvals.test.ts` (7 tests).
5. Decision side effects: `markDecided`, `case_event` + audit `CASE.<KIND>`, type `onDecision` (e.g. adjustment inserts a manual `adjustment_origin`; write-off posts `ledger_post(..., 'write_off', 'writeoff:<case>')`; privacy runs export/correct/erase), outbox `case.decided` (a webhook topic).
6. System/portal openers: `openSystemCase` (duplicate, returned_payment, privacy, bank_detail), `openPortalCase` (dispute: DB insert guard `case_file_insert_guard` in `mig/0502` verifies the payee, the committed line and the copied trace), `escalateCase` (system event `escalated`). Overdue disputes found by SQL `comp_overdue_disputes`.
7. Read scoping: per-type read permission over the case market plus `relatedMarketSql` market; unreadable = 404. Effect previews never store names (BUG-109): participant refs are `{id, external_ref, display_name:null}` and names are joined on read (`withCurrentNames`, SQL `par_display`).
8. Counts for SC-06 KPI cards: `GET /cases/counts` (open, submitted, overdue, decided_30d per type).

### 3.3 Privacy, data subject, erasure (verified `m/prv/*`, `mig/0504`, `0511`)
1. Entry: portal (`POST /me/privacy-requests`, verified by session, one open per type, erasure needs step-up), public form (`POST /public/privacy-requests`, tenant by slug, same 202 reply whether a member matches), or staff (`POST /privacy-requests`). `createRequest` opens the system `privacy` case (subject = the request) and the `privacy_request` row in one tx; requester name/email/details sealed with `lib/secret-box`; request body hashed with a keyed digest before the idempotency store (`digestBody`).
2. Verification: staff `POST .../verify` with method `contact_match|document|other`; correction/erasure need mailbox proof (`MAILBOX_PROOF_NEEDED`); `due_at = received_at + privacy.policy.response_days[market]` set on verification; none if the setting is unset.
3. Preparation: DPO sets `retention_basis` (PATCH on the case), corrections stored sealed (`PUT .../corrections`), then `submit` -> `effectPreview` (verification required; erasure preview lists `ERASURE_CLEARED`, `ERASURE_RETAINED`, live blockers from SQL `prv_erasure_blockers`).
4. Decision by a second `privacy.manage` holder not related to the subject (`staff_related_users`): approve runs `prv_personal_data($participant)` (map `prv_personal_data_map()`: ~30 table/column pairs with sections, plus explicit exclusions) to a gzip export; `prv_correct_participant`; or `prv_erase_participant` (SECURITY DEFINER, `mig/0504:455`).
5. Erasure = pseudonymisation, not deletion: clears participant display_name/contact/identity_doc_id, portal account email/idp ids/credentials/sessions PII, signals, sealed bank/tax values, queued email notifications, exports; KEEPS positions, relationships, result lines, snapshots, journal entries, postings, payout instructions, bank fingerprints, notifications, cases, audit (`ERASURE_RETAINED`). Deferred (409 `ERASURE_DEFERRED`, decision rolls back) while an open payable, in-flight payout, hold, or open case (adjustment/dispute/write_off/restatement) exists (`prv_erasure_blockers`). B5H: replay hash unchanged after erasure (browser check passed).
6. Outcome: portal requester gets an in-app notice (`privacy_request.updated`); public/staff requester gets mail by `prv.send-outcome` after commit; for erasure the requester's sealed details are cleared after mailing. Escalation cron mails `privacy.manage` holders once when within `escalate_before_days`.
7. Breach contacts (FR-PRV-004): tenant setting `privacy.breach_contacts`; `assertBreachContactRecorded` gates go-live and first data load (`m/prv/breach-contacts.ts`); vendor read logged in both chains.
8. Gap in the privacy map: every personal-data mapping is keyed by `participant_id`/`user_id`. A new customer or subscription table that carries personal data will be missed by access/erasure unless added to `prv_personal_data_map()` and `prv_personal_data`/`prv_erase_participant`.

### 3.4 Reporting (verified `m/rpt/*`)
1. `executiveDashboard`: per market in scope, the latest finished period (`committed|paid|closed`): `net_sales_minor` = sum `sales_order.amount_minor` by `credited_at` in period minus refunds by `order_event.occurred_at` (chargeback_reversed signs opposite); `payout_minor` = `run.totals.gross_minor`; `payout_share_pct` (integer half-up, `percentHalfUp`); `active_earners` (count of `run_settlement.gross_minor > 0`); `retail_share_pct` from compliance R1 `customer_share_pct` of the newest ready snapshot; `partial` when an order source is behind/failing. A single-market request adds a 12-period trend (`DASHBOARD_TREND_PERIODS`).
2. `financeDashboard(market)`: balances payables, in transit, receivables, withholding by ledger account type; failed payouts not replaced by a retry. `complianceDashboard`: outstanding guardrail warnings, open cases by type, overdue cases.
3. Every figure has a catalogue entry (key, label, definition, source) returned in `meta.definitions` (`m/rpt/definitions.ts`). Test `m/rpt/dashboards.test.ts:220` fails if any field matches `/projection|potential|estimate|target|rank|leader/i` (BR-HON-01).
4. Computed on read from the primary, per request; shortcut comment: add a projection when p95 > 300 ms (`m/rpt/dashboards.ts` header). Missing order indexes noted: TK-B6-18 (B6H section 4).
5. Saved views: registry `LISTS` = `orders`, `ledger_entries` only (`m/rpt/definitions.ts`); 50 per user and list; shareable with a role whose permissions include the list's read permission.
6. Other data sources that already exist and feed analytics: `packages/compliance` R1-R5 snapshots (`compliance_figure`), ledger summary `GET /ledger/summary`, orders export `GET /orders/export`, ledger entries export, full export.

### 3.5 Full export (verified `m/int/full-export.ts`, `export-model.ts`, `mig/0602`)
Manual (`POST /exports`, step-up) or scheduled (`exports.full_schedule`). One READ ONLY REPEATABLE READ snapshot is read inside an outer READ COMMITTED writer (audit chain trigger collides with RR writers, 23505). One gzipped JSONL file per published table (~95 public tables + `audit.audit_event`), stored as bytea in `data_export_file`, manifest signed Ed25519 with a key derived by HKDF from `SECRET_ENCRYPTION_KEY` and tenant id; public key at `GET /exports/signing-key`. Excluded: credentials, sessions, outbox, idempotency keys, path cache. Keeps last 7. Per-table cap 128 MiB (`EXPORT_TABLE_MAX_BYTES`, about 500k result lines). Erasure expires completed exports and fails running ones, audited. Support/vendor sessions cannot export.

### 3.6 Migration and parallel run (verified `m/mig/*`, `mig/0604-0605`)
1. Preconditions: market in `draft` state (implementation); an IMP batch of `kind = migration` in state `loaded` (`m/imp/create-batch.ts:28`); cutover period C open and uncalculated; plan version scheduled to start at C ("chain start", `CUTOVER_NOT_CHAIN_START`).
2. `POST /migrations` -> `draft`; `POST .../apply` -> SQL `mig_apply_batch` (row by row through B2 writers; any finding raises MG001 and writes nothing): participants (types must exist), positions, sponsor relationships, servicing, orders, refunds. Applied once; no undo ("fix forward").
3. Opening balances (CSV payee_id, amount_minor, control total required) and opening state (ranks, titles, carries, counters, one-time flags, banked) staged from CSV (no quoted cells), validated against the plan in force at C; submit by consultant; approve by a different Finance approver posts one `migration_opening` journal entry against `migration_clearing` (`led_post_migration_opening`) and freezes the chain-start state (`mig_opening_state_for`).
4. Parallel run: `POST .../parallel-runs {bonus_map}` requests a COMP simulation of kind `parallel_run`; cron compares per payee and bonus with the batch's legacy payout lines (`mig_compare`, `cpl_fact_payout_line`); differences classified (`rule|data|rounding`) by one person and accepted by a different approver; sign-off requires zero unexplained and approval by someone who neither created the migration nor classified a difference; runs of C refuse with 422 `MIGRATION_NOT_SIGNED_OFF` until then (`mig_period_blocker`).
5. Reduced scope D-B6-18 (B6H): no bank/tax profile, placement relationships, per-period rank history, genealogy history before C, customer contact import; product confirmation open (TK-B6-19).

### 3.7 Jobs, outbox, mail, notifications
- `enqueue(tx, job, payload)` calls pg-boss `send` through the caller's transaction (`inTransaction(tx)`), so the job exists only if the business transaction commits (test `lib/jobs.test.ts:67`). Tenant id is read from the tx, never passed. `runTenantJob` runs the handler in `runInTenant` as the system actor. System jobs use `boss.schedule(name, cron, {tz:'UTC'})`; worker `batchSize 1`, poll 2 s; no per-job retry/expiry options except the full export's 4 h (so pg-boss table defaults apply: 2 retries, 15 min expiry).
- Event path: business tx -> `enqueueOutbox` -> `m/int/dispatch.ts fanOutOutbox` (`outbox_claim` + `webhook_fan_out` + `outbox_settle`) -> signed HMAC webhook deliveries to tenant-registered endpoints subscribed to the 11 catalogued topics (`m/int/topics.ts`). No internal consumer of the outbox exists (grep `outbox_claim` only in `m/int/dispatch.ts`).
- Notification path: SQL `notify_participant(participant, template, params)` (INVOKER, inside the business tx) writes an `in_app` row (delivered) plus an `email` row (queued) if the participant has `contact.email` and the topic is mandatory or not switched off. Cron `dist.notifications.deliver` renders (`m/dist/templates.ts`, `mail-catalogue.ts`, locale en/de, market time zone) and calls `sendMail` -> `.eml` file in `MAIL_DIR`. Row states `queued -> sent|failed|undeliverable|suppressed`, audited `NOTIFICATION.*`.
- Templates today (`mig/0501:10-21`): `statement.ready`, `payout.sent|held|returned`, `bank_detail.changed`, `tax_profile.changed`, `dispute.updated`, `privacy_request.updated`, `plan.change_scheduled`; topic CHECK = `statement, payout, dispute, security, privacy, plan_change`; preference topics only `statement, payout, dispute`.
- Direct `sendMail` callers (staff mails, not participant notices): `m/iam/invitations.ts`, `sign-in-codes.ts`, `vendor-users.ts`, `m/ops/first-admin-invitation.ts`, `m/pay/reminders.ts`, `m/pay/notices.ts`, `m/cpl/grievance-escalation.ts`, `m/prv/jobs.ts`, `m/int/full-export.ts`.

### 3.8 Ops (verified `m/ops/*`)
Vendor user creates a tenant (`POST /tenants`: legal name, slug, region, isolation tier, DPA document id, markets with market pack, first and optional second admin); a second vendor user approves (step-up, `loggingSecondPersonRefusals`); go-live asserts a breach contact is recorded (`m/ops/provisioning.ts:157` `assertBreachContactRecorded`); market checklist checks are UNVERIFIED here. Every action is written to `audit.vendor_event` and the tenant log. Vendor users cannot read business data.

## 4 Test coverage and known open bugs

| Area | Test files (count of `test(`) | Notes |
|---|---|---|
| AUD | `m/aud/audit.test.ts` 11, `documents.test.ts` 12, `lib/audit.test.ts` 4 | tamper detection, cap refusal, cross-tenant, market-scoped refusal covered. No test for tail truncation or owner-recompute (not detectable by design) |
| CAS | `cases.test.ts` 25, `cases-b2.test.ts` 6, `two-approvals.test.ts` 7, `preview-names.test.ts` 2 | state machine, SoD, second approval, cross-tenant denial |
| PRV | `privacy.test.ts` 15, `prv.test.ts` 4 | public form, verification, two-person decision, export, erasure deferral, escalation |
| RPT | `dashboards.test.ts` 9, `saved-views.test.ts` 10 | includes the BR-HON-01 forbidden-field scan |
| MIG | `migrations.test.ts` 7, `parallel-runs.test.ts` 5 | AC-MIG1-2..4, AC-MIG2-1..3, TS-52 golden values A 0, B -0.01, C -5.00 |
| OPS | `ops.test.ts` 9 | |
| Jobs/locale | `lib/jobs.test.ts` 3, `lib/locale.test.ts` 7, `m/dist/notifications.test.ts` 10, `templates.test.ts` 8 | |
| Full export | `m/int/full-export.test.ts` 14 | |

Known open items touching this area (from `MPM`, `B5H`, `B6H`, `BUGS`; not re-verified by running):
- TS-28 / T-B5-39: no automated replay-after-erasure test (browser check only) (`B5H` section 4, TK-B5-13); `B6H`: T-B6-15 replays the erasure's export statements inline (TK-B6-21).
- SEC-B5-1..6, SEC-B6-1..7 (1 HIGH, 1 MEDIUM, 5 LOW) fixed in tree with tests, not re-reviewed or browser-checked (TK-B6-20); SEC-B4-7 splitting an amount across cases to avoid the second-approver threshold: fixed by position lock (D-B5-21) per `m/comp/adjustment.ts` comment.
- AC-S1-2 (2M positions) NOT met (engine OOM at 4 and 7 GB); the COMP/dashboard/export paths are measured only to 100k (`B6H`). `EXPORT_TABLE_MAX_BYTES` caps full export near 500k result lines.
- `nmp_dev`/`nmp_e2e` carry pre-edit 0600/0604/0606 and `migrate` refuses (checksum): migrations were edited in place after being applied (`B6H` section 1); `nmp_test` at 0512. Risk for any new migration workflow (section 9).
- BUG-132 MEDIUM statement size 179.3 KB > 150 KB (portal, adjacent); BUG-131 MEDIUM analyst gate on SC-02 (web).
- BUG-112/119/120 API parts: not browser-checked. `m/mig/parallel-runs.ts`: a comparison that fails deterministically retries every minute with no cap (shortcut comment).
- Dashboards: no p95 measurement behind the "compute on read" shortcut; missing order indexes (TK-B6-18).
- Not exercised in browser: scheduled full export, `period.closed` webhook delivery (`B6H` section 4).

## 5 What works / what is incomplete

Works (verified in code):
- Hash-chained, insert-only, per-tenant audit with actor/request/support-session binding from the DB context, daily verification, searchable and capped-exportable, watermarked, itself audited.
- Case state machine with immutable history, SoD at DB level (`approval_approver_is_not_preparer`), frozen previews, pinned approval count, step-up on decisions, market-scoped reads, idempotent creates.
- Privacy: sealed requester data, two-person decision, erasure that keeps financial/audit integrity, deadlines and escalation, public form that cannot enumerate members.
- Notification pipeline: transactional write, retry/backoff, audit trail, per-topic email preference with mandatory notices, locale-aware templates.
- Outbox-to-webhook delivery with HMAC signing, SSRF guard (`m/int/address-guard.ts`), retries.
- Signed full export with an offline-verifiable manifest.
- Migration chain-start model with opening balances and parallel-run reconciliation, SoD at each step.

Incomplete or absent:
- No SMTP/real mail transport: only `.eml` files in `MAIL_DIR` (`lib/mailer.ts`, `config.ts:77`). SMS/messaging channels exist in the `notification.channel` CHECK but no sender exists (UNVERIFIED beyond `m/dist/deliver.ts` handling `channel = 'email'` only).
- `order_event.type` CHECK in `mig/0203:149` includes `renewal_failed`, but `m/ord/event-ingest.ts:140` refuses it: 422 `EVENT_TYPE_NOT_SUPPORTED` "Subscription events (renewal_failed) are not supported yet." `m/comp/snapshot.ts:220` ignores it. Only subscription hook in the repo, and it is disabled.
- No refund, fraud, chargeback-review or order-dispute case type. `dispute` is a commission-line dispute by the payee (`subject_type 'result_line'`), not a customer refund.
- No MRR, ARR, retention, cohort, churn, product-wise or service-wise revenue, referral conversion, member sales performance, refund rate, or commission-expense-to-revenue by product. `retail_share_pct` and `payout_share_pct` are the nearest analogues.
- SC-36 global search and saved views for other lists deferred (`B6H` section 5). `PRV` has no customer-purchase data in its map beyond `sales_order.buyer_id`.
- Audit alert for a broken chain reaches no human (3.1 item 6). Audit export is CSV only; full export is the only signed artefact.
- MIG covers only a reduced legacy scope (3.6 item 5); no import of customers' contact data, subscriptions, wallet balances, product catalogue, or referral codes (SPONSOR/servicing refs are covered).
- `lib/locale.ts` supports `en`, `de` only; the market `languages` field accepts any BCP-47 tag (`m/ops/routes.ts` `market.languages`) but `offeredLocales` filters to supported ones.

## 6 What the new business model can reuse unchanged

| Need | Reusable asset | How |
|---|---|---|
| Audit of every financial/subscription state change (§12, §16) | `recordAudit`, `audit.audit_event`, search/export/verify | Call `recordAudit` in the same tx as each new state change; actions `<DOMAIN>.<VERB>`. Zero change |
| Admin analytics scaffolding (§13) | `m/rpt` pattern: per-market scope via `marketScope`, definitions catalogue in `meta.definitions`, integer half-up percent, `partial` flag, saved views registry, CSV export via `recordExport` | Add new figures + definitions; new list names in `LISTS`. Source data for revenue: `sales_order.amount_minor`, `order_event.refund_minor`, `run.totals.gross_minor`, ledger balances |
| Refund / fraud / cancellation case handling (§15, §7) | CAS framework | Add `CaseTypeDefinition`s (`refund`, `fraud_review`, `commission_reversal`) reusing evidence, SoD, `approvalsRequired` (second approval above a configurable amount, pattern `m/comp/adjustment.ts assess`), `excludedApprovers` (related-party staff, `staff_related_users`), `dueAt`, `onDecision`, outbox `case.decided`. Needs one migration to widen the type CHECKs (section 7) |
| Refund-driven commission reversal | existing `adjustment` case + manual `adjustment_origin` (consumed by the next run) and `clawback` origin; write-off case | Reuse via `adjustment` (reason code `GOODWILL`/`COMMISSION_ERROR`) UNVERIFIED for refund semantics; policy configurable |
| Renewal reminders (§4) | cron + SQL lookup + per-tenant tx + `notify_participant` + `dist.notifications.deliver` + `sendMail` + templates/locale; dedupe via audit event lookup (pattern `m/pay/reminders.ts`: `NOT EXISTS (SELECT 1 FROM audit.audit_event WHERE action='...REMINDED' AND object_id=... AND after_ref->'after'->>'due_on'=...)`) | New SECURITY DEFINER lookup (`require_system_realm()`) over a subscription table, new templates, SMTP transport behind `sendMail`. Lead days must come from a tenant setting with no default (DEC-14) |
| Failed-payment / expiry alerts to members | outbox topics + webhooks, or `notify_participant` | Add topic(s) to `WEBHOOK_TOPICS` and notification templates |
| Customer data rights (§15) | PRV request/verify/decision/export/erase pipeline | Extend `prv_personal_data_map()` and erase function for new customer/subscription tables; no TypeScript change in the flow |
| Legacy data cutover for the founder (§2, §16) | IMP `kind=migration` batch + MIG apply + opening balances + parallel run | Works for participants, sponsor tree, servicing, orders and refunds; commission history is compared, not imported (legacy payout lines live in `cpl_fact_payout_line`); NEEDS product confirmation of D-B6-18 scope |
| Founder data portability / backup evidence (§16) | full export with signed manifest | As is |
| Background work (renewals scan, nightly metric snapshots) | `lib/jobs.ts` `defineSystemJob` cron + `defineTenantJob` + `enqueue` in tx | As is |
| Multi-tenant platform administration | OPS provisioning with two-person approval | As is |
| Localisation | `lib/locale.ts` negotiation + `m/dist/mail-catalogue.ts` + web `portal/i18n` (equality-tested) | Add `bn` by extending `SUPPORTED_LOCALES`, both catalogues and the web mirror together |

## 7 Gaps against the master prompt

| Requirement | Status | Note |
|---|---|---|
| §4 renewal reminders, failed-payment handling, subscription status tracking | absent | No subscription entity. Only the disabled `renewal_failed` order event (section 5). Reminder mechanics exist (section 6) |
| §4 members see which products customers bought and whether subscriptions active | absent in this area | RPT/AUD hold nothing per customer; `crm` and `dist` modules not audited here |
| §7 commission status Pending/Approved/Paid/Reversed/Cancelled per transaction | absent in this area | Cases and ledger exist; status lives at run/period level (see audit 06) |
| §12 every financial transaction has an auditable record; prevent unauthorized wallet modification | exists | audit + append-only ledger; wallet itself conflicts (section 8) |
| §13 analytics: total revenue | partial | `net_sales_minor` per market per period, committed periods only; no date-range or product dimension |
| §13 product-wise / service-wise revenue | absent | `order_line` has item_class via `product_volume_map` but dashboards do not use it; no offering concept |
| §13 MRR, ARR | absent | needs recurring-plan entity and billing events; cannot be derived from `sales_order` (no recurrence flag in `mig/0203` columns listed) |
| §13 renewals, customer retention, cohorts | absent | no customer lifecycle data; `buyer_id` + `credited_at` could support a first-order cohort query (PROPOSED DEFAULT: cohort by first credited order month), but nothing exists |
| §13 member sales performance | conflicts | per-person/ranking figures barred by BR-HON-01 and the test regex (section 8) |
| §13 referral conversions | absent | attribution fields exist on orders (`attribution_source`, `attributed_position_id`); no lead/click tracking |
| §13 commission expenses, refund rates | partial | `payout_minor` and `payout_share_pct` exist; refunds net into net sales but no rate figure |
| §13 approve withdrawals, financial reports, liabilities | partial | `financeDashboard` liabilities by account type; withdrawals = payout batches (audit 06/07) |
| §15 fraud safeguards: fake sales, self-referral, duplicate transactions, referral fraud | partial | duplicate detection via `participant_signal` HMAC digests + `duplicate` case (`m/par`); idempotency keys; guardrails in CPL. No fraud-review case type, no sales-level fraud rules |
| §15 unauthorized withdrawals | exists | SoD, step-up, bank-detail cooling-off, shared-account review case (`bank_detail`) |
| §15 clear customer refund policies, refund handling | absent | no refund case; `order_event` refund types are ingested read-only from the commerce source |
| §15 transparent earning disclosures | exists (statements, audit 06); `X-02` requires real-payout basis |
| §15 legal review (Bangladesh and others) | n/a to code | NEEDS COUNSEL; DEC-20 blocks (section 8) |
| §16 audit logs, server-side validation, safe migrations and backups | partial | audit and validation exist; no backup/restore tooling found in this area (UNVERIFIED repo-wide) |
| §16 no duplicate transaction processing | exists | `idempotency_key` table (`lib/idempotency.ts`, 6 tests), ledger keys `run:<id>` |
| §18 journeys 3 and 4 (service quotation, subscription renewal) | absent | no quotation case/entity, no renewal flow |
| §5/§10 onboarding, training progress, §11 resources | n/a | outside this area |
| Mail delivery for any reminder | absent | `.eml` file drop only |
| Bangla/other locales (implied by §15 Bangladesh market) | absent | `SUPPORTED_LOCALES = ['en','de']` |

## 8 Conflicts with existing hard rules

| Rule | Source | Conflict |
|---|---|---|
| X-01 / BR-HON-01 / DEC-05: no income projections, potential-earnings calculators, recruit leaderboards, rankings, targets | `DOQ` lines 43, 80; `m/rpt/dashboards.test.ts:84,220` regex `projection|potential|estimate|target|rank|leader` | §13 "member sales performance" and §5 "network performance"/§9 team comparisons risk ranking or target fields. A per-member sales leaderboard fails the test. Needs a founder decision (K-4: only the founder may relax BR-HON-01) |
| X-09: no ad-hoc SQL on the primary for reporting | `DOQ` line 51 | Dashboards are computed on read from the primary (shortcut). MRR/ARR/cohort scans would add heavy reads; projection tables or read replica (FR-INT-004, V1) are the stated path |
| X-13 / DEC-01 / DEC-06: no native storefront, LMS, marketing automation, CRM pipelines; commerce integrated | `DOQ` lines 55, 76, 81 | Renewal reminders and quotation workflow are acceptable only as transactional notices/cases; §8 CRM, §10 LMS and §3 service quotation tracking collide with X-13. Not audited in this area |
| X-16 / DEC-13: customers are not users; only two public pages | `DOQ` lines 58, 88 | `notification` is keyed by `participant`; customers have no portal account so reminders would be email-only to `contact.email`. §4 "customer purchase workflow" and customer-facing order tracking conflict |
| X-03 / DEC-03: no wallets, stored value, e-pins | `DOQ` line 45 | §12 "wallet": audit/ledger support only "earnings balance owed" derived from the ledger. Do not add stored-value tables; erasure and export code assume none |
| X-20 / DEC-20: tenants cannot select Bangladesh for multi-level plans; no Bangladesh pack | `DOQ` lines 62, 94 | §15 targets Bangladesh law. Blocked at market gating (`m/ten` market pack requirement; UNVERIFIED enforcing code); changing needs founder and counsel (AQ-13). NEEDS COUNSEL |
| X-11 / DEC-14: no numeric rate, threshold or window hard-coded | `DOQ` lines 53, 89 | Renewal lead days, refund windows, dispute/response days, second-approval thresholds must be tenant settings or pack rows with no shipped value; `disputes.policy`/`privacy.policy` pattern |
| X-14 / DEC-11: no workflow builder, fixed approval flows | `DOQ` lines 56, 86 | New case types are code-registered; §3 "admins introduce new offerings without developer changes" cannot extend to custom workflows |
| X-23: preparer is never approver | `DOQ` line 65 | New case types must use `recordApproval`; no self-approve shortcut for small refunds |
| X-24: nothing overwritten | `DOQ` line 66 | Cases/audit/approvals append-only; refunds must be new events/adjustments, not edits. Erasure is pseudonymisation of PII only (kept rows) |
| X-04: never initiate a debit from a distributor bank account | `DOQ` line 46 | Subscription billing from members/customers via the platform conflicts only if it debits distributor accounts; customer payments belong to the commerce integration (X-13) |
| E-ADR-05 / E-ADR-06 | `ARCHITECTURE_DECISION_LOG.md` lines 11-12 | Audit store = schema in same DB, per-tenant chain; vendor chain separate. External tamper evidence (SDD-11 separate database) was deferred ("Hosted production cell") |
| E-ADR-49 D-B6-18 | `ARCHITECTURE_DECISION_LOG.md` line 55 | Migration scope reduced; product confirmation open, so the founder cutover scope must be re-decided |
| D-B5-17..19 privacy | `B5H` / `mig/0504` | Erasure keeps ledger and audit; any new financial table must be added to retained list and the `prv_erase_participant` blocker logic |
| Cases are not "workflows by config": DB CHECK on `case_file.type` | `mig/0103:6-7` | Any new case type needs a migration altering the CHECK, `case_file_insert_guard` branches (portal/system rules, `mig/0502`), permissions in `lib/permissions.ts` (with the permissions test and base-role migration), and an entry in `caseTypes` |

## 9 Risks and constraints for extending this area

1. New case types need migrations. `case_file.type` and `case_event.kind` are CHECK lists; `0502` redefines insert guards with hard-coded type names. Next free number stated as 0706 (`MPM`); the in-repo reservation scheme gives V1 0800-0899 (`MPM` "Migration ranges"), the transformation needs a new range.
2. Migrations edited in place after application (B6, B-MKT 0701/0702) broke `migrate` on dev/e2e DBs (checksum refusal). Forward-only discipline is required before touching shared environments; `pgboss` schema is dropped and rebuilt by `0008` on `--reset`.
3. Audit lock contention: every audited write takes the tenant's advisory lock and long transactions that audit late hold it; code comments describe 40P01 hazards and lock ordering (`m/comp/adjustment.ts`, `m/cas/routes.ts`). High-frequency subscription events (renewals, payments) written with `recordAudit` per event would serialise a tenant. PROPOSED DEFAULT (configurable): audit state changes, not every metering event; batch where possible.
4. Audit tamper evidence is internal. A DB-owner compromise can rewrite and re-hash; truncation is undetected; no external anchor and no alert reaches humans (section 3.1). If finance/refund records need stronger evidence, add a periodic signed head (seq + hash) export or anchor; NEEDS COUNSEL for evidentiary requirements.
5. `audit.audit_event` readers need all-markets scope; per-market staff cannot read the log (BUG-068/E-ADR-38). Offering-level admin roles will not see their own events without a design change.
6. Privacy completeness: any new table with personal data must be added to `prv_personal_data_map()`, `prv_personal_data`, `prv_erase_participant` and `ERASURE_CLEARED/RETAINED` in `m/prv/privacy-case.ts`, and to full-export model exclusions/columns (test `T-B6-10` fails on unclassified tables per `m/int/export-model.ts` header). Customers who buy but are not participants would be invisible to PRV.
7. Mail: `.eml` drop is a dev shim; `sendMail` has no templating, bounce, DKIM, rate limit or unsubscribe. Renewal reminders to customers (not members) bring consent/unsubscribe duties: NEEDS COUNSEL (Bangladesh and other target markets). Notifications are persisted with params only (ids, masked values, no PII, D-B5-24): keep that rule.
8. Notification model is closed in SQL: `notification_template` is an IMMUTABLE VALUES function and `notification.topic`/`notification_preference.topic` are CHECK lists, `notification_template_known` CHECK ties template to topic and mandatory flag. Adding templates requires replacing the function and CHECKs together; recipients must be `participant` rows (FK).
9. pg-boss: queue names are created lazily by `enqueue` via SECURITY DEFINER `create_queue`; crons are registered at worker start; running multiple API instances registers schedules idempotently (pg-boss semantics, UNVERIFIED in this repo). No dead-letter queue configured; failed jobs stay in `pgboss.job` for 14 days. Jobs that must be retried safely need idempotent handlers (the compare job retries forever).
10. Dashboard performance: computed per request on primary, no measurement above 100k positions, order indexes missing (TK-B6-18). MRR/ARR/cohort figures need a projection table refreshed by job; X-09 forbids ad-hoc primary SQL.
11. BR-HON-01 test: a new analytics module must keep the forbidden-field regex green or the founder must relax the rule explicitly (K-4). Per-member figures belong to the member's own portal view (statements), not an admin ranking.
12. Money rules to preserve: bigint minor units as strings, integer half-up percentages, no float; all new figures must follow `percentHalfUp`.
13. Parallel-run/migration tool is tied to the compensation engine (needs a scheduled plan version starting at the cutover period and legacy payout lines). A cutover of legacy product/subscription/wallet data has no loader; building one means a new IMP kind or a separate importer. Legacy data with money balances must go through `led_post_migration_opening` (approval by a second person), never direct inserts (X-24).
14. Open unreviewed security fixes (SEC-B5-1..6, SEC-B6-1..7) sit under this area's code paths (privacy, export, migration, cases); extending them before the re-review (TK-B6-20) compounds risk.
15. Web: new staff screens must follow the Stitch design system and the no-control-without-API rule (`MPM` Design implementation status); RPT/AUD screens currently exist only for SC-30, SC-35, SC-06, SC-15, SC-16.
