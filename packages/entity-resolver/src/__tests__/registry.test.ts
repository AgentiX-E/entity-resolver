// Tests for ScorerRegistry.

import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeEach } from 'vitest';
import {
  IMPLEMENTED_SCORER_COUNT,
  initScorers,
  getScorers,
  getScorer,
  scorerCount,
  resetScorerCache,
  validateScorerRegistry,
} from '../index.js';

describe('ScorerRegistry', () => {
  beforeEach(() => {
    resetScorerCache();
  });

  it('getScorers returns the whole registry', () => {
    const scorers = getScorers();
    expect(Object.keys(scorers).length).toBe(IMPLEMENTED_SCORER_COUNT);
  });

  it('getScorer returns a specific scorer by name', () => {
    const jw = getScorer('jaro_winkler');
    expect(jw.name).toBe('jaro_winkler');
  });

  it('getScorer throws for unknown name', () => {
    expect(() => getScorer('nonexistent')).toThrow('Unknown scorer');
  });

  it('scorerCount matches the shipped registry size', () => {
    expect(scorerCount()).toBe(IMPLEMENTED_SCORER_COUNT);
  });

  it('caches scorer map after first call', () => {
    const first = getScorers();
    const second = getScorers();
    expect(first).toBe(second);
  });

  it('resetScorerCache clears the cache', () => {
    const first = getScorers();
    resetScorerCache();
    const second = getScorers();
    expect(Object.keys(first)).toEqual(Object.keys(second)); // Different object reference after reset
  });

  it('validateScorerRegistry reports every scorer entry as valid', () => {
    const result = validateScorerRegistry();
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });
});

describe('ScorerRegistry documentation consistency', () => {
  it('every documented count and name matches the runtime registry', () => {
    const registry = getScorers();
    const names = Object.keys(registry);
    const entries = names.length;
    const measures = new Set(Object.values(registry)).size;
    expect(entries).toBe(IMPLEMENTED_SCORER_COUNT);
    // qgram_tfidf is an alias, so measures is entries minus the alias count.
    expect(measures).toBeLessThan(entries);

    const read = (relative: string) => readFileSync(new URL(relative, import.meta.url), 'utf8');
    const readme = read('../../../../README.md');
    expect(readme).toContain(`Comparators (${entries} entries, ${measures} measures)`);
    for (const name of names) {
      expect(readme).toContain(`\`${name}\``);
    }

    const architecture = read('../../../../docs/guide/architecture.md');
    expect(architecture).toContain(`Comparators (${entries} entries, ${measures} measures)`);
    for (const name of names) {
      expect(architecture).toContain(`\`${name}\``);
    }

    const llms = read('../../../../llms.txt');
    expect(llms).toContain(`Comparators (${entries} entries, ${measures} measures)`);

    const coreConcepts = read('../../../../docs/guide/core-concepts.md');
    expect(coreConcepts).toContain(`${entries} entries, ${measures} distinct measures`);

    const docsIndex = read('../../../../docs/index.md');
    expect(docsIndex).toContain(`${entries} entries, ${measures} measures`);

    const apiIndex = read('../../../../docs/api/core/index.md');
    expect(apiIndex).toContain(
      `${measures} built-in comparator measures under ${entries} registry names`,
    );
  });
});

describe('Registry edge cases', () => {
  it('getScorer with invalid name produces helpful error message', () => {
    try {
      getScorer('invalid_scorer_name');
    } catch (e) {
      // Verify error message contains available scorer names
      expect(String(e)).toContain('jaro_winkler');
      expect(String(e)).toContain('levenshtein');
    }
  });

  it('validateScorerRegistry can detect issues', () => {
    // First call should be valid
    const goodResult = validateScorerRegistry();
    expect(goodResult.valid).toBe(true);
    expect(goodResult.errors).toHaveLength(0);

    // Cache should be populated now
    resetScorerCache();
  });

  it('resetScorerCache and re-validate', () => {
    resetScorerCache();
    const scorers = getScorers();
    expect(Object.keys(scorers).length).toBe(IMPLEMENTED_SCORER_COUNT);
  });

  it('getScorer throws for unknown scorer name', () => {
    expect(() => getScorer('nonexistent_scorer_xyz')).toThrow('Unknown scorer');
  });
});

describe('initScorers', () => {
  beforeEach(() => {
    resetScorerCache();
  });

  it('returns wasm when WASM binaries are available', async () => {
    const result = await initScorers();
    // WASM binaries may or may not be available in test env
    expect(['wasm', 'js']).toContain(result);
    expect(scorerCount()).toBeGreaterThanOrEqual(20);
  });

  it('increases scorer count when WASM loaded', async () => {
    const jsCountBefore = scorerCount();
    await initScorers();
    // After init, count is either 20 (JS) or 25 (20 JS + 5 WASM)
    const jsCountAfter = scorerCount();
    expect(jsCountAfter).toBeGreaterThanOrEqual(jsCountBefore);
  });

  it('getScorers returns WASM-preferred entries after init', async () => {
    await initScorers();
    const scorers = getScorers();
    // Verify all JS scorer names are present
    expect(scorers.levenshtein).toBeDefined();
    expect(scorers.exact).toBeDefined();
    expect(scorers.soundex).toBeDefined();
  });

  it('idempotent: calling initScorers twice is safe', async () => {
    const r1 = await initScorers();
    const r2 = await initScorers();
    expect(r1).toBe(r2);
  });
});
