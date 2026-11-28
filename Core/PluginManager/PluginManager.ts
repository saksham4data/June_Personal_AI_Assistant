import { IPlugin } from "../../Shared/Interfaces/IPlugin.js";
import { IBaseIntent } from "../../Shared/Models/Intents/BaseIntent.js";
import { IntentEngine } from "../Intent/IntentEngine.js";
import { createLogger, Logger } from "../Logging/Logger.js";

export class PluginManager {
    private plugins: IPlugin[] = [];
    private logger: Logger;

    constructor(private intentEngine: IntentEngine, logger?: Logger) {
        this.logger = logger ?? createLogger("PluginManager");
    }

    public registerPlugin(plugin: IPlugin): void {
        this.plugins.push(plugin);
        
        // Dynamically register intents from the plugin into the Intent Engine
        const intents = plugin.getIntents();
        intents.forEach(intent => {
            this.intentEngine.registerIntent(intent);
        });
        
        this.logger.info(`Registered plugin: ${plugin.name} v${plugin.version}`);
    }

    public getPlugins(): IPlugin[] {
        return this.plugins;
    }
}

