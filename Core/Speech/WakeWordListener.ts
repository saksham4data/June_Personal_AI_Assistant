import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import { IWakeWordEngine } from "../../Shared/Interfaces/ISpeechProviders.js";
import { WakeWordDetectedEvent } from "../../Shared/Models/Events/SystemEvents.js";

export class WakeWordListener {
    constructor(
        private eventBus: IEventBus,
        private engine: IWakeWordEngine
    ) {}

    public async start(): Promise<void> {
        await this.engine.startListening((confidence) => {
            this.eventBus.publish(new WakeWordDetectedEvent({ confidence }));
        });
    }

    public async stop(): Promise<void> {
        await this.engine.stopListening();
    }
}
