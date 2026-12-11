import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { SystemEventTypes } from "../../Shared/Constants/EventTypes.js";
import {
    UserInputReceivedEvent,
    IntentRecognizedEvent,
    SpeakResponseEvent,
    AmbiguityDetectedEvent,
    EventOptions
} from "../../Shared/Models/Events/SystemEvents.js";
import { CommandParser } from "./CommandParser.js";
import { IntentEngine } from "../Intent/IntentEngine.js";
import { LLMEngine } from "../Intelligence/LLMEngine.js";
import { ContextEngine } from "../Context/ContextEngine.js";
import { PreferenceSystem } from "../Preferences/PreferenceSystem.js";
import { EntityNormalizer } from "../Intelligence/EntityNormalizer.js";
import { createLogger, Logger } from "../Logging/Logger.js";

const DEICTIC_TARGETS = new Set(["that", "this", "it", "the app", "something", "an app"]);

export class ConversationManager {
    private lastHandledTurnId?: string;
    private logger: Logger = createLogger("ConversationManager");

    constructor(
        private eventBus: IEventBus,
        private commandParser: CommandParser,
        private intentEngine: IntentEngine,
        private llmEngine: LLMEngine,
        private contextEngine?: ContextEngine,
        private preferenceSystem?: PreferenceSystem
    ) {
        this.initializeSubscriptions();
    }

    /**
     * Write policy (audit 7D): June persists a durable fact ONLY on an explicit
     * remember / preference statement. Ordinary chit-chat, questions and commands
     * never write to PersistentMemory. Returns the fact to store, or null.
     * Allowed triggers: "remember [that] X", "note [that] X", "keep in mind X",
     * "I prefer/like X", "call me X", "my name is X".
     */
    private detectMemoryWrite(text: string): { key: string; value: string } | null {
        const t = text.trim();
        let m = t.match(/^(?:please\s+)?(?:remember|note|keep in mind)(?:\s+that)?\s+(.+?)[.!]?$/i);
        if (m && m[1]) { const fact = m[1].trim(); return { key: `note:${fact.toLowerCase()}`, value: fact }; }
        m = t.match(/^(?:i\s+(?:prefer|like)|call\s+me|my\s+name\s+is)\s+(.+?)[.!]?$/i);
        if (m) return { key: `note:${t.toLowerCase()}`, value: t };
        return null;
    }

    private initializeSubscriptions(): void {
        this.eventBus.subscribe(SystemEventTypes.UserInputReceived, async (event) => {
            const userInput = event as UserInputReceivedEvent;
            await this.handleUserInput(userInput.payload.text, {
                sessionId: userInput.sessionId,
                turnId: userInput.turnId
            });
        });
    }

    public async handleUserInput(text: string, context?: EventOptions): Promise<void> {
        if (context?.turnId) {
            if (this.lastHandledTurnId === context.turnId) {
                return;
            }
            this.lastHandledTurnId = context.turnId;
        }

        // Phase 3B: Reject empty or whitespace-only inputs immediately before intent recognition.
        // Empty input never starts a plan or triggers IntentRecognized.
        if (!text || text.trim().length === 0) {
            this.logger.debug("Empty or whitespace-only input rejected before intent recognition", context);
            return;
        }

        this.logger.info(`Received input: "${text}"`, context);

        // 1. Parse and normalize the command (STT aliases, whitespace collapsing, token deduplication)
        const parsedCommand = this.commandParser.parse(text);
        if (!parsedCommand.normalizedText || parsedCommand.normalizedText.length === 0) {
            this.logger.debug("Normalized text is empty after stripping punctuation/whitespace; skipping intent recognition", context);
            return;
        }
        this.logger.debug(`Parsed to tokens: [${parsedCommand.tokens.join(", ")}]`, context);

        // 2. Compound Request Detection (Supported & Unsupported)
        // Detect compound coordinating conjunctions separating clauses (e.g. "open chrome and close notepad",
        // "what time is it and tell the weather in the city").
        // Must NOT silently execute partial matches or allow LLM fallback to discard clauses.
        const compound = this.detectCompoundRequest(parsedCommand.normalizedText);
        if (compound) {
            let clarification: string;
            if (compound.unsupportedClauses.length > 0) {
                if (compound.supportedClauses.length > 0) {
                    clarification = `I detected multiple requests: ${compound.clauses.join(" and ")}. However, "${compound.unsupportedClauses.join('", "')}" is not supported. Please ask one supported request at a time.`;
                } else {
                    clarification = `I detected multiple requests: ${compound.clauses.join(" and ")}, but they are not currently supported.`;
                }
            } else {
                clarification = `I detected multiple requests: ${compound.clauses.join(" and ")}. Please ask one at a time.`;
            }

            this.logger.info(`Compound request detected: [${compound.clauses.join(", ")}]; emitting clarification.`, context);

            this.eventBus.publish(new AmbiguityDetectedEvent({
                kind: "multi_intent",
                utterance: text,
                clauses: compound.clauses,
                clarificationPrompt: clarification
            }, context));

            this.eventBus.publish(new SpeakResponseEvent({
                text: clarification
            }, context));
            return;
        }

        // 2b. Write policy (7D): only an explicit remember/preference statement persists.
        if (this.preferenceSystem) {
            const write = this.detectMemoryWrite(parsedCommand.normalizedText);
            if (write) {
                this.preferenceSystem.setPreference(write.key, write.value);
                this.logger.info(`Persisted explicit memory/preference: ${write.key}`, context);
                this.eventBus.publish(new SpeakResponseEvent({ text: "Okay, I'll remember that." }, context));
                return;
            }
        }

        // 3. Single Intent Evaluation via IntentEngine
        const intent = this.intentEngine.determineIntent(parsedCommand);
        this.logger.info(`Intent determined: ${intent.name}`, context);

        // 4. Phase 3D: Ambiguity & Missing Required Parameter Detection
        // Handle deictic pronoun references ("open that", "close it") when context is missing.
        if (intent.name === "OpenAppIntent" || intent.name === "CloseAppIntent") {
            const rawApp = (intent.parameters?.app as string | undefined)?.toLowerCase().trim();
            if (rawApp && DEICTIC_TARGETS.has(rawApp)) {
                const contextualApp = this.contextEngine?.getContext("lastActiveApp");
                if (contextualApp) {
                    intent.parameters.app = contextualApp;
                    this.logger.info(`Resolved deictic reference "${rawApp}" to contextual app "${contextualApp}"`, context);
                } else {
                    const actionWord = intent.name === "CloseAppIntent" ? "close" : "open";
                    const clarification = intent.name === "CloseAppIntent"
                        ? "There is no active application to close. Which app would you like me to close?"
                        : `Which app would you like me to ${actionWord}?`;
                    this.logger.info(`Ambiguous target "${rawApp}" without active context; clarifying.`, context);

                    this.eventBus.publish(new AmbiguityDetectedEvent({
                        kind: "ambiguous_target",
                        utterance: text,
                        clarificationPrompt: clarification
                    }, context));

                    this.eventBus.publish(new SpeakResponseEvent({
                        text: clarification
                    }, context));
                    return;
                }
            }
        }

        if (intent.name !== "UnknownIntent") {
            this.eventBus.publish(new IntentRecognizedEvent({
                intentName: intent.name,
                parameters: intent.parameters || {},
                confidence: intent.confidence
            }, context));
            return;
        }

        // 5. LLM Fallback for Unknown Intent
        if (this.llmEngine && this.llmEngine.isAvailable()) {
            // Guard: LLM fallback must never silently discard clauses of compound inputs
            const compoundCheck = this.detectCompoundRequest(parsedCommand.normalizedText);
            if (compoundCheck) {
                this.logger.warn(`Blocked LLM fallback from evaluating compound request: ${parsedCommand.normalizedText}`, context);
                const message = `I cannot process compound requests via fallback: ${compoundCheck.clauses.join(" and ")}. Please ask one request at a time.`;
                this.eventBus.publish(new SpeakResponseEvent({ text: message }, context));
                return;
            }

            this.logger.info(`Falling back to LLM for unknown intent.`, context);
            // 7C: inject the selective context snapshot (last app/intent/time) so the
            // LLM can resolve references like "it"/"that". Never dumps PersistentMemory.
            const decision = await this.llmEngine.handleUnknownInput(text, this.contextEngine?.getFullContext());
            if (decision) {
                if (decision.type === "intent" && decision.intentName) {
                    this.logger.info(`LLM mapped to structured intent: ${decision.intentName}`, context);

                    // Validate that the LLM didn't hallucinate an unexecutable intent
                    const validIntents = this.intentEngine.getLlmExecutableIntents();
                    const isValid = validIntents.some(i => i.name === decision.intentName);

                    if (isValid) {
                        this.eventBus.publish(new IntentRecognizedEvent({
                            intentName: decision.intentName,
                            parameters: decision.parameters || {},
                            confidence: 1.0 // Trusting the LLM mapped it correctly
                        }, context));
                        return;
                    } else {
                        this.logger.warn(`LLM attempted to trigger an invalid or non-executable intent: ${decision.intentName}`, context);
                    }
                } else if (decision.type === "conversation" && decision.text) {
                    this.eventBus.publish(new SpeakResponseEvent({
                        text: decision.text
                    }, context));
                    return;
                }
            }
        }

        // 6. B2 Fix: When offline or when LLM provides no decision, route to CorePlugin fallback
        this.logger.info(`Routing to CorePlugin fallback for unknown intent.`, context);
        this.eventBus.publish(new IntentRecognizedEvent({
            intentName: "UnknownIntent",
            parameters: {},
            confidence: 0.0
        }, context));
    }

    /**
     * Splits an utterance by compound coordinating conjunctions and checks if multiple
     * distinct clauses represent action commands or queries (supported or unsupported).
     */
    private detectCompoundRequest(normalizedText: string): {
        isCompound: boolean;
        clauses: string[];
        supportedClauses: Array<{ clause: string; intentName: string }>;
        unsupportedClauses: string[];
    } | undefined {
        const conjunctionRegex = /\s+(?:and\s+then|and\s+also|as\s+well\s+as|\bthen\b|\band\b)\s+/i;
        if (!conjunctionRegex.test(normalizedText)) {
            return undefined;
        }

        const rawClauses = normalizedText
            .split(conjunctionRegex)
            .map(c => c.trim())
            .filter(c => c.length > 0);

        if (rawClauses.length < 2) {
            return undefined;
        }

        const supportedClauses: Array<{ clause: string; intentName: string }> = [];
        const unsupportedClauses: string[] = [];
        const validClauses: string[] = [];

        for (const clause of rawClauses) {
            const parsed = this.commandParser.parse(clause);
            const intent = this.intentEngine.determineIntent(parsed);
            const isSupported = intent.name !== "UnknownIntent" && intent.name !== "GreetingIntent" && (intent.confidence ?? 0) >= 0.7;

            if (isSupported) {
                supportedClauses.push({ clause, intentName: intent.name });
                validClauses.push(clause);
            } else if (this.isActionOrQueryClause(clause)) {
                unsupportedClauses.push(clause);
                validClauses.push(clause);
            }
        }

        // A compound request must contain at least two action or query clauses
        if (validClauses.length < 2) {
            return undefined;
        }

        return {
            isCompound: true,
            clauses: validClauses,
            supportedClauses,
            unsupportedClauses
        };
    }

    /**
     * Determines whether a clause contains an imperative command or interrogative query predicate.
     * Prevents non-command conjunction phrases (e.g. "rock and roll", "cats and dogs") from being falsely classified as compound requests.
     */
    private isActionOrQueryClause(clause: string): boolean {
        const trimmed = clause.trim();
        const tokens = trimmed.split(/\s+/);
        if (tokens.length < 2) {
            return false;
        }

        // Imperative/action command verbs or question interrogatives
        const actionStarters = /^(?:(?:hey|hi|hello)\s+)?(?:(?:can|could|will|would)\s+you\s+)?(?:please\s+)?(?:tell|check|show|get|give|find|play|open|close|stop|launch|start|kill|quit|exit|turn|set|read|send|call|remind|search|what|when|where|who|which|how|why|is\s+it|forecast|weather)\b/i;
        if (actionStarters.test(trimmed)) {
            return true;
        }

        // Domain keywords indicating request intent
        if (/\b(?:weather|forecast|temperature|humidity|news|stock|stocks|traffic|alarm|timer|reminder)\b/i.test(trimmed)) {
            return true;
        }

        return false;
    }
}
