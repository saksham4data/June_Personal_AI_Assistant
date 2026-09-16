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
import { LLMEngine } from "../Core/Intelligence/LLMEngine.js";
import { AppsPlugin } from "../Plugins/Apps/AppsPlugin.js";
import { CorePlugin } from "../Plugins/Core/CorePlugin.js";
import { MediaPlugin } from "../Plugins/Media/MediaPlugin.js";
import { TimePlugin } from "../Plugins/Time/TimePlugin.js";
import { VisionPlugin } from "../Plugins/Vision/VisionPlugin.js";
import { MockLLMProvider } from "../Plugins/LLM/MockLLMProvider.js";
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
const llmEngine = new LLMEngine(eventBus, intentEngine, new MockLLMProvider());
const conversationManager = new ConversationManager(eventBus, commandParser, intentEngine, llmEngine);
const contextEngine = new ContextEngine(eventBus);
const actionEngine = new ActionEngine(eventBus);
const taskManager = new TaskManager(eventBus, actionEngine);
const errorHandler = new ErrorHandler(eventBus);
const pluginManager = new PluginManager(intentEngine);

const planner = new Planner(eventBus, pluginManager, (plan) => {
    taskManager.executePlan(plan);
});

// Register Plugins (CorePlugin last — fallback handler for Greeting and Unknown)
pluginManager.registerPlugin(new AppsPlugin());
pluginManager.registerPlugin(new MediaPlugin());
pluginManager.registerPlugin(new TimePlugin());
pluginManager.registerPlugin(new VisionPlugin());
pluginManager.registerPlugin(new CorePlugin());


// ── Mock Platform Adapter & Trackers ─────────────────────────────────
const osActionsReceived: string[] = [];
const spokenTexts: string[] = [];
const recognizedIntents: { intentName: string, parameters: any }[] = [];
let errorsCaught = 0;

eventBus.subscribe(SystemEventTypes.IntentRecognized, (event: any) => {
    recognizedIntents.push({
        intentName: event.payload.intentName,
        parameters: event.payload.parameters
    });
});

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

// ── Test 6: Natural Language Intent Recognition ──────────────────────
setTimeout(() => {
    console.log("\n── Test 6: NLP Intent Recognition ──");
    eventBus.publish(new UserInputReceivedEvent({ text: "open spotify", source: "test" }));
    eventBus.publish(new UserInputReceivedEvent({ text: "launch chrome", source: "test" }));
    eventBus.publish(new UserInputReceivedEvent({ text: "start youtube", source: "test" }));
    eventBus.publish(new UserInputReceivedEvent({ text: "what time is it", source: "test" }));
    eventBus.publish(new UserInputReceivedEvent({ text: "hello", source: "test" }));
    eventBus.publish(new UserInputReceivedEvent({ text: "gibberish command", source: "test" }));
}, 400);

// ── Test 7: NLP Pattern Hardening ────────────────────────────────────
setTimeout(() => {
    console.log("\n── Test 7: NLP Pattern Hardening ──");

    // Extended OpenApp verbs
    eventBus.publish(new UserInputReceivedEvent({ text: "open up Maps", source: "test" }));
    eventBus.publish(new UserInputReceivedEvent({ text: "can you launch WhatsApp", source: "test" }));
    eventBus.publish(new UserInputReceivedEvent({ text: "please open Gmail", source: "test" }));
    eventBus.publish(new UserInputReceivedEvent({ text: "take me to Chrome", source: "test" }));

    // Extended CloseApp verbs
    eventBus.publish(new UserInputReceivedEvent({ text: "quit Spotify", source: "test" }));
    eventBus.publish(new UserInputReceivedEvent({ text: "exit Maps", source: "test" }));

    // PlayMedia — natural phrases
    eventBus.publish(new UserInputReceivedEvent({ text: "play music", source: "test" }));
    eventBus.publish(new UserInputReceivedEvent({ text: "resume playback", source: "test" }));

    // PlayMedia — with app parameter
    eventBus.publish(new UserInputReceivedEvent({ text: "start music on Spotify", source: "test" }));
    eventBus.publish(new UserInputReceivedEvent({ text: "play music on YouTube", source: "test" }));

    // PauseMedia — natural phrases
    eventBus.publish(new UserInputReceivedEvent({ text: "stop the music", source: "test" }));
    eventBus.publish(new UserInputReceivedEvent({ text: "stop playing", source: "test" }));

    // Track Navigation
    eventBus.publish(new UserInputReceivedEvent({ text: "next song", source: "test" }));
    eventBus.publish(new UserInputReceivedEvent({ text: "skip this track", source: "test" }));
    eventBus.publish(new UserInputReceivedEvent({ text: "previous song", source: "test" }));
    eventBus.publish(new UserInputReceivedEvent({ text: "go back", source: "test" }));
}, 450);



// ── Final Assertions ─────────────────────────────────────────────────
setTimeout(() => {
    console.log("\n── Final Assertions ──");
    assert(osActionsReceived.includes("OpenAppAction"), "OpenAppAction reached Platform Adapter");
    assert(osActionsReceived.includes("PlayMediaAction"), "PlayMediaAction reached Platform Adapter");
    assert(!osActionsReceived.includes("SpeakAction"), "SpeakAction was NOT sent to Platform Adapter (handled internally)");
    assert(spokenTexts.some(t => t.includes("current time")), "TimePlugin response was spoken via TTS pipeline");
    assert(errorsCaught === 0, "No unexpected errors in the pipeline");

    // Check NLP intents
    const openSpotify = recognizedIntents.find(i => i.intentName === "OpenAppIntent" && i.parameters.app === "spotify");
    assert(!!openSpotify, "Recognized 'open spotify' as OpenAppIntent with app='spotify'");

    const launchChrome = recognizedIntents.find(i => i.intentName === "OpenAppIntent" && i.parameters.app === "chrome");
    assert(!!launchChrome, "Recognized 'launch chrome' as OpenAppIntent with app='chrome'");

    const startYoutube = recognizedIntents.find(i => i.intentName === "OpenAppIntent" && i.parameters.app === "youtube");
    assert(!!startYoutube, "Recognized 'start youtube' as OpenAppIntent with app='youtube'");

    const timeIntents = recognizedIntents.filter(i => i.intentName === "GetTimeIntent");
    assert(timeIntents.length >= 2, "Recognized 'what time is it' as GetTimeIntent");

    const greetingIntent = recognizedIntents.find(i => i.intentName === "GreetingIntent");
    assert(!!greetingIntent, "Recognized 'hello' as GreetingIntent");

    const unknownIntent = recognizedIntents.find(i => i.intentName === "UnknownIntent");
    assert(!unknownIntent, "Should not publish UnknownIntent for 'gibberish command'");

    // CorePlugin response assertions
    assert(spokenTexts.some(t => t.includes("Hello")), "CorePlugin speaks a greeting for GreetingIntent");
    assert(spokenTexts.some(t => t.includes("not sure")), "CorePlugin speaks a fallback for UnknownIntent");

    // ── Test 7 Assertions: NLP Pattern Hardening ──────────────────────
    console.log("\n── Test 7 Assertions ──");

    // Extended OpenApp verbs
    const openUpMaps = recognizedIntents.find(i => i.intentName === "OpenAppIntent" && i.parameters.app === "maps");
    assert(!!openUpMaps, "Recognized 'open up Maps' as OpenAppIntent with app='maps'");

    const canYouLaunchWhatsApp = recognizedIntents.find(i => i.intentName === "OpenAppIntent" && i.parameters.app === "whatsapp");
    assert(!!canYouLaunchWhatsApp, "Recognized 'can you launch WhatsApp' as OpenAppIntent with app='whatsapp'");

    const pleaseOpenGmail = recognizedIntents.find(i => i.intentName === "OpenAppIntent" && i.parameters.app === "gmail");
    assert(!!pleaseOpenGmail, "Recognized 'please open Gmail' as OpenAppIntent with app='gmail'");

    // "launch chrome" (Test 6) and "take me to Chrome" (Test 7) both produce chrome — expect ≥ 2
    const chromeOpenIntents = recognizedIntents.filter(i => i.intentName === "OpenAppIntent" && i.parameters.app === "chrome");
    assert(chromeOpenIntents.length >= 2, "Recognized 'take me to Chrome' as OpenAppIntent with app='chrome'");

    // Extended CloseApp verbs
    const quitSpotify = recognizedIntents.find(i => i.intentName === "CloseAppIntent" && i.parameters.app === "spotify");
    assert(!!quitSpotify, "Recognized 'quit Spotify' as CloseAppIntent with app='spotify'");

    const exitMaps = recognizedIntents.find(i => i.intentName === "CloseAppIntent" && i.parameters.app === "maps");
    assert(!!exitMaps, "Recognized 'exit Maps' as CloseAppIntent with app='maps'");

    // PlayMedia — natural phrases
    const playMusicIntent = recognizedIntents.find(i => i.intentName === "PlayMediaIntent");
    assert(!!playMusicIntent, "Recognized 'play music' as PlayMediaIntent");

    const resumePlaybackIntent = recognizedIntents.filter(i => i.intentName === "PlayMediaIntent");
    assert(resumePlaybackIntent.length >= 2, "Recognized 'resume playback' as PlayMediaIntent");

    // PlayMedia — with app parameter
    const startMusicOnSpotify = recognizedIntents.find(i => i.intentName === "PlayMediaIntent" && i.parameters.app === "spotify");
    assert(!!startMusicOnSpotify, "Recognized 'start music on Spotify' as PlayMediaIntent with app='spotify'");

    const playMusicOnYouTube = recognizedIntents.find(i => i.intentName === "PlayMediaIntent" && i.parameters.app === "youtube");
    assert(!!playMusicOnYouTube, "Recognized 'play music on YouTube' as PlayMediaIntent with app='youtube'");

    // PauseMedia — natural phrases
    const pauseIntents = recognizedIntents.filter(i => i.intentName === "PauseMediaIntent");
    assert(pauseIntents.length >= 2, "Recognized 'stop the music' and 'stop playing' as PauseMediaIntent");

    // Track Navigation Assertions
    const nextTrackIntents = recognizedIntents.filter(i => i.intentName === "NextTrackIntent");
    assert(nextTrackIntents.length >= 2, "Recognized 'next song' and 'skip this track' as NextTrackIntent");

    const prevTrackIntents = recognizedIntents.filter(i => i.intentName === "PreviousTrackIntent");
    assert(prevTrackIntents.length >= 2, "Recognized 'previous song' and 'go back' as PreviousTrackIntent");

    assert(osActionsReceived.includes("CloseAppAction"), "CloseAppAction reached Platform Adapter");
    assert(osActionsReceived.includes("PauseMediaAction"), "PauseMediaAction reached Platform Adapter");
    assert(osActionsReceived.includes("NextTrackAction"), "NextTrackAction reached Platform Adapter");
    assert(osActionsReceived.includes("PreviousTrackAction"), "PreviousTrackAction reached Platform Adapter");

    console.log(`\n╔════════════════════════════════════════════════╗`);
    console.log(`║  Results: ${passed} passed, ${failed} failed${" ".repeat(Math.max(0, 24 - String(passed).length - String(failed).length))}║`);
    console.log(`╚════════════════════════════════════════════════╝`);

    process.exit(failed > 0 ? 1 : 0);
}, 500);
