import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import { UserInputReceivedEvent } from "../../Shared/Models/Events/SystemEvents.js";
import { CommandParser } from "./CommandParser.js";
import { IntentEngine } from "../Intent/IntentEngine.js";

export class ConversationManager {
    constructor(
        private eventBus: IEventBus,
        private commandParser: CommandParser,
        private intentEngine: IntentEngine
    ) {
        this.initializeSubscriptions();
    }

    private initializeSubscriptions(): void {
        this.eventBus.subscribe(SystemEventTypes.UserInputReceived, (event) => {
            const userInput = event as UserInputReceivedEvent;
            this.handleUserInput(userInput.payload.text);
        });
    }

    public handleUserInput(text: string): void {
        console.log(`[ConversationManager] Received input: "${text}"`);
        
        // 1. Parse the command
        const parsedCommand = this.commandParser.parse(text);
        console.log(`[ConversationManager] Parsed to tokens: [${parsedCommand.tokens.join(", ")}]`);

        // 2. Pass to Intent Engine
        const intent = this.intentEngine.determineIntent(parsedCommand);
        console.log(`[ConversationManager] Intent determined: ${intent.name}`);
    }
}
