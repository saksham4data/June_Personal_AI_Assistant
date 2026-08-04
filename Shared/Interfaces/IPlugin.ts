import { IBaseIntent } from "../Models/Intents/BaseIntent.js";

export interface IAction {
    actionName: string;
    parameters: Record<string, any>;
}

export interface IPlugin {
    name: string;
    version: string;
    
    // Returns a list of intents this plugin handles
    getIntents(): IBaseIntent[];
    
    // Optional: a method to map an intent to a sequence of actions
    // Returns undefined if the plugin doesn't handle the intent.
    planIntent?(intent: IBaseIntent): IAction[] | undefined;
}
