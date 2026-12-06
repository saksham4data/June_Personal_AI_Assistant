import { ILLMProvider } from "../../Shared/Interfaces/ILLMProvider.js";
import { PlanInput, PlannedStep, Planner } from "../../Core/Executor/Executor.js";
import { createLogger, Logger } from "../../Core/Logging/Logger.js";

/**
 * LlmToolPlanner (Plan 04 W3) — the understanding layer for action.
 *
 * Implements the executor's Planner interface using any ILLMProvider, so the
 * local model (Tier 2) is used now and Gemini (Tier 3) can drop in later with no
 * executor change. Given the utterance and the real tool catalog, it asks the
 * model for one tool call as constrained JSON, then validates the chosen tool
 * against the catalog so an invented tool is never executed.
 *
 * It is deliberately single-shot: it proposes one tool call per turn (control
 * commands are one action). Multi-step orchestration is out of scope here.
 * It never throws into the executor — any failure returns null (no step), and
 * the executor then falls back.
 */

interface ToolCallJson {
    tool?: string | null;
    parameters?: Record<string, unknown>;
}

const DECISION_SCHEMA = {
    type: "object",
    properties: {
        tool: { type: ["string", "null"], description: "The tool to call, or null if none fits." },
        parameters: { type: "object", description: "Arguments for the tool." },
    },
    required: ["tool"],
};

export interface LlmToolPlannerOptions {
    logger?: Logger;
    /**
     * Optional readiness hook (e.g. a health probe) awaited when the provider is
     * not yet ready. Returns true if it became ready. Lets a local provider probe
     * lazily without putting provider-specific methods on ILLMProvider.
     */
    ensureReady?: () => Promise<boolean>;
}

export class LlmToolPlanner implements Planner {
    private readonly provider: ILLMProvider;
    private readonly log: Logger;
    private readonly ensureReady?: () => Promise<boolean>;

    constructor(provider: ILLMProvider, options: LlmToolPlannerOptions = {}) {
        this.provider = provider;
        this.log = options.logger ?? createLogger("LlmToolPlanner");
        this.ensureReady = options.ensureReady;
    }

    async plan(input: PlanInput): Promise<PlannedStep | null> {
        // Single-shot: one tool call per turn. If a step already ran, we are done.
        if (input.history.length > 0) {
            return null;
        }

        if (!this.provider.isReady()) {
            if (!this.ensureReady) return null;
            const ready = await this.ensureReady();
            if (!ready) return null;
        }

        const toolNames = new Set(input.tools.map((t) => t.name));
        const catalog = input.tools
            .map((t) => `- ${t.name}: ${t.description} params=${JSON.stringify(t.parameters)}${t.destructive ? " [destructive]" : ""}`)
            .join("\n");

        const system =
            "You convert a user request into exactly one tool call for a Windows assistant. " +
            "Choose the single best tool from the catalog and fill its parameters from the request. " +
            "If no tool fits the request, return tool = null. Never invent a tool name.\n\nTOOLS:\n" +
            catalog;

        let decision: ToolCallJson;
        try {
            decision = await this.provider.generateStructuredDecision<ToolCallJson>(
                [
                    { role: "system", content: system },
                    { role: "user", content: input.utterance },
                ],
                DECISION_SCHEMA
            );
        } catch (err: any) {
            this.log.warn(`planner provider failed: ${err?.message ?? err}`, input.context);
            return null;
        }

        const tool = typeof decision.tool === "string" ? decision.tool.trim() : "";
        if (!tool || !toolNames.has(tool)) {
            if (tool) {
                this.log.warn(`planner proposed unknown tool "${tool}"; ignoring`, input.context);
            }
            return null;
        }

        const parameters =
            decision.parameters && typeof decision.parameters === "object" ? decision.parameters : {};
        return { tool, parameters };
    }
}
