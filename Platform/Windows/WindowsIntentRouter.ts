import { DeterministicRouter, PlannedStep } from "../../Core/Executor/Executor.js";

/**
 * Deterministic router for local Windows-control commands (Plan 02, W4).
 *
 * Maps recognized phrasings to a single tool step, fully offline. It is
 * intentionally conservative: deictic targets ("open that") and compound
 * requests ("open chrome and close notepad") return null so the existing
 * pipeline's ambiguity handling still runs (augment, not replace).
 */

const DEICTIC = new Set(["it", "that", "this", "them", "those", "these"]);
const KNOWN_FOLDERS = new Set(["downloads", "documents", "desktop", "pictures", "music", "videos"]);

/**
 * Cheap pre-filter: does this utterance look like a local-control command?
 * Used to decide whether to spend an LLM planner call on a deterministic miss,
 * so non-control input ("what time is it", "hello") is never sent to the model.
 */
const CONTROL_HINT =
    /\b(open|launch|run|start|boot|fire\s*up|bring\s*up|close|quit|kill|lock|sleep|suspend|shut\s*down|mute|unmute|volume|louder|quieter|turn\s+(?:it\s+)?(?:up|down)|play|pause|resume|stop)\b/i;

export function looksLikeControlCommand(utterance: string): boolean {
    return CONTROL_HINT.test(utterance);
}

function isCompound(s: string): boolean {
    return /\b(and|then|also)\b/i.test(s) || /[,;]/.test(s);
}

function looksLikeUrl(t: string): boolean {
    const s = t.trim();
    if (/^https?:\/\//i.test(s)) return true;
    if (/^www\./i.test(s)) return true;
    return /^[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(s);
}

export class WindowsIntentRouter implements DeterministicRouter {
    route(utterance: string): PlannedStep | null {
        const text = utterance.trim();
        const lower = text.toLowerCase();

        // Volume
        if (/^(?:mute|unmute)\b/.test(lower)) {
            return { tool: "Volume", parameters: { action: "mute" } };
        }
        let m =
            lower.match(/^(?:turn\s+)?(?:the\s+)?volume\s+(up|down)\b/) ||
            lower.match(/^turn\s+(up|down)\s+(?:the\s+)?volume\b/) ||
            lower.match(/^(louder|quieter)\b/);
        if (m && m[1]) {
            const g = m[1];
            const action = g === "louder" ? "up" : g === "quieter" ? "down" : g;
            return { tool: "Volume", parameters: { action } };
        }

        // Lock / Sleep (destructive; gated by the executor)
        if (/^lock(?:\s+(?:the\s+)?(?:screen|pc|computer|workstation|session))?\s*$/.test(lower)) {
            return { tool: "LockScreen" };
        }
        if (/^(?:sleep|suspend)(?:\s+(?:the\s+)?(?:pc|computer|laptop))?\s*$/.test(lower)) {
            return { tool: "Sleep" };
        }

        // Close (destructive)
        m = text.match(/^(?:close|quit|kill)\s+(.+)$/i);
        if (m && m[1]) {
            const target = m[1].trim();
            if (DEICTIC.has(target.toLowerCase()) || isCompound(target)) return null;
            return { tool: "CloseApp", parameters: { app: target } };
        }

        // Open / launch (apps, folders, URLs)
        m = text.match(/^(?:open|launch|run|fire up|open up|boot up|bring up)\s+(.+)$/i);
        if (m && m[1]) {
            const target = m[1].trim();
            const tl = target.toLowerCase();
            if (DEICTIC.has(tl) || isCompound(target)) return null;
            if (looksLikeUrl(target) || KNOWN_FOLDERS.has(tl)) {
                return { tool: "OpenPath", parameters: { target } };
            }
            return { tool: "OpenApp", parameters: { app: target } };
        }

        return null;
    }
}
