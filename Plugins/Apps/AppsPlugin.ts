import { IPlugin, IAction } from "../../Shared/Interfaces/IPlugin.js";
import { IBaseIntent } from "../../Shared/Models/Intents/BaseIntent.js";

export class AppsPlugin implements IPlugin {
    public name = "AppsPlugin";
    public version = "1.0.0";

    public getIntents(): IBaseIntent[] {
        return [
            { 
                name: "OpenAppIntent", 
                confidence: 1.0, 
                parameters: {},
                match: (normalizedText: string) => {
                    const regex = /^(?:open|launch|start|can you open)\s+(.+)$/i;
                    const m = normalizedText.match(regex);
                    if (m && m[1]) return { matched: true, parameters: { app: m[1].trim() } };
                    if (normalizedText === "openapp") return { matched: true, parameters: { app: "notepad" } };
                    return { matched: false };
                }
            },
            { 
                name: "CloseAppIntent", 
                confidence: 1.0, 
                parameters: {},
                match: (normalizedText: string) => {
                    const regex = /^(?:close|stop|kill)\s+(.+)$/i;
                    const m = normalizedText.match(regex);
                    if (m && m[1]) return { matched: true, parameters: { app: m[1].trim() } };
                    if (normalizedText === "closeapp") return { matched: true, parameters: { app: "notepad" } };
                    return { matched: false };
                }
            }
        ];
    }

    public planIntent(intent: IBaseIntent): IAction[] | undefined {
        if (intent.name === "OpenAppIntent") {
            const appName = intent.parameters["app"] as string ?? "notepad";
            return [
                { actionName: "OpenAppAction", parameters: { app: appName } }
            ];
        }
        if (intent.name === "CloseAppIntent") {
            const appName = intent.parameters["app"] as string ?? "notepad";
            return [
                { actionName: "CloseAppAction", parameters: { app: appName } }
            ];
        }
        return undefined;
    }
}
