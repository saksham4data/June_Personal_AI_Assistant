import { createJuneRuntime } from "./JuneRuntime.js";
import { GeminiProvider } from "../Plugins/LLM/GeminiProvider.js";
import * as readline from "readline";

console.log("\n  June AI - Initializing...\n");

const llmProvider = process.env.GEMINI_API_KEY ? new GeminiProvider(process.env.GEMINI_API_KEY, "gemini-3.5-flash") : undefined;
if (llmProvider) {
    console.log(`  [LLM] Connected to Gemini (gemini-3.5-flash)`);
} else {
    console.log(`  [LLM] No API key found. Running in offline/deterministic mode.`);
}

const runtime = createJuneRuntime({
    llmProvider: llmProvider,
    onSpeakResponse: (text) => {
        console.log(`  [June]: ${text}`);
    },
});

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
});

console.log("  Ready. Type a command (e.g., 'openapp', 'gettime') or 'exit' to quit.\n");

const promptUser = (): void => {
    rl.question("> ", (text) => {
        if (text.toLowerCase() === "exit") {
            console.log("\n  June AI shutting down. Goodbye.\n");
            runtime.shutdown().finally(() => {
                rl.close();
            });
            return;
        }

        runtime.publishUserInput(text, "cli");

        setTimeout(promptUser, 100);
    });
};

promptUser();
