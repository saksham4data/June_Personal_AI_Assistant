import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import { PluginManager } from "../PluginManager/PluginManager.js";
import { TaskPlan } from "../../Shared/Models/Tasks/TaskPlan.js";
import { IntentRecognizedEvent } from "../../Shared/Models/Events/SystemEvents.js";

export class Planner {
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
            this.handleIntent(intentEvent.payload);
        });
    }

    private handleIntent(payload: { intentName: string; parameters: Record<string, any>; confidence: number }): void {
        for (const plugin of this.pluginManager.getPlugins()) {
            if (plugin.planIntent) {
                const intent = { name: payload.intentName, confidence: payload.confidence, parameters: payload.parameters };
                const actions = plugin.planIntent(intent);
                
                if (actions) {
                    console.log(`[Planner] Created TaskPlan for ${payload.intentName} with ${actions.length} action(s).`);
                    const plan = new TaskPlan(payload.intentName, actions);
                    this.onPlanCreated(plan);
                    return;
                }
            }
        }
        
        console.log(`[Planner] No plugin found to handle intent: ${payload.intentName}`);
    }
}
