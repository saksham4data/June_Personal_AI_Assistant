import { readdirSync } from "fs";
import { basename, join } from "path";

/**
 * Dynamic app discovery (Plan 02, W3).
 *
 * Scans the Windows Start Menu for .lnk shortcuts and maps a spoken app name
 * to a concrete shortcut path. June then launches the *resolved shortcut*, never
 * an arbitrary string the user or a model produced — so dynamic discovery stays
 * within the "no raw command" rule.
 */

export interface ResolvedApp {
    name: string;   // display name (shortcut base name)
    path: string;   // absolute .lnk path
}

function defaultStartMenuDirs(): string[] {
    const dirs: string[] = [];
    const appData = process.env["APPDATA"];
    const programData = process.env["ProgramData"];
    if (appData) dirs.push(join(appData, "Microsoft", "Windows", "Start Menu", "Programs"));
    if (programData) dirs.push(join(programData, "Microsoft", "Windows", "Start Menu", "Programs"));
    return dirs;
}

function normalize(s: string): string {
    return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export class AppResolver {
    private readonly dirs: string[];
    private index?: Map<string, ResolvedApp>;

    constructor(startMenuDirs?: string[]) {
        this.dirs = startMenuDirs && startMenuDirs.length > 0 ? startMenuDirs : defaultStartMenuDirs();
    }

    /** Build (or rebuild) the shortcut index. Safe to call repeatedly. */
    build(): void {
        const index = new Map<string, ResolvedApp>();
        for (const dir of this.dirs) {
            let entries: string[];
            try {
                entries = readdirSync(dir, { recursive: true }) as string[];
            } catch {
                continue; // dir may not exist on a given machine
            }
            for (const rel of entries) {
                if (!rel.toLowerCase().endsWith(".lnk")) continue;
                const full = join(dir, rel);
                const name = basename(rel, ".lnk");
                const key = normalize(name);
                if (key && !index.has(key)) {
                    index.set(key, { name, path: full });
                }
            }
        }
        this.index = index;
    }

    /** Number of indexed shortcuts (0 before build or when none found). */
    size(): number {
        return this.index?.size ?? 0;
    }

    /**
     * Resolve a spoken app name to a shortcut. Tries exact normalized match,
     * then substring either direction (shortest display name wins).
     */
    resolve(query: string): ResolvedApp | null {
        if (!this.index) this.build();
        const index = this.index!;
        const q = normalize(query);
        if (!q) return null;

        const exact = index.get(q);
        if (exact) return exact;

        let best: ResolvedApp | null = null;
        for (const [key, app] of index) {
            if (key.includes(q) || q.includes(key)) {
                if (!best || app.name.length < best.name.length) best = app;
            }
        }
        return best;
    }
}
