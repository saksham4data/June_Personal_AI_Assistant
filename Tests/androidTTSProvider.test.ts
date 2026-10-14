import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createAndroidHost } from "../Platform/Android/AndroidHost.js";
import { AndroidTTSRequest } from "../Platform/Android/AndroidTTSProvider.js";

describe("Android TTS Provider Test", () => {
    it("routes SpeakResponse and manages audio session and lifecycle", async () => {
        const ttsRequests: AndroidTTSRequest[] = [];
        let stopRequested = false;

        const host = createAndroidHost({
            dataDir: "DataTest",
            onEvent() {},
            tts: {
                onSpeakRequested(request) {
                    ttsRequests.push(request);
                    request.complete();
                },
                onStopRequested() {
                    stopRequested = true;
                },
            },
        });

        host.submitTextInput("gettime");

        // Await event propagation
        await new Promise((resolve) => setTimeout(resolve, 50));

        assert.equal(ttsRequests.length, 1, "SpeakResponse is routed to Android TTS provider");
        assert.ok(ttsRequests[0]?.text.includes("current time"), "Android TTS receives response text");
        assert.ok(Boolean(host.runtime.audioSessionManager), "Runtime creates audio session manager when TTS is configured");
        assert.ok(Boolean(host.runtime.textToSpeech), "Runtime creates TextToSpeech when TTS is configured");

        await host.shutdown();
        assert.ok(stopRequested, "Android TTS provider receives stop during shutdown");
    });
});
