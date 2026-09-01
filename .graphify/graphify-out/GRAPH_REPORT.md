# Graph Report - .graphify  (2026-09-01)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 405 nodes · 909 edges · 19 communities (14 shown, 5 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 46 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `9bfd712a`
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
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18

## God Nodes (most connected - your core abstractions)
1. `IEventBus` - 43 edges
2. `IBaseIntent` - 28 edges
3. `IEvent` - 25 edges
4. `IPlugin` - 18 edges
5. `SystemEventTypes` - 18 edges
6. `IAction` - 16 edges
7. `PersistentMemory` - 15 edges
8. `ILLMProvider` - 14 edges
9. `AndroidTextCommandController` - 14 edges
10. `EventBus` - 14 edges

## Surprising Connections (you probably didn't know these)
- `EventBus` --implements--> `IEventBus`  [EXTRACTED]
  Core/EventBus/EventBus.ts → Shared/Interfaces/IEventBus.ts
- `AndroidHost` --references--> `JuneRuntime`  [EXTRACTED]
  Platform/Android/AndroidHost.ts → Core/JuneRuntime.ts
- `JuneRuntimeOptions` --references--> `ILLMProvider`  [EXTRACTED]
  Core/JuneRuntime.ts → Shared/Interfaces/ILLMProvider.ts
- `PersistentMemory` --implements--> `ILifecycle`  [EXTRACTED]
  Core/Memory/PersistentMemory.ts → Shared/Interfaces/ILifecycle.ts
- `LLMEngine` --references--> `ILLMProvider`  [EXTRACTED]
  Core/Intelligence/LLMEngine.ts → Shared/Interfaces/ILLMProvider.ts

## Import Cycles
- None detected.

## Communities (19 total, 5 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.11
Nodes (20): ActionEngine, SAFE_APP_REGISTRY, SystemEventType, SystemEventTypes, IEvent, IEventBus, ActionCompletedEvent, ActionRequestedEvent (+12 more)

### Community 1 - "Community 1"
Cohesion: 0.06
Nodes (23): CommandParser, ConversationManager, LLMEngine, JuneRuntime, JuneRuntimeOptions, MockLLMProvider, ILLMProvider, LLMMessage (+15 more)

### Community 2 - "Community 2"
Cohesion: 0.11
Nodes (15): ParsedCommand, IntentEngine, PluginManager, AppsPlugin, KNOWN_PACKAGE_MAP, CorePlugin, KNOWN_MEDIA_PACKAGE_MAP, MediaPlugin (+7 more)

### Community 3 - "Community 3"
Cohesion: 0.08
Nodes (8): ContextEngine, SyncService, AudioSessionManager, TextToSpeech, VisionEngine, AndroidAdapter, WindowsAdapter, IVisionAnalyzer

### Community 4 - "Community 4"
Cohesion: 0.09
Nodes (10): WakeWordListener, AndroidHostOptions, AndroidTTSProvider, AndroidTTSProviderCallbacks, AndroidTTSRequest, IAudioProvider, ITTSProvider, IWakeWordEngine (+2 more)

### Community 5 - "Community 5"
Cohesion: 0.08
Nodes (25): Core/**/*.ts, dist, node, node_modules, Platform/**/*.ts, Plugins/**/*.ts, Shared/**/*.ts, testPhase*.ts (+17 more)

### Community 6 - "Community 6"
Cohesion: 0.10
Nodes (4): PersistentMemory, SessionMemory, PreferenceSystem, IMemoryStore

### Community 7 - "Community 7"
Cohesion: 0.08
Nodes (24): author, description, devDependencies, rimraf, @types/node, typescript, keywords, license (+16 more)

### Community 8 - "Community 8"
Cohesion: 0.17
Nodes (4): EventBus, EventMiddleware, EventCallback, ILifecycle

### Community 9 - "Community 9"
Cohesion: 0.17
Nodes (3): ActionHandlerFn, AndroidActionHandler, AndroidHost

### Community 10 - "Community 10"
Cohesion: 0.24
Nodes (3): Planner, TaskManager, TaskPlan

### Community 13 - "Community 13"
Cohesion: 0.25
Nodes (7): AndroidActionItem, AndroidActionStatus, AndroidCommandMessage, AndroidCommandMessageRole, AndroidTextCommandControllerOptions, AndroidTextCommandState, AndroidTextCommandStateListener

### Community 15 - "Community 15"
Cohesion: 0.33
Nodes (4): rl, runtime, createJuneRuntime(), createAndroidHost()

### Community 17 - "Community 17"
Cohesion: 0.33
Nodes (4): AndroidOutboundEvent, host, invokedHandlers, outboundEvents

## Knowledge Gaps
- **74 isolated node(s):** `SystemEventType`, `AndroidActionItem`, `AndroidActionStatus`, `AndroidCommandMessage`, `AndroidCommandMessageRole` (+69 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `IEventBus` connect `Community 0` to `Community 1`, `Community 2`, `Community 3`, `Community 4`, `Community 6`, `Community 8`, `Community 10`, `Community 14`, `Community 16`?**
  _High betweenness centrality (0.120) - this node is a cross-community bridge._
- **Why does `PersistentMemory` connect `Community 6` to `Community 0`, `Community 8`, `Community 2`?**
  _High betweenness centrality (0.040) - this node is a cross-community bridge._
- **Why does `EventBus` connect `Community 8` to `Community 0`, `Community 1`, `Community 2`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **What connects `SystemEventType`, `AndroidActionItem`, `AndroidActionStatus` to the rest of the system?**
  _74 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.10714285714285714 - nodes in this community are weakly interconnected._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.06285714285714286 - nodes in this community are weakly interconnected._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.10530612244897959 - nodes in this community are weakly interconnected._