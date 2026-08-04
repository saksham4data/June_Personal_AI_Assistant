/**
 * June AI — Full Pipeline Integration Test
 *
 * Verifies the COMPLETE execution pipeline:
 * User Input → Conversation → Intent → Planner → TaskManager → ActionEngine → EventBus → Platform Adapter → Result
 *
 * This is NOT an isolated unit test. It boots the entire system and verifies
 * that all modules communicate correctly through the Event Bus.
 */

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
import { AppsPlugin } from "../Plugins/Apps/AppsPlugin.js";
import { MediaPlugin } from "../Plugins/Media/MediaPlugin.js";
import { TimePlugin } from "../Plugins/Time/TimePlugin.js";
import { VisionPlugin } from "../Plugins/Vision/VisionPlugin.js";
import { SystemEventTypes } from "../Shared/Constants/EventTypes.js";
import {
    UserInputReceivedEvent,
    ActionCompletedEvent,
    VisualDataReceivedEvent
} from "../Shared/Models/Events/SystemEvents.js";

// ── Test State Tracking ──────────────────────────────────────────────
let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string): void {
    if (condition) {
        console.log(`  ✅ ${testName}`);
        passed++;
    } else {
        console.error(`  ❌ ${testName}`);
        failed++;
    }
}

// ── Boot System ──────────────────────────────────────────────────────
console.log("\n╔════════════════════════════════════════════════╗");
console.log("║   June AI — Full Pipeline Integration Test    ║");
console.log("╚════════════════════════════════════════════════╝\n");

const eventBus = new EventBus();

// Add a logging middleware to the EventBus
eventBus.use((event, next) => {
    // Silent logging — proves middleware runs on every event
    next();
});

const commandParser = new CommandParser();
const intentEngine = new IntentEngine(eventBus);
const conversationManager = new ConversationManager(eventBus, commandParser, intentEngine);
const contextEngine = new ContextEngine(eventBus);
const actionEngine = new ActionEngine(eventBus);
const taskManager = new TaskManager(eventBus, actionEngine);
const errorHandler = new ErrorHandler(eventBus);
const pluginManager = new PluginManager(intentEngine);

const planner = new Planner(eventBus, pluginManager, (plan) => {
    taskManager.executePlan(plan);
});

// Register Plugins
pluginManager.registerPlugin(new AppsPlugin());
pluginManager.registerPlugin(new MediaPlugin());
pluginManager.registerPlugin(new TimePlugin());
pluginManager.registerPlugin(new VisionPlugin());

// ── Mock Platform Adapter ────────────────────────────────────────────
const osActionsReceived: string[] = [];
const spokenTexts: string[] = [];
let errorsCaught = 0;

eventBus.subscribe(SystemEventTypes.ActionRequested, (event: any) => {
    osActionsReceived.push(event.payload.actionName);
    console.log(`  [Mock Adapter] OS action: ${event.payload.actionName}`);
    
    // Simulate the OS fulfilling the action
    if (event.payload.actionName === "CaptureScreenAction") {
        eventBus.publish(new ActionCompletedEvent({ taskId: event.payload.taskId, success: true }));
        // Simulate returning visual data
        setTimeout(() => {
            eventBus.publish(new VisualDataReceivedEvent({ imageBuffer: "MOCK_IMAGE", source: "screen" }));
        }, 50);
    } else {
        eventBus.publish(new ActionCompletedEvent({ taskId: event.payload.taskId, success: true }));
    }
});

eventBus.subscribe(SystemEventTypes.SpeakResponse, (event: any) => {
    spokenTexts.push(event.payload.text);
    console.log(`  [Mock TTS] "${event.payload.text}"`);
});

eventBus.subscribe(SystemEventTypes.TaskFailed, () => {
    errorsCaught++;
});

// ── Test 1: OpenApp Pipeline ─────────────────────────────────────────
console.log("\n── Test 1: OpenApp Full Pipeline ──");
eventBus.publish(new UserInputReceivedEvent({ text: "openapp", source: "test" }));

// ── Test 2: PlayMedia Pipeline ───────────────────────────────────────
setTimeout(() => {
    console.log("\n── Test 2: PlayMedia Full Pipeline ──");
    eventBus.publish(new UserInputReceivedEvent({ text: "playmedia", source: "test" }));
}, 100);

// ── Test 3: GetTime Pipeline (SpeakAction — no OS action) ────────────
setTimeout(() => {
    console.log("\n── Test 3: GetTime Full Pipeline (SpeakAction) ──");
    eventBus.publish(new UserInputReceivedEvent({ text: "gettime", source: "test" }));
}, 200);

// ── Test 4: Context Engine Integration ───────────────────────────────
setTimeout(() => {
    console.log("\n── Test 4: Context Engine Auto-Update ──");
    const ctx = contextEngine.getContext("activeIntent");
    assert(ctx === "GetTimeIntent", "Context engine tracked the last intent");
}, 300);

// ── Test 5: EventBus Middleware ──────────────────────────────────────
setTimeout(() => {
    console.log("\n── Test 5: EventBus Middleware & Observability ──");
    const log = eventBus.getEventLog();
    assert(log.length > 0, "EventBus has logged events");
    assert(eventBus.getSubscriptionCount() > 0, "EventBus has active subscriptions");
}, 350);

// ── Final Assertions ─────────────────────────────────────────────────
setTimeout(() => {
    console.log("\n── Final Assertions ──");
    assert(osActionsReceived.includes("OpenAppAction"), "OpenAppAction reached Platform Adapter");
    assert(osActionsReceived.includes("PlayMediaAction"), "PlayMediaAction reached Platform Adapter");
    assert(!osActionsReceived.includes("SpeakAction"), "SpeakAction was NOT sent to Platform Adapter (handled internally)");
    assert(spokenTexts.some(t => t.includes("current time")), "TimePlugin response was spoken via TTS pipeline");
    assert(errorsCaught === 0, "No unexpected errors in the pipeline");

    console.log(`\n╔════════════════════════════════════════════════╗`);
    console.log(`║  Results: ${passed} passed, ${failed} failed${" ".repeat(Math.max(0, 24 - String(passed).length - String(failed).length))}║`);
    console.log(`╚════════════════════════════════════════════════╝`);

    process.exit(failed > 0 ? 1 : 0);
}, 500);
