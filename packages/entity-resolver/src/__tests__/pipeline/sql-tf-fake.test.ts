/**
 * The SQL pipeline's term-frequency plumbing, at the statement level.
 *
 * The engine is scripted here because the assertions are about what the
 * pipeline emits — the frequency table it builds, the correction column it
 * projects, the term it adds to the score. Whether DuckDB evaluates that SQL
 * the same way the JavaScript implementation does is checked separately, in
 * the `node` entry point, against a real engine.
 */
import { describe, it, expect } from 'vitest';
import type { ISqlBackend, SqlRow, TempTableConfig } from '../../interfaces/ISqlBackend.js';
import { runSqlLinkage, runSqlPipeline } from '../../pipeline/sql-pipeline.js';
import type { PipelineConfig } from '../../pipeline/runner.js';

class RecordingBackend implements ISqlBackend {
  readonly execs: string[] = [];
  readonly queries: string[] = [];
  readonly tables: { name: string; records: readonly Record<string, unknown>[] }[] = [];

  query(sql: string): Promise<SqlRow[]> {
    this.queries.push(sql);
    return Promise.resolve([]);
  }

  createTempTable(
    records: readonly Record<string, unknown>[],
    config: TempTableConfig,
  ): Promise<void> {
    this.tables.push({ name: config.name, records });
    return Promise.resolve();
  }

  async streamToTable(
    source: AsyncIterable<Record<string, unknown>>,
    config: TempTableConfig,
  ): Promise<void> {
    const drained: Record<string, unknown>[] = [];
    for await (const row of source) drained.push(row);
    this.tables.push({ name: config.name, records: drained });
  }

  rowCount(): Promise<number> {
    return Promise.resolve(1);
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

  /** Rows written into the frequency table, if one was created. */
  frequencies(): Record<string, unknown>[] {
    return (this.tables.find((t) => t.name.startsWith('__er_vf_'))?.records ?? []).slice();
  }
}

const CONFIG: PipelineConfig = {
  comparisons: [
    {
      field: 'surname',
      scorerName: 'jaro_winkler',
      levels: [{ label: 'exact_match', threshold: 0.99 }],
    },
  ],
  blocking: { passes: [{ fields: ['surname'], transforms: ['lowercase'] }] },
  matchThreshold: 0.5,
};

const LEFT = [{ surname: 'smith' }, { surname: 'smith' }, { surname: 'uniqua' }];
const RIGHT = [{ surname: 'smith' }, { surname: 'uniqua' }];

describe('runSqlLinkage — frequency table', () => {
  it('profiles both pools together and counts each value once per record', async () => {
    const backend = new RecordingBackend();
    await runSqlLinkage(LEFT, RIGHT, { ...CONFIG, tfFields: ['surname'] }, backend);

    const rows = backend
      .frequencies()
      .sort((a, b) => String(a.value).localeCompare(String(b.value)));

    expect(rows).toStrictEqual([
      { field: 'surname', value: 'smith', df: 3 },
      { field: 'surname', value: 'uniqua', df: 2 },
    ]);
  });

  it('writes one vocabulary row per value when two comparisons share a field', async () => {
    const backend = new RecordingBackend();
    await runSqlLinkage(
      LEFT,
      RIGHT,
      {
        ...CONFIG,
        comparisons: [
          {
            field: 'surname',
            name: 'surname_digits',
            scorerName: 'digit_token_set',
            levels: [{ label: 'shared_codes', threshold: 0.5 }],
          },
          CONFIG.comparisons[0]!,
        ],
        tfFields: ['surname'],
      },
      backend,
    );

    // One vocabulary per field, not one per comparison: duplicating it made
    // each per-comparison join match k rows and multiplied every scoring row.
    expect(
      backend.frequencies().sort((a, b) => String(a.value).localeCompare(String(b.value))),
    ).toStrictEqual([
      { field: 'surname', value: 'smith', df: 3 },
      { field: 'surname', value: 'uniqua', df: 2 },
    ]);
  });

  it('skips the frequency table when the config names no field', async () => {
    const backend = new RecordingBackend();
    await runSqlLinkage(LEFT, RIGHT, CONFIG, backend);

    expect(backend.frequencies()).toStrictEqual([]);
    expect(backend.execs.some((sql) => sql.includes('__tf'))).toBe(false);
  });

  it('projects the correction next to the level it belongs to', async () => {
    const backend = new RecordingBackend();
    await runSqlLinkage(LEFT, RIGHT, { ...CONFIG, tfFields: ['surname'] }, backend);

    const statement = backend.execs.find((sql) => sql.includes('__tf'));
    expect(statement).toBeDefined();
    expect(statement).toContain('"surname__tf"');
    // The level index is what says whether the field agreed; a string sentinel
    // would compare a number against text.
    expect(statement).toContain('"surname_level" >= 0');
    expect(statement).toContain('ln(');
  });

  it('does not reward an explicit isNull level with a frequency bonus', async () => {
    const backend = new RecordingBackend();
    await runSqlLinkage(
      LEFT,
      RIGHT,
      {
        ...CONFIG,
        comparisons: [
          {
            field: 'surname',
            scorerName: 'jaro_winkler',
            levels: [
              { label: 'absent', isNull: true, threshold: 0 },
              { label: 'exact_match', threshold: 0.99 },
            ],
          },
        ],
        tfFields: ['surname'],
      },
      backend,
    );
    const statement = backend.execs.find((sql) => sql.includes('__tf'));
    expect(statement).toContain('v."surname_level" >= 0 AND v."surname_level" <> 0');
  });

  it('adds the correction to the score instead of multiplying the probability', async () => {
    const backend = new RecordingBackend();
    await runSqlLinkage(LEFT, RIGHT, { ...CONFIG, tfFields: ['surname'] }, backend);

    const scoring = backend.queries.find((sql) => sql.includes('AS match_weight'));
    expect(scoring).toContain('COALESCE("surname__tf",0)');
    // A multiplicative form would have turned a probability into something
    // below one irrespective of how much evidence the pair carried.
    expect(scoring).not.toMatch(/\*\s*COALESCE\("surname__tf"/);
  });
});

describe('runSqlLinkage — degenerate pools and blanks', () => {
  it('skips blank values instead of counting them as a shared value', async () => {
    const backend = new RecordingBackend();
    await runSqlLinkage(
      [{ surname: 'smith' }, { surname: '  ' }, { surname: '' }],
      [{ surname: 'smith' }],
      { ...CONFIG, tfFields: ['surname'] },
      backend,
    );

    // Only `smith` is a value; three blanks are not one shared value.
    expect(backend.frequencies()).toStrictEqual([{ field: 'surname', value: 'smith', df: 2 }]);
  });

  it('reports a mean of zero for a field where every value is blank', async () => {
    const backend = new RecordingBackend();
    // Blocking on another column, so the comparison still runs over a field
    // that carries no value at all.
    await runSqlLinkage(
      [
        { surname: '  ', grp: 'x' },
        { surname: '', grp: 'x' },
      ],
      [{ surname: ' ', grp: 'x' }],
      {
        ...CONFIG,
        blocking: { passes: [{ fields: ['grp'], transforms: [] }] },
        tfFields: ['surname'],
      },
      backend,
    );

    const statement = backend.execs.find((sql) => sql.includes('__tf'));
    // A corpus with no value for the field contributes no frequency rows, so
    // the mean is zero and every lookup falls back to a frequency of one.
    expect(statement).toContain('ln((0 * 0)');
  });

  it('returns no pairs when the right pool is empty', async () => {
    const backend = new RecordingBackend();
    const result = await runSqlLinkage(LEFT, [], CONFIG, backend);

    expect(result.pairs).toStrictEqual([]);
  });

  it('falls back to the first column when there is nothing to compare or block on', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(
      [{ id: '1' }, { id: '2' }],
      { ...CONFIG, comparisons: [], blocking: { passes: [] } },
      backend,
    );

    const keys = backend.tables.find((t) => t.name.startsWith('__er_k_'));
    expect(keys).toBeDefined();
    expect(keys!.records.length).toBeGreaterThan(0);
  });
});

describe('runSqlPipeline — frequency table', () => {
  it('profiles the single pool once', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline([...LEFT, ...RIGHT], { ...CONFIG, tfFields: ['surname'] }, backend);

    expect(
      backend.frequencies().sort((a, b) => String(a.value).localeCompare(String(b.value))),
    ).toStrictEqual([
      { field: 'surname', value: 'smith', df: 3 },
      { field: 'surname', value: 'uniqua', df: 2 },
    ]);
  });

  it('ignores a field the comparison set does not use', async () => {
    const backend = new RecordingBackend();
    await runSqlPipeline(LEFT, { ...CONFIG, tfFields: ['unused'] }, backend);

    expect(backend.frequencies()).toStrictEqual([]);
  });
});
