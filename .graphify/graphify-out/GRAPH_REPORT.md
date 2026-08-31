# Graph Report - .graphify  (2026-08-26)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 383 nodes · 876 edges · 12 communities (11 shown, 1 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 44 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `bf172564`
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
3. `IEvent` - 25 edges
4. `JuneRuntime` - 21 edges
5. `IPlugin` - 19 edges
6. `SystemEventTypes` - 18 edges
7. `IAction` - 16 edges
8. `PersistentMemory` - 16 edges
9. `EventBus` - 14 edges
10. `AndroidTextCommandController` - 14 edges

## Surprising Connections (you probably didn't know these)
- `JuneRuntimeOptions` --references--> `ITTSProvider`  [EXTRACTED]
  Core/JuneRuntime.ts → Shared/Interfaces/ISpeechProviders.ts
- `EventBus` --implements--> `IEventBus`  [EXTRACTED]
  Core/EventBus/EventBus.ts → Shared/Interfaces/IEventBus.ts
- `JuneRuntime` --references--> `IEventBus`  [EXTRACTED]
  Core/JuneRuntime.ts → Shared/Interfaces/IEventBus.ts
- `PersistentMemory` --implements--> `ILifecycle`  [EXTRACTED]
  Core/Memory/PersistentMemory.ts → Shared/Interfaces/ILifecycle.ts
- `AndroidHost` --references--> `JuneRuntime`  [EXTRACTED]
  Platform/Android/AndroidHost.ts → Core/JuneRuntime.ts

## Import Cycles
- None detected.

## Communities (12 total, 1 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.07
Nodes (29): ParsedCommand, IntentEngine, JuneRuntimeOptions, PluginManager, AppsPlugin, KNOWN_PACKAGE_MAP, CorePlugin, KNOWN_MEDIA_PACKAGE_MAP (+21 more)

### Community 1 - "Community 1"
Cohesion: 0.11
Nodes (20): SAFE_APP_REGISTRY, SystemEventType, SystemEventTypes, IEvent, IEventBus, ActionCompletedEvent, ActionRequestedEvent, AudioSessionEndedEvent (+12 more)

### Community 2 - "Community 2"
Cohesion: 0.08
Nodes (9): ContextEngine, SyncService, AudioSessionManager, SpeechToText, VisionEngine, AndroidAdapter, WindowsAdapter, ISTTProvider (+1 more)

### Community 3 - "Community 3"
Cohesion: 0.07
Nodes (18): rl, runtime, createJuneRuntime(), TextToSpeech, AndroidEventBridgeCallbacks, AndroidOutboundEvent, AndroidHostOptions, createAndroidHost() (+10 more)

### Community 4 - "Community 4"
Cohesion: 0.08
Nodes (13): ActionHandlerFn, AndroidActionHandler, AndroidHost, AndroidActionItem, AndroidActionStatus, AndroidCommandMessage, AndroidCommandMessageRole, AndroidTextCommandController (+5 more)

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
Cohesion: 0.12
Nodes (5): CommandParser, ConversationManager, ErrorHandler, JuneRuntime, AndroidEventBridge

### Community 9 - "Community 9"
Cohesion: 0.18
Nodes (4): ActionEngine, Planner, TaskManager, TaskPlan

### Community 10 - "Community 10"
Cohesion: 0.17
Nodes (4): EventBus, EventMiddleware, EventCallback, ILifecycle

## Knowledge Gaps
- **73 isolated node(s):** `SystemEventType`, `EventMiddleware`, `AndroidActionItem`, `AndroidActionStatus`, `AndroidCommandMessage` (+68 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `IEventBus` connect `Community 1` to `Community 0`, `Community 2`, `Community 3`, `Community 6`, `Community 8`, `Community 9`, `Community 10`, `Community 11`?**
  _High betweenness centrality (0.135) - this node is a cross-community bridge._
- **Why does `JuneRuntime` connect `Community 8` to `Community 0`, `Community 1`, `Community 2`, `Community 3`, `Community 4`, `Community 6`, `Community 9`?**
  _High betweenness centrality (0.092) - this node is a cross-community bridge._
- **Why does `AndroidHost` connect `Community 4` to `Community 8`, `Community 3`?**
  _High betweenness centrality (0.048) - this node is a cross-community bridge._
- **What connects `SystemEventType`, `EventMiddleware`, `AndroidActionItem` to the rest of the system?**
  _73 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.07372229760289462 - nodes in this community are weakly interconnected._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.10707803992740472 - nodes in this community are weakly interconnected._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.08414634146341464 - nodes in this community are weakly interconnected._