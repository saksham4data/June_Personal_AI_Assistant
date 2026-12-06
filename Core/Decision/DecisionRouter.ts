import { DecisionToolView } from "../../Shared/Models/Decision/DecisionRequest.js";
import { DecisionContext, DecisionEngine } from "./DecisionEngine.js";
import { ConfidencePolicy, RoutedDecision } from "./ConfidencePolicy.js";

/**
 * DecisionRouter (Plan 03 W1 / audit 4B).
 *
 * The single Tier 1 entry the executor uses. It runs the engine, applies the
 * conservative ConfidencePolicy, and returns a RoutedDecision. When the engine
 * is inactive or returns no verdict, the action is "defer", so the executor
 * falls through to its existing planner/fallback with behavior unchanged.
 *
 * A provider that names a tool outside the supplied candidates is rejected here
 * (the policy's validTool guard), so an invented tool can never be executed.
 */

export interface DecisionRouterOptions {
    engine: DecisionEngine;
    policy?: ConfidencePolicy;
}

export class DecisionRouter {
    private readonly engine: DecisionEngine;
    private readonly policy: ConfidencePolicy;

    constructor(opts: DecisionRouterOptions) {
        this.engine = opts.engine;
        this.policy = opts.policy ?? new ConfidencePolicy();
    }

    /** True when the underlying engine can produce a decision now. */
    isActive(): boolean {
        return this.engine.isActive();
    }

    async decide(
        utterance: string,
        candidates: DecisionToolView[],
        ctx: DecisionContext = {}
    ): Promise<RoutedDecision> {
        const result = await this.engine.decide(utterance, candidates, ctx);
        if (!result) {
            return { action: "defer", confidence: 0 };
        }
        const names = new Set(candidates.map((c) => c.name));
        return this.policy.apply(result, (name) => names.has(name));
    }
}
