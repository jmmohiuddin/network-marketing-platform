# engineering/transformation: DPS design set (README)

Status: DESIGN ONLY. Nothing under `apps/`, `packages/`, `site/`, `deploy/` or the pre-existing `engineering/` documents was changed by this work.

## Provenance (read this before trusting an ID)

- The design was produced by a multi-agent planning workflow. Its structured planning output (the DPS increment list, the E-ADR-DPS-01..21 decision texts, the OD-01..26 and CG-01..18 registers, a JSON register) was NEVER committed. `design/00_DESIGN_BRIEF.md` (178 lines, sections 1-14) is only the narrative; its section 14 points at that missing output.
- The final review pass therefore wrote the registers into the repo: ADR texts in `02b_ADR_PACK_DRAFT.md`, open decisions and missing business rules in `09`, compliance gates in `07` s15, increments in `08`, requirement-row ownership in `03b` (generated). Where an older sentence still says "the brief says X" about a range, an ID or an ADR text, read it as "the originating planning output", and where it differs from these files the files govern.
- Everything in this folder is PROPOSED. No ADR, decision, gate or default here is approved. Only the founder approves, and a workflow or agent cannot supply that approval (`engineering/MASTER_PROJECT_MEMORY.md:62`).
- No legal position is asserted. Repo legal research (`research-completion/70`, `71`, `75`, `RESEARCH/51`) is screening grade, secondary sources, no counsel review.

## Files

`00_INDEX_AND_EXECUTIVE_SUMMARY.md` start here. `00b_FOUNDER_TRACEABILITY.md` founder sections to doc, increment, test. `01` audit. `02` conflicts with the never-build register; `02b` ADR texts. `03` gap matrix; `03b` row ownership (generated). `04` architecture. `05` commerce, subscription and commission spec. `06` UX. `07` compliance and integrity. `08` roadmap and QA. `09` decisions and defaults. `audit/`, `gap/`, `design/` evidence notes. `tools/` the two checks below.

## Checks (no CI needed; run from the repo root)

| Command | What it does |
|---|---|
| `python3 engineering/transformation/tools/check_citations.py [--all]` | Finds every `path:line` / `path:a-b` citation in `engineering/transformation/**/*.md`, resolves it against `git ls-files` (shorthands `A/`, `M/`, `W/`, `E/`, `L/` stripped) and exits 1 if a cited line is beyond the end of the file. A line that already carries `[line UNVERIFIED ...]` is treated as acknowledged. `--all` also lists citations whose path could not be resolved |
| `python3 engineering/transformation/tools/gen_row_ownership.py [--check]` | Parses the 541 detail rows of `03` s6 and regenerates `03b_ROW_OWNERSHIP.md` (or only checks with `--check`); fails when a row is duplicated, unowned or an override names an unknown row |

Known limits: the citation check validates only that a line number exists, not that it says what the note claims; about 90 early citations were out of range and are tagged `[line UNVERIFIED]` rather than silently re-resolved.

## Conventions

Evidence tags: `path:line`, UNVERIFIED, COUNSEL-REQUIRED, PROPOSED DEFAULT, CONFLICT (defined in `00`). Path shorthand: `A/` = `apps/api/src/` (modules as `A/modules/<name>/`), `M/` = `packages/db/migrations/`, `W/` = `apps/web/src/`, `E/` = `packages/engine/src/`, `L/` = `apps/api/src/lib/`. IDs: see `00` s6.
