export interface IBaseIntent {
    name: string;
    confidence: number;
    parameters: Record<string, any>;
}
