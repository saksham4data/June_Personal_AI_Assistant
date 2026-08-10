export interface IBaseIntent {
    name: string;
    confidence: number;
    parameters: Record<string, any>;
    match?(normalizedText: string): { matched: boolean; parameters?: Record<string, any> };
}
