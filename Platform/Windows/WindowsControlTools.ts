import { execFile } from "child_process";
import { join } from "path";
import { Tool, ToolResult } from "../../Core/Executor/ToolRegistry.js";
import { AppResolver } from "./AppResolver.js";
import { createLogger, Logger } from "../../Core/Logging/Logger.js";

/**
 * Windows control tools (Plan 02, W3).
 *
 * Every tool runs through an injected CommandRunner, so the whole set is
 * testable offline: tests pass a fake runner that records calls instead of
 * launching, killing, or locking anything. The real runner uses execFile with
 * argument arrays (never a shell string with interpolation).
 */

export interface CommandRunner {
    run(file: string, args: string[]): Promise<{ ok: boolean; error?: string }>;
}

export const realCommandRunner: CommandRunner = {
    run(file, args) {
        return new Promise((resolve) => {
            execFile(file, args, (error) => {
                if (error) resolve({ ok: false, error: error.message });
                else resolve({ ok: true });
            });
        });
    },
};

const KNOWN_FOLDERS: Record<string, string> = {
    downloads: "Downloads",
    documents: "Documents",
    desktop: "Desktop",
    pictures: "Pictures",
    music: "Music",
    videos: "Videos",
};

function looksLikeUrl(target: string): boolean {
    const t = target.trim();
    if (/^https?:\/\//i.test(t)) return true;
    if (/^www\./i.test(t)) return true;
    // bare domain like github.com (no spaces, has a dot + tld-ish tail)
    return /^[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(t);
}

function toUrl(target: string): string {
    const t = target.trim();
    return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

export interface WindowsControlDeps {
    resolver?: AppResolver;
    runner?: CommandRunner;
    logger?: Logger;
    userProfile?: string;
}

export function createWindowsControlTools(deps: WindowsControlDeps = {}): Tool[] {
    const resolver = deps.resolver ?? new AppResolver();
    const runner = deps.runner ?? realCommandRunner;
    const logger = deps.logger ?? createLogger("WindowsControl");
    const userProfile = deps.userProfile ?? process.env["USERPROFILE"] ?? "";

    const openApp: Tool = {
        name: "OpenApp",
        description: "Launch an installed Windows application by name (e.g. chrome, spotify, whatsapp).",
        parameters: { app: { type: "string", description: "Application name" } },
        destructive: false,
        async run(params): Promise<ToolResult> {
            const app = String(params["app"] ?? "").trim();
            if (!app) return { success: false, message: "Which app should I open?", error: "missing_app" };
            const resolved = resolver.resolve(app);
            if (!resolved) {
                return { success: false, message: `I couldn't find an app called "${app}".`, error: "app_not_found" };
            }
            const res = await runner.run("cmd.exe", ["/c", "start", "", resolved.path]);
            if (!res.ok) {
                logger.error(`launch failed for ${resolved.name}: ${res.error}`);
                return { success: false, message: `I couldn't open ${resolved.name}.`, error: res.error };
            }
            return { success: true, message: `Opening ${resolved.name}.`, data: { app: resolved.name } };
        },
    };

    const openPath: Tool = {
        name: "OpenPath",
        description: "Open a folder (e.g. downloads) or a website URL in the default app.",
        parameters: { target: { type: "string", description: "Folder name, path, or URL" } },
        destructive: false,
        async run(params): Promise<ToolResult> {
            const target = String(params["target"] ?? "").trim();
            if (!target) return { success: false, message: "What should I open?", error: "missing_target" };

            if (looksLikeUrl(target)) {
                const url = toUrl(target);
                const res = await runner.run("cmd.exe", ["/c", "start", "", url]);
                return res.ok
                    ? { success: true, message: `Opening ${url}.` }
                    : { success: false, message: `I couldn't open ${url}.`, error: res.error };
            }

            const folderKey = target.toLowerCase();
            let path = target;
            if (KNOWN_FOLDERS[folderKey] && userProfile) {
                path = join(userProfile, KNOWN_FOLDERS[folderKey]!);
            }
            const res = await runner.run("explorer.exe", [path]);
            // explorer.exe can return non-zero even on success; treat launch attempt as success unless it clearly errored
            return res.ok || res.error === undefined
                ? { success: true, message: `Opening ${target}.` }
                : { success: false, message: `I couldn't open ${target}.`, error: res.error };
        },
    };

    const volume: Tool = {
        name: "Volume",
        description: "Adjust system volume: action 'up', 'down', or 'mute' (mute toggles).",
        parameters: {
            action: { type: "string", enum: ["up", "down", "mute"] },
            steps: { type: "number", description: "How many increments for up/down (default 4)" },
        },
        destructive: false,
        async run(params): Promise<ToolResult> {
            const action = String(params["action"] ?? "").toLowerCase();
            const codeByAction: Record<string, number> = { up: 175, down: 174, mute: 173 };
            const code = codeByAction[action];
            if (!code) return { success: false, message: "I can turn the volume up, down, or mute it.", error: "bad_action" };

            const rawSteps = Number(params["steps"]);
            const steps = action === "mute" ? 1 : Math.min(Math.max(Number.isFinite(rawSteps) ? rawSteps : 4, 1), 20);
            const press = `$w=New-Object -ComObject WScript.Shell; 1..${steps} | ForEach-Object { $w.SendKeys([char]${code}) }`;
            const res = await runner.run("powershell", ["-NoProfile", "-Command", press]);
            if (!res.ok) return { success: false, message: "I couldn't change the volume.", error: res.error };
            const said = action === "mute" ? "Toggled mute." : `Turned the volume ${action}.`;
            return { success: true, message: said };
        },
    };

    const closeApp: Tool = {
        name: "CloseApp",
        description: "Force-close a running application by name.",
        parameters: { app: { type: "string" } },
        destructive: true,
        async run(params): Promise<ToolResult> {
            const app = String(params["app"] ?? "").trim();
            if (!app) return { success: false, message: "Which app should I close?", error: "missing_app" };
            const image = /\.exe$/i.test(app) ? app : `${app.replace(/\s+/g, "")}.exe`;
            const res = await runner.run("taskkill", ["/IM", image, "/F"]);
            return res.ok
                ? { success: true, message: `Closed ${app}.` }
                : { success: false, message: `I couldn't close ${app} (it may not be running).`, error: res.error };
        },
    };

    const lock: Tool = {
        name: "LockScreen",
        description: "Lock the Windows session.",
        parameters: {},
        destructive: true,
        async run(): Promise<ToolResult> {
            const res = await runner.run("rundll32.exe", ["user32.dll,LockWorkStation"]);
            return res.ok
                ? { success: true, message: "Locking the screen." }
                : { success: false, message: "I couldn't lock the screen.", error: res.error };
        },
    };

    const sleep: Tool = {
        name: "Sleep",
        description: "Put the computer to sleep.",
        parameters: {},
        destructive: true,
        async run(): Promise<ToolResult> {
            const res = await runner.run("rundll32.exe", ["powrprof.dll,SetSuspendState", "0,1,0"]);
            return res.ok
                ? { success: true, message: "Going to sleep." }
                : { success: false, message: "I couldn't put the computer to sleep.", error: res.error };
        },
    };

    return [openApp, openPath, volume, closeApp, lock, sleep];
}
