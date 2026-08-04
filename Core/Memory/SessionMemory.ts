import { IMemoryStore } from "../../Shared/Interfaces/IMemoryStore.js";
import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { MemoryStoredEvent } from "../../Shared/Models/Events/SystemEvents.js";

export class SessionMemory implements IMemoryStore {
    private store: Map<string, any> = new Map();

    constructor(private eventBus: IEventBus) {}

    public get<T>(key: string): T | undefined {
        return this.store.get(key) as T;
    }

    public set<T>(key: string, value: T): void {
        this.store.set(key, value);
        this.eventBus.publish(new MemoryStoredEvent({ storeType: "Session", key, value }));
    }

    public delete(key: string): void {
        this.store.delete(key);
    }

    public clear(): void {
        this.store.clear();
    }
}
