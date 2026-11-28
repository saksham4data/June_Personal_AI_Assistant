import { IBaseIntent } from "./BaseIntent.js";

export class IdentityIntent implements IBaseIntent {
    public readonly name = "IdentityIntent";
    public confidence: number = 0.95;
    public parameters: Record<string, any> = {};
    public llmExecutable: boolean = false;

    constructor(
        confidence: number = 0.95,
        parameters: Record<string, any> = {}
    ) {
        this.confidence = confidence;
        this.parameters = parameters;
    }

    public match(normalizedText: string): { matched: boolean; confidence?: number; parameters?: Record<string, any> } {
        const trimmed = normalizedText.trim();
        // Deterministic identity questions in English and Hindi/Romanized Hindi
        // Avoids matching general questions like "who is the president" or "what is the weather"
        const IDENTITY_REGEX = /^(?:(?:hey|hi|hello)\s+)?(?:(?:who|what)\s+(?:are\s+you|is\s+your\s+name)|tell\s+me\s+about\s+yourself|(?:can\s+you\s+)?introduce\s+yourself|tum\s+kaun\s+ho|aap\s+kaun\s+hai[n]?|kaun\s+ho\s+tum|tumhara\s+naam\s+kya\s+hai|apna\s+naam\s+batao)[.!?]?$/i;
        if (IDENTITY_REGEX.test(trimmed)) {
            return { matched: true, confidence: 0.95, parameters: {} };
        }
        return { matched: false };
    }
}

export class GreetingIntent implements IBaseIntent {
    public readonly name = "GreetingIntent";
    public confidence: number = 0.9;
    public parameters: Record<string, any> = {};
    public llmExecutable: boolean = false;

    constructor(
        confidence: number = 0.9,
        parameters: Record<string, any> = {}
    ) {
        this.confidence = confidence;
        this.parameters = parameters;
    }

    public match(normalizedText: string): { matched: boolean; confidence?: number; parameters?: Record<string, any> } {
        const trimmed = normalizedText.trim();
        // Standalone greeting utterances (e.g. "hello", "hi", "hey", "good morning", "hey there", "hello june")
        // Does NOT match commands containing "hey" like "hey open spotify" or "hey what time is it" (Fix B5)
        const GREETING_REGEX = /^(?:hello|hi|hey|good\s+(?:morning|afternoon|evening)|hey\s+there)(?:\s+(?:june|there|assistant))?[.!?]?$/i;
        if (GREETING_REGEX.test(trimmed)) {
            return { matched: true, confidence: 0.9, parameters: {} };
        }
        return { matched: false };
    }
}

export class UnknownIntent implements IBaseIntent {
    public readonly name = "UnknownIntent";
    public confidence: number = 0.0;
    public parameters: Record<string, any> = {};
    public llmExecutable: boolean = false;

    constructor(
        confidence: number = 0.0,
        parameters: Record<string, any> = {}
    ) {
        this.confidence = confidence;
        this.parameters = parameters;
    }

    public match(normalizedText: string): { matched: boolean; confidence?: number; parameters?: Record<string, any> } {
        return { matched: false };
    }
}
