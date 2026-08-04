import { createAndroidHost } from "../Platform/Android/AndroidHost.js";
import { AndroidTTSRequest } from "../Platform/Android/AndroidTTSProvider.js";

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string): void {
    if (condition) {
        console.log(`  PASS ${testName}`);
        passed++;
    } else {
        console.error(`  FAIL ${testName}`);
        failed++;
    }
}

console.log("\nAndroid TTS Provider Test\n");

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

setTimeout(() => {
    assert(ttsRequests.length === 1, "SpeakResponse is routed to Android TTS provider");
    assert(ttsRequests[0]?.text.includes("current time") === true, "Android TTS receives response text");
    assert(Boolean(host.runtime.audioSessionManager), "Runtime creates audio session manager when TTS is configured");
    assert(Boolean(host.runtime.textToSpeech), "Runtime creates TextToSpeech when TTS is configured");

    host.shutdown().then(() => {
        assert(stopRequested, "Android TTS provider receives stop during shutdown");
        console.log(`\nAndroid TTS Provider Results: ${passed} passed, ${failed} failed\n`);
        process.exit(failed > 0 ? 1 : 0);
    });
}, 100);
