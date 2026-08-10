import { IBaseIntent } from "./BaseIntent.js";

export class GreetingIntent implements IBaseIntent {
    public readonly name = "GreetingIntent";
    constructor(
        public confidence: number = 1.0,
        public parameters: Record<string, any> = {}
    ) {}

    public match(normalizedText: string): { matched: boolean; parameters?: Record<string, any> } {
        if (normalizedText.includes("hello") || normalizedText.includes("hi") || normalizedText.includes("hey")) {
            return { matched: true };
        }
        return { matched: false };
    }
}

export class UnknownIntent implements IBaseIntent {
    public readonly name = "UnknownIntent";
    constructor(
        public confidence: number = 1.0,
        public parameters: Record<string, any> = {}
    ) {}

    public match(normalizedText: string): { matched: boolean; parameters?: Record<string, any> } {
        return { matched: false };
    }
}
