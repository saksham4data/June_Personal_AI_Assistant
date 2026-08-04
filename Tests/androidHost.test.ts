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
const host = createAndroidHost({
    dataDir: "DataTest",
    onEvent(event) {
        outboundEvents.push(event);
    },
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

    host.submitTextInput("openapp");
}, 100);

setTimeout(() => {
    const actionEvent = outboundEvents.find((event) => {
        return event.type === "actionRequested" && event.actionName === "OpenAppAction";
    });

    assert(Boolean(actionEvent), "ActionRequested is forwarded to Android");

    if (actionEvent?.type === "actionRequested") {
        host.completeAction(actionEvent.taskId, true, { handledBy: "android-test" });
    }
}, 200);

setTimeout(() => {
    assert(
        outboundEvents.some((event) => {
            return event.type === "actionCompleted" && event.success === true;
        }),
        "Android can report action completion back to the runtime"
    );

    host.shutdown().then(() => {
        console.log(`\nAndroid Host Bridge Results: ${passed} passed, ${failed} failed\n`);
        process.exit(failed > 0 ? 1 : 0);
    });
}, 300);
