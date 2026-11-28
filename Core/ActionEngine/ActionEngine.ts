import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import {
    ActionRequestedEvent,
    ActionCompletedEvent,
    SpeakResponseEvent,
    EventOptions
} from "../../Shared/Models/Events/SystemEvents.js";
import { IAction } from "../../Shared/Interfaces/IPlugin.js";
import { createLogger, Logger } from "../Logging/Logger.js";

/**
 * Action Engine.
 *
 * Translates abstract IAction objects into either:
 * 1. An ActionRequestedEvent (routed to Platform Adapters for OS execution).
 * 2. A SpeakResponseEvent (for SpeakAction — internal, no OS needed).
 *
 * This is the ONLY module that bridges the planning layer and the execution layer.
 */
export class ActionEngine {
    private logger: Logger = createLogger("ActionEngine");

    constructor(private eventBus: IEventBus) {}

    public requestAction(action: IAction, taskId: string, context?: EventOptions): void {
        // Handle internal actions that don't need the Platform Adapter
        if (action.actionName === "SpeakAction") {
            this.logger.info(`Executing SpeakAction (TaskId: ${taskId})`, { ...context, taskId });
            const rawText = action.parameters["text"];
            let text: string;
            if (typeof rawText === "function") {
                text = String(rawText());
            } else if (typeof rawText === "string") {
                text = rawText.includes("{{CURRENT_TIME}}")
                    ? rawText.replace("{{CURRENT_TIME}}", new Date().toLocaleTimeString())
                    : rawText;
            } else {
                text = "I have nothing to say.";
            }

            this.eventBus.publish(new SpeakResponseEvent({ text }, context));
            // Immediately mark as complete so TaskManager can proceed
            this.eventBus.publish(new ActionCompletedEvent({ taskId, success: true }, context));
            return;
        }

        // All other actions go to the Platform Adapter
        this.logger.info(`Translating ${action.actionName} into OS Request (TaskId: ${taskId})`, { ...context, taskId });

        this.eventBus.publish(new ActionRequestedEvent({
            actionName: action.actionName,
            parameters: action.parameters,
            taskId: taskId
        }, context));
    }
}
