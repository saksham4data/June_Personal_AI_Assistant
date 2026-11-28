import { JuneRuntime } from "../../Core/JuneRuntime.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import { IEvent } from "../../Shared/Interfaces/IEventBus.js";
import {
    ActionCompletedEvent,
    ActionRequestedEvent,
    IntentRecognizedEvent,
    SpeakResponseEvent,
    TaskFailedEvent,
    EventOptions,
} from "../../Shared/Models/Events/SystemEvents.js";

export type AndroidOutboundEvent =
    | {
        type: "intentRecognized";
        intentName: string;
        parameters: Record<string, any>;
        confidence: number;
        sessionId?: string;
        turnId?: string;
    }
    | {
        type: "speakResponse";
        text: string;
        sessionId?: string;
        turnId?: string;
    }
    | {
        type: "actionRequested";
        actionName: string;
        parameters: Record<string, any>;
        taskId: string;
        sessionId?: string;
        turnId?: string;
    }
    | {
        type: "actionCompleted";
        taskId: string;
        success: boolean;
        result?: any;
        sessionId?: string;
        turnId?: string;
    }
    | {
        type: "taskFailed";
        taskId: string;
        intentName: string;
        reason: string;
        sessionId?: string;
        turnId?: string;
    };

export interface AndroidEventBridgeCallbacks {
    onEvent(event: AndroidOutboundEvent): void;
}

export class AndroidEventBridge {
    private subscriptions: string[] = [];

    constructor(
        private runtime: JuneRuntime,
        private callbacks: AndroidEventBridgeCallbacks
    ) {
        this.initializeSubscriptions();
    }

    public submitTextInput(text: string): string {
        return this.runtime.publishUserInput(text, "android");
    }

    public completeAction(taskId: string, success: boolean, result?: any, options?: EventOptions): void {
        this.runtime.eventBus.publish(new ActionCompletedEvent({ taskId, success, result }, options));
    }

    public dispose(): void {
        this.subscriptions.forEach((subscriptionId) => {
            this.runtime.eventBus.unsubscribe(subscriptionId);
        });
        this.subscriptions.length = 0;
    }

    private initializeSubscriptions(): void {
        this.subscribe(SystemEventTypes.IntentRecognized, (event) => {
            const intentEvent = event as IntentRecognizedEvent;
            this.callbacks.onEvent({
                type: "intentRecognized",
                intentName: intentEvent.payload.intentName,
                parameters: intentEvent.payload.parameters,
                confidence: intentEvent.payload.confidence,
                sessionId: intentEvent.sessionId,
                turnId: intentEvent.turnId,
            });
        });

        this.subscribe(SystemEventTypes.SpeakResponse, (event) => {
            const speakEvent = event as SpeakResponseEvent;
            this.callbacks.onEvent({
                type: "speakResponse",
                text: speakEvent.payload.text,
                sessionId: speakEvent.sessionId,
                turnId: speakEvent.turnId,
            });
        });

        this.subscribe(SystemEventTypes.ActionRequested, (event) => {
            const actionEvent = event as ActionRequestedEvent;
            this.callbacks.onEvent({
                type: "actionRequested",
                actionName: actionEvent.payload.actionName,
                parameters: actionEvent.payload.parameters,
                taskId: actionEvent.payload.taskId,
                sessionId: actionEvent.sessionId,
                turnId: actionEvent.turnId,
            });
        });

        this.subscribe(SystemEventTypes.ActionCompleted, (event) => {
            const completedEvent = event as ActionCompletedEvent;
            this.callbacks.onEvent({
                type: "actionCompleted",
                taskId: completedEvent.payload.taskId,
                success: completedEvent.payload.success,
                result: completedEvent.payload.result,
                sessionId: completedEvent.sessionId,
                turnId: completedEvent.turnId,
            });
        });

        this.subscribe(SystemEventTypes.TaskFailed, (event) => {
            const failedEvent = event as TaskFailedEvent;
            this.callbacks.onEvent({
                type: "taskFailed",
                taskId: failedEvent.payload.taskId,
                intentName: failedEvent.payload.intentName,
                reason: failedEvent.payload.reason,
                sessionId: failedEvent.sessionId,
                turnId: failedEvent.turnId,
            });
        });
    }

    private subscribe(eventType: string, callback: (event: IEvent) => void): void {
        this.subscriptions.push(this.runtime.eventBus.subscribe(eventType, callback));
    }
}
