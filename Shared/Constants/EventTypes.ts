/**
 * Canonical event type constants used across the entire system.
 * Every EventBus subscription and publication MUST use these constants
 * instead of raw strings to get compile-time safety.
 */
export const SystemEventTypes = {
    // Conversation
    UserInputReceived: "UserInputReceived",
    IntentRecognized: "IntentRecognized",
    AmbiguityDetected: "AmbiguityDetected",
    ParseError: "ParseError",

    // Context & Memory
    ContextUpdated: "ContextUpdated",
    MemoryStored: "MemoryStored",
    PreferenceChanged: "PreferenceChanged",

    // Speech
    AudioSessionStarted: "AudioSessionStarted",
    AudioSessionEnded: "AudioSessionEnded",
    WakeWordDetected: "WakeWordDetected",
    SpeakResponse: "SpeakResponse",

    // Actions & Tasks
    ActionRequested: "ActionRequested",
    ActionCompleted: "ActionCompleted",
    TaskFailed: "TaskFailed",

    // Vision
    VisualDataReceived: "VisualDataReceived",

    // System
    SystemError: "SystemError",
} as const;

export type SystemEventType = typeof SystemEventTypes[keyof typeof SystemEventTypes];
