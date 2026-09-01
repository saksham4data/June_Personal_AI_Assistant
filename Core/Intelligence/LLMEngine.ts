import { ILLMProvider, LLMMessage } from "../../Shared/Interfaces/ILLMProvider.js";
import { IEventBus } from "../../Shared/Interfaces/IEventBus.js";
import { IntentEngine } from "../Intent/IntentEngine.js";
import { LLMDecision } from "../../Shared/Models/LLM/LLMDecision.js";
import { IBaseIntent } from "../../Shared/Models/Intents/BaseIntent.js";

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

    /**
     * Resolves an ambiguous input that the deterministic IntentEngine could not
     * handle. Returns a clean LLMDecision (either a validated executable intent
     * or a conversational response).
     *
     * Internally uses a flat Gemini wire schema with an explicit intentName enum
     * and a "none" sentinel. That wire format is entirely encapsulated here.
     */
    public async handleUnknownInput(text: string): Promise<LLMDecision | null> {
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
            `You must respond with a structured JSON object.\n\n` +
            `EXECUTABLE INTENTS (use only these exact names):\n${intentDescriptions}\n` +
            `DECISION RULES:\n` +
            `1. If the user request clearly maps to one of the executable intents above, ` +
            `set intentName to that intent exact name, populate intentParameters with ALL required ` +
            `values extracted from the user message, and set responseText to "".\n` +
            `2. For parameter extraction: always extract app names, song names, or other entity ` +
            `values from the user's message. Never leave a required parameter empty.\n` +
            `3. IMPORTANT - app launch vs media play: If the user says "[app name] chala do", ` +
            `"[app name] khol do", "[app name] open kro", or "open/launch [app name]", ` +
            `use OpenAppIntent with the app name as the parameter. ` +
            `Use PlayMediaIntent only when the user specifically wants to play music/video content.\n` +
            `4. For ALL other inputs - questions, general conversation, unsupported capabilities ` +
            `(weather, calendar events, definitions, general knowledge, etc.) - set intentName to ` +
            `"${CONVERSATION_SENTINEL}" and put your natural reply in responseText.\n` +
            `5. NEVER use an executable intent for a conversational or unsupported request.\n` +
            `6. NEVER invent an intentName not listed above.\n\n` +
            `EXAMPLES:\n` +
            `  User: "spotify khol do"              -> { "intentName": "OpenAppIntent", "intentParameters": {"app": "spotify"}, "responseText": "" }\n` +
            `  User: "spotify chala do"             -> { "intentName": "OpenAppIntent", "intentParameters": {"app": "spotify"}, "responseText": "" }\n` +
            `  User: "youtube open kro"             -> { "intentName": "OpenAppIntent", "intentParameters": {"app": "youtube"}, "responseText": "" }\n` +
            `  User: "nhi ek kaam kro youtube open" -> { "intentName": "OpenAppIntent", "intentParameters": {"app": "youtube"}, "responseText": "" }\n` +
            `  User: "play Starboy on Spotify"      -> { "intentName": "PlayMediaIntent", "intentParameters": {"app": "spotify"}, "responseText": "" }\n` +
            `  User: "who are you?"                -> { "intentName": "${CONVERSATION_SENTINEL}", "intentParameters": {}, "responseText": "I am June, your personal AI assistant." }\n` +
            `  User: "weather in Bareilly"         -> { "intentName": "${CONVERSATION_SENTINEL}", "intentParameters": {}, "responseText": "I dont have live weather data yet, but you can check a weather app." }`;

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
            console.log(`[LLMEngine] Querying provider: ${this.provider!.name}`);

            const wire = await this.provider!.generateStructuredDecision<GeminiWireDecision>(
                messages,
                wireSchema
            );

            console.log(`[LLMEngine] Raw wire response: ${JSON.stringify(wire)}`);

            // ── 5. Map wire response -> clean LLMDecision ─────────────────
            const decision = this.mapWireToDecision(wire, allowedIntentNames, executableIntents);

            // Store conversational replies in history for context continuity
            if (decision.type === "conversation" && decision.text) {
                this.history.push({ role: "assistant", content: decision.text });
            }

            return decision;

        } catch (error) {
            console.error("[LLMEngine] Provider call failed:", error);
            this.history.pop(); // Roll back the user message
            return null;
        }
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

        // Sentinel or missing intentName -> conversation
        if (!intentName || intentName === CONVERSATION_SENTINEL) {
            return {
                type: "conversation",
                text: responseText || "I'm not sure how to help with that. Can you rephrase?"
            };
        }

        // Validate: must be in the current allowlist (defence in depth)
        if (!allowedIntentNames.includes(intentName)) {
            console.warn(
                `[LLMEngine] Rejecting intentName "${intentName}" - not in allowlist ` +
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
                console.warn(
                    `[LLMEngine] Intent "${intentName}" missing required params [${missing.join(", ")}]. ` +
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
            console.error("[LLMEngine] extractStructuredIntent failed:", error);
            return null;
        }
    }
}
