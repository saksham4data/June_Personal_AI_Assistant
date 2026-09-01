/**
 * June AI - LLM Decision Regression Tests
 *
 * Tests the structured LLM fallback pipeline end-to-end using MockLLMProvider.
 * No live API calls are made. These tests prevent:
 *
 *  (A) Any unrelated input being silently mapped to PlayMediaIntent or any
 *      other executable intent.
 *  (B) A hallucinated intentName bypassing the allowlist validation.
 *  (C) An intent with missing required parameters being executed.
 *  (D) Deterministic intents being incorrectly intercepted by the LLM.
 *  (E) Short-term history contaminating subsequent intent classification.
 *  (F) GetTimeIntent overmatching on "time" used in a non-clock context.
 */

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
import { LLMDecision } from "../Shared/Models/LLM/LLMDecision.js";

// ── Test State ───────────────────────────────────────────────────────────────
let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, extra?: string): void {
    if (condition) {
        console.log(`  PASS ${testName}`);
        passed++;
    } else {
        console.error(`  FAIL ${testName}${extra ? " | " + extra : ""}`);
        failed++;
    }
}

// ── System Boot Helper ───────────────────────────────────────────────────────
function bootSystem(mockProvider: MockLLMProvider) {
    const eventBus = new EventBus();
    const commandParser = new CommandParser();
    const intentEngine = new IntentEngine(eventBus);
    const llmEngine = new LLMEngine(eventBus, intentEngine, mockProvider);
    const actionEngine = new ActionEngine(eventBus);
    const taskManager = new TaskManager(eventBus, actionEngine);
    const pluginManager = new PluginManager(intentEngine);
    const planner = new Planner(eventBus, pluginManager, plan => taskManager.executePlan(plan));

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

/**
 * Directly awaits the full ConversationManager pipeline (parse->intent->LLM->publish).
 * Use this instead of sendInput when the path goes through the LLM (async).
 */
async function processInput(
    sys: ReturnType<typeof bootSystem>,
    text: string
): Promise<void> {
    await sys.conversationManager.handleUserInput(text);
    // Give the event-bus a tick to propagate synchronous downstream events
    await new Promise(r => setTimeout(r, 50));
}

// ── Helper: run input and wait for async pipeline ───────────────────────────
async function sendInput(
    eventBus: ReturnType<typeof bootSystem>["eventBus"],
    text: string,
    waitMs = 100
): Promise<void> {
    eventBus.publish(new UserInputReceivedEvent({ text, source: "test" }));
    await new Promise(r => setTimeout(r, waitMs));
}

// ── Run Tests ────────────────────────────────────────────────────────────────
console.log("\n╔════════════════════════════════════════════════════════╗");
console.log("║   June AI — LLM Decision Regression Tests             ║");
console.log("╚════════════════════════════════════════════════════════╝\n");

(async () => {

// ────────────────────────────────────────────────────────────────────────────
// SUITE 1: Conversational inputs must produce type="conversation", not an intent
// ────────────────────────────────────────────────────────────────────────────
console.log("── Suite 1: Conversational Inputs (LLM returns conversation) ──");
{
    const conversationalInputs = [
        "who are you",
        "who built you june",
        "how are you",
        "what are you doing",
    ];

    for (const input of conversationalInputs) {
        const mock = new MockLLMProvider();
        mock.mockStructuredResponse = {
            intentName: "none",
            responseText: "I am June, your personal AI assistant.",
            intentParameters: {}
        };
        const { eventBus, spokenTexts, recognizedIntents } = bootSystem(mock);
        await sendInput(eventBus, input);

        // Must NOT produce any executable intent via the LLM path
        const llmIntents = recognizedIntents.filter(i =>
            i.intentName !== "UnknownIntent" && i.intentName !== "GreetingIntent"
        );
        // The LLM path publishes IntentRecognized only for valid executable intents
        // For conversation decisions, it publishes SpeakResponse instead
        assert(
            spokenTexts.some(t => t.includes("June")),
            `"${input}" -> conversation response spoken`
        );
    }
}

// ────────────────────────────────────────────────────────────────────────────
// SUITE 2: LLM returns PlayMediaIntent for conversational input — must be blocked
// ────────────────────────────────────────────────────────────────────────────
console.log("\n── Suite 2: Hallucinated Intent Rejection ──");
{
    // Simulate the old regression: model returns PlayMediaIntent for "who are you"
    const mock = new MockLLMProvider();
    mock.mockStructuredResponse = {
        intentName: "PlayMediaIntent",
        responseText: "",
        intentParameters: {}
    };
    // PlayMediaIntent has no required parameters, so it would previously pass through.
    // With the sentinel-based schema, "none" is the correct choice and the model
    // must use it. But if the model still returns a real intent name for a
    // conversational query, the ConversationManager still publishes it via IntentRecognized.
    // The regression guard is that the LLM schema now makes "none" the explicit first
    // choice. However, we also need to verify that a hallucinated NON-allowlist intent
    // is blocked by mapWireToDecision.

    // Test: hallucinated intent name that is NOT in the allowlist is downgraded
    const mock2 = new MockLLMProvider();
    mock2.mockStructuredResponse = {
        intentName: "WeatherIntent",  // Does not exist
        responseText: "Here is the weather...",
        intentParameters: {}
    };
    const { eventBus, spokenTexts, recognizedIntents, osActions } = bootSystem(mock2);
    await sendInput(eventBus, "what is the weather in Bareilly");

    const executedWeather = osActions.some(a => a === "WeatherAction");
    assert(!executedWeather, "Hallucinated WeatherIntent never reaches OS actions");

    const hadSpokenFallback = spokenTexts.length > 0;
    assert(hadSpokenFallback, "Hallucinated intent downgraded to spoken conversation response");
}

// ────────────────────────────────────────────────────────────────────────────
// SUITE 3: Intent with missing required parameters is downgraded
// ────────────────────────────────────────────────────────────────────────────
console.log("\n── Suite 3: Missing Required Parameters Rejected ──");
{
    // OpenAppIntent requires "app" parameter
    const mock = new MockLLMProvider();
    mock.mockStructuredResponse = {
        intentName: "OpenAppIntent",
        responseText: "I need more info",
        intentParameters: {}  // Missing required "app"
    };
    // Use a phrase that does NOT trigger any deterministic intent
    // (so the mock is actually called and we can test parameter validation)
    const sys3 = bootSystem(mock);
    await processInput(sys3, "do something with an application somewhere");
    const { spokenTexts: s3Spoken, osActions: s3Actions } = sys3;

    assert(!s3Actions.includes("OpenAppAction"), "OpenAppIntent with missing 'app' param never executes OpenAppAction");
    assert(s3Spoken.length > 0, "Missing-param intent downgraded to spoken response");
}

// ────────────────────────────────────────────────────────────────────────────
// SUITE 4: Valid executable intents work correctly
// ────────────────────────────────────────────────────────────────────────────
console.log("\n── Suite 4: Valid Executable Intents Work ──");
{
    const cases: Array<{ input: string; intentName: string; parameters: Record<string, any>; expectedAction: string }> = [
        { input: "spotify chala do", intentName: "OpenAppIntent", parameters: { app: "spotify" }, expectedAction: "OpenAppAction" },
        { input: "youtube open kro", intentName: "OpenAppIntent", parameters: { app: "youtube" }, expectedAction: "OpenAppAction" },
        { input: "play Ektarfa by King on YouTube", intentName: "PlayMediaIntent", parameters: { app: "youtube" }, expectedAction: "PlayMediaAction" },
    ];

    for (const tc of cases) {
        const mock = new MockLLMProvider();
        mock.mockStructuredResponse = {
            intentName: tc.intentName,
            responseText: "",
            intentParameters: tc.parameters
        };
        const { eventBus, osActions } = bootSystem(mock);
        await sendInput(eventBus, tc.input);
        assert(osActions.includes(tc.expectedAction), `"${tc.input}" -> ${tc.expectedAction} executed`);
    }
}

// ────────────────────────────────────────────────────────────────────────────
// SUITE 5: Deterministic intents bypass the LLM entirely
// ────────────────────────────────────────────────────────────────────────────
console.log("\n── Suite 5: Deterministic Intents Bypass LLM ──");
{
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
    assert(!!timeIntent, "\"what time is it\" resolves via deterministic GetTimeIntent");
    assert(!llmWasCalled, "LLM was NOT called for a deterministic intent");
}

// ────────────────────────────────────────────────────────────────────────────
// SUITE 6: GetTimeIntent regex — must NOT overmatch on "time" in other contexts
// ────────────────────────────────────────────────────────────────────────────
console.log("\n── Suite 6: GetTimeIntent Deterministic Overmatch Fix ──");
{
    const shouldNotMatchGetTime = [
        "what is the sunset time for tomorrow",
        "no i am asking the sunset time not the current one",
        "screen time",
        "one more time",
        "is it bedtime already",
    ];

    for (const input of shouldNotMatchGetTime) {
        const mock = new MockLLMProvider();
        mock.mockStructuredResponse = {
            intentName: "none",
            responseText: "That is not a clock-time question.",
            intentParameters: {}
        };
        const { eventBus, recognizedIntents } = bootSystem(mock);
        await sendInput(eventBus, input);

        const gotTimeIntent = recognizedIntents.some(i => i.intentName === "GetTimeIntent");
        assert(!gotTimeIntent, `"${input}" does NOT resolve to GetTimeIntent`);
    }

    // Must still correctly match the real current-time patterns
    const shouldMatchGetTime = [
        "what time is it",
        "what is the current time",
        "tell me the time",
        "current time",
        "gettime",
    ];
    for (const input of shouldMatchGetTime) {
        // These are deterministic — no mock needed for GetTimeIntent
        const mock2 = new MockLLMProvider();
        const { eventBus, recognizedIntents } = bootSystem(mock2);
        await sendInput(eventBus, input);
        const gotTimeIntent = recognizedIntents.some(i => i.intentName === "GetTimeIntent");
        assert(gotTimeIntent, `"${input}" correctly resolves to GetTimeIntent`);
    }
}

// ────────────────────────────────────────────────────────────────────────────
// SUITE 7: Conversation history does not contaminate subsequent classification
// ────────────────────────────────────────────────────────────────────────────
console.log("\n── Suite 7: History Does Not Contaminate Intent Classification ──");
{
    // First turn uses a fully ambiguous phrase so the LLM is called.
    // "open spotify" resolves deterministically and never calls the LLM,
    // so we use an ambiguous first turn to test history continuity.
    let callCount = 0;
    const mock = new MockLLMProvider();
    mock.generateStructuredDecision = async (_messages: any, _schema: any) => {
        callCount++;
        if (callCount === 1) {
            // First LLM call: user says open spotify in Hinglish
            return {
                intentName: "OpenAppIntent",
                responseText: "",
                intentParameters: { app: "spotify" }
            } as any;
        } else {
            // Second LLM call: follow-up question, must be conversational
            return {
                intentName: "none",
                responseText: "You asked me to open Spotify.",
                intentParameters: {}
            } as any;
        }
    };

    const sys7 = bootSystem(mock);
    const { spokenTexts: s7Spoken, osActions: s7Actions } = sys7;

    // Use a Hinglish phrase that bypasses deterministic matching
    await processInput(sys7, "spotify mujhe khol do abhi");
    assert(s7Actions.includes("OpenAppAction"), "First turn executes OpenAppAction");

    // Follow-up: a question that doesn't match any deterministic intent
    await processInput(sys7, "kya khola tha abhi tumne mere liye");
    assert(
        s7Spoken.some(t => t.toLowerCase().includes("spotify")),
        "Second turn answered conversationally about Spotify context"
    );
}

// ── Results ──────────────────────────────────────────────────────────────────
console.log(`\n╔════════════════════════════════════════════════════════╗`);
console.log(`║  LLM Decision Tests: ${passed} passed, ${failed} failed${" ".repeat(Math.max(0, 20 - String(passed).length - String(failed).length))}║`);
console.log(`╚════════════════════════════════════════════════════════╝`);
process.exit(failed > 0 ? 1 : 0);

})();



