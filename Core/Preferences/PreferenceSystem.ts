import { PersistentMemory } from "../Memory/PersistentMemory.js";
import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { PreferenceChangedEvent } from "../../Shared/Models/Events/SystemEvents.js";

export class PreferenceSystem {
    private readonly PREF_PREFIX = "pref_";

    constructor(
        private persistentMemory: PersistentMemory,
        private eventBus: IEventBus
    ) {}

    public getPreference<T>(key: string, defaultValue?: T): T | undefined {
        const value = this.persistentMemory.get<T>(`${this.PREF_PREFIX}${key}`);
        return value !== undefined ? value : defaultValue;
    }

    public setPreference<T>(key: string, value: T): void {
        this.persistentMemory.set(`${this.PREF_PREFIX}${key}`, value);
        this.eventBus.publish(new PreferenceChangedEvent({ key, value }));
    }
}
