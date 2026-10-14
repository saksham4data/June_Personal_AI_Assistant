import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createAndroidHost } from "../Platform/Android/AndroidHost.js";
import { AndroidOutboundEvent } from "../Platform/Android/AndroidEventBridge.js";

describe("Android Host Bridge Test", () => {
    it("coordinates speech, app, and media actions across the bridge", async () => {
        const outboundEvents: AndroidOutboundEvent[] = [];
        const invokedHandlers: Record<string, { parameters: Record<string, any>; taskId: string }> = {};

        const host = createAndroidHost({
            dataDir: "DataTest",
            autoFailUnregisteredActions: true,
            onEvent(event) {
                outboundEvents.push(event);
            },
        });

        // Register handlers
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

        // Step 1: gettime
        host.submitTextInput("gettime");
        await new Promise((resolve) => setTimeout(resolve, 50));

        assert.ok(
            outboundEvents.some((e) => e.type === "intentRecognized" && e.intentName === "GetTimeIntent"),
            "Android text input reaches the intent pipeline"
        );
        assert.ok(
            outboundEvents.some((e) => e.type === "speakResponse" && e.text.includes("current time")),
            "SpeakResponse is forwarded to Android"
        );

        // Step 2: open spotify
        host.submitTextInput("open spotify");
        await new Promise((resolve) => setTimeout(resolve, 50));

        assert.equal(
            invokedHandlers["OpenAppAction"]?.parameters?.packageName,
            "com.spotify.music",
            "Registered action handler receives OpenAppAction with resolved packageName"
        );
        assert.ok(
            outboundEvents.some((e) => e.type === "actionCompleted" && e.success === true && e.result?.launchedPackage === "com.spotify.music"),
            "OpenAppAction handler completion is reported back through the bridge"
        );

        // Step 3: start music on Spotify
        host.submitTextInput("start music on Spotify");
        await new Promise((resolve) => setTimeout(resolve, 50));

        assert.equal(
            invokedHandlers["PlayMediaAction"]?.parameters?.packageName,
            "com.spotify.music",
            "Registered action handler receives PlayMediaAction with resolved packageName"
        );
        assert.ok(
            outboundEvents.some((e) => e.type === "actionCompleted" && e.success === true && e.result?.mediaStarted === true),
            "PlayMediaAction handler completion is reported back through the bridge"
        );

        // Step 4: pause music
        host.submitTextInput("pause music");
        await new Promise((resolve) => setTimeout(resolve, 50));

        assert.ok(Boolean(invokedHandlers["PauseMediaAction"]), "Registered action handler receives PauseMediaAction");
        assert.ok(
            outboundEvents.some((e) => e.type === "actionCompleted" && e.success === true && e.result?.mediaPaused === true),
            "PauseMediaAction handler completion is reported back through the bridge"
        );

        // Step 5: next song
        host.submitTextInput("next song");
        await new Promise((resolve) => setTimeout(resolve, 50));

        assert.ok(Boolean(invokedHandlers["NextTrackAction"]), "Registered action handler receives NextTrackAction");
        assert.ok(
            outboundEvents.some((e) => e.type === "actionCompleted" && e.success === true && e.result?.skippedTrack === true),
            "NextTrackAction handler completion is reported back through the bridge"
        );

        // Step 6: unregistered action auto-fail
        host.submitTextInput("closeapp");
        await new Promise((resolve) => setTimeout(resolve, 50));

        const unhandledAction = outboundEvents.find((e) => e.type === "actionCompleted" && e.success === false);
        assert.ok(Boolean(unhandledAction), "Unregistered action is automatically failed when autoFailUnregisteredActions is enabled");

        await host.shutdown();
    });
});
