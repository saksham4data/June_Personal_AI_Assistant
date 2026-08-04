import { IBaseIntent } from "./BaseIntent.js";

export class GreetingIntent implements IBaseIntent {
    public readonly name = "GreetingIntent";
    constructor(
        public confidence: number,
        public parameters: Record<string, any> = {}
    ) {}
}

export class UnknownIntent implements IBaseIntent {
    public readonly name = "UnknownIntent";
    constructor(
        public confidence: number = 1.0,
        public parameters: Record<string, any> = {}
    ) {}
}
