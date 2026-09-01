export interface LLMMessage {
    role: 'system' | 'user' | 'assistant';
    content: string;
}

export interface ILLMProvider {
    /**
     * Generate a natural language response to a given prompt and context.
     * @param messages The conversation history and current prompt.
     */
    generateResponse(messages: LLMMessage[]): Promise<string>;

    /**
     * Generate a structured decision (JSON) matching the provided schema.
     * @param messages The conversation history and current prompt.
     * @param schema A JSON Schema object defining the expected output.
     */
    generateStructuredDecision<T>(messages: LLMMessage[], schema: any): Promise<T>;
    
    /**
     * Returns true if this provider is ready to be used (e.g. API keys configured, or local model loaded).
     */
    isReady(): boolean;
    
    /**
     * Returns the name/identifier of this provider.
     */
    get name(): string;
}
