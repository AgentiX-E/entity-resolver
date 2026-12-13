/**
 * Corpus and scoring tests for the document extraction benchmark.
 *
 * Two things must hold before any model number means anything:
 *   1. every gold value is actually stated in its document — a gold string that
 *      is not in the text makes the task impossible and silently caps recall;
 *   2. the scorer counts what it says it counts — a miss is a miss, an extra is
 *      an extra, and canonicalisation is applied identically to both sides.
 *
 * Both are checked offline; the model comparison runs in CI where the keys are.
 */
import { describe, it, expect } from 'vitest';
import { canonicalize } from '../../packages/entity-resolver-extract/src/document/evaluate.js';
import {
  BENCHMARK_FIELDS,
  EXTRACTION_MODES,
  loadCorpus,
  renderExtractionTable,
  scoreMode,
  type ExtractionModeResult,
} from '../suites/extraction.js';

const corpus = loadCorpus();

describe('corpus', () => {
  it('has the expected shape', () => {
    expect(corpus.length).toBeGreaterThanOrEqual(24);
    expect(new Set(corpus.map((d) => d.id)).size).toBe(corpus.length);
    for (const doc of corpus) {
      expect(doc.text.trim().length).toBeGreaterThan(40);
      expect(doc.gold).toBeTypeOf('object');
    }
  });

  it('covers both languages and enough distinct layouts', () => {
    const languages = new Set(corpus.map((d) => d.language));
    const styles = new Set(corpus.map((d) => d.style));
    expect(languages.has('en')).toBe(true);
    expect(languages.has('zh')).toBe(true);
    expect(styles.size).toBeGreaterThanOrEqual(20);
  });

  it('declares a gold array for every field of every document', () => {
    for (const doc of corpus) {
      for (const field of BENCHMARK_FIELDS) {
        expect(Array.isArray(doc.gold[field.name]), `${doc.id}.${field.name}`).toBe(true);
      }
    }
  });

  it('only labels values the document actually states', () => {
    // Canonical comparison, because that is how the evaluator compares too.
    for (const doc of corpus) {
      const haystack = canonicalize(doc.text);
      for (const field of BENCHMARK_FIELDS) {
        for (const value of doc.gold[field.name] ?? []) {
          const needle = canonicalize(value);
          expect(haystack.includes(needle), `${doc.id}.${field.name} = ${value}`).toBe(true);
        }
      }
    }
  });

  it('includes documents with nothing to extract', () => {
    const empty = corpus.filter((doc) =>
      BENCHMARK_FIELDS.every((field) => (doc.gold[field.name] ?? []).length === 0),
    );
    // Without an all-empty document, abstention is never tested and a model
    // that hallucinates a contact on every page still scores well.
    expect(empty.length).toBeGreaterThanOrEqual(1);
  });

  it('includes documents with several values for one field', () => {
    const multi = corpus.filter((doc) => (doc.gold.email ?? []).length >= 2);
    expect(multi.length).toBeGreaterThanOrEqual(3);
  });
});

describe('scoreMode', () => {
  const single = (field: string, values: string[]) => ({ [field]: values }) as never;

  it('scores an exact answer as perfect', () => {
    const gold = [single('email', ['a@b.co'])];
    const pred = [single('email', ['a@b.co'])];
    expect(scoreMode(gold, pred).microF1).toBe(1);
  });

  it('treats an extra value as a false positive', () => {
    const gold = [single('email', ['a@b.co'])];
    const pred = [single('email', ['a@b.co', 'c@d.co'])];
    const score = scoreMode(gold, pred);
    expect(score.microF1).toBeCloseTo(0.6667, 4);
  });

  it('treats a missing value as a false negative', () => {
    const gold = [single('email', ['a@b.co', 'c@d.co'])];
    const pred = [single('email', ['a@b.co'])];
    const score = scoreMode(gold, pred);
    expect(score.microF1).toBeCloseTo(0.6667, 4);
  });

  it('ignores case, spacing and punctuation differences', () => {
    const gold = [single('phone', ['+1 (415) 555-0142'])];
    const pred = [single('phone', ['+1 415 555 0142'])];
    expect(scoreMode(gold, pred).microF1).toBe(1);
  });

  it('does not credit two predictions of the same value', () => {
    const gold = [single('email', ['a@b.co'])];
    const pred = [single('email', ['a@b.co', 'a@b.co'])];
    const score = scoreMode(gold, pred);
    expect(score.microF1).toBeLessThan(1);
  });
});

describe('modes', () => {
  it('runs the deterministic floor first and both model tiers after it', () => {
    expect(EXTRACTION_MODES.map((m) => m.id)).toEqual(['deterministic', 'weak', 'strong']);
    expect(EXTRACTION_MODES[0]!.apiKeyEnv).toBeUndefined();
    expect(EXTRACTION_MODES[1]!.model).not.toBe(EXTRACTION_MODES[2]!.model);
  });

  it('renders a table with one row per mode', () => {
    const base: ExtractionModeResult = {
      mode: 'weak',
      label: 'deepseek-chat',
      model: 'deepseek-chat',
      documents: 24,
      macroF1: 0.5,
      microF1: 0.5,
      microPrecision: 0.5,
      microRecall: 0.5,
      exactMatchRate: 0.25,
      perField: [],
      tokens: { prompt: 100, completion: 20, total: 120 },
      estimatedUsd: 0.0001,
      latencyMs: { mean: 400, p95: 900 },
      statusCounts: { ok: 10 },
      fieldsPerDocument: 2,
    };
    const table = renderExtractionTable([base, { ...base, mode: 'strong' }]);
    expect(table.split('\n')).toHaveLength(4);
    expect(table).toContain('deepseek-chat');
  });
});
