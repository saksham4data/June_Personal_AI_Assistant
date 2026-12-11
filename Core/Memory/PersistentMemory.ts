import { IMemoryStore } from "../../Shared/Interfaces/IMemoryStore.js";
import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { ILifecycle } from "../../Shared/Interfaces/ILifecycle.js";
import { MemoryStoredEvent, SystemErrorEvent } from "../../Shared/Models/Events/SystemEvents.js";
import { createLogger, Logger } from "../Logging/Logger.js";
import * as fs from "fs";
import * as path from "path";

/** On-disk schema version. Bump when the stored shape changes; migrate() upgrades older files. */
const STORE_VERSION = 1;

interface StoreEnvelope {
    version: number;
    data: Record<string, unknown>;
}

/**
 * Persistent Memory Store (crash-safe, audit 7A / B10).
 *
 * Writes are atomic: a temp file is written fully then renamed over the live
 * file, so a crash mid-write can never leave a half-written store. The previous
 * good file is kept as `store.json.bak`; if the live file is ever unreadable,
 * load falls back to the backup (and only then to empty), and a failed parse
 * never overwrites the backup. The file carries a `version` so the shape can be
 * migrated forward.
 */
export class PersistentMemory implements IMemoryStore, ILifecycle {
    private store: Map<string, any> = new Map();
    private storeFilePath: string;
    private tmpFilePath: string;
    private bakFilePath: string;
    private saveTimer: ReturnType<typeof setTimeout> | null = null;
    private readonly DEBOUNCE_MS = 500;
    private logger: Logger;

    constructor(private eventBus: IEventBus, dataDir: string = "Data", logger?: Logger) {
        this.logger = logger ?? createLogger("PersistentMemory");
        this.storeFilePath = path.join(process.cwd(), dataDir, "store.json");
        this.tmpFilePath = this.storeFilePath + ".tmp";
        this.bakFilePath = this.storeFilePath + ".bak";
        this.loadFromDisk();
    }

    /** Parse a file into a data map, applying migration. Returns null if missing or unreadable. */
    private tryLoad(file: string): Map<string, any> | null {
        if (!fs.existsSync(file)) return null;
        try {
            const parsed = JSON.parse(fs.readFileSync(file, "utf-8"));
            return new Map(Object.entries(this.migrate(parsed)));
        } catch {
            return null;
        }
    }

    /** Upgrade any supported on-disk shape to the current data map. */
    private migrate(parsed: any): Record<string, unknown> {
        // Current envelope: { version, data }.
        if (parsed && typeof parsed === "object" && typeof parsed.version === "number" && parsed.data) {
            // Future version upgrades slot in here; v1 is the only shape today.
            return parsed.data as Record<string, unknown>;
        }
        // Legacy (pre-7A): the file was a bare key/value object.
        return (parsed ?? {}) as Record<string, unknown>;
    }

    private loadFromDisk(): void {
        const dir = path.dirname(this.storeFilePath);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

        const live = this.tryLoad(this.storeFilePath);
        if (live) {
            this.store = live;
            return;
        }

        // Live file missing or corrupt. Recover from the last-good backup if we can;
        // never flush here, so a bad parse cannot overwrite that backup.
        const backup = this.tryLoad(this.bakFilePath);
        if (backup) {
            this.store = backup;
            this.emitError("live store unreadable; recovered from backup");
            return;
        }

        this.store = new Map();
        if (fs.existsSync(this.storeFilePath)) {
            this.emitError("live store and backup both unreadable; starting empty");
        }
    }

    private emitError(message: string): void {
        this.logger.error(message);
        this.eventBus.publish(new SystemErrorEvent({ module: "PersistentMemory", message }));
    }

    private scheduleSave(): void {
        if (this.saveTimer) clearTimeout(this.saveTimer);
        this.saveTimer = setTimeout(() => {
            this.flushToDisk();
            this.saveTimer = null;
        }, this.DEBOUNCE_MS);
    }

    private flushToDisk(): void {
        try {
            // Preserve the current good file as the backup before overwriting it.
            // If the current file is itself corrupt, leave the older good backup intact.
            if (fs.existsSync(this.storeFilePath) && this.tryLoad(this.storeFilePath)) {
                fs.copyFileSync(this.storeFilePath, this.bakFilePath);
            }
            const envelope: StoreEnvelope = { version: STORE_VERSION, data: Object.fromEntries(this.store) };
            fs.writeFileSync(this.tmpFilePath, JSON.stringify(envelope, null, 2));
            fs.renameSync(this.tmpFilePath, this.storeFilePath); // atomic replace
        } catch (error) {
            this.emitError("error writing store");
            this.logger.error("store write detail:", error);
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

    public async shutdown(): Promise<void> {
        if (this.saveTimer) {
            clearTimeout(this.saveTimer);
            this.saveTimer = null;
        }
        this.flushToDisk();
    }
}
