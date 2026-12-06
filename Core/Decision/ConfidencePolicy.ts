import { DecisionResult, DecisionVerdict } from "../../Shared/Models/Decision/DecisionResult.js";

/**
 * ConfidencePolicy (Plan 03 W1 / audit 4B).
 *
 * Maps a provider's DecisionResult to a concrete routed action, conservatively.
 * The policy never upgrades toward execution: it executes only when the provider
 * explicitly says "execute", names a known tool, and clears the execute
 * threshold; otherwise it prefers to clarify (when there is a question worth
 * asking) and finally defers to the next tier.
 *
 * Thresholds are named constants, not magic numbers. They are starting points,
 * not measured truth: the calibration harness (W4) reports empirical accuracy
 * per confidence band so these can be set from data later.
 */

export interface RoutedDecision {
    /** What the executor should do with this turn. */
    action: DecisionVerdict;
    /** Chosen tool; present only when action is "execute". */
    tool?: string;
    /** Parameters for the chosen tool; present only when action is "execute". */
    parameters?: Record<string, unknown>;
    /** Question to speak; present only when action is "clarify". */
    clarifyText?: string;
    /** Clamped provider confidence in [0, 1]. */
    confidence: number;
    /** Provider reason, carried through for the calibration log; never spoken. */
    rationale?: string;
}

/** Minimum confidence to execute an "execute" verdict. TODO-measure (W4). */
export const EXECUTE_MIN_CONFIDENCE = 0.75;
/** Minimum confidence for a clarify to be worth asking. TODO-measure (W4). */
export const CLARIFY_MIN_CONFIDENCE = 0.4;

export interface ConfidencePolicyOptions {
    executeMin?: number;
    clarifyMin?: number;
}

export class ConfidencePolicy {
    private readonly executeMin: number;
    private readonly clarifyMin: number;

    constructor(opts: ConfidencePolicyOptions = {}) {
        this.executeMin = clamp01(opts.executeMin ?? EXECUTE_MIN_CONFIDENCE);
        this.clarifyMin = clamp01(opts.clarifyMin ?? CLARIFY_MIN_CONFIDENCE);
    }

    /**
     * Apply the conservative mapping.
     * @param result   the provider's verdict.
     * @param validTool optional guard; when given, a tool the provider names that
     *                  fails this check is never executed (rejects invented tools).
     */
    apply(result: DecisionResult, validTool?: (name: string) => boolean): RoutedDecision {
        const confidence = clamp01(result.confidence);
        const base = { confidence, rationale: result.rationale };

        const toolOk = !!result.tool && (validTool ? validTool(result.tool) : true);

        if (result.verdict === "execute" && toolOk && confidence >= this.executeMin) {
            return {
                action: "execute",
                tool: result.tool,
                parameters: result.parameters ?? {},
                ...base,
            };
        }

        // Not confidently executable: downgrade to clarify when there is a real
        // question and enough confidence to be worth asking; otherwise defer.
        const hasClarify =
            typeof result.clarifyText === "string" && result.clarifyText.trim().length > 0;
        if (hasClarify && confidence >= this.clarifyMin) {
            return { action: "clarify", clarifyText: result.clarifyText, ...base };
        }

        return { action: "defer", ...base };
    }
}

function clamp01(n: number): number {
    if (!Number.isFinite(n)) return 0;
    if (n < 0) return 0;
    if (n > 1) return 1;
    return n;
}
