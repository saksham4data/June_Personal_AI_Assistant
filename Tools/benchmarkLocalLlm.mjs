#!/usr/bin/env node
/**
 * benchmarkLocalLlm.mjs — Plan 04 W4 (audit 5C).
 *
 * Measures the local model's tool-mapping quality and latency on the owner's
 * hardware, using the SAME prompt and tool catalog the LlmToolPlanner uses.
 * Read-only against a running llama-server; not part of `npm test`.
 *
 * Usage:
 *   node Tools/benchmarkLocalLlm.mjs [http://127.0.0.1:8080]
 *
 * Reports: per-case latency + chosen tool, p50/p95 latency, and tool-selection
 * accuracy against an expected-tool eval slice. Zero dependencies (fetch only).
 */

const url = (process.argv[2] ?? process.env.LOCAL_LLM_URL ?? "http://127.0.0.1:8080").replace(/\/+$/, "");

// The real tool catalog (names/descriptions mirror Platform/Windows/WindowsControlTools).
const TOOLS = [
    { name: "OpenApp", description: "Launch an installed Windows application by name (e.g. chrome, spotify, whatsapp).", parameters: { app: { type: "string" } }, destructive: false },
    { name: "OpenPath", description: "Open a folder (e.g. downloads) or a website URL in the default app.", parameters: { target: { type: "string" } }, destructive: false },
    { name: "Volume", description: "Change system volume up/down or mute/unmute.", parameters: { action: { type: "string" } }, destructive: false },
    { name: "CloseApp", description: "Force-close a running application by name.", parameters: { app: { type: "string" } }, destructive: true },
    { name: "LockScreen", description: "Lock the workstation.", parameters: {}, destructive: true },
    { name: "Sleep", description: "Put the computer to sleep.", parameters: {}, destructive: true },
];

// Eval slice: (utterance -> expected tool, or null when none should fit).
const CASES = [
    ["start chrome", "OpenApp"],
    ["can you launch brave", "OpenApp"],
    ["what about notepad", "OpenApp"],
    ["fire up spotify", "OpenApp"],
    ["open my downloads folder", "OpenPath"],
    ["go to github.com", "OpenPath"],
    ["turn it down", "Volume"],
    ["mute the sound", "Volume"],
    ["close whatsapp", "CloseApp"],
    ["lock my pc", "LockScreen"],
    ["put the computer to sleep", "Sleep"],
    ["what's the weather like", null],
];

const SCHEMA = {
    type: "object",
    properties: { tool: { type: ["string", "null"] }, parameters: { type: "object" } },
    required: ["tool"],
};
const catalog = TOOLS.map((t) => `- ${t.name}: ${t.description} params=${JSON.stringify(t.parameters)}${t.destructive ? " [destructive]" : ""}`).join("\n");
const system =
    "You convert a user request into exactly one tool call for a Windows assistant. " +
    "Choose the single best tool from the catalog and fill its parameters from the request. " +
    "If no tool fits the request, return tool = null. Never invent a tool name.\n\nTOOLS:\n" + catalog;

async function ask(utterance) {
    const t0 = performance.now();
    const res = await fetch(`${url}/v1/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            messages: [{ role: "system", content: system }, { role: "user", content: utterance }],
            temperature: 0.1,
            response_format: { type: "json_schema", json_schema: { schema: SCHEMA } },
        }),
    });
    const ms = performance.now() - t0;
    const data = await res.json();
    let tool = "(parse-error)";
    try { tool = JSON.parse(data.choices?.[0]?.message?.content ?? "{}").tool ?? "null"; } catch { /* keep */ }
    return { ms, tool };
}

function pct(sorted, p) {
    if (sorted.length === 0) return 0;
    const i = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
    return sorted[i];
}

(async () => {
    try {
        const h = await fetch(`${url}/health`);
        if (!h.ok) throw new Error(`health ${h.status}`);
    } catch (e) {
        console.error(`No llama-server at ${url} (${e.message}). Start it first (see .env.example).`);
        process.exit(1);
    }

    console.log(`Local LLM benchmark against ${url}\n`);
    console.log(`utterance                      | ms     | tool        | expected    | ok`);
    console.log(`------------------------------------------------------------------------`);
    const lats = [];
    let correct = 0;
    for (const [utt, expected] of CASES) {
        const { ms, tool } = await ask(utt);
        lats.push(ms);
        const ok = (expected === null ? tool === "null" : tool === expected);
        if (ok) correct++;
        console.log(`${utt.padEnd(30)} | ${ms.toFixed(0).padStart(6)} | ${String(tool).padEnd(11)} | ${String(expected ?? "null").padEnd(11)} | ${ok ? "y" : "N"}`);
    }
    const sorted = [...lats].sort((a, b) => a - b);
    console.log(`\naccuracy: ${correct}/${CASES.length} (${((100 * correct) / CASES.length).toFixed(0)}%)`);
    console.log(`latency ms: p50=${pct(sorted, 50).toFixed(0)}  p95=${pct(sorted, 95).toFixed(0)}  min=${sorted[0].toFixed(0)}  max=${sorted[sorted.length - 1].toFixed(0)}`);
})();
