/**
 * The top-k blocking statement the SQL pipeline emits.
 *
 * Assertions are about the generated SQL: a topk pass must not take the
 * plain token join (that would enumerate every pair inside a token block),
 * must carry its own idf and cosine window, and must fold a dedupe pool the
 * way `topKDedupePairs` does. Whether DuckDB evaluates it to the same
 * candidate set as the in-memory path is checked against a real engine in
 * `src/node/__tests__/sql-topk-blocking.test.ts`.
 */
import { describe, it, expect } from 'vitest';
import type { ISqlBackend, SqlRow } from '../../interfaces/ISqlBackend.js';
import { runSqlLinkage, runSqlPipeline } from '../../pipeline/sql-pipeline.js';
import type { PipelineConfig } from '../../pipeline/runner.js';
import type { IEmbeddingProvider } from '../../interfaces/IEmbeddingProvider.js';

class RecordingBackend implements ISqlBackend {
  readonly execs: string[] = [];

  query(): Promise<SqlRow[]> {
    return Promise.resolve([]);
  }

  createTempTable(): Promise<void> {
    return Promise.resolve();
  }

  async streamToTable(source: AsyncIterable<Record<string, unknown>>): Promise<void> {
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

  /** The statement that builds the candidate table. */
  blockedSql(): string {
    return this.execs.find((sql) => /CREATE TABLE __er_b_/i.test(sql)) ?? '';
  }
}

const BASE: PipelineConfig = {
  comparisons: [],
  blocking: { passes: [] },
  matchThreshold: 0.5,
};

const tokenPass = {
  fields: ['title'],
  transforms: ['lowercase'] as const,
  strategy: 'token' as const,
};

describe('topk SQL generation', () => {
  it('ranks neighbours with a cosine window instead of joining token blocks', async () => {
    const backend = new RecordingBackend();
    await runSqlLinkage(
      [{ title: 'alpha beta' }],
      [{ title: 'alpha beta' }],
      {
        ...BASE,
        blocking: {
          passes: [
            {
              fields: ['title'],
              transforms: ['lowercase'],
              strategy: 'topk',
              topK: 7,
              digitTokens: true,
            },
          ],
        },
      },
      backend,
    );
    const sql = backend.blockedSql();
    expect(sql).toContain(
      'row_number() OVER (PARTITION BY left_id ORDER BY round(score, 6) DESC, right_id)',
    );
    expect(sql).toContain('idf_0');
    expect(sql).toContain('recw_0');
    expect(sql).toContain('rn <= 7');
    expect(sql).not.toContain('IN (');
    expect(sql).not.toContain('b.k_row <> a.k_row');
  });

  it('keeps the plain join for token passes and unions it with the topk branch', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(
      [{ title: 'alpha beta' }, { title: 'alpha beta' }],
      {
        ...BASE,
        blocking: {
          passes: [tokenPass, { fields: ['title'], transforms: ['lowercase'], strategy: 'topk' }],
        },
      },
      backend,
    );
    const sql = backend.blockedSql();
    expect(sql).toContain('UNION ALL');
    expect(sql).toContain('l.k_pass IN (0)');
    expect(sql).toContain('idf_1');
    expect(sql).toContain('rn <= 50');
  });

  it('folds a dedupe pool with least/greatest and excludes self pairs', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(
      [{ title: 'alpha beta' }, { title: 'alpha beta' }],
      {
        ...BASE,
        blocking: {
          passes: [{ fields: ['title'], transforms: ['lowercase'], strategy: 'topk', topK: 3 }],
        },
      },
      backend,
    );
    const sql = backend.blockedSql();
    expect(sql).toContain('DISTINCT least(left_id, right_id)');
    expect(sql).toContain('greatest(left_id, right_id)');
    expect(sql).toContain('b.k_row <> a.k_row');
    expect(sql).toContain('rn <= 3');
  });

  it('emits an empty candidate table when every topk pass has a non-positive k', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(
      [{ title: 'alpha beta' }],
      {
        ...BASE,
        blocking: {
          passes: [{ fields: ['title'], transforms: ['lowercase'], strategy: 'topk', topK: 0 }],
        },
      },
      backend,
    );
    const sql = backend.blockedSql();
    expect(sql).toContain('WHERE FALSE');
    expect(sql).not.toContain('row_number()');
    expect(sql).not.toContain('idf_0');
  });

  it('drops the topk branch when k is non-positive but keeps the token branch', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(
      [{ title: 'alpha beta' }],
      {
        ...BASE,
        blocking: {
          passes: [
            tokenPass,
            { fields: ['title'], transforms: ['lowercase'], strategy: 'topk', topK: -1 },
          ],
        },
      },
      backend,
    );
    const sql = backend.blockedSql();
    expect(sql).toContain('l.k_pass IN (0)');
    expect(sql).not.toContain('idf_');
    expect(sql).not.toContain('UNION ALL');
  });
});

describe('bm25 topk SQL generation', () => {
  it('ranks with document lengths and the default k1 and b instead of cosine', async () => {
    const backend = new RecordingBackend();
    await runSqlLinkage(
      [{ title: 'alpha beta' }],
      [{ title: 'alpha beta gamma' }],
      {
        ...BASE,
        blocking: {
          passes: [
            {
              fields: ['title'],
              transforms: ['lowercase'],
              strategy: 'topk',
              topK: 4,
              scoring: 'bm25',
            },
          ],
        },
      },
      backend,
    );
    const sql = backend.blockedSql();
    expect(sql).toContain('avgdl_0');
    expect(sql).toContain('count(*) AS dl');
    expect(sql).toContain('(1.2 + 1)');
    expect(sql).toContain('1.2 * (1 - 0.75 + 0.75 * lb.dl / adl.adl) + 1');
    expect(sql).toContain('ln(1.0 + (2 - i.d + 0.5) / (i.d + 0.5))');
    expect(sql).toContain(
      'row_number() OVER (PARTITION BY left_id ORDER BY round(score, 6) DESC, right_id)',
    );
    expect(sql).toContain('rn <= 4');
    expect(sql).not.toContain('sqrt(');
  });

  it('threads explicit k1 and b into the scored expression', async () => {
    const backend = new RecordingBackend();
    await runSqlLinkage(
      [{ title: 'alpha beta' }],
      [{ title: 'alpha beta gamma' }],
      {
        ...BASE,
        blocking: {
          passes: [
            {
              fields: ['title'],
              transforms: ['lowercase'],
              strategy: 'topk',
              topK: 2,
              scoring: 'bm25',
              k1: 2,
              b: 0.5,
            },
          ],
        },
      },
      backend,
    );
    const sql = backend.blockedSql();
    expect(sql).toContain('(2 + 1)');
    expect(sql).toContain('2 * (1 - 0.5 + 0.5 * lb.dl / adl.adl) + 1');
  });

  it('averages the document length over the whole dedupe pool', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(
      [{ title: 'alpha beta' }, { title: 'alpha beta gamma delta' }],
      {
        ...BASE,
        blocking: {
          passes: [
            {
              fields: ['title'],
              transforms: ['lowercase'],
              strategy: 'topk',
              topK: 3,
              scoring: 'bm25',
            },
          ],
        },
      },
      backend,
    );
    const sql = backend.blockedSql();
    expect(sql).toContain('avgdl_0 AS (\n  SELECT avg(dl) AS adl FROM recw_0 WHERE side = 0\n)');
    expect(sql).toContain('b.k_row <> a.k_row');
    expect(sql).toContain('DISTINCT least(left_id, right_id)');
    expect(sql).toContain('rn <= 3');
  });

  it('renders the RRF fusion of a reranking pass with its vector table join', async () => {
    const backend = new RecordingBackend();
    await runSqlLinkage(
      [{ title: 'alpha beta', tag: 'shoe' }],
      [{ title: 'beta', tag: 'boot' }],
      {
        ...BASE,
        blocking: {
          passes: [
            {
              fields: ['title'],
              transforms: ['lowercase'],
              strategy: 'topk',
              topK: 1,
              rerank: { textFields: ['title', 'tag'], pool: 3, rrfK: 12 },
            },
          ],
        },
      },
      backend,
      { provider: tinyProvider() },
    );
    const sql = backend.blockedSql();
    expect(sql).toContain('__er_rrk_');
    expect(sql).toContain('p.lex_rank <= 3');
    expect(sql).toContain('ORDER BY sim DESC, right_id');
    expect(sql).toContain('1.0 / (12 + lex_rank) + 1.0 / (12 + sem_rank)');
    expect(sql).toContain('frn <= 1');
    expect(sql).toContain('LEFT JOIN __er_rrk_');
    expect(sql).toContain('lv.side = 0 AND lv.rid = p.left_id');
    expect(sql).toContain('rv.side = 1 AND rv.rid = p.right_id');
  });

  it('unions a plain pass with a reranking pass in one candidate query', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(
      [
        { title: 'alpha beta', tag: 'shoe', code: 'x' },
        { title: 'beta', tag: 'boot', code: 'x' },
      ],
      {
        ...BASE,
        blocking: {
          passes: [
            { fields: ['code'], transforms: ['lowercase'], strategy: 'token' },
            {
              fields: ['title'],
              transforms: ['lowercase'],
              strategy: 'topk',
              topK: 1,
              rerank: { textFields: ['tag'], pool: 2 },
            },
          ],
        },
      },
      backend,
      { provider: tinyProvider() },
    );
    const sql = backend.blockedSql();
    expect(sql).toContain('l.k_pass IN (0)');
    expect(sql).toContain('UNION ALL');
    expect(sql).toContain('1.0 / (20 + lex_rank) + 1.0 / (20 + sem_rank)');
  });

  it('keeps both rerank joins on side 0 for a dedupe pool', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(
      [
        { title: 'alpha beta', tag: 'shoe' },
        { title: 'beta', tag: 'boot' },
      ],
      {
        ...BASE,
        blocking: {
          passes: [
            {
              fields: ['title'],
              transforms: ['lowercase'],
              strategy: 'topk',
              topK: 1,
              rerank: { textFields: ['tag'], pool: 2 },
            },
          ],
        },
      },
      backend,
      { provider: tinyProvider() },
    );
    const sql = backend.blockedSql();
    expect(sql).toContain('1.0 / (20 + lex_rank) + 1.0 / (20 + sem_rank)');
    expect(sql).toContain('lv.side = 0 AND lv.rid = p.left_id');
    expect(sql).toContain('rv.side = 0 AND rv.rid = p.right_id');
  });

  it('renders a zero cosine when every rerank text is blank', async () => {
    const backend = new RecordingBackend();
    await runSqlLinkage(
      [{ title: 'alpha beta' }],
      [{ title: 'beta' }],
      {
        ...BASE,
        blocking: {
          passes: [
            {
              fields: ['title'],
              transforms: ['lowercase'],
              strategy: 'topk',
              topK: 1,
              rerank: { textFields: ['missing'], pool: 2 },
            },
          ],
        },
      },
      backend,
      { provider: tinyProvider() },
    );
    const sql = backend.blockedSql();
    expect(sql).not.toContain('__er_rrk_');
    expect(sql).toContain('0.0 AS sim');
  });
});

class TinyProvider implements IEmbeddingProvider {
  readonly name = 'tiny';
  readonly dimensions = 2;
  initialize(): Promise<void> {
    return Promise.resolve();
  }
  dispose(): Promise<void> {
    return Promise.resolve();
  }
  embed(texts: readonly string[]): Promise<Float32Array[]> {
    return Promise.resolve(
      texts.map((text) => {
        const values = new Float32Array(2);
        if (text.includes('shoe')) values[0] = 1;
        if (text.includes('boot')) values[1] = 1;
        return values;
      }),
    );
  }
}

function tinyProvider(): IEmbeddingProvider {
  return new TinyProvider();
}
