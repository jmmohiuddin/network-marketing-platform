# Audit 03: identity, tenancy and security (apps/api iam, ten, support; lib auth/session/permissions/passwords/totp/web-security/secret-box/idempotency)

Audit date 2026-11-30. Branch `claude/great-maxwell-qfh04p`. Read-only audit: no test was run in this audit; pass/fail figures are quoted from `engineering/DEVELOPMENT_PROGRESS.md` and marked as such. Anything not verified in code is marked UNVERIFIED.
Conventions: paths relative to repo root; `api/` = `apps/api/src/`; `mig NNNN` = `packages/db/migrations/NNNN_*.sql`; `iso` = `apps/api/test/isolation/`; `RM` = `apps/api/test/authz/role-matrix.test.ts`; `db-iso` = `packages/db/test/isolation.test.ts`. Requirements source: `engineering/transformation/MASTER_PROMPT.md` (§1-§20).

## 1 Purpose and maturity

- Purpose: the trust layer of a multi-tenant compensation back end. Three realms (`tenant` staff, `vendor` operators, `portal` distributors), server-side opaque sessions, argon2id passwords, TOTP MFA with step-up, RBAC by permission strings with market scope, dual control on privileged grants, vendor access only through tenant-approved support sessions, Postgres RLS as the isolation backstop, hash-chained audit.
- Maturity: HIGH for what it does. All 18 release-A and the B1..B-MKT IAM requirements are implemented; the security reviews are recorded as fixed (BUG-001..014, 031; SEC-B2-1..5, SEC-B4-1..7, SEC-B5-1..6, SEC-BM-1..3 in `engineering/BUG_REGISTER.md`). Quoted from `DEVELOPMENT_PROGRESS.md` B-MKT figures (2026-11-20): 257 files, 5602 tests passed, 0 failed, isolation 2534 cases, role-matrix 42 pass. Not re-run here.
- Fit to the new model: LOW. Everything assumes the buyer is the company, distributors are staff-enrolled data subjects with an invited portal login, retail customers are data subjects not users (DEC-13, X-16), and no part of the system is open to anonymous registration. No public join, no buyer identity, no public product area exists (section 7).
- Known soft spots recorded in code as `shortcut:` comments: in-memory API rate limiter (`api/lib/web-security.ts` registerRateLimit), no breached-password check (`api/lib/passwords.ts:6`), mail is a file drop (`api/config.ts` MAIL_DIR), numeric limits are engineering defaults (E-ADR-10).

## 2 Inventory

### 2.1 Files (line counts by `wc -l`)

| Area | Files |
|---|---|
| `api/lib` | `auth.ts` (153: AuthContext, requirePermission/Realm/StepUp/AllMarkets, marketScope), `session.ts` (223: token hash, cookie, `resolveAuth`, `elevateSession`), `permissions.ts` (305: 80 PERMISSIONS, 27 PRIVILEGED, BASE_ROLES, seed renderers), `passwords.ts` (argon2id, 12-char minimum), `totp.ts` (otplib, window 1, replay step), `secret-box.ts` (AES-256-GCM v1 seal/open with AAD context), `web-security.ts` (CSRF header, API limiter, `signInRateLimit`), `idempotency.ts` (88), `db.ts` (`inTenant`/`inVendor`/`inPortal`/`inOwnRealm`), `audit.ts` |
| `api/modules/iam` (34 files) | sign-in (`sign-in.ts`, `auth-routes.ts`, `sign-in-codes.ts`, `firebase.ts`, `attempts.ts`), MFA (`mfa.ts`, `mfa-routes.ts`), users and invitations (`users*.ts`, `invitations.ts`), roles and grants (`roles.ts`, `grants*.ts`, `admins.ts`), vendor users (`vendor-users*.ts`, `second-person.ts`), API keys (`api-keys*.ts`, `api-key-auth.ts`, `api-scopes.ts`), portal accounts (`portal-accounts.ts`), `me-routes.ts`, `related-parties.ts`, `realm.ts`, `mail-locale.ts` |
| `api/modules/support` | `access.ts` (in-session hook), `requests.ts`, `decisions.ts`, `sessions.ts` (scope catalogue), `routes.ts`, `expiry.ts` (job), `vendor-tx.ts`, `vendor-idempotency.ts` |
| `api/modules/ten` | settings (`settings.ts`, `settings-write.ts`, `change-requests.ts`, `versions.ts`, `timeline.ts`), markets/brands/calendars (`markets.ts`, `brands.ts`, `calendars.ts`, `market-routes.ts`), go-live (`go-live.ts`, `checklist.ts`), `sod.ts`, `scope.ts` |
| Tenant provisioning (outside scope, cross-ref) | `api/modules/ops/{routes,provisioning,tenant-creation}.ts`; bootstrap `api/scripts/create-vendor-user.ts`, `api/seed.ts` |
| Web (cross-ref) | `apps/web/src/features/auth/*`, `apps/web/src/proxy.ts` (CSP nonce per request), `apps/web/src/lib/navigation.ts`, `lib/csp.ts` |
| Static public sites (separate from the app) | `site/leads/server.mjs` (POST /api/lead, JSONL file, in-memory 5/min/IP limit), `site/network.phoyev.com/join/index.html`, `site/Caddyfile` |

### 2.2 Tables (migration)

| Table | Notes |
|---|---|
| `tenant` (0002) | `slug` unique, `state` provisioning/implementation/live/archived, RLS own row only (E-ADR-19) |
| `user_account` (0002, 0040-0044, 0250, 0500, 0702, 0011) | `realm` tenant/portal/vendor; `participant_id` (portal, CHECK `(realm='portal') = (participant_id IS NOT NULL)`, 0500); `firebase_subject` (0250); `locale` (0702); `work_region` (vendor, 0011); state invited/active/locked/deactivated; identity guard trigger pins realm/tenant/participant |
| `password_credential`, `mfa_credential` (0002) | no tenant_id; follow their user; `mfa_credential.last_used_step` for TOTP replay |
| `session` (0002, 0041, 0500) | token_hash only; created only through `auth_open_session` (max 720 min, AAL1); assurance changed only through `auth_elevate_session` / `auth_reauth_session` |
| `login_attempt` (0002) | no privilege for `nmp_app`; accessed through `auth_count_recent_failures`, `auth_record_login_attempt` |
| `user_invitation` (0007, 0042) | token SHA-256, `used_at`, `revoked_at`, `created_by` |
| `role`, `role_assignment`, `role_grant_request`, `approval` (0002, 0007) | `approval` CHECK `approver_id <> preparer_id`; assignments carry `market_ids uuid[]`, `valid_from/to`, `approval_id` |
| `support_session` (0002, 0010) | states requested/approved/denied/active/expired/ended; policies restrict vendor to request and end |
| `portal_sign_in_code` (0500) | hash only, attempts 0..5, used once |
| `service_account`, `api_key` (0102) | key_hash UNIQUE, scopes, rate_tier, ip_allow cidr[], expires_at, revoked_at, rotated_from_id |
| `idempotency_key` (0003/0005) | (tenant_id, key, route) |
| `audit.audit_event`, `audit.vendor_event` (0003) | insert-only schema, per-tenant chain; vendor stream has no tenant_id (E-ADR-06) |
| `tenant_setting_version`, `setting_change_request`, `market`, `brand`, `calendar`, `period`, `market_checklist_entry`, `market_go_live_request` | ten module data (0002, 0100, 0101) |

DB roles: runtime `nmp_app` (no BYPASSRLS, no DDL, owns nothing, asserted by `packages/db/test/migrations.test.ts` "runtime role nmp_app"); migrations run as owner. Context functions `app_tenant_id()`, `app_realm()`, `app_user_id()`, `app_participant_id()`, `app_session_realm()` (0001, 0040, 0500). Realm contexts in `packages/db/src/pool.ts`: `withTenant`, `withVendor`, `withSystem` (set_config transaction-local).

### 2.3 Routes (all under `/v1`; guard = what the route checks)

| Group | Routes | Guard |
|---|---|---|
| Sign-in (public, rate limited per IP and per account) | `POST /auth/sessions`, `/auth/vendor-sessions`, `/auth/portal-sessions` (password or 6-digit code), `/auth/portal-codes` (always 202), `/auth/firebase-sessions`, `/auth/portal-firebase-sessions`, `/auth/vendor-firebase-sessions`, `GET /auth/firebase-config`, `POST /auth/invitations/accept` | `signInRateLimit`; body `tenant` = slug |
| Session | `DELETE /auth/sessions/current`, `POST /auth/sessions/current/{mfa,step-up,reauth}`, `POST /auth/mfa/totp`, `/auth/mfa/totp/confirm`, `GET /me`, `PUT /me/locale` | session; `allowPendingMfa` on enrolment/verify/me/sign-out; reauth and locale portal only |
| Users and roles | `GET/POST /users`, `GET /users/:id`, `POST /users/:id/{invitation,deactivate,role-assignments}`, `GET/POST /roles`, `POST /role-assignments/:id/revoke`, `GET /role-grant-requests`, `POST /role-grant-requests/:id/decision` | tenant realm + `user.manage`; roles POST needs all markets; decision and revoke/deactivate of privileged need step-up |
| Related parties | `GET/POST /users/:id/related-participants`, `POST /users/:id/related-participants/:rid/withdraw` (`iam/related-parties.ts:87-110`) | `user.manage` for all markets; D-B4-11 |
| Vendor users | `GET/POST /vendor-users`, `POST /vendor-users/:id/{approve,reject,invitation,deactivate}` | vendor realm; step-up on invite/approve/reject/deactivate; second-person rule |
| API keys | `GET /api-keys/options`, `GET/POST /service-accounts`, `POST /service-accounts/:id/{disable,keys}`, `POST /api-keys/:id/{rotate,revoke}` | `integration.manage` for all markets; step-up on disable/mint/rotate/revoke |
| Portal accounts | `GET/POST /participants/:id/portal-account`, `POST .../invitation`, `POST .../deactivate` | `participant.read` / `participant.manage` in market scope |
| Support sessions | `GET /support-sessions/limits`, `GET/POST /support-sessions`, `GET /support-sessions/:id`, `POST .../:id/{decision,end}`, `GET .../:id/log` | vendor (request, limits), tenant `vendor_access.decide` (decision needs step-up, log), either (list, get, end) |
| Settings, markets | `GET/PUT /settings...`, `GET /setting-change-requests`, `POST` approve/reject/withdraw; `GET/POST/PATCH/DELETE /markets`, `/brands`, `/calendars`, `/calendars/:id/periods`, `/markets/:id/{checklist,go-live-requests}` | `settings.manage` (+ all markets for tenant-wide), `settings.approve`/`privacy.manage`/`market.signoff` approvers, `market.manage` |
| Vendor provisioning (cross-ref) | `GET/POST /tenants`, `GET /tenants/:id`, `POST /tenants/:id/{approve,go-live}` (`api/modules/ops/routes.ts`) | vendor realm; approve and go-live step-up + second person |
| Other unauthenticated | `GET /openapi.json`, `POST /public/privacy-requests` (`prv/portal-routes.ts:102`), signed webhooks `POST /connectors/:id/webhooks`, `/webhooks/providers/:id` | rate limit / HMAC |

Jobs: `iam.send-invitation`, `iam.send-sign-in-code` (tenant jobs), `support` `expireSupportSessionsJob` (system job, every minute, `support/expiry.ts`).
Screens (web, `apps/web/src/app`): `/signin`, `/signin/enrol`, `/signin/mfa`, `/signin/vendor`, `/invitation`, `/portal/signin`, `/portal/signin/code`, `/settings/users`, `/settings/vendor-access`, `/settings/markets(/[id])`, `/settings`, `/vendor/{users,support-sessions,tenants/[id],provisioning/new,audit}`, public `/privacy-request`.

### 2.4 Permission catalogue (80 strings, `api/lib/permissions.ts` PERMISSIONS; * = privileged = granting needs a second admin, 27 of them)

- IAM, tenancy, audit: `user.manage*`, `settings.manage*`, `settings.approve*`, `vendor_access.decide*`, `audit.read`, `market.manage`, `market.signoff*`, `integration.manage*`, `integration.read`, `privacy.manage*`.
- Import and compliance: `import.manage`, `mapping.edit`, `mapping.approve*`, `snapshot.create`, `compliance.read`, `export`.
- Participants and genealogy: `participant.read`, `participant.manage`, `participant.unmask` (MFA, not privileged), `participant.terminate*`, `participant_type.approve*`, `agreement.publish*`, `genealogy.read`, `servicing.manage`, `case.genealogy.{read,create,approve*}`, `case.duplicate.{read,create,approve*}`.
- Orders: `order.read`, `product.manage` (gates only order-ingest retry/readers, `ord/routes-ingest.ts:51,60`), `late.manage`.
- Plans and runs: `plan.read`, `plan.edit`, `plan.approve*`, `plan.activate*`, `plan.simulate`, `period.read`, `period.close*`, `run.execute`, `run.review`, `run.commit*`, `trace.read`, `restatement.{request,approve*}`, `case.restatement.read`, `guardrail.read`, `override.approve*`.
- Money: `ledger.read`, `ledger.export`, `payout.{read,prepare,approve*,reconcile,hold}`, `tax.{manage*,read,forms*}`, `case.adjustment.{read,create,approve*}`, `case.write_off.{read,create,approve*}`, `case.bank_detail.{read,create,approve*}`, `case.returned_payment.{read,create}`, `case.dispute.{read,approve}`, `case.grievance.{read,create,approve}` (grievance approve privilege: UNVERIFIED, not in PRIVILEGED list), `register.read`.
- Reporting and migration: `dashboard.exec`, `export.full*`, `migration.manage`, `migration.signoff*`.
- MFA is forced for any role holding a privileged permission, `participant.unmask` or `case.bank_detail.create` (`MFA_PERMISSIONS`); custom roles cannot switch it off (`iam/roles.ts` createRole).
- API-key scopes (separate colon namespace, `iam/api-scopes.ts`): `compliance:read`, `participants:write`, `orders:write`, `ledger:export`, `exports:full`. Each scope lists session permissions the minter must hold for all markets.
- No permission exists for products, subscriptions, commissions-as-a-product, customers (as users), marketing resources, learning or CRM pipeline.

### 2.5 Base role matrix (`BASE_ROLES`, migrations 0007 then 0106, 0206, 0304, 0405, 0505, 0606, 0703; pinned by `api/lib/permissions.test.ts`)

| Role (MFA) | n | Distinguishing permissions |
|---|---|---|
| Tenant admin (yes) | 16 | `user.manage settings.manage import.manage mapping.edit mapping.approve compliance.read audit.read vendor_access.decide market.manage integration.manage participant.read order.read product.manage integration.read ledger.export export.full` |
| Commission analyst (no) | 21 | read set + `run.execute run.review restatement.request case.adjustment.create case.write_off.create case.dispute.approve late.manage` |
| Plan administrator (no) | 6 | `compliance.read plan.read plan.edit plan.simulate period.read guardrail.read` |
| Finance approver (yes) | 29 | `plan.activate settings.approve run.commit payout.approve tax.manage tax.forms period.close migration.signoff restatement.approve case.adjustment.approve case.write_off.approve participant.unmask ledger.export` |
| Payout officer (yes) | 10 | `payout.prepare payout.reconcile payout.hold participant.unmask case.bank_detail.read case.returned_payment.create` |
| Compliance officer (yes) | 38 | `mapping.approve snapshot.create export audit.read market.signoff participant.terminate participant_type.approve agreement.publish case.genealogy.approve case.duplicate.approve plan.approve override.approve case.bank_detail.approve case.grievance.* register.read` |
| Support agent (yes) | 17 | `participant.manage servicing.manage case.genealogy.create case.duplicate.create case.bank_detail.create case.grievance.create` + reads |
| DPO (yes) | 5 | `compliance.read audit.read participant.unmask participant.read privacy.manage` |
| Implementation consultant (no) | 7 | `import.manage mapping.edit plan.read plan.edit plan.simulate period.read migration.manage` |
| Executive read-only (no) | 4 | `compliance.read plan.read period.read dashboard.exec` |
| Integration (no) | 0 | none (keys carry scopes, not roles) |

Not in the catalogue: a Distributor role (portal accounts hold no role and no permission, D-B5-02; trigger `role_assignment_staff_only`, 0500), vendor roles (every MFA-verified vendor user may use vendor routes: comment in `iam/vendor-users-routes.ts:15`; `loadGrants` is called for the tenant realm only, `lib/session.ts` loadContext), a Buyer/Customer role.

## 3 How it works (real flows)

### 3.1 Request authentication (`api/app.ts`, `lib/session.ts`)
1. onRequest hooks in order: CSRF check (`x-requested-with` required on POST/PUT/PATCH/DELETE unless Bearer `nmpk_` key or `signedWebhook`), then `resolveAuth` (cookie `nmp_session`, 43-char base64url token, SHA-256 lookup via `auth_find_session`), then `registerSupportSessionAccess`, then rate limit (`API_RATE_LIMIT_PER_MINUTE` 600/min, key = session id or IP).
2. `loadContext`: idle check (`SESSION_IDLE_MINUTES` 30; idle session revoked and audited `AUTH.SESSION_EXPIRED`), user active, tenant not archived, participant active (portal), roles loaded (tenant realm only).
3. `currentAuth` refuses with 403 `MFA_ENROLMENT_REQUIRED` or `MFA_VERIFICATION_REQUIRED` unless the route sets `allowPendingMfa`. Permissions = union of active role grants; market scope per permission (`marketScope`; null = all markets).
4. Handlers call `inTenant(request, fn)`: tenant id comes from the session (or API key), never input (`lib/db.ts`); `SET LOCAL app.tenant_id/user_id/actor_type/request_id/support_session_id`; portal uses `inPortal` plus `app.participant_id`. RLS is the backstop (every `tenant_id` table: ENABLE + FORCE, policy tested in `packages/db/test/migrations.test.ts` "row-level security coverage").

### 3.2 Sign-in (staff, vendor, portal)
1. Client posts `{tenant: slug, email, password}` (vendor: no tenant). Tenant is the typed slug (web field "company sign-in name", `features/auth/sign-in-form.tsx:30`), not the hostname the design brief describes.
2. `reserveAttempt` counts a failure BEFORE the argon2 check under a per-key advisory lock (`iam/attempts.ts`); 5 failures in 15 minutes lock the account key (`LOCKOUT_MAX_FAILURES`, `LOCKOUT_WINDOW_MINUTES`, persisted in `login_attempt`); locked answers 429 `SIGN_IN_LOCKED`. Unknown user, wrong password, inactive user, closed tenant (provisioning/archived) all answer 401 `INVALID_CREDENTIALS`; unknown users still run a dummy argon2 verify (`passwords.ts`).
3. `auth_open_session` (SECURITY DEFINER, max 720 min, AAL1, only for the acting user in its own realm and tenant) returns the session; token returned once, cookie `HttpOnly`, `SameSite=Strict`, `Secure` unless `COOKIE_SECURE=false`.
4. `next_step` = `mfa_verification` if enrolled, `mfa_enrolment` if any role/ vendor realm requires it, else `none`. Portal: MFA optional; enrolled users verify.
5. TOTP check (`mfa.ts`): per-user lockout with the same values, code accepted once (`last_used_step`), on success the session is replaced (new token, old revoked, AAL2, `step_up_at` now). Step-up: `POST /auth/sessions/current/step-up` keeps the token and refreshes `step_up_at`; `assertStepUp` allows `STEP_UP_MAX_AGE_SECONDS` 600; stale answers 403 `STEP_UP_REQUIRED`.
6. Audit: `AUTH.SIGN_IN`, `AUTH.SIGN_IN_FAILED` (only for known accounts), `AUTH.ACCOUNT_LOCKED`, `MFA.ENROLLED`, `AUTH.MFA_VERIFIED`, `AUTH.STEP_UP`, `AUTH.MFA_FAILED`, `AUTH.SIGN_OUT`.

### 3.3 Firebase sign-in (`iam/firebase.ts`, `sign-in.ts` firebaseSignIn)
- Optional (`FIREBASE_*` four values or none; partial config refuses start-up, `config.ts` firebaseSettings). Verifies a Firebase ID token locally with Google's JWKS (RS256, issuer/audience = project, `maxTokenAge` 3600 s, `auth_time` required), providers limited to `google.com` and `password`, Identity Platform tenant tokens refused, email must be verified (401 `EMAIL_NOT_VERIFIED`).
- Firebase never creates an account. The email must match an existing, usable `user_account`; the first Firebase sign-in must also send that account's platform password, which binds `firebase_subject` (`AUTH.IDENTITY_LINKED`, unique per tenant, 0250); otherwise 401 `FIREBASE_LINK_REQUIRED`. After the bind it goes through the same lockout, `usable()`, MFA and session path. Per-token rate limit key in `auth-routes.ts` firebaseTokenOf. Three variants: tenant, portal, vendor.

### 3.4 How accounts are created TODAY
| Account | Path | Notes |
|---|---|---|
| Tenant staff | `POST /users` (`user.manage`) creates `invited` user, job mails a one-time link (72 h, `INVITATION_TTL_HOURS`), `POST /auth/invitations/accept` sets the password and activates | token never shown to the inviter; password min 12 chars |
| Vendor staff | `POST /vendor-users` (step-up) creates an invitation that an independent second vendor user must approve (BUG-031, E-ADR-31); first vendor user only via `api/scripts/create-vendor-user.ts` or seed (BUG-008 guard) | |
| Tenant and its first admins | vendor `POST /tenants` + second-person `approve` + `go-live`; body carries `first_admin`, optional `second_admin` | `ops/routes.ts` |
| Participant (distributor or customer record) | `POST /participants` by `participant.manage` session or `participants:write` key; body includes `type_code`, `market`, optional `sponsor.position_ref`, `placement`, `agreement.version_id`, signals (`par/participant-writes.ts:141`, `par/enrolment.ts`) | creates data, no login; duplicate signals open a case |
| Portal login of a distributor | `POST /participants/:id/portal-account` (`participant.manage`, market in scope): participant must be active, not pseudonymised, current type `can_earn`, `contact.email` present (`portal_invite_target`, 0500); the same invitation mail (`realm=portal` link) | D-B5-05 |
| End customer | enrolled as a participant of an end-customer type (`counts_as_end_customer`), gets servicer = sponsor position; NO login | DEC-13, X-16 |
- Contact e-mail for an existing member: `POST /participants/:id/contact-email` needs step-up, only when none is on record (BUG-133, SEC-BM-1); the person who recorded the e-mail may not send the portal invitation (`assertNotContactRecorder`, 422 `SOD_SELF_APPROVAL`).
- Self-registration: NOT possible. The only unauthenticated writes are sign-in family, `POST /auth/invitations/accept` (needs a token), `POST /public/privacy-requests` (data-subject form), and signed webhooks. There is no password-reset or password-change endpoint (`password_credential` is written only by `iam/invitations.ts:144` and the seed).
- Referral link today: the only "referral" concept is an order attribution hint `{kind: 'link'|'code', position_ref}` in order ingestion (`ord/schemas.ts:18`, `ord/attribution.ts`, setting `orders.attribution_precedence` default order link, code, servicing). It is not used at enrolment or sign-up. `sponsor.position_ref` exists at enrolment but is supplied by staff or an integration.

### 3.5 Authorisation
- Route guards: `requireRealm`, `requirePermission` (all), `requireAnyPermission`, `requireAllMarkets` (tenant-wide objects: keys, brands, settings, roles), `requireStepUp`, `requirePortal`. Not-found vs forbidden: out-of-scope ids answer 404 (e.g. `portal-accounts.ts` targetOf). Navigation is server-built per permission (`iam/me-routes.ts` TENANT_NAVIGATION, 28 entries; vendor 1; portal 5).
- Privileged grants (SEC-27): `grantRole` assigns at once only if the role is not privileged, grantee is another user, and granter holds every permission over every market until the grant's end (`holdsWithin`); otherwise a `role_grant_request` needs a different admin who is neither requester nor grantee, holds `user.manage` over the same markets and passes step-up (`decideGrant`, `approval` row stores `factor_verified_at`); outbox event `iam.admin.granted` on each new admin. Last admin cannot be removed (`admins.ts` assertAdminRemains).
- SoD generic: `approval` CHECK in DB, `@nmp/db` `recordApproval`/`eligibleApprovers`, `ten/sod.ts` `decideWithSod` (422 `SOD_SELF_APPROVAL`, audit `APPROVAL.REFUSED`, reason_code SOD-01). Case types add `excludedApprovers` (related parties, SEC-B3-2, SEC-B4-2, SEC-B5-3, SEC-BM-2).
- Idempotency (`lib/idempotency.ts`): `Idempotency-Key` header, key unique per (tenant, key, route; plus user for portal), request hash of params+body, replay returns stored response with `Idempotent-Replayed: true`, key reuse with a different body is 422 `IDEMPOTENCY_KEY_REUSED`; same transaction as the side effect.
- Secrets: `lib/secret-box.ts` AES-256-GCM, key `SECRET_ENCRYPTION_KEY` (32 bytes base64), AAD = user id; used for TOTP seeds. Bank data uses `lib/bank-crypto.ts` (outside scope). Logs redact cookie, authorization, `*.password`, `*.code`, `*.token`, `*.secret` (`app.ts` REDACTED_PATHS).

### 3.6 API keys and service accounts
- Tenant admin (`integration.manage`, all markets) creates a service account, then keys (step-up). Token `nmpk_` + 32 random bytes; only SHA-256 stored; shown once; response replay never repeats the token (D-B1-06). Scopes validated against `API_SCOPES`; minter must hold each scope's session permissions for all markets. Options: `ip_allow` CIDRs (max 20, host bits refused), `expires_at`, tier `standard` 120/min or `high` 1200/min (`API_KEY_RATE_*`), rotation with grace up to 10080 min, revoke with reason.
- Authentication (`iam/api-key-auth.ts` `apiKeyOrSession`): Bearer key only on routes with `config.apiKey`; checks IP allow-list, per-key limiter, scope; caller gets `request.apiKey` and `request.auth` stays null, so session-only routes refuse it. Failed lookups count per IP. Audit actor type `service_account`.

### 3.7 Vendor access and tenancy
- Vendor realm sees only vendor tables, tenant metadata, markets and support sessions (`db-iso` VENDOR_READABLE_TENANT_TABLES). To reach tenant data a vendor user files `POST /support-sessions` (tenant, reason, permissions subset, minutes up to `SUPPORT_SESSION_MAX_MINUTES` 480); excluded permissions include everything that writes or decides money, unmask, privacy, integration credentials (`support/sessions.ts` SUPPORT_EXCLUDED_PERMISSIONS). Tenant `vendor_access.decide` holder approves with step-up (region approval needed if requester region differs or unknown, E-ADR-24); undecided requests auto-deny after 1440 min (`REQUEST_TTL_MINUTES`).
- In session the vendor sends `X-Support-Session`; GET/HEAD only (`SUPPORT_SESSION_READ_ONLY`), the request runs as a tenant-realm `Support session` role over all markets, `stepUpAt` null, actor type `vendor_user`; every access is written to the tenant audit log (`SUPPORT_SESSION.ACCESSED`), refusals to both logs (`ACCESS_REFUSED`); `inTenant` re-checks the session is open in every transaction (`lib/db.ts` assertSupportSessionOpen).
- Tenant settings: versioned `tenant_setting_version`; keys have `readPermissions`, `stepUp`, `approverPermission` (`ten/settings.ts` SETTINGS, 28 keys); money keys go through change requests with SoD (`ten/change-requests.ts`). Market go-live: prepare `market.manage`, sign-off `market.signoff` with checklist (`ten/go-live.ts`). Region immutable after data load (UNVERIFIED enforcement point, mig 0002 comment only).

## 4 Test coverage and known open bugs

- DB level (`packages/db/test`): `isolation.test.ts` (every tenant table x tenant A/B/no context/system/vendor), `migrations.test.ts` (RLS enabled+forced on every table with `tenant_id`, policy set exact, composite FKs carry tenant_id, `nmp_app` has no elevated attribute), `auth.test.ts`, `session-integrity.test.ts` (BUG-003/004), `support-session.test.ts`, `approvals.test.ts`.
- API level: `iso` (TS-21/SEC-28/NFR-SEC-01) is generated from the routes `buildApp()` registers via a mocked fastify (`iso/route-registry.ts`); a route without a case in `iso/cases.ts` fails the suite. Per route: no session, tenant-B user with every permission, vendor without support session, vendor in tenant A's read-only session, tenant-B portal session, tenant A's own portal session. `RM` (TS-36) runs every base role against every route with expected outcomes derived from `BASE_ROLES`. `apps/api/test/role-matrix.test.ts` (66 lines) is the older B1 subset. `apps/api/test/boundaries.test.ts` enforces module facades.
- Module tests (grep count of `test(`/`it(`, not executed): iam about 170 across 12 files, support 36, ten about 90, `lib/permissions.test.ts` 24, `lib/idempotency.test.ts` 6. `lib/crypto.test.ts` covers passwords, secret-box and TOTP; no unit test file by name for `lib/session.ts` or `lib/web-security.ts` (covered through `iam/*.test.ts` and `iso`).
- Gaps in coverage: no test of the in-memory rate limiter across processes (single process by design); no WebAuthn; no load or performance test of sign-in; the static lead server has its own `site/leads/server.test.mjs`.
- Open items in `BUG_REGISTER.md` touching this area: BUG-030 (UI, vendor banner), SEC-B3-7 (a GET sets the review-opened commit gate; accepted, SameSite=Strict), BUG-141 (bank-detail notice when contact e-mail equals portal e-mail, LOW), SEC-BM-5 (web forwards client `x-forwarded-for` unchanged to the API on server-side portal fetch; accepted because web sits behind private Caddy; matters for IP-keyed limiters). All other BUG/SEC rows for iam/support/ten are Fixed per the register.
- Design-vs-built differences not recorded as bugs (verified in code): no refresh tokens or reuse detection (opaque server sessions instead of SEC-34 tokens); no WebAuthn (TOTP only); no device binding (SEC-36); no tenant SSO federation (SEC-22; Firebase is a sign-in method, not SAML/OIDC federation); no password reset or change flow; no breached-password list (`passwords.ts:6`); portal and staff sessions share 720 min / 30 min limits; tenant resolved from slug in body, not hostname.

## 5 What works / what is incomplete

Works (verified by reading code and the recorded test suites):
- Tenant isolation: token-bound tenant, `withTenant` with `SET LOCAL`, RLS forced on every tenant table, app role without BYPASSRLS, composite tenant FKs, generated isolation suite over every route.
- Session hardening: hashed tokens, DB-side session creation and elevation, rotation on AAL change, revocation on deactivation/archival (trigger `user_account_closed_revokes_sessions`, 0040), idle and absolute limits, SameSite=Strict + CSRF header + CSP nonce (`apps/web/src/proxy.ts`).
- Credentials: argon2id, constant-ish timing for unknown users, TOTP replay protection, sealed TOTP seeds, persisted DB lockout under advisory lock, separate counters per realm key, generic errors.
- Authorisation: 80-permission catalogue, 11 base roles pinned by migration-consistency tests, market-scoped grants, dual control with step-up, SoD primitives, server-built navigation, 404-for-out-of-scope pattern.
- Vendor access: support sessions with scope, window, region check, read-only enforcement, dual logging, auto-expiry job; vendor two-person control.
- Service accounts and API keys with rotation, scopes, IP allow-lists, per-key rate limits, one-time display.
- Portal: invitation-created accounts, password or e-mailed code sign-in (10 min TTL, 5 attempts, 60 s cooldown, 20/day, `sign-in-codes.ts`), re-authentication step-up for sensitive changes, self-scope RESTRICTIVE policies keyed on `app.participant_id`.
- Idempotency on creating POSTs, shared transaction with the side effect.

Incomplete or weak:
- No account recovery: lost password (no reset), lost TOTP device (design says admin-assisted reset with second approver; no route found by grep for `reset`/`mfa` reset in `iam/`).
- Rate limiting is in memory per process (`web-security.ts` comment); API-wide limit keyed by IP for anonymous callers behind a proxy depends on `TRUST_PROXY`.
- Public surface is minimal and has no bot protection beyond rate limit (no CAPTCHA, no honeypot in the API; the static `site/leads` server has a honeypot field `hp` and 5/min/IP in-memory limit).
- Mail is a local file drop (`MAIL_DIR`); no SMTP transport, so no real invitation/verification mail in a hosted deployment.
- Vendor roles undefined: any MFA-verified vendor user may provision tenants, invite vendor users and request sessions.
- Tenant maximum session length, request expiry and export caps are engineering defaults, not decisions (OQ-A8 in `SECURITY_IAM_TENANCY.md` Open table).

## 6 What the new business model can reuse unchanged

- Realm model and `AuthContext` (`lib/auth.ts`), session store and cookie handling, CSRF header rule, CSP, `inTenant`/`inPortal`, RLS pattern `apply_tenant_rls()` for any new tenant table (new product, order, subscription, CRM tables inherit isolation and appear automatically in the generated isolation suite once cases are added).
- Permission catalogue mechanism (typed list + role renderers + migration consistency test): new permissions are added by the same route (PERMISSIONS entry, `BASE_ROLES`, new `UPDATE role` migration, `permissions.test.ts`).
- MFA, step-up, lockout, one-time invitation tokens, sign-in code mechanism (`sign-in-codes.ts`) for e-mail proof of control, Firebase login-link flow.
- Dual-control grants (`grants.ts`), generic SoD (`approval`, `decideWithSod`) for admin approval of commission policy changes, withdrawals, refunds, product price changes.
- Service accounts and API keys for payment-gateway/storefront callbacks and member-site integrations (add scopes in `api-scopes.ts`).
- Support sessions for vendor access to a tenant's new commerce data (add permissions to the scope catalogue; the excluded list should be extended to new money-moving permissions).
- Idempotency helper for purchase, payment-confirmation and withdrawal POSTs (PROJECT_ENGINEERING_CONTEXT requires it on creating POSTs).
- Tenant settings with versioning and approval (`ten/settings.ts`) for per-offering commission policy switches, subject to DEC-14 (no shipped defaults).
- Portal realm and its self-scope RLS design as the base for a member back office.
- Audit hooks (`recordAudit`, same transaction) for every new financial or identity action.

## 7 Gaps against the master prompt

| Requirement | Status | Note |
|---|---|---|
| §5A Registration with name, email, phone, password, referral code auto-captured from `/join/CODE`, terms acceptance, sponsor auto-populated | ABSENT | No public registration route. Closest existing parts: `enrol()` (`par/enrolment.ts`) accepts `sponsor.position_ref` and `agreement.version_id` but needs `participant.manage`/key; `portal-account` invite needs contact e-mail and staff; `portal_sign_in_code` proves mailbox control. No phone column on `user_account`; the enrolment body accepts `contact.phone` and `contact.email` (`par/schemas.ts:37`, `lib/contact.ts`). No referral code entity: `position_ref` is the only sponsor handle and is an external reference supplied by the caller (`par/schemas.ts:26`), not generated (see 7.1) |
| §4 purchase workflow "register/log in" for a buyer; §6 shareable pages and tracking | ABSENT | Buyers are `participant` rows without credentials (`par`, DEC-13). Portal realm requires `can_earn` participant with positions logic (`portal_invite_target`) |
| §6 public, conversion-focused product pages, shareable, mobile | ABSENT in app; PARTIAL outside | Only unauthenticated app routes are listed in 2.3. Static marketing pages and a JSONL lead capture exist in `site/` (separate Caddy host, no tenant, no link to API, no attribution) |
| §5A/§9 sponsor relationship recorded at join | PARTIAL | Recorded by `enrol()` into `relationship`/position (`par/positions.ts`) when staff supply the sponsor; no link-driven capture |
| §13 Admin: members view/manage/verify | PARTIAL | `GET/POST /users` is staff-only; members are `/participants` (par), `PORTAL` status endpoint; verification = e-mail proof via invitation accept only; no KYC/verification state on the account (UNVERIFIED in par) |
| §14 member navigation | N/A to this area | Portal nav is 5 items fixed in `portalNavigation` (`me-routes.ts:57`): Home, Earnings, Rank, Team/Customers, More. Admin navigation in `TENANT_NAVIGATION` is entirely compensation-back-end screens |
| §15 safeguards: self-referral, fake accounts, referral fraud, unauthorised withdrawals | PARTIAL | Exists: duplicate signals digests (`par/signals.ts`, HMAC with tenant key), duplicate cases, related-party declarations (`related-parties.ts`) and `excludedApprovers`, bank-detail cooling-off, step-up on bank changes. Absent: self-referral check at sign-up, device/IP velocity limits on public join, e-mail/phone verification workflow before activation, fraud signals on referral clicks |
| §16 RBAC, server-side validation, audit, secure APIs, tests | EXISTS | Core strength; extend, do not replace |
| §12 "prevent unauthorized wallet modification" | CONFLICTS | X-03 forbids wallets/stored value; model must say "earnings balance owed" (see 8) |
| §13 Admin roles for Products/Services/Orders/Subscriptions/Commissions | ABSENT | No such permissions or roles; `product.manage` is a misnomer (order ingest retry only) |
| §15 member agreements, earning disclosures | PARTIAL | `agreement.publish` and `agreement_acceptance` exist (par); acceptance can be required at enrolment (`assertEnrolmentAcceptance`). Earnings disclosure content is NEEDS COUNSEL and X-01/X-02 constrain it |
| §5 password for members | PARTIAL | Password set only via invitation accept; no reset, no change, no "forgot password" |

### 7.1 Assessment (a) public "join with referral code" for members
What it would need (all PROPOSED DEFAULT (configurable) unless stated):
1. New unauthenticated route, e.g. `POST /v1/public/join` plus `GET /v1/public/join/:code` (sponsor name preview). Tenant resolved server-side from the request Host (not a body field) via `tenant_by_slug`-style SQL function (`mig 0500` section 7) to respect BR-SEC-04/X-08; today's sign-in precedent uses a body slug.
2. A referral-code entity: no table exists. Either reuse `position.position_ref` (an external, caller-supplied reference, so possibly guessable or sequential, and exposing it publicly leaks an operational id) or add a `referral_code` table (tenant_id, position_id, code, state, created_at, optional product scope). Needs migration + RLS + isolation case. Codes must be unguessable or rate-limited and must not leak sponsor identity beyond a display name.
3. Enrolment as a system actor: reuse `enrol()` (`par/enrolment.ts`) with type = a tenant-configured can_earn type, market from Host/market default, `sponsor.position_ref` from the code, `agreement.version_id` for terms acceptance (`assertEnrolmentAcceptance` already requires it when the market has a published agreement), signals digests for duplicate detection. Preconditions in the code: market `live` (`assertMarketLive`), type active.
4. Account creation: reuse portal account + e-mail proof. Create participant + `user_account(realm='portal', state='invited')`, mail a one-time link (`issueInvitation`, 72 h) so the member sets a password only after proving the mailbox; or e-mailed 6-digit code login (`sign-in-codes.ts`). This replaces the staff step that today satisfies `assertNotContactRecorder` and `can_earn` eligibility; the replacement control is mailbox proof (NEEDS COUNSEL for identity/KYC duties per market, see 8).
5. Abuse controls for a public write: per-IP and per-e-mail rate limits (`signInRateLimit` pattern), bot challenge (absent), shared (Redis) limiter instead of in-memory, disposable e-mail rules, self-referral check (code owner e-mail/device/IP equals applicant), caps on joins per code per day, audit `PARTICIPANT.ENROLLED` with channel `referral_link`.
6. UI: new public page outside `(staff)`, `(portal)`, `(vendor)` route groups; `isAuthPage`/CSP lists in `apps/web/src/lib/navigation.ts` and `proxy.ts` need the new path.
7. Security rules that block or constrain it: X-16 (only two public customer-facing pages; DEC-13 "Proposed"), X-17 (no recruiting tools; a join-by-referral flow is a recruiting tool in the PRD's terms), X-20 (no multi-level plan for Bangladesh; mapping to code not found by grep, UNVERIFIED), D-B5-05 (accounts are created by staff invitation only), SEC-B5-1/SEC-BM-1 style review findings (a mailbox-proof-only session must not reach bank/tax changes without password re-auth), no password reset today. MASTER_PROMPT §5/§6 contradicts X-16/X-17: a founder decision is needed (section 8).

### 7.2 Assessment (b) end-customer (buyer) identity distinct from distributors
- Today: a customer is a `participant` of a type with `counts_as_end_customer` (`mig 0200`), servicer = sponsor position (`customer_servicing`, `crm/servicing.ts`), visible to the servicer through `GET /me/customers` (contact masked, hidden unless `portal.customer_contact_visible`). No credentials, no sessions, no realm, no permissions.
- Required: a 4th realm value (`buyer`) or an extended `portal` realm. The realm is hard-coded in three places: `user_account.realm` CHECK (`mig 0002`), `session.realm`, and TypeScript `Realm` (`lib/auth.ts:5`); `app_session_realm()` (`mig 0500`) maps tenant+participant to portal. A buyer realm needs: new CHECK values via migration, `auth_find_user` realm param (already parametrised), `usable()`/`accountKeyOf` keys (`sign-in.ts`), a `requireRealm('buyer')` set of routes, self-scope RESTRICTIVE policies on order/subscription/invoice tables keyed on `app_participant_id()` (the 0500 pattern), portal-style navigation, and `inPortal` equivalent. Alternative with less change: reuse `realm='portal'` for any participant (drop the `can_earn` requirement in `portal_invite_target`) and separate by participant type; risk: portal routes assume distributor semantics (`portal_profile`, team, earnings) and `assertPortalActive`/terminated checks.
- Distinct identity requirements (PROPOSED DEFAULT (configurable)): buyer e-mail unique per tenant (not per realm, today `user_account_portal_email_open` is unique per tenant among portal accounts, and `user_account_tenant_email` only for tenant realm); a person who is both buyer and distributor needs two accounts or one account with two participant links (the schema allows one participant per account and one open portal account per participant); MFA optional; sign-in by e-mailed code or password; guest checkout may need NO account (order carries buyer contact; `orders.new_buyer_type` setting already creates buyer participants at ingestion, `ten/settings.ts`).
- Blockers: X-16 and DEC-13 ("Customers are not users", Proposed, `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md:28,58,88`); privacy: customer data is a data subject right set (`prv`), `portal.customer_contact_visible` default hidden; counsel needed for consumer-law, refund and e-commerce duties in Bangladesh and other markets (NEEDS COUNSEL).

### 7.3 Assessment (c) public unauthenticated product page area
- Today only these are unauthenticated: sign-in family, invitation accept, `GET /v1/openapi.json`, `POST /v1/public/privacy-requests`, signed webhooks, `GET /v1/auth/firebase-config`. The global rate limiter keys anonymous callers by IP (`web-security.ts` keyGenerator) at 600/min; `cache-control: no-store` is set on every API response (`app.ts` securityHeaders), so public product pages would not be cacheable without a route-level override.
- Needed: public read routes in a new module (no permission, no session) that bypass `inTenant`'s `currentAuth` (it throws 401/403 for realm `null`) and run under a restricted DB path: Host-resolved tenant via a SECURITY DEFINER function plus a `public` read policy limited to rows with a `published` flag, because `withTenant` requires a tenant context and every table uses `tenant_id = app_tenant_id()` policies. Add isolation cases for each public route (`iso/cases.ts` Access `'public'`), a response allow-list to prevent leaking internal fields (canary rows are checked by the suite), CORS stays off (CSRF design assumes no CORS), CSP for the web (`lib/csp.ts`, no third-party images today: `img-src 'self' blob: data:`), bot protection, caching headers, and attribution capture (`?ref=` into a first-party cookie; note `SameSite=Strict` session cookie is separate).
- Blockers: X-16/DEC-13 (only two public customer-facing pages: the privacy form SC-41 and the earnings disclosure page SC-40, V1, per `engineering/context/SECURITY_IAM_TENANCY.md` 3.2); X-13 (no storefront, inventory, LMS, CRM pipelines); X-01/X-02 (earnings claims on public pages: no income projections, earnings only from real payouts); §15 of the master prompt (no guaranteed income) needs NEEDS COUNSEL review of every public claim. Precedent: commit `b2931ad` and `8a55d7d` removed invented claims from `site/` pages, so claim control is already an active concern.

## 8 Conflicts with existing hard rules

| Rule | Source | Conflict with MASTER_PROMPT | Handling |
|---|---|---|---|
| X-16 No customer accounts / storefront screens; only two public customer-facing pages | DEC-13 (Proposed, `DECISIONS_AND_OPEN_QUESTIONS.md:88`) | §4 purchase flow (register/log in, access purchased product), §6 public pages, §5A public registration | Needs a founder decision recorded as a new DEC superseding DEC-13; E-ADR-16 says the refusal list stays refused until the founder changes the PRD |
| X-13 No native storefront, inventory, LMS, marketing automation, CRM pipelines; integrate or drop | DEC-01, DEC-06, ADR-07/08 | §3, §4, §8, §10, §11 | Out of this area; identity must not hard-code a commerce model |
| X-17 No recruiting tools; DEC-05/X-01 no recruit leaderboards; X-02 | PD-01 §9 | §5A/§9 referral sign-up and network growth views | Join flow must be a product-sales onboarding, not a recruiting tool: NEEDS COUNSEL for whether any "join" call-to-action is permitted per market |
| X-03 No wallets, stored value, e-pins, crypto; "earnings balance owed by the tenant" | DEC-03, C-12 | §12 "Wallet", "prevent unauthorized wallet modification" | Rename to earnings balance; no permission named wallet; K-7 in DECISIONS notes DEC-03 is "provisional, counsel Q-2" |
| X-20 No Bangladesh MLM sale; tenants cannot select Bangladesh for multi-level plans | DEC-20; `research-completion/10_USER_JOURNEY_MAPS_RECONSTRUCTED.md` J-03 row (cites file 70, screening grade: MLM unlawful without a licence, none issued since 2015) | §15 asks for Bangladesh-law review | NEEDS COUNSEL. Gating code not found by grep (`'BD'`/`Bangladesh` in `api/modules`, `api/lib`): UNVERIFIED whether FR-PAR-002/FR-TEN-004 gating exists |
| X-08 / BR-SEC-04 Tenant id never from client | `SECURITY_IAM_TENANCY.md` 3.3 | Public pages need tenant context before any session | Resolve from Host header server-side; keep body slug only where already established (sign-in) |
| X-07 / BR-SEC-01 No standing vendor access | ADR-12 | n/a | Unchanged; any new public/admin commerce data must be added to support-session scope catalogue consciously |
| X-05 No tenant-specific code branches; X-11/DEC-14 no shipped default rates/thresholds | BR-PLN-05, DEC-14 | §7 per-offering commission policy, §19 "sensible configurable defaults" | Defaults must live in settings/market packs, never in code; every default below is PROPOSED DEFAULT (configurable) |
| X-23 Preparer is never approver | BR-SEC-06 | §13 admin approval of withdrawals | Reuse `approval` table; do not build a parallel approval flow (X-14 no workflow builder) |
| X-15 No native mobile app; responsive web | DEC-12 | §14 mobile-first | Compatible |
| D-B5-05 Portal accounts are created by staff invitation | `increments/B5/PLAN.md:18` | §5A self-registration | Decision, not a regulation: needs a new D-/E-ADR |
| E-ADR-10 numeric limits are local-use defaults; DEC-14 | `ARCHITECTURE_DECISION_LOG.md` | Public endpoints need limits | Set as tenant/config values, label PROPOSED DEFAULT (configurable) |
| SEC-03 MFA for privileged roles; "optional for distributors" | SDD-10 section 9 | Member withdrawals | NEEDS COUNSEL/founder: whether MFA becomes mandatory for payout requests (stays open in `SECURITY_IAM_TENANCY.md` Open table) |

## 9 Risks and constraints for extending this area

1. Realm is a closed enumeration in DB CHECKs, TS `Realm`, `usable()`, `accountKeyOf`, `inOwnRealm`, navigation, CSP/proxy path lists and web `realmOf`. Adding a buyer realm touches `mig 0002/0040/0041/0500`, `lib/auth.ts`, `lib/db.ts`, `lib/session.ts` (loadContext loads grants only for `tenant`), `iam/sign-in.ts`, `iam/me-routes.ts`, `apps/web/src/lib/navigation.ts`, `proxy.ts`, and the isolation seed/cases. Treat as a design decision, not a flag.
2. One participant per portal account and one open portal account per participant (`user_account_portal_participant_open`, 0500); e-mail unique among open portal accounts per tenant. A member who is also a buyer, or two members sharing an e-mail, cannot be modelled without relaxing these indexes, which weakens the self-scope policies.
3. Self-scope RLS relies on `app.participant_id` set by `withTenant(ctx.participantId)`; any new buyer/member table must add the RESTRICTIVE self policy (pattern in 0501..0504) and an isolation case; forgetting it exposes other members' rows within a tenant (tenant RLS alone does not separate members).
4. Public write endpoints invert the threat model: today every write needs a session, step-up or token. Rate limiting is in memory and per process; use a shared store before any multi-instance deploy. `request.ip` is only correct when `TRUST_PROXY` lists the proxy (`config.ts`); SEC-BM-5 shows web forwards client XFF unchanged.
5. Mail transport is a file drop. Referral join, e-mail verification, renewal reminders and failed-payment notices (MASTER_PROMPT §4) cannot work in production without an SMTP/API transport and bounce handling (`lib/mailer.ts`, `dist` module). Invitation mail currently has the activation token in the URL fragment (`invitationLink`), good practice to keep.
6. No password reset/change/MFA reset: any growth in end users makes this the first support burden and a takeover risk surface (T10). Build behind step-up and e-mail proof; log as `AUTH.*`.
7. Idempotency covers creating POSTs by header; public join must use a server-derived key (e-mail+code hash) because anonymous clients cannot be trusted to send stable keys; duplicate purchase prevention (§15, §18) needs unique constraints, not only the header.
8. Permission additions are multi-file: `PERMISSIONS`, `PRIVILEGED_PERMISSIONS`/`MFA_PERMISSIONS`, `BASE_ROLES`, a forward-only `UPDATE role` migration with the `renderBaseRoleUpdate` text, `permissions.test.ts` pins, `iso/cases.ts`, `RM` expectations, `support/sessions.ts` excluded list, web nav. Existing tenants' roles update only by migration; custom roles do not auto-gain permissions.
9. Support-session scope: new permissions are requestable by vendors by default (`scopePermission` is an exclusion list). Every new write/money permission must be added to `SUPPORT_EXCLUDED_PERMISSIONS`, else a vendor session could be asked to include it (read-only enforcement still applies, but the tenant sees it offered).
10. Privacy: `prv` erasure lists columns (`prv/privacy-case.ts:27`) including `user_account.display_name`, `firebase_subject`, `locale`, `password_credential`, `mfa_credential`; new buyer/member identity columns must be added to the erasure and export models (`int/export-model.ts`) or erasure will be incomplete.
11. Legal and regulatory (all NEEDS COUNSEL): lawful basis and consent for referral tracking and cookies; member agreement and KYC at join; consumer-protection and e-commerce rules for buyer accounts; whether recurring or multi-level commissions are permitted in a target market (X-20); retention of buyer and identity data. The repo establishes only screening-grade notes (`research-completion/70`, `71`; J-03 in file 10) and no counsel-confirmed rule.
12. Hard constraints to keep: tenant id from server context only (X-08), vendor reach only via support sessions (X-07), no value hard-coded in code (X-11), preparer is never approver (X-23), append-only audit and money tables (X-24), migrations forward-only with `nmp_app` unable to alter policies. Backward compatibility (MASTER_PROMPT §2, §16): existing role names, permission strings, route paths and `/v1` envelope are consumed by `apps/web`, the OpenAPI document and isolation fixtures; rename nothing, add only.
13. Operational: tests need real Postgres (`nmp_test_*` slots); heavy runs limited to 2 concurrent (`PROJECT_ENGINEERING_CONTEXT`/MPM). The isolation suite takes route cases manually (`iso/cases.ts`, 615 lines), so each new public route needs a hand-written case before CI passes.
