import { createJuneRuntime, JuneRuntime } from "../../Core/JuneRuntime.js";
import {
    AndroidEventBridge,
    AndroidEventBridgeCallbacks,
} from "./AndroidEventBridge.js";
import { AndroidTTSProvider, AndroidTTSProviderCallbacks } from "./AndroidTTSProvider.js";

export interface AndroidHostOptions extends AndroidEventBridgeCallbacks {
    dataDir?: string;
    tts?: AndroidTTSProviderCallbacks;
}

export interface AndroidHost {
    runtime: JuneRuntime;
    bridge: AndroidEventBridge;
    submitTextInput(text: string): void;
    completeAction(taskId: string, success: boolean, result?: any): void;
    shutdown(): Promise<void>;
}

export function createAndroidHost(options: AndroidHostOptions): AndroidHost {
    const ttsProvider = options.tts ? new AndroidTTSProvider(options.tts) : undefined;
    const runtime = createJuneRuntime({
        dataDir: options.dataDir,
        ttsProvider,
    });
    const bridge = new AndroidEventBridge(runtime, options);

    return {
        runtime,
        bridge,
        submitTextInput(text: string): void {
            bridge.submitTextInput(text);
        },
        completeAction(taskId: string, success: boolean, result?: any): void {
            bridge.completeAction(taskId, success, result);
        },
        async shutdown(): Promise<void> {
            bridge.dispose();
            await runtime.shutdown();
        },
    };
}
