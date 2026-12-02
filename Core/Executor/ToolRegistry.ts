/**
 * Tool contract + registry (Plan 02, W1).
 *
 * A Tool is the single unit of capability the executor can invoke. Both the
 * deterministic router and the (optional) LLM planner choose from the same
 * registry, so offline and online paths share one capability surface.
 *
 * Security: a Tool resolves its own safe operation internally. Tool parameters
 * are structured values, never raw shell strings (see ADR / AGENTS honesty rules).
 */

export interface ToolContext {
    sessionId?: string;
    turnId?: string;
}

export interface ToolResult {
    success: boolean;
    /** Human-facing summary, suitable to speak back to the user. */
    message?: string;
    /** Structured data fed back to a planner for the next step. */
    data?: unknown;
    error?: string;
}

export interface Tool {
    name: string;
    description: string;
    /** JSON-schema-style parameter description (also handed to the planner). */
    parameters: Record<string, unknown>;
    /** Destructive/disruptive tools require confirmation before they run. */
    destructive: boolean;
    run(params: Record<string, unknown>, ctx: ToolContext): Promise<ToolResult>;
}

export interface ToolSchema {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
    destructive: boolean;
}

export class ToolRegistry {
    private readonly tools = new Map<string, Tool>();

    register(tool: Tool): void {
        if (this.tools.has(tool.name)) {
            throw new Error(`Tool already registered: ${tool.name}`);
        }
        this.tools.set(tool.name, tool);
    }

    get(name: string): Tool | undefined {
        return this.tools.get(name);
    }

    has(name: string): boolean {
        return this.tools.has(name);
    }

    list(): Tool[] {
        return [...this.tools.values()];
    }

    /** Schemas for the planner (no handlers). */
    schemas(): ToolSchema[] {
        return this.list().map((t) => ({
            name: t.name,
            description: t.description,
            parameters: t.parameters,
            destructive: t.destructive,
        }));
    }
}
