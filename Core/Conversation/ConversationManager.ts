import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import { UserInputReceivedEvent } from "../../Shared/Models/Events/SystemEvents.js";
import { CommandParser } from "./CommandParser.js";
import { IntentEngine } from "../Intent/IntentEngine.js";
import { LLMEngine } from "../Intelligence/LLMEngine.js";

export class ConversationManager {
    constructor(
        private eventBus: IEventBus,
        private commandParser: CommandParser,
        private intentEngine: IntentEngine,
        private llmEngine: LLMEngine
    ) {
        this.initializeSubscriptions();
    }

    private initializeSubscriptions(): void {
        this.eventBus.subscribe(SystemEventTypes.UserInputReceived, async (event) => {
            const userInput = event as UserInputReceivedEvent;
            await this.handleUserInput(userInput.payload.text);
        });
    }

    public async handleUserInput(text: string): Promise<void> {
        console.log(`[ConversationManager] Received input: "${text}"`);
        
        // 1. Parse the command
        const parsedCommand = this.commandParser.parse(text);
        console.log(`[ConversationManager] Parsed to tokens: [${parsedCommand.tokens.join(", ")}]`);

        // 2. Pass to Intent Engine
        const intent = this.intentEngine.determineIntent(parsedCommand);
        console.log(`[ConversationManager] Intent determined: ${intent.name}`);

        if (intent.name !== "UnknownIntent") {
            this.eventBus.publish({
                type: SystemEventTypes.IntentRecognized,
                payload: {
                    intentName: intent.name,
                    parameters: intent.parameters || {},
                    confidence: intent.confidence
                },
                timestamp: Date.now()
            });
            return;
        }

        if (this.llmEngine && this.llmEngine.isAvailable()) {
            console.log(`[ConversationManager] Falling back to LLM for unknown intent.`);
            const decision = await this.llmEngine.handleUnknownInput(text);
            if (decision) {
                if (decision.type === "intent" && decision.intentName) {
                    console.log(`[ConversationManager] LLM mapped to structured intent: ${decision.intentName}`);
                    
                    // Validate that the LLM didn't hallucinate an unexecutable intent
                    const validIntents = this.intentEngine.getLlmExecutableIntents();
                    const isValid = validIntents.some(i => i.name === decision.intentName);
                    
                    if (isValid) {
                        this.eventBus.publish({
                            type: SystemEventTypes.IntentRecognized,
                            payload: {
                                intentName: decision.intentName,
                                parameters: decision.parameters || {},
                                confidence: 1.0 // Trusting the LLM mapped it correctly
                            },
                            timestamp: Date.now()
                        });
                        return;
                    } else {
                        console.warn(`[ConversationManager] LLM attempted to trigger an invalid or non-executable intent: ${decision.intentName}`);
                    }
                } else if (decision.type === "conversation" && decision.text) {
                    this.eventBus.publish({
                        type: SystemEventTypes.SpeakResponse,
                        payload: { text: decision.text },
                        timestamp: Date.now()
                    });
                    return;
                }
            }
        }

        // B2 Fix: When offline or when LLM provides no decision, route to CorePlugin fallback
        console.log(`[ConversationManager] Routing to CorePlugin fallback for unknown intent.`);
        this.eventBus.publish({
            type: SystemEventTypes.IntentRecognized,
            payload: {
                intentName: "UnknownIntent",
                parameters: {},
                confidence: 0.0
            },
            timestamp: Date.now()
        });
    }
}
