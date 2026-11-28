import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import {
    ActionRequestedEvent,
    ActionCompletedEvent,
    SystemErrorEvent,
    SpeakResponseEvent,
    EventOptions
} from "../../Shared/Models/Events/SystemEvents.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import { ILifecycle } from "../../Shared/Interfaces/ILifecycle.js";
import { execFile } from "child_process";
import { createLogger, Logger } from "../../Core/Logging/Logger.js";

/**
 * Known safe application registry.
 * Maps friendly app names to their Windows executable paths.
 * Only applications in this registry can be launched.
 */
export const SAFE_APP_REGISTRY: Record<string, { executable: string; args?: string[]; killTarget?: string }> = {
    "notepad":    { executable: "notepad.exe", killTarget: "notepad.exe" },
    "calculator": { executable: "calc.exe", killTarget: "CalculatorApp.exe" },
    "explorer":   { executable: "explorer.exe", killTarget: "explorer.exe" },
    "paint":      { executable: "mspaint.exe", killTarget: "mspaint.exe" },
    "settings":   { executable: "cmd.exe", args: ["/c", "start", "", "ms-settings:"], killTarget: "SystemSettings.exe" },
    "terminal":   { executable: "wt.exe", killTarget: "WindowsTerminal.exe" },
    "browser":    { executable: "cmd.exe", args: ["/c", "start", "", "https://www.google.com"], killTarget: "chrome.exe" },
    "camera":     { executable: "cmd.exe", args: ["/c", "start", "", "microsoft.windows.camera:"], killTarget: "WindowsCamera.exe" },
};

/**
 * Windows Platform Adapter.
 *
 * A thin translation layer between the Action Engine and the Windows OS.
 * Contains ZERO business logic. Only maps abstract action names to
 * controlled, whitelisted OS operations.
 *
 * Security: Never executes raw shell strings with user interpolation.
 * Uses `execFile` with a known-safe registry and controlled argument arrays.
 */
export class WindowsAdapter implements ILifecycle {
    private subscriptionId?: string;
    private logger: Logger = createLogger("WindowsAdapter");

    constructor(private eventBus: IEventBus) {
        this.initializeSubscriptions();
    }

    private initializeSubscriptions(): void {
        this.subscriptionId = this.eventBus.subscribe(SystemEventTypes.ActionRequested, (event) => {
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
        this.logger.info(`Intercepted Action: ${payload.actionName}`, { ...context, taskId: payload.taskId });

        switch (payload.actionName) {
            case "OpenAppAction":
                this.handleOpenApp(payload.parameters, payload.taskId, context);
                break;
            case "CloseAppAction":
                this.handleCloseApp(payload.parameters, payload.taskId, context);
                break;
            case "PlayMediaAction": {
                // Truthfulness: Do NOT claim media playback succeeded when no real playback mechanism exists on Windows desktop
                const query = payload.parameters?.query;
                const app = payload.parameters?.app;
                const targetDesc = query ? `"${query}"${app ? ` on ${app}` : ""}` : (app ? `on ${app}` : "");
                const message = `Media playback${targetDesc ? ` for ${targetDesc}` : ""} is not yet implemented on Windows desktop.`;
                this.logger.warn(`PlayMediaAction rejected: ${message}`, { ...context, taskId: payload.taskId });
                this.eventBus.publish(new SystemErrorEvent({
                    module: "WindowsAdapter",
                    message
                }, context));
                this.eventBus.publish(new SpeakResponseEvent({
                    text: message
                }, context));
                this.publishCompletion(payload.taskId, false, undefined, context);
                break;
            }
            case "PauseMediaAction":
                this.logger.info(`Media pause requested (stub).`, { ...context, taskId: payload.taskId });
                this.publishCompletion(payload.taskId, true, undefined, context);
                break;
            case "CaptureScreenAction":
                this.logger.info(`Screen capture requested (stub).`, { ...context, taskId: payload.taskId });
                this.publishCompletion(payload.taskId, true, undefined, context);
                break;
            default:
                this.logger.warn(`Unsupported action: ${payload.actionName}`, { ...context, taskId: payload.taskId });
                this.publishCompletion(payload.taskId, false, undefined, context);
                break;
        }
    }

    private handleOpenApp(parameters: Record<string, any>, taskId: string, context?: EventOptions): void {
        const appName = (parameters["app"] as string ?? "notepad").toLowerCase().trim();

        const entry = SAFE_APP_REGISTRY[appName];
        if (!entry) {
            const message = `Application "${appName}" is not recognized. Available: ${Object.keys(SAFE_APP_REGISTRY).join(", ")}`;
            this.logger.error(`Blocked: "${appName}" is not in the safe app registry.`, { ...context, taskId });
            this.eventBus.publish(new SystemErrorEvent({
                module: "WindowsAdapter",
                message
            }, context));
            this.eventBus.publish(new SpeakResponseEvent({
                text: message
            }, context));
            this.publishCompletion(taskId, false, undefined, context);
            return;
        }

        this.logger.info(`Launching: ${entry.executable}`, { ...context, taskId });

        execFile(entry.executable, entry.args ?? [], (error) => {
            if (error) {
                const message = `Failed to launch ${appName}: ${error.message}`;
                this.logger.error(`Launch failed: ${error.message}`, { ...context, taskId });
                this.eventBus.publish(new SystemErrorEvent({
                    module: "WindowsAdapter",
                    message
                }, context));
                this.eventBus.publish(new SpeakResponseEvent({
                    text: message
                }, context));
                this.publishCompletion(taskId, false, undefined, context);
                return;
            }
            this.publishCompletion(taskId, true, undefined, context);
        });
    }

    private handleCloseApp(parameters: Record<string, any>, taskId: string, context?: EventOptions): void {
        const appName = (parameters["app"] as string ?? "").toLowerCase().trim();

        const entry = SAFE_APP_REGISTRY[appName];
        if (!entry || !entry.killTarget) {
            const message = `Cannot close "${appName}": application is not recognized or cannot be stopped.`;
            this.logger.error(message, { ...context, taskId });
            this.eventBus.publish(new SystemErrorEvent({
                module: "WindowsAdapter",
                message
            }, context));
            this.eventBus.publish(new SpeakResponseEvent({
                text: message
            }, context));
            this.publishCompletion(taskId, false, undefined, context);
            return;
        }

        execFile("taskkill", ["/IM", entry.killTarget, "/F"], (error) => {
            if (error) {
                const message = `Failed to close ${appName}: ${error.message}`;
                this.logger.error(message, { ...context, taskId });
                this.eventBus.publish(new SystemErrorEvent({
                    module: "WindowsAdapter",
                    message
                }, context));
                this.publishCompletion(taskId, false, undefined, context);
                return;
            }
            this.publishCompletion(taskId, true, undefined, context);
        });
    }

    private publishCompletion(taskId: string, success: boolean, result?: any, context?: EventOptions): void {
        this.eventBus.publish(new ActionCompletedEvent({
            taskId,
            success,
            result
        }, context));
    }

    public async shutdown(): Promise<void> {
        if (this.subscriptionId) {
            this.eventBus.unsubscribe(this.subscriptionId);
            this.subscriptionId = undefined;
        }
    }
}
