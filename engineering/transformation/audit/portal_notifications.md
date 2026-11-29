# Audit: Distributor portal, notifications and privacy

Scope read: `apps/api/src/modules/{dist,prv}` (all files), `apps/web/src/features/portal` (shell, home, earnings, rank, team, customers, more, language, notifications, tax-statements, my-data, i18n, statement budget guard), `apps/web/src/app/(portal)` + sign-in routes, migrations 0500-0506, 0510-0512 (plus the later migrations that amend them: 0602/0603/0604/0606/0701/0702/0704 for portal policies, locale, templates). Also read: `apps/api/src/modules/{iam/me-routes,iam/portal-accounts,iam/mail-locale,gen/team-routes,crm/my-customers}.ts`, `apps/api/src/lib/{locale,mailer,auth,db}.ts`, `apps/api/test/isolation/*`, `packages/db/test/{migrations,b5-guards}.test.ts`, `apps/web/scripts/statement-budget.mjs`, B5/B-MKT PLAN and HANDOFF, X-register, research-completion/70 and 75.
Not read in full (UNVERIFIED unless stated): `comp/portal-routes.ts`, `comp/statements.ts` internals beyond header, `pay/self-service.ts`, `tax/forms.ts`, web `statement.tsx`, `payment-details.tsx`, `dispute.tsx`, `ui.tsx`, `blocks.tsx`, `format.ts` bodies; no browser run, no tests executed (this workflow does not change or run code).

Convention: `M/` = `packages/db/migrations/`, `A/` = `apps/api/src/`, `W/` = `apps/web/src/`.

---

## 1. Verdict in five lines

1. A **member portal exists and is sound for what it was built for: a commission-statement reader for direct-selling payees** (statements, line explanation, disputes, rank, downline view, read-only "my customers", bank/tax self-service, notifications, privacy self-service). It is server-rendered, mobile-first, en/de, with strong DB-level self-scoping.
2. It is **not a sales or CRM surface**: no catalogue, referral link, lead, subscription, commission-per-sale, wallet, learning or marketing-resource features exist, and several were deliberately refused (X-03, X-13, X-16, X-01/BR-HON-01).
3. **Reusable almost wholesale**: portal realm/session model, `portal_self` RLS pattern, notification outbox-in-the-row pattern, i18n framework (en/de), privacy request/erasure/export machinery, server-component rendering discipline.
4. **Hard gaps for the new vision**: no self-registration (accounts are staff-invited only), no real e-mail transport (file drop), no Bengali (locale list, catalogues, font subset), no customer-facing notifications/templates, 150 KB budget is not met even today and is only measured on one page, manually.
5. **Bangladesh as a target market conflicts with a recorded "do not enter" decision (X-20/DEC-20)**; this is COUNSEL-REQUIRED and needs a superseding ADR before any Bangla/BD work is justified.

---

## 2. What a member sees today

Navigation is **server-driven**: `GET /v1/me` returns `navigation` built by `portalNavigation()` (`A/modules/iam/me-routes.ts:71-80`): `home, earnings, rank, (team | customers), more`. Team replaces Customers only for a sponsor with a downline (Customers then moves under More). The web shell maps keys to icons (`W/features/portal/shell.tsx:47-49`) and a unit test requires `nav.<key>` for every key in that file (`W/features/portal/i18n/i18n.test.ts`, "names every portal navigation key").

| Surface | Route (web) | API | Facts | Evidence |
|---|---|---|---|---|
| Home (SC-37) | `/portal` | `/v1/me/statements?limit=1`, `/bank-details`, `/notifications?unread` | Identity strip (position ref, market, currency, paid-as rank), **latest committed statement's net as largest element** with payout state badge, alerts (bank cooling-off, unread dispute/plan-change/tax-form notices), links to Rank and Team/Customers. Server component. No activity snapshot, targets, leg counts. | `W/features/portal/home.tsx:13-17,20-73,95-120`; comment cites BR-HON-01 (`home.tsx:15`) |
| Earnings (SC-18) | `/portal/earnings`, `/earnings/[runId]`, `.../lines/[lineId]`, `.../dispute` | `/v1/me/statements*`, `/v1/me/statement-lines/:id/explanation`, `/v1/me/disputes*` | **Per-period statements derived on read** from a committed run (no statement table): gross, netting, withholding (B-MKT), net payable, per-line explanation from stored trace, CSV download, dispute per line (one open per line). "Show more" via links, works without JS. | `A/modules/comp/statements.ts:11-14`; `W/features/portal/earnings.tsx:11-14,20-58`; `A/modules/comp/portal-routes.ts:47-97` (route list only); `M/0502:6-7` |
| Rank (SC-19) | `/portal/rank` | `/v1/me/rank` | Paid-as rank/titles per committed period for one own position, requirements met/not met; "Never money, streaks, next ranks or named legs". | `W/features/portal/rank.tsx:7-14` |
| Team (SC-20) | `/portal/team` | `/v1/me/team` | Sponsor tree below own position: named only to `named_depth` levels from the tenant's genealogy visibility policy, deeper levels as counts per level only; search within named depth; every view audited `GENEALOGY.DOWNLINE_VIEWED`. Client component. "Never volume rankings, head counts per leg, totals of the network". | `A/modules/gen/team-routes.ts:14,47-72,77-103`; `W/features/portal/team.tsx:24` |
| Customers (SC-21) | `/portal/customers[/id]` | `/v1/me/customers*` | **Read-only** list of `customer_servicing` rows whose servicing position the member owns now; order count, "repeat" = 2+ orders (a definition, not a threshold); contact masked and only if tenant setting `portal.customer_contact_visible` is true (unset: hidden); last 10 orders. **No earnings per customer, no notes, no pipeline, no follow-ups.** | `A/modules/crm/my-customers.ts:12-14,33-46,94-106,111-149`; `W/features/portal/customers.tsx:15-20` |
| Tax | `/portal/more/tax-statements`, `/more/payment-details` | `/v1/me/tax-forms*`, `/v1/me/tax-profile`, `/v1/me/bank-details` | Year-end statements (CSV; tests forbid "filed/certified" words); tax profile and bank details self-service with re-auth, cooling-off, shared-account review case. | `W/features/portal/tax-statements.tsx:11-14`; `i18n.test.ts` "never calls a tax statement filed or certified"; `M/0503:1-3`, `M/0506:54-97` |
| Language | `/portal/more/language` | `PUT /v1/me/locale` | Radio list of locales **the member's market offers**; saved on `user_account.locale`; 422 `LOCALE_NOT_OFFERED` otherwise. | `W/features/portal/language.tsx:12-17`; `A/modules/iam/me-routes.ts:182-195`; `M/0702:6-8` |
| Notifications | `/portal/more/notifications` | `/v1/me/notifications*`, `/notification-preferences` | Inbox (in-app), Channels (email on/off for statement, payout, dispute only; security, privacy, plan change forced), Profile (identity, TOTP, sign-out). Client component. | `W/features/portal/notifications.tsx:17-20`; `A/modules/dist/routes.ts:14-16,24,105-128` |
| My data | `/portal/more/my-data` | `/v1/me/privacy-requests*` | Access, portability, correction, erasure requests; state, due date, deferral reasons, export download; erasure needs step-up. | `W/features/portal/my-data.tsx:15-18`; `A/modules/prv/portal-routes.ts:35-123 [line UNVERIFIED: file has 114 lines]` |
| Sign-in | `/portal/signin`, `/portal/signin/code` | `POST /v1/auth/portal-sessions`, `/portal-codes`, `/portal-firebase-sessions` | Password, emailed one-time code, Firebase; **tenant slug is part of the sign-in body** (no tenant inferred from host). | `A/modules/iam/auth-routes.ts:101,121,129`; `W/lib/navigation.ts:85-87` |

**Not present at all (verified by absence in the route list above):** wallet/available balance screen, withdrawal request, earnings-per-sale list, referral link/code, share tools, leads, subscriptions, catalogue, learning, marketing resources, network performance KPIs, customer-facing pages. The nearest thing to a balance is the per-market payable shown in the bank-details response ("payouts prepared before <until> will skip you", `led_balance`) (B5 PLAN D-B5-12, `engineering/increments/B5/PLAN.md:25`).

Terminated members (all positions terminated): sign-in works; statements, notices, privacy, bank/tax stay available; team/customers/rank/new disputes answer 403 `PARTICIPANT_TERMINATED` (`A/lib/auth.ts:148-153`, B5 PLAN D-B5-06).

**Who can have a portal account (critical for the new "register via /join/CODE" flow):** only an existing active participant whose type `can_earn`, with a contact e-mail on record, invited **by staff** (`participant.manage`), and the staff member who recorded the e-mail may not send the invitation (SoD). Accounts start `invited` and take a password through an invitation link. There is **no self-registration endpoint, no password in enrolment, no T&C boolean** (`A/modules/iam/portal-accounts.ts:71-76,84-90,103-114,139-146`; `M/0500:17-25`; `W/` has no sign-up page; `engineering/transformation/audit/participants_referral.md:9`).

---

## 3. Mobile layout

- Viewport `width=device-width, initialScale=1, viewportFit: 'cover'` for safe-area insets (`W/app/layout.tsx:18-19`).
- **Phone**: fixed top bar (tenant legal name + section title, back arrow on nested pages, notification bell with unread dot, avatar) and **fixed bottom navigation, `md:hidden`, 5 items with labels**, safe-area padding `pt-safe`/`pb-safe` (`W/features/portal/shell.tsx:99,130`). Main content `pb-[calc(6rem+safe-area)]`. Tap targets `w-11 h-11` / `min-h-11` throughout (`shell.tsx`, `customers.tsx:23`).
- **>= 768 px**: same entries move into the top bar, single centred column <= 720 px; **>= 1024 px** room for the line-explanation side panel (1104 px) (`shell.tsx:126`).
- No sticky action bars, no swipe, no share sheet integration, no PWA/service worker (B-MKT PLAN D-BM-12: "No service worker"). X-15: "No native mobile app in MVP; responsive installable web app" (`engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md` X-15 row) - "installable" is **not implemented** (no manifest or service worker read in scope; UNVERIFIED for manifest).
- Verified in QA for the *staff* app: no overflow at 390/768 on 19-23 routes (`testing/UI_TESTING_REPORT.md:85,159`). **No portal-specific mobile QA result was found in the files read** (W-B5-* browser rounds pass per `MASTER_PROJECT_MEMORY.md:25`, viewport widths not stated). UNVERIFIED.
- Bottom nav is data-driven (`navigation` array from API) so adding entries is cheap, but five items is the working ceiling on a 360 px phone; the 9-item member nav in the vision must use the More pattern already in place (`W/features/portal/more.tsx:192-213 [line UNVERIFIED: file has 46 lines]`).

---

## 4. Internationalisation: en/de only, Bengali missing

| Fact | Evidence |
|---|---|
| Supported locales are exactly `['en','de']`, declared twice and equality-tested | `A/lib/locale.ts:8`; `W/features/portal/i18n/index.ts:8`; `W/features/portal/i18n/i18n.test.ts` ("SUPPORTED_LOCALES equals apps/api/src/lib/locale.ts") |
| Web catalogues `en.ts` (613 lines, ~576 keys) and `de.ts` (599 lines): typed so de must have every en key; release check also forbids empty values and placeholder drift | `W/features/portal/i18n/index.ts:11-15`; `i18n.test.ts` |
| API has **three separate catalogue sets** with the same en/de limit: mail (`dist/mail-catalogue.ts`, ~36 keys per locale), portal invitation/sign-in-code mail (`iam/mail-locale.ts`), and COMP statement/explanation texts (`comp/messages.ts`) | `A/modules/dist/mail-catalogue.ts:6,43`; `A/modules/iam/mail-locale.ts:5`; `A/modules/comp/messages.ts` (listed by grep `Catalogues`; body not read) |
| Offered locales per member = intersection of the **market's `languages`** array and SUPPORTED_LOCALES; none matching -> `['en']`; a market language without a catalogue logs `LOCALE_FALLBACK` once | `A/lib/locale.ts:27-30,65-88`; `M/0002:27` (`market.languages text[]`) |
| Effective locale = saved preference (if offered) > Accept-Language match among offered > market default | `A/lib/locale.ts:60-88` |
| DB is **already language-agnostic**: `user_account.locale` and `notification.locale` accept any `^[a-z]{2}$`, so `bn` is storable today; only application code gates it | `M/0702:6-8,52-53,57-63` |
| **Font subset is Latin only**: `inter-latin-wght-normal.woff2`, `jetbrains-mono-latin...`; Bengali script would fall back to an unspecified system font; the shared `material-symbols/outlined.css` is imported at root (~3.9 MB woff2 per BUG-132) | `W/app/fonts.ts:5,13`; `W/app/layout.tsx:4`; `engineering/BUG_REGISTER.md:170` |
| Formats use `Intl` with the locale tag; `bn-BD` digits/date would work through `Intl` but money formatting is `formatMinor` + separator hack in mails (decimal separator only, no grouping/numerals) | `A/modules/dist/templates.ts` (`amount` helper: `formatToParts(1.5)` decimal only) |
| Gaps in English-only text: public privacy outcome mail and escalation mail are hard-coded English strings, not catalogue-driven; staff and vendor mails stay English by design | `A/modules/prv/jobs.ts:11-14,39-40,77-78`; `iam/mail-locale.ts:3` |
| Shared components still leak English into the portal (step-up dialogs, some states) | `engineering/agent-memory/frontend/OPEN_ISSUES.md:55` (cited, not re-verified) |
| Pluralisation: `_one/_other` via `Intl.PluralRules` only; Bengali has `one/other` so OK; no gender/case machinery | `W/features/portal/i18n/translate.ts:22-29` |

**To add Bengali (and Hindi etc.) the touch list is:** (1) both `SUPPORTED_LOCALES` arrays; (2) new `bn.ts` web catalogue (~576 keys, plus typed completeness test); (3) the three API catalogue sets; (4) a Bengali-capable font (new `localFont` subset or system stack; budget impact, see section 8); (5) `market.languages` must contain `bn`/`bn-BD`; (6) `Intl` money/date checks; (7) staff-side wording in tenant setup (languages are chosen per market in staff UI, not read). No schema change needed. COUNSEL-REQUIRED is not relevant to the code, but see CONFLICT-7 for the market itself.

---

## 5. Notifications and mail

### 5.1 Mechanism (outbox-in-the-row)

- One `notification` row **per channel**: an `in_app` row (state `delivered` at once = the inbox) plus an `email` row `queued` when the participant has a contact e-mail and the topic is mandatory or not switched off. Written **only** by SQL functions called inside the causing business transaction: `notify_participant`, `notify_run_statements`, `notify_batch`, `notify_plan_change` (+ `notify_tax_form` in 0701). No rows for pseudonymised participants (`M/0501:100-129,132-159,164-212,216-245`; `M/0701:376-405`).
- Callers (all in the business tx): `comp/commit.ts:165` (statement.ready), `pay/batches.ts:275` (payout.sent/held), `pay/instructions.ts:127` (payout.returned), `pay/bank-details.ts:54` and `tax/routes.ts:131` (security notices), `comp/disputes.ts:74`, `prv/privacy-case.ts:166`, `pln/lifecycle.ts:239` (plan change).
- **Template registry is a SQL IMMUTABLE function** `notification_template(template)` returning `(topic, mandatory)` from a VALUES list, enforced by a table CHECK; later replaced in 0701 to add `tax_form.available`. Topics are a **CHECK list**: `statement, payout, dispute, security, privacy, plan_change`; preference topics a narrower CHECK `statement, payout, dispute` (`M/0501:10-19,28,40-42,74`; `M/0701:376-388`).
- **Channels in schema: `email, sms, messaging, in_app`; only `email` and `in_app` are implemented.** `dist_due_notifications` selects `channel = 'email'` only; B5 HANDOFF §5 defers phone/SMS/messaging (`M/0501:31,257`; `engineering/increments/B5/HANDOFF.md` section 5).
- Params contract: ids, decimal strings of minor units, ISO instants, currency, market time zone, **masked** values only; the recipient address is never stored in the row, read from the participant at send time (`A/modules/dist/templates.ts` header comment; `deliver.ts:12-14`).
- Evidence semantics: `DELETE` forbidden; only delivery fields of a queued row and `read_at` of an in-app row may change; erasure (owner only) may overwrite `params.masked`/`previous_masked` with `erased` (`M/0501:51-68`, `M/0506:294-313`, `M/0511:1-25`).

### 5.2 Delivery

- Cron `dist.notifications.deliver` every minute (`A/modules/dist/deliver.ts:80`): system realm lists due rows (limit 500), then **one tenant transaction per row** with `FOR UPDATE SKIP LOCKED`; renders in the row's locale; no address -> `undeliverable`; write failure -> retry with backoff `min(1 min x 2^(attempts-1), 1 h)`, `failed` after `MAX_ATTEMPTS = 5`; each outcome audited (`NOTIFICATION.SENT/RETRY_SCHEDULED/FAILED/UNDELIVERABLE`) (`deliver.ts:14-17,39-62,78-93`).
- Rendering: `renderNotification()` parses params with zod per template, locale fallback to en (`MAIL_LOCALE_FALLBACK`), per-key fallback (`MESSAGE_FALLBACK`); body = lines + footer link `<webUrl>/portal` (`A/modules/dist/templates.ts:58-130 [line UNVERIFIED: file has 121 lines]`).
- **Transport is a file drop, not mail**: `sendMail(mailDir, ...)` writes a `.eml` to `MAIL_DIR`; config comment: "add an SMTP transport before any hosted deployment" (`A/lib/mailer.ts:14-30`; `A/config.ts:77-78`). Eleven other call sites use the same function (grep `sendMail`). **No provider, no bounce/complaint handling, no unsubscribe link, no HTML, no attachments, no per-tenant sender.** Plain text only.
- Recipients are `participant` rows only (`notification.recipient_participant_id` FK -> participant). A member's **customers are participants too** (`customer_servicing.customer_id` -> participant, `A/modules/crm/my-customers.ts:42-45`), so e-mailing a customer is structurally possible but **no customer-facing template, preference, unsubscribe or consent record exists**.
- Tests: inbox isolation, preferences, delivery/retry/undeliverable, template rendering en/de, catalogue completeness (`A/modules/dist/notifications.test.ts:81-209`, `templates.test.ts:16-85`).

### 5.3 What it means for the new vision

| Need | State |
|---|---|
| Renewal reminders, failed-payment, subscription status | **No templates, no topics, no scheduler** (no cron selects "renewal due"; the only date-driven jobs are dispute overdue, privacy deadline, delivery). Needs: new templates + topic CHECK change (`M/0501:28`) + preference CHECK change (`M/0501:74`) + `notification_template` replacement + `TEMPLATES` entry + mail catalogue keys en/de(/bn) + web `noticeView` case (`W/features/portal/format.ts:298-343`, switch on template) + test coverage rule that every template has texts. |
| Customer-facing mail (order confirmation, access, renewal) | Needs a customer recipient model (participant with `account_type` customer is the nearest) and a **real transport**; opt-out/consent evidence is missing. |
| WhatsApp/SMS share and reminders | CORRECTED in the final review: SMS and a generic `messaging` channel exist as CHECK values (`notification.channel IN ('email','sms','messaging','in_app')`, `M/0501_b5_notifications.sql:31`; `provider_config kind 'messaging'`, `M/0101_b1_launch.sql:12`); WhatsApp has NO value or sender anywhere (`grep -ri whatsapp apps packages` returns no hits); WhatsApp delivery would need a CHECK widening or use of `messaging`. No sender, no phone verification. B5 deferred it. |
| Notification volume (sale, lead, commission pending/approved/paid) | Pattern scales (set-based SQL notifies), but rows are **append-only evidence and undeletable**; high-frequency events (every lead click) must not be modelled as `notification` rows. |

---

## 6. `portal_self` RLS pattern and the T-B5-40 sweep

### 6.1 Pattern (D-B5-02)

- Portal account = `user_account` row with `realm='portal'` and **exactly one** `participant_id` (`CHECK ((realm='portal') = (participant_id IS NOT NULL))`, composite FK, unique open account per email and per participant). Identity guard trigger: realm/tenant/participant never change; deactivated portal account never changes; email/idp_subject change only by erasure (owner) (`M/0500:17-37`; `M/0506:39-52`).
- **A portal DB transaction stays in the tenant realm** and additionally sets `app.participant_id`. `app_participant_id()` and `app_session_realm()` derive "portal" from that (`M/0500:7-13`). `inPortal()` takes the participant **only from the session**; `inTenant()` refuses portal callers with 403 `REALM_FORBIDDEN` (`A/lib/db.ts:83,120-127`); `requirePortal()` = `requireRealm('portal')` (`A/lib/auth.ts:144-146`); portal sessions carry **no roles and no permissions** (`A/modules/iam/me-routes.ts:92-105`; B5 PLAN D-B5-02).
- **RESTRICTIVE policy** on each per-participant table: `USING/WITH CHECK (app_participant_id() IS NULL OR <owner column> = app_participant_id())`. No-op for staff and jobs. Tables carrying it (policy list pinned in `packages/db/test/migrations.test.ts:97-161`): `result_line`, `run_settlement`, `payout_instruction`, `ledger_account` (all by `payee_participant_id`), `posting` (via account), `bank_detail_request/version`, `tax_profile`, `notification`, `notification_preference`, `privacy_request`, `user_account`, `payout_batch_line`, `tax_line`, `tax_form` (by participant), `case_file` and `case_event` (via `payload->>'participant_id'`), `privacy_export`, `adjustment_origin`, `case_evidence` (via parent), `session` and `portal_sign_in_code` (by acting user) (`M/0500:254-289`, `M/0506:213-234`, `M/0701:90-95`).
- **`portal_hidden`** (`USING (app_participant_id() IS NULL)`) on tables a portal tx must never see: `payout_hold`, `payout_batch` (0506), `data_export`, `data_export_file` (0602), `saved_view` (0603), `migration_opening_balance`, `migration_opening_state`, `parallel_run_difference` (0604), `tax_form_generation` (0701). Plus `portal_never_approves`: INSERT on `approval` requires `app_participant_id() IS NULL` (`M/0500:289`).
- **Triggers add write-side safety**: `case_file_insert_guard` lets a portal tx open only a dispute (with line trace copied verbatim) or a system-opened privacy/bank_detail case; `case_event_insert_guard` limits portal events to its own opened/submitted/withdrawn (`M/0506:124-207`); self bank-detail versions need cooling-off and bypass no shared-account review (`M/0506:58-97`).
- **SECURITY DEFINER helpers** reach across the self policies when a count or fact about others is needed (only counts/ids leave): `pay_shared_fingerprint_count`, `pay_payee_blockers`, `pay_pending_bank_review`, `pay_batch_period`, `portal_locale`, `tenant_by_slug` (`M/0503:56,78`; `M/0506:101,241`; `M/0512:5`; `M/0702:45-50`; `M/0500:240`). All start with `assert_participant_scope()` (`M/0503:44-52`).
- **Not covered by `portal_self`** (verified by absence from the pinned policy list): `participant`, `position`, `relationship`, `position_ownership`, `customer_servicing`, `sales_order`, `qualification_state`. Team and customers routes therefore protect themselves **in route SQL** (owned positions only, depth policy) with RLS only at tenant level. B5 PLAN says this explicitly ("Team view reads only position, path_node and participant ... their routes filter by owned positions", `engineering/increments/B5/PLAN.md:15`). Any new CRM/lead/subscription table must not copy that; it needs its own `portal_self`.

### 6.2 The T-B5-40 sweep and what new routes must satisfy

- `apps/api/test/isolation/isolation.test.ts:22-26,418-439`: the suite **generates one test per route registered by `buildApp()`** (fastify is mocked to collect routes, `route-registry.ts`). Every route needs an entry in `apps/api/test/isolation/cases.ts` or the suite throws `"<route> has no isolation case"` (`isolation.test.ts:63-67`).
- Rule A (portal routes): routes with `access: 'portal'` are called with a **tenant-B portal session** against tenant-A targets; must answer as an unknown id (`404 NOT_FOUND`, identical to a phantom id) for `object` shape, `200` for `collection`, a declared status for `own` (`isolation.test.ts:386-414`; `cases.ts:73-74,501-529`). Tenant A rows must be byte-identical afterwards (fingerprint of every tenant table and audit).
- Rule B (T-B5-40 proper): every route **not matching** `PORTAL_ALLOWED = /^[A-Z]+ \/v1\/(auth\/|me$|me\/|public\/privacy-requests$)/` (and not declared `anonymous < 400`) is called **with tenant A's own portal session**; the only acceptable responses are `401/403/404`, never 2xx, and **no canary value** (seeded names, ids, e-mails) may appear in the body (`isolation.test.ts:418-433`). A control test proves the session itself works (`GET /v1/me/statements` = 200).
- Consequences for new routes:
  1. New **staff/admin routes** pass automatically only if they use `inTenant()`/`requirePermission()`/`requireRealm('tenant')`; a route that opens its own transaction or uses `runInTenant` with a body/param tenant id or skips the realm check will fail the sweep (and violates X-08).
  2. New **member routes must live under `/v1/me/...`** to be allowed by the regex (anything else is swept as forbidden); each needs a `cases.ts` entry (`portal('object'|'collection'|'own', ...)`).
  3. New **anonymous/public routes** (catalogue, checkout, join link capture, quotation request) must be declared in `cases.ts` with `anonymous: <status < 400>` or they are treated as "must be refused to a portal session" and the sweep fails (`isolation.test.ts:423`). Public routes must also resolve the tenant without a session (precedent: `tenant_by_slug` SECURITY DEFINER in system realm, `M/0500:240-250`; used by `A/modules/prv/portal-routes.ts:104`), rate-limited (`signInRateLimit`, `portal-routes.ts:101`) and idempotent (`idempotent()` + `digestBody()`).
  4. New **per-participant tables** need: `apply_tenant_rls`, a `portal_self` or `portal_hidden` RESTRICTIVE policy, an entry in the pinned policy list (`migrations.test.ts:101-161`, test at `:245` demands exact equality), and **a row in `prv_personal_data_map()` (or an exclusion with reason) for every FK to `participant`/`user_account`** - `b5-guards.test.ts:533-547` introspects `pg_constraint` and fails on a key the map lacks, and requires exported section keys to equal map sections. A matching section must be added to `prv_personal_data()` (`M/0504:295`).
  5. New **permissions** for admin nav items need the permission catalogue plus a new migration refreshing base roles (0505 pattern; test `permissions.test.ts` fails when catalogue and migration differ, `M/0505:1-4`) and the role-matrix test (`A/test/role-matrix.test.ts`, exists; contents not read).
  6. New **settings keys** whose change needs approval must be added to `approval_setting_keys()` (`M/0505:11-15`) and the TEN registry.

---

## 7. Privacy (PRV)

| Capability | Facts | Evidence |
|---|---|---|
| Request intake | Three channels: portal (verified by session, subject = self, one open per type per participant via advisory lock), **public form** (`POST /v1/public/privacy-requests`, tenant by slug, unverified, requester name/email/ref sealed, same answer whether or not a member matches, rate-limited per tenant+email), staff-recorded. Request and its **system-opened `privacy` case** created in one tx. | `A/modules/prv/portal-routes.ts:35-48,75-123 [line UNVERIFIED: file has 114 lines]`; `A/modules/prv/requests.ts:91-111`; `M/0504:7-66` |
| Types | access, correction, erasure, portability. Retention basis required at submit for access/portability/erasure. | `A/modules/prv/privacy-case.ts:39,84-86` |
| Workflow | Identity verification by DPO (`contact_match`/`document`/`other`) sets subject and `due_at` = received + `privacy.policy.response_days[market]` (unset: no deadline, shown as such); submit then approval by a **different** `privacy.manage` holder; staff related to the subject cannot decide. Daily cron escalates open requests within `privacy.policy.escalate_before_days`, mailing active `privacy.manage` holders. | `privacy-case.ts:188-222`; `prv/jobs.ts:51-70,102-113` ; `M/0504:576-592` |
| Export | `prv_personal_data()` gzip JSON over a **personal-data map** (every participant/user FK is either exported under a section or excluded with a reason, test-pinned); hash on insert; deleted only by erasure of its subject; download audited. Money as strings, bank/tax masked. | `M/0504:96-120,222-273,295-410`; `A/modules/prv/requests.ts` (`exportOf`) |
| Correction | Sealed corrected values; only field names in the case; applied by SECURITY DEFINER function limited to display_name and contact{email,phone}. | `M/0504:537` (`prv_correct_participant`); `privacy-case.ts:108-125` |
| Erasure | **Pseudonymisation, not deletion**: participant name/contact/identity doc nulled; portal account credentials, sessions IP/UA, sign-in attempts, signals, bank sealed details, tax ids cleared; **retained**: positions, relationships, result lines, snapshots, journal, postings, payout instructions, bank fingerprints, tax residency/entity type, notifications (masked), cases, audit. Deferred (409 `ERASURE_DEFERRED`, PV001) while: open payable, payout in flight, active hold, open money/dispute/restatement case, open uncommitted run holding the subject's lines. Replay hash proven identical after erasure (M-3). | `M/0504:413` (`prv_erasure_blockers`) and `M/0504:455` (`prv_erase_participant`); `M/0506:250-402`; `privacy-case.ts:25-37`; `MASTER_PROJECT_MEMORY.md:25` |
| Owner-only exemptions | Guards that make sealed/history data immutable have an owner-only escape (`acting_as_owner()` = table owner role) used only inside the SECURITY DEFINER erasure/correction functions; `nmp_app` keeps every refusal. | `M/0506:9-35`; `M/0504:139-143` |
| Breach contacts | Tenant setting `privacy.breach_contacts`, vendor reads logged in both logs, go-live and first load blocked until recorded. | `A/modules/prv/breach-contacts.ts:15-45` |
| Tests | Public form, verification, SoD, scope, export, correction, deadline job, erasure deferral (`prv/privacy.test.ts:75-329`); breach contacts (`prv.test.ts`). **TS-28 automated replay-after-erasure test missing**; SEC-B5-1..6 fixed but not re-reviewed (`MASTER_PROJECT_MEMORY.md:26`). |

Gaps relevant to the new model: privacy requests are keyed to **participants**; the public form and exports know nothing about customer-side data (subscriptions, payment methods, leads, WhatsApp numbers); the personal-data map will have to cover every new table, and erasure blockers (`prv_erasure_blockers`) know nothing about pending/approved commissions or live subscriptions. The CAS portal-case shortcut (`requests.ts:115-118`, raw INSERT because `openSystemCase` records no actor) is a documented debt that new portal-opened cases will also hit.

---

## 8. Bundle and performance budget (150 KB)

- **Definition**: NFR-PERF-06 (marked "proposed", O-11 open): 1.6 Mbit/s, 300 ms RTT, usable <= 3 s, **<= 150 KB transfer excluding cached fonts, on the statement page** (`engineering/context/UI_UX.md:692,774`; `engineering/increments/B-MKT/PLAN.md:25`, AC-34.1/TS-30).
- **It is a one-page budget, not a portal budget.** Enforced by (a) `apps/web/scripts/statement-budget.mjs` (gzip/br bytes of the document + every referenced script/stylesheet, fonts excluded, exit 1 above `150 * 1024`, `:11`), which is **not wired into any package script or CI** (grep: no `budget` in `package.json`/`apps/web/package.json`/`.github/workflows/deploy.yml`); only `statement-budget.test.ts` unit-tests the script against a local server; (b) `features/portal/statement-bundle.test.ts:11-42`, a static import-graph test that statement client scripts include neither the catalogues nor any staff feature module.
- **Current result: NOT MET.** Round 3: 179.3 KB (document 21.3, CSS 9.4, JS 148.6: react-dom 70.1 + Next runtime 45.4 + other 33.1); CDP cold 185.7 KB; framework + CSS floor ~149 KB alone; fonts 4.0 MB (3.9 MB Material Symbols) exempt by definition but dominant on first load; content visible 0.36 s passes. Owner decision pending: amend budget or remove client JS from the route (`engineering/BUG_REGISTER.md:170`; `engineering/IMPLEMENTATION_TASKS.md:202` TK-BM-13; `engineering/increments/B-MKT/HANDOFF.md:38,60`).
- **What the budget constrains today (design rules already encoded):**
  1. Portal pages that matter are **server components** that render complete HTML from API calls made server-side with forwarded cookie/UA/language/IP (`W/features/portal/i18n/server.ts:1-60`); interactions are links or small islands; "Show more" is `?x=14` links, not client fetches.
  2. **One catalogue per request**: layout hands the shell only the session locale's catalogue; client code must import `i18n/translate.ts`, never `i18n/index.ts` (BUG-132: all catalogues cost ~19 KB gzip per page) (`W/features/portal/shell.tsx:36-38`; `statement-bundle.test.ts:11`; layout `W/app/(portal)/layout.tsx:12-25`).
  3. `prefetch={false}` on shell and statement links (a prefetch of every linked section hurt the budget) (`shell.tsx:103,133`).
  4. No client polling, no images, no service worker; system-font-first stack.
  5. Pages that **are** client components today: team, customers, notifications, language, my-data, payment-details (`'use client'`; `customers.tsx:1`). They are outside the measured path and would each ship the React client runtime.
- **Implications for the new vision**: a sales center (share sheets, copy-link, WhatsApp/Facebook share, live lead tables, charts), marketing asset galleries (images/video/decks) and a learning center with video are **inherently heavier than the statement page** and will not satisfy 150 KB unless: the budget is re-scoped per page class (decision needed, DEC-level), media is lazy and excluded, share actions use plain `href` intents (`wa.me`, `facebook.com/sharer`) with a tiny island for clipboard, and dashboards stay server-rendered. Bengali font weight (section 4) must also be accounted for. Because the check is manual and single-route, any regression elsewhere is invisible; wiring it into CI per page class is a prerequisite for credible performance claims.
- Server-side load: statements are derived per request with a documented shortcut to add a cache at 300 ms p95 (`A/modules/comp/statements.ts:14`); no other performance measurement of portal endpoints was found. Isolation sweep and portal tests run in the standard suite (220 files, 4763 tests, 131 s on nmp_test_3 at 0512 per `MASTER_PROJECT_MEMORY.md:25`; later increments grew it).

---

## 9. What works / what is incomplete

**Works (evidence of tests or docs):**
- Portal auth: password, emailed code, Firebase link, TOTP optional, re-auth window for bank/tax/erasure (`M/0500:136-150`, `A/modules/iam/auth-routes.ts:101-129`).
- DB-level self scoping with sweeps on both sides (6.1, 6.2); no 2xx for portal on staff routes.
- Notification inbox + preferences + retrying delivery; localised en/de mails with market-zone dates (`dist/notifications.test.ts`, `templates.test.ts`).
- Statement/line explanation/dispute flow with one-open-per-line, overdue escalation job (`M/0502`, `comp/disputes.ts`).
- Privacy: end-to-end intake -> verification -> two-person decision -> export/correction/erasure with deferral and replay safety.
- Server-rendered, low-JS, safe-area-aware mobile shell; locale negotiation; accessibility basics (skip link, aria-current, 44 px targets).

**Incomplete / debt (all from the files read or the B5/B-MKT handoffs):**
- 150 KB statement budget not met; not automated (8).
- Real mail transport absent; no bounce handling; plain text only (5.2).
- SMS/messaging channels, phone codes: deferred; staff in-app inbox: deferred; credit-expiry notices, earnings disclosure link (SC-40), portal PDF statements, portal tax-id unmask: deferred (`engineering/increments/B5/HANDOFF.md` section 5).
- SEC-B5-1..6 and B-MKT SEC-BM-1..4 fixes not re-reviewed or browser-checked; TS-28 replay-after-erasure automated test missing; BUG-112/119 API parts, BUG-120, BUG-131 (analyst gate, web) open (`MASTER_PROJECT_MEMORY.md:14,26`).
- Public privacy outcome/escalation mails English-only; portal accessibility screen-reader pass (TS-54) not run (`TRACEABILITY.md:137`).
- Several test DBs lag migrations (nmp_dev/e2e/test at different numbers; migrate refuses edited-in-place checksums) (`MASTER_PROJECT_MEMORY.md:14`).

---

## 10. Reusable for the Digital Products & Services model

| Asset | How to reuse |
|---|---|
| Portal realm + `inPortal`/`requirePortal` + `portal_self` | Member-facing sales, lead, customer, commission-statement, wallet-view tables each get an owner column + RESTRICTIVE policy + pinned-policy-list entry. Keep "participant only from session". |
| Outbox-in-the-row notification pattern (`notify_*` SQL) | New templates for commission pending/approved/paid/reversed, subscription renewal/expiry/failed payment, lead assigned, service order status. Extend topic CHECK, template function, mail catalogue, `noticeView`. Keep params to ids/masked values. |
| Delivery cron with per-row tx, backoff, audit | Swap `sendMail` file drop for a real provider adapter behind the same `sendMail(config, mail)` seam; keep retry/audit logic. Also reusable for renewal-reminder scheduling by adding a system job that calls `notify_participant`. |
| i18n framework (typed catalogues, release check, `translate.ts` client-light, per-request single catalogue, `negotiate`, market-offered locales) | Add `bn` (and others) with the touch list in section 4. Market-offers-locale model fits per-market language rollout. |
| Server-component + link-based interaction discipline, shell, bottom-nav (data-driven `navigation`), More menu | Home dashboard, Marketplace, My Sales, Earnings & Wallet pages as server components; extend `portalNavigation()` and More. Keep `prefetch={false}`. |
| Privacy module (requests, case type, export map, erasure with blockers, deadline job, public form) | Extend map and blockers for new tables; reuse for customer data-subject requests (public form already supports non-members). |
| `tenant_by_slug` + public-route pattern (rate limit, idempotency, digested body, system-realm tenant resolution) | Template for public catalogue, `/join/CODE` capture, quotation request, checkout callbacks. |
| Portal profile/eligibility facts (`portal_profile`, `portal_invite_target`) | Starting point for the dashboard identity strip and onboarding eligibility; `can_sponsor`/`has_downline` already drive nav. |
| Isolation sweep machinery (`cases.ts`, route registry) | Free regression net for every new route; keep adding cases. |
| Re-auth/step-up, cooling-off bank change, shared-account review | Direct fit for withdrawal-request security (new vision 9) without inventing new controls. |
| `statement-budget.mjs` and `statement-bundle.test.ts` | Generalise to per-page budgets and import-graph guards for each new page class. |

---

## 11. Conflicts with the new vision (each needs a superseding ADR or an explicit decision)

| ID | Item | Why it conflicts | Severity |
|---|---|---|---|
| CONFLICT-1 | **Self-registration / `/join/CODE`** | Portal accounts exist only for existing, active, `can_earn` participants with a staff-recorded contact e-mail, invited by staff with a second-person rule; no password at enrolment, no T&C boolean, no referral capture, no tenant resolution for anonymous callers (`portal-accounts.ts:71-114`; `M/0500:17-25`; `participants_referral.md:9`). X-16 "No customer accounts / storefront screens; only two public customer-facing pages". | high |
| CONFLICT-2 | **Wallet, available balance, withdrawal requests** | X-03 "No wallets, stored value ... derived 'earnings balance owed by the tenant'"; X-04 never debit a distributor; payouts are staff-prepared batches approved by finance, not member-initiated; the portal has no balance/withdraw screen. A member-initiated withdrawal flow and "available balance" must be framed as derived ledger balances plus a *request* feeding the existing batch/approval flow, or X-03 must be superseded. | high |
| CONFLICT-3 | **Dashboard KPIs: network performance, growth, ranking, pending commissions "performance"** | BR-HON-01/X-01 forbid leaderboards, growth figures, targets, streaks, rankings; UI code comments encode it (`home.tsx:15`, `team.tsx:24`, `rank.tsx:14`, `customers.tsx:18`). X-02: earnings only from real payouts. "Network performance" must be restricted to real sales volume/commissions, no recruit counts as performance (also vision 12). | high |
| CONFLICT-4 | **Member CRM (lead pipeline, follow-ups, notes, comms history)** | X-13 "no ... CRM pipelines"; current My Customers is read-only, no per-customer earnings, contact masked and hidden by default. Customer PII held by members also changes the privacy model (member becomes a controller/processor question: COUNSEL-REQUIRED). | high |
| CONFLICT-5 | **Learning center, marketing resource center (video, decks, banners)** | X-13 "no ... LMS, marketing automation"; no content/asset storage in portal; also the X-17 "no recruiting tools" line constrains what scripts/templates may say. Budget (8) conflicts with media-heavy pages. | medium |
| CONFLICT-6 | **Customer purchase journey / customer accounts** | X-16; portal realm = earners only; no customer realm, checkout, payment provider integration, subscription objects in this subsystem. | high |
| CONFLICT-7 | **Bangladesh as a target market and Bengali UI** | X-20/DEC-20 "Do not sell to Bangladeshi MLM operators"; research-completion/70:15-17 (multi-level marketing effectively unlicensed, enforcement 2022 and 2025) and 75:34-40,49-51 ("Bangladesh MLM: Do not enter"; "single-level affiliate: Watch; ask counsel AQ-BD-01"). Data-protection ordinance/localisation conflict C-BD-1 unresolved (70:57-68). All **COUNSEL-REQUIRED**; this audit asserts none of it as settled law. Product consequence: a recruitment-free, single-level product-sales design is the only shape those documents leave open. | high |
| CONFLICT-8 | **WhatsApp/SMS notifications and share** | Channels deferred (B5 HANDOFF section 5); no sender, no consent evidence; mail itself is a file drop. | medium |
| CONFLICT-9 | **Full network view** | Team view intentionally shows named levels only to `named_depth`, deeper as counts, tied to tenant `genealogy.visibility_policy` (`team-routes.ts:14,47-72`); "full network" with performance metrics widens exposure of other people's data. | medium |
| CONFLICT-10 | **150 KB / low-bandwidth NFR vs richer member app** | Section 8; budget unmet today; decision TK-BM-13 pending. | medium |
| CONFLICT-11 | **Portal sign-in needs tenant slug** | Sign-in bodies carry `tenant` (`W/lib/navigation.ts:85-87`, `auth-routes.ts:121,129`); `company.com/join/CODE` and per-company domains need host-to-tenant resolution not present in the code read. | medium |

No conflict: mobile-first/bottom nav (X-15 is "responsive web app", consistent), transparent commission breakdown (statement explanation already per line with trace), no income-guarantee claims (X-01/X-02 already enforced in UI and tests).

---

## 12. Backward-compatibility hazards

1. **Existing portal accounts and members**: `user_account` rows of realm `portal` are pinned to one participant and **cannot change realm, tenant or participant** (trigger `user_account_identity_guard`); a deactivated one is frozen forever (`M/0500:29-37`, `M/0506:39-52`). A re-invite creates a new row. Any migration that "upgrades" accounts for the new model must go through the owner role or add rows, not UPDATE.
2. **Evidence tables are append-only**: `notification` (no DELETE, limited UPDATE), `privacy_request` (set-once columns), `case_event`, ledger `posting`/`journal_entry`, `bank_detail_version` history (`M/0501:51-68`, `M/0504:68-90,178-202`). New notification topics/templates cannot rewrite old rows; CHECK changes must keep old template/topic pairs valid (0701 shows the safe `CREATE OR REPLACE` pattern).
3. **Frozen migrations and ranges**: B5 owns 0500-0599, B6 0600-06xx, B-MKT 0700-0705 (next 0706), V1 reserved 0800-0899 (`MASTER_PROJECT_MEMORY.md:87`); "never edit 0001-0606"; `migrate` refuses checksum changes; several dev/test DBs are at different numbers and some were edited in place and need reset (`MASTER_PROJECT_MEMORY.md:14,26`). The transformation needs a **new, unreserved range** (propose 0900+; decision for the orchestrator) and a safe migration/backup runbook; 0507-0509 are unused gaps but inside the B5 range and unsafe to reuse.
4. **Pinned lists that fail loudly** (good, but they force coordinated edits): policy list equality (`migrations.test.ts:245`), personal-data map vs FKs (`b5-guards.test.ts:533-547`), catalogue equality en/de, `nav.*` and `errors.*` coverage of portal codes (`i18n.test.ts`), permissions catalogue vs 0505-style role migration, `approval_setting_keys()` pin, isolation `cases.ts`. A new module cannot be merged "quietly".
5. **Statement/commission history**: statements are **derived on read** from committed `result_line`/`run_settlement`; there is no statement table, and `ledger_account`/`posting` keyed by `payee_participant_id`. Introducing per-sale commissions with pending/approved/paid/reversed states must either feed the existing run/ledger pipeline or live in a **parallel ledger whose totals reconcile**; mixing the two without a reconciliation rule would break `withheld`/`net_payable`, tax lines (`tax_line`), payout batching and erasure blockers. Existing members' statements and payable balances must remain readable and byte-identical.
6. **Erasure blockers and exports are exhaustive lists**: adding commission/subscription tables without extending `prv_erasure_blockers` (`M/0506:250-291`) would let an erasure pseudonymise a member who still has pending commissions/open subscriptions; without extending `prv_personal_data` the access export becomes incomplete (a compliance regression). Retained-vs-cleared lists are duplicated in SQL (`M/0702:392-409` newest) and TS (`privacy-case.ts:25-37`) and checked against each other.
7. **Notification model**: `notification.recipient_participant_id` FK and per-channel-row design; preferences limited to three topics; `locale` set on insert by trigger from the account locale or market language (`M/0702:57-63`), so notices written before a member switches to Bengali stay in their original locale.
8. **Nav/UX contract**: `portalNavigation()` keys are asserted against catalogue keys; renaming `earnings`/`rank` keys or adding keys without catalogue entries fails tests; E2E and visual regression scripts reference `/portal/*` paths (not inspected). Renaming "Earnings" to "Earnings & Wallet" is a label change only.
9. **Team view depth policy** is stored per tenant (`genealogy.visibility_policy`, `named_depth`); widening it changes what existing members can see about others (privacy/consent hazard; COUNSEL-REQUIRED).
10. **Guard assumptions about "customers"**: `customer_servicing` + `sales_order.attributed_position_id` define a member's customers; new subscription customers who are not participants would be invisible to `my-customers.ts` queries and to the privacy map unless modelled as participants.
11. **Tenant-less public routes** added for join/catalogue run in system realm until a tenant is resolved; getting this wrong breaks X-08 ("never accept tenant id from the client") and the isolation suite.
12. **Config-not-code rule**: X-11/DEC-14 - no numeric rate, threshold, window in code; all such values come from settings/market packs. Budget numbers (150 KB), cooling-off hours, response days, retry counts (`MAX_ATTEMPTS = 5`, backoff base) are partly **hard-coded constants** in `deliver.ts:14-17` (technical, not financial); any commission or reminder-timing values the new model adds must follow the settings path, with `PROPOSED DEFAULT` labels and business confirmation.

---

## 13. Proposed defaults / missing business rules to confirm (all PROPOSED DEFAULT, configuration, not facts)

- Renewal reminder offsets (e.g. N days before expiry, and after a failed payment): setting `notifications.renewal_reminders` per offering/market. PROPOSED DEFAULT: none shipped; tenant must configure. Business confirmation required.
- Customer e-mail consent and unsubscribe policy: needed before any customer-facing mail (COUNSEL-REQUIRED per market).
- Which events a member may opt out of (current: statement, payout, dispute only). PROPOSED: add `sales`, `commission`, `subscription` optional topics; security/privacy/plan-change stay mandatory.
- Page-class performance budgets (statement 150 KB keep; dashboard/sales pages separate budget; media excluded and lazy): decision owner = architect (TK-BM-13 follow-up).
- Account provisioning model for referred sign-ups: who verifies identity/contact for a self-registered member, whether `can_earn` is granted by default or after onboarding/T&C acceptance, whether the two-person invite rule applies. Currently undefined by the founder text; do not invent.

---

## 14. Evidence index (path:line - fact)

- `packages/db/migrations/0500_b5_identity.sql:7-13` - `app_participant_id()`, `app_session_realm()`.
- `packages/db/migrations/0500_b5_identity.sql:17-25` - portal account CHECK and unique open-account indexes.
- `packages/db/migrations/0500_b5_identity.sql:29-37` - identity pinned by trigger.
- `packages/db/migrations/0500_b5_identity.sql:156-198` - `portal_sign_in_code` (hash only, 5 attempts, single use).
- `packages/db/migrations/0500_b5_identity.sql:202-236` - `portal_profile`, `portal_invite_target`.
- `packages/db/migrations/0500_b5_identity.sql:240-250` - `tenant_by_slug` (system realm).
- `packages/db/migrations/0500_b5_identity.sql:254-289` - first `portal_self` set, `portal_never_approves`.
- `packages/db/migrations/0501_b5_notifications.sql:10-19,23-47,51-68,71-95` - template map, table, guard, preferences, policies.
- `packages/db/migrations/0501_b5_notifications.sql:100-129` - `notify_participant`.
- `packages/db/migrations/0501_b5_notifications.sql:248-262` - `dist_due_notifications` (email only).
- `packages/db/migrations/0502_b5_cases.sql:6-7,23-54` - one open dispute per line; portal case insert guard.
- `packages/db/migrations/0503_b5_self_service.sql:35-52,56-76,78-116` - settings lookup, scope assert, shared-account count, payee blockers.
- `packages/db/migrations/0504_b5_privacy.sql:7-66,96-130,222-273,295,413,455,576` - privacy tables, export, personal-data map, export function, blockers, erasure, deadline lookup.
- `packages/db/migrations/0505_b5_base_roles_settings.sql:5-15` - base-role refresh and `approval_setting_keys()`.
- `packages/db/migrations/0506_b5_review_fixes.sql:9-35,39-52,58-97,124-207,213-238,250-291,294-313,318-402` - owner allow-list, account guard, cooling-off guard, case guards, self scope completed, blockers incl. open runs, notification guard, erasure with session cleanup.
- `packages/db/migrations/0510_b5_batch_exclusions_at_approval.sql:1-5` - approval stores recalculated exclusions so `notify_batch` announces reasons in force.
- `packages/db/migrations/0511_b5_erase_previous_masked.sql:1-25` - `erased_notice_params`, guard widened.
- `packages/db/migrations/0512_b5_pending_bank_review.sql:5-12` - definer lookup of undecided bank_detail case.
- `packages/db/migrations/0702_bmkt_registers_locale.sql:6-8,32-63` - `user_account.locale`, any 2-letter notification locale, insert trigger.
- `packages/db/migrations/0701_bmkt_tax.sql:90-97,376-388` - `tax_line`/`tax_form` portal policies, template added.
- `packages/db/test/migrations.test.ts:97-161,245` - pinned policy list and equality test.
- `packages/db/test/b5-guards.test.ts:533-547` - personal-data map vs FK introspection.
- `apps/api/src/modules/dist/deliver.ts:14-17,39-62,78-93` - delivery constants, outcomes, cron.
- `apps/api/src/modules/dist/routes.ts:14-16,43-63,105-128` - inbox and preferences API.
- `apps/api/src/modules/dist/templates.ts:58-130 [line UNVERIFIED: file has 121 lines]` - templates and render.
- `apps/api/src/modules/dist/mail-catalogue.ts:6-43` - en/de mail texts.
- `apps/api/src/lib/mailer.ts:14-30`, `apps/api/src/config.ts:77-78` - file-drop transport, SMTP TODO.
- `apps/api/src/lib/locale.ts:8,27-30,65-88` - locales and negotiation.
- `apps/api/src/lib/db.ts:83,120-127`; `apps/api/src/lib/auth.ts:144-153` - `inPortal`, `inTenant` refusal, `requirePortal`, terminated rule.
- `apps/api/src/modules/iam/me-routes.ts:71-80,92-105,182-195` - portal navigation, `/v1/me` portal shape, locale update.
- `apps/api/src/modules/iam/portal-accounts.ts:71-114,139-146` - eligibility, SoD, invitation insert.
- `apps/api/src/modules/gen/team-routes.ts:14,47-72,77-103`; `apps/api/src/modules/crm/my-customers.ts:12-14,33-46,94-149` - team and customers behaviour.
- `apps/api/src/modules/prv/*` - as cited in section 7 (`portal-routes.ts:35-123 [line UNVERIFIED: file has 101 lines]`, `requests.ts:91-119`, `privacy-case.ts:25-39,188-222`, `jobs.ts:11-14,102-113`, `breach-contacts.ts:15-45`).
- `apps/api/test/isolation/isolation.test.ts:22-26,63-67,386-439`; `cases.ts:73-74,488-529` - sweep and per-route cases.
- `apps/web/src/features/portal/shell.tsx:36-49,99,126,130`; `home.tsx:13-17,95-120`; `more.tsx:192-213 [line UNVERIFIED: file has 46 lines]`; `language.tsx:12-17`; `notifications.tsx:17-20`; `customers.tsx:15-23`; `team.tsx:24`; `rank.tsx:7-14` - UI facts.
- `apps/web/src/features/portal/i18n/index.ts:8,11-20`; `i18n.test.ts` - locales, catalogues, release checks.
- `apps/web/src/app/layout.tsx:4,18-19`; `apps/web/src/app/fonts.ts:5,13` - viewport, icon font, Latin-only fonts.
- `apps/web/scripts/statement-budget.mjs:11`; `apps/web/src/features/portal/statement-bundle.test.ts:11-42`; `engineering/BUG_REGISTER.md:170`; `engineering/increments/B-MKT/PLAN.md:25` - budget definition, guards, status.
- `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md` X-01..X-24 rows (lines 43-66) - never-build register.
- `research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:15-17,38-41,57-68,78-79`; `75_MARKET_RESCORE_BANGLADESH_INDIA.md:34-40,49-51` - Bangladesh screening (secondary sources, no counsel review).
- `engineering/MASTER_PROJECT_MEMORY.md:14,22-26,87` - B5 contracts, open items, migration ranges.
