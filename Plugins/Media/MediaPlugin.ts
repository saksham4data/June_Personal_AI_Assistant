import { IPlugin, IAction } from "../../Shared/Interfaces/IPlugin.js";
import { IBaseIntent } from "../../Shared/Models/Intents/BaseIntent.js";
import { EntityNormalizer } from "../../Core/Intelligence/EntityNormalizer.js";

/**
 * Media content words that identify a play/start/resume as a media action.
 * Used in the PlayMediaIntent pattern.
 */
const MEDIA_CONTENT = "(?:music|songs?|videos?|podcast|playlist|media|something|playback)";

/**
 * Static mapping of common media app names to canonical Android package names.
 */
const KNOWN_MEDIA_PACKAGE_MAP: Record<string, string> = {
    spotify: "com.spotify.music",
    youtube: "com.google.android.youtube",
    "youtube music": "com.google.android.apps.youtube.music",
    youtubemusic: "com.google.android.apps.youtube.music",
    amazonmusic: "com.amazon.mp3",
    "amazon music": "com.amazon.mp3",
    apple: "com.apple.android.music",
    "apple music": "com.apple.android.music",
    applemusic: "com.apple.android.music",
    pandora: "com.pandora.android",
    soundcloud: "com.soundcloud.android",
    vlc: "org.videolan.vlc",
};

export class MediaPlugin implements IPlugin {
    public name = "MediaPlugin";
    public version = "1.0.0";

    public getIntents(): IBaseIntent[] {
        return [
            {
                name: "PlayMediaIntent",
                confidence: 1.0,
                parameters: {},
                llmExecutable: true,
                llmDescription: "Plays or resumes media, optionally targeting a specific app and/or artist, track or search query (e.g. play Twenty One Pilots on Spotify, play some music)",
                parametersSchema: {
                    type: "object",
                    properties: {
                        app: { type: "string", description: "Optional name of the app to play media on (e.g., spotify, youtube)" },
                        query: { type: "string", description: "Optional artist, track, or media query to search and play" }
                    }
                },
                match: (normalizedText: string) => {
                    // Pattern: "play/start [playing] [some/the] <content> [on <app>]"
                    // Examples: "can you play Twenty One Pilots on Spotify", "play music on spotify", "play Twenty One Pilots", "play music"
                    const prefixRegex = /^(?:(?:hey|hi|hello)\s+)?(?:(?:can|could|will)\s+you\s+)?(?:please\s+)?(?:play|start(?:\s+playing)?)\s+(.+)$/i;
                    const match = normalizedText.match(prefixRegex);
                    if (match && match[1]) {
                        let rest = match[1].trim();
                        let app: string | undefined;
                        let query: string | undefined;

                        const onAppMatch = rest.match(/^(?:(.*?)\s+)?on\s+([a-zA-Z0-9_\s]+)$/i);
                        if (onAppMatch) {
                            const rawTarget = onAppMatch[1]?.trim();
                            const rawApp = onAppMatch[2]?.trim();
                            if (rawApp) {
                                app = EntityNormalizer.normalizeEntity(rawApp);
                            }
                            rest = rawTarget || "";
                        }

                        const genericMediaRegex = /^(?:(?:some|the)\s+)?(?:music|songs?|videos?|podcast|playlist|media|something|playback)$/i;
                        if (rest.length > 0 && !genericMediaRegex.test(rest)) {
                            const cleanQuery = rest.replace(/^(?:some|the)\s+/i, "").trim();
                            if (cleanQuery.length > 0) {
                                query = cleanQuery;
                            }
                        }

                        const parameters: Record<string, any> = {};
                        if (app) parameters.app = app;
                        if (query) parameters.query = query;

                        return { matched: true, confidence: 1.0, parameters };
                    }

                    // Pattern: "resume [<content>]"
                    // Examples: "resume", "resume music", "resume playback"
                    if (/^(?:(?:hey|hi|hello)\s+)?(?:please\s+)?resume(?:\s+(?:music|playback|playing|songs?|videos?|podcast|media))?$/i.test(normalizedText)) {
                        return { matched: true, confidence: 1.0, parameters: {} };
                    }

                    // Legacy shortcuts preserved for backward compatibility
                    if (
                        normalizedText.includes("play media") ||
                        normalizedText === "playmedia" ||
                        normalizedText.includes("play something")
                    ) {
                        return { matched: true, confidence: 1.0, parameters: {} };
                    }

                    return { matched: false };
                }
            },
            {
                name: "PauseMediaIntent",
                confidence: 1.0,
                parameters: {},
                llmExecutable: true,
                llmDescription: "Pauses or stops the currently playing media.",
                parametersSchema: { type: "object", properties: {} },
                match: (normalizedText: string) => {
                    // Pattern: "stop [the] <media content word>"
                    // Examples: "stop the music", "stop media", "stop playing", "stop playback"
                    if (/^stop(?:\s+(?:the\s+)?(?:music|media|playing|playback|song|video))?$/.test(normalizedText)) {
                        return { matched: true };
                    }

                    // Pattern: "pause [the] [music/media/playback]"
                    // Examples: "pause", "pause music", "pause playback"
                    if (/^pause(?:\s+(?:the\s+)?(?:music|media|playback|song|video))?$/.test(normalizedText)) {
                        return { matched: true };
                    }

                    // Legacy shortcuts
                    if (normalizedText === "pause" || normalizedText === "pausemedia") {
                        return { matched: true };
                    }

                    return { matched: false };
                }
            },
            {
                name: "NextTrackIntent",
                confidence: 1.0,
                parameters: {},
                llmExecutable: true,
                llmDescription: "Skips to the next song or media track.",
                parametersSchema: { type: "object", properties: {} },
                match: (normalizedText: string) => {
                    // Pattern: "next [song/track/music]", "skip [song/track/this song]"
                    // Examples: "next song", "next track", "skip song", "skip this track", "next"
                    if (/^(?:next|skip)(?:\s+(?:this\s+)?(?:song|track|music|audio))?$/i.test(normalizedText)) {
                        return { matched: true, parameters: {} };
                    }
                    return { matched: false };
                }
            },
            {
                name: "PreviousTrackIntent",
                confidence: 1.0,
                parameters: {},
                llmExecutable: true,
                llmDescription: "Goes back to the previous song or media track.",
                parametersSchema: { type: "object", properties: {} },
                match: (normalizedText: string) => {
                    // Pattern: "previous [song/track]", "prior track", "go back"
                    // Examples: "previous song", "previous track", "prev track", "go back"
                    if (/^(?:previous|prior|prev)(?:\s+(?:this\s+)?(?:song|track|music|audio))?$/i.test(normalizedText) || normalizedText === "go back") {
                        return { matched: true, parameters: {} };
                    }
                    return { matched: false };
                }
            }
        ];
    }

    public planIntent(intent: IBaseIntent): IAction[] | undefined {
        if (intent.name === "PlayMediaIntent") {
            const app = intent.parameters["app"] as string | undefined;
            const query = intent.parameters["query"] as string | undefined;
            const parameters: Record<string, any> = {};
            if (app) {
                parameters.app = app;
                const normalizedApp = app.toLowerCase().trim();
                const packageName = KNOWN_MEDIA_PACKAGE_MAP[normalizedApp];
                if (packageName) {
                    parameters.packageName = packageName;
                }
            }
            if (query) {
                parameters.query = query;
            }
            return [
                { actionName: "PlayMediaAction", parameters }
            ];
        }
        if (intent.name === "PauseMediaIntent") {
            return [
                { actionName: "PauseMediaAction", parameters: {} }
            ];
        }
        if (intent.name === "NextTrackIntent") {
            return [
                { actionName: "NextTrackAction", parameters: {} }
            ];
        }
        if (intent.name === "PreviousTrackIntent") {
            return [
                { actionName: "PreviousTrackAction", parameters: {} }
            ];
        }
        return undefined;
    }
}
