import { IPlugin, IAction } from "../../Shared/Interfaces/IPlugin.js";
import { IBaseIntent } from "../../Shared/Models/Intents/BaseIntent.js";

export class VisionPlugin implements IPlugin {
    public name = "VisionPlugin";
    public version = "1.0.0";

    public getIntents(): IBaseIntent[] {
        return [
            { 
                name: "DescribeScreenIntent", 
                confidence: 1.0, 
                parameters: {},
                match: (normalizedText: string) => {
                    if (normalizedText.includes("describe screen") || normalizedText === "describescreenintent" || normalizedText.includes("what's on my screen") || normalizedText.includes("what is on my screen")) {
                        return { matched: true };
                    }
                    return { matched: false };
                }
            }
        ];
    }

    public planIntent(intent: IBaseIntent): IAction[] | undefined {
        if (intent.name === "DescribeScreenIntent") {
            return [
                { actionName: "CaptureScreenAction", parameters: {} }
            ];
        }
        return undefined;
    }
}
