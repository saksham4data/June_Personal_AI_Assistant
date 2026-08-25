import { createAndroidHost } from "../Platform/Android/AndroidHost.js";
import { AndroidOutboundEvent } from "../Platform/Android/AndroidEventBridge.js";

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

console.log("\nAndroid Host Bridge Test\n");

const outboundEvents: AndroidOutboundEvent[] = [];
const invokedHandlers: Record<string, { parameters: Record<string, any>; taskId: string }> = {};

const host = createAndroidHost({
    dataDir: "DataTest",
    autoFailUnregisteredActions: true,
    onEvent(event) {
        outboundEvents.push(event);
    },
});

// Register action handlers for OpenAppAction, PlayMediaAction, PauseMediaAction, and NextTrackAction
host.registerActionHandler("OpenAppAction", (params, taskId, complete) => {
    invokedHandlers["OpenAppAction"] = { parameters: params, taskId };
    complete(true, { launchedPackage: params.packageName });
});

host.registerActionHandler("PlayMediaAction", (params, taskId, complete) => {
    invokedHandlers["PlayMediaAction"] = { parameters: params, taskId };
    complete(true, { mediaStarted: true, targetPackage: params.packageName });
});

host.registerActionHandler("PauseMediaAction", (params, taskId, complete) => {
    invokedHandlers["PauseMediaAction"] = { parameters: params, taskId };
    complete(true, { mediaPaused: true });
});

host.registerActionHandler("NextTrackAction", (params, taskId, complete) => {
    invokedHandlers["NextTrackAction"] = { parameters: params, taskId };
    complete(true, { skippedTrack: true });
});

host.submitTextInput("gettime");

setTimeout(() => {
    assert(
        outboundEvents.some((event) => event.type === "intentRecognized" && event.intentName === "GetTimeIntent"),
        "Android text input reaches the intent pipeline"
    );
    assert(
        outboundEvents.some((event) => event.type === "speakResponse" && event.text.includes("current time")),
        "SpeakResponse is forwarded to Android"
    );

    // Step 2: OpenAppAction
    host.submitTextInput("open spotify");
}, 100);

setTimeout(() => {
    assert(
        invokedHandlers["OpenAppAction"]?.parameters?.packageName === "com.spotify.music",
        "Registered action handler receives OpenAppAction with resolved packageName"
    );

    assert(
        outboundEvents.some((event) => {
            return event.type === "actionCompleted" && event.success === true && event.result?.launchedPackage === "com.spotify.music";
        }),
        "OpenAppAction handler completion is reported back through the bridge"
    );

    // Step 3: PlayMediaAction targeted at Spotify
    host.submitTextInput("start music on Spotify");
}, 200);

setTimeout(() => {
    assert(
        invokedHandlers["PlayMediaAction"]?.parameters?.packageName === "com.spotify.music",
        "Registered action handler receives PlayMediaAction with resolved packageName"
    );

    assert(
        outboundEvents.some((event) => {
            return event.type === "actionCompleted" && event.success === true && event.result?.mediaStarted === true;
        }),
        "PlayMediaAction handler completion is reported back through the bridge"
    );

    // Step 4: PauseMediaAction
    host.submitTextInput("pause music");
}, 300);

setTimeout(() => {
    assert(
        Boolean(invokedHandlers["PauseMediaAction"]),
        "Registered action handler receives PauseMediaAction"
    );

    assert(
        outboundEvents.some((event) => {
            return event.type === "actionCompleted" && event.success === true && event.result?.mediaPaused === true;
        }),
        "PauseMediaAction handler completion is reported back through the bridge"
    );

    // Step 5: NextTrackAction
    host.submitTextInput("next song");
}, 400);

setTimeout(() => {
    assert(
        Boolean(invokedHandlers["NextTrackAction"]),
        "Registered action handler receives NextTrackAction"
    );

    assert(
        outboundEvents.some((event) => {
            return event.type === "actionCompleted" && event.success === true && event.result?.skippedTrack === true;
        }),
        "NextTrackAction handler completion is reported back through the bridge"
    );

    // Step 6: Unregistered action auto-fail with "closeapp"
    host.submitTextInput("closeapp");
}, 500);

setTimeout(() => {
    const unhandledActionCompleted = outboundEvents.find((event) => {
        return event.type === "actionCompleted" && event.success === false;
    });

    assert(
        Boolean(unhandledActionCompleted),
        "Unregistered action is automatically failed when autoFailUnregisteredActions is enabled"
    );

    host.shutdown().then(() => {
        console.log(`\nAndroid Host Bridge Results: ${passed} passed, ${failed} failed\n`);
        process.exit(failed > 0 ? 1 : 0);
    });
}, 600);
