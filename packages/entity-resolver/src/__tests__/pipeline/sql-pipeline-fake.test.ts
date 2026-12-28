/**
 * Tests for the SQL pushdown pipeline (`runSqlPipeline`, `runSqlLinkage`).
 *
 * The engine boundary is stubbed with an in-memory {@link ISqlBackend} that
 * records every statement and answers queries from a script. The assertions
 * target what the pipeline itself owns: the key table it streams, the blocking
 * predicate per lineage, the comparison CASE it emits, the scoring expression,
 * the samples it trains on, and guaranteed cleanup.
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
  readonly streamColumns: (readonly string[] | undefined)[] = [];
  readonly functions: string[] = [];
  /** Count reported for every `__er_b_*` (blocked) table. */
  blockedCount = 1;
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

  async streamToTable(
    source: AsyncIterable<Record<string, unknown>>,
    config: TempTableConfig,
  ): Promise<void> {
    const drained: Record<string, unknown>[] = [];
    for await (const row of source) drained.push(row);
    this.created.push(`${config.name}:${drained.length}`);
    this.tables.push({ name: config.name, records: drained });
    this.streamColumns.push(config.columns);
  }

  rowCount(tableName: string): Promise<number> {
    return Promise.resolve(tableName.startsWith('__er_b_') ? this.blockedCount : 0);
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

  /** Rows streamed into the key table. */
  keyRows(): Record<string, unknown>[] {
    const table = this.tables.find((t) => t.name.startsWith('__er_k_'));
    return [...(table?.records ?? [])];
  }

  /** The statement that creates the candidate-pair table. */
  blockedSql(): string {
    return this.execs.find((sql) => sql.includes('CREATE TABLE __er_b_')) ?? '';
  }

  /** The statement that creates the comparison-level table. */
  levelSql(): string {
    return this.execs.find((sql) => sql.includes('CREATE TABLE __er_lv_')) ?? '';
  }

  /** The query that scores the level table. */
  scoreSql(): string {
    return this.queries.find((sql) => sql.includes('AS match_weight')) ?? '';
  }

  /** The query that samples levels for EM. */
  sampleSql(): string {
    return this.queries.find((sql) => sql.includes('ORDER BY hash(')) ?? '';
  }

  /** The query that draws chance pairs without blocking, for u. */
  randomSql(): string {
    return this.queries.find((sql) => sql.includes('__lid')) ?? '';
  }
}

const config: PipelineConfig = {
  blocking: { passes: [{ fields: ['name'], transforms: ['lowercase'] }] },
  comparisons: [
    {
      field: 'name',
      scorerName: 'jaro_winkler',
      levels: [
        { label: 'strong_match', threshold: 0.9 },
        { label: 'weak_match', threshold: 0.6 },
      ],
    },
  ],
  matchThreshold: 0.5,
};

const records = [
  { name: 'alice smith', city: 'oslo' },
  { name: 'alice smyth', city: 'oslo' },
  { name: 'bob jones', city: 'lund' },
];

/** Backend reporting one candidate pair, one level row and one scored pair. */
function withCandidates(rows: SqlRow[] = [{ left_id: 0, right_id: 1, match_weight: 1.5 }]) {
  return new ScriptedBackend((sql) => {
    if (sql.includes('AS match_weight')) return rows;
    if (sql.includes('_level')) return [{ name_level: 0 }];
    return [];
  });
}

describe('runSqlPipeline — key table', () => {
  it('streams one key row per record per pass, tagged with the pass and side', async () => {
    const backend = withCandidates();
    await runSqlPipeline(records, config, backend);

    expect(backend.keyRows()).toEqual([
      { __row_id: 0, __pass: 0, __key: 'alice smith', __side: 0 },
      { __row_id: 1, __pass: 0, __key: 'alice smyth', __side: 0 },
      { __row_id: 2, __pass: 0, __key: 'bob jones', __side: 0 },
    ]);
  });

  it('emits one key per token for a token pass, namespaced by field', async () => {
    const backend = withCandidates();
    await runSqlPipeline(
      [{ name: 'Sony DVD Player' }],
      {
        ...config,
        blocking: {
          passes: [{ fields: ['name'], transforms: ['lowercase'], strategy: 'token' }],
        },
      },
      backend,
    );

    expect(backend.keyRows().map((r) => r.__key)).toEqual(['name:sony', 'name:dvd', 'name:player']);
  });

  it('drops a token that most of the corpus carries', async () => {
    const backend = withCandidates();
    const many = Array.from({ length: 200 }, (_, i) => ({ name: `common widget ${i}` }));
    await runSqlPipeline(
      many,
      {
        ...config,
        blocking: {
          // A ceiling of two records makes "common" and "widget" stop words.
          passes: [
            {
              fields: ['name'],
              transforms: ['lowercase'],
              strategy: 'token',
              maxTokenFrequency: 2,
            },
          ],
        },
      },
      backend,
    );

    const keys = backend.keyRows().map((r) => String(r.__key));
    expect(keys.some((k) => k.includes('common'))).toBe(false);
    // Multi-digit suffixes still identify a record; single characters are
    // dropped by the length floor.
    expect(keys).toContain('name:199');
  });

  it('skips an empty blocking key instead of emitting a blank block', async () => {
    const backend = withCandidates();
    await runSqlPipeline([{ name: '' }, { name: 'ann lee' }], config, backend);
    expect(backend.keyRows().map((r) => r.__key)).toEqual(['ann lee']);
  });

  it('declares the key-table columns so an empty key stream still creates a table', async () => {
    // A single-character value produces no token above the length floor. With
    // no declared columns, a streaming backend would create no table at all
    // and the next statement would fail with "table does not exist".
    const backend = withCandidates();
    await runSqlPipeline(
      [{ name: 'a' }],
      {
        ...config,
        blocking: {
          passes: [{ fields: ['name'], transforms: ['lowercase'], strategy: 'token' }],
        },
      },
      backend,
    );
    expect(backend.streamColumns[0]).toEqual(['__row_id', '__pass', '__key', '__side']);
  });

  it('derives a lowercase pass per comparison field when none is configured', async () => {
    const backend = withCandidates();
    await runSqlPipeline(records, { ...config, blocking: {} }, backend);

    expect(backend.keyRows().map((r) => r.__key)).toEqual([
      'alice smith',
      'alice smyth',
      'bob jones',
    ]);
    expect(new Set(backend.keyRows().map((r) => r.__pass))).toEqual(new Set([0]));
  });
});

describe('runSqlPipeline — blocking and comparison SQL', () => {
  it('keeps only the lower-id side of a dedupe pair', async () => {
    const backend = withCandidates();
    await runSqlPipeline(records, config, backend);
    expect(backend.blockedSql()).toContain('l.k_row < r.k_row');
    expect(backend.blockedSql()).toContain('l.k_side = 0 AND r.k_side = 0');
  });

  it('casts the streamed key columns back to numeric types', async () => {
    // `streamToTable` types every column as VARCHAR; comparing row ids as text
    // puts "10" before "9".
    const backend = withCandidates();
    await runSqlPipeline(records, config, backend);
    expect(backend.blockedSql()).toContain('CAST(__row_id AS BIGINT)');
  });

  it('rejects a topk rerank pass without an embedding provider', async () => {
    const backend = withCandidates();
    await expect(
      runSqlPipeline(
        records,
        {
          ...config,
          blocking: {
            passes: [
              {
                fields: ['name'],
                transforms: ['lowercase'],
                strategy: 'topk',
                topK: 5,
                rerank: { textFields: ['name'], pool: 10 },
              },
            ],
          },
        },
        backend,
      ),
    ).rejects.toThrow(/no embedding provider/i);
  });

  it('joins both pools of a linkage without an id offset', async () => {
    const backend = withCandidates();
    await runSqlLinkage([records[0]!], [records[1]!], config, backend);
    expect(backend.blockedSql()).toContain('l.k_side = 0 AND r.k_side = 1');
  });

  it('emits the level CASE strongest-first, so a strong match cannot read as weak', async () => {
    const backend = withCandidates();
    await runSqlPipeline(records, config, backend);
    const sql = backend.levelSql();
    // Declaration order is strong (0) then weak (1); the first satisfying
    // branch wins, so the strong branch must come first.
    expect(sql.indexOf('THEN 0')).toBeLessThan(sql.indexOf('THEN 1'));
  });

  it('tests absence before similarity and classifies it as the missing sentinel', async () => {
    const backend = withCandidates();
    await runSqlPipeline(records, config, backend);
    const sql = backend.levelSql();
    expect(sql).toContain('CASE WHEN "__null_0" THEN -2');
    expect(sql.indexOf('WHEN "__null_0"')).toBeLessThan(sql.indexOf('WHEN "__sim_0"'));
    expect(sql).toContain(`trim(CAST(l."name" AS VARCHAR)) = ''`);
    // The chance-agreement sample uses the same CASE, so u sees absence too.
    expect(backend.randomSql()).toContain('CASE WHEN "__null_0" THEN -2');
  });

  it('lets an explicit isNull level claim absence ahead of a score threshold', async () => {
    const backend = withCandidates();
    await runSqlPipeline(
      records,
      {
        ...config,
        comparisons: [
          {
            field: 'name',
            scorerName: 'jaro_winkler',
            levels: [
              { label: 'absent', isNull: true, threshold: 0 },
              { label: 'strong_match', threshold: 0.9 },
            ],
          },
        ],
      },
      backend,
    );
    expect(backend.levelSql()).toContain('CASE WHEN "__null_0" THEN 0');
  });

  it('gives the missing outcome a neutral weight in the uniform fallback', async () => {
    const backend = withCandidates();
    await runSqlPipeline(records, config, backend);
    const score = backend.scoreSql();
    expect(score).toContain('WHEN -2 THEN 0.000000');
  });

  it('does not render a sentinel weight when the spec has its own isNull level', async () => {
    const backend = withCandidates();
    await runSqlPipeline(
      records,
      {
        ...config,
        comparisons: [
          {
            field: 'name',
            scorerName: 'jaro_winkler',
            levels: [
              { label: 'absent', isNull: true, threshold: 0 },
              { label: 'strong_match', threshold: 0.9 },
            ],
          },
        ],
      },
      backend,
    );
    expect(backend.scoreSql()).not.toContain('WHEN -2');
  });

  it('renders an exact comparison as SQL equality', async () => {
    const backend = withCandidates();
    await runSqlPipeline(
      records,
      {
        ...config,
        comparisons: [
          {
            field: 'name',
            scorerName: 'exact',
            levels: [{ label: 'match', threshold: 1, isExact: true }],
          },
        ],
      },
      backend,
    );
    // Equality is materialised once as an evidence column; the level CASE reads
    // that column instead of re-evaluating the predicate per level.
    expect(backend.levelSql()).toContain('l."name" = r."name" AS "__eq_0"');
  });

  it('renders a token scorer as a token-set expression, not a function name', async () => {
    const backend = withCandidates();
    await runSqlPipeline(
      records,
      {
        ...config,
        comparisons: [
          { field: 'name', scorerName: 'token_set', levels: [{ label: 'match', threshold: 0.7 }] },
        ],
      },
      backend,
    );
    expect(backend.levelSql()).toContain('list_intersect');
  });

  it('normalises an edit distance into a similarity', async () => {
    const backend = withCandidates();
    await runSqlPipeline(
      records,
      {
        ...config,
        comparisons: [
          {
            field: 'name',
            scorerName: 'levenshtein',
            levels: [{ label: 'match', threshold: 0.7 }],
          },
        ],
      },
      backend,
    );
    // Comparing a raw distance against a similarity threshold inverts the test.
    expect(backend.levelSql()).toContain('1.0 - levenshtein');
  });

  it('registers the macro family the ensemble scorer needs', async () => {
    const backend = withCandidates();
    await runSqlPipeline(
      records,
      {
        ...config,
        comparisons: [
          { field: 'name', scorerName: 'ensemble', levels: [{ label: 'match', threshold: 0.7 }] },
        ],
      },
      backend,
    );
    expect(backend.functions).toContain('ensemble_similarity');
  });

  it('does not register macros when no comparison needs them', async () => {
    const backend = withCandidates();
    await runSqlPipeline(records, config, backend);
    expect(backend.functions).toEqual([]);
  });

  it('rejects a scorer with no faithful SQL form', async () => {
    const backend = withCandidates();
    await expect(
      runSqlPipeline(
        records,
        {
          ...config,
          comparisons: [
            { field: 'name', scorerName: 'dice', levels: [{ label: 'match', threshold: 0.7 }] },
          ],
        },
        backend,
      ),
    ).rejects.toThrow(/character n-gram/);
  });
});

describe('runSqlPipeline — training and scoring', () => {
  it('samples levels deterministically rather than taking the first blocks', async () => {
    const backend = withCandidates();
    await runSqlPipeline(records, config, backend);
    const sample = backend.sampleSql();
    expect(sample).toContain('ORDER BY hash(');
    expect(sample).toContain('LIMIT');
  });

  it('draws unblocked pairs so u is measured outside the candidate set', async () => {
    const backend = withCandidates();
    await runSqlPipeline(records, config, backend);
    const random = backend.randomSql();
    expect(random).toContain('__er_cs_');
    expect(random).toContain('ch.__lid');
    expect(random).toContain('ch.__rid');
  });

  it('writes the same chance pairs the in-memory estimator draws', async () => {
    const backend = withCandidates();
    await runSqlPipeline(records, config, backend);
    const sample = backend.tables.find((t) => t.name.startsWith('__er_cs_'))?.records ?? [];
    // Three records: the full six-pair product, identical to the in-memory
    // estimator's draw (a 3x3 cross would have included the self-pairs).
    expect(sample.map((r) => [r.__lid, r.__rid])).toStrictEqual([
      [0, 1],
      [0, 2],
      [1, 0],
      [1, 2],
      [2, 0],
      [2, 1],
    ]);
  });

  it('excludes a record from pairing with itself in dedupe', async () => {
    const backend = withCandidates();
    await runSqlPipeline(records, config, backend);
    const sample = backend.tables.find((t) => t.name.startsWith('__er_cs_'))?.records ?? [];
    expect(sample.length).toBeGreaterThan(0);
    for (const row of sample) expect(row.__lid).not.toBe(row.__rid);
  });

  it('scores the level table with a prior plus per-field evidence', async () => {
    const backend = withCandidates();
    await runSqlPipeline(records, config, backend);
    const sql = backend.scoreSql();
    expect(sql).toContain('FROM __er_lv_');
    expect(sql).toContain('+ (COALESCE');
    expect(sql).toContain('COALESCE(CASE name_level');
  });

  it('reports a match weight as a probability', async () => {
    const backend = withCandidates([{ left_id: 0, right_id: 1, match_weight: 0 }]);
    const result = await runSqlPipeline(records, config, backend);
    // Weight 0 is even odds.
    expect(result.pairs[0]!.score).toBeCloseTo(0.5, 6);
    expect(result.pairs[0]!.probability).toBeCloseTo(0.5, 6);
    expect(result.pairs[0]!.weight).toBeCloseTo(0, 6);
  });

  it('keeps the weight above the point where the probability saturates', async () => {
    // Both weights clamp to the same probability, but only the weight can tell
    // them apart — that is what a threshold search ranks on.
    const backend = withCandidates([
      { left_id: 0, right_id: 1, match_weight: 60 },
      { left_id: 0, right_id: 2, match_weight: 200 },
    ]);
    const result = await runSqlPipeline(records, config, backend);
    expect(result.pairs.map((p) => p.weight)).toEqual([60, 200]);
    for (const pair of result.pairs) expect(pair.probability).toBeCloseTo(1 - 2 ** -20, 9);
  });

  it('maps a non-finite weight to even odds instead of NaN', async () => {
    const backend = withCandidates([{ left_id: 0, right_id: 1, match_weight: Number.NaN }]);
    const result = await runSqlPipeline(records, config, backend);
    expect(result.pairs[0]!.score).toBeCloseTo(0.5, 6);
  });

  it('clamps a weight beyond ±20 so the probability stays finite', async () => {
    const backend = withCandidates([{ left_id: 0, right_id: 1, match_weight: 400 }]);
    const result = await runSqlPipeline(records, config, backend);
    // Weight 20 is the clamp: 1/(1+2^-20), not an overflow.
    expect(result.pairs[0]!.score).toBeCloseTo(1 - 2 ** -20, 9);
  });

  it('reports the stage timings and pair counts it measured', async () => {
    const backend = withCandidates();
    const result = await runSqlPipeline(records, config, backend);
    expect(result.stats).toEqual({ inputRows: 3, blockedPairs: 1, scoredPairs: 1 });
    expect(result.timing.blockingMs).toBeGreaterThanOrEqual(0);
    expect(result.timing.emMs).toBeGreaterThanOrEqual(0);
  });

  it('stops before comparing when blocking produces no candidate', async () => {
    const backend = withCandidates();
    backend.blockedCount = 0;
    const result = await runSqlPipeline(records, config, backend);
    expect(result.pairs).toEqual([]);
    expect(result.timing.comparisonMs).toBe(0);
    expect(backend.levelSql()).toBe('');
  });

  it('scores a corpus with no usable comparison from the prior alone', async () => {
    const backend = withCandidates([{ left_id: 0, right_id: 1, match_weight: 0 }]);
    const result = await runSqlPipeline(records, { ...config, comparisons: [] }, backend);
    expect(backend.scoreSql()).not.toContain('COALESCE');
    // With no levels there is nothing to sample, and the score is the prior.
    expect(backend.sampleSql()).toBe('');
    expect(result.pairs).toHaveLength(1);
  });
});

describe('runSqlLinkage', () => {
  it('keeps both pools in their own id space', async () => {
    const backend = withCandidates([{ left_id: 0, right_id: 2, match_weight: 0 }]);
    const result = await runSqlLinkage(
      [{ name: 'a' }, { name: 'b' }],
      [{ name: 'c' }, { name: 'd' }, { name: 'e' }],
      config,
      backend,
    );
    // The right id indexes the right pool, so 2 must survive unchanged.
    expect(result.pairs[0]!.rightId).toBe(2);
  });

  it('counts both pools as input rows', async () => {
    const backend = withCandidates();
    const result = await runSqlLinkage(
      [{ name: 'a' }],
      [{ name: 'b' }, { name: 'c' }],
      config,
      backend,
    );
    expect(result.stats.inputRows).toBe(3);
  });

  it('tolerates an empty left pool', async () => {
    const backend = withCandidates();
    backend.blockedCount = 0;
    const result = await runSqlLinkage([], [{ name: 'b' }], config, backend);
    expect(result.pairs).toEqual([]);
  });
});

describe('cleanup', () => {
  it('drops every table it created, including the input tables', async () => {
    const backend = withCandidates();
    await runSqlPipeline(records, config, backend);
    const created = backend.created.map((c) => c.split(':')[0]!);
    for (const name of created) expect(backend.dropped).toContain(name);
  });

  it('ignores a drop failure', async () => {
    const backend = withCandidates();
    backend.dropTempTable = () => Promise.reject(new Error('no such table'));
    await expect(runSqlPipeline(records, config, backend)).resolves.toBeDefined();
  });
});

describe('resolveSqlScorerFn', () => {
  it('maps a supported scorer to the function it renders', () => {
    expect(resolveSqlScorerFn('jaro_winkler')).toBe('jaro_winkler_similarity');
  });

  it('maps the pinyin scorer to its registered scalar UDF', () => {
    expect(resolveSqlScorerFn('cjk_pinyin')).toBe('cjk_pinyin');
  });

  it('maps the organisation scorer to its registered scalar UDF', () => {
    expect(resolveSqlScorerFn('cjk_org')).toBe('cjk_org');
  });

  it('maps the stroke scorer to its registered scalar UDF', () => {
    expect(resolveSqlScorerFn('cjk_stroke')).toBe('cjk_stroke');
  });

  it('maps the organization-name ensemble to its registered scalar UDF', () => {
    expect(resolveSqlScorerFn('org_ensemble')).toBe('org_ensemble');
  });

  it('rejects an unsupported scorer with the supported list', () => {
    expect(() => resolveSqlScorerFn('soundex')).toThrow(/Supported scorers/);
  });
});

describe('runSqlPipeline — comparison shapes the default config never produces', () => {
  it('treats a comparison without levels as a single exact-ish match', async () => {
    const backend = withCandidates();
    const result = await runSqlPipeline(
      records,
      {
        blocking: { passes: [{ fields: ['name'], transforms: ['lowercase'] }] },
        comparisons: [{ field: 'name', scorerName: 'jaro_winkler', levels: [] }],
        matchThreshold: 0.5,
      },
      backend,
    );
    expect(result.pairs.length).toBeGreaterThan(0);
    expect(backend.levelSql()).toContain('CASE');
  });

  it('renders a NULL level rule for comparisons that care about missing values', async () => {
    const backend = withCandidates();
    await runSqlPipeline(
      records,
      {
        blocking: { passes: [{ fields: ['name'], transforms: ['lowercase'] }] },
        comparisons: [
          {
            field: 'name',
            scorerName: 'jaro_winkler',
            levels: [
              { label: 'both_missing', isNull: true, threshold: 0 },
              { label: 'match', threshold: 0.8 },
            ],
          },
        ],
        matchThreshold: 0.5,
      },
      backend,
    );
    expect(backend.levelSql()).toContain('IS NULL');
  });

  it('maps a token_sort comparison to the backend token function', async () => {
    const backend = withCandidates();
    await runSqlPipeline(
      records,
      {
        blocking: { passes: [{ fields: ['name'], transforms: ['lowercase'] }] },
        comparisons: [
          { field: 'name', scorerName: 'token_sort', levels: [{ label: 'match', threshold: 0.8 }] },
        ],
        matchThreshold: 0.5,
      },
      backend,
    );
    expect(backend.levelSql()).toContain('token_sort_similarity');
  });

  it('falls back to the row id when no field can seed a blocking pass', async () => {
    const backend = withCandidates();
    await runSqlPipeline(
      [{ score: 1 }, { score: 2 }],
      {
        blocking: { passes: [] },
        comparisons: [{ field: 'score', scorerName: 'exact', levels: [] }],
        matchThreshold: 0.5,
      },
      backend,
    );
    expect(backend.blockedSql()).toContain('__row_id');
  });

  it('reads a level row that omits a comparison column as "no level"', async () => {
    const backend = new ScriptedBackend((sql) => {
      if (sql.includes('AS match_weight')) return [{ left_id: 0, right_id: 1, match_weight: 1 }];
      if (sql.includes('ORDER BY hash(')) return [{ other_level: 0 }];
      if (sql.includes('__lid')) return [{ other_level: 1 }];
      return [];
    });
    const result = await runSqlPipeline(records, config, backend);
    expect(result.pairs.length).toBeGreaterThan(0);
    expect(Number.isFinite(result.pairs[0]!.score)).toBe(true);
  });
});
