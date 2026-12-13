/**
 * Tests for the SQL pushdown pipeline (`runSqlPipeline`, `runSqlLinkage`).
 *
 * The engine boundary is stubbed with an in-memory {@link ISqlBackend} that
 * records the statements it receives and answers queries from a script. The
 * assertions target the parts the pipeline owns: SQL generation, stage
 * ordering, row/score mapping, statistics and guaranteed cleanup.
 */
import { describe, it, expect } from 'vitest';
import type { ISqlBackend, SqlRow, TempTableConfig } from '../../interfaces/ISqlBackend.js';
import { runSqlLinkage, runSqlPipeline, resolveSqlScorerFn } from '../../pipeline/sql-pipeline.js';
import type { PipelineConfig } from '../../pipeline/runner.js';

class ScriptedBackend implements ISqlBackend {
  readonly execs: string[] = [];
  readonly queries: string[] = [];
  readonly created: string[] = [];
  readonly dropped: string[] = [];
  /** Rows handed to each temp table, so blocking keys can be asserted. */
  readonly tables: { name: string; records: readonly Record<string, unknown>[] }[] = [];
  readonly functions: string[] = [];
  readonly rowCounts = new Map<string, number>();
  private readonly answer: (sql: string) => SqlRow[];

  constructor(answer: (sql: string) => SqlRow[] = () => []) {
    this.answer = answer;
  }

  query(sql: string): Promise<SqlRow[]> {
    this.queries.push(sql);
    return Promise.resolve(this.answer(sql));
  }

  createTempTable(
    records: readonly Record<string, unknown>[],
    config: TempTableConfig,
  ): Promise<void> {
    this.created.push(`${config.name}:${records.length}`);
    this.tables.push({ name: config.name, records });
    return Promise.resolve();
  }

  streamToTable(
    _source: AsyncIterable<Record<string, unknown>>,
    config: TempTableConfig,
  ): Promise<void> {
    this.created.push(config.name);
    return Promise.resolve();
  }

  rowCount(tableName: string): Promise<number> {
    return Promise.resolve(this.rowCounts.get(tableName) ?? 0);
  }

  dropTempTable(name: string): Promise<void> {
    this.dropped.push(name);
    return Promise.resolve();
  }

  exec(sql: string): Promise<void> {
    this.execs.push(sql);
    return Promise.resolve();
  }

  close(): Promise<void> {
    return Promise.resolve();
  }

  createFunction(name: string): Promise<void> {
    this.functions.push(name);
    return Promise.resolve();
  }
}

const config: PipelineConfig = {
  blocking: { passes: [{ fields: ['name'], transforms: ['lowercase'] }] },
  comparisons: [
    {
      field: 'name',
      scorerName: 'jaro_winkler',
      levels: [
        { label: 'exact', threshold: 0.95 },
        { label: 'close', threshold: 0.8 },
      ],
    },
  ],
  matchThreshold: 0.5,
};

const singleLevelConfig: PipelineConfig = {
  blocking: { passes: [{ fields: ['name'], transforms: ['lowercase'] }] },
  comparisons: [
    {
      field: 'name',
      scorerName: 'jaro_winkler',
      levels: [{ label: 'match', threshold: 0.9 }],
    },
  ],
  matchThreshold: 0.5,
};

/** A corpus large enough to take the CTAS branch, with unique blocking keys. */
function ctasCorpus(size: number): Record<string, unknown>[] {
  return Array.from({ length: size }, (_, i) => ({ name: `person-${i}`, city: `city-${i}` }));
}

describe('runSqlPipeline — fast path', () => {
  it('returns scored pairs from a single query and cleans up', async () => {
    const backend = new ScriptedBackend((sql) =>
      sql.includes('match_weight')
        ? [
            { left_id: 0, right_id: 1, match_weight: 2.5 },
            { left_id: 2, right_id: 3, match_weight: -3 },
          ]
        : [],
    );
    const records = [
      { name: 'ann', city: 'x' },
      { name: 'ann', city: 'x' },
      { name: 'bob', city: 'y' },
      { name: 'bob', city: 'y' },
    ];
    const result = await runSqlPipeline(records, config, backend);

    // match_weight is log2(m/u). Callers receive a probability so a 0.5
    // threshold means the same thing here as in the in-memory pipeline.
    expect(result.pairs).toHaveLength(2);
    expect(result.pairs[0]).toMatchObject({ leftId: 0, rightId: 1 });
    expect(result.pairs[0]!.score).toBeCloseTo(0.8497, 3);
    expect(result.pairs[1]).toMatchObject({ leftId: 2, rightId: 3 });
    expect(result.pairs[1]!.score).toBeCloseTo(0.1111, 3);
    expect(result.stats).toStrictEqual({ inputRows: 4, blockedPairs: 2, scoredPairs: 2 });
    expect(backend.queries).toHaveLength(1);
    expect(backend.queries[0]).toContain('jaro_winkler_similarity');
    expect(backend.dropped).toHaveLength(1);
  });

  it('maps a non-finite match weight to the 0.5 prior', async () => {
    const backend = new ScriptedBackend(() => [
      { left_id: 0, right_id: 1, match_weight: Number.POSITIVE_INFINITY },
    ]);
    const result = await runSqlPipeline([{ name: 'a' }, { name: 'a' }], config, backend);
    // An unusable weight carries no evidence, which is a probability of 0.5 —
    // not 0, which would read as "certainly different".
    expect(result.pairs[0]!.score).toBe(0.5);
  });

  it('saturates extreme weights at the ends of the probability range', async () => {
    const backend = new ScriptedBackend(() => [
      { left_id: 0, right_id: 1, match_weight: 99 },
      { left_id: 1, right_id: 2, match_weight: -99 },
    ]);
    const result = await runSqlPipeline([{ name: 'a' }], config, backend);
    expect(result.pairs[0]!.score).toBeGreaterThan(0.9999);
    expect(result.pairs[1]!.score).toBeLessThan(0.0001);
  });

  it('derives blocking passes from the comparison fields when none are given', async () => {
    const backend = new ScriptedBackend(() => []);
    await runSqlPipeline(
      [{ name: 'a', city: 'b' }],
      { ...config, blocking: undefined as never },
      backend,
    );
    expect(backend.queries[0]).toContain('LOWER(CAST(l."name" AS VARCHAR))');
  });
});

describe('runSqlPipeline — comparison rendering', () => {
  it('renders an exact-scorer comparison with SQL equality', async () => {
    const backend = new ScriptedBackend(() => []);
    const exactOnly: PipelineConfig = {
      ...config,
      comparisons: [
        { field: 'name', scorerName: 'exact', levels: [{ label: 'match', threshold: 1 }] },
      ],
    };
    await runSqlPipeline([{ name: 'a' }], exactOnly, backend);
    expect(backend.queries[0]).toContain('WHEN l."name"=r."name" THEN 0');
  });

  it('renders a null-aware level as an IS NULL test', async () => {
    const backend = new ScriptedBackend(() => []);
    const nullConfig: PipelineConfig = {
      ...config,
      comparisons: [
        {
          field: 'name',
          scorerName: 'jaro_winkler',
          levels: [
            { label: 'missing', threshold: 0.9, isNull: true },
            { label: 'match', threshold: 0.8 },
          ],
        },
      ],
    };
    await runSqlPipeline([{ name: 'a' }], nullConfig, backend);
    expect(backend.queries[0]).toContain('IS NULL OR r."name" IS NULL');
  });

  it('rejects a scorer the SQL layer cannot express', async () => {
    const backend = new ScriptedBackend(() => []);
    const unsupported: PipelineConfig = {
      ...config,
      comparisons: [
        { field: 'name', scorerName: 'double_metaphone', levels: [{ label: 'm', threshold: 0.9 }] },
      ],
    };
    await expect(runSqlPipeline([{ name: 'a' }], unsupported, backend)).rejects.toThrow(
      /not supported in the SQL pipeline/,
    );
  });

  it('emits a zero-weight projection when no comparison column exists', async () => {
    const backend = new ScriptedBackend(() => [{ left_id: 0, right_id: 1, match_weight: 0 }]);
    const missingField: PipelineConfig = {
      ...config,
      comparisons: [
        { field: 'absent', scorerName: 'exact', levels: [{ label: 'm', threshold: 1 }] },
      ],
    };
    const result = await runSqlPipeline([{ name: 'a' }], missingField, backend);
    expect(result.pairs).toHaveLength(1);
    expect(backend.queries[0]).toContain('0 AS match_weight');
    expect(backend.queries[0]).not.toContain('() AS match_weight');
  });
});

describe('runSqlPipeline — degenerate inputs', () => {
  it('tolerates an empty record array', async () => {
    const backend = new ScriptedBackend(() => []);
    const result = await runSqlPipeline([], config, backend);
    expect(result.pairs).toStrictEqual([]);
    expect(result.stats.inputRows).toBe(0);
  });

  it('renders a blocking pass without fields or transforms', async () => {
    const backend = new ScriptedBackend(() => []);
    const noPasses: PipelineConfig = {
      ...config,
      blocking: { passes: [{ fields: [], transforms: [] }] },
    };
    await runSqlPipeline([{ name: 'a' }], noPasses, backend);
    // Falls back to the first column and plain equality.
    expect(backend.queries[0]).toContain('l."name"=r."name"');
  });

  it('defaults to a single match level when levels are empty', async () => {
    const backend = new ScriptedBackend(() => []);
    const noLevels: PipelineConfig = {
      ...config,
      comparisons: [{ field: 'name', scorerName: 'jaro_winkler', levels: [] }],
    };
    await runSqlPipeline([{ name: 'a' }], noLevels, backend);
    expect(backend.queries[0]).toContain('>=0.7');
  });

  it('skips comparisons whose field is absent from the records', async () => {
    const backend = new ScriptedBackend(() => []);
    const absent: PipelineConfig = {
      ...config,
      blocking: { passes: [{ fields: ['missing'], transforms: ['lowercase'] }] },
      comparisons: [
        { field: 'missing', scorerName: 'exact', levels: [{ label: 'm', threshold: 1 }] },
      ],
    };
    await runSqlPipeline([{ other: 'x' }], absent, backend);
    // The block pass degrades to the first real column instead of naming a
    // column that does not exist, and scoring contributes no evidence.
    expect(backend.queries[0]).toContain(
      'LOWER(CAST(l."other" AS VARCHAR))=LOWER(CAST(r."other" AS VARCHAR))',
    );
    expect(backend.queries[0]).not.toContain('"missing"');
    expect(backend.queries[0]).toContain('0 AS match_weight');
  });
});

describe('runSqlPipeline — CTAS path', () => {
  it('stops after blocking when no candidate pair survives', async () => {
    const backend = new ScriptedBackend();
    const result = await runSqlPipeline(ctasCorpus(10_000), singleLevelConfig, backend);

    expect(result.pairs).toStrictEqual([]);
    expect(result.stats).toStrictEqual({ inputRows: 10_000, blockedPairs: 0, scoredPairs: 0 });
    expect(backend.execs[0]).toContain('CREATE TABLE');
    // Both temp tables are released on the early-exit path.
    expect(backend.dropped).toHaveLength(2);
  });

  it('scores blocked pairs and maps the weight column', async () => {
    const backend = new ScriptedBackend((sql) =>
      sql.includes('match_weight') ? [{ left_id: 5, right_id: 9, match_weight: 1.75 }] : [],
    );
    const corpus = ctasCorpus(10_000);
    // Any table created by a CREATE TABLE holds candidates for this run.
    backend.rowCounts.set('*', 0);
    Object.defineProperty(backend, 'rowCount', {
      value: (table: string) => Promise.resolve(table.includes('_bl_') ? 1 : 0),
    });

    const result = await runSqlPipeline(corpus, config, backend);
    expect(result.pairs).toHaveLength(1);
    expect(result.pairs[0]).toMatchObject({ leftId: 5, rightId: 9 });
    expect(result.pairs[0]!.score).toBeCloseTo(0.7709, 3);
    expect(result.stats.blockedPairs).toBe(1);
    expect(result.stats.scoredPairs).toBe(1);
    // input + blocked + scored tables are all released.
    expect(backend.dropped).toHaveLength(3);
  });

  it('trains EM on a multi-level comparison and emits per-level weights', async () => {
    const backend = new ScriptedBackend((sql) => (sql.includes('match_weight') ? [] : []));
    Object.defineProperty(backend, 'rowCount', {
      value: (table: string) => Promise.resolve(table.includes('_bl_') ? 2 : 0),
    });
    const result = await runSqlPipeline(ctasCorpus(10_000), config, backend);

    expect(result.timing.emMs).toBeGreaterThanOrEqual(0);
    // One CASE per level plus the not_match fallback.
    const scoringSql = backend.execs.find((sql) => sql.includes('match_weight')) ?? '';
    expect(scoringSql).toContain('THEN 1');
    expect(scoringSql).toContain('THEN 0');
    expect(scoringSql).toContain('ELSE');
  });
});

describe('runSqlLinkage', () => {
  const left = [
    { name: 'ann lee', city: 'paris' },
    { name: 'bob ray', city: 'lyon' },
  ];
  const right = [
    { name: 'ann lee', city: 'paris' },
    { name: 'bob ray', city: 'lyon' },
  ];

  it('offsets right-hand ids back into the right pool', async () => {
    const backend = new ScriptedBackend((sql) =>
      sql.includes('match_weight') ? [{ left_id: 0, right_id: 3, match_weight: 4 }] : [],
    );
    Object.defineProperty(backend, 'rowCount', {
      value: () => Promise.resolve(1),
    });
    const result = await runSqlLinkage(left, right, config, backend);
    // right pool starts at index left.length, so 3 maps back to 1.
    expect(result.pairs).toHaveLength(1);
    expect(result.pairs[0]).toMatchObject({ leftId: 0, rightId: 1 });
    expect(result.pairs[0]!.score).toBeCloseTo(0.9412, 3);
    expect(result.stats.inputRows).toBe(4);
  });

  it('materialises the whole transform chain as a blocking-key column', async () => {
    // The join predicate used to be built from transforms[0] alone, so a pass
    // written as ['strip', 'lowercase', 'substring:0:3'] fell through to a
    // full-column equality: exact-match recall at exact-match selectivity, with
    // no sign that two thirds of the configuration had been dropped.
    const backend = new ScriptedBackend();
    const stacked: PipelineConfig = {
      ...config,
      blocking: {
        passes: [{ fields: ['name'], transforms: ['strip', 'lowercase', 'substring:0:3'] }],
      },
    };
    await runSqlLinkage([{ name: '  ALPHA beta' }], [{ name: 'alpha gamma' }], stacked, backend);
    expect(backend.tables[0]!.records[0]!.__bk_0).toBe('alp');
    expect(backend.execs[0]).toContain('l."__bk_0"=r."__bk_0"');
  });

  it('does not widen blocking with an implicit prefix predicate', async () => {
    // A pass means exactly what its transforms say. The old code ANDed in a
    // three-character prefix match over every comparison column, which changed
    // the candidate set behind the configuration's back.
    const backend = new ScriptedBackend();
    const twoField: PipelineConfig = {
      ...config,
      comparisons: [
        config.comparisons[0]!,
        { field: 'city', scorerName: 'jaro_winkler', levels: [{ label: 'm', threshold: 0.9 }] },
      ],
    };
    await runSqlLinkage(left, right, twoField, backend);
    expect(backend.execs[0]).not.toContain('LEFT(CAST');
  });

  it('short-circuits when blocking yields nothing', async () => {
    const backend = new ScriptedBackend();
    const result = await runSqlLinkage(left, right, config, backend);
    expect(result.pairs).toStrictEqual([]);
    expect(result.timing.comparisonMs).toBe(0);
    expect(backend.dropped).toHaveLength(3);
  });

  it('scores token-level scorers with a token-set expression', async () => {
    // DuckDB has no token_sort or string jaccard. Mapping the name to
    // jaro_winkler (which the scorer name table used to do) discards word
    // order invariance — the one property these scorers exist to provide.
    const backend = new ScriptedBackend(() => []);
    Object.defineProperty(backend, 'rowCount', { value: () => Promise.resolve(1) });
    const tokenConfig: PipelineConfig = {
      ...config,
      comparisons: [
        { field: 'name', scorerName: 'token_sort', levels: [{ label: 'm', threshold: 0.8 }] },
      ],
    };
    await runSqlLinkage(
      [{ name: 'Canon PowerShot SD500' }],
      [{ name: 'SD500 Canon PowerShot' }],
      tokenConfig,
      backend,
    );
    const sql = backend.execs.find((s) => s.includes('match_weight')) ?? '';
    expect(sql).toContain('list_intersect');
    expect(sql).not.toContain('jaro_winkler_similarity');
  });

  it('combines character and token views for the ensemble scorer', async () => {
    const backend = new ScriptedBackend(() => []);
    Object.defineProperty(backend, 'rowCount', { value: () => Promise.resolve(1) });
    const ensembleConfig: PipelineConfig = {
      ...config,
      comparisons: [
        { field: 'name', scorerName: 'ensemble', levels: [{ label: 'm', threshold: 0.8 }] },
      ],
    };
    await runSqlLinkage([{ name: 'a b' }], [{ name: 'a b' }], ensembleConfig, backend);
    const sql = backend.execs.find((s) => s.includes('match_weight')) ?? '';
    expect(sql).toContain('GREATEST(');
    expect(sql).toContain('list_intersect');
  });

  it('registers the ensemble UDF before blocking', async () => {
    const backend = new ScriptedBackend();
    const ensembleConfig: PipelineConfig = {
      ...config,
      comparisons: [{ ...config.comparisons[0]!, scorerName: 'ensemble' }],
    };
    await runSqlLinkage(left, right, ensembleConfig, backend);
    expect(backend.functions).toStrictEqual(['ensemble_similarity']);
  });
});

describe('resolveSqlScorerFn', () => {
  it('maps supported scorers to their SQL function', () => {
    expect(resolveSqlScorerFn('jaro_winkler')).toBe('jaro_winkler_similarity');
    expect(resolveSqlScorerFn('token_sort')).toBe('jaro_winkler_similarity');
  });

  it('rejects an unsupported scorer with a helpful message', () => {
    expect(() => resolveSqlScorerFn('soundex')).toThrow(/not supported in the SQL pipeline/);
  });
});

describe('runSqlPipeline — CTAS rendering branches', () => {
  /** Backend whose blocked table always holds candidates. */
  function scoringBackend(): ScriptedBackend {
    const backend = new ScriptedBackend((sql) =>
      sql.includes('match_weight') ? [{ left_id: 0, right_id: 1, match_weight: 1 }] : [],
    );
    Object.defineProperty(backend, 'rowCount', {
      value: (table: string) => Promise.resolve(table.includes('_bl_') ? 1 : 0),
    });
    return backend;
  }

  it('renders every comparison arm for a mixed level set', async () => {
    const backend = scoringBackend();
    const mixed: PipelineConfig = {
      blocking: { passes: [{ fields: ['name'], transforms: [] }] },
      comparisons: [
        {
          field: 'name',
          scorerName: 'exact',
          levels: [{ label: 'exact', threshold: 0.95 }],
        },
        {
          field: 'city',
          scorerName: 'jaro_winkler',
          levels: [
            { label: 'missing', threshold: 0.9, isNull: true },
            { label: 'loose', threshold: 0.75 },
          ],
        },
      ],
      matchThreshold: 0.5,
    };
    const corpus = ctasCorpus(10_000).map((r) => ({ ...r, city: `c${String(r.name)}` }));
    await runSqlPipeline(corpus, mixed, backend);

    const exec = backend.execs.find((s) => s.includes('match_weight')) ?? '';
    // exact scorer → SQL equality; null level → IS NULL; plain level → function test
    expect(exec).toContain('l."name"=r."name"');
    expect(exec).toContain('IS NULL OR r."city" IS NULL');
    // A pass without the lowercase transform falls back to plain equality.
    expect(exec).toContain('>=0.75');
    expect(backend.execs[0]).toContain('l."name"=r."name"');
  });

  it('defaults comparison levels for a comparison with none', async () => {
    const backend = scoringBackend();
    const noLevels: PipelineConfig = {
      ...config,
      comparisons: [{ field: 'name', scorerName: 'jaro_winkler', levels: [] }],
    };
    await runSqlPipeline(ctasCorpus(10_000), noLevels, backend);
    expect(backend.execs.find((s) => s.includes('match_weight'))).toContain('>=0.7');
  });

  it('derives blocking passes when the blocking config has none', async () => {
    const backend = scoringBackend();
    const noPasses: PipelineConfig = { ...config, blocking: {} };
    await runSqlPipeline(ctasCorpus(10_000), noPasses, backend);
    expect(backend.execs[0]).toContain('LOWER(CAST(l."name" AS VARCHAR))');
  });

  it('omits the prefix filter when the corpus has no comparable columns', async () => {
    const backend = new ScriptedBackend();
    const empty = Array.from({ length: 10_000 }, () => ({}));
    const result = await runSqlPipeline(empty, config, backend);
    expect(result.stats.inputRows).toBe(10_000);
    expect(backend.execs[0]).not.toContain('LEFT(CAST');
    // The declared pass names a column the corpus lacks, so it degrades to the
    // row id — and no prefix filter can be built from zero columns.
    expect(backend.execs[0]).toContain('LOWER(CAST(l."__row_id" AS VARCHAR))');
    expect(backend.dropped).toHaveLength(2);
  });

  it('blocks on the row id when nothing else is available', async () => {
    const backend = new ScriptedBackend();
    const empty = Array.from({ length: 10_000 }, () => ({}));
    const noPasses: PipelineConfig = { ...config, blocking: { passes: [] } };
    await runSqlPipeline(empty, noPasses, backend);
    // No comparison column, no configured pass: the row id is the only key.
    expect(backend.execs[0]).toContain('l."__row_id"=r."__row_id"');
  });

  it('degrades to zero weight when no comparison column survives', async () => {
    const backend = scoringBackend();
    const absent: PipelineConfig = {
      ...config,
      comparisons: [
        { field: 'absent', scorerName: 'exact', levels: [{ label: 'm', threshold: 1 }] },
      ],
    };
    await runSqlPipeline(ctasCorpus(10_000), absent, backend);
    expect(backend.execs.find((s) => s.includes('match_weight'))).toContain('0 AS match_weight');
  });
});

describe('runSqlPipeline — EM training sample', () => {
  const multiLevel: PipelineConfig = {
    blocking: { passes: [{ fields: ['name'], transforms: ['lowercase'] }] },
    comparisons: [
      {
        field: 'name',
        scorerName: 'jaro_winkler',
        levels: [
          { label: 'exact', threshold: 0.95 },
          { label: 'close', threshold: 0.8 },
        ],
      },
      { field: 'num', scorerName: 'jaro_winkler', levels: [{ label: 'match', threshold: 0.5 }] },
    ],
    matchThreshold: 0.5,
  };

  it('falls back to defaults when blocking yields too few candidates', async () => {
    const backend = new ScriptedBackend(() => []);
    const corpus = Array.from({ length: 2000 }, (_, i) => ({
      name: `person-${i}`,
      num: String(i),
    }));
    const result = await runSqlPipeline(corpus, multiLevel, backend);
    expect(result.timing.emMs).toBeGreaterThanOrEqual(0);
    expect(backend.queries[0]).toContain('match_weight');
  });

  it('trains EM when blocking yields a usable candidate set', async () => {
    const backend = new ScriptedBackend(() => [{ left_id: 0, right_id: 1, match_weight: 2 }]);
    // 50 shared names over 2000 records produce ~780 candidate pairs — enough
    // for EM to run, and small enough for the test to stay fast.
    const corpus = Array.from({ length: 2000 }, (_, i) => ({
      name: `person-${i % 50}`,
      num: String(i % 25),
    }));
    const result = await runSqlPipeline(corpus, multiLevel, backend);
    expect(result.pairs).toHaveLength(1);
    expect(result.pairs[0]).toMatchObject({ leftId: 0, rightId: 1 });
    expect(result.pairs[0]!.score).toBeCloseTo(0.8, 3);
    const sql = backend.queries[0] ?? '';
    // Trained weights replace the untrained m=0.9 / u=0.1 defaults (log2 9).
    expect(sql).toContain('name_weight');
    expect(sql).toContain('num_weight');
  });

  it('derives blocking passes and samples random pairs when none are configured', async () => {
    const backend = new ScriptedBackend(() => []);
    // Unique names keep candidate generation cheap; the blank values exercise
    // the empty-cell guard and the numeric column the non-string text path.
    const corpus = Array.from({ length: 2000 }, (_, i) => ({
      name: i % 7 === 0 ? '' : `person-${i}`,
      num: i,
    }));
    const derived: PipelineConfig = { ...multiLevel, blocking: {} };
    const result = await runSqlPipeline(corpus, derived, backend);
    expect(result.stats.inputRows).toBe(2000);
    // Passes are derived per comparison column with the lowercase transform.
    expect(backend.queries[0]).toContain(
      'LOWER(CAST(l."name" AS VARCHAR))=LOWER(CAST(r."name" AS VARCHAR))',
    );
    expect(backend.queries[0]).toContain(
      'LOWER(CAST(l."num" AS VARCHAR))=LOWER(CAST(r."num" AS VARCHAR))',
    );
  });
});

describe('runSqlLinkage — degenerate rendering', () => {
  it('tolerates an empty left pool', async () => {
    const backend = new ScriptedBackend();
    const result = await runSqlLinkage([], [{ name: 'a' }], config, backend);
    expect(result.stats.inputRows).toBe(1);
    expect(backend.execs[0]).toContain('l."__bk_0"=r."__bk_0"');
  });

  it('derives a lowercase pass per comparison field when none are declared', async () => {
    const backend = new ScriptedBackend();
    const noPasses: PipelineConfig = { ...config, blocking: {} };
    await runSqlLinkage([{ name: 'MiXeD' }], [{ name: 'mixed' }], noPasses, backend);
    expect(backend.tables[0]!.records[0]!.__bk_0).toBe('mixed');
    expect(backend.execs[0]).toContain('l."__bk_0"=r."__bk_0"');
  });

  it('keeps the raw value when a pass declares no transforms', async () => {
    const plain = new ScriptedBackend();
    const noTransform: PipelineConfig = {
      blocking: { passes: [{ fields: ['name'], transforms: [] }] },
      comparisons: config.comparisons,
      matchThreshold: 0.5,
    };
    await runSqlLinkage([{ name: 'MiXeD' }], [{ name: 'MiXeD' }], noTransform, plain);
    expect(plain.tables[0]!.records[0]!.__bk_0).toBe('MiXeD');
  });

  it('renders exact, null and threshold-less levels on the scoring CTAS', async () => {
    const backend = new ScriptedBackend();
    Object.defineProperty(backend, 'rowCount', {
      value: () => Promise.resolve(1),
    });
    const mixed: PipelineConfig = {
      blocking: { passes: [{ fields: ['name'], transforms: [] }] },
      comparisons: [
        { field: 'name', scorerName: 'exact', levels: [{ label: 'exact', threshold: 1 }] },
        {
          field: 'city',
          scorerName: 'jaro_winkler',
          levels: [
            { label: 'missing', threshold: 0.9, isNull: true },
            { label: 'loose', threshold: 0.65 },
          ],
        },
      ],
      matchThreshold: 0.5,
    };
    await runSqlLinkage([{ name: 'a', city: 'x' }], [{ name: 'a', city: 'x' }], mixed, backend);
    const scoring = backend.execs.find((s) => s.includes('match_weight')) ?? '';
    expect(scoring).toContain('l."name"=r."name"');
    expect(scoring).toContain('IS NULL OR r."city" IS NULL');
    expect(scoring).toContain('>=0.65');
  });

  it('defaults comparison levels when a comparison declares none', async () => {
    const backend = new ScriptedBackend();
    Object.defineProperty(backend, 'rowCount', {
      value: () => Promise.resolve(1),
    });
    const noLevels: PipelineConfig = {
      ...config,
      comparisons: [{ field: 'name', scorerName: 'jaro_winkler', levels: [] }],
    };
    await runSqlLinkage([{ name: 'a' }], [{ name: 'a' }], noLevels, backend);
    expect(backend.execs.find((s) => s.includes('match_weight'))).toContain('>=0.7');
  });
});

describe('runSqlPipeline — cleanup', () => {
  it('ignores a drop failure for a table that never existed', async () => {
    const backend = new ScriptedBackend(() => []);
    Object.defineProperty(backend, 'dropTempTable', {
      value: () => Promise.reject(new Error('table does not exist')),
    });
    const result = await runSqlPipeline([{ name: 'a' }], config, backend);
    expect(result.pairs).toStrictEqual([]);
  });
});
