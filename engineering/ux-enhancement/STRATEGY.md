# UI/UX enhancement: strategy and shared rules

Owner of this document: the UX lead (orchestrator). Status: binding for every agent working under `apps/web` in this effort.
It refines `engineering/DESIGN_IMPLEMENTATION_GUIDELINES.md`: where the two differ, this file wins for structure,
navigation, density and copy. The Stitch tokens and component look stay (the founder approved them); what changes is how
information is organised and reached.

## 1. What the baseline measurement says (3 viewports x 12 roles, 228 captures, axe-core 4.10 + Impeccable detector)

The product is mechanically clean: no horizontal overflow, no console errors, one h1 per page, 2 detector findings.
The weaknesses are information architecture, density and phones:

| Finding | Evidence | Severity |
|---|---|---|
| Sidebar is one flat list of up to 16 items, unordered by task or frequency (Settings and Audit sit above People and Orders) | `compliance` role capture | P1 |
| Settings is a single ~6,000 px page (10,455 px on a phone) of ~30 setting cards, most "Not set", no in-page navigation | `/settings` | P1 |
| Tables on phones are clipped sideways (`/people`: the 5th column is cut off); `stackOnPhone` exists but is opt-in | `/people` mobile | P1 |
| 23 scrollable table regions are not keyboard focusable (axe `scrollable-region-focusable`) | `/orders`, `/plans`, `/imports`, `/periods/late`, `/compliance/guardrails`, `/overview` | P1 (WCAG 2.1.1) |
| 51 targets under 24 px (axe `target-size`) | `/cases`, `/orders` | P1 (WCAG 2.5.8) |
| 147 low-contrast text nodes on `/periods` | axe `color-contrast` | P1 (WCAG 1.4.3) |
| Pages open with state-heavy chrome before the thing the user came for (`/periods`: lifecycle strip, 4 KPI cards, tabs, table, diagnostics) | `/periods` | P2 |
| Duplicated labels ("DE-B / DE-B", "FXDIST (FXDIST)"), repeated "Open / Before cut-off / No plan version" chips on every row | `/people`, `/periods` | P2 |
| Empty states are one bold sentence with no explanation or next step | `/compliance` | P2 |
| Craft-floor bans present: eyebrow chip above the h1 (PageHeader `eyebrow`), side-tab banners (`border-l-4`), same-size icon+heading cards | detector, code | P2 |

## 2. Principles (Operate mode: the tool disappears into the task)

1. **Lead with what needs the user.** Each page opens with its status and the next action, then the reference detail.
   Quiet, healthy, repeated state is summarised, not repeated per row.
2. **Progressive disclosure over long scrolls.** Long pages get a section index, tabs or collapsible groups. Never ship a
   page whose useful content starts below five screens of cards.
3. **Name things in the user's words.** Plain labels; define a term once where it first matters; no label repeated as its
   own value; codes are secondary to names.
4. **One vocabulary.** Reuse the components in `src/components`. Do not create a second table, card, banner or empty
   state. If a component lacks something, the orchestrator extends it (agents report the need).
5. **Phones are a design target, not a shrink.** Below 640 px tables become labelled cards, filters collapse, actions stay
   within thumb reach, targets are at least 44 px for primary controls and never below 24 px.
6. **Every action answers.** Loading, success, failure and empty states exist and say what happened and what to do.
7. **Restraint.** Accent colour only for primary action, selection and state. No new shadows, gradients, animation,
   fonts or colours. Motion 150-250 ms, state only.

## 3. Hard constraints (do not break)

- Preserve every route, API call, permission check, role-based visibility, audit side effect and business rule. This is a
  presentation and information-architecture change. No change to `apps/api`, `packages/*`, migrations or seeds.
- The server decides which pages a user may open (`GET /v1/me` navigation). Grouping/ordering is client-side only.
- No new dependencies. Tailwind 3.4 with the existing `theme.extend` tokens; light theme only; Inter + JetBrains Mono.
- Keep stable test hooks: `data-testid` values (`app-header`, `app-sidebar`, `primary-action`, `card`, `kpis`, ...), heading
  structure (one `h1`), landmark names, `aria-*` already present. Update unit tests when you change markup on purpose;
  never delete or skip a test to get green.
- No horizontal page scroll at 390 px. No control without an API route. Must-not-implement content (projections,
  leaderboards, targets, streaks, income claims; see `engineering/context/DECISIONS_AND_OPEN_QUESTIONS.md` X-01/X-02)
  stays out. The portal has a bundle budget and a localised message catalogue (en/de): new portal copy needs both.
- Craft floor (Impeccable): no eyebrow/kicker above headings, no one-sided accent border on rounded boxes, no nested cards,
  no gradient text, no decorative glass, no modal for a task that needs neither interruption nor protected focus.
- Accessibility target WCAG 2.2 AA: contrast 4.5:1 (3:1 large), visible focus, keyboard reachable scroll regions, target
  size >= 24 px (44 px touch for primary), labelled controls, programmatic error association.

## 4. Division of work

| Owner | Scope (files it may edit) |
|---|---|
| Orchestrator (shared) | `src/components/**`, `src/lib/**`, `src/styles/**`, `src/app/layout.tsx`, `tailwind.config.ts` |
| A settings-admin | `src/features/admin/**`, `src/features/markets/**`, `src/features/integrations/**`, `src/app/(staff)/settings/**`, `src/app/(vendor)/**` |
| B money-operations | `src/features/{periods,payouts,ledger,tax,plans,guardrails,qualification,overview}/**` and their `src/app/(staff)` routes |
| C people-data | `src/features/{people,genealogy,orders,data,migration,views}/**` and their routes |
| D cases-privacy-auth | `src/features/{cases,privacy,auth}/**`, `src/app/(card)/**`, `src/app/(card-wide)/**`, `src/app/not-found.tsx` |
| E portal | `src/features/portal/**`, `src/app/(portal)/**` |

Agents never edit files they do not own. A needed change to a shared component is written to their report under
"Shared change requests" with the exact behaviour wanted.

## 5. How to verify (every claim must come from a run)

- Stack (already running unless noted): Postgres `nmp_e2e`, API `:4000`, web `:3100`. Sessions for 11 staff roles and the
  vendor operator are saved as Playwright storage states; see `/tmp/.../scratchpad/qa/` (`login.mjs`, `capture.mjs`).
- Screens at 1440x900, 768x1024, 390x844. Axe with `wcag2a, wcag2aa, wcag21aa, wcag22aa, best-practice`.
- Gates before reporting done: `pnpm exec vitest run apps/web/src/<your dirs>` green, `pnpm exec tsc -p apps/web --noEmit`
  clean, Impeccable detector (`detect --json <your dirs>`) with no new findings, and fresh screenshots of every page you
  changed at the three viewports with a before/after note.
