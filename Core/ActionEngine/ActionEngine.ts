import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import { ActionRequestedEvent, ActionCompletedEvent, SpeakResponseEvent } from "../../Shared/Models/Events/SystemEvents.js";
import { IAction } from "../../Shared/Interfaces/IPlugin.js";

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
    constructor(private eventBus: IEventBus) {}

    public requestAction(action: IAction, taskId: string): void {
        // Handle internal actions that don't need the Platform Adapter
        if (action.actionName === "SpeakAction") {
            console.log(`[ActionEngine] Executing SpeakAction (TaskId: ${taskId})`);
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

            this.eventBus.publish(new SpeakResponseEvent({ text }));
            // Immediately mark as complete so TaskManager can proceed
            this.eventBus.publish(new ActionCompletedEvent({ taskId, success: true }));
            return;
        }

        // All other actions go to the Platform Adapter
        console.log(`[ActionEngine] Translating ${action.actionName} into OS Request (TaskId: ${taskId})`);

        this.eventBus.publish(new ActionRequestedEvent({
            actionName: action.actionName,
            parameters: action.parameters,
            taskId: taskId
        }));
    }
}
