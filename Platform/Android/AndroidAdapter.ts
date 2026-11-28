import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import { ActionRequestedEvent, ActionCompletedEvent, EventOptions } from "../../Shared/Models/Events/SystemEvents.js";

export class AndroidAdapter {
    constructor(private eventBus: IEventBus) {
        this.initializeSubscriptions();
    }

    private initializeSubscriptions(): void {
        this.eventBus.subscribe(SystemEventTypes.ActionRequested, (event) => {
            const actionEvent = event as ActionRequestedEvent;
            this.handleAction(actionEvent.payload, {
                sessionId: actionEvent.sessionId,
                turnId: actionEvent.turnId
            });
        });
    }

    private handleAction(
        payload: { actionName: string; parameters: Record<string, any>; taskId: string },
        context?: EventOptions
    ): void {
        console.log(`[AndroidAdapter] Intercepted Action: ${payload.actionName}`);
        
        switch (payload.actionName) {
            case "OpenAppAction": {
                const pkg = payload.parameters["packageName"] as string ?? "com.android.settings";
                console.log(`[AndroidAdapter] Would launch package: ${pkg}`);
                this.publishCompletion(payload.taskId, true, undefined, context);
                break;
            }
            case "CloseAppAction": {
                const pkg = payload.parameters["packageName"] as string ?? payload.parameters["app"] as string ?? "unknown";
                console.log(`[AndroidAdapter] Would close package/app: ${pkg}`);
                this.publishCompletion(payload.taskId, true, undefined, context);
                break;
            }
            case "PlayMediaAction": {
                const pkg = payload.parameters["packageName"] as string | undefined;
                console.log(`[AndroidAdapter] Would play media${pkg ? ` on ${pkg}` : ""}`);
                this.publishCompletion(payload.taskId, true, undefined, context);
                break;
            }
            case "PauseMediaAction": {
                console.log(`[AndroidAdapter] Would pause media`);
                this.publishCompletion(payload.taskId, true, undefined, context);
                break;
            }
            case "NextTrackAction": {
                console.log(`[AndroidAdapter] Would skip to next track`);
                this.publishCompletion(payload.taskId, true, undefined, context);
                break;
            }
            case "PreviousTrackAction": {
                console.log(`[AndroidAdapter] Would go to previous track`);
                this.publishCompletion(payload.taskId, true, undefined, context);
                break;
            }
            default:
                console.log(`[AndroidAdapter] Unsupported action: ${payload.actionName}`);
                this.publishCompletion(payload.taskId, false, undefined, context);
                break;
        }
    }

    private publishCompletion(taskId: string, success: boolean, result?: any, context?: EventOptions): void {
        this.eventBus.publish(new ActionCompletedEvent({
            taskId,
            success,
            result
        }, context));
    }
}
