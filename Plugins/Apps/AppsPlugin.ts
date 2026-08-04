import { IPlugin, IAction } from "../../Shared/Interfaces/IPlugin.js";
import { IBaseIntent } from "../../Shared/Models/Intents/BaseIntent.js";

export class AppsPlugin implements IPlugin {
    public name = "AppsPlugin";
    public version = "1.0.0";

    public getIntents(): IBaseIntent[] {
        return [
            { name: "OpenAppIntent", confidence: 1.0, parameters: {} },
            { name: "CloseAppIntent", confidence: 1.0, parameters: {} }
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
