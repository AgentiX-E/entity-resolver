/**
 * Dashboard Event Bus — lightweight cross-component communication.
 *
 * Enables decoupled interaction between dashboard components:
 * - Cluster click → Waterfall updates to show best pair
 * - Threshold drag → Histogram + Cluster re-render
 * - Pair select → Comparison Viewer shows details
 *
 * Zero dependencies. Uses DOM CustomEvent under the hood
 * for interoperability with Web Components.
 */

export type DashboardEventType =
  'cluster:select' | 'pair:select' | 'threshold:change' | 'record:hover' | 'view:switch';

export interface DashboardEvent {
  type: DashboardEventType;
  detail?: Record<string, unknown> | undefined;
}

type EventHandler = (event: DashboardEvent) => void;

/** Every event type the bus bridges between DOM and internal handlers. */
const EVENT_TYPES: readonly DashboardEventType[] = [
  'cluster:select',
  'pair:select',
  'threshold:change',
  'record:hover',
  'view:switch',
];

/** Singleton event bus shared across all dashboard components. */
class DashboardEventBus {
  private handlers = new Map<DashboardEventType, Set<EventHandler>>();
  private element: HTMLElement;
  private domListeners: (() => void)[] = [];

  constructor(root: HTMLElement) {
    this.element = root;
    // Bridge the DOM back into the handler map. Every emission travels as a
    // CustomEvent, so a bus instance shares events with any other bus (or
    // plain dispatchEvent call) on the same element instead of being an
    // isolated island.
    for (const type of EVENT_TYPES) {
      const name = `er-dashboard:${type}`;
      const listener = (e: Event): void => {
        const event = (e as CustomEvent<DashboardEvent>).detail ?? { type };
        this.dispatchLocal(event);
      };
      root.addEventListener(name, listener);
      this.domListeners.push(() => {
        root.removeEventListener(name, listener);
      });
    }
  }

  /** Dispatch an event to every bus listening on the same element. */
  emit(type: DashboardEventType, detail?: Record<string, unknown>): void {
    this.element.dispatchEvent(
      new CustomEvent(`er-dashboard:${type}`, {
        bubbles: true,
        composed: true,
        detail: { type, detail } satisfies DashboardEvent,
      }),
    );
  }

  /** Run the local handlers for one event, isolating handler failures. */
  private dispatchLocal(event: DashboardEvent): void {
    const listeners = this.handlers.get(event.type);
    if (!listeners) return;
    for (const handler of listeners) {
      try {
        handler(event);
      } catch {
        // Never let one handler crash break others
      }
    }
  }

  /** Register a listener for a specific event type. Returns unsubscribe function. */
  on(type: DashboardEventType, handler: EventHandler): () => void {
    let listeners = this.handlers.get(type);
    if (!listeners) {
      listeners = new Set();
      this.handlers.set(type, listeners);
    }
    listeners.add(handler);
    return () => {
      listeners?.delete(handler);
    };
  }

  /** Remove all handlers and DOM bridges. Used for cleanup on unmount. */
  destroy(): void {
    this.handlers.clear();
    for (const off of this.domListeners) off();
    this.domListeners = [];
  }
}

export { DashboardEventBus };
