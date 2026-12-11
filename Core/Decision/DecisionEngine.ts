import { IDecisionProvider } from "../../Shared/Interfaces/IDecisionProvider.js";
import {
    DecisionQuestionKind,
    DecisionRequest,
    DecisionToolView,
} from "../../Shared/Models/Decision/DecisionRequest.js";
import { DecisionResult } from "../../Shared/Models/Decision/DecisionResult.js";
import { createLogger, Logger } from "../Logging/Logger.js";

/**
 * DecisionEngine (Plan 03 W1 / audit 4B).
 *
 * Thin orchestrator around an IDecisionProvider. It owns the master enable
 * switch and the readiness gate, builds the typed DecisionRequest, and returns
 * the provider's verdict. It never throws into the pipeline: an inactive engine
 * or a failing provider yields null, which callers treat as "defer".
 */

export interface DecisionContext {
    sessionId?: string;
    turnId?: string;
    // Selective context snapshot (audit 7C): the few facts a decision may need,
    // never a dump of PersistentMemory. Populated from ContextEngine.getFullContext().
    lastActiveApp?: string | null;
    activeIntent?: string | null;
    lastInteractionTime?: number;
}

export interface DecisionEngineOptions {
    provider?: IDecisionProvider;
    /** Master switch; default true. When false the engine is always inactive. */
    enabled?: boolean;
    /** Question kind posed to the provider; default "choice". */
    question?: DecisionQuestionKind;
    logger?: Logger;
}

export class DecisionEngine {
    private readonly provider?: IDecisionProvider;
    private readonly enabled: boolean;
    private readonly question: DecisionQuestionKind;
    private readonly log: Logger;

    constructor(opts: DecisionEngineOptions = {}) {
        this.provider = opts.provider;
        this.enabled = opts.enabled ?? true;
        this.question = opts.question ?? "choice";
        this.log = opts.logger ?? createLogger("DecisionEngine");
    }

    /** Active only when enabled, a provider exists, and it reports ready. */
    isActive(): boolean {
        return this.enabled && !!this.provider && this.provider.isReady();
    }

    /**
     * Ask the provider for a verdict. Returns null when inactive or on failure;
     * callers treat null as "defer". Never throws.
     */
    async decide(
        utterance: string,
        candidates: DecisionToolView[],
        ctx: DecisionContext = {}
    ): Promise<DecisionResult | null> {
        if (!this.isActive() || !this.provider) {
            return null;
        }
        const request: DecisionRequest = {
            utterance,
            question: this.question,
            candidates,
            sessionId: ctx.sessionId,
            turnId: ctx.turnId,
        };
        try {
            return await this.provider.decide(request);
        } catch (err: any) {
            this.log.warn(`decision provider failed: ${err?.message ?? err}`, ctx);
            return null;
        }
    }
}
