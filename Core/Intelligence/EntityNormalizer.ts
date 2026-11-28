/**
 * EntityNormalizer provides utilities to clean, normalize, and resolve
 * STT (Speech-to-Text) aliases, Romanized variations, repeated tokens,
 * and whitespace irregularities across user utterances and extracted entities.
 */
export class EntityNormalizer {
    // Map of known STT misspellings, phonetic variants, and Romanized aliases to canonical values.
    // Multi-word phrases are evaluated before single tokens.
    private static readonly ALIAS_MAP: Record<string, string> = {
        // App & Media aliases
        "spotyfy": "spotify",
        "spotfy": "spotify",
        "spotifi": "spotify",
        "spottify": "spotify",
        "yootoob": "youtube",
        "youtub": "youtube",
        "utube": "youtube",
        "yt": "youtube",
        "mujik": "music",
        "mwsic": "music",
        "musick": "music",
        "chrome browser": "chrome",
        "google chrome": "chrome",
        "chrom": "chrome",
        "whattsapp": "whatsapp",
        "watsapp": "whatsapp",
        "whatapp": "whatsapp",
        "whats app": "whatsapp",
        "notpad": "notepad",
        "note pad": "notepad",
        "setting": "settings",
        "setings": "settings",
        "calender": "calendar",
        "kalendar": "calendar",
        "calculater": "calculator",
        "calc": "calculator",
        "camra": "camera",
        "webcam": "camera",

        // Romanized Hindi action verb variants
        "khalo": "kholo",
        "kholna": "kholo",
        "kholiye": "kholo",
        "bandh": "band",
        "band karo": "band",
        "chala do": "chalao",
        "chalana": "chalao",
        "bataiye": "batao"
    };

    /**
     * Normalizes a full utterance string:
     * 1. Trims leading and trailing whitespace and punctuation.
     * 2. Collapses redundant internal whitespace.
     * 3. Collapses consecutive duplicate tokens (e.g. "open open spotify" -> "open spotify").
     * 4. Replaces known STT phonetic misspellings and aliases with canonical forms.
     */
    public static normalizeUtterance(text: string): string {
        if (!text) {
            return "";
        }

        // 1. Lowercase and trim leading/trailing punctuation & whitespace
        let cleaned = text.toLowerCase().trim().replace(/^[.,!?;:\s]+|[.,!?;:\s]+$/g, "");
        if (!cleaned) {
            return "";
        }

        // Replace internal pause/delimiter punctuation (commas, semicolons, question/exclamation marks) with spaces
        cleaned = cleaned.replace(/[,;?!]/g, " ");

        // 2. Collapse internal whitespace (spaces, tabs, newlines)
        cleaned = cleaned.replace(/\s+/g, " ");

        // 3. Collapse consecutive identical tokens ("open open chrome" -> "open chrome")
        const rawTokens = cleaned.split(" ");
        const deduplicatedTokens: string[] = [];
        for (const token of rawTokens) {
            const prev = deduplicatedTokens[deduplicatedTokens.length - 1];
            if (!prev || prev !== token) {
                deduplicatedTokens.push(token);
            }
        }
        cleaned = deduplicatedTokens.join(" ");

        // 4. Substitute STT and phonetic aliases (multi-word first)
        const sortedAliases = Object.keys(this.ALIAS_MAP).sort((a, b) => b.length - a.length);
        for (const alias of sortedAliases) {
            const canonical = this.ALIAS_MAP[alias];
            if (canonical) {
                const escaped = alias.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&");
                const regex = new RegExp(`\\b${escaped}\\b`, "gi");
                if (regex.test(cleaned)) {
                    cleaned = cleaned.replace(regex, canonical);
                }
            }
        }

        return cleaned.trim();
    }

    /**
     * Normalizes a single extracted entity parameter (e.g., app name, target noun).
     */
    public static normalizeEntity(value: string): string {
        if (!value) return "";
        const lower = value.toLowerCase().trim().replace(/^[.,!?;:\s]+|[.,!?;:\s]+$/g, "");
        return this.ALIAS_MAP[lower] || lower;
    }

    /**
     * Backward-compatible alias for normalizeEntity.
     */
    public static normalize(value: string): string {
        return this.normalizeEntity(value);
    }
}
