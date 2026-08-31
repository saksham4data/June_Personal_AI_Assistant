# June Project Knowledge Graph (.graphify)

This directory contains the machine-readable and human-readable architecture knowledge graph and dependency maps generated for the **June Personal AI Assistant** repository using **Graphify**.

---

## Overview of Generated Artifacts

The artifacts are stored under `.graphify/graphify-out/`:

| File | Type | Description & Purpose | Primary Target |
| :--- | :--- | :--- | :--- |
| `graph.json` | **Machine-Readable Graph** | **PRIMARY AI REPRESENTATION**. NetworkX-compatible node-link JSON containing 383 AST/symbol nodes (classes, interfaces, methods, functions, variables, modules) and 876 typed relationship edges (`calls`, `references`, `implements`, `contains`, `imports`, `extends`). | AI Agents & Tooling |
| `GRAPH_REPORT.md` | **Human-Readable Report** | High-level architectural report summarizing community clusters, God Nodes (central hubs), cross-module bridges, cohesion metrics, and suggested exploration paths. | Developers & AI Planning |
| `graph.html` | **Interactive Visualization** | Web-based interactive force-directed graph visualization of all entities, modules, and communities. | Human Exploration |
| `GRAPH_TREE.html` | **Collapsible Hierarchy Tree** | D3 v7 collapsible hierarchy visualization mapping file/symbol containment and outbound relationships. | Human Exploration |
| `.graphify_analysis.json` | **Analysis Metadata** | Precomputed community mappings, modularity, betweenness scores, god nodes, and surprise cross-references. | AI Context / Graph Tools |
| `manifest.json` | **Incremental Manifest** | File hashes and extraction states to allow sub-second incremental graph updates. | Graphify Engine |
| `cache/` | **AST Cache** | Cached AST hashes and pre-parsed symbol indexes. | Graphify Engine |

---

## Instructions for AI Agents

1. **First File to Inspect**:
   - For an architectural overview or module summary, read `GRAPH_REPORT.md`.
   - For concrete symbol lookups, call paths, or import dependency verification, inspect or query `graph.json`.

2. **Querying the Graph via Graphify CLI**:
   Using the virtual environment (`.venv`):
   ```powershell
   # Shortest dependency path between two components:
   .\.venv\Scripts\graphify.exe path "ConversationManager" "ActionEngine" --graph .graphify/graphify-out/graph.json

   # Explain a component and its immediate neighbors:
   .\.venv\Scripts\graphify.exe explain "JuneRuntime" --graph .graphify/graphify-out/graph.json

   # List the architectural god nodes (central hubs):
   .\.venv\Scripts\graphify.exe god-nodes --graph .graphify/graphify-out/graph.json
   ```

---

## Generation Metadata

- **Date & Time**: 2026-08-26 16:46 IST
- **Graphify Version**: `0.9.50` (`graphifyy`)
- **Python Version**: `3.13.2` (running inside `.venv`)
- **Generation Commands Used**:
  ```powershell
  # 1. Deterministic AST code extraction into .graphify
  .\.venv\Scripts\graphify.exe extract . --out .graphify --code-only

  # 2. Cluster analysis, architectural report, and interactive graph generation
  .\.venv\Scripts\graphify.exe cluster-only .graphify --no-label

  # 3. Collapsible tree visualization generation
  .\.venv\Scripts\graphify.exe tree --graph .graphify/graphify-out/graph.json --output .graphify/graphify-out/GRAPH_TREE.html
  ```

---

## Scope & Filtering

### Included Directories & Files
- `Core/` (`JuneRuntime.ts`, `Conversation/`, `Intent/`, `Planner/`, `TaskManager/`, `ActionEngine/`, `EventBus/`, `Context/`, `Speech/`, `Vision/`, `Memory/`, `Preferences/`, `Network/`, `PluginManager/`, `ErrorHandler/`)
- `Plugins/` (`CorePlugin.ts`, `AppsPlugin.ts`, `Intents/`, `Actions/`)
- `Platform/` (`Android/`, `Windows/`, `Adapters/`)
- `Shared/` (`Interfaces/`, `Types/`, `Models/`, `Constants/`, `Events/`)
- `Tests/` (`Unit/`, `Integration/`, `Mocks/`)
- Root configs: `package.json`, `tsconfig.json`

### Excluded Directories & Files
- `.venv/` (Python virtual environment)
- `node_modules/` (Node dependencies)
- `dist/`, `build/` (Compilation outputs)
- `coverage/` (Test coverage reports)
- `logs/`, `*.log`, `tmp/`, `temp/`
- `.git/`
