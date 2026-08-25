import { IPlugin, IAction } from "../../Shared/Interfaces/IPlugin.js";
import { IBaseIntent } from "../../Shared/Models/Intents/BaseIntent.js";

/**
 * CorePlugin.
 *
 * Provides built-in responses for intents that no other plugin handles:
 *   - GreetingIntent  → speaks a greeting
 *   - UnknownIntent   → speaks a fallback message
 *
 * This plugin should be registered LAST in the plugin list so that domain
 * plugins (Apps, Time, Media, Vision) have first opportunity to claim an
 * intent. The Planner iterates plugins in registration order and returns
 * on the first match.
 */
export class CorePlugin implements IPlugin {
    public name = "CorePlugin";
    public version = "1.0.0";

    public getIntents(): IBaseIntent[] {
        // CorePlugin does not introduce new intents — it handles existing
        // system intents (GreetingIntent, UnknownIntent) defined in
        // Shared/Models/Intents/SystemIntents.ts and registered by IntentEngine.
        return [];
    }

    public planIntent(intent: IBaseIntent): IAction[] | undefined {
        if (intent.name === "GreetingIntent") {
            return [
                { actionName: "SpeakAction", parameters: { text: "Hello! How can I help you?" } }
            ];
        }

        if (intent.name === "UnknownIntent") {
            return [
                { actionName: "SpeakAction", parameters: { text: "I'm not sure how to help you yet." } }
            ];
        }

        return undefined;
    }
}
