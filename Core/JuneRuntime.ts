import { ActionEngine } from "./ActionEngine/ActionEngine.js";
import { CommandParser } from "./Conversation/CommandParser.js";
import { ConversationManager } from "./Conversation/ConversationManager.js";
import { ContextEngine } from "./Context/ContextEngine.js";
import { ErrorHandler } from "./ErrorHandler/ErrorHandler.js";
import { EventBus } from "./EventBus/EventBus.js";
import { IntentEngine } from "./Intent/IntentEngine.js";
import { PersistentMemory } from "./Memory/PersistentMemory.js";
import { Planner } from "./Planner/Planner.js";
import { PluginManager } from "./PluginManager/PluginManager.js";
import { PreferenceSystem } from "./Preferences/PreferenceSystem.js";
import { AudioSessionManager } from "./Speech/AudioSessionManager.js";
import { TextToSpeech } from "./Speech/TextToSpeech.js";
import { TaskManager } from "./TaskManager/TaskManager.js";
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
import { SpeakResponseEvent, UserInputReceivedEvent } from "../Shared/Models/Events/SystemEvents.js";

export interface JuneRuntimeOptions {
    dataDir?: string;
    plugins?: IPlugin[];
    ttsProvider?: ITTSProvider;
    llmProvider?: ILLMProvider;
    onSpeakResponse?: (text: string) => void;
}

export interface JuneRuntime {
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
    preferenceSystem: PreferenceSystem;
    pluginManager: PluginManager;
    planner: Planner;
    audioSessionManager?: AudioSessionManager;
    textToSpeech?: TextToSpeech;
    publishUserInput(text: string, source?: string): void;
    shutdown(): Promise<void>;
}

export function createJuneRuntime(options: JuneRuntimeOptions = {}): JuneRuntime {
    const eventBus = new EventBus();

    eventBus.use((_event, next) => {
        next();
    });

    const commandParser = new CommandParser();
    const intentEngine = new IntentEngine(eventBus);
    const llmEngine = new LLMEngine(eventBus, intentEngine, options.llmProvider);
    const conversationManager = new ConversationManager(eventBus, commandParser, intentEngine, llmEngine);
    const contextEngine = new ContextEngine(eventBus);
    const actionEngine = new ActionEngine(eventBus);
    const taskManager = new TaskManager(eventBus, actionEngine);
    const errorHandler = new ErrorHandler(eventBus);
    const persistentMemory = new PersistentMemory(eventBus, options.dataDir);
    const preferenceSystem = new PreferenceSystem(persistentMemory, eventBus);
    const pluginManager = new PluginManager(intentEngine);
    const planner = new Planner(eventBus, pluginManager, (plan) => {
        taskManager.executePlan(plan);
    });
    const audioSessionManager = options.ttsProvider ? new AudioSessionManager(eventBus) : undefined;
    const textToSpeech = options.ttsProvider && audioSessionManager
        ? new TextToSpeech(eventBus, options.ttsProvider, audioSessionManager)
        : undefined;

    const plugins = options.plugins ?? [
        new AppsPlugin(),
        new MediaPlugin(),
        new TimePlugin(),
        new VisionPlugin(),
        new CorePlugin(),
    ];

    plugins.forEach((plugin) => {
        pluginManager.registerPlugin(plugin);
    });

    if (options.onSpeakResponse) {
        eventBus.subscribe(SystemEventTypes.SpeakResponse, (event) => {
            const speakEvent = event as SpeakResponseEvent;
            options.onSpeakResponse!(speakEvent.payload.text);
        });
    }

    return {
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
        preferenceSystem,
        pluginManager,
        planner,
        audioSessionManager,
        textToSpeech,
        publishUserInput(text: string, source: string = "unknown"): void {
            eventBus.publish(new UserInputReceivedEvent({ text, source }));
        },
        async shutdown(): Promise<void> {
            if (options.ttsProvider) {
                await options.ttsProvider.stop();
            }
            await eventBus.shutdown();
            await persistentMemory.shutdown();
        },
    };
}
