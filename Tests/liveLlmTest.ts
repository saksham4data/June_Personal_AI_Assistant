/**
 * June AI - Live Gemini Provider Tests
 *
 * Makes real API calls to validate the GeminiProvider and the full
 * LLMEngine pipeline against the live Gemini model.
 *
 * Requires GEMINI_API_KEY in the environment.
 * Run: node --env-file=.env dist/Tests/liveLlmTest.js
 */
import { GeminiProvider } from "../Plugins/LLM/GeminiProvider.js";
import { LLMEngine } from "../Core/Intelligence/LLMEngine.js";
import { IntentEngine } from "../Core/Intent/IntentEngine.js";
import { EventBus } from "../Core/EventBus/EventBus.js";
import { PluginManager } from "../Core/PluginManager/PluginManager.js";
import { AppsPlugin } from "../Plugins/Apps/AppsPlugin.js";
import { MediaPlugin } from "../Plugins/Media/MediaPlugin.js";
import { TimePlugin } from "../Plugins/Time/TimePlugin.js";
import { CorePlugin } from "../Plugins/Core/CorePlugin.js";

async function runTests() {
    console.log("=== June AI: Live Gemini Provider Test ===\n");
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
        console.error("No GEMINI_API_KEY found in environment!");
        process.exit(1);
    }

    const provider = new GeminiProvider(apiKey, "gemini-3.5-flash");
    console.log(`[Test] Provider: ${provider.name}`);

    // ── Test 1: Basic Conversational Response (English) ──────────────────
    try {
        console.log("\n--- Test 1: Basic English Conversation ---");
        const msg = "Hello! Who are you?";
        console.log(`User: ${msg}`);
        const response = await provider.generateResponse([
            { role: "system", content: "You are June, a concise AI assistant." },
            { role: "user", content: msg }
        ]);
        console.log(`June: ${response}`);
        console.log("PASS: English conversational response");
    } catch (e: any) {
        console.error(`FAIL Test 1: ${e.message}`);
    }

    // ── Test 2: Hinglish ──────────────────────────────────────────────────
    try {
        console.log("\n--- Test 2: Hinglish/Hindi ---");
        const msg = "Aaj mausam kaisa hai aur tum kya kar rahi ho?";
        console.log(`User: ${msg}`);
        const response = await provider.generateResponse([
            { role: "system", content: "You are June, an AI assistant who speaks Hinglish." },
            { role: "user", content: msg }
        ]);
        console.log(`June: ${response}`);
        console.log("PASS: Hinglish response");
    } catch (e: any) {
        console.error(`FAIL Test 2: ${e.message}`);
    }

    // ── Set up LLMEngine + plugins for the remaining tests ────────────────
    const eventBus = new EventBus();
    const intentEngine = new IntentEngine(eventBus);
    const pluginManager = new PluginManager(intentEngine);
    pluginManager.registerPlugin(new AppsPlugin());
    pluginManager.registerPlugin(new MediaPlugin());
    pluginManager.registerPlugin(new TimePlugin());
    pluginManager.registerPlugin(new CorePlugin());

    const llmEngine = new LLMEngine(eventBus, intentEngine, provider);

    // ── Test 3: Executable intent — "spotify chala do" ───────────────────
    try {
        console.log("\n--- Test 3: Executable Intent (Hinglish) ---");
        const msg = "spotify chala do";
        console.log(`User: ${msg}`);
        const decision = await llmEngine.handleUnknownInput(msg);
        console.log(`LLMDecision: ${JSON.stringify(decision, null, 2)}`);
        if (decision?.type === "intent" && decision.intentName === "OpenAppIntent") {
            console.log("PASS: Correctly mapped to OpenAppIntent");
        } else {
            console.error(`FAIL: Expected OpenAppIntent, got ${JSON.stringify(decision)}`);
        }
    } catch (e: any) {
        console.error(`FAIL Test 3: ${e.message}`);
    }

    // ── Test 4: Conversational — "who are you" ────────────────────────────
    try {
        console.log("\n--- Test 4: Conversational (must NOT be PlayMediaIntent) ---");
        const msg = "who are you";
        console.log(`User: ${msg}`);
        const decision = await llmEngine.handleUnknownInput(msg);
        console.log(`LLMDecision: ${JSON.stringify(decision, null, 2)}`);
        if (decision?.type === "conversation" && decision.text) {
            console.log("PASS: Correctly produced conversation response");
        } else {
            console.error(`FAIL: Expected conversation, got ${JSON.stringify(decision)}`);
        }
    } catch (e: any) {
        console.error(`FAIL Test 4: ${e.message}`);
    }

    // ── Test 5: Unsupported capability — weather ─────────────────────────
    try {
        console.log("\n--- Test 5: Unsupported Capability (must NOT be PlayMediaIntent) ---");
        const msg = "acha ye btao how is the weather tomorrow in bareilly";
        console.log(`User: ${msg}`);
        const decision = await llmEngine.handleUnknownInput(msg);
        console.log(`LLMDecision: ${JSON.stringify(decision, null, 2)}`);
        if (decision?.type === "conversation" && decision.text) {
            console.log("PASS: Weather query correctly handled as conversation");
        } else {
            console.error(`FAIL: Expected conversation for weather query, got ${JSON.stringify(decision)}`);
        }
    } catch (e: any) {
        console.error(`FAIL Test 5: ${e.message}`);
    }

    // ── Test 6: Unsupported capability — Diwali ──────────────────────────
    try {
        console.log("\n--- Test 6: Unsupported Capability — Calendar Event ---");
        const msg = "can you tell me when is Diwali this year";
        console.log(`User: ${msg}`);
        const decision = await llmEngine.handleUnknownInput(msg);
        console.log(`LLMDecision: ${JSON.stringify(decision, null, 2)}`);
        if (decision?.type === "conversation" && decision.text) {
            console.log("PASS: Calendar query correctly handled as conversation");
        } else {
            console.error(`FAIL: Expected conversation for Diwali query, got ${JSON.stringify(decision)}`);
        }
    } catch (e: any) {
        console.error(`FAIL Test 6: ${e.message}`);
    }

    // ── Test 7: Executable intent — "youtube open kro" ───────────────────
    try {
        console.log("\n--- Test 7: Executable Intent (Hinglish 2) ---");
        const msg = "nhi ek kaam kro youtube open kro";
        console.log(`User: ${msg}`);
        const decision = await llmEngine.handleUnknownInput(msg);
        console.log(`LLMDecision: ${JSON.stringify(decision, null, 2)}`);
        if (decision?.type === "intent" && decision.intentName === "OpenAppIntent") {
            console.log("PASS: Correctly mapped to OpenAppIntent");
        } else {
            console.error(`FAIL: Expected OpenAppIntent for YouTube, got ${JSON.stringify(decision)}`);
        }
    } catch (e: any) {
        console.error(`FAIL Test 7: ${e.message}`);
    }

    // ── Test 8: Play media on YouTube ─────────────────────────────────────
    try {
        console.log("\n--- Test 8: Media Intent with App ---");
        const msg = "Can you please play Ektarfa by King on youtube";
        console.log(`User: ${msg}`);
        const decision = await llmEngine.handleUnknownInput(msg);
        console.log(`LLMDecision: ${JSON.stringify(decision, null, 2)}`);
        if (decision?.type === "intent" && decision.intentName === "PlayMediaIntent") {
            console.log("PASS: Correctly mapped to PlayMediaIntent");
        } else {
            console.error(`FAIL: Expected PlayMediaIntent, got ${JSON.stringify(decision)}`);
        }
    } catch (e: any) {
        console.error(`FAIL Test 8: ${e.message}`);
    }

    console.log("\n=== Live Test Complete ===");
    console.log("NOTE: No API keys were logged. Verify above output manually.");
}

runTests();
