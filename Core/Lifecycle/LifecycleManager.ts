import { ILifecycle } from "../../Shared/Interfaces/ILifecycle.js";
import { createLogger, Logger } from "../Logging/Logger.js";

export enum LifecycleStage {
    INFRASTRUCTURE = 100, // e.g. EventBus (inits first, shuts down last)
    STORAGE = 80,         // e.g. PersistentMemory (flushes before bus teardown)
    WORKFLOW = 60,        // e.g. TaskManager, background timers
    PLATFORM = 40,        // e.g. WindowsAdapter, AndroidEventBridge
    IO = 20,              // e.g. TTS, STT, audio streams (inits last, shuts down first)
}

export interface LifecycleEntry {
    name: string;
    component: ILifecycle;
    priority: number;
}

/**
 * LifecycleManager handles ordered startup (initialize) and shutdown across the system.
 *
 * Startup order: DESCENDING priority (Infrastructure -> Storage -> Workflow -> Platform -> IO).
 * Shutdown order: ASCENDING priority (IO -> Platform -> Workflow -> Storage -> Infrastructure).
 *
 * Guaranteed cleanup: Even if an individual component fails or throws during shutdown,
 * remaining components are still invoked to prevent leaks of timers, handles, or unsaved memory.
 */
export class LifecycleManager implements ILifecycle {
    private entries: Map<string, LifecycleEntry> = new Map();
    private logger: Logger;
    private _isInitialized: boolean = false;
    private _isShutdown: boolean = false;

    constructor(logger?: Logger) {
        this.logger = logger ?? createLogger("LifecycleManager");
    }

    public register(name: string, component: ILifecycle, priority: number = LifecycleStage.WORKFLOW): void {
        this.entries.set(name, { name, component, priority });
        this.logger.debug(`Registered lifecycle component: "${name}" with priority ${priority}`);
    }

    public unregister(name: string): boolean {
        const removed = this.entries.delete(name);
        if (removed) {
            this.logger.debug(`Unregistered lifecycle component: "${name}"`);
        }
        return removed;
    }

    public getRegisteredCount(): number {
        return this.entries.size;
    }

    public getRegisteredNames(): string[] {
        return Array.from(this.entries.keys());
    }

    public get isInitialized(): boolean {
        return this._isInitialized;
    }

    public get isShutdown(): boolean {
        return this._isShutdown;
    }

    /**
     * Initializes all registered components in DESCENDING priority order.
     */
    public async initialize(): Promise<void> {
        if (this._isInitialized) {
            this.logger.warn("LifecycleManager initialize() called more than once; ignoring.");
            return;
        }

        this._isInitialized = true;
        const sorted = Array.from(this.entries.values()).sort((a, b) => b.priority - a.priority);

        this.logger.info(`Starting initialization of ${sorted.length} components.`);
        for (const entry of sorted) {
            if (typeof entry.component.initialize === "function") {
                try {
                    this.logger.debug(`Initializing "${entry.name}" (priority ${entry.priority})...`);
                    await entry.component.initialize();
                } catch (error) {
                    this.logger.error(`Error initializing component "${entry.name}":`, error);
                    throw error;
                }
            }
        }
        this.logger.info("All lifecycle components initialized successfully.");
    }

    /**
     * Shuts down all registered components in ASCENDING priority order.
     * Guaranteed to visit every component even if intermediate shutdowns throw.
     */
    public async shutdown(): Promise<void> {
        if (this._isShutdown) {
            this.logger.debug("LifecycleManager shutdown() already invoked; skipping.");
            return;
        }

        this._isShutdown = true;
        const sorted = Array.from(this.entries.values()).sort((a, b) => a.priority - b.priority);

        this.logger.info(`Starting ordered shutdown of ${sorted.length} components.`);
        const errors: Array<{ name: string; error: unknown }> = [];

        for (const entry of sorted) {
            if (typeof entry.component.shutdown === "function") {
                try {
                    this.logger.debug(`Shutting down "${entry.name}" (priority ${entry.priority})...`);
                    await entry.component.shutdown();
                } catch (error) {
                    this.logger.error(`Error during shutdown of "${entry.name}":`, error);
                    errors.push({ name: entry.name, error });
                }
            }
        }

        if (errors.length > 0) {
            this.logger.warn(`Shutdown completed with ${errors.length} error(s).`);
        } else {
            this.logger.info("Ordered shutdown completed cleanly.");
        }
    }
}
