import { IDecisionProvider } from "../../Shared/Interfaces/IDecisionProvider.js";
import {
    DecisionRequest,
    DecisionToolView,
} from "../../Shared/Models/Decision/DecisionRequest.js";
import { DecisionResult } from "../../Shared/Models/Decision/DecisionResult.js";

/**
 * LocalDecisionProvider (Plan 03 W2 / audit 4C).
 *
 * A modest, fully local heuristic: it scores each candidate tool by keyword
 * overlap between the utterance and the tool's name and description, then
 * decides conservatively. It is deliberately NOT a language model and does no
 * parameter extraction; it is a placeholder stronger than nothing, intended to
 * be superseded by the Tier 2 local model later.
 *
 * No network, no model file, no disk. isReady() is honestly constant true
 * because the provider has no external dependency to probe (contrast B12, where
 * a network-backed provider's isReady() lied). It executes only on a single
 * clear, unambiguous winner with no required parameters; otherwise it clarifies
 * or defers, so a weak guess never runs.
 */

export interface LocalDecisionProviderOptions {
    name?: string;
    /** Minimum keyword matches for a candidate to be considered at all. Default 1. */
    minMatches?: number;
}

const STOPWORDS = new Set([
    "the", "a", "an", "to", "for", "me", "my", "please", "on", "of", "could",
    "would", "you", "i", "up", "and", "with", "is", "it", "that", "this",
]);

interface Scored {
    candidate: DecisionToolView;
    matches: number;
}

export class LocalDecisionProvider implements IDecisionProvider {
    readonly name: string;
    private readonly minMatches: number;

    constructor(opts: LocalDecisionProviderOptions = {}) {
        this.name = opts.name ?? "local-heuristic";
        this.minMatches = Math.max(1, opts.minMatches ?? 1);
    }

    isReady(): boolean {
        return true;
    }

    async decide(req: DecisionRequest): Promise<DecisionResult> {
        const utteranceTokens = tokenize(req.utterance);
        if (utteranceTokens.size === 0 || req.candidates.length === 0) {
            return { verdict: "defer", confidence: 0, rationale: "no tokens or no candidates" };
        }

        const scored: Scored[] = req.candidates
            .map((candidate) => ({ candidate, matches: overlap(utteranceTokens, keywords(candidate)) }))
            .sort((a, b) => b.matches - a.matches);

        const best = scored[0];
        if (!best || best.matches < this.minMatches) {
            return { verdict: "defer", confidence: 0, rationale: "no candidate matched" };
        }

        const second = scored[1];
        const ambiguous = !!second && second.matches === best.matches;
        if (ambiguous && second) {
            return {
                verdict: "clarify",
                confidence: 0.5,
                clarifyText: `Did you mean ${label(best.candidate)} or ${label(second.candidate)}?`,
                rationale: `tie: ${best.candidate.name}=${best.matches}, ${second.candidate.name}=${second.matches}`,
            };
        }

        // Single clear winner. Only execute when no required parameters are needed,
        // since this heuristic does not extract parameters.
        const required = requiredParams(best.candidate);
        if (required.length > 0) {
            return {
                verdict: "clarify",
                confidence: 0.5,
                clarifyText: `What should I use to ${label(best.candidate)}?`,
                rationale: `winner ${best.candidate.name} needs params: ${required.join(", ")}`,
            };
        }

        return {
            verdict: "execute",
            confidence: 0.85,
            tool: best.candidate.name,
            parameters: {},
            rationale: `clear winner ${best.candidate.name} (${best.matches} matches)`,
        };
    }
}

function tokenize(text: string): Set<string> {
    const out = new Set<string>();
    for (const raw of text.toLowerCase().split(/[^a-z0-9]+/)) {
        if (raw && !STOPWORDS.has(raw)) {
            out.add(raw);
        }
    }
    return out;
}

/** Keyword set for a candidate: name parts (split on _ and camelCase) + description words. */
function keywords(candidate: DecisionToolView): Set<string> {
    const out = new Set<string>();
    const nameParts = candidate.name
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .toLowerCase()
        .split(/[^a-z0-9]+/);
    for (const p of nameParts) {
        if (p && !STOPWORDS.has(p)) out.add(p);
    }
    for (const w of candidate.description.toLowerCase().split(/[^a-z0-9]+/)) {
        if (w && !STOPWORDS.has(w)) out.add(w);
    }
    return out;
}

function overlap(utterance: Set<string>, kw: Set<string>): number {
    let n = 0;
    for (const k of kw) {
        if (utterance.has(k)) n++;
    }
    return n;
}

function requiredParams(candidate: DecisionToolView): string[] {
    const params = candidate.parameters;
    if (params && typeof params === "object") {
        const req = (params as Record<string, unknown>).required;
        if (Array.isArray(req)) {
            return req.filter((x): x is string => typeof x === "string");
        }
    }
    return [];
}

function label(candidate: DecisionToolView): string {
    return candidate.name.replace(/[_-]+/g, " ");
}
