import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import { ISTTProvider } from "../../Shared/Interfaces/ISpeechProviders.js";
import { UserInputReceivedEvent } from "../../Shared/Models/Events/SystemEvents.js";

export class SpeechToText {
    constructor(
        private eventBus: IEventBus,
        private provider: ISTTProvider
    ) {
        this.initializeSubscriptions();
    }

    private initializeSubscriptions(): void {
        this.eventBus.subscribe(SystemEventTypes.AudioSessionStarted, async () => {
            await this.provider.startTranscription((text, isFinal) => {
                if (isFinal) {
                    this.eventBus.publish(new UserInputReceivedEvent({ text, source: "voice" }));
                }
            });
        });

        this.eventBus.subscribe(SystemEventTypes.AudioSessionEnded, async () => {
            await this.provider.stopTranscription();
        });
    }
}
