import { IDecisionProvider } from "../../Shared/Interfaces/IDecisionProvider.js";
import { DecisionRequest } from "../../Shared/Models/Decision/DecisionRequest.js";
import { DecisionResult } from "../../Shared/Models/Decision/DecisionResult.js";

/**
 * MockDecisionProvider (Plan 03 W2 / audit 4C).
 *
 * A fully scripted provider for deterministic tests. It never touches a model,
 * network, or disk. Supply any of (in priority order): a responder function, a
 * per-utterance map, or a single fixed result. Readiness is configurable so a
 * "present but not ready" path can be exercised.
 *
 * It records the requests it received for assertions.
 */

export interface MockDecisionProviderOptions {
    /** Highest priority: compute a result from the request. */
    responder?: (req: DecisionRequest) => DecisionResult;
    /** Keyed by exact (lowercased, trimmed) utterance. */
    byUtterance?: Record<string, DecisionResult>;
    /** Fallback result when neither responder nor map matches. */
    defaultResult?: DecisionResult;
    /** Readiness; default true. */
    ready?: boolean;
    name?: string;
}

const DEFER: DecisionResult = { verdict: "defer", confidence: 0 };

export class MockDecisionProvider implements IDecisionProvider {
    readonly name: string;
    readonly calls: DecisionRequest[] = [];
    private readonly opts: MockDecisionProviderOptions;
    private readonly ready: boolean;

    constructor(opts: MockDecisionProviderOptions = {}) {
        this.opts = opts;
        this.ready = opts.ready ?? true;
        this.name = opts.name ?? "mock";
    }

    isReady(): boolean {
        return this.ready;
    }

    async decide(req: DecisionRequest): Promise<DecisionResult> {
        this.calls.push(req);
        if (this.opts.responder) {
            return this.opts.responder(req);
        }
        if (this.opts.byUtterance) {
            const key = req.utterance.trim().toLowerCase();
            const hit = this.opts.byUtterance[key];
            if (hit) {
                return hit;
            }
        }
        return this.opts.defaultResult ?? DEFER;
    }
}
