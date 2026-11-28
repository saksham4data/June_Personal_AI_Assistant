import { IEvent } from "../../Interfaces/IEventBus.js";
import { SystemEventTypes, SystemEventType } from "../../Constants/EventTypes.js";

export interface EventOptions {
    sessionId?: string;
    turnId?: string;
    originId?: string;
}

export abstract class BaseEvent implements IEvent {
    public abstract readonly type: SystemEventType | string;
    public abstract payload: any;
    public readonly timestamp: number = Date.now();
    public sessionId?: string;
    public turnId?: string;
    public originId?: string;

    constructor(options?: EventOptions) {
        if (options) {
            this.sessionId = options.sessionId;
            this.turnId = options.turnId;
            this.originId = options.originId;
        }
    }
}

export class UserInputReceivedEvent extends BaseEvent {
    public readonly type: SystemEventType = SystemEventTypes.UserInputReceived;
    constructor(public payload: { text: string; source: string }, options?: EventOptions) {
        super(options);
    }
}

export class IntentRecognizedEvent extends BaseEvent {
    public readonly type: SystemEventType = SystemEventTypes.IntentRecognized;
    constructor(
        public payload: { intentName: string; parameters: Record<string, any>; confidence: number },
        options?: EventOptions
    ) {
        super(options);
    }
}

export class AmbiguityDetectedEvent extends BaseEvent {
    public readonly type: SystemEventType = SystemEventTypes.AmbiguityDetected;
    constructor(
        public payload: {
            kind: "multi_intent" | "missing_param" | "ambiguous_target";
            utterance: string;
            clauses?: string[];
            clarificationPrompt: string;
        },
        options?: EventOptions
    ) {
        super(options);
    }
}

export class ParseErrorEvent extends BaseEvent {
    public readonly type: SystemEventType = SystemEventTypes.ParseError;
    constructor(public payload: { originalText: string; error: string }, options?: EventOptions) {
        super(options);
    }
}

export class ContextUpdatedEvent extends BaseEvent {
    public readonly type: SystemEventType = SystemEventTypes.ContextUpdated;
    constructor(public payload: { key: string; value: any }, options?: EventOptions) {
        super(options);
    }
}

export class MemoryStoredEvent extends BaseEvent {
    public readonly type: SystemEventType = SystemEventTypes.MemoryStored;
    constructor(public payload: { storeType: string; key: string; value: any }, options?: EventOptions) {
        super(options);
    }
}

export class PreferenceChangedEvent extends BaseEvent {
    public readonly type: SystemEventType = SystemEventTypes.PreferenceChanged;
    constructor(public payload: { key: string; value: any }, options?: EventOptions) {
        super(options);
    }
}

export class AudioSessionStartedEvent extends BaseEvent {
    public readonly type: SystemEventType = SystemEventTypes.AudioSessionStarted;
    constructor(public payload: { source: string } = { source: "unknown" }, options?: EventOptions) {
        super(options);
    }
}

export class AudioSessionEndedEvent extends BaseEvent {
    public readonly type: SystemEventType = SystemEventTypes.AudioSessionEnded;
    constructor(public payload: {} = {}, options?: EventOptions) {
        super(options);
    }
}

export class WakeWordDetectedEvent extends BaseEvent {
    public readonly type: SystemEventType = SystemEventTypes.WakeWordDetected;
    constructor(public payload: { confidence: number } = { confidence: 1.0 }, options?: EventOptions) {
        super(options);
    }
}

export class SpeakResponseEvent extends BaseEvent {
    public readonly type: SystemEventType = SystemEventTypes.SpeakResponse;
    constructor(public payload: { text: string }, options?: EventOptions) {
        super(options);
    }
}

export class ActionRequestedEvent extends BaseEvent {
    public readonly type: SystemEventType = SystemEventTypes.ActionRequested;
    constructor(
        public payload: { actionName: string; parameters: Record<string, any>; taskId: string },
        options?: EventOptions
    ) {
        super(options);
    }
}

export class ActionCompletedEvent extends BaseEvent {
    public readonly type: SystemEventType = SystemEventTypes.ActionCompleted;
    constructor(
        public payload: { taskId: string; success: boolean; result?: any },
        options?: EventOptions
    ) {
        super(options);
    }
}

export class VisualDataReceivedEvent extends BaseEvent {
    public readonly type: SystemEventType = SystemEventTypes.VisualDataReceived;
    constructor(public payload: { imageBuffer: any; source: string }, options?: EventOptions) {
        super(options);
    }
}

export class TaskFailedEvent extends BaseEvent {
    public readonly type: SystemEventType = SystemEventTypes.TaskFailed;
    constructor(
        public payload: { taskId: string; intentName: string; reason: string },
        options?: EventOptions
    ) {
        super(options);
    }
}

export class SystemErrorEvent extends BaseEvent {
    public readonly type: SystemEventType = SystemEventTypes.SystemError;
    constructor(
        public payload: { module: string; message: string; error?: unknown },
        options?: EventOptions
    ) {
        super(options);
    }
}
