// Tests for heap-pressure health thresholds.
//
// The memory reader is injected so each threshold band is exercised
// deterministically instead of trying to provoke real heap exhaustion.
import { describe, it, expect, beforeEach } from 'vitest';
import {
  clearHealthComponents,
  getHealth,
  initHealthComponents,
  registerHealthComponent,
  type MemoryReader,
} from '../../logging/health.js';

const HEAP_TOTAL = 100;

function memoryAt(heapUsed: number): MemoryReader {
  return () => ({
    rss: heapUsed,
    heapTotal: HEAP_TOTAL,
    heapUsed,
    external: 0,
    arrayBuffers: 0,
  });
}

describe('health memory thresholds', () => {
  beforeEach(() => {
    clearHealthComponents();
  });

  it('reports ok below the degraded band', () => {
    initHealthComponents(memoryAt(50));
    const health = getHealth();

    expect(health.components.memory).toEqual({ status: 'ok' });
    expect(health.status).toBe('ok');
  });

  it('reports degraded between 85% and 95% heap usage', () => {
    initHealthComponents(memoryAt(90));
    const health = getHealth();

    expect(health.components.memory).toEqual({
      status: 'degraded',
      message: 'Heap usage exceeds 85%',
    });
    expect(health.status).toBe('degraded');
  });

  it('reports unavailable above 95% heap usage', () => {
    initHealthComponents(memoryAt(99));
    const health = getHealth();

    expect(health.components.memory).toEqual({
      status: 'unavailable',
      message: 'Heap usage exceeds 95%',
    });
    expect(health.status).toBe('unavailable');
  });

  it('registers an uptime probe alongside the memory probe', () => {
    initHealthComponents(memoryAt(10));
    const health = getHealth();

    expect(health.components.uptime).toEqual({ status: 'ok' });
  });

  it('defaults to the live process memory reader', () => {
    initHealthComponents();
    const health = getHealth();

    // The real process is nowhere near the heap ceiling during a test run.
    expect(health.components.memory?.status).toBe('ok');
    expect(health.memory.heapUsed).toBeGreaterThan(0);
  });

  it('reports the package version when npm exposes it', () => {
    const previous = process.env.npm_package_version;
    process.env.npm_package_version = '9.9.9-test';
    try {
      expect(getHealth().version).toBe('9.9.9-test');
    } finally {
      if (previous === undefined) delete process.env.npm_package_version;
      else process.env.npm_package_version = previous;
    }
  });

  it('falls back to a zero version when npm exposes none', () => {
    const previous = process.env.npm_package_version;
    delete process.env.npm_package_version;
    try {
      expect(getHealth().version).toBe('0.0.0');
    } finally {
      if (previous !== undefined) process.env.npm_package_version = previous;
    }
  });

  it('keeps the worst status once unavailable has been reported', () => {
    // Insertion order matters: the degraded probe is evaluated *after* the
    // unavailable memory probe and must not downgrade the overall status.
    initHealthComponents(memoryAt(99));
    registerHealthComponent('late-degraded', () => ({ status: 'degraded' }));

    expect(getHealth().status).toBe('unavailable');
  });
});
