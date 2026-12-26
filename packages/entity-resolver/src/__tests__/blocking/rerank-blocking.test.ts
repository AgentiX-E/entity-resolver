/**
 * Two-stage top-k blocking: a ranked `topk` pass keeps a wider pool per record
 * and a sentence-embedding cosine reranks that pool by reciprocal rank fusion
 * before keeping `topK`.
 *
 * The failure these tests pin down is the one the WDC Block large study
 * exposed: a neighbour whose title is paraphrased enough to sit just below the
 * lexical cut is still reachable when the pool is wider, and reranking the
 * pool by embedding cosine recovers it at the same final candidate budget.
 * Preparation is also part of the contract: the provider is injected, the text
 * budget is checked before the first call, and blank text never reaches it.
 */
import { describe, it, expect } from 'vitest';
import { standardBlocking } from '../../blocking/standard.js';
import { topKDedupePairs, topKLinkagePairs } from '../../blocking/topk.js';
import { blockingRerankRows, prepareBlockingRerank } from '../../blocking/rerank.js';
import { ValidationError } from '../../errors/hierarchy.js';
import { runPipeline } from '../../pipeline/runner.js';
import { linkRecords } from '../../pipeline/linking.js';
import type { BlockingPass } from '../../blocking/types.js';
import type { IEmbeddingProvider } from '../../interfaces/IEmbeddingProvider.js';
import type { ComparisonSpec } from '../../matching/comparison.js';

/** Deterministic provider: "shoe" records point along one axis, "shirt" along another. */
class TopicProvider implements IEmbeddingProvider {
  readonly name = 'topic';
  readonly dimensions = 3;
  calls: string[][] = [];
  failures = 0;

  async initialize(): Promise<void> {
    // No resources to load.
  }

  async embed(texts: readonly string[]): Promise<Float32Array[]> {
    this.calls.push([...texts]);
    if (this.failures > 0) {
      this.failures--;
      throw new Error('provider failure');
    }
    return texts.map((text) => {
      const lower = text.toLowerCase();
      const shoe = lower.includes('shoe') ? 1 : 0;
      const shirt = lower.includes('shirt') ? 1 : 0;
      const other = shoe === 0 && shirt === 0 ? 1 : 0;
      return Float32Array.from([shoe, shirt, other]);
    });
  }

  async dispose(): Promise<void> {
    // Nothing to release.
  }
}

const threeRights = [
  { title: 'running shirt size 10' },
  { title: 'shoes for running 10' },
  { title: 'jacket for running 10' },
];
const leftOne = [{ title: 'running shoe size 10' }];

const rerankPass: BlockingPass = {
  fields: ['title'],
  transforms: ['lowercase'],
  strategy: 'topk',
  topK: 1,
  scoring: 'bm25',
  rerank: { textFields: ['title'], pool: 3, rrfK: 20 },
};

describe('topK rerank selection', () => {
  it('keeps the lexical winner when no rerank is configured', () => {
    const pairs = topKLinkagePairs(
      leftOne.map(() => ['title:running', 'title:shoe', 'title:size', 'title:10']),
      threeRights.map(() => ['title:running', 'title:size', 'title:10']),
      1,
      { scoring: 'bm25' },
    );
    expect(pairs).toHaveLength(1);
  });

  it('recovers a paraphrased neighbour inside the pool by fusing lexical and embedding ranks', () => {
    // Similarity ranks right 1 first, right 2 second, right 0 last; lexical
    // ranks right 0 first, right 1 second, right 2 last. The fused order puts
    // right 1 on top (1/21 + 1/22) ahead of right 0 (1/21 + 1/23).
    const similarity = (_l: number, r: number): number => (r === 1 ? 1 : r === 2 ? 0.5 : 0);
    const leftKeys = [['title:running', 'title:shoe', 'title:size', 'title:10']];
    const rightKeys = [
      ['title:running', 'title:shirt', 'title:size', 'title:10'],
      ['title:shoes', 'title:running', 'title:10'],
      ['title:jacket', 'title:running'],
    ];
    const baseline = topKLinkagePairs(leftKeys, rightKeys, 1, { scoring: 'bm25' });
    expect(baseline).toStrictEqual([{ leftId: 0, rightId: 0 }]);
    const reranked = topKLinkagePairs(leftKeys, rightKeys, 1, {
      scoring: 'bm25',
      rerank: { pool: 3, rrfK: 20, similarity },
    });
    expect(reranked).toStrictEqual([{ leftId: 0, rightId: 1 }]);
  });

  it('does not change the candidate set when the pool does not exceed topK', () => {
    const leftKeys = [['title:a', 'title:b']];
    const rightKeys = [['title:a'], ['title:b']];
    const plain = topKLinkagePairs(leftKeys, rightKeys, 2, { scoring: 'bm25' });
    const reranked = topKLinkagePairs(leftKeys, rightKeys, 2, {
      scoring: 'bm25',
      rerank: { pool: 2, rrfK: 20, similarity: () => 0.5 },
    });
    expect(reranked).toStrictEqual(plain);
  });

  it('breaks fused-score ties by the smaller right id', () => {
    // Both pool members share one token each with the left, so BM25 ties and
    // the id tie-break decides; the cosine also ties, keeping the smaller id.
    const leftKeys = [['title:x']];
    const rightKeys = [
      ['title:x', 'title:p'],
      ['title:x', 'title:q'],
    ];
    const reranked = topKLinkagePairs(leftKeys, rightKeys, 1, {
      scoring: 'bm25',
      rerank: { pool: 2, rrfK: 20, similarity: () => 0.4 },
    });
    expect(reranked).toStrictEqual([{ leftId: 0, rightId: 0 }]);
  });

  it('reranks the undirected dedupe pool as well', () => {
    // Record 0 shares 3 tokens with 1 (lexical first), 2 with 2, 1 with 3.
    // Similarity scores 0-2 highest, 0-3 middle, 0-1 lowest, so fusing ranks
    // 0-2 first (1/21 + 1/22) ahead of 0-1 (1/21 + 1/23).
    const rows = [
      ['title:running', 'title:shoe', 'title:size', 'title:10', 'title:extra'],
      ['title:running', 'title:shirt', 'title:size', 'title:10'],
      ['title:shoes', 'title:running', 'title:10'],
      ['title:jacket', 'title:running'],
    ];
    const pairSim = (a: number, b: number): number => {
      const key = `${Math.min(a, b)}:${Math.max(a, b)}`;
      if (key === '0:2') return 1;
      if (key === '0:3') return 0.5;
      return 0;
    };
    const baseline = topKDedupePairs(rows, 1, { scoring: 'bm25' });
    expect(baseline.some((p) => p.leftId === 0 && p.rightId === 2)).toBe(false);
    const reranked = topKDedupePairs(rows, 1, {
      scoring: 'bm25',
      rerank: { pool: 4, rrfK: 20, similarity: pairSim },
    });
    expect(reranked.some((p) => p.leftId === 0 && p.rightId === 2)).toBe(true);
  });
});

describe('prepareBlockingRerank', () => {
  it('returns undefined when no pass declares a rerank', async () => {
    const provider = new TopicProvider();
    const prepared = await prepareBlockingRerank(
      leftOne,
      [{ fields: ['title'], transforms: ['lowercase'], strategy: 'topk', topK: 1 }],
      { provider },
    );
    expect(prepared).toBeUndefined();
    expect(provider.calls).toHaveLength(0);
  });

  it('throws when a pass declares a rerank and no provider is supplied', async () => {
    await expect(prepareBlockingRerank(leftOne, [rerankPass], undefined)).rejects.toThrow(
      ValidationError,
    );
  });

  it('rejects rerank specs that cannot produce a defined ranking', async () => {
    const provider = new TopicProvider();
    const bad: BlockingPass[] = [
      // Only a topk pass has a pool to rerank.
      {
        fields: ['title'],
        transforms: ['lowercase'],
        strategy: 'token',
        rerank: { textFields: ['title'], pool: 10 },
      },
      // Empty or duplicated text fields.
      { ...rerankPass, rerank: { textFields: [], pool: 10 } },
      { ...rerankPass, rerank: { textFields: ['title', 'title'], pool: 10 } },
      // Only a topk pass has a pool to rerank; a composite pass defaults to it.
      { fields: ['title'], transforms: ['lowercase'], rerank: { textFields: ['title'], pool: 10 } },
      // Pool below the topK cut.
      { ...rerankPass, rerank: { textFields: ['title'], pool: 0 } },
      // Pool below the default topK when the pass omits it.
      {
        fields: ['title'],
        transforms: ['lowercase'],
        strategy: 'topk',
        rerank: { textFields: ['title'], pool: 10 },
      },
      // Non-positive or non-integer fusion constant.
      { ...rerankPass, rerank: { textFields: ['title'], pool: 3, rrfK: 0 } },
      { ...rerankPass, rerank: { textFields: ['title'], pool: 3, rrfK: -1 } },
      { ...rerankPass, rerank: { textFields: ['title'], pool: 3, rrfK: Number.NaN } },
      // Invalid provider width.
      { ...rerankPass, rerank: { textFields: ['  '], pool: 3 } },
    ];
    for (const pass of bad) {
      await expect(prepareBlockingRerank(leftOne, [pass], { provider })).rejects.toThrow(
        ValidationError,
      );
    }
    const broken = new TopicProvider();
    Object.defineProperty(broken, 'dimensions', { value: 0 });
    await expect(
      prepareBlockingRerank(leftOne, [rerankPass], { provider: broken }),
    ).rejects.toThrow(ValidationError);
  });

  it('embeds each distinct non-blank text once and reuses the cache', async () => {
    const provider = new TopicProvider();
    const cache = new Map<string, Float32Array>();
    const records = [...leftOne, { title: '' }, { title: 'running shoe size 10' }, ...threeRights];
    const prepared = await prepareBlockingRerank(records, [rerankPass], { provider, cache });
    const distinct = new Set(records.map((r) => r.title).filter((t) => t !== ''));
    expect(prepared?.stats.texts).toBe(distinct.size);
    expect(prepared?.stats.embedded).toBe(distinct.size);
    expect(prepared?.stats.cacheHits).toBe(0);
    expect(provider.calls.flat()).toEqual([...distinct]);

    const again = await prepareBlockingRerank(records, [rerankPass], { provider, cache });
    expect(again?.stats.embedded).toBe(0);
    expect(again?.stats.cacheHits).toBe(distinct.size);

    const vectors = prepared!.vectorsFor(['title']);
    // Blank text has no vector and scores zero against anything.
    expect(vectors.cosine(1, 0)).toBe(0);
    // A perfect match is clamped into [-1, 1].
    expect(vectors.cosine(0, 2)).toBeCloseTo(1, 6);
    // "shoe" against "shirt" is orthogonal.
    expect(vectors.cosine(0, 3)).toBeCloseTo(0, 6);
  });

  it('checks the text budget before calling the provider', async () => {
    const provider = new TopicProvider();
    await expect(
      prepareBlockingRerank([...leftOne, ...threeRights], [rerankPass], { provider, maxTexts: 2 }),
    ).rejects.toThrow(/budget/i);
    expect(provider.calls).toHaveLength(0);
  });

  it('validates batch size and provider responses', async () => {
    const provider = new TopicProvider();
    await expect(
      prepareBlockingRerank(leftOne, [rerankPass], { provider, batchSize: 0 }),
    ).rejects.toThrow(ValidationError);

    const short = new TopicProvider();
    short.embed = async () => [];
    await expect(prepareBlockingRerank(leftOne, [rerankPass], { provider: short })).rejects.toThrow(
      ValidationError,
    );

    const narrow = new TopicProvider();
    Object.defineProperty(narrow, 'dimensions', { value: 4 });
    narrow.embed = async (texts) => texts.map(() => Float32Array.from([1, 0, 0]));
    await expect(
      prepareBlockingRerank(leftOne, [rerankPass], { provider: narrow }),
    ).rejects.toThrow(ValidationError);
  });

  it('scores zero for a zero-norm vector and rejects a cached vector of the wrong width', async () => {
    const zero = new TopicProvider();
    zero.embed = async (texts) => texts.map(() => Float32Array.from([0, 0, 0]));
    const prepared = await prepareBlockingRerank(leftOne, [rerankPass], { provider: zero });
    expect(prepared!.vectorsFor(['title']).cosine(0, 0)).toBe(0);

    const provider = new TopicProvider();
    const cache = new Map<string, Float32Array>([['placeholder', new Float32Array(3)]]);
    // Seed the cache with a wrongly sized vector under the real key.
    const first = await prepareBlockingRerank(leftOne, [rerankPass], { provider, cache });
    expect(first!.stats.embedded).toBe(1);
    const shortCache = new Map<string, Float32Array>();
    for (const [key, value] of cache) shortCache.set(key, value.subarray(0, 2));
    await expect(
      prepareBlockingRerank(leftOne, [rerankPass], { provider, cache: shortCache }),
    ).rejects.toThrow(ValidationError);
  });

  it('refuses a field list it never prepared', async () => {
    const provider = new TopicProvider();
    const prepared = await prepareBlockingRerank(leftOne, [rerankPass], { provider });
    expect(() => prepared!.vectorsFor(['brand'])).toThrow(ValidationError);
  });

  it('shares one vector table for two passes that name the same fields', async () => {
    const provider = new TopicProvider();
    const second: BlockingPass = {
      ...rerankPass,
      fields: ['title'],
      rerank: { textFields: ['title'], pool: 5 },
    };
    const prepared = await prepareBlockingRerank(leftOne, [rerankPass, second], { provider });
    expect(provider.calls.flat()).toHaveLength(1);
    expect(prepared!.vectorsFor(['title'])).toBe(prepared!.vectorsFor(['title']));
  });
});

describe('blocking and pipeline integration', () => {
  const records = [...leftOne, ...threeRights];

  it('threads the prepared rerank through standardBlocking', async () => {
    const provider = new TopicProvider();
    const prepared = await prepareBlockingRerank(records, [rerankPass], { provider });
    const result = standardBlocking(records, { passes: [rerankPass] }, { rerank: prepared });
    expect(result.pairs).toContainEqual({ leftId: 0, rightId: 2 });
  });

  it('throws when a rerank pass runs without prepared vectors', () => {
    expect(() => standardBlocking(records, { passes: [rerankPass] })).toThrow(ValidationError);
  });

  it('runs end to end through runPipeline with an injected provider', async () => {
    const provider = new TopicProvider();
    const comparisons: ComparisonSpec[] = [
      {
        field: 'title',
        scorerName: 'jaro_winkler',
        levels: [
          { label: 'exact', threshold: 0.9 },
          { label: 'none', threshold: 0 },
        ],
      },
    ];
    const result = await runPipeline(
      structuredClone(records),
      { blocking: { passes: [rerankPass] }, comparisons, matchThreshold: 0.3 },
      { embedding: { provider, maxTexts: 4 } },
    );
    // The paraphrased neighbour sits at global index 2 and is the reranked pick.
    const pairs = result.scoredPairs.map((p) => `${String(p.leftId)}:${String(p.rightId)}`);
    expect(pairs).toContain('0:2');
  });

  it('reranks cross-pool topk candidates inside linkRecords', async () => {
    const provider = new TopicProvider();
    const comparisons: ComparisonSpec[] = [
      {
        field: 'title',
        scorerName: 'jaro_winkler',
        levels: [
          { label: 'exact', threshold: 0.9 },
          { label: 'none', threshold: 0 },
        ],
      },
    ];
    const left = [{ id: 'L0', title: 'running shoe size 10' }];
    const right = [
      { id: 'R0', title: 'running shirt size 10' },
      { id: 'R1', title: 'shoes for running 10' },
      { id: 'R2', title: 'shirt shoes for running' },
    ];
    const pass: BlockingPass = {
      fields: ['title'],
      transforms: ['lowercase'],
      strategy: 'topk',
      topK: 1,
      scoring: 'bm25',
      rerank: { textFields: ['title'], pool: 3, rrfK: 20 },
    };
    const result = await linkRecords(
      left,
      right,
      { blocking: { passes: [pass] }, comparisons, matchThreshold: 0.2 },
      { embedding: { provider } },
    );
    // Left index 0 picks right index 1, stored at the concatenated index 2.
    const keys = result.scoredPairs.map((p) => `${String(p.leftId)}:${String(p.rightId)}`);
    expect(keys).toContain('0:2');
  });

  it('fails loudly in runPipeline when the rerank pass has no provider', async () => {
    const comparisons: ComparisonSpec[] = [
      {
        field: 'title',
        scorerName: 'jaro_winkler',
        levels: [
          { label: 'exact', threshold: 0.9 },
          { label: 'none', threshold: 0 },
        ],
      },
    ];
    await expect(
      runPipeline(
        structuredClone(records),
        { blocking: { passes: [rerankPass] }, comparisons, matchThreshold: 0.3 },
        undefined,
      ),
    ).rejects.toThrow(ValidationError);
  });

  it('exposes prepared rows for the SQL backend and rejects an unprepared field list', async () => {
    const provider = new TopicProvider();
    const prepared = (await prepareBlockingRerank(
      [{ title: 'shoe' }, { title: '' }, { title: 'shirt' }],
      [
        {
          fields: ['title'],
          transforms: [],
          strategy: 'topk',
          topK: 2,
          rerank: { textFields: ['title'], pool: 3 },
        },
      ],
      { provider },
    ))!;
    const rows = blockingRerankRows(prepared, ['title']);
    expect(rows.map((row) => row.record)).toStrictEqual([0, 2]);
    expect(rows[0]!.norm).toBeGreaterThan(0);
    expect(() => blockingRerankRows(prepared, ['other'])).toThrow(/No rerank vectors/);
  });
});
