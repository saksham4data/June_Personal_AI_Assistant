import { EntityNormalizer } from "../Intelligence/EntityNormalizer.js";

export interface ParsedCommand {
    originalText: string;
    normalizedText: string;
    tokens: string[];
}

export class CommandParser {
    public parse(text: string): ParsedCommand {
        const normalizedText = EntityNormalizer.normalizeUtterance(text);
        const tokens = normalizedText.length > 0
            ? normalizedText.split(/\s+/).filter((t) => t.length > 0)
            : [];

        return {
            originalText: text,
            normalizedText,
            tokens,
        };
    }
}
