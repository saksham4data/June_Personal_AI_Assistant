import { createJuneRuntime } from "./JuneRuntime.js";
import { GeminiProvider } from "../Plugins/LLM/GeminiProvider.js";
import * as readline from "readline";

console.log("\n  June AI - Initializing...\n");

const llmProvider = process.env.GEMINI_API_KEY ? new GeminiProvider(process.env.GEMINI_API_KEY, process.env.GEMINI_MODEL) : undefined;
if (llmProvider) {
    console.log(`  [LLM] Connected to ${llmProvider.name}`);
} else {
    console.log(`  [LLM] No API key found. Running in offline/deterministic mode.`);
}

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
});

// Confirmation prompt for destructive tools (close/lock/sleep).
const askYesNo = (question: string): Promise<boolean> =>
    new Promise((resolve) => {
        rl.question(question, (answer) => resolve(/^\s*(y|yes)\b/i.test(answer)));
    });

const runtime = createJuneRuntime({
    llmProvider: llmProvider,
    enableExecutor: true,
    // Local understanding: a deterministic miss that looks like a control command
    // is sent to the local llama-server (if LOCAL_LLM_URL is up). Degrades to the
    // deterministic path when no server is running.
    enableLocalPlanner: true,
    confirmationGate: {
        confirm: (tool) =>
            askYesNo(`  [June]: This will ${tool.description} Proceed? (yes/no) `),
    },
    onSpeakResponse: (text) => {
        console.log(`  [June]: ${text}`);
    },
});

console.log("  Ready. Type a command (e.g., 'openapp', 'gettime') or 'exit' to quit.\n");

const promptUser = (): void => {
    rl.question("> ", async (text) => {
        if (text.toLowerCase() === "exit") {
            console.log("\n  June AI shutting down. Goodbye.\n");
            await runtime.shutdown();
            rl.close();
            return;
        }

        try {
            await runtime.executeCommand(text, "cli");
        } catch (error) {
            console.error("  [CLI Error]:", error);
        }

        promptUser();
    });
};

promptUser();
