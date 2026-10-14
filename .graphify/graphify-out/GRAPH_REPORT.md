# Graph Report - .graphify  (2026-10-14)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 428 nodes · 1049 edges · 12 communities (11 shown, 1 thin omitted)
- Extraction: 93% EXTRACTED · 7% INFERRED · 0% AMBIGUOUS · INFERRED: 70 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b4f5d491`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11

## God Nodes (most connected - your core abstractions)
1. `IEventBus` - 44 edges
2. `IBaseIntent` - 28 edges
3. `IEvent` - 26 edges
4. `SystemEventTypes` - 20 edges
5. `EventBus` - 17 edges
6. `IntentEngine` - 16 edges
7. `IPlugin` - 16 edges
8. `TaskManager` - 16 edges
9. `PersistentMemory` - 15 edges
10. `LLMEngine` - 15 edges

## Surprising Connections (you probably didn't know these)
- `PersistentMemory` --implements--> `ILifecycle`  [EXTRACTED]
  Core/Memory/PersistentMemory.ts → Shared/Interfaces/ILifecycle.ts
- `EventBus` --references--> `EventCallback`  [EXTRACTED]
  Core/EventBus/EventBus.ts → Shared/Interfaces/IEventBus.ts
- `EventBus` --implements--> `IEventBus`  [EXTRACTED]
  Core/EventBus/EventBus.ts → Shared/Interfaces/IEventBus.ts
- `JuneRuntime` --references--> `IEventBus`  [EXTRACTED]
  Core/JuneRuntime.ts → Shared/Interfaces/IEventBus.ts
- `JuneRuntime` --references--> `WindowsAdapter`  [EXTRACTED]
  Core/JuneRuntime.ts → Platform/Windows/WindowsAdapter.ts

## Import Cycles
- None detected.

## Communities (12 total, 1 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.09
Nodes (24): EventMiddleware, SyncService, SAFE_APP_REGISTRY, SystemEventType, SystemEventTypes, EventCallback, IEvent, IEventBus (+16 more)

### Community 1 - "Community 1"
Cohesion: 0.10
Nodes (20): CommandParser, ParsedCommand, GeminiWireDecision, IntentEngine, JuneRuntimeOptions, PluginManager, AppsPlugin, KNOWN_PACKAGE_MAP (+12 more)

### Community 2 - "Community 2"
Cohesion: 0.06
Nodes (17): JuneRuntime, ActionHandlerFn, AndroidActionHandler, AndroidEventBridge, AndroidEventBridgeCallbacks, AndroidOutboundEvent, AndroidHost, AndroidHostOptions (+9 more)

### Community 3 - "Community 3"
Cohesion: 0.07
Nodes (9): ActionEngine, ContextEngine, Planner, TaskManager, VisionEngine, AndroidAdapter, WindowsAdapter, IVisionAnalyzer (+1 more)

### Community 4 - "Community 4"
Cohesion: 0.06
Nodes (11): AudioSessionManager, SpeechToText, TextToSpeech, WakeWordListener, AndroidTTSProvider, AndroidTTSProviderCallbacks, AndroidTTSRequest, IAudioProvider (+3 more)

### Community 5 - "Community 5"
Cohesion: 0.09
Nodes (8): rl, runtime, GeminiProvider, LocalLLMProvider, MockLLMProvider, ILLMProvider, LLMMessage, runTests()

### Community 6 - "Community 6"
Cohesion: 0.08
Nodes (25): Core/**/*.ts, dist, node, node_modules, Platform/**/*.ts, Plugins/**/*.ts, Shared/**/*.ts, testPhase*.ts (+17 more)

### Community 7 - "Community 7"
Cohesion: 0.10
Nodes (4): PersistentMemory, SessionMemory, PreferenceSystem, IMemoryStore

### Community 8 - "Community 8"
Cohesion: 0.08
Nodes (24): author, description, devDependencies, rimraf, @types/node, typescript, keywords, license (+16 more)

### Community 9 - "Community 9"
Cohesion: 0.14
Nodes (4): ConversationManager, EntityNormalizer, LLMEngine, LLMDecision

### Community 10 - "Community 10"
Cohesion: 0.20
Nodes (5): EventBus, createJuneRuntime(), setupIntegrationHarness(), bootSystem(), sendInput()

## Knowledge Gaps
- **58 isolated node(s):** `SystemEventType`, `EventMiddleware`, `GeminiWireDecision`, `TestCase`, `JuneRuntimeOptions` (+53 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `IEventBus` connect `Community 0` to `Community 1`, `Community 2`, `Community 3`, `Community 4`, `Community 7`, `Community 9`, `Community 10`, `Community 11`?**
  _High betweenness centrality (0.122) - this node is a cross-community bridge._
- **Why does `JuneRuntime` connect `Community 2` to `Community 0`, `Community 1`, `Community 3`, `Community 9`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **Why does `PersistentMemory` connect `Community 7` to `Community 0`, `Community 1`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **What connects `SystemEventType`, `EventMiddleware`, `GeminiWireDecision` to the rest of the system?**
  _58 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.08909995477159656 - nodes in this community are weakly interconnected._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.10445468509984639 - nodes in this community are weakly interconnected._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.05805515239477504 - nodes in this community are weakly interconnected._