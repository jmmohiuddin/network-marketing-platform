# Audit 12: baseline build/test health and known issues

Audit date 2026-11-30. Branch `claude/great-maxwell-qfh04p`, HEAD `2a64a51`. Read-only on tracked files (`git status` after all runs: only `engineering/transformation/audit/` untracked). Part 1 is read from the registers; Part 2 was RUN in this cloud container and every number in section 4.1 was observed here (logs in the gitignored `var/`: `typecheck.log`, `unit-pure.log`, `db-tests.log`, `api-iam-ord.log`, `full-suite.log`, `rerun-fail.log`).

Evidence convention: `BR` = `engineering/BUG_REGISTER.md`; `MPM` = `engineering/MASTER_PROJECT_MEMORY.md`; `RA` = `engineering/READINESS_ASSESSMENT.md`; `RN` = `engineering/RELEASE_NOTES.md`; `HO-x` = `engineering/increments/x/HANDOFF.md`; `TDR` = `engineering/TECHNICAL_DEBT_REGISTER.md`; `MP §n` = `engineering/transformation/MASTER_PROMPT.md`.

## 1 Purpose and maturity

- Scope of this note: can the existing code be built and tested here, what is the verified green baseline, and which open defects, unreviewed security fixes and debt items touch a transformation built on top (MP §16 "do not break production", §19.14-15 "verify, do not claim completion without testing").
- Maturity of the baseline: HIGH. A fresh clone installs in 4 s, applies 81 migrations to an empty PostgreSQL 16 in 1.4 s and passes 5,598 of 5,603 tests (99.91 %) in 5 min 3 s. The 5 failures are environment-dependent (section 4.2), not logic defects as far as observed. Last recorded run by the project: 257 files, 5,602 passed, 0 failed, 168 s on an M4 laptop (`HO-B-MKT` section 1).
- Not green here: `pnpm typecheck` (`tsc -b`) exits 2 with 6 TS2742 errors, all in test-support files (section 4.1). `tsc -p apps/web --noEmit` passes. CI (`.github/workflows/deploy.yml`, job `check`) runs only typecheck; it does not run any test (section 9).
- Open-item pressure is low in count, high in "unreviewed": 18 register rows still read Open, but most carry a later "Verified fixed" in their own status text; the real backlog is (a) 25+ SEC-* fixes "in tree, not re-reviewed", (b) engine scale target AC-S1-2 not met, (c) two MEDIUM web defects BUG-131/132, (d) stale register text (section 4.4).

## 2 Inventory

### 2.1 Scripts and configs (verified by reading)

| Item | Path | Content |
|---|---|---|
| Root scripts | `package.json` | `test` = `vitest run`; `typecheck` = `tsc -b`; `db:migrate`, `db:reset`, `dev:api`, `dev:web`, `seed`. `packageManager` pnpm@9.15.4; `engines.node >=22` |
| Typecheck graph | `tsconfig.json` | references `packages/db`, `packages/compliance`, `packages/engine`, `apps/api` only. `apps/web` is NOT in it (separate `tsc -p apps/web --noEmit`, run by CI `check` step) |
| Compiler base | `tsconfig.base.json` | strict, `noUncheckedIndexedAccess`, `composite`, `declaration: true` (the setting behind TS2742) |
| Root vitest | `vitest.config.ts` | include `packages/*/test`, `packages/*/src`, `apps/api/src`, `apps/api/test`, `apps/web/src`; `pool: forks`, `singleFork`, `fileParallelism: false`, `testTimeout 30000`; env `DATABASE_URL=postgres://nmp_app:nmp_app_local@127.0.0.1:5432/$NMP_TEST_DB`, `MIGRATE_DATABASE_URL=postgres://127.0.0.1:5432/$NMP_TEST_DB` (no user part); `NMP_TEST_DB` must match `nmp_test` or `nmp_test_1..6` (throws otherwise) |
| Harness vitest | `testing/vitest.config.ts` | `testing/visual/fidelity.test.ts` only (9 tests); run with `--config testing/vitest.config.ts` |
| Spike vitest | `packages/spike/vitest.ledger.config.ts` | `*.int.ts`, disposable DB `nmp_spike`; not part of the baseline |
| Web tests | `apps/web/src/**/*.test.{ts,tsx}` | jsdom only for files starting `// @vitest-environment jsdom` (root config comment) |
| Heavy-job limiter | `scripts/heavy.sh` | two `mkdir` locks in `var/heavy-{1,2}.lock`, loops with `sleep 5`; wraps any command |
| Web build lock | `scripts/next-build.sh` | one `next build` at a time (`pnpm --filter @nmp/web build`); NOT run in this audit |
| DB runner | `packages/db/src/migrate.ts` | forward-only, `sha256` checksum per file in `schema_migration`, refuses changed checksum, advisory lock 4117001, `--reset` only on `^nmp_` DBs |
| DB test helper | `packages/db/src/testing.ts` | `resetTestDb` = migrate once per process then TRUNCATE all tables; refuses DB names outside `^nmp_(test(_[1-6])?\|e2e)$` |
| DB bootstrap | `deploy/db-init.sh` | creates `nmp_app LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD :pw` before migration 0001 (0001 refuses a privileged `nmp_app`) |
| Env template | `.env.example` | `DATABASE_URL` (nmp_app), `MIGRATE_DATABASE_URL` (owner), `REDIS_URL`, `SECRET_ENCRYPTION_KEY`, `COOKIE_SECURE`, ports 4000/3100 |
| CI | `.github/workflows/deploy.yml` | only workflow: `check` (Node 26, `pnpm install --frozen-lockfile`, `pnpm -s typecheck && pnpm exec tsc -p apps/web --noEmit`) then image build and SSH deploy on push to `main` |

### 2.2 Test file counts (`find ... -name '*.test.ts*'`)

| Area | Files | Notes |
|---|---|---|
| `packages/db/test` | 17 | RLS/policy coverage, immutability, migrations (apply-from-empty + idempotent), bmkt-guards |
| `packages/engine` | 17 | pure; includes `run/incremental.test.ts` (37 s, 4 x 50k-position shape runs) |
| `packages/compliance` | 4 | golden R1-R5 (53 tests), static, ts31 |
| `packages/spike` | 3 | picked up by root config (`packages/*/test`); disposable spike |
| `apps/api` | 129 | module tests under `src/modules/*`, plus `test/{app,boundaries,role-matrix,isolation/isolation}.test.ts` |
| `apps/web` | 87 | jsdom component/feature tests |
| `testing/visual` | 1 | harness self tests |
| Total in root run | 257 | matches the project record (257 files) |

Modules with API tests (`apps/api/src/modules`): aud, cas, comp, cpl, crm, dist, gen, iam, imp, int, led, mig, ops, ord, par, pay, pln, prv, rpt, support, tax, ten.

## 3 How it works: reproducing the baseline (real flow, as executed)

1. `pnpm install --frozen-lockfile`: 367 packages added, 3.9 s wall (cold store: network via the agent proxy worked for the npm registry).
2. `pnpm typecheck`: `tsc -b`, 13.4 s, exit 2, 6 errors TS2742 (section 4.1).
3. Pure unit suites: `pnpm exec vitest run packages/engine packages/compliance`: 21 files, 463 tests, all pass, 38.5 s wall (no DB needed).
4. Start PostgreSQL: `pg_lsclusters` showed `16 main 5432 down` (Debian packaging, data dir `/var/lib/postgresql/16/main`). `pg_ctlcluster 16 main start` brought it online in 2.2 s. No `initdb` into `var/` was needed.
5. Roles and databases (cluster superuser is `postgres`; the shell user is `root`, and the test URLs have no user part, so a role equal to the OS user is required):
   - `su postgres -c "psql -c \"CREATE ROLE root SUPERUSER LOGIN PASSWORD 'rootlocal'\""`
   - `su postgres -c "psql -c \"CREATE ROLE nmp_app LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD 'nmp_app_local'\""` (same attributes as `deploy/db-init.sh`; password from `vitest.config.ts`)
   - `CREATE DATABASE nmp_test OWNER root` (also `nmp_dev`, `nmp_test_1`). Extensions ltree, btree_gist, citext, pgcrypto, pg_trgm exist in the Debian contrib package and are created by the migrations themselves.
6. Environment: `export PGUSER=root PGPASSWORD=rootlocal`. Both are needed: `pg` takes the user from `$USER`, which is unset in this container ("no PostgreSQL user name specified in startup packet"), and TCP to 127.0.0.1 uses scram, so a password is required.
7. Migrate a dev DB with the repo tooling: `MIGRATE_DATABASE_URL=postgres://127.0.0.1:5432/nmp_dev pnpm --filter @nmp/db migrate` (equals `pnpm db:migrate`): 81 files applied, `schema_migration` = 81 rows, max version 0705, 1.4 s. `nmp_test` needs no manual migrate: `resetTestDb` migrates it.
8. DB package tests: `scripts/heavy.sh pnpm exec vitest run packages/db`: 17 files, 342 tests pass, 28.9 s (matches the recorded 342).
9. One API module pair: `scripts/heavy.sh pnpm exec vitest run apps/api/src/modules/iam apps/api/src/modules/ord`: 17 files, 229 tests pass, 18.3 s wall.
10. Full suite: `scripts/heavy.sh pnpm exec vitest run` (DB `nmp_test`): 5 min 3 s, section 4.1.
11. Harness: `pnpm exec vitest run --config testing/vitest.config.ts`: 9 pass, 1.3 s.

## 4 Test coverage and known open bugs

### 4.1 Observed results (this container, 2026-11-30)

Machine: Linux 6.18 (Firecracker-style VM), 4 vCPU, 16 GB RAM, 0 swap, 59 GB free disk, Node v22.23.5 (project docs and CI say Node 26; `engines` says >=22), pnpm 9.15.4, PostgreSQL 16 (Debian), locales available `C`, `C.utf8`, `POSIX` only. DB cluster collation `C.UTF-8`.

| Step | Command | Result | Wall |
|---|---|---|---|
| Install | `pnpm install --frozen-lockfile` | OK, +367 pkgs | 3.9 s |
| Typecheck | `pnpm typecheck` (`tsc -b`) | FAIL exit 2, 6 x TS2742 | 13.4 s |
| Web typecheck | `pnpm exec tsc -p apps/web --noEmit` | OK exit 0 | not timed (< 1 min) |
| Engine + compliance | `vitest run packages/engine packages/compliance` | 21 files / 463 tests pass | 38.5 s |
| Migrate nmp_dev | `pnpm --filter @nmp/db migrate` | 81 applied, head 0705 | 1.4 s |
| packages/db | `vitest run packages/db` | 17 files / 342 pass | 28.9 s |
| api iam + ord | `vitest run apps/api/src/modules/iam .../ord` | 17 files / 229 pass | 18.3 s |
| FULL suite | `vitest run` (nmp_test) | 257 files: 253 pass, 4 fail; 5,603 tests: 5,598 pass, 5 fail, 0 skipped | 5 min 3 s (tests 272 s) |
| Re-run of the 4 failing files | `vitest run <4 files>` | same 5 fail (deterministic) | ~10 s |
| Harness | `vitest run --config testing/vitest.config.ts` | 9 pass | 1.3 s |

NOT run: `next build` (`scripts/next-build.sh`), Playwright/browser workflows (W-B*-n, need `seed:e2e`, api on 4000, web on 3100, Chromium), `pnpm seed`, spike suites, `statement-budget.mjs`, Docker image build, deploy scripts. No pass is claimed for any of them.

TS2742 errors (all `The inferred type of 'X' cannot be named without a reference to '.pnpm/light-my-request@6.8.0/node_modules/light-my-request'`):
- `apps/api/src/modules/cpl/test-fixtures.ts` lines 154, 158, 162 (`requestSnapshot`, `getSnapshot`, `getRows`)
- `apps/api/src/modules/mig/test-support.ts:152` (`putCsv`), `apps/api/src/modules/ord/test-support.ts:104` (`asKey`), `apps/api/src/modules/pln/test-support.ts:217` (`putRule`)
- Tried and did NOT clear it: `public-hoist-pattern=light-my-request`, `node-linker=hoisted`, `tsc -b --force`. (Layout restored to default afterwards; `node_modules` is gitignored, no tracked file changed.) Root cause not established: the project records `typecheck clean` at B-MKT, so a Node 22 vs 26 or `@types/node` resolution difference is a hypothesis, UNVERIFIED. Effect: the CI `check` job would fail if this reproduces on Node 26; the fix is an explicit return type annotation in 4 test-support files (not applied: read-only audit).

### 4.2 The 5 failing tests (all outside production code paths)

| Test | Symptom | Likely cause |
|---|---|---|
| `apps/api/src/seed.test.ts:45` "creates two independent vendor operators..." | expected `operator@vendor.example` before `operator2@vendor.example`, got the reverse | `ORDER BY email` is collation dependent: in `C`/`C.UTF-8` '2' (0x32) sorts before '@' (0x40); the project machine used a locale that ignores punctuation. Only `C`/`C.utf8` exist here. Confirmed by reading the query (`seed.test.ts:28`); a DB created with `en_US.UTF-8` was not available to test |
| `apps/web/src/features/tax/tax.test.tsx:184` and `:209` | `saveFile` spy called with a Node `Blob`, `expect.any(Blob)` does not match | jsdom `Blob` vs Node global `Blob` mismatch; Node 22.23.5 here vs Node 26 documented. Cause UNVERIFIED (Node 26 not available to compare) |
| `apps/web/src/features/views/views.test.tsx:194` | same `expect.any(Blob)` pattern | same |
| `apps/web/src/features/integrations/exports-tab.test.tsx:95` | same | same |

Documented flakes (not seen in this run): `gen/cases.test.ts` "position reference P-R is taken" and `gen/positions.test.ts` "reinstating a terminated position" pass alone, may fail under full load (`HO-B-MKT` section 1, backend memory). B1 role-matrix `beforeAll` timeout under load (`MPM` B1).

### 4.3 Environment obstacles recorded

| Obstacle | Detail | Workaround used |
|---|---|---|
| PostgreSQL down | cluster `16 main` installed but stopped | `pg_ctlcluster 16 main start` |
| No `root` DB role, no `nmp_app` | fresh cluster | created as in section 3 step 5 |
| `$USER` unset | `pg` fails with "no PostgreSQL user name specified" | `PGUSER=root` |
| scram on 127.0.0.1 | URLs carry no password for the owner connection | `PGPASSWORD`; pg_hba untouched |
| Redis | `redis-server` binary installed, not running (`redis-cli ping`: refused). Not an obstacle: only a comment mentions Redis (`apps/api/src/lib/web-security.ts:43`, in-memory rate counters); no `REDIS` reference in any `.ts` under `apps`/`packages` | none needed |
| Docker | binary present, daemon absent (`failed to connect to the docker API at unix:///var/run/docker.sock`); also hung on the original laptop (`MPM` Machine) | none needed for tests; Dockerfile/compose not exercisable here |
| Outbound proxy | `HTTPS_PROXY=http://127.0.0.1:33369`, CA `/root/.ccr/ca-bundle.crt`; npm registry reachable. Hosts not on the allow-list return 403 (several MCP plugins failed this way). Visual reference renders need the Tailwind CDN and Google Fonts (`testing/visual/README.md` section 1): not tried, likely blocked | n/a |
| Locale | only `C`/`C.utf8` | accepted; 1 collation-dependent test fails |
| Node | 22.23.5, docs/CI say 26 | not changed; 4 Blob tests + possibly TS2742 |
| Heavy-job rule | max 2 concurrent (`scripts/heavy.sh`); one job at a time was used | n/a |
| Hooks/pkill rule | `MPM` Machine: never `pkill -f`; use pid files in `var/` | followed (no servers started) |

### 4.4 Part 1: open items that affect building on top (from the registers)

Register hygiene first: `BR` has 184 table rows (113 Fixed, 36 Verified, 18 still start with "Open", rest partial/accepted). Several "Open" rows end with "Verified fixed in browser B1 round 1" (BUG-025..030, 045..048, 023): these are CLOSED despite the leading word. BUG-131 and BUG-142 are marked fixed in `HO-B-MKT` section 7 (code, not browser-checked) but `BR` rows 169/180 still read open. `TDR` has only 4 rows (TD-01..TD-04) and is stale: it lists "no CI pipeline yet" (TD-04) although `deploy.yml` exists; real debt is tracked in the HANDOFF files and `BR`.

#### 4.4.1 Open defects (status as of the last register edits, 2026-11-20)

| ID | Sev | Area | State | Impact on transformation |
|---|---|---|---|---|
| BUG-131 | MEDIUM | web SC-02: analyst sees no "Withheld" KPI (`features/periods/review-page.tsx:87` gated on `can('tax.read')`) | Code fix by orchestrator per `HO-B-MKT` section 7 ("not browser-checked"); `BR` still open | Low. Touches run review UI, which the new commission screens will extend |
| BUG-132 | MEDIUM | web portal statement page 179.3 KB (script) / 185.7 KB (CDP) > 150 KB budget (AC-34.1/TS-30); framework + CSS floor about 149 KB | Open, owner decision pending (amend budget or drop client JS on the statement route) | HIGH relevance: MP §14 mobile-first and low-bandwidth members; any new portal page inherits the same floor |
| BUG-128 | LOW | governance checklist date in UTC ISO | `HO-B-MKT` says fixed in B-MKT (`earliest_effective_on`); `BR` row says Open | stale register row |
| BUG-129 | LOW | `plan.activation_notice_days` cannot be unset | `HO-B-MKT` says fixed (clearable setting); `BR` row says Open | stale register row |
| BUG-139 | LOW | grievance CSV prints internal state words | open (CSV only) | none |
| BUG-141 | LOW | duplicate `bank_detail.changed` mail when request contact equals portal e-mail; German "von keinem" | open | notifications reused by wallet/withdrawal flows (MP §12) |
| BUG-142 | LOW | German `tax_form.available` mail says "Bescheinigung" | fixed 2026-11-20 per `HO-B-MKT` section 7; `BR` open | none |
| BUG-138 (API step text) | LOW | portal German wording, API step texts | web verified, API part open | portal wording |
| BUG-093 | LOW | stale copy in genealogy effect preview / SC-02 "What changed" | web part open | cosmetic |
| BUG-095/096/097/098 | LOW | SC-32/SC-42/SC-01 display defects | fixed in code (B4), not re-checked in the browser | cosmetic |
| BUG-090/092 | LOW | engine plain-language prints raw minor units / "known at <us>" | web verified fixed; engine text open | engine explanation text reused for member commission breakdown (MP §7 "transparent breakdown") |
| BUG-112 | LOW | portal dates use UTC day instead of market day (API part) | API part still reproduces per `BR`; `HO-B6` says fixed in code, not browser-checked | member-facing dates |
| BUG-119 | LOW | portal text shows engine wording (API part) | open per `BR` | member-facing wording |
| BUG-081/082/083, BUG-060 | LOW | web copy | fixed with regression tests, browser re-check not executed | none |
| OPEN-ENG-01 | MEDIUM | engine: banked points, `limit.max_per_order`, readable carry | partly resolved in engine 0.2.0 (E-ADR-41..45); rest deferred, needs product semantics | relevant to "performance bonuses / campaign incentives" (MP §7) |
| OI-1 (B3) | MEDIUM | restatement origin carried by two runs: second commit hits 23514 at COMMIT -> HTTP 500, needs 409 gate | listed in `HO-B3` section 4; no later closure found: UNVERIFIED whether fixed | refund/reversal path for commission reversal (MP §7) |
| SEC-B3-7, SEC-BM-5, SEC-BM-6 | LOW | accepted risks with reasons (GET sets review gate; forwarded XFF; payee-declared tax profile) | accepted, not changed | keep when adding routes |

#### 4.4.2 Security findings: fix in tree, NOT re-reviewed (SEC re-review backlog, TK-B6-20 / TK-B5-14)

All rows below are in `BR` with status text "Fixed in tree ... not re-reviewed" (quoted from the status column). `HO-B-MKT` section 4: "TK-B6-20 re-review of SEC-B6/B5/B4/B2 was not done". No re-review is recorded after 2026-11-20.

| IDs | Sev | Topic | Re-review state |
|---|---|---|---|
| SEC-B2-1..5 | MEDIUM x3, LOW x2 | identity-signal oracle, key scope minting, pending-position attribution, case edit, error codes | fixed (B2 round 3); repro re-run never reported; SEC-B2-1 and -5 fixed only in part |
| SEC-B3-3..6, -8 | LOW | golden input exposure, evaluate outside draft, simulation scope union, audit values, unreversed refund event | not re-reviewed |
| SEC-B3-1, -2 | HIGH, MEDIUM | late clawback under-computation; override SoD | VERIFIED fixed 2026-11-19 (B4 security review) |
| SEC-B4-1 | HIGH | double pay via result-file import | in tree, not re-reviewed (money path: relevant to withdrawals) |
| SEC-B4-2 | MEDIUM | write-off/batch approver relatedness | fixed in part; write-off opener not blocked (open) |
| SEC-B4-3..7 | MEDIUM, LOW | hold release SoD (0412), holds read scope, shared-account count, webhook signature, threshold splitting | in tree, not re-reviewed |
| SEC-B5-1 | HIGH | portal e-mail-code session could enrol its own TOTP | in tree, not re-reviewed, not browser-checked |
| SEC-B5-2..6 | MEDIUM, LOW | contact_match verification, privacy approver exclusion, erasure notice params, code cooldown, pending bank review | same |
| SEC-B6-1 | HIGH | cutover period not tied to migration | in tree, not re-reviewed; browser-verified 2026-11-20 (W-B-MKT-0) |
| SEC-B6-3 | LOW | opening rows exposed display names | same as -1 |
| SEC-B6-2, -4..-7 | MEDIUM, LOW | filing content hash, dashboard scope, erasure vs export, source-values scope, export storage key | in tree, not re-reviewed, not browser-checked |
| SEC-BM-1 | HIGH | one Support agent recorded and invited own address | fixed after QA round 3, tests only, not re-reviewed or browser-checked |
| SEC-BM-2, -3, -4 | MEDIUM, MEDIUM, LOW | grievance approver exclusion; cumulative withholding prior gross; ledger tenant join | same; -3 fixed in part (reverse commit order across calendars remains a shortcut) |
| SEC-BM-7 | MEDIUM | invitation refused to the enrolling actor | fixed 2026-11-20 (commit `b098789`), test `participants.test.ts`, not browser-checked |

Count: 5 HIGH items unreviewed (SEC-B4-1, SEC-B5-1, SEC-B6-1, SEC-BM-1 plus SEC-B6-1 browser-only) and about 20 MEDIUM/LOW. These sit on exactly the paths the transformation will touch: payouts (withdrawals), portal sign-in/TOTP, participant contact data, withholding.

#### 4.4.3 Engineering and infrastructure debt

| Item | Source | State | Impact |
|---|---|---|---|
| AC-S1-2: 2M positions per run not met | `HO-B-MKT` s1/s4, `HO-B6` s4, `MPM` | 1M at 4 GB heap, 1.5M at 7 GB; 2M OOM in every shape; COMP end to end and simulations at 1M not measured; E-ADR-35 not revised (TK-B6-14). Memory limit (the "AC-S1-2 memory limit") is a per-run engine-in-memory design limit (~16 KB/position historically) | Network-marketing tenants in the target market are likely far below 1M; the limit matters for large tenants and for per-sale (not per-period) recalculation if the new model changes run granularity. NEEDS PRODUCT confirmation of expected tenant size |
| Migration checksum drift on dev DBs | `HO-B6` s4 (TK-B6-15), `HO-B-MKT` s4/s7 | 0600/0604/0606 and 0701/0702 were edited in place after being applied locally; `migrate` refuses (checksum) on such DBs, reset needed. B-MKT handoff: nmp_dev, nmp_e2e rebuilt; nmp_test reset to 0705; nmp_test_1/2/4 at 0703/0704 | NOT reproducible in this container (fresh DB: all 81 apply, idempotent re-run is a passing test). Real risk is any existing laptop/staging DB; policy gap: in-place edits to unshipped migrations are accepted practice here (`MPM` B-MKT "0701/0702 edited in place before shipping") and must stop once any shared DB exists (MP §16 "safe migrations and backups") |
| Staging deploy prerequisites TK-B5-19 | `HO-B5`, `HO-B-MKT` s7 | closed by orchestrator 2026-11-20 (staging has no cases to drain) | none |
| No CI test job, no OpenTelemetry | `TDR` TD-04, `deploy.yml` | typecheck-only gate; 5,603 tests never run in CI | highest process risk for a large transformation: regressions in financial paths would reach `main`/VPS undetected |
| TD-01 in-app identity instead of OIDC IdP | `TDR`, E-ADR-02 | accepted, "before production" | security ownership; customer-facing accounts (MP §4) would add a fourth realm on this stack |
| TD-02 audit schema not separate DB; TD-03 local-disk FileStore | `TDR`, E-ADR-05/13 | accepted until hosted cell | not multi-node: sales materials/uploads (MP §11) need an object store |
| Missing order indexes TK-B6-18 | `HO-B6` | closed in B-MKT ("TK-B6-18 indexes") | order volume grows with product sales |
| PLAN amendments TK-B6-19, D-B6-18 product confirmation | `HO-B6`, `HO-B-MKT` | amendments closed; product confirmation of reduced FR-MIG-001 scope still open | relevant to MP §2 backward compatibility only for history import |
| Shortcuts with comments | `HO-B4/B5/B6/B-MKT` | dashboards computed on read (until p95 > 300 ms); balances summed per request (projection when > 300 ms p95); in-memory rate counters (single node) | scale limits when product sales add many small transactions |
| Not exercised in browser | `HO-B*` lists | cron full export, `period.closed` webhook, grievance escalation cron, VoiceOver pass (TS-54), SEC-BM fixes, W-B-MKT-0 rest | browser E2E is not reproducible in this container without more setup |
| IN market pack (C-9), IN-2026.0 rows | `HO-B-MKT` s5 | to decide; must not ship until counsel confirmed | not relevant to Bangladesh path, which has no pack in repo (UNVERIFIED: grep found no BD pack) |
| TS-28 replay-after-erasure automated test | `HO-B5` | later closed? B6 `T-B6-15` replays erasure export statements inline (TK-B6-21) | none |

## 5 What works / what is incomplete

Works (observed here): clean install with frozen lockfile; typecheck of `packages/db`, `compliance`, `engine` and `apps/web`; migrations from empty to 0705 with idempotent re-run; RLS, immutability and policy-coverage DB tests (342); pure engine and R1-R5 golden tests (463); IAM and orders API modules including cross-tenant denial; role-matrix and isolation suites (inside the full run, passing); 5,598 of 5,603 tests overall.

Incomplete or broken here: `tsc -b` (6 TS2742, test-support files only); 5 environment-dependent tests; `next build` and browser flows not run; the CI pipeline checks types only; the engine ceiling (1M/1.5M positions); 20+ security fixes with no independent re-review; statement page over its 150 KB budget; some register rows contradict the handoffs.

## 6 What the new business model can reuse unchanged

- The whole test harness: `vitest.config.ts` conventions (per-slot test DBs, singleFork), `packages/db/src/testing.ts`, `scripts/heavy.sh`, the generated isolation suite (`apps/api/test/isolation/{cases,route-registry,seed}.ts`) and role-matrix probe (`apps/api/test/role-matrix.test.ts`), which fail when a new route lacks a probe or isolation case (`HO-B-MKT` section 3 "New routes"). New marketplace/CRM/wallet routes get regression cover by being forced to register there.
- Migration discipline: forward-only runner with checksums, next free number 0706 (`HO-B-MKT` s1); policy test that every `tenant_id` table has RLS (`packages/db/test/migrations.test.ts`).
- Golden/determinism tests for money paths (engine hashes byte-identical, PLAN section 6 money values) to prove that commission changes do not alter historical results (MP §2, §16 backward compatibility).
- The reproduction recipe in section 8 as the CI/test-environment definition for cloud sessions.

## 7 Gaps against the master prompt (cite section)

| MP § | Requirement | Status | Note |
|---|---|---|---|
| §16 automated tests | "automated tests", "do not break production" | partial | strong suite, but not run by CI (`deploy.yml` job `check` = typecheck only); no coverage report configured (`coverage/` only in `.gitignore`; 80 % target in `PROJECT_ENGINEERING_CONTEXT.md` unmeasured: UNVERIFIED) |
| §16 safe migrations and backups | backups before structural changes | partial | no backup/restore script found in `deploy/` listing (`bootstrap.sh`, `db-init.sh`, `deploy.sh`, README): UNVERIFIED whether `deploy.sh` snapshots the DB |
| §18 real human-like workflows | browser journeys 1-6 | absent for new model | existing browser workflows W-B*-n exist for compliance/payout/portal flows (`testing/UI_TESTING_REPORT.md`, 1,017 lines) but need Playwright MCP, seeded `nmp_e2e` and a running api+web; none for marketplace, subscriptions, CRM pipeline |
| §18 performance, mobile, unauthorized access | listed test types | partial | unauthorized access is strongly covered (isolation 2,534 cases, role matrix); mobile budget failing (BUG-132); load numbers exist only for engine/ledger (`increments/S/SPIKE_REPORT.md`), not for product purchase flows |
| §15 / §16 fraud and no duplicate processing | self-referral, duplicate transactions | partial | idempotency keys and SoD exist for payouts; unreviewed SEC-B4-1 (double pay) touches this directly |
| §19.14-15 verify, no unverified completion claims | process | conflicts with record keeping | `BR`/`TDR` text lags the handoffs (BUG-128/129/131/142; TD-04) |

## 8 Exact command sequence to reproduce the baseline in a cloud container

Can the FULL suite run here? YES for everything Vitest runs (257 files, 5,603 tests, 5 min on 4 vCPU/16 GB, no Redis, no Docker, no external network needed after install). Result: 5,598 pass, 5 fail (collation and Blob-environment), so a literally all-green run is NOT achieved here without a locale with punctuation-insensitive collation and (hypothesis) Node 26. `tsc -b` is not green. Browser E2E and `next build` were not attempted.

```
cd /home/user/network-marketing-platform
pnpm install --frozen-lockfile
pg_ctlcluster 16 main start
su postgres -c "psql -v ON_ERROR_STOP=1 \
  -c \"CREATE ROLE root SUPERUSER LOGIN PASSWORD 'rootlocal'\" \
  -c \"CREATE ROLE nmp_app LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD 'nmp_app_local'\" \
  -c \"CREATE DATABASE nmp_test OWNER root\" -c \"CREATE DATABASE nmp_dev OWNER root\""
export PGUSER=root PGPASSWORD=rootlocal
MIGRATE_DATABASE_URL=postgres://127.0.0.1:5432/nmp_dev pnpm db:migrate     # optional: nmp_test self-migrates
pnpm exec tsc -p apps/web --noEmit                                         # green
pnpm exec vitest run packages/engine packages/compliance                   # 463 pass, no DB
pnpm exec vitest run packages/db                                           # 342 pass
pnpm exec vitest run apps/api/src/modules/iam apps/api/src/modules/ord     # 229 pass
scripts/heavy.sh pnpm exec vitest run                                      # 5,598 pass / 5 fail, ~5 min
pnpm typecheck                                                             # 6 x TS2742 (red)
```

Notes: a second DB slot for parallel agents is `NMP_TEST_DB=nmp_test_1` (create it first); never run two suites against the same DB (singleFork, TRUNCATE). Use `scripts/heavy.sh` to respect the max-2-heavy-jobs rule. Do not use `pkill -f`. To turn the 5 failures green without touching tests: create the cluster/DB with an `en_US.UTF-8` locale (needs `locales` package: not installed here) and run Node 26 (not tested). Proposed fixes in code (not applied): add `ORDER BY email COLLATE "C"`-independent expectations in `seed.test.ts`; replace `expect.any(Blob)` with a duck-typed matcher; annotate the 6 inferred types.

## 9 Conflicts with existing hard rules (X-01..X-24, BR-*, DEC-*, E-ADR-*)

This area does not add behaviour, so the conflicts are about the test baseline versus the transformation brief:

| Rule | Source | Conflict |
|---|---|---|
| X-03 no wallets/stored value; "earnings balance owed by the tenant" derived from ledger | `context/DECISIONS_AND_OPEN_QUESTIONS.md:45` (DEC-03) | MP §5C/§12 asks for "available balance", "wallet". Test suites (ledger, payouts) assert the derived-balance model; a stored wallet would invalidate them. Needs founder/counsel decision (NEEDS COUNSEL for stored-value rules) |
| X-13 / X-16 no storefront, no customer accounts, only two public pages | lines 55, 58 | MP §4 marketplace and customer purchase flow; no tests or baseline exist for them. Any new realm must also pass the isolation and role-matrix coverage tests |
| X-01 / BR-HON-01 no recruit leaderboards or income projections | line 43 | MP §9 "team performance", "network growth" must be built as read-only actual figures; web tests (TS-53 scan statements) enforce wording |
| X-11 / DEC-14 no hard-coded rates or thresholds; tests use labelled fixtures | line 53 | MP §7 "sensible configurable defaults": defaults must be rows in settings/packs, never code constants (a static test enforces this in engine/compliance: `static.test.ts`) |
| X-17 no recruiting tools | line 59 | MP §15 requires recruitment-only structures to be prevented: aligned, not conflicting |
| E-ADR-02/05/13, TD-01..03 | `TDR`, ADL | accepted debt; customer-facing realm and uploaded sales assets raise their cost |
| In-place migration edits | practice in `MPM` B-MKT | conflicts with MP §16 "safe migrations" once real members exist; freeze rule needed (PROPOSED DEFAULT (configurable): no edits to any migration applied outside a throwaway DB) |

## 10 Risks and constraints for extending this area

1. Baseline drift: with CI running no tests, a transformation of this size can break the 5,603-test baseline unnoticed. PROPOSED DEFAULT (configurable): add a CI job that starts Postgres, creates the roles in section 3 step 5 and runs `vitest run`; fix the 6 TS2742 and 5 environment tests first so the job is green on day one.
2. Node/locale parity: pin the Node major used by CI (26) in local and cloud environments; the Blob and collation failures show test code depends on both. UNVERIFIED which of them causes the Blob failures.
3. Unreviewed security fixes sit under payouts, portal auth and contact data, which MP §12 wallet/withdrawal and MP §5 registration will modify. Schedule the TK-B6-20 re-review before building on those modules; each SEC row has a repro in `BR`.
4. Engine scale: if recurring-subscription commissions (MP §7) are computed per period over all positions the 1M ceiling is the design limit; if per-sale, a different calculation granularity is needed (architectural decision, open).
5. Migration numbering: next free is 0706; V1 range is 0800-0899 (`MPM` "How increments are built"). New offerings/subscriptions tables need their own range and must pass the RLS-coverage test.
6. Browser verification is a manual, MCP-driven process outside this container's baseline; MP §18 requires it for the new journeys, so budget for building a repeatable Playwright run (the dependency `@playwright/test 1.62.1` is installed; Chromium availability here UNVERIFIED).
7. Do not trust single-source status words: use `HO-B-MKT` section 7 plus `git log` over `BR` leading words. Update `BR` (BUG-128/129/131/142) and `TDR` before using them as gates.
8. Container state left behind (outside the repo): PostgreSQL 16 cluster running with roles `root`, `nmp_app` and databases `nmp_test`, `nmp_dev`, `nmp_test_1`; gitignored `node_modules/`, `var/`, `*/dist/`.
