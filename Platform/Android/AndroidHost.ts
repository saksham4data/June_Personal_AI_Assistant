import { createJuneRuntime, JuneRuntime } from "../../Core/JuneRuntime.js";
import {
    AndroidEventBridge,
    AndroidEventBridgeCallbacks,
    AndroidOutboundEvent,
} from "./AndroidEventBridge.js";
import { AndroidTTSProvider, AndroidTTSProviderCallbacks } from "./AndroidTTSProvider.js";
import { AndroidActionHandler, ActionHandlerFn } from "./AndroidActionHandler.js";

export interface AndroidHostOptions extends AndroidEventBridgeCallbacks {
    dataDir?: string;
    tts?: AndroidTTSProviderCallbacks;
    autoFailUnregisteredActions?: boolean;
}

export interface AndroidHost {
    runtime: JuneRuntime;
    bridge: AndroidEventBridge;
    actionHandler: AndroidActionHandler;
    registerActionHandler(actionName: string, handler: ActionHandlerFn): void;
    submitTextInput(text: string): void;
    completeAction(taskId: string, success: boolean, result?: any): void;
    shutdown(): Promise<void>;
}

export function createAndroidHost(options: AndroidHostOptions): AndroidHost {
    const ttsProvider = options.tts ? new AndroidTTSProvider(options.tts) : undefined;
    const runtime = createJuneRuntime({
        dataDir: options.dataDir,
        ttsProvider,
        enableWindowsAdapter: false,
    });
    const actionHandler = new AndroidActionHandler();

    const bridgeCallbacks: AndroidEventBridgeCallbacks = {
        onEvent(event: AndroidOutboundEvent): void {
            options.onEvent(event);

            if (event.type === "actionRequested") {
                if (actionHandler.hasHandler(event.actionName)) {
                    actionHandler.handle(
                        event.actionName,
                        event.parameters,
                        event.taskId,
                        (success: boolean, result?: any) => {
                            bridge.completeAction(event.taskId, success, result);
                        }
                    );
                } else if (options.autoFailUnregisteredActions) {
                    bridge.completeAction(event.taskId, false, {
                        error: `No handler registered for ${event.actionName}`,
                    });
                }
            }
        },
    };

    const bridge = new AndroidEventBridge(runtime, bridgeCallbacks);

    return {
        runtime,
        bridge,
        actionHandler,
        registerActionHandler(actionName: string, handler: ActionHandlerFn): void {
            actionHandler.register(actionName, handler);
        },
        submitTextInput(text: string): void {
            bridge.submitTextInput(text);
        },
        completeAction(taskId: string, success: boolean, result?: any): void {
            bridge.completeAction(taskId, success, result);
        },
        async shutdown(): Promise<void> {
            actionHandler.clear();
            bridge.dispose();
            await runtime.shutdown();
        },
    };
}
