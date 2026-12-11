import { ILLMProvider, LLMMessage } from "../../Shared/Interfaces/ILLMProvider.js";
import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { IntentEngine } from "../Intent/IntentEngine.js";
import { LLMDecision } from "../../Shared/Models/LLM/LLMDecision.js";
import { IBaseIntent } from "../../Shared/Models/Intents/BaseIntent.js";
import { EntityNormalizer } from "./EntityNormalizer.js";
import { createLogger, Logger } from "../Logging/Logger.js";

/**
 * The flat wire-format we request from Gemini via responseSchema.
 *
 * Deliberately kept separate from the clean LLMDecision TypeScript model.
 * LLMEngine is the ONLY place that knows about this wire format — nothing
 * outside this class is aware of the Gemini-specific schema workaround.
 *
 * intentName: one of the permitted intent name strings, OR the sentinel
 *   value "none" meaning "this is a conversational response".
 * responseText: always required on the wire. For intent decisions this
 *   will be "" (empty string). For conversational decisions it is June's reply.
 * intentParameters: extracted parameters for the chosen intent.
 */
interface GeminiWireDecision {
    intentName: string;
    responseText: string;
    intentParameters?: Record<string, any>;
}

/** Sentinel value meaning "no executable intent matches — respond conversationally." */
const CONVERSATION_SENTINEL = "none";

export class LLMEngine {
    private logger: Logger = createLogger("LLMEngine");
    private provider: ILLMProvider | undefined;
    private history: LLMMessage[] = [];
    private readonly MAX_HISTORY = 10;

    private readonly BASE_SYSTEM_PROMPT =
        "You are June, a helpful, intelligent personal AI assistant. " +
        "You understand and respond in English, Hindi, and Hinglish. " +
        "Be concise and natural in your replies.";

    constructor(
        private eventBus: IEventBus,
        private intentEngine: IntentEngine,
        provider?: ILLMProvider
    ) {
        this.provider = provider;
    }

    public setProvider(provider: ILLMProvider): void {
        this.provider = provider;
    }

    public getProvider(): ILLMProvider | undefined {
        return this.provider;
    }

    public isAvailable(): boolean {
        return this.provider !== undefined && this.provider.isReady();
    }

    public clearHistory(): void {
        this.history = [];
    }

    /**
     * Resolves an ambiguous input that the deterministic IntentEngine could not
     * handle. Returns a clean LLMDecision (either a validated executable intent
     * or a conversational response).
     *
     * Internally uses a flat Gemini wire schema with an explicit intentName enum
     * and a "none" sentinel. That wire format is entirely encapsulated here.
     */
    public async handleUnknownInput(
        text: string,
        context?: Record<string, any>
    ): Promise<LLMDecision | null> {
        if (!this.isAvailable()) {
            return null;
        }

        const executableIntents = this.intentEngine.getLlmExecutableIntents();
        const allowedIntentNames = executableIntents.map(i => i.name);

        // ── 1. Build the Gemini wire schema ──────────────────────────────
        //
        // intentName is constrained to an explicit enum so Gemini cannot
        // hallucinate an arbitrary string. The "none" sentinel forces a clean
        // conversational branch without relying on optional fields.
        //
        // All top-level fields are marked required so Gemini always populates
        // them, eliminating the optional-field ambiguity that previously biased
        // it toward the first enum value (an executable intent).
        const intentNameEnum = [CONVERSATION_SENTINEL, ...allowedIntentNames];

        const wireSchema = {
            type: "object",
            properties: {
                intentName: {
                    type: "string",
                    enum: intentNameEnum,
                    description:
                        `Use one of the named intents if the user's request clearly maps to it. ` +
                        `Use "${CONVERSATION_SENTINEL}" for any conversational, informational, or unsupported request.`
                },
                responseText: {
                    type: "string",
                    description:
                        `Your natural language reply to the user. ` +
                        `Required for "${CONVERSATION_SENTINEL}" responses. ` +
                        `Use an empty string "" when an intent is selected.`
                },
                intentParameters: {
                    type: "object",
                    description: "Extracted parameters for the chosen intent. Use {} for conversational responses."
                }
            },
            required: ["intentName", "responseText"]
        };

        // ── 2. Build the system prompt ────────────────────────────────────
        let intentDescriptions = "";
        executableIntents.forEach(intent => {
            const paramsRequired = (intent.parametersSchema?.required as string[] | undefined) ?? [];
            const paramsNote = paramsRequired.length > 0
                ? ` Required parameters: ${paramsRequired.join(", ")}.`
                : " No required parameters.";
            intentDescriptions += `  - ${intent.name}: ${intent.llmDescription}${paramsNote}\n`;
        });

        const systemPrompt =
            `${this.BASE_SYSTEM_PROMPT}\n\n` +
            `You are a JSON router. Output ONLY valid JSON. Do not explain.\n\n` +
            `EXECUTABLE INTENTS:\n${intentDescriptions}\n` +
            `DECISION RULES:\n` +
            `1. Map the request to an intent. Use "${CONVERSATION_SENTINEL}" if it's a question, chat, or unsupported.\n` +
            `2. "music chala do", "play music", "gaane chala do" -> PlayMediaIntent.\n` +
            `3. "open [app]", "[app] khol do", "[app] open kro" -> OpenAppIntent with app parameter.\n` +
            `4. "what time is it", "waqt kya hua hai", "samay kya hai" -> GetTimeIntent.\n` +
            `5. Never leave required parameters empty.\n\n` +
            `EXAMPLES:\n` +
            `User: "spotify khol do" -> {"intentName":"OpenAppIntent","responseText":"","intentParameters":{"app":"spotify"}}\n` +
            `User: "music chala do" -> {"intentName":"PlayMediaIntent","responseText":"","intentParameters":{}}\n` +
            `User: "kuch gaane chala do" -> {"intentName":"PlayMediaIntent","responseText":"","intentParameters":{}}\n` +
            `User: "youtube open kro" -> {"intentName":"OpenAppIntent","responseText":"","intentParameters":{"app":"youtube"}}\n` +
            `User: "what time is it" -> {"intentName":"GetTimeIntent","responseText":"","intentParameters":{}}\n` +
            `User: "waqt kya hua hai" -> {"intentName":"GetTimeIntent","responseText":"","intentParameters":{}}\n` +
            `User: "who are you?" -> {"intentName":"${CONVERSATION_SENTINEL}","responseText":"I am June, your personal AI assistant.","intentParameters":{}}\n` +
            `User: "weather in Bareilly" -> {"intentName":"${CONVERSATION_SENTINEL}","responseText":"I dont have live weather data yet, but you can check a weather app.","intentParameters":{}}` +
            this.buildContextLine(context);

        // ── 3. Maintain rolling conversation history ──────────────────────
        this.history.push({ role: "user", content: text });
        if (this.history.length > this.MAX_HISTORY) {
            this.history.shift();
        }

        const messages: LLMMessage[] = [
            { role: "system", content: systemPrompt },
            ...this.history
        ];

        // ── 4. Call provider ──────────────────────────────────────────────
        try {
            this.logger.info(`Querying provider: ${this.provider!.name}`);

            const wire = await this.provider!.generateStructuredDecision<GeminiWireDecision>(
                messages,
                wireSchema
            );

            this.logger.debug(`Raw wire response: ${JSON.stringify(wire)}`);

            // ── 5. Map wire response -> clean LLMDecision ─────────────────
            const decision = this.mapWireToDecision(wire, allowedIntentNames, executableIntents);

            // Store conversational replies in history for context continuity
            if (decision.type === "conversation" && decision.text) {
                this.history.push({ role: "assistant", content: decision.text });
            }

            return decision;

        } catch (error) {
            this.logger.error("Provider call failed:", { error: String(error) });
            this.history.pop(); // Roll back the user message
            return null;
        }
    }

    /**
     * Build a short, selective context line for the prompt (audit 7C). Only the
     * few facts a reply may need — last app, last intent, time — never a dump of
     * memory. Empty string when there is nothing useful to add.
     */
    private buildContextLine(context?: Record<string, any>): string {
        if (!context) return "";
        const bits: string[] = [];
        if (context.lastActiveApp) bits.push(`last app opened: ${context.lastActiveApp}`);
        if (context.activeIntent) bits.push(`previous intent: ${context.activeIntent}`);
        if (context.lastInteractionTime) bits.push(`now: ${new Date().toISOString()}`);
        if (bits.length === 0) return "";
        return `\n\nCURRENT CONTEXT: ${bits.join("; ")}. ` +
            `Use it to resolve references like "it" or "that".`;
    }

    /**
     * Maps a flat Gemini wire decision to a clean, semantically correct LLMDecision.
     *
     * Validates intentName against the current allowlist and checks required
     * parameters against the intent schema. Invalid decisions are downgraded to
     * safe conversational responses - never silently substituted with another intent.
     *
     * This method is the exclusive owner of the wire->model translation boundary.
     */
    private mapWireToDecision(
        wire: GeminiWireDecision,
        allowedIntentNames: string[],
        executableIntents: IBaseIntent[]
    ): LLMDecision {
        const { intentName, intentParameters, responseText } = wire;

        // --- Lightweight Entity Normalization ---
        if (intentParameters) {
            for (const key of Object.keys(intentParameters)) {
                if (typeof intentParameters[key] === 'string') {
                    intentParameters[key] = EntityNormalizer.normalize(intentParameters[key]);
                }
            }
        }

        // Sentinel or missing intentName -> conversation
        if (!intentName || intentName === CONVERSATION_SENTINEL) {
            return {
                type: "conversation",
                text: responseText || "I'm not sure how to help with that. Can you rephrase?"
            };
        }

        // Validate: must be in the current allowlist (defence in depth)
        if (!allowedIntentNames.includes(intentName)) {
            this.logger.warn(
                `Rejecting intentName "${intentName}" - not in allowlist ` +
                `[${allowedIntentNames.join(", ")}]. Downgrading to conversation.`
            );
            return {
                type: "conversation",
                text: responseText || "I'm not sure how to help with that."
            };
        }

        // Validate required parameters against the intent's own schema
        const intentDef = executableIntents.find(i => i.name === intentName);
        if (intentDef?.parametersSchema?.required) {
            const required = intentDef.parametersSchema.required as string[];
            const params = intentParameters ?? {};
            const missing = required.filter(k => {
                const v = params[k];
                return v === undefined || v === null || v === "";
            });
            if (missing.length > 0) {
                this.logger.warn(
                    `Intent "${intentName}" missing required params [${missing.join(", ")}]. ` +
                    `Downgrading to conversation.`
                );
                return {
                    type: "conversation",
                    text: responseText ||
                        `I understood you wanted to ${intentDef.llmDescription?.toLowerCase() ?? "do something"}, but I need more details.`
                };
            }
        }

        return {
            type: "intent",
            intentName,
            parameters: intentParameters ?? {}
        };
    }

    /**
     * Extracts a typed structure from a user utterance using a caller-supplied schema.
     * Stateless - does not affect conversation history.
     */
    public async extractStructuredIntent<T>(text: string, schema: any): Promise<T | null> {
        if (!this.isAvailable()) {
            return null;
        }

        const messages: LLMMessage[] = [
            {
                role: "system",
                content: this.BASE_SYSTEM_PROMPT +
                    "\nExtract the requested information according to the provided JSON schema."
            },
            { role: "user", content: text }
        ];

        try {
            return await this.provider!.generateStructuredDecision<T>(messages, schema);
        } catch (error) {
            this.logger.error("extractStructuredIntent failed:", { error: String(error) });
            return null;
        }
    }
}
