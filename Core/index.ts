import { createJuneRuntime } from "./JuneRuntime.js";
import * as readline from "readline";

console.log("\n  June AI - Initializing...\n");

const runtime = createJuneRuntime({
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
