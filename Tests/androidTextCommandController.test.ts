import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { AndroidTextCommandController } from "../Platform/Android/AndroidTextCommandController.js";

describe("Android Text Command Controller Test", () => {
    it("handles text input, updates state, and tracks pending/completed platform actions", async () => {
        const controller = new AndroidTextCommandController({
            dataDir: "DataTest",
        });

        let renderCount = 0;
        const unsubscribe = controller.subscribe(() => {
            renderCount++;
        });

        assert.equal(controller.submitCommand("   "), false, "Empty command is ignored");
        assert.equal(controller.submitCommand("gettime"), true, "Text command is accepted");

        // Wait for async command processing
        await new Promise((resolve) => setTimeout(resolve, 50));

        let state = controller.getState();
        assert.ok(
            state.messages.some((m) => m.role === "user" && m.text === "gettime"),
            "User command is added to screen state"
        );
        assert.ok(
            state.messages.some((m) => m.role === "assistant" && m.text.includes("current time")),
            "Assistant response is added to screen state"
        );
        assert.equal(state.lastIntentName, "GetTimeIntent", "Recognized intent is exposed to screen state");

        // Submit OpenApp command
        assert.equal(controller.submitCommand("openapp"), true);
        await new Promise((resolve) => setTimeout(resolve, 50));

        state = controller.getState();
        const pendingAction = state.actions.find((action) => action.actionName === "OpenAppAction");
        assert.ok(Boolean(pendingAction), "Platform action is added to screen state");
        assert.equal(pendingAction?.status, "pending", "Platform action remains pending until Android completes it");

        // Complete action
        controller.completeAction(pendingAction!.taskId, true, { packageName: "com.android.settings" });
        await new Promise((resolve) => setTimeout(resolve, 50));

        state = controller.getState();
        const completedAction = state.actions.find((action) => action.actionName === "OpenAppAction");
        assert.equal(completedAction?.status, "completed", "Completed action status is reflected in screen state");
        assert.equal(state.isBusy, false, "Screen state is no longer busy after completion");
        assert.ok(renderCount > 1, "Screen state listeners are notified");

        unsubscribe();
        await controller.shutdown();
    });
});
