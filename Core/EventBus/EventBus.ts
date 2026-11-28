import { IEventBus, IEvent, EventCallback } from "../../Shared/Interfaces/IEventBus.js";
import { ILifecycle } from "../../Shared/Interfaces/ILifecycle.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import { SystemErrorEvent } from "../../Shared/Models/Events/SystemEvents.js";
import * as crypto from "crypto";

import { createLogger, Logger } from "../Logging/Logger.js";

/**
 * Middleware function signature.
 * Receives an event and a `next` callback. Call `next()` to continue
 * the middleware chain, or skip it to swallow the event.
 */
export type EventMiddleware = (event: IEvent, next: () => void) => void;

/**
 * Production-grade Event Bus.
 *
 * Design notes (per architectural mandate):
 * - Middleware pipeline: pre-publish hooks for logging, validation, transformation.
 * - Priority slots: subscribers can declare priority (lower = earlier execution).
 * - Async-ready: the architecture supports async subscribers via fire-and-forget.
 * - Distributed: originId on events prevents re-broadcast loops (used by SyncService).
 * - Lifecycle: supports graceful shutdown via ILifecycle.
 */
export class EventBus implements IEventBus, ILifecycle {
    private subscribers: Map<string, Map<string, { callback: EventCallback; priority: number }>> = new Map();
    private middleware: EventMiddleware[] = [];
    private eventLog: Array<{ type: string; timestamp: number }> = [];
    private maxLogSize = 1000;
    private active = true;
    private logger: Logger = createLogger("EventBus");

    /**
     * Register a middleware function that runs before every publish.
     * Middleware is executed in registration order.
     */
    public use(mw: EventMiddleware): void {
        this.middleware.push(mw);
    }

    /**
     * Publish an event through the middleware pipeline and then to all subscribers.
     */
    public publish(event: IEvent): void {
        if (!this.active) return;

        // Run middleware chain
        let index = 0;
        const runNext = (): void => {
            if (index < this.middleware.length) {
                const mw = this.middleware[index]!;
                index++;
                mw(event, runNext);
            } else {
                this.dispatch(event);
            }
        };
        runNext();
    }

    private dispatch(event: IEvent): void {
        // Append to internal event log (ring buffer)
        this.eventLog.push({ type: event.type, timestamp: event.timestamp });
        if (this.eventLog.length > this.maxLogSize) {
            this.eventLog.shift();
        }

        const topicSubscribers = this.subscribers.get(event.type);
        if (!topicSubscribers) return;

        // Sort by priority (lower number = higher priority = runs first)
        const sorted = [...topicSubscribers.entries()].sort(
            ([, a], [, b]) => a.priority - b.priority
        );

        for (const [, { callback }] of sorted) {
            try {
                const result = (callback as (e: IEvent) => unknown)(event);
                if (result && typeof (result as Promise<unknown>).then === "function") {
                    (result as Promise<unknown>).catch((asyncError) => {
                        this.handleSubscriberError(event, asyncError);
                    });
                }
            } catch (error) {
                this.handleSubscriberError(event, error);
            }
        }
    }

    private handleSubscriberError(event: IEvent, error: unknown): void {
        const errorDetails = error instanceof Error ? error.stack ?? error.message : String(error);
        this.logger.error(`Error in subscriber for "${event.type}": ${errorDetails}`, {
            sessionId: event.sessionId,
            turnId: event.turnId
        });
        if (event.type !== SystemEventTypes.SystemError && this.active) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            this.publish(new SystemErrorEvent({
                module: "EventBus",
                message: `Subscriber error for event ${event.type}: ${errorMessage}`,
                error
            }));
        }
    }

    /**
     * Subscribe to an event type. Optionally specify a priority (default: 100).
     * Lower priority numbers execute first.
     */
    public subscribe(eventType: string, callback: EventCallback, priority: number = 100): string {
        const subscriptionId = crypto.randomUUID();

        if (!this.subscribers.has(eventType)) {
            this.subscribers.set(eventType, new Map());
        }

        this.subscribers.get(eventType)!.set(subscriptionId, { callback, priority });
        return subscriptionId;
    }

    public unsubscribe(subscriptionId: string): void {
        for (const topicSubscribers of this.subscribers.values()) {
            if (topicSubscribers.has(subscriptionId)) {
                topicSubscribers.delete(subscriptionId);
                return;
            }
        }
    }

    /**
     * Returns a snapshot of recent events for debugging/observability.
     */
    public getEventLog(): ReadonlyArray<{ type: string; timestamp: number }> {
        return [...this.eventLog];
    }

    /**
     * Returns the count of active subscriptions across all event types.
     */
    public getSubscriptionCount(): number {
        let count = 0;
        for (const topic of this.subscribers.values()) {
            count += topic.size;
        }
        return count;
    }

    public async shutdown(): Promise<void> {
        this.active = false;
        this.subscribers.clear();
        this.middleware.length = 0;
        this.eventLog.length = 0;
    }
}
