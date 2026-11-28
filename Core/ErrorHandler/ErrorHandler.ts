import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import { TaskFailedEvent, SystemErrorEvent, SpeakResponseEvent } from "../../Shared/Models/Events/SystemEvents.js";
import { createLogger, Logger } from "../Logging/Logger.js";

/**
 * Centralized Error Handler.
 *
 * All failures in the system flow through this module instead of being
 * handled independently by each component. It subscribes to:
 * - TaskFailedEvent: a planned task could not complete.
 * - SystemErrorEvent: an unexpected error in any module.
 *
 * Responsibilities:
 * - Log errors consistently.
 * - Route user-facing error messages through the Speech layer.
 * - Provide a single place to add retry logic, alerting, or telemetry in the future.
 */
export class ErrorHandler {
    private errorLog: Array<{ timestamp: number; module: string; message: string }> = [];
    private maxLogSize = 500;
    private logger: Logger;

    constructor(private eventBus: IEventBus, logger?: Logger) {
        this.logger = logger ?? createLogger("ErrorHandler");
        this.initializeSubscriptions();
    }

    private initializeSubscriptions(): void {
        this.eventBus.subscribe(SystemEventTypes.TaskFailed, (event) => {
            const e = event as TaskFailedEvent;
            this.handleTaskFailure(e.payload);
        });

        this.eventBus.subscribe(SystemEventTypes.SystemError, (event) => {
            const e = event as SystemErrorEvent;
            this.handleSystemError(e.payload);
        });
    }

    private handleTaskFailure(payload: { taskId: string; intentName: string; reason: string }): void {
        const message = `Task "${payload.intentName}" failed: ${payload.reason}`;
        this.logger.error(message);

        this.appendLog("TaskManager", message);

        // Notify the user through TTS
        this.eventBus.publish(new SpeakResponseEvent({
            text: `I'm sorry, I couldn't complete that. ${payload.reason}`
        }));
    }

    private handleSystemError(payload: { module: string; message: string; error?: unknown }): void {
        const message = `[${payload.module}] ${payload.message}`;
        this.logger.error(message, payload.error);

        this.appendLog(payload.module, payload.message);
    }

    private appendLog(module: string, message: string): void {
        this.errorLog.push({ timestamp: Date.now(), module, message });
        if (this.errorLog.length > this.maxLogSize) {
            this.errorLog.shift();
        }
    }

    public getErrorLog(): ReadonlyArray<{ timestamp: number; module: string; message: string }> {
        return [...this.errorLog];
    }
}
