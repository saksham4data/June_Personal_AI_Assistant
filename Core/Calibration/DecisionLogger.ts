import { appendFile, mkdir } from "fs/promises";
import { mkdirSync } from "fs";
import { join } from "path";
import { createLogger, Logger } from "../Logging/Logger.js";

/**
 * DecisionLogger — the data-collection track (DECISIONS.md ADR 27).
 *
 * Records one line per turn as JSONL: (utterance -> path -> decision/tools ->
 * outcome). This becomes June's task-specific dataset for a future local
 * fine-tune. It is deliberately dumb and safe:
 *  - append-only JSONL to a gitignored file,
 *  - fire-and-forget: a write failure is swallowed, never thrown into a turn,
 *  - disabled cleanly when no dataDir is configured.
 *
 * It never stores API keys or tokens; utterances are the training signal and
 * are expected to be user text, not secrets.
 */

export type DecisionPath = "deterministic" | "decision" | "llm" | "fallback";
export type DecisionOutcome = "success" | "failure" | "clarify" | "unknown";

export interface DecisionToolCall {
    name: string;
    parameters?: Record<string, unknown>;
}

export interface DecisionLogEntry {
    sessionId?: string;
    turnId?: string;
    utterance: string;
    path: DecisionPath;
    decision?: string;
    parameters?: Record<string, unknown>;
    toolCalls?: DecisionToolCall[];
    outcome: DecisionOutcome;
    /** Tier 1 confidence in [0, 1] for "decision"-path turns; input to calibration (W4). */
    confidence?: number;
    error?: string;
}

export interface DecisionLoggerOptions {
    dataDir?: string;
    enabled?: boolean;
    fileName?: string;
    logger?: Logger;
    now?: () => number;
}

export class DecisionLogger {
    private readonly enabled: boolean;
    private readonly filePath?: string;
    private readonly logger: Logger;
    private readonly now: () => number;
    /** In-flight fire-and-forget appends, so shutdown can wait for them (drain). */
    private readonly pending = new Set<Promise<unknown>>();

    constructor(options: DecisionLoggerOptions = {}) {
        this.logger = options.logger ?? createLogger("DecisionLogger");
        this.now = options.now ?? Date.now;

        const dataDir = options.dataDir;
        this.enabled = (options.enabled ?? true) && typeof dataDir === "string" && dataDir.length > 0;

        if (this.enabled && dataDir) {
            this.filePath = join(dataDir, options.fileName ?? "decision_log.jsonl");
            // Best-effort: ensure the directory exists so appends succeed.
            try {
                mkdirSync(dataDir, { recursive: true });
            } catch (err: any) {
                this.logger.warn(`decision log dir create failed: ${err?.message ?? err}`);
            }
        }
    }

    isEnabled(): boolean {
        return this.enabled;
    }

    getFilePath(): string | undefined {
        return this.filePath;
    }

    private serialize(entry: DecisionLogEntry): string {
        const record = { ts: new Date(this.now()).toISOString(), ...entry };
        return JSON.stringify(record) + "\n";
    }

    /**
     * Fire-and-forget append. Returns immediately; errors are logged, not thrown,
     * so decision logging can never break or block a user turn.
     */
    log(entry: DecisionLogEntry): void {
        if (!this.enabled || !this.filePath) {
            return;
        }
        const filePath = this.filePath;
        const task = appendFile(filePath, this.serialize(entry), "utf8").catch((err: any) => {
            this.logger.warn(`decision log write failed: ${err?.message ?? err}`);
        });
        this.pending.add(task);
        void task.finally(() => this.pending.delete(task));
    }

    /**
     * Await all in-flight fire-and-forget appends. Used on deterministic
     * shutdown so no decision-log line is lost on exit. Never throws.
     */
    async drain(): Promise<void> {
        await Promise.allSettled([...this.pending]);
    }

    /**
     * Await-able append for tests and deterministic shutdown. Still never throws.
     */
    async flush(entry: DecisionLogEntry): Promise<void> {
        if (!this.enabled || !this.filePath) {
            return;
        }
        try {
            await mkdir(join(this.filePath, ".."), { recursive: true });
            await appendFile(this.filePath, this.serialize(entry), "utf8");
        } catch (err: any) {
            this.logger.warn(`decision log write failed: ${err?.message ?? err}`);
        }
    }
}
