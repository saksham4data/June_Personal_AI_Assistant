import { ILLMProvider, LLMMessage } from "../../Shared/Interfaces/ILLMProvider.js";

export class MockLLMProvider implements ILLMProvider {
    public ready: boolean = true;
    public mockResponse: string = "This is a mock LLM response in English, Hindi, and Hinglish. नमस्ते!";
    public mockStructuredResponse: any = {};

    get name(): string {
        return "MockLLMProvider";
    }

    isReady(): boolean {
        return this.ready;
    }

    async generateResponse(messages: LLMMessage[]): Promise<string> {
        return this.mockResponse;
    }

    async generateStructuredDecision<T>(messages: LLMMessage[], schema: any): Promise<T> {
        return this.mockStructuredResponse as T;
    }
}
