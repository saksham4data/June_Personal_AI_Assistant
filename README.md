# June - Personal AI Operating Companion

An intelligent, voice-first AI assistant built in TypeScript. The project is platform-independent by design, modular by architecture, and extensible through plugins.

## Quick Start

```bash
npm install
npm run build
npm start
npm test
```

## Architecture

June preserves this execution pipeline:

```text
User Input -> Conversation -> Intent -> Planner -> Action Engine -> Event Bus -> Platform Adapter
```

Core intelligence remains platform independent. Capabilities are added through plugins. Platform adapters stay thin and only translate abstract actions into OS-specific operations.

## Project Structure

```text
Core/          Core pipeline, memory, speech abstractions, planner, task execution
Shared/        Interfaces, event types, models, constants
Plugins/       Replaceable capability modules
Platform/      Thin OS adapters for Android, Windows, and future platforms
Tests/         Integration and focused implementation tests
Documentation/ Active architectural decision records
```

## Revised Implementation Roadmap

### Phase 0 - Repository Preparation

Status: complete.

Scope:
- Create a full project `.gitignore`.
- Remove generated artifacts, runtime data, and legacy phase scripts.
- Keep active documentation only: this README and `Documentation/DECISIONS.md`.

### Phase 1 - Runtime Bootstrapping

Goal: separate reusable June runtime creation from CLI-only startup.

Scope:
- Extract module/plugin/event-bus bootstrapping into a reusable runtime factory.
- Keep the CLI as one host of that runtime.
- Do not introduce Android behavior yet.

### Phase 2 - Android Host + Event Bridge

Goal: create the Android shell and connect it to the existing event pipeline.

Scope:
- Start the Android app/runtime host.
- Publish Android text input as `UserInputReceived`.
- Receive speech/action events from the runtime.

### Phase 3 - Android Text Command Loop

Goal: make the first usable Android command path.

Scope:
- Add a minimal text command screen.
- Display assistant responses and action status.
- Verify typed Android commands traverse the full pipeline.

### Phase 4 - Android TTS

Goal: speak assistant responses using Android native TTS.

Scope:
- Implement an Android `ITTSProvider`.
- Route `SpeakResponse` through the existing `TextToSpeech` component.

### Phase 5 - Microphone + Speech-to-Text

Goal: turn voice input into pipeline input.

Scope:
- Add microphone permission flow.
- Implement Android STT provider.
- Publish final transcription as `UserInputReceived`.

### Phase 6 - Push-to-Talk Voice Flow

Goal: ship a reliable controlled voice loop.

Scope:
- Add push-to-talk start/stop behavior.
- Connect STT command capture to TTS response.

### MVP Checkpoint - Android Assistant

Goal: verify the assistant is practically usable before expanding.

Acceptance:
- Android app starts reliably.
- User can type and speak a command.
- Assistant can respond with text and speech.
- At least one platform action completes through the event pipeline.

### Phase 7 - Basic Android Actions

Goal: make common Android actions real.

Scope:
- Implement app launching.
- Implement media play/pause controls.
- Keep all OS calls inside `Platform/Android`.

### Phase 8 - Wake Word

Goal: start hands-free interaction after the MVP is stable.

Scope:
- Add wake word provider lifecycle.
- Emit `WakeWordDetected`.
- Reuse existing audio session behavior.

### Phase 9 - Calls + Notifications

Goal: add core phone-assistant capabilities.

Scope:
- Add phone call intent/action path.
- Add notification read/display integration.

### Phase 10 - Memory Integration

Goal: use existing memory for practical personalization.

Scope:
- Persist Android-safe preferences and user-approved assistant memory.
- Keep storage behind existing memory abstractions.

### Phase 11 - Cross-Device Synchronization

Goal: add synchronization after the Android MVP is stable.

Scope:
- Add real transport for existing sync service.
- Sync context/preferences first.
- Add cross-device action routing only after sync is reliable.
