import { IPlugin, IAction } from "../../Shared/Interfaces/IPlugin.js";
import { IBaseIntent } from "../../Shared/Models/Intents/BaseIntent.js";

/**
 * Media content words that identify a play/start/resume as a media action.
 * Used in the PlayMediaIntent pattern.
 */
const MEDIA_CONTENT = "(?:music|songs?|videos?|podcast|playlist|media|something|playback)";

export class MediaPlugin implements IPlugin {
    public name = "MediaPlugin";
    public version = "1.0.0";

    public getIntents(): IBaseIntent[] {
        return [
            {
                name: "PlayMediaIntent",
                confidence: 1.0,
                parameters: {},
                match: (normalizedText: string) => {
                    // Pattern: "play/start [some] <content> [on <app>]"
                    // Captures optional app name after "on".
                    // Examples: "play music", "start some music on Spotify", "play videos on YouTube"
                    const playRegex = new RegExp(
                        `^(?:play|start)\\s+(?:some\\s+)?${MEDIA_CONTENT}(?:\\s+on\\s+(.+))?$`,
                        "i"
                    );
                    let m = normalizedText.match(playRegex);
                    if (m) {
                        const app = m[1]?.trim();
                        return { matched: true, parameters: app ? { app } : {} };
                    }

                    // Pattern: "resume [<content>]"
                    // Examples: "resume", "resume music", "resume playback"
                    if (/^resume(?:\s+(?:music|playback|playing|songs?|videos?|podcast|media))?$/.test(normalizedText)) {
                        return { matched: true, parameters: {} };
                    }

                    // Legacy shortcuts preserved for backward compatibility
                    if (
                        normalizedText.includes("play media") ||
                        normalizedText === "playmedia" ||
                        normalizedText.includes("play something")
                    ) {
                        return { matched: true, parameters: {} };
                    }

                    return { matched: false };
                }
            },
            {
                name: "PauseMediaIntent",
                confidence: 1.0,
                parameters: {},
                match: (normalizedText: string) => {
                    // Pattern: "stop [the] <media content word>"
                    // Examples: "stop the music", "stop media", "stop playing", "stop playback"
                    if (/^stop(?:\s+(?:the\s+)?(?:music|media|playing|playback|song|video))?$/.test(normalizedText)) {
                        return { matched: true };
                    }

                    // Legacy shortcuts
                    if (normalizedText === "pause" || normalizedText === "pausemedia") {
                        return { matched: true };
                    }

                    return { matched: false };
                }
            }
        ];
    }

    public planIntent(intent: IBaseIntent): IAction[] | undefined {
        if (intent.name === "PlayMediaIntent") {
            const app = intent.parameters["app"] as string | undefined;
            // Pass app through so the platform adapter can target a specific app.
            // If no app was extracted, parameters are empty — adapter plays via default player.
            return [
                { actionName: "PlayMediaAction", parameters: app ? { app } : {} }
            ];
        }
        if (intent.name === "PauseMediaIntent") {
            return [
                { actionName: "PauseMediaAction", parameters: {} }
            ];
        }
        return undefined;
    }
}
