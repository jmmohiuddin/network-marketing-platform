# Gap analysis: Marketing and sales resource center

Area: banners, social posts, videos, presentations, brochures, pricing documents, demo links, sales scripts, WhatsApp and e-mail templates, FAQs per offering; admin upload and management; member browse and share; asset storage; claims-review workflow so members only share approved, compliant copy.

Method: the 12 audit notes in `engineering/transformation/audit/`, plus direct re-reads of the code cited below (`A/` = `apps/api/src/`, `M/` = `packages/db/migrations/`, `W/` = `apps/web/src/`). Sibling gap notes (`gap/catalog.md`, `sales_center.md`, `registration_onboarding.md`, `services.md`, `member_dashboard_ux.md`) were read so table and rule names line up. Anything I did not verify is marked UNVERIFIED or "(audit)". Legal points repeat only what `research-completion/70_*` and `75_*` say; they are COUNSEL-REQUIRED. No limit, window, size, count or rate below is a fact: every value is a PROPOSED DEFAULT stored as approved configuration (X-11 / DEC-14) and needs business confirmation.

## 1. Verdict

- **There is no marketing or sales resource center.** No table, route, permission, navigation entry, screen or file in `apps/`, `packages/` or `site/` stores or serves marketing collateral. `site/network.phoyev.com/assets/` contains only `lead.js` (verified by `ls`), so there is no existing banner, brochure or deck to migrate. The only copy to reuse is HTML on the static site, which carries claims that other gap notes refuse to import (`catalog.md` C30, `sales_center.md` SC33).
- **The nearest asset is `document` plus `DocumentStore`, and it is the wrong shape.** `document.class` is a closed list (`M/0004_import_compliance.sql:7`); the upload route accepts only `evidence` and `agreement` (`A/modules/aud/evidence-file.ts:19-21`); content is sniffed to PDF, PNG or JPEG only (`evidence-file.ts:10-14`); the default cap is 10 MiB (`A/config.ts:90`); `assert_document_referenceable` allows one reference, by the uploader (`M/0200_b2_participants.sql:62-71`); reads are limited to `evidence` and `agreement` through the objects that reference them (`aud/documents.ts:93`). Shared, many-reader marketing assets cannot use it without bending its guarantees. Reuse the **pattern** (store interface, sha256, magic-byte sniffing, sanitised names, audited upload and download, idempotency), not the table. This matches `catalog.md` C3 (`media_asset`).
- **The claims-review workflow has no equivalent.** Approval primitives exist (`approval` table with `CHECK (approver_id <> preparer_id)`, `M/0002_tenancy_iam.sql:60-75`; SoD helpers used in `par/participant-types.ts`, `pay/batch-routes.ts`, `comp/routes.ts`; guardrail decisions that are insert-only with acknowledgement in `cpl/guardrails.ts`). But the guardrail checks inspect plan rule graphs only (`cpl/guardrail-checks.ts:43-117`), and the word scans are build-time tests over source code, not data (`W/refused-content.test.ts:6-14` scans for "wallet"; TS-53 regex at `W/features/portal/team-rank.test.tsx:158-160` covers five portal screens). A claims check over uploaded or authored content is new.
- **The member side has no home.** Portal navigation is five entries, Home, Earnings, Rank, Team or Customers, More (`A/modules/iam/me-routes.ts:69-79`). Portal sessions can serve audited downloads (pattern: `A/modules/tax/forms.ts:111-114` with `requirePortal`/`inPortal`), but nothing lists shared content.
- **Infrastructure gaps that block video and large decks:** global `cache-control: no-store` is set in an `onSend` hook on every response (`A/app.ts:40-45`), the document content route returns a whole buffer with no `Range` handling (`aud/routes-documents.ts`, GET `/v1/documents/:id/content`; grep for "range" finds none), the CSP is `default-src 'self'`, `img-src 'self' blob: data:`, no `media-src`, `frame-src` only for Firebase on auth pages (`W/lib/csp.ts:15-26`), local disk store only (`aud/document-store.ts:11-47`), no malware scan (grep: none), no backup of any file volume (`deploy/README.md:44-45` per deploy audit).
- **Overall:** about 5% reusable pattern, 95% new. Estimated area size **L to XL** if native upload and storage of video is in scope, **L** if video is link-out only (recommended first cut). Biggest risks: claims/compliance process design, storage and backup, and Bangladesh legality of any referral or commission-related collateral (COUNSEL-REQUIRED).

## 2. Verified existing assets (reusable)

| Asset | Evidence | Use here |
|---|---|---|
| `DocumentStore` interface (put/get/remove by tenant uuid and document uuid), disk implementation, uuid-only keys, write-once, mode 0600 | `A/modules/aud/document-store.ts:11-47` | Template for a `MediaStore` interface; needs streaming and Range; object-store implementation later (E-ADR-13 says S3-compatible later) |
| Magic-byte type detection, never trusting client MIME or name; `sanitiseFileName` (NFC, strips control and bidi chars); `contentDisposition` (RFC 8187) | `aud/evidence-file.ts:10-52` | Extend the signature table; keep the rule "type from content" |
| Audited, idempotent upload with file written last so a rollback leaves no orphan | `aud/routes-documents.ts` POST `/v1/documents` (`DOCUMENT.UPLOADED`, cleanup in catch) | Same transaction shape for `POST /v1/media-assets` |
| Multipart limits per request (files 1, fields, fileSize) | `evidence-file.ts:44-53`; `multipart` registered in `aud/index.ts:15` and `imp/index.ts:17` | Reuse; add size limits from settings, not constants |
| `FileDropZone` (extension allow-list, `maxBytes`, takes first file only) | `W/components/file-drop-zone.tsx` | Admin upload control; extend for images/video preview |
| Approval table with preparer is not approver CHECK; `requireStepUp`; `recordAudit` hash chain | `M/0002:60-75`; `A/lib/auth.ts`; `A/lib/audit.ts` | Author is not reviewer on every asset version |
| Insert-only decisions with acknowledgement and evidence (pattern) | `A/modules/cpl/guardrails.ts:32-134` (audit) | Pattern for `marketing_asset_review` |
| Approval-gated tenant settings with no defaults; unset key refuses the action | `A/modules/ten/settings.ts:40-45`, `approverPermission` field | Home for every PROPOSED DEFAULT below |
| Portal self-scope RESTRICTIVE policy pattern, no-op when `app.participant_id` unset | `M/0500_b5_identity.sql:254-276` | Template for a state/visibility policy on `marketing_asset*` and a `portal_self` on use records |
| Portal audited download route | `A/modules/tax/forms.ts:94-114` | Member asset download route |
| Notification outbox-in-the-row, `notification_template()`, topic CHECKs (6 topics; preferences 3) | `M/0701_bmkt_tax.sql:376-386`; `M/0501_b5_notifications.sql:28,74` | "New or withdrawn asset" notices (needs a new topic) |
| `brand` table (name only, unused beyond delete guard) | `M/0100_b1_structure.sql:30` | Possible offering-line scope (OQ-CAT-3 in `catalog.md`) |
| Server-driven navigation with permission gating | `me-routes.ts:22-59,117-125` | Admin "Marketing Resources" entry |
| Full-export model test: every table must be listed or excluded | `A/modules/int/export-model.ts:27-47,87` | New tables must be added; file bytes are not part of table export (UNVERIFIED) |

## 3. Requirement matrix

Status: exists / enhance / new / drop / conflict. Size S/M/L/XL.

| # | Requirement | Status | Existing assets (verified) | Work needed | Size | Risk |
|---|---|---|---|---|---|---|
| RC1 | Asset library with kinds: banner, social post, video, presentation, brochure, pricing doc, demo link, sales script, WhatsApp template, e-mail template, FAQ | new | None. `document` unsuitable (see Verdict) | `marketing_asset` (kind, title, offering, audience, purpose, locale, state) + immutable `marketing_asset_version`. Kinds are a closed CHECK widened by additive migration; adding an offering never needs code, adding a brand-new kind does (stated limit) | L | Medium |
| RC2 | Per-offering association; admin uploads per offering | new | `offering` is proposed in `catalog.md`; `offering_resource_link` proposed there as the link table | `marketing_asset.offering_id` (nullable for company-wide) and optional plan binding; catalog owns the link, this area owns files and text. Blocked on catalog | M | Medium: ordering dependency |
| RC3 | Admin upload, replace, retire, manage | new | `FileDropZone`; upload route pattern; no permission exists (catalogue `permissions.ts:12-91` has none for marketing) | `POST /v1/marketing-assets`, versions, state transitions; permissions `marketing.read`, `marketing.manage`, `marketing.approve`; staff screen under a "Marketing Resources" nav entry | L | Medium |
| RC4 | Asset storage | new | `DocumentStore` disk impl. Local disk only, no backup, no scan, 10 MiB default cap | `media_asset` table + `MediaStore` interface (disk first); allow-list and size caps from settings; quarantine until scanned (`scan_state`); same-origin serving with `Range` and per-route caching override (the global `no-store` hook at `app.ts:41-45` sets the header on every response, so a route cannot override it without changing the hook); backup and restore of the volume before first member use | L | High: backup absent, malware, cost of video |
| RC5 | Images: banners, social images | new | PNG and JPEG sniffing exists; CSP allows same-origin images (`csp.ts:17`) | Add thumbnails and dimensions metadata; alt text required (a11y); WebP only if the signature is added; no SVG (script risk) by default | M | Low |
| RC6 | Videos | new / conflict (CSP, size) | None. CSP has no `media-src`, so `default-src 'self'` would allow same-origin video (UNVERIFIED in a browser); `frame-src` forbids embeds; 10 MiB cap; no Range | **Cut 1: link-out** to an allow-listed host, opened in a new tab, no embed (matches `catalog.md` C14). **Cut 2:** same-origin upload with Range and poster image, size and duration limits from settings. Embedding third-party players needs a per-route CSP change and an ADR | M (link) / XL (upload) | High: bandwidth for a low-bandwidth market (portal 150 KB budget already unmet, BUG-132) |
| RC7 | Presentations (decks) and brochures | new | PDF sniffing exists | PDF as the primary format. Office formats (pptx, docx) are ZIP containers: a magic-byte check cannot tell them apart from other ZIPs and they can carry macros. Default: accept PDF only; Office formats behind a setting plus structural check | M | Medium: file-type spoofing |
| RC8 | Pricing documents | new | Prices will live in `offering_plan_price` (proposed, `catalog.md` C9). Nothing here | Pricing assets reference a plan; a price or plan change flags the asset `needs_review` and hides it after a configurable grace (rule M17). Never a free-text price in an approved asset without the binding | M | High: stale prices shown to customers |
| RC9 | Demo links | new | None. `catalog.md` C14 proposes `offering_demo` | Owned by catalog; this area lists them in the member offering resource view. Host allow-list setting, new tab only | S | Low |
| RC10 | Sales scripts | new | None | Text kind: `marketing_asset_version.body_text`, bounded length, locale. Same review workflow | S | Medium: claims |
| RC11 | WhatsApp, e-mail, social post templates with merge fields | new | Messaging channels exist only as CHECK values (portal audit); no `wa.me` or `navigator.share` anywhere (`sales_center.md` SC12) | Text kinds with a fixed merge-field set (`{member_first_name}`, `{referral_link}`, `{offering_name}`); server renders, never evaluates expressions; unknown field = refuse publish. Do **not** build a separate `share_template` table (see OQ-MKT-1); Sales Center reads approved text versions | M | Medium: prefilled text is the main claims vector |
| RC12 | FAQs per offering | new | None. `catalog.md` C16 proposes `offering_faq` | Owned by catalog; shown in the resource view and usable as a script source. Same restricted-terms check | S | Low |
| RC13 | Claims-review workflow (members only share approved, compliant copy) | new | Approval and guardrail patterns only (see Verdict) | States `draft -> in_review -> approved -> withdrawn`, plus `rejected`. Author is not reviewer (DB CHECK on the review row); reviewer needs `marketing.approve` (privileged, step-up, second admin to grant, following `plan.approve`); every version immutable and content-hashed; only an approved current version is visible to members (RESTRICTIVE policy). Review row stores decision, reason, scan result, acknowledgements | L | High: process design is the compliance control; false sense of safety |
| RC14 | Automated restricted-terms scan | new | No data scanner. Build-time scans are source-only (`refused-content.test.ts`). `catalog.md` C25 and `registration_onboarding.md` R13 propose a shared restricted-terms mechanism, list starts empty and is authored by counsel | One shared versioned setting (`content.restricted_terms`, per locale) used by catalog, onboarding and this area; scan result stored on the version; hits block approval until a reviewer acknowledges with a reason. Scan is an aid, not a verdict (X-10) | M | Medium: Bengali and transliteration evade a word list |
| RC15 | Targeting: market, locale, participant type, agreement version, training gate, beginner vs experienced | new | Market scoping and agreement acceptance exist for other uses (`M/0200:250,275`); learning center not built | `marketing_asset_scope` rows (market, locale, participant_type, required agreement version, optional training requirement). Default deny: no scope row, no visibility | M | Medium: depends on registration and learning areas |
| RC16 | Member browse, search, filter by offering, kind, language | new | Portal list and "show more" blocks (`W/features/portal`), DataTable `stackOnPhone` | `GET /v1/me/marketing-assets` with keyset paging; new page in the member "Marketing Resources" nav; server-rendered, `prefetch=false`, thumbnails lazy | M | Medium: budget, no Stitch design |
| RC17 | Member download, copy text, share (WhatsApp, Facebook, native share) | new | No share code; portal audited download pattern exists | Download via audited route; "copy" and share buttons render the approved text with merge fields server-side. WhatsApp and Facebook URL schemes must be verified at build (not in repo). Share as plain anchors (CSP unaffected) | M | Medium |
| RC18 | Usage tracking per asset (downloads, copies, shares) | new / enhance | Audit chain records downloads (`DOCUMENT.DOWNLOADED`) | `marketing_asset_use` insert-only, pinned to the version shown; per-member rows visible to that member and compliance only; admin reports are per-asset aggregates. No member ranking (BR-HON-01) | M | Medium: personal data and X-01 |
| RC19 | Withdraw / recall non-compliant or outdated asset | new | None | One person with `marketing.approve` can withdraw at once (step-up, reason); members see "withdrawn" and a notice; copies already downloaded cannot be recalled (state this in the member terms, counsel) | M | High: timeliness; legal duty UNVERIFIED |
| RC20 | Versioning and provable "what the member shared" | new | `plan_version` content-hash pattern (`M/0300`); append-only precedent | Insert-only versions with sha256; use rows reference the version; withdraw never deletes | S | Low |
| RC21 | Mandatory disclosures on shareable content | new | Disclosure publication is V1 and unbuilt (`FR-CPL-009`, `engineering/TRACEABILITY.md:145`); statements carry `disclosure_url` null (`comp/statements.ts:192`, audit) | Per market and locale footer text, appended by the server to text templates; assets that mention commission or earnings are not allowed until an approved disclosure exists (rule M9). Wording is counsel-owned | M | High: COUNSEL-REQUIRED |
| RC22 | Localisation including Bengali | new | i18n en/de only (`A/lib/locale.ts:8`); Latin-only fonts (`W/app/fonts.ts:5`); DB locale columns accept any 2-letter code | Asset-level `locale`; per-locale restricted terms; UI strings need the platform-wide `bn` work. Files with Bengali text need no code change; UI chrome does | M here (platform-wide `bn` is separate) | Medium |
| RC23 | RBAC and roles | enhance | 80-permission catalogue pinned by test (`lib/permissions.ts`, `permissions.test.ts`); base roles updated by name-keyed migrations 0106..0703 | Add `marketing.read`, `marketing.manage`, `marketing.approve`; new roles (Marketing manager, Compliance reviewer); never rename base roles; decide support-session exclusion (`support/sessions.ts:19-38`, audit) | M | Medium |
| RC24 | Admin nav and screens | new | `TENANT_NAVIGATION` (`me-routes.ts:22`); `DataTable`, `Tabs`, `Drawer`, `FileDropZone`; no Stitch design for this screen (UI audit) | `marketing_resources` nav entry; list, detail with version history and review panel, upload drawer. Needs a design exception or an amended guideline | M | Medium |
| RC25 | Member nav entry "Marketing Resources" | new | `portalNavigation` has 5 fixed entries (`me-routes.ts:69-79`), bottom nav works for at most 5 to 6 items (UI audit) | Place under More until the member-nav restructure (`member_dashboard_ux.md`) lands; add `nav.*` keys to every catalogue (release test enforces) | S | Low |
| RC26 | New-asset and withdrawn-asset notifications | enhance | Notification pipeline; topic CHECK has no content topic; mail is a file drop (`lib/mailer.ts:18-30`) | New topic `resource`, template rows, preference toggle default on for withdrawals (mandatory-style) | S | Low |
| RC27 | Personal-data and consent for people in media, testimonials | new | Privacy map is test-pinned (`prv_personal_data_map`, audit); testimonial consent proposed in `catalog.md` C15 | Assets flagged `shows_person` need a consent evidence reference (existing `document` class `evidence` is fine here); map the new tables in privacy export and erasure blockers | M | High: PII, likeness |
| RC28 | Licence and rights for stock media, music, fonts | new | None | `licence_ref` and optional expiry on the version; expiry withdraws it automatically (rule M11) | S | Medium |
| RC29 | Admin analytics on the library | new | Dashboard definitions pattern (`rpt/definitions.ts`) | Per-asset use counts, withdrawn and needs-review lists, review age. No per-member rankings | S | Low |
| RC30 | Bulk import of existing collateral and site copy | drop (as import) | `imp` module loads compliance facts only; `site/` pages carry earnings estimator, partner rates, testimonials | Do not import from the static site. Seed with new, reviewed content. Use the same review workflow for any migrated file | S | High if imported (claims) |
| RC31 | Member-authored or member-uploaded materials | drop (default off) | None | Not offered. Members add only a bounded greeting to an approved template (rule M7). Revisit only with an ADR and a review path | S | High: unreviewed claims |
| RC32 | AI-drafted marketing copy | conflict | X-22: AI may only summarise deterministic diffs and draft configuration for human approval | Not in scope. Any later AI drafting must enter as `draft`, cite no money figures without lines, and pass the same review | S | Medium |
| RC33 | Public (unauthenticated) asset URLs for customers | conflict | X-16 limits public pages to two; no unauthenticated asset route; tenant resolution for anonymous callers does not exist (X-08) | Default: none. Members send files directly; public brochures appear only on the public offering page owned by catalog under its ADR | S | Medium |
| RC34 | Tests: journeys, security, mobile, performance | new | Isolation sweep T-B5-40 and per-route cases (`isolation.test.ts`, `cases.ts`, audit); 4-viewport visual harness | Section 8 | M | Medium |

## 4. Proposed new tables

Names only; snake_case singular; tenant tables carry `tenant_id`, `ENABLE`+`FORCE` RLS through `apply_tenant_rls`, composite `(tenant_id, id)` keys, append-only where noted. Next free migration number is above 0705; the 0900+ range is proposed by the portal and database audits and is UNVERIFIED as allocated.

- `media_asset` (shared with `catalog.md` C3; do not duplicate): storage key, sha256, sniffed mime, size, original name, alt text, width/height/duration, `scan_state`, uploader.
- `marketing_asset`: kind, offering reference (nullable), audience (`member_internal` or `customer_facing`), purpose (product, service, training, company), locale, state, current approved version pointer, sort order.
- `marketing_asset_version` (insert-only): asset, version number, `media_asset_id` or `body_text` or `external_url` (exactly one), merge-field list, content hash, licence reference and expiry, `shows_person`, consent evidence reference, author, review state.
- `marketing_asset_review` (insert-only): version, decision (approved, rejected, withdrawn, needs_review), reason, restricted-term scan result, acknowledged hits, reviewer, step-up marker; CHECK reviewer is not the version author.
- `marketing_asset_scope`: asset or version, market, locale, participant type, required agreement version, optional training requirement.
- `marketing_collection` and `marketing_collection_item`: curated starter packs per offering (optional, can follow).
- `marketing_asset_use` (insert-only, `portal_self`): version, participant, action (view, download, copy, share_whatsapp, share_facebook, share_native), timestamp.
- `marketing_disclosure_footer`: market, locale, text reference, agreement version (or a pack-rule kind; decide with compliance area).
- Settings keys (not tables): see section 6.

## 5. Proposed endpoints

Names only; `/v1`, envelope, `Idempotency-Key` on creating POSTs, zod at every boundary.

Staff (tenant realm):
- `POST /v1/media-assets`, `GET /v1/media-assets/:id`, `GET /v1/media-assets/:id/content` (with Range)
- `GET|POST /v1/marketing-assets`, `GET|PATCH /v1/marketing-assets/:id`
- `GET|POST /v1/marketing-assets/:id/versions`
- `POST /v1/marketing-asset-versions/:id/submit`, `/approve`, `/reject`, `/withdraw`
- `GET /v1/marketing-asset-versions/:id/scan`
- `GET|PUT /v1/marketing-assets/:id/scope`
- `GET|POST /v1/marketing-collections`, `PATCH /v1/marketing-collections/:id`
- `GET /v1/marketing-assets/:id/usage` (aggregates), `GET /v1/marketing-assets/review-queue`
- Settings through the existing settings routes with new keys

Member (portal realm, `/v1/me/`):
- `GET /v1/me/marketing-assets`, `GET /v1/me/marketing-assets/:id`
- `GET /v1/me/marketing-assets/:id/content`
- `GET /v1/me/marketing-assets/:id/rendered` (merge fields filled, footer appended)
- `POST /v1/me/marketing-assets/:id/uses`
- `GET /v1/me/marketing-collections`

Permissions: `marketing.read`, `marketing.manage`, `marketing.approve` (privileged). Portal accounts hold none (D-B5-02).

## 6. Missing business rules (all PROPOSED DEFAULT, none is a fact)

| # | Rule | PROPOSED DEFAULT | Configured via |
|---|---|---|---|
| M1 | Who approves | Author is never the reviewer; approver needs `marketing.approve` with step-up; one approval | setting `marketing.approvals_required` (approver `settings.approve`); DB CHECK on review row |
| M2 | Default visibility | Nothing is visible to members until an approved version and a scope row exist | RESTRICTIVE policy on state; `marketing_asset_scope` |
| M3 | Restricted terms | List starts empty; counsel authors it; any hit blocks approval until the reviewer acknowledges with a reason | shared setting `content.restricted_terms` (per locale), `marketing.restricted_terms_mode` (block or warn; default block) |
| M4 | Edit after approval | Any change is a new version; the current approved version stays visible until the new one is approved | version model |
| M5 | Periodic re-review | UNSET. If set, an approved version expires into `needs_review` after that interval | `marketing.review_validity_days` (unset = no expiry, but a stale-review report is shown) |
| M6 | Takedown | One reviewer can withdraw immediately; reinstatement needs a new review; members notified | `marketing.approve`, notification topic |
| M7 | Member edits | Approved claim text cannot be edited; a bounded personal greeting and fixed merge fields only; members cannot upload their own materials | `marketing.greeting_max_chars` (unset), `marketing.member_content_allowed` = false |
| M8 | Mandatory footer | Server appends the market and locale disclosure and the refund-policy reference on customer-facing text | `marketing_disclosure_footer` or pack rule; text is counsel-owned |
| M9 | Earnings or commission wording | No asset kind may state or imply income, "earn up to", or example earnings. Commission references are blocked until an approved earnings disclosure exists (FR-CPL-009 is V1, unbuilt) | restricted terms plus `marketing.allow_commission_references` = false |
| M10 | People and testimonials | Any asset showing an identifiable person or quoting one needs a consent evidence reference before review | `shows_person` flag, version CHECK |
| M11 | Media rights | Third-party media needs a licence reference; expiry auto-withdraws | version fields, daily job |
| M12 | File types and size | Allow-list is PDF, PNG, JPEG only at first; Office formats and video upload off; caps unset until the storage decision | `marketing.allowed_types`, `marketing.max_file_bytes` (unset refuses upload with `*_NOT_CONFIGURED`, as in `ord/event-ingest.ts:127-132`) |
| M13 | Video and demo hosting | Link-out only, to allow-listed hosts, new tab, no embed | `marketing.link_hosts` (unset = none allowed) |
| M14 | Seller eligibility to see an asset | Active member in a live market who has accepted the current agreement; further gates (training, tenure, type) are per asset | `marketing_asset_scope`, `catalog.seller_baseline` |
| M15 | Market availability | An asset is not shown in a market until scoped to it. Bangladesh requires counsel-confirmed claims rules first (COUNSEL-REQUIRED) | scope rows; market state `live`; go-live checklist |
| M16 | Recruitment-first collateral | Not offered. Purposes are product, service, training, company only | `marketing.allow_recruitment_assets` = false; later a guardrail predicate |
| M17 | Price drift | A price or plan change on a referenced plan flags the asset `needs_review`; after the grace it is hidden | `marketing.price_drift_grace_hours` (unset = hide immediately) |
| M18 | Internal-only material | Assets marked `member_internal` (training, commission explanations) are never offered in share actions | `audience` field; share routes refuse |
| M19 | Usage records | Per-asset aggregates for admins; per-member rows only to that member and compliance; no ranking | `marketing_asset_use` policy |
| M20 | Retention | Versions and use rows are kept; period UNSET (OQ-32 is open in the repo) | setting `marketing.retention_days` (unset = keep) |
| M21 | Language fallback | Member's locale, else the market default locale; a translation needs a reviewer who reads that language | `market.languages`, review row `reviewer_locale` |
| M22 | Upload scanning | Quarantined until scanned; scanner choice is open (none in repo) | `media_asset.scan_state`; ADR |
| M23 | Member responsibility for what they post | Member terms state that only approved material may be used and withdrawn items must stop being used | agreement version (COUNSEL-REQUIRED) |

## 7. Conflicts with the existing register

| Item | Why | Evidence | Proposed handling |
|---|---|---|---|
| X-13 / DEC-01 / DEC-06: no marketing automation, LMS, CRM pipelines | The resource center is a content library with copy and share buttons, not automation. Scheduled posting, e-mail sending to leads, or campaign tools would be automation and stay refused | `DECISIONS_AND_OPEN_QUESTIONS.md:55,76,81` | ADR-RC-1 states the boundary: library and manual share only; no scheduled or bulk sending |
| X-17: no recruiting tools | Join-and-earn style collateral is recruiting content | `DECISIONS_AND_OPEN_QUESTIONS.md:59` | Purpose list excludes recruitment (M16); revisit only with counsel and an ADR |
| X-01 / X-02 / BR-HON-01: no projections, no income claims | Scripts and posts are the likeliest place for income claims. Build-time scans do not look at data; TS-53 regex covers five portal screens only. Words such as "target audience" or "potential customer" in legitimate sales scripts would trip any broadened scan | `DECISIONS_AND_OPEN_QUESTIONS.md:43-44`; `W/features/portal/team-rank.test.tsx:158-160` | Runtime restricted-terms scan on data (M3, M9); keep TS-53 scoped to UI chrome, never relax silently |
| UX spec lists "social feeds", "built-in training video" as not built | A resource feed with "new" badges and counters risks streak and urgency mechanics | `product-documentation/05-ux/01_UX_DESIGN_SPECIFICATION.md:105` | No feed, no unread-pressure counters; plain list ordered by admin |
| X-10 / X-21: platform does not certify legality; do not market compliance outcomes | An "approved compliant" label would read as a legal verdict | `DECISIONS_AND_OPEN_QUESTIONS.md:52,63` | Label: "Approved by <reviewer> on <date> under company policy"; never "legally compliant" |
| X-16 / DEC-13 and X-08: only two public pages; tenant never from client | Customer-facing public asset URLs would add public routes with anonymous tenant resolution | `DECISIONS_AND_OPEN_QUESTIONS.md:58,50` | No public asset URLs (RC33); public brochures only via catalog's public page after its ADR |
| X-22: AI limited to summaries and configuration drafts | AI-written marketing copy is outside the allowance | `DECISIONS_AND_OPEN_QUESTIONS.md:64` | Excluded (RC32) |
| X-20 / DEC-20: Bangladesh | Referral or commission collateral for a Bangladesh network sits next to the 2013 Act licence rule and the Digital Commerce Guidelines clause on MLM through e-commerce; sources are secondary, guideline PDF not read. No code gate exists | `research-completion/70_BANGLADESH_MARKET_LEGAL_TAX_SCREEN.md:15-18,29,38`; AQ-BD-01 | COUNSEL-REQUIRED before any Bangladesh scope row; market availability is the technical lever |
| X-11 / DEC-14: no hard-coded numbers | Size caps, grace periods, retention, greeting length would be natural constants | `DECISIONS_AND_OPEN_QUESTIONS.md:53` | All are settings, unset-by-default (section 6) |
| Static site content (`partner-plan`, `success-stories`, estimator, rates) | Already conflicts with X-01, X-02, X-11 | `site/network.phoyev.com/partner-plan/index.html` (audit) | Do not import or reuse as assets (RC30) |
| CSP and no-store | External images and embedded video are blocked, and `no-store` on every response makes media downloads uncacheable | `W/lib/csp.ts:15-26`; `A/app.ts:40-45` | Same-origin media only; per-route cache policy requires a change to the shared hook (high-care change) |
| Portal 150 KB budget (BUG-132, unmet) | A thumbnail gallery is heavier than the statement page; target market is low-bandwidth | portal audit; `MASTER_PROJECT_MEMORY.md:14` | Server-rendered list, lazy thumbnails, no auto-play, no prefetch; per-page-class budget decision |
| `document` guarantees (closed class, single reference) | Reusing the table would break its evidence semantics | `M/0004:7`; `M/0200:62-71` | New `media_asset`; `document` unchanged |

## 8. Backward-compatibility hazards and test needs

- New tables and permissions only; no change to `document`, ledger, relationship, participant or order tables. Nothing existing is removed.
- Migrations are forward-only and checksummed; never edit 0001-0705 (`packages/db/src/migrate.ts:84-92`). Widening CHECKs (case type, notification topic, saved-view list) uses NOT VALID then VALIDATE.
- Every new `tenant_id` table needs RLS or the migration test fails; every new per-participant table needs a portal policy and an entry in the pinned policy-list test (`migrations.test.ts`, audit). Visibility by state must be a RESTRICTIVE policy, because portal sessions run in the tenant realm and would otherwise read drafts (DB audit H14).
- Permission catalogue is pinned by `permissions.test.ts`; every new permission needs a role migration; support-session exclusion decision.
- Full-export model test requires listing each new table or excluding it; file bytes need their own backup path.
- Privacy map and erasure blockers must include `marketing_asset_use` and any consent-bearing asset (`prv_personal_data_map`, audit).
- i18n release test requires `nav.*` and notice keys in every catalogue. TS-53 and the "wallet" scan will fail on new copy that uses those words; none is planned here.
- Tests to write (none exist): admin upload to review to approve to member sees and shares (links to J1 and J2); author cannot approve own version; unapproved or withdrawn asset invisible to a portal session by direct id (404); cross-tenant and cross-market denial; portal session on every staff route (sweep); spoofed file (renamed executable, polyglot PDF, oversized, path-like name, SVG with script); Range request on media; restricted-term hit blocks approval; price drift flags a pricing asset; withdraw takes effect immediately; use row pins the version shown; erasure of a member with use rows; 390 px layout and bottom-nav reach; page weight with 50 thumbnails.

## 9. Dependencies and phasing

1. ADR-RC-1 (boundary with X-13, X-17, X-22), counsel brief on claims and Bangladesh scope. No code before this.
2. Catalog (`offering`, `media_asset`, `offering_faq`, `offering_demo`, `offering_resource_link`) and the shared restricted-terms setting. Storage decision (OQ-CAT-4) and backup are prerequisites.
3. Cut 1 (staff only): text and PDF/image assets, versions, review workflow, scan, scope, no member exposure.
4. Cut 2 (members): portal list, download, rendered text, use records, notifications, withdrawal.
5. Cut 3: collections, price-drift automation, link-out video; native video upload only after storage, Range, caching and budget decisions.

Interfaces to siblings: Sales Center consumes approved text versions (replaces `share_template`); catalog owns offering links, FAQs, demos; learning center owns training content (boundary: training files are learning assets, not marketing assets; unwritten here); registration and onboarding share the restricted-terms mechanism; compliance owns disclosure and footer text.

## 10. Open questions

- OQ-MKT-1: Keep `share_template` as a separate table (as `sales_center.md` SC13 assumes) or read approved text versions of `marketing_asset` (this note)? A second table would duplicate review state.
- OQ-MKT-2: Who is the reviewer: a compliance officer, the founder, outside counsel? Is one approval enough for Bangladesh scope?
- OQ-MKT-3: Is native video upload needed at launch, or is link-out acceptable?
- OQ-MKT-4: Which media store and backup (shared with OQ-CAT-4)?
- OQ-MKT-5: May customer-facing collateral be shared as files by members, and does the company accept responsibility for withdrawn copies already sent? COUNSEL-REQUIRED.
- OQ-MKT-6: Are member-internal training and commission explainers part of this library or the learning center only?
