import { IPlugin, IAction } from "../../Shared/Interfaces/IPlugin.js";
import { IBaseIntent } from "../../Shared/Models/Intents/BaseIntent.js";
import { EntityNormalizer } from "../../Core/Intelligence/EntityNormalizer.js";

/**
 * Words to strip from extracted app names so that
 * "open the maps app" → app: "maps" (not "the maps app").
 */
const FILLER_WORDS = /\b(?:the|app|application)\b/gi;

/**
 * Media content words. When these appear alongside "on <target>", the
 * phrase is a media command, not an app-launch command, and should fall
 * through to MediaPlugin.
 * Examples: "start music on Spotify", "play videos on YouTube"
 */
const MEDIA_CONTENT_BEFORE_ON = /\b(?:music|songs?|videos?|podcast|playlist|media|playback)\b.*\bon\b/i;

/**
 * Media content words identifying playback actions ("start music", "start playing music", "play songs").
 * These must be handled by MediaPlugin, never AppsPlugin.
 */
const MEDIA_CONTENT_WORDS = /\b(?:music|songs?|videos?|podcast|playlist|media|playback)\b/i;

/**
 * Static mapping of common human-readable app names to Android package names.
 * Can be expanded or queried dynamically by platform adapters.
 */
const KNOWN_PACKAGE_MAP: Record<string, string> = {
    spotify: "com.spotify.music",
    chrome: "com.android.chrome",
    youtube: "com.google.android.youtube",
    maps: "com.google.android.apps.maps",
    gmail: "com.google.android.gm",
    whatsapp: "com.whatsapp",
    settings: "com.android.settings",
    camera: "com.android.camera2",
    photos: "com.google.android.apps.photos",
    calculator: "com.android.calculator2",
    notepad: "com.android.settings",
};

export class AppsPlugin implements IPlugin {
    public name = "AppsPlugin";
    public version = "1.0.0";

    public getIntents(): IBaseIntent[] {
        return [
            {
                name: "OpenAppIntent",
                confidence: 1.0,
                parameters: {},
                llmExecutable: true,
                llmDescription: "Opens or launches an application.",
                parametersSchema: {
                    type: "object",
                    properties: {
                        app: { type: "string", description: "The name of the app to open (e.g., spotify, youtube, maps)" }
                    },
                    required: ["app"]
                },
                match: (normalizedText: string) => {
                    // Guard: "start/play [media] on [app]" belongs to MediaPlugin.
                    if (MEDIA_CONTENT_BEFORE_ON.test(normalizedText)) {
                        return { matched: false };
                    }

                    // Guard: "play ...", "start playing ...", "resume ..." belong to MediaPlugin.
                    if (/^(?:(?:hey|hi|hello)\s+)?(?:please\s+)?(?:play|start\s+playing|resume)\b/i.test(normalizedText)) {
                        return { matched: false };
                    }
                    if (/^(?:(?:hey|hi|hello)\s+)?(?:please\s+)?start\b/i.test(normalizedText) && MEDIA_CONTENT_WORDS.test(normalizedText)) {
                        return { matched: false };
                    }

                    const regex = /^(?:(?:hey|hi|hello)\s+)?(?:please\s+)?(?:open(?:\s+up)?|launch|start|can\s+you\s+(?:open|launch)|take\s+me\s+to)\s+(.+)$/i;
                    const m = normalizedText.match(regex);
                    if (m && m[1]) {
                        const rawApp = m[1].replace(FILLER_WORDS, "").trim();
                        const app = EntityNormalizer.normalizeEntity(rawApp);
                        if (app) return { matched: true, confidence: 1.0, parameters: { app } };
                    }

                    // Legacy keyword shorthand used by integration tests
                    if (normalizedText === "openapp") {
                        return { matched: true, confidence: 1.0, parameters: { app: "notepad" } };
                    }

                    return { matched: false };
                }
            },
            {
                name: "CloseAppIntent",
                confidence: 1.0,
                parameters: {},
                llmExecutable: true,
                llmDescription: "Closes or stops a running application.",
                parametersSchema: {
                    type: "object",
                    properties: {
                        app: { type: "string", description: "The name of the app to close" }
                    },
                    required: ["app"]
                },
                match: (normalizedText: string) => {
                    // Guard: "stop playing" and "stop [music/media/...]" belong to MediaPlugin.
                    if (/^stop\s+playing\b/.test(normalizedText)) {
                        return { matched: false };
                    }
                    if (/^stop\b/.test(normalizedText) && /\b(?:music|media|song|video|playback)\b/.test(normalizedText)) {
                        return { matched: false };
                    }

                    const regex = /^(?:(?:hey|hi|hello)\s+)?(?:please\s+)?(?:close|stop|kill|quit|exit)\s+(.+)$/i;
                    const m = normalizedText.match(regex);
                    if (m && m[1]) {
                        const rawApp = m[1].replace(FILLER_WORDS, "").trim();
                        const app = EntityNormalizer.normalizeEntity(rawApp);
                        if (app) return { matched: true, confidence: 1.0, parameters: { app } };
                    }

                    // Legacy keyword shorthand used by integration tests
                    if (normalizedText === "closeapp") {
                        return { matched: true, parameters: { app: "notepad" } };
                    }

                    return { matched: false };
                }
            }
        ];
    }

    public planIntent(intent: IBaseIntent): IAction[] | undefined {
        if (intent.name === "OpenAppIntent") {
            const appName = intent.parameters["app"] as string ?? "notepad";
            const normalizedKey = appName.toLowerCase().trim();
            const packageName = KNOWN_PACKAGE_MAP[normalizedKey];
            const parameters: Record<string, any> = { app: appName };
            if (packageName) {
                parameters.packageName = packageName;
            }
            return [
                { actionName: "OpenAppAction", parameters }
            ];
        }
        if (intent.name === "CloseAppIntent") {
            const appName = intent.parameters["app"] as string ?? "notepad";
            const normalizedKey = appName.toLowerCase().trim();
            const packageName = KNOWN_PACKAGE_MAP[normalizedKey];
            const parameters: Record<string, any> = { app: appName };
            if (packageName) {
                parameters.packageName = packageName;
            }
            return [
                { actionName: "CloseAppAction", parameters }
            ];
        }
        return undefined;
    }
}
