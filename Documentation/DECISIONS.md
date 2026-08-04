# DECISIONS.md

# Architectural Decisions Record

This document records the major architectural decisions made during the development of the June AI Companion to prevent future confusion and ensure long-term maintainability.

## 1. Core Intelligence Layer
**Decision:** Rename "Core AI" to "Core Intelligence Layer" and modularize it.
**Reasoning:** The core contains memory, planning, automation, plugins, and context management. Calling it all "AI" is misleading. It acts as the intelligent operating brain of the system.

## 2. Event Bus for Inter-Module Communication
**Decision:** Implement an internal Event Bus as the communication backbone early in the architecture.
**Reasoning:** Prevents tight coupling. Android, Windows, plugins, automation, and core modules communicate through events rather than direct dependencies, making them easily replaceable.

## 3. Thin Platform Adapters
**Decision:** Platform Adapters must be as thin as possible, containing zero business logic.
**Reasoning:** Keeps the system truly cross-platform. Adapters only exist to translate Action Engine requests (via Event Bus) into operating system execution.

## 4. Universal Plugin Architecture
**Decision:** All major capabilities (Media, Automation, Communication, Productivity, future AI tasks) are built as plugins.
**Reasoning:** Prevents hardcoding features into the Core Intelligence Layer, ensuring that new capabilities can be added or swapped out without refactoring the core.

## 5. Dedicated Planner and Action Engine
**Decision:** Introduce a Planner module (for multi-step/conditional tasks) and an Action Engine (between Planner and Platform Adapter).
**Reasoning:** Simple commands need basic execution, but complex commands ("Remind me after I reach college") require planning. Separating intent from planning and action execution keeps responsibilities single and clear.

## 6. The "Replaceable" Mandate
**Decision:** Every major component must be Platform Independent, Modular, Testable, and **Replaceable**.
**Reasoning:** Guarantees that future upgrades (e.g., swapping the Intent Engine for a newer model, or changing the NLP pipeline) do not require a complete rewrite of the project.

## 7. Contextual Cross-Device Synchronization
**Decision:** Syncing across devices must include Context, not just Actions.
**Reasoning:** Ensures that switching between devices (e.g., Windows to Android) feels like continuing the same continuous conversation with the assistant.

## 8. CommonJS Module System
**Decision:** The project uses CommonJS (`"type": "commonjs"`) as its module system, with TypeScript's `"module": "nodenext"` handling transpilation.
**Reasoning:** June is a local desktop/mobile AI assistant, not a library consumed by third parties. CommonJS provides universal Node.js compatibility, simpler interop with native modules (critical for future speech/vision/OS integration), and avoids the ESM requirement of explicit `.js` extensions in every import path. TypeScript's `import/export` syntax is preserved in source code and transpiled to `require/module.exports` in the output. If the ecosystem shifts decisively to ESM in the future, this decision can be revisited without architectural changes since all modules communicate through the Event Bus, not direct imports.

## 9. Centralized Error Pipeline
**Decision:** All failures flow through a centralized error handling module (`ErrorHandler`) instead of individual modules handling errors independently.
**Reasoning:** Error handling is an architectural concern. Individual `console.error` calls scattered across modules provide no user feedback, no retry logic, and no observability. A central pipeline catches `TaskFailedEvent` and `SystemErrorEvent`, logs them, and routes user-facing error messages through the Speech layer.

## 10. No Plugin May Bypass the Execution Pipeline
**Decision:** Every plugin must return actions that flow through Planner → TaskManager → ActionEngine → EventBus → Platform Adapter. No plugin may directly publish events to the bus during planning.
**Reasoning:** Side-effects inside `planIntent()` break the separation between planning and execution, make the system untestable, and create hidden dependencies. Plugins that need to trigger speech or other responses must return a `SpeakAction` (or equivalent) that the ActionEngine processes.

## 11. Platform Adapters Must Avoid Raw Shell Execution
**Decision:** Platform Adapters must use controlled command mappings with whitelisted operations instead of injecting user input into shell command strings.
**Reasoning:** Raw `exec()` with user-provided input is a critical security vulnerability. Even sanitization is insufficient because edge cases are inevitable. The adapter maintains a registry of known safe operations and rejects anything outside that registry.

