# Audit 10: marketing sites, lead capture, deployment and CI

Audited 2026-11-30, branch `claude/great-maxwell-qfh04p`, read-only. Requirements source: `engineering/transformation/MASTER_PROMPT.md` (§1-§20). Existing-system sources: `engineering/PROJECT_ENGINEERING_CONTEXT.md`, `engineering/MASTER_PROJECT_MEMORY.md`, `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md` (X-01..X-24, DEC-*), `product-documentation/02-prd/04_BUSINESS_RULES.md` (BR-*), `engineering/ARCHITECTURE_DECISION_LOG.md` (E-ADR-*), `engineering/TECHNICAL_DEBT_REGISTER.md`, and the files and commits named below.

Conventions: "UNVERIFIED" = not confirmable from the repo (the VPS and GitHub settings are not readable here). "PROPOSED DEFAULT (configurable)" = suggestion, not a repo fact. "NEEDS COUNSEL" = legal/regulatory. Only test run in this audit: `node --test site/leads/server.test.mjs` (Node v22.23.5, 7 of 7 pass, 0.15 s). No page was rendered in a browser; page content was read from the HTML source (script/style stripped).

---

## 1. Purpose and maturity

**What this area is.** Everything outside `apps/` and `packages/` that is publicly reachable or ships the product: two static, hand-deployed marketing sites, a 150-line lead-capture service, a Caddy file server, and the single-stack staging deploy (compose + GitHub Actions + SSH forced command).

| Part | Paths | Role |
|---|---|---|
| Agency site (phoyev.com, www) | `site/phoyev.com/{index,about,case-studies,contact,full-funnel-engine,pricing,proven-results}` | Digital-marketing agency pitch; "Book a Growth Audit" funnel |
| Partner site (network.phoyev.com) | `site/network.phoyev.com/{index,academy,digital-products,faq,join,partner-plan,success-stories}` | "PHOYEV Network": distributor recruitment, product catalogue, compensation plan, FAQ |
| Lead service | `site/leads/server.mjs`, `server.test.mjs`, `site/*/assets/lead.js` (identical copies, `diff` clean) | `POST /api/lead` appends one JSON line to `/data/leads.jsonl` |
| Static server | `site/Caddyfile` (compose service `site`, `caddy:2-alpine`, `172.16.1.1:6601`) | per-host roots, CSP, `/api/*` to `leads:8080` |
| App deploy | `docker-compose.yml`, `Dockerfile`, `.dockerignore`, `deploy/{README.md,deploy.sh,bootstrap.sh,db-init.sh}`, `.github/workflows/deploy.yml`, `.env.example` | One staging stack on a shared VPS |

**Maturity.**
- Sites: Stitch-exported design pages (13 HTML files, ~790 KB) with working forms. Built 2026-11-21/22 in 7 commits (`2c77872`, `2e049d0`, `208d049`, `ff0eb74`, `8a55d7d`, `b2931ad`; none touch app code). They are **marketing mock-ups with partially cleaned copy**, not a product surface: no data from the platform, no tenant, no accounts. The agency site carries a "Sample content" banner (`b2931ad`); **the partner site does not**, and still contains invented figures, partners, prices and rates (section 5).
- Lead capture: works end to end for append-only storage; nothing reads, notifies, deduplicates, retains, deletes or forwards the data. Header comment: "shortcut: in-memory rate limit and no e-mail notification" (`site/leads/server.mjs:2`).
- Deploy: functional staging pipeline (last app deploy commits 2026-11-17/18). `deploy/README.md:44-45`: "Not production ... no SMTP, no backups of the `pgdata` volume yet. Use synthetic data only."
- CI: typecheck only (section 3.5). `TECHNICAL_DEBT_REGISTER.md` TD-04 ("no CI pipeline yet, before B4") is stale: a pipeline exists, it does not run tests.
- Engineering governance: no entry for `site/`, `deploy/` or the lead service in `PROJECT_ENGINEERING_CONTEXT.md` (repository layout), `BUG_REGISTER.md`, `TECHNICAL_DEBT_REGISTER.md` or any increment HANDOFF (grep `phoyev|site/leads` over `engineering/*.md`: only the sibling audits 03/04 mention the sites). The sites and deploy were built outside the increment workflow, so they never went through the security review, browser QA or claims review applied to the app.

**Verdict.** Deploy plumbing: reusable and sound for staging. Sites and lead service: a landing-page prototype whose content would breach several hard rules if it were treated as the new business's public face.

---

## 2. Inventory

### 2.1 Routes served (static; no application server except `/api/lead`)

| Host | Path | File | Forms (`data-lead`) |
|---|---|---|---|
| phoyev.com | `/` | `site/phoyev.com/index.html` | `home-audit` (id `growth-audit-form`), `newsletter` |
| | `/about/ /case-studies/ /full-funnel-engine/ /pricing/ /proven-results/` | `*/index.html` | `newsletter` (5 pages) |
| | `/contact/` | `contact/index.html` | `contact` (id `auditForm`) |
| network.phoyev.com | `/` | `index.html` | `starter-kit` |
| | `/join/` | `join/index.html` | `join` (id `partner-intake-form`) |
| | `/faq/` | `faq/index.html` | `faq-question` |
| | `/partner-plan/ /digital-products/ /success-stories/ /academy/` | `*/index.html` | none |
| both | `/api/lead` | `site/leads/server.mjs` | POST only; any other method/URL 404 (`:122`) |
| both | `/assets/lead.js` | `site/*/assets/lead.js` | client submit handler |
| linked but not in `site/` | `/signin`, `/faq/#category-5` as "Terms", "Privacy Framework", "Security Protocols" | `/signin` is the **staff** tenant sign-in of `apps/web` (`src/app/(card)/signin/page.tsx`); the policy links all point at one FAQ anchor | no Terms, Privacy, Income Disclosure or Security page exists |

No DB tables, no API permissions, no jobs, no migrations belong to this area. Persistent state = one JSONL file in the `leadsdata` volume.

### 2.2 Lead record and field whitelist (`site/leads/server.mjs`)

`FIELD_LIMITS` (`:53-56`): name 120, email 200, company 160, url 200, spend 60, bottleneck 60, message 2000, source 60, country 60, vertical 60, tier 60, topic 120. Added automatically: `receivedAt` (ISO). Unknown fields are dropped. `tier` is a dead field since `8a55d7d` removed tiers from the forms. No `ref`, `sponsor`, `utm`, `consent`, `ip`, `userAgent`, `locale`, `productId` field exists.

### 2.3 Compose services (`docker-compose.yml`)

| Service | Image | Exposure | Volume | Limits | In `deploy.sh` `up`? |
|---|---|---|---|---|---|
| `db` | `postgres:16` (floating) | none published | `pgdata`; `deploy/db-init.sh` creates `nmp_app` (NOSUPERUSER, NOBYPASSRLS, NOCREATEDB, NOCREATEROLE) on first start | 512m, healthcheck | yes |
| `migrate` | app image, profile `tools` | none | - | - | run once per deploy |
| `api` | app image `${REGISTRY_IMAGE}:${IMAGE_TAG}` | none (private compose network) | `appdata:/data` (uploads, `.eml` mail drop) | 768m | yes |
| `web` | same image, `next start -p 3100` | `${WEB_BIND:-172.16.1.1}:${WEB_PORT:-6600}` | - | 512m | yes |
| `leads` | `node:22-alpine` (app image uses Node 26), runs `/app/server.mjs` | none; reached through `site` only | `leadsdata:/data`; `./site/leads:/app:ro` | 64m; `read_only`, `cap_drop ALL`, `no-new-privileges`; **`user: 0:0`** | **no** |
| `site` | `caddy:2-alpine`, `site/Caddyfile` | `${SITE_BIND:-172.16.1.1}:${SITE_PORT:-6601}` | `./site/phoyev.com`, `./site/network.phoyev.com` read-only bind mounts | 64m | **no** ("started once by hand", compose comment) |

Secrets: `POSTGRES_PASSWORD`, `NMP_APP_PASSWORD`, `SECRET_ENCRYPTION_KEY` (compose `:?` required), Firebase public config optional. Each service receives only its own variables (the API never sees the owner password).

### 2.4 CI/CD

| Item | Where | Detail |
|---|---|---|
| Workflow `deploy` | `.github/workflows/deploy.yml` | triggers: `push` to `main`, `workflow_dispatch`; `concurrency: deploy` no cancel; permissions contents:read, packages:write |
| Job `check` | `:18-30` | checkout, pnpm, Node 26, `pnpm install --frozen-lockfile`, `pnpm -s typecheck && pnpm exec tsc -p apps/web --noEmit` |
| Job `image` | `:32-49` | login to GHCR, buildx, `docker/build-push-action` tag `ghcr.io/<repo lower-case>:<sha>`, gha cache |
| Job `deploy` | `:51-65` | writes `VPS_SSH_KEY` to a file, `ssh-keyscan` the host, `ssh -i key user@host <sha>` |
| Server side | `deploy/deploy.sh` | forced command; accepts only a 40-hex sha; anonymous `docker compose pull api`; `migrate`; `up -d --remove-orphans db api web`; poll `GET /v1/me` expecting 401 for 30 x 5 s; on failure re-up the previous tag from `.deployed-tag` |
| Secrets | repo: `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`; VPS: `/opt/nmp/.env` (mode 600, `deploy/bootstrap.sh`, never overwritten) | `.env.example` = local dev values only |

### 2.5 Reverse-proxy topology (from `deploy/README.md` and `site/Caddyfile`)

```
Internet -> shared VPS Caddy (container voltix-prod-caddy-1, owned by a different product, TLS) 
   phoyev.com, www      -> 172.16.1.1:6601  (site container)
   network.phoyev.com   -> README: "/" exactly -> :6601 ; everything else -> :6600 (web)
site container (Caddy :80, auto_https off, trusted_proxies private_ranges)
   host phoyev.com/www  -> /srv/phoyev.com ;  host network.phoyev.com -> /srv/network.phoyev.com
   /api/* (both)        -> leads:8080
web container (Next) -> /v1/* rewrite -> api:4000 -> db:5432
```

---

## 3. How it works

### 3.1 Lead capture, step by step
1. Page loads Tailwind from `https://cdn.tailwindcss.com` (13 pages), Google Fonts, and about 41 Stitch images hot-linked from `lh3.googleusercontent.com` (21 on phoyev.com, 20 on network).
2. Each `<form data-lead="<source>">` contains a hidden honeypot `<input name="hp">` and `required` fields. `assets/lead.js` intercepts `submit`, builds `{source: data-lead, ...FormData strings}` and `fetch('/api/lead', POST, JSON)`.
3. Shared Caddy (X-Forwarded-For set) -> site Caddy `handle /api/*` -> `leads:8080`.
4. `createLeadServer` (`server.mjs:118`): non-POST or URL != `/api/lead` -> 404; `clientIp()` takes the **first** `X-Forwarded-For` entry if it is a valid IP, else socket address; `rateLimited()` -> 429 above **5 hits per 60 s per IP** (`RATE_MAX`, `RATE_WINDOW_MS`); body capped at 8 KiB (413); JSON if `content-type` contains `application/json`, else urlencoded.
5. `parseLead`: honeypot `hp` non-empty -> HTTP 200 and nothing stored; each whitelisted field trimmed and truncated; email must match `^[^\s@]+@[^\s@]+\.[^\s@]{2,}$` else 400.
6. `appendFile(LEADS_FILE, JSON + "\n")`; 200 `{ok:true}`. Any write error -> 500 and `console.error`.
7. Browser shows the page's own success element (`data-success`) or the button text `data-done-text`; errors appear in a `role="alert"` paragraph.

Rate limiter memory: `hits` Map, cap 10,000 IPs with oldest-first eviction, idle sweep each window (`208d049`). State is in process memory only (lost on restart; per-container).

### 3.2 PII handling (as built)
| Aspect | State | Evidence |
|---|---|---|
| Data stored | name, email, company, site URL, ad-spend band, free text up to 2,000 chars, country, vertical, topic, source, timestamp; plain text, unencrypted | `server.mjs:54`, file `/data/leads.jsonl` |
| Consent / purpose notice | none stored; join form has two `required` checkboxes **without `name`**, so ToS/income-disclaimer acknowledgement is never sent or recorded (`join/index.html:264,271`) | grep: no `name=` on checkboxes |
| Privacy notice on forms | none; "Privacy Framework" footer link points to `/faq/#category-5`, which has no privacy text | `network.phoyev.com/*/index.html` footers |
| Retention / deletion / DSR path | none; file grows unbounded, no rotation, no delete tool | no code |
| Access control | whoever has the VPS volume; file written as root (`user: 0:0`) | compose `:82` |
| Backup | none for `leadsdata` (or `pgdata`, `appdata`) | `deploy/README.md:45` |
| Notification / follow-up | none; the "free starter kit" and "we will contact you" promises have no sender (no SMTP anywhere: `apps/api/src/lib/mailer.ts` writes `.eml` files only) | `server.mjs:2`, README "mails are not sent anywhere" |
| Abuse controls | honeypot + 5/min/IP + 8 KiB; no CAPTCHA, no Origin check, `source` is client-asserted | `server.mjs` |
| Dedup | none; the same email can be appended repeatedly | - |
| Platform link | none; leads never reach `participant`, `user_account`, or any CRM table (no lead/prospect table exists, per `audit/04` section 2) | - |

Prospect controllership and privacy basis are open: OQ-27 and BR-DAT-08 (`DECISIONS_AND_OPEN_QUESTIONS.md:195`, `04_BUSINESS_RULES.md:256`). NEEDS COUNSEL for any lawful basis, notice and retention period for these forms.

### 3.3 What the sites currently say (extracted text, per page)
**network.phoyev.com**
- Joining (`index.html` section 05, `join/`, `faq/`): free to join, no fee, earnings not guaranteed, "Earnings depend on individual effort..." disclaimer repeated in every footer. Application is reviewed before approval; "nothing to cancel or refund".
- Products (`digital-products/`): 12 listed offerings in 4 verticals (SaaS 3, marketing services 3, websites/funnels 3, EdTech 3) with **retail prices** ($149-$349/mo; $2,200-$4,500/mo retainers; $3,000-$7,500 builds; $899-$1,999 tuition), a "partner monthly" price and partner payouts ($360-$2,000 bounties, "up to 40%", "30-35% recurring").
- Plan (`partner-plan/`): direct 25-40%, team overrides 5-10% to 3 levels, "Global Pools" 1-3%, 5 ranks with volume thresholds ($2,500 personal; $10k/$35k/$100k team) and active-direct counts, "70% Rule" (70% of partner-attributed volume from non-partner customers), a worked "Illustrative Monthly Production Value $2,188.25".
- Payouts (`faq/`): "bi-weekly ... on the 1st and 15th", `partner-plan` says "Weekly Direct Deposit", `index.html` says "bi-weekly"; $50 minimum payout; bank transfer, Wise, Stripe Connect "in 110+ countries".
- Income (`index.html:194-251`): interactive "Partner Earnings Estimator" (sliders for sales and team size -> "$3,420 / mo", "$41,040 / yr").
- Proof: "$1.84M / mo", "40K+ Active Partners", "$22M+ Commissions Paid", "110+ Countries", "1,420+ Audited Distributions", named partner stories with IDs and metrics, "Verified Review", "Accreditation No: PHOYEV-INT-2025", academy "accredited", "on-chain credential", named faculty, "99.4% SLA", "14 Live Technicians Online", "Live Chat", `support@phoyevnetwork.com` (a different domain from phoyev.com; UNVERIFIED that it exists).
- Compliance claims (`faq/`): "Is PHOYEV an MLM or pyramid scheme? No ... adheres strictly to FTC guidelines and global direct-selling regulations"; "published Income Disclosure Statement" (no such document exists in `site/`).

**phoyev.com**: agency pricing ($4,500 / $7,800 + rev-share / $14,500 per month), "$42M+ tracked client revenue", "$180M+", "+184% ROAS", case studies, team bios. Every page has the banner "Sample content: figures, client names, case studies, testimonials and team profiles on this site are illustrative placeholders, not real client results." FAQ "We do not guarantee specific results."

### 3.4 Content-policy history (what the recent commits establish)
| Commit | Removed or corrected | Policy it implies (repo-established) |
|---|---|---|
| `ff0eb74` 2026-11-21 | invented phone and mailbox; false "check your inbox" promise | no contact point or follow-up promise that does not exist |
| `8a55d7d` 2026-11-21 | 3 paid tiers ($99/$199/$499 per month), tier radio on the form, 30-day money-back guarantee, "cancel anytime", "$99/mo enrol", 94/100 scarcity counter, "instant" activation, "12-hour" verification and "~45 min" queue, fake terminal/hash log, non-existent income-disclosure PDF, "FTC Compliant", "256-bit", "Stripe Verified", "Retail-First verified demand" badges | joining is free; no fee, tier, refund or cancellation language; no scarcity; no speed/SLA promise; no badge not literally true ("Commissions come from product sales", "Applications are sent over HTTPS") |
| `b2931ad` 2026-11-22 | Google Premier / Meta Badged / TripleWhale badges, "audited"/"verified" labels, "1 slot open" capacity card, fee-waiver performance guarantee, "guaranteed 2.5x lift", client-portal link, `partners@phoyev.com`, "founder online" chip; **added** sample-content banner | no third-party authority claims, no unbacked "audited/verified", no guarantees, no invented capacity; placeholders must be labelled as placeholders |
| `2a64a51` 2026-11-30 | adds `MASTER_PROMPT.md` | §15: no guaranteed income; recruitment not a revenue source; transparent earning disclosures; refund policy; Bangladesh/target-market legal review |

Commit messages say "unverifiable ... claims removed", but the removals were targeted, not a sweep: section 5 lists what was left on network.phoyev.com.

### 3.5 CI, build and deploy flow
1. Push to `main` (or manual dispatch) -> `check` (typecheck of all workspaces + web) -> `image` (Docker build: pnpm 9.15.4 on `node:26-slim`, `pnpm install --frozen-lockfile`, `pnpm --filter @nmp/web build` with `API_URL=http://api:4000` baked into the Next rewrite, `USER node`) -> `deploy` (SSH).
2. VPS: `deploy.sh <sha>` as above; success writes `.deployed-tag` and `IMAGE_TAG` in `.env`; failure rolls back `api web` only (not the database: migrations are forward-only and already applied, `deploy.sh:44`).
3. `site` and `leads` are not touched by deploys: `deploy/README.md:18` "Copy `site/` and `docker-compose.yml` to `/opt/nmp/` by hand (the CI key cannot). Edit a page, scp it, no restart needed." `Caddyfile` or `server.mjs` changes need a manual container restart.
4. New migrations apply automatically on every deploy (`migrate` run before `up`).

### 3.6 Environments
One stack, "staging" (commit `437fb83`), single VPS shared with another product (`voltix`). No separate production, no preview/PR environments, no per-branch deploy. The compose `name: nmp` and fixed ports (6600/6601) mean a second environment on the same host would need `.env`, port and Caddy changes. `DOMAIN` currently in `/opt/nmp/.env` is UNVERIFIED (README planned cut-over to `network.phoyev.com`).

---

## 4. Test coverage and known open bugs

| Layer | State |
|---|---|
| `site/leads/server.test.mjs` (node:test, 7 tests) | pass: trim/truncate/stamp; email required, name optional; network fields kept; honeypot swallowed; 6th hit blocked; HTTP store of JSON and urlencoded + 400; rate-limit memory bound |
| Not covered | 429 and 413 over HTTP; invalid-JSON 400; `X-Forwarded-For` spoofing/precedence; file-write failure 500; multi-value/array fields; a test that every form field name is in `FIELD_LIMITS`; `lead.js` (no jsdom test); link/anchor check of 13 pages; CSP break check; accessibility; mobile layout |
| CI wiring | **none**: `deploy.yml` never runs `node --test site/leads/server.test.mjs`; root `vitest.config.ts` `include` has no `site/` pattern |
| Typecheck | `tsc -b` root + `tsc -p apps/web`; `site/*.mjs` not type-checked |
| App tests in CI | **not run**: no `vitest`, no Postgres service, no migration check, no Playwright. The 5,602-test suite (`MASTER_PROJECT_MEMORY.md`) runs only on the developer machine |
| Deploy smoke | `/v1/me` = 401 only (proves web -> api -> db); no sign-in, no `/v1/health` |
| Registered bugs | none for this area (no entries in `BUG_REGISTER.md`/`TECHNICAL_DEBT_REGISTER.md`) |

Unregistered defects found in this audit (all UNVERIFIED on the live VPS, verified in source):
| ID (proposed) | Defect | Evidence |
|---|---|---|
| S-1 | README Caddy block routes only `/` of network.phoyev.com to the static site; the six sub-pages, `/assets/lead.js` and `/api/lead` would reach the app (404) unless the shared Caddy was changed after `ff0eb74` (README last updated `2c77872`) | `deploy/README.md:25-37` vs `site/Caddyfile:24-30` |
| S-2 | `/signin` link on every network page goes to the staff sign-in; partners (portal realm) sign in at `/portal/signin` | `apps/web/src/app/(card)/portal/signin/page.tsx` |
| S-3 | Join checkboxes unnamed: acknowledgements not recorded | `join/index.html:264,271` |
| S-4 | Success text promises contact/starter kit; nothing sends mail | `server.mjs:2`, `mailer.ts` |
| S-5 | `tier` still whitelisted | `server.mjs:55` |
| S-6 | Leftmost `X-Forwarded-For` taken; if any hop appends rather than overwrites, a client can rotate fake IPs and bypass the limit (the tests do exactly this with random IPs). Safe only if the shared Caddy overwrites XFF from untrusted clients (UNVERIFIED) | `server.mjs:43-46` |
| S-7 | Policy links (Terms, Privacy, Income Disclosure) all dead-end at FAQ anchors | footers |
| S-8 | `leadsdata` volume, `pgdata`, `appdata` not backed up; `leads` runs as root | README, compose |

---

## 5. What works / what is incomplete

**Works**
- Static serving per host with fixed roots (no Host-derived paths) and a CSP + `nosniff` + `X-Frame-Options DENY` + `Referrer-Policy` (`Caddyfile:35-40`).
- Lead POST end to end, bounded body, bounded rate-limiter memory, honeypot, whitelist, no dependencies, hardened container (read-only FS, no caps, 64 MB).
- Deploy: least-privilege forced SSH command (sha only), anonymous image pull, DB roles split owner/app, per-service env isolation, rollback of app containers, secrets generated randomly and never overwritten, `restart: unless-stopped`, memory limits.
- Network pages mostly use relative links; no console errors checked (not run).

**Incomplete / still non-compliant (network.phoyev.com, left after `8a55d7d`)**
| Item | Location | Why it matters |
|---|---|---|
| Earnings estimator with projections | `index.html:194-251` | X-01 / BR-HON-01 (never-build: "income projections, potential-earnings calculators") |
| "Illustrative Monthly Production Value $2,188.25" worked example | `partner-plan/index.html:298` ff. | same rule; disclaimer does not cure it |
| Invented network stats ($1.84M/mo, 40K+, $22M+, 110+, 1,420+, 99.4% SLA, 14 technicians) | `index.html:38-66`, `success-stories`, `faq:92-95,356`, `digital-products:672` | X-02 / BR-HON-02: earnings only from real payouts; commit policy "no invented figures" |
| Named partner stories ("Verified", IDs, ROAS, retention %) with no sample banner; the name Elena Rostova is used as agency Head of Creative Strategy (`phoyev.com/about`), as a client CRO testimonial (`phoyev.com/contact`) and as a Platinum Director partner here | `index.html:259`, `success-stories/` | invented testimonials; `b2931ad` policy |
| "Accreditation No", "accredited", "on-chain credential", "cryptographic ledger/ID", named faculty | `success-stories:669`, `academy:302,353`, `partner-plan:168` | unverifiable authority claims (policy of `8a55d7d`/`b2931ad`) |
| Published rates, ranks, pools and thresholds | `partner-plan/` | X-11 / DEC-14: no shipped numeric defaults; also invented legal-sensitive structure (3-level overrides, pools) |
| "Not an MLM or pyramid scheme ... FTC compliant" | `faq:261-265`, `partner-plan:395` | X-10 (platform never certifies legality); NEEDS COUNSEL |
| "Income Disclosure Statement", Terms, Privacy: referenced, not present | `faq:275`, `success-stories:666`, footers | BR-HON-02 needs a real published disclosure to link |
| Payout cadence contradictions (weekly vs bi-weekly vs 1st/15th), $50 threshold, Stripe/Wise "110+ countries" | `partner-plan:112`, `faq:161,177`, `index:371` | contradicts the actual platform: payouts are sandbox only, adapters `sandbox` + `bank_file_csv` (`MASTER_PROJECT_MEMORY.md` B4) |
| "Instant portal credentials", "within 4 hours" provisioning, "real-time telemetry of client deployment", "100% turnkey" | `digital-products:563,589`, `join:50` | no fulfilment or onboarding system exists; operational promises (policy of `8a55d7d`) |
| Email `support@phoyevnetwork.com`, "Live Chat" | `faq:318,327` | invented contact points (policy of `ff0eb74`) |
| Hot-linked Stitch images and Tailwind Play CDN in production | all pages; CSP allows `cdn.tailwindcss.com`, `'unsafe-inline'` | third-party runtime dependency, weak CSP; the app's own rule is no hot-linked images (`MASTER_PROJECT_MEMORY.md`, Stitch note) |
| No `<meta>` robots/canonical/OG, no sitemap, no favicon file, no custom 404 (`respond "Not found" 404`), no HSTS in site Caddy (shared Caddy UNVERIFIED), no analytics | `site/` | SEO and operability gaps; absence of analytics is also a privacy plus |

Infrastructure incomplete: no backups, no SMTP, no monitoring/alerting (TD-04 "no OpenTelemetry"), no tests in CI, no staging/prod split, no image scan, floating base tags, one-shot manual `site` rollout, GHCR package public (the image contains the whole application source because the Dockerfile copies `apps` and `packages`; confirm the repo's visibility, UNVERIFIED).

---

## 6. What the new business model can reuse unchanged

| Asset | Reuse | Note |
|---|---|---|
| Caddy `site` pattern: per-host static roots, `/api/*` split, CSP header block | yes | add a third root or path rule; keep roots fixed, never Host-derived |
| `leads` service pattern (zod-free, whitelist, honeypot, bounded limiter, hardened container) | yes as the **public intake edge** (inquiry/quotation forms, §4 services; waiting-list) | must gain: consent record, notification/forward, retention, DB or API sink |
| `assets/lead.js` form wiring (`data-lead`, `data-success`, `data-done-text`) | yes | 2 identical copies: dedupe into one shared asset before extending |
| Deploy pipeline: GHCR image per sha, forced-command SSH, `migrate` before `up`, health poll, previous-tag rollback, `.env` bootstrap that never overwrites, owner/app DB role split | yes | needs backups first (§16 "backups before structural changes") |
| Compose resource limits and per-service env isolation | yes | keep for any new service |
| `.env.example` as the config contract | yes | extend; add deploy-only variables it lacks (DOMAIN, REGISTRY_IMAGE, WEB_PORT/BIND, SITE_PORT/BIND, LEADS_FILE, POSTGRES_PASSWORD, NMP_APP_PASSWORD) |
| Honesty lines already on the network pages: "Free to join", "Earnings not guaranteed", "Commissions come from product sales" | yes, as copy seeds subject to counsel | per `8a55d7d` |
| App-side public intake pattern for personal data: `POST /v1/public/privacy-requests` with `signInRateLimit` keyed by tenant+email (`apps/api/src/modules/prv/portal-routes.ts:101-102`) and web page SC-41 `/privacy-request` | yes, as the template for public, rate-limited, tenant-scoped POSTs | the only public API route today (grep `'/v1/public`) |
| App CSP (nonce + `strict-dynamic`) in `apps/web/src/lib/csp.ts`, `proxy.ts` | yes for any Next-served public page | static Stitch HTML with inline scripts and Tailwind CDN **cannot** be dropped into it unchanged |

Do **not** reuse: the partner-site content (products, prices, rates, stats, stories, rank table, simulator), the agency placeholders, or the `/signin` link.

---

## 7. Gaps against the master prompt

| Requirement (§) | Status | Note |
|---|---|---|
| §5A registration with referral code auto-captured from `company.com/join/PHOENIX123` | absent | `PHOENIX123` occurs only in `MASTER_PROMPT.md` and `join/` is a static page with no path parameter; grep `referral_code|referralCode|invite_code|/join/` in `apps`/`packages` = 0 (audit 04) |
| §5A sponsor info auto-populates | absent | lead form has no sponsor field; no code table |
| §6 personal and product/service referral links, share via WhatsApp/Facebook/copy | absent | no link generator, no share UI |
| §6 personalised sales landing pages, lead/conversion tracking | absent | leads are attributed only to `source` form id (client-asserted) |
| §4 public marketplace, product/service pages, compare plans, inquiry and quotation | partial (static mock) | `digital-products/` is a fixed, invented catalogue with no data source; inquiry forms exist but go to a JSONL file |
| §4 purchase, payment, subscriptions, renewals, access | absent in this area | no payment on the sites; payments are sandbox only elsewhere |
| §8 CRM leads (pipeline New Lead..Lost) | absent | `leads.jsonl` is unstructured, unlinked; no lead table in DB (audit 04) |
| §10 learning center | partial (marketing text only) | `academy/` is a syllabus page with invented accreditation; X-13 says LMS = integration |
| §11 marketing resource center | absent | "starter kit" and "swipe files" are promised, not delivered |
| §14 mobile-first public UX | partial | Stitch pages use responsive Tailwind classes; no device test run (UNVERIFIED) |
| §15 transparent earning disclosures, refund policy, no guaranteed income | partial | disclaimer lines present; no actual Income Disclosure, no customer refund or terms page; simulator and illustrative earnings contradict §15 and X-01; **NEEDS COUNSEL** for Bangladesh and each target market |
| §15 not representing recruitment as a revenue source | conflicts | "Build & Mentor Your Partner Team", team overrides and rank bonuses are featured on `index.html` and `partner-plan/` |
| §16 secure payment integrations, backups before structural change, safe migrations | partial | migrations auto-run; **no backups**; no payments |
| §16 automated tests | partial | app suite strong but not in CI; sites 7 unit tests, not in CI |
| §17-18 QA journeys 1-2 start at "open referral link" | absent | nothing to test; no browser tests for `site/` |
| Mail for renewal reminders, quotation receipt (§4, §18 J4) | absent | `.eml` file drop only (`mailer.ts`); README "no SMTP" |
| §3 pricing display from admin-managed products | absent | prices are literals in HTML |
| §14 navigation split (member vs admin) vs public site navigation | n/a here | public nav has 6 items (`Digital Products, Partner Plan, Success Stories, Academy, FAQ, Sign in/Join`) |

---

## 8. Conflicts with existing hard rules

| Rule | Source | Conflict |
|---|---|---|
| X-01 / BR-HON-01 / DEC-05: no income projections or earnings calculators | `DECISIONS_AND_OPEN_QUESTIONS.md:43`, `04_BUSINESS_RULES.md:281` | `index.html:194-251` estimator, `partner-plan` illustrative breakdown (live conflict). Master prompt §5C/§7 shows member earnings from real data: consistent only if the public site never projects |
| X-02 / BR-HON-02: earnings shown only from real payouts, disclosure linked when one exists | `:44`, `:282` | "$22M+ commissions paid", "$1.84M / mo", named earnings in stories; "Income Disclosure" link is a dead anchor |
| X-11 / DEC-14: no hard-coded rate or threshold | `:53`, `:89` | the site publishes 25-40%, 5-10%, 1-3%, $50, 70%, rank volumes. Copy is not code, but publishing them creates public commitments that no pack or plan version backs. Future numbers on public pages must be rendered from approved configuration |
| X-10: platform does not certify plan legality; indicators, not verdicts | `:52` | FAQ answers "No" to "Is PHOYEV an MLM or pyramid scheme?" and asserts FTC compliance. NEEDS COUNSEL; remove |
| X-13: no native storefront, LMS, marketing automation, CRM pipelines | `:55` | master prompt §4, §8, §10, §11 require marketplace, CRM, learning center; the static `digital-products/` and `academy/` pages already look like a storefront/LMS. **Master prompt vs hard rule**: record in `07_OPEN_DECISIONS_AND_CONFLICTS.md` |
| X-16 / DEC-13: customers are not users; only two public customer-facing pages | `:58`, `:88` (DEC-13 status Proposed) | master prompt §4/§6 needs public product pages, purchase and customer registration. Today's public surface: static sites (not in the app) + `/privacy-request` + `/portal/signin`. Conflict with the new model, status "Proposed" so changeable by founder decision |
| X-17: no recruiting tools | `:59` | the join funnel is a recruiting funnel for distributors (step 03 "Build & Mentor Your Partner Team"). Distinct from X-17's "recruiting tools" in the platform, but master §9/§15 say to focus on sales, not recruiting |
| X-20 / DEC-20: do not sell to Bangladeshi MLM operators; tenants cannot select Bangladesh for multi-level plans | `:62`, `:94` | master §15 asks for Bangladesh-law review. The join form's country list (US, UK, CA, AU, DE, JP, SG, "Other Sovereign Territory") omits Bangladesh. Needs founder decision whether the new model is multi-level in Bangladesh (AQ-13, NEEDS COUNSEL) |
| X-21: do not market breadth, AI, plan legality, any income outcome | `:63` | applies to the platform vendor's GTM; applicability to this company's own site UNVERIFIED. The partner site markets AI products and income outcomes ("High-Income Skills", "Scale Recurring Residual Commissions") |
| X-03: no wallets, e-pins, crypto, held funds | `:45` | `digital-products/index.html:589` promises payout "into your linked bank account or crypto wallet" (live conflict; plus Stripe Connect and Wise rails the platform lacks). Master §12 wallet is a separate conflict for audit 07 |
| BR-DAT-08 / OQ-27 | `04_BUSINESS_RULES.md:256` | lead data is stored by the vendor-side service with no controllership decision |
| BR-GRD-02 / CMP-14: fees blocked where prohibited | `:204`, `DECISIONS...:375` | site is consistent: "free to join". Any future paid starter kit, tier or subscription for members re-opens this rule |
| Process: "No push, no deploy"; "still stop for ... deploys" | `PROJECT_ENGINEERING_CONTEXT.md` Standards; `MASTER_PROJECT_MEMORY.md` Standing instructions | `deploy.yml` auto-deploys every push to `main`; fine as built (founder-approved staging), but any transformation work merged to `main` ships automatically, including migrations |
| E-ADR-02 / TD-01 | `ARCHITECTURE_DECISION_LOG.md:8`, `TECHNICAL_DEBT_REGISTER.md:6` | in-app identity "before any production use": the deployed stack is staging only |

---

## 9. Risks and constraints for extending this area

### 9.1 Claim-compliance constraints future copy must obey
Source tags: [R] repo-established (commit or rule), [P] PROPOSED DEFAULT (configurable), [C] NEEDS COUNSEL.
1. [R, X-01/BR-HON-01] No income projection, earnings estimator, "potential" or "illustrative" earnings table, lifestyle imagery implying income, or leaderboard of recruits, anywhere (site or app).
2. [R, X-02/BR-HON-02] Any earnings figure shown to prospects must come from real payouts, include low and zero earners, and link a published disclosure. Until one exists, show no earnings figures. [C] disclosure content, format and per-market requirements (AQ-06, CMP-05).
3. [R, `8a55d7d`/§15] No guarantee of income, results, retention, ROAS or fee waivers. Disclaimer wording is a supplement, not a licence to publish figures.
4. [R, `8a55d7d`] No membership fee, tier price, refund promise or cancel-anytime language unless the product actually has it; if a fee is ever introduced, run BR-GRD-02/CMP-14 first. [C]
5. [R, `8a55d7d`] No scarcity counters, cohorts, "slots", countdowns, "instant" activation or time-bound service promises (hours, minutes, SLA) unless operations measure and meet them.
6. [R, `b2931ad`] No third-party partnership, certification, accreditation, "audited", "verified", "on-chain", "cryptographic", security-grade or regulator-compliance badge unless a document proves it and is linked. Never "FTC compliant" or "not a pyramid scheme". [C, X-10]
7. [R, `ff0eb74`/`b2931ad`] No invented phone, mailbox, chat, address, online-status chip, client-portal link or "we will email you" step the system cannot perform. Wire real mail first (SMTP is absent today).
8. [R, `b2931ad`] Every testimonial, partner story, case study, team bio, client logo or metric must be real and consented, or the page must show the visible "sample content" notice (agency pattern). Preferably remove placeholders before public launch. Partner stories about earnings fall under rule 2.
9. [R, §15, X-17] Revenue narrative must rest on real customer purchases of products/services. Do not present enrolling partners as a source of income; keep team-commission copy secondary and factual. Master §7: no indefinite recurring commission without an eligible underlying subscription: copy must not say "lifetime" or "residual" for commissions unless the configured policy says so (the site says "for the lifetime of the active client").
10. [R, X-11/DEC-14, P] Rates, thresholds, payout cadence and minimum payout are not to be hand-typed in HTML. PROPOSED DEFAULT (configurable): public pages render commission ranges from the active product commission policy, with a build-time or API fetch, and omit a number when no approved policy exists.
11. [C] Bangladesh law (master §15), each target market's direct-selling, consumer-protection, advertising, e-commerce, data-protection and tax rules; refund and cooling-off wording; recurring-billing disclosures; DSR and prospect-data notice (OQ-27).
12. [R, §15] Copy must state that results vary and that commissions require real sales; CTA language must not imply a purchase is required to earn (BR-GRD-03: starter kits carrying commissionable volume are warned).

### 9.2 Serving a new public route area (marketplace, member landing pages, `/join/<code>`)
| Option | How | Fit | Cost/risk |
|---|---|---|---|
| A. More static pages in `site/` | new directory + Caddy host/path; no restart for HTML | fine for brochure pages | cannot do `/join/<code>` (Caddy `file_server` 404s `/join/PHOENIX123`: the path prefix collides with the existing static `/join/` page; needs `try_files` or a `handle_path` to a dynamic origin); product/price/commission data would be hand-typed |
| B. New `(public)` route group in `apps/web` | Next App Router; reuses nonce CSP, design tokens (`design/stitch/tailwind-theme.json`), deploy pipeline and auto-deploy | **right place for marketplace, product pages, `/join/[code]`, registration** | needs shared-Caddy matcher: today README sends only `/` of network.phoyev.com to static and the rest to web; collisions to resolve: static `/join/ /faq/ /academy/ /partner-plan/ /digital-products/ /success-stories/` vs future app routes; `apps/web` has **no** public pages besides sign-in, `/privacy-request`, `/portal/signin`, `/invitation`, and its root `/` is `HomeRedirect` (staff). Auth guard behaviour for anonymous visitors on new routes must be checked in `lib/navigation.ts`/layouts (UNVERIFIED) |
| C. Public JSON API in `apps/api` | new `/v1/public/*` routes next to `/v1/public/privacy-requests` | needed for lead intake into a real CRM/lead table and referral-code resolution | tenant must be derived from the host/code server-side, never from the client body (hard rule X-08, `PROJECT_ENGINEERING_CONTEXT.md` Multi-tenancy); public routes need rate limit (`@fastify/rate-limit` is installed), zod, `Idempotency-Key`, audit event, CSRF/Origin stance |
Recommendation (PROPOSED DEFAULT, configurable): keep `site/` for brand/brochure pages only; move anything driven by data (catalogue, pricing, plans, referral landing, registration, inquiry/quotation) to option B + C so it inherits RLS, audit, permissions, tests and CI.

### 9.3 Referral-link overlap (join/PHOENIX123)
- Overlap today: only the URL prefix `/join/` and the join form. No code table, no resolver, no cookie/attribution capture, no sponsor prefill. Referral attribution must write to existing genealogy via enrolment (`gen_apply_relationship`, audit 04) rather than a new tree; sponsor must be validated server-side.
- Capture design constraints: code in path, set a first-party cookie or pass through the registration POST; unknown or deactivated code must not block joining (master §5A) but must be flagged; self-referral and duplicate-account checks (master §15) belong in PAR duplicate signals, not in the site; link/QR pages must not expose the sponsor's personal data beyond what BR-DAT-03 visibility policy allows.
- Do not store the code only in `leads.jsonl`: it is not queryable, not tenant-scoped and has no audit trail.

### 9.4 Technical and operational risks
| Risk | Detail | Mitigation (PROPOSED DEFAULT (configurable)) |
|---|---|---|
| No backups | `pgdata`, `appdata` (uploads, evidence, mail), `leadsdata` are single Docker volumes on a shared VPS; master §16 and brief require backup before structural change; transformation adds migrations that auto-run on every merge to `main` | scheduled `pg_dump` + volume snapshot off-host, restore drill, before the first transformation migration |
| Auto-deploy of migrations from `main` | forward-only SQL, applied by `migrate` before containers swap; rollback does not revert schema (`deploy.sh:44`) | expand/contract migrations, backup gate, release branch or manual approval environment on the `deploy` job |
| CI blind spots | typecheck only: no unit, integration (RLS), browser, site or lint checks; no PR trigger (push to `main` only), so unreviewed code deploys | add Postgres service + `vitest`, `node --test site/leads`, PR trigger, branch protection (UNVERIFIED current settings) |
| Supply chain | floating `postgres:16`, `caddy:2-alpine`, `node:22-alpine`; Tailwind CDN script on all pages; `ssh-keyscan` per run (no pinned host key) | pin digests, build CSS at deploy, store `known_hosts` as a secret |
| Public image | GHCR package public so the VPS can pull anonymously (`deploy/README.md` step 3): the image holds `apps/` and `packages/` source | private image + read-only pull token, or confirm repo is public (UNVERIFIED) |
| Shared host blast radius | shared Caddy and VPS belong to another product (`voltix`); changes to the shared Caddyfile are manual (`docker exec ... caddy reload`) and untracked here; HSTS and TLS settings UNVERIFIED | document and version the shared Caddy snippet; consider own edge |
| Single environment | staging only, synthetic data (README); "Not production" | decide prod topology (region, residency BR-DAT-09, AQ-04) before any real member or customer data |
| PII and consent | free-text PII in a root-owned plain file, no consent record, no retention, no DSR route, no notice | move to DB (tenant-scoped) via `/v1/public`, record consent version and timestamp, retention job, notice page; NEEDS COUNSEL |
| Spoofable rate limit | S-6; in-memory; resets on restart; single-process | key by tenant+email+IP like `signInRateLimit`; use trusted-proxy rightmost IP |
| Email absent | `sendMail` writes `.eml` only; renewal reminders, quotations, confirmations (§4, §18) cannot be delivered | provider integration is a pre-requisite for the marketplace journeys |
| Payments absent | payout adapters are sandbox + bank CSV; no customer payment adapter exists | out of this area; flag for audit 07/05 |
| Two diverging static copies | `lead.js` x2, near-identical nav/footer in 13 HTML files (Stitch export, 30-80 KB each) | shared partials or a small build step before adding pages |
| Doc drift | `deploy/README.md` Caddy block and `PROJECT_ENGINEERING_CONTEXT.md` layout omit the new pages; TD-04 stale | update with the first change |
| Compose ergonomics | `site`/`leads` not in `deploy.sh up`; manual copy of `site/` and compose on the VPS ("the CI key cannot") means repo and server can differ; `.env` deployed tag drift | extend the forced command or add a second restricted key for `site/` |
| Port/hostname coupling | fixed 6600/6601 on `172.16.1.1`; `WEB_URL` follows `DOMAIN`; sessions are host-only, so changing the host signs everyone out (README) | decide the canonical public host before issuing referral links, since links are printed on the member's materials |

### 9.5 Immediate do-not list for the next increments
- Do not add pages to `site/` that restate commission rates, ranks or earnings, and do not extend the estimator.
- Do not write new data into `leads.jsonl`; do not link it to member data.
- Do not deploy transformation migrations before a verified backup exists.
- Do not rely on the README Caddy block without checking the live shared Caddyfile (S-1).
