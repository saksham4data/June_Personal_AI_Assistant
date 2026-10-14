/**
 * June AI - LLM Decision Regression Tests
 *
 * Tests the structured LLM fallback pipeline end-to-end using MockLLMProvider.
 * Migrated to node:test.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { EventBus } from "../Core/EventBus/EventBus.js";
import { CommandParser } from "../Core/Conversation/CommandParser.js";
import { IntentEngine } from "../Core/Intent/IntentEngine.js";
import { ConversationManager } from "../Core/Conversation/ConversationManager.js";
import { LLMEngine } from "../Core/Intelligence/LLMEngine.js";
import { PluginManager } from "../Core/PluginManager/PluginManager.js";
import { Planner } from "../Core/Planner/Planner.js";
import { TaskManager } from "../Core/TaskManager/TaskManager.js";
import { ActionEngine } from "../Core/ActionEngine/ActionEngine.js";
import { AppsPlugin } from "../Plugins/Apps/AppsPlugin.js";
import { MediaPlugin } from "../Plugins/Media/MediaPlugin.js";
import { TimePlugin } from "../Plugins/Time/TimePlugin.js";
import { CorePlugin } from "../Plugins/Core/CorePlugin.js";
import { MockLLMProvider } from "../Plugins/LLM/MockLLMProvider.js";
import { SystemEventTypes } from "../Shared/Constants/EventTypes.js";
import { UserInputReceivedEvent, ActionCompletedEvent } from "../Shared/Models/Events/SystemEvents.js";

// ── System Boot Helper ───────────────────────────────────────────────────────
function bootSystem(mockProvider: MockLLMProvider) {
    const eventBus = new EventBus();
    const commandParser = new CommandParser();
    const intentEngine = new IntentEngine(eventBus);
    const llmEngine = new LLMEngine(eventBus, intentEngine, mockProvider);
    const actionEngine = new ActionEngine(eventBus);
    const taskManager = new TaskManager(eventBus, actionEngine);
    const pluginManager = new PluginManager(intentEngine);
    new Planner(eventBus, pluginManager, plan => taskManager.executePlan(plan));

    pluginManager.registerPlugin(new AppsPlugin());
    pluginManager.registerPlugin(new MediaPlugin());
    pluginManager.registerPlugin(new TimePlugin());
    pluginManager.registerPlugin(new CorePlugin());

    const conversationManager = new ConversationManager(
        eventBus, commandParser, intentEngine, llmEngine
    );

    const spokenTexts: string[] = [];
    const recognizedIntents: { intentName: string; parameters: any }[] = [];
    const osActions: string[] = [];

    eventBus.subscribe(SystemEventTypes.IntentRecognized, (event: any) => {
        recognizedIntents.push({ intentName: event.payload.intentName, parameters: event.payload.parameters });
    });
    eventBus.subscribe(SystemEventTypes.SpeakResponse, (event: any) => {
        spokenTexts.push(event.payload.text);
    });
    eventBus.subscribe(SystemEventTypes.ActionRequested, (event: any) => {
        osActions.push(event.payload.actionName);
        eventBus.publish(new ActionCompletedEvent({ taskId: event.payload.taskId, success: true }));
    });

    return { eventBus, llmEngine, conversationManager, spokenTexts, recognizedIntents, osActions };
}

async function processInput(
    sys: ReturnType<typeof bootSystem>,
    text: string
): Promise<void> {
    await sys.conversationManager.handleUserInput(text);
    await new Promise(r => setTimeout(r, 50));
}

async function sendInput(
    eventBus: ReturnType<typeof bootSystem>["eventBus"],
    text: string,
    waitMs = 50
): Promise<void> {
    eventBus.publish(new UserInputReceivedEvent({ text, source: "test" }));
    await new Promise(r => setTimeout(r, waitMs));
}

describe("LLM Decision Regression Tests", () => {
    describe("Suite 1: Conversational Inputs", () => {
        const conversationalInputs = [
            "who are you",
            "who built you june",
            "how are you",
            "what are you doing",
        ];

        for (const input of conversationalInputs) {
            it(`routes "${input}" to conversational response without false intent`, async () => {
                const mock = new MockLLMProvider();
                mock.mockStructuredResponse = {
                    intentName: "none",
                    responseText: "I am June, your personal AI assistant.",
                    intentParameters: {}
                };
                const { eventBus, spokenTexts, recognizedIntents } = bootSystem(mock);
                await sendInput(eventBus, input);

                const llmIntents = recognizedIntents.filter(i =>
                    i.intentName !== "UnknownIntent" && i.intentName !== "GreetingIntent"
                );
                assert.equal(llmIntents.length, 0);
                assert.ok(spokenTexts.some(t => t.includes("June")), `"${input}" -> conversation response spoken`);
            });
        }
    });

    describe("Suite 2: Hallucinated Intent Rejection", () => {
        it("blocks hallucinated non-allowlist intent and downgrades to spoken conversation", async () => {
            const mock = new MockLLMProvider();
            mock.mockStructuredResponse = {
                intentName: "WeatherIntent", // Not executable
                responseText: "Here is the weather...",
                intentParameters: {}
            };
            const { eventBus, spokenTexts, osActions } = bootSystem(mock);
            await sendInput(eventBus, "what is the weather in Bareilly");

            const executedWeather = osActions.some(a => a === "WeatherAction");
            assert.equal(executedWeather, false, "Hallucinated WeatherIntent never reaches OS actions");
            assert.ok(spokenTexts.length > 0, "Hallucinated intent downgraded to spoken conversation response");
        });
    });

    describe("Suite 3: Missing Required Parameters Rejected", () => {
        it("downgrades OpenAppIntent when required 'app' parameter is missing", async () => {
            const mock = new MockLLMProvider();
            mock.mockStructuredResponse = {
                intentName: "OpenAppIntent",
                responseText: "I need more info",
                intentParameters: {} // Missing required 'app'
            };
            const sys = bootSystem(mock);
            await processInput(sys, "do something with an application somewhere");
            const { spokenTexts, osActions } = sys;

            assert.equal(osActions.includes("OpenAppAction"), false, "OpenAppIntent with missing 'app' param never executes OpenAppAction");
            assert.ok(spokenTexts.length > 0, "Missing-param intent downgraded to spoken response");
        });
    });

    describe("Suite 4: Valid Executable Intents Work", () => {
        const cases = [
            { input: "spotify chala do", intentName: "OpenAppIntent", parameters: { app: "spotify" }, expectedAction: "OpenAppAction" },
            { input: "youtube open kro", intentName: "OpenAppIntent", parameters: { app: "youtube" }, expectedAction: "OpenAppAction" },
            { input: "play Ektarfa by King on YouTube", intentName: "PlayMediaIntent", parameters: { app: "youtube" }, expectedAction: "PlayMediaAction" },
        ];

        for (const tc of cases) {
            it(`executes ${tc.expectedAction} for "${tc.input}" via LLM fallback`, async () => {
                const mock = new MockLLMProvider();
                mock.mockStructuredResponse = {
                    intentName: tc.intentName,
                    responseText: "",
                    intentParameters: tc.parameters
                };
                const { eventBus, osActions } = bootSystem(mock);
                await sendInput(eventBus, tc.input);
                assert.ok(osActions.includes(tc.expectedAction), `"${tc.input}" -> ${tc.expectedAction} executed`);
            });
        }
    });

    describe("Suite 5: Deterministic Intents Bypass LLM", () => {
        it("resolves 'what time is it' deterministically without calling LLM", async () => {
            let llmWasCalled = false;
            const mock = new MockLLMProvider();
            const originalGenerate = mock.generateStructuredDecision.bind(mock);
            mock.generateStructuredDecision = async (messages: any, schema: any) => {
                llmWasCalled = true;
                return originalGenerate(messages, schema);
            };

            const { eventBus, recognizedIntents } = bootSystem(mock);
            await sendInput(eventBus, "what time is it");

            const timeIntent = recognizedIntents.find(i => i.intentName === "GetTimeIntent");
            assert.ok(Boolean(timeIntent), "\"what time is it\" resolves via deterministic GetTimeIntent");
            assert.equal(llmWasCalled, false, "LLM was NOT called for a deterministic intent");
        });
    });

    describe("Suite 6: GetTimeIntent Deterministic Overmatch Fix", () => {
        const shouldNotMatchGetTime = [
            "what is the sunset time for tomorrow",
            "no i am asking the sunset time not the current one",
            "screen time",
            "one more time",
            "is it bedtime already",
        ];

        for (const input of shouldNotMatchGetTime) {
            it(`does not resolve non-clock query "${input}" to GetTimeIntent`, async () => {
                const mock = new MockLLMProvider();
                mock.mockStructuredResponse = {
                    intentName: "none",
                    responseText: "That is not a clock-time question.",
                    intentParameters: {}
                };
                const { eventBus, recognizedIntents } = bootSystem(mock);
                await sendInput(eventBus, input);

                const gotTimeIntent = recognizedIntents.some(i => i.intentName === "GetTimeIntent");
                assert.equal(gotTimeIntent, false, `"${input}" does NOT resolve to GetTimeIntent`);
            });
        }

        const shouldMatchGetTime = [
            "what time is it",
            "what is the current time",
            "tell me the time",
            "current time",
            "gettime",
        ];

        for (const input of shouldMatchGetTime) {
            it(`correctly resolves "${input}" to GetTimeIntent`, async () => {
                const mock = new MockLLMProvider();
                const { eventBus, recognizedIntents } = bootSystem(mock);
                await sendInput(eventBus, input);
                const gotTimeIntent = recognizedIntents.some(i => i.intentName === "GetTimeIntent");
                assert.equal(gotTimeIntent, true, `"${input}" correctly resolves to GetTimeIntent`);
            });
        }
    });

    describe("Suite 7: Conversation History Scoping", () => {
        it("does not contaminate subsequent classification across turns", async () => {
            let callCount = 0;
            const mock = new MockLLMProvider();
            mock.generateStructuredDecision = async (_messages: any, _schema: any) => {
                callCount++;
                if (callCount === 1) {
                    return {
                        intentName: "OpenAppIntent",
                        responseText: "",
                        intentParameters: { app: "spotify" }
                    } as any;
                } else {
                    return {
                        intentName: "none",
                        responseText: "You asked me to open Spotify.",
                        intentParameters: {}
                    } as any;
                }
            };

            const sys = bootSystem(mock);
            const { spokenTexts, osActions } = sys;

            await processInput(sys, "spotify mujhe khol do abhi");
            assert.ok(osActions.includes("OpenAppAction"), "First turn executes OpenAppAction");

            await processInput(sys, "kya khola tha abhi tumne mere liye");
            assert.ok(
                spokenTexts.some(t => t.toLowerCase().includes("spotify")),
                "Second turn answered conversationally about Spotify context"
            );
        });
    });
});
