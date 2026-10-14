/**
 * June AI — Full Pipeline Integration Test
 *
 * Verifies the COMPLETE execution pipeline:
 * User Input → Conversation → Intent → Planner → TaskManager → ActionEngine → EventBus → Platform Adapter → Result
 *
 * Migrated to node:test.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { EventBus } from "../Core/EventBus/EventBus.js";
import { CommandParser } from "../Core/Conversation/CommandParser.js";
import { IntentEngine } from "../Core/Intent/IntentEngine.js";
import { ConversationManager } from "../Core/Conversation/ConversationManager.js";
import { ContextEngine } from "../Core/Context/ContextEngine.js";
import { PluginManager } from "../Core/PluginManager/PluginManager.js";
import { Planner } from "../Core/Planner/Planner.js";
import { TaskManager } from "../Core/TaskManager/TaskManager.js";
import { ActionEngine } from "../Core/ActionEngine/ActionEngine.js";
import { ErrorHandler } from "../Core/ErrorHandler/ErrorHandler.js";
import { LLMEngine } from "../Core/Intelligence/LLMEngine.js";
import { createJuneRuntime } from "../Core/JuneRuntime.js";
import { AppsPlugin } from "../Plugins/Apps/AppsPlugin.js";
import { CorePlugin } from "../Plugins/Core/CorePlugin.js";
import { MediaPlugin } from "../Plugins/Media/MediaPlugin.js";
import { TimePlugin } from "../Plugins/Time/TimePlugin.js";
import { VisionPlugin } from "../Plugins/Vision/VisionPlugin.js";
import { MockLLMProvider } from "../Plugins/LLM/MockLLMProvider.js";
import { SystemEventTypes } from "../Shared/Constants/EventTypes.js";
import { IPlugin } from "../Shared/Interfaces/IPlugin.js";
import { TaskPlan } from "../Shared/Models/Tasks/TaskPlan.js";
import {
    UserInputReceivedEvent,
    ActionCompletedEvent,
    VisualDataReceivedEvent,
    TaskFailedEvent,
    SystemErrorEvent
} from "../Shared/Models/Events/SystemEvents.js";

function setupIntegrationHarness(llmProvider?: any) {
    const eventBus = new EventBus();
    eventBus.use((_event, next) => next());

    const commandParser = new CommandParser();
    const intentEngine = new IntentEngine(eventBus);
    const llmEngine = new LLMEngine(eventBus, intentEngine, llmProvider ?? new MockLLMProvider());
    const conversationManager = new ConversationManager(eventBus, commandParser, intentEngine, llmEngine);
    const contextEngine = new ContextEngine(eventBus);
    const actionEngine = new ActionEngine(eventBus);
    const taskManager = new TaskManager(eventBus, actionEngine);
    new ErrorHandler(eventBus);
    const pluginManager = new PluginManager(intentEngine);

    new Planner(eventBus, pluginManager, (plan) => {
        taskManager.executePlan(plan);
    });

    pluginManager.registerPlugin(new AppsPlugin());
    pluginManager.registerPlugin(new MediaPlugin());
    pluginManager.registerPlugin(new TimePlugin());
    pluginManager.registerPlugin(new VisionPlugin());
    pluginManager.registerPlugin(new CorePlugin());

    const osActionsReceived: string[] = [];
    const spokenTexts: string[] = [];
    const recognizedIntents: { intentName: string; parameters: any }[] = [];
    let errorsCaught = 0;

    eventBus.subscribe(SystemEventTypes.IntentRecognized, (event: any) => {
        recognizedIntents.push({
            intentName: event.payload.intentName,
            parameters: event.payload.parameters
        });
    });

    eventBus.subscribe(SystemEventTypes.ActionRequested, (event: any) => {
        osActionsReceived.push(event.payload.actionName);
        if (event.payload.actionName === "CaptureScreenAction") {
            eventBus.publish(new ActionCompletedEvent({ taskId: event.payload.taskId, success: true }));
            eventBus.publish(new VisualDataReceivedEvent({ imageBuffer: "MOCK_IMAGE", source: "screen" }));
        } else {
            eventBus.publish(new ActionCompletedEvent({ taskId: event.payload.taskId, success: true }));
        }
    });

    eventBus.subscribe(SystemEventTypes.SpeakResponse, (event: any) => {
        spokenTexts.push(event.payload.text);
    });

    eventBus.subscribe(SystemEventTypes.TaskFailed, () => {
        errorsCaught++;
    });

    async function sendInput(text: string): Promise<void> {
        eventBus.publish(new UserInputReceivedEvent({ text, source: "test" }));
        await new Promise((r) => setTimeout(r, 20));
    }

    return {
        eventBus,
        conversationManager,
        contextEngine,
        osActionsReceived,
        spokenTexts,
        recognizedIntents,
        getErrorsCaught: () => errorsCaught,
        sendInput
    };
}

describe("June AI — Full Pipeline Integration Test", () => {
    it("Test 1: OpenApp Full Pipeline routes OpenAppAction to Platform Adapter", async () => {
        const harness = setupIntegrationHarness();
        await harness.sendInput("openapp");
        assert.ok(harness.osActionsReceived.includes("OpenAppAction"), "OpenAppAction reached Platform Adapter");
    });

    it("Test 2: PlayMedia Full Pipeline routes PlayMediaAction to Platform Adapter", async () => {
        const harness = setupIntegrationHarness();
        await harness.sendInput("playmedia");
        assert.ok(harness.osActionsReceived.includes("PlayMediaAction"), "PlayMediaAction reached Platform Adapter");
    });

    it("Test 3: GetTime Full Pipeline handles SpeakAction internally via TTS pipeline", async () => {
        const harness = setupIntegrationHarness();
        await harness.sendInput("gettime");
        assert.ok(!harness.osActionsReceived.includes("SpeakAction"), "SpeakAction was NOT sent to Platform Adapter");
        assert.ok(harness.spokenTexts.some(t => t.includes("current time")), "TimePlugin response was spoken via TTS pipeline");
    });

    it("Test 4: Context Engine auto-updates active intent and timestamp", async () => {
        const harness = setupIntegrationHarness();
        await harness.sendInput("gettime");
        assert.equal(harness.contextEngine.getContext("activeIntent"), "GetTimeIntent");
        assert.ok(harness.contextEngine.getContext("lastInteractionTime") > 0);
    });

    it("Test 5: EventBus logs events and tracks subscriptions", async () => {
        const harness = setupIntegrationHarness();
        await harness.sendInput("gettime");
        assert.ok(harness.eventBus.getEventLog().length > 0, "EventBus has logged events");
        assert.ok(harness.eventBus.getSubscriptionCount() > 0, "EventBus has active subscriptions");
    });

    it("Test 6: NLP Intent Recognition handles standard commands", async () => {
        const harness = setupIntegrationHarness();
        await harness.sendInput("open spotify");
        await harness.sendInput("launch chrome");
        await harness.sendInput("start youtube");
        await harness.sendInput("what time is it");
        await harness.sendInput("hello");

        const openSpotify = harness.recognizedIntents.find(i => i.intentName === "OpenAppIntent" && i.parameters.app === "spotify");
        assert.ok(Boolean(openSpotify), "Recognized 'open spotify' as OpenAppIntent with app='spotify'");

        const launchChrome = harness.recognizedIntents.find(i => i.intentName === "OpenAppIntent" && i.parameters.app === "chrome");
        assert.ok(Boolean(launchChrome), "Recognized 'launch chrome' as OpenAppIntent with app='chrome'");

        const startYoutube = harness.recognizedIntents.find(i => i.intentName === "OpenAppIntent" && i.parameters.app === "youtube");
        assert.ok(Boolean(startYoutube), "Recognized 'start youtube' as OpenAppIntent with app='youtube'");

        const timeIntent = harness.recognizedIntents.find(i => i.intentName === "GetTimeIntent");
        assert.ok(Boolean(timeIntent), "Recognized 'what time is it' as GetTimeIntent");

        const greetingIntent = harness.recognizedIntents.find(i => i.intentName === "GreetingIntent");
        assert.ok(Boolean(greetingIntent), "Recognized 'hello' as GreetingIntent");
        assert.ok(harness.spokenTexts.some(t => t.includes("Hello")), "CorePlugin speaks a greeting for GreetingIntent");
    });

    it("Test 7: NLP Pattern Hardening parses natural verb variations and entities", async () => {
        const harness = setupIntegrationHarness();
        await harness.sendInput("open up Maps");
        await harness.sendInput("can you launch WhatsApp");
        await harness.sendInput("please open Gmail");
        await harness.sendInput("take me to Chrome");
        await harness.sendInput("quit Spotify");
        await harness.sendInput("exit Maps");
        await harness.sendInput("play music");
        await harness.sendInput("resume playback");
        await harness.sendInput("start music on Spotify");
        await harness.sendInput("play music on YouTube");
        await harness.sendInput("stop the music");
        await harness.sendInput("stop playing");
        await harness.sendInput("next song");
        await harness.sendInput("skip this track");
        await harness.sendInput("previous song");
        await harness.sendInput("go back");

        assert.ok(harness.recognizedIntents.some(i => i.intentName === "OpenAppIntent" && i.parameters.app === "maps"));
        assert.ok(harness.recognizedIntents.some(i => i.intentName === "OpenAppIntent" && i.parameters.app === "whatsapp"));
        assert.ok(harness.recognizedIntents.some(i => i.intentName === "OpenAppIntent" && i.parameters.app === "gmail"));
        assert.ok(harness.recognizedIntents.some(i => i.intentName === "OpenAppIntent" && i.parameters.app === "chrome"));
        assert.ok(harness.recognizedIntents.some(i => i.intentName === "CloseAppIntent" && i.parameters.app === "spotify"));
        assert.ok(harness.recognizedIntents.some(i => i.intentName === "CloseAppIntent" && i.parameters.app === "maps"));
        assert.ok(harness.recognizedIntents.some(i => i.intentName === "PlayMediaIntent"));
        assert.ok(harness.recognizedIntents.some(i => i.intentName === "PauseMediaIntent"));
        assert.ok(harness.recognizedIntents.some(i => i.intentName === "NextTrackIntent"));
        assert.ok(harness.recognizedIntents.some(i => i.intentName === "PreviousTrackIntent"));

        assert.ok(harness.osActionsReceived.includes("CloseAppAction"));
        assert.ok(harness.osActionsReceived.includes("PauseMediaAction"));
        assert.ok(harness.osActionsReceived.includes("NextTrackAction"));
        assert.ok(harness.osActionsReceived.includes("PreviousTrackAction"));
    });

    it("Test 8 (B2 & B18 Fix): Unknown input offline publishes UnknownIntent and speaks CorePlugin fallback", async () => {
        // Without an LLM provider, ConversationManager publishes UnknownIntent to route to CorePlugin.
        const offlineMock = new MockLLMProvider();
        offlineMock.ready = false; // Offline mode
        const harness = setupIntegrationHarness(offlineMock);

        await harness.sendInput("unrecognized command xyz");
        const unknownPublished = harness.recognizedIntents.some(i => i.intentName === "UnknownIntent");
        assert.equal(unknownPublished, true, "UnknownIntent is published to EventBus by ConversationManager (Fix B2)");
        assert.ok(
            harness.spokenTexts.some(t => t.includes("not sure how to help")),
            "CorePlugin speaks fallback message on unknown input offline (Fix B2)"
        );
    });

    it("Test 9 (B15 Fix): Spurious ActionCompleted for unknown taskId does not emit TaskFailed", async () => {
        const harness = setupIntegrationHarness();
        let taskFailedEmitted = false;
        harness.eventBus.subscribe(SystemEventTypes.TaskFailed, () => {
            taskFailedEmitted = true;
        });

        // Publish ActionCompleted for non-existent taskId
        harness.eventBus.publish(new ActionCompletedEvent({
            taskId: "spurious-non-existent-task-id",
            success: false
        }));

        assert.equal(taskFailedEmitted, false, "TaskFailedEvent is not emitted for unknown taskId");
    });

    it("Test 10 (B3 Fix): TaskManager times out hung action and cleans activePlans", async () => {
        const eventBus = new EventBus();
        const actionEngine = new ActionEngine(eventBus);
        // Short timeout of 100ms for fast testing
        const taskManager = new TaskManager(eventBus, actionEngine, 100);

        let failedTaskId = "";
        let failureReason = "";
        eventBus.subscribe(SystemEventTypes.TaskFailed, (event: any) => {
            failedTaskId = event.payload.taskId;
            failureReason = event.payload.reason;
        });

        const plan = new TaskPlan("MockIntent", [
            { actionName: "HungAction", parameters: {} }
        ]);

        taskManager.executePlan(plan);
        assert.equal(taskManager.hasActivePlan(plan.taskId), true, "Plan is active initially");

        // Wait for the 100ms timeout to elapse
        await new Promise((resolve) => setTimeout(resolve, 150));

        assert.equal(taskManager.hasActivePlan(plan.taskId), false, "Plan is removed from activePlans after timeout");
        assert.equal(failedTaskId, plan.taskId, "TaskFailedEvent emitted with matching taskId");
        assert.ok(failureReason?.includes("timed out"), "Failure reason indicates timeout");
    });

    it("Test 11 (B7 Fix): EventBus safely handles async subscriber rejection and emits SystemError", async () => {
        const eventBus = new EventBus();
        let errorCaught: any = null;

        eventBus.subscribe(SystemEventTypes.SystemError, (event: any) => {
            errorCaught = event.payload;
        });

        // Register an async subscriber that rejects
        eventBus.subscribe("AsyncFailingEvent", async () => {
            throw new Error("Simulated async subscriber explosion");
        });

        // Should not throw or crash unhandled
        eventBus.publish({
            type: "AsyncFailingEvent",
            payload: {},
            timestamp: Date.now()
        });

        // Yield a microtask tick for async rejection to process
        await new Promise((resolve) => setTimeout(resolve, 50));

        assert.ok(errorCaught !== null, "SystemErrorEvent was published");
        assert.equal(errorCaught.module, "EventBus");
        assert.ok(errorCaught.message.includes("Simulated async subscriber explosion"));
    });

    it("Test 12 (B16 Fix): createJuneRuntime merges custom plugins with default plugins", () => {
        const customPlugin: IPlugin = {
            name: "CustomPlugin",
            version: "1.0.0",
            getIntents: () => [],
            planIntent: () => undefined
        };

        const runtime = createJuneRuntime({
            plugins: [customPlugin]
        });

        const registeredNames = runtime.pluginManager.getPlugins().map(p => p.name);
        assert.ok(registeredNames.includes("AppsPlugin"), "AppsPlugin is retained");
        assert.ok(registeredNames.includes("TimePlugin"), "TimePlugin is retained");
        assert.ok(registeredNames.includes("CorePlugin"), "CorePlugin is retained");
        assert.ok(registeredNames.includes("CustomPlugin"), "CustomPlugin is added");
        assert.equal(registeredNames[registeredNames.length - 1], "CorePlugin", "CorePlugin remains last");
    });
});
