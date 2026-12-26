/**
 * SQL path: the corpus-weighted comparison must compute what the JavaScript
 * scorer computes.
 *
 * A scorer that only exists in one path is the failure mode this whole module
 * was written to avoid: `token_set` used to mean "split on punctuation" in
 * JavaScript and a different thing in SQL, and nothing failed. These tests run
 * the real DuckDB backend and compare level assignments against
 * `IdfCosineScorer`, so a drift between the two is a test failure rather than a
 * leaderboard number nobody can explain.
 */
import { describe, it, expect, afterEach } from 'vitest';
import {
  ALL_SCORERS,
  buildCorpusStatistics,
  cjkOrganizationSimilarity,
  cjkPinyinSimilarity,
  organizationEnsembleSimilarity,
  comparisonTokens,
  IdfCosineScorer,
  runSqlLinkage,
  runSqlPipeline,
} from '../../index.js';
import type { FieldMetadata } from '../../index.js';
import { NodeDuckDBBackend } from '../duckdb-backend.js';

const TEST_FIELD: FieldMetadata = {
  name: 'name',
  semanticType: 'string',
  cardinality: 1,
  isNumeric: false,
};

const backends: NodeDuckDBBackend[] = [];

function create(): NodeDuckDBBackend {
  const backend = new NodeDuckDBBackend(':memory:');
  backends.push(backend);
  return backend;
}

afterEach(async () => {
  for (const backend of backends.splice(0)) await backend.close();
});

const LEFT = [
  { id: 'l0', name: 'Canon PowerShot SD500 silver' },
  { id: 'l1', name: 'Nikon D40 kit lens' },
  { id: 'l2', name: 'Sony Cybershot DSC W55' },
  { id: 'l3', name: 'Canon SD500 battery' },
];

const RIGHT = [
  { id: 'r0', name: 'Canon SD500 PowerShot' },
  { id: 'r1', name: 'Nikon D40 body only' },
  { id: 'r2', name: 'Sony DSCW55 camera' },
  { id: 'r3', name: 'Canon battery pack' },
];

/** A config with one comparison, so the level partition is observable. */
function oneLevelConfig(threshold: number) {
  return {
    comparisons: [
      {
        field: 'name',
        scorerName: 'idf_cosine',
        levels: [{ label: 'match', threshold }],
      },
    ],
    blocking: { passes: [{ fields: ['name'], transforms: ['lowercase'], strategy: 'token' }] },
    matchThreshold: 0.5,
  } as const;
}

/**
 * The JavaScript scorer's answer for every candidate pair.
 *
 * Keyed by `leftId:rightId` with the pools' own index spaces, which is what the
 * SQL result also reports.
 */
function jsMatchedPairs(threshold: number): Set<string> {
  const scorer = new IdfCosineScorer(buildCorpusStatistics([...LEFT, ...RIGHT], ['name']));
  const matched = new Set<string>();
  LEFT.forEach((a, i) => {
    RIGHT.forEach((b, j) => {
      if (scorer.score('name', a.name, b.name) >= threshold) matched.add(`${i}:${j}`);
    });
  });
  return matched;
}

describe('idf_cosine on the SQL path', () => {
  it('assigns the same pairs the JavaScript scorer would', async () => {
    const backend = create();
    const result = await runSqlLinkage(LEFT, RIGHT, oneLevelConfig(0.5), backend);

    // One comparison with one level means at most two distinct weights: the
    // matched level's weight and the prior. The set that cleared the level is
    // therefore recoverable without reaching into the estimator.
    const weights = [...new Set(result.pairs.map((p) => p.weight))];
    expect(weights.length).toBeLessThanOrEqual(2);

    const matchedWeight = Math.max(...weights);
    const sqlMatched = new Set(
      result.pairs.filter((p) => p.weight === matchedWeight).map((p) => `${p.leftId}:${p.rightId}`),
    );

    const expected = jsMatchedPairs(0.5);
    expect(expected.size).toBeGreaterThan(0);
    expect([...sqlMatched].sort()).toEqual([...expected].sort());
  });

  it('is deterministic across runs', async () => {
    const run = async (): Promise<string[]> => {
      const backend = create();
      const result = await runSqlLinkage(LEFT, RIGHT, oneLevelConfig(0.5), backend);
      // Sorted: the engine is free to return rows in any order, and the
      // leaderboard's metrics do not depend on it. The values must not move.
      return result.pairs.map((p) => `${p.leftId}:${p.rightId}=${p.weight.toFixed(9)}`).sort();
    };
    expect(await run()).toEqual(await run());
  });

  it('does not need a vector table when nothing is corpus-fitted', async () => {
    const backend = create();
    await runSqlLinkage(
      LEFT,
      RIGHT,
      {
        comparisons: [
          { field: 'name', scorerName: 'token_set', levels: [{ label: 'match', threshold: 0.5 }] },
        ],
        blocking: { passes: [{ fields: ['name'], transforms: ['lowercase'], strategy: 'token' }] },
        matchThreshold: 0.5,
      },
      backend,
    );
    const tables = await backend.query(
      `SELECT table_name FROM information_schema.tables WHERE table_name LIKE '__er_%'`,
    );
    expect(tables.map((t) => String(t.table_name)).filter((n) => n.includes('vec'))).toEqual([]);
  });

  it('works for deduplication, where both sides are the same pool', async () => {
    const records = [...LEFT];
    const backend = create();
    const result = await runSqlPipeline(
      records,
      {
        comparisons: [
          { field: 'name', scorerName: 'idf_cosine', levels: [{ label: 'match', threshold: 0.5 }] },
        ],
        blocking: { passes: [{ fields: ['name'], transforms: ['lowercase'], strategy: 'token' }] },
        matchThreshold: 0.5,
      },
      backend,
    );
    expect(result.pairs.length).toBeGreaterThan(0);
    // A record cannot be its own match: identical values score 1 against
    // themselves, but the pipeline excludes self-pairs before comparison.
    for (const pair of result.pairs) expect(pair.leftId).not.toBe(pair.rightId);
  });
});

/** Recover the pairs that cleared the single configured level. */
function matchedPairKeys(result: Awaited<ReturnType<typeof runSqlLinkage>>): Set<string> {
  const weights = [...new Set(result.pairs.map((p) => p.weight))];
  const matchedWeight = Math.max(...weights);
  return new Set(
    result.pairs.filter((p) => p.weight === matchedWeight).map((p) => `${p.leftId}:${p.rightId}`),
  );
}

describe('CJK tokenizer and pinyin scorer on the SQL path', () => {
  /** Literal SQL string escaping for the inline sample table. */
  const quote = (value: string): string => `'${value.replace(/'/g, "''")}'`;

  const TOKEN_SAMPLES = [
    'Canon (SD500), "Silver" — 7.1MP',
    'Müller',
    'Café',
    '7.1MP / 2GB',
    '中文 标题',
    'Canon 中文 SD500',
    '星辰科技',
    '星',
    '張偉有限公司',
    '北京華泰建材有限公司',
    'ＡＢＣ１２３　ｘｙｚ',
    '１８９-１００３-１１０８',
    '한국',
    'がっこう',
    'かっこう',
    'ぱぴぷ',
    'はひふ',
    'カタカナ',
    '  ,.;  ',
  ];

  it('er_tokens produces the same tokens as comparisonTokens', async () => {
    const backend = create();
    await runSqlLinkage(
      [{ name: '星' }],
      [{ name: '星' }],
      {
        comparisons: [
          { field: 'name', scorerName: 'token_set', levels: [{ label: 'match', threshold: 0.5 }] },
        ],
        blocking: { passes: [{ fields: ['name'], transforms: ['cjk_fold'], strategy: 'token' }] },
        matchThreshold: 0.5,
      },
      backend,
    );

    for (const sample of TOKEN_SAMPLES) {
      const rows = await backend.query(`SELECT er_tokens(${quote(sample)}) AS t`);
      const value = rows[0]?.t as { items?: unknown[] } | undefined;
      const sqlTokens = (value?.items ?? []).map(String);
      expect(sqlTokens.sort(), sample).toEqual([...comparisonTokens(sample)].sort());
    }

    // NULL folds to an empty list rather than an error.
    const nullRows = await backend.query('SELECT er_tokens(NULL) AS t');
    const nullList = nullRows[0]?.t as { items?: unknown[] } | undefined;
    expect(nullList?.items ?? []).toEqual([]);
  });

  it('token_set agrees with the JavaScript scorer on Chinese variants', async () => {
    const left = [
      { name: '张伟' },
      { name: '北京星辰科技有限公司' },
      { name: '北京華泰建材有限公司' },
      { name: '星辰科技' },
      { name: 'Canon SD500' },
    ];
    const right = [
      { name: '張偉' },
      { name: '星辰科技' },
      { name: '北京华泰建材有限公司' },
      { name: '北京星辰科技有限公司' },
      { name: 'SD500 canon' },
    ];
    const backend = create();
    const threshold = 0.5;
    const result = await runSqlLinkage(
      left,
      right,
      {
        comparisons: [
          {
            field: 'name',
            scorerName: 'token_set',
            levels: [{ label: 'match', threshold }],
          },
        ],
        blocking: { passes: [{ fields: ['name'], transforms: ['cjk_fold'], strategy: 'token' }] },
        matchThreshold: 0.5,
      },
      backend,
    );

    const expected = new Set<string>();
    left.forEach((l, i) => {
      right.forEach((r, j) => {
        const score = ALL_SCORERS.token_set!.score(l.name, r.name, TEST_FIELD);
        if (score >= threshold) expected.add(`${i}:${j}`);
      });
    });
    expect(expected.size).toBeGreaterThan(0);
    expect([...matchedPairKeys(result)].sort()).toEqual([...expected].sort());
  });

  it('cjk_pinyin agrees with the JavaScript scorer through the scalar UDF', async () => {
    const left = [
      { name: '张伟', block: 'b' },
      { name: '蔡学华', block: 'b' },
      { name: '丁梓帆', block: 'b' },
      { name: '李娜', block: 'b' },
    ];
    const right = [
      { name: 'Zhang Wei', block: 'b' },
      { name: 'Xue Hua Cai', block: 'b' },
      { name: 'Ding Zi Fan', block: 'b' },
      { name: '张伟', block: 'b' },
    ];
    const backend = create();
    const threshold = 0.8;
    const result = await runSqlLinkage(
      left,
      right,
      {
        comparisons: [
          {
            field: 'name',
            scorerName: 'cjk_pinyin',
            levels: [{ label: 'match', threshold }],
          },
        ],
        blocking: { passes: [{ fields: ['block'], transforms: ['lowercase'] }] },
        matchThreshold: 0.5,
      },
      backend,
    );

    const expected = new Set<string>();
    left.forEach((l, i) => {
      right.forEach((r, j) => {
        if (cjkPinyinSimilarity(l.name, r.name) >= threshold) expected.add(`${i}:${j}`);
      });
    });
    expect(expected.size).toBeGreaterThan(0);
    expect([...matchedPairKeys(result)].sort()).toEqual([...expected].sort());
  });

  it('cjk_pinyin links Japanese and Korean script variants through the scalar UDF', async () => {
    const left = [
      { name: 'たなか たろう', block: 'b' },
      { name: '김민수', block: 'b' },
      { name: '한빛전자', block: 'b' },
    ];
    const right = [
      { name: 'Tanaka Taro', block: 'b' },
      { name: 'Kim Min-su', block: 'b' },
      { name: 'Hanbit Jeonja', block: 'b' },
    ];
    const backend = create();
    const threshold = 0.9;
    const result = await runSqlLinkage(
      left,
      right,
      {
        comparisons: [
          {
            field: 'name',
            scorerName: 'cjk_pinyin',
            levels: [{ label: 'match', threshold }],
          },
        ],
        blocking: { passes: [{ fields: ['block'], transforms: ['lowercase'] }] },
        matchThreshold: 0.5,
      },
      backend,
    );

    const expected = new Set<string>();
    left.forEach((l, i) => {
      right.forEach((r, j) => {
        if (cjkPinyinSimilarity(l.name, r.name) >= threshold) expected.add(`${i}:${j}`);
      });
    });
    // Each pair is the same identity in two scripts; the diagonal matches.
    expect(expected.size).toBeGreaterThanOrEqual(3);
    expect([...matchedPairKeys(result)].sort()).toEqual([...expected].sort());
  });

  it('cjk_org agrees with the JavaScript scorer through the scalar UDF', async () => {
    const left = [
      { org: '上海凌云科技股份有限公司', block: 'b' },
      { org: '广州联信信息有限责任公司', block: 'b' },
      { org: '西安盛世建材股份有限公司', block: 'b' },
    ];
    const right = [
      { org: 'Shanghai Lingyun Keji', block: 'b' },
      { org: '联信信息', block: 'b' },
      { org: '西安盛世电子集团有限公司', block: 'b' },
    ];
    const backend = create();
    const threshold = 0.95;
    const result = await runSqlLinkage(
      left,
      right,
      {
        comparisons: [
          {
            field: 'org',
            scorerName: 'cjk_org',
            levels: [{ label: 'match', threshold }],
          },
        ],
        blocking: { passes: [{ fields: ['block'], transforms: ['lowercase'] }] },
        matchThreshold: 0.5,
      },
      backend,
    );
    const expected = new Set<string>();
    left.forEach((l, i) => {
      right.forEach((r, j) => {
        if (cjkOrganizationSimilarity(l.org, r.org) >= threshold) expected.add(`${i}:${j}`);
      });
    });
    // The first two rows link across scripts and abbreviations; the third
    // company shares only a prefix and must stay below the threshold.
    expect(expected.size).toBe(2);
    expect([...matchedPairKeys(result)].sort()).toEqual([...expected].sort());
  });

  it('org_ensemble agrees with the JavaScript scorer through the scalar UDF', async () => {
    const left = [
      { org: 'Wistron Corporation', block: 'b' },
      { org: 'China Merchants Holdings (International)', block: 'b' },
      { org: 'UPM (company)', block: 'b' },
    ];
    const right = [
      { org: 'Wistron', block: 'b' },
      { org: 'China Merchants Holdings', block: 'b' },
      { org: 'UPM Kymmene', block: 'b' },
    ];
    const backend = create();
    const threshold = 0.95;
    const result = await runSqlLinkage(
      left,
      right,
      {
        comparisons: [
          {
            field: 'org',
            scorerName: 'org_ensemble',
            levels: [{ label: 'match', threshold }],
          },
        ],
        blocking: { passes: [{ fields: ['block'], transforms: ['lowercase'] }] },
        matchThreshold: 0.5,
      },
      backend,
    );
    const expected = new Set<string>();
    left.forEach((l, i) => {
      right.forEach((r, j) => {
        if (organizationEnsembleSimilarity(l.org, r.org) >= threshold) expected.add(`${i}:${j}`);
      });
    });
    // The first two pairs differ only in legal form or gloss; the third brand
    // core is a prefix of the longer name and stays below the threshold.
    expect(expected.size).toBe(2);
    expect([...matchedPairKeys(result)].sort()).toEqual([...expected].sort());
  });

  it('treats two empty fields as missing, not as an exact agreement', async () => {
    const backend = create();
    const left = [
      { name: 'ann lee', email: '', grp: 'g' },
      { name: 'bo li', email: 'a@x.com', grp: 'g' },
    ];
    const right = [
      { name: 'ann lee', email: '', grp: 'g' },
      { name: 'bo li', email: 'a@x.com', grp: 'g' },
    ];
    const result = await runSqlLinkage(
      left,
      right,
      {
        comparisons: [
          {
            field: 'email',
            scorerName: 'exact',
            levels: [{ label: 'same', isExact: true, threshold: 1 }],
          },
        ],
        blocking: { passes: [{ fields: ['grp'], transforms: ['lowercase'] }] },
        matchThreshold: 0.5,
      },
      backend,
    );
    const missing = result.pairs.find((p) => p.leftId === 0 && p.rightId === 0)!;
    const agreement = result.pairs.find((p) => p.leftId === 1 && p.rightId === 1)!;
    expect(agreement.weight).toBeGreaterThan(missing.weight);
  });

  it('blocks Traditional and Simplified spellings together with cjk_fold', async () => {
    const backend = create();
    const result = await runSqlLinkage(
      [{ name: '北京華泰建材有限公司' }],
      [{ name: '北京华泰建材有限公司' }],
      {
        comparisons: [
          { field: 'name', scorerName: 'token_set', levels: [{ label: 'match', threshold: 0.99 }] },
        ],
        blocking: {
          passes: [{ fields: ['name'], transforms: ['cjk_fold'], strategy: 'token' }],
        },
        matchThreshold: 0.5,
      },
      backend,
    );
    expect(result.stats.blockedPairs).toBe(1);
    expect(matchedPairKeys(result).has('0:0')).toBe(true);
  });
});
