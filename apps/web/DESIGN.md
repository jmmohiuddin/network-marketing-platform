---
name: Ledger and Integrity (staff, operations console and member portal)
description: Calm, dense, trustworthy back-office UI on a restrained blue and slate palette; Inter for text, JetBrains Mono for data.
colors:
  primary: "#003883"
  primary-container: "#1e4fa3"
  primary-fixed: "#d9e2ff"
  on-primary: "#ffffff"
  surface: "#f8f9ff"
  surface-container-lowest: "#ffffff"
  surface-container-low: "#eff4ff"
  surface-container: "#e6eeff"
  surface-container-high: "#dce9ff"
  on-surface: "#0d1c2e"
  on-surface-variant: "#434752"
  secondary: "#565e74"
  outline: "#737783"
  outline-variant: "#c3c6d3"
  error: "#ba1a1a"
  error-container: "#ffdad6"
  success: "#0d5f36"
  success-container: "#a7f3be"
  warning-surface: "#fffbeb"
  warning-border: "#fcd34d"
  warning-text: "#78350f"
typography:
  display: { fontFamily: "Inter", fontSize: "32px", fontWeight: 600, lineHeight: "40px", letterSpacing: "-0.02em" }
  title-lg: { fontFamily: "Inter", fontSize: "24px", fontWeight: 600, lineHeight: "32px", letterSpacing: "-0.015em" }
  title-md: { fontFamily: "Inter", fontSize: "20px", fontWeight: 600, lineHeight: "28px" }
  section-heading: { fontFamily: "Inter", fontSize: "16px", fontWeight: 600, lineHeight: "24px" }
  body-md: { fontFamily: "Inter", fontSize: "14px", fontWeight: 400, lineHeight: "20px" }
  body-sm: { fontFamily: "Inter", fontSize: "13px", fontWeight: 400, lineHeight: "18px" }
  caption: { fontFamily: "Inter", fontSize: "12px", fontWeight: 500, lineHeight: "16px" }
  data-mono: { fontFamily: "JetBrains Mono", fontSize: "13px", fontWeight: 500 }
rounded:
  sm: "2px"
  md: "4px"
  lg: "8px"
  full: "12px"
spacing:
  xxs: "2px"
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  2xl: "48px"
---

# Design system

Source of truth for tokens: `tailwind.config.ts` (`theme.extend`, from the Stitch export `design/stitch/tailwind-theme.json`).
Rules for structure, density and copy: `engineering/ux-enhancement/STRATEGY.md`. Result and measurements:
`engineering/ux-enhancement/REPORT.md`.

## Overview

An Operate-mode product: the person is in a task, often approving money or deciding a case. The interface is quiet and
dense on purpose; familiarity and consistency beat expression. Light theme only. Accent colour marks the primary action,
the current selection and state, nothing else. Pages lead with what needs the person (a status line or band, then the next
action), and reference detail sits behind tabs, disclosures or drawers.

## Colors

One neutral family (cool blue-tinted greys), one accent (`primary`), semantic colours only for state (error, success,
warning). Banners and chips use a full hairline border with a light tint of the state colour, never a one-sided bar. Body
text 4.5:1 or better; small text never on a dimmed (opacity) colour.

## Typography

Inter throughout, JetBrains Mono only for codes, ids, periods and amounts. Fixed rem scale (no fluid type). Titles use
`title-lg` (20 px on phones), section headings 16 px, body 14 px (13 px in dense tables). Inputs and primary buttons are 16 px
and 44 px tall on phones (prevents zoom, meets touch size). Numbers in tables are tabular.

## Layout

Fixed header (48 px), sidebar grouped by task (labelled sections at xl, an icon rail at lg, an overlay menu below lg),
content padded 24 px. Long pages get a `SectionIndex` or tabs, never a scroll of equal cards. Tables become labelled cards
below 640 px (`DataTable`, opt out with `stackOnPhone={false}` for a true grid); inspectors dock beside the list from xl and
open as a drawer below (`InspectorPanel`). The member portal is mobile first with a bottom navigation and safe-area padding.

## Elevation and shapes

Tonal layering (white cards on the tinted page) with a single small shadow; no gradients, glass or decorative shadow.
Radius is small (2-8 px); controls 4 px. No card inside a card.

## Components (catalogue in `src/components`)

- **Actions**: `Button` (primary / secondary / tertiary / destructive; md is 44 px on phones), `LinkButton`, `IconButton`
  (only search, close, more), `RowMenu` (row actions, destructive and disabled items).
- **Navigation**: `AppShell` + `lib/nav-groups`, `Tabs` (`phoneSelect`), `SectionIndex`, `Breadcrumbs`, `PageHeader`
  (title, summary, `meta`, actions; the object chip follows the title).
- **Status**: `StatusLine` (where things stand), `Banner` (a condition that stays and demands action), `StatusBadge`
  (colour + icon + label), `Stepper` (cards or `line`), `KpiCard`, `KpiStrip`/`KpiStat`, `Toast`.
- **Data**: `DataTable` (cards on phones, `rowHref`, focusable scroll region, `phone: 'hide' | 'footer'`), `FiltersBar`
  (`collapseOnPhone`), `Disclosure`, `EmptyState` (icon, one sentence, why, one action), `LoadingState`, `ErrorState`.
- **Overlays**: `Modal` (first field focused), `ConfirmDialog`, `StepUpModal`, `Drawer`, `InspectorPanel`; use a dialog only
  when the task needs interruption or protected focus.
- **Forms**: `TextInput`, `Select` (groups), `Checkbox`/`RadioGroup` (24 px), `FileDropZone`, `ErrorSummary` (shown for two or
  more problems; one problem is shown on its field), `FormField` for custom controls.

## Do's and don'ts

- Do give every state (loading, empty, error, success) words that say what happened and what to do.
- Do keep one primary action per view, and name buttons with verb + object.
- Do add an icon to `scripts/icon-names-extra.txt` only if it is built at run time; literal names are found automatically.
  After adding an icon run `apps/web/scripts/subset-icons.py` (the unit test tells you).
- Don't add an eyebrow above a heading, a one-sided accent border, gradient text, a nested card, or motion that is not state.
- Don't print the same fact twice on a page, or a label as its own value.
- Don't hide a control without an API route behind it, and never show projections, targets, rankings or income claims.
