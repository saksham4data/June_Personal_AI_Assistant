export interface IEvent {
    type: string;
    payload: any;
    timestamp: number;
    originId?: string;
}

export type EventCallback = (event: IEvent) => void | Promise<void>;

export interface IEventBus {
    publish(event: IEvent): void;
    subscribe(eventType: string, callback: EventCallback): string;
    unsubscribe(subscriptionId: string): void;
}
