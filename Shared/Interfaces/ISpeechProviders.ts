export interface IAudioProvider {
    startListening(): Promise<void>;
    stopListening(): Promise<void>;
}

export interface ISTTProvider {
    startTranscription(onResult: (text: string, isFinal: boolean) => void): Promise<void>;
    stopTranscription(): Promise<void>;
}

export interface ITTSProvider {
    speak(text: string, onComplete: () => void): Promise<void>;
    stop(): Promise<void>;
}

export interface IWakeWordEngine {
    startListening(onWakeWord: (confidence: number) => void): Promise<void>;
    stopListening(): Promise<void>;
}
