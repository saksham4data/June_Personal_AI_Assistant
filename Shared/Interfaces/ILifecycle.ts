/**
 * Lifecycle interface for all modules that hold resources.
 * Ensures graceful startup and shutdown across the system.
 */
export interface ILifecycle {
    initialize?(): Promise<void> | void;
    shutdown?(): Promise<void> | void;
}

