import { ITTSProvider } from "../../Shared/Interfaces/ISpeechProviders.js";

export interface AndroidTTSRequest {
    utteranceId: string;
    text: string;
    complete(): void;
}

export interface AndroidTTSProviderCallbacks {
    onSpeakRequested(request: AndroidTTSRequest): void;
    onStopRequested?(): void;
}

export class AndroidTTSProvider implements ITTSProvider {
    private activeUtteranceId?: string;
    private sequence = 0;

    constructor(private callbacks: AndroidTTSProviderCallbacks) {}

    public async speak(text: string, onComplete: () => void): Promise<void> {
        const utteranceId = `android-tts-${++this.sequence}`;
        this.activeUtteranceId = utteranceId;

        this.callbacks.onSpeakRequested({
            utteranceId,
            text,
            complete: () => {
                if (this.activeUtteranceId !== utteranceId) {
                    return;
                }

                this.activeUtteranceId = undefined;
                onComplete();
            },
        });
    }

    public async stop(): Promise<void> {
        this.activeUtteranceId = undefined;
        this.callbacks.onStopRequested?.();
    }
}
