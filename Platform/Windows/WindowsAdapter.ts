import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { ActionRequestedEvent, ActionCompletedEvent, SystemErrorEvent } from "../../Shared/Models/Events/SystemEvents.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import { execFile } from "child_process";

/**
 * Known safe application registry.
 * Maps friendly app names to their Windows executable paths.
 * Only applications in this registry can be launched.
 */
const SAFE_APP_REGISTRY: Record<string, { executable: string; args?: string[] }> = {
    "notepad":    { executable: "notepad.exe" },
    "calculator": { executable: "calc.exe" },
    "explorer":   { executable: "explorer.exe" },
    "paint":      { executable: "mspaint.exe" },
    "settings":   { executable: "ms-settings:" },
    "terminal":   { executable: "wt.exe" },
    "browser":    { executable: "start", args: ["https://www.google.com"] },
};

/**
 * Windows Platform Adapter.
 *
 * A thin translation layer between the Action Engine and the Windows OS.
 * Contains ZERO business logic. Only maps abstract action names to
 * controlled, whitelisted OS operations.
 *
 * Security: Never executes raw shell strings. Uses `execFile` with
 * a known-safe registry instead of `exec` with string interpolation.
 */
export class WindowsAdapter {
    constructor(private eventBus: IEventBus) {
        this.initializeSubscriptions();
    }

    private initializeSubscriptions(): void {
        this.eventBus.subscribe(SystemEventTypes.ActionRequested, (event) => {
            const actionEvent = event as ActionRequestedEvent;
            this.handleAction(actionEvent.payload);
        });
    }

    private handleAction(payload: { actionName: string; parameters: Record<string, any>; taskId: string }): void {
        console.log(`[WindowsAdapter] Intercepted Action: ${payload.actionName}`);

        switch (payload.actionName) {
            case "OpenAppAction":
                this.handleOpenApp(payload.parameters, payload.taskId);
                break;
            case "CloseAppAction":
                this.handleCloseApp(payload.parameters, payload.taskId);
                break;
            case "PlayMediaAction":
                // Media control would use native APIs in production
                console.log(`[WindowsAdapter] Media play requested (stub).`);
                this.publishCompletion(payload.taskId, true);
                break;
            case "PauseMediaAction":
                console.log(`[WindowsAdapter] Media pause requested (stub).`);
                this.publishCompletion(payload.taskId, true);
                break;
            case "CaptureScreenAction":
                // Screen capture would use native APIs in production
                console.log(`[WindowsAdapter] Screen capture requested (stub).`);
                this.publishCompletion(payload.taskId, true);
                break;
            default:
                console.log(`[WindowsAdapter] Unsupported action: ${payload.actionName}`);
                this.publishCompletion(payload.taskId, false);
                break;
        }
    }

    private handleOpenApp(parameters: Record<string, any>, taskId: string): void {
        const appName = (parameters["app"] as string ?? "notepad").toLowerCase().trim();

        const entry = SAFE_APP_REGISTRY[appName];
        if (!entry) {
            console.error(`[WindowsAdapter] Blocked: "${appName}" is not in the safe app registry.`);
            this.eventBus.publish(new SystemErrorEvent({
                module: "WindowsAdapter",
                message: `Application "${appName}" is not recognized. Available: ${Object.keys(SAFE_APP_REGISTRY).join(", ")}`
            }));
            this.publishCompletion(taskId, false);
            return;
        }

        console.log(`[WindowsAdapter] Launching: ${entry.executable}`);

        execFile(entry.executable, entry.args ?? [], (error) => {
            if (error) {
                console.error(`[WindowsAdapter] Launch failed:`, error.message);
                this.publishCompletion(taskId, false);
                return;
            }
            this.publishCompletion(taskId, true);
        });
    }

    private handleCloseApp(parameters: Record<string, any>, taskId: string): void {
        const appName = (parameters["app"] as string ?? "").toLowerCase().trim();

        const entry = SAFE_APP_REGISTRY[appName];
        if (!entry) {
            this.publishCompletion(taskId, false);
            return;
        }

        // Use taskkill with the known executable name — no raw user input in the command
        execFile("taskkill", ["/IM", entry.executable, "/F"], (error) => {
            if (error) {
                console.error(`[WindowsAdapter] Close failed:`, error.message);
                this.publishCompletion(taskId, false);
                return;
            }
            this.publishCompletion(taskId, true);
        });
    }

    private publishCompletion(taskId: string, success: boolean, result?: any): void {
        this.eventBus.publish(new ActionCompletedEvent({
            taskId,
            success,
            result
        }));
    }
}
