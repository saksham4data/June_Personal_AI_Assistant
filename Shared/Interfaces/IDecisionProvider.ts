import { DecisionRequest } from "../Models/Decision/DecisionRequest.js";
import { DecisionResult } from "../Models/Decision/DecisionResult.js";

/**
 * A Tier 1 decision provider (Plan 03 / audit Phase 4A).
 *
 * Implementations answer a typed DecisionRequest with a DecisionResult. They are
 * consulted only after a deterministic miss and must be cheap and side-effect
 * free: a provider decides, it never executes a tool itself.
 *
 * June must run with no provider present, so every call site treats this as
 * optional. A provider that cannot answer reports isReady() === false rather
 * than guessing, and decide() must not throw for ordinary input.
 */
export interface IDecisionProvider {
    /** Stable identifier used in logs and routing. */
    get name(): string;

    /**
     * True only when the provider can actually produce a decision now
     * (probe-backed; never a hardcoded constant).
     */
    isReady(): boolean;

    /** Produce a typed verdict for the request. */
    decide(request: DecisionRequest): Promise<DecisionResult>;
}
