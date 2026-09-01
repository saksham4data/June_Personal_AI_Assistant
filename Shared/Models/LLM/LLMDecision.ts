export interface LLMDecision {
    type: "intent" | "conversation";
    intentName?: string;
    parameters?: Record<string, any>;
    text?: string;
}
