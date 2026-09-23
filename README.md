# June — Personal AI Operating Companion

An intelligent, voice-first AI assistant built in TypeScript. Platform-independent core, modular plugins, thin OS adapters.

**Honest status (2026-09-24):** architecture skeleton. The CLI can greet and tell the time. It cannot launch apps or control media until Phase 1 wires a platform adapter. There is no native Android app. Voice STT/wake-word and vision analyzers are interfaces only.

Authoritative production contract and phase roadmap:

`Documentation/architecture/PROD.md`

Agents follow `AGENTS.md`. Living bug/phase status: `Documentation/architecture/IMPLEMENTATION_AUDIT_AND_ORDER.md`.

## Quick Start

```bash
npm install
npm run build
npm start
npm test
```

Optional: set `GEMINI_API_KEY` in `.env` (never commit it). Without it, June runs deterministic-only; unknown input is currently silent (known bug B2 — Phase 1B).

## Architecture

```text
User Input → Conversation → Intent / Decision → Planner → Action Engine → Event Bus → Platform Adapter
```

Intelligence stays in Core. Plugins add capabilities. Adapters only execute allowlisted OS operations.

Intended understanding tiers (decision layer not implemented yet):

```text
Tier 0 deterministic → Tier 1 typed decision → Tier 2 local LLM → Tier 3 cloud LLM
```

## Project Structure

```text
Core/          Pipeline, memory, speech abstractions, planner, tasks
Shared/        Interfaces, events, models
Plugins/       Apps, Media, Time, Vision, Core, LLM providers
Platform/      Windows adapter (unwired); TypeScript Android host (no native project)
Tests/         Hand-rolled scripts (migrating to node:test in Phase 0G)
Documentation/ DECISIONS.md + architecture/ (PROD.md and siblings)
```

## Documentation (the files we follow)

| File | Role |
|---|---|
| `Documentation/architecture/PROD.md` | Production contract, phases, edge cases, definition of done |
| `Documentation/architecture/IMPLEMENTATION_AUDIT_AND_ORDER.md` | Living bugs, reachability, test evidence |
| `Documentation/architecture/MASTER_SPEC.md` | Vision and non-goals |
| `Documentation/architecture/SYSTEM.md` | Runtime mechanics |
| `Documentation/architecture/AI.md` | Intelligence |
| `Documentation/architecture/TECH.md` / `TECH_STACK.md` | Engineering rules and stack status |
| `Documentation/DECISIONS.md` | ADRs |
| `AGENTS.md` | Agent operating contract including doc-sync |

If an agent changes code, it must update the owning Markdown file in the same session.

The old README "Phase 0–11 Android MVP" list is **withdrawn**. Continue from `PROD.md` §63, currently Phase 0.

## Hardware note

Daily-driver target: Intel i3-1115G4, 8 GB RAM, Windows 11. Local models stay **outside** the repo (`LOCAL_LLM_URL` / `LOCAL_LLM_MODEL_PATH`). Do not commit GGUF files or `Data/arcee_agent_data.jsonl`.
