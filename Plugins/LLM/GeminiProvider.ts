import { ILLMProvider, LLMMessage } from "../../Shared/Interfaces/ILLMProvider.js";

export interface GeminiRequest {
    url: string;
    headers: Record<string, string>;
    body: string;
}

/**
 * Default model id. Verified present via ListModels (2026-12-11). A "-lite" flash
 * model is chosen deliberately: June uses the cloud mainly for fast intent-routing
 * and short replies, where the lite model's low latency matters more than deep
 * reasoning (the earlier gemini-3.5-flash default was valid but slow, causing
 * ~15s timeouts). Override without a code change via the GEMINI_MODEL env var
 * (e.g. gemini-flash-lite-latest to always track the newest lite flash).
 */
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_GEMINI_TIMEOUT_MS = 20000;

export class GeminiProvider implements ILLMProvider {
    private apiKey: string;
    private modelName: string;
    private timeoutMs: number;

    constructor(apiKey?: string, modelName?: string, timeoutMs: number = DEFAULT_GEMINI_TIMEOUT_MS) {
        // Fallback to process.env if not explicitly passed
        this.apiKey = apiKey || process.env.GEMINI_API_KEY || "";
        this.modelName = modelName || process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
        this.timeoutMs = timeoutMs;
    }

    get name(): string {
        return `GeminiProvider (${this.modelName})`;
    }

    get model(): string {
        return this.modelName;
    }

    isReady(): boolean {
        return this.apiKey.length > 0;
    }

    private formatMessages(messages: LLMMessage[]): { contents: any[], systemInstruction?: string } {
        // Gemini API expects: { role: "user" | "model", parts: [{ text: "..." }] }
        // System prompt is passed separately via system_instruction.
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

    /**
     * Build the HTTP request for a generateContent call.
     *
     * Security (B11): the API key is sent in the `x-goog-api-key` header, as
     * required by Google's current docs, and is NEVER placed in the URL query
     * string, so it cannot leak through any logged or cached URL.
     */
    buildRequest(messages: LLMMessage[], schema?: any): GeminiRequest {
        const { contents, systemInstruction } = this.formatMessages(messages);

        const payload: any = { contents };
        if (systemInstruction) {
            payload.system_instruction = { parts: { text: systemInstruction } };
        }
        if (schema) {
            payload.generationConfig = {
                responseMimeType: "application/json",
                responseSchema: schema
            };
        }

        const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.modelName}:generateContent`;

        return {
            url,
            headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": this.apiKey
            },
            body: JSON.stringify(payload)
        };
    }

    /**
     * Send a prepared request with a hard timeout (B11). Distinguishes a
     * timeout/abort from an HTTP error so callers can classify failures.
     */
    private async send(request: GeminiRequest): Promise<any> {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.timeoutMs);
        try {
            const response = await fetch(request.url, {
                method: "POST",
                headers: request.headers,
                body: request.body,
                signal: controller.signal
            });

            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`Gemini API Error: ${response.status} - ${errText}`);
            }

            return await response.json();
        } catch (error: any) {
            if (error?.name === "AbortError") {
                throw new Error(`Gemini request timed out after ${this.timeoutMs}ms`);
            }
            throw error;
        } finally {
            clearTimeout(timer);
        }
    }

    async generateResponse(messages: LLMMessage[]): Promise<string> {
        if (!this.isReady()) {
            throw new Error("GeminiProvider is not ready. Missing GEMINI_API_KEY.");
        }
        const data = await this.send(this.buildRequest(messages));
        return data.candidates?.[0]?.content?.parts?.[0]?.text || "";
    }

    async generateStructuredDecision<T>(messages: LLMMessage[], schema: any): Promise<T> {
        if (!this.isReady()) {
            throw new Error("GeminiProvider is not ready. Missing GEMINI_API_KEY.");
        }
        const data = await this.send(this.buildRequest(messages, schema));
        const textResponse = data.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
        return JSON.parse(textResponse) as T;
    }
}
