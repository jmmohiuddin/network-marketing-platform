# Audit 07: ledger, payouts, tax and "wallet" (LED, PAY, TAX)

Audit date 2026-11-30. Branch `claude/great-maxwell-qfh04p`. Read-only: nothing was run (no database, no tests); test counts are grep counts or quotes from repo records. Master prompt = `engineering/transformation/MASTER_PROMPT.md` (cited as §n). Business rules proposed here are labelled PROPOSED DEFAULT (configurable); legal or regulatory points NEEDS COUNSEL unless a repo document already establishes them (then cited). Unverified claims say UNVERIFIED.

Abbreviations: `MPM` = `engineering/MASTER_PROJECT_MEMORY.md`; `MONEY` = `engineering/context/MONEY.md`; `SDD-09` = `product-documentation/04-system-design/09_FINANCIAL_SYSTEM_DESIGN.md`; `P2-72` = `research-completion/72_PAYMENT_AND_PAYOUT_PROVIDER_SCREEN_BD_IN.md`; `DOQ` = `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md`; `B4H` = `engineering/increments/B4/HANDOFF.md`; `BUGS` = `engineering/BUG_REGISTER.md`; paths under `apps/api/src/modules/` shortened to `m/`; migrations are `packages/db/migrations/NNNN_*.sql`. Related audits: 01 (schema), 03 (IAM), 05 (orders), 06 (plans/runs).

## 1 Purpose and maturity

- **Purpose.** An obligations ledger for a tenant (the company): it records what the tenant owes each payee and what payees owe back, turns committed commission runs into payable balances, lets staff prepare, approve, instruct and reconcile payout batches, and produces withholding lines and year-end tax statements. It never holds money. SDD-09 section 1: "Wallet or stored value ... None. The word is not used"; "The platform's ledger ends at 'instruction settled'". Payment collection (customer pays company) is out of scope of the whole product (section 3.10).
- **Maturity: HIGH for the batch, staff-driven, sandbox-only payout cycle; ABSENT for everything the new model adds** (checkout, per-sale commission, subscription renewals, member-initiated withdrawal, a member balance view, real payment rails).
  - Built B4 (2026-11-19: ledger, payouts, bank details, tax profile; `MPM` line 28), B5 (self-service bank/tax, portal statements; `MPM` line 22), B-MKT (withholding, year-end forms; `MPM` line 10).
  - Last recorded full suite: 257 files, 5602 passed, 0 failed/skipped, `nmp_test_3` at 0705 (`MPM` line 13). Not re-run here.
  - **No real money has ever moved.** `MPM` line 8: "Sandboxes only; no real payouts; tax and plan values are configuration." `m/pay/dispatch.ts` header: "MONEY SAFETY: the only adapter is the in-process sandbox mock ... never opens a connection" (static guard `m/pay/network-guard.test.ts`). Real adapters wait for "provider eligibility and founder approval for real money" (`B4H` section 5).
  - **No tax rate, threshold or form ships.** `m/tax` reads `tax_rule`/`pack_rule` (0101, 0700) which hold no production rows; the only rows are fixtures in `apps/api/src/seed.ts` lines 210-232 (IN-2026.0 as fixture, `MPM` line 12). DEC-14 / X-11.
- **Terminology that matters for the new brief.** The repo vocabulary is "earnings balance owed by the tenant" (`DOQ` X-03; `UI_UX.md` line 15). §12 asks to "enhance the wallet": the word and the custodial concept are both refused (section 8).
- **Doc drift warnings (verified against code).**
  - `MONEY` section 1.3 and `SDD-09` section 4 describe a balance projection table; none exists. Balances are summed per request (`m/led/reads.ts` `ledgerSummary`, `payeeBalances`; shortcut noted in `B4H` section 4 "balances summed per request (projection when a read exceeds 300 ms p95)"). There is no nightly projection check.
  - `MONEY` lists 10 account types; the code has 11 (`m/led/ledger.ts` `ACCOUNT_TYPES` adds `migration_clearing`, from 0604, D-B6-10). The 0400 CHECK lists 10; `migration_clearing` is in 0604 (grep hit only 0604/0605).
  - `MONEY` section 2 #5/#6 describe clawback and netting with `claw:`/`claw-rev:` keys; code nets inside `led_post_run` (0404 lines 113-171) and no `claw:` or `claw-rev` key exists in `apps/api/src` or migrations (grep).
  - `MONEY` section 11 says Bangladesh: bKash disbursement; code supports only IBAN or "local" bank scheme (section 5).

## 2 Inventory

### 2.1 Modules and files

| Module | Path | Lines (approx) | Role |
|---|---|---|---|
| LED | `m/led/{ledger,reads,routes,exports,write-off,index}.ts` | ~750 | account types, locks, derived balances, receivables ageing, GL mapping and journal export, write-off case type |
| PAY | `m/pay/*.ts` (27 source files + 10 tests) | ~2500 | providers, batches, selection, instructions, signing, dispatcher, bank file, settlement, exceptions, holds, dormant report, bank details (staff + self), notices, reminders, returned-payment case |
| TAX | `m/tax/{routes,rules,year-end,forms,access}.ts` | ~700 | tax profile (staff + self), rule/pack reads, withholding lines, year-end preview/generate/export, portal forms |
| Webhook | `m/int/provider-webhook.ts` | small | `POST /v1/webhooks/providers/:providerConfigId` (signed sandbox events; `config: { signedWebhook: true }`) |
| COMP posting | `m/comp/commit.ts`, `m/comp/statements.ts`, `m/comp/portal-routes.ts` | n/a | `applyCommit` calls SQL `led_post_run`; statements derived on read |
| Web staff | `apps/web/src/features/{ledger,payouts,tax}`; pages under `apps/web/src/app/(staff)/{ledger,payouts,tax}` | n/a | SC-33, SC-03, SC-34, SC-12; tabs on SC-09 (`features/people/finance-tabs.tsx`) |
| Web portal | `apps/web/src/features/portal/{earnings,statement,payment-details,tax-statements}.tsx`; `app/(portal)/portal/{earnings,more/payment-details,more/tax-statements}` | n/a | statements, payout state, bank details, tax forms |

### 2.2 Tables (all tenant-scoped, FORCE RLS unless noted; migration in brackets)

| Table | Mig | Notes |
|---|---|---|
| `ledger_account` | 0400 | per market x type x payee; payee-level only for `payee_payable`, `clawback_receivable`, `credit_liability`; currency must equal market currency; insert-only |
| `journal_entry` | 0400 | `event_type` run_committed, payout_instructed, payout_settled, payout_returned, payout_failed, write_off plus `migration_opening` (0604 lines 22-28, origin `migration`, approval required); `UNIQUE (tenant_id, idempotency_key)`; `approval_id` required exactly for run_committed/payout_instructed/write_off; `period_id` attribution |
| `posting` | 0400 | one non-zero side; balance trigger per statement plus deferred constraint trigger; append-only (`ledger_immutable`, raises `LEDGER_IMMUTABLE`) |
| `gl_account_map`, `journal_export` (+ `export_job.created_by_type`) | 0400 | gl_code per market x account type; stored gzip CSV with sha256 |
| `run_settlement` | 0401 | per payee per run: gross, netted, withheld, net payable, `receivable_before_minor` |
| `user_related_participant` | 0401 | staff-declared related parties (SoD) |
| `bank_detail_request`, `bank_detail_version` | 0402 | sealed (`details_sealed`), `fingerprint`, `masked`, `created_via` self/case/migration, `cooling_off_until`, `superseded_at` |
| `payout_batch`, `payout_batch_line`, `payout_instruction` | 0402 (+0407 indexes `payout_instruction_one_retry`, `_one_per_line`) | states in section 3.5; `retry_of`; signature; one open batch per market (`payout_batch_one_open`) |
| `sandbox_provider_payment`, `payout_exception`, `payout_hold` | 0402 | sandbox idempotency; reconciliation exceptions; dated holds with reason and one release |
| `provider_config` (+ `adapter`, `webhook_secret_sealed`, `review_due_on`) | 0101/0402 | kinds payout, payment, commerce, messaging; adapter only for payout |
| `inbound_event` | earlier (A) | dedupe key `provider:<config id>` + event id or `file:<sha>:<row>` |
| `tax_profile` | 0403 | dated versions, sealed tax id, EXCLUDE overlap; `tax_profile_not_retroactive` (0407) |
| `tax_rule` | 0101 | pack data, no tenant id, SELECT-only for `nmp_app` |
| `pack_rule` | 0700 | tax_year, tax_id_format and other pack kinds; migration-written |
| `tax_line`, `tax_form_generation`, `tax_form` | 0701 | `tax_form` writable only by SECURITY DEFINER `tax_generate_forms` |
| Cases used | 0103 + B4 | `adjustment`, `write_off`, `bank_detail`, `returned_payment` (`case_file`) |
| SQL functions | 0404, 0503, 0701 | `ledger_post`, `led_post_run`, `led_balance`, `led_receivable_balances`, `led_receivables`, `led_attribution_period`, `period_mark_paid`, `staff_related_users`, `pay_due_instructions`, `pay_provider_for_webhook`, `pay_payee_blockers`, `pay_shared_fingerprint_count`, `tax_withholding_instructions`, `tax_year_end_totals`, `tax_ledger_withheld` (0705 tenant fix), `tax_generate_forms` |

Migration range check: 0400-0407, 0409, 0411, 0412 exist (0408, 0410 unused); 0700-0705 exist. Highest on disk is 0705 (directory listing); next free is 0706 (`MPM` line 10: "next 0706").

### 2.3 Routes (all `/v1`)

| Group | Route | Guard |
|---|---|---|
| Ledger reads (`m/led/routes.ts`) | `GET /ledger/summary`, `/ledger/accounts`, `/ledger/accounts/:id/postings`, `/ledger/entries`, `/ledger/entries/:id`, `/ledger/receivables`, `/ledger/gl-mappings`, `GET /payees/:id/balances` | tenant realm, `ledger.read` (market scope) |
| Ledger export | `PUT /ledger/gl-mappings/:marketId/:accountType`, `POST /ledger/journal-exports`, `GET /ledger/entries/export`, `GET /ledger/journal-exports`, `GET .../:id/file` | `ledger.export`; create/download also by API key scope `ledger:export`; `Idempotency-Key` on create |
| Providers (`m/pay/routes.ts`) | `GET/POST /provider-configs`, `POST .../:id/withdraw`, `PATCH .../:id` (review date), `PUT .../:id/adapter` | `market.manage` / readers incl. `payout.read`; adapter: `integration.manage` all markets + step-up |
| Batches (`m/pay/batch-routes.ts`) | `POST/GET /payout-batches`, `GET .../:id`, `/lines`, `/instructions`; `POST .../submit` (`payout.prepare`), `.../approve` and `.../retry-failed` (`payout.approve` + step-up + SoD), `.../cancel`, `.../bank-file` (`payout.prepare` + step-up) | as listed |
| Reconciliation (`m/pay/reconciliation-routes.ts`) | `POST /payout-providers/:id/settlement-reports` (text/csv, 5 MiB), `GET /payout-reconciliation/summary`, `/items`, `GET /payout-exceptions`, `POST /payout-exceptions/:id/resolve` | `payout.reconcile` / `payout.read` |
| Holds (`m/pay/holds.ts`) | `GET/POST /payees/:id/holds`, `POST /payout-holds/:id/release`, `GET /payouts/dormant` | `payout.hold` (release also refused to anyone holding `payout.prepare` in the market, 403 `RELEASER_NOT_INDEPENDENT`) |
| Bank details (`m/pay/bank-details.ts`) | `POST /participants/:id/bank-detail-requests`, `GET /participants/:id/bank-details` (masked only) | case `bank_detail` create/approve (two staff) |
| Self-service (`m/pay/self-service.ts`) | `GET/PUT /me/bank-details` | portal realm; PUT needs step-up and `Idempotency-Key`; returns 201 `pending_cooling_off` or 202 `review_required` |
| Webhook | `POST /webhooks/providers/:providerConfigId` | HMAC over `<X-Sandbox-Event-Id>.<X-Sandbox-Timestamp>.<body>`, +-300 s (`B4H` section 3) |
| Tax (`m/tax`) | `GET /tax/rules`, `/tax/lines`; `GET/PUT /participants/:id/tax-profile` (`tax.manage` + step-up), `POST .../tax-profile/unmask` (`participant.unmask` + step-up); `GET /tax/year-end`, `POST /tax/year-end-forms` (`tax.forms`), `GET /tax/year-end-generations`, `/tax/year-end-forms`, `.../:id/download`, `POST /tax/year-end-forms/export`; `GET/PUT /me/tax-profile`, `GET /me/tax-forms`, `GET /me/tax-forms/:id/download` | `tax.read`, `tax.forms`, `tax.manage`; portal for `/me/*` |
| Portal statements (COMP) | `GET /me/statements`, `/me/statements/:runId`, `.../download`, `/me/statement-lines/:id/explanation`, `POST/GET /me/disputes` | portal realm |

There is **no** `/me/balance`, `/me/payouts`, `/me/withdrawals` or any portal route that creates a payout, payout request or withdrawal (grep of every `/v1/me/` registration, section 3.7).

### 2.4 Permissions (`apps/api/src/lib/permissions.ts`)

`ledger.read`, `ledger.export`, `payout.read`, `payout.prepare`, `payout.approve`*, `payout.reconcile`, `payout.hold`, `tax.read`, `tax.forms`*, `tax.manage`*, `participant.unmask`, `case.bank_detail.read/create/approve`*, `case.returned_payment.read/create`, `case.write_off.read/create/approve`, `case.adjustment.*`, `market.manage`, `integration.manage`, `period.close`*, `run.commit`* (* privileged: MFA, second admin for grants; lines 107-135). Base roles: Finance approver (`payout.approve`, `tax.manage`, `tax.forms`, `period.close`), Finance manager/Payout officer (`payout.prepare`, `payout.reconcile`, `payout.hold`), Compliance officer (`payout.hold`, `case.bank_detail.approve`), Support agent (bank-detail create). The exact role-to-permission mapping per line is UNVERIFIED beyond the grep of lines 166-222.

### 2.5 Settings (all "no default", DEC-14; `m/ten/settings.ts` lines 186-235)

`payouts.market_policy` (per market: `minimum_payout_minor`, `tax_profile_required`), `payouts.bank_detail_cooling_off_hours` (0-2160, step-up), `payouts.shared_account_threshold`, `payouts.dormant_after_days`, `payouts.provider_review_reminder_days`, `adjustments.policy`, `write_offs.policy`. Retired: `money.clawback_policy` (422 `SETTING_RETIRED`). An unset key makes the action that needs it fail with 422 `SETTING_NOT_CONFIGURED` (e.g. `selection.ts` `marketPolicy`).

### 2.6 Jobs

`pay.instructions.dispatch` (system cron every minute; `dispatchCron`), `pay.batch.dispatch` (tenant job enqueued at approve/retry), payee notice job (`m/pay/notices.ts`), `reviewReminderCron` (`m/pay/reminders.ts`, provider review dates). No nightly ledger-integrity job exists (MONEY section 3.1 "Nightly" controls: projection check, in-transit ageing). UNVERIFIED for a daily in-transit ageing job: none found in `m/pay/index.ts` `jobs`.

### 2.7 Screens

Staff: SC-33 `/ledger` (summary, accounts, entries, receivables, GL mapping and exports), SC-03 `/payouts` and `/payouts/[batchId]`, SC-34 `/payouts/reconciliation`, SC-12 `/tax` (rules, lines, year-end), SC-09 tabs banking/tax/holds/balances (`features/people/finance-tabs.tsx` line 218 note "Payable is the earnings balance owed by the tenant; in transit is instructed and not settled; receivable is recovered from future earnings"), SC-13 provider records, SC-17 provider review date. Portal: `/portal/earnings` (statements list with payout state), `/portal/earnings/[runId]` (statement, lines, dispute), `/portal/more/payment-details` (bank details, cooling-off, "owed" per market), `/portal/more/tax-statements`.

## 3 How it works (real flows)

### 3.1 Ledger: accounts, journal, derived balances

1. Accounts are created on first use inside `ledger_post` (0404 lines 61-111): `INSERT ... ON CONFLICT DO NOTHING` for each line's (type, payee); currency is the market's.
2. Every entry is posted only through SQL `ledger_post` (idempotent by `(tenant_id, idempotency_key)`; same key with another origin raises unique_violation) or `led_post_run`. There is no human posting route (`m/led/index.ts` comment). `journal_entry_origin_guard` (0400/0407) lets the runtime role post only for an existing origin in the origin's period and market.
3. Lock order for every payable/receivable writer: market ledger lock `hashtextextended('ledger:'||tenant||':'||market,0)` before the tenant audit lock; after auditing only `tryLockLedger` (409 `LEDGER_BUSY`) (`m/led/ledger.ts`).
4. Balances = sums of postings (`led_balance`, `payeeBalances`): per market `payable_minor` (account `payee_payable`), `in_transit_minor` (sum of the payee's instructions in `pending|instructed|accepted`, not the market account), `receivable_minor` (`clawback_receivable`). Normal side is display metadata; storage is signed debit/credit (`balanceOf`).
5. Entry catalogue actually posted: `run:<run>` (Dr `commission_expense`, Cr `payee_payable` net, Cr `withholding_payable`; netting Dr `payee_payable` / Cr `clawback_receivable`; negative gross reduces payable first, rest becomes receivable), `instr:<id>:instructed` (payable to `payout_in_transit`), `instr:<id>:settled` (`payout_in_transit` to `settled_clearing`), `instr:<id>:returned` (also used for failed), `writeoff:<case>` (Dr `write_off`, Cr `clawback_receivable`), `migration:*` opening (D-B6-10). Rounding residue must be 0 or the run is not posted (`led_post_run` raises; C-B4-3). Breakage, rounding_residue and credit_liability accounts exist but no posting rule writes them (UNVERIFIED for breakage; `led_post_run` has no breakage line).
6. Reads: `/ledger/summary` returns totals by type and `balanced` flag; `/ledger/receivables` returns ageing buckets (`0_30`, `31_60`, `61_90`, `over_90`) and write-off eligibility.

### 3.2 Run posting (commission to payable)

1. A period is calculated by COMP (audit 06), reviewed, then `POST /runs/:id/commit` (`run.commit` + step-up, approver is not preparer).
2. `applyCommit` (`m/comp/commit.ts`) flips run and period to committed, then calls `led_post_run(run)` and `notify_run_statements(run)` in the same transaction. A receivable that changed since the calc raises `LD001` and the API answers 409 `RUN_SUPERSEDED` `receivables_changed`.
3. Control inside `led_post_run`: settlement sum = result-line sum = `totals.gross_minor`, else check_violation.
4. A payee's payable therefore increases once per period, only after a human-approved commit. There is no per-sale posting and no `pending` or `approved` state per commission; the only pre-commit state is the run's `calculated` status (audit 06 section 2.2).

### 3.3 Payout batch (staff-prepared; the only way money is ever instructed)

1. `POST /payout-batches` (`payout.prepare`; body `market_id`, `provider_config_id`): needs an eligible recorded payout provider with an adapter (`assertProviderEligible`), a committed period (`led_attribution_period`; else 422 `NO_COMMITTED_PERIOD`), and the market policy settings. One open batch per market (409 `BATCH_OPEN`).
2. Selection (`m/pay/selection.ts` `CANDIDATES`): every payee with a payable in the market; each gets all exclusion reasons: `nothing_payable`, `below_minimum` (payable < `minimum_payout_minor`), and from `pay_payee_blockers` `no_bank_details`, `bank_detail_cooling_off`, `duplicate_case`, `tax_profile_missing` (only when `tax_profile_required`), `hold`, `returned_payment_open`; plus `in_open_batch`. **A line is always the payee's full payable** (`split`: `amount_minor: row.payable_minor`); the payee cannot choose an amount or a date.
3. `submit` (draft to reviewed) and `approve` recalculate; any change returns 409 `BATCH_RECALCULATED` and the batch to draft.
4. `approve` (`payout.approve`, step-up): preparer, submitter and users declared related to any payee are refused (SoD, `staff_related_users`); approval row recorded; per line `createInstruction` (signed, pinned to the current bank-detail version) plus posting `instr:<id>:instructed`; batch to `instructing`; outbox `payout.batch.approved`; `notify_batch` creates payee notices `payout.sent` / `payout.held`.
5. Dispatch: `dispatchInstruction` (cron or immediate job) verifies the HMAC signature, asks `queryStatus` before any re-send of an `instructed` row, then submits to the adapter; ambiguous outcome keeps `instructed` with exponential backoff (30 s x 2^(n-1), max 1 h, +-10 %).
6. Adapters (`m/pay/providers.ts` `ADAPTERS = ['sandbox','bank_file_csv']`; `PROVIDER_KIND_NOT_PAYOUT` for other kinds):
   - `sandbox`: in-process; table `sandbox_provider_payment`; always accepts; outcomes arrive as signed webhooks.
   - `bank_file_csv`: `POST /payout-batches/:id/bank-file` (step-up) generates a CSV with header `end_to_end_id,payee_ref,account_holder,scheme,iban,bic,account_number,bank_code,amount,currency` from decrypted bank details, moves `pending` to `instructed`, stores nothing, audits `PAYOUT.BANK_FILE_GENERATED`. The tenant uploads the file to its bank outside the platform; the result file comes back through `POST /payout-providers/:id/settlement-reports`.
7. Retry: `retry-failed` creates new instructions (`retry_of`) for failed payees that are still eligible, for `min(failed amount, payable)`, with its own approval.

### 3.4 Bank details (sealed), holds, dormant

- Details: `BankDetails` (`lib/bank-crypto.ts`) is a union of `iban` (mod-97 checked, optional BIC) and `local` (account number 4-34 alphanumerics + bank code). Sealed with `lib/secret-box`; fingerprint HMAC per tenant; only `masked` ("•••• last4") leaves the DB; there is no bank unmask route.
- Staff change: a `bank_detail` case needs two staff (Support agent creates, Compliance officer approves). Self change: `PUT /me/bank-details` with step-up; new version is current at once and excluded from batches until `cooling_off_until` (= now + `payouts.bank_detail_cooling_off_hours`); old and new contacts are notified (`notifyBankDetailChanged`); if the same fingerprint is shared by >= `payouts.shared_account_threshold` payees the change becomes a system-opened review case (202 `review_required`).
- Holds: `payout_hold` rows (reason required, release reason required). A releaser who can prepare payouts in the market is refused (0412 DB trigger plus 403).
- Dormant: `GET /payouts/dormant` lists payables with a continuous positive streak older than `payouts.dormant_after_days` and no later settled instruction. It is a **report only**; no notice or action (OQ-28/GAP-035, `MONEY` O-8).

### 3.5 Settlement, returns, exceptions

1. Instruction states: `pending, instructed, accepted, settled, returned, failed, cancelled` (0402). Batch states: `draft, reviewed, approved, instructing, partially_settled, settled, failed, cancelled`.
2. Inbound event (webhook or result-file row) is deduplicated in `inbound_event`; `applyEvent` locks the market ledger, finds the instruction by `provider_ref`, and either finishes it (`finishInstruction` posts `:settled` or `:returned`) or records an exception: `unknown_reference`, `amount_mismatch`, `duplicate_settlement`.
3. Returned or failed: amount goes back to payable (entry `:returned`); a `returned_payment` case opens (`m/pay/returned-case.ts`); the payee holds a `returned_payment_open` blocker until it closes.
4. Result-file importer must not be the batch preparer, submitter or bank-file generator (422 `SOD_SELF_APPROVAL`, SEC-B4-1 fix).
5. When all instructions of a period's batches are terminal, `period_mark_paid` flips committed to paid; Closed is B6 (`period.close`, `period_close_blockers` includes `payout_in_transit`, `payout_exception`, `returned_payment_case`).
6. Known limit (shortcut comment in `m/pay/settlement.ts` line 61): an event that arrives while an ambiguous submit left `provider_ref` NULL becomes an `unknown_reference` exception and is not re-applied.

### 3.6 Tax: profile, withholding, year-end

1. Profile: `PUT /participants/:id/tax-profile` (staff, step-up) or `PUT /me/tax-profile`; dated versions, sealed tax id with mask; unmask needs `participant.unmask` + step-up and writes an audit event without the value; a tax id supplied later applies from the next pay date (`tax_profile_not_retroactive`, 0407).
2. Withholding (B-MKT): COMP calls `tax_withholding_instructions(period)` which picks the rule per payee at the period end from `tax_rule` and the payee's profile, writes `tax_line` rows and `run_settlement.withheld_minor`; the commit re-checks (409 `RUN_SUPERSEDED` `withholding_changed`); no rule means TX001 (422 `TAX_RULES_INVALID`) per `MPM` line 12. The ledger credits `withholding_payable`; remittance to the authority is the tenant's act outside the platform (SDD-09 section 11).
3. Year-end: `GET /tax/year-end` previews; `POST /tax/year-end-forms` (`tax.forms`) runs SECURITY DEFINER `tax_generate_forms`: the tax year must have ended and every period of it closed in the ledger (`TAX_YEAR_NOT_CLOSED`), payees without a tax id are held, form totals must equal ledger withheld totals (check_violation 23514 on mismatch); forms are frozen versions rendered as `label,value` CSV; `POST /tax/year-end-forms/export` produces a filing export with full tax ids (audited); payees download via `/me/tax-forms`.
4. Rule values: `tax_rule.basis_status` in `screening | primary_read | counsel_confirmed`; no rates ship. India candidate values (2 %, 20,000, 20 % no PAN) are in `MONEY` section 11 as "Sourced" and must not ship until a chartered accountant confirms (NEEDS COUNSEL / tax adviser; FD-05 "Not engaged").

### 3.7 Is there a member-initiated withdrawal today? No.

- **Evidence.** (a) Every `/v1/me/*` route was listed by grep (customers, notifications, bank-details, tax-profile, tax-forms, team, statements, disputes, privacy-requests, locale); none creates a payout, a payout request or a withdrawal. (b) `POST /payout-batches` requires `payout.prepare` (a tenant-realm staff permission) and takes only `market_id` and `provider_config_id`; the payee is never named. (c) Grep for `withdrawal|cash.?out|payout.request` over `apps/api/src` finds only participant-type and provider "withdraw" (a provider record being withdrawn), never a payee action.
- **Only admin-prepared batches exist.** The payee can (1) read statements and payout state, (2) change bank details (cooling-off applies), (3) change tax profile, (4) dispute a statement line (`POST /me/disputes`). Payment timing is entirely staff-decided: one batch per market at a time, all eligible payees at once, full payable amount.
- The master prompt's "withdrawal requests ... admin approves withdrawals ... processed" (§12, §13, §18 Journey 6) is therefore a **new capability**, and the repo contains the approval, SoD, signing, reconciliation and notice machinery it would reuse.

### 3.8 "Available" vs "pending" balance today

- The repo has no field, label or route named "available balance", "pending balance" or "lifetime earnings" (grep of `apps/api/src` and `apps/web/src/features/portal` finds `payable`, `owed`, `in_transit`, `net_payable`, `payout_state` only).
- What exists and how it maps (derivable now, no new storage):

| Master prompt term (§5C, §12) | Nearest existing quantity | Source | Gap |
|---|---|---|---|
| Earned, not yet paid ("available") | `payee_payable` balance per market | `led_balance`; `payeeBalances` `payable_minor` | Includes amounts blocked by holds, cooling-off, below-minimum; no "payable now" figure. `candidates()` + `pay_payee_blockers` can compute "payable now" and blockers per payee; staff-only today except the blockers on a statement |
| Pending commissions | Lines of a `calculated` (uncommitted) run | `run`, `result_line` | Never shown to payees: `statements.ts` reads only `r.state = 'committed'` runs. Showing calculated lines needs a policy (restatement can change them; X-01 forbids projections) |
| In transit / pending payout | `in_transit_minor` (instructions `pending|instructed|accepted`) | `payeeBalances` | Staff API only (`ledger.read`); portal sees `payout_state` per statement (`in_transit|settled|failed|mixed|none`) and masked instructions |
| Recoverable amounts | `receivable_minor` (`clawback_receivable`) | `payeeBalances` | Statement shows `clawback_minor` netted; open receivable not shown to payee |
| Lifetime earnings | Sum of `run_settlement.gross_minor`/`net_payable_minor` over committed runs | `run_settlement` | No query or screen; derivable, no table |
| Withdrawn / paid | Sum of `payout_instruction.amount_minor` where `state='settled'` | `payout_instruction` | No query or screen |
| Refund adjustments | Negative result lines with `origin_type 'clawback'`/`late_transaction`, netting in settlement | `result_line`, `run_settlement` | Shown only inside statements |

- Portal today: `/portal/earnings` lists committed runs with `net_minor` and `payout_state`; `/portal/more/payment-details` shows "owed" (`payable_minor`) per market only to explain what cooling-off delays (`self-service.ts` GET `/v1/me/bank-details`, field `owed`).

### 3.9 What a compliant "wallet and withdrawal" UI can be (a view over the ledger)

**Repo rule, exact wording.**
- `DOQ` X-03: "No wallets, stored value, e-pins, crypto; never hold participant funds. Use 'earnings balance owed by the tenant', derived from the ledger." Basis: DEC-03, C-12, A-02, MH-REQ. Maps to FR-FIN-002 derived balances and tenant-owned provider accounts (ADR-09).
- `DOQ` DEC-03 (line 78): "Calculate and instruct; never hold funds; no wallets, e-pins, crypto". Status **Provisional (counsel Q-2)**. `DOQ` K-7 (line 392) resolves the provisional status: build with "no funds holding at all (no balance table that represents stored value)"; the only future option named is a provider-hosted wallet via a licensed partner.
- `DOQ` X-17: "no platform-held value" is a long-term exclusion; PD-01 section 5 excludes "anyone needing platform-held wallets, e-pins or crypto".
- `MONEY` I-1 / `SDD-09` section 1 / `ARCHITECTURE.md` TR-CON-01 (line 78: "Platform never holds, moves or stores participant funds or card data"; TR-FIN-11 "no wallet"); `UI_UX.md` line 288 lists "wallet balance widget" as must-not-build; `UI_UX.md` line 15 mandates "Earnings balance". Enforced by `apps/web/src/refused-content.test.ts` (no occurrence of "wallet" in any non-test file under `apps/web/src`) and per-feature tests (e.g. `features/payouts/payouts.test.tsx` line 90, `features/ledger/ledger.test.tsx` line 127).
- Rationale in repo: platform records "obligations of the tenant, never funds" (BR-LED-03); calculate-and-instruct licensing is an open counsel question (Q-2, Q-9, `MONEY` O-7); unclaimed-balance duties unknown (OQ-28, O-8).

**Therefore the following is compliant (as a view, no custody):** PROPOSED DEFAULT (configurable) unless noted; every point NEEDS COUNSEL for the target markets before release because DEC-03 is Provisional.

| # | Allowed shape | How it stays a view |
|---|---|---|
| 1 | Screen "Earnings & payouts" (nav label avoids the word wallet) | Reads only `payeeBalances`-style sums of postings; no stored balance column; amounts are "owed by the company" |
| 2 | Figures: Owed to you (payable), In transit, To be recovered (receivable), Paid so far (sum of settled instructions), Earned so far (sum of committed `run_settlement`) | All derived on read (as statements are, D-B5-07); shows currency per market |
| 3 | "Why isn't it paid yet" list | Reuse `pay_payee_blockers` (hold, cooling-off, below minimum, missing tax profile, returned payment) |
| 4 | Transaction history | Statement lines, instructions, returns; every row links to a journal entry origin |
| 5 | **Payout request** (member presses "Request payout") | A request record that asks staff to include the payee in the next batch; no posting, no amount moved, payee cannot name an arbitrary amount beyond the payable; the existing batch flow (prepare, SoD approve, sign, dispatch, reconcile) is unchanged; the tenant pays from its own provider account. This is "ask to be paid what is owed", not "withdraw from a stored balance". NEEDS COUNSEL whether a request-driven cadence changes the Q-2 licensing analysis |
| 6 | Request states shown to member: requested, included in batch, sent, paid, returned, held (+ reason code) | Mapped from batch/instruction states already in the DB |
| 7 | Bank details and tax profile management | Already built (`/me/bank-details`, `/me/tax-profile`) |

**Not allowed (each would make the platform a custodian or breach a hard rule):**
- A stored `wallet_balance` or any editable balance; top-up/deposit; transfer between members; spending the earnings balance on purchases or subscriptions inside the platform (offsetting what the tenant owes against what a member owes the tenant for a purchase is a settlement netting that has no posting rule today, so it needs a new ledger rule and counsel; do not build as a default); interest or bonus on balances; holding funds "in escrow" for refund windows; crypto/e-pins; holding payee funds in the platform's own account (X-03, X-17, DEC-03).
- A payout that debits a member's account (X-04 / BR-REV-09) or a request path that bypasses preparer/approver separation (X-23).
- Instant-withdraw promises or countdown timers (`payouts.test.tsx` forbids "countdown|cut-off in"); earnings projections (X-01).
- Any UI copy or code identifier "wallet" in `apps/web/src` (static test fails the build). §12 must be implemented under a different name, and the founder should be told the rename is a repo rule (section 8, C-1).

### 3.10 Payment collection (customer pays company)

- **None.** Evidence: (a) `provider_config.kind` includes `payment` but the only use is a **recorded eligibility entry** (`m/pay/routes.ts` `createBody kind: payout|payment`; checklist item `payment_provider` in `m/ten/checklist.ts` line 26); `configureAdapter` refuses non-payout kinds (`providers.ts` line 227, 422 `PROVIDER_KIND_NOT_PAYOUT`). (b) No checkout, invoice, payment intent, refund execution, subscription or card code: grep of `stripe|razorpay|cashfree|bkash|sslcommerz|nagad|payu|checkout|subscription|invoice` over `apps` and `packages` finds only unrelated hits (Shopify/WooCommerce parsers in `m/int/{shopify,woocommerce}.ts`, `m/ord/event-ingest.ts`, a Hyperwallet string in a UI test, `0008_job_queue.sql`). (c) Orders arrive only by ingestion from the tenant's own store: `ord` accepts `paid_at`/`fulfilled_at` from a connector (`m/ord/schemas.ts`, `inbound.ts`); `crediting_event` paid or fulfilled is a plan-version field (audit 06 section 2.1). Commerce is an integration by rule (X-13, X-16: "No customer accounts / storefront screens; only two public customer-facing pages", DEC-13).
- Refund and chargeback events change commissions only through ord events and the clawback policy (audit 05); no money is refunded by the platform.

## 4 Test coverage and known open bugs

### 4.1 Tests (grep counts of `it(`/`test(`, not run)

| Area | Files | Count |
|---|---|---|
| `m/pay/*.test.ts` | adapters 5, bank-details 8, batches 18, holds 5, money 1, network-guard 2, period-closed 1, providers 5, self-service 12, settlement 11 | ~68 (B4 handoff recorded 54 before B5/B-MKT) |
| `m/tax/*.test.ts` | rules 6, self-service 3, tax 5, year-end 12 | ~26 |
| `m/led/ledger.test.ts` | 3; plus COMP `ledger-routes.test.ts`, `posting.test.ts`, `withholding.test.ts` | LED reads/posting covered mostly from COMP and `packages/db/test/b4-guards.test.ts` |
| Web | `features/{payouts,ledger,tax}/*.test.tsx`, `portal/{self-service,statements}.test.tsx`, `refused-content.test.ts` | not counted |
| Isolation / role matrix | `apps/api/test/isolation` and role-matrix suites cover cross-tenant denial and role grants (`MPM` line 31: isolation 1480, role-matrix 31+11) | per `B4H` |

Record of last full run: see section 1. Browser rounds: B4 round 2 passed W-B4-0..8; B-MKT rounds 2-3 passed W-B-MKT-1..7 with money checks M-3 52.00 / ledger 4.80 = forms 4.80 (`MPM` lines 13, 31). Not exercised in the browser: dormant report, escalated adjustment, provider review reminder mail, vendor support session (`B4H` section 4).

### 4.2 Open items in this area (from `BUGS`, `B4H`, `MPM`)

| ID | Sev | Item | State |
|---|---|---|---|
| S-1 | HIGH (scale) | Engine out of memory above 750k positions in 4 GB heap | open (`MPM` lines 14, 20, 32); affects runs, not ledger |
| SEC-B4-1..6 | HIGH to LOW | Double pay through a result file; related-staff approvals; hold release SoD; holds read scope; oracle; webhook event id unsigned | fixes in tree with tests, **not re-reviewed** (`B4H` section 4; `MPM` line 32) |
| SEC-B4-7 | LOW | Second-approver threshold avoidable by splitting amounts across cases | open, needs a PLAN decision |
| BUG-108 | LOW | Write-off subject shown as raw ledger-account id in SC-06 queue | open |
| BUG-131 | MEDIUM | SC-02 run review has no "Withheld" row or link to `/tax` | open (`MPM` line 14) |
| BUG-132 | MEDIUM | Portal statement 179.3 KB exceeds 150 KB budget | owner decision |
| BUG-133 | MEDIUM | No staff path to give a migrated participant a contact e-mail (blocks notices) | open per `BUGS` row 171 (status UNVERIFIED after SEC-BM-1 fix) |
| BUG-135, 137..142 | LOW | Mail locale for `bank_detail.changed`, raw values on SC-12, German wording, raw `migration_opening` event label, duplicate bank-detail mail, "Bescheinigung" wording | open |
| SEC-BM-3, -4, -6 | MEDIUM/LOW | Cumulative threshold across calendars, `tax_ledger_withheld` tenant join (fixed in 0705), payee-declared profile can avoid rule match | fixed/accepted in tree; not re-reviewed (`MPM` line 14) |
| DB LOW-1 | LOW | `approvals_required` NOT NULL not enforced in SQL | open |
| Known limit | n/a | `provider_ref` NULL race (section 3.5 point 6) | by design until a real async adapter exists |
| Doc debt | n/a | PLAN D-B4-12/D-B4-15 text stale (retry settlement rule, webhook signing) | `B4H` section 4 PLAN-1 |

DB level warnings at last record: nmp_dev, nmp_e2e at 0703/0704, nmp_test at 0606 (`MPM` line 14); these affect any local verification before extending.

## 5 What works / what is incomplete

**Works (verified by reading code and records):**
- Append-only, balanced, idempotent double-entry journal; one entry per committed run; DB-enforced origin guard; GL mapping and re-downloadable verified journal export.
- Staff payout cycle end to end in sandbox: selection with all exclusion reasons, recalculation on change, SoD approval incl. related-party blocks, signed instructions, status-query-before-resend dispatch, bank-file generation and result-file import, webhook dedupe, exceptions, returned-payment case, holds with independent release, dormant report, period paid/closed gates.
- Sealed bank details with cooling-off, shared-account detection and payee notices; sealed tax ids with audited unmask.
- Withholding computed in the run and re-checked at commit; year-end forms frozen and reconciled to the ledger.
- Portal read of statements, payout state and blockers; self-service bank and tax details.

**Incomplete or absent:**
- Real payout adapters (RazorpayX, Cashfree, bKash, SSLCommerz, bank APIs): none; bank file is a generic CSV, not NEFT/IMPS/BEFTN layout (`MONEY` O-9).
- Mobile-wallet payee accounts (bKash, Nagad): `BankDetails` has no mobile-number scheme (`lib/bank-crypto.ts` union iban|local), so the likely Bangladesh route (`P2-72` section 2) is unsupported.
- Nightly integrity checks, projection table, in-transit ageing alert: absent (section 2.6).
- Postings for breakage and rounding residue: not written (residue must be 0).
- Market-specific bank and tax-id formats: shortcut generic formats (`B4H` shortcuts).
- No payee balance view; no payout request; no per-transaction commission status; no payment collection; no refund execution; no subscription billing; no FX/credit liability (V1 by design).
- Dormant/unclaimed balances: report only.
- Tax: no shipped rules; GST on commission, Form 26Q layout, Bangladesh withholding are open (NEEDS COUNSEL; `MONEY` O-4..O-6, `DOQ` AQ-02/03/12).

## 6 What the new business model can reuse unchanged

| Asset | Path | Reuse for |
|---|---|---|
| Journal, accounts, `ledger_post`, locks, idempotency keys | `m/led/ledger.ts`, 0400, 0404 | Every money event of the new model (sales commissions, reversals, adjustments) as new `event_type`/origin rows via new SQL posting rules; new account types need a CHECK extension in a new migration (0706+) |
| Derived balance reads | `m/led/reads.ts` `payeeBalances`, `led_balance` | Source for the member "Earnings & payouts" view (§5C, §12); needs a portal-realm wrapper with self-scope RLS (pattern: `inPortal`, `portal_self` policies, D-B5-07) |
| Payout batch engine, SoD, signing, dispatch, reconciliation, returns, holds | `m/pay/batches.ts`, `instructions.ts`, `dispatch.ts`, `settlement.ts`, `holds.ts`, `returned-case.ts` | Admin "Wallet & Withdrawals" (§13 "approve withdrawals"); a payout request only needs to feed `candidates()` (section 3.9) |
| `pay_payee_blockers` | 0503 | "Why isn't it paid yet" for members and a withdrawal-eligibility check |
| Bank details (sealed, cooling-off, shared-account) and self-service | `m/pay/bank-details.ts`, `self-service.ts`, `lib/bank-crypto.ts`, `lib/secret-box.ts` | Member payout destination (§12) unchanged |
| Tax profile + withholding + year-end forms | `m/tax`, 0403, 0701 | Withholding on any commission earned under the new offerings once the run produces it; values must come from a counsel-confirmed pack |
| Clawback/receivable/write-off | `led_post_run` netting, `m/led/write-off.ts` | Refunds, cancellations, failed payments, subscription expiry (§7): reverse via clawback lines; "Reversed" status = negative result line with `origin_type 'clawback'` |
| Provider eligibility records, review reminders | `m/pay/providers.ts`, `reminders.ts` | Recording BD/IN payout and payment provider eligibility (`P2-72`) before go-live |
| Approvals / SoD primitives | `m/ten` `approveOrRefuse`, `decideWithSod`, `@nmp/db` `eligibleApprovers` | Withdrawal approval flow |
| GL export | `m/led/exports.ts` | Finance reports (§13 "financial reports, liabilities": payable + receivable + withholding_payable totals are in `/ledger/summary`) |
| Notices | `notify_batch`, `notice job`, DIST notifications | "Payout sent/held" member messages |

## 7 Gaps against the master prompt (§)

| Requirement | Status | Note |
|---|---|---|
| §12 available balance | partial | `payable` exists (staff API only); no member-facing figure; no "payable now" computation outside batch selection (section 3.8) |
| §12 pending commissions | absent | only a calculated-run state; portal shows committed runs only |
| §12 lifetime earnings | absent | derivable from `run_settlement`; no query or UI |
| §12 withdrawal requests | absent | section 3.7; only staff batches |
| §12 transaction/commission/payment history | partial | statements per committed run, instructions masked; no unified per-member ledger feed |
| §12 refund adjustments | partial | clawback lines inside statements and netting; no refund event to commission link until orders carry a per-sale reference |
| §12 withdrawal status | partial | `payout_state` per statement; no per-request status |
| §12 prevent unauthorized wallet modification | exists | append-only, no human posting, DB guards, SoD |
| §12 "wallet" wording | conflicts | word banned (section 8 C-1) |
| §7 commission statuses Pending/Approved/Paid/Reversed/Cancelled | absent | no per-transaction record; run-level states only (audit 06) |
| §7 per-sale commission, recurring subscription commission | absent | ledger would need origin types `sale`, `subscription_cycle` and a per-transaction posting path; today postings happen once per committed period run |
| §4 pay / payment history / failed-payment handling / renewals | absent | no collection (section 3.10) |
| §13 Finance: approve withdrawals | absent | batch approval exists; request approval does not |
| §13 Finance: commission policies, liabilities, financial reports | partial | `/ledger/summary`, receivables ageing, GL export; no revenue/MRR/ARR/refund-rate analytics |
| §13 Analytics: revenue, MRR, ARR, refund rates | absent | not in this area |
| §15 unauthorized withdrawals | partial | cooling-off, step-up, holds, shared-account review exist for bank changes; no controls for a request path yet |
| §15 duplicate transactions | exists | idempotency keys at run, entry, instruction, inbound event |
| §15 artificial subscription activity / recruitment-only commissions | absent here | belongs to guardrails (audit 06) and a future subscription policy |
| §15 Bangladesh law review | open | `DOQ` X-20 / DEC-20: tenants cannot select Bangladesh for multi-level plans; BD-AFF single-level pack "not specified for build" (`MONEY` section 11); NEEDS COUNSEL |
| §16 secure payment integrations | absent | no real adapter; sandbox only |
| §16 server-side validation of financial operations | exists | zod + SQL guards + SoD |
| §16 audit logs | exists | `recordAudit` on every money action |
| §18 Journey 6 finance (generate, request, review, process, records correct) | partial | everything except the request step |
| §18 Journey 2/3/4 payment confirmed, refunds, renewals | absent | no collection, no refund execution |
| Payout rails for BD/IN | absent | `P2-72`: IN bank-file first then RazorpayX/Cashfree Payouts after written eligibility; BD no adapter until AQ-BD-01; bKash corporate disbursement is the candidate |

## 8 Conflicts with existing hard rules

| ID | Master-prompt item | Rule | Resolution proposal (not decided) |
|---|---|---|---|
| C-1 | §12 "Enhance the wallet" | X-03, DEC-03, BR-LED-03, TR-FIN-11, `UI_UX.md` lines 15 and 288, `refused-content.test.ts` | Name the feature "Earnings & payouts"; keep it a view over the ledger (section 3.9). NEEDS COUNSEL because DEC-03 is Provisional (Q-2) |
| C-2 | §12/§13 member "withdrawal request", admin "approve withdrawals" | X-03/X-17 (no held funds); X-23 (preparer is never approver) | Implement as a payout request feeding the existing batch flow; the approval remains `payout.approve` with SoD; PROPOSED DEFAULT (configurable) |
| C-3 | §12 "available balance" implying funds the member can pull on demand | X-03 vocabulary; BR-LED-03 | Label as "owed to you" and show blockers; never "available funds" |
| C-4 | §12 "pending commissions", §5C dashboard | X-01 (no projections), X-02 ("Earnings shown ... only from real payouts"; `DOQ` line 44) | Show only committed amounts and the real in-transit state; calculated uncommitted amounts are a product decision NEEDS COUNSEL. Note `DOQ` X-02 text and PRD-04 BR-HON-02 text differ (BR-HON-02 says link the published disclosure; X-02 says earnings only from real payouts): docs inconsistent, owner to decide |
| C-5 | §7 "pay recurring commission per policy" with per-transaction status | DEC-01/DEC-06/X-13 (commerce is an integration); `led_post_run` posts once per committed period | A per-sale commission needs a new posting rule and likely a decision whether the ledger is still period-batched; X-13 constrains storefront scope, not commissions; flag for the architect |
| C-6 | §4 "pay" step / payment history | X-13, X-16, DEC-13 (no storefront, no customer accounts beyond two public pages), `P2-72` section 3 (platform never holds tenants' money) | Collection must go through the tenant's own provider account (ADR-09), recorded in `provider_config` kind payment; building checkout is a stack change needing a DEC revision |
| C-7 | §15 "no recruitment-only" and "fake sales" safeguards | X-01 recruit leaderboards forbidden; guardrails are indicators only (X-10) | Controls belong in guardrails/plans (audit 06) |
| C-8 | Offset earnings against purchases (implied by §4/§12 if a member buys with earnings) | X-03; no posting rule; X-04 | Do not build by default; NEEDS COUNSEL |
| C-9 | Bangladesh as launch market (`P2-72`; brief mentions BD law) | X-20 / DEC-20: Bangladesh MLM blocked; BD-AFF pack not specified for build | A BD launch requires a single-level affiliate model and counsel answer AQ-BD-01; payout via bKash needs a mobile-account scheme not in `BankDetails` |
| C-10 | §16 "do not remove ... wallet balances" | No wallet balances exist | Nothing to preserve beyond `payee_payable` and history; backward compatibility is the ledger, not a wallet |

## 9 Risks and constraints for extending this area

1. **Licensing is unresolved.** DEC-03 "calculate and instruct" is Provisional pending counsel Q-2/Q-9; payout requests, any collection and any member-initiated cadence need that answer in Bangladesh and India (`MONEY` O-7). NEEDS COUNSEL.
2. **Do not create a balance table.** K-7 says "no balance table that represents stored value". A cached projection (MONEY section 1.3) is allowed only as a rebuildable cache; if added, name and document it as derived.
3. **Ledger writes only via SQL contracts** (`ledger_post`, `led_post_run`). New event types need: CHECK extension (event_type, origin_type, account type) in a new migration >= 0706 (never edit applied ones), `journal_entry_origin_guard` update, `journal_entry_human_approval` rule, and the lock order (ledger before audit). Missing any of these will fail at COMMIT.
4. **Per-sale or per-cycle postings change the throughput model.** `led_post_run` aggregates a period in one entry (S-2: write and flip took 114 s for 100k lines, `MPM` line 31/B4H); per-transaction posting needs its own idempotency key (`sale:<id>`) and a netting rule against the period run; the market ledger lock serialises all writers.
5. **Run-level versus transaction-level states.** Introducing Pending/Approved/Paid/Reversed requires a new record (or derivation from `result_line` + `run.state` + instruction state) without breaking `result_line` immutability and "origins consumed once" (`adjustment_origin`).
6. **Selection pays the full payable.** A payout request that asks for a partial amount contradicts `split()` and the signature (amount is signed) and the `payout_batch_line` one-amount-per-payee design; partial payout needs a new line rule and counsel on minimum/balance carry. PROPOSED DEFAULT: request = "pay what is eligible".
7. **One open batch per market** (`payout_batch_one_open`): per-request batches would serialise on this; a request queue feeding the single open batch is the compatible shape.
8. **SoD and SEC fixes are not re-reviewed** (SEC-B4-1..6). Any new money path (request, instruct, import) must re-run the `b4sec` repros (scratchpad, location UNVERIFIED) and re-test: preparer is never approver, importer is not preparer, related parties blocked.
9. **Portal isolation.** New portal reads/writes must keep T-B5-40 true (every non-portal route refuses a portal session; per-participant tables need `portal_self` RESTRICTIVE policies). A new table such as `payout_request` needs `tenant_id`, FORCE RLS, the isolation seed and the migration test that every tenant table has a policy (`PROJECT_ENGINEERING_CONTEXT.md` multi-tenancy).
10. **Copy rules are enforced by tests.** Static scans refuse "wallet", projection, target, streak, leaderboard words on portal and ledger screens (`features/portal/team-rank.test.tsx` line 160, `overview.test.tsx` line 168, `refused-content.test.ts`); new copy must pass these or the test list is amended with a recorded decision.
11. **Values must not ship.** Minimum payout, cooling-off hours, tax rates, thresholds, commission policies stay settings or pack rows (DEC-14, X-11). Anything this audit calls a default is PROPOSED DEFAULT (configurable) only. The IN-2026.0 values (2 %, 20,000, 20 %) are "Sourced" and need a chartered accountant (FD-05 not engaged).
12. **Provider reality.** Per `P2-72`: Cashfree and Zoho Payments prohibit "multi-level marketing collection fees"; Razorpay/RazorpayX, PayU, Google Pay, SSLCommerz, bKash are silence, not permission; no provider has answered in writing; AQ-01 is a launch blocker. The repo letters to send are in `P2-72` section 4 (RazorpayX, Cashfree Payouts, PayU, bKash corporate). A digital-products model with real product sales may change the provider risk assessment (the screen says explicit restrictions target joining fees): NEEDS COUNSEL and written provider confirmation. Nagad and BEFTN were "Not read".
13. **Bank-file adapter is generic.** It is the only route that needs no provider approval (`P2-72` section 3 India: "Bank-file (NEFT/IMPS) fallback first"); NEFT/IMPS/BEFTN column layouts are not implemented (UNVERIFIED that any bank accepts the current header without a transform).
14. **Closing and tax cascade.** A year of tax forms requires closed periods (`TAX_YEAR_NOT_CLOSED`); more frequent per-sale postings must still attribute to a period (`led_attribution_period`, `journal_entry.period_id`) and respect `period_state_guard` (nothing posts into a closed period; 23514 `period_closed` to 409 `PERIOD_CLOSED`).
15. **Environment.** DB instances are at mixed migration levels (`MPM` line 14); verify with `schema_migration` before building on a database. Do not run tests concurrently on one DB; heavy jobs max 2 (`scripts/heavy.sh`, `MPM` line 95).
