# Audit: Identity, tenancy and security (IAM / TEN / AUD / SUPPORT)

Scope: `apps/api/src/modules/{iam,ten,aud,support}`, `apps/api/src/lib/{auth,session,permissions,passwords,totp,web-security,http}.ts`, migrations 0002, 0003, 0006, 0007, 0040-0044, 0100-0109, 0250, 0500, 0505, `apps/web/src/features/auth`.
Method: code and SQL read directly. Docs used only for intent/decisions (`engineering/context/SECURITY_IAM_TENANCY.md`, `DECISIONS_AND_OPEN_QUESTIONS.md`, `research-completion/70_*`, `75_*`). Anything not read is marked UNVERIFIED.
Status: read-only audit; no source changed. Path format `path:line` is relative to `/home/user/network-marketing-platform/`.

## 0. Bottom line

1. The identity and tenancy plumbing is mature, hardened and reusable: three realms, server-side opaque sessions, argon2id, TOTP with replay protection, step-up, lockout, RLS-backed tenant isolation, hash-chained audit, two-person controls, API keys. It can carry the new model **with additions, not a rewrite**.
2. It has **no public identity path at all**: no self-registration, no referral-code capture, no customer account, no public catalogue/checkout surface. Every member and every customer is created by staff or by an API key. This is the single largest gap versus the new vision (J1, customer purchase workflow).
3. "Tenant" = a whole company with its own markets, roles, settings, audit chain. A one-company marketplace is **one tenant** (works), but every pre-login public surface must resolve that tenant without a client-supplied value, which today is not possible except through a client-sent slug.
4. The permission catalogue (80 strings, 11 base roles) is entirely about compensation plan operations, compliance and payouts. There is **no** permission for catalogue, quotations, subscriptions, leads/CRM pipeline, learning, marketing assets, wallet withdrawal-as-member, or commission-policy authoring by offering. These are additive catalogue entries plus base-role migrations (a proven recipe).
5. The existing docs deliberately reject customer accounts, wallets, storefront, LMS and CRM pipelines (X-03, X-13, X-16, DEC-13, K-7) and reject Bangladesh MLM (X-20, DEC-20). The new vision contradicts these. They are reported in section 6 as CONFLICTs needing a superseding ADR; Bangladesh multi-level team commission is COUNSEL-REQUIRED.

## 1. Realms and how each caller authenticates today

Realm is a column on `user_account` and `session`: `realm IN ('tenant','portal','vendor')` (packages/db/migrations/0002_tenancy_iam.sql:39, :193). Vendor accounts have `tenant_id NULL` (0002:50, :203).

| Realm | Who | Sign-in routes (API) | Home / navigation | Authority model |
|---|---|---|---|---|
| `tenant` | company staff/admins | `POST /v1/auth/sessions` (tenant slug + email + password), `POST /v1/auth/firebase-sessions` (apps/api/src/modules/iam/auth-routes.ts:151, :94) | `GET /v1/me` navigation filtered by permissions (apps/api/src/modules/iam/me-routes.ts:22-60, :117-125) | RBAC: role -> permission strings, market-scoped grants (apps/api/src/lib/auth.ts:9-16, :72-76) |
| `portal` | "distributors" = participants whose type has `can_earn` | `POST /v1/auth/portal-sessions` (password OR emailed 6-digit code), `POST /v1/auth/portal-codes`, `POST /v1/auth/portal-firebase-sessions` (auth-routes.ts:121, :129, :101) | `/portal` bottom nav Home/Earnings/Rank/Team-or-Customers/More (me-routes.ts:71-80) | No roles/permissions (me-routes.ts:105); self scope by RESTRICTIVE RLS on `app.participant_id` (0500:254-289) |
| `vendor` | platform operator staff, `tenant_id NULL` | `POST /v1/auth/vendor-sessions`, `/vendor-firebase-sessions` (auth-routes.ts:157, :108) | `/vendor` console (me-routes.ts:61) | No standing tenant data access; read-only time-boxed support session (apps/api/src/modules/support/access.ts:60-80, :107-125) |

A credential never crosses realms: `requireRealm()` (apps/api/src/lib/auth.ts:93-99), `inTenant()` refuses portal and tenant-less callers (apps/api/src/lib/db.ts:83-85), `inPortal()` requires participant (db.ts:120-127), sign-in `usable()` checks `user.realm === realm` (apps/api/src/modules/iam/sign-in.ts:123-126).

### How each persona would authenticate today

| Persona (new vision) | What exists today | Verdict |
|---|---|---|
| **Public customer** (buys SaaS/service) | Nothing. Customers are `participant` rows with a type whose `counts_as_end_customer` flag is true, created by staff/API key; they cannot sign in (portal invite requires `can_earn`, apps/api/src/modules/iam/portal-accounts.ts:71-77). Docs state it as policy: "retail customers are data subjects, not users (DEC-13)" (engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:28, :88; X-16 :58). Only unauthenticated endpoints: sign-in routes, `GET /v1/auth/firebase-config`, `POST /v1/auth/invitations/accept`, `GET /v1/openapi.json`, `POST /v1/public/privacy-requests` (auth-routes.ts:85,182; apps/api/src/modules/int/routes.ts:47; apps/api/src/modules/prv/portal-routes.ts:102). | MISSING. New customer realm or account type needed. |
| **Member / distributor** | Cannot self-register. Flow: staff `POST /v1/participants` (permission `participant.manage` or key scope `participants:write`) (apps/api/src/modules/par/participant-writes.ts:141, scopes apps/api/src/modules/iam/api-scopes.ts:13-17) -> staff records contact e-mail (needs step-up, participant-writes.ts:157) -> a different staff user `POST /v1/participants/:id/portal-account` creates an `invited` portal account (portal-accounts.ts:97-124; SoD: the person who recorded the e-mail cannot invite, :84-94) -> invitation e-mail link -> member sets password (min 12 chars) -> `active` (apps/api/src/modules/iam/invitations.ts:124-150, apps/api/src/lib/passwords.ts:9). | PARTIAL. Strong but 100 percent staff-mediated. No sign-up form, no T&C acceptance at sign-up (agreement acceptance is a staff API `POST /v1/participants/:id/agreement-acceptances`, participant-writes.ts:175), no phone, no referral code. |
| **Admin** | Staff invited by `user.manage` holder (`POST /v1/users`, apps/api/src/modules/iam/users-routes.ts:35), password + mandatory TOTP when any role has `mfa_required`; privileged grants need a second admin + step-up (grants.ts:99-119, :170-202). Tenant itself is created by vendor realm with two-person approval (apps/api/src/modules/ops/routes.ts:71-91). | WORKS. |

### Is there public self-registration? No.
- No route creates a `user_account` without an authenticated staff/vendor actor or the vendor bootstrap script. `INSERT INTO user_account` appears only in `iam/users.ts:61`, `iam/portal-accounts.ts:106`, vendor-users, tenant provisioning and seed (grep of `apps/api/src`; seed at apps/api/src/seed.ts:70).
- No referral/join code exists in API or web: a grep for referral/join/signup in `apps/api/src`, `apps/web/src`, `packages/db/migrations` returns only unrelated hits (test fixture words and a label map `link: 'Referral link', code: 'Referral code'` in apps/web/src/features/orders/format.ts:46). The only attribution concept is **order** attribution hints `link`/`code`/`servicing` with `orders.attribution_precedence` setting having NO default (apps/api/src/modules/ord/attribution.ts:9-21).
- Placement (sponsor) is chosen at enrolment by staff/key via `positionBody` inside `enrolmentBody` (apps/api/src/modules/par/schemas.ts:43-54); a self-referral safeguard exists only as a staff SoD test (`SOD_SELF_APPROVAL`, apps/api/src/modules/par/participants.test.ts:148-150).

## 2. Firebase sign-in

- Optional (all four `FIREBASE_*` env or none; partial config refused at start) (apps/api/src/config.ts:95-100, :155-162). Disabled -> 404 `FIREBASE_DISABLED` (apps/api/src/modules/iam/firebase.ts:38-48).
- Verification: RS256 only, issuer/audience = project, `maxTokenAge` 3600 s, requires `exp,iat,sub,auth_time`; providers limited to `google.com` and `password`; refuses Identity Platform tenant tokens; requires `email_verified === true` (firebase.ts:50-99).
- **It is a second credential for an EXISTING platform account, not an identity source.** First Firebase sign-in must also supply the account's platform password; only then is `user_account.firebase_subject` bound (iam/sign-in.ts:158-228; 0250_firebase_identity.sql:8-14: unique per (realm, tenant, subject)). An e-mail match alone never opens an account (sign-in.ts:205-211).
- Web `FirebaseSignIn` can call `createUserWithEmailAndPassword` + `sendEmailVerification` (apps/web/src/features/auth/firebase-sign-in.tsx:231, "Create account, or send the link again"), but that only creates a Firebase user; the API still answers `INVALID_CREDENTIALS`/no-account unless the platform already has an account (firebase-sign-in.tsx:79-81 `failureMessage`). So Firebase today is **not** a registration path.
- No phone/OTP provider allowed (allow-list firebase.ts:23). No social login beyond Google. Session after Firebase is the same HttpOnly cookie session (firebase-sign-in.tsx header comment; session.ts:52-55).

## 3. Sessions, MFA, step-up

| Item | Fact (evidence) |
|---|---|
| Session | Opaque 32-byte token, only SHA-256 stored (`session.token_hash`, 0002:190; lib/session.ts:10-16). Cookie `nmp_session` HttpOnly, SameSite=Strict, Secure unless `COOKIE_SECURE=false` (session.ts:11, :52-55). |
| Opening sessions | `nmp_app` cannot INSERT/UPDATE sessions directly; only SECURITY DEFINER `auth_open_session` (AAL1) and `auth_elevate_session` (0041:5, :11-30; 0040:49-77; 0500:76-134). DB hard cap 720 minutes (0041:17), config default 720 (apps/api/src/config.ts:67). Idle 30 min default (config.ts:68; session.ts:124-135). |
| Rotation | Token replaced on MFA verification (ASVS V3.2.1) (session.ts:68; 0040:71-76). |
| Revocation | Trigger revokes sessions when a user leaves `active` or tenant archived (0040:94-107). |
| MFA | TOTP only (`mfa_credential.type CHECK ('totp')`, 0002:222). 160-bit secret, window +/-1 step, replay blocked via `last_used_step` (apps/api/src/lib/totp.ts:23-31; iam/mfa.ts:72-80). Secret sealed with `SECRET_ENCRYPTION_KEY` (mfa.ts:55). No recovery/backup-code implementation found (grep `recovery|backup code` in `iam/` and `lib/`: none) - treat as UNVERIFIED-absent. |
| Who must use MFA | Vendor realm always (session.ts:180; sign-in.ts:90); tenant users with any role `mfa_required` (sign-in.ts:92-98); **portal: optional** (sign-in.ts:91). Role MFA flag forced on for `PRIVILEGED_PERMISSIONS` + `participant.unmask` + `case.bank_detail.create` (permissions.ts:102-136, :142-144). |
| Forced enrolment | While MFA pending, every route except me/MFA/sign-out answers 403 `MFA_ENROLMENT_REQUIRED`/`MFA_VERIFICATION_REQUIRED` (auth.ts:50-65; mfa-routes.ts:37-52). |
| Step-up | `assertStepUp()` / `requireStepUp()`: TOTP verified within `STEP_UP_MAX_AGE_SECONDS` default 600 (auth.ts:79-85; config.ts:69). Used on ~35 route files (grep: money, payouts, plan activation, grants, API keys, tenant go-live, participant contact e-mail, tax/year-end, privacy decisions). Portal "step-up" is a **password re-auth** (`POST /v1/auth/sessions/current/reauth`) via `auth_reauth_session` (auth-routes.ts:135-144; sign-in.ts:262-297; 0500:137-150); portal TOTP enrolment itself requires that re-auth (mfa-routes.ts:41-43). |
| Lockout | 5 failures / 15 min per account key, reserved before argon2 check, per advisory lock; separate key for portal vs staff and for MFA (`mfa:<user>`) (config.ts:70-71; iam/attempts.ts:12-20; sign-in.ts:61-63; mfa.ts:108-120). |
| Rate limits | Global 600/min per session or IP; sign-in 10/min per IP and per account (config.ts:74-75; lib/web-security.ts:42-60, :72-89 [line UNVERIFIED: file has 84 lines]). **In-memory per process** (web-security.ts:43 `shortcut:` comment) - breaks on >1 API node. |
| CSRF | `X-Requested-With` required on every unsafe method except API-key bearer and signed webhooks (web-security.ts:26-40). No CORS granted. |
| Password policy | Length 12-256, no breached-list check (`shortcut` comment) (passwords.ts:8-9). argon2id library defaults (passwords.ts:5-6). Hidden hash timing for unknown users (passwords.ts:15-25). |
| E-mail transport | **File drop only**: `sendMail` writes `.eml` into `MAIL_DIR` (apps/api/src/lib/mailer.ts:18-30; config.ts:77 `shortcut: ... add an SMTP transport before any hosted deployment`). Invitations and portal sign-in codes (both depend on it) cannot reach real inboxes today. |
| Portal code sign-in | 6 digits, TTL 10 min, 5 attempts, 60 s cooldown, 20/day, hash bound to row id (iam/sign-in-codes.ts:12-19, :22-44, :66-76; 0500:156-168). Constants are hard-coded `shortcut`s, not settings. |
| SMS/phone | None anywhere in IAM. Contact is `participant.contact jsonb` with `email` only used for identity (0200 participant; portal-accounts.ts:76). Vision requires phone at registration: new field/verification. |

## 4. Tenancy: how the tenant is bound

- `tenant(id, legal_name, slug UNIQUE, region, isolation_tier pooled|dedicated, db_route, state provisioning|implementation|live|archived, dpa_document_id)` (0002:7-18). `market(tenant_id, code, currency, minor_unit, time_zone, languages, market_pack, state draft|live|suspended)` (0002:20-34). **Market = country/currency/regulatory unit, not a product line.**
- Tenant id is **never accepted from a request body/header after sign-in**: it comes from the session row (`resolveAuth`, session.ts:202; `withTenant()` sets `app.tenant_id` GUC, packages/db/src/pool.ts:76-94; X-08 rule). Every tenant table has `ENABLE`+`FORCE ROW LEVEL SECURITY` via `apply_tenant_rls` (0006:5-10); app role `nmp_app` has no BYPASSRLS/DDL (engineering/PROJECT_ENGINEERING_CONTEXT.md "Multi-tenancy").
- **At sign-in the tenant IS client-supplied**, as a slug in the body: `tenantSignInBody = { tenant, email, password }` and web form field "Company" (auth-routes.ts:19; apps/web/src/features/auth/sign-in-form.tsx:25-30, :139-140). `auth_find_user(realm, slug, email)` resolves it (0500:53-70). Invitation links prefill the slug (invitations.ts:58-60). **No code anywhere defaults the tenant** (grep `DEFAULT_TENANT|default tenant`: none). "Phoyev" appears only in deploy/site domains (deploy/README.md:17-21; docker-compose.yml:93-102; site/Caddyfile:14-28), not as a tenant constant.
- Email uniqueness: staff `(tenant_id,email) WHERE realm='tenant'`; portal `(tenant_id,email) WHERE realm='portal' AND state<>'deactivated'`; one open portal account per participant (0500:21-25). So the same e-mail can be staff and member in one tenant, as separate accounts.
- Provisioning is a heavy vendor-realm, two-person workflow: create (needs `dpa_document_id`, >=1 market, first admin, optional second admin) -> second vendor approves -> `implementation` -> go-live blocked until breach contact recorded and per-market launch checklist items (licence evidence, payout provider, payment provider, tax config, agreement versions, data region, plan variant, pack rules, ...) (apps/api/src/modules/ops/routes.ts:34-50, :83-91; ops/provisioning.ts:141-150; apps/api/src/modules/ten/checklist.ts:26-48). Seed creates two demo tenants `acme`, `globex` (apps/api/src/seed.ts:30-33).
- Public pre-login tenant resolution exists in exactly one place: `tenant_by_slug(p_slug)` SECURITY DEFINER (system realm; refuses provisioning/archived) used by the public privacy form that takes `tenant` in the body (0500:240-250; prv/portal-routes.ts:19-29, :102-109).
- Vendor access to tenant data: support session only; tenant admin approves; read-only; every access audited in both logs (0002:145-184; support/access.ts:60-125; support/index.ts:5-8).

### What this means for a one-company marketplace
- **Single tenant is a supported configuration**; multi-tenant machinery (vendor realm, support sessions, region/isolation tier, DPA evidence, go-live checklist) becomes overhead the company still has to satisfy once. Do not rip it out: it is the RLS backbone.
- Public flows (`company.com/join/CODE`, catalogue, checkout, customer sign-in) need a **server-side tenant resolver** (host -> tenant, or single configured tenant) with a new SECURITY DEFINER lookup in the `tenant_by_slug` style. Current sign-in forms ask the user to type the company slug; that must be hidden/fixed for members and customers (an `?tenant=` hint already exists in the web, apps/web/src/lib/navigation.ts:65-76).
- `market` stays a regulatory/country dimension; it must not be reused as "offering". Role scoping by `market_ids` (auth.ts:72-76) is useful for country managers, not for product ownership. `brand_ids` on `role_assignment` exists (0002:117) but is unused except a delete guard (apps/api/src/modules/ten/brands.ts:55; grep: no other API use): a ready hook for "product-line/offering scoped roles" if wanted.

## 5. Permission catalogue and roles (what actually exists)

- 80 permission strings in one typed array `PERMISSIONS` (apps/api/src/lib/permissions.ts:10-91), pinned against migrations by `permissions.test.ts` (TS-36 fixture :28, :53, :128). Domain groups: IAM/settings/market (`user.manage`, `settings.*`, `market.*`, `integration.*`), import/mapping/compliance, participants/genealogy, cases, plan/run/period/commit, ledger/payout/tax, privacy, migration/export, dashboard.exec.
- **Money-adjacent permissions that exist**: `ledger.read`, `ledger.export`, `payout.read/prepare/approve/reconcile/hold`, `tax.manage/read/forms`, `case.adjustment.*`, `case.write_off.*`, `case.bank_detail.*`, `case.returned_payment.*`, `run.commit`, `period.close`.
- 11 base roles seeded at tenant_id NULL, `is_base`: Tenant admin, Commission analyst, Plan administrator, Finance approver, Payout officer, Compliance officer, Support agent, DPO, Implementation consultant, Executive read-only, Integration (permissions.ts:160-241; 0007:7-18; later increments update role rows by name: 0106, 0206, 0304, 0405, 0505, 0606, 0703).
- Custom tenant roles: `createRole` (iam/roles.ts:84), cannot reuse a base name, MFA forced when permissions require it. Grants: non-privileged and self-covering grants are immediate; privileged ones become `role_grant_request` needing a second admin with step-up; grantee cannot approve own (iam/grants.ts:99-119, :149-153, :176-178; 0007:23-41).
- Privileged (second-admin) set = 27 permissions (permissions.ts:102-130).
- Enforcement style: route `preHandler` `requireRealm` + `requirePermission` + optional `requireAllMarkets`/`requireStepUp`; RLS as backstop; API keys carry scopes only (`compliance:read`, `participants:write`, `orders:write`, `ledger:export`, `exports:full`) and bypass sessions entirely (iam/api-scopes.ts:10-21; iam/api-key-auth.ts:62-128; lib/db.ts:76-81).
- Portal sweep: a test sweeps every non-portal route with a portal session (engineering/MASTER_PROJECT_MEMORY.md B5 contracts "T-B5-40"; test file apps/api/src/modules/comp/portal.test.ts - sweep itself UNVERIFIED by me). New staff routes/tables must keep that invariant.

### Gap map: new admin nav -> existing permission surface
| New admin area | Existing permission(s) | Gap |
|---|---|---|
| Overview | `dashboard.exec` | OK to extend |
| Products / Services / Orders / Subscriptions / Quotations | `order.read`, `product.manage` (ingest-side product reference only; see apps/api/src/modules/ord - UNVERIFIED depth) | No catalogue/plan/quotation/subscription/delivery-team permissions |
| Members, Network | `participant.read/manage/terminate`, `genealogy.read` | Reusable |
| Customers | `participant.read` (customers are participants) | No customer account admin |
| Commissions | `plan.*`, `run.*`, `override.approve`, guardrails | Plan is one tenant plan per market; no per-offering policy authoring permission |
| Wallet and Withdrawals | `payout.*`, `case.bank_detail.*`, `ledger.read` | Member-initiated withdrawal request not a permission concept (payout is batch-prepared by staff) |
| Marketing Resources / Learning / CRM | none (`document` class set fixed: evidence, agreement, tax_form, export, sensitive_id, disclosure; packages/db/migrations/0004_import_compliance.sql:7) | New permissions + new document class(es); `assert_document_referenceable` allows one reference by its uploader (0200_b2_participants.sql:62-70) so it cannot serve shared marketing assets as is |
| Reports | `compliance.read`, `export`, `export.full`, `ledger.export` | Revenue/MRR/ARR reports need new read model + permission |
| System settings | `settings.manage`, `settings.approve` | Reusable (versioned, approval for money keys; ten/routes.ts:99-198 [line UNVERIFIED: file has 165 lines]) |

## 6. Conflicts with the new vision (each needs a superseding ADR)

| # | Existing position (evidence) | New vision | Severity |
|---|---|---|---|
| C1 | DEC-13 / X-16: customers are not users; no customer accounts or storefront screens (DECISIONS:28, :58, :88) | Customers register/login, pay, access product, manage subscriptions | HIGH |
| C2 | X-03 / DEC-03 / K-7: no wallets, stored value; "earnings balance owed by the tenant", derived from ledger (DECISIONS:45, :78, :392) | "Wallet & finance", available balance, withdrawals | HIGH (reconcilable: derived-balance wallet UI over ledger is not stored value; counsel Q-2 still open) |
| C3 | X-13 / DEC-01 / DEC-06: no native storefront, LMS, CRM pipelines, marketing automation - integrate or drop (DECISIONS:55, :76, :81) | Marketplace, LMS, CRM pipeline, resource center built natively | HIGH |
| C4 | X-01: no income projections/leaderboards/targets/streaks; BR-HON-01 (DECISIONS:43; MASTER_PROJECT_MEMORY "never built") | Dashboard "network performance", team growth, earnings widgets | MEDIUM (design within real-payout-only rule) |
| C5 | X-20 / DEC-20: do not sell to Bangladeshi MLM operators; no Bangladesh MLM pack (DECISIONS:62; research-completion/70:15-18, :74-80; 75: score 1.45 for MLM operators) | Founder targets Bangladesh and "other markets" with referral/team commissions | CRITICAL - COUNSEL-REQUIRED. Doc 70 says a single-level affiliate may fall outside the 2013 Act only if counsel agrees (AQ-BD-01), and a Bangladesh pack would block rules paying on a recruit's recruits (70:78). Team/override commission is exactly that. |
| C6 | X-05 / BR-PLN-05: no tenant-specific code branches; extension only through expressions | "Admin adds offerings without developer changes" - aligned only if config-driven | LOW (compatible if per-offering policy is data) |
| C7 | E-ADR-10 style hard-coded limits (session 720 DB cap, codes TTL, rate limits) | Mobile-first "effortless" member UX | MEDIUM (see hazards) |
| C8 | Password min 12 chars + mandatory re-auth patterns tuned for staff/compliance | Simple, mobile registration for mass members | LOW-MEDIUM (policy choice; no breached-password check yet) |
| C9 | Portal realm has `can_earn`-gated eligibility and staff-created accounts (portal-accounts.ts:71-77) | Members self-register with a referral code | HIGH (new trust model: who approves, KYC, compliance gating) |

## 7. What works (verified in code)
- Realm separation enforced in guards, DB helpers and DB functions; a tenant user is invisible to vendor realm and vice versa (0006:20-23; 0040:15-24).
- Credentials only reachable by their own user via RLS (`acting_user` policy, 0040:15-24); session identity pinned by trigger (0040:32-43; 0041).
- Sign-in anti-enumeration: uniform failures, dummy hash, audited only for existing accounts (sign-in.ts:78-87; passwords.ts:15-25).
- Lockout counted before slow checks; MFA code lockout separate (attempts.ts; mfa.ts:108-120).
- TOTP replay protection and token rotation at MFA.
- Two-person controls at several layers: role grants (SEC-27), vendor second person (0043-0044), approvals table `CHECK (approver_id <> preparer_id)` (0002:70) and actor-bound inserts (0107, 0108), portal invitation vs contact-recorder SoD.
- Audit: per-tenant hash chain with DB-assigned `seq`, `prev_hash`, `hash`; update/delete forbidden (0003:51-62, :77-84); vendor chain separate (0003:30-47); chain verification SQL (0003:88-104) and API (apps/api/src/modules/aud/routes.ts:54); audit export with row cap; refused vendor requests logged in both logs (support/access.ts:107-125).
- Idempotency-Key on creating POSTs (e.g. portal-accounts.ts:139-143).
- API keys: hash-only, scopes, IP allow-list, per-key rate tier, rotation, SSRF-safe webhooks (0102; iam/api-key-auth.ts).
- Web: CSP nonce per page, Firebase sources only on auth pages (apps/web/src/proxy.ts:18-27), safe `next` redirect validation (apps/web/src/lib/navigation.ts:34-45).

## 8. What is incomplete or a known shortcut
- No self-registration, referral capture, phone, customer account, public catalogue (sections 1-2).
- E-mail is a file drop (`mailer.ts:18`, `config.ts:77`); no SMTP/SMS/WhatsApp transport. Blocks invitations, sign-in codes, renewal reminders.
- Rate limits in memory (`web-security.ts:43`); Redis exists in the dev stack but is not used here.
- No breached-password list (`passwords.ts:8`). No recovery codes. Portal MFA optional.
- Portal sign-in code TTL/cooldown are constants, not settings (sign-in-codes.ts:10-18).
- Audit chain takes a **tenant-wide advisory lock per audit insert** (`pg_advisory_xact_lock('audit.audit_event:'||tenant_id)`, 0003:56). In a single-tenant marketplace every audited write (each sale, subscription event, login) serialises on one lock; MASTER_PROJECT_MEMORY records the ledger has a similar per-market lock (B4 contracts). Throughput risk at marketplace volumes: UNVERIFIED by load test.
- Portal TOTP/step-up: password re-auth only for the portal (auth-routes.ts:135-144).
- Support-session scope excludes write permissions by design (support/sessions.ts:16-17, :38).
- Open items recorded in memory: TK-B6-20 security backlog re-review not done; several SEC-B*-n fixes "in tree, not re-reviewed or browser-checked" (engineering/MASTER_PROJECT_MEMORY.md B-MKT/B6/B5 "Open"). Treat security posture as not independently re-verified end to end.
- Web `/portal` has Home/Earnings/Rank/Team|Customers/More only; none of the new member nav (Marketplace, My Sales, Learning, Marketing Resources) (me-routes.ts:71-80).

## 9. Reusable assets for the Digital Product and Services model
| Asset | Reuse |
|---|---|
| Realm + session + cookie + step-up machinery (`lib/auth.ts`, `lib/session.ts`) | Add a 4th realm `customer` (or reuse `portal` with a participant of customer type) via the same `auth_open_session` pattern; keep `realm CHECK` in migration |
| `portal` self-scope RESTRICTIVE RLS pattern (0500:254-289) | Template for member "my sales / my customers / my wallet" and customer "my subscriptions" tables: add `portal_self`-style policies on every new per-owner table |
| Participant model with type flags (`can_earn`, `counts_as_end_customer`, `can_sponsor`) (0200:86-93) | Members and customers already model as participants; add types by data (flags immutable, new code per change, approval by second person) |
| Staff invite/accept/e-mail-token flow (`invitations.ts`) | Basis for member email verification and "set password" after self-registration |
| Portal emailed one-time code sign-in (`sign-in-codes.ts`) | Low-friction mobile login for members/customers once SMTP/SMS exists |
| Firebase federation as extra login (Google) | Keep as convenience login; add create-account path server-side if desired |
| `tenant_by_slug` SECURITY DEFINER (0500:240-250) | Pattern for public host->tenant resolution |
| Public form with per-tenant+email rate limit (prv/portal-routes.ts:29, :101-109) | Template for public lead/inquiry/quotation forms |
| RBAC catalogue + `renderBaseRoleUpdate` migration recipe + `permissions.test.ts` pin | Add new permissions/roles safely and test-pinned |
| Second-person/approval primitives (`approval`, `role_grant_request`, `decideWithSod`, `ten/sod.ts`) | Withdrawal approvals, commission-policy approval, refund approval |
| Settings with versions, effective dates and approval (`ten/settings*.ts`, `routes.ts:99-198`) | Store configurable business rules (eligibility windows, refund policy) as approved settings - never hard-coded (X-11) |
| API keys/scopes + signed webhooks + outbox | Payment-provider webhooks, external fulfilment, delivery-team integrations |
| Hash-chained audit + export + `recordAudit` in the same transaction | Required audit trail for sales, commissions, refunds, withdrawals |
| Idempotency middleware (`lib/idempotency.ts`) | Duplicate-purchase and double-callback protection |
| Vendor support session model | Keep for platform-operator access; gives the "no standing access" story |
| Web auth components (`features/auth/*`, CSP, safeNext) | Reuse for member/customer sign-in and sign-up pages |

## 10. Backward-compatibility hazards (existing members, referral relationships, financial records, commission history)
1. **`participant` is never deleted** and only merges (`participant_guard`, 0200_b2_participants.sql:180); `position`/`relationship` are bitemporal append-only; ledger/results append-only (X-24). Any "member" redesign must be a **layer on participant/position/relationship**, not a new member table; migrating genealogy would break placement paths and the ledger FKs.
2. `user_account` identity guard: `(realm, tenant_id, participant_id)` can never change (0500:29-37). A 4th realm needs a widened `realm` CHECK on `user_account` and `session` (0002:39, :193) - an ALTER of a constraint on hot auth tables; plan with `NOT VALID` + validate.
3. `role_assignment_staff_only` trigger forbids roles on portal accounts (0500:40-48). Any member-with-permissions feature (e.g. team leaders reviewing) must not break this; use self/downline scope instead of roles.
4. Portal `portal_self` RESTRICTIVE policies are attached **per table** and are no-ops when `app.participant_id` is unset (0500:254-289). Every new table that holds member-owned or customer-owned data must add one, or a portal session could read it if a route mistakenly uses `inTenant`. The sweep test guards routes, not tables.
5. Existing e-mail uniqueness model: one open portal account per participant and per e-mail (0500:22-25). Self-registration that creates a participant and an account atomically must handle e-mail already present as a staff account or deactivated portal account (re-invitation creates a new row by design, D-B5-05).
6. `idp_subject` UNIQUE `(realm, idp_subject)` and `local:<uuid>` values for local accounts (0002:51; users.ts:60-64). A new IdP link must not reuse `idp_subject` (Firebase uses its own column for that reason, 0250:1-4).
7. Money/audit tables append-only with triggers (`forbid_mutation`); reversals/refunds must be new rows. Wallet "balance" must stay derived from `posting` (X-03) unless a superseding ADR changes policy; changing it would invalidate the B4 reconciliation invariants (engineering/MASTER_PROJECT_MEMORY.md B4).
8. Base roles are changed by **name-keyed UPDATE migrations** (0106, ..., 0703). Renaming a base role or changing semantics silently breaks every tenant's existing `role_assignment` rows and the TS-36 fixture. Add new roles; do not rename.
9. API keys' scopes require the minter to hold the underlying permissions for all markets (api-scopes.ts:7-9). New scopes (catalog read, order write) need the same mapping or key issuance will fail.
10. Sessions: DB hard cap 720 min and default 30 min idle apply to portal too (0041:17; config.ts:67-68). Raising member/customer session length for mobile needs a migration of `auth_open_session` (per-realm cap) and a documented risk decision (comment ties 720 to NIST AAL2 reauth bound, 0041:7-10).
11. Migration numbering ranges are reserved per increment (MASTER_PROJECT_MEMORY "Migration ranges": V1 0800-0899); the transformation needs a new range and must never edit applied migrations (several environments are at different levels: nmp_dev/e2e/test at 0510-0705, per MASTER_PROJECT_MEMORY). Checksum refusals are already known to occur after in-place edits.
12. Portal visibility rules already enforce BR-HON-01 (no leaderboards/targets). New "network performance" widgets must not violate the existing refused-content test (`apps/web/src/refused-content.test.ts` exists; contents UNVERIFIED).
13. Participant contact is a JSON blob erased on pseudonymisation (`participant_pseudonymised` CHECK, 0200); a member whose participant is pseudonymised can no longer sign in (`participant_active`, 0500:61). Any CRM/lead data linked to people needs the same erasure story (privacy module B5).
14. Tenant provisioning and go-live checklist items are mandatory per market (licence evidence, payout provider, ...). Introducing new markets or going live for the marketplace will require satisfying them; they cannot be bypassed in app code.

## 11. Security and compliance observations for the new model (design inputs, not conclusions)
- Self-referral and fake-account fraud: duplicate detection signals exist at enrolment (hashed identity/payment/address/device; SEC-43, par/signals) but only on the staff path; a public sign-up needs rate limits, e-mail/phone verification, device signals and a hold state before commissions accrue. "Recruitment-only commission" prevention must be a plan/guardrail rule, and guardrails exist (cpl module) but are configured per tenant with no shipped defaults (X-11).
- Customer personal data is covered by the privacy module (DSAR, erasure) for participants; customers who become accounts add credentials and payment references to the data map.
- Bangladesh: `research-completion/70` cites a 2013 licensing Act, no licences since 2015, e-commerce guideline barring MLM through digital commerce, 2025 central-bank circular, and a 10 percent withholding (secondary source). All **screening grade, not reviewed by counsel**. Every one of these is COUNSEL-REQUIRED before any Bangladesh team/override commission feature is enabled. The doc's own mitigation is a market-level "single-level only" block, which the guardrail model can express (70:78).
- Data protection law citations in doc 70 section 3 include an unresolved Ordinance-vs-Act conflict (C-BD-1) - COUNSEL-REQUIRED.

## 12. Recommended follow-ups (for the synthesis stage; proposals only)
- ADR set superseding DEC-13/X-16, X-03 (derived wallet), X-13, X-20 with counsel gates; keep X-01, X-11, X-23, X-24.
- Identity additions: `customer` realm or typed participant accounts; public sign-up with referral-code capture stored on the account/participant as an attribution event (not as plan placement) - PROPOSED DEFAULT, needs business confirmation; phone/OTP channel; real mail/SMS transport; Redis-backed limiter; tenant resolver by host.
- Permission additions in a new migration range with base-role updates and pinned tests.
- Per-realm session policy settings (idle/absolute, MFA requirement) as tenant settings with approval, replacing hard-coded values - values PROPOSED DEFAULT only.
- Load-test the audit-chain lock under marketplace write rates before committing to one tenant chain.
