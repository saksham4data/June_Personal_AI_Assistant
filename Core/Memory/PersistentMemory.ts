import { IMemoryStore } from "../../Shared/Interfaces/IMemoryStore.js";
import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { ILifecycle } from "../../Shared/Interfaces/ILifecycle.js";
import { MemoryStoredEvent } from "../../Shared/Models/Events/SystemEvents.js";
import { createLogger, Logger } from "../Logging/Logger.js";
import * as fs from "fs";
import * as path from "path";

/**
 * Persistent Memory Store.
 *
 * Writes key-value pairs to disk as JSON. Uses debounced async writes
 * to avoid blocking the event loop on every set() call.
 *
 * Implements ILifecycle for graceful shutdown (flushes pending writes).
 */
export class PersistentMemory implements IMemoryStore, ILifecycle {
    private store: Map<string, any> = new Map();
    private storeFilePath: string;
    private saveTimer: ReturnType<typeof setTimeout> | null = null;
    private readonly DEBOUNCE_MS = 500;
    private logger: Logger;

    constructor(private eventBus: IEventBus, dataDir: string = "Data", logger?: Logger) {
        this.logger = logger ?? createLogger("PersistentMemory");
        this.storeFilePath = path.join(process.cwd(), dataDir, "store.json");
        this.loadFromDisk();
    }

    private loadFromDisk(): void {
        const dir = path.dirname(this.storeFilePath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }

        if (fs.existsSync(this.storeFilePath)) {
            try {
                const data = fs.readFileSync(this.storeFilePath, 'utf-8');
                const parsed = JSON.parse(data) as Record<string, unknown>;
                this.store = new Map(Object.entries(parsed));
            } catch (error) {
                this.logger.error("Error reading store:", error);
            }
        }
    }

    /**
     * Debounced save — schedules a disk write after DEBOUNCE_MS.
     * Multiple rapid set() calls will only trigger one write.
     */
    private scheduleSave(): void {
        if (this.saveTimer) {
            clearTimeout(this.saveTimer);
        }
        this.saveTimer = setTimeout(() => {
            this.flushToDisk();
            this.saveTimer = null;
        }, this.DEBOUNCE_MS);
    }

    private flushToDisk(): void {
        try {
            const obj = Object.fromEntries(this.store);
            fs.writeFileSync(this.storeFilePath, JSON.stringify(obj, null, 2));
        } catch (error) {
            this.logger.error("Error writing store:", error);
        }
    }

    public get<T>(key: string): T | undefined {
        return this.store.get(key) as T;
    }

    public set<T>(key: string, value: T): void {
        this.store.set(key, value);
        this.scheduleSave();
        this.eventBus.publish(new MemoryStoredEvent({ storeType: "Persistent", key, value }));
    }

    public delete(key: string): void {
        this.store.delete(key);
        this.scheduleSave();
    }

    public clear(): void {
        this.store.clear();
        this.scheduleSave();
    }

    /**
     * Flush any pending writes and clean up timers.
     */
    public async shutdown(): Promise<void> {
        if (this.saveTimer) {
            clearTimeout(this.saveTimer);
            this.saveTimer = null;
        }
        this.flushToDisk();
    }
}
