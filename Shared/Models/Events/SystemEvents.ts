import { IEvent } from "../../Interfaces/IEventBus.js";

export class UserInputReceivedEvent implements IEvent {
    public readonly type = "UserInputReceived";
    public readonly timestamp = Date.now();
    
    constructor(public payload: { text: string; source: string }) {}
}

export class IntentRecognizedEvent implements IEvent {
    public readonly type = "IntentRecognized";
    public readonly timestamp = Date.now();
    
    constructor(public payload: { intentName: string; parameters: Record<string, any>; confidence: number }) {}
}

export class ParseErrorEvent implements IEvent {
    public readonly type = "ParseError";
    public readonly timestamp = Date.now();
    
    constructor(public payload: { originalText: string; error: string }) {}
}

export class ContextUpdatedEvent implements IEvent {
    public readonly type = "ContextUpdated";
    public readonly timestamp = Date.now();
    
    constructor(public payload: { key: string; value: any }) {}
}

export class MemoryStoredEvent implements IEvent {
    public readonly type = "MemoryStored";
    public readonly timestamp = Date.now();
    
    constructor(public payload: { storeType: string; key: string; value: any }) {}
}

export class PreferenceChangedEvent implements IEvent {
    public readonly type = "PreferenceChanged";
    public readonly timestamp = Date.now();
    
    constructor(public payload: { key: string; value: any }) {}
}

export class AudioSessionStartedEvent implements IEvent {
    public readonly type = "AudioSessionStarted";
    public readonly timestamp = Date.now();
    constructor(public payload: { source: string } = { source: "unknown" }) {}
}

export class AudioSessionEndedEvent implements IEvent {
    public readonly type = "AudioSessionEnded";
    public readonly timestamp = Date.now();
    constructor(public payload: {} = {}) {}
}

export class WakeWordDetectedEvent implements IEvent {
    public readonly type = "WakeWordDetected";
    public readonly timestamp = Date.now();
    constructor(public payload: { confidence: number } = { confidence: 1.0 }) {}
}

export class SpeakResponseEvent implements IEvent {
    public readonly type = "SpeakResponse";
    public readonly timestamp = Date.now();
    constructor(public payload: { text: string }) {}
}

export class ActionRequestedEvent implements IEvent {
    public readonly type = "ActionRequested";
    public readonly timestamp = Date.now();
    constructor(public payload: { actionName: string; parameters: Record<string, any>; taskId: string }) {}
}

export class ActionCompletedEvent implements IEvent {
    public readonly type = "ActionCompleted";
    public readonly timestamp = Date.now();
    constructor(public payload: { taskId: string; success: boolean; result?: any }) {}
}

export class VisualDataReceivedEvent implements IEvent {
    public readonly type = "VisualDataReceived";
    public readonly timestamp = Date.now();
    constructor(public payload: { imageBuffer: any; source: string }) {}
}

export class TaskFailedEvent implements IEvent {
    public readonly type = "TaskFailed";
    public readonly timestamp = Date.now();
    constructor(public payload: { taskId: string; intentName: string; reason: string }) {}
}

export class SystemErrorEvent implements IEvent {
    public readonly type = "SystemError";
    public readonly timestamp = Date.now();
    constructor(public payload: { module: string; message: string; error?: unknown }) {}
}
