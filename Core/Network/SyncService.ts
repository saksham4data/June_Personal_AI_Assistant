import { IEventBus, IEvent } from "../../Shared/Interfaces/IEventBus.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";

/**
 * Cross-device Sync Service.
 *
 * Listens for syncable events on the local Event Bus and broadcasts them
 * to connected peers. Incoming network events are injected into the
 * local Event Bus. Uses originId to prevent infinite re-broadcast loops.
 */
export class SyncService {
    private syncableEvents = [
        SystemEventTypes.ContextUpdated,
        SystemEventTypes.PreferenceChanged
    ];

    constructor(
        private deviceId: string,
        private eventBus: IEventBus,
        private networkSendCallback: (event: IEvent) => void
    ) {
        this.initializeEgress();
    }

    private initializeEgress(): void {
        this.syncableEvents.forEach(eventType => {
            this.eventBus.subscribe(eventType, (event: IEvent) => {
                // Do not re-broadcast events that came from the network
                if (event.originId && event.originId !== this.deviceId) {
                    return;
                }
                
                const networkEvent = { ...event, originId: this.deviceId };
                console.log(`[SyncService - ${this.deviceId}] Broadcasting ${eventType} to network.`);
                this.networkSendCallback(networkEvent);
            });
        });
    }

    public receiveNetworkEvent(event: IEvent): void {
        console.log(`[SyncService - ${this.deviceId}] Received ${event.type} from network (Origin: ${event.originId}). Injecting into Event Bus.`);
        this.eventBus.publish(event);
    }
}
