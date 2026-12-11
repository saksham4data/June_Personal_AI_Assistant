import { ILLMProvider, LLMMessage } from "../../Shared/Interfaces/ILLMProvider.js";
import { createLogger, Logger } from "../Logging/Logger.js";

/**
 * ProviderRouter (audit 6A).
 *
 * A single ILLMProvider facade over an ordered list of real providers
 * (policy order: local first, cloud as fallback — "deterministic -> local ->
 * cloud"). It owns provider health, failure classification, and failover so the
 * rest of Core keeps talking to ONE provider and never learns which concrete
 * engine answered.
 *
 * Design rules honoured here:
 *  - Core-agnostic: this file imports only the ILLMProvider contract. It knows
 *    nothing about Gemini or llama.cpp (keeps the 6B isolation boundary intact).
 *  - Conversation is preserved across failover: the caller owns `messages`; the
 *    router passes the SAME array to whichever provider it tries and never
 *    mutates it, so a fallback provider sees the identical history.
 *  - A failed provider is put in a cooldown sized to its failure class, so the
 *    router does not hammer a rate-limited or misconfigured endpoint.
 */

/** The failure classes the router reasons about (audit 6A). */
export type ProviderFailureKind =
    | "rate_limit"      // HTTP 429 — slow down, transient
    | "quota"           // quota/billing exhausted — transient but slow to reset
    | "timeout"         // request aborted on the client timeout
    | "network"         // could not connect / DNS / socket
    | "auth"            // 401/403 — bad or missing credentials
    | "invalid_output"  // provider replied but body was unparseable
    | "config"          // provider.isReady() is false (not configured)
    | "http"            // other non-OK HTTP status
    | "unknown";        // anything we could not classify

/** Default cooldown per failure class, in milliseconds. */
export const DEFAULT_COOLDOWNS: Record<ProviderFailureKind, number> = {
    rate_limit: 30_000,
    quota: 300_000,
    timeout: 10_000,
    network: 15_000,
    auth: 600_000,
    config: 600_000,
    invalid_output: 5_000,
    http: 15_000,
    unknown: 15_000,
};

export interface ProviderHealth {
    readonly name: string;
    /** true when the provider is ready and not currently cooling down. */
    readonly available: boolean;
    readonly cooldownUntil: number;
    readonly consecutiveFailures: number;
    readonly lastFailure?: ProviderFailureKind;
}

export interface ProviderRouterOptions {
    /** Providers in priority order (index 0 is preferred). */
    providers: ILLMProvider[];
    /** Override cooldown durations per failure class. */
    cooldowns?: Partial<Record<ProviderFailureKind, number>>;
    /** Injectable clock for deterministic tests. Defaults to Date.now. */
    now?: () => number;
    logger?: Logger;
}

/** Thrown when every provider is unavailable or has failed for one call. */
export class AllProvidersFailedError extends Error {
    constructor(
        message: string,
        public readonly attempts: ReadonlyArray<{ name: string; kind: ProviderFailureKind }>
    ) {
        super(message);
        this.name = "AllProvidersFailedError";
    }
}

interface ProviderEntry {
    provider: ILLMProvider;
    cooldownUntil: number;
    consecutiveFailures: number;
    lastFailure?: ProviderFailureKind;
}

export class ProviderRouter implements ILLMProvider {
    private readonly entries: ProviderEntry[];
    private readonly cooldowns: Record<ProviderFailureKind, number>;
    private readonly now: () => number;
    private readonly logger: Logger;

    constructor(opts: ProviderRouterOptions) {
        if (!opts.providers || opts.providers.length === 0) {
            throw new Error("ProviderRouter requires at least one provider");
        }
        this.entries = opts.providers.map((provider) => ({
            provider,
            cooldownUntil: 0,
            consecutiveFailures: 0,
        }));
        this.cooldowns = { ...DEFAULT_COOLDOWNS, ...(opts.cooldowns ?? {}) };
        this.now = opts.now ?? Date.now;
        this.logger = opts.logger ?? createLogger("ProviderRouter");
    }

    get name(): string {
        return `ProviderRouter [${this.entries.map((e) => e.provider.name).join(" > ")}]`;
    }

    /** Ready when at least one provider is configured and not cooling down. */
    isReady(): boolean {
        const t = this.now();
        return this.entries.some((e) => e.provider.isReady() && e.cooldownUntil <= t);
    }

    async generateResponse(messages: LLMMessage[]): Promise<string> {
        return this.dispatch((p) => p.generateResponse(messages), "generateResponse");
    }

    async generateStructuredDecision<T>(messages: LLMMessage[], schema: any): Promise<T> {
        return this.dispatch((p) => p.generateStructuredDecision<T>(messages, schema), "generateStructuredDecision");
    }

    /** Read-only health snapshot for diagnostics / the 6C degradation matrix. */
    getHealth(): ProviderHealth[] {
        const t = this.now();
        return this.entries.map((e) => ({
            name: e.provider.name,
            available: e.provider.isReady() && e.cooldownUntil <= t,
            cooldownUntil: e.cooldownUntil,
            consecutiveFailures: e.consecutiveFailures,
            lastFailure: e.lastFailure,
        }));
    }

    /**
     * Try each provider in priority order, skipping any that is not configured
     * or still cooling down. The first success wins. If all fail or are skipped,
     * throws AllProvidersFailedError with the per-provider reasons.
     */
    private async dispatch<T>(fn: (p: ILLMProvider) => Promise<T>, op: string): Promise<T> {
        const t = this.now();
        const attempts: Array<{ name: string; kind: ProviderFailureKind }> = [];

        for (const entry of this.entries) {
            const name = entry.provider.name;

            if (!entry.provider.isReady()) {
                attempts.push({ name, kind: "config" });
                continue;
            }
            if (entry.cooldownUntil > t) {
                // Still cooling down from a recent failure; skip without calling.
                attempts.push({ name, kind: entry.lastFailure ?? "unknown" });
                continue;
            }

            try {
                const result = await fn(entry.provider);
                // Success resets this provider's failure state.
                entry.consecutiveFailures = 0;
                entry.lastFailure = undefined;
                entry.cooldownUntil = 0;
                return result;
            } catch (err) {
                const kind = classifyProviderFailure(err);
                entry.consecutiveFailures += 1;
                entry.lastFailure = kind;
                entry.cooldownUntil = this.now() + this.cooldowns[kind];
                attempts.push({ name, kind });
                this.logger.warn(
                    `${op}: provider "${name}" failed (${kind}); cooling down ${this.cooldowns[kind]}ms. ` +
                    `Failing over.`,
                    { module: "ProviderRouter" }
                );
            }
        }

        throw new AllProvidersFailedError(
            `All ${this.entries.length} provider(s) unavailable for ${op}: ` +
            attempts.map((a) => `${a.name}=${a.kind}`).join(", "),
            attempts
        );
    }
}

/**
 * Classify an unknown provider error into a ProviderFailureKind.
 *
 * Works across both provider error shapes without importing either:
 *  - LocalLLMError carries a `kind` field ("timeout" | "network" | "http" | "parse").
 *  - GeminiProvider throws plain Errors whose message embeds the HTTP status.
 */
export function classifyProviderFailure(err: unknown): ProviderFailureKind {
    // LocalLLMError (duck-typed to avoid a Plugins import in Core).
    const kind = (err as any)?.kind;
    if (typeof kind === "string") {
        switch (kind) {
            case "timeout": return "timeout";
            case "network": return "network";
            case "parse": return "invalid_output";
            case "http": return statusToKind(statusFromText((err as any)?.message ?? ""));
        }
    }

    const message = (err instanceof Error ? err.message : String(err)) || "";
    const lower = message.toLowerCase();

    if (err instanceof SyntaxError || lower.includes("unexpected token") || lower.includes("json")) {
        return "invalid_output";
    }
    if (lower.includes("timed out") || lower.includes("timeout") || (err as any)?.name === "AbortError") {
        return "timeout";
    }
    if (lower.includes("not ready") || lower.includes("missing") || lower.includes("not configured")) {
        return "config";
    }
    if (lower.includes("quota") || lower.includes("exhausted") || lower.includes("billing")) {
        return "quota";
    }

    const status = statusFromText(message);
    if (status) return statusToKind(status);

    // Node fetch connection failures surface as TypeError "fetch failed".
    if (err instanceof TypeError || lower.includes("fetch failed") || lower.includes("econnrefused") || lower.includes("enotfound")) {
        return "network";
    }

    return "unknown";
}

/** Extract a 3-digit HTTP status from an error message, if present. */
function statusFromText(message: string): number | undefined {
    const m = message.match(/\b([45]\d{2})\b/);
    return m ? Number(m[1]) : undefined;
}

function statusToKind(status: number | undefined): ProviderFailureKind {
    switch (status) {
        case 429: return "rate_limit";
        case 401:
        case 403: return "auth";
        case undefined: return "http";
        default: return "http";
    }
}
