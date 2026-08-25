export type ActionHandlerFn = (
    parameters: Record<string, any>,
    taskId: string,
    complete: (success: boolean, result?: any) => void
) => void;

/**
 * AndroidActionHandler
 *
 * Generic action dispatch registry for the platform layer.
 * Maintains no Android-specific knowledge or OS dependencies.
 *
 * Flow:
 *   TypeScript actionRequested
 *     ↓
 *   Action name lookup
 *     ↓
 *   Registered platform handler (e.g. Kotlin/Android adapter)
 *     ↓
 *   Completion callback
 */
export class AndroidActionHandler {
    private handlers: Map<string, ActionHandlerFn> = new Map();

    public register(actionName: string, handler: ActionHandlerFn): void {
        this.handlers.set(actionName, handler);
    }

    public unregister(actionName: string): void {
        this.handlers.delete(actionName);
    }

    public hasHandler(actionName: string): boolean {
        return this.handlers.has(actionName);
    }

    /**
     * Dispatches an action to its registered handler.
     * Returns true if a handler was registered and invoked; false otherwise.
     */
    public handle(
        actionName: string,
        parameters: Record<string, any>,
        taskId: string,
        complete: (success: boolean, result?: any) => void
    ): boolean {
        const handler = this.handlers.get(actionName);
        if (handler) {
            try {
                handler(parameters, taskId, complete);
                return true;
            } catch (error) {
                console.error(`[AndroidActionHandler] Error executing handler for action "${actionName}":`, error);
                complete(false, { error: error instanceof Error ? error.message : String(error) });
                return true;
            }
        }
        return false;
    }

    public clear(): void {
        this.handlers.clear();
    }
}
