import { IAction } from "../../Interfaces/IPlugin.js";
import * as crypto from "crypto";

export class TaskPlan {
    public readonly taskId: string;
    private currentStepIndex: number = 0;

    constructor(
        public readonly intentName: string,
        public readonly actions: IAction[]
    ) {
        this.taskId = crypto.randomUUID();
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
