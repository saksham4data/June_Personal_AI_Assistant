/**
 * June AI - Structured Logging Subsystem
 *
 * Provides leveled logging, structured context metadata (sessionId, turnId, taskId),
 * and security redaction of API keys, tokens, and bearer credentials.
 */

export type LogLevel = "debug" | "info" | "warn" | "error";

export const LogLevelOrder: Record<LogLevel, number> = {
    debug: 0,
    info: 1,
    warn: 2,
    error: 3
};

export interface LogMetadata {
    module?: string;
    sessionId?: string;
    turnId?: string;
    taskId?: string;
    [key: string]: any;
}

export interface LogEntry {
    timestamp: number;
    level: LogLevel;
    module: string;
    message: string;
    sessionId?: string;
    turnId?: string;
    taskId?: string;
    metadata?: Record<string, any>;
}

export type LogSink = (entry: LogEntry) => void;

/**
 * Secret redaction patterns to prevent leaking sensitive API keys, tokens, and auth headers.
 */
const REDACTION_PATTERNS: Array<{ pattern: RegExp; replacement: string }> = [
    // URL query param keys: ?key=... or &key=... or api_key=...
    {
        pattern: /([?&](?:key|api_key|token|access_token)=)([^&\s"']+)/gi,
        replacement: "$1[REDACTED]"
    },
    // Google API key pattern (AIza...)
    {
        pattern: /AIza[0-9A-Za-z-_]{35}/g,
        replacement: "[REDACTED_API_KEY]"
    },
    // Bearer token pattern
    {
        pattern: /Bearer\s+([A-Za-z0-9\-._~+/]+=*)/gi,
        replacement: "Bearer [REDACTED]"
    },
    // Env-style or JSON-style key assignments (e.g. GEMINI_API_KEY=..., "apiKey": "...")
    {
        pattern: /(gemini[-_]?api[-_]?key|apiKey|api_key|secret|token|password)\s*[:=]\s*["']?([^"',\s]+)["']?/gi,
        replacement: "$1=[REDACTED]"
    }
];

export function redactSensitiveData(input: string): string {
    if (!input || typeof input !== "string") {
        return input;
    }
    let sanitized = input;
    for (const { pattern, replacement } of REDACTION_PATTERNS) {
        sanitized = sanitized.replace(pattern, replacement);
    }
    return sanitized;
}

/**
 * Default console output sink.
 */
function defaultConsoleSink(entry: LogEntry): void {
    const timeStr = new Date(entry.timestamp).toISOString();
    const levelStr = entry.level.toUpperCase().padEnd(5);
    const modStr = `[${entry.module}]`;

    const contextParts: string[] = [];
    if (entry.sessionId) contextParts.push(`session:${entry.sessionId.slice(0, 8)}`);
    if (entry.turnId) contextParts.push(`turn:${entry.turnId.slice(0, 8)}`);
    if (entry.taskId) contextParts.push(`task:${entry.taskId.slice(0, 8)}`);

    const contextStr = contextParts.length > 0 ? ` (${contextParts.join(" ")})` : "";
    const formatted = `[${timeStr}] [${levelStr}] ${modStr}${contextStr} ${entry.message}`;

    switch (entry.level) {
        case "error":
            console.error(formatted);
            break;
        case "warn":
            console.warn(formatted);
            break;
        case "info":
        case "debug":
        default:
            console.log(formatted);
            break;
    }
}

export class Logger {
    private minLevel: LogLevel = "info";
    private sink: LogSink = defaultConsoleSink;
    private defaultMeta: LogMetadata;

    constructor(defaultMeta: LogMetadata = {}) {
        this.defaultMeta = { ...defaultMeta };
    }

    public setLevel(level: LogLevel): void {
        this.minLevel = level;
    }

    public getLevel(): LogLevel {
        return this.minLevel;
    }

    public setSink(sink: LogSink): void {
        this.sink = sink;
    }

    public resetSink(): void {
        this.sink = defaultConsoleSink;
    }

    public child(meta: LogMetadata): Logger {
        const childLogger = new Logger({
            ...this.defaultMeta,
            ...meta
        });
        childLogger.minLevel = this.minLevel;
        childLogger.sink = this.sink;
        return childLogger;
    }

    public log(level: LogLevel, message: string, meta?: LogMetadata): void {
        if (LogLevelOrder[level] < LogLevelOrder[this.minLevel]) {
            return;
        }

        const mergedMeta: LogMetadata = {
            ...this.defaultMeta,
            ...meta
        };

        const moduleName = mergedMeta.module ?? "Core";
        const sanitizedMessage = redactSensitiveData(message);

        const entry: LogEntry = {
            timestamp: Date.now(),
            level,
            module: moduleName,
            message: sanitizedMessage,
            sessionId: mergedMeta.sessionId,
            turnId: mergedMeta.turnId,
            taskId: mergedMeta.taskId,
            metadata: mergedMeta
        };

        this.sink(entry);
    }

    public debug(message: string, meta?: LogMetadata): void {
        this.log("debug", message, meta);
    }

    public info(message: string, meta?: LogMetadata): void {
        this.log("info", message, meta);
    }

    public warn(message: string, errorOrMeta?: unknown): void {
        let meta: LogMetadata | undefined;
        let finalMessage = message;
        if (errorOrMeta !== undefined) {
            if (errorOrMeta instanceof Error) {
                finalMessage = `${message} ${errorOrMeta.message}`;
                meta = { metadata: { error: errorOrMeta.message, stack: errorOrMeta.stack } };
            } else if (typeof errorOrMeta === "object" && errorOrMeta !== null) {
                meta = errorOrMeta as LogMetadata;
            } else {
                finalMessage = `${message} ${String(errorOrMeta)}`;
            }
        }
        this.log("warn", finalMessage, meta);
    }

    public error(message: string, errorOrMeta?: unknown): void {
        let meta: LogMetadata | undefined;
        let finalMessage = message;
        if (errorOrMeta !== undefined) {
            if (errorOrMeta instanceof Error) {
                finalMessage = `${message} ${errorOrMeta.stack ?? errorOrMeta.message}`;
                meta = { metadata: { error: errorOrMeta.message, stack: errorOrMeta.stack } };
            } else if (typeof errorOrMeta === "object" && errorOrMeta !== null) {
                meta = errorOrMeta as LogMetadata;
            } else {
                finalMessage = `${message} ${String(errorOrMeta)}`;
            }
        }
        this.log("error", finalMessage, meta);
    }
}

/**
 * Root logger instance.
 */
export const logger = new Logger({ module: "Core" });

/**
 * Factory helper for creating module-scoped child loggers.
 */
export function createLogger(module: string, meta?: LogMetadata): Logger {
    return logger.child({ module, ...meta });
}
