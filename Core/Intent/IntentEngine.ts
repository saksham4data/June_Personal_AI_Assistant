import { ParsedCommand } from "../Conversation/CommandParser.js";
import { IBaseIntent } from "../../Shared/Models/Intents/BaseIntent.js";
import { UnknownIntent } from "../../Shared/Models/Intents/SystemIntents.js";
import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";

export interface IntentScoreCandidate {
    name: string;
    score: number;
    parameters: Record<string, any>;
}

export class IntentEngine {
    private registeredIntents: IBaseIntent[] = [];

    constructor(private eventBus: IEventBus) {}

    public registerIntent(intent: IBaseIntent): void {
        this.registeredIntents.push(intent);
    }

    public getRegisteredIntents(): IBaseIntent[] {
        return [...this.registeredIntents];
    }

    public getLlmExecutableIntents(): IBaseIntent[] {
        return this.registeredIntents.filter(intent => Boolean(intent.llmExecutable));
    }

    /**
     * Determines the best-matching intent using scored matching instead of first-regex-wins.
     * Evaluates all registered intent matchers, assigns confidence scores based on pattern
     * specificity, parameter extraction bonus, and domain preference, and selects the highest-scoring candidate.
     */
    public determineIntent(parsedCommand: ParsedCommand): IBaseIntent {
        const { normalizedText } = parsedCommand;
        const trimmed = (normalizedText || "").trim();
        if (!trimmed) {
            return new UnknownIntent(0.0);
        }

        const candidates: IntentScoreCandidate[] = [];

        // Scored evaluation across all registered intent matchers
        for (const registered of this.registeredIntents) {
            if (typeof registered.match === "function") {
                const matchResult = registered.match(trimmed);
                if (matchResult && matchResult.matched) {
                    let score = matchResult.confidence ?? registered.confidence ?? 0.8;

                    // Parameter extraction bonus: Intents with actionable parameters have higher specificity
                    const params = matchResult.parameters || {};
                    if (Object.keys(params).length > 0) {
                        score += 0.1;
                    }

                    // Domain intent precedence: domain actions (Apps, Media, Time) rank above core fallbacks
                    if (registered.name !== "GreetingIntent" && registered.name !== "UnknownIntent") {
                        score += 0.05;
                    }

                    candidates.push({
                        name: registered.name,
                        score,
                        parameters: params
                    });
                }
            } else {
                // Fallback heuristic for legacy intents without match()
                const keyword = registered.name.toLowerCase().replace("intent", "");
                if (keyword && trimmed.includes(keyword)) {
                    candidates.push({
                        name: registered.name,
                        score: 0.6,
                        parameters: {}
                    });
                }
            }
        }

        if (candidates.length === 0) {
            return new UnknownIntent(0.0);
        }

        // Sort descending by score; select top candidate
        candidates.sort((a, b) => b.score - a.score);
        const winner = candidates[0];

        if (!winner || winner.score < 0.5) {
            return new UnknownIntent(0.0);
        }

        return {
            name: winner.name,
            confidence: Math.min(Number(winner.score.toFixed(2)), 1.0),
            parameters: winner.parameters
        };
    }
}

