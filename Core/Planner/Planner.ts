import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import { PluginManager } from "../PluginManager/PluginManager.js";
import { TaskPlan, TaskPlanOptions } from "../../Shared/Models/Tasks/TaskPlan.js";
import { IntentRecognizedEvent } from "../../Shared/Models/Events/SystemEvents.js";
import { createLogger, Logger } from "../Logging/Logger.js";

export class Planner {
    private logger: Logger = createLogger("Planner");

    constructor(
        private eventBus: IEventBus,
        private pluginManager: PluginManager,
        private onPlanCreated: (plan: TaskPlan) => void
    ) {
        this.initializeSubscriptions();
    }

    private initializeSubscriptions(): void {
        this.eventBus.subscribe(SystemEventTypes.IntentRecognized, (event) => {
            const intentEvent = event as IntentRecognizedEvent;
            this.handleIntent(intentEvent.payload, {
                sessionId: intentEvent.sessionId,
                turnId: intentEvent.turnId
            });
        });
    }

    private handleIntent(
        payload: { intentName: string; parameters: Record<string, any>; confidence: number },
        context?: TaskPlanOptions
    ): void {
        for (const plugin of this.pluginManager.getPlugins()) {
            if (plugin.planIntent) {
                const intent = { name: payload.intentName, confidence: payload.confidence, parameters: payload.parameters };
                const actions = plugin.planIntent(intent);
                
                if (actions) {
                    this.logger.info(`Created TaskPlan for ${payload.intentName} with ${actions.length} action(s).`, context);
                    const plan = new TaskPlan(payload.intentName, actions, context);
                    this.onPlanCreated(plan);
                    return;
                }
            }
        }
        
        this.logger.warn(`No plugin found to handle intent: ${payload.intentName}`, context);
    }
}
