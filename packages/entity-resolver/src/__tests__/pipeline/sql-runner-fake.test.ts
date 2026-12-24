/**
 * Tests for the streaming SQL runner (`runPipelineFromSqlSource`).
 *
 * The backend stub answers the three query shapes the runner issues
 * (blocking, comparison, corpus reload) so the whole stage graph — blocking,
 * candidate materialisation, UDF patching, EM, TF adjustment, clustering and
 * cleanup — is exercised without a database.
 */
import { describe, it, expect } from 'vitest';
import type { ISqlBackend, SqlRow, TempTableConfig } from '../../interfaces/ISqlBackend.js';
import { runPipelineFromSqlSource } from '../../pipeline/sql-runner.js';
import type { PipelineConfig } from '../../pipeline/runner.js';

interface Route {
  readonly match: (sql: string) => boolean;
  readonly rows: SqlRow[];
}

class RoutedBackend implements ISqlBackend {
  readonly execs: string[] = [];
  readonly queries: string[] = [];
  closed = false;
  rowCountValue: number;
  private readonly routes: Route[];

  constructor(rowCountValue: number, routes: Route[]) {
    this.rowCountValue = rowCountValue;
    this.routes = routes;
  }

  query(sql: string): Promise<SqlRow[]> {
    this.queries.push(sql);
    const route = this.routes.find((r) => r.match(sql));
    return Promise.resolve(route?.rows ?? []);
  }

  createTempTable(
    _records: readonly Record<string, unknown>[],
    _config: TempTableConfig,
  ): Promise<void> {
    return Promise.resolve();
  }

  streamToTable(
    _source: AsyncIterable<Record<string, unknown>>,
    _config: TempTableConfig,
  ): Promise<void> {
    return Promise.resolve();
  }

  rowCount(): Promise<number> {
    return Promise.resolve(this.rowCountValue);
  }

  dropTempTable(): Promise<void> {
    return Promise.resolve();
  }

  exec(sql: string): Promise<void> {
    this.execs.push(sql);
    return Promise.resolve();
  }

  close(): Promise<void> {
    this.closed = true;
    return Promise.resolve();
  }
}

async function* corpus(records: Record<string, unknown>[]): AsyncIterable<Record<string, unknown>> {
  await Promise.resolve();
  for (const record of records) yield record;
}

const exactConfig: PipelineConfig = {
  blocking: { passes: [{ fields: ['name'], transforms: ['lowercase'] }] },
  comparisons: [
    {
      field: 'name',
      scorerName: 'exact',
      levels: [
        { label: 'exact_match', threshold: 0.9, isExact: true },
        { label: 'not_match', threshold: 0 },
      ],
    },
  ],
  matchThreshold: 0.5,
};

const isBlocking = (sql: string): boolean => sql.includes('as left_id');
const isComparison = (sql: string): boolean =>
  sql.includes('__score') && !sql.includes('__er_chance');
const isCorpus = (sql: string): boolean => sql.includes('ORDER BY __row_id__');

describe('runPipelineFromSqlSource', () => {
  it('requires at least one blocking rule', async () => {
    const backend = new RoutedBackend(0, []);
    await expect(
      runPipelineFromSqlSource(corpus([]), { backend, pipeline: exactConfig, sqlRules: [] }),
    ).rejects.toThrow(/at least one blocking rule/);
  });

  it('returns an empty result when the source has no rows', async () => {
    const backend = new RoutedBackend(0, []);
    const result = await runPipelineFromSqlSource(corpus([]), {
      backend,
      pipeline: exactConfig,
      sqlRules: ['l.name = r.name'],
    });
    expect(result.clusters.size).toBe(0);
    expect(result.singletons).toStrictEqual([]);
    expect(result.statistics.totalRecords).toBe(0);
    expect(backend.closed).toBe(true);
  });

  it('emits every record as a singleton when blocking finds nothing', async () => {
    const backend = new RoutedBackend(4, [{ match: isBlocking, rows: [] }]);
    const result = await runPipelineFromSqlSource(corpus([]), {
      backend,
      pipeline: exactConfig,
      sqlRules: ['l.name = r.name', 'l.name = r.name AND 1 = 0'],
    });
    expect(result.singletons).toStrictEqual([0, 1, 2, 3]);
    expect(result.statistics.matchRate).toBe(0);
    // Multiple rules are unioned into one statement.
    expect(backend.queries[0]).toContain(' UNION ');
    expect(backend.closed).toBe(true);
  });

  it('clusters the pairs scored above the threshold', async () => {
    const backend = new RoutedBackend(4, [
      {
        match: isBlocking,
        rows: [
          { left_id: 0, right_id: 1 },
          { left_id: 2, right_id: 3 },
        ],
      },
      {
        match: isComparison,
        rows: [
          { left_id: 0, right_id: 1, name__score: 1, name__level: 'exact_match' },
          { left_id: 2, right_id: 3, name__score: 1, name__level: 'exact_match' },
        ],
      },
    ]);
    const result = await runPipelineFromSqlSource(corpus([]), {
      backend,
      pipeline: exactConfig,
      sqlRules: ['l.name = r.name'],
    });

    expect(result.clusters.size).toBe(2);
    expect(result.singletons).toStrictEqual([]);
    expect(result.statistics.totalRecords).toBe(4);
    expect(result.statistics.matchedRecords).toBe(4);
    expect(result.statistics.matchRate).toBe(1);
    expect(result.scoredPairs).toHaveLength(2);
    // Candidates are materialised in one batch of two rows.
    expect(backend.execs.some((sql) => sql.includes('INSERT INTO __er_candidates'))).toBe(true);
    expect(backend.closed).toBe(true);
  });

  it('applies the configured merge policy to the streamed clustering', async () => {
    const chain = [
      { left_id: 0, right_id: 1, name__score: 1, name__level: 'exact_match' },
      { left_id: 1, right_id: 2, name__score: 1, name__level: 'exact_match' },
    ];
    const makeBackend = (): RoutedBackend =>
      new RoutedBackend(3, [
        { match: isBlocking, rows: chain.map(({ left_id, right_id }) => ({ left_id, right_id })) },
        { match: isComparison, rows: chain },
      ]);
    const connected = await runPipelineFromSqlSource(corpus([]), {
      backend: makeBackend(),
      pipeline: exactConfig,
      sqlRules: ['l.name = r.name'],
    });
    expect(connected.clusters.size).toBe(1);
    expect(connected.singletons).toStrictEqual([]);

    const unique = await runPipelineFromSqlSource(corpus([]), {
      backend: makeBackend(),
      pipeline: { ...exactConfig, mergePolicy: 'unique' },
      sqlRules: ['l.name = r.name'],
    });
    expect(unique.clusters.size).toBe(1);
    expect(unique.singletons).toStrictEqual([2]);
  });

  it('rejects an unknown merge policy before streaming', async () => {
    const backend = new RoutedBackend(0, []);
    await expect(
      runPipelineFromSqlSource(corpus([]), {
        backend,
        pipeline: {
          ...exactConfig,
          mergePolicy: 'best' as unknown as NonNullable<PipelineConfig['mergePolicy']>,
        },
        sqlRules: ['l.name = r.name'],
      }),
    ).rejects.toThrow(/config\.mergePolicy must be "connected" or "unique"/);
    expect(backend.closed).toBe(false);
  });

  it('patches UDF scorers from the reloaded corpus', async () => {
    const udfConfig: PipelineConfig = {
      ...exactConfig,
      comparisons: [
        {
          field: 'name',
          scorerName: 'jaro_winkler',
          levels: [{ label: 'match', threshold: 0.8 }],
        },
      ],
    };
    const backend = new RoutedBackend(2, [
      { match: isBlocking, rows: [{ left_id: 0, right_id: 1 }] },
      // The SQL layer cannot score jaro_winkler, so it returns its sentinel.
      {
        match: isComparison,
        rows: [{ left_id: 0, right_id: 1, name__score: -1, name__level: 'not_match' }],
      },
      {
        match: isCorpus,
        rows: [
          { __row_id__: 0, name: 'ann lee' },
          { __row_id__: 1, name: 'ann lee' },
        ],
      },
    ]);
    const result = await runPipelineFromSqlSource(corpus([]), {
      backend,
      pipeline: udfConfig,
      sqlRules: ['l.name = r.name'],
    });

    expect(backend.queries.some((sql) => sql.includes('ORDER BY __row_id__'))).toBe(true);
    expect(result.scoredPairs[0]!.probability).toBeGreaterThan(0.5);
    expect(result.clusters.size).toBe(1);
  });

  it('applies a term-frequency adjustment when tfFields are declared', async () => {
    const tfConfig: PipelineConfig = { ...exactConfig, tfFields: ['name'] };
    const backend = new RoutedBackend(2, [
      { match: isBlocking, rows: [{ left_id: 0, right_id: 1 }] },
      {
        match: isComparison,
        rows: [{ left_id: 0, right_id: 1, name__score: 1, name__level: 'exact_match' }],
      },
      {
        match: isCorpus,
        rows: [
          { __row_id__: 0, name: 'ann lee' },
          { __row_id__: 1, name: 'ann lee' },
        ],
      },
    ]);
    const result = await runPipelineFromSqlSource(corpus([]), {
      backend,
      pipeline: tfConfig,
      sqlRules: ['l.name = r.name'],
    });
    // The corpus is loaded for TF estimation even without UDF scorers.
    expect(backend.queries.some((sql) => sql.includes('ORDER BY __row_id__'))).toBe(true);
    expect(result.scoredPairs).toHaveLength(1);
    expect(result.scoredPairs[0]!.probability).toBeLessThanOrEqual(1);
  });

  it('batches candidates into 1000-row inserts', async () => {
    const pairs = Array.from({ length: 1001 }, (_, i) => ({ left_id: i, right_id: i + 1 }));
    const vectors = pairs.map((pair) => ({
      left_id: pair.left_id,
      right_id: pair.right_id,
      name__score: 0,
      name__level: 'not_match',
    }));
    const backend = new RoutedBackend(1002, [
      { match: isBlocking, rows: pairs },
      { match: isComparison, rows: vectors },
    ]);
    await runPipelineFromSqlSource(corpus([]), {
      backend,
      pipeline: exactConfig,
      sqlRules: ['l.name = r.name'],
    });
    const inserts = backend.execs.filter((sql) => sql.includes('INSERT INTO __er_candidates'));
    expect(inserts).toHaveLength(2);
  });

  it('aligns comparison scores by pair id, not by row position', async () => {
    // The engine returns the pairs in reverse order of the candidate table.
    const backend = new RoutedBackend(4, [
      {
        match: isBlocking,
        rows: [
          { left_id: 0, right_id: 1 },
          { left_id: 2, right_id: 3 },
        ],
      },
      {
        match: isComparison,
        rows: [
          { left_id: 2, right_id: 3, name__score: 0, name__level: 'not_match' },
          { left_id: 0, right_id: 1, name__score: 1, name__level: 'exact_match' },
        ],
      },
    ]);
    const result = await runPipelineFromSqlSource(corpus([]), {
      backend,
      pipeline: exactConfig,
      sqlRules: ['l.name = r.name'],
    });

    const byPair = new Map(
      result.scoredPairs.map((p) => [`${String(p.leftId)}:${String(p.rightId)}`, p.probability]),
    );
    // The exact-match evidence belongs to 0↔1 only. With a two-pair sample the
    // absolute probabilities are not meaningful, but the ordering is: if the
    // vectors were zipped positionally the ordering would be inverted.
    expect(byPair.get('0:1')!).toBeGreaterThan(byPair.get('2:3')!);
    const members = [...result.clusters.values()].map((c) =>
      [...c.memberIds].sort((a, b) => a - b),
    );
    expect(members).toContainEqual([0, 1]);
  });

  it('rejects comparison rows without pair ids', async () => {
    const backend = new RoutedBackend(2, [
      { match: isBlocking, rows: [{ left_id: 0, right_id: 1 }] },
      { match: isComparison, rows: [{ name__score: 1, name__level: 'exact_match' }] },
    ]);
    await expect(
      runPipelineFromSqlSource(corpus([]), {
        backend,
        pipeline: exactConfig,
        sqlRules: ['l.name = r.name'],
      }),
    ).rejects.toThrow(/left_id\/right_id/);
  });

  it('rejects a candidate pair that the comparison query skipped', async () => {
    // The comparison query inner-joins the candidate table, so a missing row
    // means the two tables disagree about which records exist. Scoring the gap
    // would fall back to the prior and report an evidence-free match.
    const backend = new RoutedBackend(4, [
      {
        match: isBlocking,
        rows: [
          { left_id: 0, right_id: 1 },
          { left_id: 2, right_id: 3 },
        ],
      },
      {
        match: isComparison,
        rows: [{ left_id: 0, right_id: 1, name__score: 1, name__level: 'exact_match' }],
      },
    ]);

    await expect(
      runPipelineFromSqlSource(corpus([]), {
        backend,
        pipeline: exactConfig,
        sqlRules: ['l.name = r.name'],
      }),
    ).rejects.toThrow(/missing a candidate pair/);
  });
});

describe('runPipelineFromSqlSource — TF adjustment without a materialised corpus', () => {
  it('reloads the corpus from the backend when the source only streamed', async () => {
    const backend = new RoutedBackend(3, [
      {
        match: isBlocking,
        rows: [
          { left_id: 0, right_id: 1 },
          { left_id: 1, right_id: 2 },
        ],
      },
      {
        match: isComparison,
        rows: [
          { left_id: 0, right_id: 1, name__score: 1 },
          { left_id: 1, right_id: 2, name__score: 1 },
        ],
      },
      {
        match: isCorpus,
        rows: [
          { __row_id__: 0, name: 'ann lee' },
          { __row_id__: 1, name: 'ann lee' },
          { __row_id__: 2, name: 'ann lee' },
        ],
      },
    ]);

    const result = await runPipelineFromSqlSource(corpus([]), {
      backend,
      pipeline: { ...exactConfig, tfFields: ['name'] },
      sqlRules: ['l.name = r.name'],
    });

    // The corpus is reloaded because the source only streamed past it.
    expect(backend.queries.some(isCorpus)).toBe(true);
    expect(result.scoredPairs.length).toBe(2);
    for (const pair of result.scoredPairs) {
      expect(Number.isFinite(pair.score)).toBe(true);
    }
  });

  it('penalises the pair whose shared value is common in the corpus', async () => {
    // Two pairs carry identical evidence (an exact match on `name`). The only
    // difference is how often their value occurs, so the ordering of the final
    // probabilities is decided by the TF adjustment alone. Reading the wrong
    // row of the reloaded corpus flips or erases that gap.
    const corpusRows = [
      { __row_id__: 0, name: 'ann lee' },
      { __row_id__: 1, name: 'ann lee' },
      { __row_id__: 2, name: 'ann lee' },
      { __row_id__: 3, name: 'zoe ray' },
      { __row_id__: 4, name: 'zoe ray' },
    ];
    const backend = new RoutedBackend(5, [
      {
        match: isBlocking,
        rows: [
          { left_id: 0, right_id: 1 },
          { left_id: 3, right_id: 4 },
        ],
      },
      {
        match: isComparison,
        rows: [
          { left_id: 0, right_id: 1, name__score: 1, name__level: 'exact_match' },
          { left_id: 3, right_id: 4, name__score: 1, name__level: 'exact_match' },
        ],
      },
      { match: isCorpus, rows: corpusRows },
    ]);

    const result = await runPipelineFromSqlSource(corpus([]), {
      backend,
      pipeline: { ...exactConfig, tfFields: ['name'] },
      sqlRules: ['l.name = r.name'],
    });

    const byPair = new Map(
      result.scoredPairs.map((p) => [`${String(p.leftId)}:${String(p.rightId)}`, p.probability]),
    );
    const common = byPair.get('0:1')!;
    const rare = byPair.get('3:4')!;

    expect(common).toBeGreaterThan(0);
    expect(common).toBeLessThan(rare);
  });
});
