import { createAndroidHost, AndroidHost } from "./AndroidHost.js";
import { AndroidOutboundEvent } from "./AndroidEventBridge.js";
import { ActionHandlerFn } from "./AndroidActionHandler.js";

export type AndroidCommandMessageRole = "user" | "assistant" | "system";
export type AndroidActionStatus = "pending" | "completed" | "failed";

export interface AndroidCommandMessage {
    id: string;
    role: AndroidCommandMessageRole;
    text: string;
    timestamp: number;
}

export interface AndroidActionItem {
    taskId: string;
    actionName: string;
    parameters: Record<string, any>;
    status: AndroidActionStatus;
    result?: any;
}

export interface AndroidTextCommandState {
    messages: AndroidCommandMessage[];
    actions: AndroidActionItem[];
    lastIntentName?: string;
    isBusy: boolean;
}

export interface AndroidTextCommandControllerOptions {
    dataDir?: string;
    autoFailUnregisteredActions?: boolean;
}

export type AndroidTextCommandStateListener = (state: AndroidTextCommandState) => void;

export class AndroidTextCommandController {
    private host: AndroidHost;
    private listeners: AndroidTextCommandStateListener[] = [];
    private state: AndroidTextCommandState = {
        messages: [],
        actions: [],
        isBusy: false,
    };

    constructor(options: AndroidTextCommandControllerOptions = {}) {
        this.host = createAndroidHost({
            dataDir: options.dataDir,
            autoFailUnregisteredActions: options.autoFailUnregisteredActions,
            onEvent: (event) => {
                this.handleHostEvent(event);
            },
        });
    }

    public registerActionHandler(actionName: string, handler: ActionHandlerFn): void {
        this.host.registerActionHandler(actionName, handler);
    }

    public submitCommand(text: string): boolean {
        const commandText = text.trim();
        if (!commandText) {
            return false;
        }

        this.state = {
            ...this.state,
            isBusy: true,
            messages: [
                ...this.state.messages,
                this.createMessage("user", commandText),
            ],
        };
        this.emitState();
        this.host.submitTextInput(commandText);
        return true;
    }

    public completeAction(taskId: string, success: boolean, result?: any): void {
        this.host.completeAction(taskId, success, result);
    }

    public getState(): AndroidTextCommandState {
        return {
            messages: [...this.state.messages],
            actions: this.state.actions.map((action) => ({ ...action })),
            lastIntentName: this.state.lastIntentName,
            isBusy: this.state.isBusy,
        };
    }

    public subscribe(listener: AndroidTextCommandStateListener): () => void {
        this.listeners.push(listener);
        listener(this.getState());

        return () => {
            this.listeners = this.listeners.filter((current) => current !== listener);
        };
    }

    public async shutdown(): Promise<void> {
        this.listeners.length = 0;
        await this.host.shutdown();
    }

    private handleHostEvent(event: AndroidOutboundEvent): void {
        switch (event.type) {
            case "intentRecognized":
                this.state = {
                    ...this.state,
                    lastIntentName: event.intentName,
                };
                break;

            case "speakResponse":
                this.state = {
                    ...this.state,
                    isBusy: this.hasPendingActions(),
                    messages: [
                        ...this.state.messages,
                        this.createMessage("assistant", event.text),
                    ],
                };
                break;

            case "actionRequested":
                this.state = {
                    ...this.state,
                    isBusy: true,
                    actions: [
                        ...this.state.actions,
                        {
                            taskId: event.taskId,
                            actionName: event.actionName,
                            parameters: event.parameters,
                            status: "pending",
                        },
                    ],
                };
                break;

            case "actionCompleted":
                this.state = {
                    ...this.state,
                    actions: this.state.actions.map((action) => {
                        if (action.taskId !== event.taskId) {
                            return action;
                        }

                        return {
                            ...action,
                            status: event.success ? "completed" : "failed",
                            result: event.result,
                        };
                    }),
                };
                this.state = {
                    ...this.state,
                    isBusy: this.hasPendingActions(),
                };
                break;

            case "taskFailed":
                this.state = {
                    ...this.state,
                    isBusy: false,
                    messages: [
                        ...this.state.messages,
                        this.createMessage("system", event.reason),
                    ],
                };
                break;
        }

        this.emitState();
    }

    private hasPendingActions(): boolean {
        return this.state.actions.some((action) => action.status === "pending");
    }

    private createMessage(role: AndroidCommandMessageRole, text: string): AndroidCommandMessage {
        return {
            id: `${Date.now()}-${this.state.messages.length + 1}`,
            role,
            text,
            timestamp: Date.now(),
        };
    }

    private emitState(): void {
        const snapshot = this.getState();
        this.listeners.forEach((listener) => {
            listener(snapshot);
        });
    }
}
