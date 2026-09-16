/**
 * EntityNormalizer provides a mechanism to correct common STT (Speech-to-Text)
 * phonetic misspellings and phonetic aliases before parameters are passed to Intents.
 */
export class EntityNormalizer {
    // Map of known STT misspellings/aliases to canonical values.
    private static readonly ALIAS_MAP: Record<string, string> = {
        "spotyfy": "spotify",
        "yootoob": "youtube",
        "mujik": "music",
        "chrome browser": "chrome",
        "whattsapp": "whatsapp"
    };

    /**
     * Normalizes a string parameter (e.g. app name, contact name).
     */
    public static normalize(value: string): string {
        const lower = value.toLowerCase().trim();
        return this.ALIAS_MAP[lower] || lower;
    }
}
