# June AI Assistant - Agent Instructions

Welcome, AI Coding Agent. When working on the June Personal AI Assistant repository, follow these guidelines to ensure architectural integrity and code quality.

## Architectural Map

This repository uses **Graphify** to maintain a structural map of the project. 
Before making significant structural changes, adding new modules, or modifying core architectural boundaries:
1. **Consult the Graph**: Review `.graphify/graphify-out/GRAPH_REPORT.md` and `.graphify/graphify-out/graph.json` to understand the current architecture, module relationships, and "God Nodes" (e.g., `JuneRuntime`, `EventBus`, `IntentEngine`).
2. **Source of Truth**: Treat the actual TypeScript source code as the ultimate source of truth. The graph is a guide, not an absolute constraint.

## Updating the Architecture

When you make major structural changes (e.g., creating a new plugin, renaming key directories, or modifying core module dependencies), you should regenerate the Graphify artifacts:
```powershell
# From the repository root:
.\.venv\Scripts\graphify.exe extract . --out .graphify --code-only
.\.venv\Scripts\graphify.exe cluster-only .graphify --no-label
```

## Making Changes

When modifying the codebase:
1. **Inspect Affected Files**: Always read the source code of the files you intend to modify and their immediate dependencies.
2. **Run Relevant Tests**: Ensure any existing tests pass, and update them if necessary. Do not skip tests.
3. **Update Documentation**: Keep project documentation in sync with any architectural or significant logic changes.

By following these instructions, you help maintain the scalability and stability of the June Personal AI Assistant.
