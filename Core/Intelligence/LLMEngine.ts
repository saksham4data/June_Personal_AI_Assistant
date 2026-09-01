import { ILLMProvider, LLMMessage } from "../../Shared/Interfaces/ILLMProvider.js";
import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { IntentEngine } from "../Intent/IntentEngine.js";

export class LLMEngine {
    private provider: ILLMProvider | undefined;
    private systemPrompt: string;
    private history: LLMMessage[] = [];

    constructor(private eventBus: IEventBus, private intentEngine: IntentEngine, provider?: ILLMProvider) {
        this.provider = provider;
        this.systemPrompt = "You are June, a helpful, intelligent personal AI assistant. You can understand and speak English, Hindi, and Hinglish. Be concise and natural.";
    }

    public setProvider(provider: ILLMProvider): void {
        this.provider = provider;
    }

    public getProvider(): ILLMProvider | undefined {
        return this.provider;
    }

    public isAvailable(): boolean {
        return this.provider !== undefined && this.provider.isReady();
    }

    /**
     * Resolves an ambiguous intent or generates a conversational response when deterministic matching fails.
     */
    public async handleUnknownInput(text: string): Promise<import("../../Shared/Models/LLM/LLMDecision.js").LLMDecision | null> {
        if (!this.isAvailable()) {
            return null;
        }

        const executableIntents = this.intentEngine.getLlmExecutableIntents();
        let intentsDescription = "Available executable intents:\n";
        executableIntents.forEach(intent => {
            intentsDescription += `- ${intent.name}: ${intent.llmDescription}\n`;
        });

        const prompt = `${this.systemPrompt}\n\n${intentsDescription}\nYou must output a structured decision. If the user's request matches an available intent, output type="intent", intentName, and parameters. Otherwise, output type="conversation" and text with your natural response.`;

        this.history.push({ role: 'user', content: text });
        
        // Keep only last 10 messages
        if (this.history.length > 10) {
            this.history.shift();
        }

        const messages: LLMMessage[] = [
            { role: 'system', content: prompt },
            ...this.history
        ];

        try {
            console.log(`[LLMEngine] Handling unknown input using provider: ${this.provider!.name}`);
            
            const schema = {
                type: "object",
                properties: {
                    type: { type: "string", enum: ["intent", "conversation"] },
                    intentName: { type: "string" },
                    parameters: { type: "object" },
                    text: { type: "string" }
                },
                required: ["type"]
            };

            const decision = await this.provider!.generateStructuredDecision<import("../../Shared/Models/LLM/LLMDecision.js").LLMDecision>(messages, schema);
            
            if (decision.type === "conversation" && decision.text) {
                this.history.push({ role: 'assistant', content: decision.text });
            }
            // For intents, we might not want to add them to the pure conversational history, 
            // or we could add a system note. For now, just skip adding to history to keep it clean.
            
            return decision;
        } catch (error) {
            console.error("[LLMEngine] Failed to generate decision:", error);
            // Pop the user message since it failed
            this.history.pop();
            return null;
        }
    }

    /**
     * Attempts to map a user utterance to a specific schema, if deterministic rules are insufficient.
     */
    public async extractStructuredIntent<T>(text: string, schema: any): Promise<T | null> {
        if (!this.isAvailable()) {
            return null;
        }

        const messages: LLMMessage[] = [
            { role: 'system', content: this.systemPrompt + "\nYour task is to extract intent details according to the provided JSON schema." },
            { role: 'user', content: text }
        ];

        try {
            return await this.provider!.generateStructuredDecision<T>(messages, schema);
        } catch (error) {
            console.error("[LLMEngine] Failed to extract structured intent:", error);
            return null;
        }
    }
}
