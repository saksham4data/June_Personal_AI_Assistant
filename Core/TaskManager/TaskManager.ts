import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import { TaskPlan } from "../../Shared/Models/Tasks/TaskPlan.js";
import { ActionEngine } from "../ActionEngine/ActionEngine.js";
import { ActionCompletedEvent, TaskFailedEvent } from "../../Shared/Models/Events/SystemEvents.js";

export class TaskManager {
    private activePlans: Map<string, TaskPlan> = new Map();
    private actionTimers: Map<string, NodeJS.Timeout> = new Map();
    private timeoutMs: number;

    constructor(
        private eventBus: IEventBus,
        private actionEngine: ActionEngine,
        timeoutMs: number = 5000
    ) {
        this.timeoutMs = timeoutMs;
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
        this.clearTimer(taskId);

        const plan = this.activePlans.get(taskId);
        if (!plan) return;

        if (plan.isComplete()) {
            console.log(`[TaskManager] Plan ${taskId} completed successfully.`);
            this.activePlans.delete(taskId);
            return;
        }

        const nextAction = plan.getNextAction();
        if (nextAction) {
            const timer = setTimeout(() => {
                this.handleActionTimeout(taskId);
            }, this.timeoutMs);
            this.actionTimers.set(taskId, timer);

            this.actionEngine.requestAction(nextAction, taskId);
        }
    }

    private handleActionTimeout(taskId: string): void {
        this.clearTimer(taskId);
        const plan = this.activePlans.get(taskId);
        if (!plan) return;

        console.error(`[TaskManager] Action timed out after ${this.timeoutMs}ms for task ${taskId}. Emitting TaskFailedEvent.`);
        this.activePlans.delete(taskId);

        this.eventBus.publish(new TaskFailedEvent({
            taskId,
            intentName: plan.intentName,
            reason: `Action timed out after ${this.timeoutMs}ms.`
        }));
    }

    private handleActionCompletion(taskId: string, success: boolean): void {
        this.clearTimer(taskId);

        const plan = this.activePlans.get(taskId);

        // B15 Fix: If taskId is not active/known, ignore it without emitting TaskFailedEvent
        if (!plan) {
            console.warn(`[TaskManager] Ignoring completion for unknown or inactive taskId: ${taskId}`);
            return;
        }

        if (!success) {
            console.error(`[TaskManager] Action failed for plan ${taskId}. Emitting TaskFailedEvent.`);
            this.activePlans.delete(taskId);

            // Route failure through the centralized error pipeline
            this.eventBus.publish(new TaskFailedEvent({
                taskId,
                intentName: plan.intentName,
                reason: "An action in the plan could not be completed."
            }));
            return;
        }
        
        this.executeNextStep(taskId);
    }

    private clearTimer(taskId: string): void {
        const timer = this.actionTimers.get(taskId);
        if (timer) {
            clearTimeout(timer);
            this.actionTimers.delete(taskId);
        }
    }

    public cancelPlan(taskId: string, reason: string = "Plan cancelled"): boolean {
        this.clearTimer(taskId);
        const plan = this.activePlans.get(taskId);
        if (!plan) return false;

        this.activePlans.delete(taskId);
        this.eventBus.publish(new TaskFailedEvent({
            taskId,
            intentName: plan.intentName,
            reason
        }));
        return true;
    }

    public hasActivePlan(taskId: string): boolean {
        return this.activePlans.has(taskId);
    }

    public getActivePlanCount(): number {
        return this.activePlans.size;
    }

    public shutdown(): void {
        for (const timer of this.actionTimers.values()) {
            clearTimeout(timer);
        }
        this.actionTimers.clear();
        this.activePlans.clear();
    }
}
