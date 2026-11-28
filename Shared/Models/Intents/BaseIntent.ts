export interface IBaseIntent {
    name: string;
    confidence: number;
    parameters: Record<string, any>;
    
    // Optional pattern matcher for deterministic resolution
    match?: (text: string) => { matched: boolean; confidence?: number; parameters?: Record<string, any> };

    // LLM Capability Flags
    llmExecutable?: boolean;
    llmDescription?: string;
    parametersSchema?: Record<string, any>;
}
