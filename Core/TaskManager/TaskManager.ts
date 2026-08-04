import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import { TaskPlan } from "../../Shared/Models/Tasks/TaskPlan.js";
import { ActionEngine } from "../ActionEngine/ActionEngine.js";
import { ActionCompletedEvent, TaskFailedEvent } from "../../Shared/Models/Events/SystemEvents.js";

export class TaskManager {
    private activePlans: Map<string, TaskPlan> = new Map();

    constructor(
        private eventBus: IEventBus,
        private actionEngine: ActionEngine
    ) {
        this.initializeSubscriptions();
    }

    private initializeSubscriptions(): void {
        this.eventBus.subscribe(SystemEventTypes.ActionCompleted, (event) => {
            const completedEvent = event as ActionCompletedEvent;
            this.handleActionCompletion(completedEvent.payload.taskId, completedEvent.payload.success);
        });
    }

    public executePlan(plan: TaskPlan): void {
        console.log(`[TaskManager] Starting execution for Plan: ${plan.taskId}`);
        this.activePlans.set(plan.taskId, plan);
        this.executeNextStep(plan.taskId);
    }

    private executeNextStep(taskId: string): void {
        const plan = this.activePlans.get(taskId);
        if (!plan) return;

        if (plan.isComplete()) {
            console.log(`[TaskManager] Plan ${taskId} completed successfully.`);
            this.activePlans.delete(taskId);
            return;
        }

        const nextAction = plan.getNextAction();
        if (nextAction) {
            this.actionEngine.requestAction(nextAction, taskId);
        }
    }

    private handleActionCompletion(taskId: string, success: boolean): void {
        const plan = this.activePlans.get(taskId);

        if (!success) {
            const intentName = plan?.intentName ?? "unknown";
            console.error(`[TaskManager] Action failed for plan ${taskId}. Emitting TaskFailedEvent.`);
            this.activePlans.delete(taskId);

            // Route failure through the centralized error pipeline
            this.eventBus.publish(new TaskFailedEvent({
                taskId,
                intentName,
                reason: "An action in the plan could not be completed."
            }));
            return;
        }
        
        this.executeNextStep(taskId);
    }
}
