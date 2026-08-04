import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import { IntentRecognizedEvent, ContextUpdatedEvent } from "../../Shared/Models/Events/SystemEvents.js";

export class ContextEngine {
    private contextState: Record<string, any> = {
        activeIntent: null,
        lastInteractionTime: 0
    };

    constructor(private eventBus: IEventBus) {
        this.initializeSubscriptions();
    }

    private initializeSubscriptions(): void {
        this.eventBus.subscribe(SystemEventTypes.IntentRecognized, (event) => {
            const intentEvent = event as IntentRecognizedEvent;
            this.updateContext("activeIntent", intentEvent.payload.intentName);
            this.updateContext("lastInteractionTime", intentEvent.timestamp);
        });

        // Listen for sync events from network (originId != local → skip re-publish)
        this.eventBus.subscribe(SystemEventTypes.ContextUpdated, (event) => {
            if (event.originId) {
                const ctxEvent = event as ContextUpdatedEvent;
                this.contextState[ctxEvent.payload.key] = ctxEvent.payload.value;
            }
        });
    }

    public updateContext(key: string, value: any): void {
        this.contextState[key] = value;
        this.eventBus.publish(new ContextUpdatedEvent({ key, value }));
    }

    public getContext(key: string): any {
        return this.contextState[key];
    }
    
    public getFullContext(): Record<string, any> {
        return { ...this.contextState };
    }
}
