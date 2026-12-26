/**
 * The SQL pipeline's corpus-fitted plumbing, at the statement level.
 *
 * The engine is scripted here because the assertions are about what the
 * pipeline emits: the token table it builds, the document-frequency pass, the
 * per-record vector table, and the joins that put a pair's two vectors in one
 * row. Whether DuckDB evaluates that SQL the same way the JavaScript scorer
 * does is checked separately, against a real engine, in
 * `packages/entity-resolver/src/node/__tests__/sql-idf-cosine.test.ts`.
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

/** A backend that also supports scalar UDF registration. */
class FunctionRecordingBackend extends RecordingBackend {
  readonly functions: { name: string; fn: (...args: unknown[]) => unknown }[] = [];

  createFunction(name: string, fn: (...args: unknown[]) => unknown): Promise<void> {
    this.functions.push({ name, fn });
    return Promise.resolve();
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
    // The token projection calls the shared SQL tokenizer macro instead of
    // carrying its own inline rule (which used to miss CJK bigrams and the
    // Traditional-to-Simplified fold).
    expect(tokenSql).toContain('unnest(er_tokens("name")) AS token');
    expect(tokenSql).toContain("WHERE token <> ''");

    // The macros are installed before any statement that references them.
    const foldMacro = backend.execs.find((sql) => sql.includes('MACRO er_fold('));
    const tokenMacro = backend.execs.find((sql) => sql.includes('MACRO er_tokens('));
    expect(foldMacro).toBeDefined();
    expect(tokenMacro).toBeDefined();
    expect(backend.execs.indexOf(foldMacro!)).toBeLessThan(backend.execs.indexOf(tokenSql));
    // Fullwidth → ASCII via translate, diacritics via strip_accents, and
    // Traditional → Simplified via the embedded OpenCC table.
    expect(foldMacro).toContain('strip_accents(');
    expect(foldMacro).toContain('translate(');
    // The 3,563-character translate table is guarded by a compiled class match
    // so it only runs when a Traditional character is present.
    expect(foldMacro).toContain('CASE WHEN regexp_matches(');
    expect(foldMacro).toContain('Ａ');
    expect(tokenMacro).toContain('\\p{Han}');
    expect(tokenMacro).toContain('regexp_extract_all(');
    expect(tokenMacro).toContain('range(1, length(w))');
  });

  it('installs the tokenizer macros for token_set even without vector tables', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(RECORDS, config('token_set'), backend);
    expect(backend.execs.some((sql) => sql.includes('MACRO er_fold('))).toBe(true);
    expect(backend.execs.some((sql) => sql.includes('MACRO er_tokens('))).toBe(true);
    expect(backend.levelSql()).toContain('list_intersect');
  });

  it('caches one token list per record for token_set comparisons', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(RECORDS, config('token_set'), backend);

    const cache = backend.created('__er_tk_');
    expect(cache).toHaveLength(1);
    // The tokenizer runs once per record; the pair expression only intersects
    // the cached columns, so a title in sixty blocks is tokenised once.
    expect(cache[0]).toContain('list_distinct(er_tokens(txt)) AS toks');
    expect(backend.levelSql()).not.toContain('er_tokens(');
    expect(backend.levelSql()).toContain('tl0.toks');
    expect(backend.levelSql()).toContain('tr0.toks');
  });

  it('caches digit-run lists for digit_token_set comparisons', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(RECORDS, config('digit_token_set'), backend);

    const cache = backend.created('__er_dk_');
    expect(cache).toHaveLength(1);
    expect(cache[0]).toContain("regexp_extract_all(er_fold(txt), '\\d{2,}', 0)");
    expect(backend.levelSql()).not.toContain('regexp_extract_all(');
    expect(backend.levelSql()).toContain('tl0.toks');
  });

  it('leaves the tokenizer macros out when no comparison needs them', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(RECORDS, config('jaro_winkler'), backend);
    expect(backend.execs.some((sql) => sql.includes('MACRO er_fold('))).toBe(false);
    expect(backend.execs.some((sql) => sql.includes('MACRO er_tokens('))).toBe(false);
  });

  it('registers the pinyin scalar UDF and renders it in the level query', async () => {
    const backend = new FunctionRecordingBackend();
    await runSqlPipeline(RECORDS, config('cjk_pinyin'), backend);
    expect(backend.levelSql()).toContain('cjk_pinyin(CAST(');
    const registered = backend.functions.find((f) => f.name === 'cjk_pinyin');
    expect(registered).toBeDefined();
    expect(registered!.fn('张伟', 'Zhang Wei')).toBe(1);
    expect(registered!.fn('李娜', '张伟')).toBeCloseTo(0.125, 6);
  });

  it('fails loudly when a backend cannot register the pinyin UDF', async () => {
    const backend = new RecordingBackend();
    await expect(runSqlPipeline(RECORDS, config('cjk_pinyin'), backend)).rejects.toThrow(
      /createFunction\(\) support/,
    );
  });

  it('registers the organisation scalar UDF and renders it in the level query', async () => {
    const backend = new FunctionRecordingBackend();
    await runSqlPipeline(RECORDS, config('cjk_org'), backend);
    expect(backend.levelSql()).toContain('cjk_org(CAST(');
    const registered = backend.functions.find((f) => f.name === 'cjk_org');
    expect(registered).toBeDefined();
    expect(registered!.fn('上海凌云科技股份有限公司', 'Shanghai Lingyun Keji')).toBe(1);
    expect(registered!.fn('西安盛世建材', '西安盛世电子')).toBeCloseTo(0.5, 6);
  });

  it('fails loudly when a backend cannot register the organisation UDF', async () => {
    const backend = new RecordingBackend();
    await expect(runSqlPipeline(RECORDS, config('cjk_org'), backend)).rejects.toThrow(
      /Scorer "cjk_org" needs a SQL backend with createFunction\(\) support/,
    );
  });

  it('registers the organization-name scalar UDF and renders it in the level query', async () => {
    const backend = new FunctionRecordingBackend();
    await runSqlPipeline(RECORDS, config('org_ensemble'), backend);
    expect(backend.levelSql()).toContain('org_ensemble(CAST(');
    const registered = backend.functions.find((f) => f.name === 'org_ensemble');
    expect(registered).toBeDefined();
    expect(registered!.fn('Wistron Corporation', 'Wistron')).toBe(1);
  });

  it('fails loudly when a backend cannot register the organization UDF', async () => {
    const backend = new RecordingBackend();
    await expect(runSqlPipeline(RECORDS, config('org_ensemble'), backend)).rejects.toThrow(
      /Scorer "org_ensemble" needs a SQL backend with createFunction\(\) support/,
    );
  });

  it('registers the alias-set scalar UDF and renders it in the level query', async () => {
    const backend = new FunctionRecordingBackend();
    await runSqlPipeline(RECORDS, config('alias_set'), backend);
    expect(backend.levelSql()).toContain('alias_set(CAST(');
    const registered = backend.functions.find((f) => f.name === 'alias_set');
    expect(registered).toBeDefined();
    expect(registered!.fn("['Amir Abdullah', 'A. Abdullah']", 'a. abdullah')).toBe(1);
  });

  it('fails loudly when a backend cannot register the alias-set UDF', async () => {
    const backend = new RecordingBackend();
    await expect(runSqlPipeline(RECORDS, config('alias_set'), backend)).rejects.toThrow(
      /Scorer "alias_set" needs a SQL backend with createFunction\(\) support/,
    );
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
    expect(levelSql).toContain(
      '(l."name" IS NULL OR trim(CAST(l."name" AS VARCHAR)) = \'\' OR r."name" IS NULL OR trim(CAST(r."name" AS VARCHAR)) = \'\') AS "__null_0"',
    );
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
