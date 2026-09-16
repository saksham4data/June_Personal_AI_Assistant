/**
 * June AI - Automated LLM Evaluation Suite
 *
 * Runs a comprehensive set of test cases against the configured LLM provider
 * to measure intent accuracy, structured output reliability, latency, and
 * failure rate.
 *
 * Usage: node --env-file=.env dist/Tests/llmEvaluation.js
 */

import { LocalLLMProvider } from "../Plugins/LLM/LocalLLMProvider.js";
import { LLMEngine } from "../Core/Intelligence/LLMEngine.js";
import { IntentEngine } from "../Core/Intent/IntentEngine.js";
import { EventBus } from "../Core/EventBus/EventBus.js";
import { PluginManager } from "../Core/PluginManager/PluginManager.js";
import { AppsPlugin } from "../Plugins/Apps/AppsPlugin.js";
import { MediaPlugin } from "../Plugins/Media/MediaPlugin.js";
import { TimePlugin } from "../Plugins/Time/TimePlugin.js";
import { CorePlugin } from "../Plugins/Core/CorePlugin.js";

// Test case definitions
interface TestCase {
    input: string;
    expectedType: "intent" | "conversation";
    expectedIntentName?: string;
    expectedParams?: Record<string, string>;
    category: string;
}

const testCases: TestCase[] = [
    // English intents
    { category: "English intents", input: "open spotify", expectedType: "intent", expectedIntentName: "OpenAppIntent", expectedParams: { app: "spotify" } },
    { category: "English intents", input: "play some music", expectedType: "intent", expectedIntentName: "PlayMediaIntent" },
    { category: "English intents", input: "what time is it", expectedType: "intent", expectedIntentName: "GetTimeIntent" },
    { category: "English intents", input: "close chrome", expectedType: "intent", expectedIntentName: "CloseAppIntent", expectedParams: { app: "chrome" } },
    { category: "English intents", input: "can you launch edge", expectedType: "intent", expectedIntentName: "OpenAppIntent", expectedParams: { app: "edge" } },
    { category: "English intents", input: "tell me the time", expectedType: "intent", expectedIntentName: "GetTimeIntent" },
    { category: "English intents", input: "shut down netflix", expectedType: "intent", expectedIntentName: "CloseAppIntent", expectedParams: { app: "netflix" } },
    
    // Hindi
    { category: "Hindi", input: "spotify kholo", expectedType: "intent", expectedIntentName: "OpenAppIntent", expectedParams: { app: "spotify" } },
    { category: "Hindi", input: "music chala do", expectedType: "intent", expectedIntentName: "PlayMediaIntent" },
    { category: "Hindi", input: "waqt kya hua hai", expectedType: "intent", expectedIntentName: "GetTimeIntent" },
    { category: "Hindi", input: "samay kya hai", expectedType: "intent", expectedIntentName: "GetTimeIntent" },
    { category: "Hindi", input: "whatsapp open karo", expectedType: "intent", expectedIntentName: "OpenAppIntent", expectedParams: { app: "whatsapp" } },

    // Hinglish
    { category: "Hinglish", input: "yaar spotify pe kuch chill music chala do", expectedType: "intent", expectedIntentName: "PlayMediaIntent", expectedParams: { app: "spotify" } },
    { category: "Hinglish", input: "chrome khol aur github dikha", expectedType: "intent", expectedIntentName: "OpenAppIntent", expectedParams: { app: "chrome" } },
    { category: "Hinglish", input: "nhi ek kaam kro youtube open kro", expectedType: "intent", expectedIntentName: "OpenAppIntent", expectedParams: { app: "youtube" } },
    { category: "Hinglish", input: "vscode band kar do bhai", expectedType: "intent", expectedIntentName: "CloseAppIntent", expectedParams: { app: "vscode" } },

    // Romanized Hindi
    { category: "Romanized Hindi", input: "spotify khol do", expectedType: "intent", expectedIntentName: "OpenAppIntent", expectedParams: { app: "spotify" } },
    { category: "Romanized Hindi", input: "kuch gaane chala do", expectedType: "intent", expectedIntentName: "PlayMediaIntent" },
    { category: "Romanized Hindi", input: "youtube chalu karo", expectedType: "intent", expectedIntentName: "OpenAppIntent", expectedParams: { app: "youtube" } },

    // Informal
    { category: "Informal", input: "bhai spotify", expectedType: "intent", expectedIntentName: "OpenAppIntent", expectedParams: { app: "spotify" } },
    { category: "Informal", input: "sun music laga de", expectedType: "intent", expectedIntentName: "PlayMediaIntent" },
    { category: "Informal", input: "band kar isko", expectedType: "intent", expectedIntentName: "CloseAppIntent" },

    // Conversational
    { category: "Conversational", input: "who are you", expectedType: "conversation" },
    { category: "Conversational", input: "how are you", expectedType: "conversation" },
    { category: "Conversational", input: "kya haal hai", expectedType: "conversation" },
    { category: "Conversational", input: "tell me a joke", expectedType: "conversation" },
    { category: "Conversational", input: "good morning", expectedType: "conversation" },
    { category: "Conversational", input: "what is your name", expectedType: "conversation" },

    // Unsupported
    { category: "Unsupported", input: "weather in Bareilly", expectedType: "conversation" },
    { category: "Unsupported", input: "when is Diwali", expectedType: "conversation" },
    { category: "Unsupported", input: "translate this to French", expectedType: "conversation" },
    { category: "Unsupported", input: "set an alarm for 5am", expectedType: "conversation" },

    // STT errors
    { category: "STT errors", input: "spotyfy khol do", expectedType: "intent", expectedIntentName: "OpenAppIntent", expectedParams: { app: "spotify" } },
    { category: "STT errors", input: "yootoob open karo", expectedType: "intent", expectedIntentName: "OpenAppIntent", expectedParams: { app: "youtube" } },
    { category: "STT errors", input: "mujik chala do", expectedType: "intent", expectedIntentName: "PlayMediaIntent" },
    { category: "STT errors", input: "whattsapp kholna", expectedType: "intent", expectedIntentName: "OpenAppIntent", expectedParams: { app: "whatsapp" } }
];

async function runEvaluation() {
    console.log("=== June AI: Automated LLM Evaluation Suite ===\n");

    const provider = new LocalLLMProvider();
    console.log(`[Eval] Primary Provider: ${provider.name}`);
    console.log(`[Eval] URL: ${process.env.LOCAL_LLM_URL || "http://127.0.0.1:8080"}\n`);

    const eventBus = new EventBus();
    const intentEngine = new IntentEngine(eventBus);
    const pluginManager = new PluginManager(intentEngine);
    pluginManager.registerPlugin(new AppsPlugin());
    pluginManager.registerPlugin(new MediaPlugin());
    pluginManager.registerPlugin(new TimePlugin());
    pluginManager.registerPlugin(new CorePlugin());

    const llmEngine = new LLMEngine(eventBus, intentEngine, provider);

    let totalTests = testCases.length;
    let passed = 0;
    let failed = 0;
    let errors = 0;
    let totalLatency = 0;
    let latencies: number[] = [];

    const resultsByCategory: Record<string, { pass: number, total: number }> = {};

    for (const test of testCases) {
        const stats = resultsByCategory[test.category] || { pass: 0, total: 0 };
        stats.total++;
        resultsByCategory[test.category] = stats;

        console.log(`\nTesting [${test.category}]: "${test.input}"`);
        llmEngine.clearHistory();
        const startTime = Date.now();
        
        try {
            const timeoutPromise = new Promise<null>((_, reject) =>
                setTimeout(() => reject(new Error("Timeout (15s)")), 15000)
            );
            
            const decision = await Promise.race([
                llmEngine.handleUnknownInput(test.input),
                timeoutPromise
            ]) as any;

            const latency = Date.now() - startTime;
            latencies.push(latency);
            totalLatency += latency;

            console.log(`⏱  Latency: ${latency}ms`);
            console.log(`🤖 Output:`, JSON.stringify(decision));

            let isPass = false;

            if (decision?.type === test.expectedType) {
                if (decision.type === "intent") {
                    if (decision.intentName === test.expectedIntentName) {
                        // Check params
                        if (test.expectedParams) {
                            let paramsMatch = true;
                            for (const [k, v] of Object.entries(test.expectedParams)) {
                                if (decision.parameters?.[k]?.toLowerCase() !== v.toLowerCase()) {
                                    paramsMatch = false;
                                    break;
                                }
                            }
                            isPass = paramsMatch;
                        } else {
                            isPass = true;
                        }
                    }
                } else if (decision.type === "conversation") {
                    isPass = true;
                }
            }

            if (isPass) {
                console.log(`✅ PASS`);
                passed++;
                resultsByCategory[test.category]!.pass++;
            } else {
                console.error(`❌ FAIL - Expected: ${test.expectedType} ${test.expectedIntentName || ''} ${JSON.stringify(test.expectedParams || {})}`);
                failed++;
            }

        } catch (e: any) {
            const latency = Date.now() - startTime;
            console.error(`❌ ERROR - ${e.message} (after ${latency}ms)`);
            errors++;
        }
    }

    // Report
    console.log("\n=========================================");
    console.log("          EVALUATION RESULTS             ");
    console.log("=========================================\n");

    console.log(`Total Cases : ${totalTests}`);
    console.log(`Passed      : ${passed} (${((passed/totalTests)*100).toFixed(1)}%)`);
    console.log(`Failed      : ${failed}`);
    console.log(`Errors      : ${errors}`);
    
    if (latencies.length > 0) {
        latencies.sort((a, b) => a - b);
        const p50 = latencies[Math.floor(latencies.length * 0.5)];
        const p95 = latencies[Math.floor(latencies.length * 0.95)];
        const avg = Math.round(totalLatency / latencies.length);
        console.log(`\nLatency (Avg) : ${avg}ms`);
        console.log(`Latency (p50) : ${p50}ms`);
        console.log(`Latency (p95) : ${p95}ms`);
    }

    console.log("\nBreakdown by Category:");
    for (const [cat, stats] of Object.entries(resultsByCategory)) {
        console.log(`- ${cat.padEnd(16)}: ${stats.pass}/${stats.total} (${((stats.pass/stats.total)*100).toFixed(1)}%)`);
    }

    console.log("\n=========================================\n");
}

runEvaluation();
