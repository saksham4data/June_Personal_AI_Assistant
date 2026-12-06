/**
 * Decision layer contracts (Plan 03 / audit Phase 4A) — result side.
 *
 * A provider returns a verdict plus a confidence. The DecisionRouter (W1) maps
 * the verdict to one of three actions. The default ConfidencePolicy is
 * conservative: low confidence on "execute" is downgraded to "clarify" or
 * "defer" so June never acts on a weak guess.
 */

/** What the decision layer recommends the executor do with this turn. */
export type DecisionVerdict =
    /** Run the named tool with the given parameters (subject to confirmation for destructive tools). */
    | "execute"
    /** Ask the user a clarifying question; run nothing. */
    | "clarify"
    /** No confident local decision; hand the turn to the next tier (planner/fallback). */
    | "defer";

/** A decision provider's typed answer to a DecisionRequest. */
export interface DecisionResult {
    /** The recommended action. */
    verdict: DecisionVerdict;
    /** Provider confidence in `verdict`, in the closed range [0, 1]. */
    confidence: number;
    /** Chosen capability name; set only when verdict is "execute". */
    tool?: string;
    /** Parameters for the chosen capability; set only when verdict is "execute". */
    parameters?: Record<string, unknown>;
    /** Question to ask the user; set only when verdict is "clarify". */
    clarifyText?: string;
    /** Optional short reason, recorded in the calibration log, never spoken. */
    rationale?: string;
}
