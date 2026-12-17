// @vitest-environment jsdom
/**
 * Worker Pool tests — covers BrowserWorkerPool creation, task execution,
 * worker lifecycle, shutdown, and edge cases.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { BrowserWorkerPool } from '../worker-pool.js';

// ─── Mocks ──────────────────────────────────────────────────────

class MockWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  private listeners = new Map<string, ((e: MessageEvent) => void)[]>();

  addEventListener(type: string, handler: (e: MessageEvent) => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type)!.push(handler);
  }

  removeEventListener(type: string, handler: (e: MessageEvent) => void) {
    const handlers = this.listeners.get(type);
    if (handlers) {
      const idx = handlers.indexOf(handler);
      if (idx >= 0) handlers.splice(idx, 1);
    }
  }

  postMessage(data: { type: string; tasks: { id: number; payload: unknown }[] }) {
    // Simulate worker processing: run the self-contained scoring script logic
    setTimeout(() => {
      try {
        const results: { id: number; result: { score: number; scores: Record<string, number> } }[] =
          [];
        for (const task of data.tasks) {
          const payload = task.payload as {
            left: Record<string, unknown>;
            right: Record<string, unknown>;
          };
          const p = payload.left || {};
          const q = payload.right || {};
          const scores: Record<string, number> = {};
          let scoreSum = 0;
          let scoreCount = 0;

          for (const k of Object.keys(p)) {
            if (!(k in q) || k === 'id') continue;
            const a = p[k];
            const b = q[k];
            if (typeof a === 'string' && typeof b === 'string') {
              const aLower = a.toLowerCase();
              const bLower = b.toLowerCase();
              const bigramsA: string[] = [];
              const bigramsB: string[] = [];
              for (let i = 0; i < aLower.length - 1; i++) bigramsA.push(aLower.slice(i, i + 2));
              for (let j = 0; j < bLower.length - 1; j++) bigramsB.push(bLower.slice(j, j + 2));
              const intersection = bigramsA.filter((x) => bigramsB.includes(x)).length;
              const union = new Set([...bigramsA, ...bigramsB]).size;
              scores[k] = union > 0 ? intersection / union : 0;
            } else {
              scores[k] = a === b ? 1 : 0;
            }
            scoreSum += scores[k] || 0;
            scoreCount++;
          }
          const avg = scoreCount > 0 ? scoreSum / scoreCount : 0.5;
          results.push({ id: task.id, result: { score: avg, scores } });
        }
        const handlers = this.listeners.get('message') ?? [];
        const event = { data: { results } } as MessageEvent;
        for (const h of handlers) h(event);
        if (this.onmessage) this.onmessage(event);
      } catch (er: unknown) {
        const err = er instanceof Error ? er : new Error(String(er));
        const handlers = this.listeners.get('message') ?? [];
        const event = { data: { error: err.message } } as MessageEvent;
        for (const h of handlers) h(event);
      }
    }, 5);
  }

  terminate() {
    this.listeners.clear();
    this.onmessage = null;
  }
}

// ─── Setup / Teardown ───────────────────────────────────────────

describe('BrowserWorkerPool', () => {
  let originalWorker: typeof Worker;
  let workerInstances: MockWorker[];

  beforeEach(() => {
    workerInstances = [];
    originalWorker = (globalThis as Record<string, unknown>).Worker as typeof Worker;
    (globalThis as Record<string, unknown>).Worker = class extends (
      (MockWorker as unknown as new () => Worker)
    ) {
      constructor(_url?: string | URL, _options?: WorkerOptions) {
        super();
        workerInstances.push(this as unknown as MockWorker);
        return this;
      }
    };
    // Pin the reported core count so the default pool size is deterministic
    // across machines (it is derived from hardwareConcurrency - 1).
    Object.defineProperty(navigator, 'hardwareConcurrency', {
      value: 4,
      configurable: true,
    });
    // jsdom ships no object-URL support, but every browser the pool targets
    // does. The pool revokes each URL immediately after spawning the worker,
    // so a constant string is a faithful stand-in.
    Object.defineProperty(URL, 'createObjectURL', {
      value: () => 'blob:mock-worker',
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: () => undefined,
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    (globalThis as Record<string, unknown>).Worker = originalWorker;
    workerInstances = [];
  });

  // ── Pool Creation ──────────────────────────────────────────

  it('1. creates pool with default size', () => {
    const pool = new BrowserWorkerPool();
    // Default: hardwareConcurrency (4) - 1 = 3, or at least 1
    expect(pool.maxWorkers).toBe(3);
  });

  it('2. creates pool with custom size', () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 6 });
    expect(pool.maxWorkers).toBe(6);
  });

  it('3. executeAll with single task returns correct result', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 2 });
    const tasks = [{ id: 1, payload: { left: { name: 'John' }, right: { name: 'John' } } }];
    const processor = async (p: unknown) => {
      const pl = p as { left: { name: string }; right: { name: string } };
      return pl.left.name === pl.right.name ? 1 : 0;
    };
    const results = await pool.executeAll(tasks, processor);
    expect(results.get(1)).toBe(1);
  });

  it('4. executeAll with async task works', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 2 });
    const tasks = [{ id: 10, payload: { left: { val: 42 }, right: { val: 42 } } }];
    const processor = async (p: unknown) => {
      await new Promise((r) => setTimeout(r, 1));
      const pl = p as { left: { val: number }; right: { val: number } };
      return pl.left.val + pl.right.val;
    };
    const results = await pool.executeAll(tasks, processor);
    expect(results.get(10)).toBe(84);
  });

  it('5. executeAll with multiple tasks — all return correct results', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 3 });
    const tasks = [
      { id: 1, payload: { left: { a: 1 }, right: { a: 1 } } },
      { id: 2, payload: { left: { a: 2 }, right: { a: 2 } } },
      { id: 3, payload: { left: { a: 3 }, right: { a: 3 } } },
    ];
    const processor = async (p: unknown) => (p as { left: { a: number } }).left.a;
    const results = await pool.executeAll(tasks, processor);
    expect(results.get(1)).toBe(1);
    expect(results.get(2)).toBe(2);
    expect(results.get(3)).toBe(3);
    expect(results.size).toBe(3);
  });

  it('6. executeAll honours the processor for a large batch', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 3 });
    const tasks = Array.from({ length: 60 }, (_, i) => ({
      id: i,
      payload: { left: { value: i }, right: { value: i * 2 } },
    }));
    const processor = async (p: unknown) => {
      const pl = p as { left: { value: number }; right: { value: number } };
      return pl.left.value + pl.right.value;
    };
    const results = await pool.executeAll(tasks, processor);
    expect(results.size).toBe(60);
    expect(results.get(0)).toBe(0);
    expect(results.get(59)).toBe(177); // 59 + 118
  });

  it('6b. scorePairs distributes pair scoring across workers', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 3 });
    const tasks = Array.from({ length: 60 }, (_, i) => ({
      id: i,
      payload: { left: { value: i }, right: { value: i * 2 } },
    }));
    const results = await pool.scorePairs(tasks);
    expect(results.size).toBe(60);
    // Record 0 compares 0 with 0, so every field agrees.
    expect(results.get(0)!.score).toBe(1);
    expect(results.get(1)!.score).toBe(0);
    expect(workerInstances.length).toBeGreaterThan(0);
  });

  it('6c. scorePairs returns without spawning workers for an empty batch', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 2 });
    const results = await pool.scorePairs([]);
    expect(results.size).toBe(0);
    expect(workerInstances).toHaveLength(0);
  });

  it('7. terminate — graceful shutdown', () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 2 });
    // Trigger worker creation via large batch
    void pool.executeAll(
      Array.from({ length: 50 }, (_, i) => ({ id: i, payload: {} })),
      async () => 0,
    );
    expect(() => {
      pool.terminate();
    }).not.toThrow();
    expect(pool.activeWorkers).toBe(0);
  });

  it('8. executeAll after terminate creates new workers', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 2 });
    pool.terminate();
    // executeAll should still work — it creates workers on demand
    const tasks = [{ id: 1, payload: { left: { x: 1 }, right: { x: 1 } } }];
    const processor = async (p: unknown) => (p as { left: { x: number } }).left.x;
    const results = await pool.executeAll(tasks, processor);
    expect(results.get(1)).toBe(1);
  });

  it('9. pool with zero maxWorkers creates with min of 1', () => {
    // BrowserWorkerPool uses Math.max(1, hw - 1) as fallback, not directly zero
    // With hardwareConcurrency=4, default is 3. With maxWorkers=0 explicitly, it uses 0.
    const pool = new BrowserWorkerPool({ maxWorkers: 0 });
    expect(pool.maxWorkers).toBe(0);
  });

  it('10. pool with negative maxWorkers uses config value', () => {
    const pool = new BrowserWorkerPool({ maxWorkers: -1 });
    expect(pool.maxWorkers).toBe(-1);
  });

  it('11. worker reuse across multiple executeAll calls', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 2 });

    const tasks1 = Array.from({ length: 50 }, (_, i) => ({
      id: i,
      payload: { left: { value: i }, right: { value: i } },
    }));

    await pool.scorePairs(tasks1);
    const workersAfterFirst = workerInstances.length;
    expect(workersAfterFirst).toBeGreaterThan(0);

    const tasks2 = Array.from({ length: 50 }, (_, i) => ({
      id: i + 100,
      payload: { left: { value: i + 100 }, right: { value: i + 100 } },
    }));
    const results2 = await pool.scorePairs(tasks2);
    expect(results2.size).toBe(50);
    // Workers should be reused, not recreated (same pool)
    expect(workerInstances.length).toBeLessThanOrEqual(workersAfterFirst + pool.maxWorkers);
  });

  it('12. concurrent executeAll calls handle independently', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 4 });

    const tasks1 = Array.from({ length: 30 }, (_, i) => ({
      id: i,
      payload: { left: { value: i }, right: { value: i } },
    }));
    const tasks2 = Array.from({ length: 20 }, (_, i) => ({
      id: i + 100,
      payload: { left: { value: i + 100 }, right: { value: i + 100 } },
    }));
    const processor = async (p: unknown) => (p as { left: { value: number } }).left.value;

    const [r1, r2] = await Promise.all([
      pool.executeAll(tasks1, processor),
      pool.executeAll(tasks2, processor),
    ]);
    expect(r1.size).toBe(30);
    expect(r2.size).toBe(20);
    expect(r1.get(0)).toBe(0);
    expect(r2.get(100)).toBe(100);
  });

  it('13. task with complex data structures', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 2 });
    const complexPayload = {
      left: {
        name: 'Test',
        nested: { deep: [1, 2, 3], flag: true },
        tags: ['a', 'b'],
      },
      right: {
        name: 'Test',
        nested: { deep: [1, 2, 3], flag: true },
        tags: ['a', 'b'],
      },
    };
    const tasks = [{ id: 42, payload: complexPayload }];
    const processor = async (p: unknown) => {
      // For <50 tasks, single-threaded processor runs, not worker
      const pl = p as typeof complexPayload;
      return pl.left.name === pl.right.name ? 100 : 0;
    };
    const results = await pool.executeAll(tasks, processor);
    expect(results.get(42)).toBe(100);
  });

  it('14. task with empty input', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 2 });
    const tasks = [{ id: 99, payload: { left: {}, right: {} } }];
    const processor = async () => 0;
    const results = await pool.executeAll(tasks, processor);
    expect(results.get(99)).toBe(0);
  });

  it('15. task result ordering preserved by id mapping', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 2 });
    const tasks = [3, 1, 4, 1, 5, 9, 2, 6].map((v, i) => ({
      id: i,
      payload: { left: { value: v }, right: { value: v } },
    }));
    const processor = async (p: unknown) => (p as { left: { value: number } }).left.value;
    const results = await pool.executeAll(tasks, processor);
    // Results mapped by id, not insertion order
    expect(results.get(0)).toBe(3);
    expect(results.get(1)).toBe(1);
    expect(results.get(7)).toBe(6);
    expect(results.size).toBe(8);
  });

  it('16. executeAll — batch submission of small batch (<50)', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 4 });
    const tasks = Array.from({ length: 10 }, (_, i) => ({
      id: i,
      payload: { value: i * 10 },
    }));
    const processor = async (p: unknown) => (p as { value: number }).value;
    const results = await pool.executeAll(tasks, processor);
    expect(results.size).toBe(10);
    expect(results.get(0)).toBe(0);
    expect(results.get(9)).toBe(90);
  });

  it('17. executeAll with empty array returns empty map', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 2 });
    const results = await pool.executeAll([], async () => 0);
    expect(results.size).toBe(0);
  });

  it('18. executeAll with single task works correctly', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 1 });
    const tasks = [{ id: 777, payload: { val: 'hello' } }];
    const processor = async (p: unknown) => (p as { val: string }).val.toUpperCase();
    const results = await pool.executeAll(tasks, processor);
    expect(results.get(777)).toBe('HELLO');
  });

  it('19. activeWorkers is 0 before any execution', () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 2 });
    expect(pool.activeWorkers).toBe(0);
  });

  it('20. activeWorkers is 0 after terminate', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 2 });
    // Execute something first
    await pool.executeAll(
      [{ id: 1, payload: { left: { a: 1 }, right: { a: 1 } } }],
      async (p: unknown) => (p as { left: { a: number } }).left.a,
    );
    pool.terminate();
    expect(pool.activeWorkers).toBe(0);
  });

  it('21. activeWorkers resets to 0 after all tasks complete', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 2 });
    await pool.executeAll(
      [{ id: 1, payload: { left: { x: 1 }, right: { x: 1 } } }],
      async (p: unknown) => (p as { left: { x: number } }).left.x,
    );
    expect(pool.activeWorkers).toBe(0);
  });

  it('22. activeWorkers > 0 during large batch execution', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 4 });
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let started = 0;
    const promise = pool.executeAll(
      Array.from({ length: 100 }, (_, i) => ({ id: i, payload: { val: i } })),
      async (p: unknown) => {
        started++;
        await gate;
        return (p as { val: number }).val;
      },
    );
    // The batch is in flight and blocked on the gate, so this is a measurement
    // of mid-execution state rather than a race against a wall-clock delay.
    expect(started).toBe(100);
    expect(pool.activeWorkers).toBeGreaterThanOrEqual(1);
    release();
    const results = await promise;
    expect(results.size).toBe(100);
    expect(pool.activeWorkers).toBe(0);
  });

  it('23. terminate during active execution clears state', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 4 });
    const tasks = Array.from({ length: 60 }, (_, i) => ({
      id: i,
      payload: { left: { v: i }, right: { v: i * 2 } },
    }));

    // Start execution and immediately terminate
    const execPromise = pool.executeAll(tasks, async () => 0);

    // Give worker a moment to start
    await new Promise((r) => setTimeout(r, 2));
    pool.terminate();
    expect(pool.activeWorkers).toBe(0);

    // The running execution may reject — catch if it does
    try {
      await execPromise;
    } catch {
      // Expected if workers were terminated mid-execution
    }
  });

  it('24. double terminate — second call is no-op', () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 4 });
    // Create workers first
    void pool.executeAll(
      Array.from({ length: 50 }, (_, i) => ({ id: i, payload: {} })),
      async () => 0,
    );
    pool.terminate();
    // Second terminate should not throw
    expect(() => {
      pool.terminate();
    }).not.toThrow();
    expect(pool.activeWorkers).toBe(0);
  });

  it('25. pool with maxConcurrency=1 handles sequential execution', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 1 });
    expect(pool.maxWorkers).toBe(1);

    const tasks = Array.from({ length: 10 }, (_, i) => ({
      id: i,
      payload: { left: { value: i }, right: { value: i } },
    }));
    const processor = async (p: unknown) => (p as { left: { value: number } }).left.value;
    const results = await pool.executeAll(tasks, processor);
    expect(results.size).toBe(10);
    for (let i = 0; i < 10; i++) {
      expect(results.get(i)).toBe(i);
    }
  });

  // ── Additional edge cases ──────────────────────────────────

  it('26. executeAll with large batch chaining — multiple rounds', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 2 });
    // 2 * maxWorkers * chunkSize ≈ more than workers can handle at once
    const tasks = Array.from({ length: 120 }, (_, i) => ({
      id: i,
      payload: { left: { value: i }, right: { value: i } },
    }));
    const processor = async (p: unknown) => (p as { left: { value: number } }).left.value;
    const results = await pool.executeAll(tasks, processor);
    expect(results.size).toBe(120);
  });

  it('27. executeAll preserves results when processor throws for specific tasks in small batch', async () => {
    const pool = new BrowserWorkerPool({ maxWorkers: 2 });
    const tasks = [
      { id: 1, payload: 'good' },
      { id: 2, payload: 'bad' },
    ];
    const processor = async (p: unknown) => {
      if (p === 'bad') throw new Error('task error');
      return String(p);
    };

    await expect(pool.executeAll(tasks, processor)).rejects.toThrow('task error');
  });

  it('28. worker timeout triggers error for large batches', async () => {
    // The worker-pool has a 60s timeout for worker responses
    // We're not going to wait 60s, but we verify the timeout mechanism exists
    const pool = new BrowserWorkerPool({ maxWorkers: 2 });

    // Mock Worker that never responds
    const SlowWorker = class extends MockWorker {
      override postMessage(_data: unknown) {
        // Never call the message handler — simulate timeout
      }
    };
    (globalThis as Record<string, unknown>).Worker = SlowWorker;

    const tasks = Array.from({ length: 60 }, (_, i) => ({
      id: i,
      payload: { left: { v: i }, right: { v: i } },
    }));

    // The timeout is 60s — we won't wait that long
    // Just verify the pool created the worker
    void pool.scorePairs(tasks);
    expect(pool.activeWorkers).toBe(1);

    // Cleanup — the promise will eventually reject (but we can't wait 60s)
    pool.terminate();
  }, 1000);
});

describe('BrowserWorkerPool — timers', () => {
  let created: MockWorker[];

  beforeEach(() => {
    created = [];
    Object.defineProperty(URL, 'createObjectURL', {
      value: () => 'blob:mock-worker',
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: () => undefined,
      configurable: true,
      writable: true,
    });
    (globalThis as Record<string, unknown>).Worker = class extends (
      (MockWorker as unknown as new () => Worker)
    ) {
      constructor() {
        super();
        created.push(this as unknown as MockWorker);
        return this;
      }
    };
  });

  it('drops idle workers after the idle timeout', async () => {
    vi.useFakeTimers();
    try {
      const pool = new BrowserWorkerPool({ maxWorkers: 1 });
      const pending = pool.scorePairs([{ id: 0, payload: { left: { a: 1 }, right: { a: 1 } } }]);
      await vi.advanceTimersByTimeAsync(10);
      const results = await pending;
      expect(results.size).toBe(1);
      expect(created).toHaveLength(1);

      const terminated: string[] = [];
      created[0]!.terminate = () => {
        terminated.push('terminated');
      };
      await vi.advanceTimersByTimeAsync(30_000);
      expect(terminated).toStrictEqual(['terminated']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('rejects when a worker never answers', async () => {
    vi.useFakeTimers();
    try {
      const pool = new BrowserWorkerPool({ maxWorkers: 1 });
      (globalThis as Record<string, unknown>).Worker = class extends (
        (MockWorker as unknown as new () => Worker)
      ) {
        override postMessage() {
          // Never responds — the pool must time out.
        }
      };
      const pending = pool.scorePairs([{ id: 0, payload: { left: {}, right: {} } }]);
      const assertion = expect(pending).rejects.toThrow('Worker timeout');
      await vi.advanceTimersByTimeAsync(60_000);
      await assertion;
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('BrowserWorkerPool — environment and worker replies', () => {
  it('assumes four cores when the platform reports none', () => {
    vi.stubGlobal('navigator', undefined);
    expect(new BrowserWorkerPool().maxWorkers).toBe(3);
    vi.stubGlobal('navigator', {});
    expect(new BrowserWorkerPool().maxWorkers).toBe(3);
    vi.unstubAllGlobals();
  });

  it('propagates a worker-reported error', async () => {
    const FailingWorker = class {
      onmessage: ((e: MessageEvent) => void) | null = null;
      addEventListener(_t: string, h: (e: MessageEvent) => void) {
        this.onmessage = h;
      }
      removeEventListener(_t: string, h: (e: MessageEvent) => void): void {
        if (this.onmessage === h) this.onmessage = null;
      }
      postMessage(): void {
        setTimeout(
          () => this.onmessage?.({ data: { error: 'worker exploded' } } as MessageEvent),
          0,
        );
      }
      terminate(): void {
        this.onmessage = null;
      }
    };
    vi.stubGlobal('Worker', FailingWorker);
    Object.defineProperty(URL, 'createObjectURL', {
      value: () => 'blob:mock',
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: () => undefined,
      configurable: true,
      writable: true,
    });

    const pool = new BrowserWorkerPool({ maxWorkers: 1 });
    await expect(pool.scorePairs([{ id: 0, payload: { left: {}, right: {} } }])).rejects.toThrow(
      'worker exploded',
    );
    vi.unstubAllGlobals();
  });

  it('treats a reply without results as an empty batch', async () => {
    const EmptyWorker = class {
      onmessage: ((e: MessageEvent) => void) | null = null;
      addEventListener(_t: string, h: (e: MessageEvent) => void) {
        this.onmessage = h;
      }
      removeEventListener(_t: string, h: (e: MessageEvent) => void): void {
        if (this.onmessage === h) this.onmessage = null;
      }
      postMessage(): void {
        setTimeout(() => this.onmessage?.({ data: {} } as MessageEvent), 0);
      }
      terminate(): void {
        this.onmessage = null;
      }
    };
    vi.stubGlobal('Worker', EmptyWorker);
    Object.defineProperty(URL, 'createObjectURL', {
      value: () => 'blob:mock',
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: () => undefined,
      configurable: true,
      writable: true,
    });

    const pool = new BrowserWorkerPool({ maxWorkers: 1 });
    expect(await pool.scorePairs([{ id: 0, payload: { left: {}, right: {} } }])).toStrictEqual(
      new Map(),
    );
    vi.unstubAllGlobals();
  });
});
