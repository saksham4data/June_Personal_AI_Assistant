import { AndroidTextCommandController } from "../Platform/Android/AndroidTextCommandController.js";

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

console.log("\nAndroid Text Command Controller Test\n");

const controller = new AndroidTextCommandController({
    dataDir: "DataTest",
});

let renderCount = 0;
const unsubscribe = controller.subscribe(() => {
    renderCount++;
});

assert(controller.submitCommand("   ") === false, "Empty command is ignored");
assert(controller.submitCommand("gettime") === true, "Text command is accepted");

setTimeout(() => {
    const state = controller.getState();

    assert(
        state.messages.some((message) => message.role === "user" && message.text === "gettime"),
        "User command is added to screen state"
    );
    assert(
        state.messages.some((message) => message.role === "assistant" && message.text.includes("current time")),
        "Assistant response is added to screen state"
    );
    assert(state.lastIntentName === "GetTimeIntent", "Recognized intent is exposed to screen state");

    controller.submitCommand("openapp");
}, 100);

setTimeout(() => {
    const state = controller.getState();
    const pendingAction = state.actions.find((action) => action.actionName === "OpenAppAction");

    assert(Boolean(pendingAction), "Platform action is added to screen state");
    assert(pendingAction?.status === "pending", "Platform action remains pending until Android completes it");

    if (pendingAction) {
        controller.completeAction(pendingAction.taskId, true, { packageName: "com.android.settings" });
    }
}, 200);

setTimeout(() => {
    const state = controller.getState();
    const completedAction = state.actions.find((action) => action.actionName === "OpenAppAction");

    assert(completedAction?.status === "completed", "Completed action status is reflected in screen state");
    assert(state.isBusy === false, "Screen state is no longer busy after completion");
    assert(renderCount > 1, "Screen state listeners are notified");

    unsubscribe();
    controller.shutdown().then(() => {
        console.log(`\nAndroid Text Command Controller Results: ${passed} passed, ${failed} failed\n`);
        process.exit(failed > 0 ? 1 : 0);
    });
}, 300);
