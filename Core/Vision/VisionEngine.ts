import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import { IVisionAnalyzer } from "../../Shared/Interfaces/IVisionProviders.js";
import { VisualDataReceivedEvent, SpeakResponseEvent, SystemErrorEvent } from "../../Shared/Models/Events/SystemEvents.js";

export class VisionEngine {
    constructor(
        private eventBus: IEventBus,
        private analyzer: IVisionAnalyzer
    ) {
        this.initializeSubscriptions();
    }

    private initializeSubscriptions(): void {
        this.eventBus.subscribe(SystemEventTypes.VisualDataReceived, async (event) => {
            const visionEvent = event as VisualDataReceivedEvent;
            console.log(`[VisionEngine] Processing visual data from ${visionEvent.payload.source}...`);
            
            try {
                const description = await this.analyzer.analyzeImage(visionEvent.payload.imageBuffer);
                console.log(`[VisionEngine] Analysis complete: ${description}`);
                this.eventBus.publish(new SpeakResponseEvent({ text: description }));
            } catch (error) {
                this.eventBus.publish(new SystemErrorEvent({
                    module: "VisionEngine",
                    message: "Failed to analyze image.",
                    error
                }));
            }
        });
    }
}
