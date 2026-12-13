// Enhanced health check — reports component status for production monitoring.

/** Status of an individual component. */
export interface ComponentStatus {
  readonly status: 'ok' | 'degraded' | 'unavailable';
  readonly message?: string;
}

/** Full health check response. */
export interface HealthCheckResult {
  readonly status: 'ok' | 'degraded' | 'unavailable';
  readonly uptime: number;
  readonly memory: NodeJS.MemoryUsage;
  readonly components: Record<string, ComponentStatus>;
  readonly version: string;
  readonly timestamp: string;
}

/** Track component health dynamically. */
const componentStates = new Map<string, () => ComponentStatus>();

/** Reads current memory usage. Injectable so thresholds are testable. */
export type MemoryReader = () => NodeJS.MemoryUsage;

/** Heap utilisation above which the process is considered out of headroom. */
const HEAP_UNAVAILABLE_RATIO = 0.95;
/** Heap utilisation above which the process is degraded but still serving. */
const HEAP_DEGRADED_RATIO = 0.85;

/**
 * Initialize built-in health checks (memory, uptime).
 *
 * @param readMemory Memory reader. Defaults to `process.memoryUsage`; tests
 *   inject a fixed reading to exercise the degradation thresholds.
 */
export function initHealthComponents(readMemory: MemoryReader = () => process.memoryUsage()): void {
  registerHealthComponent('memory', () => {
    const mem = readMemory();
    const heapRatio = mem.heapUsed / mem.heapTotal;
    if (heapRatio > HEAP_UNAVAILABLE_RATIO) {
      return { status: 'unavailable', message: 'Heap usage exceeds 95%' };
    }
    if (heapRatio > HEAP_DEGRADED_RATIO) {
      return { status: 'degraded', message: 'Heap usage exceeds 85%' };
    }
    return { status: 'ok' };
  });

  registerHealthComponent('uptime', () => ({ status: 'ok' }));
}

/** Remove every registered component. Intended for test isolation. */
export function clearHealthComponents(): void {
  componentStates.clear();
}

/** Register a component for health checking. */
export function registerHealthComponent(name: string, checker: () => ComponentStatus): void {
  componentStates.set(name, checker);
}

/** Collect and return the full health check result. */
export function getHealth(): HealthCheckResult {
  const components: Record<string, ComponentStatus> = {};
  let overall: HealthCheckResult['status'] = 'ok';

  for (const [name, checker] of componentStates) {
    const status = checker();
    components[name] = status;
    if (status.status === 'unavailable') {
      overall = 'unavailable';
    } else if (status.status === 'degraded' && overall !== 'unavailable') {
      overall = 'degraded';
    }
  }

  return {
    status: overall,
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    components,
    version: process.env.npm_package_version ?? '0.0.0',
    timestamp: new Date().toISOString(),
  };
}
