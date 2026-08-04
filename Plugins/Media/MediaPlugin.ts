import { IPlugin, IAction } from "../../Shared/Interfaces/IPlugin.js";
import { IBaseIntent } from "../../Shared/Models/Intents/BaseIntent.js";

export class MediaPlugin implements IPlugin {
    public name = "MediaPlugin";
    public version = "1.0.0";

    public getIntents(): IBaseIntent[] {
        return [
            { name: "PlayMediaIntent", confidence: 1.0, parameters: {} },
            { name: "PauseMediaIntent", confidence: 1.0, parameters: {} }
        ];
    }

    public planIntent(intent: IBaseIntent): IAction[] | undefined {
        if (intent.name === "PlayMediaIntent") {
            return [
                { actionName: "PlayMediaAction", parameters: {} }
            ];
        }
        if (intent.name === "PauseMediaIntent") {
            return [
                { actionName: "PauseMediaAction", parameters: {} }
            ];
        }
        return undefined;
    }
}
