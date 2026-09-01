import { ILLMProvider, LLMMessage } from "../../Shared/Interfaces/ILLMProvider.js";

export class GeminiProvider implements ILLMProvider {
    private apiKey: string;
    private modelName: string;

    constructor(apiKey?: string, modelName: string = "gemini-3.5-flash") {
        // Fallback to process.env if not explicitly passed
        this.apiKey = apiKey || process.env.GEMINI_API_KEY || "";
        this.modelName = modelName;
    }

    get name(): string {
        return `GeminiProvider (${this.modelName})`;
    }

    isReady(): boolean {
        return this.apiKey.length > 0;
    }

    private formatMessages(messages: LLMMessage[]): { contents: any[], systemInstruction?: string } {
        // Gemini API expects: { role: "user" | "model", parts: [{ text: "..." }] }
        // System prompt is passed separately or as the first user message for older APIs.
        // For standard Gemini API:
        const formatted: any[] = [];
        let systemInstruction: string | undefined;

        for (const msg of messages) {
            if (msg.role === 'system') {
                systemInstruction = msg.content;
            } else {
                formatted.push({
                    role: msg.role === 'assistant' ? 'model' : 'user',
                    parts: [{ text: msg.content }]
                });
            }
        }
        
        return { contents: formatted, systemInstruction };
    }

    async generateResponse(messages: LLMMessage[]): Promise<string> {
        if (!this.isReady()) {
            throw new Error("GeminiProvider is not ready. Missing GEMINI_API_KEY.");
        }

        const { contents, systemInstruction } = this.formatMessages(messages);
        
        const payload: any = { contents };
        if (systemInstruction) {
            payload.system_instruction = { parts: { text: systemInstruction } };
        }

        const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.modelName}:generateContent?key=${this.apiKey}`;
        
        try {
            const response = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`Gemini API Error: ${response.status} - ${errText}`);
            }

            const data = await response.json();
            return data.candidates?.[0]?.content?.parts?.[0]?.text || "";
        } catch (error) {
            console.error(`[GeminiProvider] Request failed:`, error);
            throw error;
        }
    }

    async generateStructuredDecision<T>(messages: LLMMessage[], schema: any): Promise<T> {
        if (!this.isReady()) {
            throw new Error("GeminiProvider is not ready. Missing GEMINI_API_KEY.");
        }

        const { contents, systemInstruction } = this.formatMessages(messages);
        
        const payload: any = { 
            contents,
            generationConfig: {
                responseMimeType: "application/json",
                responseSchema: schema
            }
        };

        if (systemInstruction) {
            payload.system_instruction = { parts: { text: systemInstruction } };
        }

        const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.modelName}:generateContent?key=${this.apiKey}`;
        
        try {
            const response = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`Gemini API Error: ${response.status} - ${errText}`);
            }

            const data = await response.json();
            const textResponse = data.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
            return JSON.parse(textResponse) as T;
        } catch (error) {
            console.error(`[GeminiProvider] Structured request failed:`, error);
            throw error;
        }
    }
}
