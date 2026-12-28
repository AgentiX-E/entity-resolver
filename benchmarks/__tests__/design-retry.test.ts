// Tests for the design-call retry helper: only invalid completions retry.

import { describe, it, expect } from 'vitest';
import {
  DESIGN_RETRY_ATTEMPTS,
  DESIGN_RETRY_TEMPERATURE,
  designRetryTemperature,
  withDesignRetry,
} from '../lib/design-retry.js';

function invalidCompletion(): Error & { code: string } {
  return Object.assign(new Error('rules: must hold at most 24 rules'), {
    code: 'ER_CONFIG_INVALID_INPUT',
  });
}

describe('withDesignRetry', () => {
  it('returns the first valid result without retrying', async () => {
    let calls = 0;
    const result = await withDesignRetry(async () => {
      calls++;
      return 'ok';
    });
    expect(result).toBe('ok');
    expect(calls).toBe(1);
  });

  it('retries invalid completions until one validates', async () => {
    let calls = 0;
    const retried: number[] = [];
    const result = await withDesignRetry(
      async () => {
        calls++;
        if (calls < 3) throw invalidCompletion();
        return calls;
      },
      { onRetry: (attempt) => retried.push(attempt) },
    );
    expect(result).toBe(3);
    expect(calls).toBe(3);
    expect(retried).toEqual([1, 2]);
  });

  it('propagates after the final attempt and never retries other errors', async () => {
    let calls = 0;
    await expect(
      withDesignRetry(async () => {
        calls++;
        throw invalidCompletion();
      }),
    ).rejects.toThrow(/at most 24 rules/);
    expect(calls).toBe(DESIGN_RETRY_ATTEMPTS);

    let networkCalls = 0;
    await expect(
      withDesignRetry(async () => {
        networkCalls++;
        throw new Error('socket hang up');
      }),
    ).rejects.toThrow(/socket hang up/);
    expect(networkCalls).toBe(1);
  });

  it('rejects a non-positive attempts value', async () => {
    await expect(withDesignRetry(async () => 'x', { attempts: 0 })).rejects.toThrow(
      /positive integer/,
    );
  });
});

describe('designRetryTemperature', () => {
  it('starts deterministic and warms only retries', () => {
    expect(designRetryTemperature(1)).toBe(0);
    expect(designRetryTemperature(2)).toBe(DESIGN_RETRY_TEMPERATURE);
    expect(designRetryTemperature(3)).toBe(DESIGN_RETRY_TEMPERATURE);
  });

  it('passes the attempt number to the wrapped call', async () => {
    const seen: number[] = [];
    await withDesignRetry(async (attempt) => {
      seen.push(attempt);
      if (attempt < 2) throw invalidCompletion();
      return attempt;
    });
    expect(seen).toEqual([1, 2]);
  });
});
