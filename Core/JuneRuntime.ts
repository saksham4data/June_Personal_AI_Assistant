import { ActionEngine } from "./ActionEngine/ActionEngine.js";
import { CommandParser } from "./Conversation/CommandParser.js";
import { ConversationManager } from "./Conversation/ConversationManager.js";
import { ContextEngine } from "./Context/ContextEngine.js";
import { ErrorHandler } from "./ErrorHandler/ErrorHandler.js";
import { EventBus } from "./EventBus/EventBus.js";
import { IntentEngine } from "./Intent/IntentEngine.js";
import { PersistentMemory } from "./Memory/PersistentMemory.js";
import { SessionMemory } from "./Memory/SessionMemory.js";
import { Planner } from "./Planner/Planner.js";
import { PluginManager } from "./PluginManager/PluginManager.js";
import { PreferenceSystem } from "./Preferences/PreferenceSystem.js";
import { AudioSessionManager } from "./Speech/AudioSessionManager.js";
import { TextToSpeech } from "./Speech/TextToSpeech.js";
import { TaskManager } from "./TaskManager/TaskManager.js";
import { WindowsAdapter } from "../Platform/Windows/WindowsAdapter.js";
import { AppsPlugin } from "../Plugins/Apps/AppsPlugin.js";
import { CorePlugin } from "../Plugins/Core/CorePlugin.js";
import { MediaPlugin } from "../Plugins/Media/MediaPlugin.js";
import { TimePlugin } from "../Plugins/Time/TimePlugin.js";
import { VisionPlugin } from "../Plugins/Vision/VisionPlugin.js";
import { SystemEventTypes } from "../Shared/Constants/EventTypes.js";
import { IEventBus } from "../Shared/Interfaces/IEventBus.js";
import { IPlugin } from "../Shared/Interfaces/IPlugin.js";
import { ITTSProvider } from "../Shared/Interfaces/ISpeechProviders.js";
import { ILLMProvider } from "../Shared/Interfaces/ILLMProvider.js";
import { LLMEngine } from "./Intelligence/LLMEngine.js";
import { ProviderRouter } from "./Intelligence/ProviderRouter.js";
import { SpeakResponseEvent, UserInputReceivedEvent } from "../Shared/Models/Events/SystemEvents.js";
import { createLogger, Logger, LogLevel } from "./Logging/Logger.js";
import { LifecycleManager, LifecycleStage } from "./Lifecycle/LifecycleManager.js";
import { ToolRegistry } from "./Executor/ToolRegistry.js";
import { Executor, ConfirmationGate, Planner as ExecutorPlanner } from "./Executor/Executor.js";
import { LlmToolPlanner } from "../Plugins/LLM/LlmToolPlanner.js";
import { LocalLLMProvider } from "../Plugins/LLM/LocalLLMProvider.js";
import { DecisionEngine } from "./Decision/DecisionEngine.js";
import { DecisionRouter } from "./Decision/DecisionRouter.js";
import { LocalDecisionProvider } from "../Plugins/Decision/LocalDecisionProvider.js";
import { IDecisionProvider } from "../Shared/Interfaces/IDecisionProvider.js";
import { DecisionLogger } from "./Calibration/DecisionLogger.js";
import { createWindowsControlTools, CommandRunner } from "../Platform/Windows/WindowsControlTools.js";
import { WindowsIntentRouter, looksLikeControlCommand } from "../Platform/Windows/WindowsIntentRouter.js";
import { AppResolver } from "../Platform/Windows/AppResolver.js";

export interface JuneRuntimeOptions {
    sessionId?: string;
    logLevel?: LogLevel;
    dataDir?: string;
    plugins?: IPlugin[];
    ttsProvider?: ITTSProvider;
    llmProvider?: ILLMProvider;
    // Provider routing (Plan 06 / audit 6A): an ordered list (index 0 preferred,
    // policy local -> cloud) wrapped in a ProviderRouter that owns health,
    // failure classification, cooldown and failover. When supplied it takes
    // precedence over the single llmProvider. Behavior is unchanged when omitted.
    llmProviders?: ILLMProvider[];
    onSpeakResponse?: (text: string) => void;
    enableWindowsAdapter?: boolean;
    actionTimeoutMs?: number;
    // Executor (Plan 02): opt-in front-line path for local control commands.
    enableExecutor?: boolean;
    confirmationGate?: ConfirmationGate;
    commandRunner?: CommandRunner;      // injectable for tests (no real launches)
    appStartMenuDirs?: string[];        // injectable for tests
    // Decision layer (Plan 03): opt-in Tier 1 typed decision, consulted after a
    // deterministic miss and before the planner. Off by default: behavior is
    // unchanged unless enabled. Requires enableExecutor.
    enableDecisionLayer?: boolean;
    decisionProvider?: IDecisionProvider; // injectable; defaults to LocalDecisionProvider
    // Local LLM planner (Plan 04): understand deterministic misses and map them to
    // a real tool. Requires enableExecutor. Off unless enabled or a provider is given.
    enableLocalPlanner?: boolean;
    localLlmUrl?: string;                 // llama-server URL; defaults to LOCAL_LLM_URL/127.0.0.1:8080
    plannerProvider?: ILLMProvider;       // injectable (tests); defaults to LocalLLMProvider
}

export interface JuneRuntime {
    sessionId: string;
    logger: Logger;
    lifecycleManager: LifecycleManager;
    eventBus: IEventBus;
    commandParser: CommandParser;
    intentEngine: IntentEngine;
    llmEngine: LLMEngine;
    conversationManager: ConversationManager;
    contextEngine: ContextEngine;
    actionEngine: ActionEngine;
    taskManager: TaskManager;
    errorHandler: ErrorHandler;
    persistentMemory: PersistentMemory;
    sessionMemory: SessionMemory;
    preferenceSystem: PreferenceSystem;
    pluginManager: PluginManager;
    planner: Planner;
    windowsAdapter?: WindowsAdapter;
    audioSessionManager?: AudioSessionManager;
    textToSpeech?: TextToSpeech;
    executor?: Executor;
    publishUserInput(text: string, source?: string, turnId?: string): string;
    executeCommand(text: string, source?: string, turnId?: string): Promise<void>;
    shutdown(): Promise<void>;
}

export function createJuneRuntime(options: JuneRuntimeOptions = {}): JuneRuntime {
    const sessionId = options.sessionId ?? crypto.randomUUID();
    const runtimeLogger = createLogger("Runtime", { sessionId });
    if (options.logLevel) {
        runtimeLogger.setLevel(options.logLevel);
    }
    const eventBus = new EventBus();

    const commandParser = new CommandParser();
    const intentEngine = new IntentEngine(eventBus);
    // Select the conversational provider. A multi-provider list is wrapped in a
    // ProviderRouter (6A) so LLMEngine still talks to one ILLMProvider but gets
    // health-aware failover; a single provider is passed straight through.
    const configuredProviders = (options.llmProviders ?? []).filter(Boolean);
    const llmProvider: ILLMProvider | undefined =
        configuredProviders.length > 0
            ? new ProviderRouter({
                  providers: configuredProviders,
                  logger: createLogger("ProviderRouter", { sessionId }),
              })
            : options.llmProvider;
    const llmEngine = new LLMEngine(eventBus, intentEngine, llmProvider);
    const contextEngine = new ContextEngine(eventBus);
    const persistentMemory = new PersistentMemory(eventBus, options.dataDir, createLogger("PersistentMemory", { sessionId }));
    const sessionMemory = new SessionMemory(eventBus);
    const preferenceSystem = new PreferenceSystem(persistentMemory, eventBus);
    const conversationManager = new ConversationManager(eventBus, commandParser, intentEngine, llmEngine, contextEngine, preferenceSystem);
    const actionEngine = new ActionEngine(eventBus);
    const taskManager = new TaskManager(eventBus, actionEngine, options.actionTimeoutMs ?? 5000);
    const errorHandler = new ErrorHandler(eventBus, createLogger("ErrorHandler", { sessionId }));
    const pluginManager = new PluginManager(intentEngine, createLogger("PluginManager", { sessionId }));
    const planner = new Planner(eventBus, pluginManager, (plan) => {
        taskManager.executePlan(plan);
    });

    // Wire WindowsAdapter when enabled or running on Windows desktop
    const shouldEnableWindows = options.enableWindowsAdapter ?? (process.platform === "win32");
    const windowsAdapter = shouldEnableWindows ? new WindowsAdapter(eventBus) : undefined;

    // Executor (Plan 02): opt-in augment path. Handles recognized local-control
    // commands; everything else falls through to the existing pipeline untouched.
    let executor: Executor | undefined;
    let decisionLogger: DecisionLogger | undefined;
    if (options.enableExecutor) {
        const registry = new ToolRegistry();
        const tools = createWindowsControlTools({
            runner: options.commandRunner,
            resolver: options.appStartMenuDirs ? new AppResolver(options.appStartMenuDirs) : undefined,
            logger: createLogger("WindowsControl", { sessionId }),
        });
        for (const tool of tools) {
            registry.register(tool);
        }
        let decisionRouter: DecisionRouter | undefined;
        if (options.enableDecisionLayer) {
            const provider = options.decisionProvider ?? new LocalDecisionProvider();
            const engine = new DecisionEngine({
                provider,
                logger: createLogger("DecisionEngine", { sessionId }),
            });
            decisionRouter = new DecisionRouter({ engine });
        }
        decisionLogger = new DecisionLogger({
            dataDir: options.dataDir,
            logger: createLogger("DecisionLogger", { sessionId }),
        });
        let planner: ExecutorPlanner | undefined;
        if (options.plannerProvider) {
            planner = new LlmToolPlanner(options.plannerProvider, {
                logger: createLogger("LlmToolPlanner", { sessionId }),
            });
        } else if (options.enableLocalPlanner) {
            const localProvider = new LocalLLMProvider({ url: options.localLlmUrl });
            void localProvider.checkHealth(); // fire-and-forget initial probe
            planner = new LlmToolPlanner(localProvider, {
                logger: createLogger("LlmToolPlanner", { sessionId }),
                ensureReady: () => localProvider.checkHealth(),
            });
        }
        executor = new Executor({
            registry,
            router: new WindowsIntentRouter(),
            decision: decisionRouter,
            planner,
            confirm: options.confirmationGate,
            logger: decisionLogger,
            moduleLogger: createLogger("Executor", { sessionId }),
        });
    }

    const audioSessionManager = options.ttsProvider ? new AudioSessionManager(eventBus) : undefined;
    const textToSpeech = options.ttsProvider && audioSessionManager
        ? new TextToSpeech(eventBus, options.ttsProvider, audioSessionManager)
        : undefined;

    // Merge custom plugins with default plugins by name (Fix B16: options.plugins replaces defaults)
    // CorePlugin must remain last so domain plugins get first priority to handle intents.
    const defaultPlugins: IPlugin[] = [
        new AppsPlugin(),
        new MediaPlugin(),
        new TimePlugin(),
        new VisionPlugin(),
    ];

    const pluginMap = new Map<string, IPlugin>();
    for (const plugin of defaultPlugins) {
        pluginMap.set(plugin.name, plugin);
    }
    if (options.plugins) {
        for (const plugin of options.plugins) {
            pluginMap.set(plugin.name, plugin);
        }
    }
    // Ensure CorePlugin is present and positioned last
    const corePlugin = pluginMap.get("CorePlugin") ?? new CorePlugin();
    pluginMap.delete("CorePlugin");
    pluginMap.set("CorePlugin", corePlugin);

    pluginMap.forEach((plugin) => {
        pluginManager.registerPlugin(plugin);
    });

    const lifecycleManager = new LifecycleManager(createLogger("LifecycleManager", { sessionId }));

    // Flush any in-flight decision-log appends on shutdown so no line is lost.
    if (decisionLogger) {
        const dl = decisionLogger;
        lifecycleManager.register("DecisionLogger", {
            shutdown: async () => {
                await dl.drain();
            },
        });
    }
    lifecycleManager.register("EventBus", eventBus, LifecycleStage.INFRASTRUCTURE);
    lifecycleManager.register("PersistentMemory", persistentMemory, LifecycleStage.STORAGE);
    lifecycleManager.register("SessionMemory", sessionMemory, LifecycleStage.STORAGE);
    lifecycleManager.register("TaskManager", taskManager, LifecycleStage.WORKFLOW);
    if (windowsAdapter) {
        lifecycleManager.register("WindowsAdapter", windowsAdapter, LifecycleStage.PLATFORM);
    }
    if (options.ttsProvider) {
        lifecycleManager.register("TTSProvider", {
            shutdown: async () => {
                await options.ttsProvider!.stop();
            }
        }, LifecycleStage.IO);
    }

    if (options.onSpeakResponse) {
        eventBus.subscribe(SystemEventTypes.SpeakResponse, (event) => {
            const speakEvent = event as SpeakResponseEvent;
            options.onSpeakResponse!(speakEvent.payload.text);
        });
    }

    return {
        sessionId,
        logger: runtimeLogger,
        lifecycleManager,
        eventBus,
        commandParser,
        intentEngine,
        llmEngine,
        conversationManager,
        contextEngine,
        actionEngine,
        taskManager,
        errorHandler,
        persistentMemory,
        sessionMemory,
        preferenceSystem,
        pluginManager,
        planner,
        windowsAdapter,
        audioSessionManager,
        textToSpeech,
        executor,
        publishUserInput(text: string, source: string = "unknown", turnId?: string): string {
            const activeTurnId = turnId ?? crypto.randomUUID();
            eventBus.publish(new UserInputReceivedEvent({ text, source }, { sessionId, turnId: activeTurnId }));
            return activeTurnId;
        },
        async executeCommand(text: string, source: string = "unknown", turnId?: string): Promise<void> {
            const activeTurnId = turnId ?? crypto.randomUUID();
            const context = { sessionId, turnId: activeTurnId };

            // Augment path (Plan 02): recognized local-control commands are handled
            // by the executor; everything else falls through to the pipeline below.
            if (executor && executor.handlesDeterministically(text, context)) {
                eventBus.publish(new UserInputReceivedEvent({ text, source }, context));
                const result = await executor.execute(text, context);
                eventBus.publish(new SpeakResponseEvent({ text: result.spokenText }, context));
                return;
            }

            // Understanding path (Plan 04): a deterministic MISS that still looks like
            // a control command is sent to the executor's LLM planner, which maps it
            // to a real tool. If the executor handles it, we are done; if it declines
            // (no tool fit), fall through to the existing pipeline below (so time,
            // greetings, identity, and general chat keep their legacy handling).
            if (executor && executor.hasPlanner() && looksLikeControlCommand(text)) {
                const result = await executor.execute(text, context);
                if (result.path !== "fallback") {
                    eventBus.publish(new UserInputReceivedEvent({ text, source }, context));
                    eventBus.publish(new SpeakResponseEvent({ text: result.spokenText }, context));
                    return;
                }
                // executor declined: continue to the legacy pipeline below.
            }

            return new Promise<void>(async (resolve) => {
                let settled = false;
                const settle = () => {
                    if (!settled) {
                        settled = true;
                        cleanup();
                        resolve();
                    }
                };

                const turnTimeout = setTimeout(settle, (options.actionTimeoutMs ?? 5000) + 1000);

                const subIds: string[] = [];
                const cleanup = () => {
                    clearTimeout(turnTimeout);
                    for (const id of subIds) {
                        eventBus.unsubscribe(id);
                    }
                };

                subIds.push(
                    eventBus.subscribe(SystemEventTypes.SpeakResponse, () => {
                        setTimeout(settle, 10);
                    }),
                    eventBus.subscribe(SystemEventTypes.TaskFailed, () => {
                        setTimeout(settle, 10);
                    }),
                    eventBus.subscribe(SystemEventTypes.ActionCompleted, () => {
                        if (taskManager.getActivePlanCount() === 0) {
                            setTimeout(settle, 10);
                        }
                    })
                );

                eventBus.publish(new UserInputReceivedEvent({ text, source }, context));
                try {
                    await conversationManager.handleUserInput(text, context);
                    setTimeout(() => {
                        if (taskManager.getActivePlanCount() === 0) {
                            settle();
                        }
                    }, 50);
                } catch {
                    settle();
                }
            });
        },
        async shutdown(): Promise<void> {
            await lifecycleManager.shutdown();
        },
    };
}
