/**
 * Decision layer contracts (Plan 03 / audit Phase 4A) — request side.
 *
 * The decision layer is Tier 1 in the understanding model:
 *   Tier 0 deterministic -> Tier 1 typed decision -> Tier 2 local LLM -> Tier 3 cloud LLM.
 * It is consulted only after the deterministic router misses, and it answers a
 * single typed question cheaply and conservatively before any LLM is involved.
 *
 * These types live in Shared and must not import from Core. A capability is
 * described here by DecisionToolView, a structural subset of Core's ToolSchema,
 * so the executor can pass its tool schemas in without Shared depending on Core.
 */

/** The kind of typed question posed to a decision provider. */
export type DecisionQuestionKind =
    /** Choose the single best capability from the candidates, or none. */
    | "choice"
    /** Answer a yes/no question about the utterance. */
    | "bool"
    /** Return a numeric score for a single proposition. */
    | "score";

/**
 * Minimal, handler-free view of a capability the decision layer may choose from.
 * Core's ToolSchema satisfies this shape structurally; Shared does not import it.
 */
export interface DecisionToolView {
    name: string;
    description: string;
    destructive: boolean;
    parameters?: Record<string, unknown>;
}

/** A single typed question handed to a decision provider. */
export interface DecisionRequest {
    /** The user utterance after normalization. */
    utterance: string;
    /** The kind of question being asked. */
    question: DecisionQuestionKind;
    /** Capabilities the provider may choose from (empty is allowed). */
    candidates: DecisionToolView[];
    /** Correlation IDs, carried through for the calibration log. */
    sessionId?: string;
    turnId?: string;
}
