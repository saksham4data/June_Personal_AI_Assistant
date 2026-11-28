import { SystemEventType } from "../Constants/EventTypes.js";

export interface IEvent {
    type: SystemEventType | string;
    payload: any;
    timestamp: number;
    sessionId?: string;
    turnId?: string;
    originId?: string;
}

export type EventCallback = (event: IEvent) => void | Promise<void>;
export type EventMiddleware = (event: IEvent, next: () => void) => void;

export interface IEventBus {
    publish(event: IEvent): void;
    subscribe(eventType: SystemEventType | string, callback: EventCallback, priority?: number): string;
    unsubscribe(subscriptionId: string): void;
    use?(middleware: EventMiddleware): void;
}
