import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import {
    IntentRecognizedEvent,
    ContextUpdatedEvent,
    ActionRequestedEvent,
    ActionCompletedEvent,
    TaskFailedEvent,
    EventOptions
} from "../../Shared/Models/Events/SystemEvents.js";
import { EntityNormalizer } from "../Intelligence/EntityNormalizer.js";

export class ContextEngine {
    private contextState: Record<string, any> = {
        activeIntent: null,
        lastInteractionTime: 0,
        lastActiveApp: null
    };

    private pendingActionApps: Map<string, { actionName: string; app?: string }> = new Map();

    constructor(private eventBus: IEventBus) {
        this.initializeSubscriptions();
    }

    private initializeSubscriptions(): void {
        this.eventBus.subscribe(SystemEventTypes.IntentRecognized, (event) => {
            const intentEvent = event as IntentRecognizedEvent;
            const context: EventOptions = {
                sessionId: intentEvent.sessionId,
                turnId: intentEvent.turnId
            };
            this.updateContext("activeIntent", intentEvent.payload.intentName, context);
            this.updateContext("lastInteractionTime", intentEvent.timestamp, context);
            // CRITICAL: Do NOT set lastActiveApp merely because an intent was recognized.
            // Verified context updates only occur upon successful ActionCompleted execution.
        });

        this.eventBus.subscribe(SystemEventTypes.ActionRequested, (event) => {
            const actionReq = event as ActionRequestedEvent;
            const rawApp = actionReq.payload.parameters?.app;
            const app = rawApp ? EntityNormalizer.normalizeEntity(rawApp) : undefined;
            this.pendingActionApps.set(actionReq.payload.taskId, {
                actionName: actionReq.payload.actionName,
                app
            });
        });

        this.eventBus.subscribe(SystemEventTypes.ActionCompleted, (event) => {
            const actionComp = event as ActionCompletedEvent;
            const pending = this.pendingActionApps.get(actionComp.payload.taskId);
            if (pending) {
                this.pendingActionApps.delete(actionComp.payload.taskId);
                const context: EventOptions = {
                    sessionId: actionComp.sessionId,
                    turnId: actionComp.turnId
                };

                if (pending.actionName === "OpenAppAction") {
                    if (actionComp.payload.success && pending.app) {
                        this.updateContext("lastActiveApp", pending.app, context);
                    }
                    // Failed launches do NOT create false active-app context
                } else if (pending.actionName === "CloseAppAction") {
                    if (actionComp.payload.success) {
                        const current = this.getContext("lastActiveApp");
                        if (!pending.app || pending.app === current) {
                            this.updateContext("lastActiveApp", null, context);
                        }
                    }
                }
            }
        });

        this.eventBus.subscribe(SystemEventTypes.TaskFailed, (event) => {
            const taskFailed = event as TaskFailedEvent;
            this.pendingActionApps.delete(taskFailed.payload.taskId);
        });

        // Listen for sync events from network (originId != local → skip re-publish)
        this.eventBus.subscribe(SystemEventTypes.ContextUpdated, (event) => {
            if (event.originId) {
                const ctxEvent = event as ContextUpdatedEvent;
                this.contextState[ctxEvent.payload.key] = ctxEvent.payload.value;
            }
        });
    }

    public updateContext(key: string, value: any, context?: EventOptions): void {
        this.contextState[key] = value;
        this.eventBus.publish(new ContextUpdatedEvent({ key, value }, context));
    }

    public getContext(key: string): any {
        return this.contextState[key];
    }
    
    public getFullContext(): Record<string, any> {
        return { ...this.contextState };
    }
}
