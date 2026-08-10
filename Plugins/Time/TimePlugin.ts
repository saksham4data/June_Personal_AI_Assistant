import { IPlugin, IAction } from "../../Shared/Interfaces/IPlugin.js";
import { IBaseIntent } from "../../Shared/Models/Intents/BaseIntent.js";

/**
 * Time Plugin.
 *
 * Returns a SpeakAction with the current time. The ActionEngine
 * handles routing this to TTS. The plugin never publishes events directly.
 */
export class TimePlugin implements IPlugin {
    public name = "TimePlugin";
    public version = "1.0.0";

    public getIntents(): IBaseIntent[] {
        return [
            { 
                name: "GetTimeIntent", 
                confidence: 1.0, 
                parameters: {},
                match: (normalizedText: string) => {
                    if (normalizedText.includes("time") || normalizedText === "gettime") {
                        return { matched: true, parameters: {} };
                    }
                    return { matched: false };
                }
            }
        ];
    }

    public planIntent(intent: IBaseIntent): IAction[] | undefined {
        if (intent.name === "GetTimeIntent") {
            const currentTime = new Date().toLocaleTimeString();
            return [
                { actionName: "SpeakAction", parameters: { text: `The current time is ${currentTime}` } }
            ];
        }
        return undefined;
    }
}
