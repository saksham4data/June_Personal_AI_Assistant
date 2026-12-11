import { createJuneRuntime } from "./JuneRuntime.js";
import { GeminiProvider } from "../Plugins/LLM/GeminiProvider.js";
import { LocalLLMProvider } from "../Plugins/LLM/LocalLLMProvider.js";
import { ILLMProvider } from "../Shared/Interfaces/ILLMProvider.js";
import * as readline from "readline";

console.log("\n  June AI - Initializing...\n");

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q: string): Promise<string> =>
    new Promise((resolve) => rl.question(q, resolve));
const askYesNo = async (q: string): Promise<boolean> => /^\s*(y|yes)\b/i.test(await ask(q));

async function main(): Promise<void> {
    // Cloud brain (Gemini) — on only if a key is configured.
    const gemini = process.env.GEMINI_API_KEY
        ? new GeminiProvider(process.env.GEMINI_API_KEY, process.env.GEMINI_MODEL)
        : undefined;
    console.log(gemini ? `  [LLM] Cloud: ${gemini.name}` : `  [LLM] No API key — cloud disabled.`);

    // Local brain (Qwen via llama-server) — the USER decides. June does NOT launch
    // the server; start llama-server yourself, then answer yes.
    let local: LocalLLMProvider | undefined;
    if (await askYesNo("  Use the local Qwen model too? (start llama-server first) [y/N] ")) {
        local = new LocalLLMProvider({ url: process.env.LOCAL_LLM_URL });
        const healthy = await local.checkHealth();
        if (healthy) {
            console.log(`  [LLM] Local: ${local.name} (healthy)`);
        } else {
            const url = process.env.LOCAL_LLM_URL ?? "http://127.0.0.1:8080";
            console.log(`  [LLM] Local model not reachable at ${url} — is llama-server running? Continuing without it.`);
            local = undefined;
        }
    }

    // Conversational brain: cloud first (fast), local as the fallback when present,
    // so a cloud timeout answers from the local model instead of giving up.
    const providers: ILLMProvider[] = [];
    if (gemini) providers.push(gemini);
    if (local) providers.push(local);

    const runtime = createJuneRuntime({
        llmProviders: providers.length > 1 ? providers : undefined,
        llmProvider: providers.length === 1 ? providers[0] : undefined,
        enableExecutor: true,
        // Local command-planning only when the user opted in and the server is healthy.
        enableLocalPlanner: !!local,
        plannerProvider: local,
        confirmationGate: {
            confirm: (tool) => askYesNo(`  [June]: This will ${tool.description} Proceed? (yes/no) `),
        },
        onSpeakResponse: (text) => console.log(`  [June]: ${text}`),
    });

    if (providers.length === 0) {
        console.log(`  [LLM] No cloud or local model — running in offline/deterministic mode.`);
    }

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
}

void main();
