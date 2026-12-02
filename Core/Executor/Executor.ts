import { Tool, ToolContext, ToolRegistry, ToolResult, ToolSchema } from "./ToolRegistry.js";
import { DecisionLogger, DecisionOutcome, DecisionPath } from "../Calibration/DecisionLogger.js";
import { createLogger, Logger } from "../Logging/Logger.js";

/**
 * Hybrid tool-calling executor (Plan 02, W2) — the keystone.
 *
 * Order per turn:
 *   1. Deterministic router: known phrasing -> one tool call. Works offline.
 *   2. LLM planner (optional, Tier-1): for novel / multi-step requests. Loops,
 *      feeding each tool result back, up to a max-step cap.
 *   3. Honest fallback: no match and no planner -> say so. Never silent, never
 *      a guessed action.
 *
 * Destructive tools never auto-run: a ConfirmationGate must approve them, and
 * with no gate they are refused (safe default). Every turn is logged for the
 * data-collection track (ADR 27). The executor returns a result; speaking it
 * and publishing events is the caller's job (wired in W4), keeping this unit
 * pure and testable.
 */

export interface PlannedStep {
    tool: string;
    parameters?: Record<string, unknown>;
}

export interface PlanInput {
    utterance: string;
    tools: ToolSchema[];
    history: Array<{ tool: string; result: ToolResult }>;
    context: ToolContext;
}

export interface Planner {
    /** Next step, or null when the task is complete. */
    plan(input: PlanInput): Promise<PlannedStep | null>;
}

export interface DeterministicRouter {
    /** A single step for a recognized phrasing, or null for no match. */
    route(utterance: string, ctx: ToolContext): PlannedStep | null;
}

export interface ConfirmationGate {
    confirm(tool: Tool, params: Record<string, unknown>, ctx: ToolContext): Promise<boolean>;
}

export interface ExecutorOptions {
    registry: ToolRegistry;
    router?: DeterministicRouter;
    planner?: Planner;
    confirm?: ConfirmationGate;
    logger?: DecisionLogger;
    moduleLogger?: Logger;
    maxSteps?: number;
    offlineFallbackText?: string;
}

export interface ExecutorResult {
    path: DecisionPath;
    success: boolean;
    spokenText: string;
    toolCalls: Array<{ name: string; success: boolean }>;
    outcome: DecisionOutcome;
}

const DEFAULT_MAX_STEPS = 5;

export class Executor {
    private readonly registry: ToolRegistry;
    private readonly router?: DeterministicRouter;
    private readonly planner?: Planner;
    private readonly confirm?: ConfirmationGate;
    private readonly decisionLog?: DecisionLogger;
    private readonly log: Logger;
    private readonly maxSteps: number;
    private readonly fallbackText: string;

    constructor(opts: ExecutorOptions) {
        this.registry = opts.registry;
        this.router = opts.router;
        this.planner = opts.planner;
        this.confirm = opts.confirm;
        this.decisionLog = opts.logger;
        this.log = opts.moduleLogger ?? createLogger("Executor");
        this.maxSteps = opts.maxSteps ?? DEFAULT_MAX_STEPS;
        this.fallbackText = opts.offlineFallbackText ?? "I can't do that yet.";
    }

    /** True if the deterministic router recognizes this utterance as a local command. */
    handlesDeterministically(utterance: string, context: ToolContext = {}): boolean {
        return !!(this.router && this.router.route(utterance, context));
    }

    async execute(utterance: string, context: ToolContext = {}): Promise<ExecutorResult> {
        const toolCalls: Array<{ name: string; success: boolean }> = [];

        // 1. Deterministic path
        const detStep = this.router ? this.router.route(utterance, context) : null;
        if (detStep) {
            const result = await this.runStep(detStep, context, toolCalls);
            return this.finish("deterministic", utterance, toolCalls, result, context);
        }

        // 2. Planner path (hybrid)
        if (this.planner) {
            const history: Array<{ tool: string; result: ToolResult }> = [];
            let last: ToolResult | undefined;
            for (let i = 0; i < this.maxSteps; i++) {
                let step: PlannedStep | null;
                try {
                    step = await this.planner.plan({
                        utterance,
                        tools: this.registry.schemas(),
                        history,
                        context,
                    });
                } catch (err: any) {
                    this.log.warn(`planner failed: ${err?.message ?? err}`, context);
                    break;
                }
                if (!step) break;
                const result = await this.runStep(step, context, toolCalls);
                history.push({ tool: step.tool, result });
                last = result;
                if (!result.success) break; // stop the chain on first failure
            }
            if (toolCalls.length > 0 && last) {
                return this.finish("llm", utterance, toolCalls, last, context);
            }
            return this.fallback(utterance, context, "planner produced no actionable step");
        }

        // 3. No deterministic match, no planner
        return this.fallback(utterance, context);
    }

    private async runStep(
        step: PlannedStep,
        context: ToolContext,
        toolCalls: Array<{ name: string; success: boolean }>
    ): Promise<ToolResult> {
        const tool = this.registry.get(step.tool);
        if (!tool) {
            toolCalls.push({ name: step.tool, success: false });
            return { success: false, error: `unknown tool: ${step.tool}`, message: `I don't have a tool called ${step.tool}.` };
        }

        const params = step.parameters ?? {};

        if (tool.destructive) {
            const approved = this.confirm ? await this.confirm.confirm(tool, params, context) : false;
            if (!approved) {
                toolCalls.push({ name: tool.name, success: false });
                return { success: false, error: "not_confirmed", message: `Okay, I won't do that.` };
            }
        }

        let result: ToolResult;
        try {
            result = await tool.run(params, context);
        } catch (err: any) {
            result = { success: false, error: err?.message ?? String(err), message: `Something went wrong running ${tool.name}.` };
        }
        toolCalls.push({ name: tool.name, success: result.success });
        return result;
    }

    private finish(
        path: DecisionPath,
        utterance: string,
        toolCalls: Array<{ name: string; success: boolean }>,
        last: ToolResult,
        context: ToolContext
    ): ExecutorResult {
        const success = last.success;
        const outcome: DecisionOutcome = success ? "success" : "failure";
        const spokenText = last.message ?? (success ? "Done." : "I couldn't complete that.");

        this.decisionLog?.log({
            sessionId: context.sessionId,
            turnId: context.turnId,
            utterance,
            path,
            decision: toolCalls.map((t) => t.name).join(","),
            toolCalls: toolCalls.map((t) => ({ name: t.name })),
            outcome,
            error: last.error,
        });

        return { path, success, spokenText, toolCalls, outcome };
    }

    private fallback(utterance: string, context: ToolContext, reason?: string): ExecutorResult {
        this.decisionLog?.log({
            sessionId: context.sessionId,
            turnId: context.turnId,
            utterance,
            path: "fallback",
            outcome: "unknown",
            error: reason,
        });
        return { path: "fallback", success: false, spokenText: this.fallbackText, toolCalls: [], outcome: "unknown" };
    }
}
