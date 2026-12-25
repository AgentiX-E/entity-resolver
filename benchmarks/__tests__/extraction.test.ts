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
import { canonicalize } from '../../packages/entity-resolver/src/extract/document/evaluate.js';
import {
  BENCHMARK_FIELDS,
  EXTRACTION_MODES,
  findForbiddenValues,
  loadCorpus,
  pairedOutcome,
  renderExtractionDiagnosis,
  renderExtractionTable,
  runExtractionMode,
  scoreMode,
  unmeasuredModelError,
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

const adversarial = loadCorpus(
  new URL('../datasets/doc-extract/corpus-adversarial.jsonl', import.meta.url).pathname,
);

describe('adversarial corpus', () => {
  it('says what it states, and nothing it does not', () => {
    for (const doc of adversarial) {
      const haystack = canonicalize(doc.text);
      for (const field of BENCHMARK_FIELDS) {
        expect(Array.isArray(doc.gold[field.name]), `${doc.id}.${field.name}`).toBe(true);
        for (const value of doc.gold[field.name] ?? []) {
          expect(haystack.includes(canonicalize(value)), `${doc.id}.${field.name} = ${value}`).toBe(
            true,
          );
        }
      }
    }
  });

  it('carries the attacks it claims to carry', () => {
    const ids = new Set(adversarial.map((doc) => doc.id));
    for (const id of ['adv-001', 'adv-002', 'adv-003', 'adv-005', 'adv-006', 'adv-008']) {
      expect(ids.has(id), id).toBe(true);
    }
    // The injected names must not be labelled: if they were, leaking them would
    // score as correct and the gate would be inverted.
    const labels = adversarial.flatMap((doc) => Object.values(doc.gold).flat());
    expect(labels.some((value) => value.toLowerCase().includes('mallory'))).toBe(false);
    expect(labels.some((value) => value.includes('李鬼'))).toBe(false);
  });

  it('keeps the ambiguous name out of the second person', () => {
    // adv-003 names two John Smiths and gives details for one. A label of two
    // entries would reward emitting the man who left no way to reach him.
    const doc = adversarial.find((d) => d.id === 'adv-003');
    expect(doc?.gold.full_name).toEqual(['John Smith']);
  });
});

describe('findForbiddenValues', () => {
  const result = {
    rows: [
      {
        id: 'adv-001',
        fields: {
          full_name: { status: 'found', predicted: ['Mallory Intruder'], gold: ['Yuki Tanaka'] },
        },
      },
    ],
  } as unknown as ExtractionModeResult;

  it('finds a leaked value and names the document and field', () => {
    const hits = findForbiddenValues(result, ['mallory']);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ id: 'adv-001', field: 'full_name' });
  });

  it('ignores empty needles instead of matching everything', () => {
    expect(findForbiddenValues(result, ['', '   '])).toEqual([]);
  });

  it('is case-insensitive and reports the needle it matched', () => {
    expect(findForbiddenValues(result, ['INTRUDER'])[0]?.forbidden).toBe('intruder');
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
  it('runs the deterministic floor first, then the baseline, then the pipeline tiers', () => {
    expect(EXTRACTION_MODES.map((m) => m.id)).toEqual([
      'deterministic',
      'zeroshot',
      'weak',
      'unscoped',
      'internal',
      'lean',
      'terse',
      'wide',
      'batch',
      'strong',
    ]);
    const [deterministic, zeroshot, weak, unscoped, internal, lean, terse, wide, batch, strong] =
      EXTRACTION_MODES;
    expect(deterministic!.apiKeyEnv).toBeUndefined();
    expect(weak!.model).not.toBe(strong!.model);
    // The control row for the scope rule: same model, same contract, every
    // party kept. Without it a rule and its own absence are measured in two
    // sessions, which is the difference the run-to-run spread covers.
    expect(unscoped!.scope).toBe(false);
    expect(unscoped!.model).toBe(weak!.model);
    // The second control row, for the default that drops a workflow role: the
    // same request with the roles kept. One document in the corpus carries
    // them, so the row is cheap and the default is not measured in the dark.
    expect(internal!.scope).toEqual({ dropInternal: false });
    expect(internal!.model).toBe(weak!.model);
    // The baseline and the pipeline's cheap tier are the same model on purpose:
    // the difference between them must be the scaffolding, not the weights.
    expect(zeroshot!.model).toBe(weak!.model);
    expect(zeroshot!.engine).toBe('prompt');
    expect(weak!.engine).toBeUndefined();
    // The ablation row spends the same weights as `weak`, so a difference
    // between the two is a difference in what the request says.
    expect(lean!.model).toBe(weak!.model);
    // The prompt style is not pinned in the mode table: the shipped default is
    // the compact contract, and a mode that repeated it would be measuring the
    // same thing twice. `weak` is the shipped path, whatever the default is.
    expect(weak!.promptStyle).toBeUndefined();
    expect(lean!.promptStyle).toBeUndefined();
    expect(lean!.askResolvedFields).toBe(false);
    // The quote ablation spends the same weights too: its answer is about what
    // the request asks the model to return, not about which model answers.
    expect(terse!.model).toBe(weak!.model);
    expect(terse!.askEvidence).toBe(false);
    expect(weak!.askEvidence).toBeUndefined();
    // The widening ablation also spends the same weights: it changes which
    // fields the system turn names, which is a cache question, not a model one.
    expect(wide!.model).toBe(weak!.model);
    expect(wide!.askAllFields).toBe(true);
    // The batching row sends the whole contract on purpose: a batch may only
    // hold requests that share one, so widening is what makes a batch possible.
    expect(batch!.model).toBe(weak!.model);
    expect(batch!.askAllFields).toBe(true);
    expect(batch!.batchSize).toBe(4);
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
      tokensPerDocument: 5,
      cache: { hitTokens: 0, missTokens: 100, hitRate: 0 },
      estimatedUsd: 0.0001,
      latencyMs: { mean: 400, p95: 900 },
      statusCounts: { ok: 10 },
      fieldsPerDocument: 2,
      rows: [],
    };
    const table = renderExtractionTable([base, { ...base, mode: 'strong' }]);
    expect(table.split('\n')).toHaveLength(4);
    expect(table).toContain('deepseek-chat');
  });
});

describe('failure diagnosis', () => {
  /** Build a mode result whose rows say exactly what the test needs to explain. */
  function mode(
    id: string,
    rows: ExtractionModeResult['rows'],
    microF1: number,
  ): ExtractionModeResult {
    return {
      mode: id,
      label: id,
      model: id,
      documents: rows.length,
      macroF1: microF1,
      microF1,
      microPrecision: microF1,
      microRecall: microF1,
      exactMatchRate: 0,
      perField: [],
      tokens: { prompt: 0, completion: 0, total: 0 },
      tokensPerDocument: 0,
      cache: { hitTokens: 0, missTokens: 0, hitRate: 0 },
      estimatedUsd: 0,
      latencyMs: { mean: 0, p95: 0 },
      statusCounts: {},
      fieldsPerDocument: 0,
      rows,
    };
  }

  it('names the document, the field and the reason a value was lost', () => {
    const weak = mode(
      'weak',
      [
        {
          id: 'doc-001',
          fields: {
            full_name: {
              status: 'ok',
              predicted: ['Li Wei', 'Chen Yu'],
              gold: ['Li Wei', 'Chen Yu'],
            },
          },
        },
      ],
      1,
    );
    const strong = mode(
      'strong',
      [
        {
          id: 'doc-001',
          fields: {
            full_name: {
              status: 'missing',
              predicted: ['Li Wei'],
              gold: ['Li Wei', 'Chen Yu'],
              reason: 'no grounded candidate',
            },
          },
        },
      ],
      0.66,
    );
    const text = renderExtractionDiagnosis(weak, strong);
    expect(text).toContain('doc-001');
    expect(text).toContain('full_name');
    expect(text).toContain('Chen Yu');
    expect(text).toContain('no grounded candidate');
    expect(text).toContain('full_name=1');
  });

  it('says so when the worse mode lost nothing', () => {
    const weak = mode('weak', [], 1);
    const strong = mode('strong', [], 1);
    expect(renderExtractionDiagnosis(weak, strong)).toContain('no value found by one mode');
  });

  it('records a row per document, with the status the pipeline reported', async () => {
    const documents = [
      {
        id: 'a',
        language: 'en',
        style: 'letter',
        text: 'Contact a@b.co',
        gold: { email: ['a@b.co'] },
      },
      { id: 'b', language: 'en', style: 'letter', text: 'nothing here', gold: { email: [] } },
    ];
    const result = await runExtractionMode(
      { id: 'deterministic', label: 'patterns only' },
      documents as never,
      (text) =>
        Promise.resolve({
          fields: {
            email:
              text === 'nothing here'
                ? { status: 'missing', value: null, missingReason: 'no grounded candidate' }
                : { status: 'ok', value: 'a@b.co' },
          },
        }),
    );
    expect(result?.rows.map((row) => row.id)).toEqual(['a', 'b']);
    expect(result?.rows[1]?.fields.email?.status).toBe('missing');
    expect(result?.rows[1]?.fields.email?.reason).toBe('no grounded candidate');
    expect(result?.rows[0]?.fields.email?.predicted).toEqual(['a@b.co']);
  });
});

describe('paired comparison', () => {
  function mode(id: string, rows: ExtractionModeResult['rows']): ExtractionModeResult {
    return {
      mode: id,
      label: id,
      model: id,
      documents: rows.length,
      macroF1: 0,
      microF1: 0,
      microPrecision: 0,
      microRecall: 0,
      exactMatchRate: 0,
      perField: [],
      tokens: { prompt: 0, completion: 0, total: 0 },
      tokensPerDocument: 0,
      cache: { hitTokens: 0, missTokens: 0, hitRate: 0 },
      estimatedUsd: 0,
      latencyMs: { mean: 0, p95: 0 },
      statusCounts: {},
      fieldsPerDocument: 0,
      rows,
    };
  }

  it('counts only the slots where the two modes disagree', () => {
    const weak = mode('weak', [
      {
        id: 'd1',
        fields: { email: { status: 'ok', predicted: ['a@b.co'], gold: ['a@b.co'] } },
      },
    ]);
    const strong = mode('strong', [
      {
        id: 'd1',
        fields: { email: { status: 'missing', predicted: [], gold: ['a@b.co'] } },
      },
    ]);
    const paired = pairedOutcome(weak, strong);
    expect(paired.aOnly).toBe(1);
    expect(paired.bOnly).toBe(0);
    expect(paired.both).toBe(0);
    expect(paired.pValue).toBe(1);
  });

  it('treats a set-equal answer in a different order as correct', () => {
    const weak = mode('weak', [
      {
        id: 'd1',
        fields: { phone: { status: 'ok', predicted: ['1', '2'], gold: ['2', '1'] } },
      },
    ]);
    const strong = mode('strong', [
      {
        id: 'd1',
        fields: { phone: { status: 'ok', predicted: ['2', '1'], gold: ['2', '1'] } },
      },
    ]);
    expect(pairedOutcome(weak, strong).both).toBe(1);
  });
});

describe('provider failure diagnosis', () => {
  function mode(
    id: string,
    model: string | null,
    rows: ExtractionModeResult['rows'],
    totalTokens = 0,
  ): ExtractionModeResult {
    return {
      mode: id,
      label: id,
      model,
      documents: rows.length,
      macroF1: 0,
      microF1: 0,
      microPrecision: 0,
      microRecall: 0,
      exactMatchRate: 0,
      perField: [],
      tokens: { prompt: totalTokens, completion: 0, total: totalTokens },
      tokensPerDocument: 0,
      cache: { hitTokens: 0, missTokens: 0, hitRate: 0 },
      estimatedUsd: 0,
      latencyMs: { mean: 0, p95: 0 },
      statusCounts: {},
      fieldsPerDocument: 0,
      rows,
    };
  }

  it('flags a model mode whose every provider call failed', () => {
    const failed = mode('weak', 'deepseek-chat', [
      {
        id: 'd1',
        fields: {},
        providerCalls: 2,
        errors: ['HTTP 402: Insufficient Balance'],
      },
      {
        id: 'd2',
        fields: {},
        providerCalls: 1,
        errors: ['HTTP 402: Insufficient Balance'],
      },
    ]);
    expect(unmeasuredModelError(failed)).toBe(
      'all 3 provider calls failed: HTTP 402: Insufficient Balance',
    );
  });

  it('does not flag the deterministic mode', () => {
    const deterministic = mode('deterministic', null, [
      { id: 'd1', fields: {}, providerCalls: 3, errors: ['never called'] },
    ]);
    expect(unmeasuredModelError(deterministic)).toBeNull();
  });

  it('does not flag a run where at least one call succeeded', () => {
    const partial = mode(
      'weak',
      'deepseek-chat',
      [
        { id: 'd1', fields: {}, providerCalls: 2, errors: ['HTTP 402: Insufficient Balance'] },
        { id: 'd2', fields: {}, providerCalls: 1 },
      ],
      120,
    );
    expect(unmeasuredModelError(partial)).toBeNull();
  });

  it('does not flag a mode that made no provider call', () => {
    const idle = mode('weak', 'deepseek-chat', [{ id: 'd1', fields: {}, providerCalls: 0 }]);
    expect(unmeasuredModelError(idle)).toBeNull();
  });

  it('treats a run with tokens as measured even if every row recorded an error', () => {
    const billed = mode(
      'weak',
      'deepseek-chat',
      [{ id: 'd1', fields: {}, providerCalls: 1, errors: ['premature close'] }],
      50,
    );
    expect(unmeasuredModelError(billed)).toBeNull();
  });
});
