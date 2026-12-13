/**
 * The SQL pipeline's corpus-fitted plumbing, at the statement level.
 *
 * The engine is scripted here because the assertions are about what the
 * pipeline emits: the token table it builds, the document-frequency pass, the
 * per-record vector table, and the joins that put a pair's two vectors in one
 * row. Whether DuckDB evaluates that SQL the same way the JavaScript scorer
 * does is checked separately, against a real engine, in
 * `packages/entity-resolver-node/src/__tests__/sql-idf-cosine.test.ts`.
 */
import { describe, it, expect } from 'vitest';
import type { ISqlBackend, SqlRow, TempTableConfig } from '../../interfaces/ISqlBackend.js';
import { runSqlLinkage, runSqlPipeline } from '../../pipeline/sql-pipeline.js';
import type { PipelineConfig } from '../../pipeline/runner.js';

class RecordingBackend implements ISqlBackend {
  readonly execs: string[] = [];
  readonly queries: string[] = [];

  query(sql: string): Promise<SqlRow[]> {
    this.queries.push(sql);
    return Promise.resolve([]);
  }

  createTempTable(
    _records: readonly Record<string, unknown>[],
    _config: TempTableConfig,
  ): Promise<void> {
    return Promise.resolve();
  }

  async streamToTable(
    source: AsyncIterable<Record<string, unknown>>,
    _config: TempTableConfig,
  ): Promise<void> {
    // Drain: the pipeline streams its key table and expects the consumer to
    // read it, not to replay it.
    for await (const row of source) {
      if (row === null) return;
    }
  }

  rowCount(): Promise<number> {
    return Promise.resolve(2);
  }

  dropTempTable(): Promise<void> {
    return Promise.resolve();
  }

  exec(sql: string): Promise<void> {
    this.execs.push(sql);
    return Promise.resolve();
  }

  close(): Promise<void> {
    return Promise.resolve();
  }

  /** Statements that created a table whose name contains `fragment`.
   *
   * Matched on the created table's name, not on the statement text: the vector
   * statement mentions the token table it reads, and a substring match would
   * count it as a second creation.
   */
  created(fragment: string): string[] {
    return this.execs.filter((sql) => {
      const created = /^\s*CREATE\s+TABLE\s+([^\s(]+)/i.exec(sql)?.[1];
      return created?.includes(fragment) === true;
    });
  }

  /** The statement that creates the comparison-level table. */
  levelSql(): string {
    return this.execs.find((sql) => sql.includes('_level')) ?? '';
  }
}

const RECORDS = [
  { name: 'Canon PowerShot SD500' },
  { name: 'Canon SD500 silver' },
  { name: 'Nikon D40' },
];

function config(scorerName: string): PipelineConfig {
  return {
    comparisons: [{ field: 'name', scorerName, levels: [{ label: 'match', threshold: 0.5 }] }],
    blocking: { passes: [{ fields: ['name'], transforms: ['lowercase'] }] },
    matchThreshold: 0.5,
  };
}

describe('corpus-fitted comparison plumbing', () => {
  it('builds the token, document-frequency and vector tables', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(RECORDS, config('idf_cosine'), backend);

    expect(backend.created('__er_tok_')).toHaveLength(1);
    expect(backend.created('__er_df_')).toHaveLength(1);
    expect(backend.created('__er_dn_')).toHaveLength(1);
    expect(backend.created('__er_vec_')).toHaveLength(1);
  });

  it('splits the field with the same normalisation the comparison uses', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(RECORDS, config('idf_cosine'), backend);

    const tokenSql = backend.created('__er_tok_')[0]!;
    // Lowercase, fold accents, then treat non-alphanumerics as one separator —
    // the SQL half of `comparisonTokens`.
    expect(tokenSql).toContain('lower(strip_accents(');
    expect(tokenSql).toContain('[^\\p{L}\\p{N}]+');
    expect(tokenSql).toContain("WHERE token <> ''");
  });

  it('weights a token by its smoothed document frequency', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(RECORDS, config('idf_cosine'), backend);

    const vectorSql = backend.created('__er_vec_')[0]!;
    expect(vectorSql).toContain('ln((d.n + 1.0) / (c.df + 0.5))');
    expect(vectorSql).toContain('map(list(t.token), list(');
    expect(vectorSql).toContain('sqrt(sum(pow(');
  });

  it('joins both sides of a pair to their own vectors', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(RECORDS, config('idf_cosine'), backend);

    const levelSql = backend.levelSql();
    expect(levelSql).toMatch(/LEFT JOIN __er_vec_[\d_]+ vl0 ON vl0\.f = 'name'/);
    expect(levelSql).toMatch(/LEFT JOIN __er_vec_[\d_]+ vr0 ON vr0\.f = 'name'/);
    // The dot product walks the left map and keeps the shared keys.
    expect(levelSql).toContain('map_contains(');
    expect(levelSql).toContain('NULLIF(');
  });

  it('reads the similarity once, not once per level', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(
      RECORDS,
      {
        ...config('idf_cosine'),
        comparisons: [
          {
            field: 'name',
            scorerName: 'idf_cosine',
            levels: [
              { label: 'strong', threshold: 0.9 },
              { label: 'moderate', threshold: 0.6 },
              { label: 'weak', threshold: 0.3 },
            ],
          },
        ],
      },
      backend,
    );

    const levelSql = backend.levelSql();
    // Three branches, one vector intersection.
    expect(levelSql.match(/map_contains\(/g)).toHaveLength(1);
    expect(levelSql).toContain('WHEN "__sim_0" >= 0.9');
  });

  it('builds no vector table when nothing is corpus-fitted', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(RECORDS, config('token_set'), backend);

    expect(backend.created('__er_vec_')).toEqual([]);
    expect(backend.created('__er_tok_')).toEqual([]);
  });

  it('offsets right-hand ids so the two pools cannot share a vector', async () => {
    const backend = new RecordingBackend();
    await runSqlLinkage(RECORDS, RECORDS, config('idf_cosine'), backend);

    const tokenSql = backend.created('__er_tok_')[0]!;
    // Linkage, left pool of three: the right projection adds the offset.
    expect(tokenSql).toContain('CAST(__row_id AS BIGINT) + 3 AS rid');
    const levelSql = backend.levelSql();
    expect(levelSql).toContain('vr0.rid = b.right_id + 3');
  });

  it('profiles every corpus-fitted field, each on its own joins', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(
      [
        { name: 'Canon SD500', title: 'Canon PowerShot' },
        { name: 'Nikon D40', title: 'Nikon kit' },
      ],
      {
        ...config('idf_cosine'),
        comparisons: [
          { field: 'name', scorerName: 'idf_cosine', levels: [{ label: 'match', threshold: 0.5 }] },
          {
            field: 'title',
            scorerName: 'idf_cosine',
            levels: [{ label: 'match', threshold: 0.9 }],
          },
        ],
      },
      backend,
    );

    const levelSql = backend.levelSql();
    expect(levelSql).toMatch(/vl0 ON vl0\.f = 'name'/);
    expect(levelSql).toMatch(/vl1 ON vl1\.f = 'title'/);
  });

  it('quotes a field name that would otherwise end the SQL literal', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(
      [{ "o'brien": 'Canon SD500' }, { "o'brien": 'Nikon D40' }],
      {
        ...config('idf_cosine'),
        comparisons: [
          {
            field: "o'brien",
            scorerName: 'idf_cosine',
            levels: [{ label: 'match', threshold: 0.5 }],
          },
        ],
        blocking: { passes: [{ fields: ["o'brien"], transforms: ['lowercase'] }] },
      },
      backend,
    );

    const tokenSql = backend.created('__er_tok_')[0]!;
    expect(tokenSql).toContain("SELECT 'o''brien' AS f");
  });

  it('renders a character scorer as its DuckDB function', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(RECORDS, config('jaro_winkler'), backend);
    expect(backend.levelSql()).toContain('jaro_winkler_similarity(');
  });

  it('renders a null level as a null test on the raw values', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(
      RECORDS,
      {
        ...config('jaro_winkler'),
        comparisons: [
          {
            field: 'name',
            scorerName: 'jaro_winkler',
            levels: [
              { label: 'missing', isNull: true },
              { label: 'match', threshold: 0.8 },
            ],
          },
        ],
      },
      backend,
    );
    const levelSql = backend.levelSql();
    expect(levelSql).toContain('(l."name" IS NULL OR r."name" IS NULL) AS "__null_0"');
    expect(levelSql).toContain('WHEN "__null_0" THEN 0');
  });

  it('renders numeric agreement as a relative difference', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(
      [{ price: '19.99' }, { price: '20.49' }],
      {
        ...config('numeric_diff'),
        comparisons: [
          {
            field: 'price',
            scorerName: 'numeric_diff',
            levels: [
              { label: 'close', threshold: 0.95 },
              { label: 'same_order', threshold: 0.8 },
            ],
          },
        ],
        blocking: { passes: [{ fields: ['price'], transforms: ['strip'] }] },
      },
      backend,
    );
    const levelSql = backend.levelSql();
    // A price comparison has to be relative: the two catalogues quote
    // different currencies and shipping, so equality almost never fires.
    expect(levelSql).toContain('TRY_CAST(');
    expect(levelSql).toContain('GREATEST(abs(');
    expect(levelSql).toContain('WHEN "__sim_0" >= 0.95');
  });
});
