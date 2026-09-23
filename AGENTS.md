# June AI Assistant — Agent Instructions

Welcome, AI Coding Agent. From this date forward you follow the architecture documents, not chat history or invented roadmaps.

## Mandatory reading before any code change

1. `Documentation/architecture/PROD.md` — production contract, phases, edge cases, definition of done.
2. `Documentation/architecture/IMPLEMENTATION_AUDIT_AND_ORDER.md` — living bug register, reachability, phase status, last test baseline.
3. The owning document for the subsystem you will touch (`SYSTEM.md`, `AI.md`, `TECH.md`, `TECH_STACK.md`, `MASTER_SPEC.md`).
4. `Documentation/DECISIONS.md` — numbered ADRs.
5. Source code of the files you will change (source is the implementation truth).
6. `.graphify/graphify-out/GRAPH_REPORT.md` before structural changes.

If `PROD.md` and an older file disagree on roadmap or status, **PROD.md wins** and you must fix the older file in the same session.

## Documentation-sync rule (non-negotiable)

If you change a piece of code, you **must** update the expected Markdown file in the same session. Stale docs are a defect.

| You changed… | You must update… |
|---|---|
| Any landed code | `IMPLEMENTATION_AUDIT_AND_ORDER.md` (always) |
| A phase gate, acceptance criterion, or production-checklist item | `PROD.md` |
| Pipeline, events, lifecycle, platform boundary | `SYSTEM.md` |
| Intent, decision, LLM, routing, memory policy | `AI.md` |
| Tooling, dependencies, interface contracts | `TECH.md` and/or `TECH_STACK.md` |
| Product vision / non-goals | `MASTER_SPEC.md` |
| A new or reversed architectural decision | `Documentation/DECISIONS.md` |
| Setup / current honest status | `README.md` |
| Agent workflow | this file |

Do not create a new Markdown file for content that already has an owner.

## Phase continuation

**Phase control file:** `Documentation/architecture/IMPLEMENTATION_AUDIT_AND_ORDER.md`.

Execute **only** the Current work pointer ID (e.g. `0A`) unless the user names a different ID.

- Do not start the next ID while the current one is OPEN or BLOCKED.
- Do not invent extra phases.
- Do not implement later-phase work "while you are here".
- If blocked, write the reason in the audit file and stop.

A phase is done only when that ID's acceptance criteria in the audit file pass, tests exist (including failure paths), Graphify is updated if the ID says YES, and docs listed for that ID are updated.

## Graphify

Before significant structural changes, consult the graph.

After creating a plugin, renaming directories, or changing core dependencies:

```powershell
.\.venv\Scripts\graphify.exe extract . --out .graphify --code-only
.\.venv\Scripts\graphify.exe cluster-only .graphify --no-label
```

Then inspect the report: unexpected coupling, new god nodes, components with no call sites. Record the inspection in `IMPLEMENTATION_AUDIT_AND_ORDER.md`. Do not run Graphify and ignore the result.

## Honesty rules

- Source code is the implementation truth. Documents describe intent and must be reconciled when they drift.
- An interface, mock, or TODO is not a completed feature.
- Do not claim Android, voice, or vision work without a real provider / native project.
- Do not commit model binaries, `.env`, or `Data/arcee_agent_data.jsonl`.
- Do not let model output become a raw OS command.
- Every bug fix: reproduce → failing test → fix → focused suite → full suite → record result.
- Prefer: deterministic → typed decision → local model → cloud model.

## Making changes

1. Inspect affected files and immediate dependencies.
2. Implement the minimum change for the current sub-phase.
3. Add or update regression tests.
4. Run relevant tests, then the full suite.
5. Update the Markdown files listed above.
6. Update Graphify if the structure changed.

Zero runtime dependencies is the default. Do not add packages without a documented reason in `TECH.md`.
