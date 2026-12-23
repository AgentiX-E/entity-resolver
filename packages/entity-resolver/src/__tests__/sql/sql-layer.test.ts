/**
 * Tests for the SQL pushdown layer: blocking, comparison generation, UDF
 * patching, and SQL-backed EM.
 *
 * The backend is a deterministic in-memory {@link ISqlBackend} that records
 * every statement and answers queries from a script. That keeps the suite
 * hermetic (no native module, no I/O) while still exercising the real SQL
 * builders, row mapping, cleanup and error paths.
 */
import { describe, it, expect } from 'vitest';
import type { ISqlBackend, SqlRow, TempTableConfig } from '../../interfaces/ISqlBackend.js';
import { sqlBlocking } from '../../blocking/sql-blocking.js';
import {
  buildComparisonQuery,
  parseComparisonRows,
  patchUdfVectors,
  requiresUdf,
  isSqlNative,
  SQL_UDF_SCORERS,
  type ScorerFn,
} from '../../matching/sql-comparison.js';
import { sqlEstimateParameters } from '../../fellegi-sunter/sql-em.js';
import type { ComparisonSpec, ComparisonVector } from '../../matching/comparison.js';
import { ConvergenceError } from '../../errors/hierarchy.js';

/** Records every statement and answers queries from a queue of canned rows. */
class FakeSqlBackend implements ISqlBackend {
  readonly executed: string[] = [];
  readonly queries: string[] = [];
  readonly created: { name: string; rows: number }[] = [];
  readonly dropped: string[] = [];
  readonly rowCounts = new Map<string, number>();
  readonly answer: (sql: string) => SqlRow[];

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
    this.created.push({ name: config.name, rows: records.length });
    return Promise.resolve();
  }

  streamToTable(
    source: AsyncIterable<Record<string, unknown>>,
    config: TempTableConfig,
    batchSize = 1000,
  ): Promise<void> {
    const rows: Record<string, unknown>[] = [];
    void (async (): Promise<void> => {
      for await (const row of source) {
        rows.push(row);
        if (rows.length % batchSize === 0) await Promise.resolve();
      }
    })();
    this.created.push({ name: config.name, rows: rows.length });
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
    this.executed.push(sql);
    return Promise.resolve();
  }

  close(): Promise<void> {
    return Promise.resolve();
  }
}

const NAME_SPEC: ComparisonSpec = {
  field: 'name',
  scorerName: 'jaro_winkler',
  levels: [
    { label: 'exact_match', threshold: 0.95 },
    { label: 'close_match', threshold: 0.8 },
  ],
};

const EXACT_SPEC: ComparisonSpec = {
  field: 'city',
  scorerName: 'exact',
  levels: [{ label: 'exact_match', threshold: 0.9, isExact: true }],
};

const NO_LEVEL_SPEC: ComparisonSpec = { field: 'zip', scorerName: 'levenshtein', levels: [] };

describe('buildComparisonQuery', () => {
  it('returns a bare projection when there are no comparisons', () => {
    const sql = buildComparisonQuery({ comparisons: [] });
    expect(sql).toBe('SELECT left_id, right_id FROM __er_candidates');
  });

  it('honours custom table names', () => {
    const sql = buildComparisonQuery({
      comparisons: [],
      candidatesTable: 'pairs',
      recordsTable: 'rows',
    });
    expect(sql).toContain('FROM pairs');
  });

  it('emits one score and level column per comparison', () => {
    const sql = buildComparisonQuery({ comparisons: [NAME_SPEC, EXACT_SPEC] });
    expect(sql).toContain('as "name__score"');
    expect(sql).toContain('as "name__level"');
    expect(sql).toContain('as "city__score"');
    expect(sql).toContain("WHEN (-1.0) >= 0.95 THEN 'exact_match'");
    expect(sql).toContain('WHEN (');
    expect(sql).toContain('INNER JOIN __er_records r');
  });

  it('marks a comparison without levels as not_match', () => {
    const sql = buildComparisonQuery({ comparisons: [NO_LEVEL_SPEC] });
    expect(sql).toContain('\'not_match\' as "zip__level"');
  });

  it.each([
    ['numericDiff', 'TRY_CAST'],
    ['numeric_diff', 'TRY_CAST'],
    ['dateDiff', 'DATEDIFF'],
    ['date_diff', 'DATEDIFF'],
    ['booleanMatch', 'CASE WHEN COALESCE'],
    ['boolean_match', 'CASE WHEN COALESCE'],
  ])('renders %s with its own SQL form', (scorerName, marker) => {
    const sql = buildComparisonQuery({
      comparisons: [{ field: 'f', scorerName, levels: [{ label: 'm', threshold: 0.5 }] }],
    });
    expect(sql).toContain(marker);
  });

  it.each(['token_sort', 'token_set', 'jaccard', 'overlap', 'ensemble', 'soundex'])(
    'defers %s to the registry instead of approximating it',
    (scorerName) => {
      const sql = buildComparisonQuery({
        comparisons: [{ field: 'f', scorerName, levels: [{ label: 'm', threshold: 0.5 }] }],
      });
      // A sentinel, so the row cannot be read as evidence if the caller forgets
      // to patch it, and no expression that would answer a different question.
      expect(sql).toContain('WHEN (-1.0) >= 0.5');
      expect(sql).not.toContain('GREATEST(LENGTH');
    },
  );

  it('refuses a scorer the registry does not implement', () => {
    expect(() =>
      buildComparisonQuery({
        comparisons: [{ field: 'f', scorerName: 'made_up_scorer', levels: [] }],
      }),
    ).toThrow(/Unknown scorer: "made_up_scorer"/);
  });

  it('renders missing values before threshold branches, not as not_match', () => {
    const sql = buildComparisonQuery({ comparisons: [NAME_SPEC] });
    const nullBranch = sql.indexOf('WHEN (l."name" IS NULL');
    const firstScore = sql.indexOf('WHEN (-1.0) >= 0.95');
    expect(nullBranch).toBeGreaterThan(-1);
    expect(nullBranch).toBeLessThan(firstScore);
    expect(sql).toContain("THEN 'missing'");
    // Blank strings are absence too, not an empty match.
    expect(sql).toContain(`trim(CAST(l."name" AS VARCHAR)) = ''`);
  });

  it('honours an explicit isNull level and isExact equality in the CASE', () => {
    const spec: ComparisonSpec = {
      field: 'email',
      scorerName: 'jaro_winkler',
      levels: [
        { label: 'absent', isNull: true, threshold: 0 },
        { label: 'same', isExact: true },
        { label: 'close', threshold: 0.8 },
      ],
    };
    const sql = buildComparisonQuery({ comparisons: [spec] });
    expect(sql).toContain("THEN 'absent'");
    expect(sql).toContain(`WHEN (l."email" = r."email") THEN 'same'`);
    // The explicit isNull level is not also tested as a similarity threshold.
    expect(sql).not.toContain(">= 0 THEN 'absent'");
  });

  it('resolves the camelCase spellings this builder has always accepted', () => {
    // `tokenSort` is the same measure as `token_sort`; before it resolved, the
    // builder scored it as a length ratio, and the E2E suite called it by this
    // name. Resolving keeps that caller correct instead of failing it.
    const sql = buildComparisonQuery({
      comparisons: [{ field: 'f', scorerName: 'tokenSort', levels: [] }],
    });
    expect(sql).toContain('-1.0');
    expect(requiresUdf('tokenSort')).toBe(true);
  });
});

describe('scorer classification', () => {
  it('marks the string scorers as UDF-only', () => {
    for (const name of SQL_UDF_SCORERS) {
      expect(requiresUdf(name)).toBe(true);
      expect(isSqlNative(name)).toBe(false);
    }
  });

  it('marks the pushdown scorers as SQL native', () => {
    for (const name of ['exact', 'booleanMatch', 'boolean_match', 'numericDiff', 'dateDiff']) {
      expect(isSqlNative(name)).toBe(true);
      expect(requiresUdf(name)).toBe(false);
    }
  });

  it('marks every other registry scorer as needing a JavaScript score', () => {
    // The set used to be the five string scorers, which left token_sort, jaccard
    // and overlap rendering a length ratio and the rest rendering equality.
    for (const name of ['token_sort', 'token_set', 'jaccard', 'overlap', 'ensemble', 'lcs']) {
      expect(requiresUdf(name)).toBe(true);
      expect(isSqlNative(name)).toBe(false);
    }
  });

  it('treats an unknown scorer as neither', () => {
    expect(requiresUdf('nope')).toBe(false);
    expect(isSqlNative('nope')).toBe(false);
  });
});

describe('parseComparisonRows', () => {
  it('maps score and level columns into comparison vectors', () => {
    const rows: SqlRow[] = [
      { name__score: 0.91, name__level: 'close_match', city__score: 1, city__level: 'exact_match' },
    ];
    const vectors = parseComparisonRows(rows, [NAME_SPEC, EXACT_SPEC]);
    expect(vectors).toHaveLength(1);
    expect(vectors[0]).toStrictEqual([
      { field: 'name', level: 'close_match', score: 0.91, scorer: 'jaro_winkler' },
      { field: 'city', level: 'exact_match', score: 1, scorer: 'exact' },
    ]);
  });

  it('falls back to not_match and 0 for missing or invalid cells', () => {
    const vectors = parseComparisonRows([{ name__score: Number.NaN }], [NAME_SPEC]);
    expect(vectors[0]![0]).toMatchObject({ level: 'not_match', score: 0 });
  });
});

describe('patchUdfVectors', () => {
  const records = [
    { __row_id__: 0, name: 'ann lee' },
    { __row_id__: 1, name: 'anne li' },
  ];
  const candidates = [{ leftId: 0, rightId: 1 }];

  function vectors(): ComparisonVector[][] {
    return [
      [
        { field: 'name', level: 'not_match', score: -1, scorer: 'jaro_winkler' },
        { field: 'city', level: 'exact_match', score: 1, scorer: 'exact' },
      ],
    ];
  }

  it('rewrites a UDF score and derives its level', () => {
    const rows = vectors();
    const scorers = new Map<string, ScorerFn>([['jaro_winkler', () => 0.9]]);
    patchUdfVectors(rows, candidates, [NAME_SPEC, EXACT_SPEC], records, scorers);
    expect(rows[0]![0]).toStrictEqual({
      field: 'name',
      level: 'close_match',
      score: 0.9,
      scorer: 'jaro_winkler',
    });
    // Native SQL scorers are untouched.
    expect(rows[0]![1]).toMatchObject({ score: 1 });
  });

  it('labels a perfect UDF score with the top level', () => {
    const rows = vectors();
    patchUdfVectors(
      rows,
      candidates,
      [NAME_SPEC, EXACT_SPEC],
      records,
      new Map<string, ScorerFn>([['jaro_winkler', () => 1]]),
    );
    expect(rows[0]![0]!.level).toBe('exact_match');
  });

  it('labels a low UDF score as not_match', () => {
    const rows = vectors();
    patchUdfVectors(
      rows,
      candidates,
      [NAME_SPEC, EXACT_SPEC],
      records,
      new Map<string, ScorerFn>([['jaro_winkler', () => 0.1]]),
    );
    expect(rows[0]![0]!.level).toBe('not_match');
  });

  it('marks a missing UDF field as missing and skips the scorer', () => {
    const rows = vectors();
    let calls = 0;
    patchUdfVectors(
      rows,
      candidates,
      [NAME_SPEC, EXACT_SPEC],
      [
        { __row_id__: 0, name: '   ' },
        { __row_id__: 1, name: 'ann lee' },
      ],
      new Map<string, ScorerFn>([
        [
          'jaro_winkler',
          () => {
            calls++;
            return 0.9;
          },
        ],
      ]),
    );
    expect(calls).toBe(0);
    expect(rows[0]![0]).toStrictEqual({
      field: 'name',
      level: 'missing',
      score: 0,
      scorer: 'jaro_winkler',
    });
  });

  it('is a no-op when no scorer is supplied', () => {
    const rows = vectors();
    patchUdfVectors(rows, candidates, [NAME_SPEC], records, new Map());
    expect(rows[0]![0]!.score).toBe(-1);
  });

  it('is a no-op when every comparison is SQL native', () => {
    const rows = vectors();
    patchUdfVectors(rows, candidates, [EXACT_SPEC], records, new Map());
    expect(rows[0]![1]!.score).toBe(1);
  });
});

describe('sqlBlocking', () => {
  it('returns an empty result without touching the backend for empty input', async () => {
    const backend = new FakeSqlBackend();
    const result = await sqlBlocking([], backend, { rules: ['l.a = r.a'] });
    expect(result).toStrictEqual({
      pairs: [],
      totalRecords: 0,
      reductionRatio: 1,
      blockCount: 0,
    });
    expect(backend.created).toHaveLength(0);
  });

  it('returns an empty result when no rule is configured', async () => {
    const backend = new FakeSqlBackend();
    const result = await sqlBlocking([{ a: 1 }], backend, { rules: [] });
    expect(result.pairs).toHaveLength(0);
    expect(backend.created).toHaveLength(0);
  });

  it('joins candidate rows and drops the temp table', async () => {
    const backend = new FakeSqlBackend(() => [
      { left_id: 0, right_id: 1 },
      { left_id: 2, right_id: 3 },
    ]);
    const result = await sqlBlocking([{ a: 1 }, { a: 1 }, { a: 2 }, { a: 2 }], backend, {
      rules: ['l.a = r.a'],
    });
    expect(result.pairs).toStrictEqual([
      { leftId: 0, rightId: 1 },
      { leftId: 2, rightId: 3 },
    ]);
    expect(result.blockCount).toBe(2);
    expect(backend.dropped).toStrictEqual(['__er_records']);
    expect(backend.queries[0]).toContain('l.__row_id__ < r.__row_id__');
  });

  it('unions multiple rules and keeps self-pairs when dedupe is off', async () => {
    const backend = new FakeSqlBackend(() => [{ left_id: 1, right_id: 1 }]);
    await sqlBlocking([{ a: 1 }], backend, {
      rules: ['l.a = r.a', 'l.a = r.a OR 1=1'],
      deduplicate: false,
      maxPairs: 10,
    });
    expect(backend.queries[0]).toContain(' UNION ');
    expect(backend.queries[0]).toContain('l.__row_id__ != r.__row_id__');
    expect(backend.queries[0]).toContain('LIMIT 10');
  });

  it('drops the table even when the query fails', async () => {
    const backend = new FakeSqlBackend(() => {
      throw new Error('boom');
    });
    await expect(sqlBlocking([{ a: 1 }], backend, { rules: ['l.a = r.a'] })).rejects.toThrow(
      'boom',
    );
    expect(backend.dropped).toStrictEqual(['__er_records']);
  });
});

describe('sqlEstimateParameters', () => {
  const vectors: ComparisonVector[][] = Array.from({ length: 40 }, (_, i) => [
    {
      field: 'name',
      level: i % 2 === 0 ? 'exact_match' : 'not_match',
      score: i % 2 === 0 ? 1 : 0,
      scorer: 'jaro_winkler',
    },
  ]);

  it('rejects an empty pair set', async () => {
    const backend = new FakeSqlBackend();
    await expect(sqlEstimateParameters(backend, [])).rejects.toBeInstanceOf(ConvergenceError);
  });

  it('rejects a set of pairs that carries no field observation at all', async () => {
    // The insert loop must survive an empty batch (every pair empty), and the
    // estimator must not be asked to fit a model to no evidence.
    const backend = new FakeSqlBackend();
    await expect(sqlEstimateParameters(backend, [[], []])).rejects.toBeInstanceOf(ConvergenceError);
  });

  it('bulk-loads vectors, runs EM and cleans up', async () => {
    const backend = new FakeSqlBackend();
    const result = await sqlEstimateParameters(backend, vectors, { maxIterations: 5 });
    expect(result.iterations).toBeGreaterThan(0);
    expect(result.logLikelihoodHistory.length).toBeGreaterThan(0);
    expect(backend.executed.some((sql) => sql.startsWith('CREATE TEMP TABLE'))).toBe(true);
    expect(backend.executed.some((sql) => sql.startsWith('INSERT INTO'))).toBe(true);
    expect(backend.executed.at(-1)).toBe('DROP TABLE IF EXISTS __er_comparison_vectors');
  });

  it('forwards declared level ordering to the estimator', async () => {
    const custom: ComparisonVector[][] = [
      ...Array.from({ length: 40 }, () => [
        { field: 'amount', level: 'very_close', score: 1, scorer: 'numeric_diff' },
      ]),
      ...Array.from({ length: 30 }, () => [
        { field: 'amount', level: 'close', score: 0.8, scorer: 'numeric_diff' },
      ]),
      ...Array.from({ length: 20 }, () => [
        { field: 'amount', level: 'same_order', score: 0.6, scorer: 'numeric_diff' },
      ]),
      ...Array.from({ length: 10 }, () => [
        { field: 'amount', level: 'not_match', score: 0, scorer: 'numeric_diff' },
      ]),
    ];
    const levelRanks = new Map([
      ['amount:very_close', 0],
      ['amount:close', 1],
      ['amount:same_order', 2],
      ['amount:not_match', 3],
      ['amount:missing', 4],
    ]);
    const ordered = await sqlEstimateParameters(new FakeSqlBackend(), custom, {
      levelRanks,
      maxIterations: 20,
    });
    const m = (level: string): number =>
      ordered.parameters.mProbabilities.get(`amount:${level}`) ?? Number.NaN;
    expect(m('very_close')).toBeGreaterThan(m('close'));
    expect(m('close')).toBeGreaterThan(m('same_order'));
    expect(m('same_order')).toBeGreaterThan(m('not_match'));
  });

  it('honours a custom table name and quotes single quotes in field values', async () => {
    const backend = new FakeSqlBackend();
    const quoted: ComparisonVector[][] = [
      [{ field: "o'brien", level: 'not_match', score: 0, scorer: 'exact' }],
    ];
    await sqlEstimateParameters(backend, quoted, { tableName: 'custom_vectors' });
    expect(backend.executed.some((sql) => sql.includes("o''brien"))).toBe(true);
    expect(backend.executed.at(-1)).toBe('DROP TABLE IF EXISTS custom_vectors');
  });

  it('refuses idf_cosine, which needs statistics this layer does not have', () => {
    // The pipeline builds per-record token vectors for it. Scoring exact
    // equality here instead would silently change what the comparison means.
    expect(() =>
      buildComparisonQuery({
        comparisons: [
          {
            field: 'name',
            scorerName: 'idf_cosine',
            levels: [{ label: 'match', threshold: 0.7 }],
          },
        ],
      }),
    ).toThrow(/corpus statistics/);
  });

  it('refuses embedding_cosine, which needs embeddings this layer does not have', () => {
    expect(() =>
      buildComparisonQuery({
        comparisons: [
          {
            field: 'name',
            scorerName: 'embedding_cosine',
            levels: [{ label: 'match', threshold: 0.7 }],
          },
        ],
      }),
    ).toThrow(/needs embeddings: use runSqlLinkage\/runSqlPipeline/);
  });
});
