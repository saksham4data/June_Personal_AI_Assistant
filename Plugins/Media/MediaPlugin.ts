import { IPlugin, IAction } from "../../Shared/Interfaces/IPlugin.js";
import { IBaseIntent } from "../../Shared/Models/Intents/BaseIntent.js";

export class MediaPlugin implements IPlugin {
    public name = "MediaPlugin";
    public version = "1.0.0";

    public getIntents(): IBaseIntent[] {
        return [
            { 
                name: "PlayMediaIntent", 
                confidence: 1.0, 
                parameters: {},
                match: (normalizedText: string) => {
                    if (normalizedText.includes("play media") || normalizedText === "playmedia" || normalizedText.includes("play something")) {
                        return { matched: true };
                    }
                    return { matched: false };
                }
            },
            { 
                name: "PauseMediaIntent", 
                confidence: 1.0, 
                parameters: {},
                match: (normalizedText: string) => {
                    if (normalizedText.includes("pause") || normalizedText === "pausemedia" || normalizedText.includes("stop media")) {
                        return { matched: true };
                    }
                    return { matched: false };
                }
            }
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
