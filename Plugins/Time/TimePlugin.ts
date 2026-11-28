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
                llmExecutable: true,
                llmDescription: "Provides the current local clock time to the user.",
                parametersSchema: {
                    type: "object",
                    properties: {}
                },
                match: (normalizedText: string) => {
                    // Match requests specifically about the *current clock time*.
                    // The old includes("time") was far too broad - it matched phrases
                    // like "sunset time", "screen time", "one more time", etc.
                    //
                    // This regex requires one of the structural patterns:
                    //   "what time is it"            "what's the time"
                    //   "what is the current time"   "current time"
                    //   "tell me the time"           "gettime" (integration-test shorthand)
                    //
                    // It does NOT match "time" as a standalone substring, so that
                    // "sunset time", "screen time", or any sentence where "time" is
                    // used as a noun in a different context is correctly excluded.
                    const CURRENT_TIME_REGEX =
                        /^(?:(?:hey|hi|hello)\s+)?(?:please\s+)?(?:what(?:'s|\s+is)?\s+(?:the\s+)?current\s+time|what\s+time\s+is\s+it|what'?s\s+the\s+time|tell\s+me\s+the\s+(?:current\s+)?time|current\s+time|gettime)$/i;

                    if (CURRENT_TIME_REGEX.test(normalizedText.trim())) {
                        return { matched: true, confidence: 1.0, parameters: {} };
                    }
                    return { matched: false };
                }
            }
        ];
    }

    public planIntent(intent: IBaseIntent): IAction[] | undefined {
        if (intent.name === "GetTimeIntent") {
            return [
                { actionName: "SpeakAction", parameters: { text: "The current time is {{CURRENT_TIME}}" } }
            ];
        }
        return undefined;
    }
}
