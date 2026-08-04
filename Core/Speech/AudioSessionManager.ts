import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import { WakeWordDetectedEvent, AudioSessionStartedEvent, AudioSessionEndedEvent, SpeakResponseEvent } from "../../Shared/Models/Events/SystemEvents.js";

export class AudioSessionManager {
    private sessionActive: boolean = false;
    private ttsActive: boolean = false;

    constructor(private eventBus: IEventBus) {
        this.initializeSubscriptions();
    }

    private initializeSubscriptions(): void {
        this.eventBus.subscribe(SystemEventTypes.WakeWordDetected, () => {
            if (!this.sessionActive && !this.ttsActive) {
                this.startSession("wakeword");
            }
        });

        this.eventBus.subscribe(SystemEventTypes.SpeakResponse, () => {
            this.ttsActive = true;
            if (this.sessionActive) {
                this.endSession();
            }
        });
    }

    public startSession(source: string): void {
        this.sessionActive = true;
        this.eventBus.publish(new AudioSessionStartedEvent({ source }));
    }

    public endSession(): void {
        this.sessionActive = false;
        this.eventBus.publish(new AudioSessionEndedEvent());
    }

    public markTTSComplete(): void {
        this.ttsActive = false;
    }
}
