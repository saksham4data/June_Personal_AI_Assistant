import { ParsedCommand } from "../Conversation/CommandParser.js";
import { IBaseIntent } from "../../Shared/Models/Intents/BaseIntent.js";
import { GreetingIntent, UnknownIntent } from "../../Shared/Models/Intents/SystemIntents.js";
import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { IntentRecognizedEvent } from "../../Shared/Models/Events/SystemEvents.js";

export class IntentEngine {
    private registeredIntents: IBaseIntent[] = [];

    constructor(private eventBus: IEventBus) {}

    public registerIntent(intent: IBaseIntent): void {
        this.registeredIntents.push(intent);
    }

    public determineIntent(parsedCommand: ParsedCommand): IBaseIntent {
        const { normalizedText } = parsedCommand;
        
        let intent: IBaseIntent = new UnknownIntent();
        
        // Dynamic detection based on registered intents
        for (const registered of this.registeredIntents) {
            if (normalizedText.includes("hello") && registered.name === "GreetingIntent") {
                intent = new GreetingIntent(1.0);
                break;
            }
            if (normalizedText.includes(registered.name.toLowerCase().replace("intent", ""))) {
                intent = { ...registered, confidence: 1.0 };
                break;
            }
        }

        this.eventBus.publish(new IntentRecognizedEvent({
            intentName: intent.name,
            parameters: intent.parameters,
            confidence: intent.confidence
        }));

        return intent;
    }
}
