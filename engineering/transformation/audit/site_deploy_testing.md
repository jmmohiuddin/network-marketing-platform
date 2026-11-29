# Audit: marketing sites, deployment, CI and test/run readiness

Auditor scope: `site/`, `deploy/`, `Dockerfile`, `docker-compose.yml`, `.github/workflows`, `.env.example`, `testing/`, `vitest.config.ts`, `scripts/`. Date of audit 2026-11-29, branch `claude/peaceful-hypatia-af094c` (git HEAD b2931ad). No source was changed; `pnpm install`, DB and test runs were done in a COPY under the session scratchpad. Container-side changes made for the run (outside the repo): started the system PostgreSQL 16 cluster, created roles `root` (superuser) and `nmp_app`, databases `nmp_dev`, `nmp_test`, `nmp_test_1`.

Legend: `path:line - fact`. UNVERIFIED = not confirmed by reading or running. COUNSEL-REQUIRED = legal point that needs counsel, not asserted here.

---

## 1. Headline findings

| # | Finding | Severity for the transformation |
|---|---|---|
| 1 | The public partner site (network.phoyev.com) is a static Stitch export with NO connection to the platform: no join/registration into the app, no referral-code capture, no catalogue backed by data. Leads are appended to a JSONL file only. | High (J1 cannot start at the site) |
| 2 | The partner site publishes a full multi-level plan (25-40% direct, L1-L3 overrides 5-10%/5%/3%, 1-3% global pools, 5 ranks, volume thresholds, a $2,188.25 illustrative breakdown, an earnings estimator, named testimonials, "$22M+ commissions paid", "40K+ partners", "110+ countries"). The platform contains none of these values and its own register forbids several (X-01, X-02, X-20, DEC-11/DEC-05). | High (claims exceed the product; legal exposure; CONFLICT) |
| 3 | The site lists a 12-item digital catalogue with prices and partner payouts (SaaS monthly, DFY service retainers/bounties, websites, 3 courses). This is the nearest existing artefact to the new Digital Product and Services model, but it is HTML only: no table, API or admin screen holds it. | Reusable as seed content (after verification) |
| 4 | CI (`deploy.yml`) runs typecheck only, never the 257-file vitest suite, never the `site/leads` node test. On a clean install `pnpm -s typecheck` reported 6 TS2742 errors in this container (see 5.4); web typecheck is clean. | Medium |
| 5 | Deploy runs `migrate` on the live DB with no backup step; rollback restores the previous image only, not the schema; `deploy/README.md` itself says "no backups of the pgdata volume yet". Migrations are checksum-locked and forward-only. | High for "safe migrations with backups" and "do not remove members/wallet/ledger" |
| 6 | The runtime IS runnable here: PostgreSQL 16 binaries exist, `pnpm install --frozen-lockfile` works (4.7 s), migrations 0001..0705 apply (81 files), API starts and `/v1/me` returns 401. Redis is installed but is NOT required (no code uses it). Full suite: 5501 pass / 18 fail in 481 s; 13 of the 18 are my copy missing fixtures (fixed, pass), 1 is a DB collation issue (fixed with ICU DB, passes), 4 web tests fail on Node 22 (cause UNVERIFIED). | Info |

---

## 2. What the public sites claim, and whether the platform backs it

### 2.1 Site inventory (all static HTML; Tailwind CDN + Google Fonts)
| Site | Pages | Evidence |
|---|---|---|
| phoyev.com (agency, DFY marketing) | index, about, case-studies, contact, full-funnel-engine, pricing, proven-results | `site/phoyev.com/*/index.html`; root `site/phoyev.com/index.html` (1000 lines) |
| network.phoyev.com (partner network) | index, partner-plan, digital-products, academy, success-stories, faq, join | `site/network.phoyev.com/*/index.html` |
| Lead capture | `site/leads/server.mjs`, `assets/lead.js` (identical copies in both site dirs, verified by diff) | `site/*/assets/lead.js:1-54` |

Git history: 2c77872 landing pages -> 2e049d0 agency pages + lead capture -> ff0eb74 partner pages -> 8a55d7d "network pages are free to join; remove fees, tiers, refunds and unverifiable claims" -> b2931ad "remove invented authority, scarcity and guarantee claims from the agency site". The clean-up commit for the NETWORK site (8a55d7d) removed fees/tiers/refunds but the items below remain.

### 2.2 Claims on network.phoyev.com vs platform
| Claim (path:line) | Platform reality | Verdict |
|---|---|---|
| Direct retail commission "25% - 40%" - `network.phoyev.com/partner-plan/index.html:41`; "Up to 40%" `digital-products/index.html:51` | No product, price or commission-percentage table exists. Only `product_volume_map` (packages/db/migrations/0203_b2_orders.sql:6) maps order products to volume. Plan rules are tenant-configured in `plan_version` (engine) and by DEC-14/X-11 "no shipped default rates". | Not backed; CONFLICT with X-11 |
| Team overrides "5% - 10%", L1/L2/L3 per rank, "1% - 3% Global Pools" - `partner-plan/index.html:50,145`, rank table ~L225-L270 | Engine can express levels, but no plan with these values exists in the repo. Multi-level overrides on recruits' sales are exactly what research doc 70 treats as the Bangladesh "do not enter" case (`research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:16-17`, `75_MARKET_RESCORE_BANGLADESH_INDIA.md:34,49`). | CONFLICT (X-20/DEC-20); COUNSEL-REQUIRED |
| Rank volume thresholds "$2,500/mo ... $100,000/mo + 8 Active Directs" - `partner-plan/index.html` rank matrix | Rank engine exists (B5 `portal/rank`) but no such thresholds in repo; DEC-14 forbids shipping thresholds. | Not backed |
| Illustrative breakdown "$2,188.25 / mo" - `partner-plan/index.html:344` | X-01 forbids "income projections, potential-earnings calculators" in UI or API. | CONFLICT (X-01) |
| Interactive "Partner Earnings Estimator ... Annualized Projection $41,040/yr" - `network.phoyev.com/index.html:194-251`, script `:406-434` | Same X-01. It is a JS slider calculator. | CONFLICT (X-01); highest-risk item |
| "$1.84M / mo", "40K+ Active Partners", "$22M+ Commissions Paid", "110+ Countries" - `index.html:38,51,56,66` | Platform has zero production data (deploy/README.md:44-45 "Use synthetic data only"). | Unverifiable; must be removed or sourced |
| Named testimonials "Verified Partner #PR-4491, Audit Date January 2025" etc. - `success-stories/index.html:127-128`, `index.html:273,289,305`; "1,420+ Audited Distributions" `success-stories/index.html:41`; "4.8x ROAS", "96% retention" `:254,354` | No such records. The agency site carries a "Sample content ... illustrative placeholders" banner (`site/phoyev.com/index.html:4`); the network site has NO such banner (grep: absent). X-02 allows earnings shown only from real payouts. | CONFLICT (X-02); fabricated-looking proof |
| "Real-time commission engine: Commission ledger, payout tracking, team analytics" - `join/index.html:133` | Largely true for staff/portal: ledger (`led`), payouts (`pay`), team (`gen/team-routes.ts`). But payouts are sandbox/bank-file adapters only (`apps/api/src/modules/pay/adapters.test.ts:43`; MASTER_PROJECT_MEMORY.md line 7 "no real payouts"). | Partly true |
| Payout "bi-weekly ... 1st and 15th", Stripe Connect / Wise / crypto wallet, $50 minimum - `faq/index.html:161,181`, `digital-products/index.html` "Instant Direct Dispatch ... crypto wallet" | No Stripe/Wise integration in apps/api (adapter names only sandbox + bank file). Crypto/e-pins/wallets banned by X-03. $50 threshold is a numeric policy not in config. | Not backed; CONFLICT (X-03, X-11) |
| "Verified On-Chain" rank calibration `partner-plan/index.html:168`; "cryptographic accounting ledgers" `faq/index.html:161`; "on-chain certificates" `academy/index.html:71,302` | Platform has a hash-chained audit log in Postgres (`packages/db/migrations/0003_audit.sql:2-4,22,43,59`), not a blockchain. | Misleading wording |
| "Recruitment alone generates zero revenue ... 70% Rule: at least 70% of volume from non-partner retail customers" - `partner-plan/index.html:132,393`, `faq/index.html:265` | No code enforces a 70% retail ratio (UNVERIFIED across apps/api: not searched beyond cpl guardrails; guardrail catalogue belongs to the compliance audit). Aligns in spirit with the new vision's rule 12. | Policy statement, enforcement UNVERIFIED |
| "Academy": 3 courses with prices ($1,499 / $899 / $1,999), 120+ lab hours, certification - `digital-products/index.html:454-500`, `academy/index.html:52` | X-13/DEC-06: no native LMS; no course, quiz, certificate or progress table exists. | CONFLICT with X-13 (vision wants an LMS) |
| Digital products: CRM $199/mo (35% -> $69.65), Analytics $349/mo (30%), TeamOps $149/mo (35%); services Growth Desk $4,500/mo (partner cut $1,200), Creative Studio $2,800 ($800), SEO $2,200 ($600); websites $3,500/$7,500/$3,000 (bounty $1,000/$2,000/$900) - `digital-products/index.html:133-137,163-167,193-197,351,381,411` | None of it is data. Note the page's own disclaimer calls them "illustrative targets" (`digital-products/index.html:737`). Partner cut is a flat dollar bounty for services (not a percent). | Reusable as CONTENT SEED only; numbers are business-confirmation items |
| "Free to join / no joining fee" - `join/index.html:16`, `faq/index.html` | Consistent with a no-fee model; nothing in the platform charges a fee. | OK |
| Join form country list: US, UK, CA, AU, DE, JP, SG, Other - `join/index.html:203-212`; no Bangladesh option; no phone, password, referral code, or T&C record | The new vision targets Bangladesh and a referral-code join; the form collects none of that. | Gap |
| "Sign In" -> `/signin` (4 occurrences across pages) | `/signin` is the staff (tenant realm) form: `apps/web/src/app/(card)/signin/page.tsx` renders `SignInForm realm="tenant"`. Distributor sign-in is `/portal/signin` (`(card)/portal/signin/page.tsx`). | Wrong target for partners |
| Support "support@phoyevnetwork.com", "14 live technicians", "avg reply 4 mins", "99.4% SLA" - `faq/index.html:92,327` | No support system; unverifiable. | Remove |

### 2.3 agency site phoyev.com
- All seven pages carry the "Sample content ... illustrative placeholders" banner (`site/phoyev.com/index.html:4`; `grep -l` hit all 7). Prices are retainers ($4,500 / $7,800 / $14,500 per month, `pricing/index.html`). Still contains figures such as "$42M+ Tracked Client Revenue", "5.4x Blended ROAS" (`index.html:18,522`) despite the banner.
- Relevance to the new vision: the agency's DFY services (ads, video, SEO, funnels) are what the founder's "digital services" vertical lists; the page is a prospective customer-facing service catalogue with no ordering path other than a lead form.

---

## 3. Lead capture (works, but isolated)

- `site/leads/server.mjs:1` appends a JSON line per lead to `LEADS_FILE` (`/data/leads.jsonl`, `server.mjs:105`). No DB, no e-mail/notification (comment line 2 "shortcut"), no CRM link, no de-duplication, no consent/retention field, no PII-handling policy. Volume `leadsdata` is a docker named volume (`docker-compose.yml:90,108-111`), not backed up.
- Validation: email regex only (`server.mjs:16`), 8 KB body cap (`:8`), fixed field limits (`:12-15`: name, email, company, url, spend, bottleneck, message, source, country, vertical, tier, topic), honeypot `hp` (`:51`), in-memory rate limit 5 per 60 s per IP with a 10,000-IP cap (`:9-11,29-40`), IP from `X-Forwarded-For` only if a valid IP (`:43-46`). The unknown `tier` field is a leftover from removed tiers.
- Forms: `data-lead` sources = contact, faq-question, home-audit, join, newsletter (x6), source (x2), starter-kit (grep of site/). `lead.js:21-25` posts every named field plus `source`; there is NO referral/`ref` capture anywhere (`grep -ri 'ref=|referral|sponsor|upline' site/` returned only unrelated hits).
- Routing: `site/Caddyfile:17-27` sends `/api/*` to `leads:8080` for both hosts; rate-limit trust via `trusted_proxies static private_ranges` (`Caddyfile:9`). `/join/CODE`-style vanity links do not exist: Caddy `file_server` serves static `join/index.html` only.
- Test: `site/leads/server.test.mjs` (7 tests) all pass: `node --test site/leads/server.test.mjs` -> 7 pass (run in container).
- Gap to the new vision: join must create a pending member with captured referral code, T&C acceptance, phone, password; lead -> CRM lead (pipeline New Lead...). None exists. Platform has no public registration route: `apps/web/src/app` lists only `invitation`, `signin*`, `portal/signin*`, `privacy-request` as public pages. Portal accounts come from invitation (`(card)/invitation/page.tsx`).

## 4. Deploy pipeline

| Step | Evidence | Notes |
|---|---|---|
| Trigger: push to `main` or manual | `.github/workflows/deploy.yml:6-9` | Only one workflow. No PR workflow, no test job. |
| check: Node 26, `pnpm install --frozen-lockfile`, `pnpm -s typecheck && pnpm exec tsc -p apps/web --noEmit` | `deploy.yml:21-30` | No vitest, no `node --test site/leads`, no lint, no migration dry-run, no secret scan. |
| image: build and push `ghcr.io/<repo>:<sha>`, GHA cache | `deploy.yml:33-50`; `Dockerfile:2` `node:26-slim`, `:15` frozen install, `:22` `next build`, `:27` `USER node` | API runs through `tsx` at runtime (`docker-compose.yml:43`), i.e. dev dependency in production. Copies `packages/spike` manifest (`Dockerfile:14`) so the experimental spike package is in the lockfile/image. |
| deploy: SSH forced-command to VPS with sha | `deploy.yml:55-66`; `deploy/deploy.sh:1-4,13-14` | Key restricted by `command=`; sha regex-validated (`deploy.sh:10`). |
| On VPS: pull api, run `migrate`, `up -d db api web`, poll `/v1/me` == 401, record tag, else roll back api/web to previous tag | `deploy/deploy.sh:31-33,21-25,34-44` | Migration runs BEFORE health check; no pre-migration `pg_dump`; rollback cannot undo schema. Migrations are forward-only and checksum-locked (`packages/db/src/migrate.ts:89-91`). |
| Compose services: `db` postgres:16 (512 MB), `migrate` (profile tools), `api` (768 MB), `web` (512 MB, port 6600), `leads` (node:22-alpine, read-only, cap_drop ALL), `site` (caddy:2-alpine, port 6601) | `docker-compose.yml:12-27,29-41,42-63,65-75,78-91,95-106` | No Redis, no worker service (jobs use pg-boss inside the API: `apps/api/package.json` dependency `pg-boss ^10`). `site` is "not in deploy.sh's up list on purpose" (`docker-compose.yml:94`) so site edits are a manual scp. |
| DB roles: owner `nmp_owner`, runtime `nmp_app` created by `deploy/db-init.sh` before migration 0001, which refuses superuser/BYPASSRLS | `docker-compose.yml:14-19`; `deploy/db-init.sh:4-7`; `packages/db/migrations/0001_foundation.sql:11-16` | Good RLS posture; reusable. |
| Secrets: `deploy/bootstrap.sh` writes `.env` once (random PG/app passwords, `SECRET_ENCRYPTION_KEY`), never overwrites | `deploy/bootstrap.sh:6-21 [line UNVERIFIED: file has 19 lines]` | Changing `SECRET_ENCRYPTION_KEY` later breaks MFA secrets (script comment). |
| Hosting topology: shared VPS Caddy (`/opt/voltix/...`) terminates TLS; app on 172.16.1.1:6600, site on :6601 | `deploy/README.md:6-7,17-21` | Another product shares the VPS. |

Hazards in the deploy docs:
1. `deploy/README.md:20,28-36` routes only `/` of network.phoyev.com to the static site and everything else to the app. But the partner site is multi-page (`/join/`, `/partner-plan/`, `/academy/`, `/faq/` ...) and posts to `/api/lead`; under that Caddy block those paths reach the Next.js app, which has no such routes. Whether the live shared Caddy matches `site/Caddyfile` (which handles all paths) is UNVERIFIED (not accessible from here). README snippet is stale relative to commits ff0eb74/8a55d7d.
2. `deploy/README.md:44-45` "Not production: in-app auth, no SMTP, no backups of the pgdata volume. Use synthetic data only." Any real member data would be unprotected today.
3. A DOMAIN cutover to network.phoyev.com makes sessions host-only (README:21) so everyone re-authenticates.
4. `.env.example:7` has `REDIS_URL` but no code reads it (grep of `REDIS_URL` in apps/packages: none; only a comment at `apps/api/src/lib/web-security.ts:43`).

## 5. Test inventory and runnability

### 5.1 Inventory (test files; static `it/test(` call count; actual run counts in 5.3)
| Package / area | Files | Static test calls | Runner |
|---|---|---|---|
| apps/api (modules 22 dirs + `test/`) | 129 | 1228 | root vitest (`vitest.config.ts:9`) |
| apps/web (jsdom component tests) | 87 | 875 | root vitest (`vitest.config.ts:11`) |
| packages/db | 17 | 258 | root vitest |
| packages/engine | 17 | 202 | root vitest |
| packages/compliance | 4 | 41 | root vitest |
| packages/spike | 3 | 24 | root vitest (+ `vitest.ledger.config.ts` in package, not run by default) |
| site/leads | 1 | 7 | `node --test site/leads/server.test.mjs` (NOT in CI, NOT in root vitest) |
| testing/visual | 1 | 9 | own config `testing/vitest.config.ts:3`; needs Chromium/network; harness, not product tests |
| Root vitest total | 257 files | - | matches MASTER_PROJECT_MEMORY.md (257 files at B-MKT) |

Per-module API test files: aud 2, cas 4, comp 19, cpl 8, crm 2, dist 2, gen 6, iam 12, imp 5, int 8, led 1, mig 2, ops 1, ord 5, par 4, pay 10, pln 4, prv 2, rpt 2, support 4, tax 4, ten 6 (+ `apps/api/test`: app, boundaries, role-matrix, isolation, authz, bench).

No Playwright config/spec is committed (`find playwright.config*` empty): browser rounds were run via MCP and are recorded in `engineering/increments/*/HANDOFF.md` and `testing/UI_TESTING_REPORT.md`. There are no committed tests for the new journeys J1-J6 (they depend on missing features). Existing coverage that the new journeys can build on: cross-tenant isolation (`apps/api/test/isolation`), role matrix (`apps/api/test/role-matrix.test.ts`, `authz/`), boundary test (`boundaries.test.ts`), portal sweep T-B5-40 (MASTER_PROJECT_MEMORY.md B5), migration guards (`packages/db/test/b*-guards.test.ts`), bench (`apps/api/test/bench`).

### 5.2 Config facts
- `vitest.config.ts:4-5` DB name must match `nmp_test` or `nmp_test_1..6` (throws otherwise); `:14-15` one fork, no file parallelism; `:15` 30 s timeout; `:16` env `DATABASE_URL=postgres://nmp_app:nmp_app_local@127.0.0.1:5432/<db>` and `MIGRATE_DATABASE_URL=postgres://127.0.0.1:5432/<db>` (no user: relies on OS user being a PG superuser with passwordless access).
- `packages/db/src/testing.ts:7,34,41-51` `resetTestDb` runs migrations then `TRUNCATE ... CASCADE` on every table in public and audit; it refuses names not matching `nmp_test|nmp_test_1..6|nmp_e2e`. Safe by name only.
- `packages/db/src/migrate.ts:9,41-44` `--reset` only for `nmp_*` DBs; `:84-92` applies pending files, one transaction each, errors if an applied file's checksum changed.
- `scripts/heavy.sh`, `scripts/next-build.sh`: laptop throttles (2 heavy slots, one `next build`); irrelevant to CI/container, and not used by CI.

### 5.3 RUNNABILITY IN THIS CONTAINER (measured)
Environment: Ubuntu 24.04, root, 4 CPU, 16 GB, Node v22.23.5 (`/opt/node22/bin`), pnpm 9.15.4. `engines.node >=22` (package.json) so Node 22 is accepted, but Dockerfile and CI use Node 26.

| Question | Result |
|---|---|
| PostgreSQL 16 binary? | YES. `/usr/lib/postgresql/16/bin/{postgres,initdb,pg_ctl,psql,pg_dump,...}`; cluster `16/main` exists but is stopped by default. Extensions needed by migrations (`btree_gist, citext, ltree, pg_trgm, pgcrypto`; CREATE EXTENSION lines in migrations) all present in `/usr/share/postgresql/16/extension`. |
| Redis? | `/usr/bin/redis-server` installed, not running. NOT NEEDED: no code consumes `REDIS_URL`. |
| Docker? | CLI present (29.9.3) but no daemon (`/var/run/docker.sock` missing). `docker compose` stack cannot be run. Caddy not installed. |
| pnpm install through proxy? | YES. `pnpm install --frozen-lockfile` finished in 4.7 s, +367 packages, native postinstalls ok (esbuild, protobufjs, @firebase/util). `registry.npmjs.org` is in `no_proxy` and reachable (HTTP 200). I ran it in a scratchpad copy so the repo stays clean. |
| Typecheck | `pnpm -s typecheck` (17 s): 6 errors, all TS2742 in `apps/api/src/modules/{cpl/test-fixtures,mig/test-support,ord/test-support,pln/test-support}.ts` ("inferred type ... light-my-request ... not portable"). `pnpm exec tsc -p apps/web --noEmit`: clean (14 s). MASTER_PROJECT_MEMORY.md claims typecheck clean; there is no `.npmrc` in the repo or `/root`, so author's machine likely had different hoisting. A clean CI install would hit the same errors (UNVERIFIED on CI). |
| Migrations | YES. 81 files `0001..0705`; applied to empty `nmp_dev` in 2.5 s, 114 tables in public+audit. |
| API start | YES with `NODE_ENV=development` (required; config enum rejects unset), `DATABASE_URL`, `MIGRATE_DATABASE_URL`, `SECRET_ENCRYPTION_KEY`, `COOKIE_SECURE=false`. `pnpm seed` created two vendor operators, two tenants (acme, globex) with staff users and printed a password; API listened on :4000; `GET /v1/me` -> 401 (the deploy health check value). |
| Full vitest suite | 481 s (MASTER says 168 s on an M4). 257 files; first run: 246 passed / 11 failed files; 5501 passed / 18 failed (5519 collected). Re-run of the failing files after fixing causes: 5 remain. |
| `node --test site/leads/server.test.mjs` | 7/7 pass. |
| `next build` | NOT attempted (heavy; not needed for the audit). |

Failure analysis (all environmental, none a product bug as far as verified):
1. 13 failures = ENOENT for `design/stitch/tailwind-theme.json` and `engineering/reference/phase_a/prototype/{report.json,data_synthetic/*}` because my scratch copy omitted them. After copying them those files pass: tests (`cpl/golden`, `imp/*`, `compliance/golden`, `web theme.test`) DEPEND ON non-code directories (`design/`, `engineering/reference/`). Do not delete or move those directories.
2. `apps/api/src/seed.test.ts` "creates two independent vendor operators": `ORDER BY email` expects `operator@` before `operator2@`; fails on a `C.UTF-8` DB (container has only C/POSIX locales, no `en_US`). Passes on a DB created with `LOCALE_PROVIDER icu ICU_LOCALE 'en-US'`.
3. 4 web tests fail on Node 22: `expect.any(Blob)` vs a Node-native Blob in `views.test.tsx:194`, `tax.test.tsx` (2), `exports-tab.test.tsx`. Cause (Node 22 vs 26 under jsdom) UNVERIFIED; the repo targets Node 26.

### 5.4 Exact commands to reproduce (as root in this container)
```
# 0. one-time (system config, outside repo)
pg_ctlcluster 16 main start
su postgres -c "psql" <<'SQL'
CREATE ROLE root SUPERUSER LOGIN PASSWORD 'rootlocal';
CREATE ROLE nmp_app LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD 'nmp_app_local';
CREATE DATABASE nmp_test OWNER root;
CREATE DATABASE nmp_dev  OWNER root;
-- for the one collation-sensitive seed test:
CREATE DATABASE nmp_test_1 OWNER root TEMPLATE template0 LOCALE_PROVIDER icu ICU_LOCALE 'en-US' LOCALE 'C.UTF-8';
SQL
# 1. deps
cd /home/user/network-marketing-platform && pnpm install --frozen-lockfile
# 2. migrate (pg_hba needs a password for TCP; the config URLs carry no user)
export PGUSER=root PGPASSWORD=rootlocal
MIGRATE_DATABASE_URL=postgres://127.0.0.1:5432/nmp_dev pnpm db:migrate
# 3. tests (root config; DB must be nmp_test or nmp_test_1..6)
NMP_TEST_DB=nmp_test pnpm exec vitest run                 # ~8 min here
NMP_TEST_DB=nmp_test_1 pnpm exec vitest run apps/api/src/seed.test.ts
node --test site/leads/server.test.mjs
pnpm -s typecheck && pnpm exec tsc -p apps/web --noEmit
# 4. run the API
cd apps/api && NODE_ENV=development DATABASE_URL=postgres://nmp_app:nmp_app_local@127.0.0.1:5432/nmp_dev \
  MIGRATE_DATABASE_URL=postgres://127.0.0.1:5432/nmp_dev SECRET_ENCRYPTION_KEY=$(openssl rand -base64 32) \
  COOKIE_SECURE=false pnpm seed && pnpm start      # then: curl -i localhost:4000/v1/me -> 401
```
Note: running `pnpm install` in the repo creates `node_modules` (git-ignored); this audit did it only in a scratch copy.

---

## 6. What works / incomplete / reusable / conflicts / hazards

### 6.1 Works
- Reproducible build and run: frozen lockfile install, forward-only migrations with checksum guard, RLS-first DB roles, health-checked deploy with image rollback (`deploy/deploy.sh`), per-service least-privilege env in compose (`docker-compose.yml:7-8` comment, API never sees owner password).
- Large automated suite (5.5k tests, per-route isolation and role-matrix tests) that passes in this container with documented caveats.
- Lead endpoint is small, dependency-free, bounded (body, memory, rate) and tested; compose hardening for `leads` (read-only FS, `cap_drop ALL`, `no-new-privileges`, 64 MB).
- Caddy CSP, nosniff, frame-deny headers on both sites (`site/Caddyfile:36-38`).

### 6.2 Incomplete
- No public registration, no `/join/CODE` route, no referral capture, no catalogue/checkout/subscription anywhere; site forms are fire-and-forget to a file.
- CI: typecheck only; no tests, no `site/` test, no migration test, no web build check, no SAST/secret scan; typecheck itself red on a clean install (6 TS2742, likely).
- No backups (pgdata, leadsdata), no SMTP (mails written as .eml, `deploy/README.md:42`), no external IdP, no observability (TD-04 in `engineering/TECHNICAL_DEBT_REGISTER.md:8`).
- Production-readiness: README "Not production".
- No automated browser E2E in repo; no tests for J1-J6, payment failures, refunds, duplicate purchases, subscription renewals, mobile viewport assertions (only visual harness with 4 viewports, manual).
- Throughput: S-1 scale open (1M/2M positions not met per MASTER_PROJECT_MEMORY.md B-MKT/B6 "Open") - relevant to a large network performance dashboard.

### 6.3 Reusable for the Digital Product and Services model
| Asset | How to reuse |
|---|---|
| `site/network.phoyev.com/digital-products/index.html` 12-item catalogue (names, bullet features, retail price, partner share) | Extract as seed rows for a `product/service/plan` catalogue after business confirmation (PROPOSED; do not treat prices or payouts as approved). Features map to plan feature lists; FAQ page content maps to offering FAQs. |
| `site/network.phoyev.com/academy/index.html` (3 tracks, module lists) | Seed content for Learning Center paths (needs an LMS decision: X-13). |
| `site/network.phoyev.com/faq/` and `partner-plan/` disclaimer blocks | Starting copy for earnings-disclosure and compliance text, after removing absolutes and counsel review. |
| `site/leads/server.mjs` + `lead.js` | Pattern for public form posting with honeypot and rate limit; replace file append with an API call creating a CRM lead; add `ref` capture and idempotency key. |
| `deploy/*`, `Dockerfile`, compose, `deploy.yml` | Keep as the deploy spine; add test job, DB backup step before `migrate`, and a worker if jobs grow. Image/rollback logic is reusable unchanged. |
| `packages/db/src/migrate.ts`, `testing.ts`, `scripts` | Reuse for additive migrations in the reserved V1 range 0800-0899 (MASTER_PROJECT_MEMORY.md "Migration ranges"). |
| Test infrastructure (`apps/api/test/helpers`, isolation and role-matrix harness, `closePoolsAfterAll`, seed fixtures `seed.ts`) | Basis for journey tests J1-J6 and for the unauthorised-access matrix. |
| Visual harness `testing/visual` | Mobile-first checks at 390x844 once new screens exist. |

### 6.4 Conflicts with the new vision / registers (each needs a superseding ADR or an explicit decision)
| Conflict | Existing record | New vision | Severity |
|---|---|---|---|
| Public earnings estimator, rank projections, illustrative income | X-01, DEC-05 (`engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:43,80`) | Vision rule 12: "no guaranteed income claims; transparent earnings disclosures" | High; the live site already violates X-01 regardless of the vision |
| Testimonials and earnings stats not from real payouts | X-02 (`:44`) | Same | High |
| Wallet, withdrawal requests, available balance | X-03 (`:45`), K-7 (`:392`) | Vision (9) wallet and finance | High; wallet language also on site ("crypto wallet") |
| Storefront, customer accounts, public purchase flow | X-13, X-16 (`:55,58`) | Marketplace, customer purchase workflow | High |
| Native LMS (academy site pages exist) | X-13 | Learning center | Medium |
| CRM pipeline | X-13 | Member CRM | Medium (a `crm` module exists for cases/customers; see other audits) |
| Multi-level overrides marketed on a Bangladesh-adjacent brand; vision says "do not assume one MLM structure" | X-20, DEC-20 (`:62,94`); research 70/75 | Bangladesh is a stated target market | High; COUNSEL-REQUIRED (AQ-BD-01) |
| Recruit-oriented messaging ("Build your global network", "Mentor your team") | X-17 (`:59`) | Network management but "recruitment alone is not product revenue" | Medium |
| Numeric commission/payout values on site ($50 minimum, bi-weekly, 25-40%) | X-11/DEC-14 (`:53`) | "Never silently invent financial policy"; configurable defaults | High; mark all as PROPOSED DEFAULT/config |
| Tool positioning: platform is a B2B back end sold to direct-selling companies (multi-tenant); vision makes the company itself the operator | `engineering/PROJECT_ENGINEERING_CONTEXT.md` "Product" | Single-company digital marketplace | High (strategic; tenant model may remain with one tenant) |

### 6.5 Backward-compatibility hazards (members, referral, wallets/ledger, history)
1. Deploy has no pre-migration backup and rollback is image-only: a bad migration on the live DB cannot be undone by `deploy.sh`. Add `pg_dump` before `compose --profile tools run --rm migrate` (`deploy/deploy.sh:32`). Currently the pgdata volume is not backed up at all (`deploy/README.md:45`). Staging holds synthetic data only, but the new rollout targets real members.
2. Migrations are checksum-locked (`packages/db/src/migrate.ts:89-91`): never edit 0001..0705 (MASTER notes show earlier in-place edits forced resets on nmp_dev/nmp_e2e). All new schema must be additive migrations 0800+ with `tenant_id` + RLS + FORCE RLS (DB test fails otherwise per `PROJECT_ENGINEERING_CONTEXT.md` Multi-tenancy). Financial and audit tables are append-only (no UPDATE/DELETE grants), so "reversal" must be new rows.
3. Tests TRUNCATE every table of the target DB (`packages/db/src/testing.ts`); guarded only by DB name. Never run suite against a database named `nmp_test*` that holds real data; production DB is named `nmp` (`docker-compose.yml:15`) and is protected by the name guard.
4. Shared VPS and host-only cookies: changing `DOMAIN` logs everyone out (README:21); `SECRET_ENCRYPTION_KEY` rotation breaks stored MFA secrets (`deploy/bootstrap.sh:2-3`).
5. Public URL collision: the vision's `company.com/join/CODE` collides with the static `/join/` page and Caddy `file_server` on network.phoyev.com; the app has no `/join` route. Any referral-link scheme must be designed together with the shared Caddy block (README:28-36 is stale, see 4.1).
6. Tests that read non-code directories (`design/stitch/tailwind-theme.json`, `engineering/reference/phase_a/prototype/...`, `product-documentation/` verification script referenced in MASTER) will break if those folders are reorganised during transformation.
7. Lead data in `leads.jsonl` has no schema, owner or retention policy; if it becomes the source of member or customer records it needs consent and data-subject handling aligned with the existing privacy module (`prv`) and Bangladesh data-localisation question C-BD-1 (`research-completion/70...md:62-68`; COUNSEL-REQUIRED).
8. Public claims already published (if the VPS serves them) can create liability independent of code changes; removal is a content deployment (manual scp, `deploy/README.md:18`).
9. Node version drift: CI/Docker Node 26, this container Node 22; 4 web tests fail on 22. Use Node 26 for any authoritative run.
10. Locale: test suite depends on an `en-US`-like collation for one ordering test; a `C` DB gives a false failure.

---

## 7. Recommended CONFIGURABLE defaults / actions (all PROPOSED; business confirmation required)
| Item | Proposal | Status |
|---|---|---|
| Site claims | Remove estimator, projections, "$ stats", named testimonials and rank thresholds, or replace with real, sourced data and a published earnings disclosure generated from real payouts | PROPOSED; follows X-01/X-02 |
| Catalogue | Create admin-managed offering tables seeded from the 12 site items; prices and partner shares as DATA marked "unconfirmed" | PROPOSED; no figures are approved |
| Payout cadence, minimum threshold | Store as market-pack/tenant settings (no default shipped, DEC-14) | PROPOSED |
| CI | Add `pnpm exec vitest run` (with Postgres service, Node 26, ICU en-US DB) and `node --test site/leads`; fix TS2742 by adding explicit types or a pnpm `public-hoist-pattern`; run on PRs | PROPOSED |
| Deploy | Add `pg_dump` (and leadsdata copy) before migrate; store dumps off-VPS; add a restore drill | PROPOSED |
| Referral capture | Preserve `ref` query/cookie from site to join; extend lead API to carry it; do not trust client for attribution (server validates code) | PROPOSED |
