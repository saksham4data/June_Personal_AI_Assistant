export interface ParsedCommand {
    originalText: string;
    normalizedText: string;
    tokens: string[];
}

export class CommandParser {
    public parse(text: string): ParsedCommand {
        const normalizedText = text.trim().toLowerCase();
        // Simple tokenization by whitespace and stripping basic punctuation for now
        const tokens = normalizedText
            .replace(/[.,!?]/g, "")
            .split(/\s+/)
            .filter((t) => t.length > 0);

        return {
            originalText: text,
            normalizedText,
            tokens,
        };
    }
}
