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
let handlerInvokedWith: { parameters: Record<string, any>; taskId: string } | null = null;

const host = createAndroidHost({
    dataDir: "DataTest",
    autoFailUnregisteredActions: true,
    onEvent(event) {
        outboundEvents.push(event);
    },
});

// Register action handler for OpenAppAction
host.registerActionHandler("OpenAppAction", (params, taskId, complete) => {
    handlerInvokedWith = { parameters: params, taskId };
    // Simulate Android launching activity successfully
    complete(true, { launchedPackage: params.packageName });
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

    // Test registered handler dispatch with "open spotify"
    host.submitTextInput("open spotify");
}, 100);

setTimeout(() => {
    assert(
        handlerInvokedWith !== null && handlerInvokedWith.parameters?.packageName === "com.spotify.music",
        "Registered action handler receives OpenAppAction with resolved packageName"
    );

    assert(
        outboundEvents.some((event) => {
            return event.type === "actionCompleted" && event.success === true && event.result?.launchedPackage === "com.spotify.music";
        }),
        "Registered action handler completion is reported back through the bridge"
    );

    // Test unregistered action auto-fail with "closeapp" (CloseAppAction has no registered handler)
    host.submitTextInput("closeapp");
}, 250);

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
}, 400);
