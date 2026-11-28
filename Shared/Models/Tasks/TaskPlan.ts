import { IAction } from "../../Interfaces/IPlugin.js";
import * as crypto from "crypto";

export interface TaskPlanOptions {
    sessionId?: string;
    turnId?: string;
}

export class TaskPlan {
    public readonly taskId: string;
    public sessionId?: string;
    public turnId?: string;
    private currentStepIndex: number = 0;

    constructor(
        public readonly intentName: string,
        public readonly actions: IAction[],
        options?: TaskPlanOptions
    ) {
        this.taskId = crypto.randomUUID();
        if (options) {
            this.sessionId = options.sessionId;
            this.turnId = options.turnId;
        }
    }

    public getNextAction(): IAction | undefined {
        if (this.currentStepIndex < this.actions.length) {
            const action = this.actions[this.currentStepIndex]!;
            this.currentStepIndex++;
            return action;
        }
        return undefined;
    }

    public isComplete(): boolean {
        return this.currentStepIndex >= this.actions.length;
    }
}
