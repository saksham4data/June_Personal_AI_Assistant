import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import { ITTSProvider } from "../../Shared/Interfaces/ISpeechProviders.js";
import { SpeakResponseEvent } from "../../Shared/Models/Events/SystemEvents.js";
import { AudioSessionManager } from "./AudioSessionManager.js";

export class TextToSpeech {
    constructor(
        private eventBus: IEventBus,
        private provider: ITTSProvider,
        private sessionManager: AudioSessionManager
    ) {
        this.initializeSubscriptions();
    }

    private initializeSubscriptions(): void {
        this.eventBus.subscribe(SystemEventTypes.SpeakResponse, async (event) => {
            const speakEvent = event as SpeakResponseEvent;
            await this.provider.speak(speakEvent.payload.text, () => {
                this.sessionManager.markTTSComplete();
            });
        });
    }
}
