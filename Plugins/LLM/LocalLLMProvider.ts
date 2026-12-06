import { ILLMProvider, LLMMessage } from "../../Shared/Interfaces/ILLMProvider.js";

/**
 * LocalLLMProvider (Plan 04 W1 / audit 5A).
 *
 * HTTP client for a local OpenAI-compatible server (llama.cpp `llama-server`)
 * pointed at a GGUF model. The server and model are external to the repo
 * (ADR 15); this provider only talks to the endpoint.
 *
 * Hardening over the Plan-02 stub:
 *  - `isReady()` reflects a real cached health probe, not a URL-length check
 *    (closes B12). It is false until a probe succeeds and flips false on a
 *    request failure, so callers never send to a dead server.
 *  - every request has a fetch timeout (AbortController); local CPU inference is
 *    slow, so the default is generous but bounded.
 *  - errors are classified (timeout | network | http | parse) and never leak the
 *    endpoint URL beyond what the caller already knows.
 *
 * The provider is stateless: conversation history is supplied by the caller in
 * `messages` (per-session history is the caller's responsibility; B13 stays with
 * the planner/engine that owns a session, not here).
 */

export type LocalLLMErrorKind = "timeout" | "network" | "http" | "parse";

export class LocalLLMError extends Error {
    constructor(public readonly kind: LocalLLMErrorKind, message: string) {
        super(message);
        this.name = "LocalLLMError";
    }
}

export interface LocalLLMProviderOptions {
    url?: string;
    modelName?: string;
    /** Timeout for generate calls (ms). Default 45000 — local CPU inference is slow. */
    timeoutMs?: number;
    /** Timeout for the health probe (ms). Default 2000. */
    healthTimeoutMs?: number;
}

export class LocalLLMProvider implements ILLMProvider {
    private readonly url: string;
    private readonly modelName: string;
    private readonly timeoutMs: number;
    private readonly healthTimeoutMs: number;
    private healthy = false;

    constructor(options: LocalLLMProviderOptions = {}) {
        this.url = (options.url || process.env.LOCAL_LLM_URL || "http://127.0.0.1:8080").replace(/\/+$/, "");
        this.modelName = options.modelName || process.env.LOCAL_LLM_MODEL || "local-gguf";
        this.timeoutMs = options.timeoutMs ?? 45000;
        this.healthTimeoutMs = options.healthTimeoutMs ?? 2000;
    }

    get name(): string {
        return `LocalLLMProvider (${this.modelName})`;
    }

    /** Cached health. False until a probe succeeds; set false on request failure. */
    isReady(): boolean {
        return this.healthy;
    }

    /**
     * Probe the server's /health endpoint and cache the result. Returns the new
     * readiness. Never throws — a failed probe just means not ready.
     */
    async checkHealth(): Promise<boolean> {
        try {
            const res = await this.fetchWithTimeout(`${this.url}/health`, { method: "GET" }, this.healthTimeoutMs);
            this.healthy = res.ok;
        } catch {
            this.healthy = false;
        }
        return this.healthy;
    }

    async generateResponse(messages: LLMMessage[]): Promise<string> {
        const data = await this.postChat({
            messages,
            temperature: 0.7,
            top_p: 0.9,
            max_tokens: 512,
            cache_prompt: false,
        });
        return data.choices?.[0]?.message?.content ?? "";
    }

    async generateStructuredDecision<T>(messages: LLMMessage[], schema: any): Promise<T> {
        // Constrain the model to valid JSON matching the schema (llama.cpp
        // json_schema response_format), and also state it in the system prompt as
        // a fallback for weaker models.
        const injected = messages.map((m) => ({ ...m }));
        const first = injected[0];
        if (first && first.role === "system") {
            first.content += `\n\nOUTPUT FORMAT: return ONLY valid JSON matching this schema:\n${JSON.stringify(schema)}`;
        }

        const data = await this.postChat({
            messages: injected,
            temperature: 0.1,
            cache_prompt: false,
            response_format: { type: "json_schema", json_schema: { schema } },
        });

        const text = data.choices?.[0]?.message?.content ?? "{}";
        try {
            return JSON.parse(text) as T;
        } catch {
            throw new LocalLLMError("parse", "local model returned non-JSON for a structured decision");
        }
    }

    /** POST to /v1/chat/completions with a timeout; marks unhealthy on failure. */
    private async postChat(payload: Record<string, unknown>): Promise<any> {
        if (!this.healthy) {
            throw new LocalLLMError("network", "LocalLLMProvider is not ready (health probe has not passed)");
        }
        let res: Response;
        try {
            res = await this.fetchWithTimeout(
                `${this.url}/v1/chat/completions`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
                },
                this.timeoutMs
            );
        } catch (err: any) {
            this.healthy = false;
            if (err?.name === "AbortError") {
                throw new LocalLLMError("timeout", `local model timed out after ${this.timeoutMs}ms`);
            }
            if (err instanceof LocalLLMError) throw err;
            throw new LocalLLMError("network", "local model request failed to connect");
        }
        if (!res.ok) {
            this.healthy = false;
            throw new LocalLLMError("http", `local model HTTP ${res.status}`);
        }
        try {
            return await res.json();
        } catch {
            throw new LocalLLMError("parse", "local model returned an unparseable body");
        }
    }

    private async fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            return await fetch(url, { ...init, signal: controller.signal });
        } finally {
            clearTimeout(timer);
        }
    }
}
