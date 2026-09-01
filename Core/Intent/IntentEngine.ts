import { ParsedCommand } from "../Conversation/CommandParser.js";
import { IBaseIntent } from "../../Shared/Models/Intents/BaseIntent.js";
import { GreetingIntent, UnknownIntent } from "../../Shared/Models/Intents/SystemIntents.js";
import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { IntentRecognizedEvent } from "../../Shared/Models/Events/SystemEvents.js";

export class IntentEngine {
    private registeredIntents: IBaseIntent[] = [
        new GreetingIntent(1.0)
    ];

    constructor(private eventBus: IEventBus) {}

    public registerIntent(intent: IBaseIntent): void {
        this.registeredIntents.push(intent);
    }

    public getLlmExecutableIntents(): IBaseIntent[] {
        return this.registeredIntents.filter(intent => intent.llmExecutable);
    }

    public determineIntent(parsedCommand: ParsedCommand): IBaseIntent {
        const { normalizedText } = parsedCommand;
        
        let intent: IBaseIntent = new UnknownIntent();
        
        // Dynamic detection based on registered intents
        for (const registered of this.registeredIntents) {
            if (typeof registered.match === "function") {
                const matchResult = registered.match(normalizedText);
                if (matchResult.matched) {
                    intent = {
                        name: registered.name,
                        confidence: 1.0,
                        parameters: matchResult.parameters || {}
                    };
                    break;
                }
            } else {
                // Fallback heuristic for intents that don't implement match
                if (normalizedText.includes(registered.name.toLowerCase().replace("intent", ""))) {
                    intent = {
                        name: registered.name,
                        confidence: 1.0,
                        parameters: {}
                    };
                    break;
                }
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
