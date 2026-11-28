import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import { IVisionAnalyzer } from "../../Shared/Interfaces/IVisionProviders.js";
import { VisualDataReceivedEvent, SpeakResponseEvent, SystemErrorEvent } from "../../Shared/Models/Events/SystemEvents.js";
import { createLogger, Logger } from "../Logging/Logger.js";

export class VisionEngine {
    private logger: Logger;

    constructor(
        private eventBus: IEventBus,
        private analyzer: IVisionAnalyzer,
        logger?: Logger
    ) {
        this.logger = logger ?? createLogger("VisionEngine");
        this.initializeSubscriptions();
    }

    private initializeSubscriptions(): void {
        this.eventBus.subscribe(SystemEventTypes.VisualDataReceived, async (event) => {
            const visionEvent = event as VisualDataReceivedEvent;
            this.logger.info(`Processing visual data from ${visionEvent.payload.source}...`);
            
            try {
                const description = await this.analyzer.analyzeImage(visionEvent.payload.imageBuffer);
                this.logger.info(`Analysis complete: ${description}`);
                this.eventBus.publish(new SpeakResponseEvent({ text: description }));
            } catch (error) {
                this.logger.error("Failed to analyze image.", error);
                this.eventBus.publish(new SystemErrorEvent({
                    module: "VisionEngine",
                    message: "Failed to analyze image.",
                    error
                }));
            }
        });
    }
}
