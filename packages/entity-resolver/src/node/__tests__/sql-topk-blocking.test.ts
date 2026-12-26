/**
 * In-memory and SQL top-k blocking parity, against a real DuckDB engine.
 *
 * The SQL branch is a second implementation of the idf-weighted cosine and
 * the top-k window, so a drift in either (an idf over the wrong corpus, a
 * missing self-pair guard, a different tie-break) shows up as a different
 * candidate set that no weight test would catch. These tests compare the two
 * candidate sets directly on both lineages and pin the two properties the
 * pass exists for: a token above the document-frequency ceiling still
 * supports a candidate, and an embedded digit run adds a key of its own.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { runPipeline, linkRecords, runSqlLinkage } from '../../index.js';
import type { PipelineConfig } from '../../index.js';
import { standardBlocking } from '../../blocking/standard.js';
import { NodeDuckDBBackend } from '../duckdb-backend.js';

const backends: NodeDuckDBBackend[] = [];

function create(): NodeDuckDBBackend {
  const backend = new NodeDuckDBBackend(':memory:');
  backends.push(backend);
  return backend;
}

afterEach(async () => {
  for (const backend of backends.splice(0)) await backend.close();
});

interface PairLike {
  leftId: number;
  rightId: number;
  score: number;
}

function pairKeys(pairs: readonly PairLike[]): string[] {
  return pairs.map((p) => `${p.leftId}:${p.rightId}`).sort();
}

const COMPARISONS: PipelineConfig['comparisons'] = [
  {
    field: 'title',
    scorerName: 'jaro_winkler',
    levels: [
      { label: 'exact_match', threshold: 0.99 },
      { label: 'strong_match', threshold: 0.85 },
      { label: 'weak_match', threshold: 0.5 },
    ],
  },
];

const TOPK: PipelineConfig['blocking'] = {
  passes: [
    { fields: ['title'], transforms: ['lowercase'], strategy: 'topk', topK: 2, digitTokens: true },
  ],
};

describe('topk blocking in-memory and SQL parity', () => {
  it('dedupes to the same candidate set on both paths', async () => {
    const records = [
      { id: '0', title: 'alpha beta gamma' },
      { id: '1', title: 'alpha beta delta' },
      { id: '2', title: 'gamma delta epsilon' },
      { id: '3', title: 'northwind kettle steel' },
      { id: '4', title: 'alpha beta gamma' },
    ];
    const config: PipelineConfig = {
      comparisons: COMPARISONS,
      blocking: TOPK,
      matchThreshold: 0.5,
    };
    const memory = await runPipeline(
      records.map((r) => ({ ...r })),
      config,
    );
    const sql = await runPipeline(
      records.map((r) => ({ ...r })),
      config,
      {
        sqlBackend: create(),
      },
    );
    expect(sql.scoredPairs.length).toBeGreaterThan(0);
    expect(pairKeys(sql.scoredPairs)).toStrictEqual(pairKeys(memory.scoredPairs));
  });

  it('links two pools to the same candidate set on both paths', async () => {
    const left = [
      { id: 'l0', title: 'alpha beta gamma' },
      { id: 'l1', title: 'northwind kettle steel' },
      { id: 'l2', title: 'unrelated phrase here' },
    ];
    const right = [
      { id: 'r0', title: 'alpha beta delta' },
      { id: 'r1', title: 'alpha beta gamma' },
      { id: 'r2', title: 'northwind kettle' },
    ];
    const config: PipelineConfig = {
      comparisons: COMPARISONS,
      blocking: TOPK,
      matchThreshold: 0.5,
    };
    const memory = await linkRecords(
      left.map((r) => ({ ...r })),
      right.map((r) => ({ ...r })),
      config,
    );
    const sql = await runSqlLinkage(
      left.map((r) => ({ ...r })),
      right.map((r) => ({ ...r })),
      config,
      create(),
    );
    const memoryKeys = (memory.scoredPairs as PairLike[])
      .map((p) => `${p.leftId}:${p.rightId - left.length}`)
      .sort();
    expect(pairKeys(sql.pairs)).toStrictEqual(memoryKeys);
  });

  it('returns an empty candidate set when k is non-positive on a real engine', async () => {
    const config: PipelineConfig = {
      comparisons: COMPARISONS,
      blocking: {
        passes: [{ fields: ['title'], transforms: ['lowercase'], strategy: 'topk', topK: 0 }],
      },
      matchThreshold: 0.5,
    };
    const sql = await runSqlLinkage(
      [{ id: 'l0', title: 'alpha beta' }],
      [{ id: 'r0', title: 'alpha beta' }],
      config,
      create(),
    );
    expect(sql.pairs).toStrictEqual([]);
  });

  it('unions a token pass and a topk pass identically on both paths', async () => {
    const left = [
      { id: 'l0', code: 'xx', title: 'alpha beta' },
      { id: 'l1', code: 'yy', title: 'gamma delta' },
    ];
    const right = [
      { id: 'r0', code: 'xx', title: 'zeta eta' },
      { id: 'r1', code: 'yy', title: 'gamma delta' },
    ];
    const config: PipelineConfig = {
      comparisons: [
        ...COMPARISONS,
        {
          field: 'code',
          scorerName: 'exact',
          levels: [{ label: 'same', threshold: 1 }],
        },
      ],
      blocking: {
        passes: [
          { fields: ['code'], transforms: ['lowercase'], strategy: 'token' },
          {
            fields: ['title'],
            transforms: ['lowercase'],
            strategy: 'topk',
            topK: 1,
            digitTokens: true,
          },
        ],
      },
      matchThreshold: 0.5,
    };
    const memory = await linkRecords(
      left.map((r) => ({ ...r })),
      right.map((r) => ({ ...r })),
      config,
    );
    const sql = await runSqlLinkage(
      left.map((r) => ({ ...r })),
      right.map((r) => ({ ...r })),
      config,
      create(),
    );
    const memoryKeys = memory.scoredPairs
      .map((p) => `${p.leftId}:${p.rightId - left.length}`)
      .sort();
    expect(memoryKeys).toContain('0:0');
    expect(memoryKeys).toContain('1:1');
    expect(pairKeys(sql.pairs)).toStrictEqual(memoryKeys);
  });

  it('keeps a token above the document-frequency ceiling', async () => {
    // 40 records share "common" and 35 of them also carry "camera". The
    // default token ceiling for 40 records is 32, so a token pass drops both
    // tokens and emits nothing; the topk pass keeps the neighbours.
    const records = Array.from({ length: 40 }, (_, i) => ({
      title: i < 35 ? `item${i} common camera` : `item${i} common`,
    }));
    const tokenResult = standardBlocking(records, {
      passes: [{ fields: ['title'], transforms: ['lowercase'], strategy: 'token' }],
    });
    expect(tokenResult.pairs).toStrictEqual([]);
    const topkResult = standardBlocking(records, {
      passes: [{ fields: ['title'], transforms: ['lowercase'], strategy: 'topk', topK: 1 }],
    });
    expect(topkResult.pairs.length).toBeGreaterThan(0);
  });

  it('adds an embedded digit run as a key on both paths', async () => {
    const left = [{ id: 'l0', title: 'acme200gb' }];
    const right = [{ id: 'r0', title: 'globex200gb' }];
    const withDigits: PipelineConfig = {
      comparisons: COMPARISONS,
      blocking: {
        passes: [
          {
            fields: ['title'],
            transforms: ['lowercase'],
            strategy: 'topk',
            topK: 1,
            digitTokens: true,
          },
        ],
      },
      matchThreshold: 0.5,
    };
    const withoutDigits: PipelineConfig = {
      ...withDigits,
      blocking: {
        passes: [
          {
            fields: ['title'],
            transforms: ['lowercase'],
            strategy: 'topk',
            topK: 1,
            digitTokens: false,
          },
        ],
      },
    };
    const sqlWith = await runSqlLinkage(
      left.map((r) => ({ ...r })),
      right.map((r) => ({ ...r })),
      withDigits,
      create(),
    );
    const sqlWithout = await runSqlLinkage(
      left.map((r) => ({ ...r })),
      right.map((r) => ({ ...r })),
      withoutDigits,
      create(),
    );
    expect(pairKeys(sqlWith.pairs)).toStrictEqual(['0:0']);
    expect(sqlWithout.pairs).toStrictEqual([]);

    const memoryWith = standardBlocking([{ title: 'acme200gb' }, { title: 'globex200gb' }], {
      passes: withDigits.blocking.passes!,
    });
    expect(memoryWith.pairs.map((p) => `${p.leftId}:${p.rightId}`)).toStrictEqual(['0:1']);
  });
});

describe('bm25 topk blocking in-memory and SQL parity', () => {
  const bm25Config = (scoring: 'cosine' | 'bm25'): PipelineConfig => ({
    comparisons: COMPARISONS,
    blocking: {
      passes: [
        { fields: ['title'], transforms: ['lowercase'], strategy: 'topk', topK: 1, scoring },
      ],
    },
    matchThreshold: 0.5,
  });

  it('links two pools to the same candidate set and picks differently from cosine', async () => {
    const left = [
      { id: 'l0', title: 'aa' },
      { id: 'l1', title: 'ee bb ff' },
    ];
    const right = [
      { id: 'r0', title: 'cc ff' },
      { id: 'r1', title: 'ee bb cc aa ff' },
      { id: 'r2', title: 'ff hh aa dd' },
    ];
    const memory = await linkRecords(
      left.map((r) => ({ ...r })),
      right.map((r) => ({ ...r })),
      bm25Config('bm25'),
    );
    const sql = await runSqlLinkage(
      left.map((r) => ({ ...r })),
      right.map((r) => ({ ...r })),
      bm25Config('bm25'),
      create(),
    );
    const memoryKeys = memory.scoredPairs
      .map((p) => `${p.leftId}:${p.rightId - left.length}`)
      .sort();
    expect(memoryKeys).toStrictEqual(['0:2', '1:1']);
    expect(pairKeys(sql.pairs)).toStrictEqual(memoryKeys);

    const cosine = await linkRecords(
      left.map((r) => ({ ...r })),
      right.map((r) => ({ ...r })),
      bm25Config('cosine'),
    );
    const cosineKeys = cosine.scoredPairs
      .map((p) => `${p.leftId}:${p.rightId - left.length}`)
      .sort();
    expect(cosineKeys).toStrictEqual(['0:1', '1:1']);
  });

  it('breaks an exact tie toward the lower right id on both paths', async () => {
    const left = [{ id: 'l0', title: 'aa bb' }];
    const right = [
      { id: 'r0', title: 'aa bb' },
      { id: 'r1', title: 'aa bb' },
      { id: 'r2', title: 'aa bb' },
    ];
    const memory = await linkRecords(
      left.map((r) => ({ ...r })),
      right.map((r) => ({ ...r })),
      bm25Config('bm25'),
    );
    const sql = await runSqlLinkage(
      left.map((r) => ({ ...r })),
      right.map((r) => ({ ...r })),
      bm25Config('bm25'),
      create(),
    );
    expect(memory.scoredPairs.map((p) => `${p.leftId}:${p.rightId - left.length}`)).toStrictEqual([
      '0:0',
    ]);
    expect(pairKeys(sql.pairs)).toStrictEqual(['0:0']);
  });

  it('dedupes a pool to the same candidate set and picks differently from cosine', async () => {
    const records = [
      { id: '0', title: 'gg bb hh' },
      { id: '1', title: 'ff' },
      { id: '2', title: 'bb dd ff cc' },
      { id: '3', title: 'ff hh' },
    ];
    const config = bm25Config('bm25');
    const memory = await runPipeline(
      records.map((r) => ({ ...r })),
      config,
    );
    const sql = await runPipeline(
      records.map((r) => ({ ...r })),
      config,
      { sqlBackend: create() },
    );
    expect(pairKeys(memory.scoredPairs)).toStrictEqual(['0:2', '0:3', '1:3']);
    expect(pairKeys(sql.scoredPairs)).toStrictEqual(['0:2', '0:3', '1:3']);

    const cosine = await runPipeline(
      records.map((r) => ({ ...r })),
      bm25Config('cosine'),
    );
    expect(pairKeys(cosine.scoredPairs)).toStrictEqual(['0:3', '1:2', '1:3']);
  });
});

describe('trigram topk blocking in-memory and SQL parity', () => {
  const trigramConfig: PipelineConfig = {
    comparisons: COMPARISONS,
    blocking: {
      passes: [
        {
          fields: ['title'],
          transforms: ['lowercase'],
          strategy: 'topk',
          topK: 1,
          scoring: 'bm25',
          tokenization: 'trigram',
        },
      ],
    },
    matchThreshold: 0.5,
  };

  it('links two pools to the same candidate set on both paths', async () => {
    const left = [
      { id: 'l0', title: 'aaa' },
      { id: 'l1', title: 'eee bbb fff' },
    ];
    const right = [
      { id: 'r0', title: 'ccc fff' },
      { id: 'r1', title: 'eee bbb ccc aaa fff' },
      { id: 'r2', title: 'fff hhh aaa ddd' },
    ];
    const memory = await linkRecords(
      left.map((r) => ({ ...r })),
      right.map((r) => ({ ...r })),
      trigramConfig,
    );
    const sql = await runSqlLinkage(
      left.map((r) => ({ ...r })),
      right.map((r) => ({ ...r })),
      trigramConfig,
      create(),
    );
    const memoryKeys = memory.scoredPairs
      .map((p) => `${p.leftId}:${p.rightId - left.length}`)
      .sort();
    expect(memoryKeys).toStrictEqual(['0:2', '1:1']);
    expect(pairKeys(sql.pairs)).toStrictEqual(memoryKeys);
  });

  it('dedupes a pool to the same candidate set on both paths', async () => {
    const records = [
      { id: '0', title: 'ggg bbb hhh' },
      { id: '1', title: 'fff' },
      { id: '2', title: 'bbb ddd fff ccc' },
      { id: '3', title: 'fff hhh' },
    ];
    const memory = await runPipeline(
      records.map((r) => ({ ...r })),
      trigramConfig,
    );
    const sql = await runPipeline(
      records.map((r) => ({ ...r })),
      trigramConfig,
      { sqlBackend: create() },
    );
    expect(pairKeys(memory.scoredPairs)).toStrictEqual(['0:2', '0:3', '1:3']);
    expect(pairKeys(sql.scoredPairs)).toStrictEqual(['0:2', '0:3', '1:3']);
  });
});
