import { ILLMProvider, LLMMessage } from "../../Shared/Interfaces/ILLMProvider.js";

export class LocalLLMProvider implements ILLMProvider {
    private url: string;
    private modelName: string;

    constructor(url?: string, modelName: string = "Qwen3-4B-Q4_K_M") {
        this.url = url || process.env.LOCAL_LLM_URL || "http://127.0.0.1:8080";
        this.modelName = modelName;
    }

    get name(): string {
        return `LocalLLMProvider (${this.modelName})`;
    }

    isReady(): boolean {
        // Technically we should ping the server, but for now we assume true if URL is set.
        return this.url.length > 0;
    }

    async generateResponse(messages: LLMMessage[]): Promise<string> {
        if (!this.isReady()) {
            throw new Error("LocalLLMProvider is not ready.");
        }

        const payload = {
            messages: messages,
            temperature: 0.7,
            top_p: 0.9,
            max_tokens: 512,
            cache_prompt: false
        };

        const endpoint = `${this.url}/v1/chat/completions`;

        try {
            const response = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`LocalLLM API Error: ${response.status} - ${errText}`);
            }

            const data = await response.json();
            return data.choices?.[0]?.message?.content || "";
        } catch (error) {
            console.error(`[LocalLLMProvider] Request failed:`, error);
            throw error;
        }
    }

    async generateStructuredDecision<T>(messages: LLMMessage[], schema: any): Promise<T> {
        if (!this.isReady()) {
            throw new Error("LocalLLMProvider is not ready.");
        }

        // llama.cpp supports response_format: { type: "json_schema", json_schema: { schema: { ... } } }
        // We'll also inject the schema into the system prompt as a fallback for models that struggle
        const injectedMessages = [...messages];
        const firstMsg = injectedMessages[0];
        if (firstMsg && firstMsg.role === 'system') {
            firstMsg.content += `\n\nOUTPUT FORMAT: You MUST return valid JSON exactly matching this schema:\n${JSON.stringify(schema)}`;
        }

        const payload = {
            messages: injectedMessages,
            temperature: 0.1, // Low temp for structured decision
            cache_prompt: false, // Ensure independent evaluations don't cache context
            response_format: {
                type: "json_schema",
                json_schema: {
                    schema: schema
                }
            }
        };

        const endpoint = `${this.url}/v1/chat/completions`;

        try {
            const response = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`LocalLLM API Error: ${response.status} - ${errText}`);
            }

            const data = await response.json();
            const textResponse = data.choices?.[0]?.message?.content || "{}";
            
            try {
                return JSON.parse(textResponse) as T;
            } catch (parseError) {
                console.error(`[LocalLLMProvider] Failed to parse JSON response:`, textResponse);
                throw parseError;
            }
        } catch (error) {
            console.error(`[LocalLLMProvider] Structured request failed:`, error);
            throw error;
        }
    }
}
