# June — Personal AI Operating Companion

An intelligent, voice-first AI assistant built in TypeScript. Platform-independent core, modular plugins, thin OS adapters.

**Honest status (2026-12-06):** working event-driven CLI with a hybrid tool-calling executor and a Tier 1 typed decision layer. Offline it greets, tells the time, answers identity questions, and — via the executor — launches *any installed app* (dynamic Start-Menu discovery), opens folders/URLs, controls volume, and (with a yes/no confirmation) closes apps, locks, or sleeps. Media playback is still a stub. On a deterministic miss, an opt-in decision layer (`enableDecisionLayer`) can map a near-miss to a known tool, ask a clarifying question, or defer — conservatively, and today backed by a local keyword heuristic (no model yet), not a cloud call. Unknown input always gets a spoken fallback. Every turn is logged to a gitignored JSONL as future fine-tuning data. There is no native Android app. Voice STT/wake-word, vision, a local fine-tuned model, and the executor's Gemini multi-step planner are not wired yet. Cloud Gemini is the only wired LLM (optional, for unknown input).

**Repository scope:** only source (`Core/Shared/Plugins/Platform`) and build config are version-controlled. `Documentation/`, `Tests/`, `.graphify/`, and `AGENTS.md` are kept private (gitignored) on the owner's disk by choice — keep a local backup, as these are not in git.

## Quick Start

```bash
npm install
npm run build
npm start
npm test
```

Optional: set `GEMINI_API_KEY` in `.env` (never commit it) to enable the cloud LLM. Set `GEMINI_MODEL` to pick the model id (default `gemini-3.5-flash-lite`, a fast low-latency model verified against ListModels on 2026-12-11; use `gemini-flash-lite-latest` to always track the newest lite flash). Without a key, June runs deterministic-only and still answers unknown input with a spoken fallback.

**At startup June asks whether to use the local Qwen model.** June does *not* launch `llama-server` — start it yourself first (see below), then answer `y`. When enabled and healthy, the local model is wired as a **fallback brain for conversation** (so a cloud timeout answers from the local model instead of giving up) and as the command planner. Answer `n` (or if the server is unreachable) and June uses the cloud only. The auto-launch question is deliberately left to the user for now; the production behavior will be decided later.

### Optional: local model (Tier 2, offline understanding)

June can route a deterministic miss (e.g. "start chrome", "can you launch brave") to a local LLM that maps the request to a real tool — fully offline, no cloud. The model and its server are **external** to this repo and are never committed (ADR 15).

1. Install `llama.cpp` (`llama-server`), e.g. `winget install ggml.llamacpp`.
2. Download a small GGUF (e.g. Qwen2.5-1.5B-Instruct Q4_K_M) somewhere outside the repo.
3. Start the server:
   ```
   llama-server -m "/path/to/qwen2.5-1.5b-instruct-q4_k_m.gguf" -c 4096 -t 4 --host 127.0.0.1 --port 8080
   ```
4. Set `LOCAL_LLM_URL=http://127.0.0.1:8080` in `.env` (see `.env.example`).

With no server running, June degrades cleanly to the deterministic path plus a spoken fallback. Inference is CPU-only on the daily-driver hardware, so expect multi-second latency for the local model.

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
Platform/      Windows adapter (wired on win32); TypeScript Android host (no native project)
Tests/         node:test suites (gitignored; run locally via npm test)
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
