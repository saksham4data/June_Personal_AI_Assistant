# June Implementation Plan

This document tracks the current phase-wise implementation plan, what has been completed, and what remains. The architecture must continue to preserve this execution pipeline:

```text
User Input -> Conversation -> Intent -> Planner -> Action Engine -> Event Bus -> Platform Adapter
```

Core modules must remain platform independent. Android-specific work belongs under `Platform/Android` or future native Android project files. Plugins describe capabilities and return abstract actions. Platform adapters and native bridges translate those abstract events into OS behavior.

## Current Status

The project is a TypeScript assistant runtime with a reusable core bootstrap, Android host bridge, Android text command controller, and Android TTS provider bridge. The native Android UI and native Android OS APIs are not implemented yet.

## Completed Phases

### Phase 0 - Repository Preparation

Status: complete.

Completed work:
- Created a project `.gitignore` for Node.js, TypeScript, Android, IDE files, logs, runtime data, environment files, build artifacts, and legacy phase artifacts.
- Consolidated the roadmap into `README.md`.
- Kept active documentation in `README.md` and `Documentation/DECISIONS.md`.
- Removed redundant root documentation files that duplicated architecture and rules content.
- Removed legacy root phase test scripts.
- Removed obsolete runtime test data file.

Notes:
- Local command policy blocked recursive deletion of generated directories such as `dist` and `node_modules`.
- Those directories are ignored and should not be version controlled.

### Phase 1 - Runtime Bootstrapping

Status: complete.

Completed work:
- Added `Core/JuneRuntime.ts`.
- Extracted shared runtime creation into `createJuneRuntime`.
- Runtime bootstrapping now creates the event bus, parser, intent engine, conversation manager, context engine, action engine, task manager, error handler, memory, preferences, plugin manager, planner, and default plugins.
- `Core/index.ts` now acts only as the CLI host.
- CLI input uses `runtime.publishUserInput(text, "cli")`.

Result:
- Future hosts can reuse the same runtime without duplicating pipeline wiring.

### Phase 2 - Android Host + Event Bridge

Status: complete.

Completed work:
- Added `Platform/Android/AndroidHost.ts`.
- Added `Platform/Android/AndroidEventBridge.ts`.
- Android text input can enter the runtime as `UserInputReceived`.
- Runtime events are forwarded back to Android-side callbacks:
  - `IntentRecognized`
  - `SpeakResponse`
  - `ActionRequested`
  - `ActionCompleted`
  - `TaskFailed`
- Android can report completed actions back through `ActionCompletedEvent`.
- Added `Tests/androidHost.test.ts`.

Result:
- Android has a clean host boundary for the existing runtime.
- The Android bridge does not parse commands, detect intents, plan tasks, or execute business logic.

### Phase 3 - Android Text Command Loop

Status: complete.

Completed work:
- Added `Platform/Android/AndroidTextCommandController.ts`.
- The controller maintains screen-facing state for:
  - user messages
  - assistant messages
  - last recognized intent
  - pending platform actions
  - completed or failed action status
  - busy state
- Added state subscription support so a future Android screen can re-render when runtime events arrive.
- Added `Tests/androidTextCommandController.test.ts`.

Result:
- A future native Android text command screen can bind to this controller.
- Typed commands can be represented as a usable assistant conversation loop.

### Phase 4 - Android Text-to-Speech

Status: complete.

Completed work:
- Added `Platform/Android/AndroidTTSProvider.ts`.
- The provider implements the existing `ITTSProvider` interface.
- Android native code can receive a speech request containing:
  - `utteranceId`
  - text to speak
  - completion callback
- Updated `Core/JuneRuntime.ts` to optionally wire:
  - `AudioSessionManager`
  - `TextToSpeech`
  - configured `ITTSProvider`
- Updated `Platform/Android/AndroidHost.ts` so Android can provide TTS callbacks.
- Added `Tests/androidTTSProvider.test.ts`.

Result:
- `SpeakResponse` can now flow into the existing speech layer and out to an Android TTS bridge.
- The core still depends only on `ITTSProvider`, not Android APIs.

## Remaining Phases

### Phase 5 - Microphone + Speech-to-Text

Goal:
- Convert Android microphone speech into `UserInputReceived`.

Implementation scope:
- Add an Android STT provider implementing `ISTTProvider`.
- Add host options for STT callbacks.
- Wire `SpeechToText` and `AudioSessionManager` through `createJuneRuntime` when STT is configured.
- Add tests for final transcription entering the existing conversation pipeline.

Out of scope:
- Wake word detection.
- Native Android permission UI.
- Real Android speech recognizer implementation.

### Phase 6 - Push-to-Talk Voice Flow

Goal:
- Create a controlled voice loop before wake word support.

Implementation scope:
- Add Android host/controller methods to start and stop a voice session.
- Use existing `AudioSessionStarted` and `AudioSessionEnded` events.
- Verify final STT text enters the same path as typed commands.
- Verify response text reaches Android TTS.

Acceptance:
- A command can be spoken through push-to-talk.
- Assistant response can be spoken through Android TTS.
- Text and voice input share the same pipeline.

### MVP Checkpoint - Android Assistant

Goal:
- Confirm the Android assistant is practically usable before expanding.

Acceptance criteria:
- Android host starts reliably.
- User can type a command.
- User can speak a command through push-to-talk.
- Assistant can respond in screen state.
- Assistant can respond through Android TTS.
- At least one platform action request reaches Android and can be completed.
- No planning or business logic has moved into Android.

### Phase 7 - Basic Android Actions

Goal:
- Make common Android actions real.

Implementation scope:
- Implement app launching action translation.
- Implement media play and pause action translation.
- Keep all OS-specific execution under `Platform/Android` or native Android bridge files.

Expected action support:
- `OpenAppAction`
- `PlayMediaAction`
- `PauseMediaAction`

### Phase 8 - Wake Word

Goal:
- Add hands-free activation after the MVP is stable.

Implementation scope:
- Add Android wake word provider implementing `IWakeWordEngine`.
- Emit `WakeWordDetected`.
- Reuse existing `AudioSessionManager`.
- Add tests proving wake word starts an audio session.

Out of scope:
- Cross-device sync.
- Complex background service policy.

### Phase 9 - Calls + Notifications

Goal:
- Add core phone assistant capabilities.

Implementation scope:
- Add phone call plugin or communication plugin.
- Add abstract call actions such as dial or call contact.
- Add Android action translation for dial/call behavior.
- Add notification bridge events and permission-aware action handling.

### Phase 10 - Memory Integration

Goal:
- Use existing memory for practical personalization.

Implementation scope:
- Store Android-safe preferences.
- Store only user-approved assistant memory.
- Keep persistence behind `IMemoryStore`.
- Avoid direct Android storage dependencies inside core modules.

### Phase 11 - Cross-Device Synchronization

Goal:
- Add synchronization after the Android MVP is stable.

Implementation scope:
- Add a real transport for `SyncService`.
- Sync context and preferences first.
- Add cross-device action routing only after basic sync is reliable.

## Testing Expectations

Current verification command:

```bash
npm test
```

The test suite currently covers:
- Full original event pipeline.
- Android host event bridge.
- Android text command controller state.
- Android TTS provider bridge.

Future tests should stay phase-scoped and verify only the behavior introduced in that phase.
